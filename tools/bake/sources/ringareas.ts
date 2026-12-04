// The OSM areas of the backdrop band past the map's edge (P2-1019): the band reaches past the frame cut
// (data/frame/osm/frame.osm.pbf, harness/design/map/tools/roads_fetch_osm.mjs FRAME_BOX), so its ground classes come
// from the zone extract the frame was cut from (northern-zone-261114.osm.pbf, pinned as frame_osm_zone), cut to
// RING_BOX with osmium and filtered to the areas that say what the ground is. Writes (gitignored data/, made once and
// reused while the box and the zone file are the same):
//   data/frame/osm/ring.osm.pbf                  the cut
//   data/frame/derived/ring_areas.geojsonseq    land use, natural, water and leisure areas as polygons
//   data/frame/derived/ring_areas.key           the box and the zone file's size: a different key makes them again
// Needs osmium-tool on the PATH (as roads_fetch_osm.mjs). Returns the areas as real km rings (x east, y north).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { geoToWorld } from '../../geo/projection.ts';
import { CLASS_NONE, classOfTags } from '../lod/ring.ts';
import { areaTypeOfTags } from '../lod/bandblocks.ts';

/** The band's box in degrees: its real extent through the warp and the held shift past it, plus about 1 km. */
export const RING_BOX = { south: 28.44, west: 76.96, north: 28.73, east: 77.35 };
export const ZONE = 'northern-zone-261114.osm.pbf';

export interface RingArea {
  cls: number;
  /** (P2-1020) the area type that sets the height of a footprint with none (bandblocks.ts areaTypeOfTags) */
  type: string;
  rings: [number, number][][];
  box: [number, number, number, number];
}

export function readRingAreas(root: string, log: (s: string) => void = console.log): { areas: RingArea[]; key: string } {
  const osmDir = path.join(root, 'data', 'frame', 'osm');
  const derDir = path.join(root, 'data', 'frame', 'derived');
  const zone = path.join(osmDir, ZONE);
  const out = path.join(derDir, 'ring_areas.geojsonseq');
  const keyFile = path.join(derDir, 'ring_areas.key');
  if (!fs.existsSync(zone)) throw new Error(`ring areas: ${zone} is missing (node harness/design/map/tools/roads_fetch_osm.mjs downloads it)`);
  const b = RING_BOX;
  const key = `${b.west},${b.south},${b.east},${b.north} ${ZONE} ${fs.statSync(zone).size}`;
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    const t0 = Date.now();
    fs.mkdirSync(derDir, { recursive: true });
    const osmium = (...args: string[]): void => { execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); };
    const cut = path.join(osmDir, 'ring.osm.pbf');
    const tmp = path.join(derDir, 'ring_areas.osm.pbf');
    osmium('extract', '-b', `${b.west},${b.south},${b.east},${b.north}`, '-s', 'smart', '--overwrite', '-o', cut, zone);
    osmium('tags-filter', cut, 'wr/landuse', 'wr/natural=water,wood,scrub,grassland,heath,wetland,sand,beach,bare_rock,scree', 'wr/waterway=riverbank,dock', 'wr/water',
      'wr/leisure=park,golf_course,garden,nature_reserve', 'wr/aeroway=aerodrome', '--overwrite', '-o', tmp);
    osmium('export', tmp, '--geometry-types=polygon', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', out);
    fs.writeFileSync(keyFile, key);
    log(`ring areas: cut ${b.west},${b.south},${b.east},${b.north} from ${ZONE} and exported the areas in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  const areas: RingArea[] = [];
  const toKm = (c: number[]): [number, number] => {
    const w = geoToWorld(c[1] as number, c[0] as number);
    return [w.x / 1000, -w.z / 1000];
  };
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line) as { geometry: { type: string; coordinates: number[][][][] | number[][][] }; properties: Record<string, string> };
    const cls = classOfTags(f.properties);
    if (cls === CLASS_NONE) continue;
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    for (const poly of polys) {
      const rings = poly.map((r) => r.map(toKm));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of rings[0] ?? []) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
      areas.push({ cls, type: areaTypeOfTags(f.properties), rings, box: [x0, y0, x1, y1] });
    }
  }
  return { areas, key };
}
