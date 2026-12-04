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
