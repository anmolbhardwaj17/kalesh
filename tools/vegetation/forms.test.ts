import { describe, expect, it } from 'vitest';
import { FORMS, WIDEN, assignForms, widthOf } from './forms.ts';

describe('vegetation forms (P2-436)', () => {
  it('gives look-alike neighbours different forms', () => {
    // a row of 12 neem of one size 9 m apart: every one alike
    const row = Array.from({ length: 12 }, (_, i) => ({ k: 0, x: i * 9, z: 0, h: 12, spread: 0.38 }));
    const f = assignForms(row);
    expect(new Set(f).size).toBe(12);
    for (const v of f) expect(v >= 0 && v < FORMS).toBe(true);
  });
  it('is deterministic and leaves unlike plants free to share', () => {
    const items = [{ k: 0, x: 0, z: 0, h: 12, spread: 0.38 }, { k: 1, x: 5, z: 0, h: 12, spread: 0.38 }, { k: 0, x: 10, z: 0, h: 16, spread: 0.38 }];
    expect(assignForms(items)).toEqual(assignForms(items));
  });
  it('keeps twins rare in a dense median of shrubs', () => {
    const items = Array.from({ length: 300 }, (_, i) => ({ k: i % 3, x: (i % 60) * 1.5, z: Math.floor(i / 60) * 1.2, h: 1 + ((i * 37) % 50) / 100, spread: widthOf(i * 1.5, i * 0.7) }));
    const f = assignForms(items);
    let twins = 0;
    items.forEach((a, i) => {
      if (items.some((b, j) => j !== i && b.k === a.k && f[j] === f[i] && Math.abs(b.h / a.h - 1) <= 0.06 && Math.abs(b.spread / a.spread - 1) <= 0.08 && Math.hypot(a.x - b.x, a.z - b.z) < 60)) twins++;
    });
    expect(twins / items.length).toBeLessThan(0.3);
  });
  it('widths stay in range', () => {
    for (let i = 0; i < 50; i++) {
      const w = widthOf(i * 3.1, i * 1.7);
      expect(w).toBeGreaterThanOrEqual(WIDEN[0]);
      expect(w).toBeLessThanOrEqual(WIDEN[1]);
    }
  });
});
