// Step 3 of the body intake (P2-335): every triangle of the fitted file goes to one pack part by the parts map's rules
// (tools/vehicles/body/map.mjs). A rule matches by node and material name, class and side; its region is tested on
// the centre of the triangle's connected piece (welded by position), so a lamp bezel or a door handle is never split.
// A `split` rule cuts the triangles on its region's border instead: the part keeps the region shrunk by half the gap,
// what lies outside the region grown by half the gap goes on to the next rules (tested triangle by triangle), the
// gap between is dropped. The cut edges are open: the finish step gives every open edge a dark flange.
// Answers {buckets: Map(part -> {corners: number[] (CORNER floats a corner), roles: number[]}), stats}.
import { planesOf } from './map.mjs';

/** Floats a triangle corner carries: position 3, normal 3, linear colour 3, class code, double sided, lamp role. */
export const CORNER = 12;

function compile(map) {
  return map.rules.map((r) => ({
    ...r,
    nodesRe: r.nodes ? new RegExp(r.nodes, 'i') : null,
    matRe: r.materials ? new RegExp(r.materials, 'i') : null,
    planes: r.region ? planesOf(r.region) : null,
  }));
}

const inside = (planes, p, grow = 0) => planes.every((q) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] <= q[3] + grow);

/** Clips a polygon (corners of CORNER floats) to n.p <= d; answers the kept polygon. */
function clip(poly, q) {
  const out = [];
  const dist = (c) => q[0] * c[0] + q[1] * c[1] + q[2] * c[2] - q[3];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = dist(a);
    const db = dist(b);
    if (da <= 0) out.push(a);
    if ((da <= 0) !== (db <= 0)) {
      const t = da / (da - db);
      const c = a.map((x, k) => (k < 9 ? x + (b[k] - x) * t : x));
      // a corner made on a cut: its lamp role slot carries 64 (finish.mjs flanges only the edges between such corners)
      c[11] = (c[11] % 64) + 64;
      const l = Math.hypot(c[3], c[4], c[5]) || 1;
      c[3] /= l; c[4] /= l; c[5] /= l;
      out.push(c);
    }
  }
  return out;
}

const flip = (q) => [-q[0], -q[1], -q[2], -q[3]];

/** A polygon cut by a convex region: [inside the region shrunk by g, the pieces outside it grown by g]. */
export function splitPoly(poly, planes, g) {
  let inPoly = poly;
  for (const q of planes) {
    inPoly = clip(inPoly, [q[0], q[1], q[2], q[3] - g]);
    if (inPoly.length < 3) break;
  }
  const outs = [];
  let rest = poly;
  for (const q of planes) {
    const o = clip(rest, flip([q[0], q[1], q[2], q[3] + g]));
    if (o.length >= 3) outs.push(o);
    rest = clip(rest, [q[0], q[1], q[2], q[3] + g]);
    if (rest.length < 3) break;
  }
  return [inPoly.length >= 3 ? inPoly : null, outs];
}

const fan = (poly) => {
  const tris = [];
  for (let i = 1; i + 1 < poly.length; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
  return tris;
};

/** Connected pieces of a flat part (welded by position to 0.1 mm): a piece id per triangle and each piece's centre. */
function pieces(p) {
  const nv = p.pos.length / 3;
  const key = new Map();
  const rep = new Int32Array(nv);
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
    if (!key.has(k)) key.set(k, i);
    rep[i] = key.get(k);
  }
  const par = Int32Array.from({ length: nv }, (_, i) => i);
  const find = (x) => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  const nt = p.idx.length / 3;
  for (let t = 0; t < nt; t++) {
    const a = find(rep[p.idx[t * 3]]);
    for (const k of [1, 2]) {
      const b = find(rep[p.idx[t * 3 + k]]);
      if (a !== b) par[b] = a;
    }
  }
  const of = new Int32Array(nt);
  const box = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(rep[p.idx[t * 3]]);
    of[t] = r;
    let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (const k of [0, 1, 2]) {
      const v = p.idx[t * 3 + k];
      for (let a = 0; a < 3; a++) {
        b[a] = Math.min(b[a], p.pos[v * 3 + a]);
        b[a + 3] = Math.max(b[a + 3], p.pos[v * 3 + a]);
      }
    }
  }
  const centre = new Map();
  for (const [r, b] of box) centre.set(r, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]);
  return { of, centre };
}

/**
 * parts: the flat parts of build.mjs flatten (colours baked), each {label, mname, cls, pos, nrm, col, idx, double};
 * codeOf(p): the class code of a flat part; roleOf(p): its lamp role. Unmatched triangles are counted, not kept.
 */
export function assign(parts, map, codeOf, roleOf) {
  const rules = compile(map);
  const buckets = new Map();
  const stats = { matched: 0, unmatched: 0, cut: 0, gapDropped: 0, byRule: new Array(rules.length).fill(0), unmatchedLabels: new Map() };
  const put = (part, tri) => {
    let b = buckets.get(part);
    if (!b) buckets.set(part, (b = { corners: [] }));
    for (const c of tri) for (let k = 0; k < CORNER; k++) b.corners.push(c[k]);
  };
  const triCentre = (tri) => [0, 1, 2].map((a) => (tri[0][a] + tri[1][a] + tri[2][a]) / 3);
  const sideOk = (r, x) => !r.side || (r.side === 'l' ? x < 0 : x > 0);
  for (const p of parts) {
    const label = p.label;
    const cand = rules.map((r, i) => [r, i]).filter(([r]) => (!r.nodesRe || r.nodesRe.test(label)) && (!r.matRe || r.matRe.test(p.mname)) && (!r.classes || r.classes.includes(p.cls)));
    if (!cand.length) {
      stats.unmatched += p.idx.length / 3;
      stats.unmatchedLabels.set(label, (stats.unmatchedLabels.get(label) || 0) + p.idx.length / 3);
      continue;
    }
    const pc = pieces(p);
    const code = codeOf(p);
    const role = roleOf(p);
    const corner = (v) => [p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2], p.nrm[v * 3], p.nrm[v * 3 + 1], p.nrm[v * 3 + 2], p.col[v * 4], p.col[v * 4 + 1], p.col[v * 4 + 2], code, p.double ? 1 : 0, role];
    for (let t = 0; t < p.idx.length / 3; t++) {
      // the triangle goes through the candidate rules; a split leaves remainders that go on, tested by their own centre
      let work = [{ tri: [corner(p.idx[t * 3]), corner(p.idx[t * 3 + 1]), corner(p.idx[t * 3 + 2])], piece: true }];
      for (const [r, ri] of cand) {
        if (!work.length) break;
        const next = [];
        for (const w of work) {
          const c = w.piece ? pc.centre.get(pc.of[t]) : triCentre(w.tri);
          if (r.split && r.planes) {
            if (!sideOk(r, c[0])) { next.push(w); continue; }
            const [inP, outs] = splitPoly(w.tri, r.planes, map.gap_m * 0.5);
            if (inP) for (const tri of fan(inP)) { put(r.part, tri); stats.byRule[ri]++; }
            if (inP && outs.length) stats.cut++;
            for (const o of outs) for (const tri of fan(o)) next.push({ tri, piece: false });
            continue;
          }
          const inRegion = !r.planes || inside(r.planes, c);
          if (inRegion && sideOk(r, c[0])) {
            if (r.part !== 'drop') put(r.part, w.tri);
            stats.byRule[ri]++;
          } else next.push(w);
        }
        work = next;
      }
      if (work.length) {
        stats.unmatched += work.length;
        stats.unmatchedLabels.set(label, (stats.unmatchedLabels.get(label) || 0) + work.length);
      } else stats.matched++;
    }
  }
  return { buckets, stats };
}
