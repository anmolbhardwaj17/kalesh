// The skyline rim past the band (P2-1021, tools/bake/lod/rim.ts): placement on the rim at the real bearing from India
// Gate, the mesh builders, and (when npm run farlod:city has run) the baked rim against harness/data/landmark_list.json
// `skyline`: every mark at its real bearing within 1.0 degree, its cited height matched within 10 percent, the rim
// under 60,000 triangles. The marks' numbers are printed.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { geoToWorld } from '../../geo/projection.ts';
import { emptyMesh } from './farlod.ts';
import { ALPHA_FLOOD, ALPHA_PLAIN, ALPHA_WINDOWS, FOOT_SINK_M, GROUND_FLOOR_KM, GROUND_LEVELS_KM, GROUND_SINK_M, GROUND_STEP_DEG, GROUND_TO_KM, MAX_TRIS, RIM_IN_KM, RIM_OUT_KM, bearingDeg, bearingDiff, buildRim, edgeAlongKm, markPlace, partTops, prism, placeModel, rimDepthKm, rimGroundY, rimPlace } from './rim.ts';
import type { RimContext, RimFeatureIn } from './rim.ts';
import { INDIA_GATE_REAL } from './rimbake.ts';
import { readBakedRim, readGlbModel, readLandmarkList, readRimModels } from '../sources/rimsources.ts';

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

  it('stands the towers on the rim ground at their own height, never on the floor, and leaves masts out (round 2)', () => {
    // the band's ground falls 10 m a km past the edge (as build.ts skirtY); the floor is 100 m under the map
    const fall = (x: number, z: number): number => 200 - 10 * Math.max(0, Math.max(Math.abs(x), Math.abs(z)) / 1000 - 5);
    const c = ctx({ groundY: fall, baseY: () => 200, floorY: 100 });
    const sq = (x: number, y: number, r: number): P2[] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]];
    const feats: RimFeatureIn[] = [
      { id: 'a2', osm: 'way/1', kind: 'Polygon', rings: [sq(12, 16, 0.01)], tags: { building: 'yes', height: '120' } },
      { id: 'a4', osm: 'way/2', kind: 'Polygon', rings: [sq(-12, 16, 0.005)], tags: { building: 'yes', height: '235', 'communication:television': 'yes' } },
    ];
    const r = buildRim(c, feats, [], null, [0, 0, 0]);
    expect(r.towers.n).toBe(1);
    expect(r.towers.masts).toEqual(['way/2 235 m']);
    // the tower's vertices (window alpha): its foot FOOT_SINK_M under its ground, its top its height over it (the
    // ground taken at a corner, 10 m from the anchor where the bake takes it: 0.1 m off on this fall)
    const ys: number[] = [];
    let wx = 0, wz = 0;
    for (let i = 0; i < r.mesh.col.length / 4; i++) if (r.mesh.col[i * 4 + 3] === ALPHA_WINDOWS) { ys.push(r.mesh.pos[i * 3 + 1] as number); wx = r.mesh.pos[i * 3] as number; wz = r.mesh.pos[i * 3 + 2] as number; }
    const g = rimGroundY(c, wx, wz) + GROUND_SINK_M;
    expect(g).toBeCloseTo(fall(wx, wz), 6);
    expect(Math.abs(Math.min(...ys) - (g - GROUND_SINK_M - FOOT_SINK_M))).toBeLessThan(0.2);
    expect(Math.abs(Math.max(...ys) - (g + 120))).toBeLessThan(0.2);
    expect(Math.min(...ys)).toBeGreaterThan(c.floorY + 50);
    // the rim ground: a ring of rays, its inner rings on the band's fall less the sink, its last ring on the floor
    expect(r.ground.rays).toBe(360 / GROUND_STEP_DEG);
    expect(r.ground.tris).toBe(r.ground.rays * (GROUND_LEVELS_KM.length + 1) * 2);
    const plain = (y: number): boolean => Math.abs(y - (c.floorY - 2)) < 1e-6;
    let onFloor = 0;
    for (let i = 0; i < r.mesh.col.length / 4; i++) if (plain(r.mesh.pos[i * 3 + 1] as number)) onFloor++;
    expect(onFloor).toBeGreaterThan(0);
    expect(rimGroundY(c, 0, -(5 + GROUND_TO_KM) * 1000)).toBeCloseTo(fall(0, -(5 + GROUND_TO_KM) * 1000) - GROUND_SINK_M, 6);
    expect(rimGroundY(c, 0, -(5 + GROUND_FLOOR_KM + 1) * 1000)).toBeCloseTo(c.floorY - 2, 6);
  });
});

describe('model marks (P2-1032)', () => {
  // a one-triangle model: counter-clockwise from above in glTF (x east, z south) is clockwise in the world's x, -z
  const tri = { pos: [0, 0, 0, 10, 0, 0, 0, 20, -10], nrm: [0, 1, 0, 0, 1, 0, 0, 1, 0], rgb: [230, 226, 216, 230, 226, 216, 230, 226, 216], idx: [0, 1, 2] };

  it('places a model unturned at its world point, its foot on the ground, the faces turned for Godot', () => {
    const m = emptyMesh();
    const r = placeModel(m, tri, 1000, -2000, 210, [0, 200, 0]);
    expect(r).toEqual({ tris: 1, top: 20 });
    expect(m.pos.slice(0, 3)).toEqual([1000, 10, -2000]);
    // north is -Z: the model's z -10 (north) lands 10 m north of the point
    expect(m.pos.slice(6, 9)).toEqual([1000, 30, -2010]);
    expect(m.idx).toEqual([0, 2, 1]);
    // the foot vertex (y 0) is the grounds' (no flood, P2-1037), the top one is floodlit
    expect(m.col.slice(0, 4)).toEqual([230, 226, 216, ALPHA_PLAIN]);
    expect(m.col.slice(8, 12)).toEqual([230, 226, 216, ALPHA_FLOOD]);
    // a foot under 0 (the podium's skirt) runs down to skirtY
    const m2 = emptyMesh();
    placeModel(m2, { ...tri, pos: [0, -4, 0, 10, 0, 0, 0, 20, -10] }, 0, 0, 210, [0, 0, 0], 180);
    expect([m2.pos[1], m2.pos[4], m2.pos[7]]).toEqual([180, 210, 230]);
    // (P2-1037) the night flood washes the building over its foot, not the ground under it
    expect([m2.col[3], m2.col[7], m2.col[11]]).toEqual([ALPHA_PLAIN, ALPHA_PLAIN, ALPHA_FLOOD]);
  });

  it('draws a model mark once at its real bearing, its height the model top', () => {
    const c = ctx();
    const r = buildRim(c, [], [{ id: 'k', name: 'K', real: [3, 9], drawnBy: 'rim', silhouette: { from: 'model', withinM: 45, model: 'k.glb' }, heightM: 20, model: tri }], null, [0, 180, 0]);
    expect(r.marks[0]).toMatchObject({ parts: 1, tris: 1, drawnM: 20 });
    expect(Math.abs(r.marks[0]?.errDeg ?? 9)).toBeLessThan(1e-6);
    // a model mark with no model read is not drawn (no lump in its place)
    const r2 = buildRim(c, [], [{ id: 'k', name: 'K', real: [3, 9], drawnBy: 'rim', silhouette: { from: 'model', withinM: 45, model: 'k.glb' }, heightM: 20 }], null, [0, 180, 0]);
    expect(r2.marks[0]).toMatchObject({ parts: 0, tris: 0, drawnM: null });
  });

  it('reads the skyline models: the Lotus Temple of 27 petals and the Pitampura tower, each 2,000 triangles or less at the cited height', () => {
    const rows = readLandmarkList(ROOT).skyline;
    const models = readRimModels(ROOT, rows);
    for (const id of ['lotus_temple', 'pitampura_tv_tower']) {
      const row = rows.find((r) => r.id === id);
      const mdl = models[id];
      expect(row?.drawn_by, id).toBe('rim');
      expect(mdl, id).toBeDefined();
      const tris = (mdl?.idx.length ?? 0) / 3;
      let top = -Infinity, minX = Infinity, maxX = -Infinity;
      for (let i = 0; i < (mdl?.pos.length ?? 0); i += 3) { top = Math.max(top, mdl?.pos[i + 1] as number); minX = Math.min(minX, mdl?.pos[i] as number); maxX = Math.max(maxX, mdl?.pos[i] as number); }
      console.log(`P2-1032 model ${id}: ${tris} triangles, top ${top.toFixed(2)} m (cited ${row?.height_m} m), ${(maxX - minX).toFixed(1)} m across`);
      expect(tris, id).toBeLessThanOrEqual(2000);
      expect(Math.abs(top - (row?.height_m as number)) / (row?.height_m as number), id).toBeLessThanOrEqual(0.02);
      expect(mdl?.rgb.length, id).toBe(mdl?.pos.length);
    }
    // (P2-1037) the Lotus Temple's plan: the petals over the upper terrace 70 m across within 6 percent (Structurae's
    // diameter), north up (glTF z south: the entrance bearing 27.5 degrees east of north has a hood); the podium's two
    // red sandstone tiers wider than the lotus, the nine pools, and the lawn mound only under the foot (y under 0)
    const lotus = readGlbModel(path.join(ROOT, 'tools/bake/lod/models/lotus_temple.glb'));
    const v = (i: number): [number, number, number] => [lotus.pos[i * 3] as number, lotus.pos[i * 3 + 1] as number, lotus.pos[i * 3 + 2] as number];
    const n = lotus.pos.length / 3;
    let petalR = 0, podiumR = 0, low = 0;
    const rgb = new Set<string>();
    for (let i = 0; i < n; i++) {
      const [x, y, z] = v(i);
      const r = Math.hypot(x, z);
      if (y > 7.5) petalR = Math.max(petalR, r);
      else if (y >= 0) podiumR = Math.max(podiumR, r);
      else low = Math.max(low, r);
      rgb.add(`${lotus.rgb[i * 3]},${lotus.rgb[i * 3 + 1]},${lotus.rgb[i * 3 + 2]}`);
    }
    console.log(`P2-1037 lotus plan: petals ${(2 * petalR).toFixed(1)} m across (cited 70 m), podium ${(2 * podiumR).toFixed(1)} m, lawn to ${(2 * low).toFixed(1)} m`);
    expect(Math.abs(2 * petalR - 70) / 70).toBeLessThanOrEqual(0.06);
    expect(2 * podiumR).toBeGreaterThan(2 * petalR * 1.5);
    expect(rgb.has('156,90,69'), 'the red sandstone walls').toBe(true);
    const pool = [...Array(n).keys()].filter((i) => lotus.rgb[i * 3] === 95 && lotus.rgb[i * 3 + 1] === 113);
    expect(pool.length, 'nine pools of four corners').toBe(36);
    // north is -z in the world and glTF z is south: the hood on the 27.5 degree bearing stands at x > 0, z < 0
    const hood = [...Array(n).keys()].map(v).filter(([x, y, z]) => y > 7.5 && Math.hypot(x, z) > 34);
    const az = hood.map(([x, , z]) => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360);
    expect(az.some((a) => Math.abs(a - 27.5) < 15)).toBe(true);
  });
});

describe('the baked rim against the skyline rows (npm run farlod:city)', () => {
  // the files are read by the bake's sources (the purity rule: only main.ts, sources/ and the driver entries touch files)
  const list = readLandmarkList(ROOT);
  const rows = list.skyline;
  const rim = readBakedRim(ROOT) ?? undefined;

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
