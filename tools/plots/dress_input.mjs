// Street dressing by recipe (P2-013): the files side of the plot pass's recipe step (place_recipes.ts). From the tiles
// it gathers what the recipes need beside the class raster: the edges of the walks by set (footpaths, the Chowk, the
// planter beds; the open ground's road edges come from the pass's own runs), the zebra crossings, the junction surfaces
// and the doorways of the facade modules as cells no dressing may take, and the walk tops' heights. From the repo: the
// recipes (harness/data/dressing.json), the area profiles and the rule ground (tools/bake/areas/profiles.ts), the golden
// street rings with their blueprint numbers, the places of worship of the registry, and the kinds a recipe may place
// (the asset library's ids with a model, every counted pass of harness/data/reality_scores.json and the kinds the owner
// accepted). Writes nothing; build.mjs writes the result into the tile folder (dress/<id>.json, dress.json).
import fs from 'node:fs';
import path from 'node:path';
import { boundaryRuns, joinRuns, simplify } from './edges.ts';
import { CL_ROAD, cellOf, scanPolygon, scanTriangle } from './raster.ts';
import { checkDressing, planOf, streetLength, targetsOf, withoutUnaccepted } from '../bake/areas/dressing.ts';
import { buildIndex, mergeArchetype, mergeProfile, parseAreaFiles, resolveAt } from '../bake/areas/profiles.ts';
import { streetStanding } from '../reality/scores.mjs';

/** Tile materials of each walk set (a footprint of a set stands on its own class; edges come from its triangles). */
export const WALK_SETS = { foot: ['footpath', 'walkway', 'kerb'], chowk: ['chowk'], planter: ['planter'] };
/** The kerb stones and the carriageway (P2-321): a kind with `kerb_m` keeps its footprint that far off all of them. */
export const KERBWAY = ['kerb', 'road', 'parking', 'gore', 'joint', 'median'];
/** Facade modules whose front is a way in, and how deep (m) the ground in front of it stays free. */
export const DOORS = { gf_door: 1.5, gf_gate: 2.0, gf_shop: 0.9 };
/** Metres a zebra crossing keeps free round it (its kerb ramps and the walkers waiting there). */
export const CROSSING_PAD_M = 2.0;
/** Longest edge piece (m): each piece takes the area or ring of its middle. */
export const PIECE_M = 24;

function f32(buf, at, n) { const o = new Float32Array(n); new Uint8Array(o.buffer).set(buf.subarray(at, at + n * 4)); return o; }
function u32(buf, at, n) { const o = new Uint32Array(n); new Uint8Array(o.buffer).set(buf.subarray(at, at + n * 4)); return o; }

/**
 * What one tile gives the recipes beyond the pass's own reading: the marking triangles (world x, z), the junction
 * paths' points per junction, the doorway boxes of its facade modules and the walk set triangles. Call with the tile's
 * bytes while they are in hand.
 */
export function tileExtras(buf, head, base) {
  const [ox, oy, oz] = head.origin;
  const out = { marks: [], junctions: new Map(), doors: [], sets: {}, kerbway: [] };
  for (const m of head.meshes) {
    const set = Object.keys(WALK_SETS).find((k) => WALK_SETS[k].includes(m.material));
    const kerbway = KERBWAY.includes(m.material);
    if (m.material !== 'marking' && !set && !kerbway) continue;
    const p = f32(buf, base + m.pos, m.vertices * 3);
    const idx = u32(buf, base + m.idx, m.indices);
    if (m.material === 'marking') {
      for (let k = 0; k + 2 < idx.length; k += 3) {
        const t = [];
        for (const v of [idx[k], idx[k + 1], idx[k + 2]]) t.push(p[v * 3] + ox, p[v * 3 + 2] + oz);
        out.marks.push(t);
      }
      continue;
    }
    const xz = new Float64Array(m.vertices * 2);
    const ys = new Float32Array(m.vertices);
    for (let v = 0; v < m.vertices; v++) { xz[v * 2] = p[v * 3] + ox; xz[v * 2 + 1] = p[v * 3 + 2] + oz; ys[v] = p[v * 3 + 1] + oy; }
    if (kerbway) out.kerbway.push({ xz, ys, idx: Uint32Array.from(idx) });
    if (set) (out.sets[set] ??= []).push({ xz, ys, idx: Uint32Array.from(idx) });
  }
  const L = head.lanes;
  if (L && L.list && L.points) {
    const pts = f32(buf, base + L.pts, L.points * 3);
    for (const l of L.list) {
      if (l.kind !== 'path' || !l.junction || l.layer !== 0) continue;
      let list = out.junctions.get(l.junction);
      if (!list) out.junctions.set(l.junction, (list = []));
      for (let i = 0; i < l.count; i++) list.push([pts[(l.start + i) * 3] + ox, pts[(l.start + i) * 3 + 2] + oz]);
    }
  }
  for (const pl of head.placements ?? []) {
    const part = String(pl.module).split('.')[1];
    const depth = DOORS[part];
    if (!depth) continue;
    const f = f32(buf, base + pl.xforms, pl.count * 12);
    for (let i = 0; i < pl.count; i++) {
      const b = i * 12;
      // MultiMesh rows: basis x (along the wall, scaled to the bay), y, z (out of the wall), origin
      const axl = Math.hypot(f[b], f[b + 8]);
      const zx = f[b + 2]; const zz = f[b + 10];
      const zl = Math.hypot(zx, zz) || 1;
      if (axl < 1e-4) continue;
      const ux = f[b] / axl; const uz = f[b + 8] / axl;
      const half = axl * 1.5 * 0.9;
      const nx = zx / zl; const nz = zz / zl;
      const x0 = f[b + 3] + ox; const z0 = f[b + 11] + oz;
      out.doors.push([[x0 - ux * half, z0 - uz * half], [x0 + ux * half, z0 + uz * half], [x0 + ux * half + nx * depth, z0 + uz * half + nz * depth], [x0 - ux * half + nx * depth, z0 - uz * half + nz * depth]]);
    }
  }
  return out;
}

/**
 * The exact triangles of the walk sets, bucketed: `y(set, x, z)` is the walk top under a point (NaN when the point is
 * on no triangle of that set). The class raster is 1 m: near a kerb its stair steps would refuse half the places.
 */
export class SetIndex {
  constructor(cell = 4) { this.cell = cell; this.map = new Map(); }
  add(set, xz, ys, idx) {
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const a = idx[k]; const b = idx[k + 1]; const c = idx[k + 2];
      const t = [xz[a * 2], xz[a * 2 + 1], ys[a], xz[b * 2], xz[b * 2 + 1], ys[b], xz[c * 2], xz[c * 2 + 1], ys[c]];
      const area = (t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1]);
      if (Math.abs(area) < 1e-6) continue;
      const i0 = Math.floor(Math.min(t[0], t[3], t[6]) / this.cell); const i1 = Math.floor(Math.max(t[0], t[3], t[6]) / this.cell);
      const j0 = Math.floor(Math.min(t[1], t[4], t[7]) / this.cell); const j1 = Math.floor(Math.max(t[1], t[4], t[7]) / this.cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const key = `${set}|${i},${j}`;
        let l = this.map.get(key);
        if (!l) this.map.set(key, (l = []));
        l.push(t);
      }
    }
  }
  y(set, x, z) {
    const l = this.map.get(`${set}|${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
    if (!l) return NaN;
    let best = NaN;
    for (const t of l) {
      const d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]);
      const u = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (z - t[7])) / d;
      const v = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (z - t[7])) / d;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const y = u * t[2] + v * t[5] + w * t[8];
      // the lowest top over the point (a deck's footway above a street's is never the one)
      if (Number.isNaN(best) || y < best) best = y;
    }
    return best;
  }
}

/** The convex hull of points (x, z), counter-clockwise. */
export function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; const up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Cuts a polyline into pieces of at most `max` metres (the last point of one is the first of the next). */
export function pieces(pts, max = PIECE_M) {
  const out = [];
  let cur = [pts[0]];
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = cur[cur.length - 1];
    const b = pts[i];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (len + seg > max) {
      const f = (max - len) / seg;
      const m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      cur.push(m);
      out.push(cur);
      cur = [m];
      a = m;
      seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      len = 0;
    }
    cur.push(b);
    len += seg;
  }
  if (cur.length >= 2) out.push(cur);
  return out;
}

/** The library kinds a recipe may name: in the asset library with a model, and a counted pass or the owner's word. */
export function placeable(root, data) {
  const lib = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'asset_library.json'), 'utf8'));
  const library = new Set(lib.kinds.map((k) => k.id).filter((id) => fs.existsSync(path.join(root, 'game', 'assets', 'library', id, `${id}.glb`))));
  const scores = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'reality_scores.json'), 'utf8')).objects;
  const accepted = new Set(data.accepted_by_owner ?? []);
  // the latest counting score decides (critic, judge or owner), its history included: a newer builder self score never
  // passes a kind and never takes a counting pass away either (P2-160: a builder that changes a passed kind scores it
  // again, and the kind keeps its place until the critic rescores it); a critic score that passed the one round rule
  // (7.0, no line under 6, from 2026-11-24) keeps its kind on the street like the prop bar (P2-351)
  const standing = streetStanding(scores);
  for (const [id, s] of standing) if (s.pass) accepted.add(id);
  // a face of a passed board (P2-310: the Red Fort direction board is road_sign's own build with another print,
  // asset library `variantOf`) stands with its board until a counting score of its own fails it; the critic scores it
  // at the task's verification like any kind it touched
  for (const k of lib.kinds) {
    if (!k.variantOf || accepted.has(k.id) || !accepted.has(k.variantOf)) continue;
    const own = standing.get(k.id);
    if (!own || own.pass) accepted.add(k.id);
  }
  return { library, accepted };
}

/** A blueprint's numbers: `file#a.b.c` -> {kind: midpoint of its range} (keys ending _m or _beds are left out). */
export function blueprintPer100(root, ref) {
  const [file, at] = ref.split('#');
  let v = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  for (const k of at.split('.')) v = v?.[k];
  if (!v || typeof v !== 'object') throw new Error(`dressing: ${ref} names nothing`);
  const out = {};
  for (const [k, r] of Object.entries(v)) if (Array.isArray(r) && r.length === 2 && !/_(m|beds)$/.test(k)) out[k] = (r[0] + r[1]) / 2;
  return out;
}

/** The eyes [x, z] of the benchmark board views whose id starts with one of `prefixes` (eye height under 3 m). */
export function viewEyes(root, prefixes) {
  const f = path.join(root, 'harness', 'data', 'benchmark.json');
  if (!prefixes.length || !fs.existsSync(f)) return [];
  const out = [];
  const seen = new Set();
  for (const v of JSON.parse(fs.readFileSync(f, 'utf8')).views ?? []) {
    const eye = v.pose?.eye;
    if (!Array.isArray(eye) || !prefixes.some((p) => String(v.id).startsWith(p)) || !(Number(v.pose.h) < 3)) continue;
    const k = `${eye[0]},${eye[1]}`;
    if (!seen.has(k)) { seen.add(k); out.push([Number(eye[0]), Number(eye[1])]); }
  }
  return out;
}

/** A 16-gon round (x, z). */
const circle = (x, z, r) => Array.from({ length: 16 }, (_, k) => [x + r * Math.cos((k * Math.PI) / 8), z + r * Math.sin((k * Math.PI) / 8)]);

/** Reads the area data files (profiles.ts parseAreaFiles keys). */
function areaFiles(root) {
  const dir = path.join(root, 'harness', 'data', 'areas');
  const files = {};
  for (const f of ['overrides.json', 'areas.geojson', 'rules.json', 'rule_cells.json', 'palette.json', 'zone_map.json']) {
    const p = path.join(dir, f);
    if (fs.existsSync(p)) files[`harness/data/areas/${f}`] = fs.readFileSync(p, 'utf8');
  }
  for (const sub of ['archetypes', 'profiles']) for (const f of fs.readdirSync(path.join(dir, sub))) if (f.endsWith('.json')) files[`harness/data/areas/${sub}/${f}`] = fs.readFileSync(path.join(dir, sub, f), 'utf8');
  return files;
}

/**
 * The recipe pass's input. `grid`, `cls` the pass's class raster; `walkY` the walk tops; `extras` the tileExtras of
 * every tile; `runs` the open ground's runs; `toWorld(lat, lon)` and `kmWorld([x, y])` the folder's projections;
 * `landmarks` the folder's landmarks.json list.
 */
export function dressInput({ root, grid, cls, extras, runs, toWorld, kmWorld, landmarks, lowAt, log = () => {} }) {
  const given = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'dressing.json'), 'utf8'));
  const { library, accepted } = placeable(root, given);
  // a builder's look at a kind under the critic bar (P2-353): DRESS_PREVIEW=kind,kind lays it anyway; the metric names
  // it and golden_report.mjs fails the run, so a preview is never a counted result
  const preview = String(process.env.DRESS_PREVIEW ?? '').split(',').map((k) => k.trim()).filter((k) => k && library.has(k) && !accepted.has(k));
  for (const k of preview) accepted.add(k);
  if (preview.length) log(`dressing: PREVIEW, laid under the critic bar for a builder's look only (never counted): ${preview.join(', ')}`);
  // the data's own faults stop the pass; a kind under the critic bar only leaves the street (withoutUnaccepted)
  const problems = checkDressing(given, library);
  if (problems.length) throw new Error(`dressing.json: ${problems.slice(0, 5).join('; ')}`);
  const { data, dropped } = withoutUnaccepted(given, accepted);
  if (dropped.length) log(`dressing: left out until a counting score passes them: ${dropped.join(', ')}`);
  const ad = parseAreaFiles(areaFiles(root));
  const index = buildIndex(ad, (lon, lat) => { const [x, z] = toWorld(lat, lon); return { x, z }; });
  const inRing = (x, z, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const rings = (data.rings ?? []).map((r) => ({ ...r, ring: r.ring_km.map(kmWorld), per100: { ...blueprintPer100(root, r.per100_from), ...(r.per100_add ?? {}) } }));
  const areaOf = (x, z) => {
    for (const r of rings) if (inRing(x, z, r.ring)) return r.id;
    const a = resolveAt(index, x, z);
    return a.kind === 'none' ? null : a.id;
  };
  const merged = new Map();
  const valuesOf = (id) => {
    if (!id) return null;
    if (merged.has(id)) return merged.get(id);
    let v = null;
    const ring = rings.find((r) => r.id === id);
    if (ring) {
      const c = ring.ring.reduce((s, p) => [s[0] + p[0] / ring.ring.length, s[1] + p[1] / ring.ring.length], [0, 0]);
      const a = resolveAt(index, c[0], c[1]);
      v = a.kind === 'none' ? null : valuesOf(a.id);
    } else if (ad.profiles[id]) v = mergeProfile(ad, id).values;
    else if (ad.archetypes[id]) v = mergeArchetype(ad, id).values;
    merged.set(id, v);
    return v;
  };
  const archetypeOf = (id) => (ad.profiles[id] ? String(ad.profiles[id].archetype) : id);

  // ---------------------------------------------------------------- the walk tops (never a deck's: as the class raster)
  const sets = new SetIndex();
  for (const ex of extras) for (const [set, ms] of Object.entries(ex.sets)) for (const m of ms) {
    const keep = [];
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const a = m.idx[k];
      if (Math.min(m.ys[a], m.ys[m.idx[k + 1]], m.ys[m.idx[k + 2]]) <= lowAt(m.xz[a * 2], m.xz[a * 2 + 1]) + 3.5) keep.push(a, m.idx[k + 1], m.idx[k + 2]);
    }
    sets.add(set, m.xz, m.ys, keep);
  }
  // the kerbs and the carriageway at ground level (P2-321: a bus shelter keeps off them), never a deck's
  for (const ex of extras) for (const m of ex.kerbway ?? []) {
    const keep = [];
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const a = m.idx[k];
      if (Math.min(m.ys[a], m.ys[m.idx[k + 1]], m.ys[m.idx[k + 2]]) <= lowAt(m.xz[a * 2], m.xz[a * 2 + 1]) + 3.5) keep.push(a, m.idx[k + 1], m.idx[k + 2]);
    }
    sets.add('kerbway', m.xz, m.ys, keep);
  }
  const walkY = new Float32Array(grid.w * grid.h).fill(NaN);
  for (const ex of extras) for (const ms of Object.values(ex.sets)) for (const m of ms) {
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const a = m.idx[k]; const b = m.idx[k + 1]; const c = m.idx[k + 2];
      if (Math.min(m.ys[a], m.ys[b], m.ys[c]) > lowAt(m.xz[a * 2], m.xz[a * 2 + 1]) + 3.5) continue;
      scanTriangle(grid, m.xz[a * 2], m.ys[a], m.xz[a * 2 + 1], m.xz[b * 2], m.ys[b], m.xz[b * 2 + 1], m.xz[c * 2], m.ys[c], m.xz[c * 2 + 1], (cell, y) => {
        const w = walkY[cell];
        walkY[cell] = Number.isNaN(w) ? y : Math.max(w, y);
      });
    }
  }
  // ---------------------------------------------------------------- edges
  const raw = [];
  for (const set of Object.keys(WALK_SETS)) {
    const got = [];
    for (const ex of extras) {
      // the meshes of one set in a tile as one triangle set, so the line between a footpath and its kerb is no edge
      const ms = ex.sets[set] ?? [];
      if (!ms.length) continue;
      const nv = ms.reduce((s, m) => s + m.xz.length / 2, 0);
      const ni = ms.reduce((s, m) => s + m.idx.length, 0);
      const xz = new Float64Array(nv * 2);
      const idx = new Uint32Array(ni);
      let bv = 0; let bi = 0;
      for (const m of ms) {
        xz.set(m.xz, bv * 2);
        for (let k = 0; k < m.idx.length; k++) idx[bi + k] = m.idx[k] + bv;
        bv += m.xz.length / 2; bi += m.idx.length;
      }
      got.push(...boundaryRuns(xz, idx, grid, cls));
    }
    for (const r of joinRuns(got)) raw.push({ kind: `${set}:${r.kind}`, pts: simplify(r.pts, 0.05) });
  }
  for (const r of runs) raw.push({ kind: `open:${r.kind}`, pts: r.pts });
  const edges = [];
  for (const r of raw) {
    if (r.pts.length < 2) continue;
    for (const pc of pieces(r.pts)) {
      const m = pc[Math.floor(pc.length / 2)];
      const n = pc[Math.max(0, Math.floor(pc.length / 2) - 1)];
      edges.push({ kind: r.kind, pts: pc, area: areaOf((m[0] + n[0]) / 2, (m[1] + n[1]) / 2) });
    }
  }
  // ---------------------------------------------------------------- cells no dressing takes
  const blocked = new Uint8Array(grid.w * grid.h);
  let nMarks = 0;
  const markCells = new Uint8Array(grid.w * grid.h);
  for (const ex of extras) for (const t of ex.marks) {
    scanTriangle(grid, t[0], 0, t[1], t[2], 0, t[3], t[4], 0, t[5], (c) => { markCells[c] = 1; });
    nMarks++;
  }
  // the crossings' pad: every cell within CROSSING_PAD_M of a marking cell
  const R = Math.ceil(CROSSING_PAD_M);
  for (let j = 0; j < grid.h; j++) for (let i = 0; i < grid.w; i++) {
    if (!markCells[j * grid.w + i]) continue;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const a = i + di; const b = j + dj;
      if (a < 0 || b < 0 || a >= grid.w || b >= grid.h || di * di + dj * dj > CROSSING_PAD_M * CROSSING_PAD_M) continue;
      blocked[b * grid.w + a] = 1;
    }
  }
  let nJunctions = 0;
  const junctionRings = [];
  for (const ex of extras) for (const [, pts] of ex.junctions) {
    const h = hull(pts);
    if (h.length < 3) continue;
    junctionRings.push(h);
    nJunctions++;
    scanPolygon(grid, h, (c) => { if (cls[c] === CL_ROAD) blocked[c] = 2; });
  }
  let nDoors = 0;
  for (const ex of extras) for (const q of ex.doors) { scanPolygon(grid, q, (c) => { blocked[c] = 3; }); nDoors++; }
  // the camera spots of the zones' fixed views (benchmark board views of a zone, harness/data/benchmark.json; the
  // golden street's views of GOLDEN_STREET.md section 7): the judge stands there, never inside a stall
  const views = viewEyes(root, data.keep_views ?? []);
  for (const [x, z] of views) scanPolygon(grid, circle(x, z, data.view_clear_m ?? 2.2), (c) => { blocked[c] = 4; });
  // (P2-371) a memorial a landmark's kit builds in the street (the fountain chowk before Gurdwara Sis Ganj Sahib,
  // gurudwara_fountain.gd: an enclosure 9 by 4.2 m along the median): its ground and half a metre round it take no
  // dressing, so no bed, screen, bollard or urn of the median stands inside the enclosure (code 5, not audited)
  for (const lm of landmarks) {
    const g = lm.kit?.gurudwara;
    if (!g || !Array.isArray(g.fountain) || !Array.isArray(lm.pos)) continue;
    const cx = lm.pos[0] + g.fountain[0];
    const cz = lm.pos[2] + g.fountain[2];
    const b = ((g.alongDeg ?? 90) * Math.PI) / 180;
    const ax = Math.sin(b);
    const az = -Math.cos(b);
    const rect = [[-5, -2.6], [5, -2.6], [5, 2.6], [-5, 2.6]].map(([u, v]) => [cx + ax * u - az * v, cz + az * u + ax * v]);
    scanPolygon(grid, rect, (c) => { blocked[c] = 5; });
    // the gurudwara's forecourt (quiet ground, blueprint pd02 plot S3: no stall, cart or kiosk on it): 7 m out from its
    // front side along its whole length; its own furniture (urns, the name stone, barricades) comes by blueprint points
    const fp = lm.kit.body?.[0] ?? lm.kit.footprint;
    if (Array.isArray(fp) && fp.length >= 3) {
      const fb = ((g.frontDeg ?? 0) * Math.PI) / 180;
      const nx = Math.sin(fb);
      const nz = -Math.cos(fb);
      // the points of the ring furthest out along the front normal: the front line
      const out = fp.map(([x, z]) => x * nx + z * nz);
      const top = Math.max(...out);
      const front = fp.filter((_, k) => out[k] >= top - 6);
      const along = front.map(([x, z]) => x * -nz + z * nx);
      const lo = Math.min(...along) - 1;
      const hi = Math.max(...along) + 1;
      const base = top - 6;
      const court = [[lo, base], [hi, base], [hi, top + 7], [lo, top + 7]].map(([u, v]) => [lm.pos[0] + -nz * u + nx * v, lm.pos[2] + nx * u + nz * v]);
      scanPolygon(grid, court, (c) => { blocked[c] = 5; });
    }
  }
  // ---------------------------------------------------------------- plans
  const lengths = streetLength(edges);
  const plans = [];
  const areas = new Set(edges.map((e) => e.area).filter(Boolean));
  for (const a of areas) {
    const ring = rings.find((r) => r.id === a);
    if (ring) {
      plans.push(planOf(data, a, ring.recipe, ring.length_m, ring.per100));
      continue;
    }
    const v = valuesOf(a);
    if (!v) continue;
    const recipe = data.recipe_of[a] ?? data.recipe_of[archetypeOf(a)] ?? data.recipe_of['*'];
    plans.push(planOf(data, a, recipe, lengths[a] ?? 0, targetsOf(data, v)));
  }
  // ---------------------------------------------------------------- places of worship
  const worship = [];
  for (const lm of landmarks) {
    if (!lm.worship || !Array.isArray(lm.pos)) continue;
    const fp = lm.kit?.footprint;
    const r = Array.isArray(fp) && fp.length ? Math.max(...fp.map((p) => Math.hypot(p[0], p[1]))) + 5 : 30;
    worship.push([lm.pos[0], lm.pos[2], r]);
  }
  log(`dressing: ${edges.length} edge pieces (${Object.entries(edges.reduce((m, e) => { m[e.kind] = (m[e.kind] ?? 0) + 1; return m; }, {})).map(([k, n]) => `${k} ${n}`).join(', ')}), ${plans.length} plans, ${nMarks} marking triangles, ${nJunctions} junctions, ${nDoors} doorways, ${views.length} view spots kept clear, ${worship.length} places of worship, ${accepted.size} accepted kinds`);
  // the things at blueprint points (P2-160): world places from the game km of the blueprint
  const points = (data.points ?? []).map((p) => ({ ...p, at: kmWorld(p.at_km) }));
  // the planted beds per ring: how many from the ring's length and the blueprint's beds per 100 m
  const beds = [];
  for (const [ringId, spec] of Object.entries(data.beds ?? {})) {
    const ring = rings.find((r) => r.id === ringId);
    if (!ring) throw new Error(`dressing.json: beds of ${ringId}, which is no ring`);
    let per100 = spec.per100;
    if (spec.per100_from) {
      const [file, at] = String(spec.per100_from).split('#');
      let v = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      for (const k of at.split('.')) v = v?.[k];
      if (!Array.isArray(v)) throw new Error(`dressing: ${spec.per100_from} names no range`);
      per100 = (v[0] + v[1]) / 2;
    }
    beds.push({ ring: ringId, spec: { ...spec, per100 }, count: Math.round((per100 * ring.length_m) / 100) });
  }
  // the designed medians (P2-310): per ring, laid by dressing_fixed.ts layMedian
  const medians = [];
  for (const [ringId, spec] of Object.entries(data.medians ?? {})) {
    if (!rings.some((r) => r.id === ringId)) throw new Error(`dressing.json: median of ${ringId}, which is no ring`);
    medians.push({ ring: ringId, spec });
  }
  log(`dressing: ${points.length} blueprint points, ${beds.map((b) => `${b.count} beds in ${b.ring}`).join(', ') || 'no beds'}, ${medians.length} designed medians`);
  return { data, edges, plans, walkY, blocked, worship, valuesOf, areaOf, junctionRings, rings, points, beds, medians, views, preview, onSet: (set, x, z) => sets.y(set, x, z), onKerbway: (x, z) => Number.isFinite(sets.y('kerbway', x, z)) };
}

/** Is a world point inside a zebra crossing, a junction surface or a lane? The test of criterion 2 (dress.test.mjs). */
export function cellCode(grid, blocked, x, z) {
  const c = cellOf(grid, x, z);
  return c < 0 ? 0 : blocked[c];
}
