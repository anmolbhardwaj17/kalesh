// The road lock of the pilot (P2-121), the files side: compares the last pilot bake with harness/data/pilot_roads.json.
//   node tools/bake/frame/roadlock.mjs           prints the comparison (exit 1 when a road step or file differs)
//   node tools/bake/frame/roadlock.mjs --write   records the last pilot bake as the signed roads; refused unless its
//                                                tile bake hash is the one harness/design/map/roads/final_network.json names
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROAD_FILES, ROAD_STEPS, checkRoadRecord, roadLock } from './roadlock.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const R = (...p) => path.join(ROOT, ...p);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const FILE = R('harness', 'data', 'pilot_roads.json');

const health = readJson(R('harness', 'reports', 'map', 'health.json'));
const signed = readJson(R('harness', 'design', 'map', 'roads', 'final_network.json')).pilotBake;
const files = Object.fromEntries(ROAD_FILES.map((f) => [f, sha(f === 'access.json' ? R('game', 'world', 'tiles', f) : R('data', 'pilot_centre', f))]));
const hashes = Object.fromEntries(ROAD_STEPS.map((s) => [s, health[s]?.hash]));
const bakeHash = health.tiles?.record?.bakeHash ?? readJson(R('game', 'world', 'tiles', 'index.json')).bakeHash;
if (process.argv.includes('--write')) {
  if (health.stage !== 'pilot' || bakeHash !== signed) { console.log(`refused: the last bake is ${health.stage} ${bakeHash}, not the signed pilot bake ${signed}`); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify({ _doc: 'The road lock of the pilot (P2-121, tools/bake/frame/roadlock.ts): the roads of the pilot bake the final road map was checked against (harness/design/map/roads/final_network.json pilotBake). hashes: the step hashes of that bake (harness/reports/map/health.json graph, repair, lanes, elevation, mesh); files: sha256 of its road files in data/pilot_centre/. A rebake that changes buildings, plots or planting gets a new tile bake hash and must keep these: the frame bake checks the files (FRAME-01), `node tools/bake/frame/roadlock.mjs` prints the comparison. Written by roadlock.mjs --write on the signed bake only; a change of the roads is a change of the signed map and goes to the owner first.', signedBake: signed, hashes, files }, null, 1) + '\n');
  console.log(`written: harness/data/pilot_roads.json for bake ${signed}`);
  process.exit(0);
}
const record = fs.existsSync(FILE) ? readJson(FILE) : null;
const bad = checkRoadRecord(record);
const lock = roadLock(record, signed, bakeHash, files, hashes);
console.log(`road lock: ${lock.ok ? 'ok' : 'BROKEN'} (${lock.by}): ${lock.detail}`);
for (const s of ROAD_STEPS) console.log(`  ${s.padEnd(10)} ${hashes[s] ?? 'not in this report'}  signed ${record?.hashes?.[s] ?? '?'}  ${hashes[s] === record?.hashes?.[s] ? 'same' : hashes[s] === undefined ? '' : 'DIFFERENT'}`);
for (const f of ROAD_FILES) console.log(`  ${f.padEnd(22)} ${files[f].slice(0, 16)}  signed ${(record?.files?.[f] ?? '?').slice(0, 16)}  ${files[f] === record?.files?.[f] ? 'same' : 'DIFFERENT'}`);
for (const b of bad) console.log(`  record: ${b}`);
process.exit(lock.ok && !bad.length ? 0 : 1);
