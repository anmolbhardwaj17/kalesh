// P2-831: the light calibration readout's pure parts (light_cal_lib.mjs) and its command line.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseLightCalArgs, refsOf, patchCentres, project, sunVector, toLinear, toSrgb, lumaLinear, ratioOf, photoRatio, patchLine, PATCHES, inBand } from './light_cal_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const LD = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/lookdev.json'), 'utf8'));
const CAL = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/light_cal.json'), 'utf8'));

describe('light_cal arguments', () => {
  it('takes --sweep sets, --read-only and --help', () => {
    const o = parseLightCalArgs(['--sweep', '[{"label":"a","sun":0.8,"exposure":0.7}]', '--read-only']);
    expect(o).toMatchObject({ ok: true, readOnly: true });
    expect(o.sweep[0].label).toBe('a');
    expect(parseLightCalArgs(['--help']).help).toBe(true);
  });
  it('refuses a wrong flag and bad sweep sets', () => {
    expect(parseLightCalArgs(['--wat']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep', 'nope']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep', '[{"label":"A b","sun":1}]']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep', '[{"label":"a","sun":-1}]']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep', '[{"label":"a","sky":0}]']).ok).toBe(false);
    expect(parseLightCalArgs(['--sweep', '[{"label":"a","sun_white":1.5}]']).ok).toBe(false);
  });
  it('--help prints the usage and exits 0', () => {
    const r = spawnSync(process.execPath, [path.join(HERE, 'light_cal.mjs'), '--help'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/--sweep/);
  });
});

describe('light_cal stage refs', () => {
  it('mirrors the stage: the grey ball west of a small asset at ball height on the strip, the chart west of it', () => {
    const r = refsOf(LD.stage, -0.11);
    const top = LD.stage.strip.top;
    // west = min(-0.11, -1.35) - refGap
    const west = -1.35 - LD.stage.refGap;
    expect(r.ball[0]).toBeCloseTo(west - 0.2 - 0.5 * (LD.stage.ballD + 0.08), 6);
    expect(r.ball[1]).toBeCloseTo(top + LD.stage.ballY, 6);
    expect(r.ball[2]).toBeCloseTo(LD.stage.refZ, 6);
    expect(r.chart[0]).toBeCloseTo(west - 0.8, 6);
    expect(r.chart[2]).toBeGreaterThan(r.ball[2]);
    // the floor sample is bare grey: south of the kerb, inside the floor
    expect(r.floor[2]).toBeGreaterThan(LD.stage.strip.kerbZ[1]);
    expect(Math.abs(r.floor[2])).toBeLessThan(LD.stage.floorHalf);
    // a wide asset pushes the refs west
    expect(refsOf(LD.stage, -3).ball[0]).toBeLessThan(r.ball[0]);
  });
  it('lays the 24 patches 4 rows of 6, dark skin top left, black bottom right, 0.112 m apart', () => {
    const c = patchCentres([0, 1, 0]);
    expect(c).toHaveLength(24);
    expect(c[0][0]).toBeLessThan(c[5][0]);
    expect(c[0][1]).toBeGreaterThan(c[18][1]);
    expect(c[1][0] - c[0][0]).toBeCloseTo(0.112, 6);
    expect((c[0][1] + c[23][1]) / 2).toBeCloseTo(1, 6);
    expect((c[0][0] + c[23][0]) / 2).toBeCloseTo(0, 6);
  });
});

describe('light_cal projection and maths', () => {
  it('projects the target to the middle, east to the right and up to the top for a camera looking north', () => {
    const pose = { pos: [0, 1, 5], target: [0, 1, 0], fov: 40 };
    const m = project([0, 1, 0], pose, 1280, 720);
    expect(m.x).toBeCloseTo(640, 6);
    expect(m.y).toBeCloseTo(360, 6);
    expect(project([1, 1, 0], pose, 1280, 720).x).toBeGreaterThan(640);
    expect(project([0, 2, 0], pose, 1280, 720).y).toBeLessThan(360);
    expect(project([0, 1, 10], pose, 1280, 720)).toBeNull();
    // the vertical fov: a point at the half angle sits on the top edge
    const top = 5 * Math.tan((20 * Math.PI) / 180);
    expect(project([0, 1 + top, 0], pose, 1280, 720).y).toBeCloseTo(0, 6);
  });
  it('the sun vector is the game frame: azimuth 0 north (-Z), 90 east (+X)', () => {
    expect(sunVector(0, 0)[2]).toBeCloseTo(-1, 6);
    expect(sunVector(90, 0)[0]).toBeCloseTo(1, 6);
    expect(sunVector(10, 90)[1]).toBeCloseTo(1, 6);
  });
  it('sRGB and linear round trip; 18 percent grey is sRGB 118', () => {
    for (const v of [0, 8, 52, 118, 200, 255]) expect(toSrgb(toLinear(v))).toBeCloseTo(v, 6);
    expect(Math.round(toSrgb(0.18))).toBe(118);
    expect(lumaLinear([118, 118, 118])).toBeCloseTo(0.18, 2);
  });
  it('ratios, the photos\' mean in stops, patch lines and bands', () => {
    expect(ratioOf(0.4, 0.1).ratio).toBeCloseTo(4, 6);
    expect(ratioOf(0.4, 0.1).stops).toBeCloseTo(2, 6);
    expect(ratioOf(1, 0).ratio).toBeNull();
    const p = photoRatio([{ sun: 0.8, shade: 0.1 }, { sun: 0.2, shade: 0.1 }, { sun: 0, shade: 0.1 }]);
    expect(p.ratio).toBeCloseTo(4, 6);
    expect(p.min).toBeCloseTo(2, 6);
    expect(p.max).toBeCloseTo(8, 6);
    expect(photoRatio([])).toBeNull();
    const l = patchLine('neutral_5', [122, 122, 121], [102, 100, 98]);
    expect(l.offset).toEqual([-20, -22, -23]);
    expect(l.meanOffset).toBe(-22);
    expect(l.scale).toBeLessThan(1);
    expect(inBand(120, [110, 130])).toBe(true);
    expect(inBand(131, [110, 130])).toBe(false);
  });
});

describe('light_cal data', () => {
  it('gains are positive, the targets are bands, the photo boxes sit inside the frame with sun and shade', () => {
    for (const k of ['sun', 'fill', 'exposure', 'sky']) expect(CAL.gains[k]).toBeGreaterThan(0);
    expect(CAL.targets.ballSunSrgb[0]).toBeLessThan(CAL.targets.ballSunSrgb[1]);
    expect(CAL.targets.shadeRatio[0]).toBeLessThan(CAL.targets.shadeRatio[1]);
    expect(CAL.photos.length).toBeGreaterThanOrEqual(2);
    for (const ph of CAL.photos) {
      for (const b of [ph.sun, ph.shade]) {
        expect(b).toHaveLength(4);
        expect(b[0]).toBeLessThan(b[2]);
        expect(b[1]).toBeLessThan(b[3]);
        for (const v of b) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
    expect(PATCHES.neutral_5[0]).toBe(21);
  });
});
