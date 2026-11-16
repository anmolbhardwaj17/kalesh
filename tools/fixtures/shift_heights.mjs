#!/usr/bin/env node
// Moves the hand-written world heights of shot scripts and scenario data onto a new ground (P2-188). Fixed views
// (teleports, camera poses, wall views) are written as world metres x, y, z; when a rebake moves the ground and the
// roads on it, their y must move with the street they stand on, or the camera ends up in the ground or over it.
//
//   node tools/fixtures/shift_heights.mjs --before <old tile folder> [--after game/world/tiles] [--write] <files...>
//
// For every "x, y, z" in a file whose y is a Delhi height (190 to 260 m, written with a decimal point) the tool finds
// the lane point of the OLD tiles that the position belongs to (nearest in plan within 80 m, a height difference
// counted three times, so a view on a flyover follows the deck and a view under it the road) and adds what that
// same lane point moved by in the NEW tiles. Arithmetic after a number is kept ("225.9 + 1.6" moves the 225.9).
// Without --write it only prints what it would change. The lane model must be the same in both tile sets (the same
// piece ids and point counts: tools/bake/report/lanediff.mjs proves it).
import fs from 'node:fs';
import path from 'node:path';
import { readLaneGraph } from './lanegraph.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const write = args.includes('--write');
const beforeDir = opt('--before', '');
const afterDir = path.resolve(ROOT, opt('--after', 'game/world/tiles'));
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--before' && args[i - 1] !== '--after');
if (!beforeDir || !files.length) { console.error('usage: shift_heights.mjs --before <old tiles> [--after <new tiles>] [--write] <files...>'); process.exit(2); }

const A = readLaneGraph(path.resolve(beforeDir));
const B = readLaneGraph(afterDir);
// old lane points on a 40 m grid: [x, y, z, change of y]
const CELL = 40;
const grid = new Map();
let unmatched = 0;
for (const [id, p] of A.pieces) {
  const q = B.pieces.get(id);
  if (!q || q.pts.length !== p.pts.length) { unmatched++; continue; }
  p.pts.forEach((pt, i) => {
    const key = `${Math.floor(pt[0] / CELL)},${Math.floor(pt[2] / CELL)}`;
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push([pt[0], pt[1], pt[2], q.pts[i][1] - pt[1]]);
  });
}
if (unmatched) console.log(`note: ${unmatched} lane pieces of the old tiles have no twin in the new tiles (left out)`);

/** What the street at a position moved by, or null when no lane is within 80 m. */
function changeAt(x, y, z) {
  const ci = Math.floor(x / CELL);
  const cj = Math.floor(z / CELL);
  let best = null;
  let bestCost = Infinity;
  for (let i = ci - 2; i <= ci + 2; i++) {
    for (let j = cj - 2; j <= cj + 2; j++) {
      for (const p of grid.get(`${i},${j}`) ?? []) {
        const d = Math.hypot(p[0] - x, p[2] - z);
        if (d > 80) continue;
        const cost = d + 3 * Math.abs(p[1] - y);
        if (cost < bestCost) { bestCost = cost; best = p; }
      }
    }
  }
  return best ? best[3] : null;
}

const RE = /(-?\d+(?:\.\d+)?)((?:\s*[-+*]\s*[\d.]+)*\s*,\s*)(2[0-5]\d\.\d+|19\d\.\d+)((?:\s*[-+]\s*[\d.]+)*\s*,\s*)(-?\d+(?:\.\d+)?)/g;
let total = 0;
for (const rel of files) {
  const file = path.resolve(ROOT, rel);
  const text = fs.readFileSync(file, 'utf8');
  const deltas = [];
  let missed = 0;
  // a height can be the z of one match and never the y of the next: matches do not overlap, so run until stable
  const out = text.replace(RE, (m, xs, mid1, ys, mid2, zs) => {
    const x = Number(xs);
    const z = Number(zs);
    if (Math.abs(x) < 20 && Math.abs(z) < 20) return m;
    const d = changeAt(x, Number(ys), z);
    if (d === null) { missed++; return m; }
    const decimals = (ys.split('.')[1] ?? '').length;
    deltas.push(d);
    return `${xs}${mid1}${(Number(ys) + d).toFixed(Math.max(1, decimals))}${mid2}${zs}`;
  });
  total += deltas.length;
  const s = deltas.slice().sort((a, b) => a - b);
  console.log(`${rel}: ${deltas.length} heights${deltas.length ? ` moved by ${s[0].toFixed(2)} to ${s[s.length - 1].toFixed(2)} m (median ${s[Math.floor(s.length / 2)].toFixed(2)})` : ''}${missed ? `, ${missed} with no lane within 80 m left as they are` : ''}`);
  if (write && out !== text) fs.writeFileSync(file, out);
}
console.log(`${write ? 'moved' : 'would move'} ${total} heights in ${files.length} files${write ? '' : ' (run again with --write)'}`);
