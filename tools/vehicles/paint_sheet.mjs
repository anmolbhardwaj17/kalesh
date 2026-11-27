#!/usr/bin/env node
// The paint sheet of a platform car (P2-341): the six shots of one view in the six colours of its paint list
// (harness/verify/scripts/bichhoo_lamps.js writes p2341_paint_<i>_<tag>.png), three across and two down, each with
// its colour named, as one JPEG of about 1600 px for reading.
//   node tools/vehicles/paint_sheet.mjs [--tag bichhoo] [--list suv] [--pick 0,2,3,5,6,7] [--shots <dir>] [--out <file>]
// --list: the vehicle set's paint list the shots were painted from, its distinct colours in order (P2-448: car)
// Default shots harness/reports/shots, out harness/reports/cars/suv_bichhoo/paint_sheet_<tag>.jpg.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const tag = arg('--tag', 'bichhoo');
const dir = path.resolve(ROOT, arg('--shots', 'harness/reports/shots'));
const out = path.resolve(ROOT, arg('--out', `harness/reports/cars/suv_bichhoo/paint_sheet_${tag}.jpg`));
const listColours = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/vehicle_set.json'), 'utf8')).paints[arg('--list', 'suv')].filter((c, i, a) => a.indexOf(c) === i);
// --pick 0,2,3,5,6,7 (P2-453): the indices the shots were painted with (bichhoo_lamps.js params.pick)
const pick = arg('--pick', null);
const colours = pick ? pick.split(',').map((k) => listColours[Number(k)]) : listColours;
const W = 533;
const H = 300;
const tiles = [];
for (let i = 0; i < 6; i++) {
  const f = path.join(dir, `p2341_paint_${i}_${tag}.png`);
  if (!fs.existsSync(f)) {
    console.error(`paint_sheet: missing ${f}`);
    process.exit(1);
  }
  const label = Buffer.from(`<svg width="${W}" height="${H}"><rect x="8" y="8" width="150" height="30" fill="#000" fill-opacity="0.55"/><rect x="14" y="14" width="18" height="18" fill="${colours[i] || '#888'}" stroke="#fff"/><text x="40" y="29" font-family="Helvetica" font-size="16" fill="#fff">${colours[i] || '?'}</text></svg>`);
  const img = await sharp(f).resize(W, H).composite([{ input: label, top: 0, left: 0 }]).png().toBuffer();
  tiles.push({ input: img, left: (i % 3) * W, top: Math.floor(i / 3) * H });
}
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: W * 3, height: H * 2, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 85 }).toFile(out);
console.log(`paint_sheet: ${out}`);
