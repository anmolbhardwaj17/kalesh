// The kerb guard railing and the median garden's mesh fence built in Blender (P2-867): the kind list and scripts, the
// kept library slot (the fence net drawn by the library's cut-out shader: KEEP_SLOTS, its paint kept as COLOR_0, the
// base colour check reading that paint), the railing's collision box sized to the kerb rail, the per kind bake rows and
// wear tables, the tripwire on the Blender scripts (no procedural texture), and one Blender build of each low when
// Blender is on the machine (about 1 s each): inside the library budget, standing on the ground, the net's quads with
// the code kind's UV in metres. The bakes are proved by their command:
// node tools/assets/railings_model.mjs <kind> --wear all --preview --lookdev used --light-cal
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { RAILING_KINDS, RAILING_SCRIPT, RAIL_BOX, sizeBox, buildRailingLow } from './railings_model.mjs';
import { readGlb, blenderPath, KEEP_SLOTS, KEEP_DENSITY, CAGE_M, ISLAND_MAX_M, glowColoursOnly } from './blender_bake.mjs';
import { noiseHits, WEAR_KINDS, WEAR_CURV_M } from './blender_wear.mjs';
import { slotRange, VERTEX_PAINT_FAMILIES } from './base_colour_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const library = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds;
const MATERIALS = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'materials.json'), 'utf8')).materials;

/** The float VEC2 values of an accessor (TEXCOORD_n). */
function vec2s(g, bin, ai) {
  const a = g.accessors[ai];
  const bv = g.bufferViews[a.bufferView];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || 8;
  return Array.from({ length: a.count }, (_, i) => [bin.readFloatLE(off + i * stride), bin.readFloatLE(off + i * stride + 4)]);
}

/** The float VEC3 values of an accessor (POSITION). */
function vec3s(g, bin, ai) {
  const a = g.accessors[ai];
  const bv = g.bufferViews[a.bufferView];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || 12;
  return Array.from({ length: a.count }, (_, i) => [0, 4, 8].map((k) => bin.readFloatLE(off + i * stride + k)));
}

describe('railings_model (P2-867)', () => {
  it('builds the kerb railing and the median fence with railings_blender.py and their recipes', () => {
    expect(RAILING_KINDS).toEqual(['wall_railing', 'cc_median_fence']);
    expect(path.basename(RAILING_SCRIPT)).toBe('railings_blender.py');
    for (const k of RAILING_KINDS) {
      const f = path.join(HERE, 'bake_recipes', `${k}.py`);
      expect(fs.existsSync(f)).toBe(true);
      expect(fs.readFileSync(f, 'utf8')).toContain(`build_high(bpy, np, "${k}")`);
    }
  });

  it('keeps the fence net on the library cut-out shader: no atlas, its paint as COLOR_0', () => {
    expect(KEEP_SLOTS.cc_median_fence).toEqual(['plot_fence']);
    expect(KEEP_DENSITY).toBeLessThan(0.1);
    // a kept slot's primitive keeps COLOR_0, a baked slot's loses it (glTF multiplies a base colour by it)
    const json = {
      materials: [{ name: 'metal_painted' }, { name: 'plot_fence' }, { name: 'emit_glow' }],
      meshes: [{ primitives: [0, 1, 2].map((m) => ({ material: m, attributes: { POSITION: 0, COLOR_0: 1 } })) }],
    };
    expect(glowColoursOnly(json, KEEP_SLOTS.cc_median_fence)).toBe(1);
    expect(json.meshes[0].primitives.map((p) => p.attributes.COLOR_0 != null)).toEqual([false, true, true]);
  });

  it('judges a fence family slot by its vertex paint, whatever the import flag', () => {
    expect(VERTEX_PAINT_FAMILIES.has(MATERIALS.plot_fence.family)).toBe(true);
    const colour = { albedo: [1, 1, 1], metallic: 0, vcAlbedo: false, vc: [['2f6b3c', 14]] };
    const r = slotRange('plot_fence', 'plot_fence', [{ colour }], MATERIALS.plot_fence);
    expect(r.high).toBeLessThan(120);
    expect(r.low).toBeGreaterThan(30);
  });

  it('sizes the railing box to the kerb rail (the code plinth railing box is 1.65 m tall and 0.36 m deep)', () => {
    const json = { extensions: { OMI_physics_shape: { shapes: [{ type: 'box', box: { size: [2.4, 1.65, 0.36] } }] } }, nodes: [{ name: 'wall_railing_shape', translation: [0, 0.825, 0] }] };
    expect(sizeBox(json, 'wall_railing', RAIL_BOX)).toBe(true);
    expect(json.extensions.OMI_physics_shape.shapes[0].box.size).toEqual([2.4, 1.37, 0.24]);
    expect(json.nodes[0].translation).toEqual([0, 0.685, 0]);
    expect(sizeBox({ nodes: [] }, 'wall_railing', RAIL_BOX)).toBe(false);
  });

  it('gives each kind its cage, curvature reach and wear table, every slot of its model with a bare colour', () => {
    const slots = { wall_railing: ['metal_galvanised', 'concrete_precast'], cc_median_fence: ['metal_painted', 'plot_fence'] };
    for (const k of RAILING_KINDS) {
      expect(WEAR_CURV_M[k]).toBeGreaterThan(0);
      expect(CAGE_M[k][0]).toBeLessThan(0.01);
      for (const slot of slots[k]) expect(WEAR_KINDS[k][slot]?.bare, `${k} ${slot}`).toMatch(/^#[0-9a-f]{6}$/);
      // the model's slots are the spec's (a new one only with the spec's word)
      for (const slot of slots[k]) expect(library().find((x) => x.id === k).spec.materialSlots).toContain(slot);
    }
    expect(ISLAND_MAX_M.wall_railing).toBeLessThanOrEqual(1);
  });

  it('the Blender scripts carry no procedural texture (dents, seams and twists are placed; wear comes from the baked maps)', () => {
    for (const f of ['railings_blender.py', ...RAILING_KINDS.map((k) => path.join('bake_recipes', `${k}.py`))]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  for (const kind of RAILING_KINDS) {
    it.skipIf(!fs.existsSync(blenderPath()))(`builds the ${kind} low in Blender inside the library budget, standing on the ground`, () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-railings-'));
      try {
        fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
        fs.copyFileSync(path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
        const r = buildRailingLow(kind, { root });
        const lib = library().find((k) => k.id === kind);
        r.tris.forEach((n, i) => expect(n).toBeLessThanOrEqual(lib.spec.tris[i]));
        expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
        expect(r.copied).toBe(2);
        const { json: g, bin } = readGlb(fs.readFileSync(r.glb));
        for (const m of g.materials) expect(lib.spec.materialSlots).toContain(m.name);
        expect(g.asset.extras?.kalesh_maker).toBe('blender_model');
        const lod0 = g.meshes[g.nodes.find((n) => n.name === `${kind}_LOD0`).mesh];
        const acc = lod0.primitives.map((p) => g.accessors[p.attributes.POSITION]);
        expect(Math.min(...acc.map((a) => a.min[1]))).toBeCloseTo(0, 3);
        // one bay centred on its pivot: its post at the start (-x), its rails or mesh running to the next post
        expect(Math.min(...acc.map((a) => a.min[0]))).toBeCloseTo(-lib.spec.bay.lengthM / 2, 1);
        expect(Math.max(...acc.map((a) => a.max[0]))).toBeCloseTo(lib.spec.bay.lengthM / 2, 1);
        const shapes = g.extensions.OMI_physics_shape.shapes;
        expect(shapes[0].type).toBe('box');
        if (kind === 'wall_railing') {
          expect(shapes[0].box.size).toEqual(RAIL_BOX.size);
          // the rail on its kerb plinth (reader round 2): the plinth's top at 0.35 m, the post's dome under the box's top
          const top = Math.max(...acc.map((a) => a.max[1]));
          expect(top).toBeGreaterThan(1.3);
          expect(top).toBeLessThanOrEqual(RAIL_BOX.size[1] + 1e-3);
          const plinth = lod0.primitives.find((p) => g.materials[p.material].name === 'concrete_precast');
          expect(g.accessors[plinth.attributes.POSITION].max[1]).toBeCloseTo(0.35, 3);
          expect(g.accessors[plinth.attributes.POSITION].min[1]).toBeCloseTo(0, 3);
        } else {
          // the net's quads carry the code kind's UV: metres from the post along, 0 to 1 up the 0.9 m panel
          // (reader round 2) the frame: a post at the bay's start and one mid bay, the foot rail on the ground
          const paint = lod0.primitives.find((p) => g.materials[p.material].name === 'metal_painted');
          const pp = vec3s(g, bin, paint.attributes.POSITION);
          expect(pp.some(([x, y]) => Math.abs(x) < 0.03 && y > 0.95)).toBe(true);
          expect(pp.some(([x, y]) => x < -0.72 && y > 0.95)).toBe(true);
          expect(pp.filter(([, y]) => y < 0.001).length).toBeGreaterThan(8);
          const net = lod0.primitives.find((p) => g.materials[p.material].name === 'plot_fence');
          const uv = vec2s(g, bin, net.attributes.TEXCOORD_0);
          expect(Math.min(...uv.map((u) => u[0]))).toBeCloseTo(0.025, 2);
          expect(Math.max(...uv.map((u) => u[0]))).toBeCloseTo(1.475, 2);
          // the game's UV.y (glTF v) 0 at the foot and 1 at the top, as the code kind's (fence.gdshader: dust at the foot)
          const pos = vec3s(g, bin, net.attributes.POSITION);
          uv.forEach(([, v], i) => expect(v).toBeCloseTo((pos[i][1] - 0.04) / 0.9, 1));
        }
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  }
});
