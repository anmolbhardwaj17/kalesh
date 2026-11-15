import { describe, expect, it } from 'vitest';
import {
  toSec, beatGrid, ease, sampleKeys, boil, tornReveal, tornRect, textSystem, validateEdit, resolveEdit, forOrientation,
  sheetTimes, crimeLut, cleanLut, placeholderBed, wavBytes, stillness, PRESETS,
} from './motion_lib.mjs';
import { injectReelHook, shotPasses, RIG_INJECT_TAG } from './reel_lib.mjs';

const E = { bpm: 96, offset_s: 0, duration_s: 15 };

describe('time and beats', () => {
  it('reads seconds and beats', () => {
    expect(toSec(E, 1.5)).toBe(1.5);
    expect(toSec(E, 'b4')).toBeCloseTo(2.5);
    expect(toSec(E, 'b4.5')).toBeCloseTo(2.8125);
    expect(toSec({ ...E, offset_s: 0.2 }, 'b0')).toBeCloseTo(0.2);
    expect(() => toSec(E, 'x4')).toThrow();
  });
  it('lists every beat of the reel', () => {
    const g = beatGrid(E);
    expect(g.length).toBe(25);
    expect(g[24]).toBeCloseTo(15);
  });
});

describe('keys', () => {
  it('eases between keys and carries values', () => {
    const keys = [{ t: 0, x: 0, opacity: 1 }, { t: 1, x: 1, ease: 'linear' }, { t: 2, y: 0 }];
    expect(sampleKeys(keys, 0.5).x).toBeCloseTo(0.5);
    expect(sampleKeys(keys, 1.5).x).toBeCloseTo(1); // carried
    expect(sampleKeys(keys, 1.5).opacity).toBe(1);
    expect(sampleKeys(keys, -1).x).toBe(0);
    expect(sampleKeys(keys, 9).y).toBe(0);
  });
  it('steps on the stop-motion clock', () => {
    const keys = [{ t: 0, x: 0 }, { t: 1, x: 1 }];
    expect(sampleKeys(keys, 0.149, { stepFps: 10 }).x).toBeCloseTo(0.1);
    expect(sampleKeys(keys, 0.101, { stepFps: 10 }).x).toBeCloseTo(sampleKeys(keys, 0.199, { stepFps: 10 }).x);
  });
  it('back overshoots and lands, snap jumps at the end', () => {
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map((u) => ease('back', u)))).toBeGreaterThan(1);
    expect(ease('back', 1)).toBeCloseTo(1);
    expect(ease('snap', 0.99)).toBe(0);
    expect(ease('out', 0.5)).toBeGreaterThan(0.5);
  });
  it('boils on steps only, deterministically', () => {
    expect(boil('a', 0.11, 10, 0.01)).toEqual(boil('a', 0.19, 10, 0.01));
    expect(boil('a', 0.11, 10, 0.01)).not.toEqual(boil('a', 0.21, 10, 0.01));
    expect(boil('a', 0.11, 0, 0.01)).toEqual({ dx: 0, dy: 0, drot: 0 });
  });
});

describe('torn shapes', () => {
  it('reveals nothing at 0 and everything at 1', () => {
    const at0 = tornReveal(1080, 1920, 0, { dir: 'right' });
    const at1 = tornReveal(1080, 1920, 1, { dir: 'right' });
    expect(Math.max(...at0.slice(1, -1).map((p) => p[0]))).toBeLessThan(0);
    expect(Math.min(...at1.slice(1, -1).map((p) => p[0]))).toBeGreaterThan(1080);
    const down = tornReveal(1080, 1920, 1, { dir: 'down' });
    expect(Math.min(...down.slice(1, -1).map((p) => p[1]))).toBeGreaterThan(1920);
  });
  it('makes a closed jagged path', () => {
    const d = tornRect(400, 100, 3);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });
});

describe('text system (owner locked)', () => {
  it('uses the owner numbers on 1080x1920', () => {
    const t = textSystem(1080, 1920);
    expect(t.location.right).toBe(990);
    expect(t.location.top).toBe(270);
    expect(t.location.lines.map((l) => l.size)).toEqual([30, 20, 18]);
    expect(t.location.lines.map((l) => l.weight)).toEqual([600, 500, 400]);
    expect(t.location.lines[2].font).toBe('Geist Mono');
    expect(t.location.vignette).toBeLessThanOrEqual(0.35);
    expect(t.subtitle).toMatchObject({ size: 34, weight: 500, boxTop: 1385 });
    expect(t.title.weight).toBe(300);
  });
  it('keeps sizes on 16:9', () => {
    const t = textSystem(1920, 1080);
    expect(t.location.right).toBe(1810);
    expect(t.subtitle.size).toBe(34);
  });
});

describe('edit.json', () => {
  const good = {
    ...E, preset: 'dark_collage', cutouts: { g: { plate: 'p', matte: 'm', at_s: 1 } },
    layers: [
      { id: 'a', type: 'plate', plate: 'p', from: 'b0', to: 'b4', keys: [{ t: 'b0', scale: 1 }, { t: 'b4', scale: 1.1, ease: 'out' }] },
      { id: 'c', type: 'cutout', cutout: 'g', from: 'b2', to: 'b4' },
      { id: 'l', type: 'location', from: 0.2, to: 2.7, lines: ['INDIA GATE'] },
    ],
    cuts: [{ at: 'b4', type: 'hard' }],
  };
  it('passes a good edit', () => {
    const v = validateEdit(good, ['p']);
    expect(v.errors).toEqual([]);
  });
  it('names the problems', () => {
    const bad = { ...good, preset: 'neon', layers: [
      { id: 'a', type: 'blob' },
      { id: 'b', type: 'plate', plate: 'zz', from: 2, to: 1 },
      { id: 's', type: 'subtitle', text: 'two\nlines' },
      { id: 't', type: 'title', step_fps: 10 },
      { id: 'k', type: 'art', keys: [{ t: 2 }, { t: 1 }] },
    ], cuts: [{ at: 1.0 }] };
    const v = validateEdit(bad, ['p']);
    const all = v.errors.join(' | ');
    for (const s of ['unknown preset', 'unknown type blob', 'to must be after from', 'no plate zz', 'one line', 'never steps', 'time order']) expect(all).toContain(s);
    expect(v.warnings.join(' ')).toContain('off the half-beat grid');
  });
  it('resolves beats, presets and the 16:9 overrides', () => {
    const r = resolveEdit({ ...good, layers: [...good.layers, { id: 'x', type: 'art', from: 'b1', keys: [{ t: 'b1', x: 0 }], land: { keys: [{ t: 'b2', x: 1 }] } }] });
    expect(r.layers[0].keys[1].t).toBeCloseTo(2.5);
    expect(r.grade).toEqual(PRESETS.dark_collage.grade);
    expect(resolveEdit({ ...good, preset: undefined }).grade.lut).toBe('clean'); // no preset: the simple bright look
    const x = r.layers.find((L) => L.id === 'x');
    expect(forOrientation(x, true).keys[0].t).toBeCloseTo(1.25);
    expect(forOrientation(x, false).keys[0].t).toBeCloseTo(0.625);
    expect(r.cuts[0].at).toBeCloseTo(2.5);
  });
});

describe('sheet, grade, bed, stillness', () => {
  it('samples every 0.25 s plus the cuts', () => {
    const s = sheetTimes(2, [{ at: 0.6, type: 'hard' }], 0.25, 60);
    expect(s.length).toBe(9);
    expect(s.find((x) => x.frame === 36).label).toBe('cut hard');
  });
  it('writes valid LUTs that crush the blacks', () => {
    for (const lut of [crimeLut(9), cleanLut(9)]) {
      const rows = lut.trim().split('\n').filter((l) => /^[\d.]+ [\d.]+ [\d.]+$/.test(l));
      expect(rows.length).toBe(729);
    }
    const first = crimeLut(9).trim().split('\n')[2].split(' ').map(Number);
    expect(Math.max(...first)).toBeLessThan(0.06); // black stays near black (a faint red brown)
  });
  it('makes a bed of the right length with a hit', () => {
    const b = placeholderBed({ duration_s: 2, bpm: 96, rate: 8000, hitAt: 1.5, riseFrom: 1.0 });
    expect(b.length).toBe(16000);
    expect(Math.max(...b.map(Math.abs))).toBeLessThanOrEqual(1);
    const wav = wavBytes(b, 8000);
    expect(wav.length).toBe(44 + 16000 * 4);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
  });
  it('finds still runs', () => {
    expect(stillness([0, 0, 0, 5, 0, 0], 0.6)).toEqual({ stillShare: 5 / 6, longestStillFrames: 3 });
  });
});

describe('reel passes and old builds', () => {
  it('adds a matte pass per matte on the same path', () => {
    const p = shotPasses({ id: 's', keys: [{ t: 0, pos: [0, 0, 0] }], mattes: [{ id: 'g', keep: 'LM_x' }] });
    expect(p.map((x) => x.id)).toEqual(['s', 's__matte_g']);
    expect(p[1].shot.matte).toEqual({ keep: ['LM_x'] });
    expect(p[1].shot.keys).toEqual(p[0].shot.keys);
    expect(p[1].shot.mattes).toBeUndefined();
  });
  it('injects the reel hook into an old debug server once', () => {
    const src = 'func _dispatch(method, a):\n\tmatch method:\n\t\t"ping":\n\t\t\treturn 1\n\t\t"setCamera":\n\t\t\treturn 2\n';
    const out = injectReelHook(src);
    expect(out).toContain('\t\t"reel":\n\t\t\treturn await _reel_rig().hook(a)\n\t\t"setCamera":');
    expect(out).toContain(RIG_INJECT_TAG);
    expect(injectReelHook(out)).toBe(out);
    expect(injectReelHook('nothing here')).toBeNull();
  });
});
