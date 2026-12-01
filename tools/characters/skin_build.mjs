#!/usr/bin/env node
// Skin detail maps (P2-704, plan P2-697 step 5): one neutral skin detail map per sex for game/characters/skin.gdshaderinc,
// built from the CC0 MakeHuman skins packs (assets_inbox/characters_raw/makehuman_2026-11-28/packs, main checkout only;
// licences in game/data/people/mh_licences.json). The maps are on the MakeHuman base mesh's UV, the same for every body.
// usage: node tools/characters/skin_build.mjs [--size 1024] [--help]
// Writes game/characters/crowd/skin/skin_detail_m.png and skin_detail_f.png (RGBA8, imported lossless):
//   R  the young skin's detail: its luma over a blur of itself (pores, creases, knuckles, lips, the eye sockets), so no
//      colour or tone of the source survives (desaturated: the tone comes only from the dial); 0.5 is 1.0, the scale is
//      1 + (v - 0.5) * 0.5, clamped 0.8 to 1.2; a dark blob of the source (a nipple, body hair: under 0.72) reads 1.0
//   G  the old skin's detail the same way (wrinkles, spots), the age layer's albedo
//   BA the normal's x and y (tangent space, MakeHuman's map of a middle-aged man: wrinkles and folds), the age layer's
//      normal, z rebuilt in the shader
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
export const USAGE = 'usage: node tools/characters/skin_build.mjs [--size 1024] [--help]';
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
  const size = si >= 0 ? Number(args[si + 1]) : 1024;
  const sigma = size / 64;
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
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
