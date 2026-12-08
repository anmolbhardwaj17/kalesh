// The LT electric pole built in Blender (P2-837): the kind list and script, the low's finish (collision carried from
// the code model, stamped blender_model), the posters and the tin board printed into the albedo from the code kind's
// atlas (blender_bake.mjs PRINTS: a cell each, no cell twice), and the tripwire on the Blender scripts (no procedural
// noise: the relief is modelled, the wear comes from the baked maps). One Blender build of the low runs when Blender
// is on the machine (about 2 s); the bake itself is proved by its command:
// node tools/assets/poles_model.mjs electric_pole --wear all --preview --lookdev old --light-cal
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { POLE_KINDS, POLE_SCRIPT, buildPoleLow } from './poles_model.mjs';
import { finishLow } from './lamps_model.mjs';
import { readGlb, blenderPath, PRINTS, ISLAND_MAX_M, GAP_PX } from './blender_bake.mjs';
import { noiseHits, WEAR_CURV_M } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const KIND = 'electric_pole';
const codeGlb = () => path.join(ROOT, 'game', 'assets', 'library', KIND, `${KIND}.glb`);

describe('poles_model (P2-837)', () => {
  it('builds electric_pole with poles_blender.py', () => {
    expect(POLE_KINDS).toEqual([KIND]);
    expect(path.basename(POLE_SCRIPT)).toBe('poles_blender.py');
    expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${KIND}.py`))).toBe(true);
    // a 9 m pole is cut into UV strips (bake_blender.py split_long) and its wear reaches a centimetre from an arris
    expect(ISLAND_MAX_M[KIND]).toBeLessThanOrEqual(1.5);
    expect(WEAR_CURV_M[KIND]).toBeGreaterThan(0);
  });

  it('carries the code model\'s capsule onto a Blender low and refuses one without its nodes', () => {
    const code = readGlb(fs.readFileSync(codeGlb())).json;
    const names = [`${KIND}_LOD0`, `${KIND}_LOD1`, `${KIND}_LOD2`, `${KIND}_body`, `${KIND}_shape`, 'front', KIND];
    const low = { asset: { version: '2.0' }, nodes: names.map((name) => ({ name })) };
    expect(finishLow(code, low, KIND).copied).toBe(2);
    expect(low.asset.extras.kalesh_maker).toBe('blender_model');
    expect(low.extensions.OMI_physics_shape.shapes[0].type).toBe('capsule');
    expect(() => finishLow(code, { nodes: names.filter((n) => n !== 'front').map((name) => ({ name })) }, KIND)).toThrow(/has no node front/);
  });

  it('prints four posters round the foot and one tin board, each a different cell of the code kind\'s atlas', () => {
    const prs = PRINTS[KIND];
    expect(prs).toHaveLength(5);
    const img = path.join(ROOT, prs[0].image);
    expect(fs.existsSync(img)).toBe(true);
    const b = fs.readFileSync(img);
    const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
    const cells = prs.map((p) => p.crop[0]);
    expect(new Set(cells).size).toBe(5);
    for (const p of prs) {
      expect(p.slot).toBe('metal_painted');
      expect(p.crop[2] - p.crop[0]).toBeCloseTo(0.2, 5);
      if (p.wrap) {
        // on the foot section (poles_blender.py SECTIONS[0]: radius 0.085 m up to 4.2 m), under the fuse box (2.75 m)
        expect(p.wrap.r).toBeCloseTo(0.085, 4);
        expect(p.wrap.z0 + p.wrap.h).toBeLessThan(2.75);
        expect(p.wrap.arc).toBeLessThan(Math.PI);
      } else {
        // the board keeps the cell's aspect within 5 percent and faces west, its face 4 mm proud of its back
        const len = (v) => Math.hypot(...v);
        expect(len(p.u) / len(p.v)).toBeCloseTo((w * 0.2) / h, 1);
        expect(p.normal).toEqual([-1, 0, 0]);
      }
    }
  });

  it('carries the head tangle (P2-840): bent arms, a line from every upper insulator, black at #383735 to #474643', () => {
    const py = fs.readFileSync(POLE_SCRIPT, 'utf8');
    expect(py).toMatch(/^ARM_BEND = \{8\.5: \("Z", [\d.]+\), 8\.0: \("Y", [\d.]+\)\}/m);
    const blacks = /^TANGLE_BLACK = \[(.*)\]/m.exec(py)[1].match(/#[0-9a-f]{6}/g);
    expect(blacks.length).toBeGreaterThanOrEqual(3);
    for (const h of blacks) expect(parseInt(h.slice(1, 3), 16)).toBeGreaterThanOrEqual(0x38);
    for (const h of blacks) expect(parseInt(h.slice(1, 3), 16)).toBeLessThanOrEqual(0x47);
    // the jumpers start on each of the upper arm's insulators, the head is drawn on levels 0 and 1
    expect(py).toMatch(/for i, x in enumerate\(PINS\[8\.5\]\):/);
    expect(py).toMatch(/tangle_low\(m, lod\)/);
    // the tangle's line strips pack 4 px apart (at 6 the atlas held LOD0 at 441 px a metre, under the intake's 461)
    expect(GAP_PX[KIND]).toEqual([4, 2]);
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['poles_blender.py', path.join('bake_recipes', `${KIND}.py`)]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath()))('builds the low in Blender inside the library budget, the paint in its vertex colours', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-poles-'));
    try {
      fs.mkdirSync(path.join(root, 'game', 'assets', 'library', KIND), { recursive: true });
      fs.copyFileSync(codeGlb(), path.join(root, 'game', 'assets', 'library', KIND, `${KIND}.glb`));
      const r = buildPoleLow(KIND, { root });
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds.find((k) => k.id === KIND);
      expect(r.tris).toHaveLength(3);
      r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
      expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
      expect(r.tris[1]).toBeGreaterThan(r.tris[2]);
      expect(r.copied).toBe(2);
      const g = readGlb(fs.readFileSync(r.glb)).json;
      // every slot a library slot of the kind's spec
      for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
      const lod0 = g.meshes[g.nodes.find((n) => n.name === `${KIND}_LOD0`).mesh];
      expect(lod0.primitives.every((p) => p.attributes.COLOR_0 !== undefined)).toBe(true);
      // the code model's front: north of the pole (the road face, glTF -Z), mid height
      const front = g.nodes.find((n) => n.name === 'front');
      expect(front.translation[2]).toBeLessThan(0);
      expect(front.translation[1]).toBeCloseTo(4.5, 2);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
