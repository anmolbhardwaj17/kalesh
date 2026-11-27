// The skirt of a rim tile (P2-552): where the pilot ground and the frame's ground meet at two heights along the pilot
// ground's edge, a two-sided wall from one to the other with its colliders, so nobody sees under the ground where the
// two bakes meet (rr_no_seam_in_tiles). Split from rimtiles.ts (one job per file). Pure.
import type { Paths64 } from 'clipper2-ts';
import type { MeshData } from '../tile/codec.ts';
import { CLIP_SCALE, NOT_FLOOR_MATS, UPRIGHT_SHARE, bary } from './rimtiles.ts';

const S = CLIP_SCALE;
const snap = (v: number): number => Math.round(v * S) / S;

/** A wall stands where the pilot ground and the frame's ground meet this far apart in height or more (m). */
export const SKIRT_MIN_M = 0.05;
/** The pieces a skirt is built from along the outline (m). */
export const SKIRT_STEP_M = 1;
/** A surface counts at a point of the outline when the point is this close to its face in plan (m): the clip grid's rounding. */
const SKIRT_TOL_M = 0.003;

/** Floor faces in world metres for height lookups: nine numbers a face, on a 2 m grid. */
export class FloorLookup {
  private readonly faces: number[] = [];
  private readonly grid = new Map<string, number[]>();

  /** Adds the floor faces of a mesh (not upright, not of NOT_FLOOR_MATS); positions from `origin`. */
  addMesh(m: MeshData, origin: readonly [number, number, number]): void {
    if (NOT_FLOOR_MATS.has(m.material)) return;
    const P = m.pos;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const c: number[] = [];
      for (let q = 0; q < 3; q++) {
        const i = (m.idx[k + q] as number) * 3;
        c.push((P[i] as number) + origin[0], (P[i + 1] as number) + origin[1], (P[i + 2] as number) + origin[2]);
      }
      this.add(c);
    }
  }

  add(c: readonly number[]): void {
    const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = c as [number, number, number, number, number, number, number, number, number];
    const plan = Math.abs((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0));
    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0, vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    const true3 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (plan <= UPRIGHT_SHARE * true3 || plan < 1e-6) return;
    const f = this.faces.length / 9;
    for (const v of c) this.faces.push(v);
    for (let i = Math.floor((Math.min(x0, x1, x2) - SKIRT_TOL_M) / 2); i <= Math.floor((Math.max(x0, x1, x2) + SKIRT_TOL_M) / 2); i++) {
      for (let j = Math.floor((Math.min(z0, z1, z2) - SKIRT_TOL_M) / 2); j <= Math.floor((Math.max(z0, z1, z2) + SKIRT_TOL_M) / 2); j++) {
        const key = `${i}_${j}`;
        const a = this.grid.get(key);
        if (a) a.push(f);
        else this.grid.set(key, [f]);
      }
    }
  }

  /** The lowest floor face height at a plan point (faces within SKIRT_TOL_M of it count), or null. */
  lowest(x: number, z: number): number | null {
    let best: number | null = null;
    for (const f of this.grid.get(`${Math.floor(x / 2)}_${Math.floor(z / 2)}`) ?? []) {
      const F = this.faces;
      const o = f * 9;
      const x0 = F[o] as number, y0 = F[o + 1] as number, z0 = F[o + 2] as number;
      const x1 = F[o + 3] as number, y1 = F[o + 4] as number, z1 = F[o + 5] as number;
      const x2 = F[o + 6] as number, y2 = F[o + 7] as number, z2 = F[o + 8] as number;
      const [a, b, c] = bary(x, z, x0, z0, x1, z1, x2, z2);
      // the distance past each edge, in metres
      const den = Math.abs((z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2));
      const ta = (-SKIRT_TOL_M * Math.hypot(x1 - x2, z1 - z2)) / den;
      const tb = (-SKIRT_TOL_M * Math.hypot(x0 - x2, z0 - z2)) / den;
      const tc = (-SKIRT_TOL_M * Math.hypot(x0 - x1, z0 - z1)) / den;
      if (a < ta || b < tb || c < tc) continue;
      const y = a * y0 + b * y1 + c * y2;
      if (best === null || y < best) best = y;
    }
    return best;
  }
}

/** The walls along the pilot outline where the two grounds meet at two heights: world metres. */
export interface Skirt {
  /** Six numbers a corner pair: x, y top, z, x, y bottom, z ... in order along the outline, one strip per run. */
  runs: number[][];
  /** Length of wall and its tallest step (m). */
  lengthM: number;
  maxStepM: number;
}

/**
 * The skirt of one square: every piece of the pilot ground's edge inside the square where the lowest pilot surface
 * and the lowest kept frame surface stand SKIRT_MIN_M or more apart gets a wall from one to the other, so nobody
 * sees under the ground where the two bakes meet (rr_no_seam_in_tiles).
 */
export function skirtAlong(paths: Paths64, square: { minX: number; maxX: number; minZ: number; maxZ: number }, pilot: FloorLookup, frame: FloorLookup): Skirt {
  const out: Skirt = { runs: [], lengthM: 0, maxStepM: 0 };
  for (const p of paths) {
    let run: number[] | null = null;
    for (let k = 0; k < p.length; k++) {
      const a = p[k] as { x: number; y: number };
      const b = p[(k + 1) % p.length] as { x: number; y: number };
      let ax = a.x / S, az = a.y / S, bx = b.x / S, bz = b.y / S;
      // the part of the edge inside the square (each wall is built once, by the square it stands in)
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dz = bz - az;
      for (const [pp, q] of [[-dx, ax - square.minX], [dx, square.maxX - ax], [-dz, az - square.minZ], [dz, square.maxZ - az]] as [number, number][]) {
        if (pp === 0) {
          if (q < 0) t1 = -1;
          continue;
        }
        const r = q / pp;
        if (pp < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
      }
      if (t1 <= t0) {
        if (run && run.length >= 12) out.runs.push(run);
        run = null;
        continue;
      }
      // an edge that leaves the square ends the run there: the next part inside starts a new one
      if (t0 > 0 && run) {
        if (run.length >= 12) out.runs.push(run);
        run = null;
      }
      [ax, az, bx, bz] = [ax + t0 * dx, az + t0 * dz, ax + t1 * dx, az + t1 * dz];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(len / SKIRT_STEP_M));
      for (let s = 0; s <= n; s++) {
        if (s === 0 && run && run.length) continue; // the corner the last edge ended on
        const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n;
        const yp = pilot.lowest(x, z), yf = frame.lowest(x, z);
        const step = yp === null || yf === null ? 0 : Math.abs(yp - yf);
        if (yp === null || yf === null || step < SKIRT_MIN_M) {
          if (run && run.length >= 12) out.runs.push(run);
          run = null;
          continue;
        }
        if (!run) run = [];
        if (run.length >= 6) out.lengthM += Math.hypot(x - (run[run.length - 6] as number), z - (run[run.length - 4] as number));
        run.push(x, snap(Math.max(yp, yf)), z, x, snap(Math.min(yp, yf)), z);
        out.maxStepM = Math.max(out.maxStepM, step);
      }
    }
    if (run && run.length >= 12) out.runs.push(run);
    run = null;
  }
  return out;
}

/** A skirt as a two-sided mesh (seen from both grounds) and collider faces, moved to a tile origin. */
export function skirtMesh(sk: Skirt, origin: readonly [number, number, number], material = 'retaining'): { mesh: MeshData | null; faces: number[] } {
  const mesh: MeshData = { name: 'frame:skirt', material, pos: [], nrm: [], idx: [] };
  const faces: number[] = [];
  for (const r of sk.runs) {
    for (let k = 0; k + 11 < r.length; k += 6) {
      const [ax, ayt, az, , ayb] = r.slice(k, k + 5) as [number, number, number, number, number];
      const [bx, byt, bz, , byb] = r.slice(k + 6, k + 11) as [number, number, number, number, number];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len;
      const q = [[ax, ayt, az], [bx, byt, bz], [bx, byb, bz], [ax, ayb, az]].map(([x, y, z]) => [(x as number) - origin[0], (y as number) - origin[1], (z as number) - origin[2]]);
      for (const side of [1, -1]) {
        const base = mesh.pos.length / 3;
        for (const v of q) {
          mesh.pos.push(...(v as number[]));
          mesh.nrm.push(side * nx, 0, side * nz);
        }
        // clockwise seen from the side its normal looks to (the codec's front face)
        if (side === 1) mesh.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
        else mesh.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const [q0, q1, q2, q3] = q as [number[], number[], number[], number[]];
      faces.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3);
    }
  }
  return { mesh: mesh.idx.length ? mesh : null, faces };
}
