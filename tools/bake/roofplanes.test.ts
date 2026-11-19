// P2-076: no coplanar faces from the bake (roofs of overlapping footprints, fort wall runs, bow-tie ground skirts).
import { describe, expect, it } from 'vitest';
import { RoofPlanes, ROOF_SAME_M, ROOF_STEP_M } from './roofplanes.ts';
import { Tris, joinRuns } from './landmarks/massing.ts';
import { straighten } from './areas/shellgen.ts';
import type { P2 } from './geom.ts';
// @ts-expect-error plain JavaScript module of the shimmer check
import { addMesh, findCoplanar, soup } from '../shimmer/coplanar.mjs';

const sq = (x: number, z: number, s: number): P2[] => [{ x, z }, { x: x + s, z }, { x: x + s, z: z + s }, { x, z: z + s }];
const pairsOf = (t: Tris): number => {
  const s = soup();
  addMesh(s, t.pos, null, 0);
  return (findCoplanar(s, { backToBack: false }) as unknown[]).length;
};

describe('RoofPlanes (P2-076)', () => {
  it('lifts a roof level with an overlapping one, and only that one', () => {
    const r = new RoofPlanes();
    expect(r.place(sq(0, 0, 10), 20)).toBe(20);
    // overlaps the first by 1 m at the same height: lifted one step
    expect(r.place(sq(9, 0, 10), 20.01)).toBeCloseTo(20 + ROOF_STEP_M, 6);
    // overlaps both: clear of the first and of the lifted second
    const third = r.place(sq(5, 5, 10), 20);
    expect(Math.abs(third - 20)).toBeGreaterThanOrEqual(ROOF_SAME_M);
    expect(Math.abs(third - (20 + ROOF_STEP_M))).toBeGreaterThanOrEqual(ROOF_SAME_M);
    expect(r.lifted).toBe(2);
  });
  it('leaves neighbours that only share a wall line, and roofs of other heights', () => {
    const r = new RoofPlanes();
    r.place(sq(0, 0, 10), 20);
    expect(r.place(sq(10, 0, 10), 20)).toBe(20);
    expect(r.place(sq(5, 5, 10), 23)).toBe(23);
    expect(r.place([{ x: 0, z: 0 }, { x: 1, z: 1 }], 20)).toBe(20);
    expect(r.lifted).toBe(0);
  });
});

describe('Tris.strip: a fort wall as one mitred strip (P2-076)', () => {
  const run = (pts: [number, number][]): { x: number; z: number; base: number; top: number }[] => pts.map(([x, z]) => ({ x, z, base: -0.3, top: 10 }));
  it('a straight run of many pieces and a corner have no faces in one plane over each other', () => {
    const t = new Tris();
    t.strip(run([[0, 0], [20, 0], [40, 0], [60, 0], [60, 20], [60, 40]]), 3, false);
    expect(t.count).toBeGreaterThan(0);
    expect(pairsOf(t)).toBe(0);
  });
  it('a closed ring joins its last point to its first with no overlap', () => {
    const t = new Tris();
    t.strip(run([[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]]), 3, true);
    expect(pairsOf(t)).toBe(0);
    // four pieces of six triangles each (two sides and the top, two each), no end caps
    expect(t.count).toBe(24);
  });
  it('a run of one point builds nothing; points closer than 5 cm count once', () => {
    const t = new Tris();
    t.strip(run([[0, 0]]), 3, false);
    t.strip(run([[0, 0], [0.01, 0]]), 3, false);
    expect(t.count).toBe(0);
  });
});

describe('joinRuns and straighten (P2-076)', () => {
  const wp = (x: number, z: number): { x: number; z: number; base: number; top: number } => ({ x, z, base: 0, top: 8 });
  it('two wall lines that share a corner become one run, mitred once', () => {
    const runs = joinRuns([[wp(0, 0), wp(20, 0)], [wp(20, 20), wp(20, 0)]]);
    expect(runs.length).toBe(1);
    expect(runs[0]!.map((p) => [p.x, p.z])).toEqual([[0, 0], [20, 0], [20, 20]]);
    const t = new Tris();
    t.strip(runs[0]!, 3, false);
    expect(pairsOf(t)).toBe(0);
    // built apart, the two square ends overlap at the corner with their tops in one plane
    const apart = new Tris();
    apart.strip([wp(0, 0), wp(20, 0)], 3, false);
    apart.strip([wp(20, 0), wp(20, 20)], 3, false);
    expect(pairsOf(apart)).toBeGreaterThan(0);
  });
  it('a chain that comes back to its start is a loop; runs that do not meet stay apart', () => {
    const loop = joinRuns([[wp(0, 0), wp(10, 0)], [wp(10, 0), wp(10, 10)], [wp(10, 10), wp(0, 10), wp(0, 0)]]);
    expect(loop.length).toBe(1);
    expect(loop[0]!.length).toBe(5);
    expect(joinRuns([[wp(0, 0), wp(10, 0)], [wp(10.2, 0), wp(20, 0)]]).length).toBe(2);
  });
  it('straighten drops a corner 5 mm off a straight wall, keeps real corners and a spike tip', () => {
    const r = straighten([{ x: 0, z: 0 }, { x: 5, z: 0.005 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }], 0.01);
    expect(r.length).toBe(4);
    expect(straighten([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }], 0.01).length).toBe(4);
    // the tip of a spike back along the line is no corner on the line: kept for the outline checks
    expect(straighten([{ x: 0, z: 0 }, { x: 15, z: 0 }, { x: 12, z: 0.001 }, { x: 12, z: 10 }, { x: 0, z: 10 }], 0.01).some((p) => p.x === 15)).toBe(true);
  });
});

describe('RoofPlanes on slivers (P2-076)', () => {
  it('two neighbours drawn 0.7 mm over each other along a 10 m wall share no roof plane', () => {
    const r = new RoofPlanes();
    r.place([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 6 }, { x: 0, z: 6 }], 30);
    expect(r.place([{ x: 0, z: 5.9993 }, { x: 10, z: 5.9993 }, { x: 10, z: 12 }, { x: 0, z: 12 }], 30.001)).toBeCloseTo(30 + ROOF_STEP_M, 6);
  });
});

describe('RoofPlanes.lift for a setback (P2-076)', () => {
  it('a neighbour level with a setback terrace is lifted, and a setback level with a roof lifts both its tops', () => {
    const r = new RoofPlanes();
    // a setback: terrace at 20, roof at 23
    expect(r.lift([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }], [23, 20])).toBe(0);
    expect(r.place([{ x: 9.99, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 10 }, { x: 9.99, z: 10 }], 20)).toBeCloseTo(20 + ROOF_STEP_M, 6);
    // a second setback whose terrace meets the first roof: both tops go up together
    const d = r.lift([{ x: 5, z: 9.99 }, { x: 15, z: 9.99 }, { x: 15, z: 20 }, { x: 5, z: 20 }], [26, 23]);
    expect(d).toBeCloseTo(ROOF_STEP_M, 6);
  });
});
