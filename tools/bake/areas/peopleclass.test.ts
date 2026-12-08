// The people area class grid (P2-960): each cell the archetype of its middle's home zone, none where no zone is.
import { describe, expect, it } from 'vitest';
import { NONE, buildClassGrid, classAt } from './peopleclass.ts';

describe('people area class grid', () => {
  // west of x = 0 a bazaar, east of it offices, nothing south of z = 100
  const field = { zoneAt: (x: number, z: number) => (z > 100 ? null : { archetype: x < 0 ? 'old_city_bazaar' : 'commercial_midrise' }) };

  it('holds the home zone archetype of every cell, sorted class names, 255 for no zone', () => {
    const g = buildClassGrid(field, { x0: -100, x1: 100, z0: 0, z1: 200 }, 50);
    expect(g.w).toBe(4);
    expect(g.h).toBe(4);
    expect(g.classes).toEqual(['commercial_midrise', 'old_city_bazaar']);
    expect(classAt(g, -60, 10)).toBe('old_city_bazaar');
    expect(classAt(g, 60, 10)).toBe('commercial_midrise');
    expect(classAt(g, 60, 160)).toBeNull();
    expect(g.bytes[3 * 4]).toBe(NONE);
    expect(classAt(g, 500, 10)).toBeNull();
  });

  it('snaps its origin to the cell lattice', () => {
    const g = buildClassGrid(field, { x0: -77, x1: 33, z0: 12, z1: 60 }, 50);
    expect(g.x0).toBe(-100);
    expect(g.z0).toBe(0);
  });
});
