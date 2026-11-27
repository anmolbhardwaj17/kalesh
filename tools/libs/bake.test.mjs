// P2-509: the offline step's wrapper (tools/libs/bake.mjs) and the boot cost tool's median (harness/bin/bootcost.mjs).
import { describe, it, expect } from 'vitest';
import { stepArgs, failed } from './bake.mjs';
import { median } from '../../harness/bin/bootcost.mjs';

describe('baked libraries offline step', () => {
  it('passes --only, --tiles and --check to the GDScript step', () => {
    expect(stepArgs(['--only', 'kits/bazaar', '--check'])).toEqual(['--only=kits/bazaar', '--check']);
    expect(stepArgs(['--only=landmarks,infra/1_2', '--tiles', 'res://world/tiles/'])).toEqual(['--only=landmarks,infra/1_2', '--tiles=res://world/tiles/']);
    expect(stepArgs([])).toEqual([]);
    expect(() => stepArgs(['--all'])).toThrow(/unknown argument/);
  });
  it('adds the composite city when it is on disk, unless another folder or --no-city is named (P2-553)', () => {
    expect(stepArgs([], { city: true })).toEqual(['--city=res://world/tiles_city/']);
    expect(stepArgs(['--only', 'infra'], { city: true })).toEqual(['--only=infra', '--city=res://world/tiles_city/']);
    expect(stepArgs(['--tiles', 'res://world/test_tiles/'], { city: true })).toEqual(['--tiles=res://world/test_tiles/']);
    expect(stepArgs(['--no-city'], { city: true })).toEqual([]);
    expect(stepArgs([], { city: false })).toEqual([]);
  });
  it('fails on an engine or script error or a missing closing line', () => {
    const done = 'bake_libs: kits built 0, wrote 0, kept 8 (20 ms)\nbake_libs: done in 144 ms\n';
    expect(failed(done, 0)).toBe(false);
    expect(failed(done, 1)).toBe(true);
    expect(failed(`SCRIPT ERROR: Parse Error\n${done}`, 0)).toBe(true);
    expect(failed('ERROR: 3 resources still in use at exit\n' + done, 0)).toBe(false);
    expect(failed('bake_libs: kits built 0\n', 0)).toBe(true);
  });
});

describe('boot cost median', () => {
  it('takes the lower middle of the finite values', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2);
    expect(median([null, NaN, 5])).toBe(5);
    expect(median([])).toBe(null);
  });
});
