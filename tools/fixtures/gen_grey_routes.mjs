#!/usr/bin/env node
// Writes harness/data/fixtures/grey_routes.json: the drive of scenario grey_core_drive (P2-191), read from the lane
// graph of the frame tile set (game/world/tiles_frame/, `npm run bake -- frame`; tools/fixtures/lanegraph.mjs).
//   start    the spawn pin kashmere_gate_isbt (game/data/spawn_pins.json) snapped the way the game snaps it (lanes.gd
//            snap: the nearest point on a lane at grade within 60 m whose direction is within 60 degrees of the pin)
//   there    a car route from the start along `next` links (Dijkstra, the gen_city_routes rules: lanes a car may use,
//            small roads cost more) to the car lane nearest Cyber City; in a lane narrower than the car needs the line
//            moves to the full lane beside it (CAR_LANE_M) (the play anchor `hub` of the map design,
//            harness/design/map/tools/world.mjs PLAY, km from India Gate)
//   back     from the end of `there` back to the start lane
// World metres [x, y, z] (east +X, north -Z). Rerun after a frame bake that changes game/world/tiles_frame.hash:
//   node tools/fixtures/gen_grey_routes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoToWorld } from '../geo/projection.ts';
import { SMALL, allows, readLaneGraph, route, thin, lengthOf } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles_frame');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_routes.json');
const PINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'spawn_pins.json'), 'utf8'));
const PIN = 'kashmere_gate_isbt';
/**
 * The narrowest lane the drive's car keeps to (m): the car is 1.7 m wide and steers within 0.3 m of its line, so in a
 * lane under 2.7 m (a taper that narrows to nothing where a lane ends, a strip beside a kerb) a wheel rides the kerb
 * or the ground. Rule: where the route's lane is narrower, the drive line moves to the full lane beside it (the lane
 * of the same strip and stretch, going the same way), as a driver does before a lane ends: it leaves the narrow lane
 * over MERGE_M and comes back over MERGE_M after it. The route itself (which roads, which turns) is not changed.
 */
const CAR_LANE_M = 2.7;
const MERGE_M = 15;
/** Cyber City (the play anchor `hub`), design km from India Gate: x east, y north. */
const HUB_KM = [-6.716, -6.312];

if (!fs.existsSync(path.join(TILES, 'index.json'))) {
  console.log(`no frame tile set in ${path.relative(ROOT, TILES)}: run npm run bake -- frame first`);
  process.exit(1);
}
const { index, pieces } = readLaneGraph(TILES);
const [offX, offZ] = index.offset;

/** lanes.gd snap: {id, i (segment start), at: [x, y, z], heading, d}. */
function snap(x, z, heading, reach = 60, maxTurn = Math.PI / 3) {
  let best = null;
  for (const p of pieces.values()) {
    if (p.layer !== 0 || p.kind !== 'lane' || p.pts.length < 2 || !allows(p, 'car')) continue;
    for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i];
      const b = p.pts[i + 1];
      const abx = b[0] - a[0];
      const abz = b[2] - a[2];
      const L2 = abx * abx + abz * abz;
      if (L2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * abx + (z - a[2]) * abz) / L2));
      const qx = a[0] + abx * t;
      const qz = a[2] + abz * t;
      const d = Math.hypot(x - qx, z - qz);
      if (d >= (best ? best.d : reach)) continue;
      const h = Math.atan2(abx, -abz);
      let turn = h - heading;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      if (Math.abs(turn) > maxTurn) continue;
      best = { id: p.id, i, d, heading: h, at: [qx, a[1] + (b[1] - a[1]) * t, qz] };
    }
  }
  return best;
}

/** The full lane beside a narrow one: the same strip and stretch ("<strip>.<lane>:<stretch>"), going the same way, or null. */
function laneBeside(p) {
  const m = /^(.*)\.(\d+):(\d+)$/.exec(p.id);
  if (!m || p.kind !== 'lane' || !(p.widthM > 0) || p.widthM >= CAR_LANE_M || p.pts.length < 2) return null;
  const a = p.pts[0];
  const b = p.pts[p.pts.length - 1];
  for (const d of [1, -1, 2, -2]) {
    const q = pieces.get(`${m[1]}.${Number(m[2]) + d}:${m[3]}`);
    if (!q || q.kind !== 'lane' || q.layer !== p.layer || q.widthM < CAR_LANE_M || q.pts.length < 2 || !allows(q, 'car')) continue;
    const c = q.pts[0];
    const e = q.pts[q.pts.length - 1];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[2] - a[2]) * (e[2] - c[2]) > 0) return q;
  }
  return null;
}
/** Narrow lanes of the route whose line was moved to the lane beside them: [{lane, beside, widthM, lengthM}]. */
const moved = [];
/** The drive line of one lane piece: its own points, or (a narrow lane) those of the lane beside it away from its two ends. */
function lineOf(id) {
  const p = pieces.get(id);
  const q = laneBeside(p);
  if (!q) return p.pts;
  moved.push({ lane: p.id, beside: q.id, widthM: p.widthM, lengthM: Math.round(p.len) });
  const along = [0];
  for (let i = 1; i < q.pts.length; i++) along.push(along[i - 1] + Math.hypot(q.pts[i][0] - q.pts[i - 1][0], q.pts[i][2] - q.pts[i - 1][2]));
  const L = along[along.length - 1];
  const keep = q.pts.filter((_, i) => along[i] >= MERGE_M && along[i] <= L - MERGE_M);
  return keep.length ? keep : [q.pts[Math.floor(q.pts.length / 2)]];
}

/** The points of a chain of lane pieces, from a snapped start point. */
function pointsOf(ids, from) {
  const all = from ? [from.at, ...pieces.get(ids[0]).pts.slice(from.i + 1)] : [...lineOf(ids[0])];
  for (const id of ids.slice(1)) for (const q of lineOf(id)) {
    const last = all[all.length - 1];
    if (Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) > 0.05) all.push(q);
  }
  return thin(all);
}

const pin = PINS.pins[PIN];
if (!pin) throw new Error(`no spawn pin ${PIN} in game/data/spawn_pins.json`);
const at = geoToWorld(pin.lat, pin.lon);
const s = snap(at.x + offX, at.z + offZ, (pin.headingDeg * Math.PI) / 180);
if (!s) throw new Error(`${PIN}: no car lane within 60 m`);
/** Every piece a car reaches from `start` along `next` links. */
function reach(start) {
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const id = q.pop();
    for (const n of pieces.get(id)?.next ?? []) {
      const p = pieces.get(n);
      if (p && !seen.has(n) && allows(p, 'car')) {
        seen.add(n);
        q.push(n);
      }
    }
  }
  return seen;
}
// the end: the main road lane nearest Cyber City that a car reaches from the start and can leave again toward it (the
// lane nearest the anchor may lie in a one-way pocket of the cyber city grid)
const fromStart = reach(s.id);
const hx = HUB_KM[0] * 1000 + offX;
const hz = -HUB_KM[1] * 1000 + offZ;
const cands = [...fromStart].map((id) => pieces.get(id)).filter((p) => p.kind === 'lane' && p.layer === 0 && p.len >= 8 && (SMALL[p.cls] || 1) <= 2.5)
  .map((p) => ({ p, d: Math.min(...p.pts.map((q) => Math.hypot(q[0] - hx, q[2] - hz))) })).filter((c) => c.d < 400).sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
const hub = cands.map((c) => c.p).find((p) => reach(p.id).has(s.id));
if (!hub) throw new Error('no car lane within 400 m of Cyber City that a car reaches from Kashmere Gate and leaves again');
const hubM = Math.round(cands.find((c) => c.p === hub).d);
const there = route(pieces, s.id, hub.id, { mode: 'car' });
if (!there) throw new Error('no car route from Kashmere Gate to Cyber City on the frame lane graph');
const back = route(pieces, hub.id, s.id, { mode: 'car' });
if (!back) throw new Error('no car route from Cyber City back to Kashmere Gate on the frame lane graph');
const r3 = (q) => q.map((v) => Math.round(v * 1000) / 1000);
const leg = (ids, from) => {
  const pts = pointsOf(ids, from).map(r3);
  const layers = ids.map((id) => pieces.get(id).layer);
  return { lengthM: Math.round(lengthOf(pts)), pieces: ids.length, maxLayer: Math.max(...layers), minLayer: Math.min(...layers), yRange: [Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[1]))], points: pts };
};
const out = {
  _doc: 'Routes of scenario grey_core_drive (P2-191), made by tools/fixtures/gen_grey_routes.mjs from the lane graph of the frame tile set (game/world/tiles_frame/). World metres [x, y, z] (east +X, north -Z). there: Kashmere Gate (spawn pin kashmere_gate_isbt, snapped) to the car lane nearest Cyber City; back: from there to the start lane. Rerun after a frame bake.',
  bakeHash: index.bakeHash,
  start: { pin: PIN, lane: s.id, at: r3(s.at), heading: Math.round(s.heading * 1e4) / 1e4, offM: Math.round(s.d * 100) / 100 },
  end: { lane: hub.id, fromAnchorM: hubM },
  routes: { there: leg(there, s), back: leg(back, null) },
  movedToTheLaneBeside: moved,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`${moved.length} narrow lanes (under ${CAR_LANE_M} m) driven in the lane beside them: ${moved.map((m) => `${m.lane} ${m.widthM} m for ${m.lengthM} m`).join(', ')}`);
console.log(`${path.relative(ROOT, OUT)}: bake ${index.bakeHash}; there ${out.routes.there.lengthM} m over ${there.length} lane pieces (layers ${out.routes.there.minLayer} to ${out.routes.there.maxLayer}), back ${out.routes.back.lengthM} m over ${back.length}`);
