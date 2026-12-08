// The Yamuna outside the pilot (P2-555): `npm run yamuna` (node tools/bake/sources/yamuna.ts [--dry]).
// Reads the composite city (game/world/tiles_city/index.json and the tiles it names), the pilot tiles, the warp
// (harness/design/map/roads/warp.json) and the river areas of data/frame/osm/frame.osm.pbf (water=river and
// waterway=riverbank, exported with osmium to data/frame/derived/yamuna.geojsonseq, remade when the pbf changes), and
// writes game/data/river_sheet.json: the water sheet over the channel where the frame's ground is drawn (the cuts and
// levels: tools/bake/frame/yamuna.ts), keyed by the pilot and frame bake hashes, plus its checks: the water faces
// over a road or deck (0), the join to the pilot's water at the outline (0 m gap) and to the band past the edge, and
// how far the sheet's edge stands over the bank. Never writes a tile. Needs osmium-tool on the PATH.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FillRule, intersectD, unionD, differenceD } from 'clipper2-ts';
import type { PathD, PathsD } from 'clipper2-ts';
import { geoToWorld } from '../../geo/projection.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { extendedGameToReal } from '../lod/ring.ts';
import { extendedRealToGame } from '../lod/bandblocks.ts';
import { CLIP_SCALE, floorTriangles, groundUnion } from '../frame/rimtiles.ts';
import { decodeContent } from '../tile/codec.ts';
import type { TileContent } from '../tile/codec.ts';
import {
  ROAD_MATS, SHEET, TERRAIN_MATS, TriIndex, areaOf, boxOf, cutOut, inside, levels, rasterOver, rasterTri, scanFill, sheetMesh, waterOverRoads,
} from '../frame/yamuna.ts';
import type { Raster, SheetMesh, Tri3 } from '../frame/yamuna.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORLD = path.join(ROOT, 'game', 'world');
const OUT = path.join(ROOT, 'game', 'data', 'river_sheet.json');
const TILE = 250;
const readJson = <T>(f: string): T => JSON.parse(fs.readFileSync(f, 'utf8')) as T;
const r2 = (v: number): number => Math.round(v * 100) / 100;

interface CityTile { id: string; x: number; z: number; set: string; file: string }
interface CityIndex { offset: [number, number]; compositeHash: string; pilot: { bakeHash: string }; frame: { bakeHash: string }; tiles: CityTile[] }

/** The river areas of the frame's OSM as lon, lat rings (outer and inner), cached per pbf size and time. */
function riverAreas(): number[][][][] {
  const pbf = path.join(ROOT, 'data', 'frame', 'osm', 'frame.osm.pbf');
  const der = path.join(ROOT, 'data', 'frame', 'derived');
  const out = path.join(der, 'yamuna.geojsonseq'), keyFile = path.join(der, 'yamuna.key');
  const st = fs.statSync(pbf);
  const key = `frame.osm.pbf ${st.size} water=river,waterway=riverbank`;
  if (!fs.existsSync(out) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key) {
    fs.mkdirSync(der, { recursive: true });
    const tmp = path.join(der, 'yamuna.osm.pbf');
    execFileSync('osmium', ['tags-filter', pbf, 'wr/water=river', 'wr/waterway=riverbank', '--overwrite', '-o', tmp], { stdio: ['ignore', 'pipe', 'inherit'] });
    execFileSync('osmium', ['export', tmp, '--geometry-types=polygon', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', out], { stdio: ['ignore', 'pipe', 'inherit'] });
    fs.writeFileSync(keyFile, key);
  }
  const polys: number[][][][] = [];
  for (const line of fs.readFileSync(out, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const g = (JSON.parse(line) as { geometry: { type: string; coordinates: unknown } }).geometry;
    if (g.type === 'Polygon') polys.push(g.coordinates as number[][][]);
    else if (g.type === 'MultiPolygon') polys.push(...(g.coordinates as number[][][][]));
  }
  return polys;
}

/** A ring in lon, lat to game world metres through the warp, its edges cut to 25 m real first (the warp bends them). */
function warpRing(ring: number[][], g: (p: readonly [number, number]) => [number, number], ox: number, oz: number): PathD {
  const real = ring.map((c) => { const w = geoToWorld(c[1] as number, c[0] as number); return [w.x / 1000, -w.z / 1000] as [number, number]; });
  const out: PathD = [];
  for (let k = 0; k + 1 < real.length; k++) {
    const a = real[k] as [number, number], b = real[k + 1] as [number, number];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.025));
    for (let s = 0; s < n; s++) {
      const q = g([a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]);
      out.push({ x: q[0] * 1000 + ox, y: -q[1] * 1000 + oz });
    }
  }
  return out;
}

const tilePath = (t: CityTile): string => path.join(WORLD, t.file);
const square = (x: number, z: number): PathD => [{ x: x * TILE, y: z * TILE }, { x: (x + 1) * TILE, y: z * TILE }, { x: (x + 1) * TILE, y: (z + 1) * TILE }, { x: x * TILE, y: (z + 1) * TILE }];

function trisOf(c: TileContent, mats: ReadonlySet<string>, fn: (t: Tri3, mat: string) => void): void {
  const [ox, oy, oz] = c.origin;
  for (const m of c.meshes) {
    if (!mats.has(m.material)) continue;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const t: Tri3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let q = 0; q < 3; q++) { const i = (m.idx[k + q] as number) * 3; t[q * 3] = (P[i] as number) + ox; t[q * 3 + 1] = (P[i + 1] as number) + oy; t[q * 3 + 2] = (P[i + 2] as number) + oz; }
      fn(t, m.material);
    }
  }
}

export interface YamunaRun {
  sheet: SheetMesh;
  checks: Record<string, unknown>;
  ms: number;
}

export function runYamuna(dry = false, log: (s: string) => void = console.log): YamunaRun {
  const t0 = Date.now();
  const idx = readJson<CityIndex>(path.join(WORLD, 'tiles_city', 'index.json'));
  const [ox, oz] = idx.offset;
  const warp = loadWarp(readJson<WarpFile>(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'warp.json')));
  const g = extendedRealToGame((p) => warp.realToGame(p), extendedGameToReal(warp));
  // the channel: every river area through the warp, cut to the map's squares
  const rings: PathsD = [];
  for (const poly of riverAreas()) for (const ring of poly) { const p = warpRing(ring, g, ox, oz); if (p.length >= 3) rings.push(p); }
  const channelAll = unionD(rings, [], FillRule.EvenOdd, SHEET.dp);
  const cbox = boxOf(channelAll);
  const tiles = idx.tiles.filter((t) => (t.x + 1) * TILE > cbox[0] && t.x * TILE < cbox[2] && (t.z + 1) * TILE > cbox[1] && t.z * TILE < cbox[3]);
  const map = unionD(idx.tiles.map((t) => square(t.x, t.z)), [], FillRule.NonZero, SHEET.dp);
  const channel = intersectD(channelAll, map, FillRule.NonZero, SHEET.dp);
  log(`[yamuna] ${rings.length} river rings through the warp, ${Math.round(channelAll.reduce((s, p) => s + areaOf(p), 0) / 1e4) / 100} km2; on the map ${Math.round(channel.reduce((s, p) => s + areaOf(p), 0) / 1e4) / 100} km2 in ${tiles.length} tiles of its box`);
  // the pilot's ground: whole pilot squares, the pilot tile's floor in a rim square
  const pilotPaths: PathsD = [];
  const pilotWater: Tri3[] = [];
  const S = CLIP_SCALE;
  const onChannel = (t: CityTile): boolean => intersectD(channel, [square(t.x, t.z)], FillRule.NonZero, SHEET.dp).length > 0;
  const near = tiles.filter(onChannel);
  for (const t of near) {
    if (t.set !== 'pilot' && t.set !== 'rim') continue;
    const pc = decodeContent(new Uint8Array(fs.readFileSync(path.join(WORLD, 'tiles', `${t.id}.ktl`))));
    trisOf(pc, new Set(['water']), (tri) => pilotWater.push(tri));
    if (t.set === 'pilot') { pilotPaths.push(square(t.x, t.z)); continue; }
    for (const p of groundUnion(floorTriangles(pc))) pilotPaths.push(p.map((q) => ({ x: q.x / S, y: q.y / S })));
  }
  const pilotGround = unionD(pilotPaths, [], FillRule.NonZero, SHEET.dp);
  let region = differenceD(channel, pilotGround, FillRule.NonZero, SHEET.dp);
  // the ground and roads under it (the composite's own tiles: frame, rim with the frame clipped, framerim)
  const r50 = rasterOver(cbox, SHEET.cellM);
  const r5: Raster = { x0: r50.x0, z0: r50.z0, g: SHEET.sampleM, nx: r50.nx * (SHEET.cellM / SHEET.sampleM), nz: r50.nz * (SHEET.cellM / SHEET.sampleM) };
  const mask = scanFill(region, r5);
  const high = new Float32Array(r50.nx * r50.nz).fill(-Infinity);
  const low5 = new Float32Array(r5.nx * r5.nz).fill(Infinity);
  const cellOf5 = (k: number): number => { const i = k % r5.nx, j = Math.floor(k / r5.nx); return Math.floor(j / 10) * r50.nx + Math.floor(i / 10); };
  const roads = new TriIndex(25);
  let terrainTris = 0;
  for (const t of near) {
    if (t.set === 'pilot') continue;
    const c = decodeContent(new Uint8Array(fs.readFileSync(tilePath(t))));
    trisOf(c, TERRAIN_MATS, (tri) => {
      terrainTris++;
      rasterTri(r5, tri, (k, y) => {
        if (y < (low5[k] as number)) low5[k] = y;
        if (mask[k]) { const c5 = cellOf5(k); if (y > (high[c5] as number)) high[c5] = y; }
      });
      for (let q = 0; q < 3; q++) {
        const x = tri[q * 3] as number, y = tri[q * 3 + 1] as number, z = tri[q * 3 + 2] as number;
        const i = Math.floor((x - r5.x0) / r5.g), j = Math.floor((z - r5.z0) / r5.g);
        if (i < 0 || j < 0 || i >= r5.nx || j >= r5.nz || !mask[j * r5.nx + i]) continue;
        const c5 = cellOf5(j * r5.nx + i);
        if (y > (high[c5] as number)) high[c5] = y;
      }
    });
    trisOf(c, ROAD_MATS, (tri) => roads.add(tri));
  }
  // the pilot's water is its own level: the frame's ground next to it does not lift the sheet over it at the join
  const level = levels(high, r50, SHEET.spreadCells, SHEET.liftM);
  const levelAt = (x: number, z: number): number => {
    const i = Math.floor((x - r50.x0) / r50.g), j = Math.floor((z - r50.z0) / r50.g);
    return i < 0 || j < 0 || i >= r50.nx || j >= r50.nz ? NaN : (level[j * r50.nx + i] as number);
  };
  // the roads, kerbs and walks at or under the water: cut out
  const cuts: PathsD = [];
  for (const rt of roads.tris) {
    const cx = (rt[0] + rt[3] + rt[6]) / 3, cz = (rt[2] + rt[5] + rt[8]) / 3;
    let L = -Infinity;
    for (const [dx, dz] of [[0, 0], [rt[0] - cx, rt[2] - cz], [rt[3] - cx, rt[5] - cz], [rt[6] - cx, rt[8] - cz]] as [number, number][]) {
      const l = levelAt(cx + dx, cz + dz);
      if (Number.isFinite(l)) L = Math.max(L, l);
    }
    if (!Number.isFinite(L)) continue;
    if (Math.min(rt[1], rt[4], rt[7]) < L + SHEET.roadClearM) cuts.push([{ x: rt[0], y: rt[2] }, { x: rt[3], y: rt[5] }, { x: rt[6], y: rt[8] }]);
  }
  const before = region.reduce((s, p) => s + areaOf(p), 0);
  region = cutOut(region, cuts.map((p) => (areaOf(p) < 0 ? p.reverse() : p)), SHEET.roadPadM);
  const after = region.reduce((s, p) => s + areaOf(p), 0);
  log(`[yamuna] off the pilot ground ${Math.round(before)} m2; ${cuts.length} road, kerb and walk faces at or under the water cut out (${Math.round(before - after)} m2); ${terrainTris} ground faces under the channel`);
  const sheet = sheetMesh(region, r50, level);
  log(`[yamuna] sheet: ${sheet.idx.length / 3} triangles, ${sheet.pos.length / 3} vertices, ${sheet.cells} cells of ${SHEET.cellM} m, ${Math.round(sheet.areaM2)} m2`);

  // ---- checks
  // (3) water faces over a road or deck face: overlap in plan with a face lower than the water plus 1 m
  const over = waterOverRoads(sheet, roads, 1.0);
  log(`[check] water faces over a road or bridge deck face: ${over.faces}${over.at.length ? ` at ${over.at.map((p) => p.join(',')).join('; ')}` : ''}`);
  // the sheet under the ground: every ground sample in the region under the water by at least the lift less 1 cm
  let under = 0, samples = 0, worstUnder = 0;
  const P = sheet.pos;
  const yAt = new Float32Array(r5.nx * r5.nz).fill(NaN);
  for (let k = 0; k < sheet.idx.length; k += 3) {
    const a = (sheet.idx[k] as number) * 3, b = (sheet.idx[k + 1] as number) * 3, c = (sheet.idx[k + 2] as number) * 3;
    rasterTri(r5, [P[a] as number, P[a + 1] as number, P[a + 2] as number, P[b] as number, P[b + 1] as number, P[b + 2] as number, P[c] as number, P[c + 1] as number, P[c + 2] as number], (kk, y) => { yAt[kk] = y; });
  }
  for (let k = 0; k < yAt.length; k++) {
    const y = yAt[k] as number, gy = low5[k] as number;
    if (!Number.isFinite(y) || !Number.isFinite(gy)) continue;
    samples++;
    if (gy > y - 0.01) { under++; worstUnder = Math.max(worstUnder, gy - y); }
  }
  log(`[check] ground over the water: ${under} of ${samples} samples at ${SHEET.sampleM} m (worst ${worstUnder.toFixed(2)} m)`);
  // the edge over the bank: the sheet's edge height less the lowest ground 2 m outside it
  const edgeRise: number[] = [];
  const pilotIdx = new TriIndex(25);
  for (const t of pilotWater) pilotIdx.add(t);
  const onPilotWater = (x: number, z: number, pad: number): number => {
    for (const k of pilotIdx.near(x - pad, z - pad, x + pad, z + pad)) {
      const t = pilotIdx.tris[k] as Tri3;
      for (const [dx, dz] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]] as [number, number][]) {
        if (inside([[{ x: t[0], y: t[2] }, { x: t[3], y: t[5] }, { x: t[6], y: t[8] }]], x + dx, z + dz)) return Math.max(t[1], t[4], t[7]);
      }
    }
    return NaN;
  };
  // the join to the pilot's water: points of the sheet's edge that lie on the pilot ground's outline
  const join = { samples: 0, onPilotWater: 0, steps: [] as number[], dryPilot: 0 };
  for (const p of region) {
    for (let k = 0; k < p.length; k++) {
      const a = p[k] as { x: number; y: number }, b = p[(k + 1) % p.length] as { x: number; y: number };
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(len / 2));
      // the outward normal of a counter-clockwise outer ring (x, z as x, y) points right of the travel
      const s = areaOf(p) > 0 ? 1 : -1;
      const nx = (s * (b.y - a.y)) / (len || 1), nz = (-s * (b.x - a.x)) / (len || 1);
      for (let q = 0; q < n; q++) {
        const x = a.x + ((b.x - a.x) * (q + 0.5)) / n, z = a.y + ((b.y - a.y) * (q + 0.5)) / n;
        const ox2 = x + nx * 0.5, oz2 = z + nz * 0.5;
        const wy = levelAt(x, z);
        if (inside(pilotGround, ox2, oz2)) {
          join.samples++;
          const py = onPilotWater(ox2, oz2, 0.3);
          if (Number.isFinite(py)) { join.onPilotWater++; if (Number.isFinite(wy)) join.steps.push(wy - py); } else join.dryPilot++;
          continue;
        }
        const i = Math.floor((x + nx * 2 - r5.x0) / r5.g), j = Math.floor((z + nz * 2 - r5.z0) / r5.g);
        const gy = i >= 0 && j >= 0 && i < r5.nx && j < r5.nz ? (low5[j * r5.nx + i] as number) : NaN;
        if (Number.isFinite(gy) && Number.isFinite(wy)) edgeRise.push(wy - gy);
      }
    }
  }
  const pct = (a: number[], q: number): number => { if (!a.length) return NaN; const s = [...a].sort((u, v) => u - v); return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number; };
  const absSteps = join.steps.map(Math.abs);
  log(`[check] join to the pilot's water: ${join.samples} edge samples (2 m) on the pilot outline, ${join.onPilotWater} on its water, ${join.dryPilot} on pilot ground with no water; level step median ${pct(absSteps, 0.5)?.toFixed(2)} m, p95 ${pct(absSteps, 0.95)?.toFixed(2)} m, max ${pct(absSteps, 1)?.toFixed(2)} m`);
  log(`[check] the sheet's edge over the bank 2 m out: median ${pct(edgeRise, 0.5).toFixed(2)} m, p90 ${pct(edgeRise, 0.9).toFixed(2)} m, max ${pct(edgeRise, 1).toFixed(2)} m (${edgeRise.length} samples)`);
  // the gap at the pilot outline: pilot water edges that end on the outline with no sheet beyond (frame side)
  let gapRun = 0, gapMax = 0, outlineSamples = 0;
  const pilotEdges = new Map<string, [number, number, number, number]>();
  for (const t of pilotWater) {
    for (let q = 0; q < 3; q++) {
      const ax = t[q * 3] as number, az = t[q * 3 + 2] as number, bx = t[((q + 1) % 3) * 3] as number, bz = t[((q + 1) % 3) * 3 + 2] as number;
      const k1 = `${Math.round(ax * 100)}_${Math.round(az * 100)}`, k2 = `${Math.round(bx * 100)}_${Math.round(bz * 100)}`;
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (pilotEdges.has(key)) pilotEdges.delete(key);
      else pilotEdges.set(key, [ax, az, bx, bz]);
    }
  }
  for (const [ax, az, bx, bz] of pilotEdges.values()) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len));
    for (let q = 0; q < n; q++) {
      const x = ax + ((bx - ax) * (q + 0.5)) / n, z = az + ((bz - az) * (q + 0.5)) / n;
      // both sides 0.5 m off the edge: the outer side off the pilot ground and in the channel is the frame's side
      const nx = -(bz - az) / (len || 1), nz = (bx - ax) / (len || 1);
      for (const s of [1, -1]) {
        const px = x + s * nx * 0.5, pz = z + s * nz * 0.5;
        if (inside(pilotGround, px, pz) || !inside(channel, px, pz)) continue;
        outlineSamples++;
        if (inside(region, px, pz)) { gapRun = 0; continue; }
        gapRun += 1;
        gapMax = Math.max(gapMax, gapRun);
      }
    }
  }
  log(`[check] pilot water edges at the outline: ${outlineSamples} samples (1 m) facing the frame's channel; longest run with no sheet beyond ${gapMax} m`);
  // the map's edge: where the channel leaves the map, the sheet reaches the edge (the band's water goes on past it)
  let edgeIn = 0, edgeCovered = 0;
  for (const p of map) {
    for (let k = 0; k < p.length; k++) {
      const a = p[k] as { x: number; y: number }, b = p[(k + 1) % p.length] as { x: number; y: number };
      const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(len / 2));
      const s = areaOf(p) > 0 ? 1 : -1;
      const nx = (s * (b.y - a.y)) / (len || 1), nz = (-s * (b.x - a.x)) / (len || 1);
      for (let q = 0; q < n; q++) {
        const x = a.x + ((b.x - a.x) * (q + 0.5)) / n - nx * 0.5, z = a.y + ((b.y - a.y) * (q + 0.5)) / n - nz * 0.5;
        if (!inside(channel, x, z) || inside(pilotGround, x, z)) continue;
        edgeIn++;
        if (inside(region, x, z)) edgeCovered++;
      }
    }
  }
  log(`[check] the map's edge across the channel: ${edgeIn * 2} m, the sheet reaches it on ${edgeCovered * 2} m (gap ${(edgeIn - edgeCovered) * 2} m: roads cut at the edge)`);
  const checks = {
    mapEdge: { channelM: edgeIn * 2, sheetM: edgeCovered * 2 },
    waterOverRoad: over, groundOverWater: { samples, under, worstM: r2(worstUnder) },
    join: { samples: join.samples, onPilotWater: join.onPilotWater, dryPilot: join.dryPilot, stepMedianM: r2(pct(absSteps, 0.5)), stepP95M: r2(pct(absSteps, 0.95)), stepMaxM: r2(pct(absSteps, 1)) },
    outlineGap: { samples: outlineSamples, longestRunM: gapMax },
    edgeOverBank: { medianM: r2(pct(edgeRise, 0.5)), p90M: r2(pct(edgeRise, 0.9)), maxM: r2(pct(edgeRise, 1)), samples: edgeRise.length },
    cutFaces: cuts.length, areaM2: Math.round(sheet.areaM2),
  };
  if (!dry) {
    // vertices relative to the sheet's own origin (the box's north-west corner at its lowest water), 1 cm
    let mx = Infinity, my = Infinity, mz = Infinity;
    for (let k = 0; k < P.length; k += 3) { mx = Math.min(mx, P[k] as number); my = Math.min(my, P[k + 1] as number); mz = Math.min(mz, P[k + 2] as number); }
    const origin = [Math.floor(mx), Math.floor(my), Math.floor(mz)];
    const pos = P.map((v, k) => r2(v - (origin[k % 3] as number)));
    // the wet mask (5 m cells of the final sheet, runs per row [j, i0, i1]): the frame planting stands no tree in it
    const wet = scanFill(region, r5);
    const runs: number[] = [];
    for (let j = 0; j < r5.nz; j++) {
      let i = 0;
      while (i < r5.nx) {
        if (!wet[j * r5.nx + i]) { i++; continue; }
        const i0 = i;
        while (i < r5.nx && wet[j * r5.nx + i]) i++;
        runs.push(j, i0, i - 1);
      }
    }
    const doc = {
      _doc: 'The Yamuna outside the pilot (P2-555, tools/bake/sources/yamuna.ts, npm run yamuna): one water sheet over the river channel where the frame\'s ground is drawn (OSM water=river and waterway=riverbank of data/frame/osm/frame.osm.pbf through the warp, less the pilot ground and the roads at or under the water), cells of 50 m each flat at the highest ground of its neighbourhood plus a lift. game/world/systems/river_sheet.gd draws it with the pilot\'s water material when the composite city is of the two bakes named in key. pos: x, y, z per vertex in metres from origin; idx: three per triangle, clockwise from above; wet: the sheet as 5 m cells (runs [row, first, last] from x0, z0), where the frame planting stands no tree or shrub. The ground colliders stay as they are.',
      version: 1, key: { pilot: idx.pilot.bakeHash, frame: idx.frame.bakeHash }, sheet: SHEET, origin, pos, idx: sheet.idx, wet: { x0: r5.x0, z0: r5.z0, g: r5.g, nx: r5.nx, nz: r5.nz, runs }, checks,
    };
    fs.writeFileSync(OUT, JSON.stringify(doc));
    log(`[yamuna] wrote ${path.relative(ROOT, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
  }
  return { sheet, checks, ms: Date.now() - t0 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const run = runYamuna(process.argv.includes('--dry'));
  console.log(`[yamuna] done in ${(run.ms / 1000).toFixed(1)} s`);
}
