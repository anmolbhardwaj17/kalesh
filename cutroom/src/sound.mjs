// The sound mix, pure part: the cue sheet (sound.json) laid on the timeline of the cut, each cue's gain envelope, its
// render into sample buffers, and the measures the mix report prints. No processes and no files: mix.mjs decodes,
// masters and writes; this file is tested on hand-made arrays.
//   planMix(sheet, { edit, files, beats, rate })  the tracks on the timeline (samples), their segments in the source,
//                                                 ducks and mutes, the missing cues and the refusals
//   musicSegments(...)                            the music edit: from a start point, section edits on the beat grid
//   envelope(track, rate)                         the gain per sample: level, fades, de-click, ducks, the silence
//   renderTrack(track, src, rate)                 the placed source and the enveloped cue: { L, R, raw }
//   mixDown(rendered, length)                     the sum of every cue: { L, R }
//   findOnset(mix, template, { from, to })        where a source's sound sits in a mix (normalised cross-correlation)
//   timelineBeats(track, map, rate)               the music's beats and downbeats in timeline seconds (for the view)
// Times: frames of the sheet's rate on the timeline, samples of `rate` (48000) in the buffers, seconds in a source.
// A J lead starts the audio lead_frames before the picture (`at`) and the source that much earlier, so sync holds at
// the cut; an L lead carries it lead_frames past at + frames. A silence mutes the music, the bed and the stems.
import { deriveCuts, editFrames } from './schemas.mjs';

export const RATE = 48000;
/** De-click ramp at every cue's start and end (s), unless a fade is longer. */
export const DECLICK_S = 0.002;
/** Crossfade of a music section edit (s). */
export const XFADE_S = 0.01;
/** A duck reaches its depth this many frames before the hit, and lets go over `release` frames (default below). */
export const DUCK_ATTACK_F = 2;
export const DUCK_RELEASE_F = 6;
/** The silence ramps (s) outside its window, so its frames are silent and its edges do not click. */
export const SILENCE_RAMP_S = 0.005;
/** Kinds a silence mutes and kinds a duck lowers. */
export const MUTED = ['music', 'bed', 'stem'];
export const SPOT = ['hit', 'whoosh', 'riser', 'sfx', 'voice'];

export const dbToLin = (db) => 10 ** (db / 20);
export const linToDb = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);

/**
 * The music edit as segments: [{ at (timeline sample), src (source s), n (samples) }] from src0 at timeline sample
 * `start` to `end`, jumping at each edit's at_beat to its to_beat. Returns { segments, errors, unreached }.
 */
export function musicSegments({ start, end, src0, edits = [], beats = [], rate = RATE, where = 'music' }) {
  const errors = [];
  const unreached = [];
  const segments = [];
  let t = start, p = src0;
  for (const [k, e] of edits.entries()) {
    const at = `${where}.edits[${k}]`;
    if (e.at_beat >= beats.length || e.to_beat >= beats.length) { errors.push(`${at}: beat ${Math.max(e.at_beat, e.to_beat)} is past the beat map (${beats.length} beats)`); continue; }
    const b = beats[e.at_beat];
    if (b <= p + 1e-6) { errors.push(`${at}: at_beat ${e.at_beat} (${b.toFixed(3)} s) is not after the playhead (${p.toFixed(3)} s in the track): edits go in play order`); continue; }
    const n = Math.round((b - p) * rate);
    if (t + n >= end) { unreached.push(`${at}: at_beat ${e.at_beat} is never reached (the cue ends first)`); break; }
    segments.push({ at: t, src: p, n });
    t += n;
    p = beats[e.to_beat];
  }
  if (end > t) segments.push({ at: t, src: p, n: end - t });
  return { segments, errors, unreached };
}

/**
 * Lays the cue sheet on the timeline. ctx.edit: the edit list (length and cuts); ctx.files: Map cue id -> file or null
 * (resolved by the caller); ctx.beats: Map cue id -> beat map (music). Returns { fps, rate, frames, length, cuts,
 * tracks, missing, errors, warnings }. errors are refusals (nothing is rendered); warnings are printed.
 */
export function planMix(sheet, { edit = null, files = new Map(), beats = new Map(), rate = RATE } = {}) {
  const fps = sheet.fps;
  const errors = [];
  const warnings = [];
  const missing = [];
  if (edit && edit.fps !== fps) errors.push(`sound.json is at ${fps} fps and the edit at ${edit.fps}: the cue sheet is on the timeline of the cut`);
  const frames = edit ? editFrames(edit) : Math.max(...sheet.cues.map((c) => c.at + c.frames));
  const S = (f) => Math.round((f * rate) / fps);
  const cuts = edit ? deriveCuts(edit).filter((c) => c.at > 0).map((c) => c.at) : [];
  const editClips = [];
  if (edit) { let t = 0; for (const c of edit.clips) { editClips.push({ source: c.source, at: t, in: c.in }); t += Math.max(0, c.out - c.in); } }
  const tracks = [];
  sheet.cues.forEach((c, i) => {
    const where = `cues[${i}] ${c.id}`;
    const leadF = c.lead ? (c.lead_frames ?? Math.round(fps / 2)) : 0;
    const jF = c.lead === 'J' ? leadF : 0;
    const lF = c.lead === 'L' ? leadF : 0;
    const startF = c.at - jF;
    const endF = c.at + c.frames + lF;
    if (startF < 0) errors.push(`${where}: its J lead of ${jF} frames starts the audio before frame 0 (at ${c.at})`);
    if (c.at + c.frames > frames) errors.push(`${where}: ends at frame ${c.at + c.frames}, after the cut's last frame ${frames}`);
    else if (endF > frames) errors.push(`${where}: its L lead of ${lF} frames runs to frame ${endF}, after the cut's last frame ${frames}`);
    if (c.lead === 'J' && edit && !cuts.includes(c.at)) warnings.push(`${where}: a J lead at frame ${c.at}, which is not a cut (cuts: ${cuts.join(', ') || 'none'})`);
    if (c.lead === 'L' && edit && !cuts.includes(c.at + c.frames)) warnings.push(`${where}: an L lead from frame ${c.at + c.frames}, which is not a cut (cuts: ${cuts.join(', ') || 'none'})`);
    const t = {
      i, id: c.id, kind: c.kind, source: c.source ?? null, file: null,
      at: c.at, frames: c.frames, startF, endF, lead: c.lead || null, lead_frames: leadF,
      start: S(Math.max(0, startF)), end: S(Math.min(frames, endF)),
      gain_db: c.gain_db ?? 0, fade_in: S(c.fade_in || 0), fade_out: S(c.fade_out || 0),
      loop: c.kind === 'bed', segments: [], ducks: [], mutes: [], duck: c.duck || null, beat_map: null,
    };
    tracks.push(t);
    if (c.kind === 'silence') return;
    t.file = files.get(c.id) ?? null;
    if (!t.file) { missing.push({ id: c.id, kind: c.kind, source: c.source }); return; }
    // the source second heard at the picture frame `at`
    let sync = (c.source_in ?? 0) / fps;
    if (c.kind === 'stem' && c.source_in === undefined) {
      const clip = editClips.find((k) => k.source === c.source);
      if (clip) sync = (clip.in + (c.at - clip.at)) / fps;
    }
    const map = beats.get(c.id) || null;
    t.beat_map = map;
    const needsMap = c.from_beat !== undefined || c.drop_at !== undefined || c.edits !== undefined;
    if (needsMap && !(map && map.tempo && map.beats && map.beats.length)) { errors.push(`${where}: from_beat, drop_at and edits need the track's beat map, and it has no tempo`); return; }
    if (c.from_beat !== undefined) {
      if (c.from_beat >= map.beats.length) { errors.push(`${where}: from_beat ${c.from_beat} is past the beat map (${map.beats.length} beats)`); return; }
      sync = map.beats[c.from_beat];
    } else if (c.drop_at !== undefined) {
      if (!map.drop) { errors.push(`${where}: drop_at needs a drop in the beat map, and it has none`); return; }
      sync = map.drop.t - (c.drop_at - c.at) / fps;
    }
    let src0 = sync - jF / fps;
    if (src0 < -1e-9) {
      if (c.kind === 'stem' || c.kind === 'music') { errors.push(`${where}: the ${c.kind} needs ${(-src0 * fps).toFixed(1)} more frames of source before its start point (J lead ${jF}, start ${(sync * fps).toFixed(1)})`); return; }
      src0 = 0; // a bed or a spot cue only starts early: its own first sample plays at the audio start
    }
    if (c.kind === 'music') {
      const ms = musicSegments({ start: t.start, end: t.end, src0, edits: c.edits || [], beats: map ? map.beats : [], rate, where });
      errors.push(...ms.errors);
      warnings.push(...ms.unreached);
      t.segments = ms.segments;
    } else t.segments = [{ at: t.start, src: src0, n: t.end - t.start }];
  });
  // ducks and the silence land on the tracks they act on
  for (const d of tracks) {
    if (d.kind === 'silence') {
      for (const t of tracks) if (MUTED.includes(t.kind)) t.mutes.push({ by: d.id, s0: S(d.at), s1: S(d.at + d.frames) });
      continue;
    }
    if (!d.duck) continue;
    const s0 = d.start, s1 = S(d.at + d.frames);
    const attack = S(DUCK_ATTACK_F), release = S(d.duck.release ?? DUCK_RELEASE_F);
    for (const t of tracks) {
      const db = t.kind === 'bed' ? d.duck.bed_db : t.kind === 'music' ? d.duck.music_db : undefined;
      if (db !== undefined && db < 0) t.ducks.push({ by: d.id, db, s0, s1, attack, release });
    }
  }
  return { fps, rate, frames, length: S(frames), cuts, tracks, missing, errors, warnings };
}

/** 0 before a0, a ramp to 1 at a1, 1 to b0, a ramp to 0 at b1 (sample positions). */
export function trap(x, a0, a1, b0, b1) {
  if (x <= a0 || x >= b1) return 0;
  if (x < a1) return (x - a0) / (a1 - a0);
  if (x <= b0) return 1;
  return (b1 - x) / (b1 - b0);
}

/** The gain of a track per sample (index 0 = its start sample): level, de-click, fades, ducks and mutes. */
export function envelope(track, rate = RATE) {
  const n = Math.max(0, track.end - track.start);
  const env = new Float32Array(n);
  const g = dbToLin(track.gain_db);
  const dc = Math.round(DECLICK_S * rate);
  const fi = Math.max(track.fade_in, dc), fo = Math.max(track.fade_out, dc);
  for (let k = 0; k < n; k++) {
    let v = g;
    if (k < fi) v *= k / fi;
    if (n - k < fo) v *= (n - k) / fo;
    env[k] = v;
  }
  const apply = (a0, a1, b0, b1, depth) => {
    const lo = Math.max(0, Math.floor(a0) - track.start), hi = Math.min(n, Math.ceil(b1) - track.start + 1);
    for (let k = lo; k < hi; k++) env[k] *= 1 - (1 - depth) * trap(k + track.start, a0, a1, b0, b1);
  };
  for (const d of track.ducks) apply(d.s0 - d.attack, d.s0, d.s1, d.s1 + d.release, dbToLin(d.db));
  const r = Math.round(SILENCE_RAMP_S * rate);
  for (const m of track.mutes) apply(m.s0 - r, m.s0, m.s1, m.s1 + r, 0);
  return env;
}

/**
 * Renders a track from its decoded source { L, R, from_s } (stereo at rate, starting at source second from_s): the
 * placed source `raw` (mono, no envelope) and the cue { L, R } with its envelope. A bed loops its source; a music edit
 * crossfades over XFADE_S at each join.
 */
export function renderTrack(track, src, rate = RATE) {
  const n = Math.max(0, track.end - track.start);
  const L = new Float32Array(n), R = new Float32Array(n), raw = new Float32Array(n);
  const len = src.L.length;
  const xf = Math.round(XFADE_S * rate);
  const last = track.segments.length - 1;
  track.segments.forEach((seg, j) => {
    const off = seg.at - track.start;
    const s0 = Math.round((seg.src - src.from_s) * rate);
    const span = seg.n + (j < last ? xf : 0);
    for (let k = 0; k < span; k++) {
      const ti = off + k;
      if (ti < 0) continue;
      if (ti >= n) break;
      let si = s0 + k;
      if (track.loop && len > 0) si %= len;
      if (si < 0 || si >= len) continue;
      let w = 1;
      if (j > 0 && k < xf) w = k / xf;
      if (j < last && k >= seg.n) w = 1 - (k - seg.n) / xf;
      L[ti] += src.L[si] * w; R[ti] += src.R[si] * w;
    }
  });
  const env = envelope(track, rate);
  for (let k = 0; k < n; k++) { raw[k] = (L[k] + R[k]) / 2; L[k] *= env[k]; R[k] *= env[k]; }
  return { L, R, raw, env };
}

/** The sum of rendered tracks [{ track, L, R }] into a timeline of `length` samples. */
export function mixDown(rendered, length) {
  const L = new Float32Array(length), R = new Float32Array(length);
  for (const r of rendered) {
    const o = r.track.start;
    for (let k = 0; k < r.L.length && o + k < length; k++) { L[o + k] += r.L[k]; R[o + k] += r.R[k]; }
  }
  return { L, R };
}

/** RMS of a buffer from a to b (exclusive) in dBFS. */
export function rmsDb(x, a = 0, b = x.length) {
  const lo = Math.max(0, Math.floor(a)), hi = Math.min(x.length, Math.floor(b));
  if (hi <= lo) return -Infinity;
  let s = 0;
  for (let k = lo; k < hi; k++) s += x[k] * x[k];
  return linToDb(Math.sqrt(s / (hi - lo)));
}

/** Box-filter decimation of a mono buffer by an integer factor. */
export function decimate(x, f) {
  const out = new Float32Array(Math.floor(x.length / f));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let k = 0; k < f; k++) s += x[i * f + k]; out[i] = s / f; }
  return out;
}

/**
 * Where a template's sound sits in a mix: the lag in [from, to] (samples of the mix) with the highest normalised
 * cross-correlation. Returns { at, ncc } or null when the template is silent or does not fit.
 */
export function findOnset(mix, template, { from = 0, to = mix.length } = {}) {
  const W = Math.min(template.length, mix.length);
  let et = 0;
  for (let k = 0; k < W; k++) et += template[k] * template[k];
  if (!(et > 1e-12)) return null;
  const lo = Math.max(0, Math.floor(from)), hi = Math.min(mix.length - W, Math.ceil(to));
  if (hi < lo) return null;
  const pre = new Float64Array(mix.length + 1);
  for (let k = 0; k < mix.length; k++) pre[k + 1] = pre[k] + mix[k] * mix[k];
  let best = null;
  for (let a = lo; a <= hi; a++) {
    let dot = 0;
    for (let k = 0; k < W; k++) dot += mix[a + k] * template[k];
    const em = pre[a + W] - pre[a];
    if (em <= 1e-12) continue;
    const ncc = dot / Math.sqrt(em * et);
    if (!best || ncc > best.ncc) best = { at: a, ncc };
  }
  return best;
}

/** The music's beats in timeline seconds through its segments: [{ t, down }]. */
export function timelineBeats(track, map, rate = RATE) {
  if (!map || !map.beats) return [];
  const down = new Set((map.downbeats || []).map((b) => b.toFixed(3)));
  const out = [];
  for (const seg of track.segments) {
    const end = seg.src + seg.n / rate;
    for (const b of map.beats) if (b >= seg.src - 1e-9 && b < end) out.push({ t: (seg.at + (b - seg.src) * rate) / rate, down: down.has(b.toFixed(3)) });
  }
  return out;
}
