#!/usr/bin/env node
// Wear strengths from the dated photos (P2-1000): measures the paint and the dusty foot of a prop in its reference
// photo (the boxes of WEAR_PHOTO_SAMPLES in blender_wear.mjs, fractions of the photo's crop in
// harness/data/reality_refs.json) and solves the wear numbers the bake needs to match them: how much of the dust
// colour covers the foot (foot_strength), the dust colour itself, and the paint's sun fade. Pure parts exported for
// the tests; the CLI prints every sample and the solved numbers:
//   node tools/assets/wear_photo.mjs [--root <checkout with the photos>] [--json]
//   node tools/assets/wear_photo.mjs --albedo <baked albedo png> [red|light|dark|any]   the bake's mean and saturation
// The owner photos are local only (gitignored): read them from the main checkout with --root.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const srgbToLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const hexToLin = (h) => [0, 2, 4].map((i) => srgbToLin(parseInt(String(h).replace('#', '').slice(i, i + 2), 16) / 255));
export const linToHex = (c) => `#${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, linToSrgb(v)))).toString(16).padStart(2, '0')).join('')}`;

/** HSV of an 8 bit sRGB pixel: {h 0..360, s 0..1, v 0..255}. */
export function hsv(r, g, b) {
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return { h: h < 0 ? h + 360 : h, s: mx ? d / mx : 0, v: mx };
}

/**
 * Which pixels of a box count: `red` saturated red paint, `redish` red paint under dust (less saturated), `light`
 * white or grey paint, `any` every pixel. Pure.
 */
export function keep(mode, r, g, b) {
  const { h, s, v } = hsv(r, g, b);
  const red = h < 35 || h > 335;
  if (mode === 'red') return red && s > 0.3;
  if (mode === 'redish') return red && s > 0.12;
  if (mode === 'light') return v > 120 && s < 0.25;
  if (mode === 'dark') return v < 120;
  // (P2-1001) green paint (a thela) and tyre rubber on red plastic: much darker than the paint and not red
  if (mode === 'green') return h > 80 && h < 200 && s > 0.2 && v > 30;
  if (mode === 'rubber') return v < 90 && !(red && s > 0.45);
  return true;
}

/** The mean linear colour of the kept pixels of a box ([x0, y0, x1, y1], fractions) of raw RGB data. Pure. */
export function boxMean({ data, width, height, channels = 3 }, box, mode = 'any') {
  const [x0, y0, x1, y1] = box;
  const s = [0, 0, 0]; let n = 0; let all = 0;
  for (let y = Math.round(y0 * height); y < Math.round(y1 * height); y++) {
    for (let x = Math.round(x0 * width); x < Math.round(x1 * width); x++) {
      const i = (y * width + x) * channels;
      all++;
      if (!keep(mode, data[i], data[i + 1], data[i + 2])) continue;
      for (let c = 0; c < 3; c++) s[c] += srgbToLin(data[i + c] / 255);
      n++;
    }
  }
  return { n, share: all ? n / all : 0, lin: n ? s.map((v) => v / n) : null };
}

/**
 * (P2-1001) The height in metres of a box's centre on a prop of height_m whose top and foot sit at crop y fractions
 * top and foot (the sample's `span`). Pure.
 */
export function boxHeight(box, span) {
  const [top, foot, h] = span;
  return Math.round(((foot - (box[1] + box[3]) / 2) / (foot - top)) * h * 1000) / 1000;
}

/**
 * (P2-1001) The dust veil as a straight line over height: cover c0 at the ground rising (or falling) k per metre, from
 * two measured covers at two heights; clamped at 0 above the clean height. Pure.
 */
export function veilLine(h1, c1, h2, c2) {
  const k = (c2 - c1) / (h2 - h1);
  return { veil0: Math.round((c1 - k * h1) * 1000) / 1000, veil_k: Math.round(k * 1000) / 1000 };
}

/**
 * (P2-1001) The gain (linear, per channel) that takes a baked base colour to the photo's paint: `abs` lands on the
 * photo colour; `hue` keeps the base's own luminance and takes only the photo's hue and saturation (a sunlit photo,
 * whose brightness is the sun's, not the paint's). Pure.
 */
export function gainTo(baseLin, photoLin, mode = 'abs') {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const k = mode === 'hue' ? lum(baseLin) / Math.max(1e-6, lum(photoLin)) : 1;
  return photoLin.map((v, i) => Math.round(((v * k) / Math.max(1e-6, baseLin[i])) * 1e4) / 1e4);
}

/**
 * The share s of the dust colour that turns the clean paint into the dusty foot: foot = paint (1 - s) + dust s,
 * least squares over the three linear channels, clamped to 0..1. Pure.
 */
export function coverFrom(paint, foot, dust) {
  let num = 0; let den = 0;
  for (let c = 0; c < 3; c++) { const d = dust[c] - paint[c]; num += (foot[c] - paint[c]) * d; den += d * d; }
  return den ? Math.min(1, Math.max(0, num / den)) : 0;
}

/** HSV saturation of a linear colour (in sRGB, as an eye reads it). Pure. */
export function satOf(lin) { const s = lin.map(linToSrgb); const mx = Math.max(...s); return mx ? (mx - Math.min(...s)) / mx : 0; }

/**
 * The fade number of wear_blender.py (saturation x (1 - 0.6 fade)) that takes the kit's paint (hex) to the photo's
 * paint saturation. 0 when the photo is as saturated or more. Pure.
 */
export function fadeFrom(kitHex, photoLin) {
  const r = satOf(photoLin) / Math.max(1e-6, satOf(hexToLin(kitHex)));
  return Math.min(1, Math.max(0, (1 - r) / 0.6));
}

async function readCrop(file, crop) {
  const { default: sharp } = await import('sharp');
  const m = await sharp(file).metadata();
  const c = crop || [0, 0, 1, 1];
  const ex = { left: Math.round(c[0] * m.width), top: Math.round(c[1] * m.height), width: Math.round((c[2] - c[0]) * m.width), height: Math.round((c[3] - c[1]) * m.height) };
  const { data, info } = await sharp(file).extract(ex).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

/** Measures every box of every sample. Returns [{kind, photo, boxes: {name: {n, lin, srgb}}}]. */
export async function measure(samples, root) {
  const out = [];
  for (const s of samples) {
    const f = path.join(root, s.photo);
    if (!fs.existsSync(f)) { out.push({ ...s, missing: f }); continue; }
    const img = await readCrop(f, s.crop);
    const boxes = {};
    for (const [name, [box, mode]] of Object.entries(s.boxes)) {
      const m = boxMean(img, box, mode);
      boxes[name] = { n: m.n, share: Math.round(m.share * 1000) / 1000, lin: m.lin, hex: m.lin ? linToHex(m.lin) : null, h: s.span ? boxHeight(box, s.span) : null };
    }
    out.push({ ...s, measured: boxes });
  }
  return out;
}

/** The mean colour and sRGB saturation of the kept pixels of a baked albedo (the check that the bake lands on the photo). */
export async function albedoStats(file, mode) {
  const img = await readCrop(file, null);
  const m = boxMean(img, [0, 0, 1, 1], mode);
  return { n: m.n, hex: m.lin ? linToHex(m.lin) : null, sat: m.lin ? Math.round(satOf(m.lin) * 100) / 100 : null };
}

async function main(argv) {
  const a = argv.indexOf('--albedo');
  if (a >= 0) {
    // node tools/assets/wear_photo.mjs --albedo <kind>_albedo_<state>.png [red|light|dark|any]
    const r = await albedoStats(path.resolve(argv[a + 1]), argv[a + 2] || 'red');
    console.log(`${argv[a + 1]}: ${r.n} px ${argv[a + 2] || 'red'}, mean ${r.hex}, saturation ${r.sat}`);
    return 0;
  }
  const { WEAR_PHOTO_SAMPLES } = await import('./blender_wear.mjs');
  const i = argv.indexOf('--root');
  const root = i >= 0 ? path.resolve(argv[i + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const rows = await measure(WEAR_PHOTO_SAMPLES, root);
  if (argv.includes('--json')) { console.log(JSON.stringify(rows, null, 2)); return 0; }
  for (const r of rows) {
    if (r.missing) { console.log(`${r.id}: photo missing (${r.missing}); pass --root <main checkout>`); continue; }
    const b = r.measured;
    const line = Object.entries(b).map(([k, v]) => `${k} ${v.hex} (${v.n} px)`).join(', ');
    let solved = '';
    if (b.paint?.lin && b.foot?.lin && b.dust?.lin) solved = ` -> foot cover ${coverFrom(b.paint.lin, b.foot.lin, b.dust.lin).toFixed(2)}`;
    // the fade is read on the coloured paint: the cap when the body is white (a bollard), else the body
    const col = (b.cap || b.paint)?.lin;
    if (col && r.kit) solved += `, fade ${fadeFrom(r.kit, col).toFixed(2)} (kit ${r.kit}, sat ${satOf(hexToLin(r.kit)).toFixed(2)} -> photo ${satOf(col).toFixed(2)})`;
    // (P2-1001) the veil: the dust cover of each grime box over the clean paint (or the kit colour), at its height
    const clean = b.clean?.lin || (r.kit ? hexToLin(r.kit) : null);
    for (const [k, v] of Object.entries(b)) {
      if (!/^(grime|body|base)/.test(k) || !v.lin || !clean || !b.dust?.lin) continue;
      solved += `, ${k} veil ${coverFrom(clean, v.lin, b.dust.lin).toFixed(2)}${v.h != null ? ` at ${v.h} m` : ''}`;
    }
    if (b.clean?.h != null) solved += `, clean at ${b.clean.h} m`;
    if (b.rubber) solved += `, rubber share ${b.rubber.share} (${b.rubber.hex})`;
    if (b.tape?.lin && r.tape) solved += `, tape veil ${coverFrom(hexToLin(r.tape), b.tape.lin, b.dust.lin).toFixed(2)}, sat ${satOf(b.tape.lin).toFixed(2)}`;
    console.log(`${r.id} [${r.photo}]: ${line}${solved}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
