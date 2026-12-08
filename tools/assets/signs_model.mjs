#!/usr/bin/env node
// The road signs built in Blender, one command a kind (P2-852, harness/design/BLENDER_TASKS.md B4):
//   node tools/assets/signs_model.mjs <road_sign|sign_post|traffic_signal> [--low-only] [any blender_bake.mjs flag: --wear all --lookdev old ...]
// 1. builds the game mesh in headless Blender (tools/assets/signs_blender.py, or signal_blender.py for the crossing
//    signal: <kind>_LOD0..2 with the paint in the
//    vertex colours, the collision body and shape, the front marker) into
//    harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. carries the code kind's collision onto it (lamps_model.mjs finishLow) and stamps it blender_model; road_sign's
//    convex hull points at an unattached mesh of the code glb that the Blender export cannot carry, so its shape
//    becomes the box round the board and both posts (ROAD_SIGN_BOX),
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py, the high
//    from the same description), the face printed into the albedo from the code kind's face (blender_bake.mjs PRINTS),
//    passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { readGlb, writeGlb, main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds built here: signs_blender.py's SIGNS table and signal_blender.py's crossing signal. */
export const SIGN_KINDS = ['road_sign', 'sign_post', 'traffic_signal'];
export const SIGN_SCRIPT = path.join(HERE, 'signs_blender.py');
export const SIGNAL_SCRIPT = path.join(HERE, 'signal_blender.py');
/** The Blender script that builds a kind. */
export const scriptOf = (kind) => (kind === 'traffic_signal' ? SIGNAL_SCRIPT : SIGN_SCRIPT);
/** road_sign's collision box (glTF space): the board 1.8 m wide, the posts 2.95 m tall, from the face back past the posts. */
export const ROAD_SIGN_BOX = { size: [1.8, 2.95, 0.14], centre: [0, 1.475, 0.06] };
const USAGE = `usage: node tools/assets/signs_model.mjs <${SIGN_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/**
 * Replaces a convex shape that names a mesh (an unattached hull in the code glb) with ROAD_SIGN_BOX on the shape node.
 * Pure on the glTF JSON; returns whether it changed anything.
 */
export function boxCollision(json, kind, box = ROAD_SIGN_BOX) {
  const shapes = json.extensions?.OMI_physics_shape?.shapes;
  if (!Array.isArray(shapes) || !shapes.some((s) => s.type === 'convex')) return false;
  json.extensions.OMI_physics_shape.shapes = shapes.map((s) => (s.type === 'convex' ? { type: 'box', box: { size: [...box.size] } } : s));
  const node = (json.nodes || []).find((n) => n.name === `${kind}_shape`);
  if (node) node.translation = [...box.centre];
  return true;
}

/** Builds the sign's low in Blender and finishes it (the collision carried or boxed, the maker stamped). */
export function buildSignLow(kind, opts = {}) {
  const low = buildLow(kind, { ...opts, script: scriptOf(kind) });
  const g = readGlb(fs.readFileSync(low.glb));
  if (boxCollision(g.json, kind)) fs.writeFileSync(low.glb, writeGlb(g.json, g.bin));
  return low;
}

export async function main(argv) {
  const kind = argv[0];
  if (!SIGN_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildSignLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
