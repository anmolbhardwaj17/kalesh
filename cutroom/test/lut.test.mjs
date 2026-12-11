// The grade maths (pure, no media): the grade on one colour, trims, .cube text, the bake, the letterbox and the
// ffmpeg chain the finish builds.
import { describe, it, expect } from 'vitest';
import { gradeColor, withTrim, fullGrade, parseCube, sampleCube, cubeText, bakeLut, letterboxBars, grainStrength, vignetteAngle, srgbToLinear, linearToSrgb, PIVOT, NEUTRAL } from '../src/lut.mjs';
import { finishFilter, gradeSegments, clipRanges, enableExpr, sheetFrames } from '../src/finish.mjs';

const close = (a, b, eps = 1e-6) => a.forEach((v, i) => expect(Math.abs(v - b[i]), `${a} vs ${b}`).toBeLessThan(eps));

describe('the grade on one colour', () => {
  it('a neutral grade changes nothing', () => {
    for (const c of [[0, 0, 0], [1, 1, 1], [0.2, 0.5, 0.8], [0.04, 0.9, 0.31]]) close(gradeColor(c, {}), c);
    close(gradeColor([0.3, 0.6, 0.1], NEUTRAL), [0.3, 0.6, 0.1]);
  });

  it('exposure is stops of linear light, contrast turns about mid grey', () => {
    const x = 0.3;
    const up = gradeColor([x, x, x], { exposure: 1 })[0];
    expect(srgbToLinear(up)).toBeCloseTo(2 * srgbToLinear(x), 6);
    expect(gradeColor([PIVOT, PIVOT, PIVOT], { contrast: 1.7 })[0]).toBeCloseTo(PIVOT, 6);
    expect(gradeColor([0.6, 0.6, 0.6], { contrast: 2 })[0]).toBeCloseTo(PIVOT + (0.6 - PIVOT) * 2, 6);
    expect(gradeColor([0.9, 0.9, 0.9], { exposure: 2 })[0]).toBe(1); // clamped, never past white
    expect(linearToSrgb(srgbToLinear(0.42))).toBeCloseTo(0.42, 9);
  });

  it('saturation 0 is Rec.709 luma; temperature warms; tint turns toward magenta; lift, gamma, gain per channel', () => {
    const g = gradeColor([0.8, 0.4, 0.2], { saturation: 0 });
    expect(g[0]).toBeCloseTo(g[1], 9);
    expect(g[0]).toBeCloseTo(0.2126 * 0.8 + 0.7152 * 0.4 + 0.0722 * 0.2, 9);
    const warm = gradeColor([0.5, 0.5, 0.5], { temperature: 1 });
    expect(warm[0]).toBeGreaterThan(0.5);
    expect(warm[2]).toBeLessThan(0.5);
    expect(warm[1]).toBeCloseTo(0.5, 9);
    const mag = gradeColor([0.5, 0.5, 0.5], { tint: 1 });
    expect(mag[1]).toBeLessThan(0.5);
    close(gradeColor([0, 0, 0], { lift: [0.1, 0, 0] }), [0.1, 0, 0]);
    expect(gradeColor([1, 1, 1], { gain: [1, 0.5, 1] })[1]).toBeCloseTo(0.5, 9);
    expect(gradeColor([0.25, 0.25, 0.25], { gamma: [2, 1, 1] })[0]).toBeCloseTo(0.5, 9);
  });

  it('a trim adds exposure, temperature and tint and multiplies contrast and saturation', () => {
    const g = withTrim({ exposure: 0.5, contrast: 1.2, saturation: 0.8, temperature: 0.1 }, { exposure: -0.25, contrast: 0.5, saturation: 1.5, tint: 0.2 });
    expect(g).toMatchObject({ exposure: 0.25, contrast: 0.6, saturation: 1.2000000000000002, temperature: 0.1, tint: 0.2, lift: [0, 0, 0] });
    expect(withTrim({ exposure: 1 }, null)).toEqual(fullGrade({ exposure: 1 }));
  });
});

describe('.cube files', () => {
  const invert = (rgb) => rgb.map((v) => 1 - v);
  it('writes red fastest and reads its own text back; a sample hits the grid and between it', () => {
    const text = cubeText(invert, 5, 'inv');
    expect(text.split('\n')[2]).toBe('1.00000 1.00000 1.00000');
    expect(text.split('\n')[3]).toBe('0.75000 1.00000 1.00000'); // red moved first
    const c = parseCube(text);
    expect([c.size, c.title, c.data.length]).toEqual([5, 'inv', 125 * 3]);
    close(sampleCube(c, [0.25, 0.5, 1]), [0.75, 0.5, 0]);
    close(sampleCube(c, [0.1, 0.33, 0.9]), [0.9, 0.67, 0.1], 1e-5);
  });

  it('refuses a 1D LUT, a short table, a bad row and a missing size', () => {
    expect(() => parseCube('LUT_1D_SIZE 4\n0 0 0\n')).toThrow(/1D LUT/);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n1 1 1\n')).toThrow(/2 rows, LUT_3D_SIZE 2 needs 8/);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 x\n')).toThrow(/line 2 is not three numbers/);
    expect(() => parseCube('0 0 0\n')).toThrow(/LUT_3D_SIZE must be 2 to 256/);
  });

  it('bakes the grade with the look\'s LUT after it', () => {
    const inv = parseCube(cubeText(invert, 9));
    const baked = parseCube(bakeLut({ exposure: 0.5 }, { lut: inv, size: 17 }));
    const want = invert(gradeColor([0.5, 0.5, 0.5], { exposure: 0.5 }));
    close(sampleCube(baked, [0.5, 0.5, 0.5]), want, 2e-3);
    const plain = parseCube(bakeLut({}, { size: 5 }));
    close(sampleCube(plain, [0.3, 0.7, 0.2]), [0.3, 0.7, 0.2], 1e-5);
  });
});

describe('the finish chain', () => {
  it('letterbox 2.39 on 1920x1080 is 138 px bars; a ratio not wider than the frame is refused', () => {
    expect(letterboxBars(1920, 1080, 2.39)).toEqual({ bar: 138, active: 804 });
    expect(letterboxBars(1920, 1080, 1.85).bar).toBe(21);
    expect(letterboxBars(1920, 1080, 16 / 9).error).toMatch(/not wider than the 1920x1080 frame/);
    expect(letterboxBars(1080, 1920, 2.39).bar).toBe(734);
    expect(letterboxBars(1080, 1920, 0.5).error).toMatch(/not wider/);
    expect(letterboxBars(1920, 1080, 0).error).toMatch(/over 0/);
  });

  it('grain 0 and vignette 0 add no filter; trims switch LUTs by frame', () => {
    expect(grainStrength(0)).toBe(0);
    expect(grainStrength(undefined)).toBe(0);
    expect(grainStrength(0.08)).toBe(3);
    expect(grainStrength(1)).toBe(40);
    expect(vignetteAngle(0)).toBe(0);
    expect(vignetteAngle(1)).toBeCloseTo(Math.PI / 4, 3);
    const one = finishFilter({ segments: [{ lutFile: '/o/a.cube', ranges: [[0, 10]] }] });
    expect(one).toBe("format=gbrp,lut3d=file='/o/a.cube':interp=tetrahedral,format=yuv420p");
    const all = finishFilter({ segments: [{ lutFile: '/o/a.cube', ranges: [[0, 10], [20, 30]] }, { lutFile: '/o/b.cube', ranges: [[10, 20]] }], vignette: 0.2, grain: 5, bar: 138 });
    expect(all).toContain("lut3d=file='/o/a.cube':interp=tetrahedral:enable='between(n\\,0\\,9)+between(n\\,20\\,29)'");
    expect(all).toContain("enable='between(n\\,10\\,19)'");
    expect(all).toMatch(/vignette=angle=0.2.*format=yuv420p,noise=c0s=5:c0f=t\+u:c0_seed=7,drawbox=x=0:y=0:w=iw:h=138.*drawbox=x=0:y=ih-138/);
    expect(() => finishFilter({ segments: [{ lutFile: "/o/it's.cube", ranges: [] }] })).toThrow(/quote/);
    expect(enableExpr([[5, 6]])).toBe('between(n\\,5\\,5)');
  });

  it('groups clips by grade: untrimmed clips share the look, equal trims share one LUT', () => {
    const edit = { clips: [{ in: 0, out: 10 }, { in: 0, out: 20, rate: 2 }, { in: 0, out: 5 }, { in: 3, out: 9 }] };
    expect(clipRanges(edit).map((r) => [r.from, r.to])).toEqual([[0, 10], [10, 20], [20, 25], [25, 31]]);
    const segs = gradeSegments({ grade: { contrast: 1.1 } }, { trims: [{ clip: 1, exposure: -0.5, note: 'hot' }, { clip: 3, exposure: -0.5 }] }, edit);
    expect(segs.map((s) => [s.clips, s.ranges])).toEqual([[[0, 2], [[0, 10], [20, 25]]], [[1, 3], [[10, 20], [25, 31]]]]);
    expect(segs[1].grade).toMatchObject({ exposure: -0.5, contrast: 1.1 });
    expect(gradeSegments({}, {}, edit)).toHaveLength(1);
    expect(sheetFrames(144)).toEqual([12, 36, 60, 84, 108, 132]);
    expect(sheetFrames(3)).toEqual([0, 1, 2]);
  });
});
