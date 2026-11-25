// Profile trace checks (P2-339): the camera maths round-trips, the Bichhoo trace stays within 2 percent of the length at
// every marked point on its photos (from the picks alone, no photo needed), the dimension sheet gives a source for each
// number, the body file's profile has the loft's 9 or more stations, and no name or badge text is a real make or model.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { circle3, sideBack, sideCamera, sideProject, traceFront, traceSide } from './profile_trace_lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TRACE = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/reference/cars/suv_bichhoo/trace.json'), 'utf8'));
const BODY = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/bodies/suv_bichhoo.json'), 'utf8'));
const SHEET = { length_m: BODY.sheet.length_m.value, width_m: BODY.sheet.width_m.value, wheelbase_m: BODY.sheet.wheelbase_m.value };

describe('profile trace maths', () => {
  it('circle3 finds the circle through three points', () => {
    const c = circle3({ z: -1, y: 0 }, { z: 0, y: 1 }, { z: 1, y: 0 });
    expect(c.z).toBeCloseTo(0, 9); expect(c.y).toBeCloseTo(0, 9); expect(c.r).toBeCloseTo(1, 9);
  });
  it('a side pick projects back onto itself, on a tilted photo too', () => {
    for (const photo of Object.values(TRACE.side_photos)) {
      const cam = sideCamera(photo, SHEET);
      for (const p of Object.values(photo.points)) {
        const [u, v] = sideProject(cam, sideBack(cam, p), p[2]);
        expect(Math.hypot(u - p[0], v - p[1])).toBeLessThan(1e-6);
      }
    }
  });
  it('the hubs land a wheelbase apart and the tips a length apart', () => {
    for (const photo of Object.values(TRACE.side_photos)) {
      const cam = sideCamera(photo, SHEET);
      const f = sideBack(cam, [...photo.hub_front, 0]), r = sideBack(cam, [...photo.hub_rear, 0]);
      expect(f.z).toBeCloseTo(-SHEET.wheelbase_m / 2, 6); expect(r.z).toBeCloseTo(SHEET.wheelbase_m / 2, 6);
      const n = sideBack(cam, photo.points.nose_tip), t = sideBack(cam, photo.points.tail_tip);
      expect(t.z - n.z).toBeCloseTo(SHEET.length_m, 3);
    }
  });
});

describe('Bichhoo trace (P2-339 criterion 2)', () => {
  const side = traceSide(TRACE, SHEET);
  const front = traceFront(TRACE, SHEET, side.points);
  it('12 or more marked points per side photo, each within 2 percent of the length', () => {
    for (const file of Object.keys(TRACE.side_photos)) {
      const c = side.checks.filter((x) => x.photo === file);
      expect(c.length).toBeGreaterThanOrEqual(12);
      expect(Math.max(...c.map((x) => x.share))).toBeLessThanOrEqual(0.02);
    }
  });
  it('12 marked points on the front photo, each within 2 percent of the length', () => {
    expect(front.checks.length).toBeGreaterThanOrEqual(12);
    expect(Math.max(...front.checks.map((x) => x.share))).toBeLessThanOrEqual(0.02);
  });
  it('the traced rail height is within 2 percent of the sheet height', () => {
    expect(Math.abs(side.points.rail_top_mid.y - BODY.sheet.height_m.value) / BODY.sheet.height_m.value).toBeLessThan(0.02);
  });
});

describe('Bichhoo body file', () => {
  it('the sheet gives every number of criterion 2 with its source', () => {
    for (const k of ['length_m', 'width_m', 'height_m', 'wheelbase_m', 'track_front_m', 'track_rear_m', 'front_overhang_m', 'rear_overhang_m', 'ground_clearance_m', 'tyre']) {
      expect(BODY.sheet[k], k).toBeTruthy();
      expect(String(BODY.sheet[k].source).length, k).toBeGreaterThan(10);
    }
    const s = BODY.sheet;
    expect(s.front_overhang_m.value + s.wheelbase_m.value + s.rear_overhang_m.value).toBeCloseTo(s.length_m.value, 3);
  });
  it('the profile has 9 or more stations, each with its top over its bottom', () => {
    expect(BODY.profile.stations.length).toBeGreaterThanOrEqual(9);
    for (const st of BODY.profile.stations) expect(st.y_top).toBeGreaterThan(st.y_bottom);
    expect(BODY.profile.side.top.length).toBeGreaterThanOrEqual(5);
  });
  it('no name, badge or word mark is a real make or model, or one letter off one', () => {
    const REAL = ['mahindra', 'scorpio', 'scorpion', 'bolero', 'thar', 'xuv', 'tata', 'toyota', 'fortuner', 'innova'];
    const lev = (a, b) => {
      const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
      for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return d[a.length][b.length];
    };
    const text = [BODY.name, BODY.make, BODY.badge.word_mark, BODY.badge.make_mark, BODY.badge.trim_text].join(' ');
    for (const w of text.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 3)) {
      for (const r of REAL) expect(w === r || (r.length >= 4 && lev(w, r) <= 1), `${w} vs ${r}`).toBe(false);
    }
  });
});
