#!/usr/bin/env node
// See-through seams of a tile set at one place (P2-192): where two neighbouring points of the lowest surface that
// looks up differ in height and no face stands between them, a player sees under the ground there (the sky colour
// through the world). Found at the designed underpasses: the cut walls stop where a merge zone, a gore or a footpath
// begins, and the ground at grade ends in thin air beside the lowered road.
//
//   node tools/bake/report/seams.mjs <x> <z> [--half 50] [--step 0.25] [--min 0.3] [--tiles game/world/tiles_frame]
//
// World metres. On a `step` grid of the box of `half` metres round (x, z): the lowest face that looks up at every
// point, then for every pair of neighbours whose heights differ by `min` or more three level rays (at a quarter, a
// half and three quarters of the step) from over the lower point to under the higher point. A ray that meets no
// face at all (front or back, drawn meshes of the tile and its eight neighbours) is a seam. Prints the count by step
// height and the first places with a step of 1 m or more. A report tool for one place, with its faces. The gate
// (P2-231, FRAME-20.seams) is tools/bake/tile/seams.ts, printed by seamscan.mjs: the same rule, but a face buried
// under the terrain, the slab over a roof and the inside of a building shell do not count there, so this tool reads
// more pairs at water banks, rail beds, tunnels and buildings than the gate does.
import fs from 'node:fs';
import path from 'node:path';
import { decodeContent } from '../tile/codec.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const cx = Number(args[0]);
const cz = Number(args[1]);
if (!Number.isFinite(cx) || !Number.isFinite(cz)) {
  console.log('usage: node tools/bake/report/seams.mjs <x> <z> [--half 50] [--step 0.25] [--min 0.3] [--tiles game/world/tiles_frame]');
  process.exit(1);
}
const half = Number(opt('--half', 50));
const step = Number(opt('--step', 0.25));
const MIN = Number(opt("--min", 0.3));
const LIST_MIN = Number(opt("--list", 1));
const dir = path.resolve(ROOT, opt('--tiles', 'game/world/tiles_frame'));
const TILE = 250;

/** Every drawn face near the box: nine world numbers, its material, whether its front looks up. */
const faces = [];
for (let tx = Math.floor((cx - half - 2) / TILE) - 1; tx <= Math.floor((cx + half + 2) / TILE) + 1; tx++) {
  for (let tz = Math.floor((cz - half - 2) / TILE) - 1; tz <= Math.floor((cz + half + 2) / TILE) + 1; tz++) {
    const file = path.join(dir, `${tx}_${tz}.ktl`);
    if (!fs.existsSync(file)) continue;
    const t = decodeContent(new Uint8Array(fs.readFileSync(file)));
    const o = t.origin;
    for (const m of t.meshes) {
      for (let k = 0; k + 2 < m.idx.length; k += 3) {
        const p = [];
        for (let j = 0; j < 3; j++) {
          const i = m.idx[k + j] * 3;
          p.push(m.pos[i] + o[0], m.pos[i + 1] + o[1], m.pos[i + 2] + o[2]);
        }
        if (Math.min(p[0], p[3], p[6]) > cx + half + 2 || Math.max(p[0], p[3], p[6]) < cx - half - 2 || Math.min(p[2], p[5], p[8]) > cz + half + 2 || Math.max(p[2], p[5], p[8]) < cz - half - 2) continue;
        // front face up, as tile/checks.ts TriSet reads it
        const ny = -((p[5] - p[2]) * (p[6] - p[0]) - (p[3] - p[0]) * (p[8] - p[2]));
        faces.push({ m: m.material, p, up: ny > 1e-9 });
      }
    }
  }
}
const G = 2;
const grid = new Map();
faces.forEach((t, i) => {
  const p = t.p;
  for (let gx = Math.floor(Math.min(p[0], p[3], p[6]) / G); gx <= Math.floor(Math.max(p[0], p[3], p[6]) / G); gx++) {
    for (let gz = Math.floor(Math.min(p[2], p[5], p[8]) / G); gz <= Math.floor(Math.max(p[2], p[5], p[8]) / G); gz++) {
      const k = `${gx},${gz}`;
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(i);
    }
  }
});
const near = (x, z) => grid.get(`${Math.floor(x / G)},${Math.floor(z / G)}`) ?? [];
/** The lowest face that looks up at a plan point. */
function lowest(x, z) {
  let best = null;
  for (const i of near(x, z)) {
    const t = faces[i];
    if (!t.up) continue;
    const [ax, ay, az, bx, by, bz, qx, qy, qz] = t.p;
    const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / d;
    const l2 = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    const y = l1 * ay + l2 * by + l3 * qy;
    if (!best || y < best.y) best = { m: t.m, y };
  }
  return best;
}
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
/** Does any face (front or back) cut the segment a to b? */
function blocked(a, b) {
  const d = sub(b, a);
  for (const i of new Set([...near(a[0], a[2]), ...near(b[0], b[2])])) {
    const p = faces[i].p;
    const p0 = p.slice(0, 3);
    const e1 = sub(p.slice(3, 6), p0);
    const e2 = sub(p.slice(6, 9), p0);
    const h = cross(d, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(a, p0);
    const u = dot(s, h) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = cross(s, e1);
    const v = dot(d, q) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = dot(e2, q) / det;
    if (t >= 0 && t <= 1) return true;
  }
  return false;
}
let seams = 0;
const bySize = {};
const list = [];
for (let z = cz - half; z <= cz + half; z += step) {
  for (let x = cx - half; x <= cx + half; x += step) {
    const a = lowest(x, z);
    if (!a) continue;
    for (const [dx, dz] of [[step, 0], [0, step]]) {
      const b = lowest(x + dx, z + dz);
      if (!b) continue;
      const dy = Math.abs(a.y - b.y);
      if (dy < MIN) continue;
      const lo = a.y < b.y ? [x, a.y, z] : [x + dx, b.y, z + dz];
      const hi = a.y < b.y ? [x + dx, b.y, z + dz] : [x, a.y, z];
      let open = false;
      for (const f of [0.25, 0.5, 0.75]) {
        const y = lo[1] + dy * f;
        if (!blocked([lo[0], y, lo[2]], [hi[0], y, hi[2]])) open = true;
      }
      if (!open) continue;
      seams++;
      const k = dy < 0.5 ? 'under0.5m' : dy < 1 ? '0.5to1m' : dy < 2 ? '1to2m' : 'over2m';
      bySize[k] = (bySize[k] ?? 0) + 1;
      if (dy >= LIST_MIN && list.length < 20) list.push(`${((lo[0] + hi[0]) / 2).toFixed(2)}, ${((lo[2] + hi[2]) / 2).toFixed(2)}: ${a.m} ${a.y.toFixed(2)} | ${b.m} ${b.y.toFixed(2)}`);
    }
  }
}
console.log(`${faces.length} faces round ${cx}, ${cz} (${half} m, grid ${step} m): ${seams} neighbour pairs with a step of ${MIN} m or more and no face between them ${JSON.stringify(bySize)}`);
if (list.length) console.log(`steps of ${LIST_MIN} m or more:\n${list.join('\n')}`);
