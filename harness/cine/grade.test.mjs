import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lutTexts, LOOKS_DIR } from '../film/style/looks/make_luts.mjs';
import { readLook } from '../../cutroom/src/finish.mjs';
import { sampleCube } from '../../cutroom/src/lut.mjs';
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
  it('the Kalesh look files carry these two LUTs unchanged and pass the cutroom look check', () => {
    for (const [id, text] of Object.entries(lutTexts())) {
      expect(fs.readFileSync(path.join(LOOKS_DIR, `${id}.cube`), 'utf8'), `${id}.cube drifted: node harness/film/style/looks/make_luts.mjs`).toBe(text);
      const look = readLook(path.dirname(LOOKS_DIR), id);
      expect(look.errors, id).toEqual([]);
      expect(look.lut.size).toBe(33);
    }
    const crime = readLook(path.dirname(LOOKS_DIR), 'crime').lut;
    expect(Math.max(...sampleCube(crime, [0, 0, 0]))).toBeLessThan(0.06); // black stays near black
  });
});
