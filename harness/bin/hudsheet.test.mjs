// P2-1116: the HUD side by side sheet tool (harness/bin/hudsheet.mjs): row parsing, crop clamping, the row layout and
// one real sheet from two generated images.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { parseRow, parseSide, clampBox, layoutRow, makeSheet, sideKind, PAD, GAP } from './hudsheet.mjs';

describe('hudsheet', () => {
  it('parses a row with and without crop boxes', () => {
    const r = parseRow('a/ours.png@10,20,300,100=b/ref.png');
    expect(r.ours).toEqual({ file: 'a/ours.png', box: { left: 10, top: 20, width: 300, height: 100 } });
    expect(r.ref).toEqual({ file: 'b/ref.png', box: null });
    expect(() => parseRow('no-equals.png')).toThrow(/OURS/);
    expect(() => parseSide('x.png@1,2,3')).toThrow(/crop box/);
    expect(() => parseSide('x.png@1,2,0,4')).toThrow(/crop box/);
  });

  it('names the right side reference only for a reference image (P2-1123)', () => {
    expect(sideKind('harness/design/reference/hud_owner_2026-12-10/wanted_ammo_weapon.png')).toBe('reference');
    expect(sideKind('harness/reports/shots/gp_hud_weapon_lathi_night.png')).toBe('ours');
  });

  it('clamps a crop box inside the image', () => {
    expect(clampBox(null, 100, 50)).toEqual({ left: 0, top: 0, width: 100, height: 50 });
    expect(clampBox({ left: 90, top: 40, width: 50, height: 50 }, 100, 50)).toEqual({ left: 90, top: 40, width: 10, height: 10 });
  });

  it('lays a pair at one height filling the width', () => {
    const L = layoutRow({ width: 400, height: 200 }, { width: 200, height: 200 }, 1600);
    expect(L.a.h).toBe(L.b.h);
    expect(Math.abs(L.a.w + L.b.w + GAP + 2 * PAD - 1600)).toBeLessThanOrEqual(2);
    expect(L.a.w / L.a.h).toBeCloseTo(2, 1);
  });

  it('writes a sheet about 1600 px wide', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudsheet-'));
    const a = path.join(dir, 'a.png');
    const b = path.join(dir, 'b.png');
    await sharp({ create: { width: 640, height: 360, channels: 3, background: { r: 200, g: 40, b: 40 } } }).png().toFile(a);
    await sharp({ create: { width: 300, height: 400, channels: 3, background: { r: 40, g: 40, b: 200 } } }).png().toFile(b);
    const out = path.join(dir, 'sheet.png');
    const r = await makeSheet({ rows: [parseRow(`${a}@0,0,320,180=${b}`), parseRow(`${a}=${b}@0,0,300,200`)], out, title: 'test' });
    const m = await sharp(out).metadata();
    expect(m.width).toBe(1600);
    expect(m.height).toBe(r.height);
    // the left crop is red, the right is blue
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => data.slice((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3);
    expect(px(PAD + 20, 100)[0]).toBeGreaterThan(150);
    expect(px(1600 - PAD - 20, 100)[2]).toBeGreaterThan(150);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
