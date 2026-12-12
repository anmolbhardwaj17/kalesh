// P2X-014: the camera clearance of a plan (clearance.mjs) against the baked wire bays and poles, which have no
// collider for the rig's check. Synthetic bakes in a temp folder only: a fresh checkout has no game/world/tiles.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathPos, bayDistance, poleDistance, geometryNear, groundAt, readWorld, shotClearance, clearanceErrors, crownOf, crownDistance, CLEAR_M, CROWN } from './clearance.mjs';
import { create } from './index.mjs';

// one tile at [1250, 211, -4250]: a pole foot and a kit_cables bay along -z over the street (as tile 5_-17 of the bake)
const ORIGIN = [1250, 211, -4250];
const POLE_REC = ['electric_pole', 60.67, 5.537, 53.33, -1.746, 1, 1];
const BAY_REC = ['kit_cables', 58.29, 11.041, 67.64, -1.742, 1, 1, [-0.6163, 0.0072, 3.5728, 1.5327]];
const BOLLARD = (x, z) => ['bollard_striped', x, 5.55, z, 0, 1];
const RECS = [POLE_REC, BAY_REC, BOLLARD(59, 60), BOLLARD(58, 70), BOLLARD(57, 75)];

function bake() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-clearance-'));
  fs.mkdirSync(path.join(dir, 'dress'));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ size: 250, tiles: [{ id: '5_-17', x: 5, z: -17, origin: ORIGIN }] }));
  fs.writeFileSync(path.join(dir, 'dress', '5_-17.json'), JSON.stringify({ d: RECS, life: [] }));
  return dir;
}

describe('the camera path and the pieces', () => {
  it('passes through every key and runs straight between two (cam_path.gd Catmull-Rom with key time knots)', () => {
    const keys = [{ t: 0, pos: [0, 10, 0] }, { t: 1, pos: [10, 5, 0] }, { t: 3, pos: [10, 1, -20] }];
    expect(pathPos(keys, 0)).toEqual([0, 10, 0]);
    expect(pathPos(keys, 1).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([10, 5, 0]);
    expect(pathPos(keys, 9)).toEqual([10, 1, -20]);
    const two = [{ t: 0, pos: [0, 0, 0] }, { t: 2, pos: [4, 2, -8] }];
    expect(pathPos(two, 1).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([2, 1, -4]);
  });

  it('reads a bay record as a ribbon from its clamps down to its floor, and a pole as a column', () => {
    const g = geometryNear(RECS, ORIGIN);
    expect(g.bays).toHaveLength(1);
    expect(g.poles).toHaveLength(1);
    expect(g.feet).toHaveLength(4);
    const b = g.bays[0];
    // the chord over the bay module (8 m) is 28.6 m long along -z; its clamps 1.55 x 1.53 m over its floor
    expect(Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2])).toBeCloseTo(29.0, 0);
    expect(b.drop).toBeCloseTo(2.376, 3);
    expect((b.a[1] + b.b[1]) / 2 - b.drop).toBeCloseTo(222.041, 3);
    const mid = [(b.a[0] + b.b[0]) / 2, 223, (b.a[2] + b.b[2]) / 2];
    expect(bayDistance(mid, b)).toBe(0); // inside the band
    expect(bayDistance([mid[0], 226, mid[2]], b)).toBeCloseTo(226 - (b.a[1] + b.b[1]) / 2, 1); // over the clamps
    expect(poleDistance([1310.67 + 1.25, 217, -4196.67], g.poles[0])).toBeCloseTo(1.0, 2);
    expect(groundAt(g.feet, 1309, -4185, 0)).toBeCloseTo(216.55, 2);
    expect(groundAt(g.feet, 0, 0, 211)).toBe(211);
  });
});

describe('the clearance of a shot', () => {
  const world = () => readWorld(bake(), [[1308, -4182]]);
  // a ground-relative fall through the wire line (the sat_to_street fault), and the same fall 3 m east of it
  const fall = (dx = 0) => ({ id: 'fall', duration_s: 2, ground_rel: true, keys: [{ t: 0, pos: [1308.3 + dx, 12, -4182.4] }, { t: 2, pos: [1308.3 + dx, 1.7, -4182.4] }] });

  it('names the frames a fall passes through a wire bay, with the kind and metres', () => {
    const w = world();
    expect(w.tiles).toEqual(['5_-17']);
    const c = shotClearance(fall(), w, { fps: 30, head: 0 });
    expect(c.rows).toHaveLength(60);
    expect(c.hits.length).toBeGreaterThan(5);
    expect(c.hits.every((h) => h.kind === 'kit_cables bay')).toBe(true);
    expect(c.min.d).toBe(0);
    const lines = clearanceErrors('fall', c.hits, CLEAR_M, c.rows);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^shot fall shot frames \d+ to \d+ \([\d.]+ to [\d.]+ s\): the camera passes 0 m from a kit_cables bay at .*within 1 m from shot frame \d+ to \d+; keep it 0.3 m clear: move the keys$/);
  });

  it('passes the same fall 3 m to the side, and counts handle frames before shot frame 0', () => {
    const c = shotClearance(fall(3), world(), { fps: 30, head: 12 });
    expect(c.hits).toEqual([]);
    expect(c.min.d).toBeGreaterThan(2);
    expect(c.rows[0].shot_frame).toBe(-12);
  });

  it('has no bake to read in a folder without one', () => {
    expect(readWorld(fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-nobake-')), [[0, 0]])).toBe(null);
  });
});

describe('the adapter refuses a plan whose camera brushes the wires', () => {
  const plan = (dx) => ({ piece: 'p', line: 'a test plan line', scout: { id: 'p' }, shapes: ['1080x1920'], shots: [{ id: 'fall', why: 'test', lens: { focal_mm: 24 }, move: { type: 'fall' }, light: { time: '15' }, duration_s: 2,
    capture: { ground_rel: true, keys: [{ t: 0, pos: [1308.3 + dx, 12, -4182.4], look: [1308.3 + dx, 0, -4190] }, { t: 2, pos: [1308.3 + dx, 1.7, -4182.4], look: [1308.3 + dx, 1, -4195] }] } }] });

  it('reports the frames through clearance(plan) and refuses the capture before any game starts', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-clearance-out-'));
    const a = create({ quiet: true, tiles: bake() }, { dir: out, output: out });
    const bad = a.clearance(plan(0));
    expect(bad.checked).toBe(true);
    expect(bad.errors).toHaveLength(1);
    expect(bad.errors[0]).toMatch(/^shot fall shot frames \d+ to \d+ .* kit_cables bay/);
    await expect(a.capture(plan(0), { level: 'previs', shape: '1080x1920' })).rejects.toThrow(/the plan is refused:\n {2}shot fall shot frames .* kit_cables bay/);
    expect(a.clearance(plan(3)).errors).toEqual([]);
    expect(fs.readdirSync(out)).toEqual([]);
    const none = create({ quiet: true, tiles: path.join(out, 'none') }, { dir: out, output: out }).clearance(plan(0));
    expect(none).toMatchObject({ checked: false, errors: [] });
    expect(none.why).toMatch(/no bake at .*: the camera clearance is not checked/);
  });
});

describe('the tree crowns (P2X-014, dp_requests.md item 2)', () => {
  // the south gulmohar over the market side (tile 5_-17 of the planted set) and the species' tall factor
  const SOUTH = [5, 54.5, 5.7, 57.5, 4.83, 11.03, 5.44, 5];
  const SPECIES = Array.from({ length: 9 }, (_, i) => (i === 5 ? { id: 'gulmohar', tall: 0.6 } : { id: `sp${i}`, tall: 1 }));
  function bakeWithTrees() {
    const dir = bake();
    const veg = path.join(dir, 'vegetation');
    fs.mkdirSync(veg);
    fs.writeFileSync(path.join(veg, 'index.json'), JSON.stringify({ size: 250, species: SPECIES }));
    fs.writeFileSync(path.join(veg, '5_-17.json'), JSON.stringify({ t: [SOUTH], b: [] }));
    return { dir, veg };
  }
  // the round 2 descent of sat_to_street's fall (plan.json keys 4.7 to 6.9 s), and a fall straight down through
  // the crown (a reconstruction of the round 1 fault: its keys were not kept), both ground relative, from 4.4 s
  const round2 = { id: 'fall', duration_s: 2.5, ground_rel: true, keys: [{ t: 4.4, pos: [1310.5, 20, -4179.9] }, { t: 4.7, pos: [1306.8, 9, -4183] }, { t: 5.3, pos: [1306.8, 2.6, -4183.4] }, { t: 5.926, pos: [1306.5, 1.7, -4187.8] }, { t: 6.9, pos: [1307.3, 1.62, -4190.03] }] };
  const round1 = { id: 'fall', duration_s: 2.5, ground_rel: true, keys: [{ t: 4.4, pos: [1304.5, 18, -4190] }, { t: 4.7, pos: [1304.5, 12, -4190.5] }, { t: 5.5, pos: [1304.5, 2, -4191.5] }, { t: 6.9, pos: [1305, 1.7, -4195] }] };
  const timed = (shot, c) => c.rows.map((r) => ({ ...r, t: Math.round((4.4 + r.frame / 30) * 100) / 100 }));

  it('reads a planted tree as the crown cylinder of plant_meshes.gd and measures to it', () => {
    const c = crownOf(SOUTH, ORIGIN, SPECIES);
    expect(c.kind).toBe('tree crown (gulmohar)');
    expect(c.at).toEqual([1304.5, 216.7, -4192.5]);
    expect(c.r).toBeCloseTo(5.44 * 1.15 + 0.045 * 11.03 + 0.3, 6);
    expect(c.y0).toBeCloseTo(216.7 + 4.2 * (11.03 / 12) - 0.8, 6);
    expect(c.y1).toBeCloseTo(216.7 + (4.2 + 7.6 * 0.6) * (11.03 / 12), 6);
    expect(crownDistance([1304.5, 222, -4192.5], c)).toBe(0);
    expect(crownDistance([1304.5 + c.r + 2, 222, -4192.5], c)).toBeCloseTo(2, 6);
    expect(crownDistance([1304.5, c.y1 + 1, -4192.5], c)).toBeCloseTo(1, 6);
  });

  it('refuses the fall through the crown at 5.0 to 5.4 s and passes the round 2 descent, with its close passes as warnings', () => {
    const { dir, veg } = bakeWithTrees();
    const w = readWorld(dir, [[1306, -4185]], 60, { vegDir: veg });
    expect(w.crowns).toHaveLength(1);
    const bad = shotClearance(round1, w, { fps: 30, head: 0 });
    const hits = timed(round1, bad).filter((r) => r.d !== null && r.d < r.limit);
    console.log(`crowns: the fall through the crown is inside it from ${hits[0].t} to ${hits.at(-1).t} s; round 2 closest crown ${shotClearance(round2, w, { fps: 30 }).crown.d} m`);
    expect(hits.every((r) => r.kind === 'tree crown (gulmohar)')).toBe(true);
    expect(hits[0].t).toBeGreaterThanOrEqual(4.9); // the 0.5 m margin starts two frames before the crown
    expect(hits[0].t).toBeLessThanOrEqual(5.05);
    expect(hits.at(-1).t).toBeGreaterThanOrEqual(5.35);
    expect(hits.at(-1).t).toBeLessThanOrEqual(5.45);
    const lines = clearanceErrors('fall', bad.hits, CLEAR_M, bad.rows);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/the camera passes 0 m from a tree crown \(gulmohar\) at 1304\.5, 216\.7, -4192\.5 .*keep it 0\.5 m clear: move the keys$/);
    const good = shotClearance(round2, w, { fps: 30, head: 0 });
    expect(good.hits).toEqual([]);
    expect(good.crown.d).toBeGreaterThanOrEqual(CROWN.clear);
    expect(good.warnings.every((r) => r.crown.d < CROWN.warn)).toBe(true);
    // the same tree in the river sheet's water is not planted, so not checked
    expect(readWorld(dir, [[1306, -4185]], 60, { vegDir: veg, wet: () => true }).crowns).toEqual([]);
  });
});
