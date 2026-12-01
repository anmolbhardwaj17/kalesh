// P2-759: the Metal fence timeout as a counted load warning (fencewarn.mjs).
import { describe, it, expect } from 'vitest';
import { FENCE_AT, FENCE_TEXT, isFenceEvent, isFenceLine, judgeFence, otherGodots } from './fencewarn.mjs';

const fenceLog = (n = 1) => ({ errors: [{ text: 'ERROR: boom' }], warnings: [], loadWarnings: Array.from({ length: n }, () => ({ text: FENCE_TEXT, at: FENCE_AT })) });

describe('fencewarn', () => {
  it('matches the exact text and source line only', () => {
    expect(isFenceLine('ERROR: timeout waiting for fence', 'wait (drivers/metal/rendering_device_driver_metal3.cpp:54)')).toBe(true);
    expect(isFenceLine('ERROR: timeout waiting for fence', null)).toBe(false);
    expect(isFenceLine('ERROR: timeout waiting for fence', 'wait (drivers/metal/rendering_device_driver_metal4.cpp:54)')).toBe(false);
    expect(isFenceLine('ERROR: timeout waiting for fence!', FENCE_AT)).toBe(false);
    expect(isFenceLine('ERROR: Parameter "material" is null.', FENCE_AT)).toBe(false);
  });

  it('matches the game Logger event of the same line only', () => {
    const ev = { type: 'error', data: { message: 'timeout waiting for fence', function: 'wait', file: 'drivers/metal/rendering_device_driver_metal3.cpp', line: 54 } };
    expect(isFenceEvent(ev)).toBe(true);
    expect(isFenceEvent({ ...ev, data: { ...ev.data, line: 60 } })).toBe(false);
    expect(isFenceEvent({ ...ev, data: { ...ev.data, function: 'fence_wait' } })).toBe(false);
    expect(isFenceEvent({ ...ev, data: { ...ev.data, message: 'boom' } })).toBe(false);
  });

  it('keeps a loaded run\'s timeouts as counted warnings and never touches the other errors', () => {
    const log = fenceLog(6);
    const f = judgeFence(log, { loads: [17.5, 18.2], quietLoad: 6 });
    expect(f).toMatchObject({ count: 6, loaded: true, load: 18.2 });
    expect(f.line).toMatch(/6 Metal fence timeout\(s\) under load 18.2: a load warning/);
    expect(log.errors).toEqual([{ text: 'ERROR: boom' }]);
    expect(log.loadWarnings).toHaveLength(6);
  });

  it('counts a second Godot process as load', () => {
    const f = judgeFence(fenceLog(), { loads: [3], others: 1, quietLoad: 6 });
    expect(f.loaded).toBe(true);
    expect(f.line).toMatch(/1 other Godot process/);
  });

  it('turns a quiet run\'s timeouts back into errors (a real GPU stall of the game)', () => {
    const log = fenceLog(2);
    const f = judgeFence(log, { loads: [4.1, 5.9], quietLoad: 6 });
    expect(f.loaded).toBe(false);
    expect(log.errors).toHaveLength(3);
    expect(log.errors[1]).toMatchObject({ text: FENCE_TEXT, at: FENCE_AT, quiet: true });
    expect(log.loadWarnings).toEqual([]);
    expect(judgeFence(fenceLog(), { loads: [], quietLoad: 6 }).loaded).toBe(false);
  });

  it('returns null for a run with no timeout', () => {
    expect(judgeFence({ errors: [], loadWarnings: [] }, { loads: [20] })).toBe(null);
    expect(judgeFence({ errors: [] }, { loads: [20] })).toBe(null);
  });

  it('counts other Godot processes from ps, not itself', () => {
    const ps = () => ' 101 /Applications/Godot.app/Contents/MacOS/Godot\n 102 /x/tools/godot/Godot.app/Contents/MacOS/Godot\n 103 node\n 104 /usr/bin/godotsmoke-not\n';
    expect(otherGodots(101, { ps })).toBe(2);
    expect(otherGodots(null, { ps })).toBe(3);
  });
});
