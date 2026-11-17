#!/usr/bin/env node
// The seam check over a whole tile set (P2-231, tools/bake/tile/seams.ts): the count the bake gate reads.
//   node tools/bake/report/seamscan.mjs [--tiles game/world/tiles_frame] [--box x0,z0,x1,z1] [--out file.json] [--all]
// World metres. Prints the count, the sizes and the first places (--all: every place). One place alone, with its
// faces: tools/bake/report/seams.mjs <x> <z>.
import fs from 'node:fs';
import path from 'node:path';
import { decodeContent } from '../tile/codec.ts';
import { scanSeams, seamTile } from '../tile/seams.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(ROOT, opt('--tiles', 'game/world/tiles_frame'));
const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
const box = opt('--box', '') ? opt('--box', '').split(',').map(Number) : null;
const size = index.size ?? 250;
const ids = index.tiles.map((t) => t.id.split('_').map(Number));
const only = box ? (x, z) => (x + 1) * size > box[0] && x * size < box[2] && (z + 1) * size > box[1] && z * size < box[3] : undefined;
const t0 = performance.now();
const res = scanSeams(ids, size, (tx, tz, mats) => seamTile(decodeContent(new Uint8Array(fs.readFileSync(path.join(dir, `${tx}_${tz}.ktl`)))), mats), undefined, only);
console.log(`${res.tiles} tiles of ${path.relative(ROOT, dir)} (${index.bakeHash}): ${res.pairs} seam pairs in ${res.siteCount} places ${JSON.stringify(res.bySize)}; ${res.steps} steps of ${res.minM} m or more looked at; ${Math.round((performance.now() - t0) / 1000)} s`);
for (const s of res.sites) console.log(`  ${s.at[0]}, ${s.at[1]}: ${s.pairs} pairs, ${s.low} | ${s.high}, worst ${s.stepM} m (tile ${s.tile})`);
if (opt("--out", "")) fs.writeFileSync(path.resolve(ROOT, opt("--out", "")), JSON.stringify({ ...res, sites: res.all, all: undefined }, null, 1) + "\n");
if (args.includes('--classes')) {
  // every place by its pair of surfaces and its size: what kind of fault it is
  const by = {};
  for (const s of res.all) {
    const k = `${s.low} | ${s.high} ${s.stepM < 0.5 ? '<0.5' : s.stepM < 2 ? '0.5-2' : '>2'}`;
    (by[k] ??= { places: 0, pairs: 0, first: s.at }).places++;
    by[k].pairs += s.pairs;
  }
  for (const [k, v] of Object.entries(by).sort((a, b) => b[1].pairs - a[1].pairs)) console.log(`  ${k}: ${v.places} places, ${v.pairs} pairs, first ${v.first}`);
}
