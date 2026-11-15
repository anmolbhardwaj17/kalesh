// P2-037: a contact sheet of the vegetation views (harness/verify/scripts/vegetation_shots.js) in a folder, one row per
// place (2, 15, 60 m), plus the wide views. node tools/vegetation/sheet.mjs <folder> <out.jpg> [--width 1600]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [dir, out] = process.argv.slice(2);
const wi = process.argv.indexOf('--width');
const W = wi > 0 ? Number(process.argv[wi + 1]) : 1600;
const ROWS = [
  ['india_gate_lawn_2m', 'india_gate_lawn_15m', 'india_gate_lawn_60m'],
  ['lutyens_kg_marg_2m', 'lutyens_kg_marg_15m', 'lutyens_kg_marg_60m'],
  ['cp_radial_2m', 'cp_radial_15m', 'cp_radial_60m'],
  ['old_city_lane_2m', 'old_city_lane_15m', 'old_city_lane_60m'],
  ['residential_2m', 'residential_15m', 'residential_60m'],
  ['wide_kartavya', 'wide_kg_marg'],
];
const cw = Math.floor(W / 3);
const ch = Math.round((cw * 9) / 16);
const rows = ROWS.filter((r) => r.some((n) => fs.existsSync(path.join(dir, `${n}.png`))));
const comp = [];
for (let r = 0; r < rows.length; r++) {
  for (let c = 0; c < rows[r].length; c++) {
    const f = path.join(dir, `${rows[r][c]}.png`);
    if (!fs.existsSync(f)) continue;
    comp.push({ input: await sharp(f).resize(cw, ch).toBuffer(), left: c * cw, top: r * ch });
    const label = Buffer.from(`<svg width="${cw}" height="22"><rect width="100%" height="100%" fill="black" opacity="0.55"/><text x="6" y="16" font-family="Helvetica" font-size="14" fill="white">${rows[r][c]}</text></svg>`);
    comp.push({ input: label, left: c * cw, top: r * ch });
  }
}
await sharp({ create: { width: cw * 3, height: ch * rows.length, channels: 3, background: '#202020' } }).composite(comp).jpeg({ quality: 84 }).toFile(out);
console.log('sheet', out);
