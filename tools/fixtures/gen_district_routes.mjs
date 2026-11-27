#!/usr/bin/env node
// Writes harness/data/fixtures/district_routes.json (P2-510): the drive of the kit residency scenario, from the golden
// street (the start pin chandni_bollards_nsm: Netaji Subhash Marg southbound short of Chandni Chowk, a car) to
// Connaught Place, on car lanes of the baked tiles (tools/fixtures/lanegraph.mjs, the way gen_stream_routes.mjs reads
// them), plus the places of the scenario's teleports. World metres [x, y, z] (east +X, north -Z), every point on a drawn
// lane at its height. Rerun after a bake that changes game/world/tiles.hash:  node tools/fixtures/gen_district_routes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoToWorld } from '../geo/projection.ts';
import { readLaneGraph, nearest as nearestIn, route as routeIn, polyline as polylineIn, lengthOf } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'district_routes.json');
const { index, pieces } = readLaneGraph(TILES);
const [offX, offZ] = index.offset;
const pins = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'spawn_pins.json'), 'utf8')).pins;
const placeList = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'districts', 'places.json'), 'utf8')).places;
const geo = Object.fromEntries(placeList.filter((p) => ['india_gate', 'connaught_place'].includes(p.id)).map((p) => [p.id, [p.lat, p.lon]]));
geo.golden = [pins.chandni_bollards_nsm.lat, pins.chandni_bollards_nsm.lon];
const places = {};
for (const [id, [lat, lon]] of Object.entries(geo)) {
  const w = geoToWorld(lat, lon);
  const n = nearestIn(pieces, w.x + offX, w.z + offZ, { mode: 'car' });
  if (!n) throw new Error(`no car lane within 400 m of ${id}`);
  places[id] = { lat, lon, lane: n.id, at: n.at.map((v) => Math.round(v * 1000) / 1000), offM: Math.round(n.d * 10) / 10 };
}
const ids = routeIn(pieces, places.golden.lane, places.connaught_place.lane, { mode: 'car' });
if (!ids) throw new Error('no car route from the golden street to Connaught Place');
const pts = polylineIn(pieces, ids);
const out = {
  _doc: 'The kit residency drive (P2-510, scenario kit_residency_drive): golden_cp from the start pin chandni_bollards_nsm on Netaji Subhash Marg to Connaught Place on car lanes; places: the teleports of kit_residency. Written by tools/fixtures/gen_district_routes.mjs; rerun after a bake that changes game/world/tiles.hash.',
  bakeHash: index.bakeHash,
  places,
  routes: { golden_cp: { lengthM: Math.round(lengthOf(pts)), points: pts } },
};
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`district routes: golden_cp ${out.routes.golden_cp.lengthM} m in ${pts.length} points`);
for (const [id, p] of Object.entries(places)) console.log(`  ${id}: lane ${p.lane} ${p.offM} m off, at ${p.at.join(', ')}`);
