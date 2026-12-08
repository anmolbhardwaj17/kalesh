#!/usr/bin/env node
// The LT electric pole built in Blender, one command (P2-837, harness/design/BLENDER_TASKS.md B5 part 1):
//   node tools/assets/poles_model.mjs electric_pole [--low-only] [any blender_bake.mjs flag: --wear all --lookdev old ...]
// 1. builds the game mesh in headless Blender (tools/assets/poles_blender.py: electric_pole_LOD0..2 with the paint in
//    the vertex colours, the collision body and shape, the front marker) into
//    harness/reports/blender_model/electric_pole/electric_pole_low.glb,
// 2. carries the code kind's capsule onto it (lamps_model.mjs finishLow) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/electric_pole.py,
//    the high from the same description), the posters and the tin board printed into the albedo (blender_bake.mjs
//    PRINTS), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind electric_pole).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds poles_blender.py builds. */
export const POLE_KINDS = ['electric_pole'];
export const POLE_SCRIPT = path.join(HERE, 'poles_blender.py');
const USAGE = `usage: node tools/assets/poles_model.mjs <${POLE_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the pole's low in Blender and finishes it (the collision carried, the maker stamped). */
export const buildPoleLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: POLE_SCRIPT });

export async function main(argv) {
  const kind = argv[0];
  if (!POLE_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildPoleLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
