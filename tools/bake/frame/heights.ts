// What the frame bake hands the elevation solve besides the lane model (P2-191): the design height of every station
// on a structure (the final road map's `structure.heightM`, a target of the solve, never a fixed height) and the
// height of every pilot road end a frame road starts on (the pilot's own solved height, so the two meet without a
// step). Also the check of the joins after the solve. Pure.
import type { GraphEdge } from '../graph/build.ts';
import type { P2 } from '../geom.ts';
import { pointSegment } from '../geom.ts';
import type { Strip, StripEnd } from '../roads/model.ts';
import type { LaneBuild } from '../roads/network.ts';
import type { FrameJoin } from './network.ts';

/**
 * Per strip and station: the design height above the ground (a deck) or under it (the roofed stretch of an
 * underpass), NaN where the road is free to follow the ground. `targets` is keyed by the way key of the edge piece.
 */
export function stationTargets(build: Pick<LaneBuild, 'strips' | 'road'>, targets: ReadonlyMap<string, number>): (Float64Array | undefined)[] {
  const byId = new Map<string, GraphEdge>();
  for (const e of build.road.source) byId.set(e.id, e);
  const up = (ways: readonly string[]): number => Math.max(0, ...ways.map((w) => targets.get(w) ?? 0));
  const down = (ways: readonly string[]): number => Math.min(0, ...ways.map((w) => targets.get(w) ?? 0));
  return build.strips.map((s: Strip) => {
    const edge = byId.get(s.edge);
    const out = new Float64Array(s.st.length).fill(NaN);
    let any = false;
    s.st.forEach((st, i) => {
      let t = 0;
      if (edge) {
        const p = edge.pieces.find((q) => st.s <= q.s1 + 1e-6) ?? edge.pieces[edge.pieces.length - 1];
        const v = p ? targets.get(p.way) ?? 0 : 0;
        if (v > 0 && st.bridge) t = v;
        else if (v < 0 && p?.tunnel) t = v;
      } else if (st.bridge && st.layer > 0) t = up(s.ways);
      else if (st.layer < 0 && !st.bridge) t = down(s.ways);
      if (t !== 0) {
        out[i] = t;
        any = true;
      }
    });
    return any ? out : undefined;
  });
}

export interface JoinCheck extends FrameJoin {
  strip: string;
  end: StripEnd;
  /** Where the frame road's reference line ends, and how far that is from the pilot's road end in plan and in height. */
  frameX: number;
  frameZ: number;
  frameH: number;
  pilotH: number | null;
  planM: number;
  heightM: number | null;
  ok: boolean;
}

export const JOIN_PLAN_M = 0.05;
export const JOIN_HEIGHT_M = 0.15;

/** Every join after the solve: the frame strip end against the pilot's road end (its anchor). A join with no strip end is not ok. */
export function checkJoins(build: Pick<LaneBuild, 'strips' | 'ends'>, joins: readonly FrameJoin[], anchors: ReadonlyMap<string, PilotAnchor>): JoinCheck[] {
  const endAt = new Map(build.ends.filter((e) => e.kind === 'map_edge').map((e) => [e.node, e]));
  const r = (v: number): number => Math.round(v * 1000) / 1000;
  return joins.map((j) => {
    const e = endAt.get(j.node);
    const pilotH = anchors.get(j.pilotNode)?.h ?? null;
    if (!e) return { ...j, strip: '', end: 'start' as StripEnd, frameX: NaN, frameZ: NaN, frameH: NaN, pilotH, planM: Infinity, heightM: null, ok: false };
    const s = build.strips[e.strip] as Strip;
    const st = e.end === 'start' ? s.st[0] : s.st[s.st.length - 1];
    const planM = st ? Math.hypot(st.x - j.x, st.z - j.z) : Infinity;
    const heightM = st && pilotH !== null ? Math.abs(st.h - pilotH) : null;
    return { ...j, strip: s.id, end: e.end, frameX: r(st?.x ?? NaN), frameZ: r(st?.z ?? NaN), frameH: r(st?.h ?? NaN), pilotH: pilotH === null ? null : r(pilotH), planM: r(planM), heightM: heightM === null ? null : r(heightM), ok: planM <= JOIN_PLAN_M && heightM !== null && heightM <= JOIN_HEIGHT_M };
  });
}

/** The pilot's lane model and heights as its bake wrote them (lanes.json, elevation.json, graph_repaired.json). */
export interface PilotLaneData {
  strips: { id: string; edge: string; st: number[][] }[];
  junctions: { id: string; nodes: string[]; centre: { x: number; z: number } }[];
  ends: { strip: number; end: StripEnd; node: string; kind: string }[];
  stripHeights: (readonly number[] | undefined)[];
  junctionHeights: ReadonlyMap<string, number>;
  graph: { nodes: readonly { id: string; x: number; z: number }[]; edges: readonly { id: string; a: string; b: string; len: number }[] };
}

/**
 * Where a frame road meets the pilot at one of its map edge nodes. `strip`: on the pilot strip's own end (the lane
 * model may have shortened it a little where it ran onto another surface, or left it as a stub behind a junction
 * cluster). `junction`: the node lies in a pilot junction box that has no arm out of the pilot. `outline`: the pilot
 * road was cut back far behind other pilot surfaces: the frame road starts on the outline.
 */
export interface PilotAnchor {
  node: string;
  kind: 'strip' | 'junction' | 'outline';
  x: number;
  z: number;
  h: number;
  /** Direction of travel out of the pilot at a strip end. */
  out?: P2;
  strip?: string;
  junction?: string;
  /** How far the anchor is from the graph node (m). */
  fromNodeM: number;
}

/** A pilot strip end this far from its map edge node is taken as it is; farther only when nothing of the pilot lies between. */
export const ANCHOR_NEAR_M = 8;
/** Edges shorter than this from a map edge node belong to its end (a node a junction cluster or a stub swallowed). */
const TINY_EDGE_M = 5;

const stripEnd = (st: readonly number[][], end: StripEnd): { p: P2; out: P2 } => {
  const n = st.length;
  const a = (end === 'start' ? st[0] : st[n - 1]) as number[];
  const b = (end === 'start' ? st[1] : st[n - 2]) as number[] | undefined;
  const dx = b ? (a[0] as number) - (b[0] as number) : 0;
  const dz = b ? (a[1] as number) - (b[1] as number) : 0;
  const l = Math.hypot(dx, dz) || 1;
  return { p: { x: a[0] as number, z: a[1] as number }, out: { x: Math.round((dx / l) * 1e6) / 1e6 + 0, z: Math.round((dz / l) * 1e6) / 1e6 + 0 } };
};

/** True when a point lies on a pilot strip's surface (within its outer borders), other than strip `skip`. */
function onPilotSurface(p: P2, data: PilotLaneData, skip: number): boolean {
  for (let si = 0; si < data.strips.length; si++) {
    if (si === skip) continue;
    const st = (data.strips[si] as PilotLaneData['strips'][number]).st;
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i] as number[];
      const b = st[i + 1] as number[];
      const h = pointSegment(p, { x: a[0] as number, z: a[1] as number }, { x: b[0] as number, z: b[1] as number });
      if (h.d > 40) continue;
      const left = Math.max(a[7] as number, b[7] as number);
      const right = Math.min(a[a.length - 1] as number, b[b.length - 1] as number);
      if (h.d <= Math.max(left, -right)) return true;
    }
  }
  return false;
}

/** The pilot side of every map edge node a frame road may start on. Pure. */
export function pilotAnchors(data: PilotLaneData, nodeIds: readonly string[]): Map<string, PilotAnchor> {
  const nodeAt = new Map(data.graph.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, { to: string; len: number }[]>();
  for (const e of data.graph.edges) {
    for (const [p, q] of [[e.a, e.b], [e.b, e.a]] as [string, string][]) {
      const l = adj.get(p);
      if (l) l.push({ to: q, len: e.len });
      else adj.set(p, [{ to: q, len: e.len }]);
    }
  }
  const out = new Map<string, PilotAnchor>();
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  for (const id of nodeIds) {
    const n = nodeAt.get(id);
    if (!n) continue;
    // the node and every node within tiny edges of it
    const near = new Set([id]);
    const stack = [id];
    while (stack.length) {
      const k = stack.pop() as string;
      for (const x of adj.get(k) ?? []) {
        if (x.len < TINY_EDGE_M && !near.has(x.to)) {
          near.add(x.to);
          stack.push(x.to);
        }
      }
    }
    let best: { si: number; end: StripEnd; p: P2; out: P2; d: number } | null = null;
    for (const e of data.ends) {
      if (!near.has(e.node) || (e.kind !== 'map_edge' && e.kind !== 'junction_stub')) continue;
      const s = data.strips[e.strip];
      if (!s || s.st.length < 2) continue;
      const se = stripEnd(s.st, e.end);
      const d = Math.hypot(se.p.x - n.x, se.p.z - n.z);
      if (!best || d < best.d) best = { si: e.strip, end: e.end, p: se.p, out: se.out, d };
    }
    if (best) {
      // a far end is taken only when the stretch to the node is clear of every other pilot surface
      let clear = best.d <= ANCHOR_NEAR_M;
      if (!clear) {
        clear = true;
        const k = Math.ceil(best.d / 2);
        for (let i = 1; i < k && clear; i++) {
          const t = i / k;
          if (onPilotSurface({ x: best.p.x + (n.x - best.p.x) * t, z: best.p.z + (n.z - best.p.z) * t }, data, best.si)) clear = false;
        }
      }
      const hs = data.stripHeights[best.si];
      const h = hs ? (best.end === 'start' ? hs[0] : hs[hs.length - 1]) : undefined;
      if (clear && h !== undefined) {
        out.set(id, { node: id, kind: 'strip', x: r3(best.p.x), z: r3(best.p.z), h, out: best.out, strip: (data.strips[best.si] as { id: string }).id, fromNodeM: r3(best.d) });
        continue;
      }
    }
    const j = data.junctions.find((x) => x.nodes.some((m) => near.has(m)));
    const jh = j ? data.junctionHeights.get(j.id) : undefined;
    if (j && jh !== undefined) {
      out.set(id, { node: id, kind: 'junction', x: n.x, z: n.z, h: jh, junction: j.id, fromNodeM: 0 });
      continue;
    }
    // the outline: the height of the nearest pilot station
    let bh: number | null = null;
    let bd = 25;
    data.strips.forEach((s, si) => {
      const hs = data.stripHeights[si];
      if (!hs) return;
      s.st.forEach((p, i) => {
        const d = Math.hypot((p[0] as number) - n.x, (p[1] as number) - n.z);
        if (d < bd && hs[i] !== undefined) {
          bd = d;
          bh = hs[i] as number;
        }
      });
    });
    if (bh !== null) out.set(id, { node: id, kind: 'outline', x: n.x, z: n.z, h: bh, fromNodeM: 0 });
  }
  return out;
}
