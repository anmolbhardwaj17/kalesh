// Walls on every free edge of a lowered or raised road (P2-192, OWNER_EYE "a known underpass is an underpass again,
// with its walls"). The terrain keeps the ground at its own height beside every free edge of a face that is not at
// grade and expects a wall there (terrain/collect.ts meetOf, MEET_WALL: a strip face between stations that are not
// both at grade, and a junction face whose arms are in a cut or on fill). structures.ts builds the side walls
// station by station on the two outer borders of a strip only. So a junction inside a dip (Tilak Marg meets Bahadur
// Shah Zafar Marg under the Tilak Bridge dip) had no wall on any of its free edges, and a strip side was left bare
// where that border is not one edge of the face set between two stations (a neighbouring piece put a vertex on it):
// the ground stood 0.3 to 2.3 m over the road with nothing between, and the player saw under the ground at the Minto
// Bridge, Tilak Bridge and SPM Marg underpasses. Rule: every free edge the ground meets like a wall gets a face: up
// to the ground and its parapet where the road is lowered, down to under the ground where it is raised. An edge the
// side walls already looked at is left to them, an edge across the end of a strip where a driving lane ends free
// (the road goes on there) is never walled, except at a dead end of the lane model (nothing goes on: its end wall). Pure.
import { smoothstep } from '../roads/curve.ts';
import { PARAPET_RAISE } from '../roads/model.ts';
import type { Station, Strip } from '../roads/model.ts';
import { edgeKey } from './conform.ts';
import type { EdgeMap } from './conform.ts';
import { CUT_WALL, LANE_KINDS } from './faces.ts';
import type { FaceSet } from './faces.ts';
import type { MeshInput } from './input.ts';
import type { Sink, V3 } from './solids.ts';
import { K_DECK, K_GRADE, K_TUNNEL } from './stripfaces.ts';

/** A step smaller than this between the road edge and the ground needs no face (m): the kerb face covers it. */
export const FREE_WALL_MIN_M = 0.02;
/** A raised edge's face goes this far under the ground (m), as the retaining walls of structures.ts do. */
export const FREE_WALL_FOOT_M = 0.6;
/** A junction edge this near the cut line of one of its arms, and along it, is that arm's mouth (m). */
export const MOUTH_NEAR_M = 0.5;
/** An edge across a strip this near a station's cross-section, along the strip, lies on it (m). */
export const SECTION_NEAR_M = 0.3;
const KEY = 4194304;
/** Face kinds a vehicle drives on (faces.ts LANE_KINDS: drive, parking). */
const DRIVEN: ReadonlySet<number> = new Set([LANE_KINDS.indexOf('drive'), LANE_KINDS.indexOf('parking')]);

export interface FreeWallReport {
  /** Free edges of faces the ground meets like a wall: of strips, of junctions. */
  wallEdges: number;
  junctionEdges: number;
  /** Of them, edges the side walls of structures.ts looked at (built, capped or left out by the wall rules). */
  fromSides: number;
  /** Edges level with the ground at both ends: nothing to close. */
  level: number;
  /** Edges that run across the end of a strip, or along the mouth of a junction's arm: never walled here. */
  across: number;
  /** Edges across a dead end of the lane model: walled like any free edge (P2-231). */
  deadEnds: number;
  /** Edges of a driving lane that run across the road inside a stretch (the nose of an island): walled like any free edge (P2-231). */
  noses: number;
  /** Faces added by this rule: walls up to the ground (lowered) and faces down under it (raised), with their length. */
  lowered: number;
  raised: number;
  /** Of the added faces, those on junction edges. */
  onJunctions: number;
  addedM: number;
  /** Added walls stopped at the surface of another road, or left out because one lies at their foot. */
  capped: number;
  leftOut: number;
  /** The highest step closed (m) and the first places (block metres; strip: the strip number, or strips + junction number). */
  maxStepM: number;
  list: { x: number; z: number; strip: number; station: number; stepM: number }[];
}

export const emptyFreeWalls = (): FreeWallReport => ({ wallEdges: 0, junctionEdges: 0, fromSides: 0, level: 0, across: 0, deadEnds: 0, noses: 0, lowered: 0, raised: 0, onJunctions: 0, addedM: 0, capped: 0, leftOut: 0, maxStepM: 0, list: [] });

interface Span {
  piece: number;
  a: [number, number];
  b: [number, number];
  out: [number, number];
  lo: [number, number];
  hi: [number, number];
}

export interface FreeWallOptions {
  /** A tunnel station this far under the ground is roofed (structures.ts ROOF_DEPTH_M): its walls go to the roof and are the side walls' own. */
  roofDepth: number;
  /** Width of the top of a wall (structures.ts PARAPET_WIDTH_M). */
  parapetWidth: number;
  /** The tops of a lowered wall by the rule of wallclear.ts: null when it stands in no other road, else the capped tops (at the foot: no wall). */
  ruleTops?: (span: Span) => [number, number] | null;
  /** True when a raised edge's face would stand in the face of another road (wallclear.ts surfacesInSpan with the edge offsets). */
  inRoad?: (span: Span) => boolean;
  /** The two edge points of a strip's cross-section at a station (structures.ts borders): the cut line of a junction's arm. */
  width?: (strip: number, station: number) => [V3, V3];
  /** Junctions that have their own walls (under a tunnel roof, junctionroofs.ts). */
  skipJunctions?: ReadonlySet<number>;
}

/**
 * Builds the missing faces. `sided`: the directed edges (conform.ts edgeKey, in the face's own direction) that the
 * side walls of structures.ts took care of.
 */
export function buildFreeWalls(input: Pick<MeshInput, 'strips' | 'kinds' | 'junctions'> & Partial<Pick<MeshInput, 'ends'>>, fs: FaceSet, edges: EdgeMap, sink: Sink, sided: ReadonlySet<number>, opt: FreeWallOptions): FreeWallReport {
  const out = emptyFreeWalls();
  const strips = input.strips.length;
  const roofed = (st: Station, k: number): boolean => k === K_TUNNEL && st.g - st.h >= opt.roofDepth;
  // a junction's arms: where each ends, with the ground and the road height there and its cut line
  interface ArmEnd { x: number; z: number; g: number; h: number; l: V3 | null; r: V3 | null }
  const armsOf = new Map<number, ArmEnd[]>();
  const arms = (ji: number): ArmEnd[] => {
    let list = armsOf.get(ji);
    if (!list) {
      list = (input.junctions[ji]?.arms ?? []).map((a) => {
        const s = input.strips[a.strip] as Strip;
        const e = a.end === 'start' ? 0 : s.st.length - 1;
        const st = s.st[e] as Station;
        const w = opt.width?.(a.strip, e) ?? null;
        return { x: st.x, z: st.z, g: st.g, h: st.h, l: w ? w[0] : null, r: w ? w[1] : null };
      });
      armsOf.set(ji, list);
    }
    return list;
  };
  // in the order of the edge keys, so the mesh is the same on every run
  const keys = [...edges.at.keys()].sort((p, q) => p - q);
  // the cross-sections of strips where a driving lane ends free (strip number * 65536 + station)
  const openEnds = new Set<number>();
  for (const key of keys) {
    const c = edges.at.get(key) as number;
    const f = edges.owner[c] as number;
    const si = fs.piece[f] as number;
    const i = fs.station[f] as number;
    if (si >= strips || i < 0 || !DRIVEN.has(fs.kind[f] as number)) continue;
    const a = Math.floor(key / KEY);
    const b = key % KEY;
    if (a === b || edges.at.has(edgeKey(b, a))) continue;
    const s = input.strips[si] as Strip;
    const p = s.st[i] as Station | undefined;
    const q = s.st[i + 1] as Station | undefined;
    if (!p || !q) continue;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const l2 = dx * dx + dz * dz;
    const ex = (fs.vx[b] as number) - (fs.vx[a] as number);
    const ez = (fs.vz[b] as number) - (fs.vz[a] as number);
    const len = Math.hypot(ex, ez);
    if (!(l2 > 0) || len < 1e-6 || Math.abs(ex * dx + ez * dz) >= 0.5 * len * Math.sqrt(l2)) continue;
    const t = (((fs.vx[a] as number) + (fs.vx[b] as number)) / 2 - p.x) * dx + (((fs.vz[a] as number) + (fs.vz[b] as number)) / 2 - p.z) * dz;
    // on a station's cross-section only: an edge across the road inside a stretch is an island's nose, no end
    const sl = Math.sqrt(l2);
    const tt = Math.max(0, Math.min(1, t / l2));
    if (tt * sl >= SECTION_NEAR_M && (1 - tt) * sl >= SECTION_NEAR_M) continue;
    openEnds.add(si * 65536 + (t / l2 < 0.5 ? i : i + 1));
  }
  // the cross-sections where the lane model closes a road as a dead end (P2-231): nothing goes on there, so a
  // lowered or raised dead end gets its end wall (the basement ramps at Connaught Place ended in a cut 2 m deep
  // with the ground standing open over the last metre of road)
  const deadEnds = new Set<number>();
  for (const e of input.ends ?? []) {
    if (e.kind !== 'dead_end') continue;
    const s = input.strips[e.strip] as Strip | undefined;
    if (s) deadEnds.add(e.strip * 65536 + (e.end === 'start' ? 0 : s.st.length - 1));
  }
  for (const key of keys) {
    const c = edges.at.get(key) as number;
    const f = edges.owner[c] as number;
    const si = fs.piece[f] as number;
    const a = Math.floor(key / KEY);
    const b = key % KEY;
    if (a === b || edges.at.has(edgeKey(b, a))) continue;
    const ax = fs.vx[a] as number;
    const az = fs.vz[a] as number;
    const bx = fs.vx[b] as number;
    const bz = fs.vz[b] as number;
    const ex = bx - ax;
    const ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 1e-6) continue;
    const start = fs.start[f] as number;
    const n = fs.len[f] as number;
    const ya = fs.ys[c] as number;
    const yb = fs.ys[start + ((c - start + 1) % n)] as number;
    // the ground and the carriageway height at the two ends of the edge
    let ga: number;
    let gb: number;
    let ha: number;
    let hb: number;
    let station = -1;
    if (si < strips) {
      const i = fs.station[f] as number;
      if (i < 0) continue;
      const s = input.strips[si] as Strip;
      const kind = input.kinds[si] as ArrayLike<number>;
      const p = s.st[i] as Station | undefined;
      const q = s.st[i + 1] as Station | undefined;
      if (!p || !q) continue;
      const kp = kind[i] as number;
      const kq = kind[i + 1] as number;
      // what the ground does there (terrain/collect.ts meetOf): at grade it comes to the edge, under a deck or over a roofed tunnel it passes
      if (kp === K_GRADE && kq === K_GRADE) continue;
      if (kp === K_DECK || kq === K_DECK) continue;
      if (roofed(p, kp) && roofed(q, kq)) continue;
      out.wallEdges++;
      if (sided.has(key)) {
        out.fromSides++;
        continue;
      }
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const l2 = dx * dx + dz * dz;
      const along = (x: number, z: number): number => (l2 > 0 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l2)) : 0);
      const ta = along(ax, az);
      const tb = along(bx, bz);
      // an edge across the strip lies on one of its cross-sections. Where a driving lane ends free there, the road
      // goes on in another bake (a join at the stage outline) or ends at a cap: a wall across it would shut the road.
      // Where every driving lane goes on, the free end of a gore, a median, a kerb or a footpath is a real edge (the
      // nose of a split: the ground begins between the two branches) and gets its wall.
      if (l2 > 0 && Math.abs(ex * dx + ez * dz) < 0.5 * len * Math.sqrt(l2)) {
        const at = si * 65536 + (ta + tb < 1 ? i : i + 1);
        // on the cross-section of a station (the end of the strip, or past it), not inside the stretch between two:
        // an edge across the road inside a stretch is the nose of an island the carriageway runs round (P2-231, the
        // island south of the Tilak Bridge junction: its tip had no wall)
        const sl = Math.sqrt(l2);
        const onSection = (ta * sl < SECTION_NEAR_M && tb * sl < SECTION_NEAR_M) || ((1 - ta) * sl < SECTION_NEAR_M && (1 - tb) * sl < SECTION_NEAR_M);
        if (deadEnds.has(at)) out.deadEnds++;
        else if (onSection && (DRIVEN.has(fs.kind[f] as number) || openEnds.has(at))) {
          out.across++;
          continue;
        } else if (DRIVEN.has(fs.kind[f] as number)) out.noses++;
      }
      ga = p.g + (q.g - p.g) * ta;
      gb = p.g + (q.g - p.g) * tb;
      ha = p.h + (q.h - p.h) * ta;
      hb = p.h + (q.h - p.h) * tb;
      station = i;
    } else {
      // a junction face: the ground meets it like a wall when its arms are in a cut or on fill (junctionfaces.ts cut)
      const ji = si - strips;
      if (fs.cut[f] !== CUT_WALL || opt.skipJunctions?.has(ji)) continue;
      const list = arms(ji);
      if (!list.length) continue;
      out.wallEdges++;
      out.junctionEdges++;
      // along the cut line of an arm: the arm's mouth (its strip did not join: the road still goes on there)
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      let mouth = false;
      for (const arm of list) {
        if (!arm.l || !arm.r) continue;
        const wx = arm.r[0] - arm.l[0];
        const wz = arm.r[2] - arm.l[2];
        const w2 = wx * wx + wz * wz;
        if (w2 < 1e-9) continue;
        const t = ((mx - arm.l[0]) * wx + (mz - arm.l[2]) * wz) / w2;
        if (t < -0.05 || t > 1.05) continue;
        const d = Math.hypot(mx - arm.l[0] - t * wx, mz - arm.l[2] - t * wz);
        if (d < MOUTH_NEAR_M && Math.abs(ex * wx + ez * wz) > 0.7 * len * Math.sqrt(w2)) mouth = true;
      }
      if (mouth) {
        out.across++;
        continue;
      }
      // between the arm ends, each weighted by one over its distance squared: the same at a vertex two edges share
      const at = (x: number, z: number): [number, number] => {
        let sw = 0;
        let sg = 0;
        let sh = 0;
        for (const arm of list) {
          const d2 = (x - arm.x) * (x - arm.x) + (z - arm.z) * (z - arm.z);
          const w = 1 / Math.max(d2, 1e-4);
          sw += w;
          sg += w * arm.g;
          sh += w * arm.h;
        }
        return [sg / sw, sh / sw];
      };
      [ga, ha] = at(ax, az);
      [gb, hb] = at(bx, bz);
    }
    // away from the face: the side of the edge its middle is not on
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < n; k++) {
      const id = fs.ids[start + k] as number;
      cx += (fs.vx[id] as number) / n;
      cz += (fs.vz[id] as number) / n;
    }
    let ox = -ez / len;
    let oz = ex / len;
    if (ox * (cx - ax) + oz * (cz - az) > 0) {
      ox = -ox;
      oz = -oz;
    }
    const outward: V3 = [ox, 0, oz];
    const inward: V3 = [-ox, 0, -oz];
    const A = (y: number, off = 0): V3 => [ax + ox * off, y, az + oz * off];
    const B = (y: number, off = 0): V3 => [bx + ox * off, y, bz + oz * off];
    const downA = ga - ya;
    const downB = gb - yb;
    if (Math.abs(downA) < FREE_WALL_MIN_M && Math.abs(downB) < FREE_WALL_MIN_M) {
      out.level++;
      continue;
    }
    const step = Math.max(Math.abs(downA), Math.abs(downB));
    const note = (): void => {
      out.addedM += len;
      if (si >= strips) out.onJunctions++;
      out.maxStepM = Math.max(out.maxStepM, step);
      if (out.list.length < 40) out.list.push({ x: Math.round(((ax + bx) / 2) * 10) / 10, z: Math.round(((az + bz) / 2) * 10) / 10, strip: si, station, stepM: Math.round(step * 100) / 100 });
    };
    if (downA + downB > 0) {
      // lowered: a wall up from the edge to the ground and the parapet over it (structures.ts openTop)
      const top = (g: number, h: number, y: number): number => Math.max(y, g + (g - h > 0.6 ? PARAPET_RAISE * smoothstep((g - h - 0.6) / 1.2) : 0));
      let t0 = top(ga, ha, ya);
      let t1 = top(gb, hb, yb);
      const capped = opt.ruleTops?.({ piece: si, a: [ax, az], b: [bx, bz], out: [ox, oz], lo: [ya, yb], hi: [t0, t1] }) ?? null;
      if (capped) {
        [t0, t1] = capped;
        out.capped++;
      }
      if (t0 - ya < FREE_WALL_MIN_M && t1 - yb < FREE_WALL_MIN_M) {
        if (capped) out.leftOut++;
        else out.level++;
        continue;
      }
      sink.quad('wall', A(ya), B(yb), B(t1), A(t0), inward);
      if (!capped) {
        const parapet = t0 - ga > 0.05 || t1 - gb > 0.05;
        // the parapet mesh is the strips' own (mesh/checks.ts: every parapet triangle lies beside a structure station
        // of a strip): round a junction the top and the back of the wall are wall
        const mat = parapet && si < strips ? 'parapet' : 'wall';
        sink.quad(mat, A(t0), B(t1), B(t1, opt.parapetWidth), A(t0, opt.parapetWidth), [0, 1, 0]);
        if (parapet) sink.quad(mat, A(t0, opt.parapetWidth), B(t1, opt.parapetWidth), B(Math.min(gb, t1), opt.parapetWidth), A(Math.min(ga, t0), opt.parapetWidth), outward);
      }
      out.lowered++;
      note();
    } else {
      // raised: the side of the fill, from the edge down to under the ground
      const f0 = Math.min(ga - FREE_WALL_FOOT_M, ya);
      const f1 = Math.min(gb - FREE_WALL_FOOT_M, yb);
      if (opt.inRoad?.({ piece: si, a: [ax, az], b: [bx, bz], out: [ox, oz], lo: [f0, f1], hi: [ya, yb] })) {
        out.leftOut++;
        continue;
      }
      sink.quad('retaining', A(ya), B(yb), B(f1), A(f0), outward);
      out.raised++;
      note();
    }
  }
  out.addedM = Math.round(out.addedM * 10) / 10;
  out.maxStepM = Math.round(out.maxStepM * 100) / 100;
  return out;
}
