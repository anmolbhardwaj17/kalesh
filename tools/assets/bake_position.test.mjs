// The position bake on a downward face pierced by side faces (P2-1060). The K3 band's soffit (k3_window_band, z 3.22,
// facing down, the piers' side faces through it, its corners shared with the fascia and the wall) baked an all-zero
// position map, so its wear colours baked 0 sRGB and the intake refused on base colour. Root cause: after the bevel
// pass (weld plus weighted normals) Cycles' smooth shading normal on that face lay almost in its own plane, and a
// self bake's EMIT pass (position, the wear masks) starts its ray along the shading normal, so the emission read 0
// there; the DIFFUSE colour pass never looks at the direction and baked fine. bake_blender.py flat_shading shades the
// game mesh flat for each bake of its own surface and puts the smooth flags back after.
// One real bake of the K3 bay's game mesh (plus a 16 sided pole that must stay smooth) under a light recipe high, in
// headless Blender, about 12 s, skipped when Blender is not installed. Everything goes to a temp folder:
// nothing here writes the harness state, the reports or game/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { planRun, readGlb, bake, blenderPath } from './blender_bake.mjs';
import { TWO_CLASS_RECIPE } from './intake_fixtures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODELS = path.join(HERE, 'blender_models');
const HAS_BLENDER = fs.existsSync(blenderPath());
const POLE = { x: 1.5, y: 1.2, r: 0.05, sides: 16 };

// the K3 bay as it ships (k3_window_band.py build_lod, three levels: the band with its soffit, the wall cells, the
// piers that run 5 mm past the soffit so their side faces pierce it, the windows and the AC), plus a smooth pole on
// LOD0 clear of the band, added after every other part. A cut-down band (band, cells and piers alone) baked fine
// before the fix: the fault needs the whole bay's welded, weighted normals, so the test bakes the real low.
const MODEL = `import os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, ${JSON.stringify(MODELS)})
import common
import k2_window_bay_ac as k2ac
import k3_window_band as k3
common.reset()
mats = common.materials(k3.MATS)
w = common.hex_srgb(k3.WALL)
def pole(b, lod):
    if lod == 0:
        k2ac.tube(b, ((${POLE.x}, ${POLE.y}, 0.2), (${POLE.x}, ${POLE.y}, 2.0)), ${POLE.r}, ${POLE.sides}, "plastic_moulded", w)
for lod in range(3):
    k3.build_lod(lod, mats, extra=pole, kind="pierced_band")
common.front((0.0, k3.FACE + 1.0, 1.8))
common.export(common.out_path())
`;

/** The float values of a glb accessor (no sparse, no normalised ints: the bake's own export). */
function accessor(json, bin, i) {
  const acc = json.accessors[i];
  const view = json.bufferViews[acc.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
  const Arr = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[acc.componentType];
  const off = bin.byteOffset + (view.byteOffset || 0) + (acc.byteOffset || 0);
  const flat = new Arr(bin.buffer.slice(off, off + acc.count * n * Arr.BYTES_PER_ELEMENT));
  return Array.from({ length: acc.count }, (_, k) => Array.from(flat.subarray(k * n, k * n + n)));
}

/** LOD0's triangles from the baked glb: corners {p, n, uv} in glTF space (+Y up, Blender's +Y toward -Z). */
function triangles(file) {
  const { json, bin } = readGlb(fs.readFileSync(file));
  const mesh = json.meshes[json.nodes.find((nd) => /_LOD0$/.test(nd.name || '') && nd.mesh !== undefined).mesh];
  const out = [];
  for (const prim of mesh.primitives) {
    const P = accessor(json, bin, prim.attributes.POSITION);
    const N = accessor(json, bin, prim.attributes.NORMAL);
    const UV = accessor(json, bin, prim.attributes.TEXCOORD_0);
    const I = accessor(json, bin, prim.indices).map((v) => v[0]);
    for (let k = 0; k < I.length; k += 3) out.push([0, 1, 2].map((j) => ({ p: P[I[k + j]], n: N[I[k + j]], uv: UV[I[k + j]] })));
  }
  return out;
}

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);

/** The soffit: triangles at the band's underside (glTF y 3.22) whose face looks down, bigger than 0.1 m2. */
function soffit(tris) {
  return tris.filter((t) => {
    const n = cross(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p));
    return t.every((c) => Math.abs(c.p[1] - 3.22) < 0.002) && n[1] < 0 && len(n) / 2 > 0.1;
  });
}

async function sampler(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (uv) => {
    const x = Math.min(info.width - 1, Math.floor(uv[0] * info.width));
    const y = Math.min(info.height - 1, Math.floor(uv[1] * info.height));
    const o = (y * info.width + x) * info.channels;
    return [data[o], data[o + 1], data[o + 2]].map((v) => v / 255);
  };
}

describe('soffit and pole selection (pure)', () => {
  const tri = (ys, flip = false) => {
    const t = [[0, ys[0], 0], [1, ys[1], 0], [0, ys[2], 1]].map((p) => ({ p, n: [0, -1, 0], uv: [0, 0] }));
    return flip ? [t[0], t[2], t[1]] : t;
  };
  it('takes a down facing triangle at the band underside and refuses an up facing, a tilted or a tiny one', () => {
    expect(soffit([tri([3.22, 3.22, 3.22])])).toHaveLength(1);
    expect(soffit([tri([3.22, 3.22, 3.22], true)])).toHaveLength(0);
    expect(soffit([tri([3.22, 3.4, 3.22])])).toHaveLength(0);
    const small = tri([3.22, 3.22, 3.22]).map((c) => ({ ...c, p: c.p.map((v, i) => (i === 1 ? v : v * 0.1)) }));
    expect(soffit([small])).toHaveLength(0);
  });
});

describe.skipIf(!HAS_BLENDER)('the position bake on a downward face pierced by side faces', () => {
  it('bakes the soffit position (not zero) and leaves the smooth pole smooth', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-position-'));
    try {
      const script = path.join(dir, 'pierced_band.py');
      const low = path.join(dir, 'pierced_band.glb');
      const recipe = path.join(dir, 'recipe.py');
      fs.writeFileSync(script, MODEL);
      fs.writeFileSync(recipe, TWO_CLASS_RECIPE);
      const m = spawnSync(blenderPath(), ['-b', '--factory-startup', '-P', script, '--', low], { encoding: 'utf8', timeout: 120000 });
      expect(fs.existsSync(low), m.stdout + m.stderr).toBe(true);
      // the bevel pass stays on: the weld and the weighted normals are what tilted the soffit's shading normal
      const plan = planRun(['pierced_band_test', '--low', low, '--recipe', recipe, '--out', path.join(dir, 'out'), '--samples', '1', '--ppm', '64', '--no-intake']);
      expect(plan.exit).toBeUndefined();
      const r = await bake(plan.job);
      expect(r.ok, r.text).toBe(true);
      expect(r.result.bevel.lods[0].chamfer).toBe(true);
      const glb = path.isAbsolute(r.result.glb) ? r.result.glb : path.join(HERE, '..', '..', r.result.glb);
      const tris = triangles(glb);
      const under = soffit(tris);
      expect(under.length).toBeGreaterThanOrEqual(2);
      const pos = await sampler(r.result.maps.position.startsWith('/') ? r.result.maps.position : path.join(HERE, '..', '..', r.result.maps.position));
      const lo = r.result.bounds.min;
      const hi = r.result.bounds.max;
      const zWant = (3.22 - lo[2]) / (hi[2] - lo[2]);
      for (const t of under) {
        // the centroid and each corner pulled a fifth of the way in (texel centres inside the triangle)
        const cen = [0, 1].map((i) => (t[0].uv[i] + t[1].uv[i] + t[2].uv[i]) / 3);
        for (const at of [cen, ...t.map((c) => c.uv.map((v, i) => v * 0.8 + cen[i] * 0.2))]) {
          const v = pos(at);
          expect(v.some((x) => x > 0.02), `soffit position at uv ${at.map((x) => x.toFixed(3))} is ${v}`).toBe(true);
          expect(v[2]).toBeCloseTo(zWant, 1);
        }
      }
      // the flat shading is put back after the bake: the 16 sided pole ships with smooth normals (each corner's normal
      // within 6 degrees of its own radius; a flat side is 11.25 degrees off it)
      const pole = tris.flat().filter((c) => Math.hypot(c.p[0] - POLE.x, c.p[2] + POLE.y) < POLE.r + 0.002 && c.p[1] > 0.15 && c.p[1] < 2.05);
      expect(pole.length).toBeGreaterThan(0);
      const onRadius = pole.filter((c) => {
        const rad = [c.p[0] - POLE.x, 0, c.p[2] + POLE.y];
        const cos = (rad[0] * c.n[0] + rad[2] * c.n[2]) / (len(rad) * len(c.n));
        return cos > Math.cos((6 * Math.PI) / 180);
      });
      expect(onRadius.length / pole.length, JSON.stringify(pole.slice(0, 6))).toBeGreaterThan(0.9);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 240000);
});
