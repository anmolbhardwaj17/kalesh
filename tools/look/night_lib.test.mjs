// P2-430: the pure measures of the night checks (tools/look/night_lib.mjs).
import { describe, it, expect } from 'vitest';
import { luma, patch, crownLuma, wallGradient } from './night_lib.mjs';

/** A w x h RGB image filled by fn(x, y) -> [r, g, b]. */
function img(w, h, fn) {
  const a = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(fn(x, y), (y * w + x) * 3);
  return a;
}

describe('night_lib', () => {
  it('reads display luma and a patch mean', () => {
    expect(luma(255, 255, 255)).toBeCloseTo(1, 5);
    expect(luma(0, 0, 0)).toBe(0);
    const a = img(10, 10, () => [128, 128, 128]);
    expect(patch(a, 10, 10, 5, 5)[0]).toBeCloseTo(128 / 255, 3);
  });

  it('finds the bright green crown pixels over the eye line only', () => {
    // a bright green blob high up, a brighter green auto low down (left out), grey elsewhere
    const a = img(40, 40, (x, y) => (y < 10 && x < 10 ? [60, 200, 60] : y > 30 ? [40, 250, 40] : [50, 50, 50]));
    const c = crownLuma(a, 40, 40);
    expect(c.pixels).toBe(100);
    expect(c.max).toBeCloseTo(luma(60, 200, 60), 3);
  });

  it('measures a wall lit from its foot: base brighter than the top', () => {
    // sky over rows 0 to 9, a warm wall from row 10 to 49 brightening toward its foot, ground under it
    const a = img(40, 60, (x, y) => {
      if (y < 10) return [20, 20, 40];
      if (y < 50) {
        const t = (y - 10) / 40;
        const v = 60 + t * 120;
        return [v, v * 0.55, v * 0.4];
      }
      return [30, 30, 30];
    });
    const g = wallGradient(a, 40, 60, [0, 59]);
    expect(g.columns).toBeGreaterThan(10);
    expect(g.baseOverTop).toBeGreaterThan(1.3);
    expect(g.saturation).toBeGreaterThan(0.4);
    expect(g.saturation).toBeLessThan(0.7);
  });
});
