#!/usr/bin/env node
// Static scan of the structure drives (P2-230): walks every drive of a grey fixture over the drawn tile meshes, metre
// by metre, and prints what a car would meet, without running the game (60 s for all 89 drives; the drive itself
// takes 37 minutes). Per metre of the drive line: the road surface nearest the lane height at the centre and 0.7 m
// to each side (the auto's wheels). Printed: NO SURFACE; a surface more than 0.35 m off the lane height (the lane
// runs over bare ground, or under or over another road); a STEP of the surface against the lane line of 0.12 m or
// more; a side 0.25 m off the centre; CUT <materials>: drawn faces (any side) that a level ray 0.5 m over the
// surface from one metre to the next passes through (an abutment, a pier, a barrier, a kerb across the lane).
// It is a report tool, not a gate: a clean scan does not prove a drive (tight turns and the driver are not in it),
// but every blocked drive of P2-192 that had a cause in the mesh shows here.
//
//   node tools/bake/report/drivescan.mjs --all | S008 S013 ... [--beside] [--fixture harness/data/fixtures/grey_structures.json] [--tiles game/world/tiles_frame] [--h 0.5]
//
// World metres. Read the list with: grep -E "^==|NO SURFACE|off the lane|CUT|STEP -?([1-9]|0\.[3-9])".
import fs from 'node:fs';
import path from 'node:path';
import { decodeContent } from '../tile/codec.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(ROOT, opt('--tiles', 'game/world/tiles_frame'));
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, opt('--fixture', 'harness/data/fixtures/grey_structures.json')), 'utf8'));
const ids = args.includes('--all') ? fx.structures.map((s) => s.id) : args.filter((a) => /^[SU]\d+$/.test(a));
if (!ids.length) { console.log('usage: node tools/bake/report/drivescan.mjs --all | <drive id> ... [--beside] [--fixture <file>] [--tiles <folder>] [--h 0.5]'); process.exit(1); }
const H = Number(opt('--h', 0.5));
const TILE = 250; const cache = new Map();
function tile(tx, tz) { const k = tx + '_' + tz; if (cache.has(k)) return cache.get(k); const file = path.join(dir, k + '.ktl'); let T = null;
  if (fs.existsSync(file)) { const t = decodeContent(new Uint8Array(fs.readFileSync(file))); const o = t.origin; const faces = [];
    const add = (pos, idx, m) => { for (let q = 0; q + 2 < idx.length; q += 3) { const p = []; for (let j = 0; j < 3; j++) { const i = idx[q + j] * 3; p.push(pos[i] + o[0], pos[i + 1] + o[1], pos[i + 2] + o[2]); } faces.push({ m, p }); } };
    for (const m of t.meshes) add(m.pos, m.idx, m.material);
    const G = 4, grid = new Map(); faces.forEach((t2, i) => { const p = t2.p; for (let gx = Math.floor(Math.min(p[0], p[3], p[6]) / G); gx <= Math.floor(Math.max(p[0], p[3], p[6]) / G); gx++) for (let gz = Math.floor(Math.min(p[2], p[5], p[8]) / G); gz <= Math.floor(Math.max(p[2], p[5], p[8]) / G); gz++) { const k2 = gx + ',' + gz; let l = grid.get(k2); if (!l) grid.set(k2, (l = [])); l.push(i); } });
    T = { faces, grid, G }; }
  cache.set(k, T); return T; }
function near(x, z) { const out = []; const tx0 = Math.floor(x / TILE), tz0 = Math.floor(z / TILE); for (let tx = tx0 - 1; tx <= tx0 + 1; tx++) for (let tz = tz0 - 1; tz <= tz0 + 1; tz++) { const T = tile(tx, tz); if (!T) continue; for (const i of T.grid.get(Math.floor(x / T.G) + ',' + Math.floor(z / T.G)) ?? []) out.push(T.faces[i]); } return out; }
function up(x, z) { const out = []; for (const t of near(x, z)) { const [ax, ay, az, bx, by, bz, qx, qy, qz] = t.p; const ny = -((bz - az) * (qx - ax) - (bx - ax) * (qz - az)); if (ny <= 1e-9) continue; const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(d) < 1e-9) continue; const l1 = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / d; const l2 = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d; const l3 = 1 - l1 - l2; if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; out.push({ m: t.m, y: l1 * ay + l2 * by + l3 * qy }); } return out; }
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
function cut(a, b) { const d = sub(b, a); const res = []; const seen = new Set(); for (const f of [...near(a[0], a[2]), ...near(b[0], b[2])]) { if (seen.has(f)) continue; seen.add(f); const p = f.p; const p0 = p.slice(0, 3); const e1 = sub(p.slice(3, 6), p0); const e2 = sub(p.slice(6, 9), p0); const h = cross(d, e2); const det = dot(e1, h); if (Math.abs(det) < 1e-12) continue; const s = sub(a, p0); const u = dot(s, h) / det; if (u < -1e-6 || u > 1 + 1e-6) continue; const q = cross(s, e1); const v = dot(d, q) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue; const t = dot(e2, q) / det; if (t >= 0 && t <= 1) res.push({ m: f.m, t }); } return res; }
for (const id of ids) { const rec = fx.structures.find((s) => s.id === id); if (!rec || (args.includes('--beside') && !rec.beside)) continue; const pts = args.includes('--beside') ? rec.beside.points : rec.points;
  console.log('==', id, rec.label, 'len', args.includes('--beside') ? rec.beside.lengthM : rec.lengthM);
  // resample 1 m
  const line = []; let s = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const L = Math.hypot(b[0] - a[0], b[2] - a[2]); const n = Math.max(1, Math.ceil(L)); for (let j = 0; j < n; j++) { const t = j / n; line.push({ s: s + t * L, x: a[0] + t * (b[0] - a[0]), y: a[1] + t * (b[1] - a[1]), z: a[2] + t * (b[2] - a[2]), nx: -(b[2] - a[2]) / (L || 1), nz: (b[0] - a[0]) / (L || 1) }); } s += L; }
  let prev = null; let last = '';
  for (const q of line) { // surface nearest the route height, at the centre and 0.7 m each side (the auto's wheels)
    const rows = [0, -0.7, 0.7].map((o) => { const h = up(q.x + q.nx * o, q.z + q.nz * o).filter((f) => f.m !== 'railing' && f.m !== 'parapet' && f.m !== 'barrier'); if (!h.length) return null; h.sort((a, b) => Math.abs(a.y - q.y) - Math.abs(b.y - q.y)); return h[0]; });
    const c = rows[0];
    let note = '';
    if (!c) note = 'NO SURFACE'; else { if (Math.abs(c.y - q.y) > 0.35) note += ` surface ${c.m} ${(c.y - q.y).toFixed(2)} off the lane height`; if (prev && Math.abs((c.y - prev.c.y) - (q.y - prev.q.y)) > 0.12) note += ` STEP ${(c.y - prev.c.y).toFixed(2)} (${prev.c.m} to ${c.m})`; for (const [k, r] of [[1, rows[1]], [2, rows[2]]]) if (r && Math.abs(r.y - c.y) > 0.25) note += ` side${k} ${r.m} ${(r.y - c.y).toFixed(2)}`; if (!rows[1] || !rows[2]) note += ' side missing'; }
    if (c && prev) { const a = [prev.q.x, prev.c.y + H, prev.q.z], b = [q.x, c.y + H, q.z]; const hit = cut(a, b); if (hit.length) note += ' CUT ' + [...new Set(hit.map((h) => h.m))].join(','); }
    const key = note.replace(/-?\d+\.\d+/g, '#');
    if (note && key !== last) console.log(`${String(Math.round(q.s)).padStart(5)} (${q.x.toFixed(1)}, ${q.y.toFixed(1)}, ${q.z.toFixed(1)})${note}`);
    last = note ? key : '';
    if (c) prev = { q, c };
  }
}
