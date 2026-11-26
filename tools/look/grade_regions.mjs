#!/usr/bin/env node
// P2-431: the grade by region of a shot. Reads a shot and its region view (harness/verify/scripts/p2431_grade.js writes
// both: the region view is the same camera drawn flat by world normal, game/debug/material_probe.gd `regionsPng`: sky
// black, upright red, up-facing green, down-facing blue, trees white) and prints per region (sky, walls = upright,
// ground = up-facing) the pixel share, the mean sRGB colour, its hue (HSV degrees of the mean colour, so a grey region
// has the hue its small cast gives it), the mean per-pixel saturation and value, plus the frame's mean value and the
// lowest 5 percent of the sky (the sky pixels nearest the bottom of the frame: hue of their mean colour and their mean
// saturation). The owner's dusk photo (harness/design/reference/owner/chandni_chowk_main/08_2026-11-18_158.jpg) is
// measured the same way on hand-drawn rectangles (REF below: open sky, the lit fronts, the wet paving).
// Use:
//   node tools/look/grade_regions.mjs table --shots <dir> --regions <dir> --tag dusk [--views a,b] [--json out.json]
//   node tools/look/grade_regions.mjs ref                     the photo's regions
//   node tools/look/grade_regions.mjs patch <png> x,y,w,h     one rectangle's mean colour, hue and value
//   node tools/look/grade_regions.mjs diff <before.json> <after.json>   frame mean value before and after per view
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const REF = {
  file: 'harness/design/reference/owner/chandni_chowk_main/08_2026-11-18_158.jpg',
  // [x, y, w, h] on the 1600 x 755 photo
  sky: [[300, 0, 460, 50], [1500, 0, 100, 35]],
  walls: [[790, 20, 680, 250], [0, 100, 180, 230]],
  ground: [[760, 560, 520, 180], [130, 620, 330, 130], [560, 430, 250, 120]],
};
export const VIEWS = ['pd01_top_sky', 'pd01_top', 'pd01_market_fp_n', 'pd01_market_fp_s', 'pd01_crossing_chowk', 'pd01_chowk_mouth_w',
  'pd01_chowk_to_fort', 'pd01_to_lahori', 'pd01_fortside_to_market', 'pd01_stand', 'pd01_south_drive'];

/** HSV of an sRGB colour (0..1): [hue degrees, saturation, value]; hue -1 for a pure grey. */
export function hsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = -1;
  if (d > 1e-6) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx > 0 ? d / mx : 0, mx];
}

/** The shortest distance between two hues in degrees (0..180). */
export function hueGap(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Region class of a region view pixel: sky, walls, ground, under, trees or null (an edge blend). */
export function regionOf(r, g, b) {
  if (r < 40 && g < 40 && b < 40) return 'sky';
  if (r > 200 && g < 60 && b < 60) return 'walls';
  if (g > 200 && r < 60 && b < 60) return 'ground';
  if (b > 200 && r < 60 && g < 60) return 'under';
  if (r > 200 && g > 200 && b > 200) return 'trees';
  return null;
}

function acc() {
  return { n: 0, r: 0, g: 0, b: 0, s: 0, v: 0 };
}

function add(a, r, g, b) {
  const [, s, v] = hsv(r, g, b);
  a.n++;
  a.r += r;
  a.g += g;
  a.b += b;
  a.s += s;
  a.v += v;
}

/** Summary of an accumulator: share of `total`, mean colour, its hue, mean saturation and value. */
export function summary(a, total) {
  if (!a.n) return { share: 0, rgb: null, hue: null, sat: null, value: null };
  const rgb = [a.r / a.n, a.g / a.n, a.b / a.n];
  const [h, sm] = hsv(...rgb);
  return {
    share: +(a.n / total).toFixed(4),
    rgb: rgb.map((c) => +c.toFixed(3)),
    hue: h < 0 ? null : +h.toFixed(1),
    satMean: +sm.toFixed(3),
    sat: +(a.s / a.n).toFixed(3),
    value: +(a.v / a.n).toFixed(3),
  };
}

async function raw(file, w, h) {
  let img = sharp(file).removeAlpha();
  if (w) img = img.resize(w, h, { kernel: 'nearest' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels };
}

/** Measures one shot against its region view. `skyCut` (0..1) counts sky only above that share of the frame's height:
 * a level camera high over the city (pd01_top_sky) sees the sky shader's own ground gradient below the horizon, past
 * the drawn tiles, which is background but not sky. */
export async function measure(shotPng, regionPng, skyCut = 1) {
  const shot = await raw(shotPng);
  const reg = await raw(regionPng, shot.w, shot.h);
  const R = { sky: acc(), walls: acc(), ground: acc(), frame: acc() };
  const skyRows = [];
  for (let y = 0; y < shot.h; y++) {
    for (let x = 0; x < shot.w; x++) {
      const o = (y * shot.w + x) * shot.ch;
      const q = (y * reg.w + x) * reg.ch;
      const r = shot.data[o] / 255;
      const g = shot.data[o + 1] / 255;
      const b = shot.data[o + 2] / 255;
      add(R.frame, r, g, b);
      let k = regionOf(reg.data[q], reg.data[q + 1], reg.data[q + 2]);
      if (k === 'sky' && y >= skyCut * shot.h) k = null;
      if (k === 'sky' || k === 'walls' || k === 'ground') add(R[k], r, g, b);
      if (k === 'sky') skyRows.push([y, r, g, b]);
    }
  }
  const total = shot.w * shot.h;
  const out = { sky: summary(R.sky, total), walls: summary(R.walls, total), ground: summary(R.ground, total), frameValue: +(R.frame.v / R.frame.n).toFixed(3) };
  if (skyRows.length) {
    skyRows.sort((a, b) => b[0] - a[0]);
    const low = acc();
    for (const [, r, g, b] of skyRows.slice(0, Math.max(1, Math.round(skyRows.length * 0.05)))) add(low, r, g, b);
    out.skyLow5 = summary(low, total);
  }
  return out;
}

/** Measures rectangles of an image: one accumulator over all of them. */
export async function rects(file, list) {
  const img = await raw(file);
  const a = acc();
  for (const [x0, y0, w, h] of list) {
    for (let y = y0; y < Math.min(img.h, y0 + h); y++) {
      for (let x = x0; x < Math.min(img.w, x0 + w); x++) {
        const o = (y * img.w + x) * img.ch;
        add(a, img.data[o] / 255, img.data[o + 1] / 255, img.data[o + 2] / 255);
      }
    }
  }
  return summary(a, a.n);
}

export async function reference() {
  return { sky: await rects(REF.file, REF.sky), walls: await rects(REF.file, REF.walls), ground: await rects(REF.file, REF.ground) };
}

/** The dusk test of a view (criterion 1): the largest hue gap between two of the regions it shows (20 or more), and
 * each region within 12 degrees of the photo's. A region the view does not show (under 1 percent) is left out. */
export function duskCheck(m, ref) {
  const keys = ['sky', 'walls', 'ground'].filter((k) => m[k].share >= 0.01 && m[k].hue != null);
  let gap = 0;
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) gap = Math.max(gap, hueGap(m[keys[i]].hue, m[keys[j]].hue));
  const off = {};
  for (const k of keys) off[k] = +hueGap(m[k].hue, ref[k].hue).toFixed(1);
  const ok = keys.length >= 2 && gap >= 20 && Object.values(off).every((d) => d <= 12);
  return { regions: keys, gap: +gap.toFixed(1), off, ok };
}

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'ref') {
    console.log(JSON.stringify(await reference(), null, 1));
    return;
  }
  if (cmd === 'patch') {
    const [file, r] = [process.argv[3], process.argv[4].split(',').map(Number)];
    console.log(JSON.stringify(await rects(file, [r])));
    return;
  }
  if (cmd === 'diff') {
    const a = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    const b = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
    for (const v of Object.keys(b.views)) {
      if (!a.views[v]) continue;
      const d = b.views[v].frameValue - a.views[v].frameValue;
      console.log(`${v.padEnd(26)} value ${a.views[v].frameValue.toFixed(3)} -> ${b.views[v].frameValue.toFixed(3)}  ${d >= 0 ? '+' : ''}${d.toFixed(3)}  ${Math.abs(d) <= 0.03 ? 'ok' : 'OVER 0.03'}`);
    }
    return;
  }
  if (cmd !== 'table') {
    console.log('usage: grade_regions.mjs table --shots <dir> --regions <dir> --tag <t> [--views a,b] [--json f] | ref | patch <png> x,y,w,h | diff <a.json> <b.json>');
    process.exit(cmd ? 2 : 0);
  }
  const shots = arg('--shots', 'harness/reports/shots');
  const regions = arg('--regions', 'harness/reports/look/regions');
  const tag = arg('--tag', 'dusk');
  const views = (arg('--views', '') || VIEWS.join(',')).split(',');
  // a view's own sky view is measured before it (see below)
  views.sort((a, b) => (b === `${a}_sky` ? 1 : a === `${b}_sky` ? -1 : 0));
  const ref = await reference();
  const out = { tag, ref, views: {} };
  const f = (s) => (s && s.hue != null ? `${String(s.hue).padStart(5)} s${s.sat.toFixed(2)} v${s.value.toFixed(2)} ${String(Math.round(s.share * 100)).padStart(2)}%` : '   --                  ');
  console.log(`${tag}: view                       sky (hue sat value share)   walls                     ground                    frameV  gap  dusk`);
  console.log(`ref photo 08                       ${f(ref.sky)}   ${f(ref.walls)}   ${f(ref.ground)}`);
  for (const v of views) {
    const shot = path.join(shots, `${v}_${tag}.png`);
    const reg = path.join(regions, `${v}_${tag}.png`);
    if (!fs.existsSync(shot) || !fs.existsSync(reg)) {
      console.log(`${v}: missing ${fs.existsSync(shot) ? reg : shot}`);
      continue;
    }
    // the level view from 320 m: its horizon is the middle row (the camera looks 0.7 degrees up)
    const m = await measure(shot, reg, v.endsWith('_sky') ? 0.48 : 1);
    // the top view looks straight down and shows no sky: its sky is the one over it, from the level view at the same
    // place and height (pd01_top_sky), measured first in the list
    if (m.sky.share < 0.01 && out.views[`${v}_sky`]) m.sky = { ...out.views[`${v}_sky`].sky, from: `${v}_sky` };
    m.dusk = duskCheck(m, ref);
    out.views[v] = m;
    const low = m.skyLow5 ? ` skyLow5 hue ${m.skyLow5.hue} sat ${m.skyLow5.sat}` : '';
    console.log(`${v.padEnd(34)} ${f(m.sky)}   ${f(m.walls)}   ${f(m.ground)}   ${m.frameValue.toFixed(3)} ${String(m.dusk.gap).padStart(5)} ${m.dusk.ok ? 'ok' : 'no'} off ${JSON.stringify(m.dusk.off)}${low}`);
  }
  const j = arg('--json', '');
  if (j) {
    fs.mkdirSync(path.dirname(j), { recursive: true });
    fs.writeFileSync(j, JSON.stringify(out, null, 1));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
