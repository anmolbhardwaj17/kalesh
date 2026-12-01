import { describe, expect, it } from 'vitest';
import { framesOf } from './lifevideo.mjs';

describe('lifevideo framesOf (P2-730)', () => {
  it('keeps only the numbered frames of one tag, in order', () => {
    const files = ['life_after_002.png', 'life_after_000.png', 'life_after_gaze_a.png', 'life_before_000.png', 'life_after_001.png', 'other.png'];
    expect(framesOf(files, 'after')).toEqual(['life_after_000.png', 'life_after_001.png', 'life_after_002.png']);
    expect(framesOf(files, 'before')).toEqual(['life_before_000.png']);
  });
});
