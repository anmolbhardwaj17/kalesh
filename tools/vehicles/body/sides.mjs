// The sheet keeper of a cut player level (P2-455 round 2): the hidden face of each thin sheet, and a dark layer just
// under a painted skin, go deeper than the cut can sink the skin in front of them.
//
// Why: a simplifier never moves a vertex, it takes vertices away, so a cut surface is a set of chords of the file's
// surface, and a chord of a curved panel lies inside it by up to the cut's error (on the Bichhoo's doors a skin
// triangle runs a metre, its chord 7 mm inside the door's curve). The file's sheet metal has two faces 1 to 2 mm
// apart (a door's skin and, behind it, the inner face of its rolled hem, facing into the door), and the body's dark
// frame sits a millimetre or two under the door skins. Where the skin's chord sinks past them, they come through: the
// camera meets the back of the hem's inner face (vehicle_p draws a back face near black within 15 m: the black
// slivers on the shut lines, P2-344 and P2-455) or the dark frame (the black specks on the door skin). Found by
// casting the shot's own camera into the pack (shade.mjs): bichhoo_close_shut_bichhoo's black pixels are door_fl's
// triangles 14842 and 11031 (paint, normals into the door) 1 to 2 mm in front of the skin, and quarter_l's dark
// frame 2 mm in front of it. Testing the crossing at the vertices alone does not reach them: the crossing is inside
// a metre-long skin triangle, away from any vertex.
//
// The rule, on the file's own surface (the cut does not change what is a sheet's back):
// - a back face: a painted vertex with, along its normal line in the file, a painted face of the same part facing the other way
//   (near anti-parallel) 0 to `sheet` behind it, and whose normal does not see out of the car (rays along it and four
//   tilted ones all hit the car: it faces into a door, a bumper or the body) moves along its normal by `push`, never
//   to within `gap` of the next surface in front of it;
// - an under-layer: a vertex not of the paint class with a painted face of another part facing the same way 0 to
//   `sheet` in front of it moves back along its normal by `push`, never past the next surface behind it.
// - an under-skin piece (P2-460): a vertex not of the paint class that lies under a painted face of any part (its foot
//   inside the face, 0 to `sheet` behind it) moves back along that face's normal by `push`, never past a surface of
//   another part behind it. The under-layer rule looks along the vertex's own normal, which misses a small solid under
//   the skin (a door hinge's knuckle 0.6 mm under door_fl's skin, its normals every way: the black tick on the front
//   door at 1.3 m, bichhoo_close_shut) and a part's own frame under its own skin (the specks on door_fl).
// The skins never move (they see out, or they are paint), so no panel the player sees changes shape.
import { buildGrid, allHits, faceNormal, firstHit } from './rays.mjs';
import { STRIDE } from '../build.mjs';

const PAINT = 0;

/** The positions of a STRIDE buffer as xyz. */
function posOf(m) {
  const n = m.v.length / STRIDE;
  const p = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    p[j * 3] = m.v[j * STRIDE];
    p[j * 3 + 1] = m.v[j * STRIDE + 1];
    p[j * 3 + 2] = m.v[j * STRIDE + 2];
  }
  return p;
}

/** Unit vectors round n tilted by `deg` (four of them). */
function tilted(n, deg) {
  const a = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  const ul = Math.hypot(...u);
  u = u.map((x) => x / ul);
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return [u, w, u.map((x) => -x), w.map((x) => -x)].map((t) => [n[0] * c + t[0] * s, n[1] * c + t[1] * s, n[2] * c + t[2] * s]);
}

/**
 * m0: the file's merged buffer (before the cut), m: the cut buffer, lv0: the cut level's index lists by part (into m),
 * order: the part ids, opts {push (m, default 0.008), sheet (m, default 0.003), gap (m, default 0.0005), skip (pid ->
 * true to leave a part out: the cabin, glass and lenses by default), skins (false: no under-skin rule), skin (m: how deep under a skin it looks, default sheet)}. Moves vertices
 * of m in place; answers {backs, unders, skins, moved, capped, parts}.
 */
export function keepSides(m0, m, lv0, order, opts = {}) {
  const push = opts.push ?? 0.008;
  const sheet = opts.sheet ?? 0.003;
  const gap = opts.gap ?? 0.0005;
  const self = 5e-5;
  // how deep under a skin the under-skin rule looks (the cut's chord sinks a skin by up to about 7 mm)
  const skinM = opts.skin ?? sheet;
  const skip = opts.skip ?? ((pid) => pid.startsWith('interior') || pid.startsWith('glass') || pid.startsWith('lens'));
  const live = order.map((pid) => !skip(pid));
  // the file's soup: every part (the cabin too: a face that looks into the cabin does not see out of the car), glass
  // and lenses left out (a ray through a window sees out)
  const solid = order.map((pid) => !pid.startsWith('glass') && !pid.startsWith('lens'));
  const fileIdx = [];
  for (let t = 0; t < m0.idx.length; t += 3) if (solid[m0.v[m0.idx[t] * STRIDE + 13]]) fileIdx.push(m0.idx[t], m0.idx[t + 1], m0.idx[t + 2]);
  const gFile = buildGrid(posOf(m0), Uint32Array.from(fileIdx), { cell: 0.015 });
  const partOf = (t) => m0.v[gFile.idx[t * 3] * STRIDE + 13];
  const clsOf = (t) => m0.v[gFile.idx[t * 3] * STRIDE + 11] % 16;
  const reach = Math.max(push, sheet) + 0.004;
  const along = (p, n) => {
    const hs = allHits(gFile, p[0] - n[0] * reach, p[1] - n[1] * reach, p[2] - n[2] * reach, n[0], n[1], n[2], 0, 2 * reach);
    const out = [];
    for (const h of hs) {
      const s = h.t - reach;
      if (Math.abs(s) < self) continue;
      const f = faceNormal(gFile, h.tri);
      out.push({ t: s, part: partOf(h.tri), cls: clsOf(h.tri), facing: f[0] * n[0] + f[1] * n[1] + f[2] * n[2] });
    }
    return out;
  };
  // does the normal see out of the car (any of five rays, from just off the surface, meets nothing within 4 m)
  const seesOut = (p, n) => {
    for (const d of [n, ...tilted(n, 35)]) {
      const o = [p[0] + d[0] * 0.004, p[1] + d[1] * 0.004, p[2] + d[2] * 0.004];
      if (!firstHit(gFile, o[0], o[1], o[2], d[0], d[1], d[2], 0, 4)) return true;
    }
    return false;
  };
  // the painted faces near a point: a 3x3x3 block of cells of the file grid
  const paintNear = (p) => {
    const c = [0, 1, 2].map((a) => Math.floor((p[a] - gFile.lo[a]) / gFile.cell));
    const out = new Set();
    for (let x = c[0] - 1; x <= c[0] + 1; x++) {
      for (let y = c[1] - 1; y <= c[1] + 1; y++) {
        for (let z = c[2] - 1; z <= c[2] + 1; z++) {
          if (x < 0 || y < 0 || z < 0 || x >= gFile.n[0] || y >= gFile.n[1] || z >= gFile.n[2]) continue;
          const ci = (x * gFile.n[1] + y) * gFile.n[2] + z;
          for (let k = gFile.start[ci]; k < gFile.start[ci + 1]; k++) if (clsOf(gFile.list[k]) === PAINT) out.add(gFile.list[k]);
        }
      }
    }
    return out;
  };
  const outCache = new Map();
  // the painted face a point lies under (its foot inside the face, 0 to `sheet` behind it): that face's normal, or null
  const underSkin = (p) => {
    let best = null;
    let bestS = -Infinity;
    for (const t of paintNear(p)) {
      const ia = gFile.idx[t * 3] * 3, ib = gFile.idx[t * 3 + 1] * 3, ic = gFile.idx[t * 3 + 2] * 3;
      const P = gFile.pos;
      const n = faceNormal(gFile, t);
      const s = (p[0] - P[ia]) * n[0] + (p[1] - P[ia + 1]) * n[1] + (p[2] - P[ia + 2]) * n[2];
      if (s >= -self || s < -skinM || s <= bestS) continue;
      // the foot's barycentric coordinates
      const q = [p[0] - n[0] * s, p[1] - n[1] * s, p[2] - n[2] * s];
      const e1 = [P[ib] - P[ia], P[ib + 1] - P[ia + 1], P[ib + 2] - P[ia + 2]];
      const e2 = [P[ic] - P[ia], P[ic + 1] - P[ia + 1], P[ic + 2] - P[ia + 2]];
      const w = [q[0] - P[ia], q[1] - P[ia + 1], q[2] - P[ia + 2]];
      const d11 = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], d12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2];
      const d22 = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2];
      const w1 = w[0] * e1[0] + w[1] * e1[1] + w[2] * e1[2], w2 = w[0] * e2[0] + w[1] * e2[1] + w[2] * e2[2];
      const den = d11 * d22 - d12 * d12;
      if (den < 1e-20) continue;
      const u = (d22 * w1 - d12 * w2) / den, v = (d11 * w2 - d12 * w1) / den;
      if (u < 0 || v < 0 || u + v > 1) continue;
      // a skin sees out of the car (a hem's inner face, paint facing into the door, is no skin: a point behind it is
      // between it and the skin, and moving it back along that face's normal would bring it out)
      if (!outCache.has(t)) outCache.set(t, seesOut([(P[ia] + P[ib] + P[ic]) / 3, (P[ia + 1] + P[ib + 1] + P[ic + 1]) / 3, (P[ia + 2] + P[ib + 2] + P[ic + 2]) / 3], n));
      if (!outCache.get(t)) continue;
      best = n;
      bestS = s;
    }
    return best;
  };
  const verts = new Set();
  lv0.forEach((ix, pi) => {
    if (live[pi]) for (const v of ix) verts.add(v);
  });
  const moves = new Map();
  let backs = 0;
  let unders = 0;
  let skins = 0;
  let capped = 0;
  const parts = {};
  for (const v of verts) {
    const o = v * STRIDE;
    const l = Math.hypot(m.v[o + 3], m.v[o + 4], m.v[o + 5]);
    if (l < 1e-9) continue;
    const p = [m.v[o], m.v[o + 1], m.v[o + 2]];
    const n = [m.v[o + 3] / l, m.v[o + 4] / l, m.v[o + 5] / l];
    const pid = m.v[o + 13];
    const cls = m.v[o + 11] % 16;
    const hs = along(p, n);
    let d = 0;
    // painted sheets only: a dark lattice (the lower grille) or a trim strip is open to the eye from both sides
    const back = cls === PAINT && hs.some((h) => h.part === pid && h.cls === PAINT && h.facing < -0.85 && h.t < 0 && h.t >= -sheet);
    if (back && !seesOut(p, n)) {
      // forward along n, short of the next surface in front
      const next = hs.filter((h) => h.t > 0).reduce((a, h) => Math.min(a, h.t), Infinity);
      d = Math.min(push, next - gap);
      if (d < push) capped++;
      if (d > 0) backs++;
      else d = 0;
    } else if (cls !== PAINT && hs.some((h) => h.part !== pid && h.cls === PAINT && h.facing > 0.85 && h.t > 0 && h.t <= sheet)) {
      // back along n, short of the next surface behind
      const prev = hs.filter((h) => h.t < 0).reduce((a, h) => Math.max(a, h.t), -Infinity);
      d = Math.max(-push, prev + gap);
      if (d > -push) capped++;
      if (d < 0) unders++;
      else d = 0;
    } else if (cls !== PAINT && opts.skins !== false) {
      const sn = underSkin(p);
      if (sn) {
        // back along the skin's normal, short of the next surface of another part behind
        const hb = allHits(gFile, p[0], p[1], p[2], -sn[0], -sn[1], -sn[2], self, push + gap);
        const prev = hb.filter((h) => partOf(h.tri) !== pid).reduce((a, h) => Math.min(a, h.t), Infinity);
        const dd = Math.min(push, prev - gap);
        if (dd < push) capped++;
        if (dd > 0) {
          skins++;
          moves.set(v, [-sn[0] * dd, -sn[1] * dd, -sn[2] * dd]);
          parts[order[pid]] = (parts[order[pid]] || 0) + 1;
        }
      }
    }
    if (d) {
      moves.set(v, d);
      parts[order[pid]] = (parts[order[pid]] || 0) + 1;
    }
  }
  for (const [v, d] of moves) {
    const o = v * STRIDE;
    if (Array.isArray(d)) {
      for (let a = 0; a < 3; a++) m.v[o + a] += d[a];
      continue;
    }
    const l = Math.hypot(m.v[o + 3], m.v[o + 4], m.v[o + 5]);
    for (let a = 0; a < 3; a++) m.v[o + a] += (m.v[o + 3 + a] / l) * d;
  }
  return { backs, unders, skins, moved: moves.size, capped, parts, moves };
}
