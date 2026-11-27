#!/usr/bin/env node
// P2-478: a side by side sheet of the anti-aliasing shots (aa_compare.js, aa_motion.js): one tile per shot, each the
// same crop of its frame scaled up with nearest neighbour, so pixel steps on leaf and shadow edges stay visible, the
// shot's name under it. usage: node tools/look/aa_sheet.mjs --out <sheet.jpg> [--crop x,y,w,h (shares of the frame)]
//   [--zoom 2] [--cols 3] <shot.png> [more shots]
import sharp from 'sharp';

const args = process.argv.slice(2);
const opt = { out: null, crop: null, zoom: 2, cols: 3 };
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') opt.out = args[++i];
  else if (a === '--crop') opt.crop = args[++i].split(',').map(Number);
  else if (a === '--zoom') opt.zoom = Number(args[++i]);
  else if (a === '--cols') opt.cols = Number(args[++i]);
  else files.push(a);
}
if (!opt.out || !files.length) {
  console.error('usage: node tools/look/aa_sheet.mjs --out <sheet.jpg> [--crop x,y,w,h] [--zoom 2] [--cols 3] <shots...>');
  process.exit(1);
}
const tiles = [];
for (const f of files) {
  const img = sharp(f);
  const m = await img.metadata();
  const [cx, cy, cw, ch] = opt.crop || [0, 0, 1, 1];
  const ext = { left: Math.round(cx * m.width), top: Math.round(cy * m.height), width: Math.round(cw * m.width), height: Math.round(ch * m.height) };
  const w = ext.width * opt.zoom;
  const h = ext.height * opt.zoom;
  const buf = await sharp(f).extract(ext).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
  const name = f.split('/').pop().replace(/\.png$/, '');
  const label = Buffer.from(`<svg width="${w}" height="28"><rect width="100%" height="100%" fill="#111"/><text x="8" y="20" font-family="Helvetica" font-size="18" fill="#fff">${name}</text></svg>`);
  tiles.push({ buf, label, w, h });
}
const tw = tiles[0].w;
const th = tiles[0].h + 28;
const cols = Math.min(opt.cols, tiles.length);
const rows = Math.ceil(tiles.length / cols);
const comp = [];
tiles.forEach((t, i) => {
  const x = (i % cols) * (tw + 6);
  const y = Math.floor(i / cols) * (th + 6);
  comp.push({ input: t.buf, left: x, top: y }, { input: t.label, left: x, top: y + t.h });
});
const W = cols * (tw + 6) - 6;
const H = rows * (th + 6) - 6;
let out = sharp({ create: { width: W, height: H, channels: 3, background: '#000' } }).composite(comp);
if (W > 1600) out = sharp(await out.png().toBuffer()).resize(1600);
await out.jpeg({ quality: 88 }).toFile(opt.out);
console.log(`${opt.out}: ${tiles.length} shots, ${W} x ${H}${W > 1600 ? ' scaled to 1600 wide' : ''}`);
