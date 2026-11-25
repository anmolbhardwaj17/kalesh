// The buildings inside a fort's walls (P2-364, owner 2026-11-25: "you have just made red blocks. Those are actually
// buildings inside Red Fort"). Every building footprint whose middle lies inside the fort's outer wall line, and every
// marker structure placed there (Diwan-i-Aam, the Naubat Khana, the palaces on the river side), leaves the tile
// massing and goes to the kit as an `interior` part: the game builds each as the real building it is, from its kind
// (game/data/red_fort_interior.json, game/world/landmarks/recipes/red_fort_interior.gd). The footprints stay where the
// map has them (the map is locked). A footprint of the fort's own wall (building=wall, the strip the wall stands on)
// is the rampart the kit already builds: it leaves the massing and is no building.
// Pure.
import type { P2 } from '../geom.ts';

/** A part inside the outer wall line by at least this much (m): off the wall's outer face (the river terrace and its
 * pavilions stand against the wall's inner face, about 4 m in). */
export const FORT_INSIDE_M = 3;
/** A marker structure (a tower on the wall, the Shahi Burj by the north-east corner) may stand this far out over the
 * wall line (m): the outline takes the lowest of three bins, so a corner reads a few metres in. */
export const FORT_MARKER_OUT_M = 12;
/** Bearing bins of the wall's outline (deg). */
const BIN_DEG = 3;
/** Wall points more than BARBICAN_OUT_M further out than a gate and within BARBICAN_HALF_M of its bearing line are
 * its barbican, not the wall line (the wall beside a gate stands a few metres out from it, and a diagonal stretch of
 * wall near a gate runs far further out: P2-364, the south-west wall by the Delhi Gate). */
const BARBICAN_HALF_M = 45;
const BARBICAN_OUT_M = 10;
/** Wall lines are sampled every this many metres. */
const STEP_M = 5;

interface WallLine {
  pts: readonly P2[];
  closed: boolean;
}

/**
 * Whether a point lies inside a fort's outer wall line by `margin` or more (a negative margin: out over it). The outline is the wall's furthest
 * point from `c` in each bearing bin (so the walls the map draws inside the fort do not count), leaving out the
 * barbicans in front of the gates (`gates`: their middles); bins with no wall (a road through it) take the bins beside.
 */
export function fortInside(walls: readonly WallLine[], c: P2, gates: readonly P2[], margin = FORT_INSIDE_M): (q: P2) => boolean {
  const n = Math.round(360 / BIN_DEG);
  const far = new Array<number>(n).fill(-1);
  const gateR = gates.map((g) => Math.hypot(g.x - c.x, g.z - c.z));
  const bin = (q: P2): number => {
    const a = (Math.atan2(q.z - c.z, q.x - c.x) * 180) / Math.PI;
    return Math.floor((((a % 360) + 360) % 360) / BIN_DEG) % n;
  };
  const take = (q: P2): void => {
    const r = Math.hypot(q.x - c.x, q.z - c.z);
    for (let k = 0; k < gates.length; k++) {
      const g = gates[k] as P2;
      const gr = gateR[k] as number;
      // the distance of q from the gate's bearing line (from c through the gate), on the gate's side of c
      const ux = (g.x - c.x) / (gr || 1);
      const uz = (g.z - c.z) / (gr || 1);
      const along = (q.x - c.x) * ux + (q.z - c.z) * uz;
      const off = Math.abs((q.x - c.x) * uz - (q.z - c.z) * ux);
      if (along > 0 && off < BARBICAN_HALF_M && r > gr + BARBICAN_OUT_M) return;
    }
    const b = bin(q);
    if (r > (far[b] as number)) far[b] = r;
  };
  for (const w of walls) {
    const m = w.pts.length;
    for (let i = 0; i < (w.closed ? m : m - 1); i++) {
      const a = w.pts[i] as P2;
      const b = w.pts[(i + 1) % m] as P2;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(len / STEP_M));
      for (let s = 0; s <= steps; s++) take({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps });
    }
  }
  if (far.every((r) => r < 0)) return () => false;
  // a bin with no wall takes the nearer of its nearest filled bins on either side (the smaller radius: never outward)
  const out = far.slice();
  for (let i = 0; i < n; i++) {
    if ((far[i] as number) >= 0) continue;
    let lo = -1;
    let hi = -1;
    for (let d = 1; d < n && (lo < 0 || hi < 0); d++) {
      if (lo < 0 && (far[(i - d + n) % n] as number) >= 0) lo = far[(i - d + n) % n] as number;
      if (hi < 0 && (far[(i + d) % n] as number) >= 0) hi = far[(i + d) % n] as number;
    }
    out[i] = Math.min(lo, hi);
  }
  return (q: P2): boolean => {
    const r = Math.hypot(q.x - c.x, q.z - c.z);
    const b = bin(q);
    // the lower of this bin and its neighbours: a point by a corner keeps clear of the wall on both sides
    const lim = Math.min(out[b] as number, out[(b + 1) % n] as number, out[(b - 1 + n) % n] as number);
    return r < lim - margin;
  };
}

/** A footprint of a fort's wall itself (building=wall: the strip the rampart stands on): the kit builds it as the
 * wall. (A barbican is building=yes, historic=citywalls: a block of its own.) */
export function isFortWall(tags: Readonly<Record<string, string>>): boolean {
  return tags['building'] === 'wall';
}
