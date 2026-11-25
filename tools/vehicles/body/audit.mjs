#!/usr/bin/env node
// The audit of an imported body pack (P2-335 criteria 3 and 4): reads public/assets/vehicles/packs/<id>.glb and prints
//  - loose edges: per part and level, the edges used by one triangle (welded at 0.1 mm, as body_pack.gd) whose two
//    ends are not both dark points (class 2 at the point): open edges without a flange. Must be 0.
//  - cut edges with a flange: the open edges of the surface (flange triangles left out) and how many of them carry a
//    flange 6 mm deep (the flange's deep vertex 5.5 to 6.5 mm from its root).
//  - level 1 gaps: where two parts meet border to border (a border vertex within 3 mm of the other's border), how much
//    farther apart the two borders are at level 1 than at the player level. Must stay at 3 mm or under.
//   node tools/vehicles/body/audit.mjs <id> [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const [id, ...rest] = process.argv.slice(2);
if (!id || id.startsWith('-')) {
  console.log('usage: node tools/vehicles/body/audit.mjs <id> [--json out.json]');
  process.exit(1);
}
const file = path.join(ROOT, 'public/assets/vehicles/packs', `${id}.glb`);
const doc = await new NodeIO().read(file);
const data = doc.getRoot().getDefaultScene().getExtras().kalesh_pack;
const nodes = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));

function level(pid, L) {
  const n = nodes.get(`part_${pid}_l${L}`);
  if (!n) return null;
  const p = n.getMesh().listPrimitives()[0];
  return { pos: p.getAttribute('POSITION').getArray(), uv2: p.getAttribute('TEXCOORD_1').getArray(), idx: p.getIndices().getArray() };
}
const isFl = (lv, i) => Math.round(lv.uv2[i * 2]) === 2 && (Math.abs(lv.uv2[i * 2 + 1] - 0.5) < 1e-4 || Math.abs(lv.uv2[i * 2 + 1] - 0.3) < 1e-4);
const key = (lv, i, s = 1e4) => `${Math.round(lv.pos[i * 3] * s)},${Math.round(lv.pos[i * 3 + 1] * s)},${Math.round(lv.pos[i * 3 + 2] * s)}`;

function edges(lv, surfaceOnly) {
  const m = new Map();
  for (let t = 0; t < lv.idx.length; t += 3) {
    const tri = [lv.idx[t], lv.idx[t + 1], lv.idx[t + 2]];
    if (surfaceOnly && tri.every((i) => isFl(lv, i))) continue;
    for (let e = 0; e < 3; e++) {
      const a = tri[e];
      const b = tri[(e + 1) % 3];
      const ka = key(lv, a);
      const kb = key(lv, b);
      if (ka === kb) continue;
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const c = m.get(k);
      if (c) c.n++;
      else m.set(k, { n: 1, a, b });
    }
  }
  return [...m.values()].filter((c) => c.n === 1);
}

const report = { id, loose: 0, looseWhere: [], cutEdges: 0, cutFlanged: 0, flangeDepthMm: [Infinity, -Infinity], gaps: {} };
for (const pid of data.order) {
  for (let L = 0; L < 4; L++) {
    const lv = level(pid, L);
    if (!lv) continue;
    // a welded point is dark when any vertex there is (body_pack.gd loose_edges)
    const dark = new Set();
    for (let i = 0; i < lv.pos.length / 3; i++) if (Math.round(lv.uv2[i * 2]) === 2) dark.add(key(lv, i));
    let n = 0;
    for (const e of edges(lv, false)) if (!(dark.has(key(lv, e.a)) && dark.has(key(lv, e.b)))) n++;
    report.loose += n;
    if (n && report.looseWhere.length < 10) report.looseWhere.push(`${pid} l${L}: ${n}`);
    if (L !== 0) continue;
    // the surface's open edges and their flanges: each root's deep twin is the flange vertex 6 mm away
    const open = edges(lv, true);
    const deepAt = new Map();
    for (let t = 0; t < lv.idx.length; t += 3) {
      const tri = [lv.idx[t], lv.idx[t + 1], lv.idx[t + 2]];
      if (!tri.every((i) => isFl(lv, i))) continue;
      const roots = tri.filter((i) => Math.abs(lv.uv2[i * 2 + 1] - 0.5) < 1e-4);
      const deeps = tri.filter((i) => Math.abs(lv.uv2[i * 2 + 1] - 0.3) < 1e-4);
      for (const r of roots) for (const d of deeps) {
        const dd = Math.hypot(lv.pos[r * 3] - lv.pos[d * 3], lv.pos[r * 3 + 1] - lv.pos[d * 3 + 1], lv.pos[r * 3 + 2] - lv.pos[d * 3 + 2]);
        if (dd < 0.01) deepAt.set(key(lv, r), Math.min(deepAt.get(key(lv, r)) ?? Infinity, dd));
      }
    }
    for (const e of open) {
      report.cutEdges++;
      const da = deepAt.get(key(lv, e.a));
      const db = deepAt.get(key(lv, e.b));
      const ok = [da, db].filter((x) => x !== undefined && x >= 0.0055 && x <= 0.0065);
      const d = ok[0];
      if (d !== undefined) {
        report.cutFlanged++;
        report.flangeDepthMm[0] = Math.min(report.flangeDepthMm[0], d * 1000);
        report.flangeDepthMm[1] = Math.max(report.flangeDepthMm[1], d * 1000);
      }
    }
  }
}

// level 1 gaps: where two parts meet border to border (a cut, a panel joint: a border vertex of A within 3 mm of B's
// border), how much farther apart the two borders are at level 1 than at the player level
const segsOf = (lv) => edges(lv, true).map((e) => [[lv.pos[e.a * 3], lv.pos[e.a * 3 + 1], lv.pos[e.a * 3 + 2]], [lv.pos[e.b * 3], lv.pos[e.b * 3 + 1], lv.pos[e.b * 3 + 2]]]);
const CELL = 0.05;
const grid = (segs) => {
  const g = new Map();
  for (const s of segs) {
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(s[0][k], s[1][k]) - 0.004) / CELL));
    const hi = [0, 1, 2].map((k) => Math.floor((Math.max(s[0][k], s[1][k]) + 0.004) / CELL));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = `${x},${y},${z}`;
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(s);
    }
  }
  return g;
};
const segDist = (p, s) => {
  const ab = [s[1][0] - s[0][0], s[1][1] - s[0][1], s[1][2] - s[0][2]];
  const ap = [p[0] - s[0][0], p[1] - s[0][1], p[2] - s[0][2]];
  const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
  const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L));
  const c = [s[0][0] + ab[0] * t, s[0][1] + ab[1] * t, s[0][2] + ab[2] * t];
  return [Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), c];
};
const nearest = (g, p, far = 0.3) => {
  let best = [Infinity, null];
  const r = Math.ceil(far / CELL);
  const c = p.map((x) => Math.floor(x / CELL));
  for (let ring = 0; ring <= r; ring++) {
    for (let x = c[0] - ring; x <= c[0] + ring; x++) for (let y = c[1] - ring; y <= c[1] + ring; y++) for (let z = c[2] - ring; z <= c[2] + ring; z++) {
      if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== ring) continue;
      for (const s of g.get(`${x},${y},${z}`) || []) {
        const d = segDist(p, s);
        if (d[0] < best[0]) best = d;
      }
    }
    if (best[0] <= ring * CELL) break;
  }
  return best;
};
const solid = data.order.filter((p) => !p.startsWith('interior'));
const G0 = {};
const G1 = {};
for (const p of solid) {
  const a = level(p, 0);
  const b = level(p, 1);
  G0[p] = { lv: a, segs: segsOf(a) };
  G0[p].grid = grid(G0[p].segs);
  if (b) G1[p] = grid(segsOf(b));
}
let worst = 0;
let worstAt = null;
let points = 0;
const opens = [];
const pairs = new Map();
const tops = [];
for (const a of solid) {
  if (!G1[a]) continue;
  const verts = new Set();
  for (const s of G0[a].segs) {
    verts.add(s[0].join(','));
    verts.add(s[1].join(','));
  }
  for (const vk of verts) {
    const p = vk.split(',').map(Number);
    for (const b of solid) {
      if (a === b || !G1[b]) continue;
      const [d0] = nearest(G0[b].grid, p, 0.004);
      if (!(d0 <= 0.003)) continue;
      points++;
      const [, onA] = nearest(G1[a], p);
      if (!onA) continue;
      const [d1] = nearest(G1[b], onA);
      const open = d1 - d0;
      opens.push(open);
      if (open > 0.003) {
        tops.push({ a, b, p: p.map((x) => +x.toFixed(3)), d0: +(d0 * 1000).toFixed(1), d1: +(d1 * 1000).toFixed(1), onA: onA.map((x) => +x.toFixed(3)) });
        const k = `${a}>${b}`;
        pairs.set(k, (pairs.get(k) || 0) + 1);
      }
      if (open > worst) {
        worst = open;
        worstAt = { a, b, at: p.map((x) => +x.toFixed(3)) };
      }
    }
  }
}
opens.sort((x, y) => x - y);
const pct = (q) => (opens.length ? +(opens[Math.min(opens.length - 1, Math.floor(q * opens.length))] * 1000).toFixed(2) : 0);
report.gaps = { touchingPoints: points, worstOpenMm: +(worst * 1000).toFixed(2), p50Mm: pct(0.5), p99Mm: pct(0.99), over3mm: opens.filter((x) => x > 0.003).length, worstAt, pairs: Object.fromEntries([...pairs].sort((x, y) => y[1] - x[1]).slice(0, 12)), tops: tops.slice(0, 40) };
report.flangeDepthMm = report.flangeDepthMm.map((x) => (Number.isFinite(x) ? +x.toFixed(2) : null));
report.flangePolicy = data.flange || 'all';
console.log(`audit ${id}: flanges on ${report.flangePolicy === 'cut' ? 'cut edges only (the file\'s own borders stay open: loose edges below are those borders)' : 'every open edge'}; loose edges ${report.loose}${report.looseWhere.length ? ' (' + report.looseWhere.join(', ') + ')' : ''}; surface open edges ${report.cutEdges}, flanged ${report.cutFlanged} (depth ${report.flangeDepthMm.join(' to ')} mm); level 1 gaps: ${points} border points where two parts meet, opening p50 ${report.gaps.p50Mm} mm, p99 ${report.gaps.p99Mm} mm, worst ${report.gaps.worstOpenMm} mm, over 3 mm ${report.gaps.over3mm} ${worstAt ? JSON.stringify(worstAt) : ''} ${JSON.stringify(report.gaps.pairs)}`);
const ji = rest.indexOf('--json');
if (ji >= 0) fs.writeFileSync(rest[ji + 1], JSON.stringify(report, null, 1));
