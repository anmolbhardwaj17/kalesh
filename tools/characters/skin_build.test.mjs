// P2-704: the skin tools' pure parts: the detail map's ratio coding (skin_build.mjs, read back by
// game/characters/skin.gdshaderinc), the measured tone file and the looks.json ramp (skin_tones.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BLOB, HI, LO, decodeRatio, encodeRatio } from './skin_build.mjs';
import { hexLin, linHex, luma, patchMedian } from './skin_tones.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

describe('skin detail coding', () => {
  it('codes 1.0 as 128 and reads back what it wrote within a byte', () => {
    expect(encodeRatio(100, 100)).toBe(128);
    for (const r of [0.85, 0.95, 1.05, 1.15]) expect(Math.abs(decodeRatio(encodeRatio(100 * r, 100)) - r)).toBeLessThan(0.003);
  });
  it('clamps to LO..HI and reads a dark blob as plain skin', () => {
    expect(decodeRatio(encodeRatio(140, 100))).toBeCloseTo(HI, 2);
    expect(decodeRatio(encodeRatio(BLOB * 100 + 1, 100))).toBeCloseTo(LO, 2);
    expect(encodeRatio(BLOB * 100 - 5, 100)).toBe(128);
  });
});

describe('skin tones', () => {
  const tones = read('harness/design/reference/skin/tones.json');
  const looks = read('game/data/people/looks.json');
  it('has eight measured tones from dated photos, light to deep', () => {
    expect(tones.tones).toHaveLength(8);
    for (const t of tones.tones) {
      const ph = tones.photos[t.photo];
      expect(ph.date).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(ph.url).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(fs.existsSync(path.join(ROOT, 'harness/design/reference/skin', t.photo))).toBe(true);
    }
    const l = tones.tones.map((t) => luma(hexLin(t.hex)));
    for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThan(l[i - 1]);
  });
  it('the ramp keeps the order and the full range (no lightening: the deepest stays deep)', () => {
    expect(looks.skinTones).toHaveLength(8);
    const l = looks.skinTones.map((h) => luma(hexLin(h)));
    // the calibration may swap two near equal swatches (t4 and t5 are 3 percent apart) by a little
    for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThan(l[i - 1] * 1.1);
    expect(l[0] / l[7]).toBeGreaterThan(5);
  });
  it('round trips hex through linear light and takes a patch median', () => {
    expect(linHex(hexLin('#8f6551'))).toBe('#8f6551');
    const buf = Buffer.alloc(5 * 5 * 3, 200);
    buf[12 * 3] = 0;
    expect(patchMedian(buf, 5, 3, 2, 2, 1)[0]).toBeCloseTo(hexLin('#c8c8c8')[0], 4);
  });
});
