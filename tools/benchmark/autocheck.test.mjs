// P2-084: the board's scripted image checks on synthetic pictures.
import { describe, it, expect } from 'vitest';
import { warmShare, flatShare, speckleShare, flickerShare, sheenShare, ditherRun, runChecks, LIMITS } from './autocheck.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

function img(w, h, fn) {
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); const i = (y * w + x) * 3; data[i] = r; data[i + 1] = g; data[i + 2] = b; }
  return { data, w, h, c: 3 };
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('auto checks', () => {
  it('warm cast: an amber frame is warm, a neutral one is not', () => {
    expect(warmShare(img(64, 64, () => [200, 140, 60]))).toBeGreaterThan(0.9);
    expect(warmShare(img(64, 64, () => [120, 122, 128]))).toBe(0);
  });
  it('flat colour: a single flat colour below the sky, not a textured one', () => {
    expect(flatShare(img(128, 128, () => [150, 110, 90]))).toBeGreaterThan(0.9);
    expect(flatShare(img(128, 128, () => { const v = 90 + Math.floor(rnd() * 60); return [v + 30, v, v - 10]; }))).toBeLessThan(0.05);
  });
  it('speckle: per-pixel checker dither is caught, smooth gradients and edges are not', () => {
    expect(speckleShare(img(128, 128, (x, y) => ((x + y) % 2 ? [160, 160, 160] : [120, 120, 120])))).toBeGreaterThan(0.9);
    expect(speckleShare(img(128, 128, (x) => [80 + x, 80 + x, 80 + x]))).toBe(0);
    expect(speckleShare(img(128, 128, (x) => (x < 64 ? [60, 60, 60] : [200, 200, 200])))).toBe(0);
  });
  it('dither band: a dithered shadow edge is one long band; a soft edge, foliage noise and a flat frame are not', () => {
    // a shadow edge across a paving frame, its 24 px soft zone drawn with 2 x 2 ordered dither (the owner's dotted edge)
    const BAYER = [[0, 2], [3, 1]];
    const edge = (x, y) => { const t = Math.min(1, Math.max(0, (y - 140) / 24)); const v = (BAYER[y % 2][x % 2] + 0.5) / 4 < t ? 60 : 200; return [v, v - 10, v - 30]; };
    const dotted = ditherRun(img(320, 240, edge));
    expect(dotted.run).toBeGreaterThanOrEqual(LIMITS.ditherRun);
    // the same edge as a smooth ramp: no band
    expect(ditherRun(img(320, 240, (x, y) => { const t = Math.min(1, Math.max(0, (y - 140) / 24)); const v = Math.round(200 - 140 * t); return [v, v - 10, v - 30]; })).run).toBe(0);
    // leaves: random light and dark specks of every size, no regular dot pattern, only stray blocks
    seed = 11;
    const leaves = Array.from({ length: 240 }, () => Array.from({ length: 320 }, () => 70 + Math.floor(rnd() * 3) * 40));
    const blob = (x, y) => { const v = leaves[y >> 1][x >> 1]; return [v - 30, v, v - 40]; };
    expect(ditherRun(img(320, 240, blob)).run).toBeLessThan(LIMITS.ditherRun);
    expect(ditherRun(img(320, 240, () => [150, 140, 120])).run).toBe(0);
  });
  it('speckle flags a dotted band even when its share of the frame is small, and says so', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-dither-'));
    const BAYER = [[0, 2], [3, 1]];
    const w = 1280, h = 720;
    const buf = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = Math.min(1, Math.max(0, (y - 600) / 12));
      const v = (BAYER[y % 2][x % 2] + 0.5) / 4 < t ? 60 : 200;
      buf.set([v, v - 10, v - 30], (y * w + x) * 3);
    }
    const shot = path.join(dir, 'v.png');
    await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toFile(shot);
    const [sp] = (await runChecks({ id: 'v' }, { shot, night: false, golden: false })).filter((c) => c.check === 'speckle');
    expect(sp.value).toBeLessThanOrEqual(LIMITS.speckle);
    expect(sp.ok).toBe(false);
    expect(sp.note).toMatch(/dotted band/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it('flicker: a patch that flips is caught, a one pixel edge shift is not', () => {
    const a = img(100, 100, (x) => (x < 50 ? [40, 40, 40] : [200, 200, 200]));
    const edge = img(100, 100, (x) => (x < 51 ? [40, 40, 40] : [200, 200, 200]));
    const patch = img(100, 100, (x, y) => (x >= 60 && x < 75 && y >= 20 && y < 40 ? [40, 40, 40] : x < 50 ? [40, 40, 40] : [200, 200, 200]));
    expect(flickerShare(a, edge)).toBe(0);
    expect(flickerShare(a, patch)).toBeGreaterThan(0.02);
  });
  it('sheen: a bright grey lower third at night', () => {
    expect(sheenShare(img(64, 64, (x, y) => (y >= 42 ? [190, 190, 195] : [20, 20, 30])))).toBeGreaterThan(0.9);
    expect(sheenShare(img(64, 64, () => [30, 30, 35]))).toBe(0);
    // a warm glossy pool under a lamp is a sheen too; a saturated sodium lamp colour and a dim matte pool are not
    expect(sheenShare(img(64, 64, (x, y) => (y >= 42 ? [235, 200, 150] : [20, 20, 30])))).toBeGreaterThan(0.9);
    expect(sheenShare(img(64, 64, (x, y) => (y >= 42 ? [250, 140, 20] : [20, 20, 30])))).toBe(0);
    expect(sheenShare(img(64, 64, (x, y) => (y >= 42 ? [110, 95, 75] : [20, 20, 30])))).toBe(0);
  });
});
