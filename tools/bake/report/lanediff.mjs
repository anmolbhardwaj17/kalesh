#!/usr/bin/env node
// Heights-only proof for a change of the ground or the elevation solve (P2-188): compares two bakes of one stage and
// says whether anything but heights moved. The road map and the block stitching rely on the 2D lane model, so a
// ground change must leave it alone.
//
//   node tools/bake/report/lanediff.mjs --before <folder> [--after .] [--out harness/reports/map/lane_diff.json]
//
// A folder holds what a whole bake wrote, in the repo's layout or flat: the tile folder (game/world/tiles or tiles/),
// the stage files (data/pilot_centre/ or the folder itself: lanes.json, lane_graph.json, elevation.json) and the
// health report (harness/reports/map/health.json or health.json). Checks:
//   1. lanes.json and lane_graph.json (the 2D lane model and the lane graph): equal value for value.
//   2. the lanes of the tiles (what the game drives on): the same pieces, links, widths and modes; the largest move
//      in plan (x, z) and the height changes (y).
//   3. elevation.json: how far the roads moved in height, and the stations whose kind changed (grade, fill, deck,
//      cut, tunnel).
//   4. the structures of the health report, matched by kind and place: the height above or below the ground of each
//      before and after (the design's limit is 0.3 m).
// Exit code 1 when the 2D lane model changed.
import fs from 'node:fs';
import path from 'node:path';
import { readLaneGraph } from '../../fixtures/lanegraph.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const before = path.resolve(arg('--before', ''));
const after = path.resolve(arg('--after', ROOT));
const outFile = path.resolve(ROOT, arg('--out', 'harness/reports/map/lane_diff.json'));
if (!arg('--before')) { console.error('usage: lanediff.mjs --before <folder> [--after <folder>] [--out <file>]'); process.exit(2); }
const pick = (dir, names) => names.map((n) => path.join(dir, n)).find((f) => fs.existsSync(f)) ?? null;
const files = (dir) => ({
  tiles: pick(dir, ['game/world/tiles', 'tiles', 'tiles_before']),
  lanes: pick(dir, ['data/pilot_centre/lanes.json', 'lanes.json']),
  graph: pick(dir, ['data/pilot_centre/lane_graph.json', 'lane_graph.json']),
  elevation: pick(dir, ['data/pilot_centre/elevation.json', 'elevation.json']),
  health: pick(dir, ['harness/reports/map/health.json', 'health.json']),
});
const A = files(before);
const B = files(after);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r3 = (v) => Math.round(v * 1000) / 1000;
const quant = (d) => { if (!d.length) return null; const s = Float64Array.from(d).sort(); const q = (f) => s[Math.min(s.length - 1, Math.floor(s.length * f))]; return { n: s.length, min: r3(s[0]), p10: r3(q(0.1)), median: r3(q(0.5)), p90: r3(q(0.9)), max: r3(s[s.length - 1]) }; };

/** Every leaf that differs between two JSON values: [{path, a, b}], at most `cap` kept, all counted by first key. */
function deepDiff(a, b, cap = 20) {
  const kept = [];
  const byKey = {};
  let count = 0;
  const walk = (x, y, p) => {
    if (x === y) return;
    if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) {
      const keys = Array.isArray(x) ? Array.from({ length: Math.max(x.length, y.length) }, (_, i) => i) : [...new Set([...Object.keys(x), ...Object.keys(y)])];
      for (const k of keys) walk(x[k], y[k], p.concat(k));
      return;
    }
    count++;
    const top = String(p[0]);
    byKey[top] = (byKey[top] ?? 0) + 1;
    if (kept.length < cap) kept.push({ path: p.join('.'), a: x, b: y });
  };
  walk(a, b, []);
  return { count, byKey, first: kept };
}

const out = { _doc: 'Heights-only proof of a ground change (tools/bake/report/lanediff.mjs): two bakes of one stage compared. plan2D.same is true when lanes.json, lane_graph.json and the plan (x, z), links, widths and modes of every lane piece of the tiles are equal.', before, after, files: { before: A, after: B } };
let plan2D = true;

// 1. the lane model and the lane graph, value for value
for (const [name, key] of [['lanes.json', 'lanes'], ['lane_graph.json', 'graph']]) {
  if (!A[key] || !B[key]) { out[name] = { skipped: 'file missing' }; continue; }
  const d = deepDiff(readJson(A[key]), readJson(B[key]));
  out[name] = { equal: d.count === 0, differences: d.count, byKey: d.byKey, first: d.first };
  if (d.count) plan2D = false;
}

// 2. the lanes of the tiles
if (A.tiles && B.tiles) {
  const ga = readLaneGraph(A.tiles);
  const gb = readLaneGraph(B.tiles);
  const missing = [...ga.pieces.keys()].filter((id) => !gb.pieces.has(id));
  const added = [...gb.pieces.keys()].filter((id) => !ga.pieces.has(id));
  let attr = 0;
  let counts = 0;
  let maxPlan = 0;
  let moved = 0;
  const dy = [];
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const [id, p] of ga.pieces) {
    const q = gb.pieces.get(id);
    if (!q) continue;
    if (p.cls !== q.cls || p.kind !== q.kind || p.layer !== q.layer || p.widthM !== q.widthM || p.tile !== q.tile || !same(p.next, q.next) || !same(p.back, q.back) || !same(p.modes, q.modes)) attr++;
    if (p.pts.length !== q.pts.length) { counts++; continue; }
    let pieceMoved = false;
    for (let i = 0; i < p.pts.length; i++) {
      const d = Math.hypot(p.pts[i][0] - q.pts[i][0], p.pts[i][2] - q.pts[i][2]);
      if (d > maxPlan) maxPlan = d;
      if (d > 0.002) pieceMoved = true;
      dy.push(q.pts[i][1] - p.pts[i][1]);
    }
    if (pieceMoved) moved++;
  }
  out.tileLanes = {
    bakeHash: { before: ga.index.bakeHash, after: gb.index.bakeHash }, pieces: { before: ga.pieces.size, after: gb.pieces.size }, missing: missing.length, added: added.length,
    attributeChanges: attr, pointCountChanges: counts, piecesMovedInPlan: moved, maxPlanMoveM: r3(maxPlan), heightChangeM: quant(dy),
    firstMissing: missing.slice(0, 10), firstAdded: added.slice(0, 10),
  };
  if (missing.length || added.length || attr || counts || moved) plan2D = false;
} else out.tileLanes = { skipped: 'tile folder missing' };

// 3. the solved heights
if (A.elevation && B.elevation) {
  const ea = readJson(A.elevation);
  const eb = readJson(B.elevation);
  const byId = new Map(eb.strips.map((s) => [s.id, s]));
  const dh = [];
  const dg = [];
  const rel = []; // change of the road's height above the ground, at stations that are a structure before or after
  const relGrade = [];
  let kindChanges = 0;
  let unmatched = 0;
  const kindMoves = {};
  for (const s of ea.strips) {
    const t = byId.get(s.id);
    if (!t || t.h.length !== s.h.length) { unmatched++; continue; }
    for (let i = 0; i < s.h.length; i++) {
      dh.push(t.h[i] - s.h[i]);
      dg.push(t.g[i] - s.g[i]);
      const d = t.h[i] - t.g[i] - (s.h[i] - s.g[i]);
      if (s.k[i] !== 0 || t.k[i] !== 0) rel.push(d);
      else relGrade.push(d);
      if (s.k[i] !== t.k[i]) { kindChanges++; const key = `${ea.kinds[s.k[i]]} to ${eb.kinds[t.k[i]]}`; kindMoves[key] = (kindMoves[key] ?? 0) + 1; }
    }
  }
  out.elevation = { strips: { before: ea.strips.length, after: eb.strips.length, unmatched }, roadHeightChangeM: quant(dh), groundChangeM: quant(dg), aboveGroundChangeAtStructureStationsM: quant(rel), aboveGroundChangeAtGradeM: quant(relGrade), stationKindChanges: kindChanges, kindMoves };
  // main roads steeper than 6 percent (the design's limit for a new slope): segments before and after, and the
  // strips that are over it only now
  const lanesFile = B.lanes ?? A.lanes;
  if (lanesFile) {
    const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary']);
    const model = readJson(lanesFile);
    const steep = (file) => {
      const by = new Map(file.strips.map((s) => [s.id, s]));
      const over = new Map();
      let segments = 0;
      for (const s of model.strips) {
        if (!MAIN.has(s.cls) || s.link) continue;
        const e = by.get(s.id);
        if (!e || e.h.length !== s.st.length) continue;
        for (let i = 1; i < s.st.length; i++) {
          const d = s.st[i][4] - s.st[i - 1][4];
          if (d < 1) continue;
          const g = Math.abs(e.h[i] - e.h[i - 1]) / d;
          if (g > 0.0605) { segments++; over.set(s.id, Math.max(over.get(s.id) ?? 0, g)); }
        }
      }
      return { segments, over };
    };
    const ga = steep(ea);
    const gb = steep(eb);
    const fresh = [...gb.over].filter(([id]) => !ga.over.has(id)).map(([id, g]) => ({ strip: id, name: model.strips.find((s) => s.id === id)?.name ?? '', gradePct: Math.round(g * 1000) / 10 }));
    out.elevation.mainRoadsOver6Pct = { segmentsBefore: ga.segments, segmentsAfter: gb.segments, stripsBefore: ga.over.size, stripsAfter: gb.over.size, stripsOnlyAfter: fresh };
  }
} else out.elevation = { skipped: 'file missing' };

// 4. the structures
if (A.health && B.health) {
  const sa = readJson(A.health).elevation?.structures ?? [];
  const sb = readJson(B.health).elevation?.structures ?? [];
  // the same structure after: the same kind, nearest first; a named one may have moved its record point along itself
  const pairs = [];
  for (const s of sa) {
    for (const t of sb) {
      if (t.kind !== s.kind) continue;
      const d = Math.hypot(t.x - s.x, t.z - s.z);
      if (d < 150 || (s.name && t.name === s.name && d < Math.max(s.structureM, t.structureM))) pairs.push({ s, t, d });
    }
  }
  pairs.sort((p, q) => p.d - q.d);
  const used = new Set();
  const matchOf = new Map();
  for (const p of pairs) {
    if (matchOf.has(p.s.id) || used.has(p.t.id)) continue;
    matchOf.set(p.s.id, p);
    used.add(p.t.id);
  }
  const rows = [];
  for (const s of sa) {
    const best = matchOf.get(s.id);
    if (!best) { rows.push({ id: s.id, kind: s.kind, name: s.name, x: s.x, z: s.z, matched: false }); continue; }
    const t = best.t;
    const level = s.kind === 'deck' ? 'maxAboveM' : 'maxBelowM';
    rows.push({ id: s.id, after: t.id, kind: s.kind, name: s.name, x: s.x, z: s.z, movedM: r3(best.d), level, before: s[level], now: t[level], changeM: r3(t[level] - s[level]), structureM: [s.structureM, t.structureM], strips: [s.strips, t.strips] });
  }
  const unmatchedAfter = sb.filter((t) => !used.has(t.id)).map((t) => ({ id: t.id, kind: t.kind, name: t.name, x: t.x, z: t.z }));
  const changes = rows.filter((r) => r.matched !== false).map((r) => Math.abs(r.changeM));
  out.structures = { before: sa.length, after: sb.length, matched: changes.length, within0_3: changes.filter((c) => c <= 0.3).length, worstChangeM: changes.length ? Math.max(...changes) : null, unmatchedBefore: rows.filter((r) => r.matched === false).length, unmatchedAfter, rows };
} else out.structures = { skipped: 'health report missing' };

out.plan2D = { same: plan2D };
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(out, null, 1)}\n`);
const brief = { plan2D: out.plan2D, 'lanes.json': out['lanes.json'], 'lane_graph.json': out['lane_graph.json'], tileLanes: out.tileLanes, elevation: out.elevation, structures: out.structures.rows ? { ...out.structures, rows: undefined } : out.structures };
console.log(JSON.stringify(brief, null, 1));
console.log(`wrote ${path.relative(ROOT, outFile)}`);
process.exitCode = plan2D ? 0 : 1;
