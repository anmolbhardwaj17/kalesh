// The edges of the open ground (P2-038): where the ground between the kerb and the buildings meets a footpath, a
// carriageway, a building or a lawn. Taken from the baked ground triangles themselves (exact lines, no raster
// stairs): every triangle edge used once is on the boundary of the open ground, and a probe a little outside it says
// what lies there. Edges are joined into runs of one kind, joined again across tile lines. Pure.
import type { Grid } from './raster.ts';
import { CL_BUILDING, CL_GREEN, CL_ROAD, CL_WALK, CL_WATER, cellOf } from './raster.ts';

export type EdgeKind = 'walk' | 'road' | 'building' | 'green' | 'water' | 'other';

/** A run of boundary edges of one kind. The open ground is on the left of the direction of travel: inward normal (-tz, tx). */
export interface Run {
  kind: EdgeKind;
  /** x, z pairs in world metres. */
  pts: [number, number][];
}

const Q = 1000;
const key = (x: number, z: number): string => `${Math.round(x * Q)},${Math.round(z * Q)}`;

/** Probe distance outside an edge (m). */
export const PROBE_M = 0.6;

function kindOf(cls: number): EdgeKind {
  if (cls === CL_WALK) return 'walk';
  if (cls === CL_ROAD) return 'road';
  if (cls === CL_BUILDING) return 'building';
  if (cls === CL_GREEN) return 'green';
  if (cls === CL_WATER) return 'water';
  return 'other';
}

/**
 * Boundary runs of a set of triangles (world x, z per vertex in xz, triangles as index triples). `cls` is the class
 * raster on `g`; the probe reads it PROBE_M outside each boundary edge's middle.
 */
export function boundaryRuns(xz: Float64Array, tris: Uint32Array, g: Grid, cls: Uint8Array): Run[] {
  // count every edge by its two end keys; keep the directed copy with the triangle on its left
  const count = new Map<string, number>();
  const directed = new Map<string, [number, number, number, number]>();
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const ids = [tris[t] as number, tris[t + 1] as number, tris[t + 2] as number];
    const ax = xz[2 * (ids[0] as number)] as number;
    const az = xz[2 * (ids[0] as number) + 1] as number;
    const bx = xz[2 * (ids[1] as number)] as number;
    const bz = xz[2 * (ids[1] as number) + 1] as number;
    const cx = xz[2 * (ids[2] as number)] as number;
    const cz = xz[2 * (ids[2] as number) + 1] as number;
    if (Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 1e-6) continue;
    const vs: [number, number][] = [[ax, az], [bx, bz], [cx, cz]];
    for (let e = 0; e < 3; e++) {
      const p = vs[e] as [number, number];
      const q = vs[(e + 1) % 3] as [number, number];
      const r = vs[(e + 2) % 3] as [number, number];
      const kp = key(p[0], p[1]);
      const kq = key(q[0], q[1]);
      if (kp === kq) continue;
      const k = kp < kq ? `${kp}|${kq}` : `${kq}|${kp}`;
      count.set(k, (count.get(k) ?? 0) + 1);
      // the triangle's third corner must lie on the left: n = (-dz, dx)
      const dx = q[0] - p[0];
      const dz = q[1] - p[1];
      const left = -dz * (r[0] - p[0]) + dx * (r[1] - p[1]) > 0;
      directed.set(k, left ? [p[0], p[1], q[0], q[1]] : [q[0], q[1], p[0], p[1]]);
    }
  }
  // boundary edges with their kind, chained end to start
  const out = new Map<string, { e: [number, number, number, number]; kind: EdgeKind }[]>();
  for (const [k, c] of count) {
    if (c !== 1) continue;
    const e = directed.get(k) as [number, number, number, number];
    const dx = e[2] - e[0];
    const dz = e[3] - e[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    // outward is the right side: (dz, -dx)
    const mx = (e[0] + e[2]) / 2 + (dz / len) * PROBE_M;
    const mz = (e[1] + e[3]) / 2 - (dx / len) * PROBE_M;
    const cell = cellOf(g, mx, mz);
    const kind = kindOf(cell < 0 ? 0 : (cls[cell] as number));
    const sk = key(e[0], e[1]);
    let list = out.get(sk);
    if (!list) out.set(sk, (list = []));
    list.push({ e, kind });
  }
  const used = new Set<object>();
  const runs: Run[] = [];
  const startsOf = (x: number, z: number) => out.get(key(x, z)) ?? [];
  // a chain starts at an edge no edge of the same kind ends on; closed loops are picked up after
  const ends = new Map<string, number>();
  for (const list of out.values()) for (const it of list) ends.set(`${key(it.e[2], it.e[3])}#${it.kind}`, (ends.get(`${key(it.e[2], it.e[3])}#${it.kind}`) ?? 0) + 1);
  const walk = (first: { e: [number, number, number, number]; kind: EdgeKind }): void => {
    const pts: [number, number][] = [[first.e[0], first.e[1]]];
    let cur = first;
    for (;;) {
      used.add(cur);
      pts.push([cur.e[2], cur.e[3]]);
      const next = startsOf(cur.e[2], cur.e[3]).find((it) => !used.has(it) && it.kind === cur.kind);
      if (!next) break;
      cur = next;
    }
    runs.push({ kind: first.kind, pts });
  };
  for (const list of out.values()) for (const it of list) if (!used.has(it) && !ends.has(`${key(it.e[0], it.e[1])}#${it.kind}`)) walk(it);
  for (const list of out.values()) for (const it of list) if (!used.has(it)) walk(it);
  return runs;
}

/** Joins runs of one kind whose end is another's start (runs cut by tile lines). Returns the joined list. */
export function joinRuns(runs: Run[]): Run[] {
  const byStart = new Map<string, Run[]>();
  for (const r of runs) {
    const p = r.pts[0] as [number, number];
    const k = `${key(p[0], p[1])}#${r.kind}`;
    let l = byStart.get(k);
    if (!l) byStart.set(k, (l = []));
    l.push(r);
  }
  const gone = new Set<Run>();
  const out: Run[] = [];
  for (const r of runs) {
    if (gone.has(r)) continue;
    gone.add(r);
    const pts = r.pts.slice();
    for (let guard = 0; guard < 10000; guard++) {
      const e = pts[pts.length - 1] as [number, number];
      const cand = (byStart.get(`${key(e[0], e[1])}#${r.kind}`) ?? []).find((x) => !gone.has(x));
      if (!cand) break;
      gone.add(cand);
      for (let i = 1; i < cand.pts.length; i++) pts.push(cand.pts[i] as [number, number]);
    }
    out.push({ kind: r.kind, pts });
  }
  return out;
}

/** Drops points closer than `tol` to the line through their neighbours (Douglas Peucker), keeping both ends. */
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const pa = pts[a] as [number, number];
    const pb = pts[b] as [number, number];
    const dx = pb[0] - pa[0];
    const dz = pb[1] - pa[1];
    const len = Math.hypot(dx, dz) || 1e-9;
    let best = -1;
    let bi = -1;
    for (let i = a + 1; i < b; i++) {
      const p = pts[i] as [number, number];
      const d = Math.abs(dx * (pa[1] - p[1]) - (pa[0] - p[0]) * dz) / len;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > tol && bi > 0) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  return pts.filter((_, i) => keep[i] === 1);
}

/** A walker along a polyline by arc length: position, unit tangent and the inward (left) normal. */
export class Path {
  readonly pts: [number, number][];
  readonly acc: number[];
  readonly length: number;

  constructor(pts: [number, number][]) {
    this.pts = pts;
    this.acc = [0];
    let s = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as [number, number];
      const b = pts[i] as [number, number];
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.acc.push(s);
    }
    this.length = s;
  }

  /** {x, z, tx, tz, nx, nz} at arc length s (clamped). */
  at(s: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } {
    const t = Math.min(Math.max(s, 0), this.length);
    let lo = 0;
    let hi = this.acc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((this.acc[mid] as number) <= t) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo] as [number, number];
    const b = this.pts[Math.min(lo + 1, this.pts.length - 1)] as [number, number];
    const seg = (this.acc[Math.min(lo + 1, this.acc.length - 1)] as number) - (this.acc[lo] as number);
    const u = seg > 1e-9 ? (t - (this.acc[lo] as number)) / seg : 0;
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx, tz, nx: -tz, nz: tx };
  }

  /** The turn (radians, absolute) of the tangent between arc lengths s0 and s1. */
  turn(s0: number, s1: number): number {
    const a = this.at(s0);
    const b = this.at(s1);
    return Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
  }
}

