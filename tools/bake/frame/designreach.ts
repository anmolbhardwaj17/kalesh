// The design's own reach (P2-193): the parts of the final road map per vehicle, worked out the way its stitch does
// (tools/roads_stitch.mjs `checks.networks`: a directed graph of junctions, a two-way piece both ways, a one-way
// piece from a to b), and which design piece every built lane piece belongs to. The reach check of the built lanes
// (edgechecks.ts) is held against this: a lane of a piece the design can reach must be reached. Pure.
import type { BuiltLane } from './edgelanes.ts';
import { strongParts } from './lanewalk.ts';

export interface DesignPiece {
  id: string;
  src: string;
  status: string;
  oneway: boolean;
  a: number;
  b: number;
  km: number;
  cls?: string;
  pattern?: string;
  level?: number;
  access?: Record<string, boolean>;
  pts: [number, number][];
}

/** The lane modes of the tiles and the design's name for each. */
export const DESIGN_MODE: Readonly<Record<string, string>> = { car: 'car', auto: 'auto', two_wheeler: 'scooter' };
/** The statuses a player drives on. */
const USABLE: ReadonlySet<string> = new Set(['open', 'drive']);
/** The statuses the frame bake builds (network.ts BUILT_STATUS) and the pilot's source name. */
const BUILT: ReadonlySet<string> = new Set(['open', 'drive', 'set', 'closed']);
const PILOT_SRC = 'baked pilot';
/** A pilot lane this near the line of a design piece laid on its road is that piece's lane (m). */
const LAID_M = 8;

/** True when a vehicle of the design mode may drive the piece. */
export const designUsable = (p: DesignPiece, dm: string): boolean => USABLE.has(p.status) && p.access?.[dm] !== false;

export interface DesignReach {
  /** Per piece: 1 in the main part, 2 usable and outside it (a one-way stretch at an exit or a closed arm), 0 not usable. */
  state: Uint8Array;
  parts: number;
  km: { usable: number; main: number; outside: number };
  outside: number[];
}

/** The main part of the design's network for one design mode (car, auto, scooter). */
export function designReach(net: { nodes: unknown[]; pieces: DesignPiece[] }, dm: string): DesignReach {
  const n = net.nodes.length;
  const succ: number[][] = Array.from({ length: n }, () => []);
  const used = new Uint8Array(n);
  for (const p of net.pieces) {
    if (!designUsable(p, dm)) continue;
    (succ[p.a] as number[]).push(p.b);
    if (!p.oneway) (succ[p.b] as number[]).push(p.a);
    used[p.a] = 1;
    used[p.b] = 1;
  }
  const { part } = strongParts(n, (v) => succ[v] as number[], (v) => used[v] === 1);
  const size = new Map<number, number>();
  for (const p of net.pieces) if (designUsable(p, dm) && part[p.a] === part[p.b]) size.set(part[p.a] as number, (size.get(part[p.a] as number) ?? 0) + p.km);
  let main = -1;
  let best = -1;
  for (const [k, s] of size) if (s > best) {
    best = s;
    main = k;
  }
  const state = new Uint8Array(net.pieces.length);
  const km = { usable: 0, main: 0, outside: 0 };
  const outside: number[] = [];
  net.pieces.forEach((p, i) => {
    if (!designUsable(p, dm)) return;
    km.usable += p.km;
    if (part[p.a] === main && part[p.b] === main) {
      state[i] = 1;
      km.main += p.km;
    } else {
      state[i] = 2;
      km.outside += p.km;
      outside.push(i);
    }
  });
  return { state, parts: size.size, km, outside };
}

/** The frame bake's key of every piece it builds ("<id>" or "<id>~<n>" for the n-th piece of one id; network.ts) to its index. */
export function framePieceKeys(pieces: readonly DesignPiece[]): Map<string, number> {
  const seen = new Map<string, number>();
  const out = new Map<string, number>();
  pieces.forEach((p, i) => {
    if (p.src === PILOT_SRC || !BUILT.has(p.status)) return;
    const n = seen.get(p.id) ?? 0;
    seen.set(p.id, n + 1);
    out.set(n === 0 ? p.id : `${p.id}~${n}`, i);
  });
  return out;
}

export interface LaneSources {
  /** The edge of every strip of the pilot lane model and of the frame lane model (lanes.json `strips[].edge`). */
  pilotStrips: readonly string[];
  frameStrips: readonly string[];
  /** The design piece keys of every edge of the frame's repaired graph (its `pieces[].way` without "frame/"). */
  frameEdges: ReadonlyMap<string, readonly string[]>;
  /** World metres of the design's origin. */
  offset: { x: number; z: number };
}

/**
 * The design piece of every built lane piece (-1: a junction path, or a strip of the lane model with no road of its
 * own, as the short strips inside a split). A strip's edge may hold several pieces (a chain of the frame graph, a
 * baked edge the stitch cut): the piece nearest the middle of the lane piece is taken.
 */
export function lanePieceIndex(lanes: readonly BuiltLane[], pieces: readonly DesignPiece[], src: LaneSources): Int32Array {
  const keys = framePieceKeys(pieces);
  const pilot = new Map<string, number[]>();
  pieces.forEach((p, i) => {
    if (p.src !== PILOT_SRC) return;
    const g = pilot.get(p.id);
    if (g) g.push(i);
    else pilot.set(p.id, [i]);
  });
  const far = (x: number, z: number, p: DesignPiece): number => {
    let best = Infinity;
    for (let k = 0; k + 1 < p.pts.length; k++) {
      const ax = (p.pts[k] as [number, number])[0] * 1000 + src.offset.x;
      const az = -(p.pts[k] as [number, number])[1] * 1000 + src.offset.z;
      const vx = (p.pts[k + 1] as [number, number])[0] * 1000 + src.offset.x - ax;
      const vz = -(p.pts[k + 1] as [number, number])[1] * 1000 + src.offset.z - az;
      const L2 = vx * vx + vz * vz;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)) : 0;
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
    return best;
  };
  // pieces the frame bake could not build because they lie on a baked pilot road (a join piece the design laid on a
  // road the pilot holds as backdrop): where such a piece is usable, the pilot lanes under it are its lanes (ROAD_RULES
  // 21.3: the copy that can be used wins)
  const builtKeys = new Set<string>();
  for (const ks of src.frameEdges.values()) for (const k of ks) builtKeys.add(k);
  const laid = [...keys.entries()].filter(([k, pi]) => !builtKeys.has(k) && src.frameEdges.size > 0 && ((pieces[pi] as DesignPiece).status === 'open' || (pieces[pi] as DesignPiece).status === 'drive') && (pieces[pi] as DesignPiece).km >= 0.05).map(([, pi]) => {
    const p = pieces[pi] as DesignPiece;
    const xs = p.pts.map((q) => q[0] * 1000 + src.offset.x);
    const zs = p.pts.map((q) => -q[1] * 1000 + src.offset.z);
    return { pi, minX: Math.min(...xs) - LAID_M, maxX: Math.max(...xs) + LAID_M, minZ: Math.min(...zs) - LAID_M, maxZ: Math.max(...zs) + LAID_M };
  });
  const usableStatus = (pi: number): boolean => pi >= 0 && ((pieces[pi] as DesignPiece).status === 'open' || (pieces[pi] as DesignPiece).status === 'drive');
  const out = new Int32Array(lanes.length).fill(-1);
  const overlay = (l: BuiltLane, i: number): void => {
    if (!laid.length || usableStatus(out[i] as number)) return;
    const k = Math.floor(l.pts.length / 6) * 3;
    const x = l.pts[k] as number;
    const z = l.pts[k + 2] as number;
    for (const u of laid) {
      if (x < u.minX || x > u.maxX || z < u.minZ || z > u.maxZ) continue;
      const p = pieces[u.pi] as DesignPiece;
      if ((p.level ?? 0) !== (l.layer ?? 0) || far(x, z, p) > LAID_M) continue;
      // the whole lane piece runs beside the laid piece's line (a join piece is drawn straight from junction to
      // junction: up to a carriageway's width off the baked road it stands for)
      const a = far(l.pts[0] as number, l.pts[2] as number, p);
      const b = far(l.pts[l.pts.length - 3] as number, l.pts[l.pts.length - 1] as number, p);
      if (a < LAID_M * 1.5 && b < LAID_M * 1.5) out[i] = u.pi;
    }
  };
  lanes.forEach((l, i) => {
    if (l.kind !== 'lane') return;
    const m = /^(f?)s(\d+)\./.exec(l.id);
    if (!m) return;
    const strip = Number(m[2]);
    let cands: number[];
    if (m[1]) {
      const edge = src.frameStrips[strip];
      if (edge === undefined) return;
      cands = (src.frameEdges.get(edge) ?? [edge]).map((k) => keys.get(k)).filter((x): x is number => x !== undefined);
    } else {
      const edge = src.pilotStrips[strip];
      if (edge === undefined) return;
      cands = pilot.get(edge) ?? [];
    }
    if (!cands.length) {
      if (!m[1]) overlay(l, i);
      return;
    }
    if (cands.length === 1) {
      out[i] = cands[0] as number;
      if (!m[1]) overlay(l, i);
      return;
    }
    const k = Math.floor(l.pts.length / 6) * 3;
    const x = l.pts[k] as number;
    const z = l.pts[k + 2] as number;
    let best = cands[0] as number;
    let bd = Infinity;
    for (const c of cands) {
      const d = far(x, z, pieces[c] as DesignPiece);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    out[i] = best;
    if (!m[1]) overlay(l, i);
  });
  return out;
}

/**
 * The lanes with every lane piece cut where its road passes from a piece the design leaves open to one it shuts. A
 * baked edge the stitch cut into pieces keeps one id for all of them, and a tile's lane piece (up to 250 m) runs
 * across such a cut: without this the whole lane piece counts as the piece its middle lies on, and a vehicle walks
 * from the open part into the shut part with no link between them to see. The first part keeps the id and names the
 * second in `next`; a lane both ways is linked back the same way.
 */
export function splitAtStatusCuts(lanes: readonly BuiltLane[], pieces: readonly DesignPiece[], src: LaneSources): BuiltLane[] {
  const pilot = new Map<string, number[]>();
  pieces.forEach((p, i) => {
    if (p.src !== PILOT_SRC) return;
    const g = pilot.get(p.id);
    if (g) g.push(i);
    else pilot.set(p.id, [i]);
  });
  const keys = framePieceKeys(pieces);
  const shut = (pi: number): boolean => (pieces[pi] as DesignPiece).status !== 'open' && (pieces[pi] as DesignPiece).status !== 'drive';
  const W = (q: [number, number]): [number, number] => [q[0] * 1000 + src.offset.x, -q[1] * 1000 + src.offset.z];
  /** Where an open and a shut piece of one edge meet: their shared end points. */
  const cutsOf = new Map<string, [number, number][]>();
  const cutsFor = (edge: string, cands: number[]): [number, number][] => {
    const known = cutsOf.get(edge);
    if (known) return known;
    const out: [number, number][] = [];
    for (const a of cands) {
      if (shut(a)) continue;
      for (const b of cands) {
        if (!shut(b)) continue;
        const ea = [W((pieces[a] as DesignPiece).pts[0] as [number, number]), W((pieces[a] as DesignPiece).pts[(pieces[a] as DesignPiece).pts.length - 1] as [number, number])];
        const eb = [W((pieces[b] as DesignPiece).pts[0] as [number, number]), W((pieces[b] as DesignPiece).pts[(pieces[b] as DesignPiece).pts.length - 1] as [number, number])];
        for (const p of ea) for (const q of eb) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5 && !out.some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < 1.5)) out.push(p);
      }
    }
    cutsOf.set(edge, out);
    return out;
  };
  const out: BuiltLane[] = [];
  for (const l of lanes) {
    const m = l.kind === 'lane' ? /^(f?)s(\d+)\./.exec(l.id) : null;
    const edge = m ? (m[1] ? src.frameStrips[Number(m[2])] : src.pilotStrips[Number(m[2])]) : undefined;
    const cands = edge === undefined ? [] : m?.[1] ? (src.frameEdges.get(edge) ?? [edge]).map((k) => keys.get(k)).filter((x): x is number => x !== undefined) : pilot.get(edge) ?? [];
    const cuts = cands.length > 1 && edge !== undefined ? cutsFor(edge, cands) : [];
    // the cut points this lane piece passes (within 8 m, away from its own ends), as [segment, t]
    const at: { seg: number; t: number; x: number; y: number; z: number }[] = [];
    for (const c of cuts) {
      let best: { seg: number; t: number; d: number } | null = null;
      for (let k = 0; k + 5 < l.pts.length; k += 3) {
        const ax = l.pts[k] as number;
        const az = l.pts[k + 2] as number;
        const vx = (l.pts[k + 3] as number) - ax;
        const vz = (l.pts[k + 5] as number) - az;
        const L2 = vx * vx + vz * vz;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((c[0] - ax) * vx + (c[1] - az) * vz) / L2)) : 0;
        const d = Math.hypot(c[0] - ax - vx * t, c[1] - az - vz * t);
        if (!best || d < best.d) best = { seg: k / 3, t, d };
      }
      if (!best || best.d > 8) continue;
      const k = best.seg * 3;
      const x = (l.pts[k] as number) + ((l.pts[k + 3] as number) - (l.pts[k] as number)) * best.t;
      const y = (l.pts[k + 1] as number) + ((l.pts[k + 4] as number) - (l.pts[k + 1] as number)) * best.t;
      const z = (l.pts[k + 2] as number) + ((l.pts[k + 5] as number) - (l.pts[k + 2] as number)) * best.t;
      const n = l.pts.length;
      if (Math.hypot(x - (l.pts[0] as number), z - (l.pts[2] as number)) < 4 || Math.hypot(x - (l.pts[n - 3] as number), z - (l.pts[n - 1] as number)) < 4) continue;
      at.push({ seg: best.seg, t: best.t, x, y, z });
    }
    if (!at.length) {
      out.push(l);
      continue;
    }
    at.sort((p, q) => p.seg + p.t - (q.seg + q.t));
    let from = 0;
    let head: number[] = [];
    const ids = [l.id, ...at.map((_, k) => `${l.id}~${k + 1}`)];
    at.forEach((c, k) => {
      out.push({ ...l, id: ids[k] as string, part: l.part + k / 1000, next: [ids[k + 1] as string], back: k === 0 ? l.back : l.both ? [ids[k - 1] as string] : [], pts: [...head, ...l.pts.slice(from * 3, (c.seg + 1) * 3), c.x, c.y, c.z] });
      head = [c.x, c.y, c.z];
      from = c.seg + 1;
    });
    out.push({ ...l, id: ids[at.length] as string, part: l.part + at.length / 1000, back: l.both ? [ids[at.length - 1] as string] : [], pts: [...head, ...l.pts.slice(from * 3)] });
  }
  return out;
}

