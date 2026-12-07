import { describe, expect, it } from 'vitest';
import { Blocks, Ground, Grid, KIND_GREEN, KIND_ROAD, SHELL_SPEC, SKIRT_SINK_M, colourBucket, decodeKFL1, emptyMesh, encodeKFL1, farMesh, greedyRects, quad, skirtMesh, skirtSquares } from './farlod';

// a flat square at height y over [x0, x1] x [z0, z1], two triangles
function square(x0: number, z0: number, x1: number, z1: number, y: number): { pos: number[]; idx: number[] } {
  return { pos: [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], idx: [0, 2, 1, 0, 3, 2] };
}

describe('far ring bake', () => {
  it('greedy rectangles cover every cell once and merge runs of one key', () => {
    // 4 x 3 grid: a 2 x 2 block of key 1, the rest key 2, one empty cell
    const keys = [1, 1, 2, 2, 1, 1, 2, 2, 2, 2, 2, -1];
    const rects = greedyRects(4, 3, (k) => keys[k] as number);
    const covered = new Array(12).fill(0);
    for (const r of rects) for (let j = r.j; j < r.j + r.h; j++) for (let i = r.i; i < r.i + r.w; i++) {
      covered[j * 4 + i]++;
      expect(keys[j * 4 + i]).toBe(r.key);
    }
    expect(covered).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]);
    expect(rects.find((r) => r.key === 1)).toMatchObject({ i: 0, j: 0, w: 2, h: 2 });
    expect(rects.length).toBe(3);
  });

  it('quads wind clockwise round their normal (Godot front faces)', () => {
    const m = emptyMesh();
    quad(m, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [0, 1, 0], [10, 20, 30]);
    quad(m, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], [0, 0, -1], [10, 20, 30]);
    for (let t = 0; t < m.idx.length; t += 3) {
      const p = (k: number): number[] => m.pos.slice((m.idx[k] as number) * 3, (m.idx[k] as number) * 3 + 3);
      const [a, b, c] = [p(t), p(t + 1), p(t + 2)] as [number[], number[], number[]];
      const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
      const cr = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const n = m.nrm.slice((m.idx[t] as number) * 3, (m.idx[t] as number) * 3 + 3);
      // clockwise front: the right-handed cross product points away from the front
      expect(cr[0]! * n[0]! + cr[1]! * n[1]! + cr[2]! * n[2]!).toBeLessThan(0);
    }
  });

  it('the ground takes the lowest surface and the highest kind near it, and fills holes', () => {
    const g = new Ground(new Grid(0, 0, 5, 4, 4));
    const lawn = square(0, 0, 20, 20, 10);
    const road = square(0, 0, 10, 20, 10.2);
    const deck = square(10, 0, 20, 10, 18);
    g.addLow(lawn.pos, lawn.idx);
    g.addLow(road.pos, road.idx);
    g.addLow(deck.pos, deck.idx);
    g.addKind(lawn.pos, lawn.idx, KIND_GREEN);
    g.addKind(road.pos, road.idx, KIND_ROAD);
    g.addKind(deck.pos, deck.idx, KIND_ROAD);
    g.fill();
    // a flyover deck 8 m up does not lift the ground or paint it road
    expect(g.at(15, 5)).toBeCloseTo(10, 5);
    expect(g.kindAt(15, 5)).toBe(KIND_GREEN);
    expect(g.kindAt(5, 5)).toBe(KIND_ROAD);
    const holes = new Ground(new Grid(0, 0, 5, 4, 1));
    const half = square(0, 0, 10, 5, 7);
    holes.addLow(half.pos, half.idx);
    holes.fill();
    expect(holes.at(17.5, 2.5)).toBeCloseTo(7, 5);
    // (P2-1023) far past the last surface (beyond the averaging rings) the height is the nearest one, not the mean
    const far = new Ground(new Grid(0, 0, 5, 40, 1));
    const lowEnd = square(0, 0, 10, 5, 3);
    const highEnd = square(190, 0, 200, 5, 30);
    far.addLow(lowEnd.pos, lowEnd.idx);
    far.addLow(highEnd.pos, highEnd.idx);
    far.fill();
    expect(far.at(62.5, 2.5)).toBeCloseTo(3, 5);
    expect(far.at(137.5, 2.5)).toBeCloseTo(30, 5);
  });

  it('a building becomes one block with its roof height, wall colour and walls down into the ground', () => {
    const g = new Ground(new Grid(0, 0, 5, 20, 20));
    const ground = square(0, 0, 100, 100, 0);
    g.addLow(ground.pos, ground.idx);
    g.addKind(ground.pos, ground.idx, KIND_GREEN);
    g.fill();
    const b = new Blocks(new Grid(0, 0, SHELL_SPEC.blockM, 40, 40));
    const roof = square(20, 30, 40, 45, 12.2);
    const code = 0xc06040;
    b.add(roof.pos, roof.idx, () => code);
    const m = farMesh(b, g, SHELL_SPEC, [0, 0, 0], [0, 0, 100, 100]);
    const ys = [];
    for (let i = 1; i < m.pos.length; i += 3) ys.push(m.pos[i] as number);
    expect(Math.max(...ys)).toBe(12);
    expect(Math.min(...ys)).toBeCloseTo(-SHELL_SPEC.sinkM, 5);
    // the block's footprint: x 20 to 40, z 30 to 45 exactly (2.5 m cells)
    const xs = [], zs = [];
    for (let i = 0; i < m.pos.length; i += 3) if ((m.pos[i + 1] as number) > 1) { xs.push(m.pos[i] as number); zs.push(m.pos[i + 2] as number); }
    expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([20, 40, 30, 45]);
    // one top quad and four walls: 5 quads over the ground
    const wallQuads = (m.idx.length / 6) - (m.nrm.filter((v, i) => i % 3 === 1 && v === 1).length / 4);
    expect(wallQuads).toBe(4);
    expect(colourBucket(code)).toBe((0xc << 8) | (0x6 << 4) | 0x4);
  });

  it('a KFL1 file reads back what was written', () => {
    const m = emptyMesh();
    quad(m, [[0, 1, 0], [2, 1, 0], [2, 1, 3], [0, 1, 3]], [0, 1, 0], [200, 100, 50]);
    const bytes = encodeKFL1(m, [250, 210, -500]);
    expect(bytes.length).toBe(28 + 4 * 28 + 2 * 12);
    const back = decodeKFL1(bytes);
    expect(back.origin).toEqual([250, 210, -500]);
    expect(back.mesh).toEqual(m);
  });

  it('the skirt rings the map out to its reach, never on a map square, and stands under the edge (P2-554)', () => {
    const map = new Set(['0_0', '1_0']);
    const { cells, boundary } = skirtSquares(map, 250, 500, 1000);
    expect(boundary.length).toBe(2);
    const all = [...cells.values()].flat();
    for (const [x, z] of all) {
      expect(map.has(`${x}_${z}`)).toBe(false);
      // within two squares of the map (500 m of gap)
      expect(x >= -3 && x <= 4 && z >= -3 && z <= 3).toBe(true);
    }
    // the eight touching neighbours of the two squares are there
    for (const k of ['-1_0', '2_0', '0_-1', '1_1', '-1_-1', '2_1']) expect(all.some(([x, z]) => `${x}_${z}` === k)).toBe(true);
    const sq: [number, number][] = [[2, 0]];
    const m = skirtMesh(sq, 250, () => true, (x) => ({ h: 200, d: Math.max(0, x - 500) }), [500, 190, 0]);
    // 5 x 5 quads of 50 m, every corner at or under 200 - sink, falling away from the edge
    expect(m.idx.length / 3).toBe(50);
    for (let i = 1; i < m.pos.length; i += 3) expect((m.pos[i] as number) + 190).toBeLessThanOrEqual(200 - SKIRT_SINK_M + 1e-6);
  });
});
