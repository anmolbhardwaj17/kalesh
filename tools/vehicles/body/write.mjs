// Step 10 of the body intake (P2-335): the body pack as one .glb. Node part_<id>_l<k> per part and level (none for an
// empty level), node `far` (the far proxy, part id 0), each one primitive with POSITION, NORMAL, COLOR_0 (sRGB, the
// vehicle build's convention), TEXCOORD_1 (class, occlusion) and _CUSTOM0 (four unsigned bytes, normalised), indices
// as unsigned ints, every accessor tightly packed (game/vehicles/platform/pack_import.gd reads them straight from the
// binary chunk). The pack data (id, source, needs, order, parts with mount, damage, budget, hull; mounts; belt; paint
// reference) rides in the scene extras as `kalesh_pack`; the credit also in asset.extras. Deterministic: the same input
// gives the same bytes (no dates, no timings).
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO, VertexLayout } from '@gltf-transform/core';

const lin2srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function primitive(doc, buf, lv, mat, raw = false) {
  const n = lv.verts.length;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 4);
  const U = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    P.set(lv.verts[i], i * 3);
    N.set(lv.norms[i], i * 3);
    C.set([lin2srgb(lv.cols[i][0]), lin2srgb(lv.cols[i][1]), lin2srgb(lv.cols[i][2]), 1], i * 4);
    U.set(lv.uv2s[i], i * 2);
  }
  const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  // a raw pack's colours in bytes (a quarter of the floats: the full file must stay a committable size)
  const col = raw ? acc(Uint8Array.from(C, (x) => Math.round(Math.min(1, Math.max(0, x)) * 255)), 'VEC4').setNormalized(true) : acc(C, 'VEC4');
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc(Uint32Array.from(lv.idx), 'SCALAR'))
    .setAttribute('POSITION', acc(P, 'VEC3')).setAttribute('COLOR_0', col)
    .setAttribute('_CUSTOM0', acc(Uint8Array.from(lv.custom), 'VEC4').setNormalized(true));
  if (!raw) return prim.setAttribute('NORMAL', acc(N, 'VEC3')).setAttribute('TEXCOORD_1', acc(U, 'VEC2'));
  // a raw pack: the normal as four signed bytes (_NORMAL8) and the class and occlusion as bytes (_CLSAO: class, occlusion
  // times 255), 8 bytes a vertex instead of 20
  const N8 = new Int8Array(n * 4);
  const CA = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) N8[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, N[i * 3 + k])) * 127);
    CA[i * 4] = Math.round(U[i * 2]);
    CA[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, U[i * 2 + 1])) * 255);
  }
  return prim.setAttribute('_NORMAL8', acc(N8, 'VEC4').setNormalized(true)).setAttribute('_CLSAO', acc(CA, 'VEC4'));
}

/** data: the pack data; levels[part index][level]: finished levels (or null); far: the far proxy. Answers bytes. */
export async function writePack(data, levels, far, file, wheels = null) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const body = doc.createMaterial('pack_body').setRoughnessFactor(0.6);
  const glass = doc.createMaterial('pack_glass').setBaseColorFactor([0.1, 0.12, 0.14, 0.5]).setAlphaMode('BLEND');
  const scene = doc.createScene('pack');
  data.order.forEach((pid, pi) => {
    const mat = data.parts[pid].glass ? glass : body;
    for (let L = 0; L < 4; L++) {
      const lv = levels[pi][L];
      if (!lv || !lv.idx.length) continue;
      const name = `part_${pid}_l${L}`;
      scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive(doc, buf, lv, mat, !!data.raw))));
    }
    data.parts[pid].levels = 4;
  });
  // the visual wheels (wheel.mjs): wheel_<side>_l<k> about the hub centre, caliper_<side>_l<k>
  for (const side of ['r', 'l']) {
    const w = wheels && wheels[side];
    if (!w) continue;
    for (const [kind, lvls] of [['wheel', w.levels], ['caliper', w.caliper]]) {
      (lvls || []).forEach((lv, L) => {
        if (!lv.idx.length) return;
        const name = `${kind}_${side}_l${L}`;
        scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive(doc, buf, lv, body, !!data.raw))));
      });
    }
  }
  if (far.idx.length) scene.addChild(doc.createNode('far').setMesh(doc.createMesh('far').addPrimitive(primitive(doc, buf, far, body, !!data.raw))));
  scene.setExtras({ kalesh_pack: data });
  doc.getRoot().setDefaultScene(scene);
  const asset = doc.getRoot().getAsset();
  asset.generator = 'kalesh tools/vehicles/build.mjs --body';
  asset.extras = { title: data.source.title, author: data.source.author, source: data.source.url, license: data.source.licence, credit: data.source.credit };
  const bin = await new NodeIO().setVertexLayout(VertexLayout.SEPARATE).writeBinary(doc);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bin);
  return bin.length;
}
