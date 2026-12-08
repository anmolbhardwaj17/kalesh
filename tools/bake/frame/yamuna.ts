// The Yamuna outside the pilot (P2-555): one water sheet over the river channel where the frame's ground is drawn.
// The frame bake has no water features (its ground runs at floodplain height through the channel), so the channel is
// drawn over it, never cut into it: the OSM river polygons through the warp, less the pilot's ground (the pilot draws
// its own water) and less every road, kerb or walk face that lies at or under the water, cut 50 m cells, each cell
// flat at its level, the levels the highest ground under the channel near it plus a lift. Ground colliders stay as
// they are. Pure: tools/bake/sources/yamuna.ts reads the files and writes game/data/river_sheet.json.
//
// Coordinates: game world metres, east +X, north -Z, up +Y. Plan paths are clipper PathsD in (x, z) as (x, y).
import { EndType, FillRule, JoinType, differenceD, inflatePathsD, intersectD, triangulateD, unionD } from 'clipper2-ts';
import type { PathD, PathsD } from 'clipper2-ts';

export const SHEET = {
  /** the side of the cells the sheet is cut to; each cell is flat at its level */
  cellM: 50,
  /** the ground under the channel is sampled every this many metres (plus every ground vertex inside it) */
  sampleM: 5,
  /** the water stands this far over the highest ground sample of its cell's neighbourhood */
  liftM: 0.3,
  /** the neighbourhood of a cell's level, in cells each way: the levels change in steps no shorter than this */
  spreadCells: 2,
  /** a road, kerb or walk face less than this over the water is cut out of the sheet (a bridge deck stands higher) */
  roadClearM: 1.5,
  /** the cut round such a face, metres */
  roadPadM: 0.75,
  /** pieces of the sheet smaller than this are dropped, m2 */
  minPieceM2: 2,
  /** the clipper precision (decimal places) */
  dp: 3,
  /** (P2-1038) within this many metres of the pilot's water at the outline the sheet's level blends to that water's */
  joinRampM: 300,
  /** (P2-1038) the frame ground under the blended sheet is carved this far under the water at the sheet's edge ... */
  carveEdgeM: 0.3,
  /** ... and this far a carveRampM in from the edge */
  carveDeepM: 1.2,
  carveRampM: 12,
  /** (P2-1038) the bank skirt: from the sheet's edge this far out, down to this far under the ground or road there */
  bankM: 2.5,
  bankBelowM: 0.1,
};

/** The tile materials that are the ground the water covers (their highest point under the channel sets its level). */
export const TERRAIN_MATS: ReadonlySet<string> = new Set(['ground', 'plot', 'lawn', 'bed', 'moat']);
/** The tile materials of roads and walks: cut out of the sheet where they lie at or under the water. */
export const ROAD_MATS: ReadonlySet<string> = new Set([
  'road', 'parking', 'joint', 'gore', 'marking', 'kerb', 'footpath', 'median', 'planter', 'walkway', 'chowk', 'forecourt', 'pad', 'platform', 'railbed',
]);

export type Tri3 = [number, number, number, number, number, number, number, number, number];

/** A raster over a box: cell (i, j) covers [x0 + i g, x0 + (i + 1) g) by [z0 + j g, z0 + (j + 1) g). */
export interface Raster {
  x0: number;
  z0: number;
  g: number;
  nx: number;
  nz: number;
}

export function rasterOver(box: [number, number, number, number], g: number): Raster {
  const x0 = Math.floor(box[0] / g) * g, z0 = Math.floor(box[1] / g) * g;
  return { x0, z0, g, nx: Math.ceil((box[2] - x0) / g) + 1, nz: Math.ceil((box[3] - z0) / g) + 1 };
}

export function boxOf(paths: PathsD): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of paths) for (const q of p) { x0 = Math.min(x0, q.x); z0 = Math.min(z0, q.y); x1 = Math.max(x1, q.x); z1 = Math.max(z1, q.y); }
  return [x0, z0, x1, z1];
}

/** 1 for every cell whose centre is inside the paths (even-odd: a union's outer rings and holes), by scanlines. */
export function scanFill(paths: PathsD, r: Raster): Uint8Array {
  const out = new Uint8Array(r.nx * r.nz);
  const rows: number[][] = Array.from({ length: r.nz }, () => []);
  for (const p of paths) {
    for (let k = 0; k < p.length; k++) {
      const a = p[k] as { x: number; y: number }, b = p[(k + 1) % p.length] as { x: number; y: number };
      if (a.y === b.y) continue;
      const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
      const j0 = Math.max(0, Math.ceil((lo - r.z0) / r.g - 0.5)), j1 = Math.min(r.nz - 1, Math.ceil((hi - r.z0) / r.g - 0.5) - 1);
      for (let j = j0; j <= j1; j++) {
        const z = r.z0 + (j + 0.5) * r.g;
        (rows[j] as number[]).push(a.x + ((z - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
  }
  for (let j = 0; j < r.nz; j++) {
    const xs = (rows[j] as number[]).sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil(((xs[k] as number) - r.x0) / r.g - 0.5)), i1 = Math.min(r.nx - 1, Math.ceil(((xs[k + 1] as number) - r.x0) / r.g - 0.5) - 1);
      for (let i = i0; i <= i1; i++) out[j * r.nx + i] = 1;
    }
  }
  return out;
}

/** Calls fn(cell, y) for each cell centre of `r` inside the triangle (plan x, z; y on its plane). */
export function rasterTri(r: Raster, t: Tri3, fn: (k: number, y: number) => void): void {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
  const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(det) < 1e-9) return;
  const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - r.x0) / r.g - 0.5)), i1 = Math.min(r.nx - 1, Math.floor((Math.max(ax, bx, cx) - r.x0) / r.g - 0.5));
  const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - r.z0) / r.g - 0.5)), j1 = Math.min(r.nz - 1, Math.floor((Math.max(az, bz, cz) - r.z0) / r.g - 0.5));
  for (let j = j0; j <= j1; j++) {
    const z = r.z0 + (j + 0.5) * r.g;
    for (let i = i0; i <= i1; i++) {
      const x = r.x0 + (i + 0.5) * r.g;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
      const w = 1 - u - v;
      if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
      fn(j * r.nx + i, u * ay + v * by + w * cy);
    }
  }
}

/**
 * The level of each sheet cell: the highest ground sample in the cells within `spread` of it, plus the lift; NaN for a
 * cell with no ground anywhere near. `high` is the highest ground sample per sheet cell (-Infinity for none).
 */
export function levels(high: Float32Array, r: Raster, spread: number, lift: number): Float32Array {
  const tmp = new Float32Array(high.length).fill(-Infinity);
  for (let j = 0; j < r.nz; j++) {
    for (let i = 0; i < r.nx; i++) {
      let m = -Infinity;
      for (let d = -spread; d <= spread; d++) { const ii = i + d; if (ii >= 0 && ii < r.nx) m = Math.max(m, high[j * r.nx + ii] as number); }
      tmp[j * r.nx + i] = m;
    }
  }
  const out = new Float32Array(high.length);
  for (let j = 0; j < r.nz; j++) {
    for (let i = 0; i < r.nx; i++) {
      let m = -Infinity;
      for (let d = -spread; d <= spread; d++) { const jj = j + d; if (jj >= 0 && jj < r.nz) m = Math.max(m, tmp[jj * r.nx + i] as number); }
      out[j * r.nx + i] = Number.isFinite(m) ? m + lift : NaN;
    }
  }
  return out;
}

/** The plan path of a triangle, counter-clockwise in (x, z) as clipper's (x, y). */
export function triPath(t: Tri3): PathD {
  const p = [{ x: t[0], y: t[2] }, { x: t[3], y: t[5] }, { x: t[6], y: t[8] }];
  const cr = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2]);
  return cr < 0 ? p.reverse() : p;
}

export const areaOf = (p: PathD): number => {
  let s = 0;
  for (let k = 0; k < p.length; k++) { const a = p[k] as { x: number; y: number }, b = p[(k + 1) % p.length] as { x: number; y: number }; s += a.x * b.y - b.x * a.y; }
  return s / 2;
};

/** The region less the cut faces, each grown by `pad` (a union of triangles, so no sliver between two of them). */
export function cutOut(region: PathsD, faces: PathsD, pad: number, dp = SHEET.dp): PathsD {
  if (faces.length === 0) return region;
  const grown = inflatePathsD(unionD(faces, [], FillRule.NonZero, dp), pad, JoinType.Miter, EndType.Polygon, 2, dp);
  return differenceD(region, grown, FillRule.NonZero, dp);
}

export interface SheetMesh {
  /** x, y, z per vertex, world metres */
  pos: number[];
  /** three vertex numbers per triangle, clockwise seen from above (Godot's front face up) */
  idx: number[];
  cells: number;
  areaM2: number;
}

/**
 * The sheet: the region cut to the level cells, each piece triangulated, every vertex at the highest level of the
 * cells whose square holds it (so a vertex two pieces share has one height and every triangle stands at or over its
 * own cell's level), then through `adjust` when given (P2-1038: blended to the pilot's water near the outline).
 * Vertices are shared by position (1 mm). Cells with no level are left dry.
 */
export function sheetMesh(region: PathsD, r: Raster, level: Float32Array, dp = SHEET.dp, minPieceM2 = SHEET.minPieceM2, adjust?: (x: number, z: number, y: number) => number): SheetMesh {
  const out: SheetMesh = { pos: [], idx: [], cells: 0, areaM2: 0 };
  const seen = new Map<string, number>();
  const lv = (i: number, j: number): number => (i < 0 || j < 0 || i >= r.nx || j >= r.nz ? NaN : (level[j * r.nx + i] as number));
  const heightAt = (x: number, z: number): number => {
    const fi = (x - r.x0) / r.g, fj = (z - r.z0) / r.g;
    const i = Math.floor(fi), j = Math.floor(fj);
    let h = lv(i, j);
    const onX = Math.abs(fi - Math.round(fi)) < 1e-6, onZ = Math.abs(fj - Math.round(fj)) < 1e-6;
    const cand: number[] = [];
    if (onX) cand.push(lv(Math.round(fi) - 1, j));
    if (onZ) cand.push(lv(i, Math.round(fj) - 1));
    if (onX && onZ) cand.push(lv(Math.round(fi) - 1, Math.round(fj) - 1));
    for (const c of cand) if (Number.isFinite(c) && !(c <= h)) h = c;
    return h;
  };
  const vert = (x: number, z: number, cellLevel: number): number => {
    const key = `${Math.round(x * 1000)}_${Math.round(z * 1000)}`;
    const have = seen.get(key);
    if (have !== undefined) return have;
    let y = heightAt(x, z);
    if (!Number.isFinite(y)) y = cellLevel;
    // (P2-1038) the level near the pilot's water blends to it
    if (adjust) y = adjust(x, z, y);
    const n = out.pos.length / 3;
    out.pos.push(x, y, z);
    seen.set(key, n);
    return n;
  };
  // 1 km blocks first, so each cell clips a small piece
  const B = Math.max(1, Math.round(1000 / r.g));
  for (let bj = 0; bj < r.nz; bj += B) {
    for (let bi = 0; bi < r.nx; bi += B) {
      const bx0 = r.x0 + bi * r.g, bz0 = r.z0 + bj * r.g, bx1 = bx0 + B * r.g, bz1 = bz0 + B * r.g;
      const block = intersectD(region, [[{ x: bx0, y: bz0 }, { x: bx1, y: bz0 }, { x: bx1, y: bz1 }, { x: bx0, y: bz1 }]], FillRule.NonZero, dp);
      if (block.length === 0) continue;
      for (let j = bj; j < Math.min(r.nz, bj + B); j++) {
        for (let i = bi; i < Math.min(r.nx, bi + B); i++) {
          const L = lv(i, j);
          if (!Number.isFinite(L)) continue;
          const x0 = r.x0 + i * r.g, z0 = r.z0 + j * r.g, x1 = x0 + r.g, z1 = z0 + r.g;
          const piece = intersectD(block, [[{ x: x0, y: z0 }, { x: x1, y: z0 }, { x: x1, y: z1 }, { x: x0, y: z1 }]], FillRule.NonZero, dp);
          const a = piece.reduce((s, p) => s + areaOf(p), 0);
          if (a < minPieceM2) continue;
          const tris = triangulateD(piece, dp).solution;
          let used = false;
          for (const t of tris) {
            if (t.length !== 3) continue;
            const ta = areaOf(t);
            if (Math.abs(ta) < 1e-6) continue;
            const ids = t.map((q) => vert(q.x, q.y, L)) as [number, number, number];
            // up-facing front (Godot clockwise): cross(b - a, c - a).y < 0, i.e. counter-clockwise in (x, z) plan... measured
            const P = out.pos;
            const ax = P[ids[0] * 3] as number, az = P[ids[0] * 3 + 2] as number;
            const ux = (P[ids[1] * 3] as number) - ax, uz = (P[ids[1] * 3 + 2] as number) - az;
            const vx = (P[ids[2] * 3] as number) - ax, vz = (P[ids[2] * 3 + 2] as number) - az;
            const cy = uz * vx - ux * vz;
            if (cy < 0) out.idx.push(ids[0], ids[1], ids[2]);
            else out.idx.push(ids[0], ids[2], ids[1]);
            out.areaM2 += Math.abs(ta);
            used = true;
          }
          if (used) out.cells++;
        }
      }
    }
  }
  return out;
}

/** A plan grid of triangles for overlap queries (bucket side `g` metres). */
export class TriIndex {
  private readonly g: number;
  private readonly cells = new Map<string, number[]>();
  readonly tris: Tri3[] = [];
  constructor(g = 25) {
    this.g = g;
  }
  add(t: Tri3): void {
    const k = this.tris.length;
    this.tris.push(t);
    const g = this.g;
    const i0 = Math.floor(Math.min(t[0], t[3], t[6]) / g), i1 = Math.floor(Math.max(t[0], t[3], t[6]) / g);
    const j0 = Math.floor(Math.min(t[2], t[5], t[8]) / g), j1 = Math.floor(Math.max(t[2], t[5], t[8]) / g);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = `${i}_${j}`; const l = this.cells.get(key); if (l) l.push(k); else this.cells.set(key, [k]); }
  }
  near(x0: number, z0: number, x1: number, z1: number): number[] {
    const g = this.g, got = new Set<number>();
    for (let j = Math.floor(z0 / g); j <= Math.floor(z1 / g); j++) for (let i = Math.floor(x0 / g); i <= Math.floor(x1 / g); i++) for (const k of this.cells.get(`${i}_${j}`) ?? []) got.add(k);
    return [...got];
  }
}

const planOverlapM2 = (a: Tri3, b: Tri3, dp: number): number => intersectD([triPath(a)], [triPath(b)], FillRule.NonZero, dp).reduce((s, p) => s + Math.abs(areaOf(p)), 0);

/**
 * The overlap test (P2-555 acceptance 3): water faces over a road or bridge deck face, i.e. a sheet triangle whose plan
 * overlaps a road face's by more than `minM2` where the face is not at least `clearM` under... over the water: a face
 * lower than the water plus `clearM` (a road the water would drown, or a deck it would touch). Returns the count and
 * the first few places.
 */
export function waterOverRoads(sheet: SheetMesh, roads: TriIndex, clearM: number, minM2 = 0.01, dp = SHEET.dp): { faces: number; at: [number, number][] } {
  const P = sheet.pos;
  let faces = 0;
  const at: [number, number][] = [];
  for (let k = 0; k < sheet.idx.length; k += 3) {
    const t: Tri3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let q = 0; q < 3; q++) { const v = sheet.idx[k + q] as number; t[q * 3] = P[v * 3] as number; t[q * 3 + 1] = P[v * 3 + 1] as number; t[q * 3 + 2] = P[v * 3 + 2] as number; }
    const wy = Math.max(t[1], t[4], t[7]);
    let hit = false;
    for (const rk of roads.near(Math.min(t[0], t[3], t[6]), Math.min(t[2], t[5], t[8]), Math.max(t[0], t[3], t[6]), Math.max(t[2], t[5], t[8]))) {
      const rt = roads.tris[rk] as Tri3;
      if (Math.min(rt[1], rt[4], rt[7]) >= wy + clearM) continue;
      if (planOverlapM2(t, rt, dp) > minM2) { hit = true; break; }
    }
    if (hit) { faces++; if (at.length < 5) at.push([Math.round((t[0] + t[3] + t[6]) / 3), Math.round((t[2] + t[5] + t[8]) / 3)]); }
  }
  return { faces, at };
}

/** Is the plan point inside any of the paths (even-odd)? */
export function inside(paths: PathsD, x: number, z: number): boolean {
  let c = false;
  for (const p of paths) {
    for (let k = 0, m = p.length - 1; k < p.length; m = k++) {
      const a = p[k] as { x: number; y: number }, b = p[m] as { x: number; y: number };
      if ((a.y > z) !== (b.y > z) && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
  }
  return c;
}

/** Plan barycentric height of a triangle at (x, z), or NaN when the point is outside it (tolerance `eps` m2). */
export function triHeight(t: Tri3, x: number, z: number, eps = 1e-9): number {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
  const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(det) < 1e-12) return NaN;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
  const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
  const w = 1 - u - v;
  if (u < -eps || v < -eps || w < -eps) return NaN;
  return u * ay + v * by + w * cy;
}

/** The lowest and highest surface of the indexed triangles at (x, z) (NaN, NaN where none covers it). */
export function heightsAt(ix: TriIndex, x: number, z: number): [number, number] {
  let lo = NaN, hi = NaN;
  for (const k of ix.near(x, z, x, z)) {
    const y = triHeight(ix.tris[k] as Tri3, x, z, 1e-7);
    if (!Number.isFinite(y)) continue;
    if (!(y >= lo)) lo = y;
    if (!(y <= hi)) hi = y;
  }
  return [lo, hi];
}

/** The triangles of a sheet as Tri3 (world metres). */
export function sheetTris(s: { pos: number[]; idx: number[] }): Tri3[] {
  const P = s.pos, out: Tri3[] = [];
  for (let k = 0; k + 2 < s.idx.length; k += 3) {
    const t: Tri3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let q = 0; q < 3; q++) { const v = (s.idx[k + q] as number) * 3; t[q * 3] = P[v] as number; t[q * 3 + 1] = P[v + 1] as number; t[q * 3 + 2] = P[v + 2] as number; }
    out.push(t);
  }
  return out;
}

/**
 * (P2-1038) The pilot's water at the outline: points [x, z, y] on the pilot water's edges that face the frame's
 * channel, every `stepM`. A sheet vertex near one takes its level (joinLevel), so the two waters meet as one.
 */
export class JoinPoints {
  readonly pts: number[] = [];
  private readonly g: number;
  private readonly cells = new Map<string, number[]>();
  constructor(g = 100) {
    this.g = g;
  }
  add(x: number, z: number, y: number): void {
    const k = this.pts.length / 3;
    this.pts.push(x, z, y);
    const key = `${Math.floor(x / this.g)}_${Math.floor(z / this.g)}`;
    const l = this.cells.get(key);
    if (l) l.push(k); else this.cells.set(key, [k]);
  }
  get size(): number {
    return this.pts.length / 3;
  }
  /** The nearest point within `reach`: [distance, its water y], or [Infinity, NaN]. */
  nearest(x: number, z: number, reach: number): [number, number] {
    let best = Infinity, y = NaN;
    const g = this.g;
    for (let j = Math.floor((z - reach) / g); j <= Math.floor((z + reach) / g); j++) {
      for (let i = Math.floor((x - reach) / g); i <= Math.floor((x + reach) / g); i++) {
        for (const k of this.cells.get(`${i}_${j}`) ?? []) {
          const d = Math.hypot((this.pts[k * 3] as number) - x, (this.pts[k * 3 + 1] as number) - z);
          if (d < best && d <= reach) { best = d; y = this.pts[k * 3 + 2] as number; }
        }
      }
    }
    return [best, y];
  }
}

/** (P2-1038) The sheet's level at a point `d` metres from the pilot's water (at `py`): the free level blended to it. */
export function joinLevel(yFree: number, d: number, py: number, rampM = SHEET.joinRampM): number {
  if (!Number.isFinite(d) || !Number.isFinite(py) || d >= rampM) return yFree;
  const t = Math.max(0, d / rampM);
  const w = 1 - t * t * (3 - 2 * t);
  return yFree + (py - yFree) * w;
}

/** (P2-1038) The carved ground's height for a vertex `dIn` metres inside the sheet's edge under water at `water`. */
export function carveTarget(water: number, dIn: number): number {
  const t = Math.min(1, Math.max(0, dIn / SHEET.carveRampM));
  return water - SHEET.carveEdgeM - (SHEET.carveDeepM - SHEET.carveEdgeM) * t;
}

/** Metres from each set cell's centre to the nearest unset cell's centre (a two pass chamfer, 3-4 weights), 0 for unset. */
export function insideDistance(mask: Uint8Array, r: Raster): Float32Array {
  const n = r.nx * r.nz, d = new Float32Array(n);
  const BIG = 1e9;
  for (let k = 0; k < n; k++) d[k] = mask[k] ? BIG : 0;
  const at = (i: number, j: number): number => (i < 0 || j < 0 || i >= r.nx || j >= r.nz ? 0 : (d[j * r.nx + i] as number));
  for (let j = 0; j < r.nz; j++) for (let i = 0; i < r.nx; i++) {
    const k = j * r.nx + i;
    if (!mask[k]) continue;
    d[k] = Math.min(d[k] as number, at(i - 1, j) + 3, at(i, j - 1) + 3, at(i - 1, j - 1) + 4, at(i + 1, j - 1) + 4);
  }
  for (let j = r.nz - 1; j >= 0; j--) for (let i = r.nx - 1; i >= 0; i--) {
    const k = j * r.nx + i;
    if (!mask[k]) continue;
    d[k] = Math.min(d[k] as number, at(i + 1, j) + 3, at(i, j + 1) + 3, at(i + 1, j + 1) + 4, at(i - 1, j + 1) + 4);
  }
  // in cell steps of 3 per cell; the first cell inside is half a cell from the edge
  for (let k = 0; k < n; k++) d[k] = mask[k] ? Math.max(0, ((d[k] as number) / 3 - 0.5) * r.g) : 0;
  return d;
}

/** The edges used by one triangle only: [a, b, the third vertex] as vertex numbers. */
export function boundaryEdges(idx: number[]): [number, number, number][] {
  const seen = new Map<string, [number, number, number] | null>();
  for (let k = 0; k + 2 < idx.length; k += 3) {
    for (let q = 0; q < 3; q++) {
      const a = idx[k + q] as number, b = idx[k + ((q + 1) % 3)] as number, c = idx[k + ((q + 2) % 3)] as number;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      seen.set(key, seen.has(key) ? null : [a, b, c]);
    }
  }
  return [...seen.values()].filter((e): e is [number, number, number] => e !== null);
}

/** Pushes a triangle facing up (Godot clockwise seen from above: the sheet's own winding rule). */
export function pushUp(pos: number[], idx: number[], a: number, b: number, c: number): void {
  const ax = pos[a * 3] as number, az = pos[a * 3 + 2] as number;
  const ux = (pos[b * 3] as number) - ax, uz = (pos[b * 3 + 2] as number) - az;
  const vx = (pos[c * 3] as number) - ax, vz = (pos[c * 3 + 2] as number) - az;
  if (uz * vx - ux * vz < 0) idx.push(a, b, c); else idx.push(a, c, b);
}

export interface BankSkirt {
  /** the bank faces (their own surface: earth, where the edge drops more than 0.1 m to the ground or road) */
  bank: { pos: number[]; idx: number[] };
  /** edges skipped (the join to the pilot's water, the map's edge), skirted flat as water, skirted as bank */
  edges: { skipped: number; water: number; bank: number };
  /** the outer vertices: [x, z, their y, the floor there] for the checks */
  outer: number[];
  /** per skirted edge vertex its strip: [x, y, z at the sheet's edge, x, y, z at the outer edge] */
  strips: number[];
}

/**
 * (P2-1038) The skirt round the sheet's edge: every boundary edge not skipped (`skip(midX, midZ, nx, nz)` with the
 * outward normal) gets a strip `bankM` wide out from it. Its outer edge stands `bankBelowM` under the floor there
 * (`floorAt`: the lowest ground or road face, NaN for none), never over the water. A strip that stays within 0.1 m
 * of the water and has no road under it continues the water (appended to the sheet, sharing its edge vertices); one
 * that drops is a bank in its own surface, so the water meets the ground with no lip and no gap.
 */
export function bankSkirt(sheet: { pos: number[]; idx: number[] }, skip: (x: number, z: number, nx: number, nz: number) => boolean,
  floorAt: (x: number, z: number) => number, roadAt: (x: number, z: number) => boolean, bankM = SHEET.bankM, below = SHEET.bankBelowM): BankSkirt {
  const P = sheet.pos;
  const out: BankSkirt = { bank: { pos: [], idx: [] }, edges: { skipped: 0, water: 0, bank: 0 }, outer: [], strips: [] };
  const edges = boundaryEdges(sheet.idx);
  const norm = new Map<number, [number, number]>();
  const kept: [number, number, number, number][] = [];
  for (const [a, b, c] of edges) {
    const ax = P[a * 3] as number, az = P[a * 3 + 2] as number, bx = P[b * 3] as number, bz = P[b * 3 + 2] as number;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-6) continue;
    let nx = -(bz - az) / len, nz = (bx - ax) / len;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (nx * ((P[c * 3] as number) - mx) + nz * ((P[c * 3 + 2] as number) - mz) > 0) { nx = -nx; nz = -nz; }
    if (skip(mx, mz, nx, nz)) { out.edges.skipped++; continue; }
    kept.push([a, b, nx, nz]);
    for (const v of [a, b]) { const n = norm.get(v) ?? [0, 0]; norm.set(v, [n[0] + nx, n[1] + nz]); }
  }
  // one outer vertex per edge vertex (the mean of its edges' normals), so the strips close at the corners
  const outerOf = new Map<number, [number, number, number]>();
  for (const [v, n] of norm) {
    const l = Math.hypot(n[0], n[1]) || 1;
    const x = (P[v * 3] as number) + (n[0] / l) * bankM, z = (P[v * 3 + 2] as number) + (n[1] / l) * bankM;
    const wy = P[v * 3 + 1] as number, f = floorAt(x, z);
    const y = Number.isFinite(f) ? Math.min(wy, f - below) : wy;
    outerOf.set(v, [x, y, z]);
    out.outer.push(x, z, y, f);
    out.strips.push(P[v * 3] as number, wy, P[v * 3 + 2] as number, x, y, z);
  }
  const sheetOuter = new Map<number, number>();
  for (const [a, b] of kept) {
    const oa = outerOf.get(a) as [number, number, number], ob = outerOf.get(b) as [number, number, number];
    const ya = P[a * 3 + 1] as number, yb = P[b * 3 + 1] as number;
    const flat = ya - oa[1] <= 0.1 && yb - ob[1] <= 0.1 && !roadAt(oa[0], oa[2]) && !roadAt(ob[0], ob[2]) && !roadAt((oa[0] + ob[0]) / 2, (oa[2] + ob[2]) / 2);
    if (flat) {
      const id = (v: number, o: [number, number, number]): number => {
        const have = sheetOuter.get(v);
        if (have !== undefined) return have;
        const n = P.length / 3;
        P.push(o[0], o[1], o[2]);
        sheetOuter.set(v, n);
        return n;
      };
      const a2 = id(a, oa), b2 = id(b, ob);
      pushUp(P, sheet.idx, a, b, b2);
      pushUp(P, sheet.idx, a, b2, a2);
      out.edges.water++;
    } else {
      const B = out.bank.pos, n = B.length / 3;
      B.push(P[a * 3] as number, ya, P[a * 3 + 2] as number, P[b * 3] as number, yb, P[b * 3 + 2] as number, ob[0], ob[1], ob[2], oa[0], oa[1], oa[2]);
      pushUp(B, out.bank.idx, n, n + 1, n + 2);
      pushUp(B, out.bank.idx, n, n + 2, n + 3);
      out.edges.bank++;
    }
  }
  return out;
}

export { unionD, intersectD, differenceD };
