import { describe, expect, it } from 'vitest';
import { pairCheck, TOLERANCE } from './skin_tones.mjs';

// P2-793: skin_tones.mjs judges the P2-782 basis (male against female lit cheek per tone), not the retired swatches
describe('skin_tones pairCheck', () => {
  it('passes when every tone draws within 10 percent on both sexes', () => {
    const r = pairCheck([{ i: 0, male: 0.3, female: 0.31 }, { i: 1, male: 0.2, female: 0.19 }]);
    expect(r.pass).toBe(true);
    expect(r.rows[0].gapPct).toBeCloseTo(3.3, 1);
    expect(r.worstPct).toBeCloseTo(5.1, 1);
  });
  it('fails a tone whose faces are over 10 percent apart, whatever the swatch', () => {
    const r = pairCheck([{ i: 0, male: 0.3, female: 0.3 }, { i: 5, male: 0.1, female: 0.13 }]);
    expect(r.pass).toBe(false);
    expect(r.worstPct).toBeGreaterThan(TOLERANCE * 100);
  });
  it('the gap is symmetric and taken over the pair mean', () => {
    expect(pairCheck([{ i: 0, male: 0.2, female: 0.22 }]).worstPct).toBe(pairCheck([{ i: 0, male: 0.22, female: 0.2 }]).worstPct);
    expect(pairCheck([{ i: 0, male: 0.2, female: 0.22 }]).worstPct).toBeCloseTo(9.5, 1);
  });
  it('an empty read or a black face never passes', () => {
    expect(pairCheck([]).pass).toBe(false);
    expect(pairCheck([{ i: 0, male: 0, female: 0 }]).pass).toBe(false);
  });
});
