// P2-084: the board's scripted image checks on synthetic pictures.
import { describe, it, expect } from 'vitest';
import { warmShare, flatShare, speckleShare, flickerShare, sheenShare } from './autocheck.mjs';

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
  });
});
