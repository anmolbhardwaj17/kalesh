// The electric feeder pillar built in Blender (P2-840): the kind list and script, the low's finish (the box collider
// carried from the code model, stamped blender_model), the plates printed into the albedo from the code kind's atlas
// (blender_bake.mjs PRINTS), and the tripwire on the Blender scripts (no procedural noise). One Blender build of the low
// runs when Blender is on the machine (about 2 s); the bake is proved by its command:
// node tools/assets/boxes_model.mjs electric_box --wear all --preview
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { BOX_KINDS, BOX_SCRIPT, buildBoxLow } from './boxes_model.mjs';
import { readGlb, blenderPath, PRINTS } from './blender_bake.mjs';
import { noiseHits } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const KIND = 'electric_box';
const codeGlb = () => path.join(ROOT, 'game', 'assets', 'library', KIND, `${KIND}.glb`);

describe('boxes_model (P2-840)', () => {
  it('builds electric_box with boxes_blender.py and its recipe', () => {
    expect(BOX_KINDS).toEqual([KIND]);
    expect(path.basename(BOX_SCRIPT)).toBe('boxes_blender.py');
    expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${KIND}.py`))).toBe(true);
  });

  it('prints the danger plate, the number and the sticker, each a different square cell, on a face of the pillar', () => {
    // (P2-1042) the three plates first, then the handbills from the pole's poster atlas
    const all = PRINTS[KIND];
    const prs = all.filter((p) => p.image === all[0].image);
    expect(prs).toHaveLength(3);
    const b = fs.readFileSync(path.join(ROOT, prs[0].image));
    const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
    expect(new Set(prs.map((p) => p.crop[0])).size).toBe(3);
    // square plates for square cells
    for (const p of prs) expect(((p.crop[2] - p.crop[0]) * w) / h).toBeCloseTo(1, 1);
    const len = (v) => Math.hypot(...v);
    for (const p of all) {
      const pb = fs.readFileSync(path.join(ROOT, p.image));
      const [pw, ph] = [pb.readUInt32BE(16), pb.readUInt32BE(20)];
      // each print keeps its cell's aspect
      expect(len(p.u) / len(p.v)).toBeCloseTo(((p.crop[2] - p.crop[0]) * pw) / ph, 1);
    }
    const bills = all.filter((p) => p.image !== all[0].image);
    expect(bills.length).toBeGreaterThanOrEqual(2);
    expect(new Set(bills.map((p) => p.crop[0])).size).toBe(bills.length);
    for (const p of all) {
      expect(p.slot).toBe('metal_painted_grey');
      // u across the face (no mirror): u x v points into the face, against its normal
      const [u, v, n] = [p.u, p.v, p.normal];
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(c[0] * n[0] + c[1] * n[1] + c[2] * n[2]).toBeLessThan(0);
    }
    // the doors' face (y 0.206, boxes_blender.py D plus the 6 mm the doors stand proud) and the east end (x 0.4)
    expect(prs[0].origin[1]).toBeCloseTo(0.206, 3);
    expect(prs[2].origin[0]).toBeCloseTo(0.4, 3);
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['boxes_blender.py', path.join('bake_recipes', `${KIND}.py`)]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath()))('builds the low in Blender inside the library budget, its box collider carried', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-boxes-'));
    try {
      fs.mkdirSync(path.join(root, 'game', 'assets', 'library', KIND), { recursive: true });
      fs.copyFileSync(codeGlb(), path.join(root, 'game', 'assets', 'library', KIND, `${KIND}.glb`));
      const r = buildBoxLow(KIND, { root });
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds.find((k) => k.id === KIND);
      r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
      expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
      expect(r.copied).toBe(2);
      const g = readGlb(fs.readFileSync(r.glb)).json;
      for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
      expect(g.nodes.find((n) => n.name === `${KIND}_shape`).extensions.OMI_physics_shape ?? g.extensions?.OMI_physics_shape).toBeTruthy();
      // standing on the ground, 1.485 m to the cap's top, the doors on the street face (glTF -Z)
      const lod0 = g.meshes[g.nodes.find((n) => n.name === `${KIND}_LOD0`).mesh];
      const ys = lod0.primitives.map((p) => g.accessors[p.attributes.POSITION]);
      // (the service cables come up out of the ground: their first ring sits a few mm into it)
      expect(Math.min(...ys.map((a) => a.min[1]))).toBeGreaterThan(-0.02);
      expect(Math.min(...ys.map((a) => a.min[1]))).toBeLessThanOrEqual(0);
      expect(Math.max(...ys.map((a) => a.max[1]))).toBeCloseTo(1.485, 3);
      expect(g.nodes.find((n) => n.name === 'front').translation[2]).toBeLessThan(0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
