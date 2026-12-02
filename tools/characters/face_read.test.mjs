import { describe, it, expect } from 'vitest';
import { faceReadOf, sharpness, FLOOR } from './face_read.mjs';

describe('face read (P2-782)', () => {
  it('finds the FACE READ record in a verify report', () => {
    const rec = { viewport: [1600, 900], fov: 38, reads: [{ name: 'face_look_sun_2m_tone_3', people: [] }] };
    const report = JSON.stringify({ scenarios: [{ log: [`FACE READ ${JSON.stringify(rec)}`] }] });
    expect(faceReadOf(report)).toEqual(rec);
    expect(faceReadOf(JSON.stringify({ x: 1 }))).toBeNull();
  });
  it('reads a sharp checker higher than a flat patch', () => {
    const w = 16, h = 16, ch = 3;
    const flat = Buffer.alloc(w * h * ch, 128);
    const check = Buffer.alloc(w * h * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) check.fill((x + y) % 2 ? 255 : 0, (y * w + x) * ch, (y * w + x + 1) * ch);
    expect(sharpness(flat, w, h, ch, 8, 8, 4)).toBe(0);
    expect(sharpness(check, w, h, ch, 8, 8, 4)).toBeGreaterThan(100);
  });
  it('keeps the shade floor under the sun floor', () => {
    expect(FLOOR.shade).toBeLessThan(FLOOR.sun);
  });
});
