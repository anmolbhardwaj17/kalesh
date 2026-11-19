// The sheet's stale score check (P2-155 round 2): a sheet never shows the score of an older build.
import { describe, it, expect } from 'vitest';
import { staleScore } from './sheet.mjs';

const rec = (o) => ({ scores: { shape: 7 }, average: 7, ...o });

describe('staleScore', () => {
  it('is stale when the definition changed after a timed score', () => {
    expect(staleScore(rec({ source: { at: '2026-11-18T07:12:14Z' } }), '2026-11-18T22:40:00Z')).toBe(true);
    expect(staleScore(rec({ at: '2026-11-18T23:00:00Z' }), '2026-11-18T22:40:00Z')).toBe(false);
  });
  it('compares days for a score with a day only (a same day change counts as scored)', () => {
    const later = new Date(2026, 10, 19, 4, 30).toISOString();
    const same = new Date(2026, 10, 18, 20, 0).toISOString();
    expect(staleScore(rec({ date: '2026-11-18' }), later)).toBe(true);
    expect(staleScore(rec({ date: '2026-11-18' }), same)).toBe(false);
  });
  it('is never stale without a score or a change time', () => {
    expect(staleScore(null, '2026-11-19T00:00:00Z')).toBe(false);
    expect(staleScore({ date: '2026-11-01' }, '2026-11-19T00:00:00Z')).toBe(false);
    expect(staleScore(rec({ date: '2026-11-01' }), null)).toBe(false);
    expect(staleScore(rec({ date: '2026-11-01' }), 'not a time')).toBe(false);
  });
});
