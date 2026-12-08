import { describe, expect, it } from 'vitest';
import { TriIndex, cutOut, levels, rasterOver, scanFill, sheetMesh, waterOverRoads } from './yamuna.ts';
import type { Tri3 } from './yamuna.ts';

const rect = (x0: number, z0: number, x1: number, z1: number) => [[{ x: x0, y: z0 }, { x: x1, y: z0 }, { x: x1, y: z1 }, { x: x0, y: z1 }]];

describe('the Yamuna sheet (P2-555)', () => {
  it('fills a channel at cell centres, holes left out', () => {
    const r = { x0: 0, z0: 0, g: 10, nx: 10, nz: 10 };
    const m = scanFill([...rect(0, 0, 100, 100), ...rect(40, 40, 60, 60).map((p) => [...p].reverse())], r);
    expect(m.reduce((s, v) => s + v, 0)).toBe(100 - 4);
    expect(m[4 * 10 + 4]).toBe(0);
  });

  it('stands every cell over the highest ground near it, lifted', () => {
    const r = { x0: 0, z0: 0, g: 50, nx: 5, nz: 1 };
    const high = new Float32Array([200, -Infinity, 203, 201, -Infinity]);
    const L = levels(high, r, 1, 0.3);
    expect(Array.from(L).map((v) => Math.round(v * 10) / 10)).toEqual([200.3, 203.3, 203.3, 203.3, 201.3]);
  });

  it('cuts a sheet to its cells, faces up, every vertex at or over its cell, no water over a low road', () => {
    const region = rect(0, 0, 200, 60);
    const r = rasterOver([0, 0, 200, 60], 50);
    const level = new Float32Array(r.nx * r.nz).fill(NaN);
    for (let j = 0; j < r.nz; j++) for (let i = 0; i < r.nx; i++) level[j * r.nx + i] = 200 + i;
    // a road across the channel at the water, and a deck high over it
    const low: Tri3 = [90, 200, -5, 100, 200, -5, 95, 200, 70];
    const deck: Tri3 = [140, 215, -5, 150, 215, -5, 145, 215, 70];
    const cut = cutOut(region, [[{ x: 90, y: -5 }, { x: 100, y: -5 }, { x: 95, y: 70 }]], 0.75);
    const s = sheetMesh(cut, r, level);
    expect(s.idx.length).toBeGreaterThan(0);
    expect(s.areaM2).toBeGreaterThan(200 * 60 - 1000);
    for (let k = 0; k < s.idx.length; k += 3) {
      const [a, b, c] = [s.idx[k], s.idx[k + 1], s.idx[k + 2]].map((v) => (v as number) * 3) as [number, number, number];
      const P = s.pos;
      const cy = ((P[b + 2] as number) - (P[a + 2] as number)) * ((P[c] as number) - (P[a] as number)) - ((P[b] as number) - (P[a] as number)) * ((P[c + 2] as number) - (P[a + 2] as number));
      expect(cy).toBeLessThan(0);
      const cx = ((P[a] as number) + (P[b] as number) + (P[c] as number)) / 3;
      const own = level[Math.floor((cx - r.x0) / r.g)] as number;
      for (const v of [a, b, c]) expect(P[v + 1] as number).toBeGreaterThanOrEqual(own - 1e-6);
    }
    const roads = new TriIndex(25);
    roads.add(low);
    roads.add(deck);
    expect(waterOverRoads(s, roads, 1).faces).toBe(0);
    const uncut = sheetMesh(region, r, level);
    expect(waterOverRoads(uncut, roads, 1).faces).toBeGreaterThan(0);
  });
});
