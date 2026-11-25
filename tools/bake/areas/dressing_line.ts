// The polyline the street dressing walks along its edges (P2-013; split from dressing.ts by P2-353 for the module size
// rule): a point, its tangent and the inward normal at any arc length. Pure.
import type { XZ } from './dressing.ts';

/** A polyline walked by arc length: point, tangent and the inward normal (left of travel, where the walk is). */
export class Line {
  readonly pts: XZ[];
  readonly acc: number[] = [0];
  readonly length: number;
  constructor(pts: XZ[]) {
    this.pts = pts;
    let s = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as XZ;
      const b = pts[i] as XZ;
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.acc.push(s);
    }
    this.length = s;
  }
  at(s: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } {
    const t = Math.min(Math.max(s, 0), this.length);
    let lo = 0;
    let hi = this.acc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((this.acc[mid] as number) <= t) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo] as XZ;
    const b = this.pts[Math.min(lo + 1, this.pts.length - 1)] as XZ;
    const seg = (this.acc[Math.min(lo + 1, this.acc.length - 1)] as number) - (this.acc[lo] as number);
    const u = seg > 1e-9 ? (t - (this.acc[lo] as number)) / seg : 0;
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx, tz, nx: -tz, nz: tx };
  }
}
