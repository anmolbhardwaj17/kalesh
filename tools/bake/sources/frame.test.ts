// The pure parts of the one bake (P2-191, P2-243): positions through the layout warp and the block frame, the ground
// hold at the pilot outline, the double road and ramp rules, the one graph of the pilot and the frame, and the pilot's
// heights against the signed pilot bake.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { P2 } from '../geom';
import type { GroundModel } from '../heights';
import { bicubicAt } from '../heights';
import { holdPilotGround, PILOT_FADE_M, PILOT_HOLD_M } from '../frame/ground';
import { pilotView, uniteGraphs } from '../frame/onegraph';
import { pilotHeightDiff } from '../frame/pilotdiff';
import type { RepairedGraph } from '../repair/engine';
import { bridgeHeadTies, LOWER_DECK_UNDER_RAIL_M, lowerDeckTargets } from '../frame/heights';
import { withoutBollardLines } from '../frame/openroads';
import type { Strip } from '../roads/model';
import { designLanes, designToBlock, isDouble } from '../frame/network';
import { loadWarp } from '../frame/warp';
import type { WarpFile } from '../frame/warp';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const warpFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')) as WarpFile & { frame: { x0: number; y0: number; x1: number; y1: number } };
const districts = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/districts.json'), 'utf8')) as { blocks: { id: string; offset: P2 }[] };
const offset = (districts.blocks.find((b) => b.id === 'centre') as { offset: P2 }).offset;
const warp = loadWarp(warpFile);
/** Game world metres of a design point: the block frame plus the centre block's offset (game/geo/world_frame.gd block_to_world). */
const world = (km: readonly [number, number]): P2 => {
  const b = designToBlock(km);
  return { x: b.x + offset.x, z: b.z + offset.z };
};

describe('frame positions (one coordinate system, no mirror)', () => {
  // real km from India Gate (OSM, harness/design/map/roads/places_check.json osm.real; Laxmi Nagar's metro square by hand)
  const real: Record<string, [number, number]> = {
    'India Gate': [0.005, 0.004],
    'Terminal 3': [-14.217, -6.424],
    'Laxmi Nagar': [4.676, 1.947],
    'Qutub Minar': [-4.306, -9.812],
    'Cyber City': [-13.477, -12.802],
  };
  const at = (name: string): { game: [number, number]; w: P2 } => {
    const game = warp.realToGame(real[name] as [number, number]);
    if (!game) throw new Error(`${name} is outside the warp`);
    return { game, w: world(game) };
  };

  it('India Gate stays on the pivot: the warp is the identity in the core', () => {
    const g = at('India Gate');
    expect(Math.hypot(g.game[0] - 0.005, g.game[1] - 0.004) * 1000).toBeLessThan(0.5);
    expect(Math.hypot(world([0, 0]).x - offset.x, world([0, 0]).z - offset.z)).toBe(0);
  });

  it('the far places land on their side of the pivot, within 5 m of their warp position', () => {
    const pivot = world([0, 0]);
    const t3 = at('Terminal 3').w;
    const ln = at('Laxmi Nagar').w;
    const qm = at('Qutub Minar').w;
    const cc = at('Cyber City').w;
    expect(t3.x).toBeLessThan(pivot.x - 5000); // west
    expect(ln.x).toBeGreaterThan(pivot.x + 2000); // east
    expect(qm.z).toBeGreaterThan(pivot.z + 3000); // south is +Z
    expect(cc.x).toBeLessThan(pivot.x - 5000); // south-west
    expect(cc.z).toBeGreaterThan(pivot.z + 5000);
    for (const n of ['Terminal 3', 'Laxmi Nagar', 'Qutub Minar', 'Cyber City']) {
      const g = at(n);
      expect(Math.hypot(g.w.x - (g.game[0] * 1000 + offset.x), g.w.z - (-g.game[1] * 1000 + offset.z))).toBeLessThan(5);
    }
    // the signed design places of these landmarks are where the warp puts them (places_check.json game, within its limit)
    expect(Math.hypot(at('Cyber City').game[0] + 6.72, at('Cyber City').game[1] + 6.14) * 1000).toBeLessThan(350);
    expect(Math.hypot(at('Qutub Minar').game[0] + 2.59, at('Qutub Minar').game[1] + 5.91) * 1000).toBeLessThan(350);
  });

  it('east is +X and north is -Z, and no triangle of the warp is mirrored (no negative scale, no axis flip)', () => {
    const o = world([0, 0]);
    const e = world([1, 0]);
    const n = world([0, 1]);
    expect(e.x - o.x).toBeCloseTo(1000, 6);
    expect(e.z - o.z).toBeCloseTo(0, 6);
    expect(n.z - o.z).toBeCloseTo(-1000, 6);
    expect(n.x - o.x).toBeCloseTo(0, 6);
    let flipped = 0;
    for (const t of warpFile.triangles) {
      const [a, b, c] = t.map((i) => warpFile.points[i] as WarpFile['points'][number]) as [WarpFile['points'][number], WarpFile['points'][number], WarpFile['points'][number]];
      const det = (p: 'real' | 'game'): number => (b[p][0] - a[p][0]) * (c[p][1] - a[p][1]) - (b[p][1] - a[p][1]) * (c[p][0] - a[p][0]);
      if (Math.sign(det('real')) !== Math.sign(det('game'))) flipped++;
    }
    expect(flipped).toBe(0);
  });
});

describe('holdPilotGround', () => {
  const grid = (v: (x: number, z: number) => number): GroundModel => {
    const cols = 41;
    const rows = 41;
    const h = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) h[j * cols + i] = v(-500 + i * 25, -500 + j * 25);
    return { source: 'glo30', method: 't', x0: -500, z0: -500, cell: 25, cols, rows, h, at: bicubicAt(h, cols, rows, -500, -500, 25), stats: { samples: 0, dropped: 0, min: 0, max: 0, mean: 0, holes: 0 } };
  };
  it('takes the pilot ground inside and near the outline and the frame ground far out', () => {
    const frame = grid(() => 200.2);
    const pilot = grid(() => 200);
    const ring: P2[] = [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -100, z: 100 }];
    const g = holdPilotGround(frame, pilot, ring);
    expect(g.at(0, 0)).toBeCloseTo(200, 5);
    expect(g.at(100, 0)).toBeCloseTo(200, 5);
    expect(g.at(100 + PILOT_HOLD_M, 0)).toBeCloseTo(200, 2);
    expect(g.at(100 + PILOT_HOLD_M + PILOT_FADE_M + 25, 0)).toBeCloseTo(200.2, 3);
  });
});

describe('frame graph rules', () => {
  it('lanes of a design width', () => {
    expect(designLanes(3.5, false)).toBe(1);
    expect(designLanes(6.8, false)).toBe(2);
    expect(designLanes(10.2, true)).toBe(3);
    expect(designLanes(20.4, false)).toBe(6);
  });

  it('a double road is a line drawn on another', () => {
    const a: P2[] = [{ x: 0, z: 0 }, { x: 20, z: 1 }];
    const b: P2[] = [{ x: -5, z: 0 }, { x: 25, z: 0 }];
    expect(isDouble(a, b)).toBe(true);
    expect(isDouble([{ x: 0, z: 10 }, { x: 20, z: 10 }], b)).toBe(false);
  });
});

describe('the one graph (P2-243)', () => {
  const road = { cls: 'tertiary', link: false, carriageway: 'two_way', traffic: 'left', lanes: 2, lanesFrom: 'tag', laneWidth: 3.5, width: 7, widthFrom: 'tag', footpath: { left: 0, right: 0 }, footpathFrom: 'class' };
  const edgeOf = (id: string, a: string, b: string, pts: P2[]): unknown => ({ id, a, b, pts, len: 100, oneway: false, name: '', ref: '', roundabout: false, ta: { x: 1, z: 0 }, tb: { x: 1, z: 0 }, pieces: [{ way: id.startsWith('f') ? `frame/${id}` : `way/${id}`, s0: 0, s1: 100, layer: 0, bridge: false, tunnel: false }], road, pairedWith: [] });
  const graph = (over: Record<string, unknown>): RepairedGraph => ({
    version: 1, block: 'centre', stage: 'pilot', origin: { lat: 0, lon: 0 }, outline: [{ x: 0, z: -50 }, { x: 100, z: -50 }, { x: 100, z: 50 }, { x: 0, z: 50 }], nodes: [], edges: [], pairs: [], footprints: [], footprintSources: {}, underground: [], undergroundMissing: [],
    features: { rail: [], stations: [], water: [], waterLines: [], open: [], footBridges: [], openRings: 0, walkways: [], barriers: [] }, normalised: {}, crossings: [], marks: {}, ...over,
  }) as unknown as RepairedGraph;
  const pilot = graph({
    nodes: [{ id: 'n1', x: 0, z: 0, kind: 'end', ends: 1 }, { id: 'm1', x: 100, z: 0, kind: 'map_edge', ends: 1 }, { id: 'm2', x: 100, z: 30, kind: 'map_edge', ends: 1 }, { id: 'n2', x: 0, z: 30, kind: 'end', ends: 1 }],
    edges: [edgeOf('w1', 'n1', 'm1', [{ x: 0, z: 0 }, { x: 100, z: 0 }]), edgeOf('w2', 'n2', 'm2', [{ x: 0, z: 30 }, { x: 100, z: 30 }])],
    footprints: [{ id: 'b1', ring: [{ x: 10, z: 10 }, { x: 20, z: 10 }, { x: 20, z: 20 }] }], marks: { w1: { narrowed: true } },
  });
  const frame = graph({
    stage: 'frame', outline: [{ x: -500, z: -500 }, { x: 500, z: -500 }, { x: 500, z: 500 }, { x: -500, z: 500 }],
    nodes: [{ id: 'fj.m1', x: 100, z: 0, kind: 'map_edge', ends: 1 }, { id: 'f7', x: 300, z: 0, kind: 'end', ends: 1 }],
    edges: [edgeOf('f9', 'fj.m1', 'f7', [{ x: 100, z: 0 }, { x: 300, z: 0 }])], marks: { f9: { closed: true } },
  });
  const joins = [{ node: 'fj.m1', pilotNode: 'm1', pilotEdge: 'w1', edge: 'f9', piece: 'f9', x: 100, z: 0, designGapM: 0.3 }];

  it('a pilot road end a frame road goes on from is one joint, every other part is kept', () => {
    const one = uniteGraphs(pilot, frame, joins, [{ id: 'rail/1', name: 'line', pts: [{ x: 200, z: -100 }, { x: 200, z: 100 }], layer: 1, bridge: true, tunnel: false }]);
    const g = one.graph;
    expect(g.nodes.map((n) => n.id)).toEqual(['n1', 'm1', 'm2', 'n2', 'f7']);
    expect(g.nodes.find((n) => n.id === 'm1')).toMatchObject({ kind: 'joint', ends: 2 });
    // a pilot road end with no road of the design after it stays a road end at the pilot outline
    expect(g.nodes.find((n) => n.id === 'm2')).toMatchObject({ kind: 'map_edge', ends: 1 });
    expect(g.edges.map((e) => [e.id, e.a, e.b])).toEqual([['w1', 'n1', 'm1'], ['w2', 'n2', 'm2'], ['f9', 'm1', 'f7']]);
    expect(g.marks).toEqual({ w1: { narrowed: true }, f9: { closed: true } });
    expect(g.outline).toBe(frame.outline);
    expect(g.stage).toBe('frame');
    expect(g.features.rail.map((r) => [r.id, r.kind, r.bridge, r.len])).toEqual([['rail/1', 'rail', true, 200]]);
    expect(one.joined).toEqual([{ node: 'm1', pilotEdge: 'w1', frameEdge: 'f9', x: 100, z: 0 }]);
    expect(one.openPilotEnds).toBe(1);
    expect([...one.pilotEdges]).toEqual(['w1', 'w2']);
    expect([...one.frameEdges]).toEqual(['f9']);
    // the pilot's own graph is not changed
    expect(pilot.nodes.find((n) => n.id === 'm1')?.kind).toBe('map_edge');
    expect(frame.edges[0]?.a).toBe('fj.m1');
  });

  it('the content steps read the same graph with the pilot outline', () => {
    const one = uniteGraphs(pilot, frame, joins);
    const view = pilotView(one);
    expect(view.outline).toBe(pilot.outline);
    expect(view.edges).toBe(one.graph.edges);
    expect(view.footprints).toBe(pilot.footprints);
  });

  it('stops on an id both graphs use, and on a join that names no pilot road end', () => {
    const clash = graph({ ...frame, edges: [edgeOf('w1', 'fj.m1', 'f7', [{ x: 100, z: 0 }, { x: 300, z: 0 }])] });
    expect(() => uniteGraphs(pilot, clash, joins)).toThrow(/edge id w1/);
    expect(() => uniteGraphs(pilot, frame, [{ ...joins[0]!, pilotNode: 'n1' }])).toThrow(/no road end at the pilot outline/);
    const off = graph({ ...frame, nodes: [{ id: 'fj.m1', x: 100.5, z: 0, kind: 'map_edge', ends: 1 }, { id: 'f7', x: 300, z: 0, kind: 'end', ends: 1 }] });
    expect(() => uniteGraphs(pilot, off, joins)).toThrow(/off the pilot road end/);
  });
});

describe('the pilot heights against the signed bake (P2-243)', () => {
  const st = (x: number, z: number): number[] => [x, z, 0, 1, 0, 0, 0, 3.5, 0, -3.5];
  const signed = {
    strips: [{ id: 'w1_0', edge: 'w1', st: [st(0, 0), st(10, 0), st(20, 0)] }, { id: 'w2_0', edge: 'w2', st: [st(0, 500), st(10, 500), st(20, 500)] }, { id: 'w3_0', edge: 'w3', st: [st(0, 900), st(10, 900)] }],
    heights: [{ h: [200, 200, 200] }, { h: [210, 210, 210] }, { h: [220, 220] }],
  };
  const now = [
    { id: 'w1_0', edge: 'w1', st: [{ x: 0, z: 0, h: 200.02 }, { x: 10, z: 0, h: 200.3 }, { x: 20, z: 0, h: 200.9 }] },
    // other stations than the signed strip: matched to the nearest signed station of the road
    { id: 'w2_0', edge: 'w2', st: [{ x: 1, z: 500, h: 210 }, { x: 19, z: 500, h: 211.2 }] },
    { id: 'w9_0', edge: 'w9', st: [{ x: 0, z: 700, h: 1 }] },
  ];
  const joins = [{ node: 'm1', frameEdge: 'f9', x: 30, z: 0 }];

  it('counts the changes by size and names the cause of a change at a join', () => {
    const d = pilotHeightDiff(signed, now, joins, { x: 1000, z: 2000 });
    expect(d.strips).toEqual({ signed: 3, now: 3, sameStations: 1, otherStations: 1, onlyNow: 1, onlySigned: 1 });
    expect(d.stations.compared).toBe(5);
    expect(d.stations.unmatched).toBe(1);
    expect(d.stations.maxAbsM).toBeCloseTo(1.2, 6);
    expect(d.stations.bySize).toEqual({ 'up to 0.05 m': 2, '0.05 to 0.1 m': 0, '0.1 to 0.2 m': 0, '0.2 to 0.5 m': 1, 'over 0.5 m': 2 });
    expect(d.overLimit.places).toBe(2);
    // world metres, the largest first
    expect(d.overLimit.list[0]?.at).toEqual([1019, 2500]);
    expect(d.overLimit.list[0]?.explainedBy).toBeNull();
    expect(d.overLimit.list[1]?.at).toEqual([1020, 2000]);
    expect(d.overLimit.list[1]?.nearestJoin).toEqual({ node: 'm1', frameEdge: 'f9', distM: 10 });
    expect(d.overLimit.list[1]?.explainedBy).toMatch(/at a join/);
    expect(d.overLimit.unexplained).toBe(1);
    expect(d.planChanges.strips).toBe(2);
  });

  it('a place written into the explanations is explained', () => {
    const d = pilotHeightDiff(signed, now, joins, { x: 1000, z: 2000 }, [{ at: [1020, 2500], radiusM: 30, why: 'the ramp was redrawn' }]);
    expect(d.overLimit.unexplained).toBe(0);
    expect(d.overLimit.list[0]?.explainedBy).toBe('the ramp was redrawn');
  });
});

describe('structures at the joins and under an upper deck (P2-243)', () => {
  const station = (x: number, z: number, layer: number, bridge: boolean): unknown => ({ x, z, nx: 0, nz: 1, s: x, h: 0, g: 200, b: [3.5, -3.5], layer, bridge, structure: 0, edgeRaise: 0 });
  const strip = (id: string, pts: [number, number, number, boolean][]): Strip => ({ id, edge: id, st: pts.map(([x, z, layer, bridge]) => station(x, z, layer, bridge)) }) as unknown as Strip;
  const strips = [
    strip('road_on_the_bridge', [[0, 0, 1, true], [50, 0, 1, true], [100, 2, 1, true]]),
    strip('road_beside', [[0, 30, 1, true], [100, 30, 1, true]]),
    strip('road_at_grade_under', [[50, -2, 0, false]]),
  ];
  const rail = [{ pts: [{ x: -10, z: 1 }, { x: 110, z: 1 }], layer: 2, bridge: true, tunnel: false }];

  it('the road deck under an upper deck hangs a fixed height under the rail top, whatever the ground does', () => {
    const targets: (Float64Array | undefined)[] = [new Float64Array([7, 7, 7]), undefined, undefined];
    const ground = (x: number): number => 200 - x / 25;
    const n = lowerDeckTargets(strips, targets, rail, () => 214, ground, 6);
    expect(n).toBe(3);
    expect(Array.from(targets[0] as Float64Array)).toEqual([214 - LOWER_DECK_UNDER_RAIL_M - 200, 214 - LOWER_DECK_UNDER_RAIL_M - 198, 214 - LOWER_DECK_UNDER_RAIL_M - 196]);
    // a deck 30 m to the side and a road at grade are not the lower deck
    expect(targets[1]).toBeUndefined();
    expect(targets[2]).toBeUndefined();
  });

  it('a rail bridge that is no upper deck, or a line on the road\'s own level, sets nothing', () => {
    const targets: (Float64Array | undefined)[] = [undefined, undefined, undefined];
    expect(lowerDeckTargets(strips, targets, rail, () => null, () => 200, 6)).toBe(0);
    expect(lowerDeckTargets(strips, targets, [{ ...rail[0]!, layer: 1 }], () => 214, () => 200, 6)).toBe(0);
  });

  it('a join on a bridge keeps the tie of a structure cut at a map edge; a join at grade has none', () => {
    const ties = bridgeHeadTies(strips, [undefined, undefined, undefined], [{ x: 100, z: 2 }, { x: 50, z: -2 }, { x: 0, z: 30.5 }]);
    expect(ties).toEqual([{ strip: 0, end: 'end' }, { strip: 1, end: 'start' }]);
    // a tunnel mouth at a join counts too
    expect(bridgeHeadTies(strips, [undefined, undefined, new Uint8Array([1])], [{ x: 50, z: -2 }])).toEqual([{ strip: 2, end: 'start' }]);
  });

  it('the bollard lines at the given lane ends are taken out of the mesh before the tiles are cut', () => {
    // two triangles: one 3 m from the point, one 40 m away
    const mesh = { material: 'bollard', pos: [0, 0, 0, 1, 0, 0, 0, 1, 0, 40, 0, 0, 41, 0, 0, 40, 1, 0], nrm: [], uv: [], uv2: [], idx: [0, 1, 2, 3, 4, 5] };
    const out = withoutBollardLines(mesh, [[3, 0]]);
    expect(out.triangles).toBe(1);
    expect(out.mesh.idx).toEqual([3, 4, 5]);
    expect(mesh.idx).toEqual([0, 1, 2, 3, 4, 5]);
    expect(withoutBollardLines(mesh, []).mesh).toBe(mesh);
  });
});
