#!/usr/bin/env node
// P2-664: the roofs against the walls of a night shot from above (owner 2026-11-28: "roofs read as flat pale beige slabs,
// brighter than the walls at night"). Reads a shot and its region view (harness/verify/scripts/p2664_city_night.js with
// `regions`: the same camera drawn flat by world normal, game/debug/material_probe.gd regionsPng: upright red, up-facing
// green, down-facing blue, trees white, sky black) and prints per region the pixel share and the mean display luma
// (Rec. 709 of the sRGB pixel, 0..1) with its 90th percentile, and the share of upright pixels over a lit window's luma
// (LIT, a lit pane against the night walls), so roofs no brighter than walls reads as roof mean <= wall mean.
// Use: node tools/look/roof_wall_luma.mjs <shot.png> <regions.png> [--lit 0.32]
import sharp from 'sharp';

const argv = process.argv.slice(2);
if (argv.length < 2 || argv[0] === '--help') {
  console.log('usage: node tools/look/roof_wall_luma.mjs <shot.png> <regions.png> [--lit 0.32]');
  process.exit(argv[0] === '--help' ? 0 : 2);
}
const li = argv.indexOf('--lit');
const LIT = li >= 0 ? Number(argv[li + 1]) : 0.32;

async function raw(file, w, h) {
  let img = sharp(file).removeAlpha();
  if (w) img = img.resize(w, h, { kernel: 'nearest' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels };
}

const shot = await raw(argv[0]);
const reg = await raw(argv[1], shot.w, shot.h);
const kinds = { wall: [], roof: [], other: [] };
for (let i = 0; i < shot.w * shot.h; i++) {
  const r = reg.data[i * reg.ch];
  const g = reg.data[i * reg.ch + 1];
  const b = reg.data[i * reg.ch + 2];
  const l = (0.2126 * shot.data[i * shot.ch] + 0.7152 * shot.data[i * shot.ch + 1] + 0.0722 * shot.data[i * shot.ch + 2]) / 255;
  if (r > 200 && g < 60 && b < 60) kinds.wall.push(l);
  else if (g > 200 && r < 60 && b < 60) kinds.roof.push(l);
  else kinds.other.push(l);
}
const out = {};
for (const [k, v] of Object.entries(kinds)) {
  if (!v.length) continue;
  const s = [...v].sort((a, b) => a - b);
  out[k] = {
    share: +(v.length / (shot.w * shot.h)).toFixed(3),
    mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4),
    p90: +s[Math.floor(s.length * 0.9)].toFixed(4),
  };
}
if (kinds.wall.length) out.wall.litShare = +(kinds.wall.filter((l) => l > LIT).length / kinds.wall.length).toFixed(4);
console.log(JSON.stringify(out));
