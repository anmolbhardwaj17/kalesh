#!/usr/bin/env node
// P2-780: the auto stand's light in pd01_stand. Reads the RANKLUMA log line that harness/verify/scripts/p2780_stand.js
// prints through shoot.mjs and, per rank auto the camera sees, the relative luminance (linearised sRGB, a 7 by 7 pixel
// patch, as tools/look/pool_contrast.mjs) of the shot at its roof, the rank's ground beside it and the road beside
// that. Prints each and the medians: roof over road and ground over road (the check wants both over 1).
// Use: node tools/look/rank_luma.mjs <shoot output> [--shots harness/reports/shots]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0] === '--help') {
  console.log('usage: node tools/look/rank_luma.mjs <shoot output with the RANKLUMA line> [--shots <dir>]');
  process.exit(argv[0] ? 0 : 2);
}
const shotsAt = argv.indexOf('--shots');
const dir = shotsAt >= 0 ? argv[shotsAt + 1] : 'harness/reports/shots';
const line = fs.readFileSync(argv[0], 'utf8').split('\n').find((l) => /\bRANKLUMA \{/.test(l));
if (!line) {
  console.error('no RANKLUMA line in the output (did the script run?)');
  process.exit(1);
}
const data = JSON.parse(line.slice(line.indexOf('RANKLUMA ') + 9));
const v = data.view;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const { data: img, info } = await sharp(path.join(dir, `${v.shot}.png`)).raw().toBuffer({ resolveWithObject: true });
const sx = info.width / 1280;
const sy = info.height / 720;
function patch(p, r = 3) {
  if (!p) return null;
  const x = Math.round(p[0] * sx);
  const y = Math.round(p[1] * sy);
  let sum = 0;
  let n = 0;
  for (let j = y - r; j <= y + r; j++)
    for (let i = x - r; i <= x + r; i++) {
      if (i < 0 || j < 0 || i >= info.width || j >= info.height) continue;
      const o = (j * info.width + i) * info.channels;
      sum += 0.2126 * lin(img[o] / 255) + 0.7152 * lin(img[o + 1] / 255) + 0.0722 * lin(img[o + 2] / 255);
      n++;
    }
  return n ? sum / n : null;
}
const med = (a) => {
  const s = a.filter((x) => x != null).sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const f = (x) => (x == null ? '-' : x.toFixed(4));
console.log(`${v.shot} (${data.light}): autos seen ${v.autosSeen}, rank autos ${v.rankAutos}, pool lights lit ${v.lit}, stand lamp heads lit ${v.standHeadsLit}`);
const roofs = [];
const grounds = [];
const roads = [];
for (const s of v.samples) {
  const r = patch(s.roof);
  const g = patch(s.ground);
  const d = patch(s.road);
  roofs.push(r);
  grounds.push(g);
  roads.push(d);
  console.log(`  auto at ${s.at.join(', ')} (${s.roof ? s.roof[2] : '-'} m): roof ${f(r)}, rank ground ${f(g)}, road ${f(d)}`);
}
const R = med(roofs);
const G = med(grounds);
const D = med(roads);
console.log(`median: roof ${f(R)}, rank ground ${f(G)}, road ${f(D)}; roof/road ${R && D ? (R / D).toFixed(2) : '-'}, ground/road ${G && D ? (G / D).toFixed(2) : '-'}`);
