// Rim tiles and the composite index (P2-552): `npm run rimtiles` (node tools/bake/sources/rimtiles.ts [--dry]).
// Reads the pilot tile set (game/world/tiles/) and the frame tile set (game/world/tiles_frame/), never writes them,
// and writes game/world/tiles_city/: one rim tile per pilot tile whose ground does not fill its square (the pilot
// tile as it is plus the frame tile clipped to outside the pilot ground, tools/bake/frame/rimtiles.ts) and index.json,
// which names every square's set (pilot, rim or frame), its file and hash, both bake hashes, one composite hash, the
// lane bridge between the two lane graphs and the census of the run. The file side of the step; the cuts are pure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EndType, FillRule, JoinType, difference, inflatePaths, intersect, union } from 'clipper2-ts';
import type { Paths64 } from 'clipper2-ts';
import type { P2 } from '../geom.ts';
import { GapRaster } from '../frame/groundgaps.ts';
import {
  BRIDGE_TOL_M, CLIP_SCALE, FRAME_LANE_PREFIX, PILOT_ONLY_MATS, Region, areaM2, bridgeLanes, clipColliders, clipLanes, clipMesh, floorTriangles, groundUnion, mergeMeshes, newCount, outsideSquare, pieceEnds, UPRIGHT_SHARE,
} from '../frame/rimtiles.ts';
import type { ClipCount, LaneBridge, LaneCut, LaneEnd } from '../frame/rimtiles.ts';
import { FloorLookup, skirtAlong, skirtMesh } from '../frame/rimskirt.ts';
import { blockedEdgeSites, carveEndsOf, carveOfTiles, carveTile, planPts } from '../frame/rimcarve.ts';
import type { EdgeSiteLite } from '../frame/rimcarve.ts';
import { hashText } from '../graph/checks.ts';
import { rimInfra } from '../frame/riminfra.ts';
import type { InfraRecs } from '../frame/riminfra.ts';
import { decodeContent, decodeT1, encodeT1 } from '../tile/codec.ts';
import type { MeshData, TileContent, TileLane } from '../tile/codec.ts';
import { scanSeams, seamTile } from '../tile/seams.ts';
import { bytesHash } from '../tile/write.ts';

const TILE = 250;
const S = CLIP_SCALE;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

interface IndexTile { id: string; x: number; z: number; file: string; bytes: number; hash: string; origin: [number, number, number]; overhangM?: number }
interface TileIndexFile { bakeHash: string; offset: [number, number]; tiles: IndexTile[] }

export interface RimRun {
  out: string;
  compositeHash: string;
  census: Record<string, unknown>;
  ms: number;
}

const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const addCount = (to: ClipCount, c: ClipCount): void => {
  to.faces += c.faces;
  to.whole += c.whole;
  to.cut += c.cut;
  to.dropped += c.dropped;
  to.keptM2 += c.keptM2;
  to.droppedM2 += c.droppedM2;
};

/** Lane pieces of a tile with world points, from the header only. */
function tileLanes(file: string): { origin: [number, number, number]; lanes: TileLane[] } {
  const d = decodeT1(new Uint8Array(fs.readFileSync(file)), false);
  const h = d.header;
  const pts = d.f32(h.lanes.pts, h.lanes.points * 3);
  return { origin: h.origin, lanes: h.lanes.list.map(({ start, count, ...l }) => ({ ...l, pts: Array.from(pts.subarray(start * 3, (start + count) * 3)) })) };
}

/** The seed rule (scratchpad join2.mjs): a pilot tile whose floor box does not reach every side of its square. */
function partial(c: TileContent): boolean {
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (const m of c.meshes) {
    if (!['ground', 'plot', 'road', 'lawn', 'water', 'bed'].includes(m.material)) continue;
    for (let i = 0; i < m.pos.length; i += 3) {
      mnx = Math.min(mnx, m.pos[i] as number);
      mxx = Math.max(mxx, m.pos[i] as number);
      mnz = Math.min(mnz, m.pos[i + 2] as number);
      mxz = Math.max(mxz, m.pos[i + 2] as number);
    }
  }
  return mnx > 1 || mxx < 249 || mnz > 1 || mxz < 249;
}

export function runRimTiles(root: string, opts: { dry?: boolean; seams?: boolean; log?: (s: string) => void } = {}): RimRun {
  const log = opts.log ?? ((s: string) => console.log(s));
  const t0 = performance.now();
  const world = path.join(root, 'game', 'world');
  const pDir = path.join(world, 'tiles'), fDir = path.join(world, 'tiles_frame'), out = path.join(world, 'tiles_city');
  const pIndex = readJson<TileIndexFile>(path.join(pDir, 'index.json'));
  const fIndex = readJson<TileIndexFile>(path.join(fDir, 'index.json'));
  const pTiles = new Map(pIndex.tiles.map((t) => [t.id, t]));
  const fTiles = new Map(fIndex.tiles.map((t) => [t.id, t]));
  const hashBefore = { pilot: fs.readFileSync(path.join(world, 'tiles.hash'), 'utf8'), frame: fs.readFileSync(path.join(world, 'tiles_frame.hash'), 'utf8') };

  // the pilot's content, decoded once per tile it is needed for
  const pContent = new Map<string, TileContent>();
  const pilot = (id: string): TileContent => {
    let c = pContent.get(id);
    if (!c) {
      c = decodeContent(new Uint8Array(fs.readFileSync(path.join(pDir, (pTiles.get(id) as IndexTile).file))));
      pContent.set(id, c);
    }
    return c;
  };
  const rim: string[] = [];
  for (const t of pIndex.tiles) if (partial(pilot(t.id))) rim.push(t.id);
  rim.sort();
  const rimSet = new Set(rim);
  log(`[rim] ${rim.length} pilot tiles whose ground does not fill the square (of ${pIndex.tiles.length})`);

  // the pilot ground of every tile near a rim tile: the union of its floor faces
  const unions = new Map<string, Paths64>();
  const unionOf = (id: string): Paths64 => {
    let u = unions.get(id);
    if (!u) {
      u = pTiles.has(id) ? groundUnion(floorTriangles(pilot(id))) : [];
      unions.set(id, u);
    }
    return u;
  };
  const xz = (id: string): [number, number] => id.split('_').map(Number) as [number, number];
  const regionPaths = (id: string): Paths64 => {
    const [x, z] = xz(id);
    const parts: Paths64 = [...unionOf(id)];
    for (const [dx, dz] of N8) for (const p of unionOf(`${x + dx}_${z + dz}`)) parts.push(p);
    return groundUnion(parts);
  };

  // the pilot lane graph: every piece, which ends are open (nothing in the pilot set goes on from them)
  const pLanes = new Map<string, { origin: [number, number, number]; lanes: TileLane[] }>();
  const pIds = new Set<string>();
  const referenced = new Set<string>();
  for (const t of pIndex.tiles) {
    const L = tileLanes(path.join(pDir, t.file));
    pLanes.set(t.id, L);
    for (const l of L.lanes) {
      pIds.add(l.id);
      for (const r of l.next) referenced.add(r);
      for (const r of l.back ?? []) referenced.add(r);
    }
  }
  const pilotOpen: LaneEnd[] = [];
  for (const [id, L] of pLanes) {
    for (const l of L.lanes) {
      const [s, e] = pieceEnds(l, L.origin, id);
      if (!s || !e) continue;
      if (!l.next.some((r) => pIds.has(r))) pilotOpen.push(e);
      if (!referenced.has(l.id) && !(l.back ?? []).some((r) => pIds.has(r))) pilotOpen.push(s);
    }
  }

  // pass 1: the regions and the frame lanes of every rim tile (which frame pieces are gone)
  const regions = new Map<string, Paths64>();
  const laneRes = new Map<string, ReturnType<typeof clipLanes>>();
  const goneIds = new Set<string>();
  const cutsMade = { exact: 0 };
  for (const id of rim) {
    const paths = regionPaths(id);
    regions.set(id, paths);
    const [x, z] = xz(id);
    const region = new Region(paths, { minX: x * TILE - 260, maxX: (x + 1) * TILE + 260, minZ: z * TILE - 260, maxZ: (z + 1) * TILE + 260 });
    const F = tileLanes(path.join(fDir, (fTiles.get(id) as IndexTile).file));
    const P = pilot(id);
    const shift: [number, number, number] = [F.origin[0] - P.origin[0], F.origin[1] - P.origin[1], F.origin[2] - P.origin[2]];
    const cuts: LaneCut[] = pilotOpen
      .filter((e) => e.x > x * TILE - 5 && e.x < (x + 1) * TILE + 5 && e.z > z * TILE - 5 && e.z < (z + 1) * TILE + 5)
      .map((e) => ({ x: e.x, y: e.y, z: e.z, hx: e.hx, hz: e.hz, keep: e.at === 'end' ? 'after' : 'before' }));
    const res = clipLanes(F.lanes, F.origin, shift, region, cuts, () => false);
    cutsMade.exact += res.exact;
    laneRes.set(id, res);
    for (const d of res.dropped) goneIds.add(d);
    for (const c of res.cut) {
      // a cut piece whose start was cut away no longer starts where the pieces before it end
      const first = res.lanes.find((l) => l.id === c.id);
      const src = F.lanes.find((l) => FRAME_LANE_PREFIX + l.id === c.id);
      if (!first || !src) continue;
      const [a, b] = [first.pts, src.pts];
      if (Math.hypot((a[0] as number) - shift[0] - (b[0] as number), (a[2] as number) - shift[2] - (b[2] as number)) > 1e-3) goneIds.add(c.id);
    }
  }
  // the frame tile of a full pilot square is never streamed: its pieces are gone from the composite too
  const keptRim = new Set<string>();
  for (const res of laneRes.values()) for (const l of res.lanes) keptRim.add(l.id);
  const fullPilotFrame = new Set<string>();
  for (const id of pTiles.keys()) {
    if (rimSet.has(id) || !fTiles.has(id)) continue;
    for (const l of tileLanes(path.join(fDir, (fTiles.get(id) as IndexTile).file)).lanes) {
      goneIds.add(FRAME_LANE_PREFIX + l.id);
      fullPilotFrame.add(FRAME_LANE_PREFIX + l.id);
    }
  }
  // links of the kept frame pieces in rim tiles to pieces that are gone come out (the bridge list joins those ends)
  const rimRefsGone: { from: string; to: string; tile: string }[] = [];
  for (const [id, res] of laneRes) for (const l of res.lanes) for (const r of [...l.next, ...(l.back ?? [])]) if (goneIds.has(r)) rimRefsGone.push({ from: l.id, to: r, tile: id });
  for (const res of laneRes.values()) {
    for (const l of res.lanes) {
      l.next = l.next.filter((r) => !goneIds.has(r));
      if (l.back) l.back = l.back.filter((r) => !goneIds.has(r));
    }
  }

  // the frame lane ends of the composite near the pilot: the rim tiles' frame runs, the frame-only tiles round the pilot
  const frameEnds: LaneEnd[] = [];
  const frameLanesNear = new Map<string, { origin: [number, number, number]; lanes: TileLane[] }>();
  for (const id of rim) {
    const P = pilot(id);
    for (const l of (laneRes.get(id) as ReturnType<typeof clipLanes>).lanes) for (const e of pieceEnds(l, P.origin, id)) frameEnds.push(e);
  }
  const frameOnlyNear = new Set<string>();
  for (const id of pTiles.keys()) {
    const [x, z] = xz(id);
    for (const [dx, dz] of N8) {
      const n = `${x + dx}_${z + dz}`;
      if (!pTiles.has(n) && fTiles.has(n)) frameOnlyNear.add(n);
    }
  }
  let refsIntoGone = 0;
  const intoGone: { from: string; to: string; tile: string }[] = [];
  // links from the frame tiles round the pilot into the frame pieces of a pilot square (join.mjs counted 56): kept in a
  // rim tile, or gone and joined to the pilot by a bridge link
  const across = { links: 0, intoRimPiece: 0, worstGapM: 0 };
  for (const id of [...frameOnlyNear].sort()) {
    const L = tileLanes(path.join(fDir, (fTiles.get(id) as IndexTile).file));
    frameLanesNear.set(id, L);
    for (const l of L.lanes) {
      for (const e of pieceEnds(l, L.origin, id, FRAME_LANE_PREFIX)) frameEnds.push(e);
      for (const r of [...l.next, ...(l.back ?? [])]) {
        const pr = FRAME_LANE_PREFIX + r;
        if (keptRim.has(pr) && !goneIds.has(pr)) {
          across.links++;
          across.intoRimPiece++;
        }
        if (goneIds.has(pr)) {
          across.links++;
          refsIntoGone++;
          intoGone.push({ from: FRAME_LANE_PREFIX + l.id, to: pr, tile: id });
        }
      }
    }
  }
  // the frame pieces of the rim tiles that frame-only tiles name but are not frame lanes of the composite any more
  const bridges: LaneBridge[] = bridgeLanes(pilotOpen, frameEnds);
  const bridgedFrom = new Set(bridges.map((b) => b.from));
  const bridgedTo = new Set(bridges.map((b) => b.to));
  const resolved = intoGone.filter((g) => bridgedFrom.has(g.from) || bridgedTo.has(g.from));
  const rimResolved = rimRefsGone.filter((g) => bridgedFrom.has(g.from) || bridgedTo.has(g.from));
  // the gap at every link into a kept rim piece: the end of the piece before and the start of the piece after
  {
    const startOf = new Map<string, [number, number, number]>();
    for (const [id, res] of laneRes) {
      const o = pilot(id).origin;
      for (const l of res.lanes) startOf.set(l.id, [(l.pts[0] as number) + o[0], (l.pts[1] as number) + o[1], (l.pts[2] as number) + o[2]]);
    }
    for (const L of frameLanesNear.values()) {
      for (const l of L.lanes) {
        const n = l.pts.length / 3;
        const e = [(l.pts[(n - 1) * 3] as number) + L.origin[0], (l.pts[(n - 1) * 3 + 1] as number) + L.origin[1], (l.pts[(n - 1) * 3 + 2] as number) + L.origin[2]];
        for (const r of l.next) {
          const st = startOf.get(FRAME_LANE_PREFIX + r);
          if (!st || goneIds.has(FRAME_LANE_PREFIX + r)) continue;
          across.worstGapM = Math.max(across.worstGapM, Math.hypot(st[0] - (e[0] as number), st[2] - (e[2] as number)), Math.abs(st[1] - (e[1] as number)));
        }
      }
    }
  }
  const worst = bridges.reduce((w, b) => ({ d: Math.max(w.d, b.dPlanM), dy: Math.max(w.dy, b.dYM) }), { d: 0, dy: 0 });
  log(`[bridge] ${bridges.length} links across the outline (${bridges.filter((b) => b.way === 'pilot>frame').length} pilot to frame, ${bridges.filter((b) => b.way === 'frame>pilot').length} frame to pilot), worst ${worst.d} m in plan, ${worst.dy} m in height (limit ${BRIDGE_TOL_M}); ${cutsMade.exact} exact cuts of frame pieces at pilot lane ends`);
  log(`[bridge] links from the frame tiles round the pilot into a pilot square's frame pieces: ${across.links}; ${across.intoRimPiece} go on into the frame piece a rim tile keeps (worst gap ${r3(across.worstGapM)} m), ${refsIntoGone} into a piece left out, of them ${resolved.length} joined by a bridge link; resolved ${across.intoRimPiece + resolved.length} of ${across.links}`);
  log(`[bridge] links of the rim tiles' frame pieces into pieces left out: ${rimRefsGone.length}, of them ${rimResolved.length} joined by a bridge link`);

  // the pilot lane ends at the outline that meet no frame lane within 1 m: each with its edge site or a reason
  const boundary = new Set<string>(rim);
  for (const id of pTiles.keys()) {
    const [x, z] = xz(id);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!pTiles.has(`${x + dx}_${z + dz}`) && fTiles.has(`${x + dx}_${z + dz}`)) boundary.add(id);
  }
  const net = readJson<{ closedArms: { name: string; how: string; junction: [number, number] }[]; closures: { at: [number, number]; kind: string; district: string }[]; exits: { id: string; name: string; at: [number, number] }[] }>(path.join(root, 'harness', 'design', 'map', 'roads', 'final_network.json'));
  const off: P2 = { x: fIndex.offset[0], z: fIndex.offset[1] };
  const W = (q: readonly [number, number]): P2 => ({ x: q[0] * 1000 + off.x, z: -q[1] * 1000 + off.z });
  const sites: { what: string; p: P2 }[] = [
    ...net.closedArms.map((a) => ({ what: `closed arm "${a.name}" (${a.how})`, p: W(a.junction) })),
    ...net.closures.map((c) => ({ what: `closure ${c.district}: ${c.kind}`, p: W(c.at) })),
    ...net.exits.map((e) => ({ what: `exit ${e.id} ${e.name}`, p: W(e.at) })),
  ];
  const frameSegs: { x0: number; z0: number; x1: number; z1: number; y: number }[] = [];
  const addSegs = (l: TileLane, o: readonly number[]): void => {
    for (let i = 0; i + 5 < l.pts.length; i += 3) frameSegs.push({ x0: (l.pts[i] as number) + (o[0] as number), z0: (l.pts[i + 2] as number) + (o[2] as number), x1: (l.pts[i + 3] as number) + (o[0] as number), z1: (l.pts[i + 5] as number) + (o[2] as number), y: (l.pts[i + 1] as number) + (o[1] as number) });
  };
  for (const id of rim) for (const l of (laneRes.get(id) as ReturnType<typeof clipLanes>).lanes) addSegs(l, pilot(id).origin);
  for (const L of frameLanesNear.values()) for (const l of L.lanes) addSegs(l, L.origin);
  const nearestFrame = (x: number, y: number, z: number): number => {
    let best = Infinity;
    for (const s of frameSegs) {
      if (Math.abs(s.y - y) > 6) continue;
      const dx = s.x1 - s.x0, dz = s.z1 - s.z0;
      const L2 = dx * dx + dz * dz || 1e-12;
      const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / L2));
      const d = Math.hypot(s.x0 + t * dx - x, s.z0 + t * dz - z);
      if (d < best) best = d;
    }
    return best;
  };
  const bridgedPilot = new Set<string>([...bridges.filter((b) => b.way === 'pilot>frame').map((b) => `${b.from}|end`), ...bridges.filter((b) => b.way === 'frame>pilot').map((b) => `${b.to}|start`)]);
  const openAtOutline = pilotOpen.filter((e) => boundary.has(e.tile) && e.kind === 'lane');
  const ends = openAtOutline.filter((e) => e.at === 'end');
  const far: Record<string, unknown>[] = [];
  let nearUnbridged = 0;
  const reasonAt = (e: LaneEnd, d: number): string => {
    // inside the pilot ground: every point 3 m round it is pilot ground
    const reg = regions.get(e.tile);
    let inside = true;
    if (reg) {
      const [x, z] = xz(e.tile);
      const R = new Region(reg, { minX: x * TILE - 10, maxX: (x + 1) * TILE + 10, minZ: z * TILE - 10, maxZ: (z + 1) * TILE + 10 });
      inside = [0, 1, 2, 3, 4, 5, 6, 7].every((k) => R.at(e.x + 3 * Math.cos((k * Math.PI) / 4), e.z + 3 * Math.sin((k * Math.PI) / 4)) === 'in');
    }
    const site = sites.map((q) => ({ q, d: Math.hypot(q.p.x - e.x, q.p.z - e.z) })).sort((a, b) => a.d - b.d)[0];
    if (site && site.d <= 60) return `edge site: ${site.q.what}, ${Math.round(site.d)} m away`;
    if (inside) return 'inside the pilot ground: the pilot lane graph itself stops here, no frame road reaches it';
    if (d < 15) return `the frame road goes on here but its lane lies ${d.toFixed(1)} m off (the two bakes lay their lanes apart)`;
    return 'at the outline with no road of the design going on (a pilot road the design keeps as backdrop)';
  };
  for (const e of openAtOutline) {
    if (bridgedPilot.has(`${e.id}|${e.at}`)) continue;
    const d = nearestFrame(e.x, e.y, e.z);
    if (d < 1) {
      nearUnbridged++;
      continue;
    }
    far.push({ tile: e.tile, lane: e.id, at: e.at, x: r3(e.x), z: r3(e.z), nearestFrameLaneM: Number.isFinite(d) ? r3(d) : null, reason: reasonAt(e, d) });
  }
  // the review's count (scratchpad join2.mjs): open pilot lane ends at the outline with no lane of the frame set (as
  // baked, its copy of the pilot included) within 1 m in plan and 4 m in height
  const setSegs: { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number }[] = [];
  const segTiles = new Set<string>();
  for (const id of boundary) {
    const [x, z] = xz(id);
    segTiles.add(id);
    for (const [dx, dz] of N8) segTiles.add(`${x + dx}_${z + dz}`);
  }
  for (const id of [...segTiles].sort()) {
    if (!fTiles.has(id)) continue;
    const L = tileLanes(path.join(fDir, (fTiles.get(id) as IndexTile).file));
    for (const l of L.lanes) {
      if (l.kind !== 'lane') continue;
      for (let i = 0; i + 5 < l.pts.length; i += 3) setSegs.push({ x0: (l.pts[i] as number) + L.origin[0], z0: (l.pts[i + 2] as number) + L.origin[2], x1: (l.pts[i + 3] as number) + L.origin[0], z1: (l.pts[i + 5] as number) + L.origin[2], y0: (l.pts[i + 1] as number) + L.origin[1], y1: (l.pts[i + 4] as number) + L.origin[1] });
    }
  }
  const review: Record<string, unknown>[] = [];
  for (const e of ends) {
    let best = Infinity;
    for (const g of setSegs) {
      const dx = g.x1 - g.x0, dz = g.z1 - g.z0;
      const L2 = dx * dx + dz * dz || 1e-9;
      const u = Math.max(0, Math.min(1, ((e.x - g.x0) * dx + (e.z - g.z0) * dz) / L2));
      if (Math.abs(g.y0 + u * (g.y1 - g.y0) - e.y) >= 4) continue;
      best = Math.min(best, Math.hypot(g.x0 + u * dx - e.x, g.z0 + u * dz - e.z));
    }
    if (best < 1) continue;
    const d = nearestFrame(e.x, e.y, e.z);
    review.push({ tile: e.tile, lane: e.id, x: r3(e.x), z: r3(e.z), nearestFrameSetLaneM: Number.isFinite(best) ? r3(best) : null, reason: reasonAt(e, Math.min(d, best)) });
  }
  const kinds: Record<string, number> = {};
  for (const r of review) {
    const t = String(r['reason']);
    const k = t.startsWith('edge site') ? 'at an edge site (a closure, closed arm or exit within 60 m)' : t.startsWith('inside') ? 'inside the pilot ground (the pilot lane graph stops)' : t.startsWith('the frame road') ? 'the frame road goes on, its lane 1 to 15 m off' : 'backdrop: no road of the design goes on';
    kinds[k] = (kinds[k] ?? 0) + 1;
  }
  log(`[ends] the review's count: ${review.length} open pilot lane ends at the outline with no frame lane within 1 m, each with a site or a reason: ${Object.entries(kinds).map(([k, v]) => `${v} ${k}`).join('; ')}`);
  const farEnds = far.filter((f) => f['at'] === 'end').length;
  // the frame links into a piece left out that no bridge link joins: where the piece before ends, and the nearest pilot lane there
  const endOf = new Map<string, [number, number, number]>();
  for (const [id, res] of laneRes) {
    const o = pilot(id).origin;
    for (const l of res.lanes) {
      const n = l.pts.length / 3;
      endOf.set(l.id, [(l.pts[(n - 1) * 3] as number) + o[0], (l.pts[(n - 1) * 3 + 1] as number) + o[1], (l.pts[(n - 1) * 3 + 2] as number) + o[2]]);
    }
  }
  for (const L of frameLanesNear.values()) {
    for (const l of L.lanes) {
      const n = l.pts.length / 3;
      endOf.set(FRAME_LANE_PREFIX + l.id, [(l.pts[(n - 1) * 3] as number) + L.origin[0], (l.pts[(n - 1) * 3 + 1] as number) + L.origin[1], (l.pts[(n - 1) * 3 + 2] as number) + L.origin[2]]);
    }
  }
  const nearestPilot = (p: [number, number, number]): { id: string; d: number; dy: number } => {
    let best = { id: '', d: Infinity, dy: 0 };
    const tx = Math.floor(p[0] / TILE), tz = Math.floor(p[2] / TILE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const L = pLanes.get(`${tx + dx}_${tz + dz}`);
        if (!L) continue;
        for (const l of L.lanes) {
          for (let i = 0; i + 2 < l.pts.length; i += 3) {
            const d = Math.hypot((l.pts[i] as number) + L.origin[0] - p[0], (l.pts[i + 2] as number) + L.origin[2] - p[2]);
            if (d < best.d) best = { id: l.id, d, dy: (l.pts[i + 1] as number) + L.origin[1] - p[1] };
          }
        }
      }
    }
    return best;
  };
  const why = (g: { from: string; to: string; tile: string }): Record<string, unknown> => {
    const e = endOf.get(g.from);
    if (!e) return { ...g, reason: 'the piece before is not in the composite' };
    const np = nearestPilot(e);
    return { ...g, x: r3(e[0]), z: r3(e[2]), nearestPilotLane: np.id, nearestPilotM: r3(np.d), reason: fullPilotFrame.has(g.to) ? `runs on into a full pilot square whose own lanes lie ${np.d.toFixed(2)} m off (${np.id}): the two bakes lay their lanes apart there` : `the piece after lies inside the pilot ground; the nearest pilot lane point is ${np.d.toFixed(2)} m off (${np.id})` };
  };
  log(`[ends] ${openAtOutline.length} open pilot lane ends and starts in the ${boundary.size} tiles at the outline (${ends.length} ends): ${bridgedPilot.size} bridged, ${nearUnbridged} within 1 m of a frame lane but not joined, ${far.length} with no frame lane within 1 m (${farEnds} ends, ${far.length - farEnds} starts), each listed with a site or a reason`);

  // (P2-567) the join carve (frame/rimcarve.ts): the frame road past every bridged end, cut out of the rim tiles' pilot
  // floor and out of the pilot ground region; and the frame barriers across pilot lanes open to a vehicle they stop
  const framePts = new Map<string, [number, number][]>();
  for (const [id, res] of laneRes) for (const l of res.lanes) framePts.set(l.id, planPts(l, pilot(id).origin));
  for (const L of frameLanesNear.values()) for (const l of L.lanes) framePts.set(FRAME_LANE_PREFIX + l.id, planPts(l, L.origin));
  const carveEnds = carveEndsOf(bridges, pilotOpen, framePts);
  const carveTiles = new Set<string>();
  for (const e of carveEnds) for (const [dx, dz] of [[0, 0], ...N8]) carveTiles.add(`${Math.floor(e.x / TILE) + (dx as number)}_${Math.floor(e.z / TILE) + (dz as number)}`);
  const carve = carveOfTiles(carveEnds, [...carveTiles].sort().map((id) => ({
    frame: fTiles.has(id) ? decodeContent(new Uint8Array(fs.readFileSync(path.join(fDir, (fTiles.get(id) as IndexTile).file)))) : null,
    pilot: pTiles.has(id) ? pilot(id) : null,
    pilotIsRim: rimSet.has(id),
  })));
  const carveCount = { faces: newCount(), colliders: newCount(), tiles: 0 };
  const carveOut = (paths: Paths64): Paths64 => (carve.length ? difference(paths, carve, FillRule.NonZero) : paths);
  for (const id of rim) {
    const [x, z] = xz(id);
    const c = carveTile(pilot(id), carve, { minX: x * TILE - 260, maxX: (x + 1) * TILE + 260, minZ: z * TILE - 260, maxZ: (z + 1) * TILE + 260 }, carveCount);
    if (c) pContent.set(id, c);
  }
  const carveM2 = areaM2(carve);
  log(`[carve] ${carveEnds.length} bridged ends: the frame road past them carved through the pilot ground, ${carveM2.toFixed(1)} m2 in ${carve.length} pieces; ${carveCount.tiles} rim tiles' pilot floor cut (faces ${carveCount.faces.cut} cut, ${carveCount.faces.dropped} dropped; colliders ${carveCount.colliders.cut} cut, ${carveCount.colliders.dropped} dropped)`);
  const blockedSites = fs.existsSync(path.join(fDir, 'edges.json'))
    ? blockedEdgeSites(readJson<{ sites: EdgeSiteLite[] }>(path.join(fDir, 'edges.json')).sites, (x, z) => [[0, 0], ...N8].map(([dx, dz]) => pLanes.get(`${x + (dx as number)}_${z + (dz as number)}`)).filter((q) => !!q) as { origin: [number, number, number]; lanes: TileLane[] }[], TILE)
    : new Map<number, string[]>();
  log(`[edges] ${blockedSites.size} frame edge sites stand across pilot lanes open to a vehicle they stop (shut_road_mouth_stops_vehicle; most stand on the pilot ground anyway), never built in the composite`);

  // pass 2: the rim tiles, written; FRAME-19 on them; the frame faces left inside the pilot ground
  if (!opts.dry) {
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
  }
  const raster = new GapRaster(TILE);
  for (const id of rim) raster.addTile(...xz(id));
  for (const id of frameOnlyNear) raster.addTile(...xz(id));
  const addFaces = (c: TileContent): void => {
    for (const m of c.meshes) raster.addMesh('drawn', m.pos, m.idx, c.origin);
    for (const ch of c.colliders) raster.addColliderFaces(ch.faces, c.origin);
  };
  const meshCount: ClipCount = newCount();
  const colCount: ClipCount = newCount();
  const records: Record<string, unknown>[] = [];
  let insideM2 = 0, insideWorst = 0, bytesMax = 0, bytesMaxId = '';
  const rimHash = new Map<string, { hash: string; bytes: number; origin: [number, number, number]; overhangM: number }>();
  const pilotLookAround = (x: number, z: number): FloorLookup => {
    const look = new FloorLookup();
    for (const [dx, dz] of [[0, 0], ...N8]) {
      const n = `${x + dx}_${z + dz}`;
      if (!pTiles.has(n)) continue;
      const c = pilot(n);
      for (const m of c.meshes) look.addMesh(m, c.origin);
    }
    return look;
  };
  const frameLookOf = (meshes: readonly MeshData[], origin: readonly [number, number, number]): FloorLookup => {
    const look = new FloorLookup();
    for (const m of meshes) look.addMesh(m, origin);
    return look;
  };
  const added = new Set<string>();
  const landmarkAt = new Map<string, [number, number, number]>();
  {
    const lmFile = path.join(pDir, 'landmarks.json');
    if (fs.existsSync(lmFile)) for (const l of readJson<{ landmarks: { id: string; pos: [number, number, number] }[] }>(lmFile).landmarks) landmarkAt.set(l.id, l.pos);
  }
  const coord = { places: 0, worstM: 0, badOrigins: [] as string[], off: [] as string[] };
  const joined = new Set<string>(rim);
  // (P2-468) the infra records of the joined squares: the pilot's of a rim tile plus the frame's off the pilot ground
  const infraOf = (dir: string): Record<string, InfraRecs> => (fs.existsSync(path.join(dir, 'infra.json')) ? readJson<{ tiles: Record<string, InfraRecs> }>(path.join(dir, 'infra.json')).tiles : {});
  const pInfra = infraOf(pDir), fInfra = infraOf(fDir);
  const cityInfra: Record<string, InfraRecs> = {};
  const infraCount = { kept: 0, dropped: 0 };
  // (P2-468) the frame edge layer's boxes, strips and labels on the joined squares that stand off the pilot ground
  const edgesFile = path.join(fDir, 'edges.json');
  const edges = fs.existsSync(edgesFile) ? readJson<{ bakeHash: string; boxes: number[][]; strips: { pts: number[]; site?: number }[]; labels: { x: number; z: number; site?: number }[] }>(edgesFile) : null;
  const edgeItems = new Map<string, { kind: 'boxes' | 'strips' | 'labels'; i: number; pts: [number, number][]; site: number }[]>();
  if (edges) {
    const put = (kind: 'boxes' | 'strips' | 'labels', i: number, pts: [number, number][], site: number): void => {
      const [x0, z0] = pts[0] as [number, number];
      const tid = `${Math.floor(x0 / TILE)}_${Math.floor(z0 / TILE)}`;
      if (!edgeItems.has(tid)) edgeItems.set(tid, []);
      (edgeItems.get(tid) as { kind: 'boxes' | 'strips' | 'labels'; i: number; pts: [number, number][]; site: number }[]).push({ kind, i, pts, site });
    };
    edges.boxes.forEach((b, i) => put('boxes', i, [[b[0] as number, b[2] as number]], b[9] ?? -1));
    edges.strips.forEach((st, i) => { const pts: [number, number][] = []; for (let k = 0; k + 2 < st.pts.length; k += 3) pts.push([st.pts[k] as number, st.pts[k + 2] as number]); if (pts.length) put('strips', i, pts, st.site ?? -1); });
    edges.labels.forEach((l, i) => put('labels', i, [[l.x, l.z]], l.site ?? -1));
  }
  const edgesKeep: Record<string, { boxes: number[]; strips: number[]; labels: number[] }> = {};
  const edgeCount = { kept: 0, onPilotGround: 0, acrossPilotLanes: 0 };
  const insideEroded = { m2: 0 };
  const skirtTotal = { lengthM: 0, maxStepM: 0 };
  for (const id of [...rim, ...[...frameOnlyNear].sort()]) {
    const [x, z] = xz(id);
    const isRim = rimSet.has(id);
    const Fc = decodeContent(new Uint8Array(fs.readFileSync(path.join(fDir, (fTiles.get(id) as IndexTile).file))));
    // a frame tile round the pilot is the base of its own square: its faces clipped as a rim tile's are, its lanes whole
    const P: TileContent = isRim ? pilot(id) : { ...Fc, meshes: [], colliders: [], placements: [], lanes: [], pins: [] };
    const ground = isRim ? (regions.get(id) as Paths64) : regionPaths(id);
    const box = { minX: x * TILE - 260, maxX: (x + 1) * TILE + 260, minZ: z * TILE - 260, maxZ: (z + 1) * TILE + 260 };
    // the pilot ground as the pilot baked it decides infra and the edge layer; the frame's faces are cut to it less the carve
    const groundRegion = new Region(ground, box);
    const paths = carveOut(ground);
    const region = carve.length ? new Region(paths, box) : groundRegion;
    const shift: [number, number, number] = [Fc.origin[0] - P.origin[0], Fc.origin[1] - P.origin[1], Fc.origin[2] - P.origin[2]];
    const ri = rimInfra(isRim ? pInfra[id] : undefined, fInfra[id], (px, pz) => groundRegion.at(px, pz));
    if (Object.keys(ri.recs).length) cityInfra[id] = ri.recs;
    const keep = { boxes: [] as number[], strips: [] as number[], labels: [] as number[] };
    for (const it of edgeItems.get(id) ?? []) {
      if (blockedSites.has(it.site)) {
        edgeCount.acrossPilotLanes++;
        continue;
      }
      if (it.pts.every(([px, pz]) => groundRegion.at(px, pz) === 'out')) {
        keep[it.kind].push(it.i);
        edgeCount.kept++;
      } else edgeCount.onPilotGround++;
    }
    edgesKeep[id] = keep;
    infraCount.kept += ri.kept;
    infraCount.dropped += ri.dropped;
    const mc = newCount();
    const frameMeshes: MeshData[] = [];
    for (const m of Fc.meshes) {
      if (PILOT_ONLY_MATS.has(m.material)) continue;
      const k = clipMesh(m, Fc.origin, shift, region, mc);
      if (k) frameMeshes.push(k);
    }
    const cc = newCount();
    const frameCols = clipColliders(Fc.colliders, Fc.origin, shift, region, cc);
    // the frame faces of full pilot neighbours that hang over this square (their frame tile is never streamed):
    // inside this square and outside the pilot ground
    const inSquare = new Region(outsideSquare(x * TILE, z * TILE, (x + 1) * TILE, (z + 1) * TILE, 1000), { minX: x * TILE - 260, maxX: (x + 1) * TILE + 260, minZ: z * TILE - 260, maxZ: (z + 1) * TILE + 260 }, 'in');
    let hung = 0;
    for (const [dx, dz] of N8) {
      const n = `${x + dx}_${z + dz}`;
      if (!pTiles.has(n) || rimSet.has(n) || !fTiles.has(n)) continue;
      const Nc = decodeContent(new Uint8Array(fs.readFileSync(path.join(fDir, (fTiles.get(n) as IndexTile).file))));
      const nShift: [number, number, number] = [Nc.origin[0] - P.origin[0], Nc.origin[1] - P.origin[1], Nc.origin[2] - P.origin[2]];
      const zero: [number, number, number] = [0, 0, 0];
      for (const m of Nc.meshes) {
        if (PILOT_ONLY_MATS.has(m.material)) continue;
        // a mesh with no vertex past its own square cannot reach this one
        let over = false;
        for (let i = 0; i < m.pos.length && !over; i += 3) over = (m.pos[i] as number) < 0 || (m.pos[i] as number) > TILE || (m.pos[i + 2] as number) < 0 || (m.pos[i + 2] as number) > TILE;
        if (!over) continue;
        const sq = clipMesh(m, Nc.origin, zero, inSquare, newCount());
        if (!sq) continue;
        const k = clipMesh(sq, Nc.origin, nShift, region, mc);
        if (k) {
          frameMeshes.push({ ...k, name: `${k.name}@${n}` });
          hung += k.idx.length / 3;
        }
      }
      const sqCols = clipColliders(Nc.colliders, Nc.origin, [0, 0, 0], inSquare, newCount(), '');
      for (const ch of clipColliders(sqCols, Nc.origin, nShift, region, cc)) frameCols.push({ ...ch, name: `${ch.name}@${n}` });
    }
    addCount(meshCount, mc);
    addCount(colCount, cc);
    // frame faces left inside the pilot ground (plan), measured on what is kept
    const kept: Paths64 = [];
    for (const m of frameMeshes) {
      for (let k = 0; k + 2 < m.idx.length; k += 3) {
        const tri = [m.idx[k], m.idx[k + 1], m.idx[k + 2]].map((i) => ({ x: Math.round(((m.pos[(i as number) * 3] as number) + P.origin[0]) * S), y: Math.round(((m.pos[(i as number) * 3 + 2] as number) + P.origin[2]) * S) }));
        const [a, b, c] = tri as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
        const cr = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        if (cr === 0) continue;
        // an upright face (a kerb or wall face) has no ground of its own: kept or dropped whole by its middle
        const [ia, ib, ic] = [m.idx[k] as number, m.idx[k + 1] as number, m.idx[k + 2] as number];
        const ux = (m.pos[ib * 3] as number) - (m.pos[ia * 3] as number), uy = (m.pos[ib * 3 + 1] as number) - (m.pos[ia * 3 + 1] as number), uz = (m.pos[ib * 3 + 2] as number) - (m.pos[ia * 3 + 2] as number);
        const vx = (m.pos[ic * 3] as number) - (m.pos[ia * 3] as number), vy = (m.pos[ic * 3 + 1] as number) - (m.pos[ia * 3 + 1] as number), vz = (m.pos[ic * 3 + 2] as number) - (m.pos[ia * 3 + 2] as number);
        const true3 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if (Math.abs(ux * vz - vx * uz) <= UPRIGHT_SHARE * true3) continue;
        if (cr < 0) tri.reverse();
        kept.push(tri);
      }
    }
    const inter = kept.length && paths.length ? intersect(union(kept, FillRule.NonZero), paths, FillRule.NonZero) : [];
    const overlap = areaM2(inter);
    // what is left once the clip grid's rounding (a strip under 2 mm along the cut) is taken off
    const eroded = inter.length ? areaM2(inflatePaths(inter, -2, JoinType.Miter, EndType.Polygon)) : 0;
    insideM2 += overlap;
    insideEroded.m2 += eroded;
    insideWorst = Math.max(insideWorst, overlap);
    if (!isRim) {
      const changed = mc.cut + mc.dropped + cc.cut + cc.dropped + hung > 0 || skirtAlong(paths, { minX: x * TILE, maxX: (x + 1) * TILE, minZ: z * TILE, maxZ: (z + 1) * TILE }, pilotLookAround(x, z), frameLookOf(frameMeshes, Fc.origin)).runs.length > 0;
      if (!changed) {
        addFaces(Fc);
        added.add(id);
        continue;
      }
      joined.add(id);
    }
    // walls where the two grounds meet at two heights along the pilot ground's edge (rr_no_seam_in_tiles)
    const sk = skirtAlong(paths, { minX: x * TILE, maxX: (x + 1) * TILE, minZ: z * TILE, maxZ: (z + 1) * TILE }, pilotLookAround(x, z), frameLookOf(frameMeshes, P.origin));
    // (P2-468) its own material `skirt`: `retaining` is a kit envelope the game leaves to the infra records, which a seam has none of
    const skm = skirtMesh(sk, P.origin, 'skirt');
    if (skm.mesh) {
      frameMeshes.push(skm.mesh);
      for (let k = 0, part = 0; k < skm.faces.length; k += 600 * 9, part++) frameCols.push({ name: `frame:skirt~${part}`, faces: skm.faces.slice(k, k + 600 * 9) });
    }
    skirtTotal.lengthM += sk.lengthM;
    skirtTotal.maxStepM = Math.max(skirtTotal.maxStepM, sk.maxStepM);
    const frameLanes = isRim
      ? (laneRes.get(id) as ReturnType<typeof clipLanes>).lanes
      : (Fc.lanes ?? []).map((l) => ({ ...l, id: FRAME_LANE_PREFIX + l.id, next: l.next.map((r) => FRAME_LANE_PREFIX + r).filter((r) => !goneIds.has(r)), ...(l.back ? { back: l.back.map((r) => FRAME_LANE_PREFIX + r).filter((r) => !goneIds.has(r)) } : {}) }));
    const content: TileContent = {
      ...P,
      meshes: mergeMeshes(P.meshes, frameMeshes),
      colliders: [...P.colliders, ...frameCols],
      lanes: [...(P.lanes ?? []), ...frameLanes],
    };
    const bytes = encodeT1(content);
    decodeT1(bytes); // the magnitude rule on what is written
    const hash = bytesHash(bytes);
    // (P2-567) how far its faces reach past its square: the city checks (drawn_surface.gd) ask the neighbours that far
    let over = 0;
    for (const m of content.meshes) for (let i = 0; i + 2 < m.pos.length; i += 3) over = Math.max(over, -(m.pos[i] as number), (m.pos[i] as number) - TILE, -(m.pos[i + 2] as number), (m.pos[i + 2] as number) - TILE);
    rimHash.set(id, { hash, bytes: bytes.length, origin: content.origin, overhangM: Math.round(over * 100) / 100 });
    if (bytes.length > bytesMax) {
      bytesMax = bytes.length;
      bytesMaxId = id;
    }
    if (!opts.dry) fs.writeFileSync(path.join(out, `${id}.ktl`), bytes);
    addFaces(content);
    added.add(id);
    // one coordinate system: the square's origin is its north-west corner on the world grid, and the known places of
    // the pilot tile stand where the landmark registry projects them
    if (content.origin[0] !== x * TILE || content.origin[2] !== z * TILE) coord.badOrigins.push(id);
    for (const pin of content.pins ?? []) {
      const want = landmarkAt.get(pin.id.replace(/^lm:/, ''));
      if (!want) continue;
      const d = Math.hypot(content.origin[0] + pin.pos[0] - want[0], content.origin[2] + pin.pos[2] - want[2]);
      coord.places++;
      if (d > 1) coord.off.push(`${pin.id} ${d.toFixed(1)} m (as in the pilot tile)`);
      else coord.worstM = Math.max(coord.worstM, d);
    }
    records.push({ id, set: isRim ? 'rim' : 'framerim', hungFromPilotNeighbours: hung, keptFaces: mc.whole + mc.cut, cutFaces: mc.cut, droppedFaces: mc.dropped, frameKeptM2: Math.round(mc.keptM2), frameInsidePilotM2: Math.round(overlap * 100) / 100, frameInsidePilotErodedM2: Math.round(eroded * 1000) / 1000, lanes: frameLanes.length, bytes: bytes.length });
  }
  // the neighbours' faces that reach into a rim tile (road strips hang over their squares)
  const neighbours = new Set<string>();
  for (const id of [...rim, ...frameOnlyNear]) {
    const [x, z] = xz(id);
    for (const [dx, dz] of N8) {
      const n = `${x + dx}_${z + dz}`;
      if (!added.has(n)) neighbours.add(n);
    }
  }
  for (const n of [...neighbours].sort()) {
    if (pTiles.has(n)) addFaces(pilot(n));
    else if (fTiles.has(n)) addFaces(decodeContent(new Uint8Array(fs.readFileSync(path.join(fDir, (fTiles.get(n) as IndexTile).file)))));
  }
  // the frame set alone on the same squares: a miss of the composite that the frame set has too is a hole of the
  // source bakes (the pilot copies its ground into the frame), not of the join
  const frameRaster = new GapRaster(TILE);
  const sampled = [...rim, ...frameOnlyNear];
  for (const id of sampled) frameRaster.addTile(...xz(id));
  const fNear = new Set<string>();
  for (const id of sampled) {
    const [x, z] = xz(id);
    fNear.add(id);
    for (const [dx, dz] of N8) fNear.add(`${x + dx}_${z + dz}`);
  }
  for (const n of [...fNear].sort()) {
    if (!fTiles.has(n)) continue;
    const c = decodeContent(new Uint8Array(fs.readFileSync(path.join(fDir, (fTiles.get(n) as IndexTile).file))));
    for (const m of c.meshes) frameRaster.addMesh('drawn', m.pos, m.idx, c.origin);
    for (const ch of c.colliders) frameRaster.addColliderFaces(ch.faces, c.origin);
  }
  const edge = readJson<{ polygon: [number, number][] }>(path.join(root, 'harness', 'design', 'map', 'roads', 'edge.json'));
  const ring: P2[] = edge.polygon.map((q) => W(q));
  const inRing = (p: P2): boolean => {
    let ins = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i] as P2, b = ring[j] as P2;
      if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) ins = !ins;
    }
    return ins;
  };
  let gapPoints = 0, gridPoints = 0, notInsideEdge = 0, sourceHoles = 0;
  const gapSites: string[] = [];
  const adj = { squares: 0, gridPoints: 0, misses: 0, sourceHoles: 0, notInsideEdge: 0, sites: [] as string[] };
  for (const id of [...rim, ...[...frameOnlyNear].sort()]) {
    const [x, z] = xz(id);
    const sq: P2[] = [{ x: x * TILE, z: z * TILE }, { x: (x + 1) * TILE, z: z * TILE }, { x: (x + 1) * TILE, z: (z + 1) * TILE }, { x: x * TILE, z: (z + 1) * TILE }];
    const inside = sq.every(inRing);
    // a square the map edge runs through is sampled inside the edge only (the ring cut to the square is not needed:
    // these squares sit in the centre of the map; one that does not is counted and left out)
    if (!inside) {
      if (rimSet.has(id)) notInsideEdge++;
      else adj.notInsideEdge++;
      continue;
    }
    const g = raster.gaps(sq);
    const lackC = raster.lacking(x, z), lackF = frameRaster.lacking(x, z);
    let shared = 0;
    for (const k of lackC) if (lackF.has(k)) shared++;
    if (rimSet.has(id)) {
      sourceHoles += shared;
      gapPoints += g.points;
      gridPoints += g.inside;
      for (const s of g.sites.slice(0, 3)) gapSites.push(`${id} ${s.at[0]}, ${s.at[1]}: ${s.points} ${s.missing}`);
    } else {
      adj.squares++;
      adj.sourceHoles += shared;
      adj.misses += g.points;
      adj.gridPoints += g.inside;
      for (const s of g.sites.slice(0, 2)) adj.sites.push(`${id} ${s.at[0]}, ${s.at[1]}: ${s.points} ${s.missing}`);
    }
  }
  log(`[census] FRAME-19 on the ${adj.squares} frame tiles round the pilot (not rewritten): ${adj.gridPoints} grid points, ${adj.misses} misses, ${adj.misses - adj.sourceHoles} at the join (${adj.sourceHoles} are holes the frame set has itself)${adj.sites.length ? ` (${adj.sites.slice(0, 8).join('; ')})` : ''}`);
  log(`[census] ${rim.length} rim tiles and the frame tiles round the pilot; frame faces cut ${meshCount.cut}, kept whole ${meshCount.whole}, dropped ${meshCount.dropped} (colliders ${colCount.cut} cut, ${colCount.dropped} dropped); frame faces inside the pilot ground ${insideEroded.m2.toFixed(2)} m2 (${insideM2.toFixed(2)} m2 before the clip grid's rounding strip under 2 mm is taken off; worst tile ${insideWorst.toFixed(2)} m2); walls along the outline where the two grounds meet at two heights: ${Math.round(skirtTotal.lengthM)} m, tallest ${skirtTotal.maxStepM.toFixed(2)} m; ${joined.size - rim.length} frame tiles round the pilot written joined too (frame faces of a pilot neighbour hang over them, or theirs over the pilot ground)`);
  log(`[census] FRAME-19 0.5 m sample on the rim tiles: ${gridPoints} grid points, ${gapPoints - sourceHoles} misses at the join (${gapPoints} in all; ${sourceHoles} are holes both source sets have, the pilot's own ground copied into the frame)${gapSites.length ? ` (${gapSites.slice(0, 8).join('; ')})` : ''}; rim tiles not wholly inside the map edge: ${notInsideEdge}; largest rim tile ${bytesMaxId} ${(bytesMax / 1048576).toFixed(2)} MB`);

  // see-through seams at the join (rr_no_seam_in_tiles; `--seams`, about a minute): the composite against the frame
  // set alone on the joined squares
  let seams: Record<string, unknown> | null = null;
  if (opts.seams) {
    const ids = [...new Set([...fTiles.keys(), ...pTiles.keys()])].map((id) => xz(id));
    const only = (x: number, z: number): boolean => joined.has(`${x}_${z}`);
    const load = (dir: (id: string) => string) => (x: number, z: number, mats: string[]) => seamTile(decodeContent(new Uint8Array(fs.readFileSync(dir(`${x}_${z}`)))), mats);
    const compositeFile = (id: string): string => (joined.has(id) ? path.join(out, `${id}.ktl`) : pTiles.has(id) ? path.join(pDir, (pTiles.get(id) as IndexTile).file) : path.join(fDir, (fTiles.get(id) as IndexTile).file));
    const a = scanSeams(ids, TILE, load(compositeFile), undefined, only);
    const b = scanSeams(ids, TILE, load((id) => path.join(fDir, (fTiles.get(id) as IndexTile).file)), undefined, only);
    const c = scanSeams([...pTiles.keys()].map((id) => xz(id)), TILE, load((id) => path.join(pDir, (pTiles.get(id) as IndexTile).file)), undefined, only);
    seams = { composite: { pairs: a.pairs, sites: a.siteCount, first: a.sites.slice(0, 12) }, frameAlone: { pairs: b.pairs, sites: b.siteCount }, pilotAlone: { pairs: c.pairs, sites: c.siteCount } };
    log(`[seams] see-through seam pairs on the ${joined.size} joined squares: composite ${a.pairs} in ${a.siteCount} places; the frame set alone ${b.pairs} in ${b.siteCount}; the pilot set alone ${c.pairs} in ${c.siteCount}${a.sites.length ? ` (${a.sites.slice(0, 6).map((q) => `${q.tile} ${q.at[0]}, ${q.at[1]}: ${q.pairs} ${q.low}/${q.high} ${q.stepM} m`).join('; ')})` : ''}`);
  }

  log(`[coords] ${joined.size} joined squares: origins on the world grid ${joined.size - coord.badOrigins.length} of ${joined.size}${coord.badOrigins.length ? ` (off: ${coord.badOrigins.join(', ')})` : ''}; ${coord.places - coord.off.length} of ${coord.places} known places (landmark pins) at their registry position within ${coord.worstM.toFixed(3)} m${coord.off.length ? `, the others as far off as in the pilot set itself: ${coord.off.join('; ')}` : ''}; east +X, north -Z (tile x grows east, z grows south)`);

  // the composite index
  const ids = [...new Set([...pTiles.keys(), ...fTiles.keys()])].sort((a, b) => {
    const [ax, az] = xz(a), [bx, bz] = xz(b);
    return az - bz || ax - bx;
  });
  const tiles = ids.map((id) => {
    const [x, z] = xz(id);
    if (rimSet.has(id)) {
      const r = rimHash.get(id) as { hash: string; bytes: number; origin: [number, number, number]; overhangM: number };
      return { id, x, z, set: 'rim', file: `tiles_city/${id}.ktl`, bytes: r.bytes, hash: r.hash, origin: r.origin, overhangM: r.overhangM, pilotHash: (pTiles.get(id) as IndexTile).hash, frameHash: fTiles.get(id)?.hash ?? null };
    }
    if (joined.has(id)) {
      const r = rimHash.get(id) as { hash: string; bytes: number; origin: [number, number, number]; overhangM: number };
      return { id, x, z, set: 'framerim', file: `tiles_city/${id}.ktl`, bytes: r.bytes, hash: r.hash, origin: r.origin, overhangM: r.overhangM, pilotHash: null, frameHash: (fTiles.get(id) as IndexTile).hash };
    }
    if (pTiles.has(id)) {
      const t = pTiles.get(id) as IndexTile;
      return { id, x, z, set: 'pilot', file: `tiles/${t.file}`, bytes: t.bytes, hash: t.hash, origin: t.origin, overhangM: t.overhangM ?? 0 };
    }
    const t = fTiles.get(id) as IndexTile;
    return { id, x, z, set: 'frame', file: `tiles_frame/${t.file}`, bytes: t.bytes, hash: t.hash, origin: t.origin, overhangM: t.overhangM ?? 0 };
  });
  const compositeHash = hashText([`pilot:${pIndex.bakeHash}`, `frame:${fIndex.bakeHash}`, ...tiles.map((t) => `${t.id}:${t.set}:${t.hash}`), ...bridges.map((b) => `${b.from}>${b.to}`)].join('\n'));
  const ms = Math.round(performance.now() - t0);
  const census = {
    rimTiles: rim.length, pilotTiles: pTiles.size, frameTiles: tiles.filter((t) => t.set === 'frame').length,
    frameFacesInsidePilotGroundM2: Math.round(insideEroded.m2 * 100) / 100, frameFacesInsidePilotGroundRawM2: Math.round(insideM2 * 100) / 100, frameRimTiles: joined.size - rim.length, frame19: { gridPoints, missesAtTheJoin: gapPoints - sourceHoles, missesInAll: gapPoints, holesOfTheSourceSets: sourceHoles, rimTilesNotInsideEdge: notInsideEdge, sites: gapSites.slice(0, 40), frameTilesRoundThePilot: adj },
    faces: { mesh: meshCount, collider: colCount },
    bridge: { links: bridges.length, worstPlanM: worst.d, worstHeightM: worst.dy, exactCuts: cutsMade.exact, across: { ...across, intoLeftOut: refsIntoGone, ofThemBridged: resolved.length, resolved: across.intoRimPiece + resolved.length, notResolved: intoGone.filter((g) => !resolved.includes(g)).map(why) }, rimPiecesIntoLeftOut: { links: rimRefsGone.length, bridged: rimResolved.length, notResolved: rimRefsGone.filter((g) => !rimResolved.includes(g)).map(why) } },
    pilotEnds: { reviewCount: review.length, review, openAtOutline: openAtOutline.length, bridged: bridgedPilot.size, within1mNotJoined: nearUnbridged, noFrameLaneWithin1m: far.length, ends: farEnds, list: far },
    largestRim: { id: bytesMaxId, bytes: bytesMax },
    coords: coord,
    skirt: { lengthM: Math.round(skirtTotal.lengthM), tallestM: Math.round(skirtTotal.maxStepM * 100) / 100 },
    carve: { ends: carveEnds.length, pieces: carve.length, m2: Math.round(carveM2 * 10) / 10, rimTilesCut: carveCount.tiles, faces: carveCount.faces, colliders: carveCount.colliders },
    seams,
    tiles: records,
  };
  const index = {
    version: 1,
    _doc: 'The composite tile index of the city (P2-552, tools/bake/sources/rimtiles.ts): one entry per 250 m square of the one world grid with its set: `pilot` (game/world/tiles/, the pilot bake byte for byte), `frame` (game/world/tiles_frame/, the whole map bake) `rim` (game/world/tiles_city/, a pilot tile the pilot outline runs through: the pilot tile as it is plus the frame tile clipped to outside the pilot ground) or `framerim` (game/world/tiles_city/, a frame tile next to the pilot: clipped the same way, with the frame faces of its pilot neighbours that hang over its square). Files are relative to game/world/. Lane ids: the two bakes number their strips alike, so the lanes of a frame tile are read with the prefix lanePrefix.frame on every id and link; a rim tile is written with it. bridges: the lane links across the pilot outline, a pilot lane end that a frame piece goes on from and the other way (ends within 0.05 m in plan and height). compositeHash changes when either bake, a rim tile or a bridge changes.',
    stage: 'city', size: TILE, margin: TILE, offset: fIndex.offset,
    pilot: { bakeHash: pIndex.bakeHash }, frame: { bakeHash: fIndex.bakeHash }, compositeHash,
    lanePrefix: { pilot: '', frame: FRAME_LANE_PREFIX, rim: 'as written' },
    tiles, bridges,
  };
  if (!opts.dry) {
    fs.writeFileSync(path.join(out, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
    fs.writeFileSync(path.join(out, 'infra.json'), `${JSON.stringify({ _doc: 'The infrastructure records of the rim and framerim tiles (P2-468, tools/bake/frame/riminfra.ts): a rim tile\'s pilot records plus the frame records off the pilot ground. The game reads the pilot\'s infra.json for pilot tiles and the frame\'s for frame tiles.', version: 1, stage: 'city', compositeHash, kept: infraCount.kept, dropped: infraCount.dropped, tiles: cityInfra })}\n`);
    fs.writeFileSync(path.join(out, 'edges_keep.json'), `${JSON.stringify({ _doc: 'The frame edge layer on the rim and framerim tiles (P2-468): per tile the indices of edges.json boxes, strips and labels that stand off the pilot ground (every plan point outside it). game/world/systems/city_edges.gd draws only these there, all of a frame tile and none of a pilot tile.', version: 1, edgesBakeHash: edges?.bakeHash ?? '', compositeHash, kept: edgeCount.kept, onPilotGround: edgeCount.onPilotGround, acrossPilotLanes: edgeCount.acrossPilotLanes, sitesAcrossPilotLanes: Object.fromEntries(blockedSites), tiles: edgesKeep })}\n`);
    fs.writeFileSync(path.join(out, 'census.json'), `${JSON.stringify({ _doc: 'The census of the last rim tile run (tools/bake/sources/rimtiles.ts).', compositeHash, ms, ...census }, null, 1)}\n`);
  }
  const same = fs.readFileSync(path.join(world, 'tiles.hash'), 'utf8') === hashBefore.pilot && fs.readFileSync(path.join(world, 'tiles_frame.hash'), 'utf8') === hashBefore.frame;
  log(`[edges] the frame edge layer on the joined squares: ${edgeCount.kept} items off the pilot ground kept, ${edgeCount.onPilotGround} on it left out, ${edgeCount.acrossPilotLanes} of sites across pilot lanes left out`);
  log(`[infra] ${Object.keys(cityInfra).length} rim and framerim tiles with infra records: ${infraCount.kept} frame records off the pilot ground kept, ${infraCount.dropped} on it left out`);
  log(`[index] ${tiles.length} squares: ${tiles.filter((t) => t.set === 'pilot').length} pilot, ${rim.length} rim, ${joined.size - rim.length} framerim, ${tiles.filter((t) => t.set === 'frame').length} frame; pilot bake ${pIndex.bakeHash}, frame bake ${fIndex.bakeHash}, composite hash ${compositeHash}; tiles.hash and tiles_frame.hash ${same ? 'unchanged' : 'CHANGED'}; ${ms} ms`);
  return { out, compositeHash, census, ms };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  runRimTiles(root, { dry: process.argv.includes('--dry'), seams: process.argv.includes('--seams') });
}
