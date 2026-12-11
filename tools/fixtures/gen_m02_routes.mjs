#!/usr/bin/env node
// Writes harness/data/fixtures/route_m02.json (P2-1077, GAMEPLAY_TRACK.md GP-14): the places and drive lines of M02
// "Who wants the bag" on the lane graph of the composite city, for the play script harness/verify/milestones/M02.js
// and the route scenarios route_m02_main, route_m02_service_lane and m02_fail_retry. Lines are world metres [x, y, z]
// on lane pieces an auto may use (east +X, north -Z); places are plain world metres (block "", as M02.json holds them).
//   stand    the auto stand on Janpath south of Connaught Place (spawn pin cp_auto_stand, facing north): M02 starts here
//            in the milestone run (the phone text after a saved M01)
//   circle   north up Janpath and round the CP outer circle to the Barakhamba mouth (block CP-03), both routes
//   main     the circle to the Hailey lane by Agrasen ki Baoli on the main roads (the lane router's quickest)
//   service  the circle to the same lane through the service lanes behind the blocks (service and residential pieces
//            cost a quarter and a little over half, the main roads two and a half times)
//   hideout  the quiet lane by Agrasen ki Baoli (block CP-07), the hide-out stop
// Rerun after a bake that changes game/world/tiles or tiles_city:   node tools/fixtures/gen_m02_routes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readComposite } from './citygraph.mjs';
import { route, thin, lengthOf } from './lanegraph.mjs';
import { withLaneChanges, lineOfIds, project, cut, at } from './gen_m01_routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'route_m02.json');

/** Lane pieces of each place (picked on the pilot bake of 2026-12; the tool refuses when the bake drops one). */
export const PLACES = {
  stand: { piece: 's4032.3:1', at: [-359.6, -1300.1], what: 'the auto stand on Janpath, south of CP (cp_auto_stand)' },
  mouth: { piece: 's4108.2:0', at: [-10, -1801], what: 'the CP outer circle at the Barakhamba mouth (CP-03)' },
  hideout: { piece: 's1904.1:0', at: [178, -975], what: 'the quiet Hailey lane by Agrasen ki Baoli (CP-07)' },
};
/** The service line's costs per class (the lane router's length factor is replaced by these). */
export const SERVICE_COST = { service: 0.25, residential: 0.6, unclassified: 0.6, living_street: 0.6 };
export const MAIN_COST = 2.5;
/** The average speed the expected seconds assume (m/s): an auto in a chase, bends included. */
export const AVG_MS = 10.0;
const TURN = { mode: 'auto', turnCost: 60, maxTurnDeg: 140 };

const r3 = (v) => Math.round(v * 1000) / 1000;
const r1 = (v) => Math.round(v * 10) / 10;

/** The ids of a route through `chain` on `graph`. */
function chainIds(graph, chain) {
  let ids = [chain[0]];
  for (let k = 1; k < chain.length; k++) {
    const leg = route(graph, chain[k - 1], chain[k], TURN);
    if (!leg) throw new Error(`no auto route from ${chain[k - 1]} to ${chain[k]}`);
    ids = ids.concat(leg.slice(1));
  }
  return ids;
}

/** The line of `ids` cut from the point nearest A to the point nearest B. */
function lineOf(pieces, ids, A, B) {
  const all = lineOfIds(pieces, ids);
  const t0 = project(all, A[0], A[1]).t;
  const t1 = project(all, B[0], B[1], t0 + 1).t;
  return thin(cut(all, t0, t1), 0.25).map((q) => q.map(r3));
}

/** Metres of each class along ids. */
function classes(pieces, ids) {
  const out = {};
  for (const id of ids) { const p = pieces.get(id); out[p.cls] = Math.round((out[p.cls] || 0) + p.len); }
  return out;
}

export function build(WORLD = path.join(ROOT, 'game', 'world')) {
  const { pieces: baked } = readComposite(WORLD);
  const pieces = withLaneChanges(baked);
  for (const [k, p] of Object.entries(PLACES)) if (!pieces.has(p.piece)) throw new Error(`no lane piece ${p.piece} (${k}): the bake moved the M02 lanes, pick them again`);
  const svc = new Map([...pieces].map(([k, p]) => [k, { ...p, len: p.len * (SERVICE_COST[p.cls] ?? MAIN_COST) }]));
  const circleIds = chainIds(pieces, [PLACES.stand.piece, PLACES.mouth.piece]);
  const mainIds = chainIds(pieces, [PLACES.mouth.piece, PLACES.hideout.piece]);
  const svcIds = chainIds(svc, [PLACES.mouth.piece, PLACES.hideout.piece]);
  const main = lineOf(pieces, [...circleIds, ...mainIds.slice(1)], PLACES.stand.at, PLACES.hideout.at);
  const service = lineOf(pieces, [...circleIds, ...svcIds.slice(1)], PLACES.stand.at, PLACES.hideout.at);
  const mc = classes(pieces, mainIds);
  const sc = classes(pieces, svcIds);
  if ((sc.service || 0) < 150) throw new Error(`the service line has only ${sc.service || 0} m of service lane`);
  if ((mc.service || 0) > 0) throw new Error('the main line takes a service lane');
  // the fork: the first point of the service line more than 15 m from the main line
  const circleM = lengthOf(lineOf(pieces, circleIds, PLACES.stand.at, PLACES.mouth.at));
  const forkS = service.findIndex((q, i) => i > 0 && project(main, q[0], q[2]).d > 15);
  const hp = pieces.get(PLACES.hideout.piece);
  const ht = project(hp.pts, PLACES.hideout.at[0], PLACES.hideout.at[1]).t;
  const hide = at(hp.pts, ht);
  const via = (pts, frac) => { const q = at(pts, lengthOf(pts) * frac).p; return { block: '', x: r1(q[0]), z: r1(q[2]) }; };
  return {
    _doc: 'M02 Who wants the bag (P2-1077, tools/fixtures/gen_m02_routes.mjs): drive lines from the CP auto stand (cp_auto_stand) north up Janpath, round the CP outer circle to the Barakhamba mouth, then on the main roads (main) or through the service lanes behind the blocks (service) to the quiet Hailey lane by Agrasen ki Baoli (hideout). World metres; lines [x, y, z] on lane pieces an auto may use. expectedS at 10 m/s.',
    places: {
      stand: { at: PLACES.stand.at, what: PLACES.stand.what },
      mouth: { at: PLACES.mouth.at, what: PLACES.mouth.what },
      hideout: { block: '', x: r1(hide.p[0]), z: r1(hide.p[2]), lane: hide.p.map(r3), what: PLACES.hideout.what },
      fork: forkS > 0 ? service[forkS - 1].map(r1) : null,
      mainVia: via(main, 0.78),
      serviceVia: via(service, 0.7),
    },
    circleM: Math.round(circleM),
    main: { lengthM: Math.round(lengthOf(main)), expectedS: Math.round(lengthOf(main) / AVG_MS), classes: mc, points: main },
    service: { lengthM: Math.round(lengthOf(service)), expectedS: Math.round(lengthOf(service) / AVG_MS), classes: sc, points: service },
  };
}

function main() {
  const rec = build();
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n');
  console.log(`route_m02: circle ${rec.circleM} m, main ${rec.main.lengthM} m ${JSON.stringify(rec.main.classes)}, service ${rec.service.lengthM} m ${JSON.stringify(rec.service.classes)} -> ${path.relative(ROOT, OUT)}`);
  console.log(`  hideout ${rec.places.hideout.x}, ${rec.places.hideout.z}  fork ${rec.places.fork}  mainVia ${JSON.stringify(rec.places.mainVia)}  serviceVia ${JSON.stringify(rec.places.serviceVia)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
