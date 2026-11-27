#!/usr/bin/env node
// The join of the composite city's lane graph (P2-468): reads game/world/tiles_city/index.json and every tile's lanes
// from the set the index names (a frame tile's ids and links read with the prefix "f:", as game/world/systems/lanes.gd
// does), adds the bridge links across the pilot outline, then
//   - checks every bridge: both pieces exist, the from piece's end meets the to piece's start (plan and height);
//   - routes a car from India Gate to the Terminal 3 fork and back (Dijkstra over `next`, lanegraph.mjs route) and
//     prints each route's length and how many bridges it crosses;
//   - counts the links that point at no piece (dangling) by set.
// Usage: node harness/bin/cityjoin.mjs [--json out.json]. Exit 1 when a route does not resolve or a bridge does not meet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allows, nearest } from '../../tools/fixtures/lanegraph.mjs';
import { readComposite } from '../../tools/fixtures/citygraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Places (world metres): India Gate (the pilot's landmark) and the Terminal 3 fork (game/data/grey_fly_places.json). */
const PLACES = { india_gate: [626.2, 463.0], t3_fork: [-6158.4, 4007.2] };

/** Dijkstra with a binary heap (the whole map is about 100k pieces). */
function route(pieces, a, b, mode) {
  const dist = new Map([[a, 0]]);
  const prev = new Map();
  const heap = [[0, a]];
  const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const done = new Set();
  while (heap.length) {
    const [d, id] = pop();
    if (done.has(id)) continue;
    done.add(id);
    if (id === b) break;
    const p = pieces.get(id);
    for (const n of p.next) {
      const q = pieces.get(n);
      if (!q || done.has(n) || !allows(q, mode)) continue;
      const nd = d + q.len;
      if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); prev.set(n, id); push([nd, n]); }
    }
  }
  if (!done.has(b)) return null;
  const ids = [b];
  while (ids[0] !== a) ids.unshift(prev.get(ids[0]));
  return ids;
}

const t0 = Date.now();
const { index, pieces } = readComposite(path.join(ROOT, 'game', 'world'));
const bySet = {};
for (const p of pieces.values()) bySet[p.set] = (bySet[p.set] || 0) + 1;
console.log(`composite ${index.compositeHash}: ${pieces.size} lane pieces by set ${JSON.stringify(bySet)}, ${index.bridges.length} bridges (${Date.now() - t0} ms)`);
const problems = [];
let worstPlan = 0, worstY = 0;
for (const b of index.bridges) {
  const p = pieces.get(b.from), q = pieces.get(b.to);
  if (!p || !q) { problems.push(`bridge ${b.from} > ${b.to}: ${!p ? 'from' : 'to'} piece missing`); continue; }
  const e = p.pts[p.pts.length - 1], s = q.pts[0];
  const dp = Math.hypot(e[0] - s[0], e[2] - s[2]), dy = Math.abs(e[1] - s[1]);
  worstPlan = Math.max(worstPlan, dp); worstY = Math.max(worstY, dy);
  if (dp > 0.05 || dy > 0.05) problems.push(`bridge ${b.from} > ${b.to} at ${b.tile}: ends ${dp.toFixed(3)} m apart in plan, ${dy.toFixed(3)} m in height`);
}
console.log(`bridges: ${index.bridges.length - problems.length} of ${index.bridges.length} meet, worst ${worstPlan.toFixed(3)} m in plan, ${worstY.toFixed(3)} m in height`);
const dangling = {};
for (const p of pieces.values()) for (const n of p.next) if (!pieces.has(n)) dangling[p.set] = (dangling[p.set] || 0) + 1;
console.log(`links to no piece (the map edge, closed arms, the 20 unresolved frame links): ${JSON.stringify(dangling)}`);
const bridgeSet = new Set(index.bridges.map((b) => `${b.from}>${b.to}`));
const out = { compositeHash: index.compositeHash, pieces: pieces.size, bySet, bridges: index.bridges.length, worstPlan, worstY, dangling, routes: [] };
const carOk = (p) => p.layer === 0 && p.kind === 'lane' && p.len >= 8 && allows(p, 'car');
for (const [a, b] of [['india_gate', 't3_fork'], ['t3_fork', 'india_gate']]) {
  const na = nearest(pieces, PLACES[a][0], PLACES[a][1], { accept: carOk, maxM: 400 });
  const nb = nearest(pieces, PLACES[b][0], PLACES[b][1], { accept: carOk, maxM: 400 });
  if (!na || !nb) { problems.push(`${a} > ${b}: no car lane near ${!na ? a : b}`); continue; }
  const ids = route(pieces, na.id, nb.id, 'car');
  if (!ids) { problems.push(`${a} > ${b}: no route from ${na.id} to ${nb.id}`); out.routes.push({ from: a, to: b, ok: false }); continue; }
  let len = 0, crossings = 0;
  const sets = {};
  for (let i = 0; i < ids.length; i++) {
    const p = pieces.get(ids[i]);
    len += p.len;
    sets[p.set] = (sets[p.set] || 0) + p.len;
    if (i > 0 && bridgeSet.has(`${ids[i - 1]}>${ids[i]}`)) crossings++;
  }
  console.log(`route ${a} > ${b}: ${(len / 1000).toFixed(2)} km over ${ids.length} pieces (${na.id} to ${nb.id}), ${crossings} bridge crossing(s), km by set ${JSON.stringify(Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, +(v / 1000).toFixed(2)])))}`);
  out.routes.push({ from: a, to: b, ok: true, km: +(len / 1000).toFixed(3), pieces: ids.length, crossings, ids });
}
const jo = process.argv.indexOf('--json');
if (jo > 0) fs.writeFileSync(process.argv[jo + 1], `${JSON.stringify(out, null, 1)}\n`);
console.log(problems.length ? `CITY JOIN FAIL\n- ${problems.slice(0, 20).join('\n- ')}` : 'CITY JOIN OK');
process.exit(problems.length ? 1 : 0);
