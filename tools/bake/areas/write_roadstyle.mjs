// Writes game/data/road_style.json (P2-035): the road surface style grid of the pilot from harness/data/road_style.json
// and the area division (harness/data/areas/), for the city road shader. Rerun after either changes:
//   node tools/bake/areas/write_roadstyle.mjs [--check]
// --check only compares with the file on disk (exit 1 when it is stale). The pure code is roadstyle.ts.
import fs from 'node:fs';
import path from 'node:path';
const { geoToWorld } = await import('../../geo/projection.ts');
const { parseAreaFiles, buildIndex, resolveAt } = await import('./profiles.ts');
const { buildGrid, checkTable } = await import('./roadstyle.ts');

const OUT = 'game/data/road_style.json';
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
const ring = JSON.parse(fs.readFileSync('harness/data/districts/pilot_centre.geojson', 'utf8')).features[0].geometry.coordinates[0].map(([lon, lat]) => geoToWorld(lat, lon));
const PAD = 300;
const box = { x0: Math.min(...ring.map((p) => p.x)) - PAD, x1: Math.max(...ring.map((p) => p.x)) + PAD, z0: Math.min(...ring.map((p) => p.z)) - PAD, z1: Math.max(...ring.map((p) => p.z)) + PAD };
const g = buildGrid(table, (x, z) => resolveAt(index, x, z), box);
// the medians built as a wall (P2-159, harness/data/median_walls.json): their boxes in the bake frame, so the road
// shader paints a tall median face there as the wall and nowhere else
const wallFile = 'harness/data/median_walls.json';
const walls = fs.existsSync(wallFile)
  ? (JSON.parse(fs.readFileSync(wallFile, 'utf8')).walls ?? []).map((w) => {
      const a = geoToWorld(w.box.south, w.box.west);
      const b = geoToWorld(w.box.north, w.box.east);
      const r = (v) => Math.round(v * 10) / 10;
      return [r(Math.min(a.x, b.x)), r(Math.min(a.z, b.z)), r(Math.max(a.x, b.x)), r(Math.max(a.z, b.z))];
    })
  : [];
const out = {
  _doc: 'Road surface style grid of the pilot (P2-035), written by tools/bake/areas/roadstyle.mjs from harness/data/road_style.json and the area division; do not edit by hand. Cells of cell_m metres in the bake frame (origin India Gate, x east, z south) from x0, z0; the game adds its world frame offset. rgba: base64 of w * h RGBA bytes, row by row from z0: R wear, G paint, B kerb paint (kind * 64 + share * 63; kinds plain, black_yellow, black_white), A yellow centre line (128) + drains * 127. walls: the boxes [x0, z0, x1, z1] of the medians built as a wall (harness/data/median_walls.json, P2-159), at most 4.',
  x0: g.x0,
  z0: g.z0,
  cell_m: g.cell_m,
  w: g.w,
  h: g.h,
  walls: walls.slice(0, 4),
  rgba: Buffer.from(g.bytes).toString('base64'),
};
const text = `${JSON.stringify(out, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text;
  console.log(same ? `${OUT} is up to date` : `${OUT} is stale: rerun node tools/bake/areas/write_roadstyle.mjs`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(OUT, text);
console.log(`${OUT}: ${g.w} x ${g.h} cells of ${g.cell_m} m from ${g.x0}, ${g.z0} (${(text.length / 1024).toFixed(0)} KB)`);
