// Ray casting over a triangle soup (P2-455): a uniform grid of cells, each with the triangles that pass near it, walked
// cell by cell (3D DDA). Used by the side keeper (sides.mjs: which surface lies in front of a vertex along its normal,
// before and after the cut) and the headless shade view (shade.mjs: what a camera pixel sees first, front or back
// face). Positions in metres; no allocation per ray beyond the answer.

/**
 * The grid over triangles. pos: Float32Array (x, y, z per vertex), idx: Uint32Array (three per triangle), opts.cell
 * (metres, default 0.02), opts.pad (metres: a triangle is listed in every cell within pad of its plane, default 0).
 * Answers {lo, cell, n: [nx, ny, nz], start (cell -> first slot), list (slots -> triangle), pos, idx}.
 */
export function buildGrid(pos, idx, opts = {}) {
  const cell = opts.cell ?? 0.02;
  const pad = opts.pad ?? 0;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < idx.length; i++) {
    const o = idx[i] * 3;
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], pos[o + a]);
      hi[a] = Math.max(hi[a], pos[o + a]);
    }
  }
  for (let a = 0; a < 3; a++) {
    lo[a] -= cell + pad;
    hi[a] += cell + pad;
  }
  const n = [0, 1, 2].map((a) => Math.max(1, Math.ceil((hi[a] - lo[a]) / cell)));
  const T = idx.length / 3;
  // two passes: count the cells of each triangle, then fill
  const counts = new Uint32Array(n[0] * n[1] * n[2] + 1);
  const visit = (t, fn) => {
    const ia = idx[t * 3] * 3, ib = idx[t * 3 + 1] * 3, ic = idx[t * 3 + 2] * 3;
    const ax = pos[ia], ay = pos[ia + 1], az = pos[ia + 2];
    const ux = pos[ib] - ax, uy = pos[ib + 1] - ay, uz = pos[ib + 2] - az;
    const wx = pos[ic] - ax, wy = pos[ic + 1] - ay, wz = pos[ic + 2] - az;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const i0 = [0, 1, 2].map((a) => Math.max(0, Math.floor((Math.min(pos[ia + a], pos[ib + a], pos[ic + a]) - pad - lo[a]) / cell)));
    const i1 = [0, 1, 2].map((a) => Math.min(n[a] - 1, Math.floor((Math.max(pos[ia + a], pos[ib + a], pos[ic + a]) + pad - lo[a]) / cell)));
    // a cell is kept when the triangle's plane passes within half its diagonal (plus pad) of its centre
    const reach = cell * 0.8661 + pad;
    for (let x = i0[0]; x <= i1[0]; x++) {
      for (let y = i0[1]; y <= i1[1]; y++) {
        for (let z = i0[2]; z <= i1[2]; z++) {
          const cx = lo[0] + (x + 0.5) * cell - ax, cy = lo[1] + (y + 0.5) * cell - ay, cz = lo[2] + (z + 0.5) * cell - az;
          if (Math.abs(cx * nx + cy * ny + cz * nz) > reach) continue;
          fn((x * n[1] + y) * n[2] + z);
        }
      }
    }
  };
  for (let t = 0; t < T; t++) visit(t, (c) => counts[c + 1]++);
  for (let c = 1; c < counts.length; c++) counts[c] += counts[c - 1];
  const list = new Uint32Array(counts[counts.length - 1]);
  const fill = counts.slice(0, -1);
  for (let t = 0; t < T; t++) visit(t, (c) => (list[fill[c]++] = t));
  return { lo, cell, n, start: counts, list, pos, idx };
}

/**
 * Möller-Trumbore: the distance along the ray (o, d) to triangle t of the grid, or -1. bary: an optional array the
 * hit's barycentric (u, v) goes into.
 */
export function hitTri(g, t, ox, oy, oz, dx, dy, dz, bary) {
  const { pos, idx } = g;
  const ia = idx[t * 3] * 3, ib = idx[t * 3 + 1] * 3, ic = idx[t * 3 + 2] * 3;
  const e1x = pos[ib] - pos[ia], e1y = pos[ib + 1] - pos[ia + 1], e1z = pos[ib + 2] - pos[ia + 2];
  const e2x = pos[ic] - pos[ia], e2y = pos[ic + 1] - pos[ia + 1], e2z = pos[ic + 2] - pos[ia + 2];
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-18) return -1;
  const inv = 1 / det;
  const tx = ox - pos[ia], ty = oy - pos[ia + 1], tz = oz - pos[ia + 2];
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  if (bary) {
    bary[0] = u;
    bary[1] = v;
  }
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

/** The unit face normal of triangle t (wound a, b, c). */
export function faceNormal(g, t) {
  const { pos, idx } = g;
  const ia = idx[t * 3] * 3, ib = idx[t * 3 + 1] * 3, ic = idx[t * 3 + 2] * 3;
  const ux = pos[ib] - pos[ia], uy = pos[ib + 1] - pos[ia + 1], uz = pos[ib + 2] - pos[ia + 2];
  const wx = pos[ic] - pos[ia], wy = pos[ic + 1] - pos[ia + 1], wz = pos[ic + 2] - pos[ia + 2];
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

/**
 * Walks the cells the segment o + d s, s in [t0, t1] (d unit) passes, calling visit(t) once a triangle per cell it is
 * listed in (a triangle may come again from another cell: callers keep their own best). visit answers true to stop
 * after the current cell (a first hit inside it is final).
 */
export function walk(g, ox, oy, oz, dx, dy, dz, t0, t1, visit) {
  const { lo, cell, n, start, list } = g;
  let s = t0;
  // clip the segment to the grid's box
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  for (let a = 0; a < 3; a++) {
    const lo_a = lo[a], hi_a = lo[a] + n[a] * cell;
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < lo_a || o[a] > hi_a) return;
      continue;
    }
    let ta = (lo_a - o[a]) / d[a], tb = (hi_a - o[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    s = Math.max(s, ta);
    t1 = Math.min(t1, tb);
  }
  if (s > t1) return;
  const p = [0, 1, 2].map((a) => o[a] + d[a] * (s + 1e-9));
  const c = [0, 1, 2].map((a) => Math.min(n[a] - 1, Math.max(0, Math.floor((p[a] - lo[a]) / cell))));
  const step = d.map((x) => (x > 0 ? 1 : x < 0 ? -1 : 0));
  const tMax = [0, 1, 2].map((a) => (step[a] === 0 ? Infinity : (lo[a] + (c[a] + (step[a] > 0 ? 1 : 0)) * cell - o[a]) / d[a]));
  const tDelta = [0, 1, 2].map((a) => (step[a] === 0 ? Infinity : cell / Math.abs(d[a])));
  for (;;) {
    const ci = (c[0] * n[1] + c[1]) * n[2] + c[2];
    let stop = false;
    for (let k = start[ci]; k < start[ci + 1]; k++) if (visit(list[k], Math.min(tMax[0], tMax[1], tMax[2]))) stop = true;
    if (stop) return;
    const a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
    if (tMax[a] > t1) return;
    c[a] += step[a];
    if (c[a] < 0 || c[a] >= n[a]) return;
    tMax[a] += tDelta[a];
  }
}

/**
 * The first triangle the ray (o, d unit) hits past tmin: {t, tri, u, v} or null. skip(tri): an optional filter.
 */
export function firstHit(g, ox, oy, oz, dx, dy, dz, tmin = 0, tmax = Infinity, skip = null) {
  let best = null;
  const bary = [0, 0];
  walk(g, ox, oy, oz, dx, dy, dz, tmin, tmax, (tri, cellEnd) => {
    if (skip && skip(tri)) return false;
    const t = hitTri(g, tri, ox, oy, oz, dx, dy, dz, bary);
    if (t > tmin && t < tmax && (!best || t < best.t)) best = { t, tri, u: bary[0], v: bary[1] };
    return best !== null && best.t <= cellEnd;
  });
  return best;
}

/** Every hit along the segment o + d s, s in [t0, t1]: [{t, tri}] sorted by t (each triangle once). */
export function allHits(g, ox, oy, oz, dx, dy, dz, t0, t1, skip = null) {
  const seen = new Set();
  const out = [];
  walk(g, ox, oy, oz, dx, dy, dz, t0, t1, (tri) => {
    if (seen.has(tri) || (skip && skip(tri))) return false;
    seen.add(tri);
    const t = hitTri(g, tri, ox, oy, oz, dx, dy, dz);
    if (t >= t0 && t <= t1) out.push({ t, tri });
    return false;
  });
  return out.sort((a, b) => a.t - b.t);
}
