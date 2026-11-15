// Before and after sheet of the plot edge pass (P2-038): pairs of shots of harness/verify/scripts/plot_edges_shots.js
// taken without (harness/reports/plots/before/) and with the plots (harness/reports/plots/after/), one row a view,
// about 1600 px wide. node tools/plots/sheet.mjs <out.jpg> <view> [<view> ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const [out, ...views] = process.argv.slice(2);
if (!out || !views.length) {
  console.log('usage: node tools/plots/sheet.mjs <out.jpg> <view> [<view> ...]');
  process.exit(1);
}
const W = 790;
const rows = [];
for (const v of views) {
  const pair = [];
  for (const side of ['before', 'after']) {
    const f = path.join(ROOT, 'harness', 'reports', 'plots', side, `${v}.png`);
    if (!fs.existsSync(f)) continue;
    const img = await sharp(f).resize(W).toBuffer();
    const label = Buffer.from(`<svg width="${W}" height="24"><rect width="${W}" height="24" fill="#111"/><text x="6" y="17" font-family="Helvetica" font-size="15" fill="#eee">${v}: ${side}</text></svg>`);
    pair.push({ img, label, h: (await sharp(img).metadata()).height });
  }
  if (pair.length) rows.push(pair);
}
const rowH = rows.map((r) => Math.max(...r.map((p) => p.h)) + 24);
const H = rowH.reduce((a, b) => a + b, 0);
const comp = [];
let y = 0;
rows.forEach((r, i) => {
  r.forEach((p, k) => {
    comp.push({ input: p.label, left: k * (W + 10), top: y });
    comp.push({ input: p.img, left: k * (W + 10), top: y + 24 });
  });
  y += rowH[i];
});
await sharp({ create: { width: W * 2 + 10, height: H, channels: 3, background: '#111' } }).composite(comp).jpeg({ quality: 80 }).toFile(out);
console.log(out);
