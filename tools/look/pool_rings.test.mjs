import { describe, expect, it } from 'vitest';
import { maxStep, rings } from './pool_rings.mjs';

// a grey RGB image whose value at a pixel is f(distance in metres from (cx, cy)), k px a metre
function image(w, h, cx, cy, k, f) {
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = Math.round(255 * f(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / k));
      px.set([v, v, v], (y * w + x) * 3);
    }
  return px;
}

describe('pool_rings', () => {
  it('a smooth bell has small steps, a hard-edged disc one big step at its edge', () => {
    const k = 40;
    const smooth = image(400, 400, 200, 200, k, (d) => (d < 3 ? 0.6 * (1 - (d / 3) ** 2) ** 3 : 0) + 0.05);
    const hard = image(400, 400, 200, 200, k, (d) => (d < 2 ? 0.6 : 0.05));
    const a = maxStep(rings(smooth, 400, 400, 3, 200, 200, k, 0.3, 4));
    const b = maxStep(rings(hard, 400, 400, 3, 200, 200, k, 0.3, 4));
    expect(a.step).toBeLessThan(0.08);
    expect(b.step).toBeGreaterThan(0.4);
    expect(b.at).toBeCloseTo(2.0, 1);
  });

  it('leaves out the pixels round the fitting', () => {
    const k = 40;
    // a bright spot 1 m east of the middle, flat elsewhere
    const px = image(400, 400, 240, 200, k, (d) => (d < 0.3 ? 1 : 0.1));
    const kept = maxStep(rings(px, 400, 400, 3, 200, 200, k, 0.3, 2));
    const skipped = maxStep(rings(px, 400, 400, 3, 200, 200, k, 0.3, 2, 240, 200, 0.6 * k));
    expect(kept.step).toBeGreaterThan(0.02);
    expect(skipped.step).toBeLessThan(0.001);
  });
});
