#!/usr/bin/env node
// The DTC bus shelter built in Blender, one command (P2-846, harness/design/BLENDER_TASKS.md B7 part 1):
//   node tools/assets/shelters_model.mjs bus_stop [--low-only] [any blender_bake.mjs flag: --wear all --preview --lookdev used ...]
// 1. builds the game mesh in headless Blender (tools/assets/shelters_blender.py: bus_stop_LOD0..2 with the paint in the
//    vertex colours, the collision body and box shape, the front marker) into
//    harness/reports/blender_model/bus_stop/bus_stop_low.glb,
// 2. carries the code kind's box collider onto it (lamps_model.mjs finishLow) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/bus_stop.py, the
//    high from the same description), the name board, the two lightbox ads and the route list printed into the albedo
//    from the code kind's face atlas (blender_bake.mjs PRINTS), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind bus_stop),
// together with its look-dev record (a new intake of an approved kind drops its approval, knowledge P2-1011).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds shelters_blender.py builds (B7 part 1; police_booth, cc_kiosk_sandstone and dustbin_street come later). */
export const SHELTER_KINDS = ['bus_stop'];
export const SHELTER_SCRIPT = path.join(HERE, 'shelters_blender.py');
const USAGE = `usage: node tools/assets/shelters_model.mjs <${SHELTER_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the shelter's low in Blender and finishes it (the collision carried, the maker stamped). */
export const buildShelterLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: SHELTER_SCRIPT });

export async function main(argv) {
  const kind = argv[0];
  if (!SHELTER_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildShelterLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
