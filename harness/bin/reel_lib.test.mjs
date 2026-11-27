import { describe, it, expect } from 'vitest';
import { validateStoryboard, plateFrames, shotGameArgs, findMarkers, scoutFrames } from './reel_lib.mjs';

const key = (t) => ({ t, pos: [0, 10, 0], look: [0, 0, -50] });
const sb = (shots, extra = {}) => ({ date: '2026-11-15', shots, ...extra });

describe('validateStoryboard', () => {
  it('accepts game and still shots, long shots too (no cap on shot length)', () => {
    const v = validateStoryboard(sb([{ id: 'a', duration_s: 9, keys: [key(0), key(9)] }, { id: 'b', duration_s: 1.5, kind: 'draw', image: 'x.png' }]));
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([]);
  });
  it('names missing keys, duplicate ids, a still without an image and a bad bpm', () => {
    const v = validateStoryboard(sb([{ id: 'a', duration_s: 5, keys: [] }, { id: 'a', duration_s: 1, keys: [key(0)] }, { id: 'c', duration_s: 1, kind: 'image' }], { bpm: 10 }));
    const all = v.errors.join('|');
    for (const s of ['needs camera keys', 'used twice', 'needs an image path', 'bpm must be 40 to 240']) expect(all).toContain(s);
  });
  it('warns on a blockout zone', () => {
    const v = validateStoryboard(sb([{ id: 'a', duration_s: 1, keys: [key(0)], zone: 'cp' }]), { zones: { cp: 'blockout' } });
    expect(v.warnings.join(' ')).toMatch(/blockout/);
  });
});

describe('plateFrames', () => {
  it('renders each plate for its own duration, no beat snapping or overlaps', () => {
    expect(plateFrames(sb([{ id: 'a', duration_s: 1.1, keys: [key(0)] }, { id: 'b', duration_s: 0.004, keys: [key(0)] }]))).toEqual([{ id: 'a', frames: 66 }, { id: 'b', frames: 1 }]);
  });
});

describe('shotGameArgs', () => {
  it('maps presets and hours and puts stills in the scaffold', () => {
    expect(shotGameArgs({ time_of_day: 'golden', keys: [] })).toContain('--light=golden');
    expect(shotGameArgs({ time_of_day: 18.2, keys: [] })).toContain('--time=18.2');
    expect(shotGameArgs({ keys: [{ t: 0, pos: [0, 0, 0], hour: 17 }] })).toContain('--time=17');
    expect(shotGameArgs({ kind: 'draw', image: 'a.png' })).toContain('--scene=scaffold');
  });
});

describe('findMarkers', () => {
  it('keeps the frames between the last two magenta runs', () => {
    const g = [40, 50, 60];
    const m = [255, 0, 255];
    const f = [g, g, m, g, g, g, m, g];
    expect(findMarkers(f)).toMatchObject({ first: 3, last: 5, count: 3 });
    expect(findMarkers([g, m, g]).error).toMatch(/1 marker/);
  });
});

describe('scoutFrames', () => {
  it('takes a still at every camera key, clamped into the plate', () => {
    expect(scoutFrames({ keys: [key(0), key(1.5), key(3)] }, 180).map((x) => [x.frame, x.label])).toEqual([[0, 'k0'], [90, 'k1'], [179, 'k2']]);
  });
  it('takes the first, middle and last frame of a shot without keys', () => {
    expect(scoutFrames({ kind: 'image', image: 'a.png' }, 121).map((x) => x.frame)).toEqual([0, 60, 120]);
  });
});
