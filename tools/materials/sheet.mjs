#!/usr/bin/env node
// P2-083: contact sheets of the material library's complaint views.
//   node tools/materials/sheet.mjs <folder> <out.jpg> [--only a,b] [--cols 3]        one folder, a grid
//   node tools/materials/sheet.mjs --pair <before> <after> <out.jpg> [--only a,b]    before (left) and after (right)
// Cells are 800 px wide; names are printed on each cell. Read the sheet (about 1600 px) instead of the full shots.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const only = (flag('--only') || '').split(',').filter(Boolean);
const cols = Number(flag('--cols') || 2);
const pair = args[0] === '--pair';
if (pair) args.shift();
const W = 800;
const H = 450;
const LABEL = 26;

const label = (text) => Buffer.from(`<svg width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#111"/><text x="8" y="18" font-family="Menlo, monospace" font-size="15" fill="#eee">${text}</text></svg>`);
async function cell(file, text) {
  const img = fs.existsSync(file) ? await sharp(file).resize(W, H, { fit: 'cover' }).toBuffer() : await sharp({ create: { width: W, height: H, channels: 3, background: '#300' } }).png().toBuffer();
  return sharp({ create: { width: W, height: H + LABEL, channels: 3, background: '#111' } })
    .composite([{ input: img, left: 0, top: LABEL }, { input: label(text), left: 0, top: 0 }]).png().toBuffer();
}
const names = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.png') && f.startsWith('mv_')).map((f) => f.slice(0, -4))
  .filter((n) => !only.length || only.includes(n)).sort();

let cells = [];
let out;
let ncols = cols;
if (pair) {
  const [before, after, o] = args;
  out = o;
  ncols = 2;
  for (const n of names(after)) {
    cells.push(await cell(path.join(before, `${n}.png`), `${n}  before`));
    cells.push(await cell(path.join(after, `${n}.png`), `${n}  after`));
  }
} else {
  const [dir, o] = args;
  out = o;
  for (const n of names(dir)) cells.push(await cell(path.join(dir, `${n}.png`), n));
}
if (!cells.length || !out) { console.error('usage: sheet.mjs <folder> <out.jpg> | --pair <before> <after> <out.jpg>'); process.exit(1); }
const rows = Math.ceil(cells.length / ncols);
await sharp({ create: { width: W * ncols, height: (H + LABEL) * rows, channels: 3, background: '#111' } })
  .composite(cells.map((input, i) => ({ input, left: (i % ncols) * W, top: Math.floor(i / ncols) * (H + LABEL) })))
  .jpeg({ quality: 82 }).toFile(out);
console.log(out);
