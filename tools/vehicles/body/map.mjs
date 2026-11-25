// The parts map of an imported body (P2-335, harness/design/VEHICLE_PLATFORM.md section 6 "Source B"):
// tools/vehicles/bodies/<id>.parts.json. A map may `extends` another (its keys win, `rules` and `mounts` replace).
//   {id, extends?, source: {file, length_m, rot?, licence?, credit?}, body: <body file id the needs go to>,
//    drop: [regex], erase: [{at, size, parts?}], classes: {regex: class}, wheels: {nodes, axles?},
//    rules: [{part, nodes?, materials?, classes?, side?, region?, split?, keep?}], parts: {<id>: {mount, damage, budget,
//    glass, lens, role}}, mounts: {<name>: [x, y, z] | {pos, dir}}, budget: {l0, l1, l2, l3, far}, view: [...]}
// A rule picks the triangles of its part: `nodes` and `materials` are regexes over the raw node and material names,
// `classes` a list of build classes, `side` "l" (x < 0) or "r" (x > 0), `region` a convex region {box: [[x0,y0,z0],
// [x1,y1,z1]], planes: [[nx, ny, nz, d]] (inside where n.p <= d)} in metres of the fitted file (front -Z, centred, on
// the ground). First match wins. With `split` true the triangles on the region's border are cut there, a gap of
// `gap_m` (4 mm) left open between the two sides; else a triangle goes by its centre. Frame of the map: the fitted file,
// before the move to pack space.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
export const BODIES_DIR = path.join(ROOT, 'tools/vehicles/bodies');

/** The main checkout (the raw files are gitignored and live there; a worktree finds them through git's common dir). */
export function mainRoot() {
  const r = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' });
  const common = (r.stdout || '').trim();
  return common ? path.resolve(ROOT, common, '..') : ROOT;
}

/** Where a raw file of the map lives: this checkout's assets_inbox/vehicles_raw, else the main checkout's. */
export function rawPath(file) {
  if (path.isAbsolute(file)) return file;
  for (const base of [ROOT, mainRoot()]) {
    const p = path.join(base, 'assets_inbox/vehicles_raw', file);
    if (fs.existsSync(p)) return p;
  }
  return path.join(ROOT, 'assets_inbox/vehicles_raw', file);
}

export function mapPath(id) {
  return path.join(BODIES_DIR, `${id}.parts.json`);
}

/** The parts map of a body id, its `extends` chain merged. Throws with a named reason. */
export function loadMap(id, seen = new Set()) {
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`map_bad_id:${id}`);
  if (seen.has(id)) throw new Error(`map_extends_loop:${id}`);
  seen.add(id);
  const file = mapPath(id);
  if (!fs.existsSync(file)) throw new Error(`map_not_found:${file}`);
  const own = JSON.parse(fs.readFileSync(file, 'utf8'));
  const base = own.extends ? loadMap(own.extends, seen) : {};
  const out = { ...base, ...own, id };
  for (const k of ['parts', 'classes', 'budget']) if (base[k] || own[k]) out[k] = { ...(base[k] || {}), ...(own[k] || {}) };
  delete out.extends;
  return validate(out);
}

const PLANE = (p) => Array.isArray(p) && p.length === 4 && p.every((x) => typeof x === 'number');
const VEC = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number');

/** Checks a merged map; answers it with the defaults filled. */
export function validate(m) {
  const errs = [];
  if (!m.source || typeof m.source.file !== 'string') errs.push('map_source:file');
  if (!m.source || !(m.source.length_m > 0)) errs.push('map_source:length_m');
  if (!Array.isArray(m.rules) || !m.rules.length) errs.push('map_rules:none');
  for (const [i, r] of (m.rules || []).entries()) {
    if (typeof r.part !== 'string' || !/^[a-z0-9_]+$/.test(r.part)) errs.push(`map_rule:${i}:part`);
    for (const k of ['nodes', 'materials']) if (r[k] !== undefined) try { new RegExp(r[k], 'i'); } catch { errs.push(`map_rule:${i}:${k}`); }
    if (r.side !== undefined && !['l', 'r'].includes(r.side)) errs.push(`map_rule:${i}:side`);
    if (r.region) {
      if (r.region.box && !(r.region.box.length === 2 && r.region.box.every(VEC))) errs.push(`map_rule:${i}:box`);
      if (r.region.planes && !r.region.planes.every(PLANE)) errs.push(`map_rule:${i}:planes`);
    }
  }
  if (errs.length) throw new Error(errs.join(', '));
  return { gap_m: 0.004, flange_m: 0.006, drop: [], erase: [], classes: {}, parts: {}, mounts: {}, ...m };
}

/** The planes of a region (inside where n.p <= d): a box's six and the extra ones. */
export function planesOf(region) {
  const out = [];
  if (region.box) {
    const [lo, hi] = region.box;
    for (let a = 0; a < 3; a++) {
      const n = [0, 0, 0];
      n[a] = 1;
      out.push([...n, hi[a]]);
      const m = [0, 0, 0];
      m[a] = -1;
      out.push([...m, -lo[a]]);
    }
  }
  for (const p of region.planes || []) {
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    out.push([p[0] / l, p[1] / l, p[2] / l, p[3] / l]);
  }
  return out;
}
