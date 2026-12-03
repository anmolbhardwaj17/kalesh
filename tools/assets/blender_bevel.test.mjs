// P2-830: the bevel and weld pass options of the Blender bake (blender_bevel.mjs) and their way into planRun. No
// Blender run here (a bake takes minutes; the proof of a bake is its own command and its bake.json `bevel` block).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { parseBevel, bevelJob, pickChamfer, bevelLine, BEVEL_DEFAULT_MM, BEVEL_KIND_MM, BEVEL_ANGLES, WELD_M } from './blender_bevel.mjs';
import { planRun, kindTris } from './blender_bake.mjs';

const yes = () => true;

describe('--bevel', () => {
  it('bare or absent takes the kind width, else 3 mm', () => {
    expect(parseBevel(undefined, 'handcart')).toBe(4);
    expect(parseBevel(true, 'barricade_water_red')).toBe(6);
    expect(parseBevel(undefined, 'some_new_kind')).toBe(BEVEL_DEFAULT_MM);
    for (const mm of Object.values(BEVEL_KIND_MM)) expect(mm >= 2 && mm <= 6).toBe(true);
  });
  it('a width from 2 to 6 mm, or off', () => {
    expect(parseBevel('2')).toBe(2);
    expect(parseBevel('5.5')).toBe(5.5);
    expect(parseBevel('off', 'handcart')).toBe(null);
    expect(parseBevel('OFF')).toBe(null);
  });
  it('refuses a width outside 2 to 6 mm or a word', () => {
    for (const v of ['1', '7', '0', '-3', 'wide', '']) expect(() => parseBevel(v)).toThrow(/2 to 6 mm, or off/);
  });
});

describe('the bevel job', () => {
  it('carries metres, the angles, the weld and the budget; null when off', () => {
    const j = bevelJob({ mm: 4, tris: [2000, 800, 200], py: '/x/bevel_blender.py' });
    expect(j).toEqual({ py: '/x/bevel_blender.py', width_m: 0.004, segments: 1, angles: BEVEL_ANGLES, weld_m: WELD_M, budget: [2000, 800, 200], bevel_lods: [0] });
    expect(bevelJob({ mm: null, py: 'p' })).toBe(null);
    expect(bevelJob({ mm: 3, py: 'p' }).budget).toBe(null);
  });
  it('the angles go from more edges to fewer, the weld is a tenth of a millimetre', () => {
    expect(BEVEL_ANGLES).toEqual([...BEVEL_ANGLES].sort((a, b) => a - b));
    expect(WELD_M).toBe(0.0001);
  });
});

describe('the chamfer pick', () => {
  const tried = [{ angle: 30, tris: 2600 }, { angle: 45, tris: 1990 }, { angle: 60, tris: 1900 }];
  it('takes the first angle whose triangles fit the budget', () => {
    expect(pickChamfer(tried, 2000, 1932)).toEqual({ angle: 45, tris: 1990, chamfer: true });
    expect(pickChamfer(tried, 3000, 1932)).toEqual({ angle: 30, tris: 2600, chamfer: true });
  });
  it('no fit: no chamfer, the welded count stays', () => {
    expect(pickChamfer(tried, 1800, 1700)).toEqual({ angle: null, tris: 1700, chamfer: false });
  });
  it('no budget known: the first angle', () => {
    expect(pickChamfer(tried, null, 1932).angle).toBe(30);
  });
});

describe('the printout line', () => {
  it('names the chamfer, the weld and the counts', () => {
    const l = bevelLine({ width_m: 0.004, weld_m: 0.0001, budget: [2000, 800, 200], lods: [{ lod: 0, before: 1932, after: 1990, chamfer: true, angle: 45 }, { lod: 1, before: 648, after: 648 }] });
    expect(l).toMatch(/4 mm chamfer on edges over 45 degrees/);
    expect(l).toMatch(/LOD0 1932 to 1990, LOD1 648 to 648 \(budget 2000, 800, 200\)/);
    expect(bevelLine({ width_m: 0.003, weld_m: 0.0001, lods: [{ lod: 0, before: 10, after: 10, chamfer: false }] })).toMatch(/no chamfer on LOD0/);
    expect(bevelLine(null)).toBe('bevel off');
    expect(bevelLine({ width_m: 0.003, weld_m: 0.0001, lods: [{ lod: 0, before: 272, after: 272, chamfer: true, angle: 30 }] })).toMatch(/no LOD0 edge over 30 degrees/);
  });
});

describe('planRun and the budget', () => {
  it('the job carries the kind width by default, a given width, or off', () => {
    const env = { BLENDER: '/fake/blender' };
    const low = () => null;
    expect(planRun(['handcart'], { exists: yes, env, readLow: low }).job.bevel).toBe(4);
    expect(planRun(['handcart', '--bevel', '2.5'], { exists: yes, env, readLow: low }).job.bevel).toBe(2.5);
    expect(planRun(['handcart', '--bevel', 'off'], { exists: yes, env, readLow: low }).job.bevel).toBe(null);
    const bad = planRun(['handcart', '--bevel', '9'], { exists: yes, env, readLow: low });
    expect(bad.exit).toBe(2);
    expect(bad.text).toMatch(/--bevel takes a width/);
  });
  it('reads the kind budget from the asset library', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bevel-'));
    const f = path.join(dir, 'lib.json');
    fs.writeFileSync(f, JSON.stringify({ kinds: [{ id: 'k', spec: { tris: [400, 160, 40] } }, { id: 'n', spec: {} }] }));
    expect(kindTris('k', f)).toEqual([400, 160, 40]);
    expect(kindTris('n', f)).toBe(null);
    expect(kindTris('missing', f)).toBe(null);
    expect(kindTris('k', path.join(dir, 'none.json'))).toBe(null);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('--lookdev: the whole path in one command', async () => {
  const { lookdevArgs } = await import('./blender_bake.mjs');
  const env = { BLENDER: '/fake/blender' };
  it('adds the state to the wear bake and passes the switch and the photo on', () => {
    const p = planRun(['barricade_water_red', '--lookdev', 'old', '--light-cal', '--photo', '/x/p.jpg'], { exists: yes, env, readLow: () => null });
    expect(p.job.wear).toEqual(['old']);
    expect(p.job.bevel).toBe(6);
    expect(lookdevArgs(p.job)).toEqual(['tools/look/lookdev.mjs', 'barricade_water_red__bake_old', '--compare', 'barricade_water_red', '--light-cal', '--photo', '/x/p.jpg']);
  });
  it('refuses a bad state', () => {
    expect(planRun(['handcart', '--lookdev', 'shiny'], { exists: yes, env, readLow: () => null }).exit).toBe(2);
    expect(planRun(['handcart', '--lookdev'], { exists: yes, env, readLow: () => null }).exit).toBe(2);
  });
});
