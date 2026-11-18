// The pilot's issues re-checked on the one bake (P2-245). The pilot stage marks every road end at its outline that
// has no connector as explained (R-STITCH-07: "the road goes on when the stage grows"). The one bake (P2-243) is
// that growth: a road of the final road map goes on from most of those ends (frame_bake.json oneGraph.joins, and the
// join fit's stubs and merges). A joined end is closed; an end no road goes on from is a known spot, with its place
// and the design's reason (its piece is backdrop or closed, and what shuts its mouth). The pilot's one-way roads with
// no opposite carriageway (R-ROAD-04) are held against the final road map's direction (ROAD_RULES.md 21.5). Pure.
import type { P2 } from '../geom.ts';
import { normName, PAIR_CLASSES } from '../graph/pairs.ts';
import type { Issue } from '../rules/types.ts';
import { designToBlock, type FramePiece } from './network.ts';

/** The join record of a frame bake (frame_bake.json oneGraph): joins on pilot road ends, and the join fit. */
export interface OneBakeJoins {
  joins: readonly { node: string; frameEdge?: string }[];
  /** A join on a pilot stub under 0.5 m taken onto the stub's other node (joinfit.ts). */
  stubs: readonly { join: string; stub: string; onto: string; lenM?: number }[];
  /** Two join nodes under 3 m apart made one: `gone` merged into `kept`. */
  merged: readonly { kept: string; gone: string; gapM?: number }[];
}

/** The edges of the pilot's repaired graph that the checks read. */
export interface PilotEdge {
  id: string;
  a: string;
  b: string;
  pts: readonly P2[];
  name: string;
  oneway: boolean;
  roundabout: boolean;
  road: { cls: string; link: boolean };
  pairedWith: readonly unknown[];
}

export type DesignPiece = Pick<FramePiece, 'id' | 'status' | 'name' | 'oneway' | 'pts' | 'access'>;

/** A closure of the final road map at the mouth of a piece (final_network.json closures, by its arm). */
export interface DesignClosure {
  arm: string;
  kind: string;
  by?: string;
}

export interface StitchCheck {
  issue: string;
  node: string;
  /** Road name, else the class. */
  name: string;
  /** World metres (x east, z south), as the issue. */
  x: number;
  z: number;
  lat: number;
  lon: number;
  /** How the one bake joined it: on the end itself, through a stub, or merged with a join beside it; null: still a dead end. */
  joined: 'join' | 'stub' | 'merged' | null;
  /** The pilot edge that ends here, and the design's status of it. */
  edge: string | null;
  status: string | null;
  reason: string;
}

export interface StitchRecheck {
  checked: number;
  joined: number;
  byWay: { join: number; stub: number; merged: number };
  /** Still dead ends: known spots, each with its place and reason. */
  open: StitchCheck[];
  closed: StitchCheck[];
}

/** Each R-STITCH-07 issue held against the joins of the one bake. */
export function recheckStitch(issues: readonly Issue[], j: OneBakeJoins, edges: readonly PilotEdge[], pieces: readonly DesignPiece[], closures: readonly DesignClosure[]): StitchRecheck {
  const joinNodes = new Set(j.joins.map((x) => x.node));
  const stubOf = new Map(j.stubs.map((s) => [s.join, s]));
  const mergedOf = new Map(j.merged.map((m) => [m.gone, m]));
  const edgeAt = new Map<string, PilotEdge>();
  for (const e of edges) for (const n of [e.a, e.b]) if (!edgeAt.has(n)) edgeAt.set(n, e);
  const pieceOf = new Map(pieces.map((p) => [p.id, p]));
  const closureOf = new Map(closures.map((c) => [c.arm, c]));
  const out: StitchRecheck = { checked: 0, joined: 0, byWay: { join: 0, stub: 0, merged: 0 }, open: [], closed: [] };
  for (const i of issues) {
    if (i.rule !== 'R-STITCH-07') continue;
    out.checked++;
    const node = i.features[0] ?? '';
    const e = edgeAt.get(node) ?? null;
    const p = e ? pieceOf.get(e.id) : undefined;
    const name = e?.name || (e ? `a ${e.road.cls} road` : 'a road');
    const base = { issue: i.id, node, name, x: i.x, z: i.z, lat: i.lat, lon: i.lon, edge: e?.id ?? null, status: p?.status ?? null };
    const stub = stubOf.get(node);
    const merged = mergedOf.get(node);
    let rec: StitchCheck;
    if (joinNodes.has(node) && !stub) rec = { ...base, joined: 'join', reason: `a road of the final road map goes on from this end (${j.joins.find((x) => x.node === node)?.frameEdge ?? 'join'})` };
    else if (stub) rec = { ...base, joined: 'stub', reason: `the stub ${stub.stub}${stub.lenM !== undefined ? ` (${stub.lenM} m)` : ''} was taken onto ${stub.onto}, where the road of the final road map goes on` };
    else if (merged && joinNodes.has(merged.kept)) rec = { ...base, joined: 'merged', reason: `made one junction with the join ${merged.kept}${merged.gapM !== undefined ? ` ${merged.gapM} m away` : ''}, where the road of the final road map goes on` };
    else {
      const shut = p && !p.access.car && !p.access.auto && !p.access.scooter && !p.access.foot ? ' (no vehicle or walker may use it)' : '';
      const what = p ? `${name} (${e?.id}) is ${p.status} in the final road map${shut}` : e ? `${e.id} is no piece of the final road map` : 'no pilot road ends here';
      const c = e ? closureOf.get(e.id) : undefined;
      const mouth = c ? `shut at its mouth by ${c.kind}${c.by ? ` (${c.by})` : ''}` : 'shut by the edge layer\'s mouth gate where an open road meets it (rule 22.6)';
      rec = { ...base, joined: null, reason: `${what}: no road of the design goes on from this end; ${mouth}` };
    }
    if (rec.joined) {
      out.joined++;
      out.byWay[rec.joined]++;
      out.closed.push(rec);
    } else out.open.push(rec);
  }
  return out;
}

export interface OnewayCheck {
  issue: string;
  name: string;
  edges: number;
  /** Design pieces of those edges whose one-way sense runs the way the pilot's edge does. */
  same: number;
  reversed: number;
  /** One-way in the pilot, two-way in the final road map. */
  twoWayInDesign: number;
  notInDesign: number;
  reversedList: string[];
}

export interface OnewayRecheck {
  roads: number;
  edges: number;
  pieces: number;
  same: number;
  reversed: number;
  twoWayInDesign: number;
  notInDesign: number;
  list: OnewayCheck[];
}

/** One-way edges of the pilot that could be half of a divided street and found no pair (rules/roads.ts unpairedCandidates). */
const unpaired = (e: PilotEdge): boolean => e.oneway && !e.road.link && !e.roundabout && e.a !== e.b && e.pairedWith.length === 0 && PAIR_CLASSES.has(e.road.cls);

/**
 * Each R-ROAD-04 road (a named street: every unpaired one-way edge of that name, as the rule groups them; an unnamed
 * road: its listed edges) held against the final road map: each design piece of an edge is one-way the same way.
 */
export function recheckOneway(issues: readonly Issue[], edges: readonly PilotEdge[], pieces: readonly DesignPiece[]): OnewayRecheck {
  const byId = new Map(edges.map((e) => [e.id, e]));
  const piecesOf = new Map<string, DesignPiece[]>();
  for (const p of pieces) {
    const l = piecesOf.get(p.id);
    if (l) l.push(p);
    else piecesOf.set(p.id, [p]);
  }
  const cand = edges.filter(unpaired);
  const out: OnewayRecheck = { roads: 0, edges: 0, pieces: 0, same: 0, reversed: 0, twoWayInDesign: 0, notInDesign: 0, list: [] };
  for (const i of issues) {
    if (i.rule !== 'R-ROAD-04') continue;
    const first = byId.get(i.features[0] ?? '');
    const key = first ? normName(first.name) : '';
    const group = key ? cand.filter((e) => normName(e.name) === key) : i.features.map((f) => byId.get(f)).filter((e): e is PilotEdge => !!e);
    const rec: OnewayCheck = { issue: i.id, name: first?.name || 'an unnamed one-way road', edges: group.length, same: 0, reversed: 0, twoWayInDesign: 0, notInDesign: 0, reversedList: [] };
    for (const e of group) {
      const ps = piecesOf.get(e.id);
      if (!ps) {
        rec.notInDesign++;
        continue;
      }
      for (const p of ps) {
        out.pieces++;
        if (!p.oneway) {
          rec.twoWayInDesign++;
          continue;
        }
        const a = designToBlock(p.pts[0] as [number, number]);
        const b = designToBlock(p.pts[p.pts.length - 1] as [number, number]);
        const ea = e.pts[0] as P2;
        const eb = e.pts[e.pts.length - 1] as P2;
        if ((b.x - a.x) * (eb.x - ea.x) + (b.z - a.z) * (eb.z - ea.z) > 0) rec.same++;
        else {
          rec.reversed++;
          rec.reversedList.push(e.id);
        }
      }
    }
    out.roads++;
    out.edges += rec.edges;
    out.same += rec.same;
    out.reversed += rec.reversed;
    out.twoWayInDesign += rec.twoWayInDesign;
    out.notInDesign += rec.notInDesign;
    out.list.push(rec);
  }
  return out;
}
