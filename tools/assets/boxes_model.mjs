#!/usr/bin/env node
// The electric feeder pillar built in Blender, one command (P2-840, harness/design/BLENDER_TASKS.md B5 part 2):
//   node tools/assets/boxes_model.mjs electric_box [--low-only] [any blender_bake.mjs flag: --wear all --preview ...]
// 1. builds the game mesh in headless Blender (tools/assets/boxes_blender.py: electric_box_LOD0..2 with the paint in
//    the vertex colours, the collision body and box shape, the front marker) into
//    harness/reports/blender_model/electric_box/electric_box_low.glb,
// 2. carries the code kind's box collider onto it (lamps_model.mjs finishLow) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/electric_box.py),
//    the danger plate, the number and the sticker printed into the albedo (blender_bake.mjs PRINTS), passing every
//    other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind electric_box).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds boxes_blender.py builds. */
export const BOX_KINDS = ['electric_box'];
export const BOX_SCRIPT = path.join(HERE, 'boxes_blender.py');
const USAGE = `usage: node tools/assets/boxes_model.mjs <${BOX_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the pillar's low in Blender and finishes it (the collision carried, the maker stamped). */
export const buildBoxLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: BOX_SCRIPT });

export async function main(argv) {
  const kind = argv[0];
  if (!BOX_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildBoxLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
