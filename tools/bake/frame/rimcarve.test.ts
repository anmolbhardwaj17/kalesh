import { describe, expect, it } from 'vitest';
import { barrierBlocksPilot, carveBox, carvePaths, carveTile, carvedMaterial } from './rimcarve.ts';
import { newCount } from './rimtiles.ts';
import type { TileContent } from '../tile/codec.ts';
import { CLIP_SCALE, areaM2 } from './rimtiles.ts';
import type { TileLane } from '../tile/codec.ts';

const S = CLIP_SCALE;
const rect = (x0: number, z0: number, x1: number, z1: number) => [
  { x: x0 * S, y: z0 * S }, { x: x1 * S, y: z0 * S }, { x: x1 * S, y: z1 * S }, { x: x0 * S, y: z1 * S },
];

describe('the join carve (P2-567)', () => {
  it('the box runs CARVE_LEN_M past the end, away from the pilot, CARVE_HALF_M each side', () => {
    const b = carveBox({ x: 0, z: 0, ax: 1, az: 0 }, 30, 4);
    const xs = b.map((q) => q.x / S), zs = b.map((q) => q.y / S);
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeCloseTo(30);
    expect(Math.min(...zs)).toBeCloseTo(-4);
    expect(Math.max(...zs)).toBeCloseTo(4);
  });

  it('is the frame road past the end, less the pilot road and grown buildings', () => {
    // frame road from x -20 to 60, 7 m wide; the pilot road reaches 2 m past the end; a building at x 20..24 by the road
    const road = [rect(-20, -3.5, 60, 3.5)];
    const c = carvePaths([{ x: 0, z: 0, ax: 1, az: 0 }], road, [rect(-20, -3.5, 2, 3.5)], [rect(20, 3, 24, 8)]);
    // 28 m by 7 m, less the building grown by 0.5 m where it overlaps the road (5 by 1)
    expect(areaM2(c)).toBeCloseTo(28 * 7 - 5 * 1, 1);
    // nothing behind the pilot road's end (on the pilot's side)
    for (const p of c) for (const q of p) expect(q.x / S).toBeGreaterThanOrEqual(2 - 1e-6);
    // with no pilot road the carve starts CARVE_BACK_M behind the end
    const back = carvePaths([{ x: 0, z: 0, ax: 1, az: 0 }], road, [], []);
    expect(Math.min(...back.flatMap((p) => p.map((q) => q.x / S)))).toBeCloseTo(-1, 3);
  });

  it('is empty without a bridged end or without frame road', () => {
    expect(carvePaths([], [rect(0, 0, 10, 10)], [], [])).toEqual([]);
    expect(carvePaths([{ x: 0, z: 0, ax: 1, az: 0 }], [], [], [])).toEqual([]);
  });

  it('cuts the pilot floor, never its roads, paint or buildings', () => {
    expect(carvedMaterial('ground')).toBe(true);
    expect(carvedMaterial('plot')).toBe(true);
    expect(carvedMaterial('footpath')).toBe(true);
    expect(carvedMaterial('road')).toBe(false);
    expect(carvedMaterial('marking')).toBe(false);
    expect(carvedMaterial('building')).toBe(false);
  });
});

describe('frame barriers across pilot lanes (shut_road_mouth_stops_vehicle at the join)', () => {
  const lane = (id: string, modes: string[], pts: number[]): TileLane => ({ id, kind: 'lane', of: id, cls: 'service', widthM: 3, layer: 0, next: [], modes, pts } as unknown as TileLane);
  // posts across a road running north-south (dir along -Z), 5 m wide, letting a two-wheeler through
  const posts = { x: 0, y: 0, z: 0, dir: [0, -1] as [number, number], w: 5, stops: true, passes: ['two_wheeler'] };
  it('a lane through the line open to a car is a hit', () => {
    const L = [{ origin: [0, 0, 0] as const, lanes: [lane('a', ['car', 'auto', 'two_wheeler'], [0.5, 0, 10, 0.5, 0, 0, 0.5, 0, -10])] }];
    expect(barrierBlocksPilot(posts, L)).toEqual(['a (car auto)']);
  });
  it('a lane the posts let through, a lane beside the line or another level is no hit', () => {
    const L = [{ origin: [0, 0, 0] as const, lanes: [
      lane('two', ['two_wheeler', 'foot'], [0.5, 0, 10, 0.5, 0, 0, 0.5, 0, -10]),
      lane('main', ['car'], [-10, 0, 1, 0, 0, 1, 10, 0, 1]),
      lane('deck', ['car'], [0.5, 6, 10, 0.5, 6, 0, 0.5, 6, -10]),
    ] }];
    expect(barrierBlocksPilot(posts, L)).toEqual([]);
  });
  it('a barrier that stops nobody is never a hit', () => {
    const L = [{ origin: [0, 0, 0] as const, lanes: [lane('a', ['car'], [0.5, 0, 10, 0.5, 0, 0])] }];
    expect(barrierBlocksPilot({ ...posts, stops: false }, L)).toEqual([]);
  });
});

describe('carveTile', () => {
  // a 10 by 10 m tile: ground and road side by side (x 0..5 ground, 5..10 road), the carve over x 2..8
  const quad = (x0: number, x1: number) => ({ pos: [x0, 0, 0, x1, 0, 0, x1, 0, 10, x0, 0, 10], nrm: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], idx: [0, 2, 1, 0, 3, 2] });
  const c = { origin: [0, 0, 0], meshes: [{ name: 'g', material: 'ground', ...quad(0, 5) }, { name: 'r', material: 'road', ...quad(5, 10) }], colliders: [{ name: 'col', faces: [0, 0, 0, 5, 0, 10, 5, 0, 0] }], lanes: [], pins: [], placements: [] } as unknown as TileContent;
  const box = { minX: -10, maxX: 20, minZ: -10, maxZ: 20 };
  it('cuts the floor out of the carve, keeps the road whole', () => {
    const count = { faces: newCount(), colliders: newCount(), tiles: 0 };
    const out = carveTile(c, [rect(2, 0, 8, 10)], box, count) as TileContent;
    expect(out).not.toBeNull();
    const g = out.meshes.find((m) => m.material === 'ground');
    const xs = (g?.pos ?? []).filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeCloseTo(2, 3);
    expect(out.meshes.find((m) => m.material === 'road')).toBe(c.meshes[1]);
    expect(Math.max(...(out.colliders[0]?.faces ?? []).filter((_, i) => i % 3 === 0))).toBeCloseTo(2, 3);
    expect(count.tiles).toBe(1);
  });
  it('is null when the carve misses the floor', () => {
    expect(carveTile(c, [rect(50, 50, 60, 60)], box, { faces: newCount(), colliders: newCount(), tiles: 0 })).toBeNull();
  });
});
