// The geometry numbers of the body audit (P2-331, harness/design/VEHICLE_PLATFORM.md section 8 "Numbers a body must
// meet"; run by tools/vehicles/audit.mjs). Pure functions over plain arrays: a mesh is {verts: [x, y, z, ...], idx:
// [a, b, c, ...], strip: [0 | 1 per triangle]} in metres.
//   silhouette(mesh, view, box, px)   the mesh projected on a view (side: z, y; top: z, x; front: x, y) as a mask
//   polygonMask(polys, view, box, px) the same for reference polygons ([[u, v], ...] in the view's axes)
//   overlap(a, b)                     intersection over union of two masks of one box
//   faceAngles(mesh)                  the largest angle between neighbouring faces on smooth skin (feature strips
//                                     left out) with where it is, and the worst few
//   slivers(mesh, minEdge, thin)      triangles with an edge under minEdge or thinner than 1 to thin (2 area over the
//                                     longest edge squared)

export const VIEWS = { side: [2, 1], top: [2, 0], front: [0, 1] };

/** The bounding box [u0, v0, u1, v1] of several point lists in a view's axes, grown by pad. */
export function viewBox(lists, pad = 0.02) {
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const pts of lists) for (const [u, v] of pts) { u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v); }
  return [u0 - pad, v0 - pad, u1 + pad, v1 + pad];
}

/** The mesh's vertices in a view's axes: [[u, v], ...]. */
export function project(mesh, view) {
  const [a, b] = VIEWS[view];
  const out = [];
  for (let i = 0; i < mesh.verts.length; i += 3) out.push([mesh.verts[i + a], mesh.verts[i + b]]);
  return out;
}

function makeMask(box, px) {
  const w = Math.max(1, Math.ceil((box[2] - box[0]) / px));
  const h = Math.max(1, Math.ceil((box[3] - box[1]) / px));
  return { w, h, px, box, data: new Uint8Array(w * h) };
}

// fills the pixels whose centres lie inside the triangle (u, v points)
function fillTri(m, p0, p1, p2) {
  const [u0, v0] = m.box;
  const x = [p0[0], p1[0], p2[0]].map((u) => (u - u0) / m.px);
  const y = [p0[1], p1[1], p2[1]].map((v) => (v - v0) / m.px);
  const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
  if (Math.abs(area) < 1e-12) return;
  const s = area > 0 ? 1 : -1;
  const xa = Math.max(0, Math.floor(Math.min(...x))), xb = Math.min(m.w - 1, Math.ceil(Math.max(...x)));
  const ya = Math.max(0, Math.floor(Math.min(...y))), yb = Math.min(m.h - 1, Math.ceil(Math.max(...y)));
  for (let py = ya; py <= yb; py++) {
    const cy = py + 0.5;
    for (let pxx = xa; pxx <= xb; pxx++) {
      const cx = pxx + 0.5;
      const e0 = ((x[1] - x[0]) * (cy - y[0]) - (y[1] - y[0]) * (cx - x[0])) * s;
      const e1 = ((x[2] - x[1]) * (cy - y[1]) - (y[2] - y[1]) * (cx - x[1])) * s;
      const e2 = ((x[0] - x[2]) * (cy - y[2]) - (y[0] - y[2]) * (cx - x[2])) * s;
      if (e0 >= 0 && e1 >= 0 && e2 >= 0) m.data[py * m.w + pxx] = 1;
    }
  }
}

export function silhouette(mesh, view, box, px = 0.002) {
  const m = makeMask(box, px);
  const p = project(mesh, view);
  for (let t = 0; t < mesh.idx.length; t += 3) fillTri(m, p[mesh.idx[t]], p[mesh.idx[t + 1]], p[mesh.idx[t + 2]]);
  return m;
}

/** Reference polygons filled even-odd per polygon (scanline), unioned. */
export function polygonMask(polys, box, px = 0.002) {
  const m = makeMask(box, px);
  const [u0, v0] = box;
  for (const poly of polys) {
    const n = poly.length;
    let lo = Infinity, hi = -Infinity;
    for (const q of poly) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
    const pa = Math.max(0, Math.floor((lo - v0) / px - 0.5)), pb = Math.min(m.h - 1, Math.ceil((hi - v0) / px));
    for (let py = pa; py <= pb; py++) {
      const y = v0 + (py + 0.5) * px;
      const xs = [];
      for (let i = 0; i < n; i++) {
        const [ax, ay] = poly[i];
        const [bx, by] = poly[(i + 1) % n];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil((xs[k] - u0) / px - 0.5));
        const b = Math.min(m.w - 1, Math.floor((xs[k + 1] - u0) / px - 0.5));
        for (let pxx = a; pxx <= b; pxx++) m.data[py * m.w + pxx] = 1;
      }
    }
  }
  return m;
}

export function overlap(a, b) {
  let inter = 0, uni = 0;
  for (let i = 0; i < a.data.length; i++) {
    const x = a.data[i], y = b.data[i];
    if (x & y) inter++;
    if (x | y) uni++;
  }
  return uni ? inter / uni : 1;
}

function welded(mesh) {
  const key = new Map();
  const map = new Int32Array(mesh.verts.length / 3);
  for (let i = 0; i < map.length; i++) {
    const k = `${Math.round(mesh.verts[i * 3] * 1e5)},${Math.round(mesh.verts[i * 3 + 1] * 1e5)},${Math.round(mesh.verts[i * 3 + 2] * 1e5)}`;
    if (!key.has(k)) key.set(k, i);
    map[i] = key.get(k);
  }
  return map;
}

function faceNormal(v, a, b, c) {
  const ux = v[b * 3] - v[a * 3], uy = v[b * 3 + 1] - v[a * 3 + 1], uz = v[b * 3 + 2] - v[a * 3 + 2];
  const wx = v[c * 3] - v[a * 3], wy = v[c * 3 + 1] - v[a * 3 + 1], wz = v[c * 3 + 2] - v[a * 3 + 2];
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
  const l = Math.hypot(nx, ny, nz);
  return l > 0 ? [nx / l, ny / l, nz / l] : null;
}

/** The largest angle (degrees) between two faces sharing an edge, neither a feature strip face; also how many edges
 * are shared by more than two faces (should be 0) and the worst few with where they are. */
export function faceAngles(mesh, top = 5) {
  const map = welded(mesh);
  const v = mesh.verts;
  const edges = new Map();
  const nt = mesh.idx.length / 3;
  const norms = [];
  for (let t = 0; t < nt; t++) {
    const a = map[mesh.idx[t * 3]], b = map[mesh.idx[t * 3 + 1]], c = map[mesh.idx[t * 3 + 2]];
    norms.push(faceNormal(v, a, b, c));
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = p < q ? `${p},${q}` : `${q},${p}`;
      const e = edges.get(k);
      if (e) e.push(t); else edges.set(k, [t]);
    }
  }
  const worst = [];
  let max = 0, nonManifold = 0, open = 0, checked = 0;
  for (const [k, ts] of edges) {
    if (ts.length === 1) { open++; continue; }
    if (ts.length > 2) { nonManifold++; continue; }
    const [s, t] = ts;
    if (mesh.strip[s] || mesh.strip[t]) continue;
    const n1 = norms[s], n2 = norms[t];
    if (!n1 || !n2) continue;
    checked++;
    const ang = (Math.acos(Math.max(-1, Math.min(1, n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]))) * 180) / Math.PI;
    if (ang > max) max = ang;
    if (worst.length < top || ang > worst[worst.length - 1].deg) {
      const [p] = k.split(',').map(Number);
      worst.push({ deg: +ang.toFixed(2), at: [v[p * 3], v[p * 3 + 1], v[p * 3 + 2]].map((x) => +x.toFixed(3)) });
      worst.sort((x, y) => y.deg - x.deg);
      if (worst.length > top) worst.pop();
    }
  }
  return { maxDeg: +max.toFixed(2), checkedEdges: checked, openEdges: open, nonManifold, worst };
}

/** Triangles with an edge under minEdge (m) or thinner than 1 to thin. */
export function slivers(mesh, minEdge = 0.004, thin = 30) {
  const v = mesh.verts;
  let short = 0, thinN = 0, minE = Infinity, minRatio = Infinity;
  const sample = [];
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const ids = [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]];
    const P = ids.map((i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]);
    const L = [0, 1, 2].map((k) => Math.hypot(...P[k].map((x, j) => x - P[(k + 1) % 3][j])));
    const n = faceNormal(v, ...ids);
    const ux = P[1].map((x, j) => x - P[0][j]), wx = P[2].map((x, j) => x - P[0][j]);
    const cr = [ux[1] * wx[2] - ux[2] * wx[1], ux[2] * wx[0] - ux[0] * wx[2], ux[0] * wx[1] - ux[1] * wx[0]];
    const a2 = Math.hypot(...cr);
    const lmax = Math.max(...L);
    const ratio = lmax > 0 ? a2 / (lmax * lmax) : 0;
    const le = Math.min(...L);
    minE = Math.min(minE, le);
    minRatio = Math.min(minRatio, ratio);
    const bad = le < minEdge || ratio < 1 / thin || !n;
    if (le < minEdge) short++;
    if (ratio < 1 / thin) thinN++;
    if (bad && sample.length < 5) sample.push({ tri: t / 3, minEdgeMm: +(le * 1000).toFixed(2), thin: +(1 / Math.max(ratio, 1e-9)).toFixed(1), at: P[0].map((x) => +x.toFixed(3)) });
  }
  return { short, thin: thinN, minEdgeMm: +(minE * 1000).toFixed(2), thinnest: +(1 / Math.max(minRatio, 1e-9)).toFixed(1), sample };
}
