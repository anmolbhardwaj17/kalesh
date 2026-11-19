// P2-159: the median wall rule (harness/data/median_walls.json) picks a median by its street name and the stretch between two map ends.
import { describe, expect, it } from 'vitest';
import { wallFor } from './medianfaces.ts';
import type { MedianWall } from './medianfaces.ts';
import { checkRule, distToLines, endSpan, resolveWall } from './medianwalls.ts';
import type { WallNetwork, WallRule } from './medianwalls.ts';

const walls: MedianWall[] = [{ id: 'w', names: ['Netaji Subhash Marg'], box: { minX: 0, maxX: 100, minZ: -50, maxZ: 50 }, heightM: 0.6 }];

describe('wallFor', () => {
  it('matches the named street inside its box from either carriageway', () => {
    expect(wallFor(walls, 'Netaji Subhash Marg', '', 10, 0)?.heightM).toBe(0.6);
    expect(wallFor(walls, 'Other Road', 'Netaji Subhash Marg', 99, 49)?.id).toBe('w');
  });
  it('leaves other streets and the same street outside its box at kerb height', () => {
    expect(wallFor(walls, 'Other Road', 'Another Road', 10, 0)).toBeNull();
    expect(wallFor(walls, 'Netaji Subhash Marg', '', 101, 0)).toBeNull();
    expect(wallFor([], 'Netaji Subhash Marg', '', 10, 0)).toBeNull();
  });
});

// the fix of P2-159 round 2: the wall's stretch comes from two ends on the signed map, never a lat and lon box

const net: WallNetwork = {
  nodes: [[0.7, 4.4], [0.7, 5.0], [0.71, 4.98]],
  pieces: [
    { id: 'gap', name: '', pts: [[0.69, 4.40], [0.71, 4.41]] },
    { id: 'nb', name: 'Netaji Subhash Marg', pts: [[0.70, 4.30], [0.70, 4.50], [0.70, 4.90], [0.70, 5.10]] },
    { id: 'side', name: 'Other Road', pts: [[0.5, 4.6], [0.69, 4.6]] },
  ],
  uturnGaps: [{ id: 'gap', at: [0.70, 4.405] }],
};
const rule: WallRule = { id: 'w', names: ['Netaji Subhash Marg'], heightM: 0.6, from: { uturnGap: 'gap' }, to: { node: 2 }, sideM: 10 };

describe('resolveWall', () => {
  it('runs from the U-turn gap to the node, both read off the map', () => {
    expect(endSpan(net, { uturnGap: 'gap' })).toMatchObject({ lo: 4.40, hi: 4.41 });
    expect(endSpan(net, { node: 2 }).lo).toBe(4.98);
    const w = resolveWall(rule, net);
    expect(w.box.minZ).toBeCloseTo(-4980);
    expect(w.box.maxZ).toBeCloseTo(-4400);
    expect(w.box.minX).toBeCloseTo(690);
    expect(w.box.maxX).toBeCloseTo(710);
    expect(w.ends).toMatchObject({ southKm: 4.4, northKm: 4.98 });
  });
  it('keeps the street lines for the shrub filter, not the side road', () => {
    const w = resolveWall(rule, net);
    expect(w.lines.length).toBe(1);
    expect(distToLines(w.lines, 700, -4700)).toBeCloseTo(0);
    expect(distToLines(w.lines, 712, -4700)).toBeCloseTo(12);
  });
  it('refuses an end the map does not have and a rule without ends', () => {
    expect(() => resolveWall({ ...rule, to: { node: 99 } }, net)).toThrow(/no node 99/);
    expect(() => resolveWall({ ...rule, from: { uturnGap: 'PD-U9' } }, net)).toThrow(/no U-turn gap/);
    expect(() => checkRule({ id: 'w', names: ['x'], heightM: 0.6, sideM: 10, box: {} })).toThrow(/from and to/);
  });
});
