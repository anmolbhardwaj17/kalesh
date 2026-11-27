// Writes game/data/road_style.json and road_style.bin (P2-035; whole map since P2-469): the road surface style grid of
// the whole map (the composite city's 250 m tiles, world x -9000 to 6250, z -6500 to 8250) from
// harness/data/road_style.json and the area division and district zone map (harness/data/areas/), for the city road
// shader and the footway outside the plots cover image. Rerun after either changes:
//   node tools/bake/areas/write_roadstyle.mjs [--check]
// --check only compares with the files on disk (exit 1 when they are stale). The pure code is roadstyle.ts.
import fs from 'node:fs';
import path from 'node:path';
const { geoToWorld } = await import('../../geo/projection.ts');
const { parseAreaFiles, buildIndex, resolveAt } = await import('./profiles.ts');
const { buildGrid, checkTable } = await import('./roadstyle.ts');

const OUT = 'game/data/road_style.json';
const OUT_BIN = 'game/data/road_style.bin';
// the world box of the composite city (game/world/tiles_city/index.json: tiles x -36 to 24, z -26 to 32 of 250 m) and
// the world frame offset of every tile set (bake frame = world - offset, tools/bake/layout/recentre.ts)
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
const table = JSON.parse(fs.readFileSync('harness/data/road_style.json', 'utf8'));
const problems = checkTable(table);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const files = {};
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.json') || p.endsWith('.geojson')) files[p] = fs.readFileSync(p, 'utf8');
  }
};
walk('harness/data/areas');
const index = buildIndex(parseAreaFiles(files), (lon, lat) => geoToWorld(lat, lon));
// (cells stay on the 25 m lattice of the bake frame, so the pilot's cells are the ones the pilot-only grid had)
const box = { x0: WORLD.x0 - OFFSET.x, x1: WORLD.x1 - OFFSET.x, z0: WORLD.z0 - OFFSET.z, z1: WORLD.z1 - OFFSET.z };
const g = buildGrid(table, (x, z) => resolveAt(index, x, z), box);
// the medians built as a wall (P2-159, harness/data/median_walls.json): their paint zones in the bake frame, the ends
// taken from the signed map (tools/bake/mesh/medianwalls.ts), so the road shader paints a tall median face there as
// the wall and nowhere else
const { readWalls } = await import('../sources/medianwallfile.ts');
const r10 = (v) => Math.round(v * 10) / 10;
const walls = readWalls('.').map((w) => [r10(w.box.minX), r10(w.box.minZ), r10(w.box.maxX), r10(w.box.maxZ)]);
const bin = Buffer.concat([Buffer.from(g.bytes), Buffer.from(g.pave)]);
const out = {
  _doc: 'Road surface style grid of the whole map (P2-035, the whole map since P2-469), written by tools/bake/areas/write_roadstyle.mjs from harness/data/road_style.json, the area division and the district zone map; do not edit by hand. Cells of cell_m metres in the bake frame (origin India Gate, x east, z south) from x0, z0; the game adds its world frame offset. file: w * h RGBA bytes row by row from z0 (R wear, G paint, B kerb paint (kind * 64 + share * 63; kinds plain, black_yellow, black_white, ceremonial), A yellow centre line (128) + drains * 127), then w * h footway bytes (0 grey, 1 red, 2 tiles, 3 worn: the paver outside the plots cover image). walls: the paint zones [x0, z0, x1, z1] of the medians built as a wall (harness/data/median_walls.json resolved on the signed map by tools/bake/mesh/medianwalls.ts, P2-159), at most 4.',
  x0: g.x0,
  z0: g.z0,
  cell_m: g.cell_m,
  w: g.w,
  h: g.h,
  walls: walls.slice(0, 4),
  file: 'road_style.bin',
  layers: ['rgba', 'pave'],
  bytes: bin.length,
};
const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text && fs.existsSync(OUT_BIN) && fs.readFileSync(OUT_BIN).equals(bin);
  console.log(same ? `${OUT} is up to date` : `${OUT} is stale: rerun node tools/bake/areas/write_roadstyle.mjs`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(OUT, text);
fs.writeFileSync(OUT_BIN, bin);
const kinds = [0, 0, 0, 0];
for (const p of g.pave) kinds[p] += 1;
console.log(`${OUT}: ${g.w} x ${g.h} cells of ${g.cell_m} m from ${g.x0}, ${g.z0}; ${OUT_BIN} ${(bin.length / 1024).toFixed(0)} KB; footway cells grey ${kinds[0]}, red ${kinds[1]}, tiles ${kinds[2]}, worn ${kinds[3]}`);
