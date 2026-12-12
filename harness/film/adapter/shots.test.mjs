// P2X-009: the pure logic of the Kalesh film adapter (shots.mjs): the corridor, the subjects, a plan as a storyboard
// with its refusals, the capture levels, the handles and the scout's saved-number check. No game; temp files only.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  corridorBox, inBox, subjectsOf, subjectPlan, viewKeys, lightOf, planStoryboard, levelSpec, withHandles, handleRange, checkExpect,
  scoutShape, easeT, easeInverse, HANDLES,
} from './shots.mjs';

const OFFSET = [621.6, 467.2];
const BOX = corridorBox(OFFSET);
const ZONE = { views: [['pd01_stand', 1323.5, -4168.8, 22, 1.7], ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7], ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4], ['pd01_top', 1341.6, -4232.8, -1, 320]] };
const shot = (over = {}) => ({ id: 's1', why: 'test', lens: { focal_mm: 24 }, move: { type: 'static' }, light: { time: '15' }, duration_s: 5, capture: { view: 'pd01_stand' }, ...over });
const plan = (shots) => ({ piece: 'p', line: 'a test plan line', scout: { id: 'p' }, shapes: ['1080x1920'], shots });

describe('corridor and subjects', () => {
  it('puts the golden corridor at the world metres of the zone views note', () => {
    expect(BOX).toEqual({ x0: 1281.6, x1: 1361.6, z0: -4332.8, z1: -4152.8 });
    expect(inBox([1323.5, 1.7, -4168.8], BOX)).toBe(true);
    expect(inBox([1350.6, -4402.8], BOX)).toBe(false);
    expect(inBox([1281.5, 0, -4200], BOX)).toBe(false);
  });
  it('lists the views inside as subjects and bans the ones outside with the reason', () => {
    const s = subjectsOf(ZONE, BOX);
    expect(s.subjects.map((x) => x.id)).toEqual(['pd01_stand', 'pd01_market_fp_n', 'pd01_top']);
    expect(s.banned).toEqual([{ id: 'pd01_south_drive', why: expect.stringMatching(/outside the golden corridor/) }]);
  });
});

describe('a plan as a storyboard', () => {
  it('makes a view shot with its key looking along the heading, a push with dolly_m, and the light word as the hour', () => {
    const r = planStoryboard(plan([shot({ light: { time: 'golden' }, capture: { view: 'pd01_stand', dolly_m: 6 } })]), { zone: ZONE, box: BOX });
    expect(r.errors).toEqual([]);
    const s = r.storyboard.shots[0];
    expect(s.time_of_day).toBe('golden');
    expect(s.keys).toHaveLength(2);
    expect(s.keys[0].pos).toEqual([1323.5, 1.7, -4168.8]);
    // heading 22: east of north, so +X and -Z
    expect(s.keys[0].look[0]).toBeGreaterThan(1323.5);
    expect(s.keys[0].look[2]).toBeLessThan(-4168.8);
    expect(Math.hypot(s.keys[1].pos[0] - 1323.5, s.keys[1].pos[2] + 4168.8)).toBeCloseTo(6, 3);
    expect(s.keys[1].t).toBe(5);
    // the view height is over the ground and the street's own life fills it
    expect([s.ground_rel, s.traffic]).toEqual([true, null]);
  });
  it('lets a view block name its own traffic and ground_rel', () => {
    const r = planStoryboard(plan([shot({ capture: { view: 'pd01_stand', traffic: { count: 10 }, ground_rel: false } })]), { zone: ZONE, box: BOX });
    expect(r.errors).toEqual([]);
    expect([r.storyboard.shots[0].ground_rel, r.storyboard.shots[0].traffic]).toEqual([false, { count: 10 }]);
  });
  it('makes a piece\'s scout plan from its subject views, in the light of its mood, and refuses a bad subject by name', () => {
    const r = subjectPlan(ZONE, BOX, 'PD-01', { subjects: ['pd01_market_fp_n', 'pd01_top'], id: 'sat_to_street', mood: 'golden' });
    expect(r.errors).toEqual([]);
    expect(r.plan.piece).toBe('sat_to_street');
    expect(r.plan.shots.map((x) => [x.id, x.light.time, x.capture.view])).toEqual([['pd01_market_fp_n', 'golden', 'pd01_market_fp_n'], ['pd01_top', 'golden', 'pd01_top']]);
    const sb = planStoryboard(r.plan, { zone: ZONE, box: BOX });
    expect(sb.errors).toEqual([]);
    expect(sb.storyboard.shots.map((x) => [x.id, x.ground_rel, x.keys[0].pos[1]])).toEqual([['pd01_market_fp_n', true, 1.7], ['pd01_top', true, 320]]);
    // a mood that is no light word scouts in the afternoon; no list: every view inside
    expect(subjectPlan(ZONE, BOX, 'PD-01', { mood: 'hiphop' }).plan.shots.map((x) => [x.id, x.light.time])).toEqual([['pd01_stand', 'afternoon'], ['pd01_market_fp_n', 'afternoon'], ['pd01_top', 'afternoon']]);
    expect(subjectPlan(ZONE, BOX, 'PD-01', { subjects: [] }).errors).toEqual(['scout: the piece names no subject view']);
    const bad = subjectPlan(ZONE, BOX, 'PD-01', { subjects: ['pd01_south_drive', 'pd99'] });
    expect(bad.plan).toBe(null);
    expect(bad.errors).toEqual([expect.stringMatching(/^scout: pd01_south_drive is banned \(outside the golden corridor/), expect.stringMatching(/^scout: pd99 is not a fixed view of PD-01/)]);
  });
  it('reads a fixture shot through capture.from, with the block winning and the adapter keys left out', () => {
    const sb = { shots: [{ id: 'fx', time_of_day: 15, duration_s: 2, keys: [{ t: 0, pos: [1306.5, 1.7, -4187.8] }], traffic: null }] };
    const r = planStoryboard(plan([shot({ capture: { from: 'f.json#fx', life: 'on', expect: { movers_min: 3 }, traffic: {} } })]), { zone: ZONE, box: BOX, readStoryboard: () => sb });
    expect(r.errors).toEqual([]);
    expect(r.life).toBe('on');
    expect(r.expect).toEqual({ s1: { movers_min: 3 } });
    expect(r.storyboard.shots[0]).toEqual({ id: 's1', time_of_day: 15, duration_s: 5, keys: [{ t: 0, pos: [1306.5, 1.7, -4187.8] }], traffic: {} });
  });
  it('refuses a camera outside the corridor, an unknown view, a slow motion speed, a bad light and mixed life, naming each', () => {
    const r = planStoryboard(plan([
      shot({ id: 'out', capture: { keys: [{ t: 0, pos: [1350.6, 1.4, -4402.8] }] } }),
      shot({ id: 'noview', capture: { view: 'pd99' } }),
      shot({ id: 'slow', speed: 0.5 }),
      shot({ id: 'dark', light: { time: 'teatime' } }),
      shot({ id: 'a', capture: { view: 'pd01_stand', life: 'on' } }),
      shot({ id: 'b', capture: { view: 'pd01_stand', life: 'off' } }),
      shot({ id: 'dolly', capture: { keys: [{ t: 0, pos: [1323.5, 1.7, -4168.8] }], dolly_m: 3 } }),
    ]), { zone: ZONE, box: BOX });
    expect(r.storyboard).toBeNull();
    const text = r.errors.join('\n');
    expect(text).toMatch(/shot out key 0: camera at 1350.6, 1.4, -4402.8 is outside the golden corridor/);
    expect(text).toMatch(/shot noview: capture.view pd99 is not a fixed view/);
    expect(text).toMatch(/shot slow: speed 0.5 refused/);
    expect(text).toMatch(/shot dark: light.time "teatime"/);
    expect(text).toMatch(/life on and off/);
    expect(text).toMatch(/shot dolly: dolly_m and rise_m need a view/);
  });
  it('refuses a plan with no shots and reads hours and light words', () => {
    expect(planStoryboard({ shots: [] }, { box: BOX }).errors).toEqual(['plan: no shots']);
    expect([lightOf('15'), lightOf('17.5'), lightOf('night'), lightOf('dusk'), lightOf('99'), lightOf(3)]).toEqual([15, 17.5, 'night', 18.75, null, null]);
  });
  it('checks a satellite drape and passes a good one into the storyboard unchanged (P2X-014)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-drape-sb-'));
    const img = path.join(dir, 'plate.png');
    fs.writeFileSync(img, 'x');
    const drape = { image: img, plate: img, box_world: [1165.845, 1477.355, -4519.698, -3965.902], fade_h: [250, 690], ease: 'smoothstep', match: 'note' };
    const good = planStoryboard(plan([shot({ capture: { view: 'pd01_stand', drape } })]), { zone: ZONE, box: BOX });
    expect(good.errors).toEqual([]);
    expect(good.storyboard.shots[0].drape).toEqual(drape);
    const bad = planStoryboard(plan([shot({ id: 'fall', capture: { view: 'pd01_stand', drape: { ...drape, image: path.join(dir, 'none.png'), fade_h: [690, 250] } } })]), { zone: ZONE, box: BOX });
    expect(bad.storyboard).toBe(null);
    expect(bad.errors).toEqual([expect.stringMatching(/^shot fall: capture\.drape\.image no file at /), expect.stringMatching(/^shot fall: capture\.drape\.fade_h needs low < high/)]);
  });

  it('looks straight down from a top view', () => {
    const k = viewKeys({ id: 't', x: 10, z: -20, heading: -1, h: 320 }, { duration_s: 2 });
    expect(k).toEqual([{ t: 0, pos: [10, 320, -20], look: [10, 0, -20.01], fov: 60 }]);
  });
});

describe('capture levels and handles', () => {
  it('previs is quarter size at 30 fps with no blur or stem; final is full size, blurred, with the stem; both keep 12 handles', () => {
    expect(levelSpec('previs', '1080x1920')).toEqual({ level: 'previs', size: [540, 960], blur: false, fps: 30, stem: false, handles: 12 });
    expect(levelSpec('final', '1920x1080')).toEqual({ level: 'final', size: [1920, 1080], blur: true, fps: 30, stem: true, handles: 12 });
    expect(levelSpec('previs', '1081x1921').size).toEqual([540, 960]);
    expect(() => levelSpec('draft', '1080x1920')).toThrow(/level must be previs or final/);
    expect(() => levelSpec('final', 'big')).toThrow(/shape must be WxH/);
  });
  it('gives a plate of n frames its handle range', () => {
    expect(handleRange(150)).toEqual({ in: 12, out: 162, plate_in: 0, plate_out: 174, head: 12, tail: 12 });
    expect(HANDLES).toBe(12);
  });
  it('extends a linear path by its own velocity at both ends and shifts it by the handle', () => {
    const s = { id: 'p', duration_s: 5, ease: 'linear', keys: [{ t: 0, pos: [0, 2, 0], look: [0, 2, -10] }, { t: 5, pos: [0, 2, -5], look: [0, 2, -15] }] };
    const h = withHandles(s, 0.4);
    expect(h.duration_s).toBeCloseTo(5.8, 9);
    expect(h.ease).toBe('linear');
    expect(h.keys.map((k) => k.t)).toEqual([0, 0.4, 5.4, 5.8]);
    expect(h.keys[0].pos).toEqual([0, 2, 0.4]);
    expect(h.keys[3].pos).toEqual([0, 2, -5.4]);
    expect(h.keys[3].look).toEqual([0, 2, -15.4]);
    expect(s.keys).toHaveLength(2); // the plan's shot is not changed
  });
  it('retimes an eased two-key shot to linear keys along the line, so the easing stays inside the shot', () => {
    const s = { id: 'p', duration_s: 4, keys: [{ t: 0, pos: [0, 0, 0] }, { t: 4, pos: [8, 0, 0] }] };
    const h = withHandles(s, 0.4);
    const inner = h.keys.slice(1, -1);
    expect(inner).toHaveLength(9);
    expect(inner[4].t).toBeCloseTo(2.4, 9);
    expect(inner[4].pos[0]).toBeCloseTo(4, 6); // smootherstep is half way at half time
    expect(inner[1].pos[0]).toBeCloseTo(8 * easeT(1 / 8, 'inout'), 2);
    expect(h.keys[0].t).toBe(0);
    expect(h.keys[0].pos[0]).toBeLessThanOrEqual(0); // the head handle runs on backwards, never ahead of the first key
  });
  it('retimes an eased path of more keys by the inverse ease, keeps a one-key shot standing, and refuses a speed ramp', () => {
    const s = { id: 'p', duration_s: 3, ease: 'in', keys: [{ t: 0, pos: [0, 0, 0] }, { t: 1, pos: [1, 0, 0] }, { t: 3, pos: [3, 0, 0] }] };
    const h = withHandles(s, 0.5);
    expect(h.keys[2].t).toBeCloseTo(easeInverse(1 / 3, 'in') * 3 + 0.5, 6);
    expect(easeT(easeInverse(0.3, 'inout'), 'inout')).toBeCloseTo(0.3, 9);
    const one = withHandles({ id: 'o', duration_s: 2, keys: [{ t: 0, pos: [1, 2, 3] }] }, 0.4);
    expect(one.keys.map((k) => [k.t, k.pos])).toEqual([[0, [1, 2, 3]], [0.4, [1, 2, 3]]]);
    expect(one.duration_s).toBeCloseTo(2.8, 9);
    expect(withHandles(s, 0)).toBe(s);
    expect(() => withHandles({ ...s, speed: [[0, 1], [1, 0.5]] }, 0.4)).toThrow(/speed ramp/);
  });
});

describe('the scout against its saved numbers', () => {
  const still = (over) => ({ label: 'k0', shape: 'vertical', movers: { movers: 14 }, subject: null, ...over });
  it('passes the PD-01 fixture: a place with no node and 3 or more movers', () => {
    expect(checkExpect('fp', [still(), still({ shape: 'landscape', movers: { movers: 22 } })], { subject_height_pct: null, movers_min: 3 })).toEqual([]);
  });
  it('names each miss: too few movers, a height off by more than 2 points, a height where none was saved, no stills', () => {
    expect(checkExpect('fp', [still({ movers: { movers: 2 } })], { movers_min: 3 })).toEqual(['fp k0 vertical: 2 movers, want 3 or more']);
    expect(checkExpect('ig', [still({ subject: { inFrame: true, fullHeightPct: 16.1 } })], { subject_height_pct: 13.6 })[0]).toMatch(/16.1%, saved 13.6% within 2 points/);
    expect(checkExpect('ig', [still({ subject: { inFrame: true, fullHeightPct: 15.5 } })], { subject_height_pct: 13.6 })).toEqual([]);
    expect(checkExpect('fp', [still({ subject: { inFrame: true, fullHeightPct: 9 } })], { subject_height_pct: null })[0]).toMatch(/has no node/);
    expect(checkExpect('fp', [], { movers_min: 3 })).toEqual(['fp: no stills']);
  });
  it('maps a WxH shape to the scout shape', () => {
    expect([scoutShape('1080x1920'), scoutShape('1920x1080'), scoutShape('1080x1080')]).toEqual(['vertical', 'landscape', 'landscape']);
    expect(() => scoutShape('tall')).toThrow(/WxH/);
  });
});
