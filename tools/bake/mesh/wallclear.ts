// Walls clear of other roads (P2-191, the grey test's drive): a wall of a structure never stands in the face of a
// road of another level. Found at the Cyber City underpasses of the frame bake: an underpass ramp drawn 3 to 5 m from
// a road at grade runs under that road's face, and its cut wall, whose top follows the ground and a parapet, stood
// 0.6 to 0.8 m up through the road at grade as a collider across its carriageway.
//
// The rule (used by structures.ts when it builds a cut's side walls): where a face of another piece holds the wall's
// plan line and that face's surface lies inside the wall's height, the wall stops at that surface (it becomes the
// retaining wall between the two roads and carries no parapet there); where that surface is at or under the wall's
// foot, there is no wall. A wall that guards a real drop next to open ground keeps its parapet.
//
// A deck's or a fill's edge (its barrier and its side face) that stands in the face of another road is left out: the two
// roads touch there, as the two carriageways of one deck do where they share an edge.
//
// The check (the bake gate, mesh checks `walls`): every wall line of the mesh, sampled every half metre just inside
// the edge it stands on and inside its parapet, against every face of another piece there; a wall that rises through
// that face's surface is a conflict. Pure.
import { PARAPET_WIDTH_M } from './structures.ts';
import type { FaceGrid, KitEdge, KitWall } from './structures.ts';
import type { FaceSet } from './faces.ts';
import { heightAt, inFace } from './portal.ts';

/**
 * A wall whose foot is lower than this over a road surface stands in that road (m): a bumper hits it. A structure that
 * hangs higher but under the headroom is a short clearance, which the elevation checks count (elevation.clearances).
 */
export const BUMPER_M = 0.5;
/** A wall top this close over a surface counts as flush with it: a lip a wheel rolls over (m). */
export const FLUSH_M = 0.05;

/** A wall segment between two stations in plan: its foot line from a to b, the outward normal, and its foot and top heights at both ends. */
export interface WallSpan {
  piece: number;
  a: readonly [number, number];
  b: readonly [number, number];
  out: readonly [number, number];
  lo: readonly [number, number];
  hi: readonly [number, number];
}

interface Sample {
  x: number;
  z: number;
  lo: number;
  hi: number;
}

/** Points of a wall's footprint every half metre along it at the lateral offsets, with the wall's foot and top there. */
export function wallSamples(w: WallSpan, offsets: readonly number[]): Sample[] {
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const n = Math.max(2, Math.ceil(len / 0.5));
  const out: Sample[] = [];
  for (let k = 0; k <= n; k++) {
    // 2 percent in from each end: a point on a corner both neighbours share is in neither
    const t = 0.02 + (0.96 * k) / n;
    const x = w.a[0] + (w.b[0] - w.a[0]) * t;
    const z = w.a[1] + (w.b[1] - w.a[1]) * t;
    const lo = w.lo[0] + (w.lo[1] - w.lo[0]) * t;
    const hi = w.hi[0] + (w.hi[1] - w.hi[0]) * t;
    for (const o of offsets) out.push({ x: x + w.out[0] * o, z: z + w.out[1] * o, lo, hi });
  }
  return out;
}

/**
 * Lateral offsets (along the outward normal) of the samples of a lowered wall: just inside its own road's edge (a face
 * of another piece there runs under or over the wall line) and inside its parapet, which stands outside the edge.
 */
export const cutOffsets = (): number[] => [-0.05, PARAPET_WIDTH_M / 2];
/** A deck's or fill's edge: the outer face (fascia, retaining wall) stands on the edge and the barrier inside it. */
export const edgeOffsets = (): number[] => [-0.05, -(PARAPET_WIDTH_M - 0.03)];
// (functions, not constants: structures.ts imports this module and this module reads its PARAPET_WIDTH_M)

export interface ForeignSurface {
  face: number;
  y: number;
  x: number;
  z: number;
  lo: number;
  hi: number;
}

/**
 * The surfaces of faces of other pieces under the wall's footprint that the wall would stand in: at a sample, the
 * wall's foot is under (or less than BUMPER_M over) the surface and its top more than FLUSH_M over it.
 */
export function surfacesInSpan(fs: FaceSet, grid: FaceGrid, w: WallSpan, offsets: readonly number[]): ForeignSurface[] {
  const pts = wallSamples(w, offsets);
  if (!pts.length) return [];
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    z0 = Math.min(z0, p.z);
    x1 = Math.max(x1, p.x);
    z1 = Math.max(z1, p.z);
  }
  const near = grid.near(x0, z0, x1, z1).filter((f) => fs.piece[f] !== w.piece);
  if (!near.length) return [];
  const out: ForeignSurface[] = [];
  for (const f of near) {
    for (const p of pts) {
      if (p.hi - p.lo < FLUSH_M || !inFace(fs, f, p.x, p.z)) continue;
      const y = heightAt(fs, f, p.x, p.z);
      if (p.hi > y + FLUSH_M && p.lo < y + BUMPER_M) out.push({ face: f, y, x: p.x, z: p.z, lo: p.lo, hi: p.hi });
    }
  }
  return out;
}

/**
 * The tops of a lowered wall segment by the rule, or null when it stands in no other road: capped at the lowest
 * surface of another road it rises into (never under its foot); where a capped wall still stands in a road (the
 * surface is at or under the wall's foot somewhere along it), no wall: the tops come back at the foot.
 */
export function ruleTops(fs: FaceSet, grid: FaceGrid, w: WallSpan): [number, number] | null {
  const hits = surfacesInSpan(fs, grid, w, cutOffsets());
  if (!hits.length) return null;
  const cap = Math.min(...hits.map((h) => h.y));
  const tops: [number, number] = [Math.max(w.lo[0], Math.min(w.hi[0], cap)), Math.max(w.lo[1], Math.min(w.hi[1], cap))];
  if (!surfacesInSpan(fs, grid, { ...w, hi: tops }, cutOffsets()).length) return tops;
  return [w.lo[0], w.lo[1]];
}

export interface WallConflict {
  strip: number;
  station: number;
  side: 'L' | 'R';
  kind: string;
  /** Block metres of the first sample in the face, the face's surface there and the wall's span. */
  x: number;
  z: number;
  surfaceY: number;
  wallBottom: number;
  wallTop: number;
  /** The other piece: a strip number, or strips + junction number. */
  other: number;
}

export interface WallCheck {
  /** Wall segments tested (lowered walls and deck or fill edges). */
  tested: number;
  conflicts: number;
  /** Conflicts by wall kind (cut, tunnel, deck, fill). */
  byKind: Record<string, number>;
  list: WallConflict[];
}

/** The gate: every wall segment of the structures against the faces of other pieces under and beside it. */
export function checkWallsClear(fs: FaceSet, grid: FaceGrid, walls: readonly KitWall[], edges: readonly KitEdge[]): WallCheck {
  const out: WallCheck = { tested: 0, conflicts: 0, byKind: {}, list: [] };
  const test = (strip: number, station: number, side: 'L' | 'R', kind: string, w: WallSpan, offsets: readonly number[]): void => {
    out.tested++;
    const hits = surfacesInSpan(fs, grid, w, offsets);
    if (!hits.length) return;
    out.conflicts++;
    out.byKind[kind] = (out.byKind[kind] ?? 0) + 1;
    const h = hits[0] as ForeignSurface;
    if (out.list.length < 200) out.list.push({ strip, station, side, kind, x: r2(h.x), z: r2(h.z), surfaceY: r2(h.y), wallBottom: r2(h.lo), wallTop: r2(h.hi), other: fs.piece[h.face] as number });
  };
  // a lowered wall stands from the road edge up to its top (a roofed one ends at the ceiling); a deck's fascia or a
  // fill's retaining wall from its foot up to the barrier top
  for (const w of walls) test(w.strip, w.station, w.side, w.roofed ? 'tunnel' : 'cut', { piece: w.strip, a: [w.a[0], w.a[2]], b: [w.b[0], w.b[2]], out: w.out, lo: [w.a[1], w.b[1]], hi: w.top }, cutOffsets());
  for (const e of edges) test(e.strip, e.station, e.side, e.kind, { piece: e.strip, a: [e.a[0], e.a[2]], b: [e.b[0], e.b[2]], out: e.out, lo: e.foot, hi: e.top }, edgeOffsets());
  return out;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Two road surfaces of different pieces this far apart in height over one plan point cannot both be driven (m): the upper one hangs in a car. */
export const STACK_MIN_M = 0.5;
export const STACK_MAX_M = 4;

export interface StackedRoads {
  /** Pairs of pieces with road surfaces stacked 0.5 to 4 m apart, and where the first sample of each is (block metres). */
  pairs: number;
  list: { a: number; b: number; x: number; z: number; lowY: number; highY: number }[];
}

/**
 * Roads stacked too close (P2-191, the grey drive's stop at Kashmere Gate): a road face (lane, junction, gore,
 * parking) over another piece's road face with less than a car's room between them and more than a kerb. The overlap
 * proof lets faces of two level sheets lie on each other, and the clearance check only sees the crossings the
 * elevation step planned, so a junction surface lifted over a road beside it showed in neither. Samples: each road
 * face's corners moved a fifth of the way to its centre, and the centre. Pure.
 */
export function checkStackedRoads(fs: FaceSet, grid: FaceGrid, roadKinds: ReadonlySet<number>): StackedRoads {
  const seen = new Map<string, StackedRoads['list'][number]>();
  for (let f = 0; f < fs.faces; f++) {
    if (!roadKinds.has(fs.kind[f] as number)) continue;
    const ring = fs.ring(f);
    if (ring.length < 3) continue;
    const cx = ring.reduce((s, r) => s + r[0], 0) / ring.length;
    const cz = ring.reduce((s, r) => s + r[1], 0) / ring.length;
    const pts: [number, number][] = [[cx, cz], ...ring.map(([x, z]) => [x + (cx - x) * 0.2, z + (cz - z) * 0.2] as [number, number])];
    for (const [x, z] of pts) {
      if (!inFace(fs, f, x, z)) continue;
      const y = heightAt(fs, f, x, z);
      for (const g of grid.near(x - 0.01, z - 0.01, x + 0.01, z + 0.01)) {
        if (g <= f || fs.piece[g] === fs.piece[f] || !roadKinds.has(fs.kind[g] as number) || !inFace(fs, g, x, z)) continue;
        const yg = heightAt(fs, g, x, z);
        const d = Math.abs(yg - y);
        if (d <= STACK_MIN_M || d >= STACK_MAX_M) continue;
        const pa = Math.min(fs.piece[f] as number, fs.piece[g] as number);
        const pb = Math.max(fs.piece[f] as number, fs.piece[g] as number);
        const key = `${pa}:${pb}`;
        if (!seen.has(key)) seen.set(key, { a: pa, b: pb, x: r2(x), z: r2(z), lowY: r2(Math.min(y, yg)), highY: r2(Math.max(y, yg)) });
      }
    }
  }
  const list = [...seen.values()].sort((p, q) => p.a - q.a || p.b - q.b);
  return { pairs: list.length, list: list.slice(0, 60) };
}
