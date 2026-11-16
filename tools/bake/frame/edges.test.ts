// P2-193: the edge layer of the grey world (edges.ts, edgelanes.ts, edgechecks.ts) on a small made-up map.
import { describe, expect, it } from 'vitest';
import { reachCheck, shutLanes, strongParts } from './edgechecks.ts';
import { LaneGrid } from './edgelanes.ts';
import type { BuiltLane } from './edgelanes.ts';
import { barrierKind, buildEdgeLayer, outwardAt } from './edges.ts';
import type { EdgeFile, EdgeNetwork } from './edges.ts';

const lane = (id: string, pts: [number, number][], next: string[] = [], extra: Partial<BuiltLane> = {}): BuiltLane => ({
  id, kind: 'lane', cls: 'residential', widthM: 3.5, layer: 0, modes: ['car', 'auto', 'two_wheeler', 'foot'], next, back: [], pts: pts.flatMap(([x, z]) => [x, 10, z]), ...extra,
});

// A main road east-west along z = 0 (both ways), a side street going north (-z) from x = 0, the map edge a square of 400 m.
const lanes: BuiltLane[] = [
  lane('E', [[-150, 2], [0, 2], [150, 2]], ['W']),
  lane('W', [[150, -2], [0, -2], [-150, -2]], ['E']),
  lane('N', [[2, -4], [2, -80]], ['S']),
  lane('S', [[-2, -80], [-2, -4]], ['N']),
];
const net: EdgeNetwork = {
  exits: [], closedArms: [], gates: [],
  // the closure's spot is the junction node on the main road: it must slide north into the street
  closures: [{ district: 'T', at: [0, 0], arm: 'side', widthM: 6, kind: 'a lane gate', barrier: 'a shut gate from wall to wall, chained' }],
  pieces: [
    { id: 'main', src: 'frame map data', status: 'open', widthM: 10, level: 0, pts: [[-0.15, 0], [0.15, 0]] },
    { id: 'side', src: 'frame map data', status: 'backdrop', widthM: 6, level: 0, pts: [[0, 0], [0, 0.08]] },
    { id: 'lane', src: 'frame map data', status: 'backdrop', widthM: 4, level: 0, pts: [[0.1, 0], [0.1, 0.1]] },
  ],
};
const edge: EdgeFile = { polygon: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]], stretches: [{ name: 'test wall', what: 'wall', p: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]] }] };

describe('barrierKind', () => {
  it('reads the barrier words of final_network.json', () => {
    expect(barrierKind('a boom for vehicles and, beside it, a wicket gate, shut')).toBe('boom');
    expect(barrierKind('an iron grille gate across the gali mouth (a kucha gate), shut and chained')).toBe('grille');
    expect(barrierKind('chained bollards and, behind them, a locked gate')).toBe('bollards');
    expect(barrierKind('a barricade of sheets and boards from wall to wall')).toBe('barricade');
    expect(barrierKind('the wall itself; its gate opens only in M49')).toBe('wall');
    expect(barrierKind('a shut gate from wall to wall')).toBe('gate');
  });
});

describe('LaneGrid', () => {
  it('finds lanes near a point and the lanes a segment crosses', () => {
    const g = new LaneGrid(lanes);
    expect(g.near(0, 0, 3).map((h) => lanes[h.lane]?.id).sort()).toEqual(['E', 'W']);
    const x = g.crossings(-10, -50, 10, -50).map((h) => lanes[h.lane]?.id).sort();
    expect(x).toEqual(['N', 'S']);
  });
});

describe('strongParts', () => {
  it('splits a one-way trap from a loop', () => {
    const succ = [[1], [0, 2], []];
    const { part, parts } = strongParts(3, (v) => succ[v] as number[], () => true);
    expect(parts).toBe(2);
    expect(part[0]).toBe(part[1]);
    expect(part[2]).not.toBe(part[0]);
  });
});

describe('buildEdgeLayer', () => {
  const grid = new LaneGrid(lanes);
  const layer = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: grid, groundY: () => 10, pilotSrc: 'baked pilot' });
  const c = layer.sites.find((s) => s.kind === 'closure');
  it('slides a closure off the road it meets into its arm, across the arm, from wall to wall', () => {
    expect(c).toBeDefined();
    if (!c) return;
    // the way in runs north (-z) into the arm
    expect(c.dir[0]).toBeCloseTo(0, 3);
    expect(c.dir[1]).toBeCloseTo(-1, 3);
    expect(c.z).toBeLessThanOrEqual(-5);
    expect(c.z).toBeGreaterThan(-30);
    expect(c.clear).toBe(true);
    expect(c.widthM).toBeCloseTo(8.4, 3);
    expect(c.barrier).toBe('gate');
    // it shuts the street's lanes and not the main road's
    expect(shutLanes(c, grid).map((li) => lanes[li]?.id).sort()).toEqual(['N', 'S']);
    // the gate panel stops a walker
    const panel = layer.boxes.find((b) => b.site === layer.sites.indexOf(c) && b.mat === 'gate');
    expect(panel?.collide).toBe(true);
    expect((panel?.h ?? 0) >= 2.2).toBe(true);
  });
  it('walls the edge line all round with no gap where no road crosses it', () => {
    const walls = layer.boxes.filter((b) => b.site === -1 && b.mat === 'wall');
    const len = walls.reduce((n, b) => n + b.w, 0);
    expect(len).toBeGreaterThan(1600);
    expect(layer.sites.filter((s) => s.kind === 'edge')).toHaveLength(0);
  });
  it('draws the backdrop piece as a strip that stops short of the main road', () => {
    // the side street is built in this little map (its lanes N and S), the lane at x = 100 m is not
    const strip = layer.strips.find((s) => s.mat === 'backdrop' && Math.abs((s.pts[0] ?? 0) - 100) < 1);
    expect(strip).toBeDefined();
    const zs = (strip?.pts ?? []).filter((_, i) => i % 3 === 2);
    expect(Math.max(...zs)).toBeLessThan(-6);
  });
  it('finds the outward side of the edge ring', () => {
    const ring = edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 }));
    const n = outwardAt(ring, { x: 0, z: -195 });
    expect(n[1]).toBeCloseTo(-1, 3);
  });
  it('the reach walk: the street behind its closure is apart from the main road, by design', () => {
    const r = reachCheck({ layer, grid, ring: edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 })), offset: { x: 0, z: 0 }, blocks: [], roadEnds: [] }) as { modes: Record<string, { main: { lanes: number }; loose: { parts: number } }> };
    expect(r.modes['car']?.main.lanes).toBe(2);
    expect(r.modes['car']?.loose.parts).toBe(0);
  });
});
