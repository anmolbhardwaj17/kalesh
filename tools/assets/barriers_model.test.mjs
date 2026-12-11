// The road bollard, traffic cone and Delhi Police barricade built in Blender (P2-835): the kind list and scripts, the
// low's finish (the code kind's collision carried, the cone's convex hull boxed, stamped blender_model, inside the
// library budget, standing on the ground), the barricade's sheet printed on both faces reading the right way round, its
// middle cell only
// (blender_bake.mjs PRINTS) with its black lifted to an enamel's, the per kind bake rows and wear tables, and the tripwire
// on the Blender scripts (no procedural texture). One Blender build of each low runs when Blender is on the machine
// (about 1 s each); the bakes are proved by their command: node tools/assets/barriers_model.mjs <kind> --wear all --preview
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { BARRIER_KINDS, BARRIER_SCRIPT, CONE_BOX, buildBarrierLow } from './barriers_model.mjs';
import { readGlb, blenderPath, PRINTS, CAGE_M, ISLAND_MAX_M } from './blender_bake.mjs';
import { noiseHits, WEAR_KINDS, WEAR_CURV_M } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const library = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds;
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('barriers_model (P2-835)', () => {
  it('builds the bollard, the cone and the barricade with barriers_blender.py and their recipes', () => {
    expect(BARRIER_KINDS).toEqual(['road_bollard', 'traffic_cone', 'plot_barricade']);
    expect(path.basename(BARRIER_SCRIPT)).toBe('barriers_blender.py');
    for (const k of BARRIER_KINDS) {
      expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${k}.py`))).toBe(true);
      expect(fs.readFileSync(path.join(HERE, 'bake_recipes', `${k}.py`), 'utf8')).toContain(`build_high(bpy, np, "${k}")`);
    }
  });

  it('prints the barricade sheet on both broad faces, each read unmirrored from its side, its black lifted', () => {
    const prs = PRINTS.plot_barricade;
    expect(prs).toHaveLength(2);
    expect(prs.map((p) => p.normal[1]).sort()).toEqual([-1, 1]);
    for (const p of prs) {
      expect(p.slot).toBe('print_sign');
      expect(fs.existsSync(path.join(ROOT, p.image))).toBe(true);
      // the reader's right along u, down along v: u x v points away from the reader
      expect(dot(cross(p.u, p.v), p.normal)).toBeLessThan(0);
      // the plane on the sheet's face (barriers_blender.py SHEET_T 3 mm), inside the print mask's 4 mm
      expect(Math.abs(p.origin[1])).toBeCloseTo(0.003, 4);
      // only the panel's middle cell (the force's name, no hazard stripes: reader P2-835, the dated photos), at the
      // aspect of its crop of the 1024 by 240 picture within 3 percent, centred on the 1.92 m sheet
      expect(p.crop[0]).toBeGreaterThanOrEqual(155 / 1024);
      expect(p.crop[2]).toBeLessThanOrEqual(868 / 1024);
      const aspect = ((p.crop[2] - p.crop[0]) * 1024) / ((p.crop[3] - p.crop[1]) * 240);
      expect(Math.hypot(...p.u) / Math.hypot(...p.v) / aspect).toBeGreaterThan(0.97);
      expect(Math.hypot(...p.u) / Math.hypot(...p.v) / aspect).toBeLessThan(1.03);
      expect(Math.abs(p.origin[0] + p.u[0] / 2)).toBeLessThan(0.005);
      // an enamel black, not the image's 0: lift then gain keeps it over 30 sRGB (0.0129 linear)
      expect((0.0056 * (1 - p.lift) + p.lift) * p.gain).toBeGreaterThan(0.0129);
    }
  });

  it('gives each kind its curvature reach and wear table, every slot of its spec with a bare colour', () => {
    const lib = library();
    for (const k of BARRIER_KINDS) {
      expect(WEAR_CURV_M[k]).toBeGreaterThan(0);
      for (const slot of lib.find((x) => x.id === k).spec.materialSlots) expect(WEAR_KINDS[k][slot]?.bare, `${k} ${slot}`).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(CAGE_M.plot_barricade[0]).toBeLessThan(0.02);
    expect(ISLAND_MAX_M.plot_barricade).toBeLessThanOrEqual(1);
  });

  it('the Blender scripts carry no procedural texture (dents and seams are placed; wear comes from the baked maps)', () => {
    for (const f of ['barriers_blender.py', ...BARRIER_KINDS.map((k) => path.join('bake_recipes', `${k}.py`))]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  for (const kind of BARRIER_KINDS) {
    it.skipIf(!fs.existsSync(blenderPath()))(`builds the ${kind} low in Blender inside the library budget, its collision carried`, () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-barriers-'));
      try {
        fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
        fs.copyFileSync(path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
        const r = buildBarrierLow(kind, { root });
        const lib = library().find((k) => k.id === kind);
        r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
        expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
        expect(r.copied).toBe(2);
        const g = readGlb(fs.readFileSync(r.glb)).json;
        for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
        expect(g.asset.extras?.kalesh_maker).toBe('blender_model');
        // standing on the ground (glTF y from 0), centred on its pivot
        const lod0 = g.meshes[g.nodes.find((n) => n.name === `${kind}_LOD0`).mesh];
        const acc = lod0.primitives.map((p) => g.accessors[p.attributes.POSITION]);
        expect(Math.min(...acc.map((a) => a.min[1]))).toBeCloseTo(0, 3);
        expect(Math.abs(Math.min(...acc.map((a) => a.min[0])) + Math.max(...acc.map((a) => a.max[0])))).toBeLessThan(0.1);
        const shapes = g.extensions.OMI_physics_shape.shapes;
        if (kind === 'traffic_cone') {
          // the code glb's convex hull names a mesh the Blender export has not: a box round the cone instead
          expect(shapes[0]).toEqual({ type: 'box', box: { size: CONE_BOX.size } });
          expect(g.nodes.find((n) => n.name === `${kind}_shape`).translation).toEqual(CONE_BOX.centre);
        } else {
          expect(shapes[0].type).toBe(lib.spec.collision);
        }
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  }
});
