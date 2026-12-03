// P2-822: the CP trial file (harness/data/trial/cp_trial.json) and the sheet layout of harness/bin/trial.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { arcLength, bearingOf, boxWorld, inBox, kmToWorld, polar, sheetLayout, shootParams, targetFrames } from './trial.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const T = read('harness/data/trial/cp_trial.json');
const GOLDEN = { x: [0.66, 0.74], y: [4.62, 4.8] };

describe('cp_trial.json', () => {
  const box = boxWorld(T);
  it('maps the box to world metres (x = km * 1000 + 621.6, z = -km * 1000 + 467.2)', () => {
    expect(box).toEqual({ x: [-518.4, -418.4], z: [-1842.8, -1732.8] });
    expect(kmToWorld(T.centre.km, T.offset).map((v, i) => Math.abs(v - T.centre.world[i]) < 1)).toEqual([true, true]);
  });
  it('has the five trial views plus cp01_colonnade, every eye inside the box', () => {
    const names = T.views.map((v) => v.name);
    for (const n of ['cp_trial_front_3m', 'cp_trial_front_10m', 'cp_trial_walk', 'cp_trial_band', 'cp_trial_air70', 'cp01_colonnade']) expect(names).toContain(n);
    for (const v of T.views) expect(inBox(v.eye, box), `${v.name} ${v.eye}`).toBe(true);
  });
  it('keeps cp01_colonnade at its zone_views.json pose', () => {
    const zv = read('harness/data/zone_views.json')['CP-01'].views.find((v) => v[0] === 'cp01_colonnade');
    const v = T.views.find((x) => x.name === 'cp01_colonnade');
    expect(v.eye).toEqual([zv[1], zv[2]]);
    expect(v.h).toBe(zv[4]);
    const hd = (((Math.atan2(v.target[0] - v.eye[0], -(v.target[1] - v.eye[1])) * 180) / Math.PI) + 360) % 360;
    expect(Math.abs(hd - zv[3])).toBeLessThan(0.5);
  });
  it('stands the views where their names say: 3 and 10 m before the face, under the colonnade, the air view 70 m up', () => {
    const at = (n) => bearingOf(T.centre.world, T.views.find((v) => v.name === n).eye);
    const face = T.arc.r_m;
    expect(Math.abs(face - at('cp_trial_front_3m').r - 3)).toBeLessThan(0.3);
    expect(Math.abs(face - at('cp_trial_front_10m').r - 10)).toBeLessThan(0.3);
    const w = at('cp_trial_walk');
    expect(w.r).toBeGreaterThan(T.section.colonnade_walk[0]);
    expect(w.r).toBeLessThan(T.section.colonnade_walk[1]);
    expect(T.views.find((v) => v.name === 'cp_trial_walk').h).toBe(1.6);
    expect(T.views.find((v) => v.name === 'cp_trial_air70').h).toBe(70);
    const b = at('cp_trial_band').r;
    expect(b).toBeGreaterThan(T.section.carriageway[1]);
    expect(b).toBeLessThan(face);
  });
  it('has a front arc of 35 to 45 m on block A, centred on the bearing of cp01_colonnade', () => {
    const L = arcLength(T.arc);
    expect(L).toBeGreaterThanOrEqual(35);
    expect(L).toBeLessThanOrEqual(45);
    const c = bearingOf(T.centre.world, T.views.find((v) => v.name === 'cp01_colonnade').eye);
    expect(Math.abs((T.arc.a0 + T.arc.a1) / 2 - c.bearing)).toBeLessThan(0.05);
    expect(Math.abs(T.arc.bearing_deg - c.bearing)).toBeLessThan(0.05);
    expect(T.arc.a0).toBeGreaterThanOrEqual(T.block.sector.a0);
    expect(T.arc.a1).toBeLessThanOrEqual(T.block.sector.a1);
    expect(T.arc.r_m).toBe(T.block.sector.r0);
    expect(T.block.letter).toBe('A');
    const ends = [polar(T.centre.world, T.arc.r_m, T.arc.a0), polar(T.centre.world, T.arc.r_m, T.arc.a1)];
    ends.forEach((e, i) => e.forEach((v, k) => expect(Math.abs(v - T.arc.ends_world[i][k])).toBeLessThan(0.2)));
    for (const e of ends) expect(inBox(e, box)).toBe(true);
  });
  it('lies outside the golden corridor', () => {
    expect(T.box_km.x[1] < GOLDEN.x[0] || T.box_km.x[0] > GOLDEN.x[1] || T.box_km.y[1] < GOLDEN.y[0] || T.box_km.y[0] > GOLDEN.y[1]).toBe(true);
  });
  it('shoots the five views at 15:00, 19:30 and 22:00, the air view by day only', () => {
    expect(T.hours.map((h) => h.hour)).toEqual([15, 19.5, 22]);
    expect(T.hours[0].views).toContain('cp_trial_air70');
    for (const h of T.hours.slice(1)) expect(h.views).not.toContain('cp_trial_air70');
    for (const h of T.hours) for (const n of h.views) expect(T.views.some((v) => v.name === n)).toBe(true);
    expect(shootParams(T).views).toHaveLength(T.views.length);
  });
  it('lists 5 to 10 before faults, each against a dated photo of its target board entry', () => {
    const frames = Object.values(targetFrames(read(T.target.board), T.target.entry)).flat();
    const photos = new Map(frames.filter((f) => f.kind === 'photo').map((f) => [f.id, f]));
    expect(T.before.faults.length).toBeGreaterThanOrEqual(5);
    expect(T.before.faults.length).toBeLessThanOrEqual(10);
    for (const f of T.before.faults) {
      expect(photos.has(f.photo), f.id).toBe(true);
      expect(photos.get(f.photo).date).toBe(f.date);
      expect(f.game.length).toBeGreaterThan(20);
      expect(f.photo_shows.length).toBeGreaterThan(20);
      expect(f.views.length).toBeGreaterThan(5);
    }
  });
});

describe('trial sheet layout', () => {
  it('puts one row per view and one column per hour, then the target bands', () => {
    const L = sheetLayout(T.views.map((v) => v.name), T.hours, { day: [{}, {}, {}, {}], dusk: [{}, {}, {}], night: [{}, {}, {}, {}] });
    expect(L.rows).toHaveLength(T.views.length);
    expect(L.rows[0].tiles).toHaveLength(3);
    expect(L.rows.find((r) => r.view === 'cp_trial_air70').tiles.map((t) => t.shot)).toEqual([true, false, false]);
    // (P2-1007) the 3 m view of the baked handcart on the footpath, by day and by night only
    expect(L.rows.find((r) => r.view === 'cp_trial_handcart_3m').tiles.map((t) => t.shot)).toEqual([true, false, true]);
    expect(L.bands.map((b) => b.light)).toEqual(['day', 'dusk', 'night']);
    expect(L.width).toBe(1600);
    expect(L.height).toBeGreaterThan(L.targetsTop);
  });
});
