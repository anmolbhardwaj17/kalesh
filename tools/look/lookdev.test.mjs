// P2-825: the look-dev stage tool's pure parts (lookdev_lib.mjs) and its command line (--help, a wrong flag).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLookdevArgs, posesFor, sheetLayout, photoFor, sizeFor, shotName, VIEWS, NEAR_M, FAR_M, mountOf } from './lookdev_lib.mjs';

const TOOL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lookdev.mjs');

describe('lookdev argument check', () => {
  it('takes an id and the flags, both forms', () => {
    const o = parseLookdevArgs(['handcart', '--compare', 'handcart_old', '--photo=a.jpg', '--size', '2.7,0.9', '--date', '2026-12-03', '--sheet-only']);
    expect(o.ok).toBe(true);
    expect(o).toMatchObject({ id: 'handcart', compare: 'handcart_old', photo: 'a.jpg', size: [2.7, 0.9], date: '2026-12-03', sheetOnly: true });
  });
  it('refuses a wrong flag, a missing id or value, two ids and bad values', () => {
    expect(parseLookdevArgs(['handcart', '--wat']).ok).toBe(false);
    expect(parseLookdevArgs([]).error).toMatch(/asset id/);
    expect(parseLookdevArgs(['handcart', '--photo']).error).toMatch(/needs a value/);
    expect(parseLookdevArgs(['handcart', '--compare', '--sheet-only']).error).toMatch(/needs a value/);
    expect(parseLookdevArgs(['a', 'b']).error).toMatch(/one asset id/);
    expect(parseLookdevArgs(['Hand-Cart']).ok).toBe(false);
    expect(parseLookdevArgs(['handcart', '--compare', 'handcart']).ok).toBe(false);
    expect(parseLookdevArgs(['handcart', '--size', '2.7']).ok).toBe(false);
    expect(parseLookdevArgs(['handcart', '--date', '3 Dec']).ok).toBe(false);
    expect(parseLookdevArgs(['handcart', '--out', 'x.png']).ok).toBe(false);
    expect(parseLookdevArgs(['handcart', '--sheet-only=1']).ok).toBe(false);
  });
  it('--help needs no id', () => {
    expect(parseLookdevArgs(['--help'])).toMatchObject({ ok: true, help: true });
  });
});

describe('lookdev poses', () => {
  it('five cells: four at 3 m round a small asset, one at 10 m, all looking at it', () => {
    const p = posesFor([1.0, 1.15], [0, 0.15, 0]);
    expect(p.map((v) => v.id)).toEqual(VIEWS.map((v) => v[0]));
    for (const v of p.slice(0, 4)) expect(Math.hypot(v.pos[0], v.pos[2])).toBeCloseTo(NEAR_M, 2);
    expect(Math.hypot(p[4].pos[0], p[4].pos[2])).toBeCloseTo(FAR_M, 2);
    for (const v of p) expect(v.target).toEqual([0, v.target[1], 0]);
    // the front cell is south of the asset (+Z), the back cell north of it; the east cell east (+X)
    expect(p[0].pos[2]).toBeGreaterThan(0);
    expect(p[3].pos[2]).toBeLessThan(0);
    expect(p[1].pos[0]).toBeGreaterThan(0);
    expect(p[2].pos[0]).toBeLessThan(0);
  });
  it('moves back for a big asset and follows the stage origin', () => {
    const p = posesFor([6, 5], [60, 0.15, 0]);
    expect(p[0].distM).toBeGreaterThan(NEAR_M);
    expect(p[4].distM).toBeGreaterThanOrEqual(p[0].distM * 3 - 1e-6);
    expect(p[0].pos[0]).toBeCloseTo(60, 3);
    expect(p[0].target[0]).toBe(60);
  });
  it('(P2-1011) a ceiling fitting: the near cells 2 m from it, the far cell from a standing eye 10 m off', () => {
    const p = posesFor([0.34, 0.32], [0, 0.15, 0], 4.95);
    const ty = 0.15 + 4.95 - 0.16;
    for (const v of p) expect(v.target[1]).toBeCloseTo(ty, 3);
    for (const v of p.slice(0, 4)) {
      expect(Math.hypot(v.pos[0] - v.target[0], v.pos[1] - v.target[1], v.pos[2] - v.target[2])).toBeCloseTo(2, 2);
      expect(v.pos[1]).toBeLessThan(ty);
      expect(v.distM).toBe(2);
    }
    expect(p[4].pos[1]).toBeCloseTo(0.15 + 1.7, 3);
    expect(Math.hypot(p[4].pos[0], p[4].pos[2])).toBeCloseTo(FAR_M, 2);
    expect(mountOf('const PIVOT := "mount centre, under the ceiling"\nconst MOUNT_Y := 4.95')).toBe(4.95);
    expect(mountOf('const PIVOT := "bay foot centre, on the wall face"')).toBe(0);
  });
  it('(P2-1011) --aim y,d: the near cells stand d m off at a 1.6 m eye and look up at y; the far cell unchanged', () => {
    const p = posesFor([1.8, 9.3], [0, 0.15, 0], 0, [8.8, 5]);
    for (const v of p.slice(0, 4)) {
      expect(Math.hypot(v.pos[0], v.pos[2])).toBeCloseTo(5, 2);
      expect(v.pos[1]).toBeCloseTo(1.75, 3);
      expect(v.target[1]).toBeCloseTo(8.95, 3);
    }
    expect(p[4]).toEqual(posesFor([1.8, 9.3], [0, 0.15, 0])[4]);
    expect(parseLookdevArgs(['x', '--aim', '8.8,5']).aim).toEqual([8.8, 5]);
    expect(parseLookdevArgs(['x', '--aim', '8.8']).ok).toBe(false);
    expect(posesFor([1.8, 9.3], [0, 0.15, 0], 0, [8.8, 5, 28])[0].fov).toBe(28);
    expect(p[0].fov).toBe(60);
  });
});

describe('lookdev sheet layout', () => {
  it('4 lights by 5 cells inside 1600 px, no overlaps, cells 16:9', () => {
    const L = sheetLayout({ rows: 4 });
    expect(L.cells).toHaveLength(20);
    expect(L.width).toBe(1600);
    for (const c of L.cells) {
      expect(c.x + c.w).toBeLessThanOrEqual(L.width);
      expect(c.y + c.h).toBeLessThanOrEqual(L.height);
      expect(c.y).toBeGreaterThanOrEqual(L.header.h);
      expect(Math.abs(c.w / c.h - 16 / 9)).toBeLessThan(0.02);
    }
    const a = L.cells[0];
    const b = L.cells[1];
    const d = L.cells[5];
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.w);
    expect(d.y).toBeGreaterThanOrEqual(a.y + a.h);
    expect(L.labels).toHaveLength(4);
    expect(L.captions).toHaveLength(5);
  });
  it('a compare sheet doubles the rows', () => {
    expect(sheetLayout({ rows: 8 }).cells).toHaveLength(40);
    expect(() => sheetLayout({ rows: 0 })).toThrow();
  });
});

describe('lookdev photo, size and names', () => {
  it('picks the first dated photo, else none', () => {
    const refs = { refs: { handcart: [{ file: 'x.jpg' }, { file: 'a.jpg', date: '2026-02-07' }] } };
    expect(photoFor('handcart', refs).file).toBe('a.jpg');
    expect(photoFor('bench', refs)).toBe(null);
    expect(photoFor('handcart', null)).toBe(null);
  });
  it('size from --size, else props_street.json, else 1 by 1 m', () => {
    const ps = { items: [{ id: 'handcart', size: [2.7, 0.9] }] };
    expect(sizeFor('handcart', ps)).toEqual([2.7, 0.9]);
    expect(sizeFor('handcart', ps, [3, 1])).toEqual([3, 1]);
    expect(sizeFor('bench', ps)).toEqual([1, 1]);
  });
  it('shot names', () => {
    expect(shotName('handcart', 'noon', 'front')).toBe('lookdev_handcart_noon_front');
  });
});

describe('lookdev command line', () => {
  it('--help prints the usage and exits 0', () => {
    const r = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/node tools\/look\/lookdev\.mjs <asset id>/);
  });
  it('a wrong flag exits non-zero with the usage, before any game run', () => {
    const r = spawnSync(process.execPath, [TOOL, 'handcart', '--nope'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/unknown flag --nope/);
  });
  it('an id that is not a prop kind exits non-zero before any game run', () => {
    const r = spawnSync(process.execPath, [TOOL, 'no_such_prop_kind'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/not an asset library prop kind/);
  });
});

// P2-830: a Blender bake id and the light calibration switch.
describe('lookdev bake ids', async () => {
  const { kindOf, bakeOf } = await import('./lookdev_lib.mjs');
  it('a bake id names its kind and wear state', () => {
    expect(kindOf('handcart__bake_used')).toBe('handcart');
    expect(kindOf('barricade_water_red__bake')).toBe('barricade_water_red');
    expect(kindOf('handcart')).toBe('handcart');
    expect(bakeOf('bollard_striped__bake_old')).toEqual({ kind: 'bollard_striped', state: 'old' });
    expect(bakeOf('handcart__bake')).toEqual({ kind: 'handcart', state: '' });
    expect(bakeOf('handcart__bake_shiny')).toBe(null);
    expect(bakeOf('handcart')).toBe(null);
  });
  it('a bake id parses with --light-cal', () => {
    const o = parseLookdevArgs(['handcart__bake_used', '--compare', 'handcart', '--light-cal']);
    expect(o.ok).toBe(true);
    expect(o.lightCal).toBe(true);
    expect(o.id).toBe('handcart__bake_used');
  });
});

// P2-1060: a storey bay stacked into a facade (game/scenes/lookdev/lookdev_stack.gd).
describe('lookdev stack ids', async () => {
  const { kindOf, bakeOf, STACK_RE, rowTag } = await import('./lookdev_lib.mjs');
  it('a stack id names its kind and wear state; a bare or unknown state is not one', () => {
    expect(kindOf('k3_window_band__stack_used')).toBe('k3_window_band');
    expect(STACK_RE.exec('k3_window_band__stack_old').slice(1)).toEqual(['k3_window_band', 'old']);
    expect(STACK_RE.test('k3_window_band__stack')).toBe(false);
    expect(STACK_RE.test('k3_window_band__stack_shiny')).toBe(false);
    expect(kindOf('k3_window_band__stack_shiny')).toBe('k3_window_band__stack_shiny');
    // a stack is not a bake id (its bake is checked by the game's loader, one warning when missing)
    expect(bakeOf('k3_window_band__stack_used')).toBe(null);
  });
  it('the sheet rows say stacked and one bay beside a stack, new and old otherwise', () => {
    expect(rowTag('k3_window_band__stack_used', true, true)).toEqual({ tag: 'stacked', what: '3 x 3 bays, used' });
    expect(rowTag('k3_window_band__bake_used', false, true)).toEqual({ tag: 'one bay', what: 'Blender bake, used' });
    expect(rowTag('k3_window_band__bake', false, true)).toEqual({ tag: 'one bay', what: 'Blender bake' });
    expect(rowTag('handcart__bake_used', true, false)).toEqual({ tag: 'new', what: null });
    expect(rowTag('handcart', false, false)).toEqual({ tag: 'old', what: null });
  });
  it('(P2-968) --aim y,d,fov,eye: the near cells stand at that eye height, level with y for a stack with no lens taper', () => {
    const o = parseLookdevArgs(['k4_window_bay__stack_used', '--aim', '4.8,10,60,4.8']);
    expect(o.ok).toBe(true);
    expect(o.aim).toEqual([4.8, 10, 60, 4.8]);
    expect(parseLookdevArgs(['x', '--aim', '4.8,10,60,0']).ok).toBe(false);
    expect(parseLookdevArgs(['x', '--aim', '4.8,10,60,4.8,1']).ok).toBe(false);
    const near = posesFor([9, 9.6], [0, 0.15, 0], 0, o.aim).filter((p) => p.distM === 10);
    expect(near.length).toBeGreaterThan(0);
    for (const p of near) expect(p.pos[1]).toBeCloseTo(p.target[1], 6);
    expect(posesFor([9, 9.6], [0, 0.15, 0], 0, [4.8, 10, 60])[0].pos[1]).toBeCloseTo(1.75, 6);
  });

  it('(P2-968) --compare-size and --compare-aim frame the compare asset; they need --compare', () => {
    const o = parseLookdevArgs(['k4_window_bay__stack_used', '--compare', 'k4_window_bay__bake_used', '--compare-size', '3,3.2', '--compare-aim', '1.6,4,50,1.6']);
    expect(o.ok).toBe(true);
    expect(o.compareSize).toEqual([3, 3.2]);
    expect(o.compareAim).toEqual([1.6, 4, 50, 1.6]);
    expect(parseLookdevArgs(['x', '--compare-aim', '1.6,4']).ok).toBe(false);
    expect(parseLookdevArgs(['x', '--compare', 'y', '--compare-size', '3']).ok).toBe(false);
  });

  it('a stack id parses with --compare, --size and --aim', () => {
    const o = parseLookdevArgs(['k3_window_band__stack_used', '--compare', 'k3_window_band__bake_used', '--size', '10.8,10.8', '--aim', '5.4,11,60']);
    expect(o.ok).toBe(true);
    expect(o.size).toEqual([10.8, 10.8]);
    expect(o.aim).toEqual([5.4, 11, 60]);
  });
});
