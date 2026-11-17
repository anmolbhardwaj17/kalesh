#!/usr/bin/env node
// Writes harness/data/fixtures/grey_drives/spot.json: short stretches of timed drives over the sites a road map repair
// touched (P2-239, owner rule 2026-11-17: no long drives while fixing, the long ones run once at the end). Each stretch
// is cut from a drive of trips_car.json (written by gen_grey_drives.mjs on the same frame bake): from LEAD_M before
// the first route point within REACH_M of the site to TAIL_M after the last, with the drive's own speeds (runs moved
// to the stretch's start) and its lanes. Scenario grey_drives_spot drives them with harness/verify/scripts/grey_timed_drives.js.
// Run after gen_grey_drives.mjs:   node tools/fixtures/gen_grey_drives_spot.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_drives');
const LEAD_M = 500;
const TAIL_M = 400;
const REACH_M = 250;
/** The sites (world metres x, z) and the drives that pass them. */
const SITES = [
  { id: 'mehmaanpur', name: 'the Mehmaanpur flyover, ramps and slips (repair T39)', x: -4810, z: 4086, drives: ['trip01_car', 'trip02_car'] },
  { id: 'nh48foot', name: 'the far foot of the NH-48 flyover at Cyber City (repair T40)', x: -6181, z: 6547, drives: ['trip01_car', 'trip02_car'] },
];

const src = JSON.parse(fs.readFileSync(path.join(DIR, 'trips_car.json'), 'utf8'));
const along = (pts) => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2])); return s; };
const drives = [];
for (const site of SITES) for (const id of site.drives) {
  const d = src.drives.find((q) => q.id === id);
  if (!d || !d.points) { drives.push({ id: `${id}@${site.id}`, vehicle: 'car', notFound: `${id} is not in trips_car.json` }); continue; }
  const s = along(d.points);
  const near = d.points.map((p, i) => [i, Math.hypot(p[0] - site.x, p[2] - site.z)]).filter((q) => q[1] <= REACH_M).map((q) => q[0]);
  if (!near.length) { drives.push({ id: `${id}@${site.id}`, vehicle: d.vehicle, notFound: `${id} does not pass ${site.name}` }); continue; }
  const s0 = Math.max(0, s[near[0]] - LEAD_M), s1 = Math.min(s[s.length - 1], s[near[near.length - 1]] + TAIL_M);
  const i0 = Math.max(0, s.findIndex((v) => v >= s0) - 1), i1 = s.findIndex((v) => v >= s1);
  const pts = d.points.slice(i0, (i1 < 0 ? d.points.length : i1 + 1));
  const a = pts[0], b = pts[1];
  const runs = d.runs.filter((r, k) => k + 1 >= d.runs.length || d.runs[k + 1][0] > s[i0]).map((r) => [Math.max(0, Math.round((r[0] - s[i0]) * 10) / 10), r[1]]);
  drives.push({ id: `${id}@${site.id}`, label: `${d.label}: the stretch over ${site.name}`, vehicle: d.vehicle, mode: d.mode, excerptOf: id, fromM: Math.round(s[i0]), site: site.id,
    start: { at: a, heading: Math.round(Math.atan2(b[0] - a[0], -(b[2] - a[2])) * 10000) / 10000, lane: null }, layers: d.layers, lanes: d.lanes,
    lengthM: Math.round(s[i0 + pts.length - 1] - s[i0]), runs, points: pts });
}
const out = { _doc: 'Spot stretches of the timed drives (P2-239): tools/fixtures/gen_grey_drives_spot.mjs cuts them from trips_car.json at the sites a road map repair touched. Scenario grey_drives_spot; report node harness/bin/greydrives.mjs.', bakeHash: src.bakeHash, group: 'spot', timeScale: src.timeScale, speedsKmh: src.speedsKmh, drives };
fs.writeFileSync(path.join(DIR, 'spot.json'), JSON.stringify(out) + '\n');
console.log(`harness/data/fixtures/grey_drives/spot.json: bake ${src.bakeHash}; ${drives.map((q) => `${q.id} ${q.lengthM ?? '-'} m`).join(', ')}`);
