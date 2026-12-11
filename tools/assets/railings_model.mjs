#!/usr/bin/env node
// The kerb guard railing and the median garden's mesh fence built in Blender, one command a kind (P2-867,
// harness/design/BLENDER_TASKS.md B8):
//   node tools/assets/railings_model.mjs <wall_railing|cc_median_fence> [--low-only] [any blender_bake.mjs flag: --wear all --preview --lookdev used ...]
// 1. builds the game mesh in headless Blender (tools/assets/railings_blender.py: <kind>_LOD0..2 with the paint in the
//    vertex colours, the fence net's quads with the code kind's UV in metres, the collision body and shape, the front
//    marker) into harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. carries the code kind's collision onto it (lamps_model.mjs finishLow) and stamps it blender_model; the railing's
//    box is the code plinth railing's (1.65 m tall, 0.36 m deep), so it is sized to the kerb rail (RAIL_BOX),
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py, the high
//    from the same description); the fence's net slot keeps the library's cut-out shader (blender_bake.mjs
//    KEEP_SLOTS), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { readGlb, writeGlb, main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds railings_blender.py builds. */
export const RAILING_KINDS = ['wall_railing', 'cc_median_fence'];
export const RAILING_SCRIPT = path.join(HERE, 'railings_blender.py');
/** wall_railing's collision box (glTF space): the 2.4 m bay, the rail to its post's cap, a hand's depth either side. */
export const RAIL_BOX = { size: [2.4, 1.05, 0.08], centre: [0, 0.525, 0] };
const USAGE = `usage: node tools/assets/railings_model.mjs <${RAILING_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Sizes a kind's box collider (its one box shape and the shape node's place). Pure on the glTF JSON; false when none. */
export function sizeBox(json, kind, box) {
  const shapes = json.extensions?.OMI_physics_shape?.shapes;
  if (!Array.isArray(shapes) || !shapes.some((s) => s.type === 'box')) return false;
  json.extensions.OMI_physics_shape.shapes = shapes.map((s) => (s.type === 'box' ? { ...s, box: { size: [...box.size] } } : s));
  const node = (json.nodes || []).find((n) => n.name === `${kind}_shape`);
  if (node) node.translation = [...box.centre];
  return true;
}

/** Builds the kind's low in Blender and finishes it (the collision carried and sized, the maker stamped). */
export function buildRailingLow(kind, opts = {}) {
  const low = buildLow(kind, { ...opts, script: RAILING_SCRIPT });
  if (kind === 'wall_railing') {
    const g = readGlb(fs.readFileSync(low.glb));
    if (sizeBox(g.json, kind, RAIL_BOX)) fs.writeFileSync(low.glb, writeGlb(g.json, g.bin));
  }
  return low;
}

export async function main(argv) {
  const kind = argv[0];
  if (!RAILING_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildRailingLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (low.areas) console.log(`LOD0 area by slot (m2): ${Object.entries(low.areas).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
