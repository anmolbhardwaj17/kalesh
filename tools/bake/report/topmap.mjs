#!/usr/bin/env node
// Top map of a place from the tile meshes with its heights (P2-230): the highest face that looks up at every point,
// coloured by material and shaded by height, a contour every metre, a yellow edge wherever two neighbouring points
// differ by 0.4 m or more (a step, a deck edge, a wall), spot heights on a grid, the lane lines of the tiles (white
// level 0, cyan above, orange below, a dot at each lane end) and, with --route, the line of a structure drive.
// This is the picture to draw before looking at the driver when a drive is blocked (tilesite.mjs draws materials
// and markings, not heights).
//
//   node tools/bake/report/topmap.mjs <x> <z> <half m> <out.png> [--tiles game/world/tiles_frame] [--route S008[:beside]] [--fixture harness/data/fixtures/grey_structures.json] [--size 1000] [--labels 10] [--y0 m --y1 m]
//
// World metres, north up.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { decodeContent } from '../tile/codec.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const cx = Number(args[0]), cz = Number(args[1]), half = Number(args[2]), out = args[3];
if (![cx, cz, half].every(Number.isFinite) || !out) { console.log('usage: node tools/bake/report/topmap.mjs <x> <z> <half m> <out.png> [--tiles <folder>] [--route <drive id>[:beside]] [--size 1000]'); process.exit(1); }
const dir = path.resolve(ROOT, opt('--tiles', 'game/world/tiles_frame'));
const N = Number(opt('--size', 1000)); const px = (2 * half) / N;
const COL = { ground: [110, 150, 90], road: [90, 90, 100], marking: [240, 240, 235], kerb: [215, 210, 200], footpath: [190, 175, 150], median: [180, 170, 120], barrier: [230, 60, 60], parapet: [230, 120, 40], railing: [250, 160, 200], wall: [150, 100, 70], retaining: [170, 110, 60], underside: [60, 60, 160], pier: [160, 160, 160], abutment: [200, 40, 200], railbed: [120, 80, 140], gore: [200, 190, 60], water: [70, 110, 170] };
const Y = new Float32Array(N * N).fill(-1e9); const M = new Array(N * N).fill(null);
const lanes = [];
const TILE = 250;
for (let tx = Math.floor((cx - half) / TILE) - 1; tx <= Math.floor((cx + half) / TILE) + 1; tx++) for (let tz = Math.floor((cz - half) / TILE) - 1; tz <= Math.floor((cz + half) / TILE) + 1; tz++) {
  const file = path.join(dir, `${tx}_${tz}.ktl`); if (!fs.existsSync(file)) continue;
  const t = decodeContent(new Uint8Array(fs.readFileSync(file))); const o = t.origin;
  for (const l of t.lanes || []) { const p = []; for (let i = 0; i + 2 < l.pts.length; i += 3) p.push([l.pts[i] + o[0], l.pts[i + 1] + o[1], l.pts[i + 2] + o[2]]); lanes.push({ id: l.id, of: l.of, layer: l.layer, p }); }
  for (const m of t.meshes) for (let q = 0; q + 2 < m.idx.length; q += 3) { const p = []; for (let j = 0; j < 3; j++) { const i = m.idx[q + j] * 3; p.push(m.pos[i] + o[0], m.pos[i + 1] + o[1], m.pos[i + 2] + o[2]); }
    const [ax, ay, az, bx, by, bz, qx, qy, qz] = p; const ny = -((bz - az) * (qx - ax) - (bx - ax) * (qz - az)); if (ny <= 1e-9) continue;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx, qx) - (cx - half)) / px)), x1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx, qx) - (cx - half)) / px));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz, qz) - (cz - half)) / px)), z1 = Math.min(N - 1, Math.ceil((Math.max(az, bz, qz) - (cz - half)) / px));
    const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(d) < 1e-9) continue;
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) { const x = cx - half + (ix + 0.5) * px, z = cz - half + (iz + 0.5) * px; const l1 = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / d; const l2 = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d; const l3 = 1 - l1 - l2; if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; const y = l1 * ay + l2 * by + l3 * qy; const k = iz * N + ix; if (y > Y[k]) { Y[k] = y; M[k] = m.material; } } }
}
let ys = []; for (let k = 0; k < N * N; k += 37) if (M[k]) ys.push(Y[k]); ys.sort((a, b) => a - b); const y0 = Number(opt('--y0', ys[Math.floor(ys.length * 0.02)])), y1 = Number(opt('--y1', ys[Math.floor(ys.length * 0.98)]));
const buf = Buffer.alloc(N * N * 3);
for (let k = 0; k < N * N; k++) { const c = M[k] ? (COL[M[k]] || [255, 0, 255]) : [0, 0, 0]; const f = M[k] ? 0.45 + 0.75 * Math.max(0, Math.min(1, (Y[k] - y0) / Math.max(0.5, y1 - y0))) : 1; 
  // contour every 1 m
  let e = 1; if (M[k] && k % N && Math.floor(Y[k]) !== Math.floor(Y[k - 1]) && Math.abs(Y[k] - Y[k - 1]) < 0.5) e = 0.6; if (M[k] && k >= N && Math.floor(Y[k]) !== Math.floor(Y[k - N]) && Math.abs(Y[k] - Y[k - N]) < 0.5) e = 0.6;
  // a step of 0.3 m or more between neighbours: white-red edge
  let st = false; if (M[k] && k % N && M[k - 1] && Math.abs(Y[k] - Y[k - 1]) > 0.4) st = true; if (M[k] && k >= N && M[k - N] && Math.abs(Y[k] - Y[k - N]) > 0.4) st = true;
  for (let j = 0; j < 3; j++) buf[k * 3 + j] = st ? [255, 255, 0][j] : Math.max(0, Math.min(255, c[j] * f * e)); }
const svg = []; const X = (x) => ((x - (cx - half)) / px).toFixed(1), Z = (z) => ((z - (cz - half)) / px).toFixed(1);
for (const l of lanes) { if (!l.p.some((q) => Math.abs(q[0] - cx) < half && Math.abs(q[2] - cz) < half)) continue; svg.push(`<polyline fill="none" stroke="${l.layer > 0 ? '#00e5ff' : l.layer < 0 ? '#ff7a00' : '#ffffff'}" stroke-opacity="0.75" stroke-width="1" points="${l.p.map((q) => X(q[0]) + ',' + Z(q[2])).join(' ')}"/>`); const e = l.p[l.p.length - 1]; svg.push(`<circle cx="${X(e[0])}" cy="${Z(e[2])}" r="2" fill="#000"/>`); }
const route = opt('--route', null);
if (route) { const [id, b] = route.split(':'); const fx = JSON.parse(fs.readFileSync(path.join(ROOT, opt('--fixture', 'harness/data/fixtures/grey_structures.json')), 'utf8')); const rec = fx.structures.find((s) => s.id === id); const pts = b ? rec.beside.points : rec.points; svg.push(`<polyline fill="none" stroke="#ffee00" stroke-width="2" stroke-dasharray="6 4" points="${pts.map((q) => X(q[0]) + ',' + Z(q[2])).join(' ')}"/>`); }
// spot heights on a grid
const G = Number(opt('--labels', 10)); for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) { const ix = Math.floor((gx + 0.5) * N / G), iz = Math.floor((gz + 0.5) * N / G); const k = iz * N + ix; if (!M[k]) continue; svg.push(`<text x="${ix}" y="${iz}" font-size="11" font-family="monospace" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke" text-anchor="middle">${Y[k].toFixed(1)}</text>`); }
svg.push(`<text x="6" y="16" font-size="13" font-family="monospace" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">centre ${cx}, ${cz}  half ${half} m  y ${y0.toFixed(1)}..${y1.toFixed(1)}  north up</text>`);
await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${svg.join('')}</svg>`) }]).png().toFile(out);
console.log(out);
