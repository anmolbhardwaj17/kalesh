// The sound mix, file part: `cutroom mix <piece>` reads the piece's cue sheet (sound.json), its edit list and its
// brief, resolves each cue's source, renders the mix (sound.mjs), masters it to the format row's loudness with
// ffmpeg, measures the master and writes the report and the timeline view.
//   readSoundMap(styleDir)          the style pack's sound map: <style>/sounds.json (or its pack.json's sounds) { "sounds": { id: file } }, files relative to the map
//   resolveSource(cue, ctx)         a cue's file: a path, a sound map id, a music track id, a plate's shot id
//   masterArgs(pre, out, gain, ceil) the ffmpeg arguments of the master pass (pure)
//   writeWav(file, L, R, rate)      a 32-bit float stereo WAV
//   mix({ cfg, piece, soundFile, editFile, rows })  the whole run: the report (throws Refusal when it cannot mix)
// Outputs in <output>/cuts/<piece>/: <piece>.mix.wav (24-bit, 48 kHz, the master), <piece>.mix.json (the report),
// <piece>.timeline.png, and <piece>_<shape>[_draft]_mix.mp4 when the assembled picture is there.
import fs from 'node:fs';
import path from 'node:path';
import { validateFile, formatErrors } from './schemas.mjs';
import { readAudio, loudness, run } from './media.mjs';
import { scanLibrary, BEATS_EXT } from './music.mjs';
import { beatMap, SR as BEAT_SR } from './beat.mjs';
import { Refusal } from './assemble.mjs';
import { RATE, planMix, renderTrack, mixDown, rmsDb, decimate, findOnset, dbToLin } from './sound.mjs';
import { timelineSheet } from './timeline.mjs';
import { stylePack } from './stylepack.mjs';

const MEDIA = /\.(wav|mp3|ogg|flac|m4a|aac|opus|mp4|mov|m4v|mkv|webm)$/i;
/** Measure rate for onsets (Hz), the window of a source matched against the master and the search either side. */
export const MEASURE_RATE = 8000;
const MATCH_S = 0.5;
const SEARCH_S = 0.25;
/** The limiter's ceiling sits this far under the true peak limit: AAC and resampling add a little. */
export const TP_MARGIN_DB = 0.5;
/** Tolerances of the report: onset frames, loudness LU, level dB. */
export const TOL = { onset_frames: 1, lufs: 1, level_db: 1 };
const MAX_PASSES = 3;

/** The sound map of a style pack: { map: { id: absolute file }, file, errors }. No file: an empty map. */
export function readSoundMap(styleDir) {
  const out = { map: {}, file: null, errors: [] };
  const sp = styleDir ? stylePack(styleDir) : null;
  if (sp && sp.errors.length) { out.errors.push(...sp.errors); return out; }
  const file = sp ? sp.sounds : null;
  if (!file || !fs.existsSync(file)) return out;
  out.file = file;
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { out.errors.push(`sound map ${file} does not parse: ${e.message.split('\n')[0]}`); return out; }
  const sounds = doc && doc.sounds;
  if (!sounds || typeof sounds !== 'object' || Array.isArray(sounds)) { out.errors.push(`sound map ${file}: "sounds" must be an object of id to file`); return out; }
  for (const [id, f] of Object.entries(sounds)) {
    if (typeof f !== 'string' || !f) out.errors.push(`sound map ${file}: ${id} must name a file`);
    else out.map[id] = path.resolve(path.dirname(file), f);
  }
  return out;
}

/**
 * The file of a cue's source, or null: a path (relative to the piece folder), a sound map id, a music track id (the
 * music folder), or for a stem a shot id of the final plates (the plate's `stem` file, else the plate itself).
 * ctx: { pieceDir, soundMap, music: () => library, plates: () => manifest or null, platesFile }.
 */
export function resolveSource(cue, ctx) {
  const s = cue.source;
  if (!s) return null;
  const exists = (f) => (f && fs.existsSync(f) ? f : null);
  if (s.includes('/') || MEDIA.test(s)) return exists(path.resolve(ctx.pieceDir, s));
  if (ctx.soundMap[s]) return exists(ctx.soundMap[s]);
  if (cue.kind === 'music' && ctx.music) {
    const t = (ctx.music().tracks || []).find((x) => x.id === s);
    if (t) return exists(t.file);
  }
  if (cue.kind === 'stem' && ctx.plates) {
    const m = ctx.plates();
    const pl = m && (m.plates || []).find((x) => x.shot === s);
    if (pl) return exists(path.resolve(path.dirname(ctx.platesFile), pl.stem || pl.file));
  }
  return null;
}

/** The beat map of a music file: <name>.beats.json beside it when there, else made now (in memory). */
export function beatsOf(file, fps) {
  const side = path.join(path.dirname(file), `${path.basename(file, path.extname(file))}${BEATS_EXT}`);
  if (fs.existsSync(side)) { try { return JSON.parse(fs.readFileSync(side, 'utf8')); } catch { /* remade below */ } }
  const samples = readAudio(file, { rate: BEAT_SR });
  return samples.length >= BEAT_SR ? beatMap(samples, BEAT_SR, { fps }) : null;
}

/** A 32-bit float stereo WAV. */
export function writeWav(file, L, R, rate = RATE) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 8);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 8, 40);
  for (let k = 0; k < n; k++) { buf.writeFloatLE(L[k], 44 + k * 8); buf.writeFloatLE(R[k], 48 + k * 8); }
  fs.writeFileSync(file, buf);
}

/**
 * The master pass: the gain to the loudness target, then a limiter at the ceiling run at 4x the rate (so it holds
 * the true peak, not only the sample peak) with its delay compensated, back to 48 kHz, 24-bit.
 */
export function masterArgs(pre, out, gainDb, ceilingDb) {
  const limit = Math.min(1, Math.max(0.0625, dbToLin(ceilingDb)));
  const af = [`volume=${gainDb.toFixed(3)}dB`, `aresample=${RATE * 4}`, `alimiter=limit=${limit.toFixed(6)}:level=false:latency=true:attack=1:release=60`, `aresample=${RATE}`];
  return ['-v', 'error', '-nostdin', '-y', '-i', pre, '-af', af.join(','), '-ar', String(RATE), '-c:a', 'pcm_s24le', out];
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

/** The loudness target of a piece: its format row's audio, else the cue sheet's own numbers. */
function targetOf(sheet, brief, rows, refuse) {
  const row = brief && rows ? rows.get(brief.format) : null;
  const audio = row && row.audio;
  if (row && (!audio || audio.loudness_lufs === undefined)) refuse.push(`the format row ${row.id} has no sound (no audio.loudness_lufs): nothing to mix`);
  if (audio && audio.loudness_lufs !== undefined && audio.loudness_lufs !== sheet.loudness_lufs) refuse.push(`loudness_lufs ${sheet.loudness_lufs} differs from the format row ${row.id} (${audio.loudness_lufs} LUFS)`);
  const tp = sheet.true_peak_db ?? (audio && audio.true_peak_dbtp) ?? -1;
  return { lufs: sheet.loudness_lufs, tp, row: row ? row.id : null };
}

/** The measures of the levels: each stem against its set gain and against the music, each duck against its depth. */
function measureLevels(plan, rendered) {
  const rate = plan.rate;
  const byId = new Map(rendered.map((r) => [r.track.id, r]));
  const music = rendered.find((r) => r.track.kind === 'music');
  const dc = Math.round(0.002 * rate);
  const gainIn = (r, a, b) => {
    const lo = a - r.track.start, hi = b - r.track.start;
    const mono = new Float32Array(Math.max(0, Math.min(r.L.length, hi) - Math.max(0, lo)));
    for (let k = 0; k < mono.length; k++) mono[k] = (r.L[k + Math.max(0, lo)] + r.R[k + Math.max(0, lo)]) / 2;
    const out = rmsDb(mono), src = rmsDb(r.raw, lo, hi);
    return { rms_db: r2(out), src_rms_db: r2(src), gain_db: r2(out - src) };
  };
  const stems = [];
  for (const r of rendered.filter((x) => x.track.kind === 'stem')) {
    const t = r.track;
    // the stem's own window: from its picture to its end, past its fades and any silence
    let a = Math.max(t.start + Math.max(t.fade_in, dc), Math.round((t.at * rate) / plan.fps)), b = t.end - Math.max(t.fade_out, dc);
    for (const m of t.mutes) if (m.s1 > a && m.s0 < b) { if (m.s0 - a > b - m.s1) b = m.s0 - Math.round(0.005 * rate); else a = m.s1 + Math.round(0.005 * rate); }
    if (b - a < rate * 0.1) { stems.push({ id: t.id, set_db: t.gain_db, measured: null, why: 'under 0.1 s clear of fades and silence' }); continue; }
    const g = gainIn(r, a, b);
    const m = music ? gainIn(music, a, b) : null;
    stems.push({ id: t.id, set_db: t.gain_db, window_s: [r2(a / rate), r2(b / rate)], ...g, off_db: r2(g.gain_db - t.gain_db), music_rms_db: m ? m.rms_db : null, under_music_db: m ? r2(m.rms_db - g.rms_db) : null, ok: Math.abs(g.gain_db - t.gain_db) <= TOL.level_db && (!m || m.rms_db > g.rms_db) });
  }
  const ducks = [];
  for (const r of rendered.filter((x) => x.track.ducks.length)) {
    const t = r.track;
    for (const d of t.ducks) {
      const hold = [Math.max(t.start, d.s0 + Math.round((d.s1 - d.s0) * 0.1)), Math.min(t.end, d.s1)];
      const len = Math.min(Math.round(0.4 * rate), hold[1] - hold[0]);
      // a clean reference: the window before the attack, else after the release, clear of fades, mutes and other ducks
      const clean = (a, b) => a >= t.start + Math.max(t.fade_in, dc) && b <= t.end - Math.max(t.fade_out, dc)
        && t.mutes.every((m) => m.s1 + 0.005 * rate <= a || m.s0 - 0.005 * rate >= b)
        && t.ducks.every((o) => o === d || o.s1 + o.release <= a || o.s0 - o.attack >= b);
      const cands = [[d.s0 - d.attack - len, d.s0 - d.attack], [d.s1 + d.release, d.s1 + d.release + len]];
      const ref = cands.find(([a, b]) => b - a > 0 && clean(a, b));
      if (!ref || hold[1] - hold[0] < rate * 0.05) { ducks.push({ track: t.id, by: d.by, set_db: d.db, measured: null, why: 'no clean window beside the duck' }); continue; }
      const gr = gainIn(r, ref[0], ref[1]), gh = gainIn(r, hold[0], hold[1]);
      const depth = gh.gain_db - gr.gain_db;
      ducks.push({ track: t.id, kind: t.kind, by: d.by, set_db: d.db, before_rms_db: gr.rms_db, under_rms_db: gh.rms_db, before_s: [r2(ref[0] / rate), r2(ref[1] / rate)], under_s: [r2(hold[0] / rate), r2(hold[1] / rate)], measured_db: r2(depth), off_db: r2(depth - d.db), ok: Math.abs(depth - d.db) <= TOL.level_db });
    }
  }
  return { stems, ducks, byId };
}

/** The whole run. rows: the format rows (Map), for the loudness target. Throws Refusal with every problem named. */
export async function mix({ cfg, piece, soundFile = null, editFile = null, rows = null }) {
  const t0 = Date.now();
  const pieceDir = path.join(cfg.paths.pieces, piece);
  const refuse = [];
  const sFile = soundFile ? path.resolve(soundFile) : path.join(pieceDir, 'sound.json');
  const eFile = editFile ? path.resolve(editFile) : path.join(pieceDir, 'edit.json');
  for (const [kind, f] of [['sound', sFile], ['edit', eFile]]) {
    if (!fs.existsSync(f)) { refuse.push(`no ${kind === 'sound' ? 'cue sheet' : 'edit list'} at ${f}`); continue; }
    const v = validateFile(kind, f);
    if (!v.ok) refuse.push(...formatErrors(kind, v.errors));
  }
  if (refuse.length) throw new Refusal(refuse);
  const sheet = readJson(sFile), edit = readJson(eFile);
  if (sheet.piece !== piece) refuse.push(`sound.json names piece ${sheet.piece}, not ${piece}`);
  const briefFile = path.join(pieceDir, 'brief.json');
  const brief = fs.existsSync(briefFile) ? readJson(briefFile) : null;
  const target = targetOf(sheet, brief, rows, refuse);
  const sm = readSoundMap(cfg.paths.style);
  refuse.push(...sm.errors);
  let lib, manifest;
  const platesFile = path.join(cfg.paths.output, 'plates', `${piece}_final_${edit.shape}.json`);
  const ctx = {
    pieceDir, soundMap: sm.map, platesFile,
    music: () => (lib ??= cfg.paths.music ? scanLibrary(cfg.paths.music) : { tracks: [] }),
    plates: () => (manifest === undefined ? (manifest = fs.existsSync(platesFile) ? readJson(platesFile) : null) : manifest),
  };
  const files = new Map();
  const beats = new Map();
  for (const c of sheet.cues) {
    if (c.kind === 'silence') continue;
    const f = resolveSource(c, ctx);
    files.set(c.id, f);
    if (f && c.kind === 'music') beats.set(c.id, beatsOf(f, sheet.fps));
  }
  const plan = planMix(sheet, { edit, files, beats });
  refuse.push(...plan.errors);
  if (refuse.length) throw new Refusal(refuse);

  // render: decode each source over the span its segments read, place it, envelope it, sum
  const rate = plan.rate;
  const rendered = [];
  const sources = new Map();
  for (const t of plan.tracks.filter((x) => x.file)) {
    const from = t.loop ? 0 : Math.max(0, Math.min(...t.segments.map((s) => s.src)));
    const to = t.loop ? null : Math.max(...t.segments.map((s) => s.src + s.n / rate)) + 0.05;
    let inter;
    try { inter = readAudio(t.file, { rate, channels: 2, from_s: from, dur_s: to === null ? null : to - from }); } catch (e) {
      plan.missing.push({ id: t.id, kind: t.kind, source: t.source, why: `no sound in ${path.basename(t.file)} (${e.message.split(':').slice(-1)[0].trim()})` });
      t.file = null;
      continue;
    }
    const n = inter.length / 2;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let k = 0; k < n; k++) { L[k] = inter[2 * k]; R[k] = inter[2 * k + 1]; }
    const src = { L, R, from_s: from };
    sources.set(t.id, src);
    rendered.push({ track: t, ...renderTrack(t, src, rate) });
  }
  const sum = mixDown(rendered, plan.length);
  const dir = path.join(cfg.paths.output, 'cuts', piece);
  fs.mkdirSync(dir, { recursive: true });
  const pre = path.join(dir, `${piece}.premix.${process.pid}.wav`);
  const out = path.join(dir, `${piece}.mix.wav`);
  writeWav(pre, sum.L, sum.R, rate);

  // master: gain to the target, limit under the ceiling, measure; again with the rest of the gain when off
  const passes = [];
  try {
    const m0 = loudness(pre);
    if (m0.lufs <= -60) throw new Refusal([`the mix is silent (${m0.lufs} LUFS): every cue is missing or muted (missing: ${plan.missing.map((x) => x.id).join(', ') || 'none'})`]);
    let gain = target.lufs - m0.lufs;
    const ceiling = target.tp - TP_MARGIN_DB;
    passes.push({ gain_db: r2(gain), premix_lufs: m0.lufs, premix_tp: m0.true_peak_db });
    for (let p = 0; p < MAX_PASSES; p++) {
      run('ffmpeg', masterArgs(pre, out, gain, ceiling));
      const m = loudness(out);
      passes[passes.length - 1].lufs = m.lufs;
      passes[passes.length - 1].tp = m.true_peak_db;
      if (Math.abs(m.lufs - target.lufs) <= 0.3 || p === MAX_PASSES - 1) break;
      gain += target.lufs - m.lufs;
      passes.push({ gain_db: r2(gain) });
    }
  } finally { fs.rmSync(pre, { force: true }); }
  const master = loudness(out);
  const masterGain = passes[passes.length - 1].gain_db;

  // onsets: each cue's own source found in the master by cross-correlation near its planned start
  const mixMono = readAudio(out, { rate: MEASURE_RATE });
  const f = rate / MEASURE_RATE;
  const onsets = [];
  for (const r of rendered) {
    const t = r.track, src = sources.get(t.id), seg = t.segments[0];
    const s0 = Math.round((seg.src - src.from_s) * rate);
    const span = Math.min(Math.round(MATCH_S * rate), seg.n, src.L.length - s0);
    const mono = new Float32Array(Math.max(0, span));
    for (let k = 0; k < mono.length; k++) mono[k] = (src.L[s0 + k] + src.R[s0 + k]) / 2;
    const tpl = decimate(mono, f);
    const planned = t.start / f;
    const hit = findOnset(mixMono, tpl, { from: planned - SEARCH_S * MEASURE_RATE, to: planned + SEARCH_S * MEASURE_RATE });
    const plannedF = (t.start / rate) * plan.fps;
    const measuredF = hit ? (hit.at / MEASURE_RATE) * plan.fps : null;
    onsets.push({ id: t.id, kind: t.kind, lead: t.lead, lead_frames: t.lead_frames, at: t.at, planned_frame: r2(plannedF), measured_frame: r2(measuredF), off_frames: hit ? r2(measuredF - plannedF) : null, ncc: hit ? r2(hit.ncc) : null, ok: !!hit && Math.abs(measuredF - plannedF) <= TOL.onset_frames });
  }
  const leads = onsets.filter((o) => o.lead).map((o) => ({ id: o.id, lead: o.lead, frames: o.lead_frames, picture_frame: o.at, audio_frame: o.measured_frame, lead_s: o.lead === 'J' && o.measured_frame !== null ? r2((o.at - o.measured_frame) / plan.fps) : null, ok: o.ok }));
  const levels = measureLevels(plan, rendered);

  // the picture: mux the master into the assembled cut when it is there
  let muxed = null, muxLoud = null;
  for (const name of [`${piece}_${edit.shape}`, `${piece}_${edit.shape}_draft`]) {
    const video = path.join(dir, `${name}.mp4`);
    if (!fs.existsSync(video)) continue;
    muxed = path.join(dir, `${name}_mix.mp4`);
    run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', video, '-i', out, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', String(RATE), muxed]);
    muxLoud = loudness(muxed);
    break;
  }

  const loud = {
    target_lufs: target.lufs, tp_limit_db: target.tp, row: target.row,
    lufs: master.lufs, true_peak_db: master.true_peak_db, lra: master.lra, off_lu: r2(master.lufs - target.lufs),
    ok: Math.abs(master.lufs - target.lufs) <= TOL.lufs && master.true_peak_db !== null && master.true_peak_db < target.tp,
    muxed: muxLoud ? { lufs: muxLoud.lufs, true_peak_db: muxLoud.true_peak_db, ok: Math.abs(muxLoud.lufs - target.lufs) <= TOL.lufs && muxLoud.true_peak_db < target.tp } : null,
    passes, master_gain_db: masterGain,
  };
  const music = plan.tracks.find((x) => x.kind === 'music' && x.file);
  const report = {
    kind: 'mix', piece, made: new Date().toISOString(), fps: plan.fps, rate, frames: plan.frames, length_s: r2(plan.length / rate),
    cuts: plan.cuts,
    cues: plan.tracks.map((t) => ({ id: t.id, kind: t.kind, source: t.source, file: t.file ? path.relative(dir, t.file) : null, at: t.at, frames: t.frames, start_frame: t.startF, end_frame: t.endF, gain_db: t.gain_db, lead: t.lead, segments: t.segments.length, ducks: t.ducks.map((d) => d.by), mutes: t.mutes.map((m) => m.by) })),
    missing: plan.missing, warnings: plan.warnings,
    onsets, leads, stems: levels.stems, ducks: levels.ducks, loudness: loud,
    music: music ? { id: music.id, tempo: music.beat_map && music.beat_map.tempo ? music.beat_map.tempo.bpm : null, segments: music.segments.map((s) => ({ at_s: r2(s.at / rate), src_s: r2(s.src), len_s: r2(s.n / rate) })) } : null,
    files: { mix: out, report: path.join(dir, `${piece}.mix.json`), timeline: path.join(dir, `${piece}.timeline.png`), muxed },
  };
  report.ok = onsets.every((o) => o.ok) && levels.stems.every((s) => s.ok !== false) && levels.ducks.every((d) => d.ok !== false) && loud.ok && (!loud.muxed || loud.muxed.ok);

  const masterFull = readAudio(out, { rate: 4000 });
  const sheetPng = timelineSheet({ wave: masterFull, waveRate: 4000, plan, edit, report, music });
  fs.writeFileSync(report.files.timeline, sheetPng.png());
  report.timeline_size = [sheetPng.w, sheetPng.h];
  report.seconds = r2((Date.now() - t0) / 1000);
  fs.writeFileSync(report.files.report, `${JSON.stringify(report, null, 1)}\n`);
  return report;
}

