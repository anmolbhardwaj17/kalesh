// The weld after the surface normals (P2-460 round 2). The intake keeps a vertex copy for every corner whose file
// normal differs by a hundredth (intake.mjs mergeBuckets): the Bichhoo's panels hold 1.4 to 1.5 copies a point, and
// every copy pair is a seam the simplifier may only collapse along. Cut at 26 to 32 mm a triangle, the seams held the
// tailgate's and the quarters' vertices in rows the file's normals drew, not where the panel bends: the cut surface
// rippled under grey paint at 1 to 3 m (bichhoo_close_rear, close_side). Once the normals come from the surface
// (intake.mjs surfaceNormals), copies of a point that share their faces get the same normal, so they are one vertex
// again: welded here, the gentle cut sees one connected panel (a hard edge keeps its copies: their face sets differ).
import { STRIDE } from '../build.mjs';

/**
 * Welds the copies of a point that agree in every attribute: position (0.1 mm), normal (a thousandth), colour (as the
 * intake keys it, 1/255) and the exact class, role, part and mark fields. In place on {v, idx}; answers
 * {before, after} vertex counts. Triangles that fold to a line are dropped.
 */
export function weldCopies(m) {
  const n = m.v.length / STRIDE;
  const q = (x, s) => Math.round(x * s);
  const map = new Map();
  const remap = new Int32Array(n);
  const keep = [];
  for (let j = 0; j < n; j++) {
    const o = j * STRIDE;
    const v = m.v;
    const key = [q(v[o], 1e4), q(v[o + 1], 1e4), q(v[o + 2], 1e4), q(v[o + 3], 1e3), q(v[o + 4], 1e3), q(v[o + 5], 1e3),
      q(v[o + 6], 255), q(v[o + 7], 255), q(v[o + 8], 255)];
    for (let a = 9; a < STRIDE; a++) key.push(v[o + a]);
    const k = key.join(',');
    let r = map.get(k);
    if (r === undefined) {
      r = keep.length;
      map.set(k, r);
      keep.push(j);
    }
    remap[j] = r;
  }
  const out = new Float32Array(keep.length * STRIDE);
  keep.forEach((j, r) => out.set(m.v.subarray(j * STRIDE, (j + 1) * STRIDE), r * STRIDE));
  const tri = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = remap[m.idx[t]], b = remap[m.idx[t + 1]], c = remap[m.idx[t + 2]];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  m.v = out;
  m.idx = Uint32Array.from(tri);
  return { before: n, after: keep.length };
}
