import { describe, expect, it } from 'vitest';
import type { ColliderChunk, MeshData } from '../tile/codec';
import { YIELD_OVER_M, clipTriangle, yieldGround } from './groundyield';

const mesh = (name: string, material: string, pos: number[], idx: number[]): MeshData => ({ name, material, pos, nrm: [], idx });
/** The height of a mesh at a plan point (the first triangle that holds it). */
function at(m: MeshData, x: number, z: number): number {
  for (let k = 0; k + 2 < m.idx.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => {
      const i = (m.idx[k + q] as number) * 3;
      return [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number];
    }) as [number[], number[], number[]];
    const den = (b[2]! - c[2]!) * (a[0]! - c[0]!) + (c[0]! - b[0]!) * (a[2]! - c[2]!);
    const u = ((b[2]! - c[2]!) * (x - c[0]!) + (c[0]! - b[0]!) * (z - c[2]!)) / den;
    const v = ((c[2]! - a[2]!) * (x - c[0]!) + (a[0]! - c[0]!) * (z - c[2]!)) / den;
    if (u >= -1e-9 && v >= -1e-9 && 1 - u - v >= -1e-9) return u * a[1]! + v * b[1]! + (1 - u - v) * c[1]!;
  }
  return NaN;
}

describe('ground yields to the other bake\'s roads in a merged tile (P2-192)', () => {
  it('clips a triangle to a triangle in plan', () => {
    const t = [[0, 0, 0], [10, 0, 0], [0, 0, 10]] as [number, number, number][];
    const r = [[2, 0, 2], [4, 0, 2], [2, 0, 4]] as [number, number, number][];
    expect(clipTriangle(r, t)).toHaveLength(3);
    const out = [[20, 0, 20], [24, 0, 20], [20, 0, 24]] as [number, number, number][];
    expect(clipTriangle(out, t)).toHaveLength(0);
  });

  it('lowers the ground under a road of the other bake, and its collider with it', () => {
    // a ground quad at y 10.1 over a small road triangle at y 10, well inside the tile
    const ground = mesh('ground', 'ground', [100, 10.1, 100, 120, 10.1, 100, 120, 10.1, 120, 100, 10.1, 120], [0, 1, 2, 0, 2, 3]);
    const road = mesh('frame_road', 'road', [108, 10, 108, 112, 10, 108, 110, 10, 112], [0, 1, 2]);
    const col: ColliderChunk = { name: 'col_0_0_0', faces: [100, 10.1, 100, 120, 10.1, 100, 120, 10.1, 120] };
    const res = yieldGround([ground], [ground], [road], [col], 250);
    expect(res.left).toBe(0);
    expect(res.vertices).toBe(4);
    for (const [x, z] of [[108, 108], [112, 108], [110, 112], [110, 109]] as const) expect(at(ground, x, z)).toBeLessThanOrEqual(10 + YIELD_OVER_M + 1e-6);
    // the collider corners are the ground's
    expect(col.faces[1]).toBeCloseTo(ground.pos[1] as number, 6);
    expect(res.colliderVertices).toBe(3);
    // the road did not move
    expect(road.pos[1]).toBe(10);
  });

  it('holds a vertex that a face of its own bake meets, and one on the tile edge', () => {
    // one corner of the ground is the corner of its own road (held at 10.02), one lies on the tile edge
    const ground = mesh('ground', 'ground', [0, 10.2, 100, 20, 10.02, 100, 20, 10.2, 120, 0, 10.2, 120], [0, 1, 2, 0, 2, 3]);
    const ownRoad = mesh('road', 'road', [20, 10.02, 100, 30, 10.02, 100, 30, 10.02, 90], [0, 1, 2]);
    const other = mesh('frame_road', 'road', [8, 10, 104, 16, 10, 104, 12, 10, 112], [0, 1, 2]);
    const res = yieldGround([ground], [ground, ownRoad], [other], [], 250);
    expect(ground.pos[4]).toBe(10.02);
    expect(ground.pos[1]).toBe(10.2);
    expect(ground.pos[10]).toBe(10.2);
    expect(ground.pos[7] as number).toBeLessThan(10.2);
    expect(res.maxDropM).toBeGreaterThan(0);
  });

  it('leaves ground that is not over a road alone', () => {
    const ground = mesh('ground', 'ground', [100, 9.9, 100, 120, 9.9, 100, 120, 9.9, 120], [0, 1, 2]);
    const road = mesh('frame_road', 'road', [108, 10, 104, 112, 10, 104, 110, 10, 108], [0, 1, 2]);
    const res = yieldGround([ground], [ground], [road], [], 250);
    expect(res.vertices).toBe(0);
    expect(ground.pos[1]).toBe(9.9);
  });
});

describe('ground over another level is not a join (P2-192)', () => {
  it('leaves the ground over a tunnel of the other bake where it is', () => {
    const ground = mesh('frame_ground', 'ground', [100, 207, 100, 120, 207, 100, 120, 207, 120], [0, 1, 2]);
    const tunnelRoad = mesh('road', 'road', [108, 200.6, 104, 112, 200.6, 104, 110, 200.6, 108], [0, 1, 2]);
    const res = yieldGround([ground], [ground], [tunnelRoad], [], 250);
    expect(res.vertices).toBe(0);
    expect(res.left).toBe(0);
    expect(ground.pos[1]).toBe(207);
  });
});
