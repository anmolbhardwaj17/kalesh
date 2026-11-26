// P2-431: the pure measures of the grade by region (tools/look/grade_regions.mjs).
import { describe, it, expect } from 'vitest';
import { hsv, hueGap, regionOf, summary, duskCheck } from './grade_regions.mjs';

describe('grade_regions', () => {
  it('hsv gives the hue in degrees, saturation and value', () => {
    expect(hsv(1, 0, 0)[0]).toBe(0);
    expect(hsv(0, 1, 0)[0]).toBeCloseTo(120);
    expect(hsv(0, 0, 1)[0]).toBeCloseTo(240);
    expect(hsv(0.5, 0.5, 0.5)).toEqual([-1, 0, 0.5]);
    const [h, s, v] = hsv(0.42, 0.46, 0.51);
    expect(h).toBeCloseTo(213.3, 0);
    expect(s).toBeCloseTo(0.176, 2);
    expect(v).toBe(0.51);
  });

  it('hueGap takes the short way round the circle', () => {
    expect(hueGap(350, 10)).toBe(20);
    expect(hueGap(10, 350)).toBe(20);
    expect(hueGap(213, 23)).toBe(170);
  });

  it('regionOf reads the flat colours of the region view', () => {
    expect(regionOf(0, 0, 0)).toBe('sky');
    expect(regionOf(255, 0, 0)).toBe('walls');
    expect(regionOf(0, 255, 0)).toBe('ground');
    expect(regionOf(0, 0, 255)).toBe('under');
    expect(regionOf(255, 255, 255)).toBe('trees');
    expect(regionOf(128, 128, 0)).toBe(null);
  });

  it('summary takes the hue of the mean colour', () => {
    const a = { n: 2, r: 0.8 + 0.4, g: 0.4 + 0.2, b: 0.2 + 0.1, s: 0, v: 0 };
    const m = summary(a, 4);
    expect(m.share).toBe(0.5);
    expect(m.hue).toBeCloseTo(20, 0);
  });

  it('duskCheck wants a 20 degree gap and every region within 12 degrees of the photo', () => {
    const ref = { sky: { hue: 213 }, walls: { hue: 23 }, ground: { hue: 27 } };
    const r = (hue, share = 0.2) => ({ hue, share });
    expect(duskCheck({ sky: r(220), walls: r(20), ground: r(30) }, ref).ok).toBe(true);
    // one pink frame: every region near 350
    const pink = duskCheck({ sky: r(350), walls: r(5), ground: r(10) }, ref);
    expect(pink.ok).toBe(false);
    expect(pink.gap).toBe(20);
    // a region the view does not show is left out
    const noSky = duskCheck({ sky: r(220, 0), walls: r(20), ground: r(25) }, ref);
    expect(noSky.regions).toEqual(['walls', 'ground']);
    expect(noSky.ok).toBe(false);
  });
});
