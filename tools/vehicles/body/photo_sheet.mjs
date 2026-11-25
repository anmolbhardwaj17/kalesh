#!/usr/bin/env node
// A car's shots beside the owner's photos (P2-344): one row per view, the photo left and the shot right, each scaled
// to the same height, at most 1600 px wide. The owner's photos are private reference (gitignored, found in the main
// checkout through git's common dir): the sheet goes to harness/reports only, never into git or a published page.
//   node tools/vehicles/body/photo_sheet.mjs <body> <shot dir> <tag> [out.jpg]
// Rows: front34 (photo 05, front right: shot bay_front34_r), side (03, left: bay_side), rear34 (06, rear left:
// bay_rear34_l), front (01: bay_front), rear (02: bay_rear).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { mainRoot } from './map.mjs';

const ROWS = [['front34', '05_front_three_quarter_right', 'bay_front34_r'], ['side', '03_left_side', 'bay_side'], ['rear34', '06_rear_three_quarter_left', 'bay_rear34_l'], ['front', '01_straight_front', 'bay_front'], ['rear', '02_straight_rear', 'bay_rear']];
const [body, dir, tag, outArg] = process.argv.slice(2);
if (!body || !dir || !tag) {
  console.log('usage: node tools/vehicles/body/photo_sheet.mjs <body> <shot dir> <tag> [out.jpg]');
  process.exit(1);
}
const photos = path.join(mainRoot(), 'harness/design/reference/owner/cars', body);
const find = (d, stem) => fs.readdirSync(d).find((f) => f.startsWith(stem) && /\.(png|jpe?g|webp)$/i.test(f));
const H = 300;
const rows = [];
for (const [name, photo, shot] of ROWS) {
  const pf = find(photos, photo);
  const sf = find(dir, `${shot}_${tag}`);
  if (!pf || !sf) {
    console.log(`skip ${name}: photo ${pf || 'missing'}, shot ${sf || 'missing'}`);
    continue;
  }
  const a = await sharp(path.join(photos, pf)).resize({ height: H }).toBuffer({ resolveWithObject: true });
  const b = await sharp(path.join(dir, sf)).resize({ height: H }).toBuffer({ resolveWithObject: true });
  rows.push({ name, a, b, w: a.info.width + 8 + b.info.width });
}
const W = Math.max(...rows.map((r) => r.w));
const comp = [];
rows.forEach((r, i) => {
  comp.push({ input: r.a.data, left: 0, top: i * (H + 8) });
  comp.push({ input: r.b.data, left: r.a.info.width + 8, top: i * (H + 8) });
});
const out = outArg || path.join(dir, `${body}_photo_sheet.jpg`);
let img = sharp({ create: { width: W, height: rows.length * (H + 8), channels: 3, background: '#ffffff' } }).composite(comp);
const buf = await img.jpeg({ quality: 88 }).toBuffer();
await sharp(buf).resize({ width: Math.min(1600, W) }).jpeg({ quality: 88 }).toFile(out);
console.log(`photo sheet ${out}: ${rows.map((r) => r.name).join(', ')}`);
