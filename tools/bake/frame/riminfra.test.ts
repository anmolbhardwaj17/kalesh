import { describe, expect, it } from 'vitest';
import { offPilot, recordPoints, rimInfra } from './riminfra.ts';
import type { At } from './riminfra.ts';

// the pilot ground: everything west of x = 0
const at: At = (x) => (x < 0 ? 'in' : x === 0 ? 'on' : 'out');

describe('rim infra records (P2-468)', () => {
  it('reads the plan points of every record layout', () => {
    expect(recordPoints('piers', { x: 3, z: 4 })).toEqual([[3, 4]]);
    expect(recordPoints('edges', { p: [1, 9, 2, 0, 0, 0, 0, 5, 9, 6, 0, 0, 0, 0] })).toEqual([[1, 2], [5, 6]]);
    expect(recordPoints('tracks', { p: [1, 9, 2, 0, 0, 3, 9, 4, 0, 0] })).toEqual([[1, 2], [3, 4]]);
    expect(recordPoints('fobs', { p: [1, 2, 3, 4] })).toEqual([[1, 2], [3, 4]]);
    expect(recordPoints('theads', { a: [1, 2], b: [3, 4] })).toEqual([[1, 2], [3, 4]]);
    expect(recordPoints('tdrains', { a: [1, 9, 2], b: [3, 9, 4] })).toEqual([[1, 2], [3, 4]]);
    expect(recordPoints('beams', { r: [1, 2, 3, 4] })).toEqual([[1, 2], [3, 4]]);
  });

  it('keeps a record when half its points or more are off the pilot ground', () => {
    expect(offPilot('soffits', { p: [1, 0, 0, 2, 0, 0] }, at)).toBe(true);
    expect(offPilot('soffits', { p: [-1, 0, 0, 2, 0, 0] }, at)).toBe(true);
    expect(offPilot('soffits', { p: [-1, 0, 0, -2, 0, 0, 3, 0, 0] }, at)).toBe(false);
    expect(offPilot('piers', { x: 0, z: 5 }, at)).toBe(false);
  });

  it('a rim tile keeps every pilot record and adds the frame records off the pilot ground', () => {
    const pilot = { piers: [{ x: -5, z: 0 }] };
    const frame = { piers: [{ x: -5, z: 0 }, { x: 7, z: 0 }], masts: [{ x: -3, z: 1 }] };
    const r = rimInfra(pilot, frame, at);
    expect(r.recs.piers).toEqual([{ x: -5, z: 0 }, { x: 7, z: 0 }]);
    expect(r.recs.masts).toBeUndefined();
    expect([r.kept, r.dropped]).toEqual([1, 2]);
    expect(rimInfra(undefined, frame, at).recs).toEqual({ piers: [{ x: 7, z: 0 }] });
  });
});
