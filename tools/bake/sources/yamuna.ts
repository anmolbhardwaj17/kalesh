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
  JoinPoints, ROAD_MATS, SHEET, TERRAIN_MATS, TriIndex, areaOf, bankSkirt, boxOf, carveTarget, cutOut, heightsAt, inside, insideDistance, joinLevel, levels,
  rasterOver, rasterTri, scanFill, sheetMesh, sheetTris, waterOverRoads,
} from '../frame/yamuna.ts';
import type { Raster, SheetMesh, Tri3 } from '../frame/yamuna.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORLD = path.join(ROOT, 'game', 'world');
const OUT = path.join(ROOT, 'game', 'data', 'river_sheet.json');
const TILE = 250;
const readJson = <T>(f: string): T => JSON.parse(fs.readFileSync(f, 'utf8')) as T;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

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
  // (P2-1038) every ground face near the channel, pilot ones too, for the bank skirt's floor
  const pilotFloor: Tri3[] = [];
  const S = CLIP_SCALE;
  const onChannel = (t: CityTile): boolean => intersectD(channel, [square(t.x, t.z)], FillRule.NonZero, SHEET.dp).length > 0;
  const near = tiles.filter(onChannel);
  for (const t of near) {
    if (t.set !== 'pilot' && t.set !== 'rim') continue;
    const pc = decodeContent(new Uint8Array(fs.readFileSync(path.join(WORLD, 'tiles', `${t.id}.ktl`))));
    trisOf(pc, new Set(['water']), (tri) => pilotWater.push(tri));
    if (t.set === 'pilot') { trisOf(pc, TERRAIN_MATS, (tri) => pilotFloor.push(tri)); pilotPaths.push(square(t.x, t.z)); continue; }
    for (const p of groundUnion(floorTriangles(pc))) pilotPaths.push(p.map((q) => ({ x: q.x / S, y: q.y / S })));
  }
  const pilotGround = unionD(pilotPaths, [], FillRule.NonZero, SHEET.dp);
  let region = differenceD(channel, pilotGround, FillRule.NonZero, SHEET.dp);
  // the ground and roads under it (the composite's own tiles: frame, rim with the frame clipped, framerim)
  const r50 = rasterOver(cbox, SHEET.cellM);
  const r5: Raster = { x0: r50.x0, z0: r50.z0, g: SHEET.sampleM, nx: r50.nx * (SHEET.cellM / SHEET.sampleM), nz: r50.nz * (SHEET.cellM / SHEET.sampleM) };
  const mask = scanFill(region, r5);
  const high = new Float32Array(r50.nx * r50.nz).fill(-Infinity);
  const cellOf5 = (k: number): number => { const i = k % r5.nx, j = Math.floor(k / r5.nx); return Math.floor(j / 10) * r50.nx + Math.floor(i / 10); };
  const roads = new TriIndex(25);
  let terrainTris = 0;
  const contents = new Map<string, { t: CityTile; c: TileContent }>();
  for (const t of near) {
    if (t.set === 'pilot') continue;
    const c = decodeContent(new Uint8Array(fs.readFileSync(tilePath(t))));
    contents.set(t.id, { t, c });
    trisOf(c, TERRAIN_MATS, (tri) => {
      terrainTris++;
      rasterTri(r5, tri, (k, y) => {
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
  // (P2-1038) the pilot's water at the outline: its edges facing the frame's channel, every 2 m, with the point 0.5 m
  // on into the frame side where the sheet's level is read for the step check
  const pilotEdges = new Map<string, [number, number, number, number, number, number]>();
  for (const t of pilotWater) {
    for (let q = 0; q < 3; q++) {
      const ax = t[q * 3] as number, ay = t[q * 3 + 1] as number, az = t[q * 3 + 2] as number;
      const bx = t[((q + 1) % 3) * 3] as number, by = t[((q + 1) % 3) * 3 + 1] as number, bz = t[((q + 1) % 3) * 3 + 2] as number;
      const k1 = `${Math.round(ax * 100)}_${Math.round(az * 100)}`, k2 = `${Math.round(bx * 100)}_${Math.round(bz * 100)}`;
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (pilotEdges.has(key)) pilotEdges.delete(key);
      else pilotEdges.set(key, [ax, ay, az, bx, by, bz]);
    }
  }
  const joins = new JoinPoints(100);
  const joinProbe: number[] = [];
  for (const [ax, ay, az, bx, by, bz] of pilotEdges.values()) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / 2));
    const nx = -(bz - az) / (len || 1), nz = (bx - ax) / (len || 1);
    for (let q = 0; q < n; q++) {
      const f = (q + 0.5) / n;
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f, y = ay + (by - ay) * f;
      for (const sg of [1, -1]) {
        const px = x + sg * nx * 0.5, pz = z + sg * nz * 0.5;
        if (inside(pilotGround, px, pz) || !inside(channel, px, pz)) continue;
        joins.add(x, z, y);
        joinProbe.push(px, pz, y);
      }
    }
  }
  const adjust = (x: number, z: number, y: number): number => {
    const [d, py] = joins.nearest(x, z, SHEET.joinRampM);
    return joinLevel(y, d, py);
  };
  log(`[yamuna] ${joins.size} points of the pilot's water at the outline (2 m) facing the frame's channel; the sheet blends to them within ${SHEET.joinRampM} m`);
  // the roads, kerbs and walks at or under the water: cut out
  const cuts: PathsD = [];
  for (const rt of roads.tris) {
    const cx = (rt[0] + rt[3] + rt[6]) / 3, cz = (rt[2] + rt[5] + rt[8]) / 3;
    let L = -Infinity;
    for (const [dx, dz] of [[0, 0], [rt[0] - cx, rt[2] - cz], [rt[3] - cx, rt[5] - cz], [rt[6] - cx, rt[8] - cz]] as [number, number][]) {
      const l = levelAt(cx + dx, cz + dz);
      if (Number.isFinite(l)) L = Math.max(L, adjust(cx + dx, cz + dz, l));
    }
    if (!Number.isFinite(L)) continue;
    if (Math.min(rt[1], rt[4], rt[7]) < L + SHEET.roadClearM) cuts.push([{ x: rt[0], y: rt[2] }, { x: rt[3], y: rt[5] }, { x: rt[6], y: rt[8] }]);
  }
  const before = region.reduce((s, p) => s + areaOf(p), 0);
  region = cutOut(region, cuts.map((p) => (areaOf(p) < 0 ? p.reverse() : p)), SHEET.roadPadM);
  const after = region.reduce((s, p) => s + areaOf(p), 0);
  log(`[yamuna] off the pilot ground ${Math.round(before)} m2; ${cuts.length} road, kerb and walk faces at or under the water cut out (${Math.round(before - after)} m2); ${terrainTris} ground faces under the channel`);
  const sheet = sheetMesh(region, r50, level, SHEET.dp, SHEET.minPieceM2, adjust);
  log(`[yamuna] sheet: ${sheet.idx.length / 3} triangles, ${sheet.pos.length / 3} vertices, ${sheet.cells} cells of ${SHEET.cellM} m, ${Math.round(sheet.areaM2)} m2`);
  const sheetIx = new TriIndex(25);
  for (const t of sheetTris(sheet)) sheetIx.add(t);
  const sheetAt = (x: number, z: number): number => heightsAt(sheetIx, x, z)[0];

  // ---- (P2-1038) the carve: the frame's ground under the blended sheet goes under the water (its tiles stay as
  // baked; the game lowers these vertices of the drawn ground and the colliders as it reads the tile, river_sheet.gd)
  const wet = scanFill(region, r5);
  const dIn = insideDistance(wet, r5);
  const carve: Record<string, number[]> = {};
  let carved = 0, carvedMaxM = 0;
  const vkey = (x: number, y: number, z: number): string => `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
  const newY = new Map<string, Map<string, number>>();
  for (const { t, c } of contents.values()) {
    const [ox2, oy2, oz2] = c.origin;
    const own = new Map<string, number>();
    for (const m of c.meshes) {
      if (!TERRAIN_MATS.has(m.material)) continue;
      for (let v = 0; v < m.pos.length; v += 3) {
        const lx = m.pos[v] as number, ly = m.pos[v + 1] as number, lz = m.pos[v + 2] as number;
        const x = lx + ox2, y = ly + oy2, z = lz + oz2;
        if (joins.nearest(x, z, SHEET.joinRampM)[0] >= SHEET.joinRampM) continue;
        let hs = sheetAt(x, z);
        if (!Number.isFinite(hs)) {
          // a vertex on the sheet's edge (the pilot outline, a cut): the sheet within 0.6 m of it
          for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]] as [number, number][]) { const h = sheetAt(x + dx, z + dz); if (Number.isFinite(h) && !(h >= hs)) hs = h; }
        }
        if (!Number.isFinite(hs)) continue;
        const i = Math.floor((x - r5.x0) / r5.g), j = Math.floor((z - r5.z0) / r5.g);
        const din = i >= 0 && j >= 0 && i < r5.nx && j < r5.nz ? (dIn[j * r5.nx + i] as number) : 0;
        const target = carveTarget(hs, din);
        if (y <= target) continue;
        const k = vkey(lx, ly, lz);
        if (own.has(k)) continue;
        own.set(k, target - oy2);
        carvedMaxM = Math.max(carvedMaxM, y - target);
      }
    }
    if (own.size === 0) continue;
    // the rim's skirt wall shares its top with the frame ground's edge: those vertices follow the ground
    const list: number[] = [];
    for (const [k, ny] of own) { const [a, b, d] = k.split(',').map(Number) as [number, number, number]; list.push(a, b, d, Math.round(ny * 100)); }
    carve[t.id] = list;
    newY.set(t.id, own);
    carved += own.size;
  }
  log(`[carve] ${carved} ground vertices in ${Object.keys(carve).length} tiles lowered under the blended sheet (up to ${carvedMaxM.toFixed(2)} m)`);
  // the ground as the game draws it after the carve (and the pilot's), for the skirt's floor and the checks
  const floorIx = new TriIndex(25);
  // the pilot's ground and its water (a bank strip that reaches it ends under it)
  for (const t of pilotFloor) floorIx.add(t);
  for (const t of pilotWater) floorIx.add(t);
  for (const { t, c } of contents.values()) {
    const own = newY.get(t.id);
    const [, oy2] = c.origin;
    trisOf(c, TERRAIN_MATS, (tri) => {
      if (own) for (let q = 0; q < 3; q++) {
        const ny = own.get(vkey((tri[q * 3] as number) - c.origin[0], (tri[q * 3 + 1] as number) - oy2, (tri[q * 3 + 2] as number) - c.origin[2]));
        if (ny !== undefined) tri[q * 3 + 1] = ny + oy2;
      }
      floorIx.add(tri);
    });
  }
  const groundAt = (x: number, z: number): [number, number] => heightsAt(floorIx, x, z);
  const roadAt = (x: number, z: number): boolean => Number.isFinite(heightsAt(roads, x, z)[0]);
  const floorAt = (x: number, z: number): number => {
    const g0 = groundAt(x, z)[0], r0 = heightsAt(roads, x, z)[0];
    return Number.isFinite(g0) && Number.isFinite(r0) ? Math.min(g0, r0) : Number.isFinite(g0) ? g0 : r0;
  };
  const pilotIdx = new TriIndex(25);
  for (const t of pilotWater) pilotIdx.add(t);
  const onPilotWaterAt = (x: number, z: number): number => heightsAt(pilotIdx, x, z)[1];
  const tileSet = new Set(idx.tiles.map((t) => `${t.x}_${t.z}`));
  const onMap = (x: number, z: number): boolean => tileSet.has(`${Math.floor(x / TILE)}_${Math.floor(z / TILE)}`);
  const skirt = bankSkirt(sheet, (mx, mz, nx, nz) => {
    const px = mx + nx * 0.5, pz = mz + nz * 0.5;
    // the map's edge: the band's water goes on past it, no bank
    if (!onMap(px, pz) || !onMap(mx + nx * (SHEET.bankM + 0.5), mz + nz * (SHEET.bankM + 0.5))) return true;
    return Number.isFinite(onPilotWaterAt(px, pz));
  }, floorAt, roadAt);
  log(`[skirt] sheet edges: ${skirt.edges.skipped} at the pilot's water or the map's edge, ${skirt.edges.water} continued flat as water, ${skirt.edges.bank} as a bank (${skirt.bank.idx.length / 3} triangles)`);

  // ---- checks
  // (3) water faces over a road or deck face: overlap in plan with a face lower than the water plus 1 m
  const over = waterOverRoads(sheet, roads, 1.0);
  log(`[check] water faces over a road or bridge deck face: ${over.faces}${over.at.length ? ` at ${over.at.map((p) => p.join(',')).join('; ')}` : ''}`);
  // the ground (carved, as drawn) over the water at the 5 m cell centres of the sheet: inside (10 m and more from its
  // edge) none; nearer the edge it is the bank coming out of the water
  let under = 0, samples = 0, worstUnder = 0, edgeOver = 0;
  for (let k = 0; k < wet.length; k++) {
    if (!wet[k]) continue;
    const x = r5.x0 + ((k % r5.nx) + 0.5) * r5.g, z = r5.z0 + (Math.floor(k / r5.nx) + 0.5) * r5.g;
    const y = sheetAt(x, z), gy = groundAt(x, z)[1];
    if (!Number.isFinite(y) || !Number.isFinite(gy)) continue;
    if ((dIn[k] as number) < 10) { if (gy > y - 0.01) edgeOver++; continue; }
    samples++;
    if (gy > y - 0.01) { under++; worstUnder = Math.max(worstUnder, gy - y); }
  }
  log(`[check] ground over the water: ${under} of ${samples} samples at ${SHEET.sampleM} m 10 m and more inside the edge (worst ${worstUnder.toFixed(2)} m); ${edgeOver} cells nearer the edge where the bank comes out of the water`);
  const pct = (a: number[], q: number): number => { if (!a.length) return NaN; const s = [...a].sort((u, v) => u - v); return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number; };
  // the join to the pilot's water: the sheet 0.5 m into the frame side of every outline point against that water
  const join = { samples: 0, noSheet: 0, steps: [] as number[] };
  for (let k = 0; k < joinProbe.length; k += 3) {
    join.samples++;
    const wy = sheetAt(joinProbe[k] as number, joinProbe[k + 1] as number);
    if (Number.isFinite(wy)) join.steps.push(wy - (joinProbe[k + 2] as number)); else join.noSheet++;
  }
  const absSteps = join.steps.map(Math.abs);
  log(`[check] join to the pilot's water: ${join.samples} outline points (2 m), ${join.noSheet} with no sheet 0.5 m on (a road cut); level step median ${pct(absSteps, 0.5)?.toFixed(3)} m, p95 ${pct(absSteps, 0.95)?.toFixed(3)} m, max ${pct(absSteps, 1)?.toFixed(3)} m`);
  // the skirt meets the bank: along every strip from the sheet's edge out, the skirt's surface less the floor under it
  // (a lip where it stands over, a gap where no floor is found)
  const hang: number[] = [];
  let noFloor = 0;
  const st = skirt.strips;
  for (let k = 0; k < st.length; k += 6) {
    for (const f of [0.25, 0.5, 0.75, 1]) {
      const x = (st[k] as number) + ((st[k + 3] as number) - (st[k] as number)) * f, z = (st[k + 2] as number) + ((st[k + 5] as number) - (st[k + 2] as number)) * f;
      const y = (st[k + 1] as number) + ((st[k + 4] as number) - (st[k + 1] as number)) * f;
      const fl = floorAt(x, z);
      if (!Number.isFinite(fl)) { noFloor++; continue; }
      hang.push(y - fl);
    }
  }
  // its outer edge: under the floor there (no lip over 0.1 m standing out, no gap with nothing under it)
  let outerLips = 0, outerNoFloor = 0;
  for (let k = 0; k < skirt.outer.length; k += 4) {
    const y = skirt.outer[k + 2] as number, f = skirt.outer[k + 3] as number;
    if (!Number.isFinite(f)) { outerNoFloor++; if (process.env.YAMUNA_DEBUG) log(`  no floor at ${Math.round(skirt.outer[k] as number)}, ${Math.round(skirt.outer[k + 1] as number)}`); }
    else if (y - f > 0.1) outerLips++;
  }
  log(`[check] the skirt's outer edge (${skirt.outer.length / 4} vertices, ${SHEET.bankM} m out): ${outerLips} over the floor by more than 0.1 m, ${outerNoFloor} with no ground, road or water under it; the bank's height over the ground along its strips p50 ${pct(hang, 0.5).toFixed(2)} m, p99 ${pct(hang, 0.99).toFixed(2)} m, max ${pct(hang, 1).toFixed(2)} m (${noFloor} strip points with no floor)`);
  // the gap at the pilot outline: pilot water edges that end on the outline with no sheet beyond (frame side)
  let gapRun = 0, gapMax = 0, outlineSamples = 0;
  for (const [ax, , az, bx, , bz] of pilotEdges.values()) {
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
    waterOverRoad: over, groundOverWater: { samples, under, worstM: r2(worstUnder), edgeCells: edgeOver },
    join: { samples: join.samples, noSheet: join.noSheet, stepMedianM: r3(pct(absSteps, 0.5)), stepP95M: r3(pct(absSteps, 0.95)), stepMaxM: r3(pct(absSteps, 1)) },
    outlineGap: { samples: outlineSamples, longestRunM: gapMax },
    skirt: { ...skirt.edges, bankTriangles: skirt.bank.idx.length / 3, bankOverGroundP50M: r2(pct(hang, 0.5)), bankOverGroundP99M: r2(pct(hang, 0.99)), bankOverGroundMaxM: r2(pct(hang, 1)), outerVertices: skirt.outer.length / 4, outerLips, outerNoFloor },
    carve: { vertices: carved, tiles: Object.keys(carve).length, maxM: r2(carvedMaxM) },
    cutFaces: cuts.length, areaM2: Math.round(sheet.areaM2),
  };
  if (!dry) {
    const P = sheet.pos;
    // vertices relative to the sheet's own origin (the box's north-west corner at its lowest water), 1 cm
    let mx = Infinity, my = Infinity, mz = Infinity;
    for (let k = 0; k < P.length; k += 3) { mx = Math.min(mx, P[k] as number); my = Math.min(my, P[k + 1] as number); mz = Math.min(mz, P[k + 2] as number); }
    const origin = [Math.floor(mx), Math.floor(my), Math.floor(mz)];
    const pos = P.map((v, k) => r2(v - (origin[k % 3] as number)));
    const bankPos = skirt.bank.pos.map((v, k) => r2(v - (origin[k % 3] as number)));
    // the wet mask (5 m cells of the final sheet, runs per row [j, i0, i1]): the frame planting stands no tree in it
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
      _doc: 'The Yamuna outside the pilot (P2-555, tools/bake/sources/yamuna.ts, npm run yamuna): one water sheet over the river channel where the frame\'s ground is drawn (OSM water=river and waterway=riverbank of data/frame/osm/frame.osm.pbf through the warp, less the pilot ground and the roads at or under the water), cells of 50 m each flat at the highest ground of its neighbourhood plus a lift. game/world/systems/river_sheet.gd draws it with the pilot\'s water material when the composite city is of the two bakes named in key. pos: x, y, z per vertex in metres from origin; idx: three per triangle, clockwise from above; wet: the sheet as 5 m cells (runs [row, first, last] from x0, z0), where the frame planting stands no tree or shrub. P2-1038: within joinRampM of the pilot\'s water at the outline the levels blend to that water (one level at the join); bank: the earth skirt from the sheet\'s edge down to the ground or road bankM out (pos, idx as above), where the edge would stand over them; carve: per tile id the frame ground vertices under the blended sheet that the game lowers as it reads the tile (drawn ground, the rim skirt wall tops that share them, and the colliders), four integers each: x, y, z in cm from the tile origin as baked, then the new y in cm.',
      version: 2, key: { pilot: idx.pilot.bakeHash, frame: idx.frame.bakeHash }, sheet: SHEET, origin, pos, idx: sheet.idx, bank: { pos: bankPos, idx: skirt.bank.idx }, carve, wet: { x0: r5.x0, z0: r5.z0, g: r5.g, nx: r5.nx, nz: r5.nz, runs }, checks,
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
