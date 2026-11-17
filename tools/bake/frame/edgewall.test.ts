// P2-241: no way off the world. The edge wall check (edgewall.ts) on a made-up map, and the ground read of the edge
// layer that left a stretch of the real map edge with no wall (frameedges.ts RASTER_N).
import { describe, expect, it } from 'vitest';
import { LaneGrid } from './edgelanes.ts';
import type { BuiltLane } from './edgelanes.ts';
import { buildEdgeLayer } from './edges.ts';
import type { EdgeFile } from './edges.ts';
import { covers, edgeLeaks } from './edgewall.ts';
import { RASTER_CELL_M, RASTER_N, RASTER_TILE_M } from '../sources/frameedges.ts';

const lane = (id: string, pts: [number, number][]): BuiltLane => ({
  id, kind: 'lane', of: id, part: 0, both: true, cls: 'residential', widthM: 3.5, layer: 0, modes: ['car', 'auto', 'two_wheeler', 'foot'], next: [], back: [], pts: pts.flatMap(([x, z]) => [x, 10, z]),
});
// a square map edge 400 m a side, one road out of it through the east side (x = 200) along z = 0
const edge: EdgeFile = { polygon: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]], stretches: [{ name: 'test wall', what: 'wall', p: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]] }] };
const ring = edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 }));
const grid = new LaneGrid([lane('out', [[0, 0], [260, 0]])]);
const net = { exits: [], closedArms: [], gates: [], closures: [], pieces: [] };
/** The truth: ground at 10 m everywhere, and the road where it runs. */
const surfaces = (x: number, z: number): number[] => [10, ...grid.near(x, z, 3).filter((h) => h.d < 2.2).map((h) => h.y)];

describe('edgeLeaks: no way off the world', () => {
  it('passes a whole wall with a barrier where the road crosses the line', () => {
    const layer = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: grid, groundY: () => 10, pilotSrc: 'baked pilot' });
    expect(layer.sites.filter((s) => s.kind === 'edge')).toHaveLength(1);
    const r = edgeLeaks(ring, layer.boxes, surfaces);
    expect(r.drivable).toBe(r.samples);
    expect(r.open).toBe(0);
    expect(r.places).toEqual([]);
  });

  it('fails a stretch of the edge line the layer built no wall on (its ground read found nothing there)', () => {
    // the bug of P2-241: the layer's own ground read is blind in a band along the north side (z -200, x 35 to 85),
    // so the wall skips that stretch; the ground is there, a car drives through
    const blind = (x: number, z: number): number => (z < -190 && x > 35 && x < 85 ? NaN : 10);
    const layer = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: new LaneGrid([]), groundY: blind, pilotSrc: 'baked pilot' });
    const r = edgeLeaks(ring, layer.boxes, surfaces);
    expect(r.open).toBeGreaterThan(0);
    expect(r.places).toHaveLength(1);
    const p = r.places[0]!;
    expect(p.lenM).toBeGreaterThanOrEqual(30);
    expect(p.from[1]).toBeCloseTo(-200, 3);
    expect(Math.min(p.from[0], p.to[0])).toBeGreaterThan(30);
    expect(Math.max(p.from[0], p.to[0])).toBeLessThan(90);
  });

  it('fails the crossing road when its barrier is missing, and a wall that hangs over the road', () => {
    const layer = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: grid, groundY: () => 10, pilotSrc: 'baked pilot' });
    const site = layer.sites.findIndex((s) => s.kind === 'edge');
    const noBarrier = edgeLeaks(ring, layer.boxes.filter((b) => b.site !== site), surfaces);
    expect(noBarrier.places).toHaveLength(1);
    expect(noBarrier.places[0]!.from[0]).toBeCloseTo(200, 3);
    // a box 2 m over the road is no barrier
    const lifted = layer.boxes.map((b) => (b.site === site ? { ...b, y: b.y + 2 } : b));
    expect(edgeLeaks(ring, lifted, surfaces).open).toBeGreaterThan(0);
  });

  it('fails an edge wall as high as the ground where a railbed on an embankment crosses the line; passes it raised over the railbed', () => {
    // a track bed 2 m over the ground crosses the north side at x 100 to 106 (the rail lines at 3000, 3990 and 3233, -5492)
    const bed = (x: number, z: number): number => (x >= 100 && x <= 106 && z < -190 ? 12 : NaN);
    const withBed = (x: number, z: number): number[] => [10, ...(Number.isFinite(bed(x, z)) ? [bed(x, z)] : [])];
    const flat = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: new LaneGrid([]), groundY: () => 10, pilotSrc: 'baked pilot' });
    const before = edgeLeaks(ring, flat.boxes, withBed);
    expect(before.places).toHaveLength(1);
    expect(before.places[0]!.y).toBe(12);
    const raised = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: new LaneGrid([]), groundY: () => 10, standY: bed, pilotSrc: 'baked pilot' });
    expect(edgeLeaks(ring, raised.boxes, withBed).open).toBe(0);
    // a deck more than 3 m over the ground is not built into the wall (it has its own barrier where it crosses)
    const deck = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: new LaneGrid([]), groundY: () => 10, standY: (x, z) => (bed(x, z) + 5) as number, pilotSrc: 'baked pilot' });
    expect(Math.max(...deck.boxes.filter((b) => b.mat === 'wall').map((b) => b.y + b.h))).toBeLessThan(13);
  });

  it('counts no leak where nothing is to drive on (a river, a building, outside the tiles)', () => {
    const r = edgeLeaks(ring, [], () => []);
    expect(r.drivable).toBe(0);
    expect(r.open).toBe(0);
  });

  it('reads a turned box in its own frame', () => {
    const b = { x: 0, y: 0, z: 0, yaw: Math.PI / 2, w: 10, h: 3, d: 0.4, mat: 'wall' as const, collide: true, site: -1 };
    // yaw 90 degrees: local +X runs along (0, -1), the box lies along z
    expect(covers(b, 0, 4, 0)).toBe(true);
    expect(covers(b, 4, 0, 0)).toBe(false);
  });
});

describe('the edge layer ground read (frameedges.ts)', () => {
  it('has a whole number of grid points a side that reaches the far edge of the tile', () => {
    // 250 / 4 + 1 was 63.5: every other row was dropped and the last 6 m of the east and south side of every tile read
    // no ground (2,109 points of the edge layer, one 19 m stretch of the map edge with no wall)
    expect(Number.isInteger(RASTER_N)).toBe(true);
    expect((RASTER_N - 1) * RASTER_CELL_M).toBeGreaterThanOrEqual(RASTER_TILE_M);
  });
});
