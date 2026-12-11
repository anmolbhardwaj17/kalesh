#!/usr/bin/env node
// The steel road bollard, the traffic cone and the Delhi Police barricade built in Blender, one command a kind (P2-835,
// harness/design/BLENDER_TASKS.md B6 part 1):
//   node tools/assets/barriers_model.mjs <road_bollard|traffic_cone|plot_barricade> [--low-only] [any blender_bake.mjs flag: --wear all --preview --lookdev used ...]
// 1. builds the game mesh in headless Blender (tools/assets/barriers_blender.py: <kind>_LOD0..2 with the paint in the
//    vertex colours, the collision body and shape, the front marker) into
//    harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. carries the code kind's collision onto it (lamps_model.mjs finishLow) and stamps it blender_model; the cone's
//    convex hull points at an unattached mesh of the code glb that the Blender export cannot carry, so its shape
//    becomes the box round the base and the cone (CONE_BOX, signs_model.mjs boxCollision),
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py, the high
//    from the same description), the barricade's sheet printed into the albedo from the code kind's panel on both faces
//    (blender_bake.mjs PRINTS), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { readGlb, writeGlb, main as bakeMain } from './blender_bake.mjs';
import { boxCollision } from './signs_model.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds barriers_blender.py builds. */
export const BARRIER_KINDS = ['road_bollard', 'traffic_cone', 'plot_barricade'];
export const BARRIER_SCRIPT = path.join(HERE, 'barriers_blender.py');
/** traffic_cone's collision box (glTF space): the 0.38 m base and the cone to its lip, 0.76 m. */
export const CONE_BOX = { size: [0.38, 0.76, 0.38], centre: [0, 0.38, 0] };
const USAGE = `usage: node tools/assets/barriers_model.mjs <${BARRIER_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the kind's low in Blender and finishes it (the collision carried or boxed, the maker stamped). */
export function buildBarrierLow(kind, opts = {}) {
  const low = buildLow(kind, { ...opts, script: BARRIER_SCRIPT });
  if (kind === 'traffic_cone') {
    const g = readGlb(fs.readFileSync(low.glb));
    if (boxCollision(g.json, kind, CONE_BOX)) fs.writeFileSync(low.glb, writeGlb(g.json, g.bin));
  }
  return low;
}

export async function main(argv) {
  const kind = argv[0];
  if (!BARRIER_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildBarrierLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (low.areas) console.log(`LOD0 area by slot (m2): ${Object.entries(low.areas).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
