// The join carve of the rim tiles (P2-567): where a frame road goes on from a pilot lane end at the pilot outline, a
// strip of the pilot's ground (1 to 3 m, sometimes more) lay across the frame road, and the rim clip cut the frame
// road away under it, so the wheels ran on grass at 17 of the 44 bridged links. The carve is the frame road's own
// surface just past each bridged end (a box CARVE_LEN_M along the frame road, CARVE_HALF_M to each side of the lane),
// less the pilot's road surfaces and anything of a full pilot square (never rewritten) or a pilot building. The rim
// tiles' pilot floor faces (ground, plot, kerb tops, footpaths) are cut out of the carve and the pilot ground region
// loses it, so the frame road is drawn and collides there. Also here: the rule that keeps the frame edge layer's
// barriers off pilot lanes open to the vehicles they stop (shut_road_mouth_stops_vehicle at the join). Pure.
import { FillRule, difference, intersect, union, inflatePaths, JoinType, EndType, areaPaths } from 'clipper2-ts';
import type { Path64, Paths64 } from 'clipper2-ts';
import type { MeshData, TileContent, TileLane } from '../tile/codec.ts';
import { CLIP_SCALE, NOT_FLOOR_MATS, PILOT_ONLY_MATS, Region, clipColliders, clipMesh } from './rimtiles.ts';
import type { ClipCount, LaneBridge, LaneEnd } from './rimtiles.ts';

const S = CLIP_SCALE;
/** How far past a bridged end the carve runs along the frame road (m). */
export const CARVE_LEN_M = 30;
/** How far to each side of the bridged lane the carve reaches (m): the lane and the road's edge beyond it. */
export const CARVE_HALF_M = 4;
/** The carve starts this far behind a bridged end, on the pilot's side (m): only the pilot floor beside or past its road end is cut there. */
export const CARVE_BACK_M = 1;
/** Pilot buildings are kept this far clear of the carve (m): their walls stand on its edge otherwise. */
export const CARVE_BUILDING_CLEAR_M = 0.5;
/** A carve piece smaller than this is a sliver of the clip grid and is left out (m2). */
export const CARVE_MIN_M2 = 0.05;
/** The road surfaces a carve is made of (frame) and keeps (pilot). */
export const ROAD_MATS: ReadonlySet<string> = new Set(['road', 'joint', 'gore', 'parking']);

/** Plan triangles (clip grid, counter-clockwise) of a tile's faces whose material passes `keep`; upright faces skipped. */
export function planTriangles(c: TileContent, keep: (mat: string) => boolean, out: Paths64 = []): Paths64 {
  const [ox, oy, oz] = c.origin;
  for (const m of c.meshes) {
    if (!keep(m.material)) continue;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const w = [0, 1, 2].map((q) => {
        const i = (m.idx[k + q] as number) * 3;
        return [(P[i] as number) + ox, (P[i + 1] as number) + oy, (P[i + 2] as number) + oz] as [number, number, number];
      }) as [[number, number, number], [number, number, number], [number, number, number]];
      const [a, b, d] = w;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const plan = ux * vz - vx * uz;
      const true3 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, plan);
      if (Math.abs(plan) <= 0.05 * true3) continue;
      const tri: Path64 = w.map((p) => ({ x: Math.round(p[0] * S), y: Math.round(p[2] * S) }));
      const [ta, tb, tc] = tri as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      const cr = (tb.x - ta.x) * (tc.y - ta.y) - (tc.x - ta.x) * (tb.y - ta.y);
      if (cr === 0) continue;
      if (cr < 0) tri.reverse();
      out.push(tri);
    }
  }
  return out;
}

/**
 * A bridged end in world metres and the plan direction away from the pilot along the frame road; `path` is the frame
 * piece from the end on, away from the pilot (world x, z), so a carve follows a frame road that turns.
 */
export interface CarveEnd { x: number; z: number; ax: number; az: number; path?: [number, number][] }

/** The boxes of one end: the straight box along its direction, and one per segment of its path within `len`. */
export function carveBoxes(e: CarveEnd, len = CARVE_LEN_M, half = CARVE_HALF_M): Paths64 {
  // the straight box starts CARVE_BACK_M behind the end: the pilot's road stops a few cm short of its lane end
  const l = Math.hypot(e.ax, e.az) || 1;
  const out: Paths64 = [carveBox({ ...e, x: e.x - (e.ax / l) * CARVE_BACK_M, z: e.z - (e.az / l) * CARVE_BACK_M }, len + CARVE_BACK_M, half)];
  const p = e.path ?? [];
  let got = 0;
  for (let i = 0; i + 1 < p.length && got < len; i++) {
    const [ax, az] = p[i] as [number, number];
    const [bx, bz] = p[i + 1] as [number, number];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    // each segment's box reaches half a lane width past both its ends, so the boxes overlap at a bend
    out.push(carveBox({ x: ax - ux * half * 0.5, z: az - uz * half * 0.5, ax: ux, az: uz }, Math.min(L, len - got) + half, half));
    got += L;
  }
  return out;
}

/** The box past one bridged end on the clip grid (counter-clockwise). */
export function carveBox(e: CarveEnd, len = CARVE_LEN_M, half = CARVE_HALF_M): Path64 {
  const l = Math.hypot(e.ax, e.az) || 1;
  const ax = e.ax / l, az = e.az / l;
  const nx = -az, nz = ax;
  const pts: [number, number][] = [
    [e.x - nx * half, e.z - nz * half],
    [e.x + ax * len - nx * half, e.z + az * len - nz * half],
    [e.x + ax * len + nx * half, e.z + az * len + nz * half],
    [e.x + nx * half, e.z + nz * half],
  ];
  const p: Path64 = pts.map(([x, z]) => ({ x: Math.round(x * S), y: Math.round(z * S) }));
  if (areaPaths([p]) < 0) p.reverse();
  return p;
}

/**
 * The carve: the frame road (`frameRoad`, plan triangles) inside the boxes past the bridged ends, less `keepOut` (the
 * pilot's road surfaces, the floor of full pilot squares) and the pilot buildings grown by CARVE_BUILDING_CLEAR_M.
 */
export function carvePaths(ends: readonly CarveEnd[], frameRoad: Paths64, keepOut: Paths64, buildings: Paths64): Paths64 {
  if (!ends.length || !frameRoad.length) return [];
  const boxes = union(ends.flatMap((e) => carveBoxes(e)), FillRule.NonZero);
  let c = intersect(union(frameRoad, FillRule.NonZero), boxes, FillRule.NonZero);
  if (keepOut.length) c = difference(c, union(keepOut, FillRule.NonZero), FillRule.NonZero);
  if (buildings.length && c.length) c = difference(c, inflatePaths(union(buildings, FillRule.NonZero), CARVE_BUILDING_CLEAR_M * S, JoinType.Miter, EndType.Polygon), FillRule.NonZero);
  // pieces under CARVE_MIN_M2 are slivers of the clip grid
  return union(c, FillRule.NonZero).filter((p) => Math.abs(areaPaths([p])) >= CARVE_MIN_M2 * S * S);
}

/** Whether a pilot mesh's faces are cut by the carve: its floor, not its roads, paint, buildings or structures. */
export const carvedMaterial = (mat: string): boolean => !ROAD_MATS.has(mat) && !NOT_FLOOR_MATS.has(mat);

/** The vehicles a lane may carry (what a barrier can stop). */
export const VEHICLE_MODES: readonly string[] = ['car', 'auto', 'two_wheeler'];

/** An edge site of the frame edge layer (edges.json `sites`). */
export interface EdgeSiteLite { x: number; y: number; z: number; dir: [number, number]; w: number; stops?: boolean; passes?: string[] }

/**
 * The pilot lanes a barrier of the frame edge layer would stand across while they allow a vehicle the barrier stops:
 * a lane point within the barrier's half width across its line, within ALONG_M along the road and SAME_LEVEL_M in
 * height. The pilot's lane access is the design inside the pilot ground, so such a barrier is not built in the
 * composite (shut_road_mouth_stops_vehicle: posts or a gate only where the road shuts that vehicle).
 */
export function barrierBlocksPilot(site: EdgeSiteLite, lanes: readonly { origin: readonly [number, number, number]; lanes: readonly TileLane[] }[]): string[] {
  if (!site.stops) return [];
  const passes = new Set(site.passes ?? []);
  const l = Math.hypot(site.dir[0], site.dir[1]) || 1;
  const dx = site.dir[0] / l, dz = site.dir[1] / l;
  const hits: string[] = [];
  for (const L of lanes) {
    const [ox, oy, oz] = L.origin;
    for (const lane of L.lanes) {
      const stopped = (lane.modes ?? VEHICLE_MODES).filter((m) => VEHICLE_MODES.includes(m) && !passes.has(m));
      if (!stopped.length) continue;
      const n = lane.pts.length / 3;
      for (let i = 0; i < n; i++) {
        const px = (lane.pts[i * 3] as number) + ox - site.x, py = (lane.pts[i * 3 + 1] as number) + oy - site.y, pz = (lane.pts[i * 3 + 2] as number) + oz - site.z;
        const along = px * dx + pz * dz;
        const across = -px * dz + pz * dx;
        if (!(Math.abs(py) < SAME_LEVEL_M && Math.abs(along) < ALONG_M && Math.abs(across) < site.w / 2)) continue;
        // the lane runs through the barrier's line (along the shut road), not beside it
        const a = Math.max(0, Math.min(i, n - 2));
        const hx = (lane.pts[(a + 1) * 3] as number) - (lane.pts[a * 3] as number), hz = (lane.pts[(a + 1) * 3 + 2] as number) - (lane.pts[a * 3 + 2] as number);
        const hl = Math.hypot(hx, hz);
        if (hl > 1e-6 && Math.abs((hx * dx + hz * dz) / hl) >= THROUGH_DOT) {
          hits.push(`${lane.id} (${stopped.join(' ')})`);
          break;
        }
      }
    }
  }
  return hits;
}
/** A lane counts as under a barrier this far along the road from its line (m): lane points lie up to ~1.6 m apart. */
export const ALONG_M = 2.5;
/** A lane runs through a barrier's line when its heading is this close to the shut road's (cosine). */
export const THROUGH_DOT = 0.7;
/** And this close in height (m). */
export const SAME_LEVEL_M = 2.5;

/** A lane piece's points in plan, world metres. */
export function planPts(l: TileLane, origin: readonly [number, number, number]): [number, number][] {
  const q: [number, number][] = [];
  for (let i = 0; i + 2 < l.pts.length; i += 3) q.push([(l.pts[i] as number) + origin[0], (l.pts[i + 2] as number) + origin[2]]);
  return q;
}

/** The carve ends of the bridges: the bridge point, the way away from the pilot, the frame piece from there on. */
export function carveEndsOf(bridges: readonly LaneBridge[], pilotOpen: readonly LaneEnd[], framePts: ReadonlyMap<string, [number, number][]>): CarveEnd[] {
  const out: CarveEnd[] = [];
  for (const b of bridges) {
    const fromFrame = b.way === 'frame>pilot';
    const e = pilotOpen.find((q) => q.id === (fromFrame ? b.to : b.from) && q.at === (fromFrame ? 'start' : 'end'));
    if (!e) continue;
    const fp = framePts.get(fromFrame ? b.from : b.to);
    const away = fp ? (fromFrame ? [...fp].reverse() : fp) : undefined;
    out.push({ x: b.x, z: b.z, ax: fromFrame ? -e.hx : e.hx, az: fromFrame ? -e.hz : e.hz, ...(away ? { path: away } : {}) });
  }
  return out;
}

/** Triangles with a corner within `m` metres (plan box) of an end. */
const nearEnds = (tris: Paths64, ends: readonly CarveEnd[], m = CARVE_LEN_M + 15): Paths64 =>
  tris.filter((t) => ends.some((e) => t.some((q) => Math.abs(q.x / S - e.x) < m && Math.abs(q.y / S - e.z) < m)));

/**
 * The carve over the squares round the ends: the frame road of their frame tiles; kept out, the pilot's roads (of a
 * rim tile) or the whole pilot floor (a full pilot square, never rewritten), and the pilot buildings.
 */
export function carveOfTiles(ends: readonly CarveEnd[], tiles: readonly { frame: TileContent | null; pilot: TileContent | null; pilotIsRim: boolean }[]): Paths64 {
  const frameRoad: Paths64 = [], keepOut: Paths64 = [], buildings: Paths64 = [];
  for (const t of tiles) {
    if (t.frame) frameRoad.push(...nearEnds(planTriangles(t.frame, (m) => ROAD_MATS.has(m)), ends));
    if (!t.pilot) continue;
    keepOut.push(...nearEnds(planTriangles(t.pilot, t.pilotIsRim ? (m) => ROAD_MATS.has(m) : (m) => !PILOT_ONLY_MATS.has(m) && m !== 'marking' && m !== 'joint'), ends));
    buildings.push(...nearEnds(planTriangles(t.pilot, (m) => PILOT_ONLY_MATS.has(m)), ends));
  }
  return carvePaths(ends, frameRoad, keepOut, buildings);
}

/** A rim tile's pilot content with its floor faces and colliders cut out of the carve; null when the carve misses it. */
export function carveTile(c: TileContent, carve: Paths64, box: { minX: number; maxX: number; minZ: number; maxZ: number }, count: { faces: ClipCount; colliders: ClipCount; tiles: number }): TileContent | null {
  const near = carve.filter((p) => p.some((q) => q.x / S > box.minX && q.x / S < box.maxX && q.y / S > box.minZ && q.y / S < box.maxZ));
  if (!near.length) return null;
  const cr = new Region(near, box);
  const before = count.faces.cut + count.faces.dropped;
  const meshes: MeshData[] = [];
  for (const m of c.meshes) {
    if (!carvedMaterial(m.material)) {
      meshes.push(m);
      continue;
    }
    const k = clipMesh(m, c.origin, [0, 0, 0], cr, count.faces);
    if (k) meshes.push(k);
  }
  if (count.faces.cut + count.faces.dropped === before) return null;
  count.tiles++;
  return { ...c, meshes, colliders: clipColliders(c.colliders, c.origin, [0, 0, 0], cr, count.colliders, '') };
}

/** The frame edge sites that stand across pilot lanes open to a vehicle they stop: site index -> the lanes. */
export function blockedEdgeSites(sites: readonly EdgeSiteLite[], lanesAround: (tx: number, tz: number) => { origin: readonly [number, number, number]; lanes: readonly TileLane[] }[], tile: number): Map<number, string[]> {
  const out = new Map<number, string[]>();
  sites.forEach((st, i) => {
    const L = lanesAround(Math.floor(st.x / tile), Math.floor(st.z / tile));
    if (!L.length) return;
    const hits = barrierBlocksPilot(st, L);
    if (hits.length) out.set(i, hits);
  });
  return out;
}
