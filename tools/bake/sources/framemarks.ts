// Driver of the frame stage's far landmark stand-ins (P2-476, tools/bake/landmarks/framemarks.ts): reads
// harness/data/frame_marks.json, the OSM rings of its towers (data/frame/derived/rim_osm.geojsonseq, made by the rim
// step), the layout warp, the composite city index (its offset and per square the tile file) and the frame tiles'
// ground, and writes game/data/frame_marks.json. Run: node tools/bake/sources/framemarks.ts (a second or two).
import fs from 'node:fs';
import path from 'node:path';
import { geoToWorld } from '../../geo/projection.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { decodeT1 } from '../tile/codec.ts';
import { GROUND_KINDS } from '../lod/farlod.ts';
import { placeMark, ringArea } from '../landmarks/framemarks.ts';
import type { MarkIn, MarkTower } from '../landmarks/framemarks.ts';

type P2 = [number, number];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
const SRC = path.join(ROOT, 'harness/data/frame_marks.json');
const OUT = path.join(ROOT, 'game/data/frame_marks.json');
const CITY = path.join(ROOT, 'game/world/tiles_city/index.json');
const OSM = path.join(ROOT, 'data/frame/derived/rim_osm.geojsonseq');

const realKm = (lat: number, lon: number): P2 => {
  const w = geoToWorld(lat, lon);
  return [w.x / 1000, -w.z / 1000];
};

function osmRings(ids: Set<string>): Map<string, P2[]> {
  const out = new Map<string, P2[]>();
  if (!ids.size) return out;
  for (const line of fs.readFileSync(OSM, 'utf8').split('\n')) {
    if (!line.startsWith('{')) continue;
    const id = /"id":"([a-z]\d+)"/.exec(line)?.[1];
    if (!id || id[0] !== 'a') continue;
    const n = Number(id.slice(1));
    const ref = n % 2 === 0 ? `way/${n / 2}` : `relation/${(n - 1) / 2}`;
    if (!ids.has(ref)) continue;
    const f = JSON.parse(line) as { geometry: { coordinates: number[][][][] } };
    const ring = (f.geometry.coordinates[0]?.[0] ?? []).map((c) => realKm(c[1] as number, c[0] as number));
    ring.pop();
    out.set(ref, ring);
  }
  return out;
}

interface Tile { tris: Float32Array }

function groundSampler(index: { size: number; tiles: { x: number; z: number; file: string }[] }): (x: number, z: number) => number | null {
  const files = new Map(index.tiles.map((t) => [`${t.x}_${t.z}`, t.file]));
  const cache = new Map<string, Tile | null>();
  const tile = (k: string): Tile | null => {
    if (cache.has(k)) return cache.get(k) as Tile | null;
    const f = files.get(k);
    let out: Tile | null = null;
    if (f) {
      const d = decodeT1(new Uint8Array(fs.readFileSync(path.join(ROOT, 'game/world', f))), false);
      const [ox, oy, oz] = d.header.origin;
      const tris: number[] = [];
      for (const m of d.header.meshes) {
        if (GROUND_KINDS[m.material] === undefined) continue;
        const pos = d.f32(m.pos, m.vertices * 3);
        const idx = d.u32(m.idx, m.indices);
        for (const i of idx) tris.push((pos[i * 3] as number) + ox, (pos[i * 3 + 1] as number) + oy, (pos[i * 3 + 2] as number) + oz);
      }
      out = { tris: Float32Array.from(tris) };
    }
    cache.set(k, out);
    return out;
  };
  return (x, z) => {
    const t = tile(`${Math.floor(x / index.size)}_${Math.floor(z / index.size)}`);
    if (!t) return null;
    let best: number | null = null;
    const a = t.tris;
    for (let i = 0; i < a.length; i += 9) {
      const x0 = a[i] as number, z0 = a[i + 2] as number, x1 = a[i + 3] as number, z1 = a[i + 5] as number, x2 = a[i + 6] as number, z2 = a[i + 8] as number;
      const d = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / d;
      const v = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / d;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const y = u * (a[i + 1] as number) + v * (a[i + 4] as number) + w * (a[i + 7] as number);
      if (best === null || y > best) best = y;
    }
    return best;
  };
}

interface SrcRow {
  id: string; name: string; tier: string; worship: boolean; position: { lat: number; lon: number };
  height_m: number; footprint: { radius_m?: number }; model: string; replaces: string | null;
  towers?: { osm: string; name: string; height_m?: number; levels?: number }[]; storey_m?: number;
  clear?: { ring: [number, number][]; from: string };
  sight?: { view: string; eye: [number, number]; aim?: number; to?: string[] }[];
  crown?: { within_m: number; max_m: number; why?: string };
}

const src = JSON.parse(fs.readFileSync(SRC, 'utf8')) as { marks: SrcRow[]; left_out: unknown[] };
const index = JSON.parse(fs.readFileSync(CITY, 'utf8')) as { size: number; offset: [number, number]; compositeHash: string; tiles: { x: number; z: number; file: string }[] };
const warp = loadWarp(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')) as WarpFile);
const rings = osmRings(new Set(src.marks.flatMap((m) => (m.towers ?? []).map((t) => t.osm))));
const ctx = { r2g: warp.realToGame, ox: index.offset[0], oz: index.offset[1], groundAt: groundSampler(index) };
const marks = src.marks.map((r) => {
  const towers: MarkTower[] = (r.towers ?? []).map((t) => {
    const ring = rings.get(t.osm);
    if (!ring) throw new Error(`frame marks: ${r.id}: no OSM ring for ${t.osm} in ${OSM}`);
    return { osm: t.osm, name: t.name, ring, heightM: t.height_m ?? (t.levels ?? 0) * (r.storey_m ?? 3.75) };
  });
  const m: MarkIn = { id: r.id, name: r.name, tier: r.tier, worship: r.worship, real: realKm(r.position.lat, r.position.lon), heightM: towers.length ? Math.max(...towers.map((t) => t.heightM)) : r.height_m, radiusM: r.footprint.radius_m ?? null, towers, model: r.model, replaces: r.replaces, clear: r.clear ? r.clear.ring.map(([lat, lon]) => realKm(lat, lon)) : null, sight: r.sight ?? [], crown: r.crown ? { withinM: r.crown.within_m, maxM: r.crown.max_m } : null };
  return placeMark(ctx, m);
});
for (const m of marks) {
  console.log(`${m.id}: real km ${m.realKm.join(', ')} -> game km ${m.gameKm.join(', ')} -> world ${m.pos.join(', ')}; height ${m.heightM} m, radius ${m.radiusM} m${m.towers.length ? `, ${m.towers.length} towers (${m.towers.map((t) => `${t.name} ${t.heightM} m, ${Math.round(ringArea(t.ring))} m2`).join('; ')})` : ''}`);
  for (const l of m.sight) console.log(`  sight ${l.id}: eye ${l.eye.join(', ')} -> aim ${l.aim.join(', ')}, ${Math.round(Math.hypot(l.aim[0] - l.eye[0], l.aim[2] - l.eye[2]))} m, half ${l.halfM} m`);
  if (m.crown) console.log(`  crown: masses within ${m.crown.withinM} m of ${m.crown.at.length} middle(s) at most ${m.crown.maxM} m`);
}
const doc = {
  _doc: 'Far landmark stand-ins of the frame stage (P2-476): written by node tools/bake/sources/framemarks.ts from harness/data/frame_marks.json (the sources and the landmarks left out). pos is the foot in world metres on the frame ground (the lowest ground under the footprint), towers rings and the clear ring (P2-1043: the ground no frame mass stands on, tools/bake/areas/masses.mjs) are metres from pos (x east, z south); sight (P2-1044) the corridors from named road views (world metres eye and aim, the half width at the aim: no frame mass or planted tree over the line, bandblocks.ts sightCap), crown the height cap of the masses round the mark. game/world/landmarks/frame_marks.gd stands each model (game/world/landmarks/frame_models/<model>.glb, levels <model>_LOD0 near and <model>_far) there; a row with `replaces` takes that far silhouette out of the pilot file\'s far list.',
  compositeHash: index.compositeHash,
  marks,
};
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(`frame marks: ${marks.length} written to ${path.relative(ROOT, OUT)}`);
