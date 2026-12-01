#!/usr/bin/env node
// MakeHuman hair textures (P2-706, plan P2-697 step 7): the diffuse map of every style of game/data/people/hair.json,
// as one array texture game/characters/crowd/skin/hair_array.png (hair.json `tile` px square a style, the styles one
// under the other in hair.json order; imported by Godot as a Texture2DArray, slices/vertical = the style count).
// Each layer keeps only the strand detail and the cut: rgb the strand luma over the style's mean luma under its cards
// (0.5 is the mean, so the colour comes from looks.json hairColours and no pack colour reaches a person), alpha the
// card's cut (255 where the pack has no alpha). Texels outside the cut take the mean, so the mips do not darken the
// hair's edge. Needs the packs unzipped by tools/characters/mh_dress.mjs (tools/characters/cache/clothes/<pack>/hair).
// usage: node tools/characters/mh_hair.mjs [--help]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, 'tools/characters/cache/clothes');
const OUT = 'game/characters/crowd/skin/hair_array.png';
export const USAGE = 'usage: node tools/characters/mh_hair.mjs [--help]';

/** The diffuse texture file of a style folder (its .mhmat `diffuseTexture`). */
export function diffuseOf(dir) {
  const mat = fs.readdirSync(dir).find((f) => f.endsWith('.mhmat'));
  if (!mat) return null;
  const m = /^diffuseTexture\s+(\S+)/m.exec(fs.readFileSync(path.join(dir, mat), 'utf8'));
  return m ? path.join(dir, m[1]) : null;
}

/**
 * One layer from raw RGBA (`px`, tile x tile): rgb the luma over the mean luma under the cut, times 0.5 (clamped to
 * 255), alpha the cut; outside the cut the mean. Returns {data, mean (0..1), cut (share of texels with alpha >= 128)}.
 */
export function layer(px, n) {
  const out = Buffer.alloc(n * 4);
  let sum = 0;
  let cnt = 0;
  const hasAlpha = px.some((_, i) => i % 4 === 3 && px[i] < 250);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    lum[i] = l;
    const a = hasAlpha ? px[i * 4 + 3] : 255;
    if (a >= 128) { sum += l; cnt++; }
  }
  const mean = cnt ? sum / cnt : 0.5;
  for (let i = 0; i < n; i++) {
    const a = hasAlpha ? px[i * 4 + 3] : 255;
    const v = a >= 128 ? Math.min(255, Math.round((lum[i] / Math.max(mean, 1e-3)) * 0.5 * 255)) : 128;
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = a;
  }
  return { data: out, mean, cut: cnt / n };
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log(USAGE); return; }
  const sharp = require('sharp');
  const hair = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/hair.json'), 'utf8'));
  const T = hair.tile || 512;
  const styles = hair.styles || [];
  const all = Buffer.alloc(T * T * 4 * styles.length);
  for (let s = 0; s < styles.length; s++) {
    const h = styles[s];
    const dir = path.join(CACHE, h.pack, 'hair', h.asset);
    const file = fs.existsSync(dir) ? diffuseOf(dir) : null;
    if (!file || !fs.existsSync(file)) { console.log(`mh_hair: failed (no diffuse map for ${h.id} in ${dir}; run tools/characters/mh_dress.mjs first)`); process.exit(1); }
    const raw = await sharp(file).ensureAlpha().resize(T, T, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
    const l = layer(raw, T * T);
    l.data.copy(all, s * T * T * 4);
    console.log(`hair ${s} ${h.id}: ${path.basename(file)}, mean luma ${l.mean.toFixed(3)}, cut ${(l.cut * 100).toFixed(1)} percent of the tile`);
  }
  await sharp(all, { raw: { width: T, height: T * styles.length, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(ROOT, OUT));
  const imp = `${path.join(ROOT, OUT)}.import`;
  if (!fs.existsSync(imp) || !fs.readFileSync(imp, 'utf8').includes(`slices/vertical=${styles.length}\n`)) {
    fs.writeFileSync(imp, `[remap]\n\nimporter="2d_array_texture"\ntype="CompressedTexture2DArray"\n\n[params]\n\ncompress/mode=2\ncompress/high_quality=false\ncompress/lossy_quality=0.7\ncompress/hdr_compression=1\ncompress/channel_pack=0\nmipmaps/generate=true\nmipmaps/limit=-1\nslices/horizontal=1\nslices/vertical=${styles.length}\n`);
  }
  console.log(`mh_hair: ${styles.length} styles in ${OUT} (${T} x ${T * styles.length})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
