import { describe, expect, it } from 'vitest';
import { crimeLut, cleanLut, LUT_NAMES, gradeArgs } from './grade.mjs';

describe('grade', () => {
  it('writes valid LUTs that crush the blacks', () => {
    for (const lut of [crimeLut(9), cleanLut(9)]) {
      const rows = lut.trim().split('\n').filter((l) => /^[\d.]+ [\d.]+ [\d.]+$/.test(l));
      expect(rows.length).toBe(729);
    }
    const first = crimeLut(9).trim().split('\n')[2].split(' ').map(Number);
    expect(Math.max(...first)).toBeLessThan(0.06); // black stays near black (a faint red brown)
  });
  it('names the two grades and builds the ffmpeg arguments of one', () => {
    expect(LUT_NAMES).toEqual(['crime', 'clean']);
    expect(gradeArgs('in.mp4', '/c/clean.cube', 'out.mp4')).toEqual(expect.arrayContaining(['-i', 'in.mp4', "lut3d=file='/c/clean.cube':interp=tetrahedral", 'out.mp4']));
    expect(gradeArgs('in.mp4', null, 'out.mp4')).toContain('null');
  });
});
