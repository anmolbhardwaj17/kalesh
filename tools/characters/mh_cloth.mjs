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
export const TILE = 512;
// how much of the pack's luma contrast is kept (0 none, 1 all): a printed pattern or a coloured panel is luma too
export const DETAIL_K = 0.55;
// the slope of the normal made from the luma (no normal map in the pack)
export const BUMP_K = 2.2;
export const USAGE = 'usage: node tools/characters/mh_cloth.mjs [--help]';

/** {diffuse, normal} files of a garment folder (its .mhmat `diffuseTexture`, `normalmapTexture`). */
export function mapsOf(dir) {
  const mat = fs.readdirSync(dir).find((f) => f.endsWith('.mhmat'));
  if (!mat) return {};
  const t = fs.readFileSync(path.join(dir, mat), 'utf8');
  const pick = (k) => { const m = new RegExp(`^${k}\\s+(\\S+)`, 'm').exec(t); return m && fs.existsSync(path.join(dir, m[1])) ? path.join(dir, m[1]) : null; };
  return { diffuse: pick('diffuseTexture'), normal: pick('normalmapTexture') };
}

/** The garment folder of a wardrobe row in the cache (the pack, or its _cc0 copy). */
export function dirOf(r) {
  for (const p of [r.pack, `${r.pack}_cc0`]) {
    const d = path.join(CACHE, p, 'clothes', r.asset);
    if (fs.existsSync(d)) return d;
  }
  return null;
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

/** One layer (RGBA, n x n) from the diffuse's raw RGBA and the normal map's raw RGBA or null. */
export function layer(dif, nrm, n) {
  const lum = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) lum[i] = (0.2126 * dif[i * 4] + 0.7152 * dif[i * 4 + 1] + 0.0722 * dif[i * 4 + 2]) / 255;
  // the median of the painted texels: a pack's unused UV space is black or transparent
  const used = [];
  for (let i = 0; i < n * n; i++) if (dif[i * 4 + 3] >= 128 && lum[i] > 0.015) used.push(lum[i]);
  used.sort((p, q) => p - q);
  const med = Math.max(used.length ? used[used.length >> 1] : 0.5, 1e-3);
  const fine = blur(lum, n, 2);
  const broad = blur(lum, n, 24);
  const out = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      // unused texels stay neutral, so the mips do not darken an island's edge
      if (!(dif[i * 4 + 3] >= 128 && lum[i] > 0.015)) {
        out[i * 4] = 128; out[i * 4 + 1] = 128; out[i * 4 + 2] = 128; out[i * 4 + 3] = 255;
        continue;
      }
      const ratio = Math.min(1.45, Math.max(0.55, 1 + (lum[i] / med - 1) * DETAIL_K));
      out[i * 4] = Math.max(0, Math.min(255, Math.round(ratio * 0.5 * 255)));
      let nx;
      let ny;
      if (nrm) {
        nx = nrm[i * 4] / 255 - 0.5;
        ny = nrm[i * 4 + 1] / 255 - 0.5;
      } else {
        const h = (xx, yy) => fine[Math.min(n - 1, Math.max(0, yy)) * n + Math.min(n - 1, Math.max(0, xx))] / med;
        nx = (h(x - 1, y) - h(x + 1, y)) * BUMP_K * 0.5;
        ny = (h(x, y + 1) - h(x, y - 1)) * BUMP_K * 0.5;
      }
      out[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((nx + 0.5) * 255)));
      out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((ny + 0.5) * 255)));
      const ao = Math.min(1, 0.55 + 0.45 * Math.min(1, broad[i] / med));
      out[i * 4 + 3] = Math.round(ao * 255);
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
  for (let s = 0; s < items.length; s++) {
    const r = items[s];
    const dir = dirOf(r);
    const maps = dir ? mapsOf(dir) : {};
    if (!maps.diffuse) { console.log(`mh_cloth: failed (no diffuse map for ${r.id}; run tools/characters/mh_dress.mjs first)`); process.exit(1); }
    const dif = await sharp(maps.diffuse).ensureAlpha().resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
    const nrm = maps.normal ? await sharp(maps.normal).ensureAlpha().resize(TILE, TILE, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer() : null;
    const l = layer(dif, nrm, TILE);
    l.data.copy(all, s * TILE * TILE * 4);
    console.log(`cloth ${s + 1} ${r.id}: ${path.basename(maps.diffuse)}${maps.normal ? ` + ${path.basename(maps.normal)}` : ' (normal from the luma)'}, median luma ${l.median.toFixed(3)}`);
  }
  await sharp(all, { raw: { width: TILE, height: TILE * items.length, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(ROOT, OUT));
  const imp = `${path.join(ROOT, OUT)}.import`;
  if (!fs.existsSync(imp) || !fs.readFileSync(imp, 'utf8').includes(`slices/vertical=${items.length}\n`)) {
    fs.writeFileSync(imp, `[remap]\n\nimporter="2d_array_texture"\ntype="CompressedTexture2DArray"\n\n[params]\n\ncompress/mode=2\ncompress/high_quality=false\ncompress/lossy_quality=0.7\ncompress/hdr_compression=1\ncompress/channel_pack=0\nmipmaps/generate=true\nmipmaps/limit=-1\nslices/horizontal=1\nslices/vertical=${items.length}\n`);
  }
  console.log(`mh_cloth: ${items.length} garments in ${OUT} (${TILE} x ${TILE * items.length})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
