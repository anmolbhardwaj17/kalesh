import { describe, expect, it } from 'vitest';
import { JoinPoints, SHEET, TriIndex, bankSkirt, boundaryEdges, carveTarget, cutOut, insideDistance, joinLevel, levels, rasterOver, scanFill, sheetMesh, waterOverRoads } from './yamuna.ts';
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

  it('meets the pilot water at its level and blends to the free level by the ramp (P2-1038)', () => {
    expect(joinLevel(203, 0, 201.5)).toBeCloseTo(201.5, 6);
    expect(joinLevel(203, SHEET.joinRampM / 2, 201.5)).toBeCloseTo(202.25, 6);
    expect(joinLevel(203, SHEET.joinRampM, 201.5)).toBe(203);
    expect(joinLevel(203, Infinity, NaN)).toBe(203);
    const j = new JoinPoints(100);
    j.add(0, 0, 201.5);
    j.add(500, 0, 201.2);
    expect(j.nearest(30, 40, 300)).toEqual([50, 201.5]);
    expect(j.nearest(1000, 0, 300)[0]).toBe(Infinity);
  });

  it('carves the ground under the water, deeper in from the edge (P2-1038)', () => {
    expect(carveTarget(201.5, 0)).toBeCloseTo(201.5 - SHEET.carveEdgeM, 6);
    expect(carveTarget(201.5, 100)).toBeCloseTo(201.5 - SHEET.carveDeepM, 6);
    const r = { x0: 0, z0: 0, g: 5, nx: 9, nz: 9 };
    const m = new Uint8Array(81).fill(1);
    for (let i = 0; i < 9; i++) { m[i] = 0; m[72 + i] = 0; m[i * 9] = 0; m[i * 9 + 8] = 0; }
    const d = insideDistance(m, r);
    expect(d[0]).toBe(0);
    expect(d[9 + 1]).toBeCloseTo(2.5, 6);
    expect(d[4 * 9 + 4]).toBeGreaterThan(d[2 * 9 + 2] as number);
  });

  it('skirts the edge with a bank down to the floor, water where it stays level, none where skipped (P2-1038)', () => {
    // a 10 m square at y 201.5; ground 0.6 m lower east of x 10, level with the water elsewhere; the west side skipped
    const sheet = { pos: [0, 201.5, 0, 10, 201.5, 0, 10, 201.5, 10, 0, 201.5, 10], idx: [0, 2, 1, 0, 3, 2] };
    expect(boundaryEdges(sheet.idx).length).toBe(4);
    const floor = (x: number): number => (x > 10 ? 200.9 : 201.6);
    const s = bankSkirt(sheet, (mx) => mx < 1e-6, (x) => floor(x), () => false);
    // the corners' outer vertices are shared by the two edges at them: the north and south edges drop at their east end
    expect(s.edges).toEqual({ skipped: 1, water: 0, bank: 3 });
    for (let k = 0; k < s.outer.length; k += 4) expect((s.outer[k + 2] as number) - (s.outer[k + 3] as number)).toBeLessThanOrEqual(-SHEET.bankBelowM + 1e-9);
    // the bank's outer edge stands under the lower ground east, its inner edge on the water's own edge
    const B = s.bank.pos;
    const ys = [B[1], B[4], B[7], B[10]] as number[];
    expect(Math.max(...ys)).toBe(201.5);
    expect(Math.min(...ys)).toBeCloseTo(200.8, 6);
    // ground level with the water all round: the skirt continues the water, sharing the sheet's edge vertices
    const flat = { pos: [0, 201.5, 0, 10, 201.5, 0, 10, 201.5, 10, 0, 201.5, 10], idx: [0, 2, 1, 0, 3, 2] };
    const w = bankSkirt(flat, () => false, () => 201.6, () => false);
    expect(w.edges).toEqual({ skipped: 0, water: 4, bank: 0 });
    expect(flat.idx.length).toBe(6 + 4 * 2 * 3);
    expect(flat.pos.length / 3).toBe(8);
    // a road under the strip: a bank (earth under the road), never water over it
    const r = bankSkirt({ pos: [...flat.pos.slice(0, 12)], idx: [0, 2, 1, 0, 3, 2] }, () => false, () => 201.6, (x) => x > 10);
    expect(r.edges.water).toBe(1);
  });
});

