// The edge layer of the grey world (P2-193): `node tools/bake/sources/frameedges.ts` after a whole frame bake, and the
// last step of `npm run bake -- frame`. Reads the final road map (closures, exits, closed arms, gates, backdrop
// pieces), the map edge, and the frame tile folder (its lanes and ground surfaces), builds the edge layer
// (tools/bake/frame/edges.ts) and writes it beside the tiles as edges.json (gitignored with them, tied to their bake
// hash), with the checks (tools/bake/frame/edgechecks.ts) in harness/reports/greytest/edge_reach.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { P2 } from '../geom.ts';
import { framePieceKeys, lanePieceIndex, splitAtStatusCuts } from '../frame/designreach.ts';
import type { DesignPiece } from '../frame/designreach.ts';
import { edgeCheck, openMouths, reachCheck } from '../frame/edgechecks.ts';
import { LaneGrid, worldLanes } from '../frame/edgelanes.ts';
import { EDGE_MATS, STRIP_MATS, buildEdgeLayer } from '../frame/edges.ts';
import { INSIDE_M, LineFaces, ROAD_MATS, STAND_MATS, STOP_OVER_M, WALL_STEP_M, edgeLeaks } from '../frame/edgewall.ts';
import type { EdgeLeakResult } from '../frame/edgewall.ts';
import { GapRaster } from '../frame/groundgaps.ts';
import { senseCheck } from '../frame/lanesense.ts';
import type { GapResult } from '../frame/groundgaps.ts';
import type { EdgeFile, EdgeLayer, EdgeNetwork } from '../frame/edges.ts';
import { decodeContent } from '../tile/codec.ts';
import { scanSeams, seamTile } from '../tile/seams.ts';
import type { SeamResult } from '../tile/seams.ts';
import type { TileContent } from '../tile/codec.ts';

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
/** Ground raster cell (m). */
const CELL = 4;
const TILE = 250;
// whole points per side, one past the tile's far edge (P2-241): 250 / 4 is 62.5, and a grid of 63.5 points a side
// wrote only every other row (a typed array drops a fractional index) and read nothing in the last 6 m of the east and
// south side of every tile, so 2,109 points of the edge layer found no ground there
const N = Math.ceil(TILE / CELL) + 1;
export const RASTER_N = N;
export const RASTER_CELL_M = CELL;
export const RASTER_TILE_M = TILE;
/** The materials a walker stands on beside the roads; `ground` first. */
const GROUND_LIKE = new Set(['lawn', 'walkway', 'footpath', 'chowk', 'forecourt', 'plot', 'pad', 'bed', 'planter']);

/** Heights of the faces of the given materials of one tile on a CELL grid (the highest, or with `low` the lowest, per point). */
function rasterFaces(t: TileContent, mats: ReadonlySet<string>, low = false): Float32Array {
  const dst = new Float32Array(N * N).fill(NaN);
  const [ox, oy, oz] = t.origin;
  const tx = t.tx * TILE;
  const tz = t.tz * TILE;
  for (const m of t.meshes) {
    if (!mats.has(m.material)) continue;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const i0 = (m.idx[k] as number) * 3;
      const i1 = (m.idx[k + 1] as number) * 3;
      const i2 = (m.idx[k + 2] as number) * 3;
      const x0 = (P[i0] as number) + ox - tx, y0 = (P[i0 + 1] as number) + oy, z0 = (P[i0 + 2] as number) + oz - tz;
      const x1 = (P[i1] as number) + ox - tx, y1 = (P[i1 + 1] as number) + oy, z1 = (P[i1 + 2] as number) + oz - tz;
      const x2 = (P[i2] as number) + ox - tx, y2 = (P[i2 + 1] as number) + oy, z2 = (P[i2 + 2] as number) + oz - tz;
      const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(den) < 1e-9) continue;
      const i0c = Math.max(0, Math.ceil(Math.min(x0, x1, x2) / CELL));
      const i1c = Math.min(N - 1, Math.floor(Math.max(x0, x1, x2) / CELL));
      const j0c = Math.max(0, Math.ceil(Math.min(z0, z1, z2) / CELL));
      const j1c = Math.min(N - 1, Math.floor(Math.max(z0, z1, z2) / CELL));
      for (let i = i0c; i <= i1c; i++) {
        for (let j = j0c; j <= j1c; j++) {
          const x = i * CELL;
          const z = j * CELL;
          const a = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
          const b = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
          const c = 1 - a - b;
          if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
          const y = a * y0 + b * y1 + c * y2;
          const cell = j * N + i;
          const old = dst[cell] as number;
          if (Number.isNaN(old) || (low ? y < old : y > old)) dst[cell] = y;
        }
      }
    }
  }
  return dst;
}

const GROUND = new Set(['ground']);
/** The faces a vehicle drives on (tile_mesh.gd GREY_ROAD_NAMES without the paint). */
const ROAD = new Set(['road', 'joint', 'gore', 'parking']);
const CEILING = new Set(['ceiling', 'underside']);
/** A road face this far under the ground at the same point has the ground over it (m). */
export const ROAD_UNDER_GROUND_M = 0.05;

/**
 * The roofs of the whole tile set on the world grid (P2-192): a ceiling or a deck underside belongs to one tile and
 * may hang over its edge (a tunnel roof quad across a tile line), so a road point at a tile edge is read against the
 * roofs of every tile. Key: the tile; value: the highest roof at each point of that tile's own grid.
 */
function addRoofs(t: TileContent, roofs: Map<string, Float32Array>): void {
  const [ox, oy, oz] = t.origin;
  for (const m of t.meshes) {
    if (!CEILING.has(m.material)) continue;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const i0 = (m.idx[k] as number) * 3;
      const i1 = (m.idx[k + 1] as number) * 3;
      const i2 = (m.idx[k + 2] as number) * 3;
      const x0 = (P[i0] as number) + ox, y0 = (P[i0 + 1] as number) + oy, z0 = (P[i0 + 2] as number) + oz;
      const x1 = (P[i1] as number) + ox, y1 = (P[i1 + 1] as number) + oy, z1 = (P[i1 + 2] as number) + oz;
      const x2 = (P[i2] as number) + ox, y2 = (P[i2 + 1] as number) + oy, z2 = (P[i2 + 2] as number) + oz;
      const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(den) < 1e-9) continue;
      const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2), minZ = Math.min(z0, z1, z2), maxZ = Math.max(z0, z1, z2);
      // every tile the face reaches, each on its own grid (a tile's grid starts at its corner: the grids of two tiles do not line up)
      for (let tx = Math.floor(minX / TILE); tx <= Math.floor(maxX / TILE); tx++) {
        for (let tz = Math.floor(minZ / TILE); tz <= Math.floor(maxZ / TILE); tz++) {
          const key = `${tx}_${tz}`;
          let dst = roofs.get(key);
          for (let i = Math.max(0, Math.ceil((minX - tx * TILE) / CELL)); i <= Math.min(N - 1, Math.floor((maxX - tx * TILE) / CELL)); i++) {
            for (let j = Math.max(0, Math.ceil((minZ - tz * TILE) / CELL)); j <= Math.min(N - 1, Math.floor((maxZ - tz * TILE) / CELL)); j++) {
              const x = tx * TILE + i * CELL;
              const z = tz * TILE + j * CELL;
              const a = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
              const b = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
              const c = 1 - a - b;
              if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
              const y = a * y0 + b * y1 + c * y2;
              if (!dst) roofs.set(key, (dst = new Float32Array(N * N).fill(NaN)));
              const old = dst[j * N + i] as number;
              if (Number.isNaN(old) || y > old) dst[j * N + i] = y;
            }
          }
        }
      }
    }
  }
}

/** Points where the ground stands over a road face that has no roof over it: the ground was not cut or filled to the road. */
function roadUnderGround(tx: number, tz: number, road: Float32Array, ground: Float32Array, roofs: ReadonlyMap<string, Float32Array>): { points: number; list: { x: number; z: number; roadY: number; groundY: number }[] } {
  const out: { x: number; z: number; roadY: number; groundY: number }[] = [];
  let points = 0;
  const roof = roofs.get(`${tx}_${tz}`);
  for (let k = 0; k < road.length; k++) {
    const r = road[k] as number;
    const g = ground[k] as number;
    if (!Number.isFinite(r) || !Number.isFinite(g) || r >= g - ROAD_UNDER_GROUND_M) continue;
    const c = roof ? (roof[k] as number) : NaN;
    if (Number.isFinite(c) && c > r) continue;
    points++;
    if (out.length < 5) out.push({ x: Math.round((tx * TILE + (k % N) * CELL) * 10) / 10, z: Math.round((tz * TILE + Math.floor(k / N) * CELL) * 10) / 10, roadY: Math.round(r * 100) / 100, groundY: Math.round(g * 100) / 100 });
  }
  return { points, list: out };
}

/** Heights of the drawn ground of one tile on a CELL grid: `ground` first, other ground-like surfaces where it has none. */
function rasterGround(t: TileContent, g: Float32Array): Float32Array {
  const o = rasterFaces(t, GROUND_LIKE);
  const f = g.slice();
  for (let i = 0; i < f.length; i++) if (!Number.isFinite(f[i] as number)) f[i] = o[i] as number;
  return f;
}

export interface EdgeBakeResult {
  file: string;
  report: string;
  layer: EdgeLayer;
  summary: Record<string, unknown>;
  /** The heights a car stands on at a world point (the drawn ground, every built road there): the edge leak check's read. */
  surfaces: (x: number, z: number) => number[];
  ring: P2[];
}

/** `dry`: build and check, write nothing (`node tools/bake/sources/frameedges.ts --dry`: the numbers of a rule being tried). */
export function bakeFrameEdges(root: string, log: (line: string) => void = (l) => console.log(l), dry = false): EdgeBakeResult {
  const t0 = performance.now();
  const districts = readJson<{ stages: Record<string, { tiles: string; network: string; design: string }> }>(path.join(root, 'harness', 'data', 'districts.json'));
  const def = districts.stages['frame'];
  if (!def) throw new Error('harness/data/districts.json has no frame stage');
  const dir = path.join(root, def.tiles);
  const index = readJson<{ bakeHash: string; offset: [number, number]; tiles: { id: string; file: string }[] }>(path.join(dir, 'index.json'));
  const offset: P2 = { x: index.offset[0], z: index.offset[1] };
  const net = readJson<EdgeNetwork & { draft: string }>(path.join(root, def.network));
  const edge = readJson<EdgeFile>(path.join(root, def.design, 'edge.json'));
  const rasters = new Map<string, Float32Array>();
  const decoded: TileContent[] = [];
  const roofs = new Map<string, Float32Array>();
  const pending: { tx: number; tz: number; road: Float32Array; ground: Float32Array }[] = [];
  const under = { points: 0, tiles: [] as { tile: string; points: number; first: { x: number; z: number; roadY: number; groundY: number }[] }[] };
  // ground gaps inside the map edge (P2-192): every tile's grid first, a face marks every tile it reaches
  const gapRaster = new GapRaster(TILE);
  for (const t of index.tiles) {
    const [gx, gz] = t.id.split('_').map(Number) as [number, number];
    gapRaster.addTile(gx, gz);
  }
  // the faces a car stands on along the map edge line, read exactly for the leak check (P2-241)
  const lineFaces = new LineFaces(edge.polygon.map((q) => ({ x: q[0] * 1000 + offset.x, z: -q[1] * 1000 + offset.z })));
  for (const t of index.tiles) {
    const c = decodeContent(new Uint8Array(fs.readFileSync(path.join(dir, t.file))));
    for (const m of c.meshes) gapRaster.addMesh('drawn', m.pos, m.idx, c.origin);
    if (lineFaces.touches(c.tx * TILE - 20, c.tz * TILE - 20, (c.tx + 1) * TILE + 20, (c.tz + 1) * TILE + 20)) {
      const [ox, oy, oz] = c.origin;
      for (const m of c.meshes) {
        if (!STAND_MATS.has(m.material)) continue;
        const P = m.pos;
        for (let k = 0; k + 2 < m.idx.length; k += 3) {
          const i0 = (m.idx[k] as number) * 3, i1 = (m.idx[k + 1] as number) * 3, i2 = (m.idx[k + 2] as number) * 3;
          lineFaces.add((P[i0] as number) + ox, (P[i0 + 1] as number) + oy, (P[i0 + 2] as number) + oz, (P[i1] as number) + ox, (P[i1 + 1] as number) + oy, (P[i1 + 2] as number) + oz, (P[i2] as number) + ox, (P[i2 + 1] as number) + oy, (P[i2 + 2] as number) + oz, ROAD_MATS.has(m.material));
        }
      }
    }
    for (const ch of c.colliders) gapRaster.addColliderFaces(ch.faces, c.origin);
    const g = rasterFaces(c, GROUND);
    rasters.set(`${c.tx}_${c.tz}`, rasterGround(c, g));
    pending.push({ tx: c.tx, tz: c.tz, road: rasterFaces(c, ROAD, true), ground: g });
    addRoofs(c, roofs);
    // only the lanes are kept
    decoded.push({ ...c, meshes: [], colliders: [], placements: [] });
  }
  for (const t of pending) {
    const u = roadUnderGround(t.tx, t.tz, t.road, t.ground, roofs);
    if (u.points) {
      under.points += u.points;
      under.tiles.push({ tile: `${t.tx}_${t.tz}`, points: u.points, first: u.list });
    }
  }
  // the design piece of every built lane piece: the strips of the one lane model and the one graph (P2-243); an edge
  // with a way of the final road map ("frame/<piece>") is a road of the design, every other a road of the pilot's map data
  const stage = (name: string, file: string): string => path.join(root, (districts.stages[name] as unknown as { dataDir: string }).dataDir, file);
  const stripEdges = (file: string): string[] => (fs.existsSync(file) ? readJson<{ strips: { edge: string }[] }>(file).strips.map((s) => s.edge) : []);
  const frameEdgeFile = stage('frame', 'frame_edges.json');
  const frameEdges = new Map<string, string[]>(fs.existsSync(frameEdgeFile) ? Object.entries(readJson<{ edges: Record<string, string[]> }>(frameEdgeFile).edges) : []);
  const pieces = (net as unknown as { pieces: DesignPiece[] }).pieces;
  const offset0: P2 = offset;
  const laneSrc = { strips: stripEdges(stage('frame', 'lanes.json')), frameEdges, offset: offset0 };
  // a lane piece that runs from an open piece of its road into a shut one is cut there
  const tileLanes = worldLanes(decoded);
  const lanes = splitAtStatusCuts(tileLanes, pieces, laneSrc);
  const grid = new LaneGrid(lanes);
  log(`[edges] ${index.tiles.length} tiles read in ${Math.round(performance.now() - t0)} ms: ${tileLanes.length} lane pieces, ${lanes.length - tileLanes.length} cuts where a road passes from an open piece to a shut one`);
  const groundY = (x: number, z: number): number => {
    const tx = Math.floor(x / TILE);
    const tz = Math.floor(z / TILE);
    const r = rasters.get(`${tx}_${tz}`);
    if (!r) return NaN;
    const fx = (x - tx * TILE) / CELL;
    const fz = (z - tz * TILE) / CELL;
    const i = Math.min(N - 2, Math.max(0, Math.floor(fx)));
    const j = Math.min(N - 2, Math.max(0, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i));
    const v = Math.max(0, Math.min(1, fz - j));
    const c = [r[j * N + i], r[j * N + i + 1], r[(j + 1) * N + i], r[(j + 1) * N + i + 1]] as number[];
    const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
    let s = 0;
    let ws = 0;
    c.forEach((h, k) => {
      if (Number.isFinite(h)) {
        s += h * (w[k] as number);
        ws += w[k] as number;
      }
    });
    return ws > 0 ? s / ws : NaN;
  };
  const ring = edge.polygon.map((q) => ({ x: q[0] * 1000 + offset.x, z: -q[1] * 1000 + offset.z }));
  const gaps = gapRec(gapRaster.gaps(ring));
  // see-through seams of the whole tile set (P2-231, tile/seams.ts): steps of the lowest surface with no face between
  const seamAll = scanSeams(index.tiles.map((t) => t.id.split('_').map(Number) as [number, number]), TILE, (tx, tz, mats) => seamTile(decodeContent(new Uint8Array(fs.readFileSync(path.join(dir, `${tx}_${tz}.ktl`)))), mats));
  const byClass: Record<string, { places: number; pairs: number; first: [number, number] }> = {};
  for (const q of seamAll.all ?? []) {
    const k = `${q.low} | ${q.high} ${q.stepM < 0.5 ? 'under 0.5 m' : q.stepM < 2 ? '0.5 to 2 m' : 'over 2 m'}`;
    const c = (byClass[k] ??= { places: 0, pairs: 0, first: q.at });
    c.places++;
    c.pairs += q.pairs;
  }
  const seams: SeamResult & { _doc: string; byClass: typeof byClass } = {
    _doc: `See-through seams of the whole tile set (tools/bake/tile/seams.ts; one place alone: node tools/bake/report/seams.mjs <x> <z>; the whole set: node tools/bake/report/seamscan.mjs). pairs: neighbouring points of a ${seamAll.cellM} m grid of the lowest surface that looks up, ${seamAll.minM} m or more apart in height (under a roof: up to the roof), with no face between them: a player sees under the ground or into a slot there. sites: the pairs joined into places (world metres), the largest first. byClass: the places by their two surfaces (low | high) and the step. Gate FRAME-20.seams holds the count at harness/data/seam_baseline.json; the target is 0.`,
    ...seamAll, all: undefined, byClass,
  };
  const blocks = readJson<{ blocks: { id: string; tiles: string[] }[] }>(path.join(root, 'harness', 'design', 'map', 'block_sheet.json')).blocks;
  const ends = readJson<{ ends: { at: [number, number] }[] }>(path.join(root, def.design, 'road_ends.json')).ends.map((e) => ({ x: e.at[0] * 1000 + offset.x, z: -e.at[1] * 1000 + offset.z }));
  const pieceOf = lanePieceIndex(lanes, pieces, laneSrc);
  const design = { nodes: (net as unknown as { nodes: unknown[] }).nodes, pieces, pieceOf, pieceIndex: (ls: Parameters<typeof lanePieceIndex>[0]) => lanePieceIndex(ls, pieces, laneSrc) };
  // a lane of an open road, or a lane with no road of its own (the strip inside a split or a merge joins the roads
  // round it: a closure across it shut the main road at the Tilak Marg merge)
  const openRoad = (i: number): boolean => {
    const p = pieces[pieceOf[i] as number];
    return p === undefined ? (lanes[i] as { kind: string }).kind === 'lane' : p.status === 'open' || p.status === 'drive';
  };
  // a junction path is open when it leads from a lane of an open road onto one: a turn of the roads that meet there
  // (a path into a shut arm is what a closure may stand across)
  const laneAt = new Map(lanes.map((l, i) => [l.id, i]));
  const openMove = new Uint8Array(lanes.length);
  lanes.forEach((l, i) => {
    if (l.kind !== 'lane' || !openRoad(i)) return;
    for (const n of [...l.next, ...l.back]) {
      let j = laneAt.get(n);
      const chain: number[] = [];
      for (let guard = 0; guard < 64 && j !== undefined && (lanes[j] as { kind: string }).kind === 'path'; guard++) {
        chain.push(j);
        j = (lanes[j] as { next: string[] }).next.map((x) => laneAt.get(x)).find((x) => x !== undefined);
      }
      if (j !== undefined && chain.length && openRoad(j)) for (const c of chain) openMove[c] = 1;
    }
  });
  const openLane = (i: number): boolean => ((lanes[i] as { kind: string }).kind === 'path' ? openMove[i] === 1 : openRoad(i));
  // road ends listed by hand with their reason (roads/grey_repairs.json): what stands there in the built world that
  // the design's own list of road ends does not hold
  const repairsFile = path.join(root, def.design, 'grey_repairs.json');
  const listedEnds = (fs.existsSync(repairsFile) ? (readJson<{ roadEnds?: { at: [number, number]; reason: string }[] }>(repairsFile).roadEnds ?? []) : []).map((e) => ({ x: e.at[0], z: e.at[1], reason: e.reason }));
  // a design piece the frame bake could not build because it lies inside the pilot (a U-turn gap, an added lane, a
  // join piece: frame_bake.json pieces.notBuilt) leaves the roads it joins cut at its two ends: listed there by rule
  {
    const builtKeys = new Set<string>();
    for (const ks of frameEdges.values()) for (const k of ks) builtKeys.add(k);
    if (builtKeys.size) for (const [k, pi] of framePieceKeys(pieces)) {
      const p = pieces[pi] as DesignPiece;
      if (builtKeys.has(k) || (p.status !== 'open' && p.status !== 'drive')) continue;
      for (const q of [p.pts[0], p.pts[p.pts.length - 1]] as [number, number][]) listedEnds.push({ x: q[0] * 1000 + offset.x, z: -q[1] * 1000 + offset.z, reason: `the design's ${p.src} ${k} lies inside the pilot and is not built (the one bake takes the pilot's 2D graph as the pilot stage made it): the roads it joins are cut here` });
    }
  }
  // the layer as the data gives it, then a gate at every mouth of a shut road that it leaves open (rule 22.6)
  // the faces under the edge wall that are not a road's (a railbed on an embankment, a footpath, a kerb)
  const standY = (x: number, z: number): number => {
    const h = lineFaces.heights(x, z, false);
    return h.length ? Math.max(...h) : NaN;
  };
  const first = buildEdgeLayer({ net, edge, offset, lanes: grid, groundY, standY, pilotSrc: 'baked pilot', openLane });
  const mouthGates = openMouths({ layer: first, grid, ring, offset, blocks, roadEnds: ends, design, roads: 'built' });
  const layer = mouthGates.length ? buildEdgeLayer({ net, edge, offset, lanes: grid, groundY, standY, pilotSrc: 'baked pilot', openLane, mouthGates }) : first;
  log(`[edges] ${mouthGates.length} mouths of shut roads had no barrier across them: a gate at each (access posts at ${mouthGates.filter((m) => m.passes?.length).length} of them: open roads shut to the car or the auto)`);
  const reach = reachCheck({ layer, grid, ring, offset, blocks, roadEnds: ends, design, roads: 'built', listedEnds });
  const edgeRes = edgeCheck(layer);
  // no way off the world (P2-241): every point of the edge line a car stands on has a wall or a barrier across it
  // (the drawn faces themselves, not the layer's ground raster or the lane lines: the check reads the tiles another way)
  const surfaces = (x: number, z: number): number[] => {
    const ys: number[] = [];
    for (const y of lineFaces.heights(x, z).sort((a, b) => a - b)) if (!ys.length || y - (ys[ys.length - 1] as number) > 0.5) ys.push(y);
    return ys;
  };
  const leaks = leakRec(edgeLeaks(ring, layer.boxes, surfaces));
  log(`[edges] ways off the world: ${leaks.open} of ${leaks.drivable} drivable points of the edge line have no wall or barrier across them (${leaks.openM} m in ${leaks.placeCount} places); ${layer.noHeight} points of the layer found no height`);
  // built lane direction against the design (rule 21.5, P2-218): must be 0
  const sense = senseCheck(lanes, pieces, pieceOf, offset, (x, z, r) => grid.near(x, z, r));
  log(`[edges] lane direction against the design: ${sense.differ} of ${sense.pieces} pieces differ (${sense.differLaneM} m of lane), ${sense.carriagewayOfAPair} two-way pieces built as a carriageway of a pair`);
  // the same walk on the roads the design leaves open, with no barrier read: the lane graph of the tiles against the design
  const bare = reachCheck({ layer, grid, ring, offset, blocks, roadEnds: ends, design, roads: 'design', listedEnds });
  const count = (k: string): number => layer.sites.filter((s) => s.kind === k).length;
  const sites = layer.sites;
  const worst = (k: string): number => Math.max(0, ...sites.filter((s) => s.kind === k).map((s) => s.offM));
  const notClear = sites.filter((s) => !s.clear);
  const summary = {
    counts: {
      exits: { built: count('exit'), data: net.exits.length }, closedArms: { built: count('arm'), data: net.closedArms.length, withReasonText: layer.labels.filter((l) => sites[l.site]?.kind === 'arm').length },
      mouthGates: { built: count('mouth'), _doc: 'Gates the bake adds by rule 22.6 where a lane of an open road leads onto a lane of a shut road (backdrop, set, closed) and no closure of the data stands across that mouth; access posts (barrier posts, P2-218) where it leads onto a road the design leaves open but shuts to the car or the auto: the gap lets the vehicles the road allows through (passes).', byStatus: tally(sites.filter((s) => s.kind === 'mouth').map((s) => s.status ?? '')), posts: tally(sites.filter((s) => s.kind === 'mouth' && s.barrier === 'posts').map((s) => (s.passes ?? []).join(' and '))) },
      closures: { built: count('closure'), data: net.closures.length, byBarrier: tally(sites.filter((s) => s.kind === 'closure').map((s) => s.barrier)), sets: sites.filter((s) => s.set).length }, gates: { built: count('gate'), data: net.gates.length },
      edgeCrossings: count('edge'), boxes: layer.boxes.length, colliders: layer.boxes.filter((b) => b.collide).length, strips: tally(layer.strips.map((s) => s.mat)), labels: layer.labels.length, noHeight: layer.noHeight, noHeightAt: layer.noHeightAt, noHeightByPart: tally((layer.noHeightAll ?? []).map((p) => p.part)), wallSkipped: layer.wallSkipped ?? [],
    },
    place: {
      _doc: 'offM: how far the built middle stands from the place the data gives. A closure slides into its arm (up to 24 m) when its spot lies across another road; an exit row is centred on the carriageways at its spot; a gateway on the road beside its spot.',
      worstOffM: { exits: worst('exit'), closedArms: worst('arm'), closures: worst('closure'), gates: worst('gate') },
      over2m: sites.filter((s) => s.kind !== 'edge' && s.offM > 2).map((s) => ({ id: s.id, kind: s.kind, offM: s.offM, why: s.kind === 'closure' || s.kind === 'arm' ? 'slid into its arm, off the road it meets' : s.kind === 'exit' ? 'the booth row is centred on the carriageways' : 'the gateway stands on the road beside its spot' })).slice(0, 200),
      over2mCount: sites.filter((s) => s.kind !== 'edge' && s.offM > 2).length,
    },
    edgeLeaks: leaks,
    acrossARoad: { _doc: 'Side closures that found no place on their arm (44 m in from the junction) clear of the lanes and turns of open roads. They are not built where the data lists them, since a barrier there would shut a road the design leaves open; where the arm has built lanes its mouth gets a gate of rule 22.6 (counts.mouthGates). Must be 0: each is a closure whose arm is too short or squeezed between open roads, for the map data to mend.', count: notClear.length, list: notClear.map((s) => ({ id: s.id, kind: s.kind, x: s.x, z: s.z, arm: s.arm, status: s.status })) },
  };
  const report = {
    _doc: 'The grey test\'s edges (P2-193, tools/bake/sources/frameedges.ts): the edge layer built from roads/final_network.json and roads/edge.json on the frame tile folder, and its checks. World metres (x east, z south). The push test of the game (scenario grey_edges_push) adds what a scripted car, auto, two-wheeler and walker do at the exits, closed arms and sampled closures.',
    made: new Date().toISOString().slice(0, 10), bakeHash: index.bakeHash, network: { file: def.network, draft: net.draft },
    ...summary, roadUnderGround: underRec(under), groundGaps: gaps, seams, edge: edgeRes, laneGraph: bare, reach, direction: sense,
    sites,
  };
  const file = path.join(dir, 'edges.json');
  if (dry) return { file, report: '', layer, summary: { ...summary, roadUnderGround: underRec(under), groundGaps: gaps, seams, laneGraph: bare, reach, direction: sense }, surfaces, ring };
  const mats = (k: readonly string[]): Map<string, number> => new Map(k.map((m, i) => [m, i]));
  const bm = mats(EDGE_MATS);
  const sm = mats(STRIP_MATS);
  fs.writeFileSync(file, JSON.stringify({
    _doc: 'The edge layer of the grey world (P2-193, tools/bake/sources/frameedges.ts; game/world/systems/grey_edges.gd). World metres. boxes: [x, y (foot), z, yaw, w, h, d, mat, flags (1 collides, 2 opens with the sets), site]; local +X runs along (cos yaw, -sin yaw). strips: flat bands on the ground {mat, w, pts: [x, y, z, ...], ws: the width at every point where it tapers}. labels: floating text. sites: what each group is (stops false: nothing is built that stops anyone, a gateway or a closure that found no place clear of open roads).',
    version: 1, bakeHash: index.bakeHash, mats: EDGE_MATS, stripMats: STRIP_MATS,
    boxes: layer.boxes.map((b) => [b.x, b.y, b.z, b.yaw, b.w, b.h, b.d, bm.get(b.mat) ?? 0, (b.collide ? 1 : 0) | (b.site >= 0 && sites[b.site]?.set ? 2 : 0), b.site]),
    strips: layer.strips.map((s) => ({ mat: sm.get(s.mat) ?? 0, w: s.widthM, site: s.site, pts: s.pts, ...(s.ws ? { ws: s.ws } : {}) })),
    labels: layer.labels,
    sites: sites.map((s) => ({ id: s.id, kind: s.kind, name: s.name, barrier: s.barrier, x: s.x, y: s.y, z: s.z, dir: s.dir, w: s.widthM, set: s.set, stops: s.stops, at: s.at ?? '', ...(s.passes?.length ? { passes: s.passes } : {}) })),
  }));
  const reportFile = path.join(root, 'harness', 'reports', 'greytest', 'edge_reach.json');
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  // keep the game's push results (scenario grey_edges_push) across a rebake of the layer
  const old = fs.existsSync(reportFile) ? readJson<Record<string, unknown>>(reportFile) : {};
  fs.writeFileSync(reportFile, JSON.stringify({ ...report, ...(old['push'] ? { push: old['push'] } : {}) }, null, 1) + '\n');
  // the count in the frame bake's report too (the bake's own report is written after this step and keeps it)
  const frameReport = path.join(root, 'harness', 'reports', 'greytest', 'frame_bake.json');
  if (fs.existsSync(frameReport)) {
    const fr = readJson<Record<string, unknown>>(frameReport);
    fr['roadUnderGround'] = underRec(under);
    fr['groundGaps'] = gaps;
    fr['seams'] = seams;
    fr['edgeLeaks'] = leaks;
    fs.writeFileSync(frameReport, JSON.stringify(fr, null, 1) + '\n');
  }
  log(`[edges] road faces under the ground: ${under.points} points in ${under.tiles.length} tiles`);
  log(`[edges] see-through seams: ${seams.pairs} pairs in ${seams.siteCount} places (${Object.entries(seams.bySize).map(([k, v]) => `${k} ${v}`).join(', ')})`);
  log(`[edges] ground gaps inside the map edge: ${gaps.points} grid points in ${gaps.siteCount} sites (${gaps.areaM2} m2), ${gaps.missingTiles.length} tile squares with no tile`);
  log(`[edges] ${layer.boxes.length} boxes, ${layer.strips.length} strips, ${layer.labels.length} labels, ${sites.length} sites in ${Math.round(performance.now() - t0)} ms; ${path.relative(root, file)} and ${path.relative(root, reportFile)}`);
  return { file, report: reportFile, layer, summary: { ...summary, roadUnderGround: underRec(under), groundGaps: gaps, seams, laneGraph: bare, reach, direction: sense }, surfaces, ring };
}

function leakRec(r: EdgeLeakResult): EdgeLeakResult & { _doc: string; placeCount: number } {
  return {
    _doc: `Ways off the world (P2-241, tools/bake/frame/edgewall.ts, rule rr_no_way_off_the_world): the map edge line sampled every ${WALL_STEP_M} m; drivable: samples with a surface a car stands on (the drawn ground, or a built road) on the line (where it has none, ${INSIDE_M} m inside it), read from the drawn faces (${[...STAND_MATS].join(', ')}); open: of those, the samples with no colliding wall or barrier of the edge layer across them from under the surface to ${STOP_OVER_M} m over it. places: the open samples joined along the line, the longest first. Must be 0 (gate FRAME-23.edge_leaks).`,
    ...r, placeCount: r.places.length, places: r.places.slice(0, 40),
  };
}

function gapRec(g: GapResult): GapResult & { _doc: string } {
  return {
    _doc: `Ground gaps inside the map edge (tools/bake/frame/groundgaps.ts): points of a ${g.cellM} m grid of the whole tile set, inside the edge of roads/edge.json, with no drawn face or no collider face that looks up within ${g.tolM} m of them in plan: a hole to fall through or to see through. sites: the points joined into places (world metres), the largest first. missingTiles: tile squares that reach inside the edge and have no tile. Must be 0 (gate FRAME-19.ground_gaps).`,
    ...g,
  };
}

function underRec(u: { points: number; tiles: { tile: string; points: number; first: unknown[] }[] }): Record<string, unknown> {
  return {
    _doc: `Road faces (road, joint, gore, parking) more than ${ROAD_UNDER_GROUND_M} m under the ground face at the same point, with no ceiling or deck underside over them, on a ${CELL} m grid of every tile: the ground was not cut or filled to the road. Must be 0.`,
    points: u.points, tiles: u.tiles.length, list: u.tiles.sort((a, b) => b.points - a.points).slice(0, 40),
  };
}

function tally(list: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of list) out[k] = (out[k] ?? 0) + 1;
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  // --push <verify report>: the results of scenario grey_edges_push into edge_reach.json `push`, nothing else done
  const pushAt = process.argv.indexOf('--push');
  if (pushAt > 0) {
    const src = readJson<{ commit?: string; scenarios: Record<string, { ok: boolean; summary?: { tally: Record<string, number>; results: unknown[] } }> }>(path.resolve(process.argv[pushAt + 1] as string));
    const sc = src.scenarios['grey_edges_push'];
    if (!sc?.summary) throw new Error('the verify report holds no grey_edges_push summary');
    const file = path.join(root, 'harness', 'reports', 'greytest', 'edge_reach.json');
    const rep = readJson<Record<string, unknown>>(file);
    rep['push'] = { _doc: `Scenario grey_edges_push (harness/verify/scripts/grey_edges_push.js), ${new Date().toISOString().slice(0, 10)}, on bake ${String(rep['bakeHash'])}: car, auto, scooter and walker pushed with real inputs at the exits, closed arms, 40 sampled closures and the edge wall points. held: stopped at the barrier; short: never came within 5 m of it (stopped first by a kerb, a median or a pillar); passed through: more than 0.5 m past the line; other level: never within 3 m of the barrier's own height (a door in a tunnel under the road the mover was staged on).`, ok: sc.ok, tally: sc.summary.tally, results: sc.summary.results };
    fs.writeFileSync(file, JSON.stringify(rep, null, 1) + '\n');
    console.log(`push results written: ${JSON.stringify(sc.summary.tally)}`);
    process.exit(0);
  }
  const r = bakeFrameEdges(root, undefined, process.argv.includes('--dry'));
  // --out <file> with --dry: the whole summary of the dry run (the fault lists of a rule being tried)
  const outAt = process.argv.indexOf('--out');
  if (outAt > 0) fs.writeFileSync(path.resolve(process.argv[outAt + 1] as string), JSON.stringify({ ...r.summary, sites: r.layer.sites }, null, 1) + '\n');
  console.log(JSON.stringify({ direction: { ...(r.summary['direction'] as Record<string, unknown>), _doc: undefined, list: ((r.summary['direction'] as { list: unknown[] }).list).slice(0, 12), pairList: undefined } }));
  {
    const g = r.summary['groundGaps'] as GapResult;
    const u = r.summary['roadUnderGround'] as { points: number };
    const sm = r.summary['seams'] as SeamResult & { byClass: unknown };
    console.log(JSON.stringify({ seams: { pairs: sm.pairs, places: sm.siteCount, bySize: sm.bySize, byClass: sm.byClass } }));
    console.log(JSON.stringify({ roadUnderGround: u.points, groundGaps: { points: g.points, sites: g.siteCount, areaM2: g.areaM2, noCollider: g.noCollider, noDrawn: g.noDrawn, missingTiles: g.missingTiles, first: g.sites.slice(0, 12).map((x) => `${x.at[0]}, ${x.at[1]}: ${x.points} ${x.missing}`) } }));
  }
  const s = r.summary as unknown as { counts: unknown; acrossARoad: { count: number; list: { id: string }[] }; reach: { bareStubs: { count: number }; modes: Record<string, { main: { km: number }; designMain: { notReached: { pieces: number; pieceKm: number; laneKm: number; byWhy: unknown } }; shutInTheDesign: { reachedKm: number }; blocks: { reached: number } }> }; laneGraph: { modes: Record<string, { designMain: { notReached: { pieces: number; pieceKm: number; laneKm: number } } }> } };
  console.log(JSON.stringify({ acrossARoad: [s.acrossARoad.count, s.acrossARoad.list.map((x) => x.id).join(' ')], bareStubs: s.reach.bareStubs.count, laneGraph: Object.fromEntries(Object.entries(s.laneGraph.modes).map(([m, v]) => [m, [v.designMain.notReached.pieces, v.designMain.notReached.pieceKm, v.designMain.notReached.laneKm]])), withBarriers: Object.fromEntries(Object.entries(s.reach.modes).map(([m, v]) => [m, { mainKm: v.main.km, notReached: [v.designMain.notReached.pieces, v.designMain.notReached.pieceKm, v.designMain.notReached.laneKm], shutInTheDesignReachedKm: v.shutInTheDesign.reachedKm, blocks: v.blocks.reached }])), byWhyCar: s.reach.modes['car']?.designMain.notReached.byWhy }, null, 1).slice(0, 6000));
}
