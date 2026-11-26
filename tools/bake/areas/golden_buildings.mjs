#!/usr/bin/env node
// The buildings the golden corridor's ten fixed views see (P2-433; pure part tools/bake/areas/golden_buildings.ts).
//   node tools/bake/areas/golden_buildings.mjs views [rows.json] [--over 4] [--reach 150] [--all]
//        per fixed view (harness/data/benchmark.json pd01_*_day poses), the buildings in frame within the reach (m)
//        with id, type, floors and distance; exit 1 when one has more floors than --over. rows.json defaults to the
//        last bake's harness/reports/map/areas/golden_buildings.json.
//   node tools/bake/areas/golden_buildings.mjs diff <before.json> <after.json>
//        footprints moved, added or gone (exit 1 when any) and the heights, types and styles that changed.
//   node tools/bake/areas/golden_buildings.mjs dump <generator dump> --out <rows.json> [--city]
//        the rows from a generator dump (KALESH_AREAS_DUMP, see tools/bake/areas/try.mjs) with the blueprints and area
//        data as they are now: a before and after in seconds, without a bake.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { goldenRows, inView, diffRows } = await import('./golden_buildings.ts');
const DEFAULT_ROWS = path.join(ROOT, 'harness/reports/map/areas/golden_buildings.json');
const args = process.argv.slice(2);
const flag = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const readRows = (f) => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return Array.isArray(j) ? j : j.rows;
};

/** The ten fixed views from the board (the day poses; dusk and night share them). */
function goldenPoses() {
  const b = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/benchmark.json'), 'utf8'));
  return b.views.filter((v) => /^pd01_.*_day$/.test(v.id)).map((v) => {
    const [x, z] = v.pose.eye;
    const [tx, tz] = v.pose.target;
    const top = v.pose.h > 100;
    const heading = top ? -1 : ((Math.atan2(tx - x, -(tz - z)) * 180) / Math.PI + 360) % 360;
    return { id: v.id.replace(/_day$/, ''), x: top ? tx : x, z: top ? tz : z, heading: Math.round(heading * 10) / 10, h: v.pose.h };
  });
}

const cmd = args[0];
if (cmd === 'views') {
  const file = args[1] && !args[1].startsWith('--') ? args[1] : DEFAULT_ROWS;
  const rows = readRows(file);
  const over = Number(flag('--over', 4));
  const reach = Number(flag('--reach', 150));
  const all = args.includes('--all');
  let bad = 0;
  const seen = new Map();
  for (const pose of goldenPoses()) {
    const list = inView(rows, pose, reach);
    const high = list.filter((x) => x.row.floors > over);
    bad += high.length;
    console.log(`${pose.id} (heading ${pose.heading < 0 ? 'top' : pose.heading}): ${list.length} buildings in frame within ${reach} m, ${high.length} over ${over} floors, highest ${list.reduce((m, x) => Math.max(m, x.row.floors), 0)}`);
    for (const { row, distanceM } of all ? list : high) {
      seen.set(row.id, row);
      console.log(`  ${row.id.padEnd(30)} ${String(row.floors).padStart(2)} floors ${String(row.heightM).padStart(6)} m  ${row.type.padEnd(16)} ${String(row.tint ?? '-').padEnd(18)} ${row.restyle ? 'restyled' : row.from.padEnd(8)} ${distanceM} m`);
    }
  }
  console.log(`${bad} sightings of buildings over ${over} floors within ${reach} m (${file})`);
  process.exit(bad ? 1 : 0);
} else if (cmd === 'diff') {
  const d = diffRows(readRows(args[1]), readRows(args[2]));
  console.log(`footprints: ${d.moved.length} moved, ${d.added.length} added, ${d.removed.length} gone; ${d.restyled.length} restyled (heights, types, styles), ${d.same} unchanged`);
  for (const k of ['moved', 'added', 'removed']) if (d[k].length) console.log(`  ${k}: ${d[k].join(', ')}`);
  const by = {};
  for (const r of d.restyled) for (const w of r.what) { const k = w.split(' ')[0]; by[k] = (by[k] ?? 0) + 1; }
  console.log(`  changes by kind: ${JSON.stringify(by)}`);
  if (args.includes('--list')) for (const r of d.restyled) console.log(`  ${r.id}: ${r.what.join('; ')}`);
  process.exit(d.moved.length + d.added.length + d.removed.length ? 1 : 0);
} else if (cmd === 'dump') {
  const { geoToWorld } = await import('../../geo/projection.ts');
  const { planParcels, generateCity } = await import('./generator.ts');
  const { readAreaFiles } = await import('../sources/areastage.ts');
  const dump = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  const read = readAreaFiles(ROOT);
  const project = (lon, lat) => {
    const w = geoToWorld(lat, lon, dump.origin);
    return { x: w.x, z: w.z };
  };
  const plan = planParcels({ walkLines: [], waterLines: [], ...dump, data: read.data, project, blueprints: read.blueprints, keep: read.keep, kitOf: read.kitOf });
  const city = generateCity(plan, () => 215, () => 215);
  // --city: every building of the bake (a check that a change stays inside the corridor)
  const box = args.includes('--city') ? { minX: -1e9, maxX: 1e9, minZ: -1e9, maxZ: 1e9 } : undefined;
  const rows = goldenRows(plan.footprints, city.plans, dump.offset, box);
  const out = flag('--out', null);
  const body = JSON.stringify({ _doc: 'Golden corridor buildings from a generator dump (tools/bake/areas/golden_buildings.mjs dump).', from: path.basename(args[1]), rows }, null, 0);
  if (out) fs.writeFileSync(out, body + '\n');
  console.log(`${rows.length} rows in the golden box${out ? ` -> ${out}` : ''}`);
} else {
  console.log('usage: node tools/bake/areas/golden_buildings.mjs views [rows.json] [--over 4] [--reach 150] [--all] | diff <a> <b> [--list] | dump <dump> --out <rows.json>');
  process.exit(2);
}
