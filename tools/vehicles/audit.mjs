#!/usr/bin/env node
// The car body surface audit (P2-331, harness/design/VEHICLE_PLATFORM.md section 8: the numbers of `car_surface_audit`).
// Geometry only, headless: Godot builds the body's loft levels (game/vehicles/tools/loft_dump.gd, which also times the
// build and runs the coplanar check of game/world/props/prop_finish.gd `faults`), this script measures them:
//   outline overlap (intersection over union, 2 mm pixels) of the player level against the profile's own outlines in
//     side, front and top view, and of each lower level against the player level; for a traced body (its file has
//     `trace.outline`, P2-339) also against the traced outlines (side and front from the photos, top the plan outline);
//   the largest angle between neighbouring faces on smooth skin (feature strips left out) per level;
//   slivers (an edge under 4 mm, a triangle thinner than 1 to 30) per level; triangles per level; coplanar faults.
//   node tools/vehicles/audit.mjs <body> [--json]     e.g. test_saloon; writes harness/reports/vehicles/audit_<body>.json
//   node tools/vehicles/audit.mjs <body> --panels     the panel cutter's parts (P2-332, audit_panels.mjs): gaps, rolled
//                                                     borders, flanges, CUSTOM0, the arch lip, the swing; writes
//                                                     harness/reports/vehicles/panels_<body>.json
// It runs one short headless Godot (a few seconds); take the heavy lock around it when the machine is busy:
//   node harness/bin/heavylock.mjs -- node tools/vehicles/audit.mjs test_saloon
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIEWS, viewBox, project, silhouette, polygonMask, overlap, faceAngles, slivers } from './audit_metrics.mjs';
import { auditPanels, dumpPanels, printPanels } from './audit_panels.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// the targets of the test body (P2-331 acceptance); the section 8 table's body numbers are lower (0.93, 0.92, 0.90)
export const TARGETS = {
  overlap: { side: 0.97, front: 0.96, top: 0.95 },
  levelOverlap: { traffic: 0.98, l1: 0.96, l2: 0.93 },
  faceDeg: { player: 12 },
  // section 8's traffic number, printed as a warning: the P2-331 acceptance holds the player level only
  warnFaceDeg: { traffic: 18 },
  tris: { player: [14000, 18000], traffic: [4000, 5000], l1: [1400, 2000], l2: [400, 600] },
  buildMs: 150,
};
// section 8's outline numbers for a real body (test_saloon, the loft's own fixture, keeps the stricter P2-331 ones)
export const BODY_OVERLAP = { side: 0.93, front: 0.92, top: 0.90 };

/** The reference polygons of a view from the dump's profile outlines ([[u, v], ...] in the view's axes). Front: the
 * profile's own surface seen from the front (quads between neighbouring dense sections, both halves) and the two end
 * faces (each end section closed along the centre line and the bottom), never the closed middle sections: the
 * underside is open, so the ground shows under the bumper. */
export function referencePolys(ref, view) {
  if (view === 'side') return [ref.side];
  if (view === 'top') return [[...ref.top.map(([z, w]) => [z, w]), ...ref.top.slice().reverse().map(([z, w]) => [z, -w])]];
  const out = [];
  const F = ref.front;
  for (const sec of [F[0], F[F.length - 1]]) {
    const half = [...sec, [0, sec[0][1]]];
    out.push(half, half.map(([x, y]) => [-x, y]));
  }
  for (let j = 0; j + 1 < F.length; j++) {
    const a = F[j], b = F[j + 1];
    for (let k = 0; k + 1 < a.length; k++) {
      const q = [a[k], a[k + 1], b[k + 1], b[k]];
      out.push(q, q.map(([x, y]) => [-x, y]));
    }
  }
  return out;
}

/** The traced outline polygons of a view (body file `trace.outline`: side [z, y], front [x, y], top [z, half width]). */
export function tracePolys(outline, view) {
  if (view === 'top') return [[...outline.top, ...outline.top.slice().reverse().map(([z, w]) => [z, -w])]];
  return [outline[view]];
}

/** The audit report of a dump (the JSON loft_dump.gd writes). opts: {overlap: targets per view, trace: the body file's
 * trace.outline or null}. */
export function audit(dump, opts = {}) {
  const targets = opts.overlap || TARGETS.overlap;
  const L = dump.levels;
  const player = L[0];
  const res = {};
  const outline = {};
  for (const view of Object.keys(VIEWS)) {
    const polys = referencePolys(dump.reference, view);
    const box = viewBox([...polys, project(player, view)]);
    const ref = polygonMask(polys, box);
    const masks = L.map((l) => silhouette(l, view, box));
    outline[view] = { profile: +overlap(masks[0], ref).toFixed(4), levels: Object.fromEntries(L.slice(1).map((l, i) => [l.name, +overlap(masks[i + 1], masks[0]).toFixed(4)])) };
    if (opts.trace) {
      const tp = tracePolys(opts.trace, view);
      const tbox = viewBox([...tp, project(player, view)]);
      outline[view].trace = +overlap(silhouette(player, view, tbox), polygonMask(tp, tbox)).toFixed(4);
    }
  }
  res.outline = outline;
  res.levels = L.map((l) => {
    const fa = faceAngles(l);
    return { name: l.name, tris: l.tris, stations: l.stations, points: l.points, buildMs: +l.ms.toFixed(2), faceDeg: fa.maxDeg, faceWorst: fa.worst, openEdges: fa.openEdges, nonManifold: fa.nonManifold,
      slivers: slivers(l), faults: l.faults, faultSample: l.faultSample,
      overlapVsPlayer: l.name === 'player' ? 1 : Math.min(...Object.values(outline).map((o) => o.levels[l.name])) };
  });
  res.buildMs = +dump.buildMs.toFixed(2);
  res.cachedCallMs = dump.cachedCallMs;
  res.cachedSame = dump.cachedSame;
  const fails = [];
  const warns = [];
  for (const [v, t] of Object.entries(targets)) {
    if (!(outline[v].profile >= t)) fails.push(`${v} outline overlap ${outline[v].profile} (${t} or more)`);
    if (opts.trace && !(outline[v].trace >= t)) fails.push(`${v} outline overlap against the trace ${outline[v].trace} (${t} or more)`);
  }
  for (const l of res.levels) {
    const tr = TARGETS.tris[l.name];
    if (tr && !(l.tris >= tr[0] && l.tris <= tr[1])) fails.push(`${l.name} ${l.tris} triangles (${tr[0]} to ${tr[1]})`);
    const fd = TARGETS.faceDeg[l.name];
    if (fd && !(l.faceDeg <= fd)) fails.push(`${l.name} face angle ${l.faceDeg} degrees on smooth skin (${fd} or less)`);
    const wf = TARGETS.warnFaceDeg[l.name];
    if (wf && !(l.faceDeg <= wf)) warns.push(`${l.name} face angle ${l.faceDeg} degrees on smooth skin (section 8 asks ${wf} or less in traffic)`);
    if (l.slivers.short || l.slivers.thin) fails.push(`${l.name} slivers: ${l.slivers.short} short edges, ${l.slivers.thin} thin triangles`);
    if (l.faults) fails.push(`${l.name} ${l.faults} coplanar faults`);
    const lo = TARGETS.levelOverlap[l.name];
    if (lo && !(l.overlapVsPlayer >= lo)) fails.push(`${l.name} overlap against the player level ${l.overlapVsPlayer} (${lo} or more)`);
  }
  if (!(res.buildMs < TARGETS.buildMs)) fails.push(`all levels build in ${res.buildMs} ms (under ${TARGETS.buildMs})`);
  if (!res.cachedSame) fails.push('the second load is not the cached build');
  res.targets = targets;
  res.ok = fails.length === 0;
  res.fails = fails;
  res.warnings = warns;
  return res;
}

function godotBin() {
  return spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
}

export function dump(body) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'loft-audit-')), `${body}.json`);
  const r = spawnSync(godotBin(), ['--headless', '--path', path.join(ROOT, 'game'), '-s', 'res://vehicles/tools/loft_dump.gd', '--', body, out], { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  const errs = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /^\s*(ERROR|SCRIPT ERROR)/.test(l));
  if (r.status !== 0 || !fs.existsSync(out)) throw new Error(`loft_dump failed (${r.status}): ${errs.slice(0, 5).join(' | ') || r.stdout.slice(-400)}`);
  if (errs.length) throw new Error(`loft_dump printed engine errors: ${errs.slice(0, 5).join(' | ')}`);
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}

function print(body, res) {
  const o = res.outline;
  console.log(`audit ${body}: ${res.ok ? 'PASS' : 'FAIL'}`);
  console.log(`  outline vs profile: side ${o.side.profile}, front ${o.front.profile}, top ${o.top.profile}  (targets ${Object.entries(res.targets).map(([v, t]) => `${v} ${t}`).join(', ')})`);
  if (o.side.trace != null) console.log(`  outline vs trace:   side ${o.side.trace}, front ${o.front.trace}, top ${o.top.trace}  (the traced photo outlines, arches filled; top: the plan outline)`);
  console.log(`  build ${res.buildMs} ms for all levels (cached call ${res.cachedCallMs} ms, same object: ${res.cachedSame})`);
  for (const l of res.levels) {
    console.log(`  ${l.name.padEnd(8)} ${String(l.tris).padStart(6)} tris  ${l.stations} stations x ${l.points} points  face ${l.faceDeg} deg  slivers ${l.slivers.short + l.slivers.thin} (min edge ${l.slivers.minEdgeMm} mm, thinnest 1:${l.slivers.thinnest})  coplanar ${l.faults}  open ${l.openEdges}  vs player ${l.overlapVsPlayer}  ${l.buildMs} ms`);
  }
  for (const f of res.fails) console.log(`  FAIL ${f}`);
  for (const w of res.warnings) console.log(`  WARN ${w}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const body = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!body) { console.log('usage: node tools/vehicles/audit.mjs <body> [--panels] [--json]'); process.exit(2); }
  // --panels on an imported body (P2-455): its parts are a body pack's (tools/vehicles/body/intake.mjs), not the panel
  // cutter's, so the pack audit runs (loose edges, flanges, level 1 gaps; body/audit.mjs); Panels.build on such a
  // body stopped on 'rects' of a Dictionary
  const bfi = path.join(ROOT, 'game/data/vehicles/platform/bodies', `${body}.json`);
  const imported = fs.existsSync(bfi) ? JSON.parse(fs.readFileSync(bfi, 'utf8')).pack_source : null;
  if (process.argv.includes('--panels') && imported && imported.kind === 'import') {
    const pack = path.basename(imported.file || `${body}.glb`, '.glb');
    console.log(`audit ${body}: an imported body (pack ${pack}): the pack audit, node tools/vehicles/body/audit.mjs ${pack}`);
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/vehicles/body/audit.mjs'), pack, ...process.argv.slice(2).filter((a) => a === '--json')], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (process.argv.includes('--panels')) {
    const pr = auditPanels(dumpPanels(ROOT, godotBin(), body));
    const pdir = path.join(ROOT, 'harness/reports/vehicles');
    fs.mkdirSync(pdir, { recursive: true });
    fs.writeFileSync(path.join(pdir, `panels_${body}.json`), JSON.stringify({ body, at: new Date().toISOString(), ...pr }, null, 1));
    if (process.argv.includes('--json')) console.log(JSON.stringify(pr, null, 1)); else printPanels(body, pr);
    process.exit(pr.ok ? 0 : 1);
  }
  const bf = path.join(ROOT, 'game/data/vehicles/platform/bodies', `${body}.json`);
  const bodyFile = fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : {};
  const trace = (bodyFile.trace && bodyFile.trace.outline) || null;
  const res = audit(dump(body), { overlap: body === 'test_saloon' ? TARGETS.overlap : BODY_OVERLAP, trace });
  const dir = path.join(ROOT, 'harness/reports/vehicles');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `audit_${body}.json`), JSON.stringify({ body, at: new Date().toISOString(), ...res }, null, 1));
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 1)); else print(body, res);
  process.exit(res.ok ? 0 : 1);
}
