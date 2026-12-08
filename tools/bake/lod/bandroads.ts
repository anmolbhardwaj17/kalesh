// The roads of the backdrop band painted on its ground (P2-1028, ROAD_RULES.md section 19.3: "0 to 600 m: ... Roads
// are painted on the ground"; P2-1020 named them "lines in the P2-1019 class map"). Pure: build.ts gives it the band's
// main roads (sources/ringbuildings.ts readRingRoads, through the warp's inverse, world metres) and the skirt cells'
// meshes (band.ts bandMesh); each road is cut into pieces of at most ROAD_STEP_M, a piece is kept where its middle is
// on the band's drawn ground and not on water (a river bridge is the band blocks' deck), and the kept pieces are added
// as flat ribbons to the mesh of the skirt cell their middle lies in: no new draw, one draw per skirt cell kept.
// The ribbon stands ROAD_LIFT_M over the skirt's own triangles (SurfaceIndex: the drawn surface, not the height rule,
// whose nearest edge point jumps between cells), in the far tiles' road tone, so a road reads the same either side.
// Positions: world metres (x east, z south; y up). No mirror.

import { quad } from './farlod.ts';
import type { FarMesh } from './farlod.ts';

type P2 = [number, number];
type V3 = [number, number, number];

/** the far tiles' road tone (farlod.ts KIND_RGB[KIND_ROAD]); never the bare ground key 152,140,112 */
export const ROAD_RGB: V3 = [72, 72, 76];
/** runways a shade lighter (concrete and rubber, the far runway reads as a strip) */
export const RUNWAY_RGB: V3 = [92, 90, 88];
/** a painted road stands this far over the band ground (no depth fight with it, the ground's creases stay under) */
export const ROAD_LIFT_M = 0.5;
/** a road line is cut into pieces of at most this length, each kept or left out on its own */
export const ROAD_STEP_M = 25;
export const ROAD_MIN_W_M = 6;
export const LANE_W_M = 3.5;
export const RUNWAY_W_M = 45;
/** a mitre at a bend is held to this many half widths */
const MITRE_MAX = 2;

/** One band road as build.ts hands it over: its line in world metres [x, z], its width, a bridge flag. */
export interface BandRoad {
  line: P2[];
  width: number;
  cls: string;
  bridge: boolean;
}

/** The carriageway width of an OSM road of the band: its lanes (or the class's default) times LANE_W_M; a runway RUNWAY_W_M. */
export function roadWidth(cls: string, lanes: number | null, oneway: boolean): number {
  if (cls === 'runway') return RUNWAY_W_M;
  const n = lanes && lanes > 0 ? lanes : cls === 'motorway' || cls === 'trunk' ? (oneway ? 3 : 4) : cls.endsWith('_link') ? 1 : 2;
  return Math.max(ROAD_MIN_W_M, n * LANE_W_M);
}

/** One kept piece: its two ends and their side offsets (half width along the mitred normal). */
export interface RoadPiece {
  a: P2;
  b: P2;
  sa: P2;
  sb: P2;
  rgb: V3;
}

/** The line cut so no segment is longer than `step` (the end points kept). */
export function densify(line: readonly P2[], step = ROAD_STEP_M): P2[] {
  const out: P2[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i] as P2, b = line[i + 1] as P2;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  if (line.length) out.push([...(line[line.length - 1] as P2)]);
  // drop repeated points (a zero length segment has no normal)
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - (out[i - 1] as P2)[0], p[1] - (out[i - 1] as P2)[1]) > 1e-6);
}

/**
 * The band's road pieces per 1 km file cell key ("cx_cz" of `cell` metres): every road densified to ROAD_STEP_M, a
 * piece kept where `keep(road, x, z)` says at its middle. The side offsets are mitred at each inner point so
 * neighbouring pieces meet edge to edge.
 */
export function roadPieces(roads: readonly BandRoad[], keep: (r: BandRoad, x: number, z: number) => boolean, cell: number): Map<string, RoadPiece[]> {
  const out = new Map<string, RoadPiece[]>();
  for (const r of roads) {
    const p = densify(r.line);
    if (p.length < 2) continue;
    const half = r.width / 2;
    // the unit left normal of each segment
    const nrm: P2[] = [];
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i] as P2, b = p[i + 1] as P2;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      nrm.push([-(b[1] - a[1]) / l, (b[0] - a[0]) / l]);
    }
    const side: P2[] = p.map((_, i) => {
      const n0 = nrm[Math.max(0, i - 1)] as P2, n1 = nrm[Math.min(nrm.length - 1, i)] as P2;
      let mx = n0[0] + n1[0], mz = n0[1] + n1[1];
      const ml = Math.hypot(mx, mz);
      if (ml < 1e-6) { mx = n1[0]; mz = n1[1]; } else { mx /= ml; mz /= ml; }
      const c = Math.max(1 / MITRE_MAX, mx * n1[0] + mz * n1[1]);
      return [(mx * half) / c, (mz * half) / c];
    });
    const rgb = r.cls === 'runway' ? RUNWAY_RGB : ROAD_RGB;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i] as P2, b = p[i + 1] as P2;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (!keep(r, mx, mz)) continue;
      const k = `${Math.floor(mx / cell)}_${Math.floor(mz / cell)}`;
      let list = out.get(k);
      if (!list) { list = []; out.set(k, list); }
      list.push({ a, b, sa: side[i] as P2, sb: side[i + 1] as P2, rgb });
    }
  }
  return out;
}

/** The drawn surface of a set of meshes (their triangles in world metres), bucketed for a height lookup. */
export class SurfaceIndex {
  private readonly b: number;
  private readonly tris: number[] = [];
  private readonly grid = new Map<string, number[]>();
  constructor(bucket = 50) {
    this.b = bucket;
  }

  /** Adds a mesh at its origin (every triangle, as the game draws it). */
  add(m: FarMesh, origin: V3): void {
    for (let t = 0; t + 2 < m.idx.length; t += 3) {
      const id = this.tris.length / 9;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let c = 0; c < 3; c++) {
        const v = (m.idx[t + c] as number) * 3;
        const x = (m.pos[v] as number) + origin[0], y = (m.pos[v + 1] as number) + origin[1], z = (m.pos[v + 2] as number) + origin[2];
        this.tris.push(x, y, z);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      for (let j = Math.floor(z0 / this.b); j <= Math.floor(z1 / this.b); j++) for (let i = Math.floor(x0 / this.b); i <= Math.floor(x1 / this.b); i++) {
        const k = `${i}_${j}`;
        const l = this.grid.get(k);
        if (l) l.push(id); else this.grid.set(k, [id]);
      }
    }
  }

  /** The highest drawn surface at (x, z), null where no triangle covers it. */
  y(x: number, z: number): number | null {
    const l = this.grid.get(`${Math.floor(x / this.b)}_${Math.floor(z / this.b)}`);
    if (!l) return null;
    let best: number | null = null;
    for (const id of l) {
      const o = id * 9, T = this.tris;
      const ax = T[o] as number, ay = T[o + 1] as number, az = T[o + 2] as number;
      const bx = T[o + 3] as number, by = T[o + 4] as number, bz = T[o + 5] as number;
      const cx = T[o + 6] as number, cy = T[o + 7] as number, cz = T[o + 8] as number;
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const yy = u * ay + v * by + w * cy;
      if (best === null || yy > best) best = yy;
    }
    return best;
  }
}

/**
 * Adds a cell's road pieces to its mesh as flat ribbons facing up, each corner ROAD_LIFT_M over the drawn surface
 * (`surf`, else `fallback` where no band triangle lies under it: a corner over a map tile). Returns the triangles added.
 */
export function addRoads(m: FarMesh, pieces: readonly RoadPiece[], surf: (x: number, z: number) => number | null, fallback: (x: number, z: number) => number, origin: V3): number {
  const before = m.idx.length;
  const [ox, oy, oz] = origin;
  const at = (x: number, z: number): V3 => [x - ox, (surf(x, z) ?? fallback(x, z)) + ROAD_LIFT_M - oy, z - oz];
  for (const p of pieces) {
    quad(m, [
      at(p.a[0] + p.sa[0], p.a[1] + p.sa[1]),
      at(p.b[0] + p.sb[0], p.b[1] + p.sb[1]),
      at(p.b[0] - p.sb[0], p.b[1] - p.sb[1]),
      at(p.a[0] - p.sa[0], p.a[1] - p.sa[1]),
    ], [0, 1, 0], p.rgb);
  }
  return (m.idx.length - before) / 3;
}
