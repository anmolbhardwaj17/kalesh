#!/usr/bin/env node
// The old city trim sheet (P2-746, content pilot; harness/design/audits/2026-12-01_CONTENT_AUDIT.md): one 2048 px
// sheet of the ten mouldings the old city's fronts are made of (ROWS: cornice with brackets, string course, sill,
// lintel, plinth, door frame, window frame, shutter box, parapet coping, drain pipe), each a horizontal strip at
// 512 px a metre (the surface sets' density), tiling left to right over the sheet's 4 m. The piece builders map a
// moulding's faces onto its strip (rows.json: each row's v range and real height).
// The high-detail strips are modelled and baked in headless Blender (tools/assets/trim_bake_blender.py: the
// tangent space normal and the ambient occlusion onto the flat sheet); this half works out the curvature from the
// normal, lays each row's surface set (game/assets/surfaces/<set>/, P2-743) under it with its wear (grime packed
// into the hollows and under the drips, worn lighter arrises) and writes:
//   albedo.png  sRGB colour
//   normal.png  tangent space normal, OpenGL (+Y up the sheet; Godot's convention)
//   orm.png     R occlusion (the bake times the set's own), G roughness, B curvature (0.5 flat, over 0.5 convex)
//   rows.json   the sheet and its rows
// in game/assets/trims/old_city/. Deterministic: Cycles on the CPU with a fixed seed and sample count, the rest plain
// arithmetic; two bakes give the same bytes (--check bakes twice and compares the sha256 of every file).
//   node tools/assets/trim_bake.mjs [--size 2048] [--samples 64] [--out <dir>] [--check]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
export const BLENDER = process.env.BLENDER || '/opt/homebrew/bin/blender';
const PY = path.join(HERE, 'trim_bake_blender.py');
export const OUT = path.join(ROOT, 'game', 'assets', 'trims', 'old_city');
const SURFACES = path.join(ROOT, 'game', 'assets', 'surfaces');
/** The sheet's side in metres (2048 px at 512 px a metre). */
export const SHEET_M = 4;
/** Pixels between two rows (at 2048 px): room for the mips before a neighbour bleeds in. */
export const PAD_PX = 24;

/** The rows, top to bottom: id, what it is, its real height (metres, across the strip), the surface set under it, an
 * albedo gain on that set (the stuff's own tone where the set is a stand-in), and what the piece builders use it for.
 * `grain`: the set's scan carries joints of its own (the ashlar's blocks, the shutter's ribs) that would fight the
 * strip's modelled joints, so the row takes the set's mean tone with the grain (the scan's detail over its mean), the
 * roughness and the occlusion of this jointless set. */
export const ROWS = [
  { id: 'cornice', name: 'cornice with brackets', h: 0.56, set: 'lime_wash', gain: [0.96, 0.95, 0.93], use: 'the drip cornice over a shop front or a floor band, brackets every 0.5 m' },
  { id: 'string_course', name: 'string course', h: 0.18, set: 'lime_wash', gain: [1, 1, 1], use: 'the band between floors' },
  { id: 'sill', name: 'sill', h: 0.14, set: 'sandstone_red_ashlar', grain: 'lime_wash', gain: [1, 1, 1], use: 'a window sill, stone in 1 m lengths' },
  { id: 'lintel', name: 'lintel', h: 0.24, set: 'sandstone_red_ashlar', grain: 'lime_wash', gain: [1, 1, 1], use: 'a door or window head, stone in 0.8 m lengths' },
  { id: 'plinth', name: 'plinth', h: 0.6, set: 'sandstone_red_ashlar', grain: 'lime_wash', gain: [0.92, 0.9, 0.9], use: 'the kursi under a front, two courses of 1 m blocks' },
  { id: 'door_frame', name: 'door frame', h: 0.2, set: 'wood_plank_painted', gain: [1, 1, 1], use: 'a chaukhat jamb or head (turned upright for a jamb)' },
  { id: 'window_frame', name: 'window frame', h: 0.12, set: 'wood_plank_painted', gain: [1, 1, 1], use: 'a window frame member' },
  { id: 'shutter_box', name: 'shutter box', h: 0.42, set: 'shutter_ribbed_steel', grain: 'cement_patch_render', gain: [1, 1, 1], use: 'the rolling shutter housing over a shop opening' },
  { id: 'parapet_coping', name: 'parapet coping', h: 0.22, set: 'cement_patch_render', gain: [1, 1, 1], use: 'the cement cap on a roof parapet' },
  { id: 'drain_pipe', name: 'drain pipe', h: 0.14, set: 'cement_patch_render', gain: [0.55, 0.56, 0.58], use: 'a 110 mm rain water pipe with sockets every 2 m and clamps (turned upright)' },
];

/** The rows laid on a sheet of `size` px: each with its pixel range, its v range (Godot UV, 0 at the top) and its
 * texel density in px a metre (across the strip and along it). Pure. */
export function layout(size = 2048) {
  const ppm = size / SHEET_M;
  const pad = Math.max(2, Math.round(PAD_PX * size / 2048));
  let y = pad;
  const rows = [];
  for (const r of ROWS) {
    const px = Math.round(r.h * ppm);
    rows.push({ ...r, y0: y, y1: y + px, v: [y / size, (y + px) / size], density: [ppm, px / r.h], top_m: y / ppm });
    y += px + pad;
  }
  if (y > size) throw new Error(`trim rows need ${y} px, the sheet has ${size}`);
  return { size, ppm, pad, rows, used: y };
}

/** The curvature of a tangent space normal map (Float32 rgba 0..1, top row first, OpenGL green): the divergence of
 * the normal's slope, 0.5 flat, over 0.5 convex. Wraps left to right (the sheet tiles), clamps top and bottom, then a
 * 3 by 3 box blur. Pure. */
export function curvature(nrm, w, h, gain = 6) {
  const c = new Float32Array(w * h);
  const nx = (x, y) => nrm[(y * w + ((x + w) % w)) * 4] * 2 - 1;
  const ny = (x, y) => nrm[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + 1] * 2 - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) c[y * w + x] = ((nx(x + 1, y) - nx(x - 1, y)) + (ny(x, y - 1) - ny(x, y + 1))) * 0.5;
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += c[Math.min(h - 1, Math.max(0, y + j)) * w + ((x + i + w) % w)];
      out[y * w + x] = Math.min(1, Math.max(0, 0.5 + (s / 9) * gain * (2048 / w)));
    }
  }
  return out;
}

/** Hash of two integers to 0..1 (the wear's own noise). Pure. */
function hash(a, b) {
  let x = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return ((x ^ (x >>> 15)) >>> 8) / 16777216;
}

/** Value noise periodic over `w` px along x, `cell` px a step. Pure. */
function vnoise(x, y, cell, w, seed) {
  const n = Math.max(1, Math.round(w / cell));
  const cx = w / n;
  const fx = x / cx; const fy = y / cell;
  const ix = Math.floor(fx); const iy = Math.floor(fy);
  let ux = fx - ix; let uy = fy - iy;
  ux = ux * ux * (3 - 2 * ux); uy = uy * uy * (3 - 2 * uy);
  const g = (i, j) => hash(((i % n) + n) % n + seed * 7919, j + seed * 104729);
  return (g(ix, iy) * (1 - ux) + g(ix + 1, iy) * ux) * (1 - uy) + (g(ix, iy + 1) * (1 - ux) + g(ix + 1, iy + 1) * ux) * uy;
}

async function readSet(id) {
  const dir = path.join(SURFACES, id);
  const load = async (f) => {
    const { data, info } = await sharp(path.join(dir, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  };
  return { albedo: await load('albedo.webp'), orm: await load('orm.webp') };
}

/** Reads a raw float32 RGBA map from Blender (bottom row first) as top row first. */
function readF32(file, size) {
  const b = fs.readFileSync(file);
  const src = new Float32Array(b.buffer, b.byteOffset, size * size * 4);
  const out = new Float32Array(size * size * 4);
  for (let y = 0; y < size; y++) out.set(src.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  return out;
}

/** Composes the three maps from the bake (normal, ao: Float32 rgba top first) and the rows' sets. */
export async function compose(lay, nrm, ao) {
  const { size, rows } = lay;
  const curv = curvature(nrm, size, size);
  const sets = {};
  for (const id of new Set([...rows.map((r) => r.set), ...rows.filter((r) => r.grain).map((r) => r.grain), 'lime_wash'])) sets[id] = await readSet(id);
  const mean = (im) => { const m = [0, 0, 0]; for (let i = 0; i < im.data.length; i += 4) for (let c = 0; c < 3; c++) m[c] += im.data[i + c]; return m.map((v) => v / (im.data.length / 4) / 255); };
  const means = {};
  for (const id of Object.keys(sets)) means[id] = mean(sets[id].albedo);
  const alb = Buffer.alloc(size * size * 3);
  const nm = Buffer.alloc(size * size * 3);
  const orm = Buffer.alloc(size * size * 3);
  const rowAt = new Int16Array(size).fill(-1);
  rows.forEach((r, k) => { for (let y = r.y0; y < r.y1; y++) rowAt[y] = k; });
  const scale = 2048 / size;
  for (let y = 0; y < size; y++) {
    const k = rowAt[y];
    const r = k >= 0 ? rows[k] : null;
    const s = sets[r ? r.set : 'lime_wash'];
    const gain = r ? r.gain : [1, 1, 1];
    // each row starts at its own place in its set (no two rows show the same patch)
    const off = r ? Math.floor(hash(k, 7) * s.albedo.h) : 0;
    const ty = r ? (y - r.y0) / (r.y1 - r.y0) : 0;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const sx = Math.floor((x * scale) % s.albedo.w);
      const sy = Math.floor(((y * scale) + off) % s.albedo.h);
      const si = (sy * s.albedo.w + sx) * 4;
      const n4 = i * 4;
      const occ = Math.min(1, Math.max(0, ao[n4]));
      const cv = curv[i] - 0.5;
      // the slope of the face up or down the strip (OpenGL green: under 0, the face looks down: a soffit, a drip's
      // underside, where soot and damp sit)
      const down = Math.max(0, -(nrm[n4 + 1] * 2 - 1));
      const hollow = Math.min(1, Math.max(0, -cv * 3)) ;
      const arris = Math.min(1, Math.max(0, cv * 3));
      const nz = vnoise(x * scale, y * scale, 90, 2048, k + 3);
      const nf = vnoise(x * scale, y * scale, 14, 2048, k + 11);
      // grime: packed into the hollows and where the light does not reach, soot under the drips, streaks running
      // down from the drips (old city: heavy)
      let dirt = (1 - occ) * 0.75 + hollow * 0.55 + down * 0.35;
      if (r && (r.id === 'cornice' || r.id === 'sill' || r.id === 'parapet_coping' || r.id === 'string_course')) {
        const streak = Math.max(0, vnoise(x * scale, 0, 26, 2048, k + 29) - 0.55) * 2.2 * Math.min(1, ty * 1.6);
        dirt += streak * 0.35;
      }
      dirt *= 0.75 + nz * 0.5;
      dirt = Math.min(0.85, dirt);
      // worn arrises: the coat rubbed lighter in patches along the convex edges
      const wear = arris * Math.max(0, nf - 0.45) * 1.8;
      const g = r && r.grain ? sets[r.grain] : null;
      const gm = g ? means[r.grain] : null;
      const gl = g ? (g.albedo.data[si] + g.albedo.data[si + 1] + g.albedo.data[si + 2]) / 765 / ((gm[0] + gm[1] + gm[2]) / 3) : 1;
      const tone = g ? 0.92 + 0.16 * nz : 1;
      for (let c = 0; c < 3; c++) {
        let v = g ? means[r.set][c] * gain[c] * tone * (1 + (gl - 1) * 1.4) : (s.albedo.data[si + c] / 255) * gain[c];
        const grime = [0.16, 0.14, 0.12][c];
        // (a grain row's stone: a quarter toward its grey, the old city's dusty red sandstone, not the scan's fresh red)
        if (g) v = v * 0.75 + ((means[r.set][0] + means[r.set][1] + means[r.set][2]) / 3) * gain[c] * tone * 0.25;
        v = v * (1 - dirt * 0.6) + grime * dirt * 0.25;
        v = v * (1 + wear * 0.18) + wear * 0.02;
        alb[i * 3 + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
        nm[i * 3 + c] = Math.round(Math.min(1, Math.max(0, nrm[n4 + c])) * 255);
      }
      // (a grain row: the occlusion and roughness of the jointless set too, or the scan's joints would show in them)
      const so = g || s;
      const setOcc = so.orm.data[si] / 255;
      const rough = so.orm.data[si + 1] / 255;
      orm[i * 3] = Math.round(Math.min(1, occ * (0.5 + setOcc * 0.5)) * 255);
      orm[i * 3 + 1] = Math.round(Math.min(1, rough + hollow * 0.08 + dirt * 0.05 - wear * 0.05) * 255);
      orm[i * 3 + 2] = Math.round(curv[i] * 255);
    }
  }
  return { alb, nm, orm };
}

function blend(job) {
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', PY, '--', job], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const done = path.join(path.dirname(job), 'done.json');
  if (r.status !== 0 || !fs.existsSync(done)) throw new Error(`Blender failed (exit ${r.status})\n${(r.stdout + r.stderr).slice(-3000)}`);
  return JSON.parse(fs.readFileSync(done, 'utf8'));
}

/** The import settings of a sheet map: colour for the albedo (sRGB in the shader), data for the others; lossless,
 * mipmapped. Pure. */
export function importFor(file) {
  const data = !file.endsWith('albedo.png');
  return '[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\n\n[params]\n\ncompress/mode=0\ncompress/high_quality=false\n'
    + `compress/normal_map=${data ? 2 : 0}\nmipmaps/generate=true\nprocess/fix_alpha_border=${data ? 'false' : 'true'}\n`
    + 'process/premult_alpha=false\nprocess/size_limit=0\ndetect_3d/compress_to=0\n';
}

/** Bakes the sheet into `out`: returns {files, sha, lay, tris, ms}. */
export async function bakeSheet({ size = 2048, samples = 64, out = OUT, imports = true } = {}) {
  const t0 = Date.now();
  const lay = layout(size);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trim-'));
  try {
    const job = path.join(tmp, 'job.json');
    fs.writeFileSync(job, JSON.stringify({ size, samples, width_m: SHEET_M, height_m: SHEET_M, ao_m: 0.3, out: tmp, rows: lay.rows.map((r) => ({ id: r.id, top_m: r.top_m, h_m: r.h })) }));
    const res = blend(job);
    const nrm = readF32(res.maps.normal, size);
    const ao = readF32(res.maps.ao, size);
    const { alb, nm, orm } = await compose(lay, nrm, ao);
    fs.mkdirSync(out, { recursive: true });
    const raw = { width: size, height: size, channels: 3 };
    const files = {};
    for (const [name, buf] of [['albedo.png', alb], ['normal.png', nm], ['orm.png', orm]]) {
      const f = path.join(out, name);
      await sharp(buf, { raw }).png({ compressionLevel: 9 }).toFile(f);
      files[name] = f;
      if (imports && !fs.existsSync(`${f}.import`)) fs.writeFileSync(`${f}.import`, importFor(f));
    }
    const rowsJson = {
      _doc: 'The old city trim sheet (P2-746, tools/assets/trim_bake.mjs). Rows top to bottom; v is the Godot UV (0 at the top of the sheet), u runs 0 to 1 over sheet_m metres and tiles. density_px_per_m is [along, across] the strip. h_m is the real height of the moulding across the strip. Maps: albedo.png (sRGB), normal.png (tangent space, OpenGL, +Y up the sheet), orm.png (R occlusion, G roughness, B curvature, 0.5 flat).',
      sheet: { px: size, sheet_m: SHEET_M, px_per_m: lay.ppm, pad_px: lay.pad, source: 'baked in headless Blender (Cycles CPU, seed 0, ' + samples + ' samples) from tools/assets/trim_bake_blender.py; albedo from game/assets/surfaces (CC0)', licence: 'own code (project); albedo from CC0-1.0 surface sets', high_tris: res.tris },
      rows: lay.rows.map((r) => ({ id: r.id, name: r.name, set: r.set, h_m: r.h, v: [+r.v[0].toFixed(6), +r.v[1].toFixed(6)], px: [r.y0, r.y1], density_px_per_m: r.density.map((d) => +d.toFixed(2)), use: r.use })),
    };
    const rj = path.join(out, 'rows.json');
    fs.writeFileSync(rj, JSON.stringify(rowsJson, null, 1) + '\n');
    files['rows.json'] = rj;
    const sha = {};
    for (const [k, f] of Object.entries(files)) sha[k] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    return { files, sha, lay, tris: res.tris, ms: Date.now() - t0 };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function densityLines(lay) {
  return lay.rows.map((r) => {
    const err = Math.max(...r.density.map((d) => Math.abs(d / 512 - 1)));
    return `${r.id.padEnd(15)} ${String(r.h.toFixed(2)).padStart(5)} m  v ${r.v[0].toFixed(4)}..${r.v[1].toFixed(4)}  px ${r.y0}..${r.y1}  density ${r.density.map((d) => d.toFixed(1)).join(' x ')} px/m  error ${(err * 100).toFixed(2)}%  ${err <= 0.1 ? 'ok' : 'FAIL'}`;
  });
}

export async function main(argv) {
  const a = {};
  for (let k = 0; k < argv.length; k++) {
    if (argv[k] === '--check') a.check = true;
    else if (argv[k].startsWith('--')) a[argv[k].slice(2)] = argv[++k];
  }
  const size = Number(a.size || 2048);
  const samples = Number(a.samples || 64);
  if (a.check) {
    const shas = [];
    for (let k = 0; k < 2; k++) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trimcheck${k}-`));
      const r = await bakeSheet({ size, samples, out: dir, imports: false });
      shas.push(r.sha);
      console.log(`bake ${k + 1}: ${Object.entries(r.sha).map(([f, s]) => `${f} ${s.slice(0, 16)}`).join('  ')}  (${(r.ms / 1000).toFixed(1)} s)`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
    const same = JSON.stringify(shas[0]) === JSON.stringify(shas[1]);
    console.log(same ? 'DETERMINISTIC: the two bakes give the same sha256 for every file' : 'NOT DETERMINISTIC');
    return same ? 0 : 1;
  }
  const out = a.out ? path.resolve(a.out) : OUT;
  const r = await bakeSheet({ size, samples, out });
  for (const l of densityLines(r.lay)) console.log(l);
  console.log(`sheet ${size} px, ${r.lay.rows.length} rows, ${r.lay.used} px used, high build ${r.tris} faces, ${(r.ms / 1000).toFixed(1)} s`);
  for (const [k, s] of Object.entries(r.sha)) console.log(`${k} ${s}`);
  return 0;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
