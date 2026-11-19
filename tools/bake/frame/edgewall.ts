// No way off the world (P2-241, rule rr_no_way_off_the_world): along the map edge line (roads/edge.json polygon), every
// point where a car can stand (the ground, or a built road on the line or just inside it) has a colliding shape of the
// edge layer across it that stands from under that surface to at least STOP_OVER_M over it: the edge wall, or the
// barrier where a built road crosses the line. A stretch with a surface and nothing across it is a way off the world.
// Pure: the ring, the layer's boxes and the surface heights come in, the open places go out.
import type { P2 } from '../geom.ts';
import type { EdgeBox } from './edges.ts';

/** One sample of the edge line every this many metres. */
export const WALL_STEP_M = 2;
/** A box covers a point this far past its sides in plan (m): less than a walker, far less than a car. */
export const COVER_TOL_M = 0.3;
/** A shape stops a car when it reaches this high over the surface (m)... */
export const STOP_OVER_M = 1.0;
/** ...and its foot is no more than this over the surface (m): a wall hanging over a road is no wall. */
export const FOOT_OVER_M = 0.3;
/** Where the line itself has no surface, the surfaces this far inside it are read (m): a car there drives off an edge. */
export const INSIDE_M = 1.5;

export interface EdgeLeak {
  /** First and last open sample (world metres), the length of the place and the surface height there. */
  from: [number, number];
  to: [number, number];
  lenM: number;
  y: number;
}

export interface EdgeLeakResult {
  samples: number;
  /** Samples with a surface a car stands on. */
  drivable: number;
  open: number;
  openM: number;
  places: EdgeLeak[];
}

const CELL = 20;

/** The materials of the drawn faces a car stands on (the ground, the surfaces beside the roads, the roads, kerbs, track beds). */
export const STAND_MATS: ReadonlySet<string> = new Set(['ground', 'lawn', 'walkway', 'footpath', 'chowk', 'forecourt', 'plot', 'pad', 'bed', 'planter', 'road', 'joint', 'gore', 'parking', 'kerb', 'railbed']);
/** Of those, the faces of a road: a road that crosses the line has its own barrier, and the edge wall never stands in it. */
export const ROAD_MATS: ReadonlySet<string> = new Set(['road', 'joint', 'gore', 'parking']);
/** The face index keeps faces this near the edge line (m). */
export const LINE_BAND_M = 6;
const FCELL = 8;

/**
 * The drawn faces a car stands on, only those near the edge line, read point by point (exact heights, not a raster:
 * the check reads the tiles another way than the layer it checks).
 */
export class LineFaces {
  private readonly band = new Set<string>();
  private readonly cells = new Map<string, number[]>();
  private readonly tri: number[] = [];
  private readonly road: boolean[] = [];

  constructor(ring: readonly P2[]) {
    const r = Math.ceil(LINE_BAND_M / FCELL);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i] as P2;
      const b = ring[(i + 1) % ring.length] as P2;
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(L / (FCELL / 2)));
      for (let k = 0; k <= n; k++) {
        const ci = Math.floor((a.x + ((b.x - a.x) * k) / n) / FCELL);
        const cj = Math.floor((a.z + ((b.z - a.z) * k) / n) / FCELL);
        for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) this.band.add(`${ci + di},${cj + dj}`);
      }
    }
  }

  /** Whether any of the band's cells lie in the square [x0, x1] x [z0, z1] (a tile: skip it when none do). */
  touches(x0: number, z0: number, x1: number, z1: number): boolean {
    for (let i = Math.floor(x0 / FCELL); i <= Math.floor(x1 / FCELL); i++) for (let j = Math.floor(z0 / FCELL); j <= Math.floor(z1 / FCELL); j++) if (this.band.has(`${i},${j}`)) return true;
    return false;
  }

  /** One face in world metres (`road`: a face of a road); kept when it reaches a cell of the band. */
  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, road = false): void {
    const i0 = Math.floor(Math.min(x0, x1, x2) / FCELL);
    const i1 = Math.floor(Math.max(x0, x1, x2) / FCELL);
    const j0 = Math.floor(Math.min(z0, z1, z2) / FCELL);
    const j1 = Math.floor(Math.max(z0, z1, z2) / FCELL);
    let at = -1;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = `${i},${j}`;
        if (!this.band.has(k)) continue;
        if (at < 0) {
          at = this.tri.length / 9;
          this.tri.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
          this.road.push(road);
        }
        const list = this.cells.get(k) ?? [];
        list.push(at);
        this.cells.set(k, list);
      }
    }
  }

  /** The heights of every kept face over (x, z); with `roads` false, of the faces that are not a road's. */
  heights(x: number, z: number, roads = true): number[] {
    const out: number[] = [];
    const T = this.tri;
    for (const f of this.cells.get(`${Math.floor(x / FCELL)},${Math.floor(z / FCELL)}`) ?? []) {
      if (!roads && this.road[f]) continue;
      const o = f * 9;
      const x0 = T[o] as number, y0 = T[o + 1] as number, z0 = T[o + 2] as number;
      const x1 = T[o + 3] as number, y1 = T[o + 4] as number, z1 = T[o + 5] as number;
      const x2 = T[o + 6] as number, y2 = T[o + 7] as number, z2 = T[o + 8] as number;
      const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
      if (Math.abs(den) < 1e-9) continue;
      const a = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
      const b = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
      const c = 1 - a - b;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      out.push(a * y0 + b * y1 + c * y2);
    }
    return out;
  }
}

/** Every colliding box in a plan grid. */
function boxGrid(boxes: readonly EdgeBox[]): Map<string, EdgeBox[]> {
  const g = new Map<string, EdgeBox[]>();
  for (const b of boxes) {
    if (!b.collide) continue;
    const r = Math.hypot(b.w, b.d) / 2 + COVER_TOL_M;
    for (let i = Math.floor((b.x - r) / CELL); i <= Math.floor((b.x + r) / CELL); i++) {
      for (let j = Math.floor((b.z - r) / CELL); j <= Math.floor((b.z + r) / CELL); j++) {
        const k = `${i},${j}`;
        const list = g.get(k) ?? [];
        list.push(b);
        g.set(k, list);
      }
    }
  }
  return g;
}

/** The box stands across (x, z) and from under the surface y to STOP_OVER_M over it. */
export function covers(b: EdgeBox, x: number, z: number, y: number): boolean {
  // local +X runs along (cos yaw, -sin yaw), local +Z along (sin yaw, cos yaw)
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  if (Math.abs(lx) > b.w / 2 + COVER_TOL_M || Math.abs(lz) > b.d / 2 + COVER_TOL_M) return false;
  return b.y <= y + FOOT_OVER_M && b.y + b.h >= y + STOP_OVER_M;
}

/**
 * The open places of the edge line. `surfaces(x, z)`: the heights a car can stand on at that point (the ground, every
 * built road there); none where nothing is (a river, a building, outside the tiles).
 */
export function edgeLeaks(ring: readonly P2[], boxes: readonly EdgeBox[], surfaces: (x: number, z: number) => number[], stepM = WALL_STEP_M): EdgeLeakResult {
  const grid = boxGrid(boxes);
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    area += a.x * b.z - b.x * a.z;
  }
  // inward: the opposite of edgeline.ts outwardAt
  const inSign = area > 0 ? 1 : -1;
  const out: EdgeLeakResult = { samples: 0, drivable: 0, open: 0, openM: 0, places: [] };
  let cur: EdgeLeak | null = null;
  const close = (): void => {
    if (cur) out.places.push({ ...cur, lenM: Math.round(cur.lenM * 10) / 10 });
    cur = null;
  };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 0.01) continue;
    const ux = (b.x - a.x) / L;
    const uz = (b.z - a.z) / L;
    const nx = -uz * inSign;
    const nz = ux * inSign;
    const n = Math.max(1, Math.ceil(L / stepM));
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) * L) / n;
      const x = a.x + ux * t;
      const z = a.z + uz * t;
      out.samples++;
      // the surfaces on the line; where the line has none, those just inside it (a car there drives off an edge)
      let ys = surfaces(x, z).filter((v) => Number.isFinite(v));
      if (!ys.length) ys = surfaces(x + nx * INSIDE_M, z + nz * INSIDE_M).filter((v) => Number.isFinite(v));
      if (!ys.length) {
        close();
        continue;
      }
      out.drivable++;
      const near = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
      const bare = ys.find((y) => !near.some((bx) => covers(bx, x, z, y)));
      if (bare === undefined) {
        close();
        continue;
      }
      out.open++;
      out.openM += L / n;
      const q: [number, number] = [Math.round(x * 100) / 100, Math.round(z * 100) / 100];
      if (cur) {
        (cur as EdgeLeak).to = q;
        (cur as EdgeLeak).lenM += L / n;
      } else cur = { from: q, to: q, lenM: L / n, y: Math.round(bare * 100) / 100 };
    }
  }
  close();
  out.openM = Math.round(out.openM * 10) / 10;
  out.places.sort((p, q) => q.lenM - p.lenM);
  return out;
}
