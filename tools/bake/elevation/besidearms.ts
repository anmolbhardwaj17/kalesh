// Arms of one junction that end side by side (P2-230). The junction rule of the solve holds every arm's cut within
// 5 percent of the centre, arm by arm. Two arms that leave the junction the same way (a ramp that joins a carriageway
// at a small angle, a slip that leaves one) can both meet that rule and still stand metres apart in height where
// one ends beside the other: the ramp of the Nizamuddin bridge head has its cut 29 m before the junction centre,
// beside the carriageway whose cut is 10 m nearer, and reached it 2.5 m under that carriageway with 3 m between
// their edges. The junction surface runs from one cut to the other, so between the two it was a twisted wall and
// the auto stopped at it. Rule: the cut of an arm stands within a small step of the point beside it on another arm
// of the same junction, when the two edges are less than a gap apart there. Only the cut: further out the two are
// roads of their own and a wall may stand between them (a flyover ramp beside its service road). The solve takes
// the pairs as limits (they hold on a level road, like the grade, curve and junction limits) and the checks measure
// them. Pure.
import type { Station, Strip, StripEnd } from '../roads/model.ts';

/** Arms leave the junction the same way when their headings away from it are within this angle (cosine). */
export const BESIDE_COS = Math.cos((35 * Math.PI) / 180);
/** Edge to edge: the two carriageway edges are this close or closer (m). */
export const BESIDE_GAP_M = 3;
/** How far from its own cut the other arm is searched for the point beside a cut (m along that arm). */
export const BESIDE_REACH_M = 80;
/** The step two arms may keep where their edges touch (m); a gap between the edges adds the junction slope over it. */
export const BESIDE_STEP_M = 0.1;
/** The slope across the gap between two arms side by side (the junction surface limit). */
export const BESIDE_SLOPE = 0.05;

export interface BesideSample {
  junction: number;
  /** The held station: strip and station number. */
  strip: number;
  station: number;
  /** The point beside it on the other arm: between stations `otherStation` and `otherStation + 1`, at `t`. */
  other: number;
  otherStation: number;
  t: number;
  /** Edge to edge distance (m, 0 where the two overlap) and the step the two may keep (m). */
  gapM: number;
  stepM: number;
}

interface ArmEnd {
  strip: number;
  end: StripEnd;
  hx: number;
  hz: number;
}

const centreOf = (st: Station): { x: number; z: number; half: number } => {
  const l = st.b[0] as number;
  const r = st.b[st.b.length - 1] as number;
  const mid = (l + r) / 2;
  return { x: st.x + st.nx * mid, z: st.z + st.nz * mid, half: (l - r) / 2 };
};

/** Does a strip id match a listed one (a trailing * matches every id that starts so)? */
export const besideListed = (id: string, skip: readonly string[]): boolean => skip.some((s) => (s.endsWith('*') ? id.startsWith(s.slice(0, -1)) : id === s));

/**
 * Every cut of a junction arm that lies edge to edge with another arm of the same junction. `skip`: strip ids whose
 * pairs are left out (a listed fault of the road map, harness/data/height_exceptions.json kind `beside`: the two
 * cannot share a height until the map is mended).
 */
export function findBesideArms(strips: readonly Strip[], junctions: readonly { arms: readonly { strip: number; end: StripEnd }[] }[], skip: readonly string[] = []): BesideSample[] {
  const out: BesideSample[] = [];
  junctions.forEach((jn, ji) => {
    const arms: ArmEnd[] = jn.arms.map((arm) => {
      const s = strips[arm.strip] as Strip;
      const st = (arm.end === 'start' ? s.st[0] : s.st[s.st.length - 1]) as Station;
      const sign = arm.end === 'start' ? 1 : -1;
      return { strip: arm.strip, end: arm.end, hx: -st.nz * sign, hz: st.nx * sign };
    });
    for (let a = 0; a < arms.length; a++) {
      for (let b = 0; b < arms.length; b++) {
        const p = arms[a] as ArmEnd;
        const q = arms[b] as ArmEnd;
        if (a === b || p.strip === q.strip || p.hx * q.hx + p.hz * q.hz < BESIDE_COS) continue;
        const sa = strips[p.strip] as Strip;
        const sb = strips[q.strip] as Strip;
        if (skip.length && (besideListed(sa.id, skip) || besideListed(sb.id, skip))) continue;
        // stations in order away from the junction
        const order = (s: Strip, end: StripEnd): number[] => s.st.map((_, i) => (end === 'start' ? i : s.st.length - 1 - i));
        const ia = order(sa, p.end);
        const ib = order(sb, q.end);
        {
          // the cut of arm a: its station at the junction
          const i = ia[0] as number;
          const st = sa.st[i] as Station;
          const A = centreOf(st);
          // the point beside it on the other arm: the foot on a segment of its centre line, not past either end
          let best: { j: number; t: number; d: number; half: number } | null = null;
          let alongB = 0;
          for (let m = 0; m + 1 < ib.length && alongB <= BESIDE_REACH_M; m++) {
            const j0 = ib[m] as number;
            const j1 = ib[m + 1] as number;
            const B0 = centreOf(sb.st[j0] as Station);
            const B1 = centreOf(sb.st[j1] as Station);
            const dx = B1.x - B0.x;
            const dz = B1.z - B0.z;
            const len2 = dx * dx + dz * dz;
            alongB += Math.sqrt(len2);
            if (len2 < 1e-9) continue;
            const u = ((A.x - B0.x) * dx + (A.z - B0.z) * dz) / len2;
            if (u < 0 || u > 1) continue;
            const d = Math.hypot(A.x - (B0.x + u * dx), A.z - (B0.z + u * dz));
            if (!best || d < best.d) {
              // station numbers rise with t: the lower station first
              const lo = Math.min(j0, j1);
              best = { j: lo, t: lo === j0 ? u : 1 - u, d, half: B0.half + (B1.half - B0.half) * u };
            }
          }
          if (!best) continue;
          // the two are of one level there: a deck or an underpass that ends beside a road on the ground is a fault
          // of the road map (ROAD_RULES.md 21.23, the listed level junctions), not a surface to flatten
          const o0 = sb.st[best.j] as Station;
          const o1 = sb.st[best.j + 1] as Station;
          if (o0.layer !== st.layer || o1.layer !== st.layer || o0.bridge !== st.bridge || o1.bridge !== st.bridge) continue;
          const gap = Math.max(0, best.d - A.half - best.half);
          if (gap > BESIDE_GAP_M) continue;
          out.push({ junction: ji, strip: p.strip, station: i, other: q.strip, otherStation: best.j, t: best.t, gapM: gap, stepM: BESIDE_STEP_M + BESIDE_SLOPE * gap });
        }
      }
    }
  });
  return out;
}
