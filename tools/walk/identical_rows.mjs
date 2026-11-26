#!/usr/bin/env node
// Identical rows check (P2-432; look-judge PD-01 2026-11-25 v28: "two identical red and three identical yellow Delhi
// Police barricades in one row"): props of the named kinds that stand in a line, each within `link` metres of the next
// (gap between footprints, measured centre to centre less the two reaches), are a row; a run of 3 or more neighbours of
// one kind in a row is a run of identical props (one library mesh per kind). Formal lines (dress d[6] = 1, the police
// closures) are checked too: the walk shots' clone check leaves them out by design, this check does not.
// usage: node tools/walk/identical_rows.mjs [--views <prefix>] [--kinds a,b] [--link m] [--range m] [--json]
//   --views   benchmark view id prefix, the _day views of it are read (default pd01_: the ten fixed views of PD-01)
//   --kinds   prop kinds (default plot_barricade,barricade_water_red)
//   --link    the most metres between two neighbours' centres less their footprint reaches (default 1.5)
//   --range   metres from the eye a row member counts in view (default 150)
// Prints one line per view (rows in view, the longest identical run, flags) and exits 1 when any view has a run of 3.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld, loadPlacements, tileIndex } from './io.mjs';
import { project } from './walk.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Vertical field of view of the fixed views' camera (DebugCamera, degrees) and the frame's aspect. */
const FOV = 70;
const ASPECT = 16 / 9;

/**
 * The rows of one group of props: neighbours chained along a line. items [{id, kind, x, z, reach}]; link: metres of gap.
 * Returns [{ids, kinds (in order along the row), run (the longest run of one kind), runKind}].
 */
export function rowsOf(items, link = 1.5) {
  const n = items.length;
  const adj = items.map(() => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = items[i];
    const b = items[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) - (a.reach ?? 0) - (b.reach ?? 0) <= link) { adj[i].push(j); adj[j].push(i); }
  }
  const seen = new Array(n).fill(false);
  const rows = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const comp = [];
    const stack = [s];
    seen[s] = true;
    while (stack.length) {
      const i = stack.pop();
      comp.push(i);
      for (const j of adj[i]) if (!seen[j]) { seen[j] = true; stack.push(j); }
    }
    if (comp.length < 2) continue;
    // order along the group's main direction (the farthest pair)
    let best = [comp[0], comp[0]];
    let bd = -1;
    for (const i of comp) for (const j of comp) {
      const d = Math.hypot(items[i].x - items[j].x, items[i].z - items[j].z);
      if (d > bd) { bd = d; best = [i, j]; }
    }
    const [p, q] = best;
    const ux = (items[q].x - items[p].x) / (bd || 1);
    const uz = (items[q].z - items[p].z) / (bd || 1);
    comp.sort((i, j) => (items[i].x - items[p].x) * ux + (items[i].z - items[p].z) * uz - ((items[j].x - items[p].x) * ux + (items[j].z - items[p].z) * uz));
    const kinds = comp.map((i) => items[i].kind);
    let run = 1;
    let cur = 1;
    let runKind = kinds[0];
    for (let k = 1; k < kinds.length; k++) {
      cur = kinds[k] === kinds[k - 1] ? cur + 1 : 1;
      if (cur > run) { run = cur; runKind = kinds[k]; }
    }
    rows.push({ ids: comp.map((i) => items[i].id), kinds, run, runKind });
  }
  return rows;
}

/** The check of one view: rows of the kinds near its eye with a member on screen. */
export function viewCheck(items, pose, { link = 1.5, range = 150 } = {}) {
  const near = items.filter((it) => Math.hypot(it.x - pose.cam[0], it.z - pose.cam[2]) <= range + 20);
  const onScreen = new Set(near.filter((it) => {
    if (Math.hypot(it.x - pose.cam[0], it.z - pose.cam[2]) > range) return false;
    const pr = project(pose.cam, pose.target, [it.x, it.y + 0.5, it.z], FOV, ASPECT);
    return pr && pr.u >= 0 && pr.u <= 1 && pr.v >= 0 && pr.v <= 1;
  }).map((it) => it.id));
  const rows = rowsOf(near, link).filter((r) => r.ids.some((id) => onScreen.has(id)));
  const worst = rows.reduce((m, r) => Math.max(m, r.run), rows.length ? 1 : 0);
  return { inView: onScreen.size, rows: rows.length, longest: worst, flags: rows.filter((r) => r.run >= 3).map((r) => `${r.run} ${r.runKind} in a row of ${r.kinds.length}`) };
}

function main() {
  const a = process.argv.slice(2);
  const opt = (k, d) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : d; };
  const prefix = opt('views', 'pd01_');
  const kinds = new Set(opt('kinds', 'plot_barricade,barricade_water_red').split(','));
  const link = Number(opt('link', 1.5));
  const range = Number(opt('range', 150));
  const game = path.join(ROOT, 'game');
  const idx = tileIndex(game);
  const views = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'benchmark.json'), 'utf8')).views
    .filter((v) => String(v.id).startsWith(prefix) && String(v.id).endsWith('_day') && v.pose?.eye);
  if (!views.length) { console.error(`identical_rows: no _day views with the prefix ${prefix}`); process.exit(2); }
  const xs = views.map((v) => v.pose.eye[0]);
  const zs = views.map((v) => v.pose.eye[1]);
  const rect = { x0: Math.min(...xs) - range, z0: Math.min(...zs) - range, x1: Math.max(...xs) + range, z1: Math.max(...zs) + range };
  const world = loadWorld(game, rect, 50);
  const reachOf = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'dressing.json'), 'utf8')).kinds;
  const items = loadPlacements(game, rect, { origins: world.origins, size: world.size ?? idx?.size ?? 250, margin: 0, formal: true })
    .filter((it) => kinds.has(it.kind))
    .map((it) => ({ ...it, reach: reachOf[it.kind] ? Math.max(...reachOf[it.kind].half) : 0.5 }));
  const out = [];
  for (const v of views) {
    // the ground at the eye: the nearest placed prop's foot (the tiles' origins differ in height)
    const near = items.reduce((b, it) => (!b || Math.hypot(it.x - v.pose.eye[0], it.z - v.pose.eye[1]) < Math.hypot(b.x - v.pose.eye[0], b.z - v.pose.eye[1]) ? it : b), null);
    const y = near ? near.y : 0;
    const eyeY = y + (v.pose.h ?? 1.7);
    const t = v.pose.target;
    const pose = { cam: [v.pose.eye[0], eyeY, v.pose.eye[1]], target: [t[0], eyeY + (t[2] ?? 0), t[1]] };
    if ((v.pose.h ?? 1.7) > 50) { pose.target = [v.pose.eye[0], y, v.pose.eye[1]]; pose.cam = [v.pose.eye[0], y + v.pose.h, v.pose.eye[1] + v.pose.h * 0.06]; }
    out.push({ view: v.id, ...viewCheck(items, pose, { link, range: (v.pose.h ?? 1.7) > 50 ? 400 : range }) });
  }
  const bad = out.filter((r) => r.flags.length);
  if (a.includes('--json')) console.log(JSON.stringify({ kinds: [...kinds], link, range, views: out, ok: !bad.length }, null, 1));
  else {
    for (const r of out) console.log(`IDENTICAL ROWS ${r.view}: ${r.inView} in view, ${r.rows} rows, longest run of one kind ${r.longest}${r.flags.length ? `; FLAG ${r.flags.join('; ')}` : ''}`);
    console.log(`IDENTICAL ROWS ${bad.length ? `FAIL: ${bad.length} of ${out.length} views have a row of 3 or more identical` : `ok: 0 rows of 3 or more identical in ${out.length} views`} (${[...kinds].join(', ')}, ${items.length} placed near)`);
  }
  process.exit(bad.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
