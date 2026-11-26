// The layer lock of the body intake's gentle cut (P2-344 round 2): an imported car stacks thin layers a millimetre or
// two over each other (a black pillar applique on the painted frame, a garnish on the tailgate, rubbers in the window
// frames). A simplifier that may move a vertex a few millimetres pushes one layer through the other and the one below
// shows through in shards. Every vertex with another layer (another class, colour or part: a panel's own inner skin
// does not count) within `reach` along its normal (either way) is locked, with every copy of its point (attribute
// seams), so the cut only thins single skins (the big panels).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { STRIDE } from '../build.mjs';

/** m: the shared buffer; idx: the triangles to test against. Answers {lock: Uint8Array a vertex, count}. */
export function layerLock(m, idx, { reach = 0.008, near = 0.0003 } = {}) {
  const nv = m.v.length / STRIDE;
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) pos.set([m.v[i * STRIDE], m.v[i * STRIDE + 1], m.v[i * STRIDE + 2]], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
  const bvh = new MeshBVH(geo);
  const ray = new THREE.Ray();
  const n = new THREE.Vector3();
  const used = new Uint8Array(nv);
  for (const v of idx) used[v] = 1;
  const lum = (i) => 0.2126 * m.v[i * STRIDE + 6] + 0.7152 * m.v[i * STRIDE + 7] + 0.0722 * m.v[i * STRIDE + 8];
  const differs = (i, j) => m.v[i * STRIDE + 11] % 16 !== m.v[j * STRIDE + 11] % 16 || m.v[i * STRIDE + 13] !== m.v[j * STRIDE + 13] || Math.abs(lum(i) - lum(j)) > 0.05;
  const key = (i) => `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
  const hitAt = new Set();
  for (let i = 0; i < nv; i++) {
    if (!used[i]) continue;
    n.set(m.v[i * STRIDE + 3], m.v[i * STRIDE + 4], m.v[i * STRIDE + 5]);
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    for (const s of [1, -1]) {
      ray.origin.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      ray.direction.copy(n).multiplyScalar(s);
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, near, reach);
      // a layer is another class, colour or part over this one (a panel's own inner skin is not: it never shows)
      if (hit && hit.face && differs(i, hit.face.a)) {
        hitAt.add(key(i));
        break;
      }
    }
  }
  const lock = new Uint8Array(nv);
  let count = 0;
  for (let i = 0; i < nv; i++) {
    if (used[i] && hitAt.has(key(i))) {
      lock[i] = 1;
      count++;
    }
  }
  return { lock, count };
}
