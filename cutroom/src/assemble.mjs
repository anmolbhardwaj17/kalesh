// Assembly: a frame-exact conform of an edit list with ffmpeg alone (no browser on the plate path).
//   resolveSources(edit, { pieceDir, output, piece })  each clip's source: a plate of the piece's manifest by shot
//                                                       id, a clip file or a still, probed
//   mezzArgs(clip, plan) / joinGraph(plan, ...)        the ffmpeg arguments (pure, tested without media)
//   assemble({ cfg, piece, draft, editFile })          trims each clip to a lossless mezzanine (cached by content),
//                                                       joins them with the transitions, lays the overlay track,
//                                                       the titles (the overlay renderer's clips with alpha) and
//                                                       the DRAFT stamp, writes the master and the review proxy,
//                                                       then measures the master and draws the frame strip; with
//                                                       titles it also checks the composite and draws the phone sheet
// Outputs in <output>/cuts/<piece>/: <piece>_<shape>[_draft].mp4 (H.264 crf 12, visually lossless), _proxy.mp4
// (half size), .strip.png (the frame strip), .titles.png (the phone sheet, with titles), .conform.json (the plan, the
// measures, the times, the processes).
// Mezzanines in <output>/cuts/mezz/ (H.264 lossless, qp 0), named by a hash of their source and recipe.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateFile, formatErrors } from './schemas.mjs';
import { probe, run, runAsync, started } from './media.mjs';
import { planConform, isStill, selectExpr, moveExprs, maskExpr, passColour, NEEDS_TAIL } from './conform.mjs';
import { Raster } from './raster.mjs';
import { measureMaster, stripSheet, analysisSize } from './conform_check.mjs';
import { readTitles } from './textstyle.mjs';
import { tapFrames, tapFilter, compositeCheck, phoneSheet } from './overlay_sheet.mjs';

const VIDEO_FILE = /\.(mp4|mov|m4v|mkv|webm|avi|mxf)$/i;
const RECIPE = 1; // bump when a mezzanine recipe changes, so cached ones are remade

/** The style pack's assembly rules: <style>/style.json { "slow_playback": true } allows a playback rate under 1. */
export function styleRules(styleDir) {
  const file = styleDir && path.join(styleDir, 'style.json');
  if (!file || !fs.existsSync(file)) return { slowOk: false, file: null };
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { slowOk: doc.slow_playback === true, file };
}

/** The plates manifest an edit cuts from: previs plates for an animatic, final plates for the cut. */
export const manifestPath = (output, piece, edit) => path.join(output, 'plates', `${piece}_${edit.stage === 'animatic' ? 'previs' : 'final'}_${edit.shape}.json`);

/** Each clip's source, probed: [{ kind, file, label, width, height, fps, frames, plate_in, plate_out }] and errors. */
export function resolveSources(edit, { pieceDir, output, piece }) {
  const errors = [];
  let manifest;
  const mfile = manifestPath(output, piece, edit);
  const plates = () => {
    if (manifest === undefined) manifest = fs.existsSync(mfile) ? JSON.parse(fs.readFileSync(mfile, 'utf8')) : null;
    return manifest;
  };
  const sources = edit.clips.map((c, i) => {
    const at = `clips[${i}].source`;
    try {
      if (isStill(c.source) || VIDEO_FILE.test(c.source) || c.source.includes('/')) {
        const file = path.resolve(pieceDir, c.source);
        if (!fs.existsSync(file)) { errors.push({ path: at, message: `no file at ${file}` }); return null; }
        const p = probe(file);
        if (isStill(c.source)) return { kind: 'image', file, label: path.basename(file), width: p.width, height: p.height };
        return { kind: 'video', file, label: path.basename(file), width: p.width, height: p.height, fps: p.fps, frames: p.frames, plate_in: 0, plate_out: p.frames };
      }
      const m = plates();
      if (!m) { errors.push({ path: at, message: `${c.source} is a shot id, and there is no plates manifest at ${mfile} (run cutroom capture --piece ${piece} --level ${edit.stage === 'animatic' ? 'previs' : 'final'} --shape ${edit.shape})` }); return null; }
      const pl = (m.plates || []).find((x) => x.shot === c.source);
      if (!pl) { errors.push({ path: at, message: `shot ${c.source} has no plate in ${mfile} (plates: ${(m.plates || []).map((x) => x.shot).join(', ')})` }); return null; }
      const file = path.resolve(path.dirname(mfile), pl.file);
      const p = probe(file);
      return { kind: 'video', file, label: `${c.source} ${pl.clip || path.basename(file)}`, width: p.width, height: p.height, fps: p.fps, frames: p.frames, plate_in: pl.plate_in ?? 0, plate_out: Math.min(pl.plate_out ?? p.frames, p.frames) };
    } catch (e) {
      errors.push({ path: at, message: e.message });
      return null;
    }
  });
  return { sources, errors };
}

const geometryFilter = (g, W, H) => {
  if (g.mode === 'native') return [];
  if (g.mode === 'fit') return [`scale=${g.sw}:${g.sh}:flags=lanczos`, `pad=${W}:${H}:${g.x}:${g.y}:black`];
  return [`scale=${g.sw}:${g.sh}:flags=lanczos`, `crop=${W}:${H}:${g.x}:${g.y}`];
};

/** The ffmpeg arguments (before the output file) that render a clip's mezzanine: K frames at the cut's size and rate. */
export function mezzArgs(clip, plan) {
  const { W, H, fps } = plan;
  const head = ['-v', 'error', '-nostdin', '-y'];
  const tail = ['-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '0', '-pix_fmt', 'yuv420p', '-fps_mode', 'passthrough', '-frames:v', String(clip.K)];
  const end = ['setsar=1', 'format=yuv420p', `settb=1/${fps}`, 'setpts=N'];
  if (clip.kind === 'image') {
    const e = moveExprs(clip.move, { in: clip.in, frames: clip.out, iw: clip.width, ih: clip.height, W, H });
    const chain = [`trim=end_frame=${clip.K}`, `scale=w='${e.w}':h='${e.h}':eval=frame:flags=bicubic`, `crop=${W}:${H}:x='${e.x}':y='${e.y}'`, ...end];
    return [...head, '-framerate', String(fps), '-loop', '1', '-i', clip.file, '-filter_complex', `[0:v]${chain.join(',')}[v]`, ...tail];
  }
  const span = clip.last - clip.in + 1;
  const chain = [`trim=start_frame=${clip.in}:end_frame=${clip.in + span}`];
  if (clip.rate > 1) chain.push(`select='${selectExpr(clip.rate)}'`, `settb=1/${fps}`, 'setpts=N');
  else if (clip.rate < 1) chain.push(`settb=1/${fps * 1000}`, `setpts=N*1000/${String(clip.rate)}`, `fps=${fps}:round=down`, `trim=end_frame=${clip.K}`);
  chain.push(...geometryFilter(clip.geometry, W, H), ...end);
  return [...head, '-i', clip.file, '-filter_complex', `[0:v]${chain.join(',')}[v]`, ...tail];
}

/** The cache name of a mezzanine: the source's identity and the exact recipe. */
export function mezzKey(clip, args) {
  const st = fs.statSync(clip.file);
  const h = crypto.createHash('sha1').update(JSON.stringify({ RECIPE, file: clip.file, size: st.size, mtime: st.mtimeMs, args })).digest('hex').slice(0, 12);
  return `${path.basename(clip.file).replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_')}_${h}.mkv`;
}

/** The DRAFT stamp: a red band with white letters, its size from the frame width. { raster, x, y, w, h } */
export function draftStamp(W) {
  const scale = Math.max(2, Math.round(W / 135));
  const pad = scale * 2;
  const w = (5 * 6 - 1) * scale + pad * 2, h = 7 * scale + pad * 2;
  const r = new Raster(w, h, [200, 30, 40]);
  r.text(pad, pad, 'DRAFT', scale, [255, 255, 255]);
  const x = 2 * Math.round(W * 0.03), y = 2 * Math.round(W * 0.03);
  return { raster: r, x, y, w, h };
}

/**
 * The join: one filter graph over the mezzanines (inputs 0..n-1), the overlay files and the stamp. Each clip's body
 * and its transition in are segments, concatenated in order; the overlay track and the stamp go on top; the result
 * splits to the master [vm] and the half size proxy [vp]. An overlay with `title` sits at its own x, y (the others
 * centred); with `taps` (timeline frames) the picture just before the first title and just after the last one is
 * split off to [tb] and [ta] at those frames; with `clean` ({ w, h }) the picture before the overlays and the stamp is
 * split off to [vc] at that size (the conform measures read it). Returns { inputs, filter }.
 */
export function joinGraph(plan, { mezz, overlays = [], stamp = null, taps = null, clean = null }) {
  const { W, H, fps } = plan;
  const inputs = mezz.flatMap((f) => ['-i', f]);
  const g = [];
  const seg = [];
  const norm = `settb=1/${fps},setpts=N`;
  const uses = plan.clips.map((c) => (c.L > c.n ? 1 : 0) + (c.n ? 1 : 0) + (c.tail ? 1 : 0));
  const taken = plan.clips.map(() => 0);
  const take = (i) => `m${i}_${taken[i]++}`;
  plan.clips.forEach((c, i) => g.push(`[${i}:v]${norm},split=${Math.max(1, uses[i])}${Array.from({ length: Math.max(1, uses[i]) }, (_, k) => `[m${i}_${k}]`).join('')}`));
  const colour = (name, c, n) => g.push(`color=c=${c}:s=${W}x${H}:r=${fps},trim=end_frame=${n},${norm},format=yuv420p[${name}]`);
  const mask = (name, type, stage, n) => g.push(`color=c=black:s=2x2:r=${fps},trim=end_frame=${n},${norm},format=gray,geq=lum='${maskExpr(type, stage, n)}',scale=${W}:${H}:flags=neighbor[${name}]`);
  const over = (bottom, top, m, out) => { g.push(`[${top}][${m}]alphamerge[${top}a]`); g.push(`[${bottom}][${top}a]overlay=0:0:eof_action=pass,format=yuv420p[${out}]`); };
  plan.clips.forEach((c, i) => {
    if (c.n) {
      const n = c.n, t = c.cut, id = `t${i}`;
      g.push(`[${take(i)}]trim=end_frame=${n},${norm}[${id}b]`);
      if (NEEDS_TAIL.has(t)) {
        if (i > 0) { const p = plan.clips[i - 1]; g.push(`[${take(i - 1)}]trim=start_frame=${p.L}:end_frame=${p.L + n},${norm}[${id}a]`); }
        else colour(`${id}a`, passColour(t), n);
      }
      if (t === 'whip') {
        const r = Math.max(2, Math.round(W / 24));
        g.push(`[${id}a]avgblur=sizeX=${r}:sizeY=1[${id}aw]`, `[${id}b]avgblur=sizeX=${r}:sizeY=1[${id}bw]`);
        mask(`${id}k`, t, 1, n);
        over(`${id}aw`, `${id}bw`, `${id}k`, `s${i}t`);
      } else if (t === 'dissolve') {
        mask(`${id}k`, t, 1, n);
        over(`${id}a`, `${id}b`, `${id}k`, `s${i}t`);
      } else if (t === 'flash') {
        colour(`${id}c`, 'white', n);
        mask(`${id}k`, t, 1, n);
        over(`${id}b`, `${id}c`, `${id}k`, `s${i}t`);
      } else {
        colour(`${id}c`, passColour(t), n);
        mask(`${id}k1`, t, 1, n);
        mask(`${id}k2`, t, 2, n);
        over(`${id}a`, `${id}c`, `${id}k1`, `${id}x`);
        over(`${id}x`, `${id}b`, `${id}k2`, `s${i}t`);
      }
      seg.push(`s${i}t`);
    }
    if (c.L > c.n) {
      g.push(`[${take(i)}]trim=start_frame=${c.n}:end_frame=${c.L},${norm}[s${i}b]`);
      seg.push(`s${i}b`);
    }
  });
  g.push(`${seg.map((s) => `[${s}]`).join('')}concat=n=${seg.length}:v=1:a=0,${norm}[cat]`);
  let cur = 'cat';
  let k = mezz.length;
  // the picture under the titles (P2X-014): the join before any overlay, title or stamp, at the analysis size, so the
  // conform measures still see the cut when a title card field covers the whole frame
  if (clean) { g.push(`[cat]split[catm][vc0]`, `[vc0]scale=${clean.w}:${clean.h}:flags=area,format=rgb24[vc]`); cur = 'catm'; }
  const tap = (name) => { g.push(`[${cur}]split[${cur}${name}][${name}0]`, `[${name}0]${tapFilter(taps)}[${name}]`); cur = `${cur}${name}`; };
  let tapped = false;
  overlays.forEach((o, j) => {
    if (o.title && taps && !tapped) { tap('tb'); tapped = true; }
    const len = o.out - o.at;
    if (o.kind === 'image') inputs.push('-framerate', String(fps), '-loop', '1', '-i', o.file);
    else inputs.push('-i', o.file);
    const start = o.kind === 'image' ? 0 : o.in || 0;
    g.push(`[${k++}:v]trim=start_frame=${start}:end_frame=${start + len},settb=1/${fps},setpts=N+${o.at},format=yuva420p[o${j}]`);
    const at = o.title ? `x=${o.x}:y=${o.y}` : 'x=(W-w)/2:y=(H-h)/2';
    g.push(`[${cur}][o${j}]overlay=${at}:eof_action=pass,format=yuv420p[v${j}]`);
    cur = `v${j}`;
  });
  if (tapped) tap('ta');
  if (stamp) {
    inputs.push('-i', stamp.file);
    g.push(`[${cur}][${k++}:v]overlay=x=${stamp.x}:y=${stamp.y}:eof_action=repeat,format=yuv420p[vs]`);
    cur = 'vs';
  }
  const pw = 2 * Math.round(W / 4), ph = 2 * Math.round(H / 4);
  g.push(`[${cur}]split=2[vm][vq]`, `[vq]scale=${pw}:${ph}:flags=area[vp]`);
  return { inputs, filter: g.join(';') };
}

/** Runs jobs with at most `limit` at once; resolves with their results in order. */
async function pool(jobs, limit) {
  const out = new Array(jobs.length);
  let next = 0;
  const worker = async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
  return out;
}

/** A refusal: an error whose lines each name a field. */
export class Refusal extends Error {
  constructor(lines) { super(lines.join('\n')); this.lines = lines; }
}

/**
 * Assembles a piece's edit. Returns the report (also written as <name>.conform.json). Throws a Refusal (each line
 * names its field) when the edit cannot be conformed exactly.
 */
export async function assemble({ cfg, piece, draft = false, editFile = null, jobs = 3 }) {
  const t0 = Date.now();
  const before = started();
  const pieceDir = path.join(cfg.paths.pieces, piece);
  const file = editFile ? path.resolve(editFile) : path.join(pieceDir, 'edit.json');
  if (!fs.existsSync(file)) throw new Refusal([`edit: no edit list at ${file}`]);
  const v = validateFile('edit', file);
  if (!v.ok) throw new Refusal(formatErrors('edit', v.errors));
  const edit = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (edit.piece !== piece) throw new Refusal([`edit: piece is ${edit.piece}, not ${piece}`]);
  const style = styleRules(cfg.paths.style);
  const res = resolveSources(edit, { pieceDir: path.dirname(file), output: cfg.paths.output, piece });
  if (res.errors.length) throw new Refusal(formatErrors('edit', res.errors));
  const plan = planConform(edit, res.sources, { slowOk: style.slowOk });
  if (!plan.ok) throw new Refusal(formatErrors('edit', plan.errors));
  const overlays = (edit.overlays || []).map((o, j) => {
    const f = path.resolve(path.dirname(file), o.source);
    if (!fs.existsSync(f)) throw new Refusal([`edit: overlays[${j}].source no file at ${f}`]);
    const pr = probe(f);
    return { ...o, file: f, kind: isStill(o.source) ? 'image' : 'video', w: pr.width, h: pr.height, x: Math.round((plan.W - pr.width) / 2), y: Math.round((plan.H - pr.height) / 2) };
  });
  // the titles: the overlay renderer's clips, laid last; stale ones are refused, missing ones noted
  const titles = readTitles({ output: cfg.paths.output, styleDir: cfg.paths.style, piece, edit });
  if (titles.status === 'stale') throw new Refusal([`titles: ${titles.file} is stale (${titles.why}): run cutroom overlay ${piece}${editFile ? ` --edit ${editFile}` : ''}`]);
  const titleLayers = titles.status === 'ok'
    ? titles.manifest.events.map((e) => ({ title: e.id, at: e.at, out: e.out, in: 0, file: e.clip.file, kind: e.clip.kind, w: e.clip.w, h: e.clip.h, x: e.clip.x, y: e.clip.y }))
    : [];
  const taps = titleLayers.length ? tapFrames(titleLayers) : null;

  const outDir = path.join(cfg.paths.output, 'cuts', piece);
  const mezzDir = path.join(cfg.paths.output, 'cuts', 'mezz');
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(mezzDir, { recursive: true });
  const name = `${piece}_${edit.shape}${draft ? '_draft' : ''}`;
  const out = (ext) => path.join(outDir, `${name}${ext}`);

  // 1. mezzanines: each clip trimmed, retimed and fitted, lossless; reused when source and recipe are unchanged
  const tm = Date.now();
  let made = 0;
  const mezz = await pool(plan.clips.map((c) => async () => {
    const args = mezzArgs(c, plan);
    const f = path.join(mezzDir, mezzKey(c, args));
    if (!fs.existsSync(f)) {
      const tmp = `${f}.${process.pid}.tmp.mkv`;
      await runAsync('ffmpeg', [...args, tmp]);
      fs.renameSync(tmp, f);
      made++;
    }
    const got = probe(f).frames;
    if (got !== c.K) throw new Refusal([`edit: clips[${c.index}] mezzanine has ${got} frames, want ${c.K} (${c.label} ${c.in}..${c.out})`]);
    return f;
  }), jobs);
  const mezzS = (Date.now() - tm) / 1000;

  // 2. the join: transitions, the overlay track, the stamp; master and proxy from one graph
  const tj = Date.now();
  let stamp = null;
  if (draft) {
    const s = draftStamp(plan.W);
    stamp = { file: out('.stamp.png'), x: s.x, y: s.y, w: s.w, h: s.h, raster: s.raster };
    fs.writeFileSync(stamp.file, s.raster.png());
  }
  const an = analysisSize(plan.W, plan.H);
  const { inputs, filter } = joinGraph(plan, { mezz, overlays: [...overlays, ...titleLayers], stamp, taps, clean: { w: an.aw, h: an.ah } });
  const master = out('.mp4'), proxy = out('_proxy.mp4'), clean = out('.clean.mkv');
  const tapB = out('.tap_before.yuv'), tapA = out('.tap_after.yuv');
  const tapOut = taps ? ['-map', '[tb]', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-fps_mode', 'passthrough', '-frames:v', String(taps.length), tapB,
    '-map', '[ta]', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-fps_mode', 'passthrough', '-frames:v', String(taps.length), tapA] : [];
  const enc = (crf, preset) => ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-g', String(plan.fps * 2), '-fps_mode', 'passthrough', '-movflags', '+faststart'];
  fs.writeFileSync(out('.graph.txt'), `${filter.split(';').join(';\n')}\n`);
  await runAsync('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...inputs, '-filter_complex', filter,
    '-map', '[vm]', ...enc(12, 'fast'), '-frames:v', String(plan.length), master,
    '-map', '[vp]', ...enc(26, 'veryfast'), '-frames:v', String(plan.length), proxy,
    '-map', '[vc]', '-c:v', 'libx264rgb', '-preset', 'ultrafast', '-qp', '0', '-fps_mode', 'passthrough', '-frames:v', String(plan.length), clean, ...tapOut]);
  const joinS = (Date.now() - tj) / 1000;
  const renderS = (Date.now() - t0) / 1000;

  // 3. measure the master, draw the strip
  const tc = Date.now();
  const check = measureMaster(master, plan, { mezz, stamp, overlays: [...overlays, ...titleLayers], clean });
  let titleReport = { status: titles.status, file: titles.file || null, events: titleLayers.length };
  if (taps) {
    const before = fs.readFileSync(tapB), after = fs.readFileSync(tapA);
    const composite = compositeCheck({ before, after, frames: taps, W: plan.W, H: plan.H, layers: titleLayers });
    const sheet = phoneSheet({ after, frames: taps, W: plan.W, H: plan.H, events: titles.manifest.events, safe: titles.manifest.safe, title: `${name} TITLES` });
    fs.writeFileSync(out('.titles.png'), sheet.png);
    fs.rmSync(tapB, { force: true });
    fs.rmSync(tapA, { force: true });
    titleReport = { ...titleReport, taps, composite, sheet: { file: out('.titles.png'), size: [sheet.w, sheet.h], frames: sheet.frames } };
  }
  const strip = stripSheet(master, plan, { title: `${name}  ${plan.length} F  ${plan.cuts.filter((c) => c.at > 0).length} CUTS` });
  fs.writeFileSync(out('.strip.png'), strip.png);
  const checkS = (Date.now() - tc) / 1000;
  const after = started();
  const processes = Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));

  const report = {
    kind: 'conform', piece, made: new Date().toISOString(), edit: file, draft, shape: edit.shape, fps: plan.fps,
    length: plan.length, length_s: Math.round((plan.length / plan.fps) * 1000) / 1000,
    clips: plan.clips.map((c) => ({ index: c.index, kind: c.kind, label: c.label, in: c.in, out: c.out, rate: c.rate, speed: c.speed ?? null, T: c.T, L: c.L, cut: c.cut, n: c.n, tail: c.tail, fit: c.geometry ? c.geometry.mode : 'move' })),
    cuts: plan.cuts, plan, check,
    files: { master, proxy, clean, strip: out('.strip.png'), graph: out('.graph.txt'), stamp: stamp && stamp.file, titles: titleReport.sheet ? titleReport.sheet.file : null },
    mezzanines: { count: mezz.length, made, reused: mezz.length - made, files: mezz },
    stamp_box: stamp && { x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h }, overlay_boxes: overlays.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h })),
    text_events: (edit.text || []).length, cards: (edit.cards || []).length, titles: titleReport, overlays: overlays.length, slow_playback_allowed: style.slowOk,
    seconds: { mezzanines: mezzS, join: joinS, render: renderS, check: checkS, total: (Date.now() - t0) / 1000 },
    load: os.loadavg().map((x) => Math.round(x * 100) / 100), cpus: os.cpus().length,
    processes: { ...processes, browser: 0 },
  };
  fs.writeFileSync(out('.conform.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
