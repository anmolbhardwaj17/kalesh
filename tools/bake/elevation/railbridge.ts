// The level of a railway bridge (P2-190, decisions.md "Rail embankments are structures"): the rail top stands
// RAIL_EMBANKMENT_M over the highest ground along the bridge, so a road at grade under it keeps its headroom and the
// rail line climbs to it on an embankment, a structure on the one ground. The elevation solve (crossings.ts), the
// overhead reader (overhead.ts) and the track builder (infra/rails.ts) read this one function. Pure.
import type { P2 } from '../geom.ts';

/** Spacing of the ground samples along a bridge (m). */
export const RAIL_BRIDGE_SAMPLE_M = 5;

/** Rail top of a railway bridge over the line `pts`: the highest ground along it (its ends, every vertex and every
 * RAIL_BRIDGE_SAMPLE_M between) plus `embankment`. */
export function railBridgeLevel(pts: readonly P2[], ground: (x: number, z: number) => number, embankment: number): number {
  let top = -Infinity;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k] as P2;
    top = Math.max(top, ground(p.x, p.z));
    const q = pts[k + 1];
    if (!q) continue;
    const n = Math.floor(Math.hypot(q.x - p.x, q.z - p.z) / RAIL_BRIDGE_SAMPLE_M);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      top = Math.max(top, ground(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t));
    }
  }
  return top + embankment;
}
