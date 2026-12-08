// The street dustbin and the police booth built in Blender (P2-848): the kind list and scripts, the low's finish (the
// box collider carried from the code model, stamped blender_model, inside the library budget), the bins' panels printed
// on each bin's front (blender_bake.mjs PRINTS), the booth's tiling slots (TILING), and the tripwire on the Blender
// scripts (no procedural noise). One Blender build of each low runs when Blender is on the machine (about 2 s each);
// the bakes are proved by their command: node tools/assets/booths_model.mjs <kind> --wear all --preview
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { BOOTH_KINDS, BOOTH_SCRIPT, buildBoothLow } from './booths_model.mjs';
import { readGlb, blenderPath, PRINTS, TILING, TILE_DENSITY, TILE_DENSITY_KIND } from './blender_bake.mjs';
import { noiseHits } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const library = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds;

describe('booths_model (P2-848)', () => {
  it('builds the bin and the booth with booths_blender.py and their recipes', () => {
    expect(BOOTH_KINDS).toEqual(['dustbin_street', 'police_booth']);
    expect(path.basename(BOOTH_SCRIPT)).toBe('booths_blender.py');
    for (const k of BOOTH_KINDS) expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${k}.py`))).toBe(true);
  });

  it('prints each bin its own panel, green over blue, on its front at the panel height, read unmirrored', () => {
    const prs = PRINTS.dustbin_street;
    expect(prs).toHaveLength(2);
    expect(prs.map((p) => p.crop[1])).toEqual([0, 0.5]);
    for (const p of prs) {
      expect(p.slot).toBe('plastic_moulded');
      expect(Math.hypot(...p.u)).toBeCloseTo(0.3, 3);
      expect(Math.hypot(...p.v)).toBeCloseTo(0.3, 2);
      expect(p.origin[2]).toBeCloseTo(0.72, 3);
      const [u, v, n] = [p.u, p.v, p.normal];
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(c[0] * n[0] + c[1] * n[1] + c[2] * n[2]).toBeLessThan(0);
      // the plane leans out with the bin's taper: its normal is square to v
      expect(Math.abs(v[0] * n[0] + v[1] * n[1] + v[2] * n[2])).toBeLessThan(0.005);
    }
  });

  it('keeps the booth roof, plinth and painted sheet on surface sets the library has, the sheet at its own atlas share', () => {
    for (const set of Object.values(TILING.police_booth)) expect(fs.existsSync(path.join(ROOT, 'game', 'assets', 'surfaces', set, 'set.json'))).toBe(true);
    expect(Object.keys(TILING.police_booth).sort()).toEqual(['concrete_precast', 'metal_galvanised', 'metal_painted']);
    expect(TILE_DENSITY_KIND.police_booth).toBeGreaterThan(TILE_DENSITY);
  });

  it('prints the booth board, three posters and the 112 sticker, each its own cell, unmirrored', () => {
    const prs = PRINTS.police_booth;
    expect(prs).toHaveLength(5);
    expect(new Set(prs.map((p) => p.crop.join())).size).toBe(5);
    for (const p of prs) {
      const [u, v, n] = [p.u, p.v, p.normal];
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(c[0] * n[0] + c[1] * n[1] + c[2] * n[2]).toBeLessThan(0);
      // each keeps its cell's aspect (the atlas is square, 1024 px)
      expect(Math.hypot(...u) / Math.hypot(...v)).toBeCloseTo((p.crop[2] - p.crop[0]) / (p.crop[3] - p.crop[1]), 1);
    }
  });

  it('the Blender scripts carry no procedural noise (the dents are modelled; wear comes from the baked maps)', () => {
    for (const f of ['booths_blender.py', ...BOOTH_KINDS.map((k) => path.join('bake_recipes', `${k}.py`))]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  for (const kind of BOOTH_KINDS) {
    it.skipIf(!fs.existsSync(blenderPath()))(`builds the ${kind} low in Blender inside the library budget, its box collider carried`, () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-booths-'));
      try {
        fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
        fs.copyFileSync(path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
        const r = buildBoothLow(kind, { root });
        const lib = library().find((k) => k.id === kind);
        r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
        expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
        expect(r.copied).toBe(2);
        const g = readGlb(fs.readFileSync(r.glb)).json;
        for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
        // standing on the ground (glTF y from 0)
        const lod0 = g.meshes[g.nodes.find((n) => n.name === `${kind}_LOD0`).mesh];
        const ys = lod0.primitives.map((p) => g.accessors[p.attributes.POSITION]);
        expect(Math.min(...ys.map((a) => a.min[1]))).toBeCloseTo(0, 3);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  }
});
