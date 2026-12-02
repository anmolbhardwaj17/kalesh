// P2-712 run 2: the maps of a garment this repo authors (tools/characters/mh_dress.mjs --author): a diffuse painted in
// the garment's own UV layout (the cylinder islands of mh_author_blender.py, layout.json) and its .mhmat, so the piece
// carries its own maps like a pack item (source ladder: never one flat colour). The colour comes from the look row;
// the diffuse holds only luma: soft drape folds (deeper toward a skirt's hem), the elbow and knee creases, the placket
// with its buttons, the band collar, the side slits' stitched edges and the hem stitches. tools/characters/mh_cloth.mjs
// turns it into the cloth array layer (its luma gives the normal and the occlusion; wardrobe.json cloth.fabric lays the
// cotton weave over it).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { uvMask } from './mh_cloth.mjs';

const require = createRequire(import.meta.url);
export const MAP_PX = 1024;
const BASE = 0.8;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a stitch line: dark dashes 4 mm long, 1.6 mm wide, centred on distance 0
const stitch = (d, along) => (Math.abs(d) < 0.0012 && (((along / 0.004) % 2) + 2) % 2 < 1.3 ? 0.78 : 1);
// seeded wave sums: soft folds of about `period` m
function folds(seed, period) {
  const ph = [0, 1, 2, 3].map((k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1 * Math.PI * 2);
  return (x) => (Math.sin((x / period) * 2 * Math.PI + ph[0]) * 0.5 + Math.sin((x / (period * 0.61)) * 2 * Math.PI + ph[1]) * 0.3
    + Math.sin((x / (period * 1.7)) * 2 * Math.PI + ph[2]) * 0.2);
}

/** The column extents (rows) of the mask inside box [x0, x1): {top[x], bot[x]} (-1 when empty). */
function extents(mask, n, box) {
  const x0 = Math.floor(box[0] * n);
  const x1 = Math.ceil(box[2] * n);
  const y0 = Math.max(0, Math.floor(box[1] * n) - 2);
  const y1 = Math.min(n, Math.ceil(box[3] * n) + 2);
  const top = new Int32Array(n).fill(-1);
  const bot = new Int32Array(n).fill(-1);
  for (let x = x0; x < x1; x++) {
    for (let y = y0; y < y1; y++) {
      if (!mask[y * n + x]) continue;
      if (top[x] < 0) top[x] = y;
      bot[x] = y;
    }
  }
  return { top, bot };
}

/** The luma (0..1) of every texel of a kurta's layout. */
function kurtaLuma(L, mask, n, lay) {
  const m = lay.m;
  const isl = lay.islands;
  const body = isl.body;
  const zmax = -body.top;
  const rad = body.rad;
  const fold = folds(1, 0.11);
  const drape = folds(2, 0.19);
  const ex = extents(mask, n, body.box);
  const arcFront = Math.PI * rad;
  const sides = [0.5 * Math.PI * rad, 1.5 * Math.PI * rad];
  // the neckline's front: the lowest top edge near the front middle
  let neckFront = -1;
  for (let x = Math.floor((body.box[0] + arcFront / m - 0.01) * n); x <= Math.ceil((body.box[0] + arcFront / m + 0.01) * n); x++) {
    if (ex.top[x] >= 0) neckFront = Math.max(neckFront, ex.top[x]);
  }
  const zNeckFront = zmax - (neckFront / n - body.box[1]) * m;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (!mask[i]) continue;
      const u = x / n;
      const v = y / n;
      let l = BASE;
      if (u <= body.box[2] + 0.005 && v <= body.box[3] + 0.005) {
        const arc = (u - body.box[0]) * m;
        const z = zmax - (v - body.box[1]) * m;
        const zTop = ex.top[x] >= 0 ? zmax - (ex.top[x] / n - body.box[1]) * m : zmax;
        const zBot = ex.bot[x] >= 0 ? zmax - (ex.bot[x] / n - body.box[1]) * m : lay.zHem;
        // drape: soft vertical folds falling from the chest, deeper on the skirt toward the hem
        const t = Math.max(0, Math.min(1, (lay.zCut - z) / (lay.zCut - lay.zHem)));
        const up = smooth(lay.zChest, lay.zCut, z);
        l *= 1 + 0.035 * up * drape(arc) + (z < lay.zCut ? 0.11 * (0.35 + 0.65 * t) * fold(arc + 0.02 * Math.sin(z * 9)) : 0);
        // the band collar: a 3 cm band at the neck edge (the top edge where it is the neckline), stitched at its foot
        if (zTop > lay.zChest + 0.1) {
          const dz = zTop - z;
          if (dz < 0.03) l *= 0.95;
          l *= stitch(dz - 0.028, arc);
        }
        // the placket: 3.2 cm wide from the neckline 26 cm down, stitched round, three buttons
        const da = arc - arcFront;
        if (z > zNeckFront - 0.26 && z < zNeckFront + 0.02) {
          if (Math.abs(da) < 0.016) l *= 0.965;
          l *= stitch(Math.abs(da) - 0.014, z);
          for (const bz of [0.05, 0.12, 0.19]) {
            const r = Math.hypot(da, z - (zNeckFront - bz));
            if (r < 0.0055) l *= 0.72 + 0.18 * (r / 0.0055);
            else if (r < 0.0068) l *= 1.08;
          }
        }
        if (Math.abs(z - (zNeckFront - 0.26)) < 0.0012 && Math.abs(da) < 0.014) l *= stitch(0, da);
        // the side seams down to the slits, the slits' turned edges and a bar tack at each slit top
        for (const sa of sides) {
          const d = arc - sa;
          if (z > lay.slitTop && z < lay.zChest - 0.08) l *= stitch(d, z) < 1 ? 0.9 : 1;
          if (z <= lay.slitTop + 0.004) { l *= stitch(Math.abs(d) - 0.009, z); if (Math.abs(d) < 0.005) l *= 0.9; }
          if (Math.abs(z - lay.slitTop) < 0.004 && Math.abs(d) < 0.012) l *= 0.82;
        }
        // the hem: the turned band a shade darker, its stitch 2 cm up
        const dh = z - zBot;
        if (z < lay.zCut && dh < 0.028) l *= 0.96;
        if (z < lay.zCut) l *= stitch(dh - 0.02, arc);
      } else {
        for (const key of ['sleeve_l', 'sleeve_r']) {
          const s = isl[key];
          if (!s || u < s.box[0] - 0.005 || u > s.box[2] + 0.005 || v < s.box[1] - 0.005 || v > s.box[3] + 0.005) continue;
          const sx = extents.cache?.[key] || (extents.cache = { ...(extents.cache || {}), [key]: extents(mask, n, s.box) })[key];
          const around = (u - s.box[0]) * m;
          const along = (v - s.box[1]) * m;
          const end = sx.bot[x] >= 0 ? (sx.bot[x] / n - s.box[1]) * m : along;
          // the elbow: soft crosswise creases 22 to 34 cm down the sleeve, strongest on its inner side
          const e = smooth(0.2, 0.26, along) * (1 - smooth(0.32, 0.38, along));
          const inner = 0.6 + 0.4 * Math.cos((around / (2 * Math.PI * s.rad)) * 2 * Math.PI);
          l *= 1 - 0.09 * e * inner * Math.max(0, Math.sin(along * 2 * Math.PI / 0.028 + 2 * Math.sin(around * 30)));
          l *= 1 + 0.03 * folds(3, 0.07)(around + along * 0.3);
          // the cuff: the turned band and its stitch 2 cm from the end
          if (end - along < 0.028) l *= 0.96;
          l *= stitch(end - along - 0.02, around);
        }
      }
      L[i] = l;
    }
  }
  extents.cache = null;
}

/** The luma of every texel of a pyjama's layout. */
function pyjamaLuma(L, mask, n, lay) {
  const m = lay.m;
  for (const key of ['leg_l', 'leg_r']) {
    const s = lay.islands[key];
    const ex = extents(mask, n, s.box);
    const zmax = -s.top;
    const drape = folds(key === 'leg_l' ? 4 : 5, 0.09);
    for (let y = 0; y < n; y++) {
      for (let x = Math.floor(s.box[0] * n); x < Math.ceil(s.box[2] * n); x++) {
        const i = y * n + x;
        if (!mask[i]) continue;
        const arc = (x / n - s.box[0]) * m;
        const z = zmax - (y / n - s.box[1]) * m;
        const zTop = ex.top[x] >= 0 ? zmax - (ex.top[x] / n - s.box[1]) * m : zmax;
        const zBot = ex.bot[x] >= 0 ? zmax - (ex.bot[x] / n - s.box[1]) * m : lay.zHem;
        let l = BASE;
        // drape: loose vertical folds, the ankle's soft bunching and the knee's break
        l *= 1 + 0.05 * drape(arc);
        const ank = 1 - smooth(zBot + 0.04, zBot + 0.18, z);
        l *= 1 - 0.07 * ank * Math.max(0, Math.sin(z * 2 * Math.PI / 0.045 + 3 * Math.sin(arc * 20)));
        const knee = Math.exp(-(((z - 0.5) / 0.05) ** 2));
        l *= 1 - 0.05 * knee * Math.max(0, Math.sin(z * 2 * Math.PI / 0.03 + 2 * Math.sin(arc * 25)));
        // the drawstring waistband: a 3.5 cm channel, its stitch, and the gathers it pulls 8 cm down
        const dz = zTop - z;
        if (dz < 0.035) l *= 0.94;
        l *= stitch(dz - 0.035, arc);
        const g = 1 - smooth(0.0, 0.1, dz);
        l *= 1 - 0.1 * g * Math.max(0, Math.sin(arc * 2 * Math.PI / 0.014 + Math.sin(arc * 41)));
        // the hem band and its stitch
        if (z - zBot < 0.03) l *= 0.96;
        l *= stitch(z - zBot - 0.025, arc);
        L[i] = l;
      }
    }
  }
}

/**
 * Paints the diffuse of an authored garment (layout.json `lay`: its islands and heights; `dials`: AUTHOR_GARMENTS row
 * with m) into `dir` with its .mhmat. Returns {files, size, features}.
 */
export async function paintMaps(dir, lay, dials) {
  const sharp = require('sharp');
  const n = MAP_PX;
  const asset = path.basename(dir);
  const objText = fs.readFileSync(path.join(dir, `${asset}.obj`), 'utf8');
  const mask = uvMask(objText, n, 3);
  const L = new Float32Array(n * n).fill(BASE);
  const l2 = { ...lay, m: dials.m || 2 };
  const features = lay.kind === 'kurta'
    ? ['drape folds', 'skirt folds', 'elbow creases', 'placket and 3 buttons', 'band collar', 'side seams and slit edges', 'hem and cuff stitches']
    : ['drape folds', 'knee and ankle creases', 'drawstring waistband gathers', 'hem stitches'];
  if (lay.kind === 'kurta') kurtaLuma(L, mask, n, l2);
  else pyjamaLuma(L, mask, n, l2);
  const px = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const g = mask[i] ? Math.max(0, Math.min(255, Math.round(L[i] * 255))) : 0;
    px[i * 4] = g; px[i * 4 + 1] = g; px[i * 4 + 2] = g; px[i * 4 + 3] = mask[i] ? 255 : 0;
  }
  const diffuse = `${asset}_diffuse.png`;
  await sharp(px, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(dir, diffuse));
  fs.writeFileSync(path.join(dir, `${asset}.mhmat`), `# P2-712 authored garment (tools/characters/mh_author_maps.mjs), CC0\nname ${asset}\ndiffuseColor 1.0 1.0 1.0\nshininess 0.1\ndiffuseTexture ${diffuse}\n`);
  return { files: [diffuse, `${asset}.mhmat`], size: n, features };
}
