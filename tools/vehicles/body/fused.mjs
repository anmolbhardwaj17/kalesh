#!/usr/bin/env node
// The fused fixture of the body intake (P2-335): the test saloon's code-built pack merged into ONE mesh with no part
// names (game/vehicles/tools/pack_fused.gd), its materials named only by class, plus four plain wheel drums at the
// fitted wheel centres (they stand it on the ground and give the wheel centres; the intake removes them). Written to
// assets_inbox/vehicles_raw/test_saloon_fused.glb (gitignored, rebuilt by this tool). Then
//   node tools/vehicles/build.mjs --body test_saloon_fused
// cuts it into parts again with tools/vehicles/bodies/test_saloon_fused.parts.json (the cut path of section 6 step 3).
//   node tools/vehicles/body/fused.mjs [car id]      default test_saloon
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const NAMES = { cls_0: 'paint', cls_1: 'trim', cls_2: 'dark', cls_3: 'metal', cls_4: 'interior', cls_5: 'lamp_head', cls_6: 'lamp_tail', cls_7: 'lamp_amber', cls_8: 'plate', cls_9: 'trim_clad', cls_10: 'tyre', cls_11: 'metal_rim', glass: 'glass', lens_5: 'glass_lens_head', lens_6: 'glass_lens_tail', lens_7: 'glass_lens_amber' };
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

const car = process.argv[2] || 'test_saloon';
const tmp = path.join(ROOT, 'harness/reports/cars/import', `${car}_fused.json`);
fs.mkdirSync(path.dirname(tmp), { recursive: true });
const godot = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const r = spawnSync(godot, ['--headless', '--path', path.join(ROOT, 'game'), '-s', 'res://vehicles/tools/pack_fused.gd', '--', car, tmp], { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
if (r.status !== 0 || !fs.existsSync(tmp)) {
  console.error(`pack_fused failed (${r.status}): ${(r.stdout || '').slice(-600)} ${(r.stderr || '').slice(-600)}`);
  process.exit(1);
}
const d = JSON.parse(fs.readFileSync(tmp, 'utf8'));
const doc = new Document();
const buf = doc.createBuffer();
const mesh = doc.createMesh('fused');
const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
for (const key of Object.keys(d.groups).sort()) {
  const g = d.groups[key];
  const nv = g.verts.length / 3;
  const C = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) C.set([srgb2lin(g.cols[i * 3]), srgb2lin(g.cols[i * 3 + 1]), srgb2lin(g.cols[i * 3 + 2]), 1], i * 4);
  const mat = doc.createMaterial(NAMES[key] || key);
  if (key === 'glass' || key.startsWith('lens')) mat.setAlphaMode('BLEND').setBaseColorFactor([0.5, 0.5, 0.5, 0.1]);
  mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc(Float32Array.from(g.verts), 'VEC3'))
    .setAttribute('NORMAL', acc(Float32Array.from(g.norms), 'VEC3')).setAttribute('COLOR_0', acc(C, 'VEC4')));
}
const scene = doc.createScene('fused');
scene.addChild(doc.createNode('fused').setMesh(mesh));
// the wheel drums: 24 sided, centred on the fitted wheel centres, standing on y 0
const tyre = doc.createMaterial('tyre');
const [tf, tr] = d.tracks;
for (const [name, x, z] of [['wheel_fl', -tf / 2, 0], ['wheel_fr', tf / 2, 0], ['wheel_rl', -tr / 2, d.wheelbase], ['wheel_rr', tr / 2, d.wheelbase]]) {
  const P = [];
  const N = [];
  const S = 24;
  for (let i = 0; i < S; i++) {
    const a0 = (i / S) * Math.PI * 2;
    const a1 = ((i + 1) / S) * Math.PI * 2;
    const p = (a, s) => [x + s * d.tyreW / 2, d.tyreR + Math.cos(a) * d.tyreR, z + Math.sin(a) * d.tyreR];
    const n = (a) => [0, Math.cos(a), Math.sin(a)];
    P.push(...p(a0, -1), ...p(a1, -1), ...p(a1, 1), ...p(a0, -1), ...p(a1, 1), ...p(a0, 1));
    N.push(...n(a0), ...n(a1), ...n(a1), ...n(a0), ...n(a1), ...n(a0));
  }
  const m = doc.createMesh(name).addPrimitive(doc.createPrimitive().setMaterial(tyre).setAttribute('POSITION', acc(Float32Array.from(P), 'VEC3')).setAttribute('NORMAL', acc(Float32Array.from(N), 'VEC3')));
  scene.addChild(doc.createNode(name).setMesh(m));
}
doc.getRoot().setDefaultScene(scene);
doc.getRoot().getAsset().extras = { title: `${car} fused fixture`, author: 'Kalesh (made in code)', license: 'own work (the game\'s code-built test body)', source: '' };
const out = path.join(ROOT, 'assets_inbox/vehicles_raw', `${car}_fused.glb`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, await new NodeIO().writeBinary(doc));
fs.writeFileSync(path.join(ROOT, 'harness/reports/cars/import', `${car}_fused_boxes.json`), JSON.stringify(d.boxes, null, 1));
console.log(`fused fixture ${out}: ${Object.keys(d.groups).length} materials; part boxes in harness/reports/cars/import/${car}_fused_boxes.json`);
