// The finish: `cutroom finish <piece>` grades the conformed master with the look its grade.json picks.
//   readLook(styleDir, id)               a look of the style pack, validated, with its own LUT parsed
//   gradeSegments(look, grade, edit)     the clips grouped by their grade (the look's, or the look's with a trim)
//   finishFilter({ segments, ... })      the ffmpeg -vf chain (pure): baked LUTs per frame range, vignette, grain, bars
//   finishSheet(before, after, ...)      the before and after sheet: 6 frames, each split down the middle
//   finish({ cfg, piece, ... })          the whole run: refuses, bakes, renders, measures the bars, draws the sheet
// The grade, trims and the look's LUT are baked into one 3D LUT per distinct clip grade (src/lut.mjs) and applied in
// 8-bit planar RGB (ffmpeg's 16-bit RGB path reads a limited-range master 1 to 2 levels off the 8-bit one that
// players and the measures use), each LUT only on its clips' frames; then the vignette, the grain (luma noise with a fixed seed, so a
// finish is the same every run; amount 0 adds no filter) and the letterbox bars, drawn last so they stay black.
// There is no default look: a piece with no grade.json, or a grade.json naming a look that is not there, is refused.
// Outputs in <output>/cuts/<piece>/: <name>_graded.mp4 (H.264 crf 12, the master's sound copied), <name>.finish.json
// (the report), <name>.finish.png (the sheet) and <name>.g<k>.cube (the baked LUTs), where <name> is
// <piece>_<shape>[_draft]. The master read is <name>_mix.mp4 when the mix is there, else <name>.mp4.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateFile, formatErrors, clipFrames, editFrames } from './schemas.mjs';
import { probe, run, readFrames, started } from './media.mjs';
import { Refusal } from './assemble.mjs';
import { Raster, textWidth } from './raster.mjs';
import { withTrim, bakeLut, parseCube, letterboxBars, grainStrength, vignetteAngle, TRIM_KEYS, BAKE_SIZE } from './lut.mjs';
import { stylePack } from './stylepack.mjs';

export const GRADE_FILE = 'grade.json';
export const SHEET_W = 1560;
export const SHEET_FRAMES = 6;
/** The noise seed: grain is the same on every run of one finish. */
export const GRAIN_SEED = 7;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r3 = (v) => Math.round(v * 1000) / 1000;

/** The look ids of a style pack (<style>/looks/*.json, or the looks folder its pack.json names). */
export function listLooks(styleDir) {
  const dir = styleDir && stylePack(styleDir).looks;
  return dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort() : [];
}

/** A look by id: { look, file, lut (a parsed cube or null), lutFile, errors }. Every error names its field. */
export function readLook(styleDir, id) {
  const out = { look: null, file: null, lut: null, lutFile: null, errors: [] };
  const ids = listLooks(styleDir);
  if (!ids.includes(id)) { out.errors.push(`grade: look ${id} is not in the style pack (looks: ${ids.join(', ') || 'none'}); there is no default look`); return out; }
  out.file = path.join(stylePack(styleDir).looks, `${id}.json`);
  const v = validateFile('look', out.file);
  if (!v.ok) { out.errors.push(...formatErrors(`look ${id}`, v.errors)); return out; }
  out.look = readJson(out.file);
  if (out.look.id !== id) out.errors.push(`look ${id}: id is ${out.look.id}, not its file name ${id}`);
  if (out.look.lut) {
    out.lutFile = path.resolve(path.dirname(out.file), out.look.lut);
    if (!fs.existsSync(out.lutFile)) out.errors.push(`look ${id}: lut no file at ${out.lutFile}`);
    else {
      try { out.lut = parseCube(fs.readFileSync(out.lutFile, 'utf8')); } catch (e) { out.errors.push(`look ${id}: lut ${e.message}`); }
    }
  }
  return out;
}

/** Each clip's timeline frames: [{ index, source, from, to }] (to exclusive). */
export function clipRanges(edit) {
  let t = 0;
  return edit.clips.map((c, index) => { const r = { index, source: c.source, from: t, to: t + clipFrames(c) }; t = r.to; return r; });
}

/**
 * The clips grouped by grade: [{ grade, trim, clips: [index], ranges: [[from, to]] }]. Clips with no trim share the
 * look's grade; a trimmed clip has its own unless another clip carries the same trim.
 */
export function gradeSegments(look, grade, edit) {
  const segs = new Map();
  const trims = new Map((grade.trims || []).map((t) => [t.clip, t]));
  for (const r of clipRanges(edit)) {
    const t = trims.get(r.index) || null;
    const trim = t ? Object.fromEntries(TRIM_KEYS.filter((k) => t[k] !== undefined).map((k) => [k, t[k]])) : null;
    const key = JSON.stringify(trim);
    if (!segs.has(key)) segs.set(key, { grade: withTrim(look.grade || {}, trim), trim, clips: [], ranges: [] });
    const s = segs.get(key);
    s.clips.push(r.index);
    const last = s.ranges[s.ranges.length - 1];
    if (last && last[1] === r.from) last[1] = r.to; else s.ranges.push([r.from, r.to]);
  }
  return [...segs.values()];
}

/** A timeline expression that is 1 on the frames of the ranges: between(n,a,b-1) summed. */
export const enableExpr = (ranges) => ranges.map(([a, b]) => `between(n\\,${a}\\,${b - 1})`).join('+');

/**
 * The -vf chain. segments: [{ lutFile, ranges }] (one segment covers every frame and needs no enable); vignette: the
 * angle or 0; grain: the noise strength or 0; bar: the letterbox bar in pixels or 0.
 */
export function finishFilter({ segments, vignette = 0, grain = 0, bar = 0, seed = GRAIN_SEED }) {
  for (const s of segments) if (/['\\]/.test(s.lutFile)) throw new Error(`finish: a LUT path may not hold a quote or a backslash: ${s.lutFile}`);
  const f = ['format=gbrp'];
  for (const s of segments) f.push(`lut3d=file='${s.lutFile}':interp=tetrahedral${segments.length > 1 ? `:enable='${enableExpr(s.ranges)}'` : ''}`);
  if (vignette > 0) f.push(`vignette=angle=${vignette}:mode=forward:eval=init`);
  f.push('format=yuv420p');
  if (grain > 0) f.push(`noise=c0s=${grain}:c0f=t+u:c0_seed=${seed}`);
  if (bar > 0) f.push(`drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill`, `drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill`);
  return f.join(',');
}

/** The rows at the top and bottom of a frame that are black (mean under 3 of 255): { top, bottom }. */
export function measureBars(file, W, H, frame) {
  const [g] = readFrames(file, { width: W, height: H, select: [frame], pix: 'gray' }).frames;
  const dark = (y) => { let s = 0; for (let x = 0; x < W; x++) s += g[y * W + x]; return s / W < 3; };
  let top = 0, bottom = 0;
  while (top < H && dark(top)) top++;
  while (bottom < H - top && dark(H - 1 - bottom)) bottom++;
  return { top, bottom };
}

/** The frames of the sheet: SHEET_FRAMES evenly over the cut, each in the middle of its share. */
export const sheetFrames = (n, k = SHEET_FRAMES) => Array.from({ length: Math.min(k, n) }, (_, i) => Math.floor(((i + 0.5) * n) / Math.min(k, n)));

const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9 .:,_\-/()%+=#<>|?!']/g, '?');

/** The before and after sheet: { png, w, h, frames }. Each tile: the left half before, the right half after. */
export function finishSheet(before, after, { W, H, frames, clipOf = () => null, title = '' }) {
  const cols = W >= H ? 3 : 6;
  const gap = 8, LABEL = 14, HEAD = 46;
  const tw = 2 * Math.floor((SHEET_W - (cols + 1) * gap) / cols / 2);
  const th = 2 * Math.round((tw * H) / W / 2);
  const a = readFrames(before, { width: tw, height: th, select: frames }).frames;
  const b = readFrames(after, { width: tw, height: th, select: frames }).frames;
  if (a.length !== frames.length || b.length !== frames.length) throw new Error(`finish: the sheet read ${a.length} and ${b.length} frames, want ${frames.length}`);
  const rows = Math.ceil(frames.length / cols);
  const R = new Raster(SHEET_W, HEAD + rows * (th + LABEL + gap) + gap, [22, 22, 26]);
  R.text(8, 8, clean(title), 2, [235, 235, 235]);
  R.text(8, 28, clean(`EACH FRAME SPLIT: LEFT HALF BEFORE THE GRADE, RIGHT HALF AFTER. NUMBERS ARE TIMELINE FRAMES.`), 1, [170, 170, 180]);
  const half = tw / 2;
  frames.forEach((f, i) => {
    const x = gap + (i % cols) * (tw + gap), y = HEAD + Math.floor(i / cols) * (th + LABEL + gap);
    const split = Buffer.alloc(tw * th * 3);
    for (let yy = 0; yy < th; yy++) {
      const o = yy * tw * 3;
      a[i].copy(split, o, o, o + half * 3);
      b[i].copy(split, o + half * 3, o + half * 3, o + tw * 3);
    }
    R.text(x, y, clean(`F ${f}${clipOf(f) !== null ? `  C${clipOf(f)}` : ''}`), 1, [210, 210, 215]);
    R.text(x + tw - textWidth('BEFORE | AFTER'), y, 'BEFORE | AFTER', 1, [150, 150, 160]);
    R.blit(split, tw, th, x, y + LABEL - 2);
    R.rect(x + half - 1, y + LABEL - 2, 2, th, [255, 255, 255]);
  });
  return { png: R.png(), w: R.w, h: R.h, frames };
}

/** The letterbox of a piece: the grade's when it sets one (null takes it off), else the look's; checked against the row. */
function letterboxOf(look, grade, { W, H, shape, pieceDir, rows, refuse }) {
  const ratio = grade.letterbox !== undefined ? grade.letterbox : (look.letterbox ?? null);
  const pfile = path.join(pieceDir, 'piece.json');
  if (rows && fs.existsSync(pfile)) {
    const p = readJson(pfile);
    const row = rows.get(p.format);
    const s = row && row.shapes.find((x) => x.size === shape);
    if (s) {
      if (ratio !== null && !s.letterbox) refuse.push(`grade: letterbox ${ratio}: the format row ${row.id} draws no letterbox on ${shape}`);
      else if (ratio !== null && Math.abs(ratio - s.letterbox) > 1e-6) refuse.push(`grade: letterbox ${ratio}: the format row ${row.id} draws ${s.letterbox} on ${shape}`);
      if (ratio === null && s.letterbox_required) refuse.push(`grade: letterbox is required: the format row ${row.id} draws ${s.letterbox} on ${shape}`);
    }
  }
  if (ratio === null) return { ratio: null, bar: 0 };
  const lb = letterboxBars(W, H, ratio);
  if (lb.error) { refuse.push(`grade: ${lb.error}`); return { ratio, bar: 0 }; }
  return { ratio, bar: lb.bar, active: lb.active };
}

/**
 * Finishes a piece. rows: the format rows (Map), to check the letterbox against the piece's row. Returns the report
 * (also written as <name>.finish.json); throws a Refusal naming every problem.
 */
export async function finish({ cfg, piece, gradeFile = null, editFile = null, draft = false, rows = null, sheet = true }) {
  const t0 = Date.now();
  const before0 = started();
  const pieceDir = path.join(cfg.paths.pieces, piece);
  const gFile = gradeFile ? path.resolve(gradeFile) : path.join(pieceDir, GRADE_FILE);
  const eFile = editFile ? path.resolve(editFile) : path.join(pieceDir, 'edit.json');
  const refuse = [];
  if (!fs.existsSync(gFile)) refuse.push(`grade: no grade file at ${gFile}: the finisher writes it and picks a look (looks: ${listLooks(cfg.paths.style).join(', ') || 'none'}); there is no default`);
  if (!fs.existsSync(eFile)) refuse.push(`edit: no edit list at ${eFile}`);
  for (const [kind, f] of [['grade', gFile], ['edit', eFile]]) {
    if (!fs.existsSync(f)) continue;
    const v = validateFile(kind, f);
    if (!v.ok) refuse.push(...formatErrors(kind, v.errors));
  }
  if (refuse.length) throw new Refusal(refuse);
  const grade = readJson(gFile), edit = readJson(eFile);
  if (grade.piece !== piece) refuse.push(`grade: piece is ${grade.piece}, not ${piece}`);
  if (edit.piece !== piece) refuse.push(`edit: piece is ${edit.piece}, not ${piece}`);
  (grade.trims || []).forEach((t, i) => { if (t.clip >= edit.clips.length) refuse.push(`grade: trims[${i}].clip ${t.clip} is past the edit's ${edit.clips.length} clips`); });
  const lk = readLook(cfg.paths.style, grade.look);
  refuse.push(...lk.errors);
  const [W, H] = edit.shape.split('x').map(Number);
  const outDir = path.join(cfg.paths.output, 'cuts', piece);
  const name = `${piece}_${edit.shape}${draft ? '_draft' : ''}`;
  const masters = [`${name}_mix.mp4`, `${name}.mp4`].map((f) => path.join(outDir, f));
  const master = masters.find((f) => fs.existsSync(f));
  const frames = editFrames(edit);
  let mp = null;
  if (!master) refuse.push(`master: no conformed master at ${masters[1]} (run cutroom assemble ${piece}${draft ? ' --draft' : ''})`);
  else {
    mp = probe(master);
    if (mp.width !== W || mp.height !== H) refuse.push(`master: ${path.basename(master)} is ${mp.width}x${mp.height}, the edit's shape is ${edit.shape}`);
    if (mp.frames !== frames) refuse.push(`master: ${path.basename(master)} has ${mp.frames} frames, the edit ${frames}: assemble it again`);
  }
  const look = lk.look || {};
  const lb = lk.look ? letterboxOf(look, grade, { W, H, shape: edit.shape, pieceDir, rows, refuse }) : { ratio: null, bar: 0 };
  if (refuse.length) throw new Refusal(refuse);

  // bake one LUT per distinct clip grade, the look's own LUT after it
  const segs = gradeSegments(look, grade, edit);
  segs.forEach((s, k) => {
    s.lutFile = path.join(outDir, `${name}.g${k}.cube`);
    fs.writeFileSync(s.lutFile, bakeLut(s.grade, { lut: lk.lut, title: `${grade.look} g${k}` }));
  });
  const grainAmount = look.grain ? look.grain.amount : 0;
  const strength = grainStrength(grainAmount);
  const angle = vignetteAngle(look.vignette || 0);
  const warnings = [];
  if (look.grain && look.grain.size !== undefined && look.grain.size !== 1) warnings.push(`grain.size ${look.grain.size} is not applied: the noise is one pixel fine`);
  const vf = finishFilter({ segments: segs, vignette: angle, grain: strength, bar: lb.bar });
  const out = path.join(outDir, `${name}_graded.mp4`);
  const tr = Date.now();
  run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', master, '-map', '0:v:0', '-map', '0:a?', '-vf', vf,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-g', String(edit.fps * 2), '-c:a', 'copy', '-movflags', '+faststart', '-frames:v', String(frames), out]);
  const renderS = (Date.now() - tr) / 1000;

  // measure: the frame count, the bars; draw the sheet
  const op = probe(out);
  const ranges = clipRanges(edit);
  const bars = measureBars(out, W, H, Math.floor(frames / 2));
  const report = {
    kind: 'finish', piece, made: new Date().toISOString(), grade: gFile, edit: eFile, master, shape: edit.shape, fps: edit.fps, frames,
    look: { id: grade.look, file: lk.file, lut: lk.lutFile, grade: look.grade || {}, grain: look.grain || null, vignette: look.vignette ?? 0, letterbox: look.letterbox ?? null },
    segments: segs.map((s, k) => ({ k, clips: s.clips, ranges: s.ranges, trim: s.trim, grade: s.grade, lut: s.lutFile })),
    lut_size: BAKE_SIZE,
    grain: { amount: grainAmount, strength, seed: strength ? GRAIN_SEED : null },
    vignette: { amount: look.vignette ?? 0, angle },
    letterbox: { ratio: lb.ratio, bar: lb.bar, active: lb.active ?? H, measured: bars, ok: lb.bar === 0 ? bars.top === 0 && bars.bottom === 0 : Math.abs(bars.top - lb.bar) <= 1 && Math.abs(bars.bottom - lb.bar) <= 1 },
    out: { file: out, frames: op.frames, ok: op.frames === frames, audio: op.has_audio },
    filter: vf, warnings,
    files: { graded: out, report: path.join(outDir, `${name}.finish.json`), sheet: sheet ? path.join(outDir, `${name}.finish.png`) : null },
  };
  if (sheet) {
    const pick = sheetFrames(frames);
    const s = finishSheet(master, out, { W, H, frames: pick, clipOf: (f) => (ranges.find((r) => f >= r.from && f < r.to) || {}).index ?? null, title: `${name}  ${grade.look}  ${segs.length} GRADE${segs.length === 1 ? '' : 'S'}${lb.ratio ? `  ${lb.ratio}` : ''}` });
    fs.writeFileSync(report.files.sheet, s.png);
    report.sheet = { frames: s.frames, size: [s.w, s.h] };
  }
  report.ok = report.out.ok && report.letterbox.ok;
  const after0 = started();
  report.processes = Object.fromEntries(Object.keys(after0).map((k) => [k, after0[k] - before0[k]]));
  report.seconds = { render: r3(renderS), total: r3((Date.now() - t0) / 1000) };
  report.load = os.loadavg().map((x) => Math.round(x * 100) / 100);
  report.cpus = os.cpus().length;
  fs.writeFileSync(report.files.report, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
