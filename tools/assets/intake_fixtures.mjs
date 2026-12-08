// Test models for the asset intake (P2-150): small binary glTF files written by code, so the tests need no committed
// binaries. A model is a list of mesh nodes; each node is a cylinder standing on the ground (base centre at the origin,
// +Y up) with UVs, one named material and, when asked, an embedded PNG texture. `bollardGlb` is the CC0 test asset:
// a 0.9 m road bollard in three LODs plus a collision mesh, made here and dedicated CC0-1.0 (a stand-in for a real CC0
// library mesh; it carries no third-party content).
import { makeGlb } from '../../harness/bin/glbcheck.mjs';

/** A cylinder of radius r and height h with n sides: 4n triangles (sides 2n, caps n each), UVs on sides and caps. */
export function cylinder({ r = 0.1, h = 0.9, n = 16, y0 = 0, x0 = 0, z0 = 0 } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const add = (x, y, z, u, v) => { pos.push(x + x0, y + y0, z + z0); uv.push(u, v); return pos.length / 3 - 1; };
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const [c0, s0, c1, s1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)];
    const p = add(r * c0, 0, r * s0, i / n, 0);
    const q = add(r * c1, 0, r * s1, (i + 1) / n, 0);
    const s = add(r * c1, h, r * s1, (i + 1) / n, 1);
    const t = add(r * c0, h, r * s0, i / n, 1);
    idx.push(p, s, q, p, t, s);
    const cb = add(0, 0, 0, 0.5, 0.5);
    const b0 = add(r * c0, 0, r * s0, 0.5 + 0.5 * c0, 0.5 + 0.5 * s0);
    const b1 = add(r * c1, 0, r * s1, 0.5 + 0.5 * c1, 0.5 + 0.5 * s1);
    idx.push(cb, b0, b1);
    const ct = add(0, h, 0, 0.5, 0.5);
    const t0 = add(r * c0, h, r * s0, 0.5 + 0.5 * c0, 0.5 + 0.5 * s0);
    const t1 = add(r * c1, h, r * s1, 0.5 + 0.5 * c1, 0.5 + 0.5 * s1);
    idx.push(ct, t1, t0);
  }
  return { pos, uv, idx };
}

/** An axis box (glTF frame, +Y up) w wide (x), h high (y), d deep (z), its base centre at (x0, y0, z0): 12 triangles,
 * each face its own four corners with a 0..1 UV (P2-1055 two-class test prop). */
export function box({ w = 1, h = 1, d = 1, x0 = 0, y0 = 0, z0 = 0 } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const [a, b, c] = [w / 2, d / 2, h];
  const faces = [
    [[-a, 0, b], [a, 0, b], [a, c, b], [-a, c, b]], [[a, 0, -b], [-a, 0, -b], [-a, c, -b], [a, c, -b]],
    [[a, 0, b], [a, 0, -b], [a, c, -b], [a, c, b]], [[-a, 0, -b], [-a, 0, b], [-a, c, b], [-a, c, -b]],
    [[-a, c, b], [a, c, b], [a, c, -b], [-a, c, -b]], [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]],
  ];
  for (const f of faces) {
    const base = pos.length / 3;
    f.forEach(([x, y, z], i) => { pos.push(x + x0, y + y0, z + z0); uv.push([0, 1, 1, 0][i], [0, 0, 1, 1][i]); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { pos, uv, idx };
}

/**
 * (P2-1055) The two-class test prop of the big-prop bake: a 3 by 1.5 m slab 0.12 m thick (slot paving_footpath, the
 * big face that keeps the library set footpath_slab_concrete) with a 0.1 m post 1.2 m tall on it (slot metal_painted,
 * the walk-up part on the unique atlas), one LOD and a front marker. Made here, CC0-1.0.
 */
export function twoClassGlb() {
  return buildGlb({
    nodes: [
      { name: 'slab_LOD0', geo: box({ w: 3, h: 0.12, d: 1.5 }), material: 'paving_footpath' },
      { name: 'post_LOD0', geo: box({ w: 0.1, h: 1.2, d: 0.1, y0: 0.12, x0: 1.2 }), material: 'metal_painted' },
    ],
    materials: [{ name: 'paving_footpath', color: [0.4, 0.4, 0.38] }, { name: 'metal_painted', color: [0.2, 0.3, 0.25] }],
    markers: [{ name: 'front', translation: [0, 0.5, -0.8] }],
  });
}

/** The high recipe of the two-class test prop (bake_blender.py calls build(bpy, np, lod0s)): the low's parts copied,
 * every edge bevelled in 3 segments and subdivided once, so the high is denser and its arrises bake into the normal. */
export const TWO_CLASS_RECIPE = `def build(bpy, np, lod0s):
    import bmesh
    me = bpy.data.meshes.new("two_class_high")
    bm = bmesh.new()
    for o in lod0s:
        t = bmesh.new()
        t.from_mesh(o.data)
        t.transform(o.matrix_world)
        tmp = bpy.data.meshes.new("t")
        t.to_mesh(tmp)
        t.free()
        bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=0.006, segments=3, affect="EDGES", profile=0.5)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("two_class_high", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob
`;

/**
 * A .glb from mesh nodes [{name, geo: cylinder(...), material}], materials [{name, png?: Buffer, color?: linear rgb}] and optional extra
 * empty nodes [{name, translation}] (markers). `scale` puts a uniform or per-axis scale on every mesh node.
 */
export function buildGlb({ nodes, materials, markers = [], scale = null, copyright = null }) {
  const bins = [];
  let offset = 0;
  const views = [];
  const accessors = [];
  const push = (buf, target) => {
    const pad = (4 - (buf.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) });
    bins.push(buf, Buffer.alloc(pad));
    offset += buf.length + pad;
    return views.length - 1;
  };
  const meshes = [];
  for (const nd of nodes) {
    const { pos, uv, idx } = nd.geo;
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    const pv = push(Buffer.from(new Float32Array(pos).buffer), 34962);
    accessors.push({ bufferView: pv, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx });
    const uvv = push(Buffer.from(new Float32Array(uv).buffer), 34962);
    accessors.push({ bufferView: uvv, componentType: 5126, count: uv.length / 2, type: 'VEC2' });
    const iv = push(Buffer.from(new Uint32Array(idx).buffer), 34963);
    accessors.push({ bufferView: iv, componentType: 5125, count: idx.length, type: 'SCALAR' });
    const mi = materials.findIndex((m) => m.name === nd.material);
    meshes.push({ name: nd.name, primitives: [{ attributes: { POSITION: accessors.length - 3, TEXCOORD_0: accessors.length - 2 }, indices: accessors.length - 1, ...(mi >= 0 ? { material: mi } : {}) }] });
  }
  const images = [];
  const textures = [];
  const mats = materials.map((m) => {
    const out = { name: m.name, pbrMetallicRoughness: { baseColorFactor: m.color ? [...m.color, 1] : [0.6, 0.6, 0.6, 1], metallicFactor: 0, roughnessFactor: 0.8 } };
    if (m.png) {
      images.push({ bufferView: push(m.png), mimeType: 'image/png' });
      textures.push({ source: images.length - 1 });
      out.pbrMetallicRoughness.baseColorTexture = { index: textures.length - 1 };
    }
    return out;
  });
  const sc = scale == null ? null : Array.isArray(scale) ? scale : [scale, scale, scale];
  const gnodes = [
    ...nodes.map((nd, i) => ({ name: nd.name, mesh: i, ...(sc ? { scale: sc } : {}) })),
    ...markers.map((m) => ({ name: m.name, translation: m.translation || [0, 0, 0] })),
  ];
  const bin = Buffer.concat(bins);
  const json = {
    asset: { version: '2.0', generator: 'kalesh intake fixtures', ...(copyright ? { copyright } : {}) },
    scene: 0,
    scenes: [{ nodes: gnodes.map((_, i) => i) }],
    nodes: gnodes,
    meshes,
    materials: mats,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
    ...(images.length ? { images, textures } : {}),
  };
  return makeGlb(json, bin);
}

/** A solid grey PNG of w x h pixels (sharp, a dev dependency). */
export async function greyPng(w = 512, h = 512) {
  const sharp = (await import('sharp')).default;
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 128, g: 128, b: 124 } } }).png().toBuffer();
}

/**
 * The bollard test model. Options make it fail one rule each: `lod0` sides (16 = 64 triangles; 101 or more is over the
 * small prop budget of 400), `lods` (3 levels; 1 = a missing LOD), `scale` (100 = authored in centimetres), `material`
 * (a name not in the material library), `collision` (false: none), `texture` (false: procedural, no texture), `color`
 * (P2-827: the base colour factor, linear rgb; a slot that is no library surface, like print_sign, draws it).
 */
export async function bollardGlb({ lod0 = 16, lods = 3, scale = null, material = 'concrete_precast', collision = true, texture = true, height = 0.9, color = null } = {}) {
  const sides = [lod0, 10, 6].slice(0, lods);
  const nodes = sides.map((n, i) => ({ name: `bollard_LOD${i}`, geo: cylinder({ r: 0.1, h: height, n }), material }));
  if (collision) nodes.push({ name: 'bollard-colonly', geo: cylinder({ r: 0.1, h: height, n: 6 }), material });
  return buildGlb({ nodes, materials: [{ name: material, png: texture ? await greyPng(512, 512) : null, color }], markers: [{ name: 'front', translation: [0, 0.5, -0.1] }], scale });
}
