// The level of a railway bridge (P2-190, decisions.md "Rail embankments are structures"): the rail top stands
// RAIL_EMBANKMENT_M over the highest ground along the bridge, so a road at grade under it keeps its headroom and the
// rail line climbs to it on an embankment, a structure on the one ground. The elevation solve (crossings.ts), the
// overhead reader (overhead.ts) and the track builder (infra/rails.ts) read this one function. Pure.
import type { P2 } from '../geom.ts';
import { RAIL_OVER_ROAD_M } from './limits.ts';

/** Spacing of the ground samples along a bridge (m). */
export const RAIL_BRIDGE_SAMPLE_M = 5;

/**
 * An underpass the map design keeps under a railway bridge (P2-192, harness/data/designed_underpasses.json; STAGE1
 * "the line as a wall": Minto Bridge, Tilak Bridge, the SPM Marg and Bhairon Marg underpasses). The old bridge is
 * low: its rail top stands only RAIL_OVER_ROAD_M less `depthM` over the highest ground along it, so the road under it
 * dips `depthM` into a cut with walls, as the real one does. Every other rail bridge stands on its embankment and the
 * road under it stays at grade (P2-190). Block metres.
 */
export interface DesignedUnderpass {
  id: string;
  name: string;
  x: number;
  z: number;
  /** A railway bridge with a point of its line this close is the underpass's bridge (m). */
  radiusM: number;
  /** How far the road lies under the highest ground along the bridge (m). */
  depthM: number;
  /**
   * A double-deck bridge (P2-231, Loha Pul: the railway on the upper deck, the road on the lower one): the rail top of
   * every bridge line of the place stands this far over the ground at the place's own point, so the road deck under
   * it keeps RAIL_OVER_ROAD_M and the lines of the place share one level. Absent: an underpass.
   */
  upperDeckM?: number;
}

/** The designed underpass a bridge line passes (the nearest within its radius), or null. */
export function underpassOf(pts: readonly P2[], underpasses: readonly DesignedUnderpass[]): DesignedUnderpass | null {
  let best: DesignedUnderpass | null = null;
  let bd = Infinity;
  for (const u of underpasses) {
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k] as P2;
      const q = pts[k + 1] ?? p;
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((u.x - p.x) * dx + (u.z - p.z) * dz) / l2)) : 0;
      const d = Math.hypot(p.x + dx * t - u.x, p.z + dz * t - u.z);
      if (d <= u.radiusM && d < bd) {
        bd = d;
        best = u;
      }
    }
  }
  return best;
}

/** Rail top of a railway bridge over the line `pts`: the highest ground along it (its ends, every vertex and every
 * RAIL_BRIDGE_SAMPLE_M between) plus `embankment`; at a designed underpass plus RAIL_OVER_ROAD_M less its depth; at
 * a double-deck bridge the ground at the place plus its upper deck height. */
export function railBridgeLevel(pts: readonly P2[], ground: (x: number, z: number) => number, embankment: number, underpasses: readonly DesignedUnderpass[] = []): number {
  const u = underpasses.length ? underpassOf(pts, underpasses) : null;
  if (u && u.upperDeckM !== undefined) return ground(u.x, u.z) + u.upperDeckM;
  if (u) embankment = Math.min(embankment, RAIL_OVER_ROAD_M - u.depthM);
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
