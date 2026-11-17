// One graph for the whole map (P2-243): the pilot's repaired 2D graph and the frame graph (the final road map outside
// the pilot) as one block graph, so one lane model, one height solve, one road mesh, one ground and one tile writer
// build the whole map and no tile is written by two bakes. A pilot road end at the pilot outline that a frame road
// goes on from (a join) becomes a plain joint of the one graph: the frame node that stood on it goes, the frame edge
// takes the pilot node. Every other node, edge, pair and mark is kept as it is; footprints, water, rail and the other
// map features are the pilot's (the design draws none), with the design's rail lines outside the pilot added to the
// rail. Pure.
import type { P2 } from '../geom.ts';
import type { GraphEdge, GraphNode } from '../graph/build.ts';
import type { LineFeature } from '../graph/features.ts';
import type { RepairedGraph } from '../repair/engine.ts';
import type { FrameJoin } from './network.ts';

export interface OneGraph {
  graph: RepairedGraph;
  /** The pilot outline (block metres): where the pilot's map data ends. Buildings, landmarks and pins stay inside it. */
  pilotOutline: P2[];
  /** Ids of the edges that came from the pilot graph and from the frame graph. */
  pilotEdges: Set<string>;
  frameEdges: Set<string>;
  /** The pilot map edge nodes that are joints now, with the frame edge that goes on from each. */
  joined: { node: string; pilotEdge: string; frameEdge: string; x: number; z: number }[];
  /** Pilot road ends at the pilot outline that no frame road goes on from: dead ends of the one graph (kept as map edge ends). */
  openPilotEnds: number;
}

/** A railway line of the design as a rail feature of the graph (block metres). */
export interface DesignRailLine {
  id: string;
  name: string;
  pts: readonly P2[];
  layer: number;
  bridge: boolean;
  tunnel: boolean;
}

const lineLength = (pts: readonly P2[]): number => {
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) s += Math.hypot((pts[i + 1] as P2).x - (pts[i] as P2).x, (pts[i + 1] as P2).z - (pts[i] as P2).z);
  return Math.round(s * 1000) / 1000;
};

/**
 * The pilot graph and the frame graph as one. `joins` are the frame's joins (network.ts): each names a frame node
 * (`fj.<pilot node>`) that stands on a pilot map edge node. `rails`: the design's railway lines outside the pilot.
 * Throws when a node or edge id is used by both graphs, or a join names a node one of them lacks.
 */
export function uniteGraphs(pilot: RepairedGraph, frame: RepairedGraph, joins: readonly FrameJoin[], rails: readonly DesignRailLine[] = []): OneGraph {
  const pilotNodes = new Map(pilot.nodes.map((n) => [n.id, n]));
  const frameNodes = new Map(frame.nodes.map((n) => [n.id, n]));
  const rename = new Map<string, string>();
  for (const j of joins) {
    const p = pilotNodes.get(j.pilotNode);
    const f = frameNodes.get(j.node);
    if (!p || !f) throw new Error(`one graph: the join ${j.node} names a node that is not there (pilot ${j.pilotNode}: ${p ? 'found' : 'missing'}, frame: ${f ? 'found' : 'missing'})`);
    if (p.kind !== 'map_edge') throw new Error(`one graph: the join ${j.node} stands on ${j.pilotNode}, which is no road end at the pilot outline (${p.kind})`);
    if (Math.hypot(p.x - f.x, p.z - f.z) > 0.01) throw new Error(`one graph: the frame node ${j.node} stands ${Math.hypot(p.x - f.x, p.z - f.z).toFixed(3)} m off the pilot road end ${j.pilotNode}`);
    rename.set(j.node, j.pilotNode);
  }
  for (const n of frame.nodes) if (!rename.has(n.id) && pilotNodes.has(n.id)) throw new Error(`one graph: node id ${n.id} is used by the pilot graph and the frame graph`);
  const pilotEdges = new Set(pilot.edges.map((e) => e.id));
  for (const e of frame.edges) if (pilotEdges.has(e.id)) throw new Error(`one graph: edge id ${e.id} is used by the pilot graph and the frame graph`);
  const joinedAt = new Set(rename.values());
  const nodes: GraphNode[] = [
    ...pilot.nodes.map((n) => (joinedAt.has(n.id) ? { ...n, kind: 'joint' as const, ends: 2 } : n)),
    ...frame.nodes.filter((n) => !rename.has(n.id)),
  ];
  const frameEdgeList: GraphEdge[] = frame.edges.map((e) => (rename.has(e.a) || rename.has(e.b) ? { ...e, a: rename.get(e.a) ?? e.a, b: rename.get(e.b) ?? e.b } : e));
  for (const k of Object.keys(frame.marks)) if (pilot.marks[k] !== undefined) throw new Error(`one graph: mark key ${k} is used by the pilot graph and the frame graph`);
  const railFeatures: LineFeature[] = rails.filter((r) => r.pts.length >= 2).map((r) => ({ id: r.id, kind: 'rail', name: r.name, pts: r.pts.map((p) => ({ x: p.x, z: p.z })), len: lineLength(r.pts), layer: r.layer, bridge: r.bridge, tunnel: r.tunnel }));
  const graph: RepairedGraph = {
    ...pilot,
    stage: frame.stage,
    outline: frame.outline,
    nodes,
    edges: [...pilot.edges, ...frameEdgeList],
    pairs: [...pilot.pairs, ...frame.pairs],
    features: { ...pilot.features, rail: [...pilot.features.rail, ...railFeatures] },
    marks: { ...pilot.marks, ...frame.marks },
  };
  const joined = joins.map((j) => {
    const p = pilotNodes.get(j.pilotNode) as GraphNode;
    return { node: j.pilotNode, pilotEdge: j.pilotEdge, frameEdge: j.edge, x: p.x, z: p.z };
  });
  return {
    graph, pilotOutline: pilot.outline, pilotEdges, frameEdges: new Set(frame.edges.map((e) => e.id)), joined,
    openPilotEnds: pilot.nodes.filter((n) => n.kind === 'map_edge' && !joinedAt.has(n.id)).length,
  };
}

/** The one graph as the pilot's content steps read it: the same roads and features, with the pilot outline as the outline. */
export const pilotView = (one: OneGraph): RepairedGraph => ({ ...one.graph, outline: one.pilotOutline });
