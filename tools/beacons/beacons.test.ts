import { describe, expect, it } from 'vitest';
import { bodies, corners, fewLamps, hull, lamps, sites, SPACING_M, standouts, type P2 } from './beacons.ts';

/** A flat-shaded box (each face its own four vertices, as the baked shells are): w by d, h high, at x0, z0. */
function box(x0: number, z0: number, w: number, d: number, h: number, base = 0): { pos: number[]; idx: number[] } {
  const c = [[x0, z0], [x0 + w, z0], [x0 + w, z0 + d], [x0, z0 + d]] as P2[];
  const pos: number[] = [];
  const idx: number[] = [];
  const quad = (q: number[][]): void => {
    const n = pos.length / 3;
    for (const v of q) pos.push(...(v as [number, number, number]));
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (let i = 0; i < 4; i++) {
    const a = c[i] as P2;
    const b = c[(i + 1) % 4] as P2;
    quad([[a[0], base, a[1]], [b[0], base, b[1]], [b[0], base + h, b[1]], [a[0], base + h, a[1]]]);
  }
  quad(c.map((q) => [q[0], base + h, q[1]]));
  return { pos, idx };
}

describe('beacons (P2-442)', () => {
  it('joins a flat-shaded shell by position and keeps two shells apart', () => {
    const a = box(0, 0, 20, 20, 60);
    const b = box(100, 0, 10, 10, 12);
    const off = a.pos.length / 3;
    const got = bodies(new Float32Array([...a.pos, ...b.pos]), new Uint32Array([...a.idx, ...b.idx.map((i) => i + off)]));
    expect(got.length).toBe(2);
    const tall = got.find((g) => g.hi - g.lo > 45);
    expect(tall?.hi).toBeCloseTo(60);
    expect(hull(tall?.top ?? []).length).toBe(4);
  });
  it('puts a lamp on each corner, inset, and more along a long edge', () => {
    const sq = corners(hull([[0, 0], [30, 0], [30, 30], [0, 30], [15, 0.01]]));
    expect(sq.length).toBe(4);
    const l = lamps(sq, 60);
    expect(l.length).toBe(4);
    for (const p of l) {
      expect(p[1]).toBeCloseTo(60.25);
      expect(p[0]).toBeGreaterThan(0);
      expect(p[0]).toBeLessThan(30);
    }
    const long = lamps(corners(hull([[0, 0], [100, 0], [100, 20], [0, 20]])), 50);
    // two 100 m edges take two extra lamps each (spacing 45 m), the 20 m ends none
    expect(long.length).toBe(4 + 2 * (Math.ceil(100 / SPACING_M) - 1));
  });
  it('drops near-straight hull corners', () => {
    const ring: P2[] = [];
    for (let i = 0; i < 64; i++) ring.push([Math.cos((i / 64) * Math.PI * 2) * 20, Math.sin((i / 64) * Math.PI * 2) * 20]);
    const c = corners(hull(ring));
    expect(c.length).toBeLessThanOrEqual(8);
    expect(c.length).toBeGreaterThanOrEqual(3);
  });
  it('groups bodies within 60 m into one site with one phase', () => {
    const s = sites([
      { c: [0, 0], h: 50, lamps: [[0, 50, 0]] },
      { c: [40, 0], h: 70, lamps: [[40, 70, 0]] },
      { c: [500, 0], h: 48, lamps: [[500, 48, 0]] },
    ]);
    expect(s.length).toBe(2);
    const g = s.find((x) => x.lamps.length === 2);
    expect(g?.h).toBe(70);
    expect(g?.phase).toBeGreaterThanOrEqual(0);
    expect(g?.phase).toBeLessThan(1);
  });
  it('keeps only the tall body that stands out over its neighbours (owner 2026-11-28)', () => {
    const got = standouts([
      { c: [0, 0] as P2, h: 70 },
      { c: [200, 0] as P2, h: 66 },
      { c: [210, 0] as P2, h: 50 },
      { c: [3000, 0] as P2, h: 58 },
      { c: [3100, 0] as P2, h: 64 },
      { c: [3140, 0] as P2, h: 64.3 },
    ]);
    expect(got.map((g) => g.c[0])).toEqual([0, 3100, 3140]);
  });
  it('puts two lamps on the far corners of a wide roof and one over a small one', () => {
    expect(fewLamps(corners(hull([[0, 0], [40, 0], [40, 30], [0, 30]])), 80).length).toBe(2);
    const one = fewLamps(corners(hull([[0, 0], [10, 0], [10, 10], [0, 10]])), 80);
    expect(one.length).toBe(1);
    expect(one[0]).toEqual([5, 80.25, 5]);
  });
});
