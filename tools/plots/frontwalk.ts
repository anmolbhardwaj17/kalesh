// Raised walks along the fronts of a street paved from wall to wall (P2-310, owner 2026-11-22 note 9 and his photo of
// Chandni Chowk, Street View October 2025: the shop-front walk stands a step above the Chowk paving, carries a tactile
// line for blind walkers, and the carved bollards line its edge). The plot pass lays the walk as a wall piece
// (`strip_chowk`: pairs of points [step, back], the walk on the step line's left; place_pieces.ts frontWalks,
// game/world/plots/plot_walk_kit.gd draws the slab, the step stone, the tactile line and the ramps); this index
// answers what stands on it: the lift of a point on the slab, whether a footprint would sit across its step (refused:
// half on the walk, half off it), and the step's own line for the dressing (the bollard line, edge `open:step`). Pure.
import type { XZ } from './model.ts';

/** A walk piece's record (the wall `strip_chowk`) as its pairs: [step, back, step, back, ...] -> [{step, back}]. */
export function walkPairs(pts: readonly XZ[]): { step: XZ; back: XZ }[] {
  const out: { step: XZ; back: XZ }[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push({ step: pts[i] as XZ, back: pts[i + 1] as XZ });
  return out;
}

/** A street's raised front walk (harness/data/street_surfaces.json `front_walk`). */
export interface FrontWalk {
  /** Metres from the paved street's edge to the walk's step (the bollards stand between, on the paving). */
  step: number;
  /** A walk is this deep at least (a front nearer its step breaks it). */
  minDepth: number;
  /** Metres the walk stands above the paving. */
  height: number;
  /** A tactile guidance line along the walk. */
  tactile?: boolean;
}

/** A piece of a walk's step line: its start, unit direction and length, the walk's depth on its left, its height and
 * how far it reaches to the right. */
interface Seg {
  ax: number;
  az: number;
  tx: number;
  tz: number;
  len: number;
  w: number;
  h: number;
  behind: number;
}

/** The left normal of a polyline at each point (the mean of its two segments' normals, scaled to keep an offset line
 * parallel at a bend). */
export function normals(pts: readonly XZ[]): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)] as XZ;
    const b = pts[i] as XZ;
    const c = pts[Math.min(pts.length - 1, i + 1)] as XZ;
    const n1 = segNormal(a, b) ?? segNormal(b, c);
    const n2 = segNormal(b, c) ?? n1;
    if (!n1 || !n2) {
      out.push([0, 0]);
      continue;
    }
    let nx = n1[0] + n2[0];
    let nz = n1[1] + n2[1];
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    // the miter: the offset line stays w from both segments
    const cos = Math.max(0.5, nx * n1[0] + nz * n1[1]);
    out.push([nx / cos, nz / cos]);
  }
  return out;
}

function segNormal(a: XZ, b: XZ): XZ | null {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return null;
  return [-dz / l, dx / l];
}

/** The line `w` m to the left of `pts` (a parallel line; a bend keeps its distance from both legs). */
export function offsetLine(pts: readonly XZ[], w: number): XZ[] {
  const n = normals(pts);
  return pts.map((p, i) => [p[0] + (n[i] as XZ)[0] * w, p[1] + (n[i] as XZ)[1] * w] as XZ);
}

export class RaisedIndex {
  private readonly cells = new Map<string, Seg[]>();
  readonly walks: { pts: XZ[]; w: number; h: number; behind: number }[] = [];
  private static readonly CELL = 5;

  /** Adds a walk on the left of `pts` (its step line), `w` m deep and `h` m up; `behind` m of it lie on the right. */
  add(pts: XZ[], w: number, h: number, behind = 0): void {
    if (pts.length < 2) return;
    this.walks.push({ pts, w, h, behind });
    this.addSegs(pts, w, h, behind);
  }

  private addSegs(pts: readonly XZ[], w: number, h: number, behind: number): void {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as XZ;
      const b = pts[i] as XZ;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) continue;
      const s: Seg = { ax: a[0], az: a[1], tx: (b[0] - a[0]) / len, tz: (b[1] - a[1]) / len, len, w, h, behind };
      // the cells the segment's quad touches
      const xs = [a[0], b[0]];
      const zs = [a[1], b[1]];
      for (const p of [a, b]) {
        xs.push(p[0] - s.tz * w, p[0] + s.tz * behind);
        zs.push(p[1] + s.tx * w, p[1] - s.tx * behind);
      }
      const C = RaisedIndex.CELL;
      for (let ci = Math.floor(Math.min(...xs) / C); ci <= Math.floor(Math.max(...xs) / C); ci++) {
        for (let cj = Math.floor(Math.min(...zs) / C); cj <= Math.floor(Math.max(...zs) / C); cj++) {
          const k = `${ci},${cj}`;
          let l = this.cells.get(k);
          if (!l) this.cells.set(k, (l = []));
          l.push(s);
        }
      }
    }
  }

  /** Adds a walk from its pairs (the step point, the back point under the front's wall, the walk on the step line's
   * left), `h` m up: each piece of the step line as deep as the nearer of its two backs. */
  addPairs(pairs: readonly { step: XZ; back: XZ }[], h: number): void {
    const pts = pairs.map((q) => q.step);
    for (let i = 1; i < pairs.length; i++) {
      const a = pairs[i - 1] as { step: XZ; back: XZ };
      const b = pairs[i] as { step: XZ; back: XZ };
      const w = Math.min(Math.hypot(a.back[0] - a.step[0], a.back[1] - a.step[1]), Math.hypot(b.back[0] - b.step[0], b.back[1] - b.step[1]));
      this.addSegs([a.step, b.step], w, h, 0);
    }
    this.walks.push({ pts, w: 0, h, behind: 0 });
  }

  /** The height of the walk under a point (m over the paving), 0 off every walk. */
  liftAt(x: number, z: number): number {
    const C = RaisedIndex.CELL;
    let best = 0;
    for (const s of this.cells.get(`${Math.floor(x / C)},${Math.floor(z / C)}`) ?? []) {
      const dx = x - s.ax;
      const dz = z - s.az;
      const u = dx * s.tx + dz * s.tz;
      const v = -dx * s.tz + dz * s.tx;
      if (u >= -0.05 && u <= s.len + 0.05 && v >= -s.behind && v <= s.w) best = Math.max(best, s.h);
    }
    return best;
  }

  /** Do the points stand partly on a walk and partly off it (a footprint across the step)? */
  straddles(pts: readonly XZ[]): boolean {
    if (!this.walks.length) return false;
    let on = 0;
    for (const [x, z] of pts) if (this.liftAt(x, z) > 0) on++;
    return on > 0 && on < pts.length;
  }

  /** The step lines of every walk as dressing edges: walked the other way, so the paving is on their left (a dressing
   * edge's `out` goes to its left: the bollards stand off the walk). */
  steps(): XZ[][] {
    return this.walks.map((wk) => [...wk.pts].reverse());
  }
}
