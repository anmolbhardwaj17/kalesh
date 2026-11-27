// The stop line and zebra census of the composite city (P2-470, tools/bake/frame/stopcensus.ts): every junction arm
// the frame lane model says stops, against the marking faces of the tile the player sees there (the composite index
// game/world/tiles_city/index.json: frame tiles from game/world/tiles_frame, rim and framerim tiles from tiles_city;
// pilot tiles are the pilot bake's and only counted).
//   node tools/bake/frame/stopcensus.mjs [--lanes data/frame/lanes.json] [--report <frame_bake.json>] [--out <json>]
// --lanes: the frame bake's lane model (data/frame/lanes.json of the bake that wrote tiles_frame); --report: that
// bake's frame_bake.json, whose lanes.hash must match the model read (printed either way). Writes
// harness/reports/map/stop_census.json and prints: arms that stop, arms with a stop line, missing (exit 1 when any).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeT1 } from '../tile/codec.ts';
import { hashText } from '../graph/checks.ts';
import { stopCensus } from './stopcensus.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const lanesFile = path.resolve(ROOT, arg('--lanes', 'data/frame/lanes.json'));
const reportFile = arg('--report', null);
const outFile = path.resolve(ROOT, arg('--out', 'harness/reports/map/stop_census.json'));
const WORLD = path.join(ROOT, 'game', 'world');

const t0 = Date.now();
const text = fs.readFileSync(lanesFile, 'utf8');
const model = JSON.parse(text);
const lanesHash = hashText(JSON.stringify(model));
const index = JSON.parse(fs.readFileSync(path.join(WORLD, 'tiles_city', 'index.json'), 'utf8'));
const frameIndex = JSON.parse(fs.readFileSync(path.join(WORLD, 'tiles_frame', 'index.json'), 'utf8'));
// the lane model the bake's elevation step last wrote (after its give-way trims): elevation.json beside it names it
const elevFile = path.join(path.dirname(lanesFile), 'elevation.json');
const elevHash = fs.existsSync(elevFile) ? (fs.readFileSync(elevFile, 'utf8').slice(0, 20000).match(/"lanes":"([0-9a-f]+)"/) ?? [])[1] ?? null : null;
let expectHash = null;
if (reportFile) {
  const r = JSON.parse(fs.readFileSync(path.resolve(ROOT, reportFile), 'utf8'));
  expectHash = r.lanes?.hash ?? null;
  const tilesHash = r.tiles?.bakeHash ?? null;
  if (tilesHash && tilesHash !== frameIndex.bakeHash) console.log(`WARNING: the report is bake ${tilesHash}, tiles_frame is ${frameIndex.bakeHash}`);
}
const byKey = new Map(index.tiles.map((t) => [`${t.x}_${t.z}`, t]));
const cache = new Map();
let tilesRead = 0;
const read = (tx, tz) => {
  const key = `${tx}_${tz}`;
  if (cache.has(key)) return cache.get(key);
  const t = byKey.get(key);
  let tris = null;
  if (t && t.set !== 'pilot') {
    const d = decodeT1(new Uint8Array(fs.readFileSync(path.join(WORLD, t.file))), false);
    const [ox, , oz] = d.header.origin;
    const parts = [];
    for (const m of d.header.meshes) {
      if (m.material !== 'marking') continue;
      const pos = d.f32(m.pos, m.vertices * 3);
      const idx = d.u32(m.idx, m.indices);
      const a = new Float64Array((idx.length / 3) * 6);
      for (let i = 0; i < idx.length; i++) {
        const v = idx[i] * 3;
        a[i * 2] = pos[v] + ox;
        a[i * 2 + 1] = pos[v + 2] + oz;
      }
      parts.push(a);
    }
    const n = parts.reduce((s, p) => s + p.length, 0);
    tris = new Float64Array(n);
    let o = 0;
    for (const p of parts) {
      tris.set(p, o);
      o += p.length;
    }
    tilesRead++;
  }
  cache.set(key, tris);
  return tris;
};
const setOf = (tx, tz) => byKey.get(`${tx}_${tz}`)?.set ?? '';
// the pieces of the final road map: the edges frame_edges.json (beside the lane model) lists; every other edge is a
// road of the pilot stage's map data
const feFile = path.join(path.dirname(lanesFile), 'frame_edges.json');
const frameEdges = fs.existsSync(feFile) ? new Set(Object.keys(JSON.parse(fs.readFileSync(feFile, 'utf8')).edges)) : null;
const c = stopCensus(model, index.offset, setOf, read, index.size, Infinity, frameEdges ? (e) => frameEdges.has(e) : undefined);
const out = {
  _doc: 'The stop line and zebra census of the composite city (P2-470, tools/bake/frame/stopcensus.ts): every junction arm the frame lane model says stops (a lane arrives and the arm has a stop line back from the cut or the junction has signals), against the marking faces of the tile the player sees there. withStopLine: the middle of every arriving driving lane lies on a marking face at the line paintStops draws; zebras: arms whose crossing paintStops draws, present when half of its bars or more lie on paint. Pilot tiles are the pilot bake\'s and only counted (pilotArms). list: every arm checked (road frame: a piece of the final road map; pilot: a road of the pilot stage\'s map data, listed only when off paint), with the unit vector toward its junction (dir). World metres.',
  made: new Date().toISOString(), lanesFile: path.relative(ROOT, lanesFile), lanesHash, elevationLanesHash: elevHash, lanesMatchElevation: elevHash ? elevHash === lanesHash : null, reportLanesHash: expectHash,
  frameBakeHash: frameIndex.bakeHash, compositeHash: index.compositeHash, tilesRead, ms: Date.now() - t0, ...c,
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
console.log(`stop census: lane model ${lanesHash} (${elevHash === lanesHash ? 'the one its elevation.json names' : `NOT the one its elevation.json names, ${elevHash}`}; the report's lanes step ${expectHash ?? '-'}, before the give-way trims), tiles_frame ${frameIndex.bakeHash}, composite ${index.compositeHash}, ${tilesRead} tiles read in ${out.ms} ms`);
console.log(`final road map pieces: arms that stop ${c.armsThatStop}, arms with a stop line ${c.withStopLine}, missing ${c.missing}; zebras ${c.zebrasPresent} of ${c.zebrasExpected}, missing ${c.zebrasMissing}; pilot arms (not checked) ${c.pilotArms}`);
console.log(`  pilot map roads outside the pilot tiles (the pilot bake's paint in rim tiles, not this lane model): arms that stop ${c.pilotRoads.armsThatStop}, on paint ${c.pilotRoads.withStopLine}, off ${c.pilotRoads.missing}; zebras ${c.pilotRoads.zebrasExpected - c.pilotRoads.zebrasMissing} of ${c.pilotRoads.zebrasExpected}`);
for (const [s, b] of Object.entries(c.bySet)) console.log(`  ${s}: arms that stop ${b.armsThatStop}, with a stop line ${b.withStopLine}, missing ${b.missing}; zebras ${b.zebrasExpected - b.zebrasMissing} of ${b.zebrasExpected}`);
for (const a of c.list.filter((x) => x.road === 'frame' && (x.lanesOnPaint < x.lanes || x.zebra === 'missing')).slice(0, 15)) console.log(`  missing: ${a.junction} arm ${a.arm} (${a.strip}, ${a.cls}) tile ${a.tile} ${a.set} at ${a.x}, ${a.z}: ${a.lanesOnPaint} of ${a.lanes} lanes on paint, zebra ${a.zebra}`);
console.log(`written: ${path.relative(ROOT, outFile)}`);
process.exit(c.missing + c.zebrasMissing > 0 ? 1 : 0);
