#!/usr/bin/env node
// Writes harness/data/fixtures/route_m01.json (P2-1076, GAMEPLAY_TRACK.md GP-13): the places and drive lines of M01
// "Train at 6:10" on the lane graph of the composite city (game/world/tiles_city, the pilot set round the route), for
// the play script harness/verify/milestones/M01.js and the route scenarios route_m01_gali, route_m01_main and
// m01_fail_retry. Places are block "centre" metres (x east, z south; world = block + the frame offset), as
// game/data/missions/M01.json holds them; lines are world metres [x, y, z] on lane pieces an auto may use.
//   hail     the family on the east kerb of Netaji Subhash Marg about 120 m south of the auto stand (block PD-01)
//   drop     the Ajmeri Gate forecourt of New Delhi station (block ST-01), the end of leg 2
//   hail2    the nervous man, 45 m on from the drop along leg 3
//   pahadi   Pahadi Market on Janpath (block CP-05), the end of leg 3
//   gali     leg 2 through the Kagazi Bazaar gali (the lane router's quickest, through the gali's middle piece)
//   main     leg 2 held off the Kagazi Bazaar galis (every piece of the gali block closed): the main roads round it
//   leg3     hail2 to Pahadi Market
// Long legs checkpoint by time (M01.json checkpoint_every_s), so the lines carry no progress rings.
// Rerun after a bake that changes game/world/tiles or tiles_city:   node tools/fixtures/gen_m01_routes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readComposite } from './citygraph.mjs';
import { route, thin, lengthOf, dirOf } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'route_m01.json');
/** The centre block's frame offset (game/world/tiles_city/index.json offset): world = block + OFF. */
let OFF = [621.6, 467.2];

/** Lane pieces of each place (picked on the pilot bake of 2026-12; the tool refuses when the bake drops one). */
export const PLACES = {
  hail: { piece: 's3815.2:1', block: [705, -4530], what: 'the family, east kerb of Netaji Subhash Marg south of the stand (PD-01)' },
  drop: { piece: 's4956.2:0', block: [-565, -3672], what: 'the Ajmeri Gate forecourt of New Delhi station (ST-01)' },
  // P2-1149 (R-143): the kerb lane of Janpath southbound (s4215.3, 3.46 m wide, its centre about 1.95 m from the east
  // kerb face; s4215.2 is a 1.94 m strip half on the kerb), not the middle lane .4: the auto stops by the kerb and the
  // nervous man steps off onto the footpath
  pahadi: { piece: 's4215.3:0', block: [-974, -1650], what: 'Pahadi Market on Janpath (CP-05)' },
};
/** The middle piece of the Kagazi Bazaar gali the gali line runs through (Chawri Bazar, final_network w264592551). */
export const GALI_PIECE = 's2756.3:0';
/** The gali block: pieces with a point in it are closed to the main-road line (block metres). */
export const GALI_BOX = { x0: -330, x1: 300, z0: -4200, z1: -3950 };
/**
 * Pieces the main-road line keeps off (id prefixes): the secondary_link slip road at world (1268, -4748), whose kerb
 * lane crosses the nose of its island (a driven auto hits the kerb at 30 km/h; a refine row for the world lane). The
 * line takes the main road through the junction instead.
 */
export const MAIN_CLOSED = ['s5170.', 'jn913282200.', 'jn913282411.'];
/** The nervous man waits this far on from the drop along leg 3 (m). */
export const HAIL2_ON_M = 45;
/** The kerb is this far left of the lane centre (m): a hail point stands there. */
export const KERB_M = 3.0;
/** The average speed the expected seconds assume (m/s): an auto in town, stops and bends included. */
export const AVG_MS = 8.0;
/** The cost of a turn (m per unit of 1 - cos), the lane router's own. */
export const TURN_COST = Number(process.env.M01_TURN_COST || 60);
/** No link turns more than this (degrees): no U-turn through a median gap, which a driven auto cannot follow. */
export const MAX_TURN_DEG = Number(process.env.M01_MAX_TURN_DEG || 140);

const r3 = (v) => Math.round(v * 1000) / 1000;
const r1 = (v) => Math.round(v * 10) / 10;
const toBlock = (q) => [r1(q[0] - OFF[0]), r1(q[2] - OFF[1])];

/** Arc length of each point of a line. */
export function arcs(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  return s;
}

/** The point at arc length t and the direction there. */
export function at(pts, t) {
  const s = arcs(pts);
  for (let i = 1; i < pts.length; i++) {
    if (s[i] >= t || i === pts.length - 1) {
      const L = s[i] - s[i - 1] || 1;
      const f = Math.max(0, Math.min(1, (t - s[i - 1]) / L));
      const p = pts[i - 1].map((v, j) => v + (pts[i][j] - v) * f);
      return { p, dir: [(pts[i][0] - pts[i - 1][0]) / L, (pts[i][2] - pts[i - 1][2]) / L] };
    }
  }
  return { p: pts[0], dir: [0, 1] };
}

/** Arc length on `pts` nearest to world (x, z), searched from arc `from` on. */
export function project(pts, x, z, from = 0) {
  const s = arcs(pts);
  let best = { d: Infinity, t: 0 };
  for (let i = 1; i < pts.length; i++) {
    if (s[i] < from) continue;
    const a = pts[i - 1];
    const b = pts[i];
    const vx = b[0] - a[0];
    const vz = b[2] - a[2];
    const L2 = vx * vx + vz * vz || 1e-9;
    const f = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[2]) * vz) / L2));
    const d = Math.hypot(a[0] + vx * f - x, a[2] + vz * f - z);
    if (d < best.d) best = { d, t: s[i - 1] + f * Math.sqrt(L2) };
  }
  return best;
}

/** The line from arc t0 to t1 of pts. */
export function cut(pts, t0, t1) {
  const s = arcs(pts);
  const out = [at(pts, t0).p];
  for (let i = 0; i < pts.length; i++) if (s[i] > t0 + 0.05 && s[i] < t1 - 0.05) out.push(pts[i]);
  out.push(at(pts, t1).p);
  return out;
}

/** A lane change is eased over up to this much of the piece before it (m): the line runs diagonally across. */
export const LANE_CHANGE_M = 20;

/**
 * The points of a chain of pieces. Where the chain changes lane (a link withLaneChanges added: not in the baked
 * piece's own next, so the next piece starts beside the end of this one, usually a junction connector), the last
 * LANE_CHANGE_M (at most 60 %) of the piece before is left out, so the line moves across diagonally on the approach
 * instead of jumping 3 m sideways in one step; the piece after keeps all its points (a junction's bend stays whole).
 */
export function lineOfIds(pieces, ids) {
  const all = [];
  for (let k = 0; k < ids.length; k++) {
    const p = pieces.get(ids[k]);
    let pts = p.pts;
    if (k + 1 < ids.length && p.laneChangeTo?.has(ids[k + 1])) {
      const s = arcs(pts);
      const L = s[s.length - 1];
      const t1 = L - Math.min(LANE_CHANGE_M, L * 0.6);
      const kept = pts.filter((_, i) => s[i] <= t1 + 1e-6);
      pts = kept.length ? kept : [pts[0]];
    }
    for (const q of pts) {
      const last = all[all.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[2] - last[2]) > 0.05) all.push(q);
    }
  }
  return all;
}

/** A drive line from world point A on piece a to world point B on piece b, through `via` pieces, on `graph`. */
export function driveLine(graph, a, A, b, B, via = []) {
  const chain = [a, ...via, b];
  let ids = [a];
  for (let k = 1; k < chain.length; k++) {
    const leg = chain[k - 1] === chain[k] ? [chain[k]] : route(graph, chain[k - 1], chain[k], { mode: 'auto', turnCost: TURN_COST, maxTurnDeg: MAX_TURN_DEG });
    if (!leg) throw new Error(`no auto route from ${chain[k - 1]} to ${chain[k]}`);
    ids = ids.concat(leg.slice(1));
  }
  const all = lineOfIds(graph, ids);
  const t0 = project(all, A[0], A[2]).t;
  const t1 = project(all, B[0], B[2], t0 + 1).t;
  const pts = thin(cut(all, t0, t1), 0.25).map((q) => q.map(r3));
  return { ids, pts, lengthM: Math.round(lengthOf(pts)) };
}

/**
 * The graph with lane changes: a piece also links on to what its sibling lanes link to (same street and segment,
 * `s<way>.<lane>:<seg>`, running the same way, ends within 8 m), as a driver changes lane before a junction. The bake's
 * links keep each lane to its own turns, so without this a line loops a block to make a turn from the wrong lane.
 */
export function withLaneChanges(pieces) {
  const groups = new Map();
  for (const [id, p] of pieces) {
    const m = /^(s\d+)\.\d+:(\d+)$/.exec(id);
    if (!m) continue;
    const k = `${m[1]}:${m[2]}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const out = new Map([...pieces].map(([k, p]) => [k, { ...p, next: [...p.next] }]));
  const end = (p) => p.pts[p.pts.length - 1];
  for (const ps of groups.values()) for (const a of ps) for (const b of ps) {
    if (a === b || a.pts.length < 2 || b.pts.length < 2) continue;
    const da = dirOf(a.pts[a.pts.length - 2], end(a));
    const db = dirOf(b.pts[b.pts.length - 2], end(b));
    if (da[0] * db[0] + da[1] * db[1] < 0.9 || Math.hypot(end(a)[0] - end(b)[0], end(a)[2] - end(b)[2]) > 8) continue;
    const oa = out.get(a.id);
    for (const n of b.next) if (!oa.next.includes(n)) { oa.next.push(n); (oa.laneChangeTo ||= new Set()).add(n); }
  }
  return out;
}

/** The lane point of a place: the point of its piece nearest the block point. */
export function lanePoint(pieces, place) {
  const p = pieces.get(place.piece);
  if (!p) throw new Error(`no lane piece ${place.piece}: the bake moved the M01 lanes, pick them again`);
  const w = [place.block[0] + OFF[0], place.block[1] + OFF[1]];
  const t = project(p.pts, w[0], w[1]).t;
  return { piece: p, t, ...at(p.pts, t) };
}

/** A kerb point KERB_M to the left of a lane point (left of travel: east +X, south +Z; left = (dz, -dx)). */
export function kerbOf(lp) {
  return [lp.p[0] + lp.dir[1] * KERB_M, lp.p[1], lp.p[2] - lp.dir[0] * KERB_M];
}

/**
 * The kerb line beside a lane point (P2-1149): the face of the baked kerb mesh nearest to the left of the lane (left of
 * travel), from the tile of the composite city that holds the point. {offM: lane centre to the kerb face (m), at: world
 * [x, z] of the face across from the lane point, left: the unit normal from the road toward the kerb}, or null when no
 * kerb stands within 8 m to the left (kerb vertices within 3 m along the road, at road level: the face's foot).
 */
export function kerbLine(WORLD, index, lp) {
  const left = [lp.dir[1], -lp.dir[0]];
  let best = null;
  for (const rec of index.tiles) {
    const o = rec.origin;
    if (!o || lp.p[0] < o[0] - 1 || lp.p[0] > o[0] + 251 || lp.p[2] < o[2] - 1 || lp.p[2] > o[2] + 251) continue;
    const buf = fs.readFileSync(path.join(WORLD, rec.file));
    const hl = buf.readUInt32LE(8);
    const h = JSON.parse(buf.subarray(12, 12 + hl).toString('latin1'));
    const m = (h.meshes || []).find((q) => q.name === 'kerb');
    if (!m) continue;
    const base = 12 + hl + m.pos;
    for (let i = 0; i < m.vertices; i++) {
      const a = base + i * 12;
      const x = h.origin[0] + buf.readFloatLE(a);
      const y = h.origin[1] + buf.readFloatLE(a + 4);
      const z = h.origin[2] + buf.readFloatLE(a + 8);
      const dx = x - lp.p[0];
      const dz = z - lp.p[2];
      const along = dx * lp.dir[0] + dz * lp.dir[1];
      const side = dx * left[0] + dz * left[1];
      if (Math.abs(along) > 3 || side <= 0 || side > 8 || y > lp.p[1] + 0.08) continue;
      if (!best || side < best.offM) best = { offM: side };
    }
  }
  if (!best) return null;
  return { offM: r3(best.offM), at: [r3(lp.p[0] + left[0] * best.offM), r3(lp.p[2] + left[1] * best.offM)], left: left.map(r3) };
}

const headingDeg = (dir) => Math.round(((Math.atan2(dir[0], -dir[1]) * 180) / Math.PI + 360) % 360);

export function build(WORLD = path.join(ROOT, 'game', 'world')) {
  const { index, pieces: baked } = readComposite(WORLD);
  const pieces = withLaneChanges(baked);
  if (Array.isArray(index.offset)) OFF = index.offset;
  const hail = lanePoint(pieces, PLACES.hail);
  const drop = lanePoint(pieces, PLACES.drop);
  const pahadi = lanePoint(pieces, PLACES.pahadi);
  const gali = driveLine(pieces, PLACES.hail.piece, hail.p, PLACES.drop.piece, drop.p, [GALI_PIECE]);
  const inBox = (p) => p.pts.some((q) => { const x = q[0] - OFF[0]; const z = q[2] - OFF[1]; return x > GALI_BOX.x0 && x < GALI_BOX.x1 && z > GALI_BOX.z0 && z < GALI_BOX.z1; });
  const closed = (k) => MAIN_CLOSED.some((pre) => k.startsWith(pre));
  const noGali = new Map([...pieces].map(([k, p]) => [k, inBox(p) || closed(k) ? { ...p, modes: [] } : p]));
  const main = driveLine(noGali, PLACES.hail.piece, hail.p, PLACES.drop.piece, drop.p);
  if (main.ids.some((id) => inBox(pieces.get(id)))) throw new Error('the main-road line enters the gali block');
  if (!gali.ids.includes(GALI_PIECE)) throw new Error('the gali line misses the gali');
  const leg3all = driveLine(pieces, PLACES.drop.piece, drop.p, PLACES.pahadi.piece, pahadi.p);
  const h2 = at(leg3all.pts, HAIL2_ON_M);
  const leg3 = { ids: leg3all.ids, pts: cut(leg3all.pts, HAIL2_ON_M, lengthOf(leg3all.pts)).map((q) => q.map(r3)) };
  leg3.lengthM = Math.round(lengthOf(leg3.pts));
  const toHail2 = cut(leg3all.pts, 0, HAIL2_ON_M).map((q) => q.map(r3));
  const place = (lp, what) => ({ block: toBlock(lp.p), lane: lp.p.map(r3), kerb: toBlock(kerbOf(lp)), headingDeg: headingDeg(lp.dir), what });
  const places = {
    hail: { ...place(hail, PLACES.hail.what), piece: PLACES.hail.piece },
    drop: { ...place(drop, PLACES.drop.what), piece: PLACES.drop.piece },
    hail2: { ...place({ p: h2.p, dir: h2.dir }, 'the nervous man, 45 m on from the drop along leg 3') },
    pahadi: { ...place(pahadi, PLACES.pahadi.what), piece: PLACES.pahadi.piece, kerbLine: kerbLine(WORLD, index, pahadi) },
  };
  return {
    _doc: 'M01 Train at 6:10 (P2-1076, tools/fixtures/gen_m01_routes.mjs): places (block centre metres; lane: world metres on the lane, kerb: block metres of the hail point beside it) and drive lines (world metres [x, y, z] on lane pieces an auto may use) on the composite city lane graph. gali: leg 2 through the Kagazi Bazaar gali; main: leg 2 held off the gali block; leg3: the nervous man to Pahadi Market. expectedS at 8 m/s.',
    offset: OFF,
    places,
    gali: { lengthM: gali.lengthM, expectedS: Math.round(gali.lengthM / AVG_MS), points: gali.pts },
    main: { lengthM: main.lengthM, expectedS: Math.round(main.lengthM / AVG_MS), points: main.pts },
    toHail2: { lengthM: Math.round(lengthOf(toHail2)), points: toHail2 },
    leg3: { lengthM: leg3.lengthM, expectedS: Math.round(leg3.lengthM / AVG_MS), points: leg3.pts },
  };
}

function main() {
  const rec = build();
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n');
  const p = rec.places;
  console.log(`route_m01: gali ${rec.gali.lengthM} m (${rec.gali.points.length} pts), main ${rec.main.lengthM} m, leg3 ${rec.leg3.lengthM} m -> ${path.relative(ROOT, OUT)}`);
  for (const [k, v] of Object.entries(p)) console.log(`  ${k.padEnd(7)} block ${v.block.join(', ')} kerb ${v.kerb.join(', ')} heading ${v.headingDeg}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
