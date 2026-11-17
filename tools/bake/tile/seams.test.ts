// See-through seams of a tile set (P2-231): the scan on small hand-made tiles.
import { describe, expect, it } from 'vitest';
import { scanSeams, seamTile } from './seams';
import type { SeamTile } from './seams';

type Mesh = { material: string; pos: number[]; idx: number[] };
/** A quad a, b, c, d (world metres); `up`: its front looks up (clockwise seen from above, z south), or as wound. */
function quad(m: Mesh, a: number[], b: number[], c: number[], d: number[]): void {
  const n = m.pos.length / 3;
  m.pos.push(...a, ...b, ...c, ...d);
  m.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
/** A level quad over x0..x1, z0..z1 at height y that looks up (or down). */
function level(m: Mesh, x0: number, x1: number, z0: number, z1: number, y: number, up = true): void {
  if (up) quad(m, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
  else quad(m, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);
}
const mesh = (material: string): Mesh => ({ material, pos: [], idx: [] });
const scan = (meshes: Mesh[]): ReturnType<typeof scanSeams> => scanSeams([[0, 0]], 20, (tx, tz, mats): SeamTile => seamTile({ tx, tz, origin: [0, 0, 0], meshes }, mats));

describe('see-through seams of a tile set (P2-231)', () => {
  it('a road in a cut with no wall beside it is a seam; the wall closes it', () => {
    const ground = mesh('ground');
    const road = mesh('road');
    level(ground, 0, 20, 0, 8, 100);
    level(road, 0, 20, 8, 20, 98);
    const open = scan([ground, road]);
    expect(open.pairs).toBeGreaterThan(70);
    expect(open.siteCount).toBe(1);
    expect(open.sites[0]).toMatchObject({ low: 'road', high: 'ground', stepM: 2 });
    const wall = mesh('wall');
    quad(wall, [0, 98, 8], [20, 98, 8], [20, 100, 8], [0, 100, 8]);
    expect(scan([ground, road, wall]).pairs).toBe(0);
  });

  it('a step under 0.3 m is no seam, and a slope is none', () => {
    const ground = mesh('ground');
    level(ground, 0, 20, 0, 8, 100);
    level(ground, 0, 20, 8, 20, 99.75);
    expect(scan([ground]).pairs).toBe(0);
    const slope = mesh('ground');
    quad(slope, [0, 100, 0], [20, 100, 0], [20, 96, 20], [0, 96, 20]);
    expect(scan([slope]).pairs).toBe(0);
  });

  it('a sheet under the terrain with no roof between is buried: water under its bank, a slab the ground covers', () => {
    const bed = mesh('bed');
    const water = mesh('water');
    // the bed falls from the bank; the water sheet runs on under the bank at its own level
    quad(bed, [0, 101, 0], [20, 101, 0], [20, 97, 20], [0, 97, 20]);
    level(water, 0, 20, 0, 20, 99);
    expect(scan([bed, water]).pairs).toBe(0);
  });

  it('under a roof the step is judged up to the roof: a tunnel wall up to its ceiling closes the side', () => {
    const ground = mesh('ground');
    const road = mesh('road');
    const ceiling = mesh('ceiling');
    const wall = mesh('wall');
    level(ground, 0, 20, 0, 20, 108);
    level(road, 0, 20, 8, 14, 100);
    level(ceiling, 0, 20, 8, 14, 105.5, false);
    // walls from the road to the ceiling on both sides, and across both ends
    quad(wall, [0, 100, 8], [20, 100, 8], [20, 105.5, 8], [0, 105.5, 8]);
    quad(wall, [0, 100, 14], [20, 100, 14], [20, 105.5, 14], [0, 105.5, 14]);
    expect(scan([ground, road, ceiling, wall]).pairs).toBe(0);
    // without the wall on one side the tunnel is open to the void
    const oneWall = mesh('wall');
    quad(oneWall, [0, 100, 8], [20, 100, 8], [20, 105.5, 8], [0, 105.5, 8]);
    const r = scan([ground, road, ceiling, oneWall]);
    expect(r.pairs).toBeGreaterThan(70);
    expect(r.sites[0]?.stepM).toBeCloseTo(5.5, 6);
  });

  it('the roof of a building is no surface: a hole in the floor inside its shell is not a seam', () => {
    const ground = mesh('ground');
    const building = mesh('building');
    level(ground, 0, 20, 0, 10, 100);
    level(building, 0, 20, 10, 20, 112);
    quad(building, [0, 100, 10], [20, 100, 10], [20, 112, 10], [0, 112, 10]);
    expect(scan([ground, building]).pairs).toBe(0);
  });
});
