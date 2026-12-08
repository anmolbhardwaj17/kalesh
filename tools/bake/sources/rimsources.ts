// The sources of the skyline rim past the backdrop band (P2-1021, ROAD_RULES.md section 19.3 "the rim"): from the zone
// extract the frame was cut from (ringareas.ts ZONE), cut to RIM_BOX with osmium (Gurugram, Noida, Faridabad and the
// Aravalli south of the map), the buildings with a height or levels tag, the building parts, the places of worship,
// the chimneys and the rivers; and the GLO-30 tile (data/SOURCES.json glo30) for the Aravalli ridge. Writes (gitignored
// data/, made once and reused while the box and the zone file are the same):
//   data/frame/osm/rim.osm.pbf               the zone extract cut to RIM_BOX
//   data/frame/derived/rim_osm.geojsonseq    the filtered objects with their OSM ids (type_id)
//   data/frame/derived/rim_osm.key           the box and the zone file's size: a different key makes them again
// Needs osmium-tool on the PATH. Positions are real km (x east, y north; projection.ts, India Gate origin).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { geoToWorld } from '../../geo/projection.ts';
import { ZONE } from './ringareas.ts';

export const RIM_BOX = { south: 28.2, west: 76.75, north: 29.0, east: 77.75 };

type P2 = [number, number];

export interface RimFeature {
  /** the OSM id as osmium writes it (w123, a246 for the area of way 123, r5, n7) */
  id: string;
  kind: 'Polygon' | 'Line' | 'Point';
  /** polygons: the outer rings; lines: the line; points: one ring of one point (real km) */
  rings: P2[][];
  tags: Record<string, string>;
}

const toKm = (c: number[]): P2 => {
  const w = geoToWorld(c[1] as number, c[0] as number);
  return [w.x / 1000, -w.z / 1000];
};

/** The OSM id of an osmium area id (a<2n> is way n, a<2n+1> relation n) or a plain id, as 'way/123'. */
export function osmRef(id: string): string {
  const n = Number(id.slice(1));
  if (id[0] === 'a') return n % 2 === 0 ? `way/${n / 2}` : `relation/${(n - 1) / 2}`;
  return `${({ w: 'way', r: 'relation', n: 'node' } as Record<string, string>)[id[0] as string] ?? '?'}/${n}`;
}

export function readRimFeatures(root: string, log: (s: string) => void = console.log): { features: RimFeature[]; key: string } {
  const osmDir = path.join(root, 'data', 'frame', 'osm');
  const derDir = path.join(root, 'data', 'frame', 'derived');
  const zone = path.join(osmDir, ZONE);
  if (!fs.existsSync(zone)) throw new Error(`rim: ${zone} is missing (node harness/design/map/tools/roads_fetch_osm.mjs downloads it)`);
  const b = RIM_BOX;
  const key = `${b.west},${b.south},${b.east},${b.north} ${ZONE} ${fs.statSync(zone).size} v1`;
  const out = path.join(derDir, 'rim_osm.geojsonseq');
  const keyFile = path.join(derDir, 'rim_osm.key');
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    const t0 = Date.now();
    fs.mkdirSync(derDir, { recursive: true });
    const osmium = (...args: string[]): void => { execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); };
    const cut = path.join(osmDir, 'rim.osm.pbf');
    const tmp = path.join(derDir, 'rim_osm.osm.pbf');
    osmium('extract', '-b', `${b.west},${b.south},${b.east},${b.north}`, zone, '--overwrite', '-o', cut);
    osmium('tags-filter', cut, 'wr/height', 'wr/building:levels', 'wr/building:part', 'wr/amenity=place_of_worship', 'nw/man_made=chimney', 'w/waterway=river', '--overwrite', '-o', tmp);
    osmium('export', tmp, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--add-unique-id=type_id', '--overwrite', '-o', out);
    fs.writeFileSync(keyFile, key);
    log(`rim: cut the zone extract to the rim box and exported its tall buildings, parts, temples, chimneys and rivers in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  const features: RimFeature[] = [];
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line) as { id: string; geometry: { type: string; coordinates: unknown }; properties: Record<string, string> };
    const g = f.geometry;
    if (g.type === 'Point') features.push({ id: f.id, kind: 'Point', rings: [[toKm(g.coordinates as number[])]], tags: f.properties });
    else if (g.type === 'LineString') features.push({ id: f.id, kind: 'Line', rings: [(g.coordinates as number[][]).map(toKm)], tags: f.properties });
    else if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
      const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][];
      features.push({ id: f.id, kind: 'Polygon', rings: polys.map((p) => (p[0] ?? []).map(toKm)), tags: f.properties });
    }
  }
  return { features, key };
}

/** The GLO-30 tile's file (data/SOURCES.json glo30), or null when it is not pinned or not there. */
export function glo30File(root: string): string | null {
  const pins = JSON.parse(fs.readFileSync(path.join(root, 'data', 'SOURCES.json'), 'utf8')) as { files: Record<string, { file: string }> };
  const pin = pins.files['glo30'];
  if (!pin) return null;
  const f = path.join(root, pin.file);
  return fs.existsSync(f) ? f : null;
}

/** A skyline mark of harness/data/landmark_list.json `skyline` (P2-1021). */
export interface SkylineRow {
  id: string;
  name: string;
  ids: { wikidata?: string; osm?: string };
  position: { lat: number; lon: number; from: string };
  height_m: number | null;
  height_source: string;
  drawn_by: 'rim' | 'infra' | 'none';
  drawn_height_m?: number;
  /** parts, buildings: the OSM footprints raised; model (P2-1032): a sourced or Blender-made mesh, `model` its glb */
  silhouette?: { from: 'parts' | 'buildings' | 'model'; withinM: number; fallbackM?: number; model?: string };
  seen_from: string;
  registry?: string;
  /** (P2-1037) the views it must show from: a sight corridor through the band from each eye (world metres: the
   * view's place, its ground plus its eye height) to the mark's foot plus aimM */
  sight?: { view: string; eye: [number, number, number]; aimM: number }[];
}

/** A far mark's mesh (P2-1032): glTF space (x east, y up, z south, metres from the model's origin at its foot),
 * counter-clockwise front faces, the paint as raw sRGB bytes per vertex. */
export interface RimModel {
  file: string;
  pos: number[];
  nrm: number[];
  rgb: number[];
  idx: number[];
}

/** Reads a glb's triangles (every primitive of every mesh, float positions and normals, COLOR_0 as normalized
 * unsigned shorts or bytes or floats, u16 or u32 indices; no node transforms, no compression: the Blender model
 * scripts' export). */
export function readGlbModel(file: string): RimModel {
  const b: Buffer = Buffer.from(fs.readFileSync(file));
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a glb`);
  const jl = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')) as {
    meshes: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[];
    accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
    bufferViews: { byteOffset?: number; byteStride?: number }[];
  };
  const bin = 20 + jl + 8;
  const sizes: Record<string, number> = { SCALAR: 1, VEC3: 3, VEC4: 4 };
  const read = (ai: number): number[] => {
    const a = j.accessors[ai]!;
    const bv = j.bufferViews[a.bufferView]!;
    const n = sizes[a.type] ?? 1;
    const cs = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    const stride = bv.byteStride ?? n * cs;
    const o0 = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = [];
    for (let i = 0; i < a.count; i++) {
      for (let k = 0; k < n; k++) {
        const o = o0 + i * stride + k * cs;
        const v = a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5125 ? b.readUInt32LE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b.readUInt8(o);
        out.push(a.normalized ? v / (a.componentType === 5123 ? 65535 : 255) : v);
      }
    }
    return out;
  };
  const m: RimModel = { file, pos: [], nrm: [], rgb: [], idx: [] };
  for (const mesh of j.meshes) {
    for (const pr of mesh.primitives) {
      if ((pr.mode ?? 4) !== 4 || pr.indices === undefined || pr.attributes.POSITION === undefined) continue;
      const base = m.pos.length / 3;
      const pos = read(pr.attributes.POSITION);
      const nrm = pr.attributes.NORMAL !== undefined ? read(pr.attributes.NORMAL) : pos.map(() => 0);
      const col = pr.attributes.COLOR_0 !== undefined ? read(pr.attributes.COLOR_0) : [];
      const cn = col.length / (pos.length / 3) || 0;
      m.pos.push(...pos);
      m.nrm.push(...nrm);
      for (let i = 0; i < pos.length / 3; i++) for (let k = 0; k < 3; k++) m.rgb.push(Math.round(Math.min(1, Math.max(0, cn ? (col[i * cn + k] as number) : 0.8)) * 255));
      for (const i of read(pr.indices)) m.idx.push(base + i);
    }
  }
  return m;
}

/** The models of the skyline rows drawn from a model (silhouette.from model), by mark id. */
export function readRimModels(root: string, rows: readonly SkylineRow[]): Record<string, RimModel> {
  const out: Record<string, RimModel> = {};
  for (const r of rows) {
    if (r.silhouette?.from !== 'model' || !r.silhouette.model) continue;
    out[r.id] = readGlbModel(path.join(root, r.silhouette.model));
  }
  return out;
}

/** The landmark list (harness/data/landmark_list.json): its landmark ids and its skyline marks. */
export function readLandmarkList(root: string): { landmarks: { id: string }[]; skyline: SkylineRow[] } {
  const j = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'landmark_list.json'), 'utf8')) as { landmarks?: { id: string }[]; skyline?: SkylineRow[] };
  return { landmarks: j.landmarks ?? [], skyline: j.skyline ?? [] };
}

export function skylineRows(root: string): SkylineRow[] {
  return readLandmarkList(root).skyline;
}

/** India Gate's registry position (world metres x, z) from a tile folder's landmarks.json. */
export function indiaGateWorld(folder: string): P2 | null {
  for (const f of [path.join(folder, 'landmarks.json'), path.join(folder, '..', 'tiles', 'landmarks.json')]) {
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8')) as { landmarks?: { id: string; pos: number[] }[] };
    const ig = (j.landmarks ?? []).find((l) => l.id === 'india_gate');
    if (ig) return [ig.pos[0] as number, ig.pos[2] as number];
  }
  return null;
}

/** The composite city's baked rim (game/world/tiles_city/lod/index.json `rim`), or null before npm run farlod:city. */
export function readBakedRim(root: string): { tris: number; maxTris: number; indiaGate: number[]; marks: { id: string; pos: number[]; gameBearing: number; drawnBy: string; drawnM: number | null }[] } | null {
  const idx = path.join(root, 'game', 'world', 'tiles_city', 'lod', 'index.json');
  if (!fs.existsSync(idx)) return null;
  return (JSON.parse(fs.readFileSync(idx, 'utf8')) as { rim?: ReturnType<typeof readBakedRim> }).rim ?? null;
}
