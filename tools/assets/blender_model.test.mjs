// P2-836: the Blender model runner's argument check (blender_model.mjs planModel) and the CP piece kinds it builds.
// No Blender run here (the proof of a model is its own command and the intake report).
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { planModel } from './blender_model.mjs';
import { ROOT } from '../../harness/bin/lib.mjs';
import { kindOf, bakeOf } from '../look/lookdev_lib.mjs';

const yes = () => true;
const no = () => false;

describe('blender_model.mjs planModel', () => {
  it('takes a kind with a script and writes to the report folder by default', () => {
    const p = planModel(['cp_column'], { exists: yes });
    expect(p.kind).toBe('cp_column');
    expect(p.script.endsWith(path.join('tools', 'assets', 'blender_models', 'cp_column.py'))).toBe(true);
    expect(p.out).toBe(path.join(ROOT, 'harness', 'reports', 'blender_model', 'cp_column', 'cp_column.glb'));
  });
  it('refuses a missing script, a bad id and flags without values', () => {
    expect(planModel(['no_such_kind'], { exists: no }).exit).toBe(1);
    expect(planModel(['Bad-Id'], { exists: yes }).exit).toBe(2);
    expect(planModel([], { exists: yes }).exit).toBe(2);
    expect(planModel(['cp_column', '--out'], { exists: yes }).exit).toBe(2);
    expect(planModel(['cp_column', '--nope', 'x'], { exists: yes }).exit).toBe(2);
  });
  it('--bake passes the rest to the bake and refuses its own --low or --out (P2-968)', () => {
    const p = planModel(['k4_window_bay', '--bake', '--wear', 'all', '--lookdev', 'used'], { exists: yes });
    expect(p.kind).toBe('k4_window_bay');
    expect(p.bake).toEqual(['--wear', 'all', '--lookdev', 'used']);
    expect(planModel(['k4_window_bay'], { exists: yes }).bake).toBe(null);
    expect(planModel(['k4_window_bay', '--bake', '--low', 'x.glb'], { exists: yes }).exit).toBe(2);
    expect(planModel(['k4_window_bay', '--bake', '--out', 'd'], { exists: yes }).exit).toBe(2);
  });
  it('the K4 pieces have a model script, a recipe and a kind script that is not a code build (P2-968)', () => {
    for (const kind of ['k4_window_bay', 'k4_balcony_bay']) {
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'blender_models', `${kind}.py`)), kind).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'bake_recipes', `${kind}.py`)), kind).toBe(true);
      const gd = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', `${kind}.gd`), 'utf8');
      expect(gd, kind).toContain('const SOURCE := "blender_model"');
      expect(gd, kind).not.toMatch(/func build\(/);
    }
  });
  it('(P2-968) the K4 kinds hide each add-on and item by the model\'s own box (ADDONS, ITEMS, Blender x, y, z to Godot x, z, -y)', () => {
    const num = (t) => t.split(',').map(Number);
    for (const kind of ['k4_window_bay', 'k4_balcony_bay']) {
      const py = fs.readFileSync(path.join(ROOT, 'tools', 'assets', 'blender_models', `${kind}.py`), 'utf8');
      const boxesOf = (name) => {
        const block = py.match(new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, 'm'));
        return block ? [...block[1].matchAll(/"(\w+)": \(([^)]*)\)/g)].map((m) => num(m[2])) : [];
      };
      // the add-on pick's two boxes (ADDONS), then the item pick's two (ITEMS, the balcony's)
      const boxes = [...boxesOf('ADDONS'), ...boxesOf('ITEMS')];
      expect(boxes.length, kind).toBe(kind === 'k4_balcony_bay' ? 4 : 2);
      const gd = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', `${kind}.gd`), 'utf8');
      const g = gd.match(/^const ADDONS := \[(.*)\]$/m);
      expect(g, kind).not.toBe(null);
      const gb = [...g[1].matchAll(/\[([^\]]*)\]/g)].map((m) => num(m[1]));
      expect(gb.length, kind).toBe(boxes.length);
      boxes.forEach(([x0, x1, y0, y1, z0, z1], i) => {
        expect(gb[i], `${kind} add-on ${i}`).toEqual([x0, z0, -y1, x1, z1, -y0]);
      });
    }
  });
  it('every piece of kits.json pieces.cp has a model script, a recipe and a kind script that is not a code build', () => {
    const kits = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'world', 'kits', 'kits.json'), 'utf8'));
    const pieces = Object.values(kits.pieces.cp.pieces);
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    for (const p of pieces) {
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'blender_models', `${p.kind}.py`)), p.kind).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'bake_recipes', `${p.kind}.py`)), p.kind).toBe(true);
      const gd = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', `${p.kind}.gd`), 'utf8');
      expect(gd, p.kind).toContain('const SOURCE := "blender_model"');
      expect(gd, p.kind).not.toMatch(/func build\(/);
    }
  });
});

describe('the kit run on the look-dev stage', () => {
  it('<kind>__kitrun_<state> names its kind and is not a single bake', () => {
    expect(kindOf('cp_colonnade_bay__kitrun_used')).toBe('cp_colonnade_bay');
    expect(bakeOf('cp_colonnade_bay__kitrun_used')).toBe(null);
    expect(kindOf('cp_colonnade_bay__kitrun_dirty')).toBe('cp_colonnade_bay__kitrun_dirty');
  });
});
