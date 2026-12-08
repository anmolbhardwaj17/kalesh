import { describe, expect, it } from 'vitest';
import { MARK_PAD_M, SIGHT_AIM, SIGHT_EYE_M, SIGHT_HALF_MAX_M, markCrownCap, markPads, markSightCap, placeMark, ringArea } from './framemarks.ts';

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
  it('carries a clear ring through the warp to metres from the foot (P2-1043)', () => {
    const m = placeMark(flat, { id: 'a', name: 'A', tier: 's', worship: false, real: [0.5, 0.25], heightM: 30, radiusM: 5, towers: [], model: 'a', replaces: null, clear: [[0.4, 0.35], [0.6, 0.35], [0.6, 0.15], [0.4, 0.15]] });
    // real (0.4, 0.35) -> game (1.4, -1.65) -> world (1500, 1700): 100 m west and 100 m north (-z) of the foot (1600, 1800)
    expect(m.clear).toEqual([[-100, -100], [100, -100], [100, 100], [-100, 100]]);
    expect(placeMark(flat, { id: 'b', name: 'B', tier: 's', worship: false, real: [0.5, 0.25], heightM: 30, radiusM: 5, towers: [], model: 'b', replaces: null }).clear).toBeNull();
  });
  it('pads: the clear ring as given, a single mark its disc grown by the pad, a tower group only its grown rings (P2-1043)', () => {
    const inside = (r: { x: number; z: number }[], x: number, z: number): boolean => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[i]!, b = r[j]!;
        if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    const single = markPads([{ pos: [1000, 5, 2000], radiusM: 7, towers: [], clear: [[-100, -100], [100, -100], [100, 100], [-100, 100]] }]);
    expect(single).toHaveLength(2);
    expect(inside(single[0]!, 1090, 2090)).toBe(true);
    expect(inside(single[0]!, 1110, 2000)).toBe(false);
    // the disc: radius plus the pad, not more (a polygon of 16 sides inside the circle)
    expect(inside(single[1]!, 1000 + 7 + MARK_PAD_M - 1, 2000)).toBe(true);
    expect(inside(single[1]!, 1000 + 7 + MARK_PAD_M + 1, 2000)).toBe(false);
    const group = markPads([{ pos: [0, 0, 0], radiusM: 500, clear: null, towers: [{ osm: 'way/1', name: 't', ring: [[300, 300], [320, 300], [320, 320], [300, 320]], heightM: 60, footY: 0 }] }]);
    expect(group).toHaveLength(1);
    expect(inside(group[0]!, 310, 310)).toBe(true);
    expect(inside(group[0]!, 310 - 10 - MARK_PAD_M / 2, 310)).toBe(true);
    expect(inside(group[0]!, 0, 0)).toBe(false);  // the group's middle is not cleared
  });
  it('a named road view cuts a sight corridor: nothing over the line from the eye to the mark, untouched elsewhere (P2-1044)', () => {
    // the mark's foot at world (1600, 10, 1800), 30 m high; the eye 400 m west on the same ground
    const m = placeMark(flat, { id: 'a', name: 'A', tier: 's', worship: false, real: [0.5, 0.25], heightM: 30, radiusM: 5, towers: [], model: 'a', replaces: null, sight: [{ view: 'road', eye: [1200, 1800] }] });
    expect(m.sight).toHaveLength(1);
    const l = m.sight[0]!;
    expect(l.id).toBe('a:road');
    expect(l.eye).toEqual([1200, 10 + SIGHT_EYE_M, 1800]);
    expect(l.aim).toEqual([1600, 10 + 30 * SIGHT_AIM, 1800]);
    const cap = markSightCap([m]);
    // half way the line stands at 11.5 + (19 - 11.5) / 2 = 15.25: a mass stands at most 6 m under it
    expect(cap(1400, 1800)).toBeCloseTo(15.25 - 6, 5);
    // near the eye the corridor is open to the ground (a roadside tree goes), off the wedge and past the mark: no cap
    expect(cap(1210, 1800)).toBeLessThan(10);
    expect(cap(1400, 1900)).toBe(Infinity);
    expect(cap(1700, 1800)).toBe(Infinity);
    expect(cap(1100, 1800)).toBe(Infinity);
    // a crown of a half width reaches into the wedge from beside it
    expect(cap(1400, 1800 + 15, 0)).toBe(Infinity);
    expect(cap(1400, 1800 + 15, 8)).toBeLessThan(Infinity);
  });
  it('a tower group aims one corridor per tower named, its half width capped; the crown caps masses near a tower (P2-1044)', () => {
    const ring: [number, number][] = [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]];
    const small: [number, number][] = [[0.5, 0], [0.52, 0], [0.52, 0.02], [0.5, 0.02]];
    const m = placeMark(flat, { id: 't', name: 'T', tier: 's', worship: false, real: [9, 9], heightM: 60, radiusM: null, model: 't', replaces: null,
      towers: [{ osm: 'way/1', name: 'big', ring, heightM: 60 }, { osm: 'way/2', name: 'small', ring: small, heightM: 40 }],
      sight: [{ view: 'nh', eye: [0, 0], to: ['way/2'] }, { view: 'all', eye: [0, 0] }], crown: { withinM: 100, maxM: 30 } });
    expect(m.sight.map((l) => l.id)).toEqual(['t:nh:way/2', 't:all:way/1', 't:all:way/2']);
    expect(m.sight[1]!.halfM).toBe(SIGHT_HALF_MAX_M);
    expect(m.sight[0]!.halfM).toBeCloseTo(Math.hypot(10, 10), 2);
    const crown = markCrownCap([m]);
    const [ax, , az] = m.sight[0]!.aim;
    expect(crown(ax + 99, az)).toBe(30);
    expect(crown(ax + 300, az + 300)).toBe(Infinity);
    expect(markCrownCap([{ crown: null }])(0, 0)).toBe(Infinity);
  });
});
