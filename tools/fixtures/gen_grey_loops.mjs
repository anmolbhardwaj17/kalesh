#!/usr/bin/env node
// Writes harness/data/fixtures/grey_loops.json: the two loops of drive_times.json that scenario grey_no_holes (P2-200)
// drives with the scripted car on the frame tile set (game/world/tiles_frame/, `npm run bake -- frame`):
//   farLoop    The far loop: Dhaula Kuan, the border, Cyber City, the mall mile, Qutub, the Hauz Khas gate, AIIMS,
//              Dhaula Kuan (harness/design/map/tools/roads_times.mjs LOOPS, play anchors of world.mjs)
//   riverLoop  River loop, north: the Vikas Marg bridge both banks, the east bank north, the Loha Pul, back by the
//              Ring Road
// Each waypoint snaps to the nearest main car lane at grade that a car reaches from the one before (and that leads on);
// legs are car routes on `next` links (tools/fixtures/lanegraph.mjs route). World metres [x, y, z] (east +X, north -Z).
// Rerun after a frame bake that changes game/world/tiles_frame.hash:
//   node tools/fixtures/gen_grey_loops.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playPos } from '../../harness/design/map/tools/world.mjs';
import { SMALL, allows, lengthOf, readLaneGraph, route, polyline } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles_frame');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_loops.json');
const W = (id) => playPos(id);
/** The waypoints in design km (x east, y north from India Gate), as roads_times.mjs LOOPS lists them. */
const LOOPS = {
  farLoop: { name: 'The far loop', via: [W('dk'), W('border'), W('hub'), W('mallmile'), W('qutub'), W('hk_gate'), W('aiims'), W('dk')] },
  riverLoop: { name: 'River loop, north', via: [W('bridge_w'), W('bridge_e'), [3.5, 2.45], [3.45, 4.2], W('loha_e'), W('loha_w'), [1.7, 3.6], W('bridge_w')] },
};

if (!fs.existsSync(path.join(TILES, 'index.json'))) {
  console.log(`no frame tile set in ${path.relative(ROOT, TILES)}: run npm run bake -- frame first`);
  process.exit(1);
}
const { index, pieces } = readLaneGraph(TILES);
const [offX, offZ] = index.offset;

function reachFrom(start) {
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const id = q.pop();
    for (const n of pieces.get(id)?.next ?? []) {
      const p = pieces.get(n);
      if (p && !seen.has(n) && allows(p, 'car')) { seen.add(n); q.push(n); }
    }
  }
  return seen;
}
/** The main car lanes at grade within `maxM` of a world point, nearest first. */
function candidates(x, z, maxM = 500) {
  const out = [];
  for (const p of pieces.values()) {
    if (p.layer !== 0 || p.kind !== 'lane' || p.len < 8 || (SMALL[p.cls] || 1) > 2.5 || !allows(p, 'car')) continue;
    let d = Infinity;
    for (const q of p.pts) d = Math.min(d, Math.hypot(q[0] - x, q[2] - z));
    if (d < maxM) out.push({ p, d });
  }
  return out.sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
}

const r3 = (q) => q.map((v) => Math.round(v * 1000) / 1000);
const out = { _doc: 'Loops of scenario grey_no_holes (P2-200), made by tools/fixtures/gen_grey_loops.mjs from the lane graph of the frame tile set. World metres [x, y, z] (east +X, north -Z). Rerun after a frame bake.', bakeHash: index.bakeHash, routes: {} };
for (const [key, loop] of Object.entries(LOOPS)) {
  const ids = [];
  let at = null;
  let first = null;
  const snaps = [];
  for (let k = 0; k < loop.via.length; k++) {
    const [xk, yk] = loop.via[k];
    const x = xk * 1000 + offX;
    const z = -yk * 1000 + offZ;
    const cands = candidates(x, z);
    let pick = null;
    let legIds = null;
    if (at == null) pick = cands.find((c) => reachFrom(c.p.id).size > 1000) || null;
    else {
      // the shortest way on among the few nearest lanes (the nearest one may be the far carriageway, a detour of km);
      // the last waypoint closes the loop on its start lane
      const seen = reachFrom(at);
      const ok = cands.filter((c) => seen.has(c.p.id));
      // a lane that leads on (not into a one-way pocket the next waypoint cannot be reached from)
      const near = (ok.length ? ok.filter((c) => c.d <= ok[0].d + 120).slice(0, 8) : []).filter((c) => reachFrom(c.p.id).size > 1000);
      const tries = k === loop.via.length - 1 && seen.has(first) ? [{ p: pieces.get(first), d: 0 }, ...near] : near;
      let best = Infinity;
      for (const c of tries) {
        const leg = route(pieces, at, c.p.id, { mode: 'car' });
        if (!leg) continue;
        const L = leg.reduce((s, id) => s + pieces.get(id).len, 0) + c.d * 3;
        if (L < best) { best = L; pick = c; legIds = leg; }
      }
    }
    if (!pick) throw new Error(`${loop.name}: no car lane near waypoint ${k} (${xk}, ${yk}) that the loop reaches`);
    snaps.push({ k, lane: pick.p.id, offM: Math.round(pick.d) });
    if (legIds) ids.push(...(ids.length ? legIds.slice(1) : legIds));
    if (at == null) first = pick.p.id;
    at = pick.p.id;
  }
  const pts = polyline(pieces, ids).map(r3);
  const layers = ids.map((id) => pieces.get(id).layer);
  out.routes[key] = { name: loop.name, lengthM: Math.round(lengthOf(pts)), pieces: ids.length, maxLayer: Math.max(...layers), minLayer: Math.min(...layers), snaps, points: pts };
  console.log(`${loop.name}: ${out.routes[key].lengthM} m over ${ids.length} lane pieces, waypoints ${snaps.map((s) => s.offM + ' m').join(', ')} off`);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`${path.relative(ROOT, OUT)}: bake ${index.bakeHash}`);
