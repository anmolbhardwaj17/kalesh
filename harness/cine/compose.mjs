// Composition of the offline production library (harness/cine, P2-488; moved out of harness/bin/motion.mjs, now its
// thin CLI): from a validated edit.json and its plate files to a finished cut. Grades every plate (harness/cine/grade.mjs),
// cuts the cutouts (a plate frame and its holdout matte -> a full-frame RGBA PNG, choked 1 px, soft edge; no outline,
// border or shadow), keys the owner's art (flat #D9D9D9 background flood-filled from the border to alpha, de-spilled,
// choked 2 px, trimmed), bundles harness/motion/ (Remotion) and renders the composition headless to H.264, makes the
// placeholder music bed on the beat grid (or uses edit.music), muxes, and writes a contact sheet every 0.25 s plus
// every cut and a stillness check. Holds the heavy lock while the browser renders (asset prep runs before it).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { acquire } from '../bin/heavylock.mjs';
import { placeholderBed, wavBytes, sheetTimes, stillness, toSec } from '../bin/motion_lib.mjs';
import { LUTS, gradeArgs } from './grade.mjs';
import { FFMPEG, ff, grabFrame } from './ff.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = path.join(ROOT, 'harness', 'reports', 'reels', '_motion_cache');

function newer(out, ...ins) {
  if (!fs.existsSync(out)) return false;
  const t = fs.statSync(out).mtimeMs;
  return ins.every((f) => !fs.existsSync(f) || fs.statSync(f).mtimeMs <= t);
}
function link(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.rmSync(dst, { force: true });
  try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
}

/** Grows an alpha mask by r px (a square max filter, two passes). */
function dilate(a, w, h, r) {
  const tmp = new Uint8Array(a.length); const out = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, a[y * w + k]);
    tmp[y * w + x] = m;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, tmp[k * w + x]);
    out[y * w + x] = m;
  }
  return out;
}

/** Shrinks an alpha mask by r px (a square min filter): the choke that keeps a background fringe off a cutout. */
function erode(a, w, h, r) {
  const inv = Uint8Array.from(a, (v) => 255 - v);
  return Uint8Array.from(dilate(inv, w, h, r), (v) => 255 - v);
}

/** A 3x3 box blur of an alpha mask (the soft edge after a choke). */
function soften(a, w, h) {
  const out = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx; const yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += a[yy * w + xx]; n++; }
    }
    out[y * w + x] = Math.round(s / n);
  }
  return out;
}

/** Chokes and softens the alpha of an RGBA buffer in place (choke px, then a 1 px soft edge). */
function chokeAlpha(rgba, w, h, choke) {
  if (!choke) return;
  let a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = rgba[i * 4 + 3];
  a = soften(erode(a, w, h, choke), w, h);
  for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = Math.min(rgba[i * 4 + 3], a[i]);
}

/** Pixels of the alpha's connected pieces (alpha > 0, 4-connected) at least `share` of the biggest piece's area. */
function bigComponents(rgba, w, h, share) {
  const lab = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const stack = [];
  for (let s0 = 0; s0 < w * h; s0++) {
    if (lab[s0] >= 0 || rgba[s0 * 4 + 3] === 0) continue;
    const id = sizes.length; let n = 0;
    stack.push(s0); lab[s0] = id;
    while (stack.length) {
      const i = stack.pop(); n++;
      const x = i % w; const y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && lab[j] < 0 && rgba[j * 4 + 3] > 0) { lab[j] = id; stack.push(j); }
      }
    }
    sizes.push(n);
  }
  const big = Math.max(...sizes);
  const keepIds = new Set(sizes.map((n, i) => (n >= big * share ? i : -1)).filter((i) => i >= 0));
  return Uint8Array.from(lab, (l) => (keepIds.has(l) ? 1 : 0));
}

/** A cutout: plate frame at at_s and its matte frame -> full-frame RGBA PNG; returns {src, cx, cy} (bbox centre). */
export async function makeCutout(id, c, plateFile, matteFile, w, h, outDir) {
  const out = path.join(outDir, `cutout_${id}.png`);
  const meta = `${out}.json`;
  if (newer(meta, plateFile, matteFile) && newer(out, plateFile, matteFile)) return JSON.parse(fs.readFileSync(meta, 'utf8'));
  const rgb = grabFrame(plateFile, c.at_s, w, h);
  const m = grabFrame(matteFile, c.at_s, w, h, true);
  const rgba = Buffer.alloc(w * h * 4);
  let x0 = w; let y0 = h; let x1 = 0; let y1 = 0;
  for (let i = 0; i < w * h; i++) {
    // the matte is white on black through H.264: lift the noise floor and stretch
    const a = Math.max(0, Math.min(255, Math.round((m[i] - 24) * 255 / 200)));
    rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = a;
    if (a > 128) { const x = i % w; const y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 < x0) throw new Error(`cutout ${id}: the matte is empty at ${c.at_s} s (is the kept node in view?)`);
  // keep the big pieces only (small specks, a lamp post or a sliver of plinth, read as dirt on a paper cutout)
  const keep = bigComponents(rgba, w, h, c.min_share ?? 0.03);
  x0 = w; y0 = h; x1 = 0; y1 = 0;
  for (let i = 0; i < w * h; i++) {
    if (!keep[i]) { rgba[i * 4 + 3] = 0; continue; }
    if (rgba[i * 4 + 3] > 128) { const x = i % w; const y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  chokeAlpha(rgba, w, h, c.choke_px ?? 1);
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toFile(out);
  const r = { src: path.basename(out), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bbox: [x0, y0, x1, y1] };
  fs.writeFileSync(meta, JSON.stringify(r));
  return r;
}

/**
 * Keys the owner's art: a flat light grey background (#D9D9D9, neutral) connected to the image border becomes
 * transparent; a soft 2 px edge, de-spilled against the grey; trimmed. No outline, border or shadow (REELS.md). Returns {w, h}.
 */
export async function keyArt(src, out, { choke = 2, bg = [217, 217, 217] } = {}) {
  if (newer(out, src) && newer(`${out}.json`, src)) return JSON.parse(fs.readFileSync(`${out}.json`, 'utf8'));
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width; const h = info.height;
  const isBg = (i) => {
    if (data[i * 4 + 3] < 16) return true;
    const r = data[i * 4]; const g = data[i * 4 + 1]; const b = data[i * 4 + 2];
    const mx = Math.max(r, g, b); const mn = Math.min(r, g, b);
    return mx - mn <= 10 && Math.abs((r + g + b) / 3 - (bg[0] + bg[1] + bg[2]) / 3) <= 16;
  };
  // flood fill from the border
  const bgm = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop();
    if (bgm[i] || !isBg(i)) continue;
    bgm[i] = 1;
    const x = i % w; const y = (i / w) | 0;
    if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
  }
  // alpha: 0 on the background, soft over 2 px at the edge by colour distance, de-spilled
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = bgm[i] ? 0 : 1;
  const near = dilate(Uint8Array.from(bgm, (v) => v * 255), w, h, 2);
  const outBuf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let al = a[i];
    const r = data[i * 4]; const g = data[i * 4 + 1]; const b = data[i * 4 + 2];
    if (al > 0 && near[i]) {
      const d = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
      al = Math.min(1, Math.max(0.0, (d - 8) / 60));
    }
    al *= data[i * 4 + 3] / 255;
    const k = al > 0.02 ? 1 / al : 0;
    outBuf[i * 4] = Math.max(0, Math.min(255, Math.round((r - (1 - al) * bg[0]) * k)));
    outBuf[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - al) * bg[1]) * k)));
    outBuf[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - al) * bg[2]) * k)));
    outBuf[i * 4 + 3] = Math.round(al * 255);
  }
  // choke 2 px and soften: no light grey fringe ever (owner: never a sticker edge)
  chokeAlpha(outBuf, w, h, choke);
  // trim to the alpha box
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let i = 0; i < w * h; i++) if (outBuf[i * 4 + 3] > 8) { const x = i % w; const y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error(`keyArt: nothing left of ${src} after the key`);
  const pad = 2;
  const L = Math.max(0, x0 - pad); const T = Math.max(0, y0 - pad); const R = Math.min(w - 1, x1 + pad); const B = Math.min(h - 1, y1 + pad);
  const cw = R - L + 1; const ch = B - T + 1;
  const crop = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) outBuf.copy(crop, y * cw * 4, ((T + y) * w + L) * 4, ((T + y) * w + L + cw) * 4);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(crop, { raw: { width: cw, height: ch, channels: 4 } }).png().toFile(out);
  const r = { w: cw, h: ch };
  fs.writeFileSync(`${out}.json`, JSON.stringify(r));
  return r;
}

/** The asset file of an art id: public/assets via the manifest (keyed), or a path in the repo. */
function artSource(id, spec, manifest) {
  const m = manifest.keyart?.[id] || manifest.images?.[id] || Object.values(manifest).find((g) => g && typeof g === 'object' && g[id])?.[id];
  if (m?.path) return path.join(ROOT, 'public', m.path);
  const guess = path.join(ROOT, 'public', 'assets', 'keyart', `${id}.webp`);
  if (fs.existsSync(guess)) return guess;
  if (spec?.file) return path.resolve(ROOT, spec.file);
  return null;
}

/**
 * Renders a cut. raw: the edit.json as read; edit: resolveEdit(raw); plateFiles: {<plate id>: {file, mattes: {<id>:
 * file}, frames}}; dir: the reel folder (outputs land there); date: the reel id; editFile: its path (edit_<name>.json
 * writes motion_<name>*); landscape; frameRange [a, b] or null; concurrency; log. Returns the render report.
 */
export async function renderCut({ raw, edit, plateFiles, dir, date, editFile, landscape = false, frameRange = null, concurrency = 2, log = () => {} }) {
  const [w, h] = landscape ? [1920, 1080] : [1080, 1920];
  const orient = landscape ? 'landscape' : 'vertical';
  // edit.json writes motion*.mp4, edit_<name>.json writes motion_<name>*.mp4 (a reel cut in two moods)
  const suffix = path.basename(editFile, '.json').replace(/^edit/, '');
  const stage = path.join(dir, `motion${suffix}_${orient}`);
  const pub = path.join(stage, 'public');
  fs.mkdirSync(pub, { recursive: true });
  const t0 = Date.now();
  let release = () => {};
  try {
    // fonts
    const fontDir = path.join(ROOT, 'harness', 'assets', 'fonts');
    for (const f of fs.readdirSync(fontDir).filter((x) => x.endsWith('.woff2'))) link(path.join(fontDir, f), path.join(pub, 'fonts', f));
    // graded plates
    fs.mkdirSync(CACHE, { recursive: true });
    const lutName = edit.grade.lut || null;
    const lut = lutName ? path.join(CACHE, `${lutName}.cube`) : null;
    if (lut) fs.writeFileSync(lut, LUTS[lutName](33));
    const assets = { plates: {}, cutouts: {}, art: {} };
    for (const [pid, p] of Object.entries(plateFiles)) {
      const out = path.join(CACHE, date, orient, `${pid}_${lutName || 'none'}.mp4`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (!newer(out, p.file)) ff(gradeArgs(p.file, lut, out), `grade ${pid}`);
      link(out, path.join(pub, 'plates', `${pid}.mp4`));
      assets.plates[pid] = { src: `plates/${pid}.mp4`, frames: p.frames };
    }
    // cutouts (from the graded plate, so they match it)
    for (const [cid, c] of Object.entries(raw.cutouts || {})) {
      const p = plateFiles[c.plate];
      if (!p?.mattes[c.matte]) throw new Error(`cutout ${cid}: plate ${c.plate} has no matte ${c.matte}`);
      assets.cutouts[cid] = await makeCutout(cid, c, path.join(pub, 'plates', `${c.plate}.mp4`), p.mattes[c.matte], w, h, pub);
      log(`cutout ${cid}: centre ${assets.cutouts[cid].cx.toFixed(0)}, ${assets.cutouts[cid].cy.toFixed(0)}`);
    }
    // art
    let manifest = {};
    try { manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8')); } catch { /* none */ }
    for (const [aid, a] of Object.entries(raw.art || {})) {
      const src = artSource(a.asset || aid, a, manifest);
      if (!src || !fs.existsSync(src)) throw new Error(`art ${aid}: no file for ${a.asset || aid}`);
      const keyed = path.join(CACHE, `${aid}_${a.key === false ? 'raw' : `keyed_c${a.choke ?? 2}`}.png`);
      let dim;
      if (a.key === false) { await sharp(src).png().toFile(keyed); const m = await sharp(keyed).metadata(); dim = { w: m.width, h: m.height }; }
      else dim = await keyArt(src, keyed, { choke: a.choke ?? 2 });
      link(keyed, path.join(pub, 'art', `${aid}.png`));
      assets.art[aid] = { src: `art/${aid}.png`, w: dim.w, h: dim.h };
    }
    log(`assets ready in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    // bundle and render (the heavy lock covers the browser render only; the asset prep above is light)
    release = await acquire(`motion ${date}`);
    const { bundle } = await import('@remotion/bundler');
    const { renderMedia, selectComposition } = await import('@remotion/renderer');
    const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'harness', 'motion', 'index.jsx'), publicDir: pub, outDir: path.join(stage, 'bundle') });
    const inputProps = { edit, w, h, assets };
    const browserExecutable = findHeadlessShell();
    const composition = await selectComposition({ serveUrl, id: 'Reel', inputProps, browserExecutable, logLevel: 'warn' });
    const silent = path.join(stage, 'video.mp4');
    let last = 0;
    await renderMedia({
      composition, serveUrl, codec: 'h264', outputLocation: silent, inputProps, browserExecutable, muted: true, crf: 16,
      concurrency, imageFormat: 'jpeg', jpegQuality: 92, frameRange, logLevel: 'warn',
      chromiumOptions: { gl: 'angle' }, offthreadVideoThreads: 2,
      onProgress: ({ progress }) => { if (progress - last >= 0.1) { last = progress; log(`  render ${(progress * 100).toFixed(0)} %`); } },
    });
    fs.rmSync(path.join(stage, 'bundle'), { recursive: true, force: true }); // a full copy of public/: hundreds of MB
    // sound: the edit's music file, else the placeholder bed on the grid
    const wav = path.join(stage, 'bed.wav');
    let musicNote;
    if (raw.music && fs.existsSync(path.resolve(ROOT, raw.music))) { ff(['-i', path.resolve(ROOT, raw.music), '-t', String(edit.duration_s), wav], 'music'); musicNote = raw.music; }
    else {
      const hitAt = raw.bed_hit !== undefined ? toSec(raw, raw.bed_hit) : null;
      const riseFrom = raw.bed_rise !== undefined ? toSec(raw, raw.bed_rise) : null;
      fs.writeFileSync(wav, wavBytes(placeholderBed({ duration_s: edit.duration_s, bpm: edit.bpm, offset_s: edit.offset_s, hitAt, riseFrom })));
      musicNote = 'placeholder bed (made by motion_lib.placeholderBed; the owner\'s track replaces it)';
    }
    const name = `motion${suffix}${landscape ? '_landscape' : ''}`;
    const outFile = path.join(dir, `${name}.mp4`);
    ff(['-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outFile], 'mux');
    // contact sheet and stillness
    const times = sheetTimes(edit.duration_s, edit.cuts, 0.25, edit.fps).filter((x) => !frameRange || (x.frame >= frameRange[0] && x.frame <= frameRange[1]));
    const sheet = path.join(dir, `${name}_sheet.jpg`);
    await contactSheet(outFile, times, sheet, w, h, frameRange ? frameRange[0] : 0, frameRange ? frameRange[1] - frameRange[0] + 1 : Math.round(edit.duration_s * edit.fps));
    const st = stillnessOf(outFile, w, h);
    const report = { date, size: [w, h], seconds: edit.duration_s, bpm: edit.bpm, wallS: (Date.now() - t0) / 1000, music: musicNote, stillness: st,
      cuts: edit.cuts, outputs: { video: outFile, sheet } };
    fs.writeFileSync(path.join(dir, `${name}_render.json`), JSON.stringify(report, null, 2));
    log(`wrote ${path.relative(ROOT, outFile)} and ${path.relative(ROOT, sheet)} in ${report.wallS.toFixed(0)} s; frozen frames ${(st.stillShare * 100).toFixed(1)} %, longest frozen run ${st.longestStillFrames} frames, median motion ${st.medianDiff.toFixed(2)}`);
    return report;
  } finally {
    release();
  }
}

export function findHeadlessShell() {
  const base = path.join(process.env.HOME || '', 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of dirs) {
    for (const sub of ['chrome-headless-shell-mac-arm64', 'chrome-mac-arm64', 'chrome-headless-shell-mac-x64']) {
      const p = path.join(base, d, sub, 'chrome-headless-shell');
      if (fs.existsSync(p)) return p;
    }
  }
  return null; // Remotion downloads its own
}

async function contactSheet(video, times, file, w, h, frameOffset, frames) {
  const maxT = Math.max(0, (frames - 2) / 60); // seeking onto the very last frame reads nothing
  const tw = w > h ? 320 : 180;
  const th = Math.round(tw * h / w);
  const cols = w > h ? 5 : 8;
  const lab = 20;
  const comp = [];
  for (const [i, t] of times.entries()) {
    const buf = grabFrame(video, Math.min(Math.max(0, (t.frame - frameOffset) / 60 + 0.001), maxT), tw, th);
    const png = await sharp(buf, { raw: { width: tw, height: th, channels: 3 } }).png().toBuffer();
    const x = (i % cols) * (tw + 4); const y = Math.floor(i / cols) * (th + lab + 4);
    comp.push({ input: png, left: x, top: y + lab });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${lab}"><rect width="100%" height="100%" fill="#16181c"/><text x="4" y="15" font-family="sans-serif" font-size="13" fill="#e8e8e8">${t.t.toFixed(2)} s ${t.label === 'grid' ? '' : t.label}</text></svg>`;
    comp.push({ input: Buffer.from(svg), left: x, top: y });
  }
  const rows = Math.ceil(times.length / cols);
  await sharp({ create: { width: cols * (tw + 4), height: rows * (th + lab + 4), channels: 3, background: '#0b0c0e' } }).composite(comp).jpeg({ quality: 85 }).toFile(file);
}

/** Per-frame mean absolute difference on a 36x64 grey thumbnail; returns the stillness summary. */
function stillnessOf(video, w, h) {
  const tw = w > h ? 64 : 36; const th = w > h ? 36 : 64;
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', video, '-vf', `scale=${tw}:${th}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 512 * 1024 * 1024 });
  const per = tw * th; const diffs = [];
  for (let o = per; o + per <= r.stdout.length; o += per) {
    let s = 0;
    for (let i = 0; i < per; i++) s += Math.abs(r.stdout[o + i] - r.stdout[o - per + i]);
    diffs.push(s / per);
  }
  // 0.1 grey levels on the thumbnail is a frozen frame (calibrated on the slideshow test reel: its title and stills
  // freeze, slow game moves do not); the median says how much the picture moves overall
  const q = [...diffs].sort((a, b) => a - b);
  return { ...stillness(diffs, 0.1), medianDiff: q.length ? q[Math.floor(q.length / 2)] : 0 };
}
