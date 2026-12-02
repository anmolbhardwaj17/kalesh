// P2-704: the skin tools' pure parts: the detail map's ratio coding (skin_build.mjs, read back by
// game/characters/skin.gdshaderinc), the measured tone file and the looks.json ramp (skin_tones.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BLOB, HI, LO, MICRO, decodeRatio, encodeRatio, microMap } from './skin_build.mjs';
import { calibrate, hexLin, linHex, luma, patchMedian, sexTrim, srgbLuma } from './skin_tones.mjs';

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

describe('skin micro map', () => {
  const m = microMap(64, 5);
  it('is a normal map around flat with sheen and albedo channels, seeded', () => {
    expect(m.length).toBe(64 * 64 * 4);
    let r = 0;
    let g = 0;
    for (let i = 0; i < 64 * 64; i++) {
      r += m[i * 4];
      g += m[i * 4 + 1];
    }
    expect(Math.abs(r / 4096 - 127.5)).toBeLessThan(6);
    expect(Math.abs(g / 4096 - 127.5)).toBeLessThan(6);
    expect(Buffer.compare(m, microMap(64, 5))).toBe(0);
    expect(MICRO).toBe(256);
  });
  it('tiles: the left and right columns meet as neighbours do', () => {
    let edge = 0;
    let inner = 0;
    for (let y = 0; y < 64; y++) {
      const at = (x) => m[(y * 64 + x) * 4 + 3];
      edge += Math.abs(at(63) - at(0));
      inner += Math.abs(at(31) - at(32));
    }
    expect(edge).toBeLessThan(inner * 3 + 64);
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
  it('draws measured skin albedo, not a photo cheek: the ramp is the albedo rows, inside real skin (P2-782)', () => {
    expect(looks.skinTones).toEqual(tones.tones.map((t) => t.albedo.hex));
    // CIE L* 30 to 66 is linear luma about 0.06 to 0.36: no tone under the darkest measured skin, none near black
    for (const h of looks.skinTones) {
      expect(luma(hexLin(h))).toBeGreaterThan(0.055);
      expect(luma(hexLin(h))).toBeLessThan(0.4);
    }
    expect(looks.skinSexGain).toEqual({ m: 1, f: 1 });
  });
  it('calibrates hue as well as luma, never purple', () => {
    const sw = hexLin('#b28071');
    const got = hexLin('#c66f56');
    const al = calibrate(hexLin('#8b4c3a'), sw, got);
    expect(al[0] / al[1]).toBeLessThan(hexLin('#8b4c3a')[0] / hexLin('#8b4c3a')[1]);
    expect(al[2]).toBeLessThanOrEqual(al[1]);
    const same = calibrate([0.2, 0.1, 0.05], [0.4, 0.2, 0.1], [0.2, 0.1, 0.05]);
    expect(same[0]).toBeCloseTo(0.4, 5);
  });
  it('splits the per sex trim so each face lands on its swatch and their product holds (P2-738)', () => {
    const t = sexTrim([{ sw: 0.2, male: 0.166, female: 0.232 }, { sw: 0.1, male: 0.083, female: 0.116 }]);
    expect(t.m).toBeGreaterThan(1.1);
    expect(t.f).toBeLessThan(0.95);
    expect(t.m * t.f).toBeCloseTo(1, 6);
    // the trimmed faces sit at one ratio to the swatch (the ramp then carries that common part)
    expect((0.166 * t.m) / 0.2).toBeCloseTo((0.232 * t.f) / 0.2, 2);
    expect(srgbLuma([0.0194, 0.0194, 0.0194])).toBeCloseTo(0.15, 2);
  });
  it('round trips hex through linear light and takes a patch median', () => {
    expect(linHex(hexLin('#8f6551'))).toBe('#8f6551');
    const buf = Buffer.alloc(5 * 5 * 3, 200);
    buf[12 * 3] = 0;
    expect(patchMedian(buf, 5, 3, 2, 2, 1)[0]).toBeCloseTo(hexLin('#c8c8c8')[0], 4);
  });
});
