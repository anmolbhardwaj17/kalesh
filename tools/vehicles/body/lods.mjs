// Step 8 of the body intake (P2-335): the levels of every part over one shared vertex buffer (meshoptimizer with the
// normal, colour and class weights of the vehicle build). Each level's budget is shared out over the parts by their
// kind's weight (body_pack.gd BUDGETS), capped by what a part has (water filling), and a part's level is simplified from
// the one before. Level 1 locks the vertices where a part's border meets another part's (touchLock), so no gap opens
// where two parts meet; when a lock cannot reach the part's share it falls back to a free collapse.
import { MeshoptSimplifier } from 'meshoptimizer';
import { attrsOf, positionsOf, WEIGHTS, WEIGHTS_FAR } from '../build.mjs';

/** body_pack.gd BUDGETS (level 0 triangles by part kind, longest prefix first). */
export const KIND_BUDGET = {
  door: 3000, bonnet: 2500, tailgate: 2500, boot: 2500, roof_rails: 600, roof: 2500, bumper: 2500, wing: 2000,
  quarter: 2500, sill: 900, pillar: 600, glass: 500, lamp: 1200, ind: 300, mirror: 900, grille: 1500, plate: 200,
  clad: 1200, arch_liner: 600, interior: 3500, wipers: 400, handle: 200,
};
export function kindOf(id) {
  let best = '';
  for (const k of Object.keys(KIND_BUDGET)) if (id.startsWith(k) && k.length > best.length) best = k;
  return best;
}
export function budgetOf(id, map) {
  const own = map.parts?.[id]?.budget;
  if (own) return own;
  if (id.startsWith('lens_')) return 600;
  return KIND_BUDGET[kindOf(id)] || 1500;
}

/** Parts left out of a level (2, 3): small at the distance that level draws. */
export const DROP = {
  2: [/^interior/, /^lens_stop/, /^lamp_stop/, /^lamp_fog/],
  3: [/^interior/, /^lens_/, /^lamp_stop/, /^lamp_fog/, /^mirror/, /^grille/, /^glass_roof/],
};

/** Shares `total` triangles over the parts: weight w_i, at most avail_i each; answers {id: target}. */
export function share(ids, weight, avail, total) {
  const out = {};
  let left = [...ids];
  let budget = total;
  for (let pass = 0; pass < 8 && left.length; pass++) {
    const W = left.reduce((s, id) => s + weight[id], 0) || 1;
    const capped = left.filter((id) => (budget * weight[id]) / W >= avail[id]);
    if (!capped.length) {
      for (const id of left) out[id] = Math.max(1, Math.floor((budget * weight[id]) / W));
      return out;
    }
    for (const id of capped) {
      out[id] = avail[id];
      budget -= avail[id];
    }
    left = left.filter((id) => !capped.includes(id));
  }
  for (const id of left) out[id] = Math.max(1, Math.floor((budget * weight[id]) / Math.max(1, left.reduce((s, x) => s + weight[x], 0))));
  return out;
}

let cache = null;
function buffers(m) {
  if (!cache || cache.m !== m || cache.n !== m.v.length) cache = { m, n: m.v.length, pos: positionsOf(m), attrs: attrsOf(m) };
  return cache;
}

/**
 * Simplifies the triangles `idx` of the buffer to at most `target`. lock: keep open borders exact first. far: the
 * weights of the far levels (colour and class only). Answers {idx, locked (the lock reached the target)}.
 */
export function simplifyPart(m, idx, target, { lock = false, far = false, vlock = null } = {}) {
  if (idx.length / 3 <= target) return { idx, locked: lock };
  const { pos, attrs } = buffers(m);
  const W = far ? WEIGHTS_FAR : WEIGHTS;
  // P2-460: a result is taken only if it keeps a fifth of the target: the Prune steps drop whole components, and a
  // part made of thin shells (the windscreen's two faces and frit) came out empty at every traffic level (the cars
  // had no windscreen past the near ring); with no such result, the sloppy cut of the whole part
  const enough = (out) => out.length / 3 >= Math.min(target, idx.length / 3) * 0.2;
  if (lock) {
    // vlock: only the vertices where this part's border meets another part's stay put (a free border may move: no
    // second part shows a gap there); without it every open border is locked
    for (const [err, flags] of [[0.01, []], [0.03, []], [0.08, []], [0.2, []], [0.2, ['Permissive']], [0.5, ['Permissive', 'Prune']]]) {
      const [out] = vlock
        ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 10, W, vlock, target * 3, err, flags)
        : MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 10, W, null, target * 3, err, ['LockBorder', ...flags]);
      if (out.length / 3 <= target && enough(out)) return { idx: out, locked: true };
    }
  }
  const steps = [[0.001, []], [0.0025, []], [0.005, []], [0.01, []], [0.02, []], [0.04, []], [0.04, ['Permissive']], [0.1, ['Permissive']], [0.25, ['Permissive', 'Prune']], [0.5, ['Permissive', 'Prune']]];
  let out = idx;
  let best = idx;
  for (const [err, flags] of steps) {
    [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 10, W, null, target * 3, err, flags);
    if (!enough(out)) continue;
    best = out;
    if (out.length / 3 <= target) return { idx: out, locked: false };
  }
  const [s] = MeshoptSimplifier.simplifySloppy(best, pos, 3, null, target * 3, 1.0);
  return { idx: enough(s) ? s : best, locked: false };
}

/**
 * The vertices of the buffer where a part's open border meets another part's open border (within `reach`, welded at
 * 1 mm): a Uint8Array lock per vertex for meshoptimizer. parts: the player level's index arrays, one a part.
 */
export function touchLock(m, parts, reach = 0.0045) {
  const { pos } = buffers(m);
  const nv = pos.length / 3;
  const lock = new Uint8Array(nv);
  const key = (i) => `${Math.round(pos[i * 3] * 1e3)},${Math.round(pos[i * 3 + 1] * 1e3)},${Math.round(pos[i * 3 + 2] * 1e3)}`;
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  // each part's open border edges
  const borders = parts.map((idx) => {
    const c = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = idx[t + e];
      const b = idx[t + ((e + 1) % 3)];
      const ka = key(a);
      const kb = key(b);
      if (ka === kb) continue;
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const v = c.get(k);
      if (v) v.n++;
      else c.set(k, { n: 1, a, b, c: idx[t + ((e + 2) % 3)] });
    }
    return [...c.values()].filter((v) => v.n === 1);
  });
  // a grid of every border edge (by the cells its box covers)
  const CELL = 0.02;
  const grid = new Map();
  borders.forEach((edges, pi) => {
    for (const e of edges) {
      const a = P(e.a);
      const b = P(e.b);
      const lo = [0, 1, 2].map((k) => Math.floor((Math.min(a[k], b[k]) - reach) / CELL));
      const hi = [0, 1, 2].map((k) => Math.floor((Math.max(a[k], b[k]) + reach) / CELL));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const k = `${x},${y},${z}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push([e, pi]);
      }
    }
  });
  const dist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
    const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L));
    return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
  };
  // a border vertex within reach of another part's border edge: it and that edge's two ends are locked
  borders.forEach((edges, pi) => {
    const verts = new Set();
    for (const e of edges) { verts.add(e.a); verts.add(e.b); }
    for (const i of verts) {
      const p = P(i);
      const k = p.map((x) => Math.floor(x / CELL)).join(',');
      for (const [e, pj] of grid.get(k) || []) {
        if (pj === pi) continue;
        if (dist(p, P(e.a), P(e.b)) <= reach) {
          // the vertex, and the other part's edge with its triangle's third corner (a locked pair of corners alone
          // does not keep their edge: a collapse of the third corner onto one of them takes the triangle away)
          lock[i] = 1;
          lock[e.a] = 1;
          lock[e.b] = 1;
          lock[e.c] = 1;
        }
      }
    }
  });
  // every copy of a locked vertex (an attribute seam splits a point into several vertices) is locked too
  const fine = (i) => `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
  const at = new Set();
  for (let i = 0; i < nv; i++) if (lock[i]) at.add(fine(i));
  let n = 0;
  for (let i = 0; i < nv; i++) {
    if (!lock[i] && at.has(fine(i))) lock[i] = 1;
    n += lock[i];
  }
  return { lock, count: n };
}
