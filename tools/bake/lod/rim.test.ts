// The skyline rim past the band (P2-1021, tools/bake/lod/rim.ts): placement on the rim at the real bearing from India
// Gate, the mesh builders, and (when npm run farlod:city has run) the baked rim against harness/data/landmark_list.json
// `skyline`: every mark at its real bearing within 1.0 degree, its cited height matched within 10 percent, the rim
// under 60,000 triangles. The marks' numbers are printed.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { geoToWorld } from '../../geo/projection.ts';
import { emptyMesh } from './farlod.ts';
import { MAX_TRIS, RIM_IN_KM, RIM_OUT_KM, bearingDeg, bearingDiff, buildRim, edgeAlongKm, markPlace, partTops, prism, rimDepthKm, rimPlace } from './rim.ts';
import type { RimContext, RimFeatureIn } from './rim.ts';
import { INDIA_GATE_REAL } from './rimbake.ts';
import type { SkylineRow } from './rimbake.ts';

type P2 = [number, number];
const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

// a square map 10 km a side round the origin; the warp is the identity
const SQUARE: P2[] = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
const ctx = (over: Partial<RimContext> = {}): RimContext => ({
  frame: { ox: 0, oz: 0 }, polygon: SQUARE, igGame: [0, 0], igReal: [0, 0], r2g: (p) => [p[0], p[1]],
  groundY: () => 200, baseY: () => 205, floorY: 180, bandAt: () => false, ...over,
});

describe('rim placement', () => {
  it('measures bearings clockwise from north and the edge along a ray', () => {
    expect(bearingDeg([0, 0], [0, 1])).toBeCloseTo(0);
    expect(bearingDeg([0, 0], [1, 0])).toBeCloseTo(90);
    expect(bearingDeg([0, 0], [-1, -1])).toBeCloseTo(225);
    expect(bearingDiff(359, 1)).toBeCloseTo(2);
    expect(edgeAlongKm(SQUARE, [0, 0], 0)).toBeCloseTo(5);
    expect(edgeAlongKm(SQUARE, [0, 0], 45)).toBeCloseTo(5 * Math.SQRT2);
  });

  it('eases the depth from the rim inside to the rim outside', () => {
    expect(rimDepthKm(RIM_IN_KM)).toBeCloseTo(RIM_IN_KM);
    expect(rimDepthKm(0)).toBeCloseTo(RIM_IN_KM);
    expect(rimDepthKm(1000)).toBeLessThanOrEqual(RIM_OUT_KM);
    expect(rimDepthKm(10)).toBeGreaterThan(rimDepthKm(5));
  });

  it('leaves what the warp keeps in the band to the band and puts the rest on the rim at its real bearing', () => {
    const c = ctx();
    expect(rimPlace(c, [0, 7])).toBeNull(); // 2 km past the edge: the band's
    const far = rimPlace(c, [12, 16]) as NonNullable<ReturnType<typeof rimPlace>>;
    expect(far).not.toBeNull();
    expect(bearingDeg([0, 0], far.g)).toBeCloseTo(bearingDeg([0, 0], [12, 16]), 6);
    const past = Math.hypot(far.g[0], far.g[1]) - edgeAlongKm(SQUARE, [0, 0], far.bearing);
    expect(past).toBeGreaterThanOrEqual(RIM_IN_KM - 1e-9);
    expect(past).toBeLessThanOrEqual(RIM_OUT_KM);
  });

  it('puts a mark on the rim by the same depth as the rest: nearer in Delhi is nearer on the rim', () => {
    const c = ctx();
    const r = (p: P2): number => Math.hypot(...markPlace(c, p).g);
    expect(r([0, 6])).toBeCloseTo(5 + RIM_IN_KM);
    expect(r([0, 9])).toBeGreaterThan(r([0, 8.5]));
    expect(r([0, 30])).toBeGreaterThan(r([0, 9]));
    expect(r([0, 1000])).toBeLessThanOrEqual(5 + RIM_OUT_KM);
  });
});

describe('rim mesh', () => {
  it('builds a prism with walls and a roof, and a skillion falling toward its direction', () => {
    const m = emptyMesh();
    const ring: P2[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(prism(m, ring, 0, [20, 20, 20, 20], [100, 100, 100], 255, [0, 0, 0])).toBe(10);
    // roof:direction 90 (east): the east side (x 10) is the low one
    const t = partTops(ring, 30, { shape: 'skillion', height: 10, dir: 90 });
    expect(t).toEqual([30, 20, 20, 30]);
    // a roof facing south (180, world +z) is low at z 10
    expect(partTops(ring, 30, { shape: 'skillion', height: 10, dir: 180 })).toEqual([30, 30, 20, 20]);
    expect(partTops(ring, 30, { shape: 'flat' })).toEqual([30, 30, 30, 30]);
  });

  it('draws a tower past the band and a mark from its parts, and keeps a tower inside a mark out', () => {
    const c = ctx();
    const sq = (x: number, y: number, r: number): P2[] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]];
    const feats: RimFeatureIn[] = [
      { id: 'a2', osm: 'way/1', kind: 'Polygon', rings: [sq(12, 16, 0.01)], tags: { building: 'yes', height: '120' } },
      { id: 'a4', osm: 'way/2', kind: 'Polygon', rings: [sq(0, 7, 0.01)], tags: { building: 'yes', height: '90' } },
      { id: 'a6', osm: 'way/3', kind: 'Polygon', rings: [sq(0, 9, 0.01)], tags: { 'building:part': 'yes', height: '30', 'roof:shape': 'skillion', 'roof:height': '10', 'roof:direction': '90' } },
      { id: 'a8', osm: 'way/4', kind: 'Polygon', rings: [sq(0, 9.005, 0.002)], tags: { building: 'yes', height: '60' } },
    ];
    const r = buildRim(c, feats, [{ id: 'm', name: 'M', real: [0, 9], drawnBy: 'rim', silhouette: { from: 'parts', withinM: 40 }, heightM: 31 }], null, [0, 180, 0]);
    expect(r.towers.n).toBe(1);
    expect(r.towers.inBand).toBe(1);
    expect(r.marks[0]).toMatchObject({ parts: 1, drawnM: 30 });
    expect(Math.abs(r.marks[0]?.errDeg ?? 9)).toBeLessThan(1e-6);
    expect(r.tris).toBeLessThan(MAX_TRIS);
  });
});

describe('the baked rim against the skyline rows (npm run farlod:city)', () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'landmark_list.json'), 'utf8')) as { landmarks: { id: string }[]; skyline?: SkylineRow[] };
  const rows = list.skyline ?? [];
  const idx = path.join(ROOT, 'game', 'world', 'tiles_city', 'lod', 'index.json');
  const rim = fs.existsSync(idx) ? (JSON.parse(fs.readFileSync(idx, 'utf8')) as { rim?: { tris: number; maxTris: number; indiaGate: number[]; marks: { id: string; pos: number[]; gameBearing: number; drawnBy: string; drawnM: number | null }[] } }).rim : undefined;

  it('lists every skyline mark with its Wikidata and OSM ids, its position source and its height source', () => {
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const r of rows) {
      expect(r.ids.wikidata, r.id).toMatch(/^Q\d+$/);
      expect(r.ids.osm, r.id).toMatch(/^(node|way|relation)\/\d+$/);
      expect(r.position.from.length, r.id).toBeGreaterThan(20);
      expect(r.height_source.length, r.id).toBeGreaterThan(20);
      expect(['rim', 'infra', 'none']).toContain(r.drawn_by);
      if (r.registry) expect(list.landmarks.map((l) => l.id)).toContain(r.registry);
    }
  });

  it.runIf(!!rim)('stands every mark at its real bearing from India Gate within 1.0 degree and matches its cited height within 10 percent', () => {
    const ig = (rim as NonNullable<typeof rim>).indiaGate;
    const igReal = geoToWorld(INDIA_GATE_REAL.lat, INDIA_GATE_REAL.lon);
    const open: string[] = [];
    for (const r of rows) {
      const k = (rim as NonNullable<typeof rim>).marks.find((m) => m.id === r.id);
      expect(k, r.id).toBeDefined();
      const w = geoToWorld(r.position.lat, r.position.lon);
      const real = bearingDeg([igReal.x, -igReal.z], [w.x, -w.z]);
      const game = bearingDeg([ig[0] as number, -(ig[1] as number)], [(k?.pos[0] as number), -(k?.pos[1] as number)]);
      const drawn = r.drawn_by === 'infra' ? r.drawn_height_m ?? null : k?.drawnM ?? null;
      const pct = r.height_m && drawn ? (100 * Math.abs(drawn - r.height_m)) / r.height_m : null;
      console.log(`P2-1021 mark ${r.id}: real bearing ${real.toFixed(3)}, game bearing ${game.toFixed(3)}, error ${bearingDiff(real, game).toFixed(3)} deg; height cited ${r.height_m ?? 'none'} m, drawn ${drawn ?? 'none'} m${pct !== null ? `, off ${pct.toFixed(1)}%` : ''} (${r.drawn_by})`);
      expect(Math.abs(bearingDiff(real, game)), r.id).toBeLessThanOrEqual(1.0);
      if (r.drawn_by === 'none') open.push(`${r.id} (not drawn)`);
      else if (r.height_m === null) open.push(r.id);
      else expect(pct, r.id).toBeLessThanOrEqual(10);
    }
    if (open.length) console.log(`P2-1021 marks with no cited height yet (open): ${open.join(', ')}`);
    expect((rim as NonNullable<typeof rim>).tris).toBeLessThanOrEqual(MAX_TRIS);
  });
});
