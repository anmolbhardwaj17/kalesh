import { describe, expect, it } from 'vitest';
import { decodeKFL1, emptyMesh, encodeKFL1, quad } from './farlod';
import { KIND_RGB, KIND_ROAD } from './farlod';
import { ROAD_LIFT_M, ROAD_RGB, ROAD_STEP_M, SurfaceIndex, addRoads, densify, roadPieces, roadWidth } from './bandroads';
import type { BandRoad } from './bandroads';

type P2 = [number, number];

describe('the band roads painted on its ground (P2-1028)', () => {
  it('paints in the far tiles\' road tone, never the bare ground key', () => {
    expect(ROAD_RGB).toEqual(KIND_RGB[KIND_ROAD]);
    expect(ROAD_RGB).not.toEqual([152, 140, 112]);
  });

  it('widths come from the lanes or the class, a runway 45 m', () => {
    expect(roadWidth('motorway', null, true)).toBe(10.5);
    expect(roadWidth('trunk', null, false)).toBe(14);
    expect(roadWidth('secondary', null, false)).toBe(7);
    expect(roadWidth('primary_link', null, true)).toBe(6);
    expect(roadWidth('primary', 4, false)).toBe(14);
    expect(roadWidth('runway', null, false)).toBe(45);
  });

  it('cuts a line into pieces of at most the step, ends kept', () => {
    const p = densify([[0, 0], [100, 0], [100, 60]]);
    expect(p[0]).toEqual([0, 0]);
    expect(p[p.length - 1]).toEqual([100, 60]);
    for (let i = 0; i + 1 < p.length; i++) expect(Math.hypot((p[i + 1] as P2)[0] - (p[i] as P2)[0], (p[i + 1] as P2)[1] - (p[i] as P2)[1])).toBeLessThanOrEqual(ROAD_STEP_M + 1e-9);
  });

  it('keeps a piece by its middle and files it in the cell of its middle, mitred at a bend', () => {
    const road: BandRoad = { line: [[900, 500], [1100, 500], [1100, 700]], width: 10, cls: 'primary', bridge: false };
    // the band keeps x >= 950 only
    const pieces = roadPieces([road], (_r, x) => x >= 950, 1000);
    const all = [...pieces.values()].flat();
    expect(all.every((q) => (q.a[0] + q.b[0]) / 2 >= 950)).toBe(true);
    expect([...pieces.keys()].sort()).toEqual(['0_0', '1_0']);
    // each side offset is at least half the width; at the bend (1100, 500) the mitre reaches sqrt(2) half widths
    const bend = all.find((q) => q.b[0] === 1100 && q.b[1] === 500);
    expect(bend).toBeDefined();
    expect(Math.hypot(bend!.sb[0], bend!.sb[1])).toBeCloseTo(5 * Math.SQRT2, 6);
    for (const q of all) expect(Math.hypot(q.sa[0], q.sa[1])).toBeGreaterThanOrEqual(5 - 1e-9);
  });

  it('lifts the ribbon over the drawn surface, not the height rule, one mesh (no new draw)', () => {
    // a ground of two triangles sloping 1 m per 10 m in x, at origin (0, 100, 0)
    const g = emptyMesh();
    quad(g, [[0, 0, 0], [100, 10, 0], [100, 10, 100], [0, 0, 100]], [0, 1, 0], [100, 100, 100]);
    const surf = new SurfaceIndex();
    surf.add(g, [0, 100, 0]);
    expect(surf.y(50, 50)).toBeCloseTo(105, 6);
    expect(surf.y(150, 50)).toBeNull();
    const road: BandRoad = { line: [[10, 50], [90, 50]], width: 8, cls: 'secondary', bridge: false };
    const ps = roadPieces([road], () => true, 1000).get('0_0') ?? [];
    const tris = addRoads(g, ps, (x, z) => surf.y(x, z), () => -999, [0, 100, 0]);
    expect(tris).toBe(ps.length * 2);
    const back = decodeKFL1(encodeKFL1(g, [0, 100, 0])).mesh;
    for (let v = 4; v < back.pos.length / 3; v++) {
      const x = back.pos[v * 3] as number, y = (back.pos[v * 3 + 1] as number) + 100, z = back.pos[v * 3 + 2] as number;
      expect(y - (surf.y(x, z) as number)).toBeCloseTo(ROAD_LIFT_M, 4);
      expect([back.col[v * 4], back.col[v * 4 + 1], back.col[v * 4 + 2]]).toEqual(ROAD_RGB);
    }
    // the ribbons face up (Godot's clockwise front): the normal of every added triangle points +Y
    for (let t = 6; t < back.idx.length; t += 3) {
      const [a, b, c] = [back.idx[t], back.idx[t + 1], back.idx[t + 2]].map((i) => [back.pos[(i as number) * 3], back.pos[(i as number) * 3 + 1], back.pos[(i as number) * 3 + 2]] as number[]) as [number[], number[], number[]];
      const ux = (b[0] as number) - (a[0] as number), uz = (b[2] as number) - (a[2] as number), vx = (c[0] as number) - (a[0] as number), vz = (c[2] as number) - (a[2] as number);
      // Godot draws clockwise as front: cross(b - a, c - a).y < 0 for an up facing triangle
      expect(uz * vx - ux * vz).toBeLessThan(0);
    }
  });
});
