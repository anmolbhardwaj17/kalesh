#!/usr/bin/env node
// Writes harness/data/fixtures/grey_drives/<group>.json: the timed drives of the grey test (P2-194, STAGE4_GREY_TEST.md
// "Timed drives", GREY_TEST_BRIEF.md section 3), routed on the lane graph of the frame tile set
// (game/world/tiles_frame/, `npm run bake -- frame`) for scenarios grey_drives_<group> (harness/verify/scripts/grey_timed_drives.js).
//   trips_car, trips_auto  every trip of roads/drive_times.json `trips` and `tripsTheWayBack`, by car and by auto
//   loops                  the 15 `loops`
//   legs                   the 73 `missionLegs`, each by its own vehicle (P2-195 merged in)
//   core                   Bittu's morning (home, the ITO stand, the CP stand, by auto), the M01 pair (by the gali of
//                          Kagazi Bazaar, and held to the main roads) and the chase loop (CP Outer Circle) both ways
// Start and end points are the play anchors (harness/design/map/tools/world.mjs playPos), as roads_times.mjs uses them.
// A route is the quickest on `next` links at the design's average speeds by road kind and vehicle (drive_times.json
// speedsKmh), only on pieces the vehicle's mode may use (the lane `modes` of the bake), one-way by the links. Every
// point carries the speed of its road kind, the speed the scripted driver holds. Beside it: the design's number
// (tools/route.mjs on the signed sketch) and the road map's number (drive_times.json, FINAL_MAP.md section 6).
// World metres [x, y, z] (east +X, north -Z). Rerun after a frame bake (the scenario refuses another bake hash):
//   node tools/fixtures/gen_grey_drives.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { playPos } from '../../harness/design/map/tools/world.mjs';
import { buildRouter } from '../../harness/design/map/tools/route.mjs';
import { readLaneGraph, allows } from './lanegraph.mjs';
import { VEH_MODE, laneKinds, kmhOf, laneGrid, snapCands, quickest, lineOf, thinLine, mainPart, changesOf, kmToWorld, barrierLanes } from './greydrive.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles_frame');
const MAP = path.join(ROOT, 'harness', 'design', 'map', 'roads');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_drives');
const STRUCT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_structures.json');
/** The drives of grey_structures that P2-230 repairs (blocked in P2-192): a trip over one of them may fail until then. */
const BLOCKED = ['S008', 'S013', 'S016', 'S017', 'S018', 'S027', 'S038', 'S041', 'S044', 'S046', 'S059', 'S060', 'S063', 'S065', 'S071'];
/**
 * The time scale of the drives (headless, P2-194: 8 ran at 7.7 times real time, 16 at 15 times but one lap stuck that
 * passed at 8). Each tick is still 1/60 s of sim; a failed drive is tried once more at 4 (grey_timed_drives.js).
 */
const TIME_SCALE = 12;
/** The chase loop of the goal (STAGE3_PLAY.md section 5): the CP Outer Circle with its 8 radials, the M02 chase. */
const CHASE = 'CP Outer Circle, one lap';
/** The middle of the Kagazi Bazaar gali (final_network.json w264592551.5), design km: the M01 shortcut. */
const GALI = [0.033, 4.147];

if (!fs.existsSync(path.join(TILES, 'index.json'))) {
  console.log(`no frame tile set in ${path.relative(ROOT, TILES)}: run npm run bake -- frame first`);
  process.exit(1);
}
const DT = JSON.parse(fs.readFileSync(path.join(MAP, 'drive_times.json'), 'utf8'));
const NET = JSON.parse(fs.readFileSync(path.join(MAP, 'final_network.json'), 'utf8'));
const { index, pieces } = readLaneGraph(TILES);
const offset = index.offset;
const kinds = laneKinds(pieces, NET.pieces, offset);
const grid = laneGrid(pieces);
const SPEEDS = DT.speedsKmh;
const W = (id) => playPos(id);
const toWorld = (km) => kmToWorld(km, offset);
const RD = buildRouter('new');
const ref = (v) => (typeof v === 'string' ? v : `P:${v[0]},${v[1]}`);
const designOf = (via, veh) => {
  let km = 0;
  let min = 0;
  for (let i = 1; i < via.length; i++) {
    let r = null;
    try { r = RD.route(ref(via[i - 1]), ref(via[i]), veh); } catch { r = null; }
    if (!r) return null;
    km += r.km;
    min += r.min;
  }
  return { km: Math.round(km * 100) / 100, min: Math.round(min * 10) / 10 };
};

/** The loops of drive_times.json with their waypoints: the table of harness/design/map/tools/roads_times.mjs LOOPS. */
const LOOPS = [
  ['CP Inner Circle, one lap', 'car', [[-0.95, 2.36], [-0.82, 2.2], [-0.95, 2.07], [-1.08, 2.2], [-0.95, 2.36]]],
  ['CP Outer Circle, one lap', 'car', [[-0.95, 2.52], [-0.64, 2.21], [-0.95, 1.9], [-1.26, 2.21], [-0.95, 2.52]]],
  ['India Gate hexagon, one lap', 'car', [[0, 0.34], [0.3, 0.17], [0.3, -0.17], [0, -0.34], [-0.3, -0.17], [-0.3, 0.17], [0, 0.34]]],
  ['Station over and under', 'car', ['ajmeri', 'pahar', 'minto', 'ajmeri']],
  ['ITO figure of eight', 'car', ['ito', 'ip', 'bridge_w', 'ring_pm', 'tunnel_w', 'mandi', 'ito']],
  ['Old city wall', 'car', ['delhi_gate', 'ajmeri', 'ods_x', 'yard', 'redfort', 'delhi_gate']],
  ['River loop, north', 'car', ['bridge_w', 'bridge_e', [3.5, 2.45], [3.45, 4.2], 'loha_e', 'loha_w', [1.7, 3.6], 'bridge_w']],
  ['Airport loop', 'car', ['dk', 'MAH', 't3', 'MAH', 'dk']],
  ['The spine', 'car', ['skk', 'ina', 'dk', 'gyarah', 'vijay', 'ig', 'ring_pm', 'skk']],
  ['The far loop', 'car', ['dk', 'border', 'hub', 'mallmile', 'qutub', 'hk_gate', 'aiims', 'dk']],
  ['The far loop with the airport', 'car', ['dk', 't3', 'border', 'hub', 'mallmile', 'qutub', 'hk_gate', 'aiims', 'dk']],
  ['The Ridge run, one way', 'car', ['statue', 'ridge_s']],
  ['The Ridge run as a loop', 'car', ['statue', 'ridge_s', 'gyarah', 'talkatora', 'rml', 'statue']],
  ['East loop L1', 'car', ['bridge_e', [4.28, 1.25], [4.94, 0.6], [4.2, -0.66], 'nizbr_e', 'nizbr_w']],
  ["Bittu's day by auto: home, ITO, CP, the station, the Red Fort stand, India Gate, home", 'auto', ['home', 'ito', 'cp_stand', 'ndls', 'cc_stand', 'ig', 'home']],
];
for (const l of DT.loops) if (!LOOPS.find((x) => x[0] === l.name)) throw new Error(`loop "${l.name}" of drive_times.json is not in the waypoint table: copy it from roads_times.mjs LOOPS`);
/** roads_times.mjs: where a car stops when a trip ends in a place no car enters. */
const CAR_STOP = { hkv: 'hk_gate' };
const stopOf = (id, veh) => (veh === 'car' && CAR_STOP[id] ? CAR_STOP[id] : id);
/** roads_times.mjs LEG_OPTS: patterns a mission opens for its leg. */
const LEG_ALLOW = { M61: new Set(['ceremonial avenue']), M67: new Set(['walking street']) };
const LANEISH = new Set(['lane', 'bazaar street', 'village lane', 'ghat road', 'farm track']);

const designPiece = (p) => { const k = kinds.get(p.id); return k && k.pi >= 0 ? NET.pieces[k.pi] : null; };
/** The closures that stop traffic, from the edge layer of the frame (edges.json, P2-193): no route runs through one. */
const EDGES = path.join(TILES, 'edges.json');
const BARRED = fs.existsSync(EDGES) ? barrierLanes(pieces, JSON.parse(fs.readFileSync(EDGES, 'utf8')).sites || []) : new Set();
/** A lane this near (m) a design piece the design shuts (backdrop, set, closed) is that piece: no free drive uses it. */
const SHUT_NEAR_M = 8;
const shut = (p) => { const k = kinds.get(p.id); const d = designPiece(p); return !!(d && k.d <= SHUT_NEAR_M && d.status !== 'open' && d.status !== 'drive'); };
const kmhOfPiece = (veh) => (p) => kmhOf(SPEEDS, kinds.get(p.id)?.kind || 'street', veh);
const secPerM = (veh) => (p) => 3.6 / kmhOfPiece(veh)(p);
/**
 * Who may use a piece on a drive: the lane modes of the bake. A mission leg may also use its set and the patterns its
 * mission opens, and a car leg lanes of 3 m and more where no other way is found (roads_times.mjs `may`).
 */
function mayOf(veh, opts = {}) {
  const mode = VEH_MODE[veh];
  return (p) => {
    if (BARRED.has(p.id)) return false;
    if (allows(p, mode) && !shut(p)) return true;
    if (!opts.mission) return false;
    const d = designPiece(p);
    if (!d) return false;
    if (d.status === 'set' && d.pattern !== 'closed deck') return true;
    if (opts.allow && opts.allow.has(d.pattern) && (d.status === 'open' || d.status === 'drive')) return true;
    if (opts.carLanes && veh === 'car' && (d.status === 'open' || d.status === 'drive') && LANEISH.has(d.pattern) && d.widthM >= 2.9) return true;
    return false;
  };
}
/** The main part of each vehicle's lanes (mainPart): a drive starts and ends in it, never in a one-way pocket. */
const MAIN = Object.fromEntries(Object.keys(VEH_MODE).map((v) => {
  const ok = (p) => allows(p, VEH_MODE[v]) && !BARRED.has(p.id) && !shut(p);
  return [v, mainPart(pieces, ok, (p) => [...p.next, ...changesOf(pieces, p, ok)])];
}));
/** Seconds a route pays for each metre its start or end lies from its waypoint: the nearer lane wins a near tie. */
const SNAP_S_PER_M = 0.3;
const startable = (may, main) => (p) => p.kind === 'lane' && p.layer === 0 && p.len >= 4 && may(p) && (!main || main.has(p.id));
const startableAny = (may) => (p) => p.kind === 'lane' && p.len >= 4 && may(p);

/** Snaps of a waypoint for a vehicle: ground lanes of its main part within 450 m, else 1000 m, else any lane it may use. */
function snapsAt(km, may, veh) {
  const [x, z] = toWorld(km);
  let c = snapCands(pieces, grid, x, z, { mode: null, accept: startable(may, MAIN[veh]) });
  if (!c.length) c = snapCands(pieces, grid, x, z, { mode: null, maxM: 1000, accept: startable(may, MAIN[veh]) });
  if (!c.length) c = snapCands(pieces, grid, x, z, { mode: null, maxM: 1000, accept: startableAny(may) });
  return c;
}

/**
 * Routes a drive through its waypoints (design km). The first leg tries every start snap against every end snap; each
 * later leg starts where the one before ended. {ids, A, B, sec, snapM, legs: [sec per leg]} or {notFound}.
 */
function routeVia(via, veh, opts = {}) {
  const may = mayOf(veh, opts);
  const per = secPerM(veh);
  const pts = via.map((v) => (typeof v === 'string' ? W(v) : v));
  const snaps = pts.map((p) => snapsAt(p, may, veh));
  for (let k = 0; k < snaps.length; k++) if (!snaps[k].length) return { notFound: `no lane a ${veh} may use within 1 km of waypoint ${k} (${pts[k].join(', ')})` };
  let at = null;
  let first = null;
  const ids = [];
  const legs = [];
  let sec = 0;
  const snapM = [];
  for (let k = 1; k < snaps.length; k++) {
    // the last waypoint of a loop that comes back to its start ends on the start lane where it can
    const closing = k === snaps.length - 1 && typeof via[k] === typeof via[0] && JSON.stringify(via[k]) === JSON.stringify(via[0]) && first;
    const ends = closing ? [first, ...snaps[k]] : snaps[k];
    let best = null;
    for (const A of at ? [at] : snaps[0]) {
      const r = quickest(pieces, A, ends, { may, secPerM: per, avoid: opts.avoid });
      if (!r) continue;
      const score = r.sec + SNAP_S_PER_M * ((at ? 0 : A.d) + (r.end === first ? 0 : r.end.d));
      if (!best || score < best.score) best = { ...r, A, score };
    }
    if (!best) return { notFound: `no ${veh} route from waypoint ${k - 1} to ${k} (${pts[k - 1].join(', ')} to ${pts[k].join(', ')})` };
    if (!at) { first = best.A; snapM.push(Math.round(best.A.d)); }
    ids.push(...(ids.length ? best.ids.slice(1) : best.ids));
    legs.push(best.sec);
    sec += best.sec;
    at = best.end;
    snapM.push(Math.round(best.end.d));
    // a leg that ends on the piece the next leg starts on: drop the repeat when chaining
    if (ids.length >= 2 && ids[ids.length - 1] === ids[ids.length - 2]) ids.pop();
  }
  return { ids, A: first, B: at, sec, legs, snapM };
}

/** The points of every blocked structure of grey_structures, sampled every 5 m: {id: [[x, y, z]]}. */
const blocked = {};
if (fs.existsSync(STRUCT)) {
  const S = JSON.parse(fs.readFileSync(STRUCT, 'utf8'));
  for (const s of S.structures || []) if (BLOCKED.includes(s.id)) blocked[s.id] = { label: s.label, points: s.points };
}
/** The blocked structures a drive line runs along for 30 m or more (within 4 m in plan and 2.5 m in height). */
function crossesBlocked(points) {
  const out = [];
  for (const [id, s] of Object.entries(blocked)) {
    let run = 0;
    let bestRun = 0;
    for (let i = 1; i < points.length; i++) {
      const q = points[i];
      const seg = Math.hypot(q[0] - points[i - 1][0], q[2] - points[i - 1][2]);
      let near = false;
      for (const p of s.points) if (Math.abs(p[0] - q[0]) < 4 && Math.abs(p[2] - q[2]) < 4 && Math.abs(p[1] - q[1]) < 2.5) { near = true; break; }
      run = near ? run + seg : 0;
      bestRun = Math.max(bestRun, run);
    }
    if (bestRun >= 30) out.push(id);
  }
  return out;
}

const heading = (a, b) => Math.round(Math.atan2(b[0] - a[0], -(b[2] - a[2])) * 1e4) / 1e4;
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);

/** One drive of a fixture: the route, its line and speeds, and the numbers to hold it against. */
function drive(id, label, veh, via, refs, opts = {}) {
  const r = routeVia(via, veh, opts);
  const base = { id, label, vehicle: veh, mode: VEH_MODE[veh], via: via.map((v) => (typeof v === 'string' ? v : v.join(','))), design: refs.design || null, roadMap: refs.roadMap || null };
  if (opts.note) base.note = opts.note;
  if (r.notFound) return { ...base, notFound: r.notFound };
  const { points, kmh, moved } = lineOf(pieces, r.ids, r.A, r.B, kmhOfPiece(veh), { mode: VEH_MODE[veh] });
  const t = thinLine(points, kmh);
  const kindsKm = {};
  for (const pid of r.ids) { const k = kinds.get(pid)?.kind || 'street'; kindsKm[k] = (kindsKm[k] || 0) + pieces.get(pid).len / 1000; }
  for (const k of Object.keys(kindsKm)) kindsKm[k] = r2(kindsKm[k]);
  // the share of the route on the pilot's baked roads (lanes whose design piece is src "baked pilot")
  let inPilot = 0;
  let all = 0;
  for (const pid of r.ids) { const p = pieces.get(pid); const dp = designPiece(p); if (!dp) continue; all += p.len; if (dp.src === 'baked pilot') inPilot += p.len; }
  const s0 = t.points[0];
  const s1 = t.points[Math.min(3, t.points.length - 1)];
  return {
    ...base,
    laneGraph: { km: r2(t.lengthM / 1000), min: r1(t.sec / 60), legsMin: r.legs.map((s) => r1(s / 60)), kindsKm },
    snapM: r.snapM,
    pilotShare: all ? Math.round((inPilot / all) * 100) / 100 : 0,
    start: { at: s0, heading: heading(s0, s1), lane: r.A.id },
    layers: [Math.min(...r.ids.map((q) => pieces.get(q).layer)), Math.max(...r.ids.map((q) => pieces.get(q).layer))],
    crossesBlocked: crossesBlocked(t.points),
    movedToTheLaneBeside: moved.length,
    lanes: [...new Set(r.ids)],
    lengthM: t.lengthM,
    runs: t.runs,
    points: t.points,
  };
}

const groups = { core: [], trips_car: [], trips_auto: [], loops: [], legs: [] };
// ---- trips and the ways back
DT.trips.forEach((t, k) => {
  for (const veh of ['car', 'auto']) {
    const row = t[veh];
    groups[`trips_${veh}`].push(drive(`trip${String(k + 1).padStart(2, '0')}_${veh}`, t.label, veh, [stopOf(t.from, veh), stopOf(t.to, veh)], { design: { km: row.designKm, min: row.designMin }, roadMap: { km: row.km, min: row.min } }));
  }
});
DT.tripsTheWayBack.forEach((t, k) => {
  const fwd = DT.trips[k];
  if (!t.label.startsWith(fwd.label)) throw new Error(`the way back ${k} (${t.label}) is not the way back of trip ${k} (${fwd.label})`);
  for (const veh of ['car', 'auto']) {
    const row = t[veh];
    // roads_times.mjs: the car's way back stops where a car may stop, the auto's starts at the anchor itself
    const via = veh === 'car' ? [stopOf(fwd.to, veh), stopOf(fwd.from, veh)] : [fwd.to, fwd.from];
    groups[`trips_${veh}`].push(drive(`back${String(k + 1).padStart(2, '0')}_${veh}`, t.label, veh, via, { design: null, roadMap: { km: row.km, min: row.min } }, { note: 'the design has no number for the way back' }));
  }
});
// ---- loops
DT.loops.forEach((l, k) => {
  const [, veh, via] = LOOPS.find((x) => x[0] === l.name);
  const d = designOf(via, veh);
  groups.loops.push(drive(`loop${String(k + 1).padStart(2, '0')}`, l.name, veh, via, { design: d ? { km: d.km, min: d.min, text: l.design } : { text: l.design }, roadMap: { km: l.km, min: l.min, legsMin: l.legsMin } }));
});
// ---- mission legs, each by its vehicle
DT.missionLegs.forEach((g) => {
  const opts = { mission: g.mission, allow: LEG_ALLOW[g.mission] || null };
  let d = drive(`${g.mission}_leg${g.leg}`, `${g.mission} ${g.title}: ${g.what}`, g.vehicle, [g.from, g.to], { design: { km: g.designKm, min: g.designMin }, roadMap: { km: g.km, min: g.min } }, opts);
  if (g.note && /lanes of 3 m/.test(g.note)) d = drive(d.id, d.label, g.vehicle, [g.from, g.to], { design: d.design, roadMap: d.roadMap }, { ...opts, carLanes: true, note: g.note });
  d.mission = g.mission;
  d.leg = g.leg;
  d.lead = g.lead;
  groups.legs.push(d);
});
// ---- the travel budget's alternative starts (acceptance 11): M01 leg 2 from the Chandni Chowk stand itself (the hail
// skipped), M21 leg 1 from Laxmi Nagar (the start the mission had before the map design moved it to the dhaba)
for (const [mission, leg, from, why] of [['M01', 2, 'cc_stand', 'from the Chandni Chowk stand (the hail at the stand)'], ['M21', 1, 'home', 'from Laxmi Nagar, the start before it moved to the Mehmaanpur dhaba']]) {
  const g = DT.missionLegs.find((x) => x.mission === mission && x.leg === leg);
  const d = drive(`${mission}_leg${leg}_alt`, `${mission} ${g.title}: ${g.what}, the alternative start ${why}`, g.vehicle, [from, g.to], { design: designOf([from, g.to], g.vehicle), roadMap: null }, { mission, note: `alternative start of ${mission} leg ${leg}: ${why}` });
  d.mission = mission;
  d.leg = leg;
  d.alternativeOf = `${mission}_leg${leg}`;
  groups.legs.push(d);
}
// ---- core: Bittu's morning, the M01 pair, the chase loop both ways
{
  const trip = (from, to) => DT.trips.find((t) => t.from === from && t.to === to);
  const day = DT.loops.find((l) => l.name.startsWith("Bittu's day"));
  const ito = trip('home', 'ito');
  const morningRoad = ito && day ? { km: null, min: r1(ito.auto.min + day.legsMin[1]), legsMin: [ito.auto.min, day.legsMin[1]] } : null;
  groups.core.push(drive('bittu_morning', "Bittu's morning: home, the ITO stand, on to the CP stand", 'auto', ['home', 'ito', 'cp_stand'], { design: designOf(['home', 'ito', 'cp_stand'], 'auto'), roadMap: morningRoad }, { note: 'road map: the ITO trip by auto and leg 2 of Bittu\'s day (ITO to CP)' }));
  const m01 = DT.missionLegs.find((g) => g.mission === 'M01' && g.leg === 2);
  const lanePiece = (p) => { const d = designPiece(p); const k = kinds.get(p.id)?.kind; return k === 'lane' && !(d && (/Netaji Subhash|Asaf Ali|Ajmeri|Chelmsford|Ring Road/.test(d.name || '') || d.pattern === 'forecourt road' || d.pattern === 'u-turn gap')); };
  groups.core.push(drive('m01_gali', 'M01 leg 2 by the gali of Kagazi Bazaar', 'auto', [m01.from, GALI, m01.to], { design: { km: m01.designKm, min: m01.designMin }, roadMap: { km: DT.m01.gali.km, min: DT.m01.gali.min } }, { note: 'through the middle of the Kagazi Bazaar gali (final_network.json w264592551.5)' }));
  groups.core.push(drive('m01_main', 'M01 leg 2 held to the main roads', 'auto', [m01.from, m01.to], { design: { km: m01.designKm, min: m01.designMin }, roadMap: { km: DT.m01.mainRoad.km, min: DT.m01.mainRoad.min } }, { avoid: lanePiece, note: 'no lane-kind piece but the main road names of roads_times.mjs' }));
  const chase = LOOPS.find((x) => x[0] === CHASE);
  const cl = DT.loops.find((l) => l.name === CHASE);
  const rev = [...chase[2]].reverse();
  groups.core.push(drive('chase_cp_outer_cw', `${CHASE}: the chase loop, clockwise`, 'car', chase[2], { design: designOf(chase[2], 'car'), roadMap: { km: cl.km, min: cl.min } }));
  groups.core.push(drive('chase_cp_outer_ccw', `${CHASE}: the chase loop, the other way`, 'car', rev, { design: designOf(rev, 'car'), roadMap: { km: cl.km, min: cl.min } }));
}

fs.mkdirSync(OUT, { recursive: true });
const hashes = {};
for (const [g, drives] of Object.entries(groups)) {
  const out = {
    _doc: `Timed drives of the grey test, group ${g} (P2-194), made by tools/fixtures/gen_grey_drives.mjs from the lane graph of the frame tile set and roads/drive_times.json. World metres [x, y, z] (east +X, north -Z). runs: [[s, km/h]] the speed of the road kind from distance s on. laneGraph: the route at those speeds with no starts or stops. Rerun after a frame bake.`,
    bakeHash: index.bakeHash,
    group: g,
    timeScale: TIME_SCALE,
    speedsKmh: SPEEDS,
    drives,
  };
  const text = JSON.stringify(out) + '\n';
  fs.writeFileSync(path.join(OUT, `${g}.json`), text);
  hashes[g] = crypto.createHash('sha256').update(text).digest('hex').slice(0, 14);
  const nf = drives.filter((d) => d.notFound);
  const km = drives.reduce((s, d) => s + (d.lengthM || 0), 0) / 1000;
  const min = drives.reduce((s, d) => s + (d.laneGraph ? d.laneGraph.min : 0), 0);
  console.log(`${g}: ${drives.length} drives, ${nf.length} not found, ${km.toFixed(1)} km, ${min.toFixed(0)} min at the design speeds${nf.length ? ': ' + nf.map((d) => `${d.id} (${d.notFound})`).join('; ') : ''}`);
}
console.log(`${BARRED.size} lane pieces run through a closure that stops traffic; ${[...pieces.values()].filter(shut).length} lie on pieces the design shuts: no route uses them`);
console.log(`bake ${index.bakeHash}; fixture hashes ${JSON.stringify(hashes)}`);
