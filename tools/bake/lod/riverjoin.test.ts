import { describe, expect, it } from 'vitest';
import { continueRiver } from './band';
import type { BandCells } from './band';
import { CLASS_GREEN, CLASS_NONE, CLASS_WATER } from './ring';
import { SheetHeight, WetMask, carveMap, carveVerts, cm, groundOverWater, sinkUnderSheet, triHeight } from './riverjoin';

// a toy sheet: one 20 m square of water at y 10, from x 0 to 20, z 0 to 20 (two triangles), wet cells of 5 m
const sheet = { origin: [0, 10, 0], pos: [0, 0, 0, 20, 0, 0, 20, 0, 20, 0, 0, 20], idx: [0, 1, 2, 0, 2, 3] };
const wetFile = { x0: 0, z0: 0, g: 5, nx: 4, nz: 4, runs: [0, 0, 3, 1, 0, 3, 2, 0, 3, 3, 0, 3] };

describe('river sheet in the far meshes (P2-1040)', () => {
  it('reads the wet runs with the last cell included, as river_sheet.gd', () => {
    const w = new WetMask({ x0: 0, z0: 0, g: 5, nx: 4, nz: 2, runs: [0, 1, 2] });
    expect(w.at(4.9, 1)).toBe(false);
    expect(w.at(5, 1)).toBe(true);
    expect(w.at(14.9, 4.9)).toBe(true);
    expect(w.at(15, 1)).toBe(false);
    expect(w.at(6, 6)).toBe(false);
    expect(w.cells()).toEqual([[7.5, 2.5], [12.5, 2.5]]);
  });

  it('answers the water height on the sheet and NaN off it', () => {
    const h = new SheetHeight(sheet);
    expect(h.at(5, 5)).toBeCloseTo(10);
    expect(h.at(20, 20)).toBeCloseTo(10);
    expect(Number.isNaN(h.at(25, 5))).toBe(true);
    expect(triHeight([0, 0, 0, 10, 10, 0, 0, 0, 10], 0, 3, 6, 5, 0)).toBeCloseTo(5);
  });

  it('keys the carve by tile-local cm as the game does (floor of v * 100 + 0.5) and lowers only those vertices', () => {
    expect(cm(1.005)).toBe(Math.round(1.005 * 100));
    expect(cm(-0.125)).toBe(Math.round(-0.125 * 100));
    const pos = new Float32Array([1.25, 3.5, 2.75, 4, 3.5, 4]);
    const c = carveMap([cm(pos[0] as number), cm(pos[1] as number), cm(pos[2] as number), 120]);
    expect(carveVerts(pos, c)).toBe(1);
    expect(pos[1]).toBeCloseTo(1.2);
    expect(pos[4]).toBeCloseTo(3.5);
  });

  it('sinks every wet cell and the ring round it under the water, and the check finds none over it', () => {
    const grid = { x0: -10, z0: -10, g: 5, nx: 8, nz: 8 };
    const low = new Float32Array(64).fill(11); // the frame ground 1 m over the lowered water
    const kind = new Uint8Array(64).fill(1);
    const r = sinkUnderSheet(grid, low, kind, new WetMask(wetFile), new SheetHeight(sheet), 4, 0.3);
    expect(r.cells).toBe(16);
    expect(r.lowered).toBe(16);
    expect(r.ringLowered).toBe(20); // the 6 x 6 block less the 4 x 4 wet cells
    expect(low[3 * 8 + 3]).toBeCloseTo(9.7);
    expect(kind[3 * 8 + 3]).toBe(4);
    expect(kind[1 * 8 + 1]).toBe(1);
    expect(low[1 * 8 + 1]).toBeCloseTo(9.7);
    expect(low[0]).toBe(11);
    // a far ground quad over the sheet: at 9.7 none over; at 10.5 every point over
    const quad = (y: number): { pos: number[]; idx: number[]; col: number[] } => ({ pos: [0, y, 0, 20, y, 0, 20, y, 20, 0, y, 20], idx: [0, 1, 2, 0, 2, 3], col: [152, 140, 112, 255, 152, 140, 112, 255, 152, 140, 112, 255, 152, 140, 112, 255] });
    const pts: [number, number, number][] = new WetMask(wetFile).cells().map(([x, z]) => [x, z, 10]);
    expect(groundOverWater(quad(9.7), [0, 0, 0], pts, [[152, 140, 112]])).toEqual({ samples: 16, over: 0, worstM: 0 });
    expect(groundOverWater(quad(10.5), [0, 0, 0], pts, [[152, 140, 112]]).over).toBe(16);
    expect(groundOverWater(quad(10.5), [0, 0, 0], pts, [[1, 2, 3]]).samples).toBe(0);
  });

  it('carries the map water across the edge into the band until the band water', () => {
    // the map: the 250 m square 0_0; the band: the 1 km cell 0_0 at 50 m, all green, east of the map's edge (x 250)
    const per = 20;
    const g = new Uint8Array(per * per);
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) g[j * per + i] = i < 5 && j < 5 ? CLASS_NONE : CLASS_GREEN;
    g[2 * per + 7] = CLASS_WATER; // the band's river two cells out at z 100 to 150
    const bc: BandCells = { cells: new Map([['0_0', g]]), per };
    const segs: [number, number, number, number][] = [[250, 125, 1, 0]];
    const n = continueRiver(bc, 1000, segs, 250, (x, z) => x < 250 && z >= 100 && z < 150);
    expect(g[2 * per + 5]).toBe(CLASS_WATER);
    expect(g[2 * per + 6]).toBe(CLASS_WATER);
    expect(g[2 * per + 8]).toBe(CLASS_GREEN);
    expect(g[1 * per + 5]).toBe(CLASS_GREEN);
    expect(n).toBe(2);
  });
});
