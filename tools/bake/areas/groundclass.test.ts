// The ground class grid (P2-471): the class of a zone by its set and its own id, and the belt dither. The check on the
// written grid reads files, so it lives in groundclass.test.mjs (bake purity, P2-641).
import { describe, expect, it } from 'vitest';
import { GC, cellHash, classOfZone, pickClass } from './groundclass.ts';

describe('ground class', () => {
  it('a zone takes its own class over its set, and an unlisted set is built ground', () => {
    expect(classOfZone({ id: 'RL/R-01', set: 'ridge_forest' })).toBe(GC.ridge);
    expect(classOfZone({ id: 'X/Y', set: 'ruins_park' })).toBe(GC.lawn);
    expect(classOfZone({ id: 'X/Y', set: 'riverside' })).toBe(GC.sand);
    expect(classOfZone({ id: 'AR/AR-H1', set: 'open_ground' })).toBe(GC.dry_grass);
    expect(classOfZone({ id: 'AR/Z-AIR', set: 'open_ground' })).toBe(GC.airside);
    expect(classOfZone({ id: 'AR/AR-S1', set: 'open_ground' })).toBe(GC.apron);
    expect(classOfZone({ id: 'X/Y', set: 'old_city_bazaar' })).toBe(GC.built);
    expect(classOfZone(null)).toBe(GC.built);
  });

  it('a belt dithers its classes by their weights', () => {
    const w = [0.3, 0.7, 0, 0, 0, 0, 0];
    let lawn = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (pickClass(w, cellHash(i, 7)) === GC.lawn) lawn++;
    expect(lawn / n).toBeGreaterThan(0.66);
    expect(lawn / n).toBeLessThan(0.74);
    expect(pickClass([0, 0, 1, 0, 0, 0, 0], 0.99)).toBe(GC.ridge);
  });

});
