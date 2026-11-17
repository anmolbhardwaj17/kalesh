import { describe, expect, it } from 'vitest';
import { GAP_CELL_M, GapRaster } from './groundgaps';
import { growRing, ringNecks } from './outline';

/** A quad of two faces whose fronts look up (clockwise seen from above, z south). */
function quad(r: GapRaster, layer: 'drawn' | 'collider', x0: number, z0: number, x1: number, z1: number): void {
  r.addFace(layer, x0, z0, x1, z0, x1, z1);
  r.addFace(layer, x0, z0, x1, z1, x0, z1);
}
const square = (x0: number, z0: number, x1: number, z1: number): { x: number; z: number }[] => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];

describe('ground gaps inside the map edge (P2-192)', () => {
  it('reads no gap where drawn faces and colliders cover the inside, across a tile line', () => {
    const r = new GapRaster(250);
    r.addTile(0, 0);
    r.addTile(1, 0);
    // one quad from tile 0_0 that hangs 30 m over the line into tile 1_0, one quad of tile 1_0 for the rest
    for (const layer of ['drawn', 'collider'] as const) {
      quad(r, layer, 0, 0, 280, 250);
      quad(r, layer, 280, 0, 500, 250);
    }
    const g = r.gaps(square(10, 10, 490, 240));
    expect(g.points).toBe(0);
    expect(g.inside).toBe(Math.round((480 * 230) / (GAP_CELL_M * GAP_CELL_M)));
    expect(g.missingTiles).toEqual([]);
  });

  it('finds a crack 1.3 m wide as one site, and tells a missing collider from a missing face', () => {
    const r = new GapRaster(250);
    r.addTile(0, 0);
    for (const layer of ['drawn', 'collider'] as const) {
      quad(r, layer, 0, 0, 100, 250);
      quad(r, layer, 101.3, 0, 250, 250);
    }
    // a patch that is drawn but has no collider
    quad(r, 'drawn', 150, 100, 250, 250);
    const bare = new GapRaster(250);
    bare.addTile(0, 0);
    quad(bare, 'drawn', 0, 0, 250, 250);
    quad(bare, 'collider', 0, 0, 250, 100);
    const g = r.gaps(square(5, 5, 245, 245));
    expect(g.siteCount).toBe(1);
    const s = g.sites[0]!;
    expect(s.missing).toBe('both');
    expect(s.minX).toBeGreaterThan(100);
    expect(s.maxX).toBeLessThan(101.3);
    // 240 m long, 2 or 3 grid points across
    expect(s.points).toBeGreaterThanOrEqual(480 * 2);
    const h = bare.gaps(square(5, 5, 245, 245));
    expect(h.siteCount).toBe(1);
    expect(h.sites[0]!.missing).toBe('collider');
    expect(h.noDrawn).toBe(0);
  });

  it('does not count a hairline between two meshes, a face that looks down, or the outside of the edge', () => {
    const r = new GapRaster(250);
    r.addTile(0, 0);
    for (const layer of ['drawn', 'collider'] as const) {
      // 4 cm between the two quads, on a grid line (a grid point lies at 100.25)
      quad(r, layer, 0, 0, 100.23, 250);
      quad(r, layer, 100.27, 0, 200, 250);
    }
    expect(r.gaps(square(5, 5, 195, 245)).points).toBe(0);
    // past 200 nothing is built: a gap inside a wider ring, none inside the edge
    expect(r.gaps(square(5, 5, 245, 245)).points).toBeGreaterThan(0);
    const down = new GapRaster(250);
    down.addTile(0, 0);
    // the same quad wound the other way looks down: it covers nothing
    down.addFace('drawn', 0, 0, 250, 250, 250, 0);
    down.addFace('collider', 0, 0, 250, 250, 250, 0);
    expect(down.gaps(square(100, 10, 240, 90)).points).toBeGreaterThan(0);
  });

  it('lists a tile square inside the edge that has no tile', () => {
    const r = new GapRaster(250);
    r.addTile(0, 0);
    quad(r, 'drawn', 0, 0, 250, 250);
    quad(r, 'collider', 0, 0, 250, 250);
    const g = r.gaps(square(10, 10, 300, 240));
    expect(g.missingTiles).toEqual(['1_0']);
    expect(g.points).toBe(0);
  });
});

describe('the frame outline (P2-192)', () => {
  // the map edge by NH-48: a long edge, a corner of 121 degrees back on itself, then short segments
  const corner = [{ x: 0, z: 0 }, { x: 3000, z: 0 }, { x: 3000, z: 3000 }, { x: 2400, z: 3000 }, { x: 2395, z: 2990 }, { x: 2380, z: 2960 }, { x: 2330, z: 2870 }, { x: 2250, z: 2740 }, { x: 2000, z: 2400 }, { x: 0, z: 2400 }];

  it('grows a ring with a sharp inward corner into a ring that never doubles back', () => {
    const out = growRing(corner, 150);
    expect(ringNecks(out, 10)).toEqual([]);
    // every vertex of the grown ring is the margin away from the ring given, or further (a mitred corner)
    const dist = (p: { x: number; z: number }): number => Math.min(...corner.map((a, i) => {
      const b = corner[(i + 1) % corner.length]!;
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
    }));
    for (const p of out) expect(dist(p)).toBeGreaterThan(149.9);
    for (const p of out) expect(dist(p)).toBeLessThan(300.1);
    // the turning sense is kept
    const area = (r: { x: number; z: number }[]): number => r.reduce((s, a, i) => s + a.x * r[(i + 1) % r.length]!.z - r[(i + 1) % r.length]!.x * a.z, 0);
    expect(Math.sign(area(out))).toBe(Math.sign(area(corner)));
    expect(Math.sign(area(growRing([...corner].reverse(), 150)))).toBe(-Math.sign(area(corner)));
    expect(Math.abs(area(out))).toBeGreaterThan(Math.abs(area(corner)));
  });

  it('finds a ring that doubles back on itself or crosses itself', () => {
    // a spike 1.3 m wide
    const spike = [{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 1000, z: 1000 }, { x: 500.65, z: 1000 }, { x: 500.65, z: 400 }, { x: 499.35, z: 400 }, { x: 499.35, z: 1000 }, { x: 0, z: 1000 }];
    const necks = ringNecks(spike, 10);
    expect(necks.length).toBeGreaterThan(0);
    expect(necks[0]!.gapM).toBeCloseTo(1.3, 2);
    const bow = [{ x: 0, z: 0 }, { x: 1000, z: 1000 }, { x: 1000, z: 0 }, { x: 0, z: 1000 }];
    expect(ringNecks(bow, 10).some((n) => n.gapM === 0)).toBe(true);
    expect(ringNecks(square(0, 0, 1000, 1000), 10)).toEqual([]);
  });
});
