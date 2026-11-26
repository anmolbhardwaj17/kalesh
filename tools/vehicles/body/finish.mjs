// Steps 7 and 8 of the body intake (P2-335): one part's level from the shared vertex buffer into the pack's level format
// with its flanges and CUSTOM0. Positions snap to a 1 mm grid first (the pack check welds at 0.1 mm, so the tool and
// body_pack.gd count the same open edges). Every open edge (one triangle, welded by position) gets a dark flange 6 mm
// deep (one triangle an edge), rolled in along the surface's normal and facing out of the gap: a cut reads as a shut line, a fallen part shows
// an edge, and no open edge is left unflanged (body_pack.gd loose_edges). CUSTOM0, four bytes a vertex: the part id,
// the dent weight (0 on glass, lamps, lenses and the interior, falling to 0 within 3 cm of a hinge line), the nearness
// to an open edge (1 on it, 0 from 4 cm) and the lamp role of a lamp vertex.
import { STRIDE } from '../build.mjs';

export const CLS_DARK = 2;
export const FLANGE_COL = [0.035, 0.035, 0.04];
export const EDGE_M = 0.04;
export const HINGE_ZERO_M = 0.03;
export const HINGE_FULL_M = 0.08;
// 1 mm: vertices the file left a hair apart (under 1 mm) weld, so their edges are not open (fewer flanges); the pack
// check welds at 0.1 mm, and a 1 mm grid is on its grid too
const SNAP = 1e3;

const snapAt = (s) => (x) => Math.fround(Math.round(x * s) / s);
// the flange's deep row on the pack check's own 0.1 mm grid (a 1 mm snap would move a 6 mm depth by up to a mm)
const fine = (x) => Math.fround(Math.round(x * 1e4) / 1e4);
const keyAt = (s) => (p) => `${Math.round(p[0] * s)},${Math.round(p[1] * s)},${Math.round(p[2] * s)}`;
const keyOf = keyAt(SNAP);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The open edges of a level {pos: [[x,y,z]], idx}: [{a, b, t (triangle)}] with a, b vertex indices (welded keys). */
export function openEdges(pos, idx) {
  const keys = pos.map(keyOf);
  const count = new Map();
  for (let t = 0; t < idx.length / 3; t++) {
    for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + e];
      const b = idx[t * 3 + ((e + 1) % 3)];
      const ka = keys[a];
      const kb = keys[b];
      if (ka === kb) continue;
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const c = count.get(k);
      if (c) c.n++;
      else count.set(k, { n: 1, a, b, t });
    }
  }
  return [...count.values()].filter((c) => c.n === 1);
}

/**
 * One level of one part. m: the shared buffer (STRIDE floats a vertex: pos, nrm, col linear, auv, code, ao, part,
 * double); idx: the level's triangles in m. opts: {id (CUSTOM0 part id), dent (0..1), hinge {pivot, axis} or null,
 * roleOf (vertex -> lamp role), classOf (code -> pack class), colourOf (code, colour -> colour), flange_m}. Answers {verts, norms, cols (linear rgb), uv2s, custom, idx,
 * border (open edge count before the flanges), flangeTris}.
 */
export function finishLevel(m, idx, opts) {
  // the grid (opts.snap, a raw pack 0.1 mm so no fine triangle collapses; else 1 mm)
  const snap = snapAt(opts.snap || SNAP);
  const keyOf = keyAt(opts.snap || SNAP);
  const map = new Map();
  const pos = [];
  const nrm = [];
  const col = [];
  const uv2 = [];
  const role = [];
  // which vertices lie on a cut the parts map made (opts.cutOf; every one when not given): only an open edge between
  // two of them gets a flange (an imported file's own borders are the artist's, P2-344)
  const cut = [];
  const out = [];
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    let j = map.get(v);
    if (j === undefined) {
      j = pos.length;
      map.set(v, j);
      const o = v * STRIDE;
      pos.push([snap(m.v[o]), snap(m.v[o + 1]), snap(m.v[o + 2])]);
      const l = Math.hypot(m.v[o + 3], m.v[o + 4], m.v[o + 5]) || 1;
      nrm.push([m.v[o + 3] / l, m.v[o + 4] / l, m.v[o + 5] / l]);
      col.push([m.v[o + 6], m.v[o + 7], m.v[o + 8]]);
      // opts.noAo (a gentle player level): no baked occlusion; per vertex occlusion on a cut surface draws dark wedges
      uv2.push([opts.classOf ? opts.classOf(m.v[o + 11] % 16) : m.v[o + 11] % 16, opts.noAo ? 1 : m.v[o + 12]]);
      if (opts.colourOf) col[col.length - 1] = opts.colourOf(m.v[o + 11] % 16, col[col.length - 1]);
      role.push(opts.roleOf ? opts.roleOf(v) : 0);
      cut.push(opts.cutOf ? opts.cutOf(v) : true);
    }
    out.push(j);
  }
  // triangles that snapping collapsed go, to a point or to a line (a sliver with no area has two spurious open edges)
  const keys = pos.map(keyOf);
  const tri = [];
  const areaOf = (a, b, c) => {
    const u = [pos[b][0] - pos[a][0], pos[b][1] - pos[a][1], pos[b][2] - pos[a][2]];
    const w = [pos[c][0] - pos[a][0], pos[c][1] - pos[a][1], pos[c][2] - pos[a][2]];
    return 0.5 * Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
  };
  // the surviving triangles in the buffer's own indices too (the next level starts from them)
  const kept = [];
  for (let t = 0; t < out.length; t += 3) {
    const [a, b, c] = [out[t], out[t + 1], out[t + 2]];
    if (keys[a] !== keys[b] && keys[b] !== keys[c] && keys[a] !== keys[c] && areaOf(a, b, c) > 1e-10) {
      tri.push(a, b, c);
      kept.push(idx[t], idx[t + 1], idx[t + 2]);
    }
  }
  // normals from the level's own surface (opts.renormal): each vertex averages the faces round its point (area
  // weighted) that face within 50 degrees of its own normal from the file, so the file's hard edges stay hard and a
  // simplified panel shades smooth instead of crumpled (the file's normals were made for many more triangles)
  // opts.unify (a gentle player level, P2-344 round 2): the file's normals kept, but every copy of a point takes the
  // mean of the copies within 30 degrees of it, so two triangles that meet at a point after the cut shade alike there
  // (the file's corners left a hair apart in normal keep their own copies; a cut leaves neighbours on different ones)
  if (opts.unify) {
    const at = new Map();
    for (let j = 0; j < nrm.length; j++) {
      if (!at.has(keys[j])) at.set(keys[j], []);
      at.get(keys[j]).push(j);
    }
    const COS30 = Math.cos((30 * Math.PI) / 180);
    const fresh = nrm.map((n0, j) => {
      const sum = [0, 0, 0];
      for (const k of at.get(keys[j])) {
        const n1 = nrm[k];
        if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < COS30) continue;
        sum[0] += n1[0];
        sum[1] += n1[1];
        sum[2] += n1[2];
      }
      const l = Math.hypot(...sum);
      return l > 1e-12 ? sum.map((x) => x / l) : n0;
    });
    for (let j = 0; j < fresh.length; j++) nrm[j] = fresh[j];
  }
  if (opts.renormal) {
    const fns = [];
    const at = new Map();
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [pos[tri[t]], pos[tri[t + 1]], pos[tri[t + 2]]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      fns.push([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
      for (let k = 0; k < 3; k++) {
        const key = keys[tri[t + k]];
        if (!at.has(key)) at.set(key, []);
        at.get(key).push(t / 3);
      }
    }
    const COS = Math.cos((50 * Math.PI) / 180);
    const fresh = nrm.map((n0, j) => {
      const sum = [0, 0, 0];
      for (const f of at.get(keys[j]) || []) {
        const fn = fns[f];
        const l = Math.hypot(...fn) || 1;
        if ((fn[0] * n0[0] + fn[1] * n0[1] + fn[2] * n0[2]) / l < COS) continue;
        sum[0] += fn[0];
        sum[1] += fn[1];
        sum[2] += fn[2];
      }
      const l = Math.hypot(...sum);
      return l > 1e-12 ? sum.map((x) => x / l) : n0;
    });
    for (let j = 0; j < fresh.length; j++) nrm[j] = fresh[j];
  }
  // opts.rewind (an imported pack's cut levels, P2-455): a cut leaves triangles wound against their own vertex normals
  // (a collapse folds a sliver over a crease); seen near, such a face is a back face (vehicle_p draws it near black:
  // the specks and shut-line slivers; an interior one is not drawn at all: holes in the seats), so each is wound again
  // to agree with its normals, as the intake winds the file's triangles before the cut
  let rewound = 0;
  if (opts.rewind) {
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [pos[tri[t]], pos[tri[t + 1]], pos[tri[t + 2]]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      let d = 0;
      for (let k = 0; k < 3; k++) {
        const vn = nrm[tri[t + k]];
        d += fn[0] * vn[0] + fn[1] * vn[1] + fn[2] * vn[2];
      }
      if (d < 0) {
        [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];
        [kept[t + 1], kept[t + 2]] = [kept[t + 2], kept[t + 1]];
        rewound++;
      }
    }
  }
  // opts.corners (an imported pack's cut levels, P2-455): a corner whose normal turns more than about 75 degrees from
  // its triangle's face is a normal from a fold the cut took away (a door's rolled edge: the triangle now runs from the
  // outer skin onto the hem, one corner's normal pointing back into the gap), and the triangle shades from lit to black
  // across its width (the black slivers on the shut lines). Such a corner gets its own vertex with the face's normal.
  let cornersFixed = 0;
  if (opts.corners) {
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [pos[tri[t]], pos[tri[t + 1]], pos[tri[t + 2]]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const fl = Math.hypot(...fn);
      if (fl < 1e-12) continue;
      const f = fn.map((x) => x / fl);
      for (let k = 0; k < 3; k++) {
        const j = tri[t + k];
        const vn = nrm[j];
        // opts.cornerCos (P2-455 round 2): the cosine under which a corner takes the face's normal (0.25, about 75
        // degrees, by default; 0 is 90 degrees: only a corner that faces away from its own triangle)
        if (vn[0] * f[0] + vn[1] * f[1] + vn[2] * f[2] >= (opts.cornerCos ?? 0.25)) continue;
        pos.push([...pos[j]]);
        nrm.push(f);
        col.push(col[j]);
        uv2.push(uv2[j]);
        role.push(role[j]);
        cut.push(cut[j]);
        keys.push(keys[j]);
        tri[t + k] = pos.length - 1;
        cornersFixed++;
      }
    }
  }
  const open = opts.noFlange ? [] : openEdges(pos, tri);
  const border = open.length;
  // the flanges: each open edge's two ends get a dark copy and a copy flange_m in along the vertex normal
  const fm = opts.flange_m ?? 0.006;
  const segs = [];
  const root = new Map();
  const deep = new Map();
  const addV = (p, n, c, u, r) => {
    pos.push(p);
    nrm.push(n);
    col.push(c);
    uv2.push(u);
    role.push(r);
    return pos.length - 1;
  };
  let flangeTris = 0;
  const edgeAt = new Set();
  for (const e of open) {
    const a = pos[e.a];
    const b = pos[e.b];
    // every open edge is a border for the edge nearness (paint chips start at any edge); only a cut gets a flange
    segs.push([a, b]);
    edgeAt.add(keys[e.a]);
    edgeAt.add(keys[e.b]);
    if (!(cut[e.a] && cut[e.b])) continue;
    // which side the triangle lies: the edge's outward direction in the face plane
    const t = e.t;
    const ia = tri[t * 3];
    const ib = tri[t * 3 + 1];
    const ic = tri[t * 3 + 2];
    const third = [ia, ib, ic].find((x) => keys[x] !== keys[e.a] && keys[x] !== keys[e.b]);
    const c = pos[third];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const fn = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const fl = Math.hypot(...fn) || 1;
    const n = fn.map((x) => x / fl);
    // the outward direction: perpendicular to the edge, in the plane, away from the third vertex
    let outd = [ab[1] * n[2] - ab[2] * n[1], ab[2] * n[0] - ab[0] * n[2], ab[0] * n[1] - ab[1] * n[0]];
    const ol = Math.hypot(...outd) || 1;
    outd = outd.map((x) => x / ol);
    if (outd[0] * ac[0] + outd[1] * ac[1] + outd[2] * ac[2] > 0) outd = outd.map((x) => -x);
    // the surface's own side normal (the vertex normal when it agrees with the face, else the face normal)
    const sideN = (j) => {
      const vn = nrm[j];
      return vn[0] * n[0] + vn[1] * n[1] + vn[2] * n[2] > 0.3 ? vn : n;
    };
    const ends = [e.a, e.b].map((j) => {
      const k = keys[j];
      if (!root.has(k)) {
        const p = pos[j];
        const sn = sideN(j);
        const r0 = addV([...p], outd, FLANGE_COL, [CLS_DARK, 0.5], 0);
        const r1 = addV([fine(p[0] - sn[0] * fm), fine(p[1] - sn[1] * fm), fine(p[2] - sn[2] * fm)], outd, FLANGE_COL, [CLS_DARK, 0.3], 0);
        root.set(k, r0);
        deep.set(k, r1);
      }
      return [root.get(k), deep.get(k)];
    });
    const [[a0, a1], [b0, b1]] = ends;
    // wound so its face looks out of the gap (along outd)
    const p0 = pos[a0];
    const p1 = pos[b0];
    const p2 = pos[b1];
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const w = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const tn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    // one triangle an edge (root a, root b, deep b): its two free edges end on dark vertices, so the pack check counts
    // no loose edge, and the gap shows a dark band half the cost of a quad
    if (tn[0] * outd[0] + tn[1] * outd[1] + tn[2] * outd[2] >= 0) tri.push(a0, b0, b1);
    else tri.push(a0, b1, b0);
    void a1;
    flangeTris += 1;
  }
  // flanges that snapping made degenerate go (a vertex normal along the edge)
  const fk = pos.map(keyOf);
  const tri2 = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
    if (fk[a] !== fk[b] && fk[b] !== fk[c] && fk[a] !== fk[c]) tri2.push(a, b, c);
  }
  // CUSTOM0
  const n = pos.length;
  const custom = new Uint8Array(n * 4);
  const flangeFrom = n - root.size * 2;
  const hinge = opts.hinge;
  for (let j = 0; j < n; j++) {
    const p = pos[j];
    let w = opts.dent;
    if (w > 0 && hinge) {
      const q = [p[0] - hinge.pivot[0], p[1] - hinge.pivot[1], p[2] - hinge.pivot[2]];
      const d = q[0] * hinge.axis[0] + q[1] * hinge.axis[1] + q[2] * hinge.axis[2];
      const r = Math.hypot(q[0] - hinge.axis[0] * d, q[1] - hinge.axis[1] * d, q[2] - hinge.axis[2] * d);
      w *= smooth(HINGE_ZERO_M, HINGE_FULL_M, r);
    }
    let edge = 0;
    if (j >= flangeFrom || root.has(fk[j]) || edgeAt.has(fk[j])) edge = 1;
    else if (segs.length && !opts.noEdge) {
      let dmin = Infinity;
      for (const [a, b] of segs) {
        const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
        const s = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L));
        const d = Math.hypot(ap[0] - ab[0] * s, ap[1] - ab[1] * s, ap[2] - ab[2] * s);
        if (d < dmin) dmin = d;
        if (dmin === 0) break;
      }
      edge = Math.max(0, 1 - dmin / EDGE_M);
    }
    custom[j * 4] = opts.id;
    custom[j * 4 + 1] = Math.round(Math.min(1, Math.max(0, w)) * 255);
    custom[j * 4 + 2] = Math.round(edge * 255);
    custom[j * 4 + 3] = role[j];
  }
  return { verts: pos, norms: nrm, cols: col, uv2s: uv2, custom, idx: tri2, border, flangeTris, rewound, cornersFixed, kept: Uint32Array.from(kept) };
}
