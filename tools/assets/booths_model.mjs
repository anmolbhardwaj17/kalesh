#!/usr/bin/env node
// The street dustbin and the police booth built in Blender, one command a kind (P2-848, harness/design/BLENDER_TASKS.md B7 part 2):
//   node tools/assets/booths_model.mjs <dustbin_street|police_booth> [--low-only] [any blender_bake.mjs flag: --wear all --preview ...]
// 1. builds the game mesh in headless Blender (tools/assets/booths_blender.py: <kind>_LOD0..2 with the paint in
//    the vertex colours, the collision body and box shape, the front marker) into
//    harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. carries the code kind's box collider onto it (lamps_model.mjs finishLow) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py),
//    the bins' panels, the booth's board, posters and sticker printed into the albedo (blender_bake.mjs PRINTS), passing every
//    other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { buildLow } from './lamps_model.mjs';
import { main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds booths_blender.py builds. */
export const BOOTH_KINDS = ['dustbin_street', 'police_booth'];
export const BOOTH_SCRIPT = path.join(HERE, 'booths_blender.py');
const USAGE = `usage: node tools/assets/booths_model.mjs <${BOOTH_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** Builds the kind's low in Blender and finishes it (the collision carried, the maker stamped). */
export const buildBoothLow = (kind, opts = {}) => buildLow(kind, { ...opts, script: BOOTH_SCRIPT });

export async function main(argv) {
  const kind = argv[0];
  if (!BOOTH_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildBoothLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (low.areas) console.log(`LOD0 area by slot (m2): ${Object.entries(low.areas).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (lowOnly) return 0;
  return bakeMain([kind, '--low', low.glb, ...argv.slice(1).filter((a) => a !== '--low-only')]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
