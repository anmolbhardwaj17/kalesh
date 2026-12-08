#!/usr/bin/env node
// The pieces of the overhead wire mass built in Blender, one command (P2-1039):
//   node tools/assets/wires_model.mjs <wire_bundle|wire_clamps|wire_coil> [--low-only] [blender_bake.mjs flags: --wear all ...]
// 1. builds the game mesh in headless Blender (tools/assets/wires_blender.py: <kind>_LOD0..2, paint in the vertex
//    colours, the front marker; no collision) into harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. stamps it blender_model (lamps_model.mjs finishLow; a Blender-only piece has no code model to carry a body from),
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py).
// The street places the pieces (tools/bake/areas/wire_mass.ts); the look-dev strip (electric_pole__strip_<state>)
// judges them together. A piece enters the library only through the intake.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds wires_blender.py builds. */
export const WIRE_KINDS = ['wire_bundle', 'wire_clamps', 'wire_coil'];
export const WIRE_SCRIPT = path.join(HERE, 'wires_blender.py');
const USAGE = `usage: node tools/assets/wires_model.mjs <${WIRE_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the bay's low in Blender and finishes it (stamped blender_model; a wire overhead has no collision). */
export const buildWireLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: WIRE_SCRIPT, collision: false });

export async function main(argv) {
  const kind = argv[0];
  if (!WIRE_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildWireLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
