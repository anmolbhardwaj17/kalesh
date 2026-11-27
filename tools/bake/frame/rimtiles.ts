// Rim tiles (P2-552, RP-96 review): the pilot tiles whose ground does not fill their square, joined to the frame.
// The city streams two tile sets: the pilot set (game/world/tiles/, the golden corridor, byte for byte) inside the
// pilot outline and the frame set (game/world/tiles_frame/, one bake of the whole map) everywhere else. A tile the
// pilot outline runs through has the pilot's ground on one side of the outline and nothing on the other, while the
// frame's tile of the same square holds the whole square (its own copy of the pilot's roads and buildings inside).
// A rim tile is the pilot tile as it is plus the frame tile's meshes, colliders and lanes clipped to outside the
// pilot ground. Neither source tile is rewritten: the rim tile is a third file, and the composite index names the
// set of every square.
//
// The pilot ground of a square is the plan union of the pilot's floor faces (ground, roads, footpaths and the other
// surfaces a player stands on) of that tile and its eight neighbours (road strips hang over their tile's square),
// with its slivers of holes filled. Every frame face is cut to outside it in plan (clipper2 on the 1/1024 m grid
// the bake snaps every vertex to, so cuts are exact), and a face cut in two keeps its plane, normal and UVs by the
// barycentric weights of the face it came from (what the GPU would draw there anyway). A face that stands upright
// (a wall, a kerb face) is kept or dropped whole by its middle. The frame's buildings, landmarks, facade modules
// and pins are copies of the pilot's (no frame-only tile has any), so a rim tile takes those from the pilot only.
//
// Lanes: lane ids of the two bakes collide (both number strips from 1), so every frame lane id in the composite is
// `f:<id>` (FRAME_LANE_PREFIX; the reader prefixes the lanes of a frame tile, a rim tile is written with it). A
// frame lane piece is cut where it enters the pilot ground; where a pilot lane end lies on it (within BRIDGE_TOL_M in
// plan and height) it is cut exactly at that end, so the two ends meet. The lane bridge lists those meetings: a pilot
// lane end that a frame piece goes on from, and a frame piece end that a pilot lane goes on from. Pure.
import earcut from 'earcut';
import { FillRule, PointInPolygonResult, areaPaths, difference, pointInPolygon, rectClip, union } from 'clipper2-ts';
import type { Path64, Paths64 } from 'clipper2-ts';
import type { ColliderChunk, MeshData, TileContent, TileLane } from '../tile/codec.ts';

/** Clip grid: the bake snaps every world vertex to 1/1024 m, so integer clips at this scale are exact. */
export const CLIP_SCALE = 1024;
/** Frame lane ids in the composite carry this prefix (the two bakes number their strips alike). */
export const FRAME_LANE_PREFIX = 'f:';
/** A pilot lane end and a frame lane end meet when this close in plan and in height (m). */
export const BRIDGE_TOL_M = 0.05;
/** A face whose plan area is under this share of its true area stands upright: kept or dropped whole by its middle. */
export const UPRIGHT_SHARE = 0.05;
/** The frame's copies of the pilot's own content: never taken from the frame in a rim tile. */
export const PILOT_ONLY_MATS: ReadonlySet<string> = new Set(['building', 'landmark', 'landmark_red']);
/** Materials that are not the pilot ground (structures, paint, roofs): left out of the pilot ground's plan. */
export const NOT_FLOOR_MATS: ReadonlySet<string> = new Set([
  'building', 'landmark', 'landmark_red', 'pier', 'barrier', 'retaining', 'skirt', 'fascia', 'abutment', 'underside', 'platform', 'fob', 'bollard', 'wall', 'ceiling', 'marking', 'joint',
]);
/** Collider chunks stay at this size or under (tile/colliders.ts CHUNK_LIMIT). */
export const RIM_CHUNK_LIMIT = 600;

const S = CLIP_SCALE;
const snap = (v: number): number => Math.round(v * S) / S;

/** The plan triangles of a tile's floor faces, world metres on the clip grid, each turned counter-clockwise. */
export function floorTriangles(c: TileContent, out: Paths64 = []): Paths64 {
  const [ox, , oz] = c.origin;
  for (const m of c.meshes) {
    if (NOT_FLOOR_MATS.has(m.material)) continue;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const tri: Path64 = [];
      for (let q = 0; q < 3; q++) {
        const i = (m.idx[k + q] as number) * 3;
        tri.push({ x: Math.round(((P[i] as number) + ox) * S), y: Math.round(((P[i + 2] as number) + oz) * S) });
      }
      const [a, b, d] = tri as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      const cr = (b.x - a.x) * (d.y - a.y) - (d.x - a.x) * (b.y - a.y);
      if (cr === 0) continue;
      if (cr < 0) tri.reverse();
      out.push(tri);
    }
  }
  return out;
}

/** A hole of the pilot ground smaller than this is a sliver between two meshes and is filled (m2). */
export const SLIVER_HOLE_M2 = 0.5;

/**
 * The union of plan triangles, its sliver holes filled (outer rings counter-clockwise, holes clockwise). A larger
 * hole is a place the pilot bake left without ground: the frame's ground fills it.
 */
export function groundUnion(tris: Paths64): Paths64 {
  if (tris.length === 0) return [];
  return union(tris, FillRule.NonZero).filter((p) => areaPaths([p]) > 0 || -areaPaths([p]) >= SLIVER_HOLE_M2 * S * S);
}

/** Plan area of paths on the clip grid, in m2. */
export const areaM2 = (p: Paths64): number => areaPaths(p) / (S * S);

/** Cell states of the region grid. */
const Cell = { Out: 0, In: 1, Edge: 2 } as const;
type Cell = (typeof Cell)[keyof typeof Cell];

/**
 * The pilot ground of one rim tile as a plan region: exact point tests, a 2 m cell grid that says which cells are
 * wholly inside, wholly outside or on its edge, and the region cut to 16 m blocks for the faces on its edge.
 */
export class Region {
  readonly paths: Paths64;
  private readonly boxes: { minX: number; maxX: number; minY: number; maxY: number }[];
  /** +1 for an outer ring, -1 for a hole. */
  private readonly signs: number[];
  private readonly cell = 2;
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly cells: Uint8Array;
  private readonly blockM = 16;
  private readonly blocks = new Map<string, Paths64>();

  private readonly beyond: Cell;

  /**
   * `paths` on the clip grid; the cell grid covers the box minX..maxX, minZ..maxZ (world metres). What lies past the
   * box is `beyond` (outside the region, or inside it for a region that runs on past the box).
   */
  constructor(paths: Paths64, box: { minX: number; maxX: number; minZ: number; maxZ: number }, beyond: 'out' | 'in' = 'out') {
    this.paths = paths;
    this.beyond = beyond === 'in' ? Cell.In : Cell.Out;
    this.signs = paths.map((p) => (areaPaths([p]) >= 0 ? 1 : -1));
    this.boxes = paths.map((p) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const q of p) {
        if (q.x < minX) minX = q.x;
        if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y;
        if (q.y > maxY) maxY = q.y;
      }
      return { minX, maxX, minY, maxY };
    });
    const G = this.cell;
    this.x0 = Math.floor(box.minX / G) * G;
    this.z0 = Math.floor(box.minZ / G) * G;
    this.nx = Math.ceil((box.maxX - this.x0) / G) + 1;
    this.nz = Math.ceil((box.maxZ - this.z0) / G) + 1;
    this.cells = new Uint8Array(this.nx * this.nz);
    // edge cells: every cell a region edge passes through, with its neighbours (conservative)
    const mark = (x: number, z: number): void => {
      const i = Math.floor((x - this.x0) / G);
      const j = Math.floor((z - this.z0) / G);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const a = i + di, b = j + dj;
          if (a >= 0 && b >= 0 && a < this.nx && b < this.nz) this.cells[b * this.nx + a] = Cell.Edge;
        }
      }
    };
    for (const p of paths) {
      for (let k = 0; k < p.length; k++) {
        const a = p[k] as { x: number; y: number };
        const b = p[(k + 1) % p.length] as { x: number; y: number };
        const ax = a.x / S, az = a.y / S, bx = b.x / S, bz = b.y / S;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (G / 2)));
        for (let s = 0; s <= n; s++) mark(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n);
      }
    }
    // the other cells by the parity of the region's crossings of the row through their middles
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + (j + 0.5) * G;
      const zs = z * S;
      const xs: number[] = [];
      for (const p of paths) {
        for (let k = 0, m = p.length - 1; k < p.length; m = k++) {
          const a = p[k] as { x: number; y: number };
          const b = p[m] as { x: number; y: number };
          if (a.y > zs !== b.y > zs) xs.push((((b.x - a.x) * (zs - a.y)) / (b.y - a.y) + a.x) / S);
        }
      }
      xs.sort((p, q) => p - q);
      let c = 0;
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + (i + 0.5) * G;
        while (c < xs.length && (xs[c] as number) < x) c++;
        const k = j * this.nx + i;
        if (this.cells[k] !== Cell.Edge) this.cells[k] = c % 2 === 1 ? Cell.In : Cell.Out;
      }
    }
  }

  /** The state of every cell a plan box touches: 'out', 'in' or 'edge' (mixed or on the edge). */
  boxState(minX: number, minZ: number, maxX: number, maxZ: number): 'out' | 'in' | 'edge' {
    const G = this.cell;
    const i0 = Math.floor((minX - this.x0) / G), i1 = Math.floor((maxX - this.x0) / G);
    const j0 = Math.floor((minZ - this.z0) / G), j1 = Math.floor((maxZ - this.z0) / G);
    let seen = -1;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const st = i < 0 || j < 0 || i >= this.nx || j >= this.nz ? this.beyond : (this.cells[j * this.nx + i] as Cell);
        if (st === Cell.Edge) return 'edge';
        if (seen === -1) seen = st;
        else if (seen !== st) return 'edge';
      }
    }
    return seen === Cell.In ? 'in' : 'out';
  }

  /** Exact test of a world point: 'in', 'out' or 'on' (on the region's edge, on the clip grid). */
  at(x: number, z: number): 'in' | 'out' | 'on' {
    const st = this.boxState(x, z, x, z);
    if (st !== 'edge') return st;
    const pt = { x: Math.round(x * S), y: Math.round(z * S) };
    let wind = 0;
    for (let k = 0; k < this.paths.length; k++) {
      const b = this.boxes[k] as { minX: number; maxX: number; minY: number; maxY: number };
      if (pt.x < b.minX || pt.x > b.maxX || pt.y < b.minY || pt.y > b.maxY) continue;
      const r = pointInPolygon(pt, this.paths[k] as Path64);
      if (r === PointInPolygonResult.IsOn) return 'on';
      if (r === PointInPolygonResult.IsInside) wind += this.signs[k] as number;
    }
    return wind > 0 ? 'in' : 'out';
  }

  /** The region inside the 16 m blocks a plan box touches (the clip paths for a face on the region's edge). */
  near(minX: number, minZ: number, maxX: number, maxZ: number): Paths64 {
    const B = this.blockM;
    const out: Paths64 = [];
    for (let j = Math.floor(minZ / B); j <= Math.floor(maxZ / B); j++) {
      for (let i = Math.floor(minX / B); i <= Math.floor(maxX / B); i++) {
        const key = `${i}_${j}`;
        let got = this.blocks.get(key);
        if (!got) {
          got = rectClip({ left: i * B * S, top: j * B * S, right: (i + 1) * B * S, bottom: (j + 1) * B * S }, this.paths);
          this.blocks.set(key, got);
        }
        for (const p of got) out.push(p);
      }
    }
    return out;
  }
}

/**
 * Everything outside one square, as two U-shaped plan polygons that touch (no hole), out to `pad` metres past it: a
 * region that keeps only what lies inside the square (the frame faces of a pilot neighbour that hang over a rim tile).
 */
export function outsideSquare(x0: number, z0: number, x1: number, z1: number, pad: number): Paths64 {
  const q = (x: number, z: number): { x: number; y: number } => ({ x: Math.round(x * S), y: Math.round(z * S) });
  const xm = (x0 + x1) / 2;
  const X0 = x0 - pad, X1 = x1 + pad, Z0 = z0 - pad, Z1 = z1 + pad;
  // west half: counter-clockwise in (x, z)
  const west: Path64 = [q(X0, Z0), q(xm, Z0), q(xm, z0), q(x0, z0), q(x0, z1), q(xm, z1), q(xm, Z1), q(X0, Z1)];
  const east: Path64 = [q(xm, Z0), q(X1, Z0), q(X1, Z1), q(xm, Z1), q(xm, z1), q(x1, z1), q(x1, z0), q(xm, z0)];
  return [west, east];
}

/** What a clip did to a mesh or collider set (faces of the source, kept whole, cut, dropped). */
export interface ClipCount {
  faces: number;
  whole: number;
  cut: number;
  dropped: number;
  /** Plan area kept and dropped (m2, faces that are not upright). */
  keptM2: number;
  droppedM2: number;
}

export const newCount = (): ClipCount => ({ faces: 0, whole: 0, cut: 0, dropped: 0, keptM2: 0, droppedM2: 0 });

/**
 * The parts of one face outside the region, as plan polygons with their barycentric weights to the face's corners.
 * Returns null when the face is kept whole, [] when it is dropped. Corners in world metres.
 */
export function clipFace(region: Region, c: readonly [number, number, number, number, number, number, number, number, number], count: ClipCount): number[][] | null {
  const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = c;
  count.faces++;
  const plan = ((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)) / 2;
  const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0, vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
  const true3 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2), minZ = Math.min(z0, z1, z2), maxZ = Math.max(z0, z1, z2);
  const st = region.boxState(minX, minZ, maxX, maxZ);
  const pa = Math.abs(plan);
  if (st === 'out') {
    count.whole++;
    count.keptM2 += pa;
    return null;
  }
  if (st === 'in') {
    count.dropped++;
    count.droppedM2 += pa;
    return [];
  }
  if (pa <= UPRIGHT_SHARE * true3 || pa < 1e-6) {
    // upright: whole by its middle (on the edge counts as inside: the pilot has its own walls there)
    const keep = region.at((x0 + x1 + x2) / 3, (z0 + z1 + z2) / 3) === 'out';
    if (keep) count.whole++;
    else count.dropped++;
    return keep ? null : [];
  }
  const tri: Path64 = [
    { x: Math.round(x0 * S), y: Math.round(z0 * S) },
    { x: Math.round(x1 * S), y: Math.round(z1 * S) },
    { x: Math.round(x2 * S), y: Math.round(z2 * S) },
  ];
  const clipP = region.near(minX - 0.01, minZ - 0.01, maxX + 0.01, maxZ + 0.01);
  const rest = clipP.length ? difference([tri], clipP, FillRule.NonZero) : [tri];
  const restA = Math.abs(areaPaths(rest)) / (S * S);
  if (rest.length === 0 || restA < 1e-7) {
    count.dropped++;
    count.droppedM2 += pa;
    return [];
  }
  if (restA >= pa - 1e-7) {
    count.whole++;
    count.keptM2 += pa;
    return null;
  }
  count.cut++;
  count.keptM2 += restA;
  count.droppedM2 += pa - restA;
  return rest.map((p) => p.flatMap((q) => [q.x / S, q.y / S]));
}

/** Barycentric weights of a plan point in a face (plan corners). */
export function bary(x: number, z: number, x0: number, z0: number, x1: number, z1: number, x2: number, z2: number): [number, number, number] {
  const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
  const a = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
  const b = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
  return [a, b, 1 - a - b];
}

/** Triangles of plan polygons (outer rings counter-clockwise on the clip grid, holes the other way). */
function triangulate(polys: number[][]): { flat: number[]; idx: number[] } {
  const outers: { ring: number[]; holes: number[][] }[] = [];
  const holes: number[][] = [];
  const signed = (r: number[]): number => {
    let s = 0;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length;
      s += (r[i] as number) * (r[j + 1] as number) - (r[j] as number) * (r[i + 1] as number);
    }
    return s / 2;
  };
  for (const r of polys) (signed(r) > 0 ? outers.push({ ring: r, holes: [] }) : holes.push(r));
  for (const h of holes) {
    const hx = h[0] as number, hz = h[1] as number;
    const host = outers.find((o) => {
      let inside = false;
      const r = o.ring;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const ax = r[i] as number, az = r[i + 1] as number, bx = r[j] as number, bz = r[j + 1] as number;
        if (az > hz !== bz > hz && hx < ((bx - ax) * (hz - az)) / (bz - az) + ax) inside = !inside;
      }
      return inside;
    });
    if (host) host.holes.push(h);
  }
  const flat: number[] = [];
  const idx: number[] = [];
  for (const o of outers) {
    const base = flat.length / 2;
    const data = [...o.ring];
    const hi: number[] = [];
    for (const h of o.holes) {
      hi.push(data.length / 2);
      data.push(...h);
    }
    for (const k of earcut(data, hi.length ? hi : undefined, 2)) idx.push(base + k);
    flat.push(...data);
  }
  return { flat, idx };
}

/**
 * A frame mesh cut to outside the region and moved to another tile origin (`shift` = frame origin - rim origin).
 * Null when nothing is left.
 */
export function clipMesh(m: MeshData, origin: readonly [number, number, number], shift: readonly [number, number, number], region: Region, count: ClipCount): MeshData | null {
  const [ox, oy, oz] = origin;
  const P = m.pos, N = m.nrm;
  const hasUv = !!(m.uv && m.uv.length), hasUv2 = !!(m.uv2 && m.uv2.length);
  const out: MeshData = { name: m.name, material: m.material, pos: [], nrm: [], idx: [], ...(hasUv ? { uv: [] } : {}), ...(hasUv2 ? { uv2: [] } : {}) };
  const remap = new Map<number, number>();
  const keepOld = (i: number): number => {
    let n = remap.get(i);
    if (n === undefined) {
      n = out.pos.length / 3;
      remap.set(i, n);
      out.pos.push((P[i * 3] as number) + shift[0], (P[i * 3 + 1] as number) + shift[1], (P[i * 3 + 2] as number) + shift[2]);
      out.nrm.push(N[i * 3] as number, N[i * 3 + 1] as number, N[i * 3 + 2] as number);
      if (hasUv) out.uv?.push(m.uv?.[i * 2] as number, m.uv?.[i * 2 + 1] as number);
      if (hasUv2) out.uv2?.push(m.uv2?.[i * 2] as number, m.uv2?.[i * 2 + 1] as number);
    }
    return n;
  };
  for (let k = 0; k + 2 < m.idx.length; k += 3) {
    const ia = m.idx[k] as number, ib = m.idx[k + 1] as number, ic = m.idx[k + 2] as number;
    const w = (i: number): [number, number, number] => [(P[i * 3] as number) + ox, (P[i * 3 + 1] as number) + oy, (P[i * 3 + 2] as number) + oz];
    const [a, b, c] = [w(ia), w(ib), w(ic)];
    const parts = clipFace(region, [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]], count);
    if (parts === null) {
      out.idx.push(keepOld(ia), keepOld(ib), keepOld(ic));
      continue;
    }
    if (parts.length === 0) continue;
    const { flat, idx } = triangulate(parts);
    const sense = Math.sign((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]));
    const base = out.pos.length / 3;
    for (let q = 0; q < flat.length; q += 2) {
      const x = flat[q] as number, z = flat[q + 1] as number;
      const [wa, wb, wc] = bary(x, z, a[0], a[2], b[0], b[2], c[0], c[2]);
      const y = snap(wa * a[1] + wb * b[1] + wc * c[1]);
      out.pos.push(x - ox + shift[0], y - oy + shift[1], z - oz + shift[2]);
      let nx = 0, ny = 0, nz = 0;
      for (const [wt, i] of [[wa, ia], [wb, ib], [wc, ic]] as [number, number][]) {
        nx += wt * (N[i * 3] as number);
        ny += wt * (N[i * 3 + 1] as number);
        nz += wt * (N[i * 3 + 2] as number);
      }
      const nl = Math.hypot(nx, ny, nz) || 1;
      out.nrm.push(nx / nl, ny / nl, nz / nl);
      if (hasUv) {
        const u = m.uv as number[];
        out.uv?.push(wa * (u[ia * 2] as number) + wb * (u[ib * 2] as number) + wc * (u[ic * 2] as number), wa * (u[ia * 2 + 1] as number) + wb * (u[ib * 2 + 1] as number) + wc * (u[ic * 2 + 1] as number));
      }
      if (hasUv2) {
        const u = m.uv2 as number[];
        out.uv2?.push(wa * (u[ia * 2] as number) + wb * (u[ib * 2] as number) + wc * (u[ic * 2] as number), wa * (u[ia * 2 + 1] as number) + wb * (u[ib * 2 + 1] as number) + wc * (u[ic * 2 + 1] as number));
      }
    }
    for (let q = 0; q + 2 < idx.length; q += 3) {
      const p0 = idx[q] as number, p1 = idx[q + 1] as number, p2 = idx[q + 2] as number;
      const s = Math.sign(((flat[p1 * 2] as number) - (flat[p0 * 2] as number)) * ((flat[p2 * 2 + 1] as number) - (flat[p0 * 2 + 1] as number)) - ((flat[p2 * 2] as number) - (flat[p0 * 2] as number)) * ((flat[p1 * 2 + 1] as number) - (flat[p0 * 2 + 1] as number)));
      if (s === 0) continue;
      if (s === sense) out.idx.push(base + p0, base + p1, base + p2);
      else out.idx.push(base + p0, base + p2, base + p1);
    }
  }
  return out.idx.length ? out : null;
}

/** Frame collider chunks cut to outside the region, moved by `shift`, re-chunked to RIM_CHUNK_LIMIT faces. */
export function clipColliders(chunks: readonly ColliderChunk[], origin: readonly [number, number, number], shift: readonly [number, number, number], region: Region, count: ClipCount, prefix = 'frame:'): ColliderChunk[] {
  const [ox, oy, oz] = origin;
  const out: ColliderChunk[] = [];
  for (const ch of chunks) {
    const faces: number[] = [];
    const F = ch.faces;
    for (let k = 0; k + 8 < F.length; k += 9) {
      const c: [number, number, number, number, number, number, number, number, number] = [
        (F[k] as number) + ox, (F[k + 1] as number) + oy, (F[k + 2] as number) + oz,
        (F[k + 3] as number) + ox, (F[k + 4] as number) + oy, (F[k + 5] as number) + oz,
        (F[k + 6] as number) + ox, (F[k + 7] as number) + oy, (F[k + 8] as number) + oz,
      ];
      const parts = clipFace(region, c, count);
      if (parts === null) {
        for (let q = 0; q < 9; q++) faces.push((F[k + q] as number) + (shift[q % 3] as number));
        continue;
      }
      if (parts.length === 0) continue;
      const { flat, idx } = triangulate(parts);
      const sense = Math.sign((c[3] - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (c[5] - c[2]));
      for (let q = 0; q + 2 < idx.length; q += 3) {
        let tri = [idx[q] as number, idx[q + 1] as number, idx[q + 2] as number];
        const [p0, p1, p2] = tri as [number, number, number];
        const s = Math.sign(((flat[p1 * 2] as number) - (flat[p0 * 2] as number)) * ((flat[p2 * 2 + 1] as number) - (flat[p0 * 2 + 1] as number)) - ((flat[p2 * 2] as number) - (flat[p0 * 2] as number)) * ((flat[p1 * 2 + 1] as number) - (flat[p0 * 2 + 1] as number)));
        if (s === 0) continue;
        if (s !== sense) tri = [p0, p2, p1];
        for (const p of tri) {
          const x = flat[p * 2] as number, z = flat[p * 2 + 1] as number;
          const [wa, wb, wc] = bary(x, z, c[0], c[2], c[3], c[5], c[6], c[8]);
          faces.push(x - ox + shift[0], snap(wa * c[1] + wb * c[4] + wc * c[7]) - oy + shift[1], z - oz + shift[2]);
        }
      }
    }
    for (let k = 0, part = 0; k < faces.length; k += RIM_CHUNK_LIMIT * 9, part++) {
      out.push({ name: `${prefix}${ch.name}${part ? `~${part}` : ''}`, faces: faces.slice(k, k + RIM_CHUNK_LIMIT * 9) });
    }
  }
  return out;
}

/** A lane end in world metres: a piece's last point (`end`) or first point (`start`), with its heading in plan. */
export interface LaneEnd {
  id: string;
  at: 'start' | 'end';
  x: number;
  y: number;
  z: number;
  /** Unit heading of travel at that end (plan). */
  hx: number;
  hz: number;
  tile: string;
  kind: 'lane' | 'path';
  both: boolean;
}

/** The ends of a piece (world metres). */
export function pieceEnds(l: TileLane, origin: readonly [number, number, number], tile: string, prefix = ''): LaneEnd[] {
  const p = l.pts;
  const n = p.length / 3;
  if (n < 2) return [];
  const [ox, oy, oz] = origin;
  const pt = (i: number): [number, number, number] => [(p[i * 3] as number) + ox, (p[i * 3 + 1] as number) + oy, (p[i * 3 + 2] as number) + oz];
  const h = (a: [number, number, number], b: [number, number, number]): [number, number] => {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [(b[0] - a[0]) / d, (b[2] - a[2]) / d];
  };
  const s0 = pt(0), s1 = pt(1), e0 = pt(n - 2), e1 = pt(n - 1);
  const hs = h(s0, s1), he = h(e0, e1);
  const both = !!(l.back && l.back.length) || false;
  return [
    { id: prefix + l.id, at: 'start', x: s0[0], y: s0[1], z: s0[2], hx: hs[0], hz: hs[1], tile, kind: l.kind, both },
    { id: prefix + l.id, at: 'end', x: e1[0], y: e1[1], z: e1[2], hx: he[0], hz: he[1], tile, kind: l.kind, both },
  ];
}

/** A cut the lane clip makes exactly at a pilot lane end lying on a frame piece. */
export interface LaneCut {
  /** The pilot end (world metres) and which side of it the frame keeps: after it (the pilot lane ends there and the frame goes on), or before it (the pilot lane starts there). */
  x: number;
  y: number;
  z: number;
  keep: 'after' | 'before';
  hx: number;
  hz: number;
}

/** What the lane clip did. */
export interface LaneClipResult {
  lanes: TileLane[];
  /** Frame ids (prefixed) of pieces wholly inside the pilot ground. */
  dropped: string[];
  /** Frame ids (prefixed) of the source pieces cut, and the new run ids made from them. */
  cut: { id: string; runs: string[] }[];
  /** Exact cuts made at pilot lane ends. */
  exact: number;
}

/**
 * Frame lane pieces cut to outside the region. A pilot lane end that lies on a piece (within BRIDGE_TOL_M in plan and
 * height, heading the same way) cuts it exactly there; elsewhere the piece is cut where it crosses the region's edge.
 * Ids get FRAME_LANE_PREFIX; a piece cut into more than one run keeps its id for the first and `~k` for the others.
 * Links to pieces that are gone are left out (the bridge list joins those ends to the pilot).
 */
export function clipLanes(lanes: readonly TileLane[], origin: readonly [number, number, number], shift: readonly [number, number, number], region: Region, cuts: readonly LaneCut[], gone: (prefixedId: string) => boolean): LaneClipResult {
  const [ox, oy, oz] = origin;
  const res: LaneClipResult = { lanes: [], dropped: [], cut: [], exact: 0 };
  const pre = (id: string): string => FRAME_LANE_PREFIX + id;
  for (const l of lanes) {
    const n = l.pts.length / 3;
    type V = { x: number; y: number; z: number; force?: 'after' | 'before' };
    const v: V[] = [];
    for (let i = 0; i < n; i++) v.push({ x: (l.pts[i * 3] as number) + ox, y: (l.pts[i * 3 + 1] as number) + oy, z: (l.pts[i * 3 + 2] as number) + oz });
    // exact cuts at the pilot lane ends on this piece
    const placed: { seg: number; t: number; c: LaneCut }[] = [];
    for (const c of cuts) {
      let best: { seg: number; t: number; d: number; dy: number } | null = null;
      for (let i = 0; i + 1 < v.length; i++) {
        const a = v[i] as V, b = v[i + 1] as V;
        const dx = b.x - a.x, dz = b.z - a.z;
        const L2 = dx * dx + dz * dz;
        if (L2 < 1e-12) continue;
        const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2));
        const d = Math.hypot(a.x + t * dx - c.x, a.z + t * dz - c.z);
        const dy = Math.abs(a.y + t * (b.y - a.y) - c.y);
        const L = Math.sqrt(L2);
        if (d <= BRIDGE_TOL_M && dy <= BRIDGE_TOL_M && (dx * c.hx + dz * c.hz) / L > 0.7 && (!best || d < best.d)) best = { seg: i, t, d, dy };
      }
      if (best) placed.push({ seg: best.seg, t: best.t, c });
    }
    placed.sort((p, q) => q.seg - p.seg || q.t - p.t);
    for (const p of placed) {
      const at: V = { x: p.c.x, y: p.c.y, z: p.c.z, force: p.c.keep };
      // a cut on a point of the piece replaces it, else it goes between
      const a = v[p.seg] as V, b = v[p.seg + 1] as V;
      if (p.t <= 1e-6 && !a.force) v[p.seg] = at;
      else if (p.t >= 1 - 1e-6 && !b.force) v[p.seg + 1] = at;
      else v.splice(p.seg + 1, 0, at);
    }
    res.exact += placed.length;
    // the crossings of the region's edge, by halving (exact cuts aside)
    const state = (x: number, z: number): boolean => region.at(x, z) === 'out';
    const w: V[] = [v[0] as V];
    for (let i = 0; i + 1 < v.length; i++) {
      const a = v[i] as V, b = v[i + 1] as V;
      if (!a.force && !b.force && state(a.x, a.z) !== state(b.x, b.z)) {
        const sa = state(a.x, a.z);
        let lo = 0, hi = 1;
        for (let k = 0; k < 24; k++) {
          const m = (lo + hi) / 2;
          if (state(a.x + m * (b.x - a.x), a.z + m * (b.z - a.z)) === sa) lo = m;
          else hi = m;
        }
        const t = (lo + hi) / 2;
        w.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) });
      }
      w.push(b);
    }
    // each segment kept or not: outside the region by its middle; next to an exact cut, the pilot's side is dropped
    // and the frame's side kept until the region says otherwise
    const keep: boolean[] = [];
    for (let i = 0; i + 1 < w.length; i++) {
      const a = w[i] as V, b = w[i + 1] as V;
      keep.push(state((a.x + b.x) / 2, (a.z + b.z) / 2));
    }
    for (let i = 0; i < w.length; i++) {
      const f = (w[i] as V).force;
      if (!f) continue;
      // after: segments before the cut belong to the pilot lane, segments after it to the frame
      const [pilotDir, frameDir] = f === 'after' ? [-1, 1] : [1, -1];
      for (let s = pilotDir < 0 ? i - 1 : i; s >= 0 && s < keep.length; s += pilotDir) {
        if (!keep[s]) break;
        keep[s] = false;
        const nb = pilotDir < 0 ? s : s + 1;
        if ((w[nb] as V).force) break;
      }
      for (let s = frameDir > 0 ? i : i - 1; s >= 0 && s < keep.length; s += frameDir) {
        if (keep[s]) break;
        keep[s] = true;
        const nb = frameDir > 0 ? s + 1 : s;
        if ((w[nb] as V).force) break;
      }
    }
    // runs of kept segments
    const runs: V[][] = [];
    let cur: V[] | null = null;
    for (let i = 0; i < keep.length; i++) {
      if (keep[i]) {
        if (!cur) {
          cur = [w[i] as V];
          runs.push(cur);
        }
        cur.push(w[i + 1] as V);
      } else cur = null;
      // an exact cut splits a run
      if (cur && i + 1 < keep.length && (w[i + 1] as V).force) cur = keep[i + 1] ? null : cur;
    }
    const whole = runs.length === 1 && keep.every((k) => k) && placed.length === 0;
    if (runs.length === 0) {
      res.dropped.push(pre(l.id));
      continue;
    }
    const firstKept = keep[0] === true;
    const lastKept = keep[keep.length - 1] === true;
    const ids: string[] = [];
    runs.forEach((r, k) => {
      const id = k === 0 ? pre(l.id) : `${pre(l.id)}~${k}`;
      ids.push(id);
      const hasStart = k === 0 && firstKept;
      const hasEnd = k === runs.length - 1 && lastKept;
      const piece: TileLane = { ...l, id, next: hasEnd ? l.next.map(pre).filter((r2) => !gone(r2)) : [], pts: r.flatMap((p) => [snap(p.x) - ox + shift[0], snap(p.y) - oy + shift[1], snap(p.z) - oz + shift[2]]) };
      if (l.back) piece.back = hasStart ? l.back.map(pre).filter((r2) => !gone(r2)) : [];
      res.lanes.push(piece);
    });
    if (!whole) res.cut.push({ id: pre(l.id), runs: ids });
  }
  return res;
}

/** One link of the lane bridge: `from`'s end meets `to`'s start across the pilot outline. */
export interface LaneBridge {
  from: string;
  to: string;
  /** pilot to frame or frame to pilot. */
  way: 'pilot>frame' | 'frame>pilot';
  x: number;
  y: number;
  z: number;
  dPlanM: number;
  dYM: number;
  tile: string;
}

/**
 * The lane bridge: every open pilot end that a frame piece goes on from, and every frame piece end that an open
 * pilot start goes on from, within BRIDGE_TOL_M in plan and height and heading the same way. Sorted.
 */
export function bridgeLanes(pilotOpen: readonly LaneEnd[], frameEnds: readonly LaneEnd[]): LaneBridge[] {
  const grid = new Map<string, LaneEnd[]>();
  const key = (x: number, z: number): string => `${Math.floor(x)}_${Math.floor(z)}`;
  for (const e of frameEnds) {
    const k = key(e.x, e.z);
    const a = grid.get(k);
    if (a) a.push(e);
    else grid.set(k, [e]);
  }
  const out: LaneBridge[] = [];
  for (const p of pilotOpen) {
    const want = p.at === 'end' ? 'start' : 'end';
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const f of grid.get(key(p.x + dx, p.z + dz)) ?? []) {
          if (f.at !== want) continue;
          const d = Math.hypot(f.x - p.x, f.z - p.z);
          const dy = Math.abs(f.y - p.y);
          if (d > BRIDGE_TOL_M || dy > BRIDGE_TOL_M || f.hx * p.hx + f.hz * p.hz < 0.7) continue;
          const [from, to, way] = p.at === 'end' ? [p.id, f.id, 'pilot>frame' as const] : [f.id, p.id, 'frame>pilot' as const];
          out.push({ from, to, way, x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, z: Math.round(p.z * 1000) / 1000, dPlanM: Math.round(d * 10000) / 10000, dYM: Math.round(dy * 10000) / 10000, tile: p.tile });
        }
      }
    }
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0));
}

/**
 * Merges the frame's clipped meshes into the pilot tile's: a frame mesh of a material the pilot has, with the same
 * vertex arrays, joins the pilot mesh (indices moved on); any other is its own mesh named `frame:<name>`.
 */
export function mergeMeshes(pilot: readonly MeshData[], frame: readonly MeshData[]): MeshData[] {
  const out = pilot.map((m) => ({ ...m, pos: [...m.pos], nrm: [...m.nrm], idx: [...m.idx], ...(m.uv ? { uv: [...m.uv] } : {}), ...(m.uv2 ? { uv2: [...m.uv2] } : {}) }));
  for (const f of frame) {
    const host = out.find((m) => m.material === f.material && !!(m.uv && m.uv.length) === !!(f.uv && f.uv.length) && !!(m.uv2 && m.uv2.length) === !!(f.uv2 && f.uv2.length));
    if (!host) {
      out.push({ ...f, name: `frame:${f.name}` });
      continue;
    }
    const base = host.pos.length / 3;
    for (const v of f.pos) host.pos.push(v);
    for (const v of f.nrm) host.nrm.push(v);
    for (const i of f.idx) host.idx.push(base + i);
    if (f.uv && host.uv) for (const v of f.uv) host.uv.push(v);
    if (f.uv2 && host.uv2) for (const v of f.uv2) host.uv2.push(v);
  }
  return out;
}

