import { describe, expect, it } from 'vitest';
import { edgeSteps, residualSpread, texelSteps } from './shadow_steps.mjs';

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
  it('--rise: the same 4 px staircase inside a 6 px soft ramp is not a visible step, a hard one still is', () => {
    const stair = (x) => 70 + 4 * Math.floor((0.13 * x) / 4);
    const soft = new Float32Array(200 * 120);
    for (let y = 0; y < 120; y++) for (let x = 0; x < 200; x++) {
      const cover = Math.min(1, Math.max(0, (y + 0.5 - stair(x)) / 6 + 0.5));
      soft[y * 200 + x] = 0.7 * (1 - cover) + 0.2 * cover;
    }
    const s = edgeSteps(soft, 200, 120, { top: 0.3, rise: true });
    const h = edgeSteps(image(200, 120, stair), 200, 120, { top: 0.3, rise: true });
    expect(s.riseP50).toBeGreaterThan(2);
    expect(s.p95).toBeLessThan(2);
    expect(h.p95).toBeGreaterThan(2);
  });
  it('texelSteps: the shadow texel on screen halves with twice the atlas and grows with the shadow reach', () => {
    const pose = { cam: [0, 1.7, 0], target: [0, 1.2, -40], ground: 0, fov: 70, size: [1280, 720] };
    const sun = { azimuth: 235, elevation: 52 };
    const a = texelSteps(pose, sun, { distance: 240, splits: [0.03, 0.09, 0.28], atlas: 4096 }, { every: 8 });
    const b = texelSteps(pose, sun, { distance: 240, splits: [0.03, 0.09, 0.28], atlas: 8192 }, { every: 8 });
    const c = texelSteps(pose, sun, { distance: 120, splits: [0.03, 0.09, 0.28], atlas: 8192 }, { every: 8 });
    expect(a.pixels).toBeGreaterThan(100000);
    expect(b.max).toBeCloseTo(a.max / 2, 1);
    expect(c.perSplit[0].texelM).toBeLessThan(b.perSplit[0].texelM);
    expect(a.perSplit).toHaveLength(4);
    expect(a.ok).toBe(false);
  });
  it('texelSteps: a lower sun stretches the texel along the ground', () => {
    const pose = { cam: [0, 1.7, 0], target: [0, 1.2, -40], ground: 0, fov: 70, size: [1280, 720] };
    const sh = { distance: 240, splits: [0.03, 0.09, 0.28], atlas: 8192 };
    expect(texelSteps(pose, { azimuth: 180, elevation: 20 }, sh, { every: 8 }).max).toBeGreaterThan(texelSteps(pose, { azimuth: 180, elevation: 70 }, sh, { every: 8 }).max);
  });
});
