#!/usr/bin/env node
// The overhead cable bay built in Blender, one command (P2-840, harness/design/BLENDER_TASKS.md B5 part 2):
//   node tools/assets/cables_model.mjs kit_cables [--low-only] [any blender_bake.mjs flag: --wear all --preview ...]
// 1. builds the game mesh in headless Blender (tools/assets/cables_blender.py: kit_cables_LOD0..2 with the paint in the
//    vertex colours and the front marker; no collision, as the code kind) into
//    harness/reports/blender_model/kit_cables/kit_cables_low.glb,
// 2. stamps it blender_model (lamps_model.mjs finishLow, no body to carry),
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/kit_cables.py, the
//    high from the same description: the strands laid, the tape wound), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind kit_cables).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds cables_blender.py builds. */
export const CABLE_KINDS = ['kit_cables'];
export const CABLE_SCRIPT = path.join(HERE, 'cables_blender.py');
const USAGE = `usage: node tools/assets/cables_model.mjs <${CABLE_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the bay's low in Blender and finishes it (stamped blender_model; a wire overhead has no collision). */
export const buildCableLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: CABLE_SCRIPT, collision: false });

export async function main(argv) {
  const kind = argv[0];
  if (!CABLE_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildCableLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
