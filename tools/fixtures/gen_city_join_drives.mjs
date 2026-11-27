#!/usr/bin/env node
// Writes harness/data/fixtures/city_join_drives.json (P2-468): one short drive per bridge link of the composite city
// (game/world/tiles_city/index.json bridges, the lane joins across the pilot outline), LEAD_M of lanes before the
// bridge's `from` piece ends and TAIL_M after its `to` piece starts, in the lanes' own sense, so the 19 pilot to frame
// and the 25 frame to pilot links are each crossed in their direction (both ways across the outline). The vehicle the
// lanes allow (car, else auto, else scooter) drives them with real inputs (scenario city_join_drive, harness/verify/scripts/grey_timed_drives.js on the city). A link open
// to no vehicle is listed with the reason.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allows } from './lanegraph.mjs';
import { readComposite } from './citygraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LEAD_M = 70;
const TAIL_M = 70;
const KMH = 35;

const { index, pieces } = readComposite(path.join(ROOT, 'game', 'world'));
let MODE = 'car';
const carOk = (p) => p && allows(p, MODE);
const VEHICLE = { car: 'car', auto: 'auto', two_wheeler: 'scooter' };
/** Pieces back from `id` (not counting it) until `m` metres are covered, nearest first in driving order. */
function back(id, m) {
  const out = [];
  let cur = pieces.get(id);
  let got = 0;
  while (got < m) {
    const prev = (cur.back || []).map((b) => pieces.get(b)).find((p) => carOk(p) && !out.includes(p.id));
    if (!prev) break;
    out.unshift(prev.id);
    got += prev.len;
    cur = prev;
  }
  return out;
}
/** Whether piece `p` is entered at its far end from the point `at` (a both-ways piece driven against its points). */
const entersAtEnd = (p, at) => {
  const a = p.pts[0], b = p.pts[p.pts.length - 1];
  return Math.hypot(b[0] - at[0], b[2] - at[2]) + 0.5 < Math.hypot(a[0] - at[0], a[2] - at[2]);
};
/** Pieces ahead of `id` until `m` metres are covered. (P2-567) A both-ways piece (one shared lane) entered at its far
 * end is driven against its points and goes on from the pieces at its near end (`back` in the tile). */
function ahead(id, m) {
  const out = [];
  let cur = pieces.get(id);
  let rev = false;
  let got = 0;
  while (got < m) {
    const at = rev ? cur.pts[0] : cur.pts[cur.pts.length - 1];
    const nx = ((rev ? cur.back : cur.next) || []).map((b) => pieces.get(b)).filter((p) => carOk(p) && !out.includes(p.id) && p.id !== id);
    const lane = nx.find((p) => p.kind === 'lane') || nx[0];
    if (!lane) break;
    out.push(lane.id);
    got += lane.len;
    rev = entersAtEnd(lane, at);
    cur = lane;
  }
  return out;
}
const drives = [];
for (const b of index.bridges) {
  const from = pieces.get(b.from), to = pieces.get(b.to);
  const id = `${b.way}:${b.from}>${b.to}`;
  MODE = ['car', 'auto', 'two_wheeler'].find((m) => allows(from, m) && allows(to, m)) || '';
  if (!MODE) { drives.push({ id, notFound: `a piece of the bridge is open to no vehicle (${from.modes.join(' ')} / ${to.modes.join(' ')})` }); continue; }
  const ids = [...back(b.from, Math.max(0, LEAD_M - from.len)), b.from, b.to, ...ahead(b.to, Math.max(0, TAIL_M - to.len))];
  const points = [];
  for (const pid of ids) {
    const prev = points[points.length - 1];
    const pts = pieces.get(pid).pts;
    for (const q of prev && entersAtEnd(pieces.get(pid), prev) ? [...pts].reverse() : pts) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[2] - last[2]) > 0.3) points.push(q.map((v) => Math.round(v * 100) / 100));
    }
  }
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
  const p0 = points[0], p1 = points[Math.min(3, points.length - 1)];
  drives.push({
    id, label: `the ${b.way === 'pilot>frame' ? 'pilot to frame' : 'frame to pilot'} join at ${b.tile} (${b.x}, ${b.z})`, vehicle: VEHICLE[MODE], mode: MODE, bridge: b,
    start: { at: p0, heading: Math.atan2(p1[0] - p0[0], -(p1[2] - p0[2])), lane: ids[0] }, lanes: ids, lengthM: Math.round(len), runs: [[0, KMH]], points,
  });
}
const out = {
  _doc: 'The bridge drives of the composite city (P2-468, tools/fixtures/gen_city_join_drives.mjs): one per lane link across the pilot outline, driven in the lanes\' sense. Scenario city_join_drive.',
  world: 'city', compositeHash: index.compositeHash, group: 'city_join', timeScale: 1, stepLimitM: 0.05, speedsKmh: { lane: { car: KMH, auto: KMH, scooter: KMH } }, drives,
};
const file = path.join(ROOT, 'harness', 'data', 'fixtures', 'city_join_drives.json');
fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
console.log(`${drives.length} drives (${drives.filter((d) => d.notFound).length} open to no vehicle; by vehicle ${JSON.stringify(drives.reduce((o, d) => (d.vehicle ? { ...o, [d.vehicle]: (o[d.vehicle] || 0) + 1 } : o), {}))}) to ${path.relative(ROOT, file)}; ${drives.filter((d) => !d.notFound).map((d) => d.lengthM).reduce((a, b) => a + b, 0)} m in all`);
