// P2-553: the pure parts of the far route generator (tools/fixtures/gen_far_routes.mjs).
import { describe, it, expect } from 'vitest';
import { bestChain, candidates, chainM, headOf, stageOn } from './gen_far_routes.mjs';

describe('far route through the stops', () => {
  it('takes the lanes whose legs add up shortest, not the nearest lane at each stop', () => {
    const legs = { 'a1>b1': 100, 'a1>b2': 10, 'a2>b1': 5, 'b1>c1': 1000, 'b2>c1': 20 };
    const legOf = (a, b) => (legs[`${a}>${b}`] !== undefined ? { ids: [a, b], m: legs[`${a}>${b}`] } : null);
    expect(bestChain([['a1', 'a2'], ['b1', 'b2'], ['c1']], legOf)).toEqual({ m: 30, lanes: ['a1', 'b2', 'c1'] });
    expect(bestChain([['a1'], ['z9']], legOf)).toBe(null);
  });
  it('lists car lanes at grade nearest a point, one entry a piece', () => {
    const pieces = new Map([
      ['l1', { id: 'l1', layer: 0, kind: 'lane', len: 20, modes: ['car'], pts: [[0, 0, 0], [20, 0, 0]] }],
      ['l2', { id: 'l2', layer: 0, kind: 'lane', len: 20, modes: ['foot'], pts: [[0, 0, 1], [20, 0, 1]] }],
      ['l3', { id: 'l3', layer: 1, kind: 'lane', len: 20, modes: ['car'], pts: [[0, 0, 2], [20, 0, 2]] }],
      ['l4', { id: 'l4', layer: 0, kind: 'lane', len: 20, modes: ['car'], pts: [[0, 0, 30], [20, 0, 30]] }],
    ]);
    expect(candidates(pieces, 1, 0)).toEqual([{ id: 'l1', d: 1 }, { id: 'l4', d: Math.hypot(1, 30) }]);
    expect(chainM(pieces, ['l1', 'l4'])).toBe(40);
    expect(headOf(pieces, ['l1', 'l3', 'l4'], 30)).toEqual(['l1', 'l3']);
    expect(headOf(pieces, ['l1', 'l3'], 5)).toEqual(['l1']);
    // l1 runs east: heading +90 degrees; the point nearest x 18 is its end
    expect(stageOn(pieces.get('l1'), 18, 3)).toEqual({ at: [20, 0, 0], heading: Math.round((Math.PI / 2) * 1000) / 1000 });
    expect(stageOn({ pts: [[0, 0, 0], [0, 0, -10]] }, 0, 0).heading).toBe(0);
  });
});
