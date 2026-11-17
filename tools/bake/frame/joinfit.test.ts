// The joins fitted in the one graph (P2-243, joinfit.ts) on small sketches: two join nodes a metre apart become one
// junction node, and two carriageways drawn too close through their joins move apart with their join nodes.
import { describe, expect, it } from 'vitest';
import type { P2 } from '../geom';
import type { RepairedGraph } from '../repair/engine';
import { buildLaneModel } from '../roads/network';
import { stripOverlaps } from '../roads/overlap';
import { Sketch } from '../testmap';
import { JOIN_MERGE_M, STUB_M, dropStubJoins, fitJoins, mergeCloseJoins } from './joinfit';
import type { OneGraph } from './onegraph';

/** Cuts the edge that passes `at` in two at a new joint node there (the graph builder joins ways through a node of two roads into one edge). */
const cutAt = (g: RepairedGraph, at: P2, node: string): void => {
  const k = g.edges.findIndex((e) => e.pts.some((p, i) => i + 1 < e.pts.length && Math.abs(Math.hypot(p.x - at.x, p.z - at.z) + Math.hypot((e.pts[i + 1] as P2).x - at.x, (e.pts[i + 1] as P2).z - at.z) - Math.hypot(p.x - (e.pts[i + 1] as P2).x, p.z - (e.pts[i + 1] as P2).z)) < 0.01));
  if (k < 0) throw new Error(`no edge passes ${at.x}, ${at.z}`);
  const e = g.edges[k] as RepairedGraph['edges'][number];
  const half = (id: string, a: string, b: string, p: P2, q: P2): RepairedGraph['edges'][number] => {
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const t = { x: (q.x - p.x) / len, z: (q.z - p.z) / len };
    return { ...e, id, a, b, pts: [{ ...p }, { ...q }], len, ta: t, tb: t, pieces: [{ ...(e.pieces[0] as RepairedGraph['edges'][number]['pieces'][number]), s0: 0, s1: len }] };
  };
  g.edges.splice(k, 1, half(`${e.id}0`, e.a, node, e.pts[0] as P2, at), half(`${e.id}1`, node, e.b, at, e.pts[e.pts.length - 1] as P2));
  g.nodes.push({ id: node, x: at.x, z: at.z, kind: 'joint', ends: 2 });
};
/** A sketch as a one graph: every road is cut at its join; the half that lies west of x = 0 is the pilot's, the other the frame's. */
const oneOf = (s: Sketch, joins: P2[]): OneGraph => {
  const graph = { ...s.graph(500), marks: {} } as RepairedGraph;
  joins.forEach((p, i) => cutAt(graph, p, `m${i}`));
  const pilot = new Set(graph.edges.filter((e) => e.pts.every((p) => p.x <= 0.01)).map((e) => e.id));
  const frame = new Set(graph.edges.filter((e) => !pilot.has(e.id)).map((e) => e.id));
  const joined = joins.map((p, i) => {
    const node = `m${i}`;
    const at = (set: Set<string>): string => (graph.edges.find((e) => set.has(e.id) && (e.a === node || e.b === node)) as { id: string }).id;
    return { node, pilotEdge: at(pilot), frameEdge: at(frame), x: p.x, z: p.z };
  });
  return { graph, pilotOutline: [], pilotEdges: pilot, frameEdges: frame, joined, openPilotEnds: 0 };
};
const lanes = (g: RepairedGraph): ReturnType<typeof buildLaneModel> => buildLaneModel({ nodes: g.nodes, edges: g.edges, marks: g.marks, wayLanes: new Map() });

describe('the joins fitted (P2-243)', () => {
  it('two join nodes a metre apart are one junction node, and its roads end on it', () => {
    // four roads towards one crossing; the outline cut two of them 0.8 m apart just before it
    const s = new Sketch();
    s.way([[-200, 100], [0, 0.4], [200, 100]], { highway: 'tertiary', name: 'a' });
    s.way([[-200, -100], [0, -0.4], [200, -100]], { highway: 'tertiary', name: 'c' });
    const one = oneOf(s, [{ x: 0, z: -0.4 }, { x: 0, z: 0.4 }]);
    const before = one.graph.nodes.length;
    const merged = mergeCloseJoins(one);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ gapM: 0.8, arms: 4, x: 0, z: 0 });
    expect(one.graph.nodes).toHaveLength(before - 1);
    const kept = one.graph.nodes.find((n) => n.id === merged[0]?.kept);
    expect(kept).toMatchObject({ kind: 'junction', ends: 4, x: 0, z: 0 });
    // every road that stood on either node ends on the one node, at its place
    const at = one.graph.edges.filter((e) => e.a === kept?.id || e.b === kept?.id);
    expect(at).toHaveLength(4);
    for (const e of at) {
      const p = (e.a === kept?.id ? e.pts[0] : e.pts[e.pts.length - 1]) as P2;
      expect(Math.hypot(p.x, p.z)).toBeLessThan(0.002);
    }
    expect(one.graph.edges.some((e) => e.a === merged[0]?.gone || e.b === merged[0]?.gone)).toBe(false);
    expect(new Set(one.joined.map((j) => j.node)).size).toBe(1);
  });

  it('a join on a pilot stub shorter than a lane model edge is taken onto the junction, so lanes lead into the frame road', () => {
    // a junction 0.4 m inside the outline: the map data's last piece of the road east is a stub of 0.4 m
    const s = new Sketch();
    const j = s.node(-0.4, 0);
    s.way([[-200, 0], j, [200, 0]], { highway: 'secondary', name: 'a' });
    s.way([j, [-0.4, 150]], { highway: 'residential', name: 'b' });
    const one = oneOf(s, [{ x: 0, z: 0 }]);
    const stub = one.joined[0]?.pilotEdge as string;
    expect((one.graph.edges.find((e) => e.id === stub) as { len: number }).len).toBeLessThan(STUB_M);
    // as united: the lane model drops the stub and the frame road starts on a dead end
    const frameEdge = one.joined[0]?.frameEdge as string;
    // the dead ends of the frame road within 30 m of the junction
    const deadEnds = (g: RepairedGraph): string[] => {
      const b = lanes(g);
      return b.ends.filter((e) => {
        const st = b.strips[e.strip] as { edge: string; st: P2[] };
        const p = (e.end === 'start' ? st.st[0] : st.st[st.st.length - 1]) as P2;
        return e.kind === 'dead_end' && st.edge === frameEdge && Math.hypot(p.x, p.z) < 30;
      }).map((e) => e.end);
    };
    expect(deadEnds(one.graph)).toEqual(['start']);
    const nodes = one.graph.nodes.length;
    const out = dropStubJoins(one);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ join: 'm0', stub, lenM: 0.4, x: -0.4, z: 0, arms: 3 });
    expect(one.graph.nodes).toHaveLength(nodes - 1);
    expect(one.graph.edges.some((e) => e.id === stub)).toBe(false);
    expect(one.pilotEdges.has(stub)).toBe(false);
    const f = one.graph.edges.find((e) => e.id === frameEdge) as { a: string; pts: P2[] };
    expect(f.a).toBe(out[0]?.onto);
    expect(f.pts[0]).toEqual({ x: -0.4, z: 0 });
    expect(one.joined[0]).toMatchObject({ node: out[0]?.onto });
    expect(one.pilotEdges.has(one.joined[0]?.pilotEdge as string)).toBe(true);
    expect(deadEnds(one.graph)).toEqual([]);
  });

  it('carriageway ends of a divided road stay two nodes', () => {
    const s = new Sketch();
    s.way([[-200, 3], [200, 3]], { highway: 'secondary', oneway: 'yes', name: 'a' });
    s.way([[200, -3], [-200, -3]], { highway: 'secondary', oneway: 'yes', name: 'c' });
    const one = oneOf(s, [{ x: 0, z: -3 }, { x: 0, z: 3 }]);
    expect(6).toBeGreaterThan(JOIN_MERGE_M);
    expect(mergeCloseJoins(one)).toHaveLength(0);
  });

  it('two carriageways drawn too close through their joins move apart, the join nodes with them', () => {
    // 5 m between the centre lines of two three-lane carriageways: their lanes lie on each other on both sides of the joins
    const s = new Sketch();
    s.way([[-300, 2.5], [300, 2.5]], { highway: 'secondary', oneway: 'yes', lanes: '3', name: 'a' });
    s.way([[300, -2.5], [-300, -2.5]], { highway: 'secondary', oneway: 'yes', lanes: '3', name: 'c' });
    const one = oneOf(s, [{ x: 0, z: -2.5 }, { x: 0, z: 2.5 }]);
    const first = lanes(one.graph);
    expect(stripOverlaps(first.strips, first.joints).overlaps.length).toBeGreaterThan(0);
    const fit = fitJoins(one, lanes);
    expect(fit.record.rounds[0]?.moved).toBeGreaterThan(0);
    expect(fit.record.left).toEqual([]);
    const after = lanes(fit.one.graph);
    expect(stripOverlaps(after.strips, after.joints).overlaps).toEqual([]);
    // the joins moved with their roads, and stand apart by what the lanes need
    const [j0, j1] = fit.one.joined as [OneGraph['joined'][number], OneGraph['joined'][number]];
    expect(Math.abs(j0.z - j1.z)).toBeGreaterThan(5.5);
    expect(fit.record.maxJoinMoveM).toBeGreaterThan(0.25);
    for (const j of fit.one.joined) {
      const n = fit.one.graph.nodes.find((q) => q.id === j.node) as P2;
      expect([j.x, j.z]).toEqual([n.x, n.z]);
      // both roads at a join still end on its node
      for (const id of [j.pilotEdge, j.frameEdge]) {
        const e = fit.one.graph.edges.find((q) => q.id === id) as { a: string; pts: P2[] };
        const p = (e.a === j.node ? e.pts[0] : e.pts[e.pts.length - 1]) as P2;
        expect(Math.hypot(p.x - n.x, p.z - n.z)).toBeLessThan(0.002);
      }
    }
    expect(fit.record.edgesMoved.pilot).toBeGreaterThan(0);
    expect(fit.record.edgesMoved.frame).toBeGreaterThan(0);
    // the input graph is not changed
    expect(one.graph.nodes.find((n) => n.id === one.joined[0]?.node)).toMatchObject({ z: one.joined[0]?.z });
  });
});
