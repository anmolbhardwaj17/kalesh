// P2-159: the median wall rule (harness/data/median_walls.json) picks a median by its street name and box only.
import { describe, expect, it } from 'vitest';
import { wallFor } from './medianfaces.ts';
import type { MedianWall } from './medianfaces.ts';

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
