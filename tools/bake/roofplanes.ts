// No two flat roofs in one plane (P2-076, harness/design/WORLD_LOGIC.md "Coplanar layers"). Map footprints overlap
// (two sources drew one house, a building part inside its building, a neighbour drawn a little over the shared wall),
// and two neighbours on the same ground with the same height then have their roofs in one plane where they overlap:
// the depth test cannot order them and the overlap flickers. The roofs are given out in a fixed order (the caller's
// id order); a roof that overlaps one given out before it within ROOF_SAME_M is lifted by ROOF_STEP_M (one coping
// course, too small to read from the street) until it is clear of every one. Pure.
import { FillRule, areaD, intersectD } from 'clipper2-ts';
import type { PathD } from 'clipper2-ts';
import type { P2 } from './geom.ts';

/** Two roofs closer than this in height count as one plane (m). */
export const ROOF_SAME_M = 0.05;
/** A roof that would share a plane is lifted this much (m). */
export const ROOF_STEP_M = 0.1;
/** Overlaps smaller than this are a shared wall line, not a shared roof (m2). */
const OVERLAP_MIN_M2 = 1e-5;
const CELL_M = 64;

interface Roof {
  path: PathD;
  y: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class RoofPlanes {
  private readonly cells = new Map<string, Roof[]>();
  /** Roofs lifted so far. */
  lifted = 0;

  private keys(r: { minX: number; maxX: number; minZ: number; maxZ: number }): string[] {
    const out: string[] = [];
    for (let x = Math.floor(r.minX / CELL_M); x <= Math.floor(r.maxX / CELL_M); x++) for (let z = Math.floor(r.minZ / CELL_M); z <= Math.floor(r.maxZ / CELL_M); z++) out.push(`${x},${z}`);
    return out;
  }

  /** The height to build the roof of `ring` at, wanted at `y`; the roof is recorded at that height. */
  place(ring: readonly P2[], y: number): number {
    return y + this.lift(ring, [y]);
  }

  /**
   * How far to lift a building whose flat tops over `ring` are at `ys` (a setback: its terrace and its roof) so none of
   * them shares a plane with a roof given out before that it overlaps; the tops are recorded lifted.
   */
  lift(ring: readonly P2[], ys: readonly number[]): number {
    if (ring.length < 3 || !ys.length) return 0;
    const path: PathD = ring.map((p) => ({ x: p.x, y: p.z }));
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const box = { minX, maxX, minZ, maxZ };
    const keys = this.keys(box);
    const near: Roof[] = [];
    const seen = new Set<Roof>();
    for (const k of keys) for (const r of this.cells.get(k) ?? []) if (!seen.has(r) && r.minX <= maxX && r.maxX >= minX && r.minZ <= maxZ && r.maxZ >= minZ) {
      seen.add(r);
      near.push(r);
    }
    const overlaps = (r: Roof): boolean => intersectD([path], [r.path], FillRule.NonZero, 5).reduce((s, q) => s + Math.abs(areaD(q)), 0) > OVERLAP_MIN_M2;
    let d = 0;
    const touching = near.filter(overlaps);
    for (let round = 0; round < 32; round++) {
      let hit: { r: Roof; y: number } | null = null;
      for (const y of ys) {
        const r = touching.find((t) => Math.abs(t.y - (y + d)) < ROOF_SAME_M);
        if (r) {
          hit = { r, y };
          break;
        }
      }
      if (!hit) break;
      d = hit.r.y + ROOF_STEP_M - hit.y;
    }
    if (d !== 0) this.lifted++;
    for (const y of ys) {
      const roof: Roof = { path, y: y + d, ...box };
      for (const k of keys) (this.cells.get(k) ?? this.cells.set(k, []).get(k) as Roof[]).push(roof);
    }
    return d;
  }
}
