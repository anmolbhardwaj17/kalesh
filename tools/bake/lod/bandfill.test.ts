// P2-1033: the band's villages and tree rows (bandfill.ts) and the edge feather of its ground (band.ts bandMesh). Pure:
// a made-up band of four 1 km cells, no files read.
import { describe, expect, it } from 'vitest';
import { CELL_M, bandMesh } from './band';
import type { BandCells } from './band';
import { CLASS_BUILT, CLASS_GREEN } from './ring';
import { applyVillages, h01, houseMesh, placeVillages, rowMesh, treeRows, villageHouses, ROW_EDGE_M, VILLAGE_EDGE_M } from './bandfill';
import { emptyMesh } from './farlod';

const CELL = 1000;
const greenBand = (): BandCells => {
  const per = CELL / CELL_M;
  // two by two 1 km cells: one estate square (1.6 km) of green
  return { cells: new Map(['0_0', '1_0', '0_1', '1_1'].map((k) => [k, new Uint8Array(per * per).fill(CLASS_GREEN)])), per };
};
// the map's edge runs along x = -2000 (every point of the cell is 2 km or more past it)
const far = (x: number): number => x + 2000;

describe('band fill', () => {
  it('h01 is the same number for the same cell and spreads over [0, 1)', () => {
    expect(h01(3, 4, 5)).toBe(h01(3, 4, 5));
    const xs = Array.from({ length: 2000 }, (_, i) => h01(i, i * 7, 1));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(xs.reduce((a, b) => a + b, 0) / xs.length).toBeGreaterThan(0.45);
  });

  it('a village stands on green ground past VILLAGE_EDGE_M, turns its cells built and gets houses in them', () => {
    const bc = greenBand();
    const vs = placeVillages(bc, CELL, far, 1033, 1, 0.5);
    expect(vs.length).toBeGreaterThan(0);
    const cs = applyVillages(bc, CELL, vs);
    const built = [...bc.cells.values()].reduce((a, g) => a + g.filter((c) => c === CLASS_BUILT).length, 0);
    expect(built).toBe(cs.flat().length);
    const hs = villageHouses(vs[0]!, cs[0]!);
    expect(hs.length).toBeGreaterThan(5);
    for (const h of hs) {
      expect(h.h).toBeGreaterThanOrEqual(4);
      expect(h.h).toBeLessThanOrEqual(10.3);
    }
    // never within the edge's reach
    expect(placeVillages(greenBand(), CELL, () => VILLAGE_EDGE_M - 1, 1033, 1, 0.5)).toHaveLength(0);
  });

  it('tree rows stand on green lines, never near the edge or on a road', () => {
    const rows = treeRows(greenBand(), CELL, far, () => false);
    expect(rows.length).toBeGreaterThan(50);
    expect(treeRows(greenBand(), CELL, () => ROW_EDGE_M - 1, () => false)).toHaveLength(0);
    expect(treeRows(greenBand(), CELL, far, () => true)).toHaveLength(0);
  });

  it('house and row meshes face out (normals away from the middle) and sit 0.5 m into the ground', () => {
    const m = emptyMesh();
    const tris = houseMesh(m, { x: 100, z: 100, w: 10, d: 10, h: 7, yaw: 0.2, rgb: [150, 140, 130] }, () => 50, [0, 0, 0]);
    expect(tris).toBe(10);
    for (let i = 0; i < m.pos.length / 3; i++) {
      const out = [m.pos[i * 3]! - 100, 0, m.pos[i * 3 + 2]! - 100];
      const n = [m.nrm[i * 3]!, m.nrm[i * 3 + 1]!, m.nrm[i * 3 + 2]!];
      if (n[1]! > 0.9) continue;
      expect(out[0]! * n[0]! + out[2]! * n[2]!).toBeGreaterThan(0);
    }
    expect(Math.min(...m.pos.filter((_, i) => i % 3 === 1))).toBeCloseTo(49.5, 5);
    const r = emptyMesh();
    expect(rowMesh(r, { a: [0, 0], b: [10, 0], w: 8, h: 10, rgb: [60, 70, 40] }, () => 0, [0, 0, 0])).toBe(10);
    expect(Math.max(...r.pos.filter((_, i) => i % 3 === 1))).toBeCloseTo(9.5, 5);
    // alpha 255 on every corner: the band shader never feathers or windows them
    expect(r.col.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  });

  it('the ground feather rides in the colour alpha: 0 at the map edge, 255 past FEATHER_M', () => {
    const bc = greenBand();
    const m = bandMesh('0_0', bc.cells.get('0_0') as Uint8Array, bc.per, CELL, () => true, () => 0, [0, 0, 0], (x) => x / 500);
    const alphas = new Map<number, number>();
    for (let i = 0; i < m.pos.length / 3; i++) alphas.set(m.pos[i * 3]!, m.col[i * 4 + 3]!);
    expect(alphas.get(0)).toBe(0);
    expect(alphas.get(250)).toBe(128);
    expect(alphas.get(1000)).toBe(255);
  });
});
