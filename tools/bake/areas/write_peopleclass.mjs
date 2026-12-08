// Writes game/data/people/area_class.json and area_class.bin (P2-960): the people area class grid of the whole map
// (the composite city's box, as write_groundclass.mjs) from the district zone map, one byte a 50 m cell: the
// archetype of the home zone (peopleclass.ts). The people ring (game/ai/people_ring.gd) reads it. Rerun after the
// zone map changes:
//   node tools/bake/areas/write_peopleclass.mjs [--check]
// --check only compares with the files on disk (exit 1 when they are stale).
import fs from 'node:fs';
const { ZoneField } = await import('./zonemap.ts');
const { buildClassGrid } = await import('./peopleclass.ts');

const OUT = 'game/data/people/area_class.json';
const OUT_BIN = 'game/data/people/area_class.bin';
// the world box of the composite city and its world frame offset (write_groundclass.mjs)
const WORLD = { x0: -9000, x1: 6250, z0: -6500, z1: 8250 };
const OFFSET = { x: 621.6, z: 467.2 };
const t0 = Date.now();
const field = new ZoneField(JSON.parse(fs.readFileSync('harness/data/areas/zone_map.json', 'utf8')));
const box = { x0: WORLD.x0 - OFFSET.x, x1: WORLD.x1 - OFFSET.x, z0: WORLD.z0 - OFFSET.z, z1: WORLD.z1 - OFFSET.z };
const g = buildClassGrid(field, box, 50);
const bin = Buffer.from(g.bytes);
const out = {
  _doc: 'People area class grid of the whole map (P2-960), written by tools/bake/areas/write_peopleclass.mjs from the district zone map (harness/data/areas/zone_map.json, ZoneField home zones); do not edit by hand. Cells of cell_m metres in the bake frame (origin India Gate, x east, z south) from x0, z0; the game adds its world frame offset. file: w * h bytes row by row from z0, the archetype of the cell middle\'s home zone (classes, by index), 255 where no zone is. Read by game/ai/people_ring.gd: walkers per km of footpath by class (game/data/people/ring.json).',
  x0: g.x0,
  z0: g.z0,
  cell_m: g.cell_m,
  w: g.w,
  h: g.h,
  classes: g.classes,
  file: 'area_class.bin',
  bytes: bin.length,
};
const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text && fs.existsSync(OUT_BIN) && fs.readFileSync(OUT_BIN).equals(bin);
  console.log(same ? `${OUT} is up to date` : `${OUT} is stale: rerun node tools/bake/areas/write_peopleclass.mjs`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(OUT, text);
fs.writeFileSync(OUT_BIN, bin);
const counts = {};
for (const b of g.bytes) counts[b === 255 ? 'none' : g.classes[b]] = (counts[b === 255 ? 'none' : g.classes[b]] ?? 0) + 1;
console.log(`${OUT}: ${g.w} x ${g.h} cells of ${g.cell_m} m from ${g.x0}, ${g.z0}; ${(bin.length / 1024).toFixed(0)} KB in ${Date.now() - t0} ms; cells ${JSON.stringify(counts)}`);
