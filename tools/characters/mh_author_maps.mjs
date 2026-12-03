// P2-712 run 2: the maps of a garment this repo authors (tools/characters/mh_dress.mjs --author): a diffuse painted in
// the garment's own UV layout (the cylinder islands of mh_author_blender.py, layout.json) and its .mhmat, so the piece
// carries its own maps like a pack item (source ladder: never one flat colour). The colour comes from the look row;
// the diffuse holds only luma: soft drape folds (deeper toward a skirt's hem), the elbow and knee creases, the placket
// with its buttons, the band collar, the side slits' stitched edges and the hem stitches. tools/characters/mh_cloth.mjs
// turns it into the cloth array layer (its luma gives the normal and the occlusion; wardrobe.json cloth.fabric lays the
// cotton weave over it).
// Run 4 (orchestrator at 2 m: the cloth smooth like plastic, almost no folds): the luma's own normal was a few
// percent of a slope. Each garment now carries a relief height field (m) painted with the luma: soft drape folds on the
// skirt (deeper toward the hem), drag folds at the waist's sides, crosswise creases at the elbows and the cuffs'
// bunching, the pyjama's knee break, ankle bunching and waistband gathers; the stitches sunk a little. From it a normal
// map (OpenGL, like the luma normal of mh_cloth.mjs) and an occlusion map (the valleys of the folds darker), named in
// the .mhmat as normalmapTexture and aomapTexture. Every fold runs a whole number of times round its island, so the
// seam of a cylinder island does not show.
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

// seeded folds that repeat a whole number of times round a circumference `circ` (m), about `period` m apart
function ring(seed, period, circ) {
  const ph = [0, 1, 2].map((k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1 * Math.PI * 2);
  const k = [1, 0.61, 1.7].map((f) => Math.max(1, Math.round(circ / (period * f))));
  const a = [0.5, 0.3, 0.2];
  return (x, w = 0) => a.reduce((acc, ai, i) => acc + ai * Math.sin((x / circ) * 2 * Math.PI * k[i] + ph[i] + w * (i + 1)), 0);
}

// P2-804: soft value noise (0..1) on a `cell` m grid, smoothed between cells: the mottle of street dust and wear
function hash2(i, j, seed) { return ((Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453) % 1 + 1) % 1; }
export function mottle(x, y, cell, seed = 0) {
  const fx = x / cell; const fy = y / cell;
  const i = Math.floor(fx); const j = Math.floor(fy);
  const u = fx - i; const v = fy - j;
  const su = u * u * (3 - 2 * u); const sv = v * v * (3 - 2 * v);
  const a = hash2(i, j, seed); const b = hash2(i + 1, j, seed); const c = hash2(i, j + 1, seed); const d = hash2(i + 1, j + 1, seed);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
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

/**
 * P2-804 round 2: the texels of the mask in each row of box (the island's width there, less the 3 texel dilation of
 * uvMask on each side). A cylinder island narrows where its limb leaves the unwrap's axis (the kurta's elbow, the
 * pyjama's shin): there a texel spans more cloth across than along, so a relief's slope across must shrink to match.
 */
function rowWidths(mask, n, box) {
  const x0 = Math.floor(box[0] * n);
  const x1 = Math.ceil(box[2] * n);
  const w = new Int32Array(n);
  for (let y = 0; y < n; y++) {
    let c = 0;
    for (let x = x0; x < x1; x++) if (mask[y * n + x]) c++;
    w[y] = Math.max(1, c - 6);
  }
  return w;
}

/** The luma (0..1) of every texel of a kurta's layout; U (optional) takes each texel's stretch across. */
function kurtaLuma(L, H, mask, n, lay, U = null) {
  const m = lay.m;
  const isl = lay.islands;
  const body = isl.body;
  const zmax = -body.top;
  const rad = body.rad;
  const fold = folds(1, 0.11);
  const drape = folds(2, 0.19);
  const ex = extents(mask, n, body.box);
  const arcFront = Math.PI * rad;
  const circ = 2 * Math.PI * rad;
  const skirtH = ring(11, 0.12, circ);
  const fineH = ring(12, 0.05, circ);
  const chestH = ring(13, 0.17, circ);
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
        l *= 1 + 0.02 * up * drape(arc) + (z < lay.zCut ? 0.05 * (0.35 + 0.65 * t) * fold(arc + 0.02 * Math.sin(z * 9)) : 0);
        // run 4: the relief. The skirt's folds fall from the hip cut, 2 mm deep there and 7 mm at the hem, a finer
        // set riding on them; below the chest a soft drape of 1.5 mm; at the waist's sides drag folds run down and in
        // toward the hips (diagonal, 1.2 mm; run 4's 2.5 mm and the back's ripples read as a ribbed band)
        let h = 0;
        // P2-804: the skirt's folds grow in over the 5 cm under the hip cut (they started at 2 mm right at the cut: a step
        // in the relief that drew a bright ridge round the hips, part of the 'belt roll' at 2 m)
        const grow = 1 - smooth(lay.zCut - 0.05, lay.zCut, z);
        if (z < lay.zCut) h += grow * ((0.002 + 0.005 * t) * skirtH(arc, z * 3) + 0.0012 * t * fineH(arc, z * 7));
        h += 0.0015 * up * chestH(arc, z * 2) * (z < lay.zCut ? 1 - t : 1);
        const waist = Math.exp(-(((z - (lay.zCut + 0.06)) / 0.07) ** 2));
        for (const sa of sides) {
          const d = arc - sa;
          const near = Math.exp(-((d / 0.09) ** 2));
          h += 0.0012 * waist * near * Math.sin(((z + Math.abs(d) * 0.7) / 0.06) * 2 * Math.PI);
        }
        // P2-804 (critic on bench p1: 'matt creased cotton in the photo, a satin with almost no fold shadow here'): a
        // worn cotton kurta's own folds. Drag folds from each armpit falling down and in across the chest and the
        // belly (3 mm, broken along their length so no two run alike), the loose cloth's soft sag over the waist front
        // and back (2.5 mm, diagonal pairs that break up, never one ring: run 4's ring read as a belt roll) and a
        // few long creases down the front panel from the placket's foot (1.5 mm). Every term fades out at the hip cut.
        const above = smooth(lay.zCut - 0.01, lay.zCut + 0.05, z);
        const body2 = smooth(lay.zCut, lay.zCut + 0.12, z) * (1 - smooth(lay.zChest - 0.04, lay.zChest + 0.06, z));
        // the break-ups run a whole number of times round (th the angle round the body), so the back seam does not show
        const th = (arc / circ) * 2 * Math.PI;
        for (const [k, sa] of sides.entries()) {
          const d = arc - sa;
          const fan = Math.exp(-((d / 0.12) ** 2));
          // diagonal: a fold's line runs down and toward the front and back middles from the side; each fold (q's
          // whole part) its own depth from a hash, some none, so three or four read a side and never a regular chevron
          const q = (z * 0.8 + Math.sqrt(d * d + 0.03 * 0.03) * 0.9) / 0.1; // a soft |d|: no sharp crease along the side seam
          const qi = Math.floor(q);
          const qf = smooth(0, 1, q - qi);
          const depth = (a) => Math.max(0, hash2(a, k, 11) * 1.6 - 0.6);
          h += 0.0042 * body2 * fan * (depth(qi) * (1 - qf) + depth(qi + 1) * qf) * Math.sin(q * 2 * Math.PI);
        }
        // the loose cloth's soft sag over the waist: a few broken wrinkles round the body, deepest at the front
        const sag = Math.exp(-(((z - (lay.zCut + 0.1)) / 0.08) ** 2)) * above;
        // round 2: front weighted (th pi the front middle), broken round the body; 4 mm
        const breakB = (0.5 - 0.5 * Math.cos(th)) * Math.max(0, 0.55 + 0.45 * Math.sin(th * 3 + z * 9 + 0.7));
        h += 0.0032 * sag * breakB * Math.sin(((z - 0.045 * Math.cos(th) + 0.02 * Math.sin(th * 5)) / (0.06 + 0.012 * Math.sin(th * 2 + 0.5))) * 2 * Math.PI);
        // P2-804 round 2 (critic: 'smooth back, faint waist'): the back's own folds. Soft folds fall from each shoulder
        // blade down and in toward the small of the back (3 mm, broken along their length by a hash), and the loose
        // cloth sags over the small of the back in two or three broken wrinkles (2.5 mm); th 0 is the back middle
        const backW = Math.max(0, Math.cos(th)) ** 1.5;
        const bq = (th * 7 + 0.9 * Math.sin(z * 6 + th * 2)) / (2 * Math.PI);
        const bqi = Math.floor(bq);
        const bf = smooth(0, 1, bq - bqi);
        // (the fold's index taken round the 7, so the back seam at th 0 and 2 pi meets the same fold)
        const bdep = (a) => Math.max(0, hash2(((a % 7) + 7) % 7, 9, 29) * 1.6 - 0.5);
        h += 0.003 * backW * body2 * (bdep(bqi) * (1 - bf) + bdep(bqi + 1) * bf) * Math.sin(bq * 2 * Math.PI);
        const lowBack = Math.exp(-(((z - (lay.zCut + 0.14)) / 0.07) ** 2)) * above * backW;
        h += 0.0025 * lowBack * Math.max(0, Math.sin(th * 2 + 0.6) * 0.5 + 0.6) * Math.sin(((z + 0.03 * Math.sin(th * 3)) / 0.055) * 2 * Math.PI);
        const frontC = Math.exp(-(((arc - arcFront) / 0.12) ** 2)) * above * (1 - smooth(zNeckFront - 0.3, zNeckFront - 0.24, z));
        const fq = (arc - arcFront) / 0.05 + 0.3 * Math.sin(z * 13);
        const fqi = Math.floor(fq);
        const fdepth = (a) => Math.max(0, hash2(a, 7, 13) * 1.8 - 0.8);
        h += 0.0013 * frontC * (fdepth(fqi) * (1 - smooth(0, 1, fq - fqi)) + fdepth(fqi + 1) * smooth(0, 1, fq - fqi)) * Math.sin(fq * 2 * Math.PI);
        // the band collar: a 3 cm band at the neck edge (the top edge where it is the neckline), stitched at its foot
        // P2-715: a kameez (no collar) has a narrow neck facing instead, stitched 1 cm in from the edge
        if (zTop > lay.zChest + 0.1 && !lay.collarH) {
          const dz = zTop - z;
          if (dz < 0.012) l *= 0.97;
          l *= stitch(dz - 0.01, arc);
        } else if (zTop > lay.zChest + 0.1) {
          const dz = zTop - z;
          if (dz < 0.03) l *= 0.95;
          l *= stitch(dz - 0.028, arc);
        }
        // the placket: 3.2 cm wide from the neckline 26 cm down, stitched round, three buttons
        const da = arc - arcFront;
        if (lay.placketRows !== 0 && z > zNeckFront - 0.26 && z < zNeckFront + 0.02) {
          if (Math.abs(da) < 0.016) l *= 0.965;
          l *= stitch(Math.abs(da) - 0.014, z);
          for (const bz of [0.05, 0.12, 0.19]) {
            const r = Math.hypot(da, z - (zNeckFront - bz));
            if (r < 0.0055) l *= 0.72 + 0.18 * (r / 0.0055);
            else if (r < 0.0068) l *= 1.08;
          }
        }
        if (lay.placketRows !== 0 && Math.abs(z - (zNeckFront - 0.26)) < 0.0012 && Math.abs(da) < 0.014) l *= stitch(0, da);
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
        // P2-804 wear with a cause (critic: 'spotless at 3 m; the photo is dusty and creased'): street dust settled on
        // the skirt's lowest 12 cm (mottled, never a band), a day's grime on the collar band's top edge, and a faint
        // dull patch where the hands wipe the front below the waist
        // round 2 (critic: 'the hem dust did not read at 1.5 m'): 13 percent at the hem over 16 cm (the shader adds the
        // dust's warm colour by height, crowd_body.gdshaderinc)
        if (z < lay.zCut) l *= 1 - 0.13 * (1 - smooth(0.0, 0.16, dh)) * (0.4 + 0.6 * mottle(arc, z, 0.035, 3));
        if (zTop > lay.zChest + 0.1 && zTop - z < 0.012) l *= 1 - 0.06 * (0.5 + 0.5 * mottle(arc, z, 0.02, 4));
        const wipe = Math.exp(-(((arc - arcFront) / 0.1) ** 2) - (((z - (lay.zCut - 0.05)) / 0.08) ** 2));
        l *= 1 - 0.04 * wipe * mottle(arc, z, 0.04, 5);
        H[i] = h;
      } else {
        for (const key of ['sleeve_l', 'sleeve_r']) {
          const s = isl[key];
          if (!s || u < s.box[0] - 0.005 || u > s.box[2] + 0.005 || v < s.box[1] - 0.005 || v > s.box[3] + 0.005) continue;
          const sx = extents.cache?.[key] || (extents.cache = { ...(extents.cache || {}), [key]: extents(mask, n, s.box) })[key];
          const around = (u - s.box[0]) * m;
          const along = (v - s.box[1]) * m;
          const end = sx.bot[x] >= 0 ? (sx.bot[x] / n - s.box[1]) * m : along;
          const rw = rowWidths.cache?.[key] || (rowWidths.cache = { ...(rowWidths.cache || {}), [key]: rowWidths(mask, n, s.box) })[key];
          if (U) U[i] = Math.max(1, Math.min(3, (2 * Math.PI * s.rad) / (rw[y] * (m / n))));
          // the elbow: soft crosswise creases 22 to 34 cm down the sleeve, strongest on its inner side
          const e = smooth(0.2, 0.26, along) * (1 - smooth(0.32, 0.38, along));
          const inner = 0.6 + 0.4 * Math.cos((around / (2 * Math.PI * s.rad)) * 2 * Math.PI);
          // P2-804 round 2 (critic: 'bright hard-edged ladder-like pale patches on the forearm at 1.5 m'): the creases
          // were a half-wave max(0, sin) 2.8 mm deep every 2.8 cm, a slope past the normal's clamp with a kink at each
          // edge, so each crease drew a flat bright bar with a hard edge. Now a smooth valley (1 - cos) every 3.6 cm,
          // each crease its own depth from a hash (some none), bending a little round the arm
          const sc0 = 2 * Math.PI * s.rad;
          const cq = (along - 0.2) / 0.045 + 0.45 * Math.sin((around / sc0) * 2 * Math.PI * 2) + 0.2 * Math.sin((around / sc0) * 2 * Math.PI * 3 + along * 40);
          const cqi = Math.floor(cq);
          const cf = smooth(0, 1, cq - cqi);
          const cdep = (a) => Math.max(0, hash2(a, key === 'sleeve_l' ? 3 : 4, 23) * 1.6 - 0.6);
          const crease = (cdep(cqi) * (1 - cf) + cdep(cqi + 1) * cf) * (0.5 - 0.5 * Math.cos(cq * 2 * Math.PI));
          l *= 1 - 0.05 * e * inner * crease;
          l *= 1 + 0.02 * folds(3, 0.07)(around + along * 0.3);
          // run 4: the relief: the elbow's crosswise creases (1.2 mm on the inner side), soft folds along the sleeve
          // and the cuff's bunching 4 to 14 cm above the end
          const sc = 2 * Math.PI * s.rad;
          // P2-804: each cuff ring its own depth (a hash, smoothly blended ring to ring), so the bunching breaks
          const cuffR = (q, sd) => { const qi = Math.floor(q); const f = smooth(0, 1, q - qi); const d = (a) => Math.max(0, hash2(a, sd, 19) * 1.5 - 0.4); return d(qi) * (1 - f) + d(qi + 1) * f; };
          const bunch = smooth(end - 0.16, end - 0.1, along) * (1 - smooth(end - 0.05, end - 0.03, along));
          H[i] = -0.0026 * e * inner * crease + 0.0015 * ring(key === 'sleeve_l' ? 21 : 22, 0.06, sc)(around, along * 4)
            + 0.0012 * bunch * cuffR(along / 0.03, key === 'sleeve_l' ? 5 : 6)
              * Math.sin(along * 2 * Math.PI / 0.03 + 1.5 * Math.sin((around / sc) * 2 * Math.PI * 3));
          // P2-804: the elbow's creases deeper (2.8 mm on the inner side, the photo's creased elbows) and twist folds
          // spiralling down the forearm (1.5 mm), a whole number of times round the sleeve
          const twist = smooth(0.3, 0.36, along) * (1 - smooth(end - 0.14, end - 0.1, along));
          H[i] += 0.0015 * twist * Math.sin((around / sc) * 2 * Math.PI * 2 + along * 2 * Math.PI / 0.11);
          // the cuff: the turned band and its stitch 2 cm from the end
          if (end - along < 0.028) l *= 0.96;
          l *= stitch(end - along - 0.02, around);
          // P2-804: the cuff's edge greyed by the wrists (3 cm, mottled)
          l *= 1 - 0.06 * (1 - smooth(0.0, 0.03, end - along)) * (0.5 + 0.5 * mottle(around, along, 0.015, 6));
        }
      }
      L[i] = l;
    }
  }
  extents.cache = null;
  rowWidths.cache = null;
}

/** The luma of every texel of a pyjama's layout; U (optional) takes each texel's stretch across. */
function pyjamaLuma(L, H, mask, n, lay, U = null) {
  const m = lay.m;
  for (const key of ['leg_l', 'leg_r']) {
    const s = lay.islands[key];
    const ex = extents(mask, n, s.box);
    const zmax = -s.top;
    const drape = folds(key === 'leg_l' ? 4 : 5, 0.09);
    const lc = 2 * Math.PI * s.rad;
    const rw = rowWidths(mask, n, s.box);
    const legH = ring(key === 'leg_l' ? 31 : 32, 0.08, lc);
    for (let y = 0; y < n; y++) {
      for (let x = Math.floor(s.box[0] * n); x < Math.ceil(s.box[2] * n); x++) {
        const i = y * n + x;
        if (!mask[i]) continue;
        const arc = (x / n - s.box[0]) * m;
        const z = zmax - (y / n - s.box[1]) * m;
        const zTop = ex.top[x] >= 0 ? zmax - (ex.top[x] / n - s.box[1]) * m : zmax;
        const zBot = ex.bot[x] >= 0 ? zmax - (ex.bot[x] / n - s.box[1]) * m : lay.zHem;
        if (U) U[i] = Math.max(1, Math.min(3, lc / (rw[y] * (m / n))));
        let l = BASE;
        // drape: loose vertical folds, the ankle's soft bunching and the knee's break
        l *= 1 + 0.05 * drape(arc);
        // P2-804 (the bench at 3 m: the even rings read as printed stripes round the shin): each ring its own depth
        // (a hash, some none) and it fades round the leg (lp, a whole number of times round), so the bunching breaks
        const lth = (arc / lc) * 2 * Math.PI;
        const lp = 0.35 + 0.65 * Math.max(0, Math.sin(lth + (key === 'leg_l' ? 0.4 : 2.1)) * 0.6 + Math.sin(lth * 2 + z * 7) * 0.4);
        const ringAt = (q, seed) => { const qi = Math.floor(q); const f = smooth(0, 1, q - qi); const d = (a) => Math.max(0, hash2(a, seed, 17) * 1.5 - 0.5); return (d(qi) * (1 - f) + d(qi + 1) * f) * lp; };
        const ankQ = z / 0.045 + (3 * Math.sin(lth * 3)) / (2 * Math.PI);
        const kneeQ = z / 0.03 + (2 * Math.sin(lth * 4)) / (2 * Math.PI);
        const ankR = ringAt(ankQ, key === 'leg_l' ? 1 : 2);
        const kneeR = ringAt(kneeQ, key === 'leg_l' ? 3 : 4);
        const ank = 1 - smooth(zBot + 0.04, zBot + 0.18, z);
        l *= 1 - 0.04 * ank * ankR * Math.max(0, Math.sin(ankQ * 2 * Math.PI));
        const knee = Math.exp(-(((z - 0.5) / 0.05) ** 2));
        l *= 1 - 0.03 * knee * kneeR * Math.max(0, Math.sin(kneeQ * 2 * Math.PI));
        // the drawstring waistband: a 3.5 cm channel, its stitch, and the gathers it pulls 8 cm down
        const dz = zTop - z;
        if (dz < 0.035) l *= 0.94;
        l *= stitch(dz - 0.035, arc);
        const g = 1 - smooth(0.0, 0.1, dz);
        l *= 1 - 0.1 * g * Math.max(0, Math.sin(arc * 2 * Math.PI / 0.014 + Math.sin(arc * 41)));
        // the hem band and its stitch
        if (z - zBot < 0.03) l *= 0.96;
        l *= stitch(z - zBot - 0.025, arc);
        // P2-804 (critic: 'the photo's pyjama is greyed with street dust at the ankles'): dust kicked up by the feet,
        // heaviest at the hem and fading out 18 cm up, mottled in splashes; a faint grey at the knee where it creases
        const dust = 1 - smooth(0.0, 0.18, z - zBot);
        l *= 1 - 0.13 * dust * (0.35 + 0.65 * mottle(arc, z, 0.03, key === 'leg_l' ? 7 : 8));
        l *= 1 - 0.03 * knee * mottle(arc, z, 0.05, 9);
        L[i] = l;
        // run 4: the relief: long soft folds down the leg (2 mm), the ankle's bunching (1.5 mm), the knee's break
        // (1.2 mm) and the waistband's gathers (1.2 mm)
        // P2-804: the leg's long folds 3 mm and the ankle's bunching 2.5 mm (a loose cotton pyjama, not a tube)
        H[i] = 0.003 * legH(arc, z * 2)
          + 0.0025 * ank * ankR * Math.sin(ankQ * 2 * Math.PI)
          + 0.0012 * knee * kneeR * Math.sin(kneeQ * 2 * Math.PI)
          + 0.0012 * g * Math.sin(arc * 2 * Math.PI / 0.014 + Math.sin(arc * 41));
      }
    }
  }
}

/** (P2-715) The luma of a dupatta's band: a light weave, a border down both long edges and across each end (a
 * brighter woven band with a stitch line inside it), soft lengthwise folds (the band is a folded length of cloth). */
function dupattaLuma(L, H, mask, n, lay) {
  const m = lay.m;
  const s = lay.islands.band;
  const W = s.widthM;
  const len = s.lengthM;
  const along = folds(41, 0.6);
  for (let y = 0; y < n; y++) {
    for (let x = Math.floor(s.box[0] * n); x < Math.ceil(s.box[2] * n); x++) {
      const i = y * n + x;
      if (!mask[i]) continue;
      const u = Math.max(0, Math.min(W, (x / n - s.box[0]) * m));
      const v = Math.max(0, Math.min(len, (y / n - s.box[1]) * m));
      const e = Math.min(u, W - u);
      const end = Math.min(v, len - v);
      let l = BASE;
      // lengthwise folds: 4 to 5 across the band, drifting along it
      const fu = Math.sin((u / W) * Math.PI * 9 + 1.3 * along(v));
      l *= 1 + 0.06 * fu;
      // the border: 2.6 cm down each long edge and 6 cm across each end, a brighter woven band with a stitch inside
      const bd = Math.min(e - 0.026, end - 0.06);
      if (bd < 0) l *= 1.16 * (1 + 0.04 * Math.sin(v * 2 * Math.PI / 0.008));
      l *= stitch(e - 0.03, v) * stitch(end - 0.064, u);
      L[i] = l;
      H[i] = 0.0018 * fu + (bd < 0 ? 0.0004 : 0);
    }
  }
}

/** Box blur (radius r texels) of a field inside `mask` (outside texels take no part). */
function maskBlur(src, mask, n, r) {
  const tmp = new Float32Array(n * n);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0;
      let c = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < n && mask[y * n + xx]) { s += src[y * n + xx]; c++; } }
      tmp[y * n + x] = c ? s / c : 0;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0;
      let c = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < n && mask[yy * n + x]) { s += tmp[yy * n + x]; c++; } }
      out[y * n + x] = c ? s / c : 0;
    }
  }
  return out;
}

/**
 * (Run 4) The normal map (RGBA, OpenGL: x = -dH/du, y = +dH/drow, the slope in m per m) and the occlusion map (grey: a
 * fold's valley under its 2.5 cm surroundings darker, 1 mm deep about 0.88) of a relief field H (m) on an n x n layout
 * whose UV unit spans m metres. Texels outside the mask are flat and white.
 */
export function reliefMaps(H, mask, n, m, U = null) {
  const texel = m / n;
  const at = (x, y, i) => { const j = Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x)); return mask[j] ? H[j] : H[i]; };
  const normal = Buffer.alloc(n * n * 4);
  const ao = Buffer.alloc(n * n * 4);
  const around = maskBlur(H, mask, n, Math.max(2, Math.round(0.025 / texel)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let nx = 0;
      let ny = 0;
      let a = 1;
      if (mask[i]) {
        // P2-804 round 2: a soft saturation (tanh) in place of the hard clamp at 0.48: a slope past it drew a flat
        // tilted plateau with a hard edge (the forearm's bright ladder); the slope across shrinks by the island's
        // stretch there (U)
        const sat = (q) => 0.45 * Math.tanh(q / 0.45);
        nx = sat(-(at(x + 1, y, i) - at(x - 1, y, i)) / (2 * texel * (U ? U[i] : 1)));
        ny = sat((at(x, y + 1, i) - at(x, y - 1, i)) / (2 * texel));
        // round 2: the folds' valleys a little deeper in the occlusion (1 mm about 0.85), the fold that reads in a
        // flat day light
        a = Math.max(0.45, 1 - Math.max(0, around[i] - H[i]) * 150);
      }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      normal[i * 4] = Math.round((nx + 0.5) * 255);
      normal[i * 4 + 1] = Math.round((ny + 0.5) * 255);
      normal[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normal[i * 4 + 3] = 255;
      const g = Math.round(a * 255);
      ao[i * 4] = g; ao[i * 4 + 1] = g; ao[i * 4 + 2] = g; ao[i * 4 + 3] = 255;
    }
  }
  return { normal, ao };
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
  const H = new Float32Array(n * n);
  const l2 = { ...lay, m: dials.m || 2 };
  const features = lay.kind === 'dupatta' ? ['lengthwise folds', 'woven border down both edges and across the ends', 'border stitches']
    : lay.kind === 'kurta' && !lay.collarH ? ['drape folds', 'skirt folds', 'elbow creases', 'neck facing', 'side seams and slit edges', 'hem and cuff stitches']
    : lay.kind === 'kurta'
    ? ['drape folds', 'skirt folds', 'elbow creases', 'placket and 3 buttons', 'band collar', 'side seams and slit edges', 'hem and cuff stitches']
    : ['drape folds', 'knee and ankle creases', 'drawstring waistband gathers', 'hem stitches'];
  const U = new Float32Array(n * n).fill(1);
  if (lay.kind === 'kurta') kurtaLuma(L, H, mask, n, l2, U);
  else if (lay.kind === 'dupatta') dupattaLuma(L, H, mask, n, l2);
  else pyjamaLuma(L, H, mask, n, l2, U);
  // the stitches sink 0.15 mm into the relief (their luma dips 22 percent; P2-804 round 2: 0.3 mm lit each 4 mm dash's
  // edge into a dotted pale line down the slit at 3 m in the walk)
  for (let i = 0; i < n * n; i++) if (mask[i]) H[i] += Math.min(0, L[i] / BASE - 1) * 0.0007;
  const { normal, ao } = reliefMaps(H, mask, n, l2.m, U);
  const px = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const g = mask[i] ? Math.max(0, Math.min(255, Math.round(L[i] * 255))) : 0;
    px[i * 4] = g; px[i * 4 + 1] = g; px[i * 4 + 2] = g; px[i * 4 + 3] = mask[i] ? 255 : 0;
  }
  const diffuse = `${asset}_diffuse.png`;
  await sharp(px, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(dir, diffuse));
  const nrmFile = `${asset}_normal.png`;
  const aoFile = `${asset}_ao.png`;
  await sharp(normal, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(dir, nrmFile));
  await sharp(ao, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(dir, aoFile));
  fs.writeFileSync(path.join(dir, `${asset}.mhmat`), `# P2-712 authored garment (tools/characters/mh_author_maps.mjs), CC0\nname ${asset}\ndiffuseColor 1.0 1.0 1.0\nshininess 0.1\ndiffuseTexture ${diffuse}\nnormalmapTexture ${nrmFile}\naomapTexture ${aoFile}\n`);
  let hmax = 0;
  for (let i = 0; i < n * n; i++) if (mask[i]) hmax = Math.max(hmax, Math.abs(H[i]));
  return { files: [diffuse, nrmFile, aoFile, `${asset}.mhmat`], size: n, features, reliefMm: Number((hmax * 1000).toFixed(1)) };
}
