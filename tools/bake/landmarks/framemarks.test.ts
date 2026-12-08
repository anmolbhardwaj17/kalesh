import { describe, expect, it } from 'vitest';
import { placeMark, ringArea } from './framemarks.ts';

const flat = { r2g: (p: readonly [number, number]) => [p[0] + 1, p[1] - 2] as [number, number], ox: 100, oz: 50, groundAt: () => 10 };

describe('frame marks (P2-476)', () => {
  it('carries a mark through the warp to world metres, no mirror (east +x, north -z)', () => {
    const m = placeMark(flat, { id: 'a', name: 'A', tier: 'signature', worship: false, real: [0.5, 0.25], heightM: 30, radiusM: 5, towers: [], model: 'a', replaces: null });
    expect(m.gameKm).toEqual([1.5, -1.75]);
    expect(m.pos).toEqual([1600, 10, 1800]);
    expect(m.radiusM).toBe(5);
  });
  it('stands a mark on the lowest ground under its footprint', () => {
    const c = { ...flat, groundAt: (x: number) => (x > 1600 ? 12 : 9) };
    expect(placeMark(c, { id: 'a', name: 'A', tier: 's', worship: false, real: [0.5, 0.25], heightM: 30, radiusM: 5, towers: [], model: 'a', replaces: null }).pos[1]).toBe(9);
  });
  it('centres a group of towers on its rings and keeps their footprints true scale', () => {
    const ring: [number, number][] = [[0, 0], [0.02, 0], [0.02, 0.01], [0, 0.01]];
    const m = placeMark(flat, { id: 't', name: 'T', tier: 's', worship: false, real: [9, 9], heightM: 40, radiusM: null, towers: [{ osm: 'way/1', name: 'x', ring, heightM: 40 }], model: 't', replaces: null });
    expect(ringArea(m.towers[0]!.ring)).toBeCloseTo(200, 1);
    expect(m.realKm).toEqual([0.01, 0.005]);
  });
  it('throws for a mark outside the warp or with no ground', () => {
    expect(() => placeMark({ ...flat, r2g: () => null }, { id: 'a', name: 'A', tier: 's', worship: false, real: [0, 0], heightM: 1, radiusM: 1, towers: [], model: 'a', replaces: null })).toThrow(/outside/);
    expect(() => placeMark({ ...flat, groundAt: () => null }, { id: 'a', name: 'A', tier: 's', worship: false, real: [0, 0], heightM: 1, radiusM: 1, towers: [], model: 'a', replaces: null })).toThrow(/ground/);
  });
});
