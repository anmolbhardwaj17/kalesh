// The timed drives of the grey test (P2-194): pure helpers over the lane graph of a baked tile folder
// (tools/fixtures/lanegraph.mjs readLaneGraph) and the final road map (harness/design/map/roads/final_network.json).
//   kinds     the design's road kind (lane, street, city, avenue, fast, express) of every lane piece: the nearest
//             design piece at its level; a junction path takes the kind of the lane it leads into
//   search    a timed route (Dijkstra on `next` links, cost = sim seconds at the design's average speeds by road kind
//             and vehicle, drive_times.json speedsKmh), only pieces the vehicle's mode may use, one-way by the links
//   line      the drive line of a route with the speed of every point
// World metres [x, y, z] (east +X, north -Z). Design km [x east, y north] from India Gate: X = x * 1000 + offset[0],
// Z = -y * 1000 + offset[1]. Nothing here reads a file.
import { allows } from './lanegraph.mjs';

/** The lane mode of each vehicle of the design (drive_times.json uses car, auto, scooter). */
export const VEH_MODE = { car: 'car', auto: 'auto', scooter: 'two_wheeler' };
/** The road kind of a lane piece no design piece lies near, by its OSM class. */
export const CLS_KIND = {
  motorway: 'express', motorway_link: 'fast', trunk: 'fast', trunk_link: 'city', primary: 'avenue', primary_link: 'city',
  secondary: 'city', secondary_link: 'city', tertiary: 'city', tertiary_link: 'city', residential: 'street', unclassified: 'street',
  road: 'street', living_street: 'lane', service: 'lane', pedestrian: 'lane', track: 'lane',
};
/** A design piece this near a lane piece's middle (m) is its road. */
export const KIND_NEAR_M = 20;
/** A lane narrower than this (m) is driven by a car in the full lane beside it (gen_grey_routes.mjs CAR_LANE_M). */
export const CAR_LANE_M = 2.7;
/**
 * The narrowest lane each mode keeps to (m): a taper that narrows to the kerb line where a lane ends puts a wheel on
 * the kerb (an auto is 1.4 m wide, P2-194: 0.8 percent of its contacts on kerbs and footpaths in tapers of 2.25 m).
 */
export const MIN_LANE_M = { car: CAR_LANE_M, auto: 2.4, two_wheeler: 1.6 };
/** Sim seconds a route pays for a turn, times (1 - cos of the turn): keeps a route off zig-zags of equal time. */
export const TURN_S = 2;

/** Design km [x east, y north] from India Gate to world metres [X, Z] (east +X, north -Z, never mirrored). */
export const kmToWorld = (km, offset) => [km[0] * 1000 + offset[0], -km[1] * 1000 + offset[1]];

const cellOf = (x, z, c) => `${Math.floor(x / c)}_${Math.floor(z / c)}`;

/** Distance in plan from (x, z) to the segment a-b ([x, z] pairs): {d, t}. */
export function segDist(x, z, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const L2 = vx * vx + vz * vz;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)) : 0;
  return { d: Math.hypot(x - ax - vx * t, z - az - vz * t), t };
}

/**
 * The design piece of every lane piece: Map id -> {kind, pi} (pi the index in `design`, -1 when none lies near).
 * design: final_network.json pieces ({pts in km, level, kind}); offset: [offX, offZ] world metres of India Gate.
 */
export function laneKinds(pieces, design, offset, { nearM = KIND_NEAR_M } = {}) {
  const C = 50;
  const grid = new Map();
  design.forEach((p, pi) => {
    for (let k = 1; k < p.pts.length; k++) {
      const ax = p.pts[k - 1][0] * 1000 + offset[0];
      const az = -p.pts[k - 1][1] * 1000 + offset[1];
      const bx = p.pts[k][0] * 1000 + offset[0];
      const bz = -p.pts[k][1] * 1000 + offset[1];
      const x0 = Math.floor((Math.min(ax, bx) - nearM) / C);
      const x1 = Math.floor((Math.max(ax, bx) + nearM) / C);
      const z0 = Math.floor((Math.min(az, bz) - nearM) / C);
      const z1 = Math.floor((Math.max(az, bz) + nearM) / C);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx}_${gz}`;
        let list = grid.get(key);
        if (!list) grid.set(key, (list = []));
        list.push([pi, ax, az, bx, bz]);
      }
    }
  });
  const out = new Map();
  for (const p of pieces.values()) {
    if (p.kind !== 'lane' || !p.pts.length) continue;
    const m = p.pts[Math.floor(p.pts.length / 2)];
    const a = p.pts[0];
    const b = p.pts[p.pts.length - 1];
    // the middle of the piece, between its two middle points for a piece of two
    const x = p.pts.length === 2 ? (a[0] + b[0]) / 2 : m[0];
    const z = p.pts.length === 2 ? (a[2] + b[2]) / 2 : m[2];
    let best = null;
    for (const s of grid.get(cellOf(x, z, C)) || []) {
      const q = design[s[0]];
      const { d } = segDist(x, z, s[1], s[2], s[3], s[4]);
      if (d > nearM) continue;
      // the piece at the lane's own level wins over one above or under it
      const score = d + ((q.level || 0) === p.layer ? 0 : nearM);
      if (!best || score < best.score) best = { score, pi: s[0], d };
    }
    out.set(p.id, best ? { kind: design[best.pi].kind, pi: best.pi, d: Math.round(best.d * 10) / 10 } : { kind: CLS_KIND[p.cls] || 'street', pi: -1 });
  }
  // junction paths: the kind of the lane they lead into, else the lane they come from, else their class
  for (const p of pieces.values()) {
    if (out.has(p.id)) continue;
    let k = null;
    for (const n of p.next) if (out.has(n) && pieces.get(n)?.kind === 'lane') { k = out.get(n); break; }
    if (!k) for (const n of p.back) if (out.has(n) && pieces.get(n)?.kind === 'lane') { k = out.get(n); break; }
    out.set(p.id, k ? { kind: k.kind, pi: -1 } : { kind: CLS_KIND[p.cls] || 'street', pi: -1 });
  }
  return out;
}

/** km/h of a road kind for a vehicle (speeds: drive_times.json speedsKmh). */
export function kmhOf(speeds, kind, veh) {
  const row = speeds[kind] || speeds.street;
  return row[veh] || row.car;
}

/** A grid of the lane pieces' segments for snapping: {cell, map}. */
export function laneGrid(pieces, cell = 100) {
  const map = new Map();
  for (const p of pieces.values()) {
    if (p.kind !== 'lane') continue;
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1];
      const b = p.pts[i];
      const x0 = Math.floor(Math.min(a[0], b[0]) / cell);
      const x1 = Math.floor(Math.max(a[0], b[0]) / cell);
      const z0 = Math.floor(Math.min(a[2], b[2]) / cell);
      const z1 = Math.floor(Math.max(a[2], b[2]) / cell);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx}_${gz}`;
        let list = map.get(key);
        if (!list) map.set(key, (list = []));
        list.push([p.id, i]);
      }
    }
  }
  return { cell, map };
}

/** Distance along a piece to point index i plus t of the next segment (m, in plan). */
function alongTo(p, i, t) {
  let s = 0;
  for (let k = 1; k <= i; k++) s += Math.hypot(p.pts[k][0] - p.pts[k - 1][0], p.pts[k][2] - p.pts[k - 1][2]);
  if (i + 1 < p.pts.length) s += t * Math.hypot(p.pts[i + 1][0] - p.pts[i][0], p.pts[i + 1][2] - p.pts[i][2]);
  return s;
}

/**
 * The lanes a vehicle may start or end on near a world point: one snap per lane line (strip and lane, any stretch),
 * nearest first, within `slackM` of the nearest one and at most `max`: [{id, i (segment start), t, at, s, d}].
 * `accept(piece)` filters further (a level, a minimum length).
 */
export function snapCands(pieces, grid, x, z, { mode, maxM = 450, slackM = 45, max = 8, accept = null } = {}) {
  const R = Math.ceil(maxM / grid.cell);
  const cx = Math.floor(x / grid.cell);
  const cz = Math.floor(z / grid.cell);
  const best = new Map();
  for (let gx = cx - R; gx <= cx + R; gx++) for (let gz = cz - R; gz <= cz + R; gz++) {
    for (const [id, i] of grid.map.get(`${gx}_${gz}`) || []) {
      const p = pieces.get(id);
      if (!allows(p, mode) || (accept && !accept(p))) continue;
      const a = p.pts[i - 1];
      const b = p.pts[i];
      const { d, t } = segDist(x, z, a[0], a[2], b[0], b[2]);
      if (d > maxM) continue;
      const line = id.replace(/:\d+$/, '');
      const c = best.get(line);
      if (!c || d < c.d) best.set(line, { id, i: i - 1, t, d, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] });
    }
  }
  const all = [...best.values()].sort((u, v) => u.d - v.d || (u.id < v.id ? -1 : 1));
  if (!all.length) return [];
  return all.filter((c) => c.d <= all[0].d + slackM).slice(0, max).map((c) => ({ ...c, s: alongTo(pieces.get(c.id), c.i, c.t) }));
}

const dirOf = (a, b) => { const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / d, (b[2] - a[2]) / d]; };
const endDir = (p) => dirOf(p.pts[Math.max(0, p.pts.length - 2)], p.pts[p.pts.length - 1]);
const startDir = (p) => dirOf(p.pts[0], p.pts[Math.min(1, p.pts.length - 1)]);

/** A binary heap of [cost, id]. */
function heap() {
  const h = [];
  return {
    get size() { return h.length; },
    push(c, id) {
      h.push([c, id]);
      let i = h.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
    },
    pop() {
      const top = h[0];
      const last = h.pop();
      if (h.length) {
        h[0] = last;
        let i = 0;
        for (;;) {
          const a = 2 * i + 1;
          const b = a + 1;
          let m = i;
          if (a < h.length && h[a][0] < h[m][0]) m = a;
          if (b < h.length && h[b][0] < h[m][0]) m = b;
          if (m === i) break;
          [h[m], h[i]] = [h[i], h[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

/** Sim seconds a route pays for a change to the lane beside (same strip and stretch, the same way). */
export const LANE_CHANGE_S = 1.5;
/** A lane change is driven over this many metres of the new lane (a driver's change, not a sideways step). */
export const CHANGE_M = 14;

/** The lanes beside a lane piece that run the same way and the mode may use (a lane change): [ids]. */
export function changesOf(pieces, p, ok) {
  const m = /^(.*)\.(\d+):(\d+)$/.exec(p.id);
  if (!m || p.kind !== 'lane' || p.pts.length < 2) return [];
  const a = p.pts[0];
  const b = p.pts[p.pts.length - 1];
  const out = [];
  for (const d of [1, -1]) {
    const q = pieces.get(`${m[1]}.${Number(m[2]) + d}:${m[3]}`);
    if (!q || q.kind !== 'lane' || q.layer !== p.layer || q.pts.length < 2 || !ok(q)) continue;
    const c = q.pts[0];
    const e = q.pts[q.pts.length - 1];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[2] - a[2]) * (e[2] - c[2]) > 0) out.push(q.id);
  }
  return out;
}
/** True when piece id b is a lane beside piece id a (a lane change in a route). */
export function isChange(a, b) {
  const m = /^(.*)\.(\d+):(\d+)$/.exec(a);
  const n = /^(.*)\.(\d+):(\d+)$/.exec(b);
  return !!(m && n && m[1] === n[1] && m[3] === n[3] && Math.abs(Number(m[2]) - Number(n[2])) === 1);
}

/**
 * The quickest route from a snapped start A to any of the snapped ends Bs: Dijkstra on `next` links and lane changes
 * (changesOf, LANE_CHANGE_S) where a piece costs its length at its speed (secPerM(piece) seconds a metre) plus TURN_S
 * for a turn. Only pieces the mode may use (or `may(piece)` when given: a mission's own rule); `avoid(piece)` leaves
 * pieces out (not A or the ends). dist is the time at the start of a piece; a lane change keeps the station.
 * {ids, sec, end (the B taken)} or null.
 */
export function quickest(pieces, A, Bs, { mode, may = null, secPerM, avoid = null, turnS = TURN_S } = {}) {
  const ok = may || ((p) => allows(p, mode));
  const a = pieces.get(A.id);
  let best = null;
  const ends = new Map();
  for (const B of Bs) { const l = ends.get(B.id) || []; l.push(B); ends.set(B.id, l); }
  const take = (ids, sec, end) => { if (!best || sec < best.sec) best = { ids, sec, end }; };
  // the start piece and the lanes beside it, from the start's station on
  const firsts = [[A.id, 0], ...changesOf(pieces, a, ok).map((id) => [id, LANE_CHANGE_S])];
  const dist = new Map();
  const prev = new Map();
  const open = heap();
  const step = (from, n, base) => {
    const q = pieces.get(n);
    if (!q || !ok(q) || (avoid && avoid(q) && !ends.has(n))) return;
    const e = endDir(from);
    const s = startDir(q);
    const c = base + turnS * (1 - (e[0] * s[0] + e[1] * s[1]));
    if (c < (dist.get(n) ?? Infinity)) { dist.set(n, c); prev.set(n, from.id); open.push(c, n); }
  };
  for (const [id, pen] of firsts) {
    const p = pieces.get(id);
    const sA = Math.min(A.s + (pen ? CHANGE_M : 0), p.len);
    for (const B of ends.get(id) || []) if (B.s >= sA) take(id === A.id ? [A.id] : [A.id, id], pen + (B.s - A.s) * secPerM(p), B);
    if (id !== A.id) prev.set(id, A.id);
    for (const n of p.next) step(p, n, pen + (p.len - A.s) * secPerM(p));
  }
  const done = new Set(firsts.map(([id]) => id));
  let left = [...ends.keys()].filter((id) => !done.has(id)).length;
  while (open.size && left > 0) {
    const [c, id] = open.pop();
    if (done.has(id) || c > (dist.get(id) ?? Infinity)) continue;
    done.add(id);
    if (best && c > best.sec) break;
    const p = pieces.get(id);
    if (ends.has(id)) {
      left--;
      for (const B of ends.get(id)) {
        const sec = c + B.s * secPerM(p);
        if (!best || sec < best.sec) {
          const ids = [id];
          while (ids[0] !== A.id && prev.has(ids[0])) ids.unshift(prev.get(ids[0]));
          if (ids[0] !== A.id) ids.unshift(A.id);
          take(ids, sec, B);
        }
      }
    }
    const base = c + p.len * secPerM(p);
    for (const n of p.next) if (!done.has(n)) step(p, n, base);
    // a change to the lane beside keeps the station: the time at its start is this piece's plus the change
    if (!isChange(prev.get(id) || '', id)) for (const n of changesOf(pieces, p, ok)) {
      if (done.has(n) || (avoid && avoid(pieces.get(n)) && !ends.has(n))) continue;
      const cc = c + LANE_CHANGE_S;
      if (cc < (dist.get(n) ?? Infinity)) { dist.set(n, cc); prev.set(n, id); open.push(cc, n); }
    }
  }
  return best;
}

/** The full lane beside a narrow one (same strip and stretch, the same way, `minW` or wider), or null (gen_grey_routes.mjs). */
export function laneBeside(pieces, p, mode, minW = CAR_LANE_M) {
  const m = /^(.*)\.(\d+):(\d+)$/.exec(p.id);
  if (!m || p.kind !== 'lane' || !(p.widthM > 0) || p.widthM >= minW || p.pts.length < 2) return null;
  const a = p.pts[0];
  const b = p.pts[p.pts.length - 1];
  for (const d of [1, -1, 2, -2]) {
    const q = pieces.get(`${m[1]}.${Number(m[2]) + d}:${m[3]}`);
    if (!q || q.kind !== 'lane' || q.layer !== p.layer || q.widthM < minW || q.pts.length < 2 || !allows(q, mode)) continue;
    const c = q.pts[0];
    const e = q.pts[q.pts.length - 1];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[2] - a[2]) * (e[2] - c[2]) > 0) return q;
  }
  return null;
}

/** The point at distance s (m, in plan) along a piece. */
function pointAtS(p, s) {
  let acc = 0;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1];
    const b = p.pts[i];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (acc + L >= s || i === p.pts.length - 1) {
      const t = L > 0 ? Math.max(0, Math.min(1, (s - acc) / L)) : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    acc += L;
  }
  return p.pts[p.pts.length - 1];
}
/** The points of a piece from distance s0 to s1 along it (both ends included). */
function ptsBetween(p, s0, s1) {
  const out = [pointAtS(p, s0)];
  let acc = 0;
  for (let i = 1; i < p.pts.length; i++) {
    acc += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][2] - p.pts[i - 1][2]);
    if (acc > s0 + 0.05 && acc < s1 - 0.05) out.push(p.pts[i]);
  }
  out.push(pointAtS(p, s1));
  return out;
}

/**
 * The stretch of each piece a route drives: [{id, s0, s1}]. A piece followed by the lane beside it (a lane change) is
 * left at its start station and the next lane is joined CHANGE_M on (the line runs across the change on a slant).
 */
export function routeSpans(pieces, ids, A, B) {
  const spans = [];
  let carry = A.s;
  ids.forEach((id, k) => {
    const p = pieces.get(id);
    const s0 = Math.min(carry, p.len);
    carry = 0;
    const last = k === ids.length - 1;
    if (!last && isChange(id, ids[k + 1])) {
      if (k === 0) spans.push({ id, s0, s1: s0 });
      const q = pieces.get(ids[k + 1]);
      carry = Math.min(s0 + CHANGE_M, q.len * 0.6 + s0 * 0.4);
      return;
    }
    spans.push({ id, s0, s1: last ? Math.max(s0, B.s) : p.len });
  });
  return spans;
}

/**
 * The drive line of a route: points [x, y, z] with the km/h of each (the piece each point comes from), from the start
 * snap A along every piece to the end snap B (routeSpans). A vehicle keeps out of lanes narrower than MIN_LANE_M of its
 * mode (the lane beside, away from its two ends by mergeM). {points, kmh, moved: [ids]}.
 */
export function lineOf(pieces, ids, A, B, kmhOfPiece, { mode, mergeM = 15 } = {}) {
  const pts = [];
  const kmh = [];
  const moved = [];
  const add = (q, v) => {
    const last = pts[pts.length - 1];
    if (last && Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) < 0.05) return;
    pts.push(q);
    kmh.push(v);
  };
  const spans = routeSpans(pieces, ids, A, B);
  spans.forEach((sp, k) => {
    const p = pieces.get(sp.id);
    const v = kmhOfPiece(p);
    const whole = sp.s0 <= 0.01 && sp.s1 >= p.len - 0.01 && k > 0 && k < spans.length - 1;
    const q = whole && MIN_LANE_M[mode] ? laneBeside(pieces, p, mode, MIN_LANE_M[mode]) : null;
    if (!q) { for (const r of ptsBetween(p, sp.s0, sp.s1)) add(r, v); return; }
    moved.push(p.id);
    const along = [0];
    for (let i = 1; i < q.pts.length; i++) along.push(along[i - 1] + Math.hypot(q.pts[i][0] - q.pts[i - 1][0], q.pts[i][2] - q.pts[i - 1][2]));
    const L = along[along.length - 1];
    const keep = q.pts.filter((_, i) => along[i] >= mergeM && along[i] <= L - mergeM);
    for (const r of keep.length ? keep : [q.pts[Math.floor(q.pts.length / 2)]]) add(r, v);
  });
  return { points: pts, kmh, moved };
}

/**
 * Thins a drive line and turns the speeds into runs: a point is dropped while every point dropped since the last kept
 * one stays within `tol` of the chord (lanegraph.mjs thin) and its speed is the one of the run; [[s, kmh], ...] gives
 * the speed from distance s on. {points, runs, lengthM, sec (the line at its speeds, no starts or stops)}.
 */
export function thinLine(points, kmh, tol = 0.25) {
  const off = (q, a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1]) + (q[2] - a[2]) * (b[2] - a[2])) / (L * L)));
    return Math.hypot(q[0] - (a[0] + t * (b[0] - a[0])), q[1] - (a[1] + t * (b[1] - a[1])), q[2] - (a[2] + t * (b[2] - a[2])));
  };
  // time and runs on the full line
  let sec = 0;
  let s = 0;
  const runs = [];
  for (let i = 0; i < points.length; i++) {
    if (i) {
      const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
      sec += d / (kmh[i] / 3.6);
      s += d;
    }
    if (!runs.length || runs[runs.length - 1][1] !== kmh[i]) runs.push([Math.round(s * 10) / 10, kmh[i]]);
  }
  const keep = [points[0]];
  let from = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[from];
    const b = points[i + 1];
    let bad = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 60 || kmh[i] !== kmh[from];
    for (let k = from + 1; k <= i && !bad; k++) bad = off(points[k], a, b) > tol;
    if (bad) { keep.push(points[i]); from = i; }
  }
  if (points.length > 1) keep.push(points[points.length - 1]);
  return { points: keep.map((q) => q.map((v) => Math.round(v * 100) / 100)), runs, lengthM: Math.round(s), sec };
}

/** The speed cap (m/s) at distance s along a line of runs, braking at `brake` m/s2 for a slower run ahead. */
export function capAt(runs, s, brake = 2.5) {
  let v = Infinity;
  for (let k = 0; k < runs.length; k++) {
    const [s0, kmh] = runs[k];
    const s1 = k + 1 < runs.length ? runs[k + 1][0] : Infinity;
    if (s1 <= s) continue;
    const ahead = Math.max(0, s0 - s);
    if (ahead > 150) break;
    const u = kmh / 3.6;
    v = Math.min(v, Math.sqrt(u * u + 2 * brake * ahead));
  }
  return v;
}

/** Wrong way: the angle (radians) between a heading (compass, 0 north, clockwise) and a lane direction [dx, dz]. */
export function headingOff(heading, dx, dz) {
  const h = Math.atan2(dx, -dz);
  let d = h - heading;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

/**
 * The largest strongly connected part of the pieces `may(piece)` admits, on `next` links (iterative Tarjan): a Set of
 * ids. A drive that starts and ends in it can always go on; a lane outside it is a one-way pocket or a dead end.
 */
export function mainPart(pieces, may, succ = (p) => p.next) {
  const ids = [...pieces.keys()].filter((id) => may(pieces.get(id)));
  const ok = new Set(ids);
  const idx = new Map();
  const low = new Map();
  const on = new Set();
  const stack = [];
  let n = 0;
  let best = new Set();
  for (const root of ids) {
    if (idx.has(root)) continue;
    const work = [[root, 0]];
    idx.set(root, n); low.set(root, n); n++; stack.push(root); on.add(root);
    while (work.length) {
      const top = work[work.length - 1];
      const [v, i] = top;
      const next = top[2] || (top[2] = succ(pieces.get(v)));
      if (i < next.length) {
        top[1]++;
        const w = next[i];
        if (!ok.has(w)) continue;
        if (!idx.has(w)) { idx.set(w, n); low.set(w, n); n++; stack.push(w); on.add(w); work.push([w, 0]); }
        else if (on.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
        continue;
      }
      work.pop();
      if (work.length) { const u = work[work.length - 1][0]; low.set(u, Math.min(low.get(u), low.get(v))); }
      if (low.get(v) === idx.get(v)) {
        const part = new Set();
        let w;
        do { w = stack.pop(); on.delete(w); part.add(w); } while (w !== v);
        if (part.size > best.size) best = part;
      }
    }
  }
  return best;
}

/**
 * The lane pieces that run through a closure that stops traffic (edges.json `sites` with `stops`, P2-193): the line of
 * the barrier (its width across the road, `dir` the road's direction) crosses the piece within 4 m of its height. A
 * driver never routes through a boom or a gate. A Set of ids.
 */
export function barrierLanes(pieces, sites) {
  const lines = sites.filter((s) => s.stops).map((s) => {
    const px = -s.dir[1];
    const pz = s.dir[0];
    return { s, a: [s.x + (px * s.w) / 2, s.z + (pz * s.w) / 2], b: [s.x - (px * s.w) / 2, s.z - (pz * s.w) / 2] };
  });
  const C = 100;
  const grid = new Map();
  for (const l of lines) {
    const key = `${Math.floor(l.s.x / C)}_${Math.floor(l.s.z / C)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(l);
  }
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const cross = (a, b, c, d) => o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  const out = new Set();
  for (const p of pieces.values()) {
    for (let i = 1; i < p.pts.length && !out.has(p.id); i++) {
      const u = p.pts[i - 1];
      const v = p.pts[i];
      const gx = Math.floor(v[0] / C);
      const gz = Math.floor(v[2] / C);
      for (let x = gx - 1; x <= gx + 1; x++) for (let z = gz - 1; z <= gz + 1; z++) for (const l of grid.get(`${x}_${z}`) || []) {
        if (Math.abs(l.s.y - v[1]) > 4) continue;
        if (cross([u[0], u[2]], [v[0], v[2]], l.a, l.b)) out.add(p.id);
      }
    }
  }
  return out;
}
