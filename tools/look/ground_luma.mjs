#!/usr/bin/env node
// P2-565: the night ground of a zone's finish views. Reads each shot <shots>/<view>_<light>.png and its region view
// <regions>/<view>_<light>.png (zone_views.js with params {regions}: the same camera drawn flat by world normal, ground
// = up-facing green) and prints per view the foreground ground (up-facing pixels in the lower FG share of the frame,
// about 2.5 to 12 m from a 1.7 m eye): mean display luma (Rec. 709 of the sRGB pixel), its left, centre and right
// thirds, the share of ground pixels under 0.08 (black), and the lit ground's colour (the brighter half of those
// pixels: hue in HSV degrees of their mean colour and that colour's saturation). With --day <light> (the same views shot
// by day, e.g. day) it adds the lamp's cast on those lit pixels: the night colour over the day colour, channel by channel
// in linear light, so the paving's own colour divides out: hue and saturation of that ratio (neutral light: saturation
// under about 0.25; the sun's own warmth at 15:00 sits in the ratio too, so read it beside a before run).
// Use: node tools/look/ground_luma.mjs --shots harness/reports/shots --regions <dir> --light night [--day day] [--views a,b] [--json f]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { luma, r3 } from './night_lib.mjs';
import { hsv } from './grade_regions.mjs';

export const FG = 0.45;
export const VIEWS = ['pd01_market_fp_n', 'pd01_market_fp_s', 'pd01_crossing_chowk', 'pd01_chowk_mouth_w', 'pd01_chowk_to_fort',
  'pd01_to_lahori', 'pd01_fortside_to_market', 'pd01_stand', 'pd01_south_drive'];

/** Foreground ground measures of raw RGB pixels (img) under a region view (reg, same size). Pure. */
export function groundStats(img, reg, w, h, fg = FG, day = null) {
  const y0 = Math.floor(h * (1 - fg));
  const all = [];
  const third = [[], [], []];
  for (let y = y0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      const g = reg[o + 1];
      if (!(g > 200 && reg[o] < 60 && reg[o + 2] < 60)) continue;
      const l = luma(img[o], img[o + 1], img[o + 2]);
      all.push([l, img[o], img[o + 1], img[o + 2], o]);
      third[Math.min(2, Math.floor((x / w) * 3))].push(l);
    }
  const m = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);
  if (!all.length) return { share: 0 };
  const ls = all.map((a) => a[0]);
  const sorted = [...all].sort((a, b) => b[0] - a[0]).slice(0, Math.max(1, Math.floor(all.length / 2)));
  const c = [1, 2, 3].map((k) => m(sorted.map((a) => a[k])) / 255);
  const [hue, sat] = hsv(c[0], c[1], c[2]);
  let cast = null;
  if (day) {
    const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    const n = [0, 0, 0];
    const d = [0, 0, 0];
    for (const a of sorted) for (let k = 0; k < 3; k++) { n[k] += lin(img[a[4] + k]); d[k] += lin(day[a[4] + k]); }
    const q = n.map((v, k) => v / Math.max(d[k], 1e-6));
    const mx = Math.max(...q);
    const [ch, cs] = hsv(q[0] / mx, q[1] / mx, q[2] / mx);
    cast = { hue: Math.round(ch), sat: r3(cs), rgb: q.map((v) => r3(v / mx)) };
  }
  return {
    share: r3(all.length / (w * (h - y0))),
    luma: r3(m(ls)),
    thirds: third.map((t) => r3(m(t))),
    black: r3(ls.filter((l) => l < 0.08).length / ls.length),
    litHue: Math.round(hue),
    litSat: r3(sat),
    cast,
  };
}

async function raw(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  if (argv.includes('--help') || !argv.includes('--regions')) {
    console.log('usage: ground_luma.mjs --shots <dir> --regions <dir> --light night|day [--views a,b] [--json f]');
    process.exit(argv.includes('--help') ? 0 : 2);
  }
  const shots = arg('--shots', 'harness/reports/shots');
  const regions = arg('--regions');
  const light = arg('--light', 'night');
  const views = arg('--views') ? arg('--views').split(',') : VIEWS;
  const dayLight = arg('--day');
  const out = {};
  console.log(`${light}: view                       ground share  luma   left/centre/right      black  lit hue sat`);
  for (const v of views) {
    const a = path.join(shots, `${v}_${light}.png`);
    const b = path.join(regions, `${v}_${light}.png`);
    if (!fs.existsSync(a) || !fs.existsSync(b)) {
      console.log(`${v}: missing ${fs.existsSync(a) ? b : a}`);
      continue;
    }
    const s = await raw(a);
    const r = await raw(b);
    if (s.w !== r.w || s.h !== r.h) {
      console.log(`${v}: shot ${s.w}x${s.h} and region view ${r.w}x${r.h} differ`);
      continue;
    }
    const dayFile = dayLight ? path.join(shots, `${v}_${dayLight}.png`) : null;
    const dy = dayFile && fs.existsSync(dayFile) ? await raw(dayFile) : null;
    const st = groundStats(s.data, r.data, s.w, s.h, FG, dy && dy.w === s.w ? dy.data : null);
    out[v] = st;
    const ok = st.luma >= 0.15 ? 'ok' : 'DARK';
    console.log(`${v.padEnd(32)} ${String(st.share).padEnd(6)} ${String(st.luma).padEnd(6)} ${st.thirds.join(' / ').padEnd(22)} ${String(st.black).padEnd(6)} ${String(st.litHue).padStart(3)} ${st.litSat}  ${ok}${st.cast ? `  cast hue ${st.cast.hue} sat ${st.cast.sat}` : ''}`);
  }
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
}
