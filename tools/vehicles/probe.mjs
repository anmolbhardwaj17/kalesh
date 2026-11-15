// Which raw parts (node|mesh|material, class) have vertices near a point, after the build's fit to metres (P2-054 debugging).
//   node tools/vehicles/probe.mjs <id> x y z radius     (or <id> parts: every part with its class and box)
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { MODELS, RAW_DIR } = await import(ROOT + '/tools/vehicles/models.mjs');
const b = await import(ROOT + '/tools/vehicles/build.mjs');
const [id, ...pt] = process.argv.slice(2);
const cfg = MODELS.find((m) => m.id === id);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(RAW_DIR, cfg.file));
if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')) await doc.transform((await import('@gltf-transform/functions')).metalRough());
const flat = await b.flattenForProbe(doc, cfg);
if (pt[0] === 'parts') {
  // every part: label, class, triangles, box centre and size (metres)
  for (const p of flat.parts) {
    const c = p.box.getCenter(new (await import('three')).Vector3());
    const s = p.box.getSize(new (await import('three')).Vector3());
    console.log(`${p.label.padEnd(60)} ${p.cls.padEnd(9)} ${String(p.idx.length / 3).padStart(7)} c ${c.toArray().map((v) => v.toFixed(2)).join(',')} s ${s.toArray().map((v) => v.toFixed(2)).join(',')}`);
  }
  process.exit(0);
}
const [x, y, z, r] = pt.map(Number);
const hits = new Map();
for (const p of flat.parts) {
  for (let i = 0; i < p.pos.length; i += 3) {
    if (Math.hypot(p.pos[i] - x, p.pos[i + 1] - y, p.pos[i + 2] - z) < r) {
      const k = `${p.label} cls=${p.cls} tex=${!!p.tex}`;
      hits.set(k, (hits.get(k) || 0) + 1);
    }
  }
}
console.log([...hits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15));
