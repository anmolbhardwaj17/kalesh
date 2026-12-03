// Wear strengths from the dated photos (P2-1000): the pure parts of tools/assets/wear_photo.mjs.
import { describe, it, expect } from 'vitest';
import { srgbToLin, linToSrgb, hexToLin, linToHex, hsv, keep, boxMean, coverFrom, satOf, fadeFrom, boxHeight, veilLine, gainTo } from './wear_photo.mjs';

describe('wear_photo', () => {
  it('sRGB and linear round trip; hex both ways', () => {
    for (const v of [0, 0.02, 0.2, 0.5, 1]) expect(linToSrgb(srgbToLin(v))).toBeCloseTo(v, 6);
    expect(linToHex(hexToLin('#c4372a'))).toBe('#c4372a');
  });

  it('the pixel filters: red paint, dusty red, light paint, dark iron', () => {
    expect(hsv(255, 0, 0).h).toBe(0);
    expect(keep('red', 200, 60, 50)).toBe(true);
    expect(keep('red', 150, 130, 120)).toBe(false);
    expect(keep('redish', 170, 100, 85)).toBe(true);
    expect(keep('light', 185, 176, 168)).toBe(true);
    expect(keep('light', 200, 60, 50)).toBe(false);
    expect(keep('dark', 60, 55, 50)).toBe(true);
    expect(keep('any', 1, 2, 3)).toBe(true);
  });

  it('the box mean is the mean in linear light of the kept pixels', () => {
    const data = new Uint8Array([255, 0, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0]); // 2 x 2: red, black / red, black
    const all = boxMean({ data, width: 2, height: 2 }, [0, 0, 1, 1]);
    expect(all.n).toBe(4);
    expect(all.lin[0]).toBeCloseTo(0.5, 6);
    const reds = boxMean({ data, width: 2, height: 2 }, [0, 0, 1, 1], 'red');
    expect(reds.n).toBe(2);
    expect(reds.lin).toEqual([1, 0, 0]);
  });

  it('the cover solves foot = paint (1 - s) + dust s, clamped', () => {
    const p = [0.6, 0.1, 0.08]; const d = [0.3, 0.25, 0.2];
    const f = p.map((v, i) => v * 0.7 + d[i] * 0.3);
    expect(coverFrom(p, f, d)).toBeCloseTo(0.3, 6);
    expect(coverFrom(p, p, d)).toBe(0);
    expect(coverFrom(p, [5, 5, 5], d)).toBeLessThanOrEqual(1);
    expect(coverFrom(p, f, p)).toBe(0);
  });

  it('the fade takes the kit saturation to the photo one; none when the photo is as saturated', () => {
    expect(satOf([1, 0, 0])).toBe(1);
    expect(fadeFrom('#c4372a', hexToLin('#c4372a'))).toBeCloseTo(0, 6);
    expect(fadeFrom('#a3322a', hexToLin('#89524b'))).toBeCloseTo(0.65, 2);
    expect(fadeFrom('#808080', hexToLin('#ff0000'))).toBe(0);
  });

  // P2-1001: veil, tyre rubber, green thela paint
  it('the green and rubber filters: a thela green, rubber on red plastic but not the red in shade', () => {
    expect(keep('green', 58, 84, 76)).toBe(true);
    expect(keep('green', 201, 162, 51)).toBe(false);
    expect(keep('rubber', 79, 60, 53)).toBe(true);
    expect(keep('rubber', 85, 20, 15)).toBe(false);
    expect(keep('rubber', 160, 150, 140)).toBe(false);
  });

  it('the box share is the kept share of all pixels', () => {
    const data = Buffer.from([0, 0, 0, 255, 255, 255, 0, 0, 0, 255, 255, 255]);
    const m = boxMean({ data, width: 2, height: 2, channels: 3 }, [0, 0, 1, 1], 'dark');
    expect(m.share).toBe(0.5);
  });

  it('a box height is its centre over the foot on the prop height; the veil a line through two covers', () => {
    expect(boxHeight([0, 0.598, 1, 0.614], [0.408, 0.66, 0.75])).toBeCloseTo(0.161, 3);
    const v = veilLine(0.16, 0.35, 0.37, 0);
    expect(v.veil0 + v.veil_k * 0.16).toBeCloseTo(0.35, 2);
    expect(v.veil0 + v.veil_k * 0.37).toBeCloseTo(0, 2);
  });

  it('the paint gain lands on the photo colour (abs) or on its hue at the base luminance (hue)', () => {
    const base = hexToLin('#a12d25'); const photo = hexToLin('#89524b');
    const abs = gainTo(base, photo, 'abs');
    expect(linToHex(base.map((v, i) => v * abs[i]))).toBe('#89524b');
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const g = hexToLin('#2a5e3c'); const hue = gainTo(g, hexToLin('#3a544c'), 'hue');
    const out = g.map((v, i) => v * hue[i]);
    expect(lum(out)).toBeCloseTo(lum(g), 3);
    expect(satOf(out)).toBeCloseTo(satOf(hexToLin('#3a544c')), 2);
  });
});
