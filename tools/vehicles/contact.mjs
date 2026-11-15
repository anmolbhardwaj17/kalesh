// Contact sheet of one view over many vehicle shots (P2-054): node tools/vehicles/contact.mjs <out.jpg> <view> [names]
import sharp from 'sharp';
import fs from 'node:fs';
const [,, out, view, ...names] = process.argv;
const dir = '/Users/apple/Desktop/code/kalesh/harness/reports/vehicles/shots/';
const files = names.length ? names : fs.readdirSync(dir).filter(f => f.endsWith(`_${view}.png`)).map(f => f.replace(`_${view}.png`, ''));
const cols = 5, cw = 320;
const comp = [];
let i = 0;
for (const n of files) {
  const f = `${dir}${n}_${view}.png`;
  if (!fs.existsSync(f)) { i++; continue; }
  const buf = await sharp(f).resize({ width: cw, height: 200, fit: 'fill' }).png().toBuffer();
  const x = (i % cols) * cw, y = Math.floor(i / cols) * 222;
  comp.push({ input: buf, left: x, top: y + 22 });
  comp.push({ input: Buffer.from(`<svg width="${cw}" height="22"><rect width="100%" height="100%" fill="#222"/><text x="4" y="16" font-size="14" font-family="Helvetica" fill="#fff">${n}</text></svg>`), left: x, top: y });
  i++;
}
await sharp({ create: { width: cols * cw, height: Math.ceil(i / cols) * 222, channels: 3, background: '#333' } }).composite(comp).jpeg({ quality: 82 }).toFile(out);
console.log(out);
