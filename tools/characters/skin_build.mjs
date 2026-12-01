#!/usr/bin/env node
// Skin detail maps (P2-704, plan P2-697 step 5): one neutral skin detail map per sex for game/characters/skin.gdshaderinc,
// built from the CC0 MakeHuman skins packs (assets_inbox/characters_raw/makehuman_2026-11-28/packs, main checkout only;
// licences in game/data/people/mh_licences.json). The maps are on the MakeHuman base mesh's UV, the same for every body.
// usage: node tools/characters/skin_build.mjs [--size 2048] [--help]
// Round 2: the maps keep the packs' full frequency (their native 2048 px, the ratio over a 6 px blur, so pores and fine
// creases stay; imported VRAM compressed), and a tileable micro map is drawn here for the 1.5 m view.
// Writes game/characters/crowd/skin/skin_detail_m.png and skin_detail_f.png (RGBA8):
//   R  the young skin's detail: its luma over a blur of itself (pores, creases, knuckles, lips, the eye sockets), so no
//      colour or tone of the source survives (desaturated: the tone comes only from the dial); 0.5 is 1.0, the scale is
//      1 + (v - 0.5) * 0.5, clamped 0.8 to 1.2; a dark blob of the source (a nipple, body hair: under 0.72) reads 1.0
//   G  the old skin's detail the same way (wrinkles, spots), the age layer's albedo
//   BA the normal's x and y (tangent space, MakeHuman's map of a middle-aged man at its native 2048 px: pores, wrinkles
//      and folds), z rebuilt in the shader (young skin takes part of it, old skin all of it). The cutoff3d Indian skins
//      have no normal map of their own (diffuse only), so the pore normal is mindfront's.
// and game/characters/crowd/skin/skin_micro.png (256 px, tileable, sampled at two scales on the UV): RG a micro normal
// (pores as soft pits on a jittered grid, fine crossing furrows), B the sheen's variation (roughness), A a fine albedo
// variation (pores a little darker), all wrapped so the tile has no seam.
// Sources: male cutoff of skins02 toigo_light_skin_male_bronze, female skins01 cutoff3d_indian_female_skin (never a skin
// "with genitals"); old onlytheghosts_old_eurasian_male / _female; normal mindfront_skin_male_african_middleage_NRM.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { deliveryDir } from './crowd_build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, 'tools/characters/cache/skins');
const OUT = path.join(ROOT, 'game/characters/crowd/skin');
export const USAGE = 'usage: node tools/characters/skin_build.mjs [--size 2048] [--help]';
export const MICRO = 256;
export const SOURCES = {
  m: { young: ['skins02_cc0.zip', 'skins/toigo_light_skin_male_bronze/young_lightskinned_male_diffuse_Bronze.png'], old: ['skins02_cc0.zip', 'skins/onlytheghosts_old_eurasian_male/old_eurasian_male_diffuse.png'] },
  f: { young: ['skins01_cc0.zip', 'skins/cutoff3d_indian_female_skin/indian_skin2e.png'], old: ['skins01_cc0.zip', 'skins/onlytheghosts_old_eurasian_female/old_eurasian_female_diffuse.png'] },
  normal: ['skins02_cc0.zip', 'skins/mindfront_skin_male_african_middleage/skin_male_african_middleage_NRM.png'],
};
// detail scale range and the blob cut (shares of the blurred luma)
export const LO = 0.8;
export const HI = 1.2;
export const BLOB = 0.72;

/** The encoded detail byte of a luma over its blur: 128 is 1.0, LO..HI over 0.1..0.9, a dark blob 128. */
export function encodeRatio(l, blur) {
  const r = l / Math.max(blur, 1e-3);
  if (r < BLOB) return 128;
  const c = Math.min(HI, Math.max(LO, r));
  return Math.round((0.5 + (c - 1) * 2) * 255);
}

/** The scale the shader reads back from an encoded byte (skin.gdshaderinc skin_detail). */
export function decodeRatio(b) {
  return 1 + (b / 255 - 0.5) * 0.5;
}

/** A seeded random in 0..1 (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise on an n px tile: `cells` cells a side, smooth, wrapped. */
function valueNoise(n, cells, rand) {
  const g = Array.from({ length: cells * cells }, () => rand());
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * cells;
      const fy = (y / n) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
      const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
      out[y * n + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** The micro tile's height field (n px, wrapped): pores as soft pits on a jittered grid, two crossing furrow sets, grain. */
export function microHeight(n = MICRO, seed = 704) {
  const rand = rng(seed);
  const h = new Float32Array(n * n);
  const grid = 18;
  const step = n / grid;
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      const cx = (i + 0.2 + rand() * 0.6) * step;
      const cy = (j + 0.2 + rand() * 0.6) * step;
      const r = step * (0.16 + rand() * 0.12);
      const d = 0.6 + rand() * 0.4;
      const R = Math.ceil(r * 3);
      for (let y = -R; y <= R; y++) {
        for (let x = -R; x <= R; x++) {
          const px = (Math.floor(cx) + x + n) % n;
          const py = (Math.floor(cy) + y + n) % n;
          const q = ((Math.floor(cx) + x - cx) ** 2 + (Math.floor(cy) + y - cy) ** 2) / (r * r);
          h[py * n + px] -= d * Math.exp(-q);
        }
      }
    }
  }
  // furrows: two sets of fine lines about 60 degrees apart, broken by noise (the skin's diamond pattern)
  const brk = valueNoise(n, 8, rand);
  const grain = valueNoise(n, 64, rand);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const a = Math.sin(2 * Math.PI * (u * 7 + v * 4) + brk[y * n + x] * 6);
      const b = Math.sin(2 * Math.PI * (u * -4 + v * 7) + brk[y * n + x] * 5);
      const f = Math.max(0, Math.abs(a) - 0.82) * 2.2 + Math.max(0, Math.abs(b) - 0.85) * 1.8;
      h[y * n + x] += -f * 0.5 + (grain[y * n + x] - 0.5) * 0.35;
    }
  }
  return h;
}

/** The micro map (RGBA, n px, tileable) from its height: RG the normal (strength k), B sheen variation, A albedo. */
export function microMap(n = MICRO, seed = 704) {
  const h = microHeight(n, seed);
  const sheen = valueNoise(n, 4, rng(seed + 1));
  const out = Buffer.alloc(n * n * 4);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  const k = 1.6;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const l = Math.hypot(dx, dy, 1);
      const o = (y * n + x) * 4;
      out[o] = Math.round((0.5 - (dx / l) * 0.5) * 255);
      out[o + 1] = Math.round((0.5 - (dy / l) * 0.5) * 255);
      out[o + 2] = Math.round(Math.min(1, Math.max(0, sheen[y * n + x] * 0.8 + 0.1 - Math.min(0, at(x, y)) * 0.25)) * 255);
      out[o + 3] = Math.round(Math.min(1, Math.max(0, 0.5 + at(x, y) * 0.22)) * 255);
    }
  }
  return out;
}

function unpack(zip, inner) {
  const to = path.join(CACHE, path.basename(zip, '.zip'));
  const file = path.join(to, inner);
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(to, { recursive: true });
  const r = spawnSync('unzip', ['-oq', path.join(deliveryDir(), 'packs', zip), inner, '-d', to], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(file)) throw new Error(`unzip ${zip} ${inner}: ${r.stderr || r.status}`);
  return file;
}

async function luma(file, size, sigma) {
  const img = sharp(file).removeAlpha().resize(size, size, { fit: 'fill' }).greyscale();
  const l = await img.clone().raw().toBuffer();
  const b = await img.clone().blur(sigma).raw().toBuffer();
  return { l, b };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(USAGE);
    return;
  }
  const si = args.indexOf('--size');
  const size = si >= 0 ? Number(args[si + 1]) : 2048;
  const sigma = size / 340;
  fs.mkdirSync(OUT, { recursive: true });
  const nrm = await sharp(unpack(...SOURCES.normal)).removeAlpha().resize(size, size, { fit: 'fill' }).raw().toBuffer();
  for (const sex of ['m', 'f']) {
    const y = await luma(unpack(...SOURCES[sex].young), size, sigma);
    const o = await luma(unpack(...SOURCES[sex].old), size, sigma);
    const out = Buffer.alloc(size * size * 4);
    let sumY = 0;
    let sumO = 0;
    for (let i = 0; i < size * size; i++) {
      out[i * 4] = encodeRatio(y.l[i], y.b[i]);
      out[i * 4 + 1] = encodeRatio(o.l[i], o.b[i]);
      out[i * 4 + 2] = nrm[i * 3];
      out[i * 4 + 3] = nrm[i * 3 + 1];
      sumY += Math.abs(out[i * 4] - 128);
      sumO += Math.abs(out[i * 4 + 1] - 128);
    }
    const file = path.join(OUT, `skin_detail_${sex}.png`);
    await sharp(out, { raw: { width: size, height: size, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
    console.log(`SKIN ${sex}: ${path.relative(ROOT, file)} ${size} px, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB, mean detail young ${(sumY / size / size).toFixed(1)} old ${(sumO / size / size).toFixed(1)} (bytes off 128)`);
  }
  const micro = path.join(OUT, 'skin_micro.png');
  await sharp(microMap(), { raw: { width: MICRO, height: MICRO, channels: 4 } }).png({ compressionLevel: 9 }).toFile(micro);
  console.log(`SKIN micro: ${path.relative(ROOT, micro)} ${MICRO} px tileable`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
