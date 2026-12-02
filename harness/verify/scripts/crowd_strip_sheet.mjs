#!/usr/bin/env node
// P2-768: the sheets of the crowd_distance walk strips. For each strip and line in the shots folder
// (cd_strip<k>_<line>m_<i>_<light>.png, 13 frames) the middle of every frame (the dolly zoom keeps the person there)
// side by side in one row, about 1600 px wide: harness/reports/look/crowd_distance/strip<k>_<line>m_<light>.jpg.
// Usage: node harness/verify/scripts/crowd_strip_sheet.mjs [--dir harness/reports/shots] [--out harness/reports/look/crowd_distance]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = path.resolve(arg('--dir', 'harness/reports/shots'));
const OUT = path.resolve(arg('--out', 'harness/reports/look/crowd_distance'));
fs.mkdirSync(OUT, { recursive: true });
const groups = new Map();
for (const f of fs.readdirSync(DIR)) {
  const m = /^cd_strip(\d+)_(\d+)m_(\d+)_(\w+)\.png$/.exec(f);
  if (!m) continue;
  const key = `strip${m[1]}_${m[2]}m_${m[4]}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push([Number(m[3]), path.join(DIR, f)]);
}
for (const [key, list] of groups) {
  list.sort((a, b) => a[0] - b[0]);
  const meta = await sharp(list[0][1]).metadata();
  // the middle third of the width, the full height: the person stands in it
  const cw = Math.round(meta.width * 0.26);
  const left = Math.round((meta.width - cw) / 2);
  const tileW = Math.floor(1600 / Math.min(list.length, 7));
  const tileH = Math.round((meta.height * tileW) / cw);
  const cols = Math.min(list.length, 7);
  const rows = Math.ceil(list.length / cols);
  const tiles = [];
  for (let i = 0; i < list.length; i++) {
    const buf = await sharp(list[i][1]).extract({ left, top: 0, width: cw, height: meta.height }).resize(tileW, tileH).toBuffer();
    tiles.push({ input: buf, left: (i % cols) * tileW, top: Math.floor(i / cols) * tileH });
  }
  const file = path.join(OUT, `${key}.jpg`);
  await sharp({ create: { width: cols * tileW, height: rows * tileH, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 85 }).toFile(file);
  console.log(`${key}: ${list.length} frames -> ${path.relative(process.cwd(), file)}`);
}
if (!groups.size) console.log(`no cd_strip frames in ${DIR}`);
