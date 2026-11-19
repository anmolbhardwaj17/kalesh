#!/usr/bin/env node
// The CC0 plant of the golden street list through the intake (P2-155, plan PD-01 no. 4): a Poly Haven scan (CC0-1.0,
// polyhaven.com/license) brought to the library's tree budget; and the downloads of the Poly Haven sets whose images
// the code-built median shrub (no. 6) uses (IMAGE_SETS, ensureImageSets).
//   1. Downloads the 2k glTF, its geometry and the colour images into the gitignored data/polyhaven/<asset>/ and pins
//      every file in data/SOURCES.json (url, bytes, sha256, date, licence, credit).
//   2. Keeps one plant of the scan's set (the sets lay 4 plants in a row), stands it on the origin (base centre on the
//      ground, front -Z), and makes three levels with meshoptimizer (gltf-transform simplify): level 0 and 1 inside
//      the spec's triangles, level 2 a crossed card pair under its 12 (the leaves image, cut out per pixel).
//   3. Renames the slots to library ids (foliage_scan for the leaves, bark_scan for the stems), adds a capsule
//      collision (OMI physics) for a tree and a front marker, writes a .glb and runs the intake (intake.mjs), which puts
//      it in game/assets/library/<kind>/.
// Usage: node tools/assets/polyhaven_plants.mjs [--ids veg_planter_sapling] [--offline] [--dry]
const USAGE = `usage: node tools/assets/polyhaven_plants.mjs [--ids a,b] [--offline] [--dry]
  --ids      only these kinds (default: veg_planter_sapling)
  --offline  use the files already in data/polyhaven/ (no download)
  --dry      judge only (intake --dry): nothing goes into the library
  exit 0 every plant passed, 1 refused or a download failed, 2 usage`;
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { KHRMaterialsSpecular, KHRTextureTransform } from '@gltf-transform/extensions';
import { simplify, weld, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import { main as intake } from './intake.mjs';
import { writeImportSettings, cleanKindDir } from './library_import.mjs';

export const PLANTS = {
  veg_planter_sapling: {
    asset: 'pachira_aquatica_01', res: '2k', pick: '_d', author: 'Rob Tuytel (scan), Rico Cilliers (model)',
    // the tallest of the set (1.9 m): a young tree for the Chowk planter bowls; scaled to 1.15 (2.2 m over the soil)
    scale: 1.15, tris: [5600, 1900], collision: { radius: 0.12 }, leafImage: 1024,
  },
};
/** The Poly Haven sets whose images other kinds use (prop_faces.mjs: the median shrub's leaf from shrub_02 and its
 * stems' bark from pachira_aquatica_01; P2-155). */
export const IMAGE_SETS = {
  shrub_02: { asset: 'shrub_02', res: '2k', author: 'Rico Cilliers' },
  pachira_aquatica_01: { asset: 'pachira_aquatica_01', res: '2k', author: 'Rob Tuytel (scan), Rico Cilliers (model)' },
};
const DATA = path.join(ROOT, 'data', 'polyhaven');
const OUT = path.join(ROOT, 'harness', 'reports', 'props_export', 'cc0');
const LICENCE = 'CC0-1.0';

async function fetchTo(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

/** Downloads the asset's glTF set into data/polyhaven/<asset>/ (once) and pins it. Returns the .gltf path. */
export async function download(p, { offline = false } = {}) {
  const dir = path.join(DATA, p.asset);
  const gltf = path.join(dir, `${p.asset}_${p.res}.gltf`);
  if (offline || fs.existsSync(gltf)) return gltf;
  const files = await (await fetch(`https://api.polyhaven.com/files/${p.asset}`)).json();
  const set = files.gltf[p.res].gltf;
  await fetchTo(set.url, gltf);
  const pins = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'SOURCES.json'), 'utf8'));
  const date = new Date().toISOString().slice(0, 10);
  const pin = (key, file, url) => {
    const buf = fs.readFileSync(file);
    pins.files[key] = { file: path.relative(ROOT, file), bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), date, url, licence: 'CC0-1.0', licenceUrl: 'https://polyhaven.com/license', credit: `${p.asset} by ${p.author}, Poly Haven (polyhaven.com), CC0`, note: 'P2-155: a CC0 plant of the golden street prop list, brought to its library budget by tools/assets/polyhaven_plants.mjs' };
  };
  pin(`polyhaven_${p.asset}_gltf`, gltf, set.url);
  for (const [rel, f] of Object.entries(set.include)) {
    // (every file of the set: the glTF names them all; only the colour images and the geometry reach the model)
    const local = path.join(dir, rel);
    await fetchTo(f.url, local);
    pin(`polyhaven_${p.asset}_${path.basename(rel).replace(/\.[a-z]+$/, '')}`, local, f.url);
  }
  fs.writeFileSync(path.join(ROOT, 'data', 'SOURCES.json'), `${JSON.stringify(pins, null, 2)}\n`);
  return gltf;
}

/** Downloads the image sets other kinds use (once each). */
export async function ensureImageSets() {
  for (const set of Object.values(IMAGE_SETS)) await download(set);
}

const tris = (doc) => doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, pr) => b + (pr.getIndices() ? pr.getIndices().getCount() / 3 : pr.getAttribute('POSITION').getCount() / 3), 0), 0);

/** Reads the asset, keeps the picked plant, puts its foot centre on the origin, scales it, names the slots. */
async function load(io, gltf, p) {
  const doc = await io.read(gltf);
  const root = doc.getRoot();
  // drop the normal and packed maps (the library shaders read the colour image only)
  for (const m of root.listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
  const keep = root.listNodes().filter((n) => n.getMesh() && (!p.pick || n.getName().endsWith(p.pick)));
  if (!keep.length) throw new Error(`${p.asset}: no node ends with ${p.pick}`);
  for (const n of root.listNodes()) if (n.getMesh() && !keep.includes(n)) n.dispose();
  // one plant only, even when the set has no pick (a shrub set lays its plants along x: keep the one nearest 0)
  if (!p.pick) {
    const xs = keep.map((n) => Math.abs(n.getTranslation()[0]));
    const near = Math.min(...xs);
    keep.forEach((n, i) => { if (xs[i] > near + 0.01) n.dispose(); });
  }
  const live = root.listNodes().filter((n) => n.getMesh());
  // bounds in the nodes' frames (translation only in these sets)
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const n of live) {
    const t = n.getTranslation();
    for (const pr of n.getMesh().listPrimitives()) {
      const a = pr.getAttribute('POSITION');
      const mn = a.getMin([]);
      const mx = a.getMax([]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], mn[k] + t[k]); hi[k] = Math.max(hi[k], mx[k] + t[k]); }
    }
  }
  const ctr = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  for (const n of live) {
    const t = n.getTranslation();
    n.setTranslation([(t[0] - ctr[0]) * p.scale, (t[1] - ctr[1]) * p.scale, (t[2] - ctr[2]) * p.scale]);
    n.setScale([p.scale, p.scale, p.scale]);
  }
  // the slots: leaves and a set's one shared atlas (leaf cards and stems in one image) are foliage, a set's own bark
  // material is bark
  const mats = root.listMaterials();
  for (const m of mats) m.setName(mats.length === 1 || /leaves|leaf/i.test(m.getName()) ? 'foliage_scan' : 'bark_scan');
  for (const s of root.listScenes()) for (const c of s.listChildren()) if (!c.getMesh()) s.removeChild(c);
  await doc.transform(prune());
  return doc;
}

/** The connected pieces of a primitive's triangles (a leaf, a leaf card, a stem): [{tris: [t...], verts: Set}]. */
export function components(idx, nVerts) {
  const par = new Int32Array(nVerts).map((_, i) => i);
  const f = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let i = 0; i < idx.length; i += 3) { const a = f(idx[i]); const b = f(idx[i + 1]); const c = f(idx[i + 2]); par[a] = b; par[f(c)] = b; }
  const by = new Map();
  for (let t = 0; t < idx.length / 3; t++) {
    const r = f(idx[t * 3]);
    if (!by.has(r)) by.set(r, { tris: [], verts: new Set() });
    const c = by.get(r);
    c.tris.push(t);
    for (let k = 0; k < 3; k++) c.verts.add(idx[t * 3 + k]);
  }
  return [...by.values()];
}

/** Thins the leaves of a document toward `max` triangles: the small pieces (leaves and leaf cards, at most `leafTris`
 * triangles each) are kept by an even stride, and each kept one grows about its own centre so the crown keeps its
 * cover (by at most 1.5 in size); stems and branches stay whole. Deterministic. Returns the triangles left. */
export function thinLeaves(doc, max, leafTris = 60) {
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  const all = prims.map((pr) => {
    const idx = pr.getIndices().getArray();
    return { pr, idx, comps: components(idx, pr.getAttribute('POSITION').getCount()) };
  });
  const total = all.reduce((a, x) => a + x.idx.length / 3, 0);
  if (total <= max) return total;
  const fixed = all.reduce((a, x) => a + x.comps.filter((c) => c.tris.length > leafTris).reduce((b, c) => b + c.tris.length, 0), 0);
  const leafy = total - fixed;
  const keep = Math.max(0.05, Math.min(1, (max - fixed) / Math.max(leafy, 1)));
  const grow = Math.min(1.5, Math.sqrt(1 / keep));
  let left = 0;
  for (const x of all) {
    const pos = x.pr.getAttribute('POSITION');
    const arr = pos.getArray();
    const out = [];
    let acc = 0;
    for (const c of x.comps) {
      let take = true;
      if (c.tris.length <= leafTris) {
        acc += keep;
        take = acc >= 1;
        if (take) acc -= 1;
        if (take && grow > 1.001) {
          const m = [0, 0, 0];
          for (const v of c.verts) for (let k = 0; k < 3; k++) m[k] += arr[v * 3 + k] / c.verts.size;
          for (const v of c.verts) for (let k = 0; k < 3; k++) arr[v * 3 + k] = m[k] + (arr[v * 3 + k] - m[k]) * grow;
        }
      }
      if (take) for (const t of c.tris) out.push(x.idx[t * 3], x.idx[t * 3 + 1], x.idx[t * 3 + 2]);
    }
    pos.setArray(arr);
    x.pr.getIndices().setArray(new Uint32Array(out));
    left += out.length / 3;
  }
  return left;
}

/** Brings the document to at most `max` triangles: the leaves thinned first (a decimated leaf turns to a blob, a
 * thinned crown stays leafy), then meshoptimizer on what is left (a few passes, the ratio scaled by what remains). */
async function simplifyTo(doc, max) {
  thinLeaves(doc, max * 0.97);
  await MeshoptSimplifier.ready;
  let ratio = Math.min(1, max / tris(doc));
  for (let pass = 0; pass < 6 && tris(doc) > max; pass++) {
    await doc.transform(weld({ tolerance: 0.0001 }), simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.01, ratio), error: 0.02 + pass * 0.03, lockBorder: false }));
    ratio = Math.max(0.01, ratio * (max / Math.max(tris(doc), 1)) * 0.95);
  }
  return tris(doc);
}

export async function main(argv) {
  const args = parseArgs(argv, { booleans: ['offline', 'dry'] });
  const chk = checkCliArgs(args, ['ids', 'offline', 'dry'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  const ids = typeof args.ids === 'string' ? args.ids.split(',') : Object.keys(PLANTS);
  const io = new NodeIO().registerExtensions([KHRMaterialsSpecular, KHRTextureTransform]);
  fs.mkdirSync(OUT, { recursive: true });
  let bad = 0;
  for (const id of ids) {
    const p = PLANTS[id];
    if (!p) { console.log(`${id}: not one of ${Object.keys(PLANTS).join(', ')}`); return 2; }
    const gltf = await download(p, { offline: !!args.offline });
    const levels = [];
    for (const max of p.tris) {
      const doc = await load(io, gltf, p);
      const n = await simplifyTo(doc, max);
      levels.push({ doc, n });
    }
    const file = path.join(OUT, `${id}.glb`);
    await writeModel(io, id, p, levels, file, path.dirname(gltf));
    console.log(`\n== ${id}: levels ${levels.map((l) => l.n).join(' / ')} / 4 triangles (from ${p.asset})`);
    const code = await intake([file, '--kind', id, '--licence', LICENCE, '--source', 'cc0_library', '--url', `https://polyhaven.com/a/${p.asset}`, '--author', p.author, ...(args.dry ? ['--dry'] : [])]);
    if (code !== 0) bad++;
    else if (!args.dry) {
      cleanKindDir(path.join(ROOT, 'game', 'assets', 'library', id), id);
      writeImportSettings(path.join(ROOT, 'game', 'assets', 'library', id, `${id}.glb`));
    }
  }
  return bad ? 1 : 0;
}

/** One .glb: levels 0 and 1 from the simplified scans (<id>_LOD0, <id>_LOD1), level 2 two crossed cards of the leaves
 * image (<id>_LOD2: 4 triangles a side), the capsule (a tree) and the front marker. The images go in at
 * `leafImage` px (jpeg). */
async function writeModel(io, id, p, levels, file, srcDir) {
  const { Document } = await import('@gltf-transform/core');
  const out = new Document();
  const buf = out.createBuffer();
  const scene = out.createScene(id);
  const root = out.createNode(id);
  scene.addChild(root);
  const mats = new Map();
  const imageOf = async (tex) => {
    const img = tex.getImage();
    const small = await sharp(Buffer.from(img)).resize(p.leafImage, p.leafImage, { fit: 'inside' }).jpeg({ quality: 88 }).toBuffer();
    return out.createTexture(tex.getName()).setImage(small).setMimeType('image/jpeg');
  };
  const matFor = async (m) => {
    if (mats.has(m.getName())) return mats.get(m.getName());
    const tex = m.getBaseColorTexture();
    const nm = out.createMaterial(m.getName()).setDoubleSided(true).setRoughnessFactor(0.8).setMetallicFactor(0);
    if (tex) nm.setBaseColorTexture(await imageOf(tex));
    mats.set(m.getName(), nm);
    return nm;
  };
  let top = 0;
  let half = 0;
  // the foot of level 0 after the thinning (its lowest leaf may be gone): every level drops by it, so the plant stands
  // on the ground
  let foot = Infinity;
  for (const n of levels[0].doc.getRoot().listNodes().filter((x) => x.getMesh())) {
    const t = n.getTranslation();
    const sc = n.getScale();
    for (const pr of n.getMesh().listPrimitives()) {
      const pos = pr.getAttribute('POSITION').getArray();
      const used = new Set(pr.getIndices().getArray());
      for (const v of used) foot = Math.min(foot, pos[v * 3 + 1] * sc[1] + t[1]);
    }
  }
  if (!Number.isFinite(foot)) foot = 0;
  for (const [lod, l] of levels.entries()) {
    const node = out.createNode(`${id}_LOD${lod}`);
    const mesh = out.createMesh(`${id}_LOD${lod}`);
    for (const n of l.doc.getRoot().listNodes().filter((x) => x.getMesh())) {
      const t = n.getTranslation();
      const s = n.getScale();
      for (const pr of n.getMesh().listPrimitives()) {
        const pos = pr.getAttribute('POSITION').getArray();
        const nor = pr.getAttribute('NORMAL')?.getArray();
        const uv = pr.getAttribute('TEXCOORD_0')?.getArray();
        const P = new Float32Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) {
          for (let k = 0; k < 3; k++) P[i + k] = pos[i + k] * s[k] + t[k] - (k === 1 ? foot : 0);
          if (lod === 0) { top = Math.max(top, P[i + 1]); half = Math.max(half, Math.hypot(P[i], P[i + 2])); }
        }
        const np = out.createPrimitive().setMaterial(await matFor(pr.getMaterial()))
          .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(P).setBuffer(buf));
        if (nor) np.setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(nor)).setBuffer(buf));
        if (uv) np.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buf));
        np.setIndices(out.createAccessor().setType('SCALAR').setArray(new Uint32Array(pr.getIndices().getArray())).setBuffer(buf));
        mesh.addPrimitive(np);
      }
    }
    node.setMesh(mesh);
    root.addChild(node);
  }
  // level 2: two crossed cards of the leaf image over the crown (cut out per pixel by the shader)
  const leaf = [...mats.values()].find((m) => m.getName() === 'foliage_scan');
  const w = half * 0.9;
  const y0 = top * 0.12;
  const P = [];
  const U = [];
  const I = [];
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const b = P.length / 3;
    P.push(-w * ax, y0, -w * az, w * ax, y0, w * az, w * ax, top, w * az, -w * ax, top, -w * az);
    U.push(0, 1, 1, 1, 1, 0, 0, 0);
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const nrm = [];
  for (let i = 0; i < P.length / 3; i++) nrm.push(0, 0, 1);
  const cards = out.createPrimitive().setMaterial(leaf)
    .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
    .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buf))
    .setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(new Float32Array(U)).setBuffer(buf))
    .setIndices(out.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf));
  const n2 = out.createNode(`${id}_LOD2`).setMesh(out.createMesh(`${id}_LOD2`).addPrimitive(cards));
  root.addChild(n2);
  root.addChild(out.createNode('front').setTranslation([0, top * 0.5, -half - 0.05]));
  const glb = Buffer.from(await io.writeBinary(out));
  const jl = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + jl));
  const bl = glb.length > 20 + jl ? glb.readUInt32LE(20 + jl) : 0;
  const bin = bl ? glb.subarray(28 + jl, 28 + jl + bl) : null;
  // a tree's trunk collides (OMI_physics_body / OMI_physics_shape, as Godot's own exporter writes them)
  if (p.collision) {
    doc.extensionsUsed = [...new Set([...(doc.extensionsUsed || []), 'OMI_physics_body', 'OMI_physics_shape'])];
    const h = Math.max(top * 0.6, p.collision.radius * 2);
    doc.extensions = { ...(doc.extensions || {}), OMI_physics_shape: { shapes: [{ type: 'capsule', capsule: { radius: p.collision.radius, height: h } }] } };
    const body = doc.nodes.length;
    doc.nodes.push({ name: `${id}_body`, extensions: { OMI_physics_body: { motion: { type: 'static' } } }, children: [body + 1] });
    doc.nodes.push({ name: `${id}_shape`, translation: [0, h / 2, 0], extensions: { OMI_physics_body: { collider: { shape: 0 } } } });
    const rootIdx = doc.nodes.findIndex((n) => n.name === id);
    doc.nodes[rootIdx].children = [...(doc.nodes[rootIdx].children || []), body];
  }
  fs.writeFileSync(file, packGlb(doc, bin));
  return file;
}

/** A binary glTF from its JSON and its one buffer (the extensions added above survive: no reader in between). */
export function packGlb(json, bin) {
  const j = Buffer.from(JSON.stringify(json));
  const jpad = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.from(bin || new Uint8Array(0));
  const bpad = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, 0)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jpad.length + (bpad.length ? 8 + bpad.length : 0), 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jpad.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const parts = [head, jh, jpad];
  if (bpad.length) {
    const bh = Buffer.alloc(8);
    bh.writeUInt32LE(bpad.length, 0);
    bh.writeUInt32LE(0x004e4942, 4);
    parts.push(bh, bpad);
  }
  return Buffer.concat(parts);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
