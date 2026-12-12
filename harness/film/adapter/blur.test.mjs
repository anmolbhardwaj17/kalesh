// P2-490: the motion blur maths of the plates (harness/film/adapter/blur.mjs): the shutter plan, the sub-frame groups, the
// ffmpeg blend filter against the same maths in JS (a tiny raw grey movie through ffmpeg, no engine), the edge spread,
// repeated frames and the audio slice of the sound stem.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { FFMPEG } from './ff.mjs';
import { SHUTTER, shutterPlan, renderFrames, blendGroups, blendFilter, blendRef, stepWidth, edgeSpread, frameDiff, repeatedFrames, audioSlice } from './blur.mjs';

describe('shutter plan', () => {
  it('is 240 fps rendered, 30 delivered, 4 of 8 sub-frames open: a 180 degree shutter', () => {
    expect(shutterPlan(SHUTTER)).toEqual({ renderFps: 240, outFps: 30, open: 4, sub: 8, angle: 180 });
    expect(renderFrames(60, shutterPlan())).toBe(480);
  });
  it('refuses a render rate that is not a whole multiple, and an open count outside 1..sub', () => {
    expect(() => shutterPlan({ renderFps: 250, outFps: 30 })).toThrow(/whole multiple/);
    expect(() => shutterPlan({ open: 9 })).toThrow(/open must be 1 to 8/);
    expect(() => shutterPlan({ open: 0 })).toThrow(/open/);
  });
});

describe('blend groups', () => {
  it('takes the first 4 of each 8 sub-frames, whole groups only', () => {
    expect(blendGroups(20, shutterPlan())).toEqual([{ out: 0, from: 0, to: 3 }, { out: 1, from: 8, to: 11 }]);
    expect(blendGroups(16, shutterPlan({ open: 8 }))).toEqual([{ out: 0, from: 0, to: 7 }, { out: 1, from: 8, to: 15 }]);
  });
  it('averages each group in JS (rounded)', () => {
    const frames = Array.from({ length: 16 }, (_, i) => Uint8Array.from([i * 10, 255 - i]));
    const out = blendRef(frames, shutterPlan());
    expect(out.map((f) => [...f])).toEqual([[15, 254], [95, 246]]); // (0+10+20+30)/4, (255+254+253+252)/4; frames 8..11
  });
  it('the ffmpeg filter blends a raw movie exactly like the JS maths (within 1 of 255)', () => {
    const plan = shutterPlan();
    const w = 16; const h = 4; const n = 64; // 8 delivered frames
    const frames = Array.from({ length: n }, (_, i) => Uint8Array.from({ length: w * h }, (_, p) => (p * 7 + i * 13 + ((i * p) % 5) * 9) % 256));
    const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${h}`, '-r', '240', '-i', '-',
      '-vf', blendFilter(plan), '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { input: Buffer.concat(frames.map((f) => Buffer.from(f))), maxBuffer: 1 << 24 });
    expect(r.status, String(r.stderr)).toBe(0);
    const got = r.stdout;
    const want = blendRef(frames, plan);
    expect(got.length).toBe(want.length * w * h);
    let worst = 0;
    for (const [k, f] of want.entries()) for (let p = 0; p < f.length; p++) worst = Math.max(worst, Math.abs(got[k * w * h + p] - f[p]));
    expect(worst).toBeLessThanOrEqual(1);
  });
  it('builds the filter for a full and a 1-sub-frame shutter', () => {
    expect(blendFilter(shutterPlan())).toBe("select='lt(mod(n\\,8)\\,4)',tmix=frames=4:weights='1 1 1 1',select='eq(mod(n\\,4)\\,3)',setpts=N/30/TB");
    expect(blendFilter(shutterPlan({ open: 8 }))).not.toMatch(/lt\(mod/);
    expect(blendFilter(shutterPlan({ renderFps: 60, outFps: 60, open: 1 }))).toBe('setpts=N/60/TB');
  });
});

describe('edge spread', () => {
  const step = (n, at, blur) => Float64Array.from({ length: n }, (_, x) => 20 + 200 * Math.min(1, Math.max(0, blur ? (x - at) / blur + 0.5 : x >= at ? 1 : 0)));
  it('reads a sharp step under 1 px and a ramp of width W at about 0.8 W', () => {
    expect(stepWidth(step(49, 24, 0), 24, 24)).toBeLessThan(1);
    expect(stepWidth(step(49, 24, 10), 24, 24)).toBeCloseTo(8, 0);
    expect(stepWidth(Float64Array.from(step(49, 24, 10)).reverse(), 24, 24)).toBeCloseTo(8, 0); // falling edge too
  });
  it('reads the upright edges of a frame under 1 px, a motion blurred frame wide, and ignores a slanted soft swell', () => {
    const w = 200; const h = 100;
    const sharp = new Uint8Array(w * h);
    const blurred = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x - 0.6 * y; // a soft swell on a slant, like a canopy into sky: never an upright edge
      const soft = u > 0 && u < 40 ? 60 + 130 * Math.sin((Math.PI * u) / 40) : 60;
      sharp[y * w + x] = x < 100 ? soft : x >= 150 ? 230 : 60;
      blurred[y * w + x] = Math.round(x < 100 ? soft : 60 + 170 * Math.min(1, Math.max(0, (x - 150) / 9 + 0.5)));
    }
    const a = edgeSpread(sharp, w, h, { minEdges: 1 });
    expect(a.spreadPx).toBeLessThan(1);
    expect(a.count).toBe(1); // the edge at x 150 only: the slanted swell is no upright edge
    expect(Math.abs(a.edges[0].x - 150)).toBeLessThan(1);
    expect(edgeSpread(blurred, w, h, { minEdges: 1 }).spreadPx).toBeGreaterThan(6);
    expect(edgeSpread(sharp, w, h).spreadPx).toBe(null); // fewer than 3 upright edges by default
    expect(edgeSpread(new Uint8Array(w * h).fill(90), w, h).spreadPx).toBe(null); // no edge
  });
});

describe('repeated frames and the audio slice', () => {
  it('counts a frame equal to the one before as repeated', () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(frameDiff(a, new Uint8Array([1, 2, 6]))).toBe(1);
    expect(repeatedFrames([1.2, 0, 3, 0.01, 0.5])).toEqual([2, 4]);
  });
  it('slices the movie audio on whole frames: 200 samples a frame at 48 kHz and 240 fps', () => {
    expect(audioSlice({ first: 3, count: 480, renderFps: 240, sampleRate: 48000 })).toEqual({ startSample: 600, endSample: 96600, seconds: 2 });
    expect(() => audioSlice({ first: 0, count: 1, renderFps: 240, sampleRate: 44100 })).toThrow(/whole number/);
  });
});
