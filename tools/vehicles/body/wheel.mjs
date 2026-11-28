// The file's own wheels as the visual wheels (P2-335 and P2-344, owner 2026-11-25: "I hope we'll use the proper wheels
// now from these models that I've shared"; decisions.md 2026-11-25). The physics wheel stays the platform's: this mesh
// only replaces the drawn tyre, rim and disc of rig_wheel.gd, on the rig's wheel node, so it spins, steers and rides
// with the suspension. Per side one wheel of the file (map `wheels.visual`: {r, l} node regexes; the file has its own
// left wheel, so nothing is mirrored), centred on its hub axis (spin about X), the brake caliper (map
// `wheels.caliper`, a material regex) split off as its own mesh that steers and does not spin. Centre cap marks go
// through the map's `erase` boxes like any badge. Levels: the player's wheel (map budget `wheel` [l0, l1, l2, l3]),
// the traffic levels merged in by pack_models.gd. Answers {r: {levels, caliper, centre, r, width}, l: {...}}.
import { CLASS, STRIDE, compact, stripHidden } from '../build.mjs';
import { finishLevel } from './finish.mjs';
import { windByNormals } from './intake.mjs';
import { simplifyPart } from './lods.mjs';

const RIM = 11;

function bufferOf(parts, centre) {
  const v = [];
  const idx = [];
  const map = new Map();
  for (const p of parts) {
    const code = CLASS[p.cls] ?? CLASS.trim;
    const nv = p.pos.length / 3;
    const remap = new Int32Array(nv);
    for (let i = 0; i < nv; i++) {
      const x = p.pos[i * 3] - centre[0];
      const y = p.pos[i * 3 + 1] - centre[1];
      const z = p.pos[i * 3 + 2] - centre[2];
      const k = [Math.round(x * 1e4), Math.round(y * 1e4), Math.round(z * 1e4), Math.round(p.nrm[i * 3] * 100), Math.round(p.nrm[i * 3 + 1] * 100), Math.round(p.nrm[i * 3 + 2] * 100),
        Math.round(p.col[i * 4] * 255), Math.round(p.col[i * 4 + 1] * 255), Math.round(p.col[i * 4 + 2] * 255), code, p.double ? 1 : 0].join(',');
      let j = map.get(k);
      if (j === undefined) {
        j = v.length / STRIDE;
        map.set(k, j);
        v.push(x, y, z, p.nrm[i * 3], p.nrm[i * 3 + 1], p.nrm[i * 3 + 2], p.col[i * 4], p.col[i * 4 + 1], p.col[i * 4 + 2], 0, 0, code, 1, 0, p.double ? 1 : 0);
      }
      remap[i] = j;
    }
    for (let i = 0; i < p.idx.length; i += 3) {
      const a = remap[p.idx[i]];
      const b = remap[p.idx[i + 1]];
      const c = remap[p.idx[i + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
  }
  const m = { v: Float32Array.from(v), idx: Uint32Array.from(idx) };
  windByNormals(m);
  return m;
}

function levelsOf(parts, centre, budgets, classOf, raw = false) {
  if (!parts.length) return null;
  let m = bufferOf(parts, centre);
  if (!raw) {
    const hid = stripHidden(m, null, true);
    m = compact(m, hid.idx);
  }
  const out = [];
  let prev = m.idx;
  for (let L = 0; L < budgets.length; L++) {
    const s = simplifyPart(m, prev, budgets[L], { far: L >= 2 });
    out.push(finishLevel(m, s.idx, { id: 0, dent: 0, hinge: null, roleOf: () => 0, noFlange: true, classOf, renormal: !raw }));
    prev = s.idx;
  }
  return out;
}

/**
 * Map `wheels.rim` {materials, r_max, rgb?, min_tris?, dark_below?} (P2-667): a file that draws tyre and rim in one
 * material (the Rangeela's Tyre) has its rims shaded as rubber. Each piece (triangles joined by shared points, 0.1 mm)
 * of a wheel part whose material matches and that lies wholly within r_max of the tyre's radius from the axis (spokes,
 * barrel, disc, nuts, cap: the tyre's bead reaches further out) is reclassed metal (drawn as the rim class); with `rgb`,
 * the pieces of `min_tris` triangles or more (default 500: spokes and barrel, not the cap or the nuts) darker than
 * `dark_below` (vertex luminance, default 0.08: painted in the tyre's black) take that colour. Answers the new parts.
 */
export function rimPieces(parts, w, rim) {
  if (!rim) return parts;
  const mre = new RegExp(rim.materials || '.', 'i');
  const rmax = (rim.r_max ?? 0.8) * w.r;
  const minTris = rim.min_tris ?? 500;
  const dark = rim.dark_below ?? 0.08;
  const out = [];
  for (const p of parts) {
    if (!mre.test(p.mname || '')) {
      out.push(p);
      continue;
    }
    const nv = p.pos.length / 3;
    const keyOf = new Map();
    const pid = new Int32Array(nv);
    for (let i = 0; i < nv; i++) {
      const k = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
      let j = keyOf.get(k);
      if (j === undefined) keyOf.set(k, (j = keyOf.size));
      pid[i] = j;
    }
    const par = Int32Array.from({ length: keyOf.size }, (_, i) => i);
    const root = (x) => {
      while (par[x] !== x) {
        par[x] = par[par[x]];
        x = par[x];
      }
      return x;
    };
    for (let t = 0; t < p.idx.length; t += 3) {
      const a = root(pid[p.idx[t]]);
      par[root(pid[p.idx[t + 1]])] = a;
      par[root(pid[p.idx[t + 2]])] = a;
    }
    const pieces = new Map();
    for (let t = 0; t < p.idx.length; t += 3) {
      const r = root(pid[p.idx[t]]);
      let c = pieces.get(r);
      if (!c) pieces.set(r, (c = { tris: [], far: 0, lum: 0 }));
      c.tris.push(t);
      for (let k = 0; k < 3; k++) {
        const v = p.idx[t + k];
        c.far = Math.max(c.far, Math.hypot(p.pos[v * 3 + 1] - w.centre[1], p.pos[v * 3 + 2] - w.centre[2]));
        c.lum += (0.2126 * p.col[v * 4] + 0.7152 * p.col[v * 4 + 1] + 0.0722 * p.col[v * 4 + 2]) / 3;
      }
    }
    const keep = [];
    const metal = [];
    let col = p.col;
    for (const c of pieces.values()) {
      const isRim = c.far <= rmax;
      for (const t of c.tris) (isRim ? metal : keep).push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
      if (isRim && rim.rgb && c.tris.length >= minTris && c.lum / c.tris.length < dark) {
        if (col === p.col) col = Float32Array.from(p.col);
        for (const t of c.tris) {
          for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) col[p.idx[t + k] * 4 + a] = rim.rgb[a];
        }
      }
    }
    if (!metal.length) {
      out.push(p);
      continue;
    }
    if (keep.length) out.push({ ...p, idx: Uint32Array.from(keep) });
    out.push({ ...p, idx: Uint32Array.from(metal), cls: 'metal', col });
  }
  return out;
}

/** A copy of a flat part with only its triangles whose centre lies near wheel w (map `wheels.hub`). */
export function nearWheel(p, w) {
  const keep = [];
  for (let i = 0; i < p.idx.length; i += 3) {
    const c = [0, 1, 2].map((a) => (p.pos[p.idx[i] * 3 + a] + p.pos[p.idx[i + 1] * 3 + a] + p.pos[p.idx[i + 2] * 3 + a]) / 3);
    if (Math.abs(c[0] - w.centre[0]) < 0.3 && Math.hypot(c[1] - w.centre[1], c[2] - w.centre[2]) < w.r) keep.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
  }
  return { ...p, idx: Uint32Array.from(keep) };
}

/** The visual wheels of a map from the flat parts (fitted frame) and the measured wheels (wheelsOf). */
export function visualWheels(flat, map, wheels, raw = false) {
  const vw = map.wheels.visual;
  if (!vw) return null;
  const calRe = map.wheels.caliper ? new RegExp(map.wheels.caliper, 'i') : null;
  // map `wheels.caliper_nodes` (P2-569): the caliper by its node (the Rangeela's FL Brake shares the tyre's material)
  const calNodeRe = map.wheels.caliper_nodes ? new RegExp(map.wheels.caliper_nodes, 'i') : null;
  const isCal = (p) => (calRe && calRe.test(p.mname)) || (calNodeRe && calNodeRe.test(p.label));
  // map `wheels.hub` (P2-450): a node that holds the discs and calipers of all four wheels; each drawn wheel takes its
  // triangles near its own hub (centre within the radius on the axis plane, within 0.3 m across)
  const hubRe = map.wheels.hub ? new RegExp(map.wheels.hub, 'i') : null;
  // a raw pack (map `raw`): the file's wheel whole, one level
  const B = raw ? [Infinity] : map.budget.wheel || [1650, 240, 80, 30];
  const out = {};
  for (const [side, key] of [['r', 'rf'], ['l', 'lf']]) {
    const re = new RegExp(vw[side], 'i');
    const w = wheels[key];
    const own = flat.parts.filter((p) => re.test(p.label));
    const mine = own.concat(hubRe ? flat.parts.filter((p) => hubRe.test(p.label)).map((p) => nearWheel(p, w)).filter((p) => p.idx.length) : []);
    const wheelParts = rimPieces(mine.filter((p) => !isCal(p)), w, map.wheels.rim);
    const calParts = mine.filter((p) => isCal(p));
    // the tyre's width: the x extent of what lies over 0.9 of the radius from the axis (tread and upper sidewall)
    let x0 = Infinity;
    let x1 = -Infinity;
    for (const p of own.filter((q) => !isCal(q))) {
      for (let i = 0; i < p.pos.length; i += 3) {
        const d = Math.hypot(p.pos[i + 1] - w.centre[1], p.pos[i + 2] - w.centre[2]);
        if (d < w.r * 0.9) continue;
        x0 = Math.min(x0, p.pos[i]);
        x1 = Math.max(x1, p.pos[i]);
      }
    }
    const classOf = (c) => (c === CLASS.metal ? RIM : c);
    out[side] = {
      levels: levelsOf(wheelParts, w.centre, B, classOf, raw),
      caliper: levelsOf(calParts, w.centre, raw ? [Infinity] : [map.budget.caliper || 160, 40], classOf, raw),
      centre: w.centre, r: w.r, width: x1 - x0,
    };
  }
  return out;
}

/**
 * Map `wheels.fit` {track_m, radius_m} (P2-451): a file whose wheels are smaller or further in than the real car's (the
 * Eeco file: tyre radius 0.277 m and track 1.225 m against the sheet's 0.292 and 1.28) gets its wheel nodes scaled about
 * each wheel's ground contact to the sheet's radius and moved across to the sheet's track, before anything measures
 * them, so the needs, the drawn wheels and the arch checks all follow; `width_m` scales the tread across to the sheet's width. A node may hold two wheels (the Eeco's rear
 * pair): each vertex goes with the wheel of its quadrant (sign of x and z). Answers {k, moved: [m per wheel]}.
 */
export function fitWheels(parts, re, fit) {
  const ws = parts.filter((p) => re.test(p.label));
  const quad = (x, z) => (x < 0 ? 0 : 1) + (z < 0 ? 0 : 2);
  const lo = [0, 1, 2, 3].map(() => [Infinity, Infinity, Infinity]);
  const hi = [0, 1, 2, 3].map(() => [-Infinity, -Infinity, -Infinity]);
  for (const p of ws) {
    for (let i = 0; i < p.pos.length; i += 3) {
      const q = quad(p.pos[i], p.pos[i + 2]);
      for (let a = 0; a < 3; a++) { lo[q][a] = Math.min(lo[q][a], p.pos[i + a]); hi[q][a] = Math.max(hi[q][a], p.pos[i + a]); }
    }
  }
  const c = lo.map((l, q) => l.map((v, a) => (v + hi[q][a]) / 2));
  const r = (hi[0][1] - lo[0][1]) / 2;
  const k = fit.radius_m ? fit.radius_m / r : 1;
  const moved = c.map((cq) => (fit.track_m ? Math.sign(cq[0]) * fit.track_m / 2 - cq[0] : 0));
  // `width_m` (P2-452): the tread's width (the x extent of what lies over 0.9 of the radius, as visualWheels measures
  // it) brought to the sheet's by a scale across the wheel about its centre plane
  let kx = k;
  if (fit.width_m) {
    let x0 = Infinity;
    let x1 = -Infinity;
    for (const p of ws) {
      for (let i = 0; i < p.pos.length; i += 3) {
        if (quad(p.pos[i], p.pos[i + 2]) !== 0) continue;
        if (Math.hypot(p.pos[i + 1] - c[0][1], p.pos[i + 2] - c[0][2]) < r * 0.9) continue;
        x0 = Math.min(x0, p.pos[i]);
        x1 = Math.max(x1, p.pos[i]);
      }
    }
    if (x1 > x0) kx = fit.width_m / (x1 - x0);
  }
  for (const p of ws) {
    for (let i = 0; i < p.pos.length; i += 3) {
      const q = quad(p.pos[i], p.pos[i + 2]);
      const ground = c[q][1] - r;
      p.pos[i] = c[q][0] + moved[q] + (p.pos[i] - c[q][0]) * kx;
      p.pos[i + 1] = ground + (p.pos[i + 1] - ground) * k;
      p.pos[i + 2] = c[q][2] + (p.pos[i + 2] - c[q][2]) * k;
    }
    p.box.makeEmpty();
    for (let i = 0; i < p.pos.length; i += 3) p.box.expandByPoint({ x: p.pos[i], y: p.pos[i + 1], z: p.pos[i + 2] });
  }
  return { k: +k.toFixed(4), kx: +kx.toFixed(4), moved: moved.map((m) => +m.toFixed(4)) };
}
