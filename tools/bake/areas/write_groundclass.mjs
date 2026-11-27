// Writes game/data/ground_class.json and ground_class.bin (P2-471): the ground class grid of the whole map (the
// composite city's box, as write_roadstyle.mjs) from the district zone map, one byte a 10 m cell (codes in
// groundclass.ts). Rerun after the zone map changes:
//   node tools/bake/areas/write_groundclass.mjs [--check]
// --check only compares with the files on disk (exit 1 when they are stale).
import fs from 'node:fs';
const { ZoneField } = await import('./zonemap.ts');
const { buildGroundGrid, classCounts, GROUND_CLASSES } = await import('./groundclass.ts');

const OUT = 'game/data/ground_class.json';
const OUT_BIN = 'game/data/ground_class.bin';
// the world box of the composite city and the world frame offset of every tile set (write_roadstyle.mjs)
const WORLD = { x0: -9000, x1: 6250, z0: -6500, z1: 8250 };
const OFFSET = { x: 621.6, z: 467.2 };
for (const f of ['game/world/tiles_city/index.json', 'game/world/tiles/index.json']) {
  if (!fs.existsSync(f)) continue;
  const off = JSON.parse(fs.readFileSync(f, 'utf8')).offset;
  if (Array.isArray(off) && (Math.abs(off[0] - OFFSET.x) > 1e-6 || Math.abs(off[1] - OFFSET.z) > 1e-6)) {
    console.error(`${f} has offset ${off}, not ${OFFSET.x}, ${OFFSET.z}: update OFFSET here`);
    process.exit(1);
  }
}
const t0 = Date.now();
const field = new ZoneField(JSON.parse(fs.readFileSync('harness/data/areas/zone_map.json', 'utf8')));
const box = { x0: WORLD.x0 - OFFSET.x, x1: WORLD.x1 - OFFSET.x, z0: WORLD.z0 - OFFSET.z, z1: WORLD.z1 - OFFSET.z };
const g = buildGroundGrid(field, box, 10);
const bin = Buffer.from(g.bytes);
const out = {
  _doc: 'Ground class grid of the whole map (P2-471), written by tools/bake/areas/write_groundclass.mjs from the district zone map (harness/data/areas/zone_map.json, ZoneField); do not edit by hand. Cells of cell_m metres in the bake frame (origin India Gate, x east, z south) from x0, z0; the game adds its world frame offset. file: w * h bytes row by row from z0, the class of the open ground (classes, by index). A belt of the zone map is a dither of its two classes by a fixed hash, the weights as odds. Read by game/world/plots/ground_class.gd for the ground and far ring shaders; the pilot\'s plots cover image wins inside its rect.',
  x0: g.x0,
  z0: g.z0,
  cell_m: g.cell_m,
  w: g.w,
  h: g.h,
  classes: [...GROUND_CLASSES],
  file: 'ground_class.bin',
  bytes: bin.length,
};
const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text && fs.existsSync(OUT_BIN) && fs.readFileSync(OUT_BIN).equals(bin);
  console.log(same ? `${OUT} is up to date` : `${OUT} is stale: rerun node tools/bake/areas/write_groundclass.mjs`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(OUT, text);
fs.writeFileSync(OUT_BIN, bin);
console.log(`${OUT}: ${g.w} x ${g.h} cells of ${g.cell_m} m from ${g.x0}, ${g.z0}; ${OUT_BIN} ${(bin.length / 1024).toFixed(0)} KB in ${Date.now() - t0} ms; cells ${JSON.stringify(classCounts(g.bytes))}`);
