import { describe, expect, it } from 'vitest';
import { edgeSteps, residualSpread } from './shadow_steps.mjs';

// a lit ground (0.7) with a shadow (0.2) under the edge y = y(x), antialiased over one pixel
function image(w, h, edge) {
  const L = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cover = Math.min(1, Math.max(0, y + 0.5 - edge(x)));
    L[y * w + x] = 0.7 * (1 - cover) + 0.2 * cover;
  }
  return L;
}

describe('shadow_steps', () => {
  it('fits a curve exactly: no spread on a parabola', () => {
    const ts = [...Array(11).keys()];
    expect(residualSpread(ts, ts.map((t) => 3 + 0.2 * t - 0.05 * t * t))).toBeLessThan(1e-6);
  });
  it('a smooth slanted edge measures well under a pixel', () => {
    const r = edgeSteps(image(200, 120, (x) => 70 + 0.13 * x), 200, 120, { top: 0.3 });
    expect(r.windows).toBeGreaterThan(10);
    expect(r.p95).toBeLessThan(0.6);
    expect(r.ok).toBe(true);
  });
  it('a staircase edge of 4 px treads measures about its tread and fails', () => {
    const r = edgeSteps(image(200, 120, (x) => 70 + 4 * Math.floor((0.13 * x) / 4) + (x % 31 < 1 ? 0 : 0)), 200, 120, { top: 0.3 });
    expect(r.p95).toBeGreaterThan(2.5);
    expect(r.ok).toBe(false);
  });
});
