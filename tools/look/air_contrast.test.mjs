import { describe, it, expect } from 'vitest';
import { rowDistance, bandRows, bandContrast, pitchOf, luma } from './air_contrast_lib.mjs';

describe('air contrast (P2-833)', () => {
  it('the centre row of a camera looking down 45 deg meets the ground h m out', () => {
    expect(rowDistance(49.5, 100, 70, Math.PI / 4, 70)).toBeCloseTo(70, 3);
  });
  it('rows above the horizon have no ground, rows lower down are nearer', () => {
    const p = (20 * Math.PI) / 180;
    expect(rowDistance(0, 720, 70, p, 70)).toBe(Infinity);
    expect(rowDistance(700, 720, 70, p, 70)).toBeLessThan(rowDistance(400, 720, 70, p, 70));
  });
  it('the far band sits between the horizon and the 300 m line', () => {
    const p = pitchOf(70, 11.5, 80);
    const [y0, y1] = bandRows(720, 70, p, 70, 300);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(rowDistance(y0, 720, 70, p, 70)).toBeLessThanOrEqual(4000);
    expect(y1).toBeGreaterThan(y0);
    expect(rowDistance(y1 - 1, 720, 70, p, 70)).toBeGreaterThanOrEqual(300);
    expect(rowDistance(y1, 720, 70, p, 70)).toBeLessThan(300);
  });
  it('a flat band has no contrast, a checker band has', () => {
    const w = 16, h = 16, flat = new Uint8Array(w * h * 3).fill(128);
    expect(bandContrast(flat, w, 3, 0, h).rms).toBeCloseTo(0, 6);
    const ch = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ch.fill((x + y) % 2 ? 255 : 0, (y * w + x) * 3, (y * w + x) * 3 + 3);
    const c = bandContrast(ch, w, 3, 0, h);
    expect(c.rms).toBeCloseTo(0.5, 3);
    expect(c.local).toBeCloseTo(0.5, 3);
    expect(luma(255, 255, 255)).toBeCloseTo(1, 6);
  });
});
