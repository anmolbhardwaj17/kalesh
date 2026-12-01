#!/usr/bin/env node
// MakeHuman face mask (P2-705, plan P2-697 step 6): the brows and the lash line painted onto the MakeHuman skin UV, so a
// face carries them at every detail level with no triangles. The eyebrows01 and eyelashes01 packs (CC0, Mindfront) are
// strand meshes (one triangle a hair, 10 to 20 thousand a style): each strand vertex is placed on the skin through its
// .mhclo reference (three base mesh vertices and their weights; the small offset off the skin is dropped), and every hair
// triangle is drawn in that UV at 4 x 4 samples a texel. The mask is one RGBA image of the face's crop of the UV: one
// brow style a channel in the order of looks.json browStyles, the lash line in alpha.
// usage: node tools/characters/mh_face.mjs [--help]
//   writes game/characters/crowd/skin/face_mask.png, game/data/people/face_parts.json (the crop in Godot UV, the
//   channels, the sources) and harness/reports/characters/face_mask.png (a preview on white).
// Inputs: MPFB's base.obj (env MPFB_DATA, default the Blender 5.0 extension's data folder; its UVs are the delivered
// bodies' UVs) and the packs of the MakeHuman delivery (assets_inbox/..., main checkout only), unzipped once into
// tools/characters/cache/faces (gitignored).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
export const USAGE = 'usage: node tools/characters/mh_face.mjs [--help]';
export const MPFB_DATA = process.env.MPFB_DATA || path.join(os.homedir(), 'Library/Application Support/Blender/5.0/extensions/blender_org/mpfb/data');
const CACHE = path.join(ROOT, 'tools/characters/cache/faces');
const OUT = 'game/characters/crowd/skin/face_mask.png';
const PARTS = 'game/data/people/face_parts.json';
const PREVIEW = 'harness/reports/characters/face_mask.png';
export const LASH_STYLE = 'mindfront_eyelashes_02';
// the mask's size (the crop of the UV holding both brows and both eyes) and the samples a texel per axis
export const MASK_W = 384;
export const SS = 4;

/** Per vertex UV of an OBJ (the first vt each vertex is used with) and its v count: {uv: Float64Array, n}. */
export function objUv(text) {
  const vt = [];
  let n = 0;
  const lines = text.split('\n');
  for (const l of lines) {
    if (l.startsWith('v ')) n++;
    else if (l.startsWith('vt ')) { const p = l.split(/\s+/); vt.push([Number(p[1]), Number(p[2])]); }
  }
  const uv = new Float64Array(n * 2).fill(NaN);
  for (const l of lines) {
    if (!l.startsWith('f ')) continue;
    for (const c of l.trim().split(/\s+/).slice(1)) {
      const [vi, ti] = c.split('/').map(Number);
      if (ti && Number.isNaN(uv[(vi - 1) * 2])) { uv[(vi - 1) * 2] = vt[ti - 1][0]; uv[(vi - 1) * 2 + 1] = vt[ti - 1][1]; }
    }
  }
  return { uv, n };
}

/** The faces (vertex index lists, 0 based) of an OBJ. */
export function objFaces(text) {
  const out = [];
  for (const l of text.split('\n')) {
    if (!l.startsWith('f ')) continue;
    out.push(l.trim().split(/\s+/).slice(1).map((c) => Number(c.split('/')[0]) - 1));
  }
  return out;
}

/** The reference rows of an .mhclo (after `verts 0`): [[i, j, k], [wi, wj, wk]] a vertex; a one index row weighs 1. */
export function mhcloRefs(text) {
  const out = [];
  let on = false;
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!on) { if (/^verts\s/.test(l)) on = true; continue; }
    if (!l || l.startsWith('#')) continue;
    const p = l.split(/\s+/).map(Number);
    if (p.some(Number.isNaN)) break;
    if (p.length === 1) out.push([[p[0], p[0], p[0]], [1, 0, 0]]);
    else if (p.length >= 6) out.push([[p[0], p[1], p[2]], [p[3], p[4], p[5]]]);
    else break;
  }
  return out;
}

/** Skin UV (Godot's: v down) of each strand vertex through its references. */
export function strandUv(refs, base) {
  const out = new Float64Array(refs.length * 2);
  refs.forEach(([ix, w], i) => {
    let u = 0, v = 0, s = 0;
    for (let k = 0; k < 3; k++) {
      const a = base.uv[ix[k] * 2], b = base.uv[ix[k] * 2 + 1];
      if (Number.isNaN(a) || !w[k]) continue;
      u += w[k] * a; v += w[k] * b; s += w[k];
    }
    out[i * 2] = s ? u / s : NaN;
    out[i * 2 + 1] = s ? 1 - v / s : NaN;
  });
  return out;
}

/** Draws triangles (UV in [crop]) into a coverage buffer of w x h samples (1 where any triangle covers a sample). */
export function raster(buf, w, h, crop, uv, faces) {
  const sx = w / crop[2], sy = h / crop[3];
  let drawn = 0;
  for (const f of faces) {
    for (let t = 1; t + 1 < f.length; t++) {
      const ids = [f[0], f[t], f[t + 1]];
      const P = ids.map((i) => [(uv[i * 2] - crop[0]) * sx, (uv[i * 2 + 1] - crop[1]) * sy]);
      if (P.some((p) => Number.isNaN(p[0]))) continue;
      const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
      const y1 = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
      const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
      if (Math.abs(area) < 1e-12) continue;
      drawn++;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const e0 = ((P[1][0] - P[0][0]) * (py - P[0][1]) - (P[1][1] - P[0][1]) * (px - P[0][0])) / area;
          const e1 = ((P[2][0] - P[1][0]) * (py - P[1][1]) - (P[2][1] - P[1][1]) * (px - P[1][0])) / area;
          const e2 = ((P[0][0] - P[2][0]) * (py - P[2][1]) - (P[0][1] - P[2][1]) * (px - P[2][0])) / area;
          if (e0 >= 0 && e1 >= 0 && e2 >= 0) buf[y * w + x] = 1;
        }
      }
    }
  }
  return drawn;
}

/** A coverage buffer of (w * ss) x (h * ss) samples box filtered to w x h bytes. */
export function downsample(buf, w, h, ss) {
  const out = new Uint8Array(w * h);
  const W = w * ss;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += buf[(y * ss + j) * W + x * ss + i];
      out[y * w + x] = Math.round((255 * s) / (ss * ss));
    }
  }
  return out;
}

function unzipPack(zip, to, member) {
  if (fs.existsSync(path.join(to, member))) return;
  fs.mkdirSync(to, { recursive: true });
  const r = spawnSync('unzip', ['-oq', zip, '-d', to], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`unzip ${zip} failed: ${r.stderr}`);
}

function strand(dir, style) {
  const d = path.join(dir, style);
  const mhclo = fs.readFileSync(path.join(d, `${style}.mhclo`), 'utf8');
  const objName = /^obj_file\s+(\S+)/m.exec(mhclo)?.[1];
  const obj = fs.readFileSync(path.join(d, objName), 'utf8');
  return { refs: mhcloRefs(mhclo), faces: objFaces(obj), verts: (obj.match(/^v /gm) || []).length };
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log(USAGE); return; }
  const t0 = Date.now();
  const sharp = require('sharp');
  const looks = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/looks.json'), 'utf8'));
  const brows = (looks.browStyles || []).map((b) => b.style);
  if (!brows.length || brows.length > 3) { console.log('mh_face: looks.json browStyles must list 1 to 3 styles'); process.exit(1); }
  const { deliveryDir } = await import('./crowd_build.mjs');
  const packs = path.join(deliveryDir(ROOT), 'packs');
  unzipPack(path.join(packs, 'eyebrows01_cc0.zip'), CACHE, 'eyebrows');
  unzipPack(path.join(packs, 'eyelashes01_cc0.zip'), CACHE, 'eyelashes');
  const base = objUv(fs.readFileSync(path.join(MPFB_DATA, '3dobjs/base.obj'), 'utf8'));
  const sets = [...brows.map((s) => ({ id: s, ...strand(path.join(CACHE, 'eyebrows'), s) })), { id: LASH_STYLE, ...strand(path.join(CACHE, 'eyelashes'), LASH_STYLE) }];
  for (const s of sets) {
    if (s.refs.length !== s.verts) { console.log(`mh_face: ${s.id} has ${s.refs.length} references for ${s.verts} vertices`); process.exit(1); }
    s.uv = strandUv(s.refs, base);
  }
  // the crop: every strand's UV box with a margin, square texels (the MakeHuman UV is square)
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const s of sets) for (let i = 0; i < s.uv.length; i += 2) {
    if (Number.isNaN(s.uv[i])) continue;
    u0 = Math.min(u0, s.uv[i]); u1 = Math.max(u1, s.uv[i]); v0 = Math.min(v0, s.uv[i + 1]); v1 = Math.max(v1, s.uv[i + 1]);
  }
  const m = 0.004;
  const crop = [u0 - m, v0 - m, u1 - u0 + 2 * m, v1 - v0 + 2 * m];
  const W = MASK_W, H = Math.max(8, Math.ceil((W * crop[3]) / crop[2] / 4) * 4);
  crop[3] = (crop[2] * H) / W;
  const rgba = Buffer.alloc(W * H * 4);
  const report = [];
  sets.forEach((s, ch) => {
    const buf = new Uint8Array(W * SS * H * SS);
    const drawn = raster(buf, W * SS, H * SS, crop, s.uv, s.faces);
    const cov = downsample(buf, W, H, SS);
    const c = ch < brows.length ? ch : 3;
    let lit = 0;
    for (let i = 0; i < W * H; i++) { rgba[i * 4 + c] = cov[i]; if (cov[i] > 0) lit++; }
    report.push({ id: s.id, channel: 'rgba'[c], hairs: drawn, texels: lit });
  });
  fs.mkdirSync(path.dirname(path.join(ROOT, OUT)), { recursive: true });
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(ROOT, OUT));
  // the preview: every channel dark on white, side by side
  const prev = Buffer.alloc(W * H * 4 * 3).fill(255);
  for (let k = 0; k < 4; k++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = rgba[(y * W + x) * 4 + k];
      const o = (((k >> 1) * H + y) * W * 2 + (k & 1) * W + x) * 3;
      prev[o] = prev[o + 1] = prev[o + 2] = 255 - a;
    }
  }
  fs.mkdirSync(path.dirname(path.join(ROOT, PREVIEW)), { recursive: true });
  await sharp(prev.subarray(0, W * 2 * H * 2 * 3), { raw: { width: W * 2, height: H * 2, channels: 3 } }).png().toFile(path.join(ROOT, PREVIEW));
  const parts = {
    _doc: 'P2-705: the MakeHuman face parts. crop: the face mask\'s rectangle of the skin UV (Godot UV, v down: u, v, width, height); channels: what each channel of game/characters/crowd/skin/face_mask.png holds (written by tools/characters/mh_face.mjs). meshes: the near level\'s face part meshes fitted by tools/characters/mh_dress.mjs (MakeHuman system assets, CC0) and their wardrobe slots; mid and far levels draw none of them (crowd_bake.gd).',
    crop: crop.map((x) => Math.round(x * 1e6) / 1e6),
    size: [W, H],
    channels: report,
    meshes: [
      { id: 'eyes', slot: 7, asset: 'eyes/low-poly', material: 'procedural iris (looks.json eyeColours)' },
      { id: 'lashes', slot: 8, asset: 'eyelashes/eyelashes01', note: 'the card drawn to its root band, a dark fringe on the lid' },
      { id: 'teeth', slot: 9, asset: 'teeth/teeth_base', note: 'decimated' },
      { id: 'tongue', slot: 10, asset: 'tongue/tongue01', note: 'decimated' },
    ],
    source: { pack: 'makehuman_system_assets_cc0.zip', url: 'http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip', licence: 'CC0', author: 'MakeHuman team (makehuman_system)' },
  };
  fs.writeFileSync(path.join(ROOT, PARTS), `${JSON.stringify(parts, null, 2)}\n`);
  for (const r of report) console.log(`mh_face: ${r.id} -> ${r.channel}: ${r.hairs} hair triangles, ${r.texels} texels`);
  console.log(`mh_face: ${OUT} ${W} x ${H}, crop ${parts.crop.join(', ')}; ${PARTS}; preview ${PREVIEW} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
