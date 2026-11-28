// Writes game/data/beacons.json (P2-442): the aviation obstruction lamps of every tall building of the composite city
// (game/world/tiles_city/index.json), from the baked shells. Run: node tools/beacons/build.ts. A rebake that changes
// the buildings asks for a rerun (the file keeps the composite hash it was made from; beacons.gd warns on a mismatch).
import fs from 'node:fs';
import path from 'node:path';
import { ALONE_M, bodies, corners, fewLamps, hull, MIN_HEIGHT_M, sites, standouts, type P2 } from './beacons.ts';

const ROOT = path.resolve(import.meta.dirname, '../../game/world');
const OUT = path.resolve(import.meta.dirname, '../../game/data/beacons.json');

interface TileRow { id: string; set: string; file: string }
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'tiles_city/index.json'), 'utf8')) as { compositeHash: string; tiles: TileRow[] };
const cand: { c: P2; h: number; lamps: [number, number, number][]; set: string }[] = [];
const bySet: Record<string, number> = {};
for (const t of index.tiles) {
  const b = fs.readFileSync(path.join(ROOT, t.file)) as Buffer;
  const n = b.readUInt32LE(8);
  const head = JSON.parse(b.subarray(12, 12 + n).toString()) as { origin: number[]; meshes: { material: string; vertices: number; indices: number; pos: number; idx: number }[] };
  const base = 12 + n;
  const [ox, oy, oz] = head.origin as [number, number, number];
  for (const m of head.meshes) {
    if (m.material !== 'building') continue;
    const pos = new Float32Array(b.buffer.slice(b.byteOffset + base + m.pos, b.byteOffset + base + m.pos + m.vertices * 12));
    const idx = new Uint32Array(b.buffer.slice(b.byteOffset + base + m.idx, b.byteOffset + base + m.idx + m.indices * 4));
    for (const body of bodies(pos, idx)) {
      const h = body.hi - body.lo;
      // every body of 30 m or more is a neighbour a standout is measured against
      if (h < 30 || body.top.length < 3) continue;
      const c = corners(hull(body.top.map((q) => [q[0] + ox, q[1] + oz] as P2)));
      let cx = 0;
      let cz = 0;
      for (const q of c) {
        cx += q[0];
        cz += q[1];
      }
      cand.push({ c: [cx / c.length, cz / c.length], h, lamps: fewLamps(c, body.hi + oy), set: t.set });
    }
  }
}
const over = cand.filter((b) => b.h >= MIN_HEIGHT_M).length;
const tall = standouts(cand);
for (const t of tall) bySet[t.set] = (bySet[t.set] ?? 0) + 1;
const list = sites(tall);
const km2 = index.tiles.filter((t) => t.set !== 'frame').length * 0.0625;
const lampCount = list.reduce((s, x) => s + x.lamps.length, 0);
const out = {
  _doc: 'Aviation obstruction lamps (P2-442, tools/beacons/build.ts): per site (a tall building or a group within 60 m) its kind, top height over its foot (m), middle [x, z], blink or steady, blink phase 0..1 and its lamps [x, y, z] (world metres). game/render/beacons.gd draws them at night. The temple spires add theirs at run time from their recipe (jain_temple.gd beacons).',
  compositeHash: index.compositeHash,
  minHeightM: MIN_HEIGHT_M,
  aloneM: ALONE_M,
  counts: { buildings: tall.length, over: over, sites: list.length, lamps: lampCount, bySet, km2, sitesPerKm2: Math.round((list.length / km2) * 100) / 100 },
  sites: list,
};
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`beacons: ${over} bodies over ${MIN_HEIGHT_M} m, ${tall.length} stand out within ${ALONE_M} m (${JSON.stringify(bySet)}) in ${list.length} sites, ${lampCount} lamps, ${(list.length / km2).toFixed(2)} sites per km2 over ${km2} km2 -> ${path.relative(process.cwd(), OUT)}`);
const hist: Record<string, number> = {};
for (const t of tall) {
  const k = t.h >= 100 ? '100+' : t.h >= 80 ? '80-100' : '60-80';
  hist[k] = (hist[k] ?? 0) + 1;
}
console.log('by height', hist);
