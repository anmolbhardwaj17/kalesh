#!/usr/bin/env node
// MakeHuman cloth textures (P2-707 round 2, owner: "clothes looks so weird and dont feel properly settled on body"):
// the pack's own maps of every garment of game/data/people/wardrobe.json as one array texture
// game/characters/crowd/skin/cloth_array.png (TILE px square a garment, the garments one under the other in wardrobe.json
// order; imported by Godot as a Texture2DArray). Each layer keeps only what the pack drew of the cloth, never its colour:
//   r  the diffuse luma over its median (0.5 is the median, softened toward 0.5 by DETAIL_K): the weave, seams, folds
//      and shading the maker painted; the colour comes from the look row (crowd_body.gdshaderinc cloth)
//   g, b  the normal's x and y (0.5 flat): the pack's normal map when it has one, else a soft one from the diffuse luma
//      (its fine high pass), so every garment gets relief
//   a  the occlusion the maker painted (the diffuse luma's large scale darkening under its median), 255 none
// Round 2b: per row (wardrobe.json cloth) detail, bump and ao strengths, erase rects (a maker's logo) and second rects
// (a tie: alpha SECOND_A, drawn in the look's scarf colour); the median is taken over the garment's UV islands only.
// A garment's vertices carry its layer (wardrobe order + 1) in the slot colour's green (mh_dress_blender.py paint_slot);
// 0 is no layer (the code folds). Needs the packs unzipped by tools/characters/mh_dress.mjs.
// usage: node tools/characters/mh_cloth.mjs [--help]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, 'tools/characters/cache/clothes');
const OUT = 'game/characters/crowd/skin/cloth_array.png';
// round 3: each layer's UV frame (uvFrame) for the shader's cloth_uv
const FRAMES = 'game/characters/crowd/skin/cloth_array.json';
export const TILE = 512;
// how much of the pack's luma contrast is kept (0 none, 1 all): a printed pattern or a coloured panel is luma too.
// Round 2 (owner: the trousers read as fuzzy carpet at 0.55): a row's cloth.detail sets its own, this is the default
export const DETAIL_K = 0.3;
// the slope of the normal made from the luma (no normal map in the pack)
export const BUMP_K = 2.2;
// a row's cloth.bump (0..1) scales its normal (the pack's or the luma's); cloth.ao (0..1) the painted occlusion's depth
export const BUMP_DEFAULT = 1;
export const AO_DEFAULT = 0.45;
// a row's cloth.second rects (a tie on its shirt) are drawn in the look's scarf colour: their alpha is SECOND_A (the
// occlusion never goes this low: 1 - ao, ao 1 at most, is 0 only for a full black; it is kept at 0.1 or more)
export const SECOND_A = 8;
export const USAGE = 'usage: node tools/characters/mh_cloth.mjs [--help]';
// round 5 (owner on the white blob shoes and the flat recoloured cloth): a second array of the pack's own albedo (RGB,
// sRGB), one layer a garment in the same order; a row's cloth.keep (0..1) is how much of it the crowd draws, the
// look colour a subtle tint over it (crowd_body.gdshaderinc). Unpainted texels and erased rects take the mean colour.
const ALBEDO_OUT = 'game/characters/crowd/skin/cloth_albedo.png';
// round 5: cloth.fabric (0..1) lays a procedural cotton twill over a near flat pack map (the shorts): a faint
// heather, slubs and a 2/1 twill diagonal (round 6: the broad mottle read as stains, now faint), in the luma (so the detail and the luma normal carry it)
export const TWILL_TEXELS = 3;

/** {diffuse, normal} files of a garment folder (its .mhmat `diffuseTexture`, `normalmapTexture`). */
export function mapsOf(dir) {
  const mat = fs.readdirSync(dir).find((f) => f.endsWith('.mhmat'));
  if (!mat) return {};
  const t = fs.readFileSync(path.join(dir, mat), 'utf8');
  const pick = (k) => { const m = new RegExp(`^${k}\\s+(\\S+)`, 'm').exec(t); return m && fs.existsSync(path.join(dir, m[1])) ? path.join(dir, m[1]) : null; };
  // P2-712 run 4: an authored garment paints its own occlusion (aomapTexture, grey) from its relief
  return { diffuse: pick('diffuseTexture'), normal: pick('normalmapTexture'), ao: pick('aomapTexture') };
  // (a bumpTexture is a height map: toigo's tee paints its rib bands there; the luma's own normal stands in for it)
}

/** The garment folder of a wardrobe row in the cache (the pack, or its _cc0 copy). */
export function dirOf(r) {
  // P2-712: the garments authored in this repo (mh_dress.mjs --author, pack 'kalesh') carry their own maps
  if (r.pack === 'kalesh') {
    const d = path.join(ROOT, 'tools/characters/authored/clothes', r.asset);
    return fs.existsSync(d) ? d : null;
  }
  for (const p of [r.pack, `${r.pack}_cc0`]) {
    const d = path.join(CACHE, p, 'clothes', r.asset);
    if (fs.existsSync(d)) return d;
  }
  return null;
}

/** The texels a garment's UV islands cover (1) in an n x n mask, from its .obj (rows top down: v 1 is row 0), grown by
 * `grow` texels: the pack's background (unused UV space, painted any colour: mindfront's trousers are orange) is never
 * the cloth's median. */
export function uvMask(objText, n, grow = 2) {
  const vt = [];
  const mask = new Uint8Array(n * n);
  for (const line of objText.split('\n')) {
    if (line.startsWith('vt ')) {
      const [, u, v] = line.trim().split(/\s+/).map(Number);
      vt.push([u * n, (1 - v) * n]);
    } else if (line.startsWith('f ')) {
      const ids = line.trim().split(/\s+/).slice(1).map((t) => Number(t.split('/')[1]) - 1);
      if (ids.some((i) => !(i >= 0))) continue;
      for (let k = 1; k + 1 < ids.length; k++) tri(vt[ids[0]], vt[ids[k]], vt[ids[k + 1]]);
    }
  }
  function tri(a, b, c) {
    if (!a || !b || !c) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - grow);
    const x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + grow);
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - grow);
    const y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + grow);
    const e = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const area = e(a, b, c[0], c[1]);
    if (Math.abs(area) < 1e-9) return;
    const sg = Math.sign(area);
    const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        // inside, or within `grow` texels of an edge
        const d = Math.min(e(a, b, px, py) * sg / len(a, b), e(b, c, px, py) * sg / len(b, c), e(c, a, px, py) * sg / len(c, a));
        if (d >= -grow) mask[y * n + x] = 1;
      }
    }
  }
  return mask;
}

/** (Round 3) A garment's UV frame from its .obj: {m} the metres one UV unit spans on the cloth (the .obj is in
 * decimetres; sqrt of the 3D area over the UV area) and {up} the unit UV direction (u, 1 - v: Godot's UV) in which the
 * garment's height rises most (the UV gradient of the .obj's y, summed over the faces by area), so a pattern laid in
 * UV runs down the garment and bends with its cut (crowd_body.gdshaderinc cloth_pattern). */
export function uvFrame(objText) {
  const v = [];
  const vt = [];
  let area3 = 0;
  let areaUv = 0;
  let gx = 0;
  let gy = 0;
  for (const line of objText.split('\n')) {
    if (line.startsWith('v ')) v.push(line.trim().split(/\s+/).slice(1, 4).map(Number));
    else if (line.startsWith('vt ')) { const [, u, w] = line.trim().split(/\s+/).map(Number); vt.push([u, 1 - w]); }
    else if (line.startsWith('f ')) {
      const ids = line.trim().split(/\s+/).slice(1).map((t) => t.split('/').map((x) => Number(x) - 1));
      for (let k = 1; k + 1 < ids.length; k++) {
        const [a, b, c] = [ids[0], ids[k], ids[k + 1]];
        const P = [v[a[0]], v[b[0]], v[c[0]]];
        const T = [vt[a[1]], vt[b[1]], vt[c[1]]];
        if (P.some((x) => !x) || T.some((x) => !x)) continue;
        const e1 = P[1].map((x, i) => x - P[0][i]);
        const e2 = P[2].map((x, i) => x - P[0][i]);
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const a3 = Math.hypot(...cr) / 2;
        const t1 = [T[1][0] - T[0][0], T[1][1] - T[0][1]];
        const t2 = [T[2][0] - T[0][0], T[2][1] - T[0][1]];
        const det = t1[0] * t2[1] - t1[1] * t2[0];
        const au = Math.abs(det) / 2;
        if (au < 1e-12 || a3 < 1e-12) continue;
        area3 += a3;
        areaUv += au;
        // grad y in UV: [t1; t2] g = [dy1; dy2]
        const dy1 = e1[1];
        const dy2 = e2[1];
        const g = [(dy1 * t2[1] - dy2 * t1[1]) / det, (t1[0] * dy2 - t2[0] * dy1) / det];
        const gl = Math.hypot(g[0], g[1]) || 1;
        gx += (g[0] / gl) * au;
        gy += (g[1] / gl) * au;
      }
    }
  }
  const m = areaUv > 0 ? Math.sqrt(area3 / areaUv) * 0.1 : 1;
  const l = Math.hypot(gx, gy) || 1;
  return { m, up: [gx / l, gy / l] };
}

function blur(src, n, rad) {
  const tmp = new Float32Array(n * n);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    let s = 0;
    for (let x = -rad; x <= rad; x++) s += src[y * n + Math.min(n - 1, Math.max(0, x))];
    for (let x = 0; x < n; x++) {
      tmp[y * n + x] = s / (2 * rad + 1);
      s += src[y * n + Math.min(n - 1, x + rad + 1)] - src[y * n + Math.max(0, x - rad)];
    }
  }
  for (let x = 0; x < n; x++) {
    let s = 0;
    for (let y = -rad; y <= rad; y++) s += tmp[Math.min(n - 1, Math.max(0, y)) * n + x];
    for (let y = 0; y < n; y++) {
      out[y * n + x] = s / (2 * rad + 1);
      s += tmp[Math.min(n - 1, y + rad + 1) * n + x] - tmp[Math.max(0, y - rad) * n + x];
    }
  }
  return out;
}

/** (Round 5) A seeded value noise in [0, 1] at `cell` texels (tiles every n texels when cell divides n). */
function valueNoise(n, cell, seed) {
  const g = Math.max(1, Math.round(n / cell));
  const h = (x, y) => { let k = ((x % g) * 374761393 + (y % g) * 668265263 + seed * 2147483647) | 0; k = (k ^ (k >>> 13)) * 1274126177; return ((k ^ (k >>> 16)) >>> 0) / 4294967295; };
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * g;
      const fy = (y / n) * g;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
      const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
      out[y * n + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** (Round 5) The cotton twill luma factor (about 1, +-k/2) of an n x n tile: heather, slub and a diagonal twill rib. */
export function twill(n, k) {
  const big = valueNoise(n, 24, 1);
  const mid = valueNoise(n, 6, 2);
  const slub = valueNoise(n, 2, 3);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      // the rib: a soft wave across the diagonal, two up and one down
      const t = ((x + y) % TWILL_TEXELS) / TWILL_TEXELS;
      const rib = 0.5 + 0.5 * Math.cos(t * Math.PI * 2);
      // round 6 (the shorts read as stained): the broad mottle nearly gone; the rib faint, since its 3 texel period
      // aliases into dark blotches at 1.5 m (6 mm a period at the shorts' 2 mm texel); the slubs carry the cotton
      const v = 0.05 * (big[i] - 0.5) + 0.1 * (mid[i] - 0.5) + 0.3 * (slub[i] - 0.5) + 0.1 * (rib - 0.5);
      out[i] = 1 + v * k * 2;
    }
  }
  return out;
}

/** (Round 5) The pack's own albedo layer (RGBA, n x n): painted texels as drawn, the rest and the erased rects the
 * painted texels' mean colour (no orange background or maker logo bleeds into the mips). */
export function albedoLayer(dif, n, opt = {}, mask = null) {
  const paint = new Uint8Array(n * n);
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let cnt = 0;
  for (let i = 0; i < n * n; i++) {
    const l = (0.2126 * dif[i * 4] + 0.7152 * dif[i * 4 + 1] + 0.0722 * dif[i * 4 + 2]) / 255;
    if (dif[i * 4 + 3] >= 128 && l > 0.015 && (!mask || mask[i] === 1)) { paint[i] = 1; sr += dif[i * 4]; sg += dif[i * 4 + 1]; sb += dif[i * 4 + 2]; cnt++; }
  }
  const mean = cnt ? [sr / cnt, sg / cnt, sb / cnt].map(Math.round) : [128, 128, 128];
  for (const [x0, y0, x1, y1] of opt.erase || []) {
    for (let y = Math.floor(y0 * n); y < Math.ceil(y1 * n); y++) for (let x = Math.floor(x0 * n); x < Math.ceil(x1 * n); x++) paint[y * n + x] = 0;
  }
  const out = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const src = paint[i] ? [dif[i * 4], dif[i * 4 + 1], dif[i * 4 + 2]] : mean;
    out[i * 4] = src[0]; out[i * 4 + 1] = src[1]; out[i * 4 + 2] = src[2]; out[i * 4 + 3] = 255;
  }
  return { data: out, mean };
}

/**
 * (P2-712 run 3) A crisp cotton plain weave's luma factor (about 1, +-k/2) of an n x n tile, for a garment authored in
 * metres (2 m a UV unit, 2 mm a texel at 1024): the threads are far under a texel, so what shows is the yarn's slub
 * as thin streaks along the warp (the UV's v, the garment's up) and fainter along the weft, never round blobs (the
 * twill's 2 texel slub read as knit fuzz on the kurta at 2 m).
 */
export function plainWeave(n, k) {
  const warp = stretched(n, 1, 20, 7);
  const weft = stretched(n, 14, 1, 8);
  const broad = valueNoise(n, 32, 9);
  const out = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) out[i] = 1 + (0.55 * (warp[i] - 0.5) + 0.25 * (weft[i] - 0.5) + 0.2 * (broad[i] - 0.5)) * k * 2;
  return out;
}

/** A seeded value noise of cells cx x cy texels (each row of cells its own random offset along the long axis). */
function stretched(n, cx, cy, seed) {
  const gx = Math.max(1, Math.round(n / cx));
  const gy = Math.max(1, Math.round(n / cy));
  const h = (x, y) => { let q = ((((x % gx) + gx) % gx) * 374761393 + (((y % gy) + gy) % gy) * 668265263 + seed * 2147483647) | 0; q = (q ^ (q >>> 13)) * 1274126177; return ((q ^ (q >>> 16)) >>> 0) / 4294967295; };
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const fx = x / cx;
      const fy = y / cy + (cx === 1 ? h(x, 9999) : 0);
      const gxi = cy === 1 ? x / cx + h(9999, y) : fx;
      const x0 = Math.floor(gxi);
      const y0 = Math.floor(fy);
      const tx = gxi - x0;
      const ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
      const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
      out[y * n + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** One layer (RGBA, n x n) from the diffuse's raw RGBA and the normal map's raw RGBA or null; `opt` a wardrobe row's
 * cloth {detail, bump, ao, erase} and `mask` its UV islands (uvMask) or null. */
export function layer(dif, nrm, n, opt = {}, mask = null, aoMap = null) {
  const detailK = opt.detail ?? DETAIL_K;
  const bumpK = opt.bump ?? BUMP_DEFAULT;
  const aoK = opt.ao ?? AO_DEFAULT;
  const lum = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) lum[i] = (0.2126 * dif[i * 4] + 0.7152 * dif[i * 4 + 1] + 0.0722 * dif[i * 4 + 2]) / 255;
  const paint = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) paint[i] = dif[i * 4 + 3] >= 128 && lum[i] > 0.015 && (!mask || mask[i] === 1) ? 1 : 0;
  const painted = (i) => paint[i] === 1;
  // the median of the painted texels: a pack's unused UV space is black or transparent (or outside the UV islands)
  const used = [];
  for (let i = 0; i < n * n; i++) if (painted(i)) used.push(lum[i]);
  used.sort((p, q) => p - q);
  const med = Math.max(used.length ? used[used.length >> 1] : 0.5, 1e-3);
  // a maker's logo (no brand on any piece, STYLE_BIBLE): its rects take the median, so no trace is left in the
  // detail, the normal made from the luma or the occlusion
  const second = new Uint8Array(n * n);
  for (const [x0, y0, x1, y1] of opt.second || []) {
    for (let y = Math.floor(y0 * n); y < Math.ceil(y1 * n); y++) {
      for (let x = Math.floor(x0 * n); x < Math.ceil(x1 * n); x++) if (paint[y * n + x]) second[y * n + x] = 1;
    }
  }
  // the background reads as the median in the blurs, so an island's edge is not darkened or lit by it
  for (let i = 0; i < n * n; i++) if (!paint[i]) lum[i] = med;
  const erased = new Uint8Array(n * n);
  for (const [x0, y0, x1, y1] of opt.erase || []) {
    for (let y = Math.floor(y0 * n); y < Math.ceil(y1 * n); y++) {
      for (let x = Math.floor(x0 * n); x < Math.ceil(x1 * n); x++) { lum[y * n + x] = med; erased[y * n + x] = 1; }
    }
  }
  if (opt.fabric) {
    const f = opt.weave === 'plain' ? plainWeave(n, opt.fabric) : twill(n, opt.fabric);
    for (let i = 0; i < n * n; i++) if (paint[i]) lum[i] *= f[i];
  }
  // P2-712 run 3: `normalBlur` (texels, default 2) softens the luma the normal is made from: an authored garment's
  // drape is a gentle 8 bit gradient, and differences of its steps made blocky plateaus of shading at 2 m
  const fine = blur(lum, n, opt.normalBlur ?? 2);
  const broad = blur(lum, n, 24);
  const out = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      // unused texels stay neutral, so the mips do not darken an island's edge
      if (!painted(i)) {
        out[i * 4] = 128; out[i * 4 + 1] = 128; out[i * 4 + 2] = 128; out[i * 4 + 3] = 255;
        continue;
      }
      const ratio = Math.min(1.45, Math.max(0.55, 1 + (lum[i] / med - 1) * detailK));
      out[i * 4] = Math.max(0, Math.min(255, Math.round(ratio * 0.5 * 255)));
      let nx;
      let ny;
      if (nrm && !erased[i]) {
        nx = nrm[i * 4] / 255 - 0.5;
        ny = nrm[i * 4 + 1] / 255 - 0.5;
      } else {
        // round 6: the fabric's normal from the softened luma too (the raw twill's rib aliased into blotches)
        const src = fine;
        const h = (xx, yy) => src[Math.min(n - 1, Math.max(0, yy)) * n + Math.min(n - 1, Math.max(0, xx))] / med;
        nx = (h(x - 1, y) - h(x + 1, y)) * BUMP_K * 0.5;
        ny = (h(x, y + 1) - h(x, y - 1)) * BUMP_K * 0.5;
      }
      out[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((nx * bumpK + 0.5) * 255)));
      out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((ny * bumpK + 0.5) * 255)));
      // P2-712 run 4: a painted occlusion map (the folds' valleys) in place of the luma's broad darkening
      const occ = aoMap ? aoMap[i * 4] / 255 : Math.min(1, broad[i] / med);
      const ao = Math.max(0.1, Math.min(1, 1 - aoK + aoK * occ));
      out[i * 4 + 3] = second[i] ? SECOND_A : Math.round(ao * 255);
    }
  }
  return { data: out, median: med };
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log(USAGE); return; }
  const sharp = require('sharp');
  const w = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/wardrobe.json'), 'utf8'));
  const items = w.items || [];
  const all = Buffer.alloc(TILE * TILE * 4 * items.length);
  const alb = Buffer.alloc(TILE * TILE * 4 * items.length);
  const frames = [];
  for (let s = 0; s < items.length; s++) {
    const r = items[s];
    const dir = dirOf(r);
    const maps = dir ? mapsOf(dir) : {};
    if (!maps.diffuse) { console.log(`mh_cloth: failed (no diffuse map for ${r.id}; run tools/characters/mh_dress.mjs first)`); process.exit(1); }
    const dif = await sharp(maps.diffuse).ensureAlpha().resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
    const nrm = maps.normal ? await sharp(maps.normal).ensureAlpha().resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer() : null;
    const aoMap = maps.ao ? await sharp(maps.ao).ensureAlpha().resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer() : null;
    const obj = fs.readdirSync(dir).find((f) => f.endsWith('.obj'));
    const mask = obj ? uvMask(fs.readFileSync(path.join(dir, obj), 'utf8'), TILE) : null;
    const l = layer(dif, nrm, TILE, r.cloth || {}, mask, aoMap);
    const fr = obj ? uvFrame(fs.readFileSync(path.join(dir, obj), 'utf8')) : { m: 1, up: [0, -1] };
    // round 5: keep (the pack albedo's share) and pattern (a shirt's UV suits the look's stripes and checks: rows whose
    // channels name top2; a tee or trousers stay plain)
    frames.push({ id: r.id, m: Number(fr.m.toFixed(4)), up: fr.up.map((x) => Number(x.toFixed(4))), keep: Number((r.cloth?.keep ?? 0).toFixed(3)), pattern: (r.channels || []).includes('top2') });
    l.data.copy(all, s * TILE * TILE * 4);
    albedoLayer(dif, TILE, r.cloth || {}, mask).data.copy(alb, s * TILE * TILE * 4);
    console.log(`cloth ${s + 1} ${r.id}: ${path.basename(maps.diffuse)}${maps.normal ? ` + ${path.basename(maps.normal)}` : ' (normal from the luma)'}${maps.ao ? ` + ${path.basename(maps.ao)}` : ''}, median luma ${l.median.toFixed(3)}`);
  }
  await sharp(all, { raw: { width: TILE, height: TILE * items.length, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(ROOT, OUT));
  await sharp(alb, { raw: { width: TILE, height: TILE * items.length, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(ROOT, ALBEDO_OUT));
  for (const o of [OUT, ALBEDO_OUT]) {
    const imp = `${path.join(ROOT, o)}.import`;
    // P2-712 run 3: high quality (BPTC): the default S3TC kept 5 bits of a smooth garment's luma, which read as
    // blocky 4 x 4 plateaus of shade on the authored kurta at 2 m
    const txt = fs.existsSync(imp) ? fs.readFileSync(imp, 'utf8') : '';
    if (!txt.includes(`slices/vertical=${items.length}\n`) || !txt.includes('compress/high_quality=true')) {
      fs.writeFileSync(imp, `[remap]\n\nimporter="2d_array_texture"\ntype="CompressedTexture2DArray"\n\n[params]\n\ncompress/mode=2\ncompress/high_quality=true\ncompress/lossy_quality=0.7\ncompress/hdr_compression=1\ncompress/channel_pack=0\nmipmaps/generate=true\nmipmaps/limit=-1\nslices/horizontal=1\nslices/vertical=${items.length}\n`);
    }
  }
  fs.writeFileSync(path.join(ROOT, FRAMES), `${JSON.stringify({ note: 'tools/characters/mh_cloth.mjs uvFrame: m the metres a UV unit spans, up the UV direction of the garment up (u, 1 - v); a layer each, wardrobe.json order', layers: frames }, null, 2)}\n`);
  for (const f of frames) console.log(`cloth frame ${f.id}: ${f.m} m a UV unit, up (${f.up.join(', ')}), keep ${f.keep}, pattern ${f.pattern}`);
  console.log(`mh_cloth: ${items.length} garments in ${OUT} (${TILE} x ${TILE * items.length}) and their UV frames in ${FRAMES}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
