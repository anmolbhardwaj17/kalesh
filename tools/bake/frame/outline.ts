// The outline of the frame's ground (P2-191, P2-192): the map edge grown outward, so the exits and the closed arms
// stand on ground. The ground is cut along this ring, so the ring must be simple: where it doubles back on itself the
// ground has a crack with no face and no collider.
import { EndType, JoinType, inflatePathsD } from 'clipper2-ts';
import type { P2 } from '../geom.ts';

const area2 = (r: readonly P2[]): number => r.reduce((s, a, i) => s + a.x * (r[(i + 1) % r.length] as P2).z - (r[(i + 1) % r.length] as P2).x * a.z, 0);

/**
 * A ring grown outward by `d` metres: the outline of everything within `d` of the ring's inside, with mitred corners
 * (a corner sharper than 60 degrees is cut off at 2 d). A true offset (clipper), so the result never crosses or
 * doubles back on itself: moving every vertex along its own normal left a sliver 1.3 m wide and 250 m long at the
 * sharp corner of the map edge by NH-48, a crack in the ground (P2-192). The ring keeps the turning sense of the one
 * given; coordinates are rounded to 1 mm.
 */
export function growRing(ring: readonly P2[], d: number): P2[] {
  const grown = inflatePathsD([ring.map((p) => ({ x: p.x, y: p.z }))], d, JoinType.Miter, EndType.Polygon, 2, 3)
    .map((path) => path.map((q) => ({ x: Math.round(q.x * 1000) / 1000, z: Math.round(q.y * 1000) / 1000 })))
    .sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)));
  const out = grown[0];
  if (!out || out.length < 3) throw new Error('growRing: the ring has no outline');
  if (Math.sign(area2(out)) !== Math.sign(area2(ring))) out.reverse();
  return out;
}

export interface RingNeck {
  /** The two segments (index of their first vertex). */
  i: number;
  j: number;
  /** Middle of segment i. */
  x: number;
  z: number;
  /** How near they come (0: they cross). */
  gapM: number;
}

/**
 * Where a ring crosses or nearly touches itself: pairs of its segments that come within `gap` metres of each other
 * (a crossing counts as 0) although the ring between them is longer than 3 `gap` both ways round (two segments next
 * to a corner are near each other by nature).
 */
export function ringNecks(ring: readonly P2[], gap: number): RingNeck[] {
  const n = ring.length;
  const at = (i: number): P2 => ring[((i % n) + n) % n] as P2;
  // length of the ring up to vertex i
  const cum: number[] = [0];
  for (let i = 0; i < n; i++) cum.push((cum[i] as number) + Math.hypot(at(i + 1).x - at(i).x, at(i + 1).z - at(i).z));
  const total = cum[n] as number;
  const cell = Math.max(50, gap * 4);
  const grid = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at(i + 1);
    for (let cx = Math.floor((Math.min(a.x, b.x) - gap) / cell); cx <= Math.floor((Math.max(a.x, b.x) + gap) / cell); cx++) {
      for (let cz = Math.floor((Math.min(a.z, b.z) - gap) / cell); cz <= Math.floor((Math.max(a.z, b.z) + gap) / cell); cz++) {
        const key = `${cx},${cz}`;
        let list = grid.get(key);
        if (!list) grid.set(key, (list = []));
        list.push(i);
      }
    }
  }
  const pointSeg = (p: P2, a: P2, b: P2): number => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = dx * dx + dz * dz;
    const t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
  };
  const side = (p: P2, q: P2, r: P2): number => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const seen = new Set<number>();
  const out: RingNeck[] = [];
  for (const list of grid.values()) {
    for (let u = 0; u < list.length; u++) {
      for (let v = u + 1; v < list.length; v++) {
        const i = Math.min(list[u] as number, list[v] as number);
        const j = Math.max(list[u] as number, list[v] as number);
        if (i === j || seen.has(i * n + j)) continue;
        seen.add(i * n + j);
        // the ring between the two segments, the short way round: from the end of i to the start of j, or from the end of j on to the start of i
        const between = Math.min((cum[j] as number) - (cum[i + 1] as number), total - (cum[j + 1] as number) + (cum[i] as number));
        const a = at(i);
        const b = at(i + 1);
        const c = at(j);
        const e = at(j + 1);
        const cross = between > 0 && side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0;
        if (!cross && between <= gap * 3) continue;
        const dist = cross ? 0 : Math.min(pointSeg(a, c, e), pointSeg(b, c, e), pointSeg(c, a, b), pointSeg(e, a, b));
        if (dist >= gap) continue;
        out.push({ i, j, x: Math.round((a.x + b.x) * 50) / 100, z: Math.round((a.z + b.z) * 50) / 100, gapM: Math.round(dist * 100) / 100 });
      }
    }
  }
  return out.sort((p, q) => p.i - q.i || p.j - q.j);
}
