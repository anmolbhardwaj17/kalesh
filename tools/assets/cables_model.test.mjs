// The overhead cable bay built in Blender (P2-840): the kind list and script, the low's finish (no collision to carry,
// stamped blender_model), the description kept number for number from the code kind (the street hangs a bay by its
// sags: dressing_wires.ts bayDepth), the bake's per kind knobs, the wear's hung settings, and the tripwire on the Blender
// scripts (no procedural noise). One Blender build of the low runs when Blender is on the machine (about 2 s); the bake
// itself is proved by its command: node tools/assets/cables_model.mjs kit_cables --wear all --preview
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { CABLE_KINDS, CABLE_SCRIPT, buildCableLow } from './cables_model.mjs';
import { finishLow } from './lamps_model.mjs';
import { readGlb, blenderPath, ISLAND_MAX_M, GAP_PX } from './blender_bake.mjs';
import { noiseHits, kindStates } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const KIND = 'kit_cables';
const codeGlb = () => path.join(ROOT, 'game', 'assets', 'library', KIND, `${KIND}.glb`);
const num = (src, re) => Number(re.exec(src)[1]);

describe('cables_model (P2-840)', () => {
  it('builds kit_cables with cables_blender.py and its recipe; long strips cut, line strips 4 px apart', () => {
    expect(CABLE_KINDS).toEqual([KIND]);
    expect(path.basename(CABLE_SCRIPT)).toBe('cables_blender.py');
    expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${KIND}.py`))).toBe(true);
    // an 8 m bundle unwraps to an 8 m strip, which alone would set the atlas scale
    expect(ISLAND_MAX_M[KIND]).toBeLessThanOrEqual(1);
    expect(GAP_PX[KIND][0]).toBeGreaterThanOrEqual(2 * GAP_PX[KIND][1]);
  });

  it('keeps the code kind\'s bay: length, clamp height and every sag (the street hangs a bay by them)', () => {
    const gd = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', `${KIND}.gd`), 'utf8');
    const py = fs.readFileSync(CABLE_SCRIPT, 'utf8');
    expect(num(py, /^BAY_M = ([\d.]+)/m)).toBe(num(gd, /const BAY_M := ([\d.]+)/));
    expect(num(py, /^TOP = ([\d.]+)/m)).toBe(num(gd, /const TOP := ([\d.]+)/));
    const sags = (src, block, re) => [...block.exec(src)[1].matchAll(re)].map((m) => Number(m[1]));
    const gdB = sags(gd, /const BUNDLES := \[([\s\S]*?)\n\]/, /\[\d+, [\d.]+, ([\d.]+),/g);
    const pyB = sags(py, /^BUNDLES = \[([\s\S]*?)\n\]/m, /\[\d+, [\d.]+, ([\d.]+),/g);
    expect(pyB).toEqual(gdB);
    expect(pyB).toHaveLength(4);
    const gdL = sags(gd, /const LINES := \[([\s\S]*?)\n\]/, /\[[\d.]+, ([\d.]+),/g);
    const pyL = sags(py, /^LINES = \[([\s\S]*?)\n\]/m, /\[[\d.]+, ([\d.]+),/g);
    expect(pyL).toEqual(gdL);
  });

  it('paints every black cable at #383735 to #474643 (darker bakes under the base colour floor)', () => {
    const py = fs.readFileSync(CABLE_SCRIPT, 'utf8');
    const blacks = /^BLACKS = \[(.*)\]/m.exec(py)[1].match(/#[0-9a-f]{6}/g);
    for (const h of blacks) expect(parseInt(h.slice(1, 3), 16)).toBeGreaterThanOrEqual(0x38);
    for (const h of blacks) expect(parseInt(h.slice(1, 3), 16)).toBeLessThanOrEqual(0x47);
  });

  it('finishes a low with no collision body, and still refuses one without its front', () => {
    const code = readGlb(fs.readFileSync(codeGlb())).json;
    const names = [`${KIND}_LOD0`, `${KIND}_LOD1`, `${KIND}_LOD2`, 'front', KIND];
    const low = { asset: { version: '2.0' }, nodes: names.map((name) => ({ name })) };
    expect(finishLow(code, low, KIND, { collision: false }).copied).toBe(0);
    expect(low.asset.extras.kalesh_maker).toBe('blender_model');
    expect(() => finishLow(code, { nodes: names.map((name) => ({ name })) }, KIND)).toThrow(/has no node kit_cables_body/);
    expect(() => finishLow(code, { nodes: names.filter((n) => n !== 'front').map((name) => ({ name })) }, KIND, { collision: false })).toThrow(/has no node front/);
  });

  it('wears as a hung sheath: no foot, no chips, no sun fade, the lay\'s cavity gain cut', () => {
    for (const st of Object.values(kindStates(KIND))) {
      expect(st.foot_strength).toBe(0);
      expect(st.edge).toBe(0);
      expect(st.fade).toBe(0);
      expect(st.ao_gain).toBeLessThan(1);
    }
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['cables_blender.py', path.join('bake_recipes', `${KIND}.py`)]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath()))('builds the low in Blender inside the library budget, the paint in its vertex colours', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-cables-'));
    try {
      fs.mkdirSync(path.join(root, 'game', 'assets', 'library', KIND), { recursive: true });
      fs.copyFileSync(codeGlb(), path.join(root, 'game', 'assets', 'library', KIND, `${KIND}.glb`));
      const r = buildCableLow(KIND, { root });
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds.find((k) => k.id === KIND);
      expect(r.tris).toHaveLength(3);
      r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
      expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
      expect(r.tris[1]).toBeGreaterThan(r.tris[2]);
      expect(r.copied).toBe(0);
      const g = readGlb(fs.readFileSync(r.glb)).json;
      for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
      const lod0 = g.meshes[g.nodes.find((n) => n.name === `${KIND}_LOD0`).mesh];
      expect(lod0.primitives.every((p) => p.attributes.COLOR_0 !== undefined)).toBe(true);
      // the bay from clamp to clamp along x (8 m), its ends at the clamps' height, its deepest sag over the module floor
      const acc = g.accessors[lod0.primitives[0].attributes.POSITION];
      expect(acc.max[0] - acc.min[0]).toBeCloseTo(8, 0);
      expect(acc.min[1]).toBeGreaterThanOrEqual(0);
      const front = g.nodes.find((n) => n.name === 'front');
      expect(front.translation[1]).toBeCloseTo(0.8105, 3);
      expect(front.translation[2]).toBeCloseTo(-0.2525, 3);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
