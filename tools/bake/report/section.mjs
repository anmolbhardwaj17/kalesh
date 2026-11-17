#!/usr/bin/env node
// A cross-section of the tile meshes along a line (P2-243): every face that looks up under each point of the line,
// drawn by material over the distance along the line, so a step with no face between its two sides (a see-through
// seam), a river bed against its bank or a deck over a road shows as it stands. A top map cannot show what lies
// under the water sheet. Several tile folders give rows of one picture: the same line before and after a rebake.
//
//   node tools/bake/report/section.mjs <x0> <z0> <x1> <z1> <out.png> [--tiles <folder>[,<folder>...]] [--labels "a|b"] [--step 0.25] [--exag 4]
//
// World metres. Prints, per folder, the largest height jump between neighbouring samples of the lowest surface.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { decodeContent } from '../tile/codec.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const [x0, z0, x1, z1] = args.slice(0, 4).map(Number);
const out = args[4];
if (![x0, z0, x1, z1].every(Number.isFinite) || !out) { console.log('usage: node tools/bake/report/section.mjs <x0> <z0> <x1> <z1> <out.png> [--tiles <folder>[,<folder>...]] [--labels "a|b"] [--step 0.25] [--exag 4]'); process.exit(1); }
const folders = opt('--tiles', 'game/world/tiles_frame').split(',');
const labels = (opt('--labels', '') || '').split('|');
const step = Number(opt('--step', 0.25));
const exag = Number(opt('--exag', 4));
const COL = { ground: '#6e965a', road: '#5a5a64', marking: '#f0f0eb', kerb: '#d7d2c8', footpath: '#beaf96', median: '#b4aa78', bed: '#8a6a3a', water: '#4a78c8', plot: '#96a078', lawn: '#78b464', wall: '#96644a', retaining: '#aa6e3c', railbed: '#78508c', kerbface: '#c8c3b9', underside: '#3c3ca0', skirt: '#c83cc8' };
const TILE = 250;
const len = Math.hypot(x1 - x0, z1 - z0);
const n = Math.floor(len / step) + 1;
const rows = [];
for (const folder of folders) {
  const dir = path.resolve(ROOT, folder);
  const hits = Array.from({ length: n }, () => []);
  const seen = new Set();
  for (let i = 0; i < n; i++) seen.add(`${Math.floor((x0 + ((x1 - x0) * i) / (n - 1)) / TILE)}_${Math.floor((z0 + ((z1 - z0) * i) / (n - 1)) / TILE)}`);
  for (const key of seen) {
    const file = path.join(dir, `${key}.ktl`);
    if (!fs.existsSync(file)) continue;
    const t = decodeContent(new Uint8Array(fs.readFileSync(file)));
    const o = t.origin;
    for (const m of t.meshes) for (let q = 0; q + 2 < m.idx.length; q += 3) {
      const p = [];
      for (let j = 0; j < 3; j++) { const k = m.idx[q + j] * 3; p.push(m.pos[k] + o[0], m.pos[k + 1] + o[1], m.pos[k + 2] + o[2]); }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = p;
      const ny = -((bz - az) * (cx - ax) - (bx - ax) * (cz - az));
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      // the samples of the line inside the triangle's box
      const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx), minZ = Math.min(az, bz, cz), maxZ = Math.max(az, bz, cz);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((x1 - x0) * i) / (n - 1), z = z0 + ((z1 - z0) * i) / (n - 1);
        if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        hits[i].push({ y: l1 * ay + l2 * by + l3 * cy, m: m.material, up: ny > 1e-9 });
      }
    }
  }
  // the lowest surface that looks up, water left out (the bed is the floor), and its largest jump
  let jump = 0, at = 0, prev = null;
  const low = hits.map((h) => { const f = h.filter((q) => q.up && q.m !== 'water').sort((a, b) => a.y - b.y)[0]; return f ?? null; });
  low.forEach((f, i) => { if (f && prev && Math.abs(f.y - prev.y) > jump) { jump = Math.abs(f.y - prev.y); at = i * step; } if (f) prev = f; });
  console.log(`${folder}: ${n} samples every ${step} m; largest jump of the lowest surface between neighbours ${jump.toFixed(2)} m at ${at.toFixed(1)} m along; ${low.filter((f) => !f).length} samples with no face`);
  rows.push({ folder, hits, low, jump, at });
}
const all = rows.flatMap((r) => r.hits.flat().map((h) => h.y));
const yMin = Math.floor(Math.min(...all) - 1), yMax = Math.ceil(Math.max(...all) + 1);
const W = 1500, padL = 50, rowH = Math.max(280, Math.min(420, Math.round(((yMax - yMin) * exag * (W - padL)) / len))), H = rowH * rows.length + 30 * rows.length + 10;
const svg = [];
rows.forEach((r, ri) => {
  const top = ri * (rowH + 30) + 30;
  const X = (s) => padL + (s / len) * (W - padL - 10), Y = (y) => top + rowH - ((y - yMin) / (yMax - yMin)) * rowH;
  svg.push(`<rect x="${padL}" y="${top}" width="${W - padL - 10}" height="${rowH}" fill="#16191e"/>`);
  for (let y = yMin; y <= yMax; y++) svg.push(`<line x1="${padL}" y1="${Y(y)}" x2="${W - 10}" y2="${Y(y)}" stroke="#fff" stroke-opacity="${y % 5 === 0 ? 0.25 : 0.08}"/>${y % (yMax - yMin > 20 ? 5 : 1) === 0 ? `<text x="4" y="${Y(y) + 4}" font-size="11" font-family="monospace" fill="#ccc">${y}</text>` : ''}`);
  for (let s = 0; s <= len; s += len > 150 ? 20 : 10) svg.push(`<text x="${X(s)}" y="${top + rowH + 12}" font-size="10" font-family="monospace" fill="#aaa" text-anchor="middle">${s}</text>`);
  r.hits.forEach((h, i) => { for (const q of h) svg.push(`<rect x="${(X(i * step) - 0.6).toFixed(1)}" y="${(Y(q.y) - (q.up ? 1.2 : 0.6)).toFixed(1)}" width="1.6" height="${q.up ? 2.4 : 1.2}" fill="${COL[q.m] ?? '#ff00ff'}"${q.up ? '' : ' fill-opacity="0.5"'}/>`); });
  svg.push(`<text x="${padL + 6}" y="${top - 8}" font-size="14" font-family="monospace" fill="#fff">${labels[ri] || r.folder}: largest jump of the lowest surface ${r.jump.toFixed(2)} m${r.jump >= 0.3 ? ` at ${r.at.toFixed(0)} m` : ''}</text>`);
});
const used = [...new Set(rows.flatMap((r) => r.hits.flat().map((h) => h.m)))];
used.forEach((m, i) => svg.push(`<rect x="${W - 130}" y="${34 + i * 15}" width="10" height="10" fill="${COL[m] ?? '#ff00ff'}"/><text x="${W - 116}" y="${43 + i * 15}" font-size="11" font-family="monospace" fill="#fff">${m}</text>`));
svg.push(`<text x="${padL}" y="${H - 2}" font-size="11" font-family="monospace" fill="#aaa">section ${x0}, ${z0} to ${x1}, ${z1} (world m), ${len.toFixed(0)} m, heights ${exag} times</text>`);
await sharp({ create: { width: W, height: H + 8, channels: 3, background: '#20242a' } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 8}">${svg.join('')}</svg>`) }]).png().toFile(out);
console.log(out);
