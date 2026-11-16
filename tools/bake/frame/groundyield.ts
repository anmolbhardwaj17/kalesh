// The ground yields to the other bake's roads in a merged tile (P2-192, OWNER_EYE "no road face may lie below the
// ground"). Along the pilot outline a tile holds two bakes: the pilot's ground was made without the frame road that
// starts on the pilot road's end, and the frame's ground without the pilot's road end beyond the outline. Where the
// ground of one lies over a road face of the other (5 to 15 cm at the joins, first count 30 points), the ground goes
// down: every vertex of such a ground triangle that is not held (by a face of its own bake that meets it there, or
// by the tile edge, where the next tile's ground meets it) drops until the triangle is nowhere more than TARGET_M
// over the road. Roads never move. Collider triangles follow their ground vertices. Pure.
import type { ColliderChunk, MeshData } from '../tile/codec.ts';

/** The faces a vehicle drives on (frameedges.ts ROAD). */
const ROAD = new Set(['road', 'joint', 'gore', 'parking']);
/** A ground point this far over a road of the other bake is too high (m); the check allows 0.05. */
export const YIELD_OVER_M = 0.03;
/** Where the ground is lowered to: this far over the road at most (m). */
const TARGET_M = 0.01;
/** A point of a ground triangle is lowered through its free vertices only when they carry this share of it. */
const MIN_FREE = 0.25;
/** A point the rule cannot lower counts as left when it is this far over the road (the check's limit, frameedges.ts). */
const LEFT_OVER_M = 0.05;
/** No vertex drops more than this (m). */
export const MAX_DROP_M = 0.3;
/**
 * Ground more than this over a road is another level, not a join: the ground over a tunnel of the other bake stays
 * (its roof is under it), and a road in a deep cut is the count of roads under the ground (frameedges.ts), not this rule's.
 */
export const JOIN_OVER_M = 1;
const ROUNDS = 5;
const CELL = 8;

type P3 = [number, number, number];
const planKey = (x: number, z: number): string => `${Math.round(x * 1000)}_${Math.round(z * 1000)}`;
const posKey = (x: number, y: number, z: number): string => `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;

export interface YieldResult {
  /** Ground vertices lowered (by plan position). */
  vertices: number;
  /** Ground triangles that lay over a road of the other bake. */
  triangles: number;
  /** The largest drop (m). */
  maxDropM: number;
  /** Triangles still over a road after the last round: over YIELD_OVER_M where free vertices carry the point, over 0.05 m where held ones do. */
  left: number;
  /** Collider vertices that followed. */
  colliderVertices: number;
}

/** Barycentric weights of p in the plan triangle a, b, c; null when the triangle has no area. */
function weights(a: P3, b: P3, c: P3, x: number, z: number): [number, number, number] | null {
  const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
  if (Math.abs(den) < 1e-12) return null;
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
  const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
  return [u, v, 1 - u - v];
}

/** The plan polygon of triangle `r` inside triangle `t` (Sutherland and Hodgman), as [x, z] points. */
export function clipTriangle(r: readonly P3[], t: readonly P3[]): [number, number][] {
  let poly: [number, number][] = r.map((p) => [p[0], p[2]]);
  const area = (t[1]![0] - t[0]![0]) * (t[2]![2] - t[0]![2]) - (t[1]![2] - t[0]![2]) * (t[2]![0] - t[0]![0]);
  const sign = area >= 0 ? 1 : -1;
  for (let k = 0; k < 3 && poly.length; k++) {
    const a = t[k] as P3;
    const b = t[(k + 1) % 3] as P3;
    const side = (p: [number, number]): number => sign * ((b[0] - a[0]) * (p[1] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]));
    const out: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i] as [number, number];
      const q = poly[(i + 1) % poly.length] as [number, number];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const f = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
      }
    }
    poly = out;
  }
  return poly;
}

/**
 * Lowers the ground of one bake (`ground`: its meshes of material ground, changed in place) under the road faces of
 * the other (`roads`). `own`: the other meshes of the ground's own bake (a ground vertex one of them meets is held).
 * `size`: the tile size (a vertex on the tile edge is held). `colliders`: the ground's own collider chunks, changed
 * in place where a corner is a lowered ground vertex.
 */
export function yieldGround(ground: MeshData[], own: readonly MeshData[], roads: readonly MeshData[], colliders: ColliderChunk[], size: number): YieldResult {
  const res: YieldResult = { vertices: 0, triangles: 0, maxDropM: 0, left: 0, colliderVertices: 0 };
  // the road triangles of the other bake, on a grid
  const tris: P3[][] = [];
  const cells = new Map<string, number[]>();
  for (const m of roads) {
    if (!ROAD.has(m.material)) continue;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const t = [0, 1, 2].map((q) => {
        const i = (m.idx[k + q] as number) * 3;
        return [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number] as P3;
      });
      const id = tris.length;
      tris.push(t);
      const x0 = Math.floor(Math.min(t[0]![0], t[1]![0], t[2]![0]) / CELL);
      const x1 = Math.floor(Math.max(t[0]![0], t[1]![0], t[2]![0]) / CELL);
      const z0 = Math.floor(Math.min(t[0]![2], t[1]![2], t[2]![2]) / CELL);
      const z1 = Math.floor(Math.max(t[0]![2], t[1]![2], t[2]![2]) / CELL);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = `${x}_${z}`;
        const list = cells.get(key);
        if (list) list.push(id);
        else cells.set(key, [id]);
      }
    }
  }
  if (!tris.length) return res;
  const held = new Set<string>();
  for (const m of own) {
    if (m.material === 'ground') continue;
    for (let i = 0; i + 2 < m.pos.length; i += 3) held.add(planKey(m.pos[i] as number, m.pos[i + 2] as number));
  }
  const onEdge = (x: number, z: number): boolean => Math.abs(x) < 0.002 || Math.abs(x - size) < 0.002 || Math.abs(z) < 0.002 || Math.abs(z - size) < 0.002;
  const meshes = ground.filter((m) => m.material === 'ground');
  // the ground as the tile first had it, for the colliders
  const first = meshes.map((m) => m.pos.slice());
  const drop = new Map<string, number>();
  const hit = new Set<string>();
  // the last pass only counts what is left
  for (let round = 0; round <= ROUNDS; round++) {
    const more = new Map<string, number>();
    let over = 0;
    let held3 = 0;
    for (const m of meshes) {
      for (let k = 0; k + 2 < m.idx.length; k += 3) {
        const vi = [0, 1, 2].map((q) => (m.idx[k + q] as number) * 3);
        const t = vi.map((i) => [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number] as P3);
        const keys = t.map((p) => planKey(p[0], p[2]));
        const free = t.map((p, q) => !held.has(keys[q] as string) && !onEdge(p[0], p[2]));
        const x0 = Math.floor(Math.min(t[0]![0], t[1]![0], t[2]![0]) / CELL);
        const x1 = Math.floor(Math.max(t[0]![0], t[1]![0], t[2]![0]) / CELL);
        const z0 = Math.floor(Math.min(t[0]![2], t[1]![2], t[2]![2]) / CELL);
        const z1 = Math.floor(Math.max(t[0]![2], t[1]![2], t[2]![2]) / CELL);
        const seen = new Set<number>();
        let need = 0;
        let worst = 0;
        let stuck = false;
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (const id of cells.get(`${x}_${z}`) ?? []) {
          if (seen.has(id)) continue;
          seen.add(id);
          const r = tris[id] as P3[];
          for (const p of clipTriangle(r, t)) {
            const wt = weights(t[0] as P3, t[1] as P3, t[2] as P3, p[0], p[1]);
            const wr = weights(r[0] as P3, r[1] as P3, r[2] as P3, p[0], p[1]);
            if (!wt || !wr) continue;
            const gy = wt[0] * t[0]![1] + wt[1] * t[1]![1] + wt[2] * t[2]![1];
            const ry = wr[0] * r[0]![1] + wr[1] * r[1]![1] + wr[2] * r[2]![1];
            const e = gy - ry;
            if (e <= YIELD_OVER_M || e > JOIN_OVER_M) continue;
            const wf = (free[0] ? wt[0] : 0) + (free[1] ? wt[1] : 0) + (free[2] ? wt[2] : 0);
            // a point that the held vertices carry cannot be lowered from the far corner: it is left, and counted when
            // it is over the check's own limit
            if (wf < MIN_FREE) {
              if (e > LEFT_OVER_M) stuck = true;
              continue;
            }
            worst = Math.max(worst, e);
            need = Math.max(need, (e - TARGET_M) / wf);
          }
        }
        if (stuck) held3++;
        if (worst <= 0) continue;
        over++;
        hit.add(`${meshes.indexOf(m)}:${k}`);
        for (let q = 0; q < 3; q++) if (free[q]) more.set(keys[q] as string, Math.max(more.get(keys[q] as string) ?? 0, need));
      }
    }
    res.left = over + held3;
    if (!more.size || round === ROUNDS) break;
    // apply this round: every ground vertex at a plan position drops by the same amount
    for (const m of meshes) {
      for (let i = 0; i + 2 < m.pos.length; i += 3) {
        const key = planKey(m.pos[i] as number, m.pos[i + 2] as number);
        const d0 = more.get(key);
        if (d0 === undefined) continue;
        const d = Math.min(d0, MAX_DROP_M - (drop.get(key) ?? 0));
        if (d <= 0) continue;
        m.pos[i + 1] = (m.pos[i + 1] as number) - d;
      }
    }
    for (const [key, d0] of more) drop.set(key, Math.min(MAX_DROP_M, (drop.get(key) ?? 0) + d0));
  }
  res.triangles = hit.size;
  res.vertices = drop.size;
  for (const d of drop.values()) res.maxDropM = Math.max(res.maxDropM, d);
  res.maxDropM = Math.round(res.maxDropM * 1000) / 1000;
  if (!drop.size) return res;
  // colliders: a corner that was a ground vertex before it dropped follows it
  const was = new Map<string, number>();
  meshes.forEach((m, mi) => {
    const f = first[mi] as number[];
    for (let i = 0; i + 2 < m.pos.length; i += 3) {
      const d = (f[i + 1] as number) - (m.pos[i + 1] as number);
      if (d > 0) was.set(posKey(f[i] as number, f[i + 1] as number, f[i + 2] as number), d);
    }
  });
  for (const c of colliders) {
    for (let i = 0; i + 2 < c.faces.length; i += 3) {
      const d = was.get(posKey(c.faces[i] as number, c.faces[i + 1] as number, c.faces[i + 2] as number));
      if (d === undefined) continue;
      c.faces[i + 1] = (c.faces[i + 1] as number) - d;
      res.colliderVertices++;
    }
  }
  return res;
}
