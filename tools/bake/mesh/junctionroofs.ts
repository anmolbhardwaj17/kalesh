// Junctions under a tunnel roof (P2-192, OWNER_EYE "no road face below the ground"). The ground runs over every
// junction of a lowered sheet like a lid (terrain/collect.ts meetOf), and until now only strips had a roof: a
// junction where a tunnel begins (the U-turn underpasses of Mathura Road, the basement ramps north of Connaught
// Place) lay under the ground with the sky above it, and the cut ramps that reach it ended at an open slit.
// Rule: a junction on a lowered sheet with an arm that is roofed where it meets the junction is part of the tunnel.
// It gets a ceiling over its faces, walls on its free edges up to the ceiling, a headwall across the mouth of every
// arm that is open to the sky (structures.ts builds it, the ground closes on it), and a downstand where a roofed
// arm's ceiling is higher than its own. The ceiling stands HEADROOM over the surface, less where an arm is not deep
// enough for the ground to pass over it (it keeps ROOF_COVER_M under the ground there); a junction with less than
// MIN_HEADROOM_M left is not roofed and stays in the count of roads under the ground. Pure.
import { HEADROOM } from '../roads/model.ts';
import type { Station, Strip } from '../roads/model.ts';
import { edgeKey } from './conform.ts';
import type { EdgeMap } from './conform.ts';
import type { FaceSet } from './faces.ts';
import type { MeshInput } from './input.ts';
import { triangulateRing } from './solids.ts';
import type { Sink, V3 } from './solids.ts';
import { K_CUT, K_TUNNEL } from './stripfaces.ts';

/** The ground keeps this much over a junction's ceiling (m). */
export const ROOF_COVER_M = 0.4;
/** A junction with less headroom than this under the ground is not roofed (m). */
export const MIN_HEADROOM_M = 3;
/** Faces of a sheet from this number on lie under the ground (stripfaces.ts sheetOf). */
const LOWERED_SHEET = 2000;

export interface RoofedJunction {
  junction: number;
  /** Ceiling height over the surface (m). */
  rise: number;
  /** The arms, each with its end station index and whether its last segment is roofed. */
  arms: { strip: number; station: number; roofed: boolean }[];
}

/** The station index of a strip end. */
const endAt = (s: Strip, end: 'start' | 'end'): number => (end === 'start' ? 0 : s.st.length - 1);

/**
 * The junctions under a roof: on a lowered sheet, an arm roofed where it meets the junction (`roofDepth`: a tunnel
 * station this far under the ground is roofed, structures.ts ROOF_DEPTH_M), every arm lowered, and the headroom left
 * under the ground at least MIN_HEADROOM_M.
 */
export function roofedJunctions(input: Pick<MeshInput, 'strips' | 'junctions' | 'kinds'>, fs: Pick<FaceSet, 'faces' | 'piece' | 'sheet'>, roofDepth: number): RoofedJunction[] {
  const lowered = new Set<number>();
  for (let f = 0; f < fs.faces; f++) {
    const piece = fs.piece[f] as number;
    if (piece >= input.strips.length && (fs.sheet[f] as number) >= LOWERED_SHEET) lowered.add(piece - input.strips.length);
  }
  const out: RoofedJunction[] = [];
  for (const ji of [...lowered].sort((a, b) => a - b)) {
    const j = input.junctions[ji];
    if (!j || !j.arms.length) continue;
    let any = false;
    let all = true;
    let rise = HEADROOM;
    const arms = j.arms.map((a) => {
      const s = input.strips[a.strip] as Strip;
      const kind = input.kinds[a.strip] as ArrayLike<number>;
      const e = endAt(s, a.end);
      const inner = a.end === 'start' ? Math.min(1, s.st.length - 1) : Math.max(0, s.st.length - 2);
      const st = s.st[e] as Station;
      const k = kind[e] as number;
      const isRoofed = (x: Station, kx: number): boolean => kx === K_TUNNEL && x.g - x.h >= roofDepth;
      const roofed = isRoofed(st, k) && isRoofed(s.st[inner] as Station, kind[inner] as number);
      if (isRoofed(st, k)) any = true;
      if (k !== K_TUNNEL && k !== K_CUT) all = false;
      rise = Math.min(rise, st.g - st.h - ROOF_COVER_M);
      return { strip: a.strip, station: e, roofed };
    });
    if (!any || !all || rise < MIN_HEADROOM_M) continue;
    out.push({ junction: ji, rise: Math.round(rise * 1000) / 1000, arms });
  }
  return out;
}

export interface JunctionRoofReport {
  junctions: number;
  ceilings: number;
  walls: number;
  downstands: number;
}

/**
 * The ceiling, the walls on the free edges and the downstands of the roofed junctions. `width(strip, station)` gives
 * the two edge points of a strip's cross-section there (structures.ts borders).
 */
export function buildJunctionRoofs(input: Pick<MeshInput, 'strips' | 'junctions'>, fs: FaceSet, edges: EdgeMap, sink: Sink, roofed: readonly RoofedJunction[], width: (strip: number, station: number) => [V3, V3]): JunctionRoofReport {
  const out: JunctionRoofReport = { junctions: roofed.length, ceilings: 0, walls: 0, downstands: 0 };
  const riseOf = new Map(roofed.map((r) => [r.junction + input.strips.length, r.rise]));
  for (let f = 0; f < fs.faces; f++) {
    const rise = riseOf.get(fs.piece[f] as number);
    if (rise === undefined) continue;
    const s = fs.start[f] as number;
    const n = fs.len[f] as number;
    const P = (k: number, up: number): V3 => {
      const id = fs.ids[s + k] as number;
      return [fs.vx[id] as number, (fs.ys[s + k] as number) - (fs.raise[f] as number) + up, fs.vz[id] as number];
    };
    const idx = n === 3 ? [0, 1, 2] : triangulateRing(fs.ring(f));
    for (let k = 0; k + 2 < idx.length; k += 3) {
      sink.tri('ceiling', P(idx[k] as number, rise), P(idx[k + 1] as number, rise), P(idx[k + 2] as number, rise), [0, -1, 0]);
      out.ceilings++;
    }
    // a free edge: no face on its other side (an arm's end and a neighbouring junction face share theirs)
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < n; k++) {
      const p = P(k, 0);
      cx += p[0] / n;
      cz += p[2] / n;
    }
    for (let k = 0; k < n; k++) {
      const a = fs.ids[s + k] as number;
      const b = fs.ids[s + ((k + 1) % n)] as number;
      if (a === b || edges.at.has(edgeKey(b, a))) continue;
      const pa = P(k, 0);
      const pb = P((k + 1) % n, 0);
      const ex = pb[0] - pa[0];
      const ez = pb[2] - pa[2];
      const len = Math.hypot(ex, ez);
      if (len < 1e-6) continue;
      // the wall faces the junction: its normal points from the edge to the face's middle
      let nx = -ez / len;
      let nz = ex / len;
      if (nx * (cx - pa[0]) + nz * (cz - pa[2]) < 0) {
        nx = -nx;
        nz = -nz;
      }
      sink.quad('wall', pa, pb, P((k + 1) % n, rise), P(k, rise), [nx, 0, nz]);
      out.walls++;
    }
  }
  // a roofed arm whose own ceiling is higher: the step between the two ceilings is closed, seen from both sides
  for (const r of roofed) {
    if (r.rise > HEADROOM - 0.02) continue;
    for (const a of r.arms) {
      if (!a.roofed) continue;
      const [l, rr] = width(a.strip, a.station);
      const lo = (p: V3): V3 => [p[0], p[1] + r.rise, p[2]];
      const hi = (p: V3): V3 => [p[0], p[1] + HEADROOM, p[2]];
      const ex = rr[0] - l[0];
      const ez = rr[2] - l[2];
      const len = Math.hypot(ex, ez) || 1;
      for (const sgn of [1, -1]) sink.quad('wall', lo(l), lo(rr), hi(rr), hi(l), [(-ez / len) * sgn, 0, (ex / len) * sgn]);
      out.downstands++;
    }
  }
  return out;
}
