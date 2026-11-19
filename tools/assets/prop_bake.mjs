#!/usr/bin/env node
// The detail bake of the code-made props (P2-264, docs/ARCHITECTURE.md "Library props"): a kind that names a BAKE in its
// script has a high-detail build (`high()`: the real carving, tiers, chips and smooth curves that do not fit the
// triangle budget) and the game mesh of each baked level carries a light map style atlas (UV2, Godot's
// lightmap_unwrap in tools/assets/props_export.gd). This bakes the high build onto that atlas, texel by texel:
//   _n.png  rgb  the high build's normal in the model's frame (object space: the props are rigid, never mirrored),
//           a    ambient occlusion (the high build and the ground plane it stands on, within `ao` metres)
//   _m.png  r    curvature (0.5 flat, over 0.5 convex: an arris, a rim; under 0.5 concave: a groove, a carved line)
//           g    height of the high surface over the game mesh (0.5 flush, under 0.5 cut in: dust settles there)
//           b    1 where the high surface was found, 0 where the ray missed (a stand-in normal)
// The game's library surface (lib_surface.gdshader, LIB_BAKE) lights the low mesh with this normal and places the
// kind's wear by these maps: dust in the carving, chips on the arrises, salt in the hollows, rust in the creases.
// The meshes come from the exporter as KPB1 files (`readMesh`). Deterministic: the same meshes bake the same maps.
//   node tools/assets/prop_bake.mjs --low <lod.bin> --high <high.bin> --out <prefix> --size W,H [--cage 0.02]
//        [--ao 0.25] [--rays 32] [--height 0.006] [--crease 35] [--ground]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** A KPB1 mesh file (props_export.gd `dump`): "KPB1", u32 vertex count, u32 triangle count, u32 flags (1: UV2), then
 * float32 positions, float32 normals, float32 UV2 (flag 1), uint32 indices. Little endian. */
export function readMesh(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.toString('ascii', 0, 4) !== 'KPB1') throw new Error('not a KPB1 mesh');
  const nv = b.readUInt32LE(4);
  const nt = b.readUInt32LE(8);
  const flags = b.readUInt32LE(12);
  let o = 16;
  const f32 = (n) => { const a = new Float32Array(n); for (let k = 0; k < n; k++) a[k] = b.readFloatLE(o + k * 4); o += n * 4; return a; };
  const pos = f32(nv * 3);
  const nrm = f32(nv * 3);
  const uv2 = flags & 1 ? f32(nv * 2) : null;
  const idx = new Uint32Array(nt * 3);
  for (let k = 0; k < nt * 3; k++) idx[k] = b.readUInt32LE(o + k * 4);
  return { pos, nrm, uv2, idx };
}

/** Writes a KPB1 mesh (tests and fixtures). */
export function writeMesh({ pos, nrm, uv2, idx }) {
  const nv = pos.length / 3;
  const nt = idx.length / 3;
  const b = Buffer.alloc(16 + nv * 12 * 2 + (uv2 ? nv * 8 : 0) + nt * 12);
  b.write('KPB1', 0, 'ascii');
  b.writeUInt32LE(nv, 4); b.writeUInt32LE(nt, 8); b.writeUInt32LE(uv2 ? 1 : 0, 12);
  let o = 16;
  for (const a of [pos, nrm, ...(uv2 ? [uv2] : [])]) for (let k = 0; k < a.length; k++, o += 4) b.writeFloatLE(a[k], o);
  for (let k = 0; k < idx.length; k++, o += 4) b.writeUInt32LE(idx[k], o);
  return b;
}

// ------------------------------------------------------------------ smoothing and the BVH

/** Normals per triangle corner (9 floats a triangle): the face normals of the triangles round each welded point that
 * lie within `crease` degrees of the corner's own face, angle weighted (a bevel in segments shades round, an octagon's
 * 45 degree arris stays crisp). Pure. */
export function cornerNormals(mesh, crease = 35) {
  const { pos, idx, nrm } = mesh;
  const nt = idx.length / 3;
  const fn = new Float32Array(nt * 3);
  const ang = new Float32Array(nt * 3);
  const key = new Map();
  const weld = new Int32Array(pos.length / 3);
  for (let v = 0; v < pos.length / 3; v++) {
    const k = `${Math.round(pos[v * 3] * 2e4)},${Math.round(pos[v * 3 + 1] * 2e4)},${Math.round(pos[v * 3 + 2] * 2e4)}`;
    if (!key.has(k)) key.set(k, key.size);
    weld[v] = key.get(k);
  }
  const P = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [P(idx[t * 3]), P(idx[t * 3 + 1]), P(idx[t * 3 + 2])];
    const e1 = sub(b, a); const e2 = sub(c, a);
    // (Godot's front faces wind clockwise: the cross product points into the solid, so the outward normal is minus it)
    let n = norm(cross(e2, e1));
    // a high build may wind either way: its vertex normals say which side is out
    if (nrm) {
      const vn = [0, 1, 2].map((a2) => nrm[idx[t * 3] * 3 + a2] + nrm[idx[t * 3 + 1] * 3 + a2] + nrm[idx[t * 3 + 2] * 3 + a2]);
      if (dot(vn, n) < 0) n = scale(n, -1);
    }
    fn.set(n, t * 3);
    const corner = (p, q, r) => { const u = norm(sub(q, p)); const w = norm(sub(r, p)); return Math.acos(Math.max(-1, Math.min(1, dot(u, w)))); };
    ang[t * 3] = corner(a, b, c); ang[t * 3 + 1] = corner(b, c, a); ang[t * 3 + 2] = corner(c, a, b);
  }
  const around = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const w = weld[idx[t * 3 + k]];
    if (!around.has(w)) around.set(w, []);
    around.get(w).push(t * 3 + k);
  }
  const cos = Math.cos((crease * Math.PI) / 180);
  const out = new Float32Array(nt * 9);
  for (const list of around.values()) {
    for (const c of list) {
      const t = Math.floor(c / 3);
      const n0 = [fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]];
      let s = [0, 0, 0];
      for (const d of list) {
        const u = Math.floor(d / 3);
        const n1 = [fn[u * 3], fn[u * 3 + 1], fn[u * 3 + 2]];
        if (dot(n0, n1) >= cos) s = add(s, scale(n1, ang[d]));
      }
      out.set(norm(dot(s, s) > 0 ? s : n0), c * 3);
    }
  }
  out.faces = fn;
  return out;
}

/** A bounding volume tree over a mesh's triangles: {nodes, tris, ...}. Pure. */
export function buildBvh(mesh) {
  const { pos, idx } = mesh;
  const nt = idx.length / 3;
  const ctr = new Float32Array(nt * 3);
  const lo = new Float32Array(nt * 3);
  const hi = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) for (let a = 0; a < 3; a++) {
    const x = [pos[idx[t * 3] * 3 + a], pos[idx[t * 3 + 1] * 3 + a], pos[idx[t * 3 + 2] * 3 + a]];
    lo[t * 3 + a] = Math.min(...x); hi[t * 3 + a] = Math.max(...x); ctr[t * 3 + a] = (x[0] + x[1] + x[2]) / 3;
  }
  const order = new Uint32Array(nt);
  for (let t = 0; t < nt; t++) order[t] = t;
  const bmin = []; const bmax = []; const left = []; const count = []; const first = [];
  const make = (s, e) => {
    const id = bmin.length;
    const mn = [Infinity, Infinity, Infinity]; const mx = [-Infinity, -Infinity, -Infinity];
    const cmn = [Infinity, Infinity, Infinity]; const cmx = [-Infinity, -Infinity, -Infinity];
    for (let k = s; k < e; k++) for (let a = 0; a < 3; a++) {
      const t = order[k];
      mn[a] = Math.min(mn[a], lo[t * 3 + a]); mx[a] = Math.max(mx[a], hi[t * 3 + a]);
      cmn[a] = Math.min(cmn[a], ctr[t * 3 + a]); cmx[a] = Math.max(cmx[a], ctr[t * 3 + a]);
    }
    bmin.push(mn); bmax.push(mx); left.push(-1); count.push(0); first.push(s);
    if (e - s <= 4) { count[id] = e - s; return id; }
    const ext = [cmx[0] - cmn[0], cmx[1] - cmn[1], cmx[2] - cmn[2]];
    const ax = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2;
    const mid = (cmn[ax] + cmx[ax]) / 2;
    let i = s; let j = e - 1;
    while (i <= j) {
      if (ctr[order[i] * 3 + ax] < mid) i++;
      else { const tmp = order[i]; order[i] = order[j]; order[j] = tmp; j--; }
    }
    let m = i;
    if (m === s || m === e) m = (s + e) >> 1;
    const l = make(s, m);
    make(m, e);
    left[id] = l;
    return id;
  };
  make(0, nt);
  const n = bmin.length;
  const box = new Float32Array(n * 6);
  for (let k = 0; k < n; k++) { box.set(bmin[k], k * 6); box.set(bmax[k], k * 6 + 3); }
  const tri = new Float32Array(nt * 9);
  for (let k = 0; k < nt; k++) {
    const t = order[k];
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) tri[k * 9 + c * 3 + a] = pos[idx[t * 3 + c] * 3 + a];
  }
  // node k: box, left child (right child is the next node after the left subtree: stored), leaf range
  const right = new Int32Array(n).fill(-1);
  const sub2 = (k) => { if (left[k] < 0) return 1; const l = sub2(left[k]); right[k] = left[k] + l; return 1 + l + sub2(right[k]); };
  sub2(0);
  return { box, left: Int32Array.from(left), right, first: Int32Array.from(first), count: Int32Array.from(count), tri, order };
}

const STACK = new Int32Array(256);

/** Every hit of the ray o + t d, tmin < t < tmax: calls hit(t, k, u, v) with the sorted triangle k (bvh.order[k] is the
 * mesh triangle) and its barycentrics. `any`: stop at the first hit and return true. */
export function trace(bvh, o, d, tmin, tmax, hit, any = false) {
  const { box, left, right, first, count, tri } = bvh;
  // (a zero component, or minus zero, would give 0 * infinity at a box face: a tiny step instead)
  const inv = [0, 1, 2].map((a) => 1 / (Math.abs(d[a]) > 1e-12 ? d[a] : 1e-12));
  let sp = 0;
  STACK[sp++] = 0;
  while (sp > 0) {
    const k = STACK[--sp];
    let t0 = tmin; let t1 = tmax;
    for (let a = 0; a < 3; a++) {
      let n = (box[k * 6 + a] - o[a]) * inv[a];
      let f = (box[k * 6 + 3 + a] - o[a]) * inv[a];
      if (n > f) { const x = n; n = f; f = x; }
      if (n > t0) t0 = n;
      if (f < t1) t1 = f;
      if (t0 > t1) break;
    }
    if (t0 > t1) continue;
    if (left[k] < 0) {
      for (let q = first[k]; q < first[k] + count[k]; q++) {
        const b = q * 9;
        const e1x = tri[b + 3] - tri[b]; const e1y = tri[b + 4] - tri[b + 1]; const e1z = tri[b + 5] - tri[b + 2];
        const e2x = tri[b + 6] - tri[b]; const e2y = tri[b + 7] - tri[b + 1]; const e2z = tri[b + 8] - tri[b + 2];
        const px = d[1] * e2z - d[2] * e2y; const py = d[2] * e2x - d[0] * e2z; const pz = d[0] * e2y - d[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const id = 1 / det;
        const sx = o[0] - tri[b]; const sy = o[1] - tri[b + 1]; const sz = o[2] - tri[b + 2];
        const u = (sx * px + sy * py + sz * pz) * id;
        if (u < -1e-7 || u > 1 + 1e-7) continue;
        const qx = sy * e1z - sz * e1y; const qy = sz * e1x - sx * e1z; const qz = sx * e1y - sy * e1x;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) * id;
        if (v < -1e-7 || u + v > 1 + 1e-7) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * id;
        if (t <= tmin || t >= tmax) continue;
        if (any) return true;
        hit(t, q, u, v);
      }
    } else {
      STACK[sp++] = right[k];
      STACK[sp++] = left[k];
    }
  }
  return false;
}

// ------------------------------------------------------------------ the bake

/** A seeded random number generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The bake of one level (pure): low {pos, nrm, uv2, idx}, high {pos, idx}; options {size: [w, h], cage, ao, rays,
 * height, crease, ground}. Returns {w, h, n: Uint8Array rgba, m: Uint8Array rgba, stats}. */
export function bake(low, high, opts = {}) {
  const [w, h] = opts.size || [256, 256];
  const cage = opts.cage ?? 0.02;
  const aoR = opts.ao ?? 0.25;
  const rays = opts.rays ?? 32;
  const hs = opts.height ?? 0.006;
  const ground = !!opts.ground;
  const bvh = buildBvh(high);
  const cn = cornerNormals(high, opts.crease ?? 35);
  const N = new Float32Array(w * h * 3);
  const Q = new Float32Array(w * h * 3);
  const AO = new Float32Array(w * h);
  const H = new Float32Array(w * h);
  const cov = new Uint8Array(w * h);
  const found = new Uint8Array(w * h);
  const rand = rng(20261119);
  // a fixed set of cosine weighted hemisphere directions (z up), turned onto each normal
  const dirs = [];
  for (let k = 0; k < rays; k++) {
    const u1 = (k + 0.5) / rays; const u2 = (k * 0.618034) % 1;
    const r = Math.sqrt(u1); const a = 2 * Math.PI * u2;
    dirs.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(Math.max(0, 1 - u1))]);
  }
  const { pos, nrm, uv2, idx } = low;
  let missed = 0;
  let texels = 0;
  for (let t = 0; t < idx.length / 3; t++) {
    const ia = idx[t * 3]; const ib = idx[t * 3 + 1]; const ic = idx[t * 3 + 2];
    const ua = [uv2[ia * 2] * w, uv2[ia * 2 + 1] * h]; const ub = [uv2[ib * 2] * w, uv2[ib * 2 + 1] * h]; const uc = [uv2[ic * 2] * w, uv2[ic * 2 + 1] * h];
    const area = (ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1]);
    if (Math.abs(area) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ua[0], ub[0], uc[0]) - 1)); const x1 = Math.min(w - 1, Math.ceil(Math.max(ua[0], ub[0], uc[0]) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ua[1], ub[1], uc[1]) - 1)); const y1 = Math.min(h - 1, Math.ceil(Math.max(ua[1], ub[1], uc[1]) + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5; const py = y + 0.5;
      const l1 = ((ub[0] - px) * (uc[1] - py) - (uc[0] - px) * (ub[1] - py)) / area;
      const l2 = ((uc[0] - px) * (ua[1] - py) - (ua[0] - px) * (uc[1] - py)) / area;
      const l3 = 1 - l1 - l2;
      // texel centres inside the triangle, and a half texel round it (the chart's own rim, so its border is baked)
      const pad = 0.5 / Math.sqrt(Math.abs(area));
      if (l1 < -pad || l2 < -pad || l3 < -pad) continue;
      const pi = y * w + x;
      const inside = l1 >= 0 && l2 >= 0 && l3 >= 0;
      if (cov[pi] === 2 || (cov[pi] === 1 && !inside)) continue;
      cov[pi] = inside ? 2 : 1;
      const p = [0, 1, 2].map((a) => pos[ia * 3 + a] * l1 + pos[ib * 3 + a] * l2 + pos[ic * 3 + a] * l3);
      const n = norm([0, 1, 2].map((a) => nrm[ia * 3 + a] * l1 + nrm[ib * 3 + a] * l2 + nrm[ic * 3 + a] * l3));
      // the high surface along the low normal: the hit nearest the low surface, on a face turned to the ray first
      const o = add(p, scale(n, cage));
      const d = scale(n, -1);
      let best = null;
      trace(bvh, o, d, 0, cage * 2, (tt, k, u, v) => {
        const ft = bvh.order[k];
        // a face turned toward the ray's start (its outside, by the oriented face normals)
        const front = cn.faces[ft * 3] * d[0] + cn.faces[ft * 3 + 1] * d[1] + cn.faces[ft * 3 + 2] * d[2] < 0;
        const score = Math.abs(tt - cage) + (front ? 0 : cage * 4);
        if (!best || score < best.score) best = { score, t: tt, k, u, v };
      });
      texels++;
      let nh = n;
      let q = p;
      let dh = 0;
      if (best) {
        const mt = bvh.order[best.k];
        const wv = 1 - best.u - best.v;
        nh = norm([0, 1, 2].map((a) => cn[mt * 9 + a] * wv + cn[mt * 9 + 3 + a] * best.u + cn[mt * 9 + 6 + a] * best.v));
        if (dot(nh, n) < 0.05) nh = n;
        q = add(o, scale(d, best.t));
        dh = cage - best.t;
        found[pi] = 1;
      } else missed++;
      N.set(nh, pi * 3);
      Q.set(q, pi * 3);
      H[pi] = dh;
      // occlusion over the hemisphere of the high normal, by the high build and the ground it stands on
      const tb = Math.abs(nh[1]) < 0.9 ? norm(cross([0, 1, 0], nh)) : norm(cross([1, 0, 0], nh));
      const bt = cross(nh, tb);
      const o2 = add(q, scale(nh, 0.0008));
      let occ = 0;
      const turn = rand() * Math.PI * 2;
      const cs = Math.cos(turn); const sn = Math.sin(turn);
      for (const r of dirs) {
        const rx = r[0] * cs - r[1] * sn; const ry = r[0] * sn + r[1] * cs;
        const dir = add(add(scale(tb, rx), scale(bt, ry)), scale(nh, r[2]));
        let hitT = Infinity;
        if (ground && dir[1] < -1e-4 && o2[1] > -1e-4) hitT = Math.max(0, o2[1]) / -dir[1];
        if (hitT > aoR) {
          let near = Infinity;
          trace(bvh, o2, dir, 0, aoR, (tt) => { if (tt < near) near = tt; });
          hitT = near;
        }
        if (hitT < aoR) occ += 1 - (hitT / aoR) * 0.5;
      }
      AO[pi] = 1 - occ / dirs.length;
    }
  }
  // curvature from the normal and the hit points of neighbouring texels of the same chart (1/m, convex positive)
  const C = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const pi = y * w + x;
    if (!cov[pi]) continue;
    let s = 0; let c = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const xx = x + dx; const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const qi = yy * w + xx;
      if (!cov[qi]) continue;
      const dq = [Q[qi * 3] - Q[pi * 3], Q[qi * 3 + 1] - Q[pi * 3 + 1], Q[qi * 3 + 2] - Q[pi * 3 + 2]];
      const l2 = dot(dq, dq);
      if (l2 < 1e-12 || l2 > 4e-4) continue;
      const dn = [N[qi * 3] - N[pi * 3], N[qi * 3 + 1] - N[pi * 3 + 1], N[qi * 3 + 2] - N[pi * 3 + 2]];
      s += dot(dn, dq) / l2; c++;
    }
    C[pi] = c ? s / c : 0;
  }
  const kmax = opts.curve ?? 80;
  const out = { w, h, n: new Uint8Array(w * h * 4), m: new Uint8Array(w * h * 4) };
  const b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const AOs = blur(AO, cov, w, h);
  const Cs = blur(C, cov, w, h);
  for (let pi = 0; pi < w * h; pi++) {
    if (!cov[pi]) continue;
    out.n[pi * 4] = b8(N[pi * 3] * 0.5 + 0.5); out.n[pi * 4 + 1] = b8(N[pi * 3 + 1] * 0.5 + 0.5); out.n[pi * 4 + 2] = b8(N[pi * 3 + 2] * 0.5 + 0.5);
    out.n[pi * 4 + 3] = b8(Math.max(0.04, AOs[pi]));
    out.m[pi * 4] = b8(0.5 + 0.5 * Math.max(-1, Math.min(1, Cs[pi] / kmax)));
    out.m[pi * 4 + 1] = b8(0.5 + 0.5 * Math.max(-1, Math.min(1, H[pi] / hs)));
    out.m[pi * 4 + 2] = found[pi] ? 255 : 0;
    out.m[pi * 4 + 3] = 255;
  }
  dilate(out.n, cov, w, h, 8);
  dilate(out.m, Uint8Array.from(cov), w, h, 8);
  out.stats = { texels, missed, tris: high.idx.length / 3 };
  return out;
}

/** A 3 by 3 blur of a field over the covered texels only (a chart never bleeds into its neighbour). */
function blur(f, cov, w, h) {
  const out = new Float32Array(f.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const pi = y * w + x;
    if (!cov[pi]) continue;
    let s = 0; let c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx; const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || !cov[yy * w + xx]) continue;
      const wt = dx === 0 && dy === 0 ? 2 : 1;
      s += f[yy * w + xx] * wt; c += wt;
    }
    out[pi] = s / c;
  }
  return out;
}

/** Grows every chart by `n` texels (the mean of its covered neighbours), so mip levels do not pull in the empty
 * background at a chart's rim. */
export function dilate(img, cov, w, h, n) {
  const c = Uint8Array.from(cov);
  for (let it = 0; it < n; it++) {
    const add2 = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const pi = y * w + x;
      if (c[pi]) continue;
      const s = [0, 0, 0, 0]; let k = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx; const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || !c[yy * w + xx]) continue;
        for (let a = 0; a < 4; a++) s[a] += img[(yy * w + xx) * 4 + a];
        k++;
      }
      if (k) add2.push([pi, s.map((v) => Math.round(v / k))]);
    }
    for (const [pi, v] of add2) { img.set(v, pi * 4); c[pi] = 1; }
  }
}

// ------------------------------------------------------------------ vectors

function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]; }

/** Writes the two maps of a bake as `<prefix>_n.png` and `<prefix>_m.png`. */
export async function writeMaps(out, prefix) {
  fs.mkdirSync(path.dirname(prefix), { recursive: true });
  const raw = { width: out.w, height: out.h, channels: 4 };
  await sharp(Buffer.from(out.n), { raw }).png({ compressionLevel: 9 }).toFile(`${prefix}_n.png`);
  await sharp(Buffer.from(out.m), { raw }).png({ compressionLevel: 9 }).toFile(`${prefix}_m.png`);
  return [`${prefix}_n.png`, `${prefix}_m.png`];
}

/** The import settings of a baked map in the game project: data, not colour (no sRGB, no alpha border fix), lossless
 * (VRAM compression wrecks a normal), mipmapped. Pure. */
export function mapImport() {
  return '[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\n\n[params]\n\ncompress/mode=0\ncompress/high_quality=false\n'
    + 'compress/normal_map=2\nmipmaps/generate=true\nprocess/fix_alpha_border=false\nprocess/premult_alpha=false\n'
    + 'process/size_limit=0\ndetect_3d/compress_to=0\n';
}

const USAGE = 'usage: node tools/assets/prop_bake.mjs --low <lod.bin> --high <high.bin> --out <prefix> --size W,H [--cage m] [--ao m] [--rays n] [--height m] [--crease deg] [--curve 1/m] [--ground]';

export async function main(argv) {
  const a = {};
  for (let k = 0; k < argv.length; k++) {
    if (!argv[k].startsWith('--')) { console.log(USAGE); return 2; }
    const key = argv[k].slice(2);
    if (key === 'ground') a.ground = true;
    else a[key] = argv[++k];
  }
  if (!a.low || !a.high || !a.out || !a.size) { console.log(USAGE); return 2; }
  const low = readMesh(fs.readFileSync(a.low));
  const high = readMesh(fs.readFileSync(a.high));
  const num = (k, d) => (a[k] !== undefined ? Number(a[k]) : d);
  const t0 = Date.now();
  const out = bake(low, high, { size: a.size.split(',').map(Number), cage: num('cage', 0.02), ao: num('ao', 0.25), rays: num('rays', 32), height: num('height', 0.006), crease: num('crease', 35), curve: num('curve', 80), ground: !!a.ground });
  await writeMaps(out, a.out);
  console.log(`BAKED ${a.out} ${out.w}x${out.h} texels ${out.stats.texels} missed ${out.stats.missed} high ${out.stats.tris} tris ${Date.now() - t0} ms`);
  return 0;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
