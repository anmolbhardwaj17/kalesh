// The edge layer of the grey world (P2-193): `node tools/bake/sources/frameedges.ts` after a whole frame bake, and the
// last step of `npm run bake -- frame`. Reads the final road map (closures, exits, closed arms, gates, backdrop
// pieces), the map edge, and the frame tile folder (its lanes and ground surfaces), builds the edge layer
// (tools/bake/frame/edges.ts) and writes it beside the tiles as edges.json (gitignored with them, tied to their bake
// hash), with the checks (tools/bake/frame/edgechecks.ts) in harness/reports/greytest/edge_reach.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { P2 } from '../geom.ts';
import { edgeCheck, reachCheck } from '../frame/edgechecks.ts';
import { LaneGrid, worldLanes } from '../frame/edgelanes.ts';
import { EDGE_MATS, STRIP_MATS, buildEdgeLayer } from '../frame/edges.ts';
import type { EdgeFile, EdgeLayer, EdgeNetwork } from '../frame/edges.ts';
import { decodeContent } from '../tile/codec.ts';
import type { TileContent } from '../tile/codec.ts';

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
/** Ground raster cell (m). */
const CELL = 4;
const TILE = 250;
const N = TILE / CELL + 1;
/** The materials a walker stands on beside the roads; `ground` first. */
const GROUND_LIKE = new Set(['lawn', 'walkway', 'footpath', 'forecourt', 'plot', 'pad', 'bed', 'planter']);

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

/** Points where the ground stands over a road face that has no roof over it: the ground was not cut or filled to the road. */
function roadUnderGround(t: TileContent, ground: Float32Array): { points: number; list: { x: number; z: number; roadY: number; groundY: number }[] } {
  const road = rasterFaces(t, ROAD, true);
  const roof = rasterFaces(t, CEILING);
  const out: { x: number; z: number; roadY: number; groundY: number }[] = [];
  let points = 0;
  for (let k = 0; k < road.length; k++) {
    const r = road[k] as number;
    const g = ground[k] as number;
    if (!Number.isFinite(r) || !Number.isFinite(g) || r >= g - ROAD_UNDER_GROUND_M) continue;
    const c = roof[k] as number;
    if (Number.isFinite(c) && c > r) continue;
    points++;
    if (out.length < 5) out.push({ x: Math.round((t.tx * TILE + (k % N) * CELL) * 10) / 10, z: Math.round((t.tz * TILE + Math.floor(k / N) * CELL) * 10) / 10, roadY: Math.round(r * 100) / 100, groundY: Math.round(g * 100) / 100 });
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
}

export function bakeFrameEdges(root: string, log: (line: string) => void = (l) => console.log(l)): EdgeBakeResult {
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
  const under = { points: 0, tiles: [] as { tile: string; points: number; first: { x: number; z: number; roadY: number; groundY: number }[] }[] };
  for (const t of index.tiles) {
    const c = decodeContent(new Uint8Array(fs.readFileSync(path.join(dir, t.file))));
    const g = rasterFaces(c, GROUND);
    rasters.set(`${c.tx}_${c.tz}`, rasterGround(c, g));
    const u = roadUnderGround(c, g);
    if (u.points) {
      under.points += u.points;
      under.tiles.push({ tile: `${c.tx}_${c.tz}`, points: u.points, first: u.list });
    }
    // only the lanes are kept
    decoded.push({ ...c, meshes: [], colliders: [], placements: [] });
  }
  const lanes = worldLanes(decoded);
  const grid = new LaneGrid(lanes);
  log(`[edges] ${index.tiles.length} tiles read in ${Math.round(performance.now() - t0)} ms: ${lanes.length} lane pieces`);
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
  const layer = buildEdgeLayer({ net, edge, offset, lanes: grid, groundY, pilotSrc: 'baked pilot' });
  const ring = edge.polygon.map((q) => ({ x: q[0] * 1000 + offset.x, z: -q[1] * 1000 + offset.z }));
  const blocks = readJson<{ blocks: { id: string; tiles: string[] }[] }>(path.join(root, 'harness', 'design', 'map', 'block_sheet.json')).blocks;
  const ends = readJson<{ ends: { at: [number, number] }[] }>(path.join(root, def.design, 'road_ends.json')).ends.map((e) => ({ x: e.at[0] * 1000 + offset.x, z: -e.at[1] * 1000 + offset.z }));
  const reach = reachCheck({ layer, grid, ring, offset, blocks, roadEnds: ends });
  const edgeRes = edgeCheck(layer);
  // the same walk with no barrier at all: what the lane graph of the tiles gives by itself
  const bare = reachCheck({ layer: { ...layer, sites: [] }, grid, ring, offset, blocks, roadEnds: ends });
  const lean = (r: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(r['modes'] as Record<string, Record<string, unknown>>).map(([m, v]) => [m, { parts: v['parts'], main: v['main'], outsideMainKm: (v['outsideMain'] as { km: unknown }).km, blocks: (v['blocks'] as { reached: number }).reached }]));
  const count = (k: string): number => layer.sites.filter((s) => s.kind === k).length;
  const sites = layer.sites;
  const worst = (k: string): number => Math.max(0, ...sites.filter((s) => s.kind === k).map((s) => s.offM));
  const notClear = sites.filter((s) => !s.clear);
  const summary = {
    counts: {
      exits: { built: count('exit'), data: net.exits.length }, closedArms: { built: count('arm'), data: net.closedArms.length, withReasonText: layer.labels.filter((l) => sites[l.site]?.kind === 'arm').length },
      closures: { built: count('closure'), data: net.closures.length, byBarrier: tally(sites.filter((s) => s.kind === 'closure').map((s) => s.barrier)), sets: sites.filter((s) => s.set).length }, gates: { built: count('gate'), data: net.gates.length },
      edgeCrossings: count('edge'), boxes: layer.boxes.length, colliders: layer.boxes.filter((b) => b.collide).length, strips: tally(layer.strips.map((s) => s.mat)), labels: layer.labels.length, noHeight: layer.noHeight, noHeightAt: layer.noHeightAt,
    },
    place: {
      _doc: 'offM: how far the built middle stands from the place the data gives. A closure slides into its arm (up to 24 m) when its spot lies across another road; an exit row is centred on the carriageways at its spot; a gateway on the road beside its spot.',
      worstOffM: { exits: worst('exit'), closedArms: worst('arm'), closures: worst('closure'), gates: worst('gate') },
      over2m: sites.filter((s) => s.kind !== 'edge' && s.offM > 2).map((s) => ({ id: s.id, kind: s.kind, offM: s.offM, why: s.kind === 'closure' || s.kind === 'arm' ? 'slid into its arm, off the road it meets' : s.kind === 'exit' ? 'the booth row is centred on the carriageways' : 'the gateway stands on the road beside its spot' })).slice(0, 200),
      over2mCount: sites.filter((s) => s.kind !== 'edge' && s.offM > 2).length,
    },
    acrossARoad: { _doc: 'Barriers still across a lane of another road on their level after sliding 24 m into their arm (must be 0).', count: notClear.length, list: notClear.map((s) => ({ id: s.id, kind: s.kind, x: s.x, z: s.z, arm: s.arm, status: s.status })) },
  };
  const report = {
    _doc: 'The grey test\'s edges (P2-193, tools/bake/sources/frameedges.ts): the edge layer built from roads/final_network.json and roads/edge.json on the frame tile folder, and its checks. World metres (x east, z south). The push test of the game (scenario grey_edges_push) adds what a scripted car, auto, two-wheeler and walker do at the exits, closed arms and sampled closures.',
    made: new Date().toISOString().slice(0, 10), bakeHash: index.bakeHash, network: { file: def.network, draft: net.draft },
    ...summary, roadUnderGround: underRec(under), edge: edgeRes, reach, reachWithNoBarriers: { _doc: 'The same reach walk on the tiles\' lanes with no barrier: the lane graph\'s own parts, to tell what the barriers shut from what the lane graph splits by itself.', modes: lean(bare) },
    byDesign: { _doc: 'One-way pieces the design lists as by design at the exits and closed arms (final_network.json checks.networks).', car: (net as unknown as { checks: { networks: Record<string, { oneWayTrapKmByDesign: number }> } }).checks.networks['car']?.oneWayTrapKmByDesign ?? null, auto: (net as unknown as { checks: { networks: Record<string, { oneWayTrapKmByDesign: number }> } }).checks.networks['auto']?.oneWayTrapKmByDesign ?? null, scooter: (net as unknown as { checks: { networks: Record<string, { oneWayTrapKmByDesign: number }> } }).checks.networks['scooter']?.oneWayTrapKmByDesign ?? null },
    sites,
  };
  const file = path.join(dir, 'edges.json');
  const mats = (k: readonly string[]): Map<string, number> => new Map(k.map((m, i) => [m, i]));
  const bm = mats(EDGE_MATS);
  const sm = mats(STRIP_MATS);
  fs.writeFileSync(file, JSON.stringify({
    _doc: 'The edge layer of the grey world (P2-193, tools/bake/sources/frameedges.ts; game/world/systems/grey_edges.gd). World metres. boxes: [x, y (foot), z, yaw, w, h, d, mat, flags (1 collides, 2 opens with the sets), site]; local +X runs along (cos yaw, -sin yaw). strips: flat bands on the ground {mat, w, pts: [x, y, z, ...]}. labels: floating text. sites: what each group is.',
    version: 1, bakeHash: index.bakeHash, mats: EDGE_MATS, stripMats: STRIP_MATS,
    boxes: layer.boxes.map((b) => [b.x, b.y, b.z, b.yaw, b.w, b.h, b.d, bm.get(b.mat) ?? 0, (b.collide ? 1 : 0) | (b.site >= 0 && sites[b.site]?.set ? 2 : 0), b.site]),
    strips: layer.strips.map((s) => ({ mat: sm.get(s.mat) ?? 0, w: s.widthM, site: s.site, pts: s.pts })),
    labels: layer.labels,
    sites: sites.map((s) => ({ id: s.id, kind: s.kind, name: s.name, barrier: s.barrier, x: s.x, y: s.y, z: s.z, dir: s.dir, w: s.widthM, set: s.set, at: s.at ?? '' })),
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
    fs.writeFileSync(frameReport, JSON.stringify(fr, null, 1) + '\n');
  }
  log(`[edges] road faces under the ground: ${under.points} points in ${under.tiles.length} tiles`);
  log(`[edges] ${layer.boxes.length} boxes, ${layer.strips.length} strips, ${layer.labels.length} labels, ${sites.length} sites in ${Math.round(performance.now() - t0)} ms; ${path.relative(root, file)} and ${path.relative(root, reportFile)}`);
  return { file, report: reportFile, layer, summary: { ...summary, roadUnderGround: underRec(under) } };
}

function underRec(u: { points: number; tiles: { tile: string; points: number; first: unknown[] }[] }): Record<string, unknown> {
  return {
    _doc: `Road faces (road, joint, gore, parking) more than ${ROAD_UNDER_GROUND_M} m under the ground face at the same point, with no ceiling or deck underside over them, on a ${CELL} m grid of every tile (frame and pilot): the ground was not cut or filled to the road. Must be 0.`,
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
  const r = bakeFrameEdges(root);
  console.log(JSON.stringify(r.summary, null, 1).slice(0, 4000));
}
