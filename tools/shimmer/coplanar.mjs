// P2-076 coplanar overlap audit (pure, no file access): two drawn faces that lie in one plane (within DIST_M and
// ANGLE_DEG of each other, facing the same way) and overlap by more than MIN_AREA_M2 z-fight on screen. Used on the
// game's triangle dumps (city('tris'), game/debug/shimmer_tris.gd: kits and plots as placed, each kit piece in its own
// space) and on the baked tiles (KTL1). harness/bin/shimmer.mjs is the command; WORLD_LOGIC.md "Coplanar layers"
// the rule.

export const DIST_M = 0.001;
export const ANGLE_DEG = 1;
export const MIN_AREA_M2 = 1e-4;
/** Two faces that only meet along an edge overlap by float noise (a few hundredths of a mm at a shared edge 1 km from
 *  the origin): an overlap narrower than this (twice its area over its perimeter) is an abutment, not an overlap. */
export const MIN_WIDTH_M = 5e-4;
const CELL_M = 2;
// a normal key cell: 1/NK of a unit component (about 6 degrees); a face within 1 degree of a cell edge is also put
// in the next cell, so two faces within 1 degree always share a key
const NK = 10;
const EDGE = Math.sin((ANGLE_DEG * Math.PI) / 180) * NK;

/**
 * A triangle soup: `pos` x y z per vertex (Float32Array or Float64Array) and `idx` three per triangle (null: the
 * vertices are the list), `src` the source of each triangle. `centre` is subtracted (in doubles) before any maths, so
 * world positions far from the origin keep their millimetres.
 */
export function soup() {
  return { pos: [], src: [], count: 0 };
}

/** Adds the triangles of one mesh record to a soup (flattened to doubles round `centre`). `keep(x, y, z)` filters. */
export function addMesh(s, pos, idx, srcId, centre = [0, 0, 0], keep = null) {
  const n = idx && idx.length ? idx.length : pos.length / 3;
  for (let t = 0; t + 2 < n; t += 3) {
    const i0 = idx && idx.length ? idx[t] : t;
    const i1 = idx && idx.length ? idx[t + 1] : t + 1;
    const i2 = idx && idx.length ? idx[t + 2] : t + 2;
    const v = [i0, i1, i2].map((i) => [pos[i * 3] - centre[0], pos[i * 3 + 1] - centre[1], pos[i * 3 + 2] - centre[2]]);
    if (keep && !keep(v)) continue;
    for (const p of v) s.pos.push(p[0], p[1], p[2]);
    s.src.push(srcId);
    s.count++;
  }
  return s;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function tri(s, t) {
  const o = t * 9;
  const p = s.pos;
  return [[p[o], p[o + 1], p[o + 2]], [p[o + 3], p[o + 4], p[o + 5]], [p[o + 6], p[o + 7], p[o + 8]]];
}

/** Twice the signed area of a 2D polygon. */
function area2(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

/** The polygon `subject` clipped to the convex counter-clockwise polygon `clip` (Sutherland-Hodgman). */
export function clipConvex(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inp = out;
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j];
      const q = inp[(j + 1) % inp.length];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const k = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
      }
    }
  }
  return out;
}

/** The overlap in m2 of two triangles (3D) projected on the plane with unit normal n. */
export function overlapArea(a, b, n) {
  const u0 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = cross(n, u0);
  const ul = Math.hypot(...u);
  const uu = [u[0] / ul, u[1] / ul, u[2] / ul];
  const vv = cross(n, uu);
  const o = a[0];
  const to2 = (p) => { const d = sub(p, o); return [dot(d, uu), dot(d, vv)]; };
  let pa = a.map(to2);
  let pb = b.map(to2);
  if (area2(pa) < 0) pa = [pa[0], pa[2], pa[1]];
  if (area2(pb) < 0) pb = [pb[0], pb[2], pb[1]];
  const c = clipConvex(pb, pa);
  return c.length < 3 ? 0 : Math.abs(area2(c)) / 2;
}

/** The overlap polygon's width: twice its area over its perimeter (a thin strip L by t gives about t). */
export function overlapWidth(a, b, n, area) {
  if (area <= 0) return 0;
  const u0 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = cross(n, u0);
  const ul = Math.hypot(...u);
  const uu = [u[0] / ul, u[1] / ul, u[2] / ul];
  const vv = cross(n, uu);
  const to2 = (p) => { const d = sub(p, a[0]); return [dot(d, uu), dot(d, vv)]; };
  let pa = a.map(to2);
  let pb = b.map(to2);
  if (area2(pa) < 0) pa = [pa[0], pa[2], pa[1]];
  if (area2(pb) < 0) pb = [pb[0], pb[2], pb[1]];
  const c = clipConvex(pb, pa);
  let per = 0;
  for (let i = 0; i < c.length; i++) per += Math.hypot(c[(i + 1) % c.length][0] - c[i][0], c[(i + 1) % c.length][1] - c[i][1]);
  return per > 0 ? (2 * area) / per : 0;
}

/** Unit normal and area of a triangle (null when degenerate). */
export function plane(t) {
  const c = cross(sub(t[1], t[0]), sub(t[2], t[0]));
  const l = Math.hypot(c[0], c[1], c[2]);
  if (l < 2e-6) return null;
  return { n: [c[0] / l, c[1] / l, c[2] / l], area: l / 2 };
}

/**
 * Every pair of faces in one plane that overlap: [{a, b, area, at: [x, y, z] (round centre), back}], at most
 * `limit` pairs. A strip narrower than `minWidth` (two faces meeting at a shared edge, float noise) does not count. `back` marks a pair that faces opposite ways (back to back; it fights only on a two-sided material,
 * the caller decides). Pairs inside one source are kept (a duplicate face in one mesh); `sameSource: false` drops
 * them.
 */
export function findCoplanar(s, { dist = DIST_M, angleDeg = ANGLE_DEG, minArea = MIN_AREA_M2, minWidth = MIN_WIDTH_M, limit = 200000, sameSource = true, backToBack = true } = {}) {
  const cosA = Math.cos((angleDeg * Math.PI) / 180);
  const planes = new Array(s.count);
  const cells = new Map();
  const range = new Array(s.count);
  for (let t = 0; t < s.count; t++) {
    const tr = tri(s, t);
    const pl = plane(tr);
    planes[t] = pl;
    if (!pl) continue;
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(tr[0][k], tr[1][k], tr[2][k]) / CELL_M));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(tr[0][k], tr[1][k], tr[2][k]) / CELL_M));
    range[t] = [lo, hi];
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 20000) continue;
    // the normal keys, up to sign (back to back faces share them)
    const sg = pl.n[0] < 0 || (pl.n[0] === 0 && (pl.n[1] < 0 || (pl.n[1] === 0 && pl.n[2] < 0))) ? -1 : 1;
    const keys = [[]];
    for (let k = 0; k < 3; k++) {
      const v = pl.n[k] * sg * NK;
      const r = Math.round(v);
      const f = v - r;
      const opts = [r];
      if (f > 0.5 - EDGE) opts.push(r + 1);
      if (f < -0.5 + EDGE) opts.push(r - 1);
      const next = [];
      for (const kk of keys) for (const o of opts) next.push([...kk, o]);
      keys.length = 0;
      keys.push(...next);
    }
    const nk = keys.map((k) => k.join(','));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const ck = `${x},${y},${z}`;
      let g = cells.get(ck);
      if (!g) { g = new Map(); cells.set(ck, g); }
      for (const k of nk) {
        let l = g.get(k);
        if (!l) { l = []; g.set(k, l); }
        l.push(t);
      }
    }
  }
  const out = [];
  const seen = new Set();
  for (const [ck, g] of cells) {
    const cxyz = ck.split(',').map(Number);
    for (const list of g.values()) {
      for (let i = 0; i < list.length; i++) {
        const ta = list[i];
        const pa = planes[ta];
        for (let j = i + 1; j < list.length; j++) {
          const tb = list[j];
          if (!sameSource && s.src[ta] === s.src[tb]) continue;
          const pb = planes[tb];
          const d = dot(pa.n, pb.n);
          if (Math.abs(d) < cosA) continue;
          if (d < 0 && !backToBack) continue;
          // the pair is judged in the first cell both reach (no double count)
          const ra = range[ta];
          const rb = range[tb];
          const first = [0, 1, 2].map((k) => Math.max(ra[0][k], rb[0][k]));
          if (first[0] !== cxyz[0] || first[1] !== cxyz[1] || first[2] !== cxyz[2]) continue;
          const a = tri(s, ta);
          const b = tri(s, tb);
          let far = false;
          for (const p of b) if (Math.abs(dot(pa.n, sub(p, a[0]))) > dist) { far = true; break; }
          if (far) continue;
          for (const p of a) if (Math.abs(dot(pb.n, sub(p, b[0]))) > dist) { far = true; break; }
          if (far) continue;
          const key = ta < tb ? `${ta}:${tb}` : `${tb}:${ta}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const ar = overlapArea(a, b, pa.n);
          if (ar < minArea || overlapWidth(a, b, pa.n, ar) < minWidth) continue;
          const at = [(a[0][0] + a[1][0] + a[2][0]) / 3, (a[0][1] + a[1][1] + a[2][1]) / 3, (a[0][2] + a[1][2] + a[2][2]) / 3];
          out.push({ a: s.src[ta], b: s.src[tb], ta, tb, area: ar, at, back: d < 0 });
          if (out.length >= limit) return out;
        }
      }
    }
  }
  return out;
}

/**
 * Pairs grouped by the two sources' labels: [{a, b, pairs, area, at and src (the largest pair's place and source ids),
 * back, self}], biggest first.
 * `label(srcId)` names a source (mesh surface and material, not the instance, so one kit fault is one row).
 */
export function groupPairs(pairs, label) {
  const by = new Map();
  for (const p of pairs) {
    const la = label(p.a);
    const lb = label(p.b);
    const [x, y] = la <= lb ? [la, lb] : [lb, la];
    const k = `${x}\u0000${y}\u0000${p.back ? 1 : 0}`;
    let g = by.get(k);
    if (!g) { g = { a: x, b: y, pairs: 0, area: 0, at: p.at, top: 0, back: p.back, self: p.a === p.b, src: [p.a, p.b] }; by.set(k, g); }
    g.pairs++;
    g.area += p.area;
    if (p.area > g.top) { g.top = p.area; g.at = p.at; g.src = la <= lb ? [p.a, p.b] : [p.b, p.a]; }
  }
  return [...by.values()].map(({ top, ...g }) => ({ ...g, area: Math.round(g.area * 1e4) / 1e4 })).sort((p, q) => q.area - p.area);
}

/** Reads a KTRI dump (game/debug/shimmer_tris.gd): {head: {sources, centre, radiusM, local}, records: [{src, pos, idx}]}. */
export function readDump(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 12 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'KTRI') throw new Error('not a KTRI triangle dump');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ver = dv.getUint32(4, true);
  if (ver !== 1) throw new Error(`KTRI version ${ver} is not supported`);
  const hl = dv.getUint32(8, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(12, 12 + hl)));
  const records = [];
  let o = 12 + hl;
  while (o + 12 <= b.length) {
    const src = dv.getUint32(o, true);
    const nv = dv.getUint32(o + 4, true);
    const ni = dv.getUint32(o + 8, true);
    o += 12;
    if (o + nv * 12 + ni * 4 > b.length) throw new Error(`KTRI record ${records.length} runs past the end of the file`);
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) pos[i] = dv.getFloat32(o + i * 4, true);
    o += nv * 12;
    const idx = new Uint32Array(ni);
    for (let i = 0; i < ni; i++) idx[i] = dv.getUint32(o + i * 4, true);
    o += ni * 4;
    records.push({ src, pos, idx });
  }
  return { head, records };
}

/**
 * The audit of one dump: pairs grouped by source labels. A world dump is cut to `radiusM` round its centre; back to
 * back pairs count only when one side is two-sided. Returns {triangles, sources, groups, pairs}.
 */
export function auditDump(dump, opts = {}) {
  const { head, records } = dump;
  const local = !!head.local;
  const r = opts.radiusM ?? head.radiusM ?? 30;
  const groups = [];
  let triangles = 0;
  let pairs = 0;
  const label = (id) => { const s = head.sources[id] || {}; return `${s.mesh} | ${s.material}`; };
  const run = (recs) => {
    const s = soup();
    const centre = local ? [0, 0, 0] : head.centre;
    const keep = local ? null : (v) => v.some((p) => Math.hypot(p[0], p[1], p[2]) <= r);
    for (const rec of recs) addMesh(s, rec.pos, rec.idx, rec.src, centre, keep);
    triangles += s.count;
    // a pair one side of which the shader pushes back along the view ray by 2 mm or more (a far LOD level,
    // landmark_haze.gdshader) is ordered by that push, not by the depth test's rounding
    const pushed = (p) => Math.abs((head.sources[p.a]?.push || 0) - (head.sources[p.b]?.push || 0)) >= 2 * DIST_M;
    const found = findCoplanar(s, opts).filter((p) => (!p.back || head.sources[p.a]?.twoSided || head.sources[p.b]?.twoSided) && !pushed(p));
    pairs += found.length;
    for (const g of groupPairs(found, label)) {
      if (!local) g.at = g.at.map((v, k) => Math.round((v + head.centre[k]) * 100) / 100);
      // the biggest pair's two sources: node and instance
      g.src = g.src.map((id) => ({ node: head.sources[id]?.node, inst: head.sources[id]?.inst }));
      groups.push(g);
    }
  };
  if (local) {
    // each mesh on its own (its surfaces together): kit pieces are not placed in one space
    const byMesh = new Map();
    for (const rec of records) {
      const m = String(head.sources[rec.src]?.mesh || '').replace(/#\d+.*$/, '') + '@' + (head.sources[rec.src]?.node || '');
      if (!byMesh.has(m)) byMesh.set(m, []);
      byMesh.get(m).push(rec);
    }
    for (const recs of byMesh.values()) run(recs);
  } else run(records);
  return { triangles, sources: head.sources.length, groups, pairs };
}
