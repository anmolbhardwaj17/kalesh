// The OSM building footprints of the backdrop band past the map's edge (P2-1020): the ways and relations tagged
// building in the band's cut of the zone extract (data/frame/osm/ring.osm.pbf, made by ringareas.ts from RING_BOX),
// exported as polygons with their height tags. Writes (gitignored data/, made once and reused while the cut is the
// same):
//   data/frame/derived/ring_buildings.geojsonseq   building footprints as polygons (height, building:levels, building)
//   data/frame/derived/ring_buildings.key          the cut's size: a different key makes them again
// Needs osmium-tool on the PATH. Returns each footprint's outer ring as real km (x east, y north; projection.ts).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { geoToWorld } from '../../geo/projection.ts';
import { readRingAreas } from './ringareas.ts';

export interface RingBuilding {
  /** the outer ring, real km */
  ring: [number, number][];
  /** the OSM tags that set its height */
  tags: { height?: string; levels?: string; building?: string };
}

export function readRingBuildings(root: string, log: (s: string) => void = console.log): { buildings: RingBuilding[]; key: string } {
  // the band's cut (ring.osm.pbf) comes with the areas
  readRingAreas(root, log);
  const osmDir = path.join(root, 'data', 'frame', 'osm');
  const derDir = path.join(root, 'data', 'frame', 'derived');
  const cut = path.join(osmDir, 'ring.osm.pbf');
  const out = path.join(derDir, 'ring_buildings.geojsonseq');
  const keyFile = path.join(derDir, 'ring_buildings.key');
  const key = `ring.osm.pbf ${fs.statSync(cut).size} v1`;
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    const t0 = Date.now();
    const osmium = (...args: string[]): void => { execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); };
    const tmp = path.join(derDir, 'ring_buildings.osm.pbf');
    osmium('tags-filter', cut, 'wr/building', '--overwrite', '-o', tmp);
    osmium('export', tmp, '--geometry-types=polygon', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', out);
    fs.writeFileSync(keyFile, key);
    log(`ring buildings: exported the building footprints of the band's cut in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  const toKm = (c: number[]): [number, number] => {
    const w = geoToWorld(c[1] as number, c[0] as number);
    return [w.x / 1000, -w.z / 1000];
  };
  const buildings: RingBuilding[] = [];
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line) as { geometry: { type: string; coordinates: number[][][][] | number[][][] }; properties: Record<string, string> };
    const p = f.properties;
    if (p.building === 'no' || p.building === undefined) continue;
    const tags = { height: p.height, levels: p['building:levels'], building: p.building };
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 4) continue;
      buildings.push({ ring: outer.map(toKm), tags });
    }
  }
  return { buildings, key };
}

export interface RingBridge {
  /** the way's line, real km */
  line: [number, number][];
  tags: { highway?: string; railway?: string };
}

/** (P2-1020) The bridge ways of the band's cut (roads and railways), as real km lines; cached like the footprints. */
export function readRingBridges(root: string, log: (s: string) => void = console.log): RingBridge[] {
  readRingAreas(root, log);
  const cut = path.join(root, 'data', 'frame', 'osm', 'ring.osm.pbf');
  const derDir = path.join(root, 'data', 'frame', 'derived');
  const out = path.join(derDir, 'ring_bridges.geojsonseq');
  const keyFile = path.join(derDir, 'ring_bridges.key');
  const key = `ring.osm.pbf ${fs.statSync(cut).size} v1`;
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    const osmium = (...args: string[]): void => { execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); };
    const tmp = path.join(derDir, 'ring_bridges.osm.pbf');
    osmium('tags-filter', cut, 'w/bridge', '--overwrite', '-o', tmp);
    osmium('export', tmp, '--geometry-types=linestring', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', out);
    fs.writeFileSync(keyFile, key);
    log('ring bridges: exported the bridge ways of the band\'s cut');
  }
  const toKm = (c: number[]): [number, number] => {
    const w = geoToWorld(c[1] as number, c[0] as number);
    return [w.x / 1000, -w.z / 1000];
  };
  const list: RingBridge[] = [];
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line) as { geometry: { type: string; coordinates: number[][] }; properties: Record<string, string> };
    const p = f.properties;
    if (p.bridge === 'no' || f.geometry.type !== 'LineString') continue;
    if (!p.highway && !p.railway) continue;
    list.push({ line: f.geometry.coordinates.map(toKm), tags: { highway: p.highway, railway: p.railway } });
  }
  return list;
}

export interface RingRoad {
  /** the way's line, real km */
  line: [number, number][];
  tags: { highway?: string; aeroway?: string; oneway?: string; lanes?: string; ref?: string; bridge?: string };
}

/**
 * (P2-1023) The main roads (motorway to secondary, with their links) and the runways of the band's cut, as real km
 * lines: the band's road light sprites and moving car lights, the runway lights of the climb-out wedges (ROAD_RULES
 * 19.3, 19.6). Cached like the footprints.
 */
export function readRingRoads(root: string, log: (s: string) => void = console.log): RingRoad[] {
  readRingAreas(root, log);
  const cut = path.join(root, 'data', 'frame', 'osm', 'ring.osm.pbf');
  const derDir = path.join(root, 'data', 'frame', 'derived');
  const out = path.join(derDir, 'ring_roads.geojsonseq');
  const keyFile = path.join(derDir, 'ring_roads.key');
  const key = `ring.osm.pbf ${fs.statSync(cut).size} v1`;
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    const osmium = (...args: string[]): void => { execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); };
    const tmp = path.join(derDir, 'ring_roads.osm.pbf');
    osmium('tags-filter', cut, 'w/highway=motorway,motorway_link,trunk,trunk_link,primary,primary_link,secondary', 'w/aeroway=runway', '--overwrite', '-o', tmp);
    osmium('export', tmp, '--geometry-types=linestring', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', out);
    fs.writeFileSync(keyFile, key);
    log('ring roads: exported the main roads and runways of the band\'s cut');
  }
  const toKm = (c: number[]): [number, number] => {
    const w = geoToWorld(c[1] as number, c[0] as number);
    return [w.x / 1000, -w.z / 1000];
  };
  const list: RingRoad[] = [];
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line) as { geometry: { type: string; coordinates: number[][] }; properties: Record<string, string> };
    const p = f.properties;
    if (f.geometry.type !== 'LineString') continue;
    if (!p.highway && !p.aeroway) continue;
    list.push({ line: f.geometry.coordinates.map(toKm), tags: { highway: p.highway, aeroway: p.aeroway, oneway: p.oneway, lanes: p.lanes, ref: p.ref, bridge: p.bridge } });
  }
  return list;
}
