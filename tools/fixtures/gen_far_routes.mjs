#!/usr/bin/env node
// Writes harness/data/fixtures/stream_routes_far.json (P2-553): the route of stream_far_200, the streaming gate on the
// composite city (game/world/tiles_city/, `npm run rimtiles`): from India Gate west past Dhaula Kuan to the fork of the
// Terminal 3 forecourt, so the drive leaves the pilot across the outline and streams the frame (and its baked infra) at
// 200 km/h. Read from the composite lane graph (tools/fixtures/citygraph.mjs: pilot, rim and frame lanes, the bridge links
// across the outline), car lanes only, found leg by leg with Dijkstra on `next` links (lanegraph.mjs route), thinned to
// 0.25 m. Every point is world metres on a drawn lane at its height (east +X, north -Z).
// Rerun after `npm run rimtiles` makes a new composite (the file carries its compositeHash):
//   node tools/fixtures/gen_far_routes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { route as routeIn, polyline as polylineIn, lengthOf } from './lanegraph.mjs';
import { readComposite } from './citygraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'stream_routes_far.json');
// the real-input drive of the same route (scenario city_far_drive, grey_timed_drives.js on world 'city'): its first
// DRIVE_M from India Gate, out of the pilot across the outline into the frame, by car at DRIVE_KMH
const DRIVE_OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'city_far_drive.json');
const DRIVE_M = 2500;
// the nine rough views of RP-96 step 1 (scenario city_rough_views): each staged on the car lane at grade nearest its
// place, looking along it, so the eye view stands on a road (a place point itself may be in a field or on a building)
const VIEWS_OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'city_rough_views.json');
export const NINE = ['ix_ridge_cross', 'lm_hanuman_statue', 'lm_kashmere_gate', 'ix_nizamuddin', 'join_vikas_marg', 'ix_dhaula_kuan', 't3_fork', 'ix_cyber_city', 'lm_qutub_minar'];
const DRIVE_KMH = 60;

/** The stops of the route, world metres from game/data/grey_fly_places.json (lm_india_gate, ix_dhaula_kuan, t3_fork). */
export const STOPS = ['lm_india_gate', 'ix_dhaula_kuan', 't3_fork'];
/** Candidate lanes tried at a stop (the nearest first): the leg takes the one its route reaches shortest. */
const CANDIDATES = 12;

/** The car lanes at grade nearest a point, nearest first, one per piece: [{id, d}]. Pure. */
export function candidates(pieces, x, z, n = CANDIDATES, maxM = 400) {
  const best = new Map();
  for (const p of pieces.values()) {
    if (p.layer !== 0 || p.kind !== 'lane' || p.len < 8 || !(p.modes || []).includes('car')) continue;
    for (const q of p.pts) {
      const d = Math.hypot(q[0] - x, q[2] - z);
      if (d < maxM && d < (best.get(p.id) ?? Infinity)) best.set(p.id, d);
    }
  }
  return [...best.entries()].sort((a, b) => a[1] - b[1]).slice(0, n).map(([id, d]) => ({ id, d }));
}

/**
 * The point of a piece nearest (x, z) and the compass heading of the piece there (radians, 0 north, east positive, as
 * teleport takes it): {at: [x, y, z], heading}. Pure.
 */
export function stageOn(piece, x, z) {
  const pts = piece.pts;
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - x, pts[i][2] - z) < Math.hypot(pts[k][0] - x, pts[k][2] - z)) k = i;
  const a = pts[Math.max(0, Math.min(k, pts.length - 2))], b = pts[Math.max(1, Math.min(k + 1, pts.length - 1))];
  const r = (v) => Math.round(v * 100) / 100;
  return { at: pts[k].map(r), heading: Math.round(Math.atan2(b[0] - a[0], -(b[2] - a[2])) * 1000) / 1000 };
}

/** The first pieces of a chain that reach `m` metres (at least one). Pure. */
export function headOf(pieces, ids, m) {
  const out = [];
  let got = 0;
  for (const id of ids) {
    out.push(id);
    got += pieces.get(id).len;
    if (got >= m) break;
  }
  return out;
}

/** Length of a chain of pieces (m). Pure. */
export const chainM = (pieces, ids) => ids.reduce((s, id) => s + pieces.get(id).len, 0);

/**
 * The chain of one lane per stop whose legs (legOf(a, b): {ids, m} or null) add up shortest, by dynamic programming over
 * the stops: {lanes, m} or null when no chain exists. Pure (legOf is the caller's).
 */
export function bestChain(lanesPerStop, legOf) {
  let row = new Map(lanesPerStop[0].map((l) => [l, { m: 0, lanes: [l] }]));
  for (const lanes of lanesPerStop.slice(1)) {
    const next = new Map();
    for (const b of lanes) {
      for (const [a, at] of row) {
        const leg = legOf(a, b);
        if (!leg) continue;
        const m = at.m + leg.m;
        if (!next.has(b) || m < next.get(b).m) next.set(b, { m, lanes: [...at.lanes, b] });
      }
    }
    row = next;
  }
  let best = null;
  for (const v of row.values()) if (!best || v.m < best.m) best = v;
  return best;
}

function main() {
  const { index, pieces } = readComposite(path.join(ROOT, 'game', 'world'));
  const fly = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'grey_fly_places.json'), 'utf8'));
  const list = fly.places || fly;
  const stops = STOPS.map((id) => {
    const p = list.find((q) => q.id === id);
    if (!p) throw new Error(`no place ${id} in game/data/grey_fly_places.json`);
    return p;
  });
  // every combination of candidate lanes at the stops (a lane chain has no lane changes, so the nearest lane may lead the
  // wrong way and send the route round the block): the chain of legs with the shortest total length
  const cands = stops.map((p) => candidates(pieces, p.x, p.z));
  cands.forEach((c, i) => { if (!c.length) throw new Error(`no car lane near ${stops[i].id}`); });
  const legs = new Map();
  const legOf = (a, b) => {
    const k = `${a}>${b}`;
    if (!legs.has(k)) { const ids = routeIn(pieces, a, b, { mode: 'car' }); legs.set(k, ids ? { ids, m: chainM(pieces, ids.slice(1)) } : null); }
    return legs.get(k);
  };
  const best = bestChain(cands.map((c) => c.map((x) => x.id)), legOf);
  if (!best) throw new Error(`no car route through ${STOPS.join(', ')}`);
  const ids = [best.lanes[0]];
  const places = {};
  stops.forEach((stop, i) => {
    const c = cands[i].find((x) => x.id === best.lanes[i]);
    places[stop.id] = { world: [stop.x, stop.z], lane: c.id, offM: Math.round(c.d * 10) / 10 };
    if (i > 0) {
      const leg = legOf(best.lanes[i - 1], best.lanes[i]);
      ids.push(...leg.ids.slice(1));
      places[stop.id].legM = Math.round(leg.m);
    }
  });
  const pts = polylineIn(pieces, ids);
  const sets = {};
  for (const id of ids) sets[pieces.get(id).set] = (sets[pieces.get(id).set] || 0) + 1;
  const out = {
    _doc: 'The route of stream_far_200 (P2-553), written by tools/fixtures/gen_far_routes.mjs from the composite lane graph (game/world/tiles_city/index.json with the pilot, rim and frame lanes and the bridge links): India Gate, west past Dhaula Kuan to the fork of the Terminal 3 forecourt, car lanes only. World metres [x, y, z] (east +X, north -Z) on drawn lanes at their height. Rerun after npm run rimtiles makes a new composite (compositeHash).',
    bakeHash: index.pilot.bakeHash,
    frameBake: index.frame.bakeHash,
    compositeHash: index.compositeHash,
    places,
    routes: { far: { lengthM: Math.round(lengthOf(pts)), pieces: ids.length, sets, points: pts } },
  };
  fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  const cut = headOf(pieces, ids, DRIVE_M);
  const dpts = polylineIn(pieces, cut).map((q) => q.map((v) => Math.round(v * 100) / 100));
  const p0 = dpts[0], p1 = dpts[Math.min(3, dpts.length - 1)];
  const dsets = {};
  for (const id of cut) dsets[pieces.get(id).set] = (dsets[pieces.get(id).set] || 0) + 1;
  const drive = {
    _doc: 'The real-input drive of the far route (P2-553, tools/fixtures/gen_far_routes.mjs): its first part from India Gate out of the pilot across the outline into the frame, by car with the timed drives\' driver (harness/verify/scripts/grey_timed_drives.js, world city). Scenario city_far_drive.',
    world: 'city', compositeHash: index.compositeHash, group: 'city_far', timeScale: 2, speedsKmh: { lane: { car: DRIVE_KMH } },
    drives: [{ id: 'far_india_gate_west', label: `India Gate west into the frame (${Math.round(lengthOf(dpts))} m, pieces by set ${JSON.stringify(dsets)})`, vehicle: 'car', mode: 'car',
      start: { at: p0, heading: Math.atan2(p1[0] - p0[0], -(p1[2] - p0[2])), lane: cut[0] }, lanes: cut, lengthM: Math.round(lengthOf(dpts)), runs: [[0, DRIVE_KMH]], points: dpts }],
  };
  fs.writeFileSync(DRIVE_OUT, `${JSON.stringify(drive, null, 1)}\n`);
  const views = NINE.map((id) => {
    const p = list.find((q) => q.id === id);
    if (!p) throw new Error(`no place ${id} in game/data/grey_fly_places.json`);
    const c = candidates(pieces, p.x, p.z, 1, 600)[0];
    if (!c) return { ...p, lane: null };
    return { ...p, lane: { id: c.id, offM: Math.round(c.d * 10) / 10, ...stageOn(pieces.get(c.id), p.x, p.z) } };
  });
  fs.writeFileSync(VIEWS_OUT, `${JSON.stringify({ _doc: 'The nine rough views of RP-96 step 1 (scenario city_rough_views, P2-553): each grey fly place with the car lane at grade nearest it (tools/fixtures/gen_far_routes.mjs), where the view is staged.', compositeHash: index.compositeHash, places: views }, null, 1)}\n`);
  console.log(`rough views: ${views.map((v) => `${v.id} ${v.lane ? `${v.lane.offM} m` : 'NO LANE'}`).join(', ')}`);
  console.log(`far drive: ${drive.drives[0].lengthM} m, ${cut.length} pieces by set ${JSON.stringify(dsets)}`);
  console.log(`far route: ${out.routes.far.lengthM} m in ${pts.length} points, ${ids.length} pieces by set ${JSON.stringify(sets)}`);
  for (const [id, p] of Object.entries(places)) console.log(`  ${id}: lane ${p.lane} ${p.offM} m off${p.legM ? `, leg ${p.legM} m` : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
