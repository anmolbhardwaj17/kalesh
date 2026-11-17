// The joins fitted in the one graph (P2-243). The pilot stage's repair and the frame's repair each ran on their own
// graph with the road ends at the pilot outline held: the pilot's were map edge ends (a free end the lane model clips
// where it runs into another road, roads/clip.ts), the frame's were fixed on the pilot's. In the one graph such an end
// is a plain joint, so what the two repairs could not move shows as lane surfaces on each other within a few metres
// of the outline: two carriageways that come together towards a junction just outside the pilot, a frame road that
// takes the pilot road's wider section. Three steps, all on the one graph:
//
//   0. a join whose pilot road is a stub shorter than STUB_M (the map data cut half a metre past a junction node) loses
//      the stub: the lane model drops an edge that short (roads/blockgraph.ts), which left the frame road with a dead
//      end a metre from the junction and nothing leading into it. The frame road ends on the junction's own node.
//   1. join nodes closer than JOIN_MERGE_M are one node: a junction the pilot outline ran through (the map data was
//      cut a metre before the node, once per road), built as the junction it is.
//   2. lane feedback at the joins (rule R-LANE-06's move, repair/shift.ts shiftBeside): the lane model is built, strips
//      on each other within JOIN_REACH_M of a join go back as conflicts, the two centre lines move apart, a join node
//      moves with its roads and every road at it follows. At most JOIN_ROUNDS rounds. Roads farther from every join
//      are never touched: the pilot's roads keep the pilot repair's result, the frame's the frame repair's.
//
// Pure: the lane model is the caller's function.
import type { P2 } from '../geom.ts';
import type { BlockGraph, GraphEdge, GraphNode } from '../graph/build.ts';
import type { RepairedGraph } from '../repair/engine.ts';
import { moveNode, shiftBeside } from '../repair/shift.ts';
import type { ShiftState } from '../repair/shift.ts';
import type { LaneBuild } from '../roads/netctx.ts';
import { stripOverlaps } from '../roads/overlap.ts';
import { laneConflicts } from '../roads/surfaces.ts';
import type { OneGraph } from './onegraph.ts';

/** The lane model drops an edge shorter than this (m, roads/blockgraph.ts roadGraph): a pilot stub that short at a join is taken out. */
export const STUB_M = 0.5;
/** Join nodes this close are one node (m): the nearest two carriageway ends of a divided road stand 5 m apart. */
export const JOIN_MERGE_M = 3;
/** Lane surfaces on each other this close to a join are the join's to fit (m). */
export const JOIN_REACH_M = 150;
/** Feedback rounds at most. */
export const JOIN_ROUNDS = 3;

export interface JoinFitRound {
  /** Strip overlap of the lane model near the joins before this round's moves (m2, pairs of strips). */
  overlapM2: number;
  pairs: number;
  /** Conflicts handed back and the pairs that moved. */
  conflicts: number;
  moved: number;
}

export interface JoinFitRecord {
  _doc: string;
  stubs: { join: string; stub: string; lenM: number; onto: string; x: number; z: number; arms: number }[];
  merged: { kept: string; gone: string; gapM: number; x: number; z: number; arms: number }[];
  rounds: JoinFitRound[];
  shifts: { a: string; b: string; x: number; z: number; minSepM: number; movedAM: number; movedBM: number; nodes: string[] }[];
  /** The largest move of a centre line and of a join node (m). */
  maxShiftM: number;
  maxJoinMoveM: number;
  /** Edges moved or followed, by where they came from. */
  edgesMoved: { pilot: number; frame: number };
  /** Lane surfaces still on each other near a join after the last round. */
  left: { a: string; b: string; areaM2: number; x: number; z: number }[];
}

const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;
const r3 = (v: number): number => Math.round(v * 1000) / 1000 + 0;

const kindOf = (arms: number): GraphNode['kind'] => (arms >= 3 ? 'junction' : arms === 2 ? 'joint' : 'end');
const armsAt = (g: RepairedGraph, id: string): number => g.edges.reduce((n, e) => n + (e.a === id ? 1 : 0) + (e.b === id ? 1 : 0), 0);

/**
 * Step 0: a join whose pilot road is shorter than `stubM` is taken onto that road's other node; the stub goes. Changes
 * `one` in place (its graph, its joined list and its pilot edge set must be the caller's own copies).
 */
export function dropStubJoins(one: OneGraph, stubM = STUB_M): JoinFitRecord['stubs'] {
  const g = one.graph;
  const out: JoinFitRecord['stubs'] = [];
  for (const j of one.joined) {
    const stub = g.edges.find((e) => e.id === j.pilotEdge);
    if (!stub || stub.len >= stubM || stub.a === stub.b || (stub.a !== j.node && stub.b !== j.node)) continue;
    const join = j.node;
    const onto = stub.a === join ? stub.b : stub.a;
    const from = g.nodes.find((n) => n.id === join) as GraphNode | undefined;
    const to = g.nodes.find((n) => n.id === onto) as GraphNode | undefined;
    // only a plain join (the stub and the frame road) is taken out; a join node other roads end on stays
    if (!from || !to || armsAt(g, join) !== 2) continue;
    moveNode(g as BlockGraph, join, { x: to.x - from.x, z: to.z - from.z }, new Set([stub]));
    g.edges = g.edges.filter((e) => e !== stub);
    for (const e of g.edges) {
      if (e.a === join) e.a = onto;
      if (e.b === join) e.b = onto;
    }
    g.nodes = g.nodes.filter((n) => n.id !== join);
    g.pairs = g.pairs.filter((p) => p.a !== stub.id && p.b !== stub.id);
    const arms = armsAt(g, onto);
    to.kind = kindOf(arms);
    to.ends = arms;
    one.pilotEdges.delete(stub.id);
    // the pilot road the frame road goes on from now: the one of the stub's own way when there is one
    const way = stub.id.replace(/\.\d+$/, '.');
    const next = g.edges.filter((e) => one.pilotEdges.has(e.id) && (e.a === onto || e.b === onto)).sort((p, q) => Number(q.id.startsWith(way)) - Number(p.id.startsWith(way)) || (p.id < q.id ? -1 : 1))[0];
    j.node = onto;
    if (next) j.pilotEdge = next.id;
    out.push({ join, stub: stub.id, lenM: r3(stub.len), onto, x: r3(to.x), z: r3(to.z), arms });
  }
  return out;
}

/**
 * Step 1: join nodes within `gapM` of each other become one node at their middle; the roads at both follow over
 * their blend lengths. Changes `one` in place (its graph must be the caller's own copy).
 */
export function mergeCloseJoins(one: OneGraph, gapM = JOIN_MERGE_M): JoinFitRecord['merged'] {
  const g = one.graph;
  const out: JoinFitRecord['merged'] = [];
  const ids = [...new Set(one.joined.map((j) => j.node))].sort();
  const gone = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    for (let k = i + 1; k < ids.length; k++) {
      const a = ids[i] as string;
      const b = ids[k] as string;
      if (gone.has(a) || gone.has(b)) continue;
      const na = g.nodes.find((n) => n.id === a) as GraphNode | undefined;
      const nb = g.nodes.find((n) => n.id === b) as GraphNode | undefined;
      if (!na || !nb) continue;
      const gap = Math.hypot(na.x - nb.x, na.z - nb.z);
      if (gap > gapM) continue;
      // a road between the two is the junction's own: it would be a loop of no length
      if (g.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) continue;
      const mid = { x: (na.x + nb.x) / 2, z: (na.z + nb.z) / 2 };
      moveNode(g as BlockGraph, a, { x: mid.x - na.x, z: mid.z - na.z }, new Set());
      moveNode(g as BlockGraph, b, { x: mid.x - nb.x, z: mid.z - nb.z }, new Set());
      for (const e of g.edges) {
        if (e.a === b) e.a = a;
        if (e.b === b) e.b = a;
      }
      const arms = armsAt(g, a);
      na.kind = kindOf(arms);
      na.ends = arms;
      g.nodes = g.nodes.filter((n) => n.id !== b);
      gone.add(b);
      for (const j of one.joined) if (j.node === b) j.node = a;
      out.push({ kept: a, gone: b, gapM: r3(gap), x: r3(na.x), z: r3(na.z), arms });
    }
  }
  return out;
}

/**
 * Both steps. `lanes` builds the lane model of a graph (the caller seeds it as the lanes step will). Returns a new
 * OneGraph (the input is not changed) and the record for the report.
 */
export function fitJoins(input: OneGraph, lanes: (g: RepairedGraph) => LaneBuild, rounds = JOIN_ROUNDS): { one: OneGraph; record: JoinFitRecord } {
  const graph = JSON.parse(JSON.stringify(input.graph)) as RepairedGraph;
  const one: OneGraph = { ...input, graph, joined: input.joined.map((j) => ({ ...j })), pilotEdges: new Set(input.pilotEdges) };
  const before = new Map(input.graph.edges.map((e) => [e.id, JSON.stringify(e.pts)]));
  const joinAt0 = new Map(input.joined.map((j) => [j.node, { x: j.x, z: j.z }]));
  const stubs = dropStubJoins(one);
  const merged = mergeCloseJoins(one);
  const state: ShiftState = { graph: graph as BlockGraph, marks: graph.marks, geometryChanged: false };
  const joinNodes = (): P2[] => [...new Set(one.joined.map((j) => j.node))].map((id) => graph.nodes.find((n) => n.id === id) as GraphNode).filter(Boolean);
  const nearJoin = (p: P2): boolean => joinNodes().some((n) => Math.hypot(n.x - p.x, n.z - p.z) <= JOIN_REACH_M);
  const record: JoinFitRecord = {
    _doc: 'The joins fitted in the one graph (tools/bake/frame/joinfit.ts): stubs: a join whose pilot road was a stub under 0.5 m (the lane model drops an edge that short) taken onto the stub\'s other node, so the road of the final road map ends on the junction itself. merged: join nodes under 3 m apart made one junction node (a junction the pilot outline ran through). rounds: the lane model built on the one graph, strips on each other within 150 m of a join handed back, the two centre lines moved apart (rule R-LANE-06\'s move; a join node moves with its roads). shifts: each pair moved, with the distance its centre lines need. left: lane surfaces still on each other near a join after the last round. Block metres.',
    stubs, merged, rounds: [], shifts: [], maxShiftM: 0, maxJoinMoveM: 0, edgesMoved: { pilot: 0, frame: 0 }, left: [],
  };
  const byId = (): Map<string, GraphEdge> => new Map(graph.edges.map((e) => [e.id, e]));
  for (let round = 0; ; round++) {
    const build = lanes(graph);
    const { overlaps } = stripOverlaps(build.strips, build.joints);
    const near = overlaps.filter((o) => {
      let x = 0;
      let z = 0;
      for (const p of o.poly) {
        x += p[0] / o.poly.length;
        z += p[1] / o.poly.length;
      }
      return nearJoin({ x, z });
    });
    const found = laneConflicts(build, near).conflicts;
    const log: JoinFitRound = { overlapM2: r2(near.reduce((s, o) => s + o.area, 0)), pairs: new Set(near.map((o) => `${o.a.strip}|${o.b.strip}`)).size, conflicts: found.length, moved: 0 };
    record.rounds.push(log);
    if (round === rounds || found.length === 0) {
      // what is left: by pair of strips
      const left = new Map<string, { a: string; b: string; areaM2: number; x: number; z: number }>();
      for (const o of near) {
        const a = (build.strips[o.a.strip] as { id: string }).id;
        const b = (build.strips[o.b.strip] as { id: string }).id;
        const k = `${a}|${b}`;
        const rec = left.get(k) ?? { a, b, areaM2: 0, x: r2((o.poly[0] as [number, number])[0]), z: r2((o.poly[0] as [number, number])[1]) };
        rec.areaM2 = r2(rec.areaM2 + o.area);
        left.set(k, rec);
      }
      record.left = [...left.values()].filter((l) => l.areaM2 >= 0.01).sort((p, q) => q.areaM2 - p.areaM2);
      break;
    }
    const edges = byId();
    for (const c of found) {
      const a = edges.get(c.a);
      const b = edges.get(c.b);
      if (!a || !b) continue;
      const res = shiftBeside(state, a, b, { min_sep: c.minSep, mark: 'surface_with', ...(c.hold ? { hold: c.hold } : {}) }, `JOIN-FIT:${c.a}:${c.b}`);
      if (!res.applied) continue;
      log.moved++;
      const after = res.after as { a: { moved_m: number }; b: { moved_m: number }; nodes: { node: string }[] };
      record.shifts.push({ a: c.a, b: c.b, x: c.x, z: c.z, minSepM: c.minSep, movedAM: r3(after.a.moved_m), movedBM: r3(after.b.moved_m), nodes: after.nodes.map((n) => n.node) });
      record.maxShiftM = Math.max(record.maxShiftM, r3(after.a.moved_m), r3(after.b.moved_m));
    }
    if (log.moved === 0) {
      record.left = [];
      for (const c of found) record.left.push({ a: c.a, b: c.b, areaM2: c.areaM2, x: c.x, z: c.z });
      break;
    }
  }
  // the joins where they stand now
  for (const j of one.joined) {
    const n = graph.nodes.find((x) => x.id === j.node) as GraphNode;
    const was = joinAt0.get(j.node) ?? { x: j.x, z: j.z };
    record.maxJoinMoveM = Math.max(record.maxJoinMoveM, r3(Math.hypot(n.x - was.x, n.z - was.z)));
    j.x = n.x;
    j.z = n.z;
  }
  for (const e of graph.edges) {
    if (before.get(e.id) === JSON.stringify(e.pts)) continue;
    if (one.pilotEdges.has(e.id)) record.edgesMoved.pilot++;
    else record.edgesMoved.frame++;
  }
  return { one, record };
}
