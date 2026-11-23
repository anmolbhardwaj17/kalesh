// The raised front walks' index (P2-310): what stands on a walk is lifted to its top, nothing stands across its step,
// and the step line comes back as a dressing edge with the paving on its left.
import { describe, expect, it } from 'vitest';
import { RaisedIndex, offsetLine, walkPairs } from './frontwalk.ts';
import type { XZ } from './model.ts';

describe('raised front walks', () => {
  // a step line along +x, the walk on its left: Line and Path take the left normal as (-tz, tx) = (0, 1), +z
  const step: XZ[] = [[0, 0], [10, 0], [20, 0]];
  const idx = new RaisedIndex();
  idx.add(step, 3.5, 0.15);

  it('lifts a point on the walk to its top and leaves the paving before its step', () => {
    expect(idx.liftAt(5, 1.5)).toBeCloseTo(0.15);
    expect(idx.liftAt(15, 3.4)).toBeCloseTo(0.15);
    expect(idx.liftAt(5, -0.4)).toBe(0);
    expect(idx.liftAt(25, 1)).toBe(0);
  });

  it('refuses a footprint across the step, never one wholly on or off the walk', () => {
    expect(idx.straddles([[5, -0.5], [5, 0.5]])).toBe(true);
    expect(idx.straddles([[5, 1], [6, 2]])).toBe(false);
    expect(idx.straddles([[5, -0.3], [6, -1]])).toBe(false);
    expect(new RaisedIndex().straddles([[0, 0]])).toBe(false);
  });

  it('gives the step back walked the other way: a dressing edge whose left (its out) is the paving', () => {
    const edge = idx.steps()[0] as XZ[];
    expect(edge).toEqual([[20, 0], [10, 0], [0, 0]]);
    // travel -x: the left normal (-tz, tx) is (0, -1), off the walk
    const [a, b] = edge as [XZ, XZ];
    const tx = (b[0] - a[0]) / 10;
    const tz = (b[1] - a[1]) / 10;
    expect(Math.abs(tz)).toBeCloseTo(0);
    expect(tx).toBeCloseTo(-1);
  });

  it('reads a walk record as pairs and holds each piece as deep as its nearer back', () => {
    const pairs = walkPairs([[0, 0], [0, 3], [10, 0], [10, 6], [20, 0], [20, 6]]);
    expect(pairs).toEqual([{ step: [0, 0], back: [0, 3] }, { step: [10, 0], back: [10, 6] }, { step: [20, 0], back: [20, 6] }]);
    const w = new RaisedIndex();
    w.addPairs(pairs, 0.15);
    expect(w.liftAt(5, 2.8)).toBeCloseTo(0.15);
    expect(w.liftAt(5, 4)).toBe(0);
    expect(w.liftAt(15, 5.5)).toBeCloseTo(0.15);
    expect(w.steps()[0]).toEqual([[20, 0], [10, 0], [0, 0]]);
  });

  it('keeps an offset line parallel at a bend (the miter)', () => {
    const bent = offsetLine([[0, 0], [10, 0], [10, 10]], 3);
    expect((bent[1] as XZ)[0]).toBeCloseTo(7);
    expect((bent[1] as XZ)[1]).toBeCloseTo(3);
  });
});
