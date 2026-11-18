#!/usr/bin/env node
// The report of the timed drives of the grey test (P2-194): harness/reports/greytest/drives.json from the newest
// verify results of scenarios grey_drives_<group> (harness/reports/history/*.json, the script summaries of
// harness/verify/scripts/grey_timed_drives.js) and the drive fixtures (harness/data/fixtures/grey_drives/<group>.json,
// tools/fixtures/gen_grey_drives.mjs). Each drive with its vehicle, the design's numbers, the road map's numbers
// (drive_times.json, FINAL_MAP.md section 6), the lane graph's (the route at the design speeds with no starts or
// stops) and the driven ones (sim minutes from rest to rest), the difference to the road map, and why a miss of
// more than 10 percent is a miss. Every lane piece the vehicle met that is not on its route is judged here against
// the lane graph: the wrong way (its direction more than 100 degrees off the vehicle's heading) or closed to the mode.
// Prints the answers the task asks for: end to end by car against 12 to 16 minutes (owner 2026-11-18, was 12 to 15), the trips outside 10 percent, the
// travel budget (auto legs over 5 minutes, others over 6), the alternative starts, the auto legs inside the pilot
// against the design (median, the 20 percent decision point of STAGE4), the violations.
//   node harness/bin/greydrives.mjs [--report <verify report.json> ...]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readLaneGraph } from '../../tools/fixtures/lanegraph.mjs';
import { headingOff, segDist } from '../../tools/fixtures/greydrive.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIX = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_drives');
const HIST = path.join(ROOT, 'harness', 'reports', 'history');
const OUT = path.join(ROOT, 'harness', 'reports', 'greytest', 'drives.json');
const GROUPS = ['core', 'trips_car', 'trips_auto', 'loops', 'legs'];
const BUDGET = { auto: 5, other: 6 };
const WRONG_RAD = (100 * Math.PI) / 180;

const args = process.argv.slice(2);
const reports = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--report') reports.push(args[++i]);
/** The newest result of each grey_drives scenario: from the reports given, else the history, newest first. */
function results() {
  const files = reports.length ? reports : (fs.existsSync(HIST) ? fs.readdirSync(HIST).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => path.join(HIST, f)) : []);
  const out = {};
  for (const f of files) {
    let r;
    try { r = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    for (const g of GROUPS) {
      const sc = r.scenarios && r.scenarios[`grey_drives_${g}`];
      if (out[g] || !sc || !sc.summary || !Array.isArray(sc.summary.results)) continue;
      out[g] = { file: path.relative(ROOT, f), at: r.startedAt, ok: sc.ok, ...sc.summary };
    }
    if (GROUPS.every((g) => out[g])) break;
  }
  return out;
}
const R = results();
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

let graph = null;
const laneGraph = () => graph || (graph = readLaneGraph(path.join(ROOT, 'game', 'world', 'tiles_frame')).pieces);
/** An off-route lane the vehicle stood on: wrong way or closed to its mode, or null when it is a lane beside the route or a turn. */
function judgeLane(o, mode) {
  const p = laneGraph().get(o.id);
  if (!p || p.pts.length < 2) return null;
  if (o.allowed === false || !(p.modes || []).includes(mode)) return { id: o.id, at: o.pos, why: `closed to ${mode}` };
  let best = null;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1];
    const b = p.pts[i];
    const { d } = segDist(o.pos[0], o.pos[2], a[0], a[2], b[0], b[2]);
    if (!best || d < best.d) best = { d, dx: b[0] - a[0], dz: b[2] - a[2] };
  }
  const off = headingOff(o.heading, best.dx, best.dz);
  return off > WRONG_RAD ? { id: o.id, at: o.pos, why: `the wrong way (${Math.round((off * 180) / Math.PI)} degrees off its sense)` } : null;
}

/** The structures P2-230 repairs: the 14 blocked drives and the slow climbs it names (P2-192 grey_structures). */
const P2_230 = new Set(['S008', 'S013', 'S016', 'S017', 'S018', 'S027', 'S038', 'S041', 'S044', 'S046', 'S059', 'S060', 'S063', 'S065', 'S071', 'S037', 'S020']);
const STRUCT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_structures.json');
const structures = fs.existsSync(STRUCT) ? JSON.parse(fs.readFileSync(STRUCT, 'utf8')).structures || [] : [];
/** The structure of grey_structures within 30 m in plan and 6 m in height of a point, nearest first, or null. */
function structureAt(x, y, z) {
  let best = null;
  // a vehicle that fell under the world (y far below every road) is matched in plan only
  let low = Infinity;
  for (const s of structures) for (const p of s.points || []) low = Math.min(low, p[1]);
  const fell = y < low - 20;
  for (const s of structures) for (const p of s.points || []) {
    const d = Math.hypot(p[0] - x, p[2] - z);
    if (d <= 30 && (fell || Math.abs(p[1] - y) <= 6) && (!best || d < best.m)) best = { id: s.id, label: s.label, m: Math.round(d), ...(fell ? { fell: true } : {}) };
  }
  return best;
}
const drives = [];
const fixtures = {};
for (const g of GROUPS) {
  const f = path.join(FIX, `${g}.json`);
  if (!fs.existsSync(f)) continue;
  const F = JSON.parse(fs.readFileSync(f, 'utf8'));
  fixtures[g] = { bakeHash: F.bakeHash, drives: F.drives.length };
  const run = R[g];
  const byId = new Map((run ? run.results : []).map((x) => [x.id, x]));
  for (const d of F.drives) {
    const x = byId.get(d.id);
    const row = {
      id: d.id, group: g, label: d.label, vehicle: d.vehicle, mission: d.mission, leg: d.leg, alternativeOf: d.alternativeOf,
      design: d.design, roadMap: d.roadMap, laneGraph: d.laneGraph ? { km: d.laneGraph.km, min: d.laneGraph.min } : null, snapM: d.snapM, pilotShare: d.pilotShare,
      crossesBlocked: d.crossesBlocked || [], note: d.note,
    };
    if (d.notFound) row.status = 'not found';
    else if (!x) row.status = 'not driven';
    else if (!x.ok) row.status = 'failed';
    else row.status = 'driven';
    if (x && x.ok) {
      row.driven = { km: r2(x.drivenM / 1000), min: x.min, simS: x.simS };
      row.watch = { samples: x.samples, offRoad: x.offRoad, offRoadPct: x.offRoadPct, fallTicks: x.fallTicks, undrawn: x.undrawn, wrongFrames: x.wrongFrames, accessViolations: x.accessViolations, maxOffM: x.maxOffM };
      const lanes = (x.offLanes || []).map((o) => judgeLane(o, d.mode)).filter(Boolean);
      row.violations = [...(x.violations || []), ...lanes.map((l) => `${l.id} at ${l.at.join(', ')}: ${l.why}`)];
    }
    if (x && !x.ok) row.reason = x.reason;
    if (x && x.firstTry) row.firstTry = x.firstTry;
    if (row.status === 'failed') {
      const at = /\((-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)/.exec(row.reason || '');
      const on = at ? structureAt(Number(at[1]), Number(at[2]), Number(at[3])) : null;
      if (on) row.stuckOn = { id: on.id, label: on.label, m: on.m };
      const named = [...row.crossesBlocked, ...(on ? [on.id] : [])].filter((id) => P2_230.has(id));
      if (named.length) row.waitingOn = `P2-230 (${[...new Set(named)].join(', ')}: blocked drives and slow climbs of grey_structures)`;
      else if (on) row.waitingOn = `the road map repair: stuck on ${on.id} ${on.label}, not in the P2-230 list`;
    }
    const rm = d.roadMap && d.roadMap.min;
    if (row.driven && rm) {
      row.diff = { min: r1(row.driven.min - rm), pct: Math.round(((row.driven.min - rm) / rm) * 100) };
      row.within10 = Math.abs(row.driven.min - rm) <= 0.1 * rm;
      if (!row.within10) {
        // why: the route the lanes give against the road map's, the snaps, the time lost to starts, stops and bends
        const lk = d.laneGraph.km;
        const rk = d.roadMap.km;
        const why = [];
        if (rk && Math.abs(lk - rk) > 0.1 * rk) why.push(`the lane route is ${r2(lk - rk) > 0 ? '+' : ''}${r2(lk - rk)} km against the road map's ${rk} km (${lk > rk ? 'a one-way sense, a turn or a link the lanes lack' : 'a link the road map does not use'})`);
        if (d.laneGraph.min && Math.abs(d.laneGraph.min - rm) > 0.1 * rm && !(rk && Math.abs(lk - rk) > 0.1 * rk)) why.push(`the same length on other road kinds: ${d.laneGraph.min} min at the design speeds against ${rm}`);
        const lost = r1(row.driven.min - d.laneGraph.min);
        if (lost > 0.1 * rm) why.push(`${lost} min lost to the start, the stop, junction turns and bends (the speeds are cruise speeds)`);
        if (Math.max(...(d.snapM || [0])) > 100) why.push(`a start or end ${Math.max(...d.snapM)} m from its anchor`);
        row.why = why.length ? why : ['several small causes'];
      }
    }
    drives.push(row);
  }
}

const by = (pred) => drives.filter(pred);
const trips = by((d) => d.group.startsWith('trips_'));
const legs = by((d) => d.group === 'legs' && !d.alternativeOf);
const e2e = by((d) => d.vehicle === 'car' && /^End to end/.test(d.label));
const over = legs.filter((d) => d.driven && d.driven.min > (d.vehicle === 'auto' ? BUDGET.auto : BUDGET.other));
const alts = by((d) => d.alternativeOf).map((a) => ({ alt: a, base: drives.find((d) => d.id === a.alternativeOf) }));
const pilotAuto = legs.filter((d) => d.vehicle === 'auto' && (d.pilotShare || 0) >= 0.9 && d.driven && d.design && d.design.min);
const ratio = pilotAuto.map((d) => d.driven.min / d.design.min);
// the same legs against the road map's time (drive_times.json min: the lane route at the design speeds), the retimed design of decisions.md 2026-11-18
const ratioRm = pilotAuto.filter((d) => d.roadMap && d.roadMap.min).map((d) => d.driven.min / d.roadMap.min);
const violations = drives.filter((d) => d.violations && d.violations.length);
const summary = {
  drives: drives.length,
  driven: by((d) => d.status === 'driven').length,
  failed: by((d) => d.status === 'failed').map((d) => ({ id: d.id, reason: d.reason, stuckOn: d.stuckOn || null, waitingOn: d.waitingOn || null })),
  notFound: by((d) => d.status === 'not found').map((d) => d.id),
  notDriven: by((d) => d.status === 'not driven').map((d) => d.id),
  legs: { count: legs.length, driven: legs.filter((d) => d.driven).length },
  endToEndByCar: { target: '12 to 16 min', runs: e2e.map((d) => ({ id: d.id, label: d.label, driven: d.driven, roadMap: d.roadMap, design: d.design, inTarget: d.driven ? d.driven.min >= 12 && d.driven.min <= 16 : null })) },
  tripsOutside10pct: trips.filter((d) => d.within10 === false).map((d) => ({ id: d.id, label: d.label, vehicle: d.vehicle, driven: d.driven && d.driven.min, roadMap: d.roadMap && d.roadMap.min, pct: d.diff && d.diff.pct, why: d.why })),
  tripsWithin10pct: trips.filter((d) => d.within10).length,
  travelBudget: { rule: 'auto leg 5 min or less, any other 6', over: over.map((d) => ({ id: d.id, vehicle: d.vehicle, driven: d.driven.min, roadMap: d.roadMap && d.roadMap.min, design: d.design && d.design.min })) },
  alternativeStarts: alts.map(({ alt, base }) => ({ leg: alt.alternativeOf, start: base && base.driven ? base.driven.min : null, alternative: alt.driven ? alt.driven.min : null, alternativeLabel: alt.label, alternativeStatus: alt.status })),
  autoLegsInThePilot: { legs: pilotAuto.map((d) => ({ id: d.id, driven: d.driven.min, design: d.design.min, roadMap: d.roadMap ? d.roadMap.min : null, pct: Math.round((d.driven.min / d.design.min - 1) * 100), pctRoadMap: d.roadMap && d.roadMap.min ? Math.round((d.driven.min / d.roadMap.min - 1) * 100) : null })), medianPct: ratio.length ? r1((median(ratio) - 1) * 100) : null, medianPctRoadMap: ratioRm.length ? r1((median(ratioRm) - 1) * 100) : null, judgedOn: 'medianPctRoadMap (decisions.md 2026-11-18: the design legs are retimed to the driven routes, so the decision point is judged on the road map legs; medianPct against the signed sketch is kept for comparison)', decisionPoint: 'STAGE4: 20 percent or more over the design brings back the question of compressing the centre' },
  passedOnlyOnTheRetry: by((d) => d.firstTry && d.status === 'driven').map((d) => ({ id: d.id, firstTry: d.firstTry })),
  violations: { drives: violations.length, list: violations.map((d) => ({ id: d.id, violations: d.violations })) },
};
const out = {
  _doc: 'Timed drives of the grey test (P2-194), made by node harness/bin/greydrives.mjs from the verify results of grey_drives_<group> and the fixtures of tools/fixtures/gen_grey_drives.mjs. Minutes: design (the signed sketch, tools/route.mjs), roadMap (drive_times.json, FINAL_MAP.md section 6), laneGraph (the route on the frame lane graph at the design speeds, no starts or stops), driven (the scripted driver, sim minutes from rest to rest). diff: driven against the road map.',
  made: new Date().toISOString().slice(0, 10),
  fixtures,
  runs: Object.fromEntries(Object.entries(R).map(([g, r]) => [g, { file: r.file, at: r.at, ok: r.ok, bakeHash: r.bakeHash, scale: r.scale }])),
  summary,
  drives,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const text = JSON.stringify(out, null, 1) + '\n';
fs.writeFileSync(OUT, text);
const hash = crypto.createHash('sha256').update(JSON.stringify(drives)).digest('hex').slice(0, 14);
// ---- print
const fmt = (v) => (v == null ? '-' : String(v));
console.log(`${path.relative(ROOT, OUT)}: ${summary.drives} drives, ${summary.driven} driven, ${summary.failed.length} failed, ${summary.notFound.length} not found, ${summary.notDriven.length} not driven; drives hash ${hash}`);
console.log(`runs: ${Object.entries(out.runs).map(([g, r]) => `${g} ${r.file} (scale ${r.scale})`).join('; ') || 'none'}`);
console.log('end to end by car (target 12 to 16 min):');
for (const r of summary.endToEndByCar.runs) console.log(`  ${r.label}: driven ${fmt(r.driven && r.driven.min)} min (${fmt(r.driven && r.driven.km)} km), road map ${fmt(r.roadMap && r.roadMap.min)}, design ${fmt(r.design && r.design.min)}: ${r.inTarget == null ? 'not driven' : r.inTarget ? 'in the target' : 'outside the target'}`);
console.log(`trips within 10 percent of the road map: ${summary.tripsWithin10pct} of ${trips.length}; outside:`);
for (const t of summary.tripsOutside10pct) console.log(`  ${t.id} ${t.label} by ${t.vehicle}: ${t.driven} against ${t.roadMap} (${t.pct > 0 ? '+' : ''}${t.pct}%): ${t.why.join('; ')}`);
console.log(`travel budget (${summary.travelBudget.rule}): ${over.length} over`);
for (const o of summary.travelBudget.over) console.log(`  ${o.id} by ${o.vehicle}: ${o.driven} min (road map ${fmt(o.roadMap)}, design ${fmt(o.design)})`);
for (const a of summary.alternativeStarts) console.log(`  alternative start ${a.leg}: ${fmt(a.start)} min as designed, ${fmt(a.alternative)} min ${a.alternativeLabel.replace(/^.*alternative start /, '')}`);
console.log(`auto legs inside the pilot: ${pilotAuto.length}, median ${fmt(summary.autoLegsInThePilot.medianPct)}% against the design sketch, ${fmt(summary.autoLegsInThePilot.medianPctRoadMap)}% against the road map's retimed legs (decision point 20%)`);
for (const l of summary.autoLegsInThePilot.legs) console.log(`  ${l.id}: ${l.driven} min, design ${l.design} (${l.pct > 0 ? '+' : ''}${l.pct}%), road map ${fmt(l.roadMap)} (${l.pctRoadMap > 0 ? '+' : ''}${fmt(l.pctRoadMap)}%)`);
console.log(`violations: ${violations.length} drives`);
for (const v of summary.violations.list) console.log(`  ${v.id}: ${v.violations.join('; ')}`);
for (const f of summary.passedOnlyOnTheRetry) console.log(`flake: ${f.id} failed at scale ${f.firstTry.scale} (${f.firstTry.reason}) and passed at 4`);
for (const f of summary.failed) console.log(`failed ${f.id}: ${f.reason}${f.waitingOn ? ` (waiting on ${f.waitingOn})` : ''}`);
