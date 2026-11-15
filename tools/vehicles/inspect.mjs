#!/usr/bin/env node
// Prints what each raw vehicle model holds (P2-054): triangles, materials (with texture use), node names, bounds and the
// CC-BY credit from asset.extras. One model at a time (the machine load rule).
//   node tools/vehicles/inspect.mjs [file ...]     default: every .glb in assets_inbox/vehicles_raw
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { getBounds } from '@gltf-transform/functions';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const RAW = path.join(ROOT, 'assets_inbox/vehicles_raw');
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(RAW).filter((f) => f.endsWith('.glb')).map((f) => path.join(RAW, f));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const verbose = process.env.V === '1';
for (const f of files) {
  const doc = await io.read(f);
  const root = doc.getRoot();
  let tris = 0;
  const perMat = new Map();
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices();
      const n = idx ? idx.getCount() / 3 : p.getAttribute('POSITION').getCount() / 3;
      tris += n;
      const m = p.getMaterial();
      const k = m ? m.getName() : '(none)';
      perMat.set(k, (perMat.get(k) || 0) + n);
    }
  }
  const extras = root.getAsset().extras || {};
  const b = getBounds(root.listScenes()[0]);
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(2));
  console.log(`\n== ${path.basename(f)}  tris ${tris}  meshes ${root.listMeshes().length}  nodes ${root.listNodes().length}  materials ${root.listMaterials().length}  textures ${root.listTextures().length}  size ${size.join(' x ')}`);
  console.log(`   credit: ${JSON.stringify(extras).slice(0, 400)}`);
  console.log(`   ext: ${root.listExtensionsUsed().map((e) => e.extensionName).join(', ')}`);
  for (const m of root.listMaterials()) {
    const t = m.getBaseColorTexture();
    const c = m.getBaseColorFactor().map((v) => v.toFixed(2)).join(',');
    if (verbose || root.listMaterials().length <= 40)
      console.log(`   mat ${m.getName().slice(0, 40).padEnd(40)} tris ${String(perMat.get(m.getName()) || 0).padStart(7)} col ${c} ${t ? 'tex ' + (t.getSize() || []).join('x') : ''} a ${m.getAlphaMode()} met ${m.getMetallicFactor().toFixed(1)} rough ${m.getRoughnessFactor().toFixed(1)}`);
  }
  if (verbose) for (const n of root.listNodes()) if (n.getMesh()) console.log(`   node ${n.getName()}`);
}
