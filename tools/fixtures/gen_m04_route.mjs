#!/usr/bin/env node
// Writes harness/data/fixtures/route_m04_main_road.json (P2-372): the M04 getaway line of the scenario
// route_m04_main_road. A scooter comes out of the lane at Gurdwara Sis Ganj Sahib's east wall (blueprint pd02 mouth x
// 0.333, the Dariba Kalan lane that runs south into PD-05), turns right onto the south walking piece of Chandni Chowk and
// rides east along its median-side lane, through the PD-02 ring, the Chowk east of x 0.513 and the golden Chowk, to the
// Red Fort end before Netaji Subhash Marg. The Chowk's pieces are one-way pairs for the traffic model and closed to
// motor modes; the getaway rides the south piece east, against its lane direction, the way a fixer would: the line is
// the lane pieces' own points (reversed where the ride runs against them), joined straight across the lane mouths.
// World metres [x, y, z] (east +X, north -Z). Rerun after a bake that changes game/world/tiles:
//   node tools/fixtures/gen_m04_route.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLaneGraph, thin, lengthOf } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'route_m04_main_road.json');

/** The ride: lane pieces in order, a minus runs one backwards. The Dariba lane north to the mouth, then the south
 * piece's median-side lane (the `.3` lanes) east. */
export const PIECES = ['s1066.1:0', '-s3640.3:1', '-s3640.3:0', '-s3639.3:0', '-s3634.3:0', '-s3633.3:1', '-s3633.3:0'];
/** The ride ends this far (m) before the last piece's end: the Red Fort end of the Chowk, short of the access
 * bollards at Netaji Subhash Marg. */
export const END_SHORT_M = 14;

function main() {
  const { index, pieces } = readLaneGraph(TILES);
  const all = [];
  for (const ref of PIECES) {
    const back = ref.startsWith('-');
    const p = pieces.get(back ? ref.slice(1) : ref);
    if (!p) throw new Error(`no lane piece ${ref} in ${TILES}: the bake moved the Chowk's lanes, pick them again`);
    all.push(...(back ? [...p.pts].reverse() : p.pts));
  }
  let pts = thin(all, 0.1);
  // cut the end short
  let left = END_SHORT_M;
  while (pts.length > 2 && left > 0) {
    const a = pts[pts.length - 2];
    const b = pts[pts.length - 1];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (L <= left) { pts.pop(); left -= L; continue; }
    const f = (L - left) / L;
    pts[pts.length - 1] = a.map((v, j) => v + (b[j] - v) * f);
    left = 0;
  }
  pts = pts.map((q) => q.map((v) => Math.round(v * 1000) / 1000));
  const rec = {
    _doc: 'The M04 getaway line of scenario route_m04_main_road (P2-372, tools/fixtures/gen_m04_route.mjs): from the Dariba Kalan lane mouth at Gurdwara Sis Ganj Sahib east along the south walking piece of Chandni Chowk to the Red Fort end. World metres [x, y, z] on the lane pieces listed (a minus: ridden backwards). start: the first point and its compass heading, the spawn pin pd02_dariba_scooter stands there.',
    bakeHash: index.bakeHash,
    pieces: PIECES,
    lengthM: Math.round(lengthOf(pts)),
    start: { at: pts[0], headingDeg: Math.round(((Math.atan2(pts[1][0] - pts[0][0], -(pts[1][2] - pts[0][2])) * 180) / Math.PI + 360) % 360) },
    points: pts,
  };
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n');
  console.log(`route_m04_main_road: ${rec.lengthM} m, ${pts.length} points, start ${pts[0].join(', ')} heading ${rec.start.headingDeg}, end ${pts[pts.length - 1].join(', ')} -> ${path.relative(ROOT, OUT)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
