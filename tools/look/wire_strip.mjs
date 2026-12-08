#!/usr/bin/env node
// The look-dev street strip of the wire mass (P2-1039): three electric poles on the kerb line of the look-dev stage,
// two building fronts behind the walk, and the mass the placement system lays over them (tools/bake/areas/wire_mass.ts
// layMass, the same call the street makes). Writes game/data/lookdev_wire_strip.json, which the stage draws for the
// asset id electric_pole__strip_<new|used|old> (game/scenes/lookdev/lookdev_strip.gd). Stage metres: east +X, north
// -Z, the road to the south (+Z), the walk top at the stage strip's `top`.
//   node tools/look/wire_strip.mjs [--seed n]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { depthOf, layMass, MASS } from '../bake/areas/wire_mass.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOP = 0.15;
/** The poles: 26 m apart on the kerb line (a market street's pitch, 25 to 35 m), their fronts to the road. */
export const POLES = [-26, 0, 26].map((x) => ({ x, y: TOP, z: 0.55, fx: 0, fz: 1 }));
/** Two fronts behind the walk (its north edge at z -6): an older four storey and a five storey with a gap between; and
 * (P2-1042) two across the road (its far walk's back at z 14.5, facing north), off the 25 m cell's line of sight, where
 * a share of the drops crosses the street. */
export const FRONTS = [
  { x0: -30, z0: -6, x1: -1.5, z1: -6, y: TOP, h: 13.2 },
  { x0: 1.5, z0: -6, x1: 30, z1: -6, y: TOP, h: 16.4 },
  { x0: -40, z0: 14.5, x1: -13, z1: 14.5, y: TOP, h: 14.6, across: true },
  { x0: 13, z0: 14.5, x1: 40, z1: 14.5, y: TOP, h: 12.8, across: true },
];

/** The road between the two walks (z, m) and the clear height every line keeps over it (CEA, as the street's `clear`). */
export const ROAD = [1.15, 12.5];
export const CLEAR = 5.8;

/** Whether a bay or drop keeps CLEAR over the road (as the street's lane check, wire_mass.ts overLanes). */
export function overRoad(p) {
  if (!p.span) return true;
  const [cx, cy, cz, sy] = p.span;
  const h = MASS.bay / 2;
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const z = p.z + cz * h * (2 * t - 1);
    const y = p.y + MASS.top * sy + cy * h * (2 * t - 1) - sy * depthOf(p.k, t);
    if (z > ROAD[0] && z < ROAD[1] && y - TOP < CLEAR) return false;
  }
  return true;
}

export function strip(seed = 1039) {
  const pieces = layMass(POLES, FRONTS, MASS, seed, overRoad).map((p) => ({ ...p, x: +p.x.toFixed(4), y: +p.y.toFixed(4), z: +p.z.toFixed(4), yaw: +p.yaw.toFixed(5), ...(p.span ? { span: p.span.map((v) => +v.toFixed(5)) } : {}) }));
  return {
    _doc: 'The wire mass street strip of the look-dev stage (P2-1039): written by tools/look/wire_strip.mjs from tools/bake/areas/wire_mass.ts layMass; drawn by game/scenes/lookdev/lookdev_strip.gd. Do not edit by hand.',
    seed, top: TOP, poles: POLES, fronts: FRONTS, pieces,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--seed');
  const s = strip(i > 0 ? Number(process.argv[i + 1]) : 1039);
  const f = path.join(ROOT, 'game', 'data', 'lookdev_wire_strip.json');
  fs.writeFileSync(f, `${JSON.stringify(s, null, 1)}\n`);
  const by = {};
  for (const p of s.pieces) by[`${p.role} ${p.k}`] = (by[`${p.role} ${p.k}`] || 0) + 1;
  console.log(`wire strip: ${s.pieces.length} pieces (${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ')}) -> ${path.relative(ROOT, f)}`);
}
