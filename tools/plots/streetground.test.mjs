// Streets paved from wall to wall (P2-159): the open ground and walks beside the street's faces take its cover up to
// the fronts, never across a road or a building.
import { describe, expect, it } from 'vitest';
import { CL_BUILDING, CL_OPEN, CL_ROAD, CL_WALK, makeGrid } from './raster.ts';
import { streetCovers, streetGround } from './build.mjs';

describe('street ground', () => {
  it('walks from the paved faces over open ground and walks only', () => {
    const grid = makeGrid(0, 0, 10, 1, 1);
    // cells 0..9: road, open, paved, paved, open, walk, building, open, open, open
    const cls = Uint8Array.from([CL_ROAD, CL_OPEN, CL_WALK, CL_WALK, CL_OPEN, CL_WALK, CL_BUILDING, CL_OPEN, CL_OPEN, CL_OPEN]);
    const paved = Uint8Array.from([0, 0, 1, 1, 0, 0, 0, 0, 0, 0]);
    const out = streetGround(grid, cls, paved, 14);
    expect([...out]).toEqual([0, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
    expect([...streetGround(grid, cls, paved, 1)]).toEqual([0, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
    // far from any building the paving ends at its faces
    const far = Float32Array.from([9, 9, 9, 9, 9, 1, 0, 1, 2, 3]);
    expect([...streetGround(grid, cls, paved, 14, far, 7)]).toEqual([0, 0, 1, 1, 0, 0, 0, 0, 0, 0]);
  });

  it('reads the street table of the repo', () => {
    const s = streetCovers();
    expect(s.byMaterial.get('chowk')).toBe(1);
    expect(s.covers[0]).toBe('chowk');
  });
});
