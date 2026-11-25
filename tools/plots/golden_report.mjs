#!/usr/bin/env node
// The golden street placement report (P2-160, GOLDEN_STREET.md section 6 rows 3, 8, 14 and 17): what the street
// dressing laid in the corridor of PD-01, read from the plot pass's report (harness/reports/map/dressing/metric.json:
// props per kind in each golden ring and place, the beds, the final placement audit), against
// 1. the asset library: every kind laid must be approved (its intake passed and a critic, judge or owner score passes,
//    or the owner accepted it below the bar: harness/data/dressing.json accepted_by_owner); a kind whose model the
//    intake took after its counting score is flagged `rescore` (the verifier scores it again);
// 2. the blueprint (harness/data/blueprints/chandni_chowk_main.json golden.per100m.props): each ring's count per 100 m
//    of each kind inside its range (15 percent slack at either end), the ring's total within 15 percent of the sum of
//    the midpoints; the crossing and forecourt counts once; kinds another system places are listed with that system;
// 3. the audit: 0 props of the corridor in a lane, on a crossing, a junction or a doorway.
// usage: node tools/plots/golden_report.mjs [--json]   writes harness/reports/golden/PD-01_placement.json; exit 1 when a
// check fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { streetStanding } from '../reality/scores.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJ = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/** Rings of the golden corridor: their blueprint group and the metres their counts are per 100 m of. */
export const RINGS = { pd01_market: { group: 'market', m: 150 }, pd01_fort: { group: 'fort', m: 150 }, pd01_chowk: { group: 'chowk', m: 104 } };
/** Places counted once (blueprint group `crossing`): the crossing and Chowk mouth, the forecourt. */
export const PLACES = ['pd01_crossing', 'pd01_forecourt'];
/** Blueprint rows another system draws: kind -> who. */
export const ELSEWHERE = {
  lamp_street_pole: 'the street lamp rig (game/render/street_lamps.gd): no second pole (decisions.md 2026-11-20, P2-013)',
  traffic_signal: 'the traffic signal of the crossing owns its 4 heads (decisions.md, P2-161)',
  wall_railing_m: 'the plot wall kind fort_fence along the Lal Qila ground (plot_edges.json pd01_fort_ground_fence, P2-275, P2-298)',
};
/** The rest of the golden street the kerb and jaali checks take in (P2-321): the same redeveloped Chowk west of PD-01. */
export const GOLDEN_MORE = ['cc_main'];
/** Slack at either end of a blueprint range (the acceptance's 15 percent). */
export const SLACK = 0.15;

/** A kind's placement state: approved, candidate or placeholder, with why. `lib` an asset library entry (null: not in
 * the library), `ownerOk` the owner accepted it below the bar, `oneRound` the why of a latest critic score that passed
 * the one round rule (P2-351, tools/reality/scores.mjs oneRoundPass; the library state keeps the 7.5 prop bar). */
export function placementState(lib, ownerOk, oneRound = null) {
  if (!lib) return { state: 'placeholder', why: 'not in the asset library' };
  if (!lib.intake) return { state: 'placeholder', why: 'no intake: the model never passed its spec' };
  const s = lib.score;
  const counted = s && ['critic', 'judge', 'owner'].includes(s.scorer);
  // (score dates are the local day in Delhi; the intake's an ISO time in UTC)
  const local = (iso) => new Date(Date.parse(iso) + 5.5 * 3600e3).toISOString().slice(0, 10);
  const rescore = counted && s.date && lib.intake.date && local(lib.intake.date) > String(s.date).slice(0, 10);
  if (lib.state === 'approved') return { state: 'approved', why: `${s.average} by ${s.scorer} (${s.date})`, rescore: !!rescore };
  if (oneRound) return { state: 'approved', why: oneRound, rescore: !!rescore, oneRound: true };
  if (ownerOk) return { state: 'approved', why: `accepted by the owner below the bar (${s ? `${s.average} by ${s.scorer}` : 'unscored'}; harness/data/dressing.json accepted_by_owner)`, rescore: !!rescore, owner: true };
  return { state: lib.state || 'placeholder', why: (lib.stateReason || []).join('; ') };
}

/** One blueprint row against a count: per 100 m (or once), its range, the verdict. */
export function judgeRow(n, range, perM) {
  const v = perM ? (n * 100) / perM : n;
  const lo = range[0] * (1 - SLACK);
  const hi = range[1] * (1 + SLACK);
  return { n, value: Math.round(v * 100) / 100, range, ok: v >= lo - 1e-9 && v <= hi + 1e-9, inRange: v >= range[0] - 1e-9 && v <= range[1] + 1e-9 };
}

/** The report from the plot pass's metric, the library, the dressing data and the blueprint. Pure. */
export function report({ metric, library, dressing, blueprint, oneRound = new Map() }) {
  const byArea = metric.byArea || {};
  const owner = new Set(dressing.accepted_by_owner || []);
  const libOf = new Map((library.kinds || []).map((k) => [k.id, k]));
  const props = blueprint.golden.per100m.props;
  const out = { bakeHash: metric.bakeHash, kinds: {}, rings: {}, places: {}, audit: {}, checks: {} };
  const areas = [...Object.keys(RINGS), ...PLACES];
  const used = new Set();
  for (const a of areas) for (const k of Object.keys(byArea[a] || {})) used.add(k);
  let placeholders = 0;
  let candidates = 0;
  for (const k of [...used].sort()) {
    const st = placementState(libOf.get(k), owner.has(k), oneRound.get(k) || null);
    out.kinds[k] = { ...st, n: areas.reduce((s, a) => s + ((byArea[a] || {})[k] || 0), 0) };
    // a candidate passed its intake and waits for a counting score (a model changed since its critic score)
    if (st.state === 'candidate') candidates++;
    else if (st.state !== 'approved') placeholders++;
  }
  const beds = (metric.beds || []).filter((b) => b.ring === 'pd01_chowk');
  let ringsOk = true;
  for (const [ring, { group, m }] of Object.entries(RINGS)) {
    const counts = byArea[ring] || {};
    const rows = {};
    let mid = 0;
    let got = 0;
    for (const [k, range] of Object.entries(props[group] || {})) {
      if (k.startsWith('_') || !Array.isArray(range)) continue;
      if (ELSEWHERE[k]) { rows[k] = { elsewhere: ELSEWHERE[k], range }; continue; }
      let n = counts[k] || 0;
      if (k === 'cc_median_fence_m') n = Math.round(beds.reduce((s, b) => s + b.fenceM, 0) * 10) / 10;
      else if (k === 'veg_median_shrub_beds') n = beds.length;
      const r = judgeRow(n, range, m);
      rows[k] = r;
      if (!k.endsWith('_m') && !k.endsWith('_beds')) { mid += (range[0] + range[1]) / 2; got += r.value; }
    }
    // kinds laid that the blueprint group does not count (handcarts: GOLDEN_STREET row 8; the bed plants)
    for (const [k, n] of Object.entries(counts)) if (!rows[k] && !['cc_median_fence', 'veg_median_shrub'].includes(k)) rows[k] = { n, value: Math.round(((n * 100) / m) * 100) / 100, extra: true };
    const within = mid > 0 ? Math.abs(got / mid - 1) : 0;
    const ok = within <= SLACK;
    ringsOk &&= ok;
    out.rings[ring] = { per100: Math.round(got * 100) / 100, blueprint: mid, within: Math.round(within * 1000) / 1000, ok, rows };
  }
  // the places counted once: the crossing and Chowk mouth with the shelter of F1, the forecourt
  const cross = { ...(byArea.pd01_crossing || {}) };
  const fore = byArea.pd01_forecourt || {};
  const fortBus = (byArea.pd01_fort || {}).bus_stop || 0;
  const once = props.crossing || {};
  const placeRows = {};
  for (const [k, range] of Object.entries(once)) {
    if (k.startsWith('_') || !Array.isArray(range)) continue;
    if (ELSEWHERE[k]) { placeRows[k] = { elsewhere: ELSEWHERE[k], range }; continue; }
    let n = cross[k] || 0;
    if (k === 'bus_stop') n += fortBus;
    if (k === 'plot_bench_forecourt') n = fore.plot_bench || 0;
    if (k === 'cc_bollard_octagonal') { placeRows[k] = { ...judgeRow(n, range, 0), note: 'the Chowk mouth line: counted from the plot pass only; the bake draws the access bollards across the mouth (tile material bollard)' }; continue; }
    placeRows[k] = judgeRow(n, range, 0);
  }
  out.places = { rows: placeRows, crossing: cross, forecourt: fore };
  // GOLDEN_STREET row 8: handcarts and vendor carts 2 to 5 per 100 m on the market footpath and the forecourt edge
  const carts = ((byArea.pd01_market || {}).handcart || 0) + (fore.handcart || 0);
  out.checks.row8_handcarts = judgeRow(carts, [2, 5], RINGS.pd01_market.m);
  // the audit of the final placements
  let bad = 0;
  for (const a of areas) {
    const au = (metric.audit || {})[a];
    if (!au) continue;
    out.audit[a] = au;
    bad += au.lane + au.crossing + au.junction + au.doorway;
  }
  out.checks.placeholders = { n: placeholders, ok: placeholders === 0 };
  out.checks.candidates = { n: candidates, kinds: Object.entries(out.kinds).filter(([, v]) => v.state === 'candidate').map(([k]) => k), ok: candidates === 0 };
  out.checks.rescore = Object.entries(out.kinds).filter(([, v]) => v.rescore).map(([k]) => k);
  out.checks.rings = { ok: ringsOk };
  out.checks.audit = { n: bad, ok: bad === 0 && Object.keys(out.audit).length > 0 };
  // P2-321 (owner 2026-11-24): every bus shelter of the golden street (the corridor and the same Chowk west of it)
  // stands fully on its footpath, its kerb_m back from every kerb stone; every jaali bed of its median closed all round
  const golden = new Set([...areas, ...GOLDEN_MORE]);
  const kerbKinds = Object.entries(dressing.kinds || {}).filter(([, v]) => v.kerb_m).map(([k]) => k);
  const shelters = [...golden].reduce((s, a) => s + kerbKinds.reduce((t, k) => t + ((byArea[a] || {})[k] || 0), 0), 0);
  const overhangs = (metric.overhangs || []).filter((o) => golden.has(o.area));
  out.checks.kerb = { kinds: kerbKinds, checked: shelters, overhangs: overhangs.length, list: overhangs, city: (metric.overhangs || []).length, ok: Array.isArray(metric.overhangs) && overhangs.length === 0 };
  const jaali = (metric.screenRings || []).filter((r) => golden.has(r.area));
  const open = jaali.filter((r) => r.laid < r.want);
  out.checks.jaali = { beds: jaali.length, open: open.length, list: open, ok: Array.isArray(metric.screenRings) && jaali.length > 0 && open.length === 0 };
  // (P2-353) a builder's preview lays kinds under the critic bar (DRESS_PREVIEW): never a counted result
  out.checks.preview = { kinds: metric.preview || [], ok: !(metric.preview || []).length };
  out.ok = out.checks.preview.ok && out.checks.placeholders.ok && out.checks.candidates.ok && ringsOk && out.checks.audit.ok && out.checks.row8_handcarts.ok && out.checks.kerb.ok && out.checks.jaali.ok;
  return out;
}

function main() {
  const r = report({
    metric: readJ('harness/reports/map/dressing/metric.json'),
    library: readJ('harness/data/asset_library.json'),
    dressing: readJ('harness/data/dressing.json'),
    blueprint: readJ('harness/data/blueprints/chandni_chowk_main.json'),
    // the kinds kept on the street by the one round rule (the same rule as the plot pass, dress_input.mjs placeable)
    oneRound: new Map([...streetStanding(readJ('harness/data/reality_scores.json').objects)].filter(([, v]) => v.oneRound).map(([k, v]) => [k, v.oneWhy])),
  });
  const file = path.join(ROOT, 'harness', 'reports', 'golden', 'PD-01_placement.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(r, null, 1) + '\n');
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 1)); return r.ok ? 0 : 1; }
  console.log(`golden placement (bake ${r.bakeHash}): ${r.ok ? 'OK' : 'NOT OK'}`);
  console.log(`kinds laid: ${Object.keys(r.kinds).length}, placeholders: ${r.checks.placeholders.n}, candidates waiting for a counting score: ${r.checks.candidates.n}${r.checks.candidates.n ? ` (${r.checks.candidates.kinds.join(', ')})` : ''}${r.checks.rescore.length ? `; model changed since its counting score (rescore due): ${r.checks.rescore.join(', ')}` : ''}`);
  for (const [k, v] of Object.entries(r.kinds)) if (v.state !== 'approved') console.log(`  ${k}: ${v.state} (${v.why})`);
  for (const [ring, v] of Object.entries(r.rings)) {
    console.log(`${ring}: ${v.per100} per 100 m against the blueprint's ${v.blueprint} (${(v.within * 100).toFixed(1)} percent off) ${v.ok ? 'ok' : 'OFF'}`);
    for (const [k, row] of Object.entries(v.rows)) console.log(`  ${k.padEnd(24)} ${row.elsewhere ? `elsewhere: ${row.elsewhere}` : row.extra ? `${row.value} per 100 m (${row.n}), not a blueprint row` : `${row.value} (${row.n}) in ${row.range.join(' to ')}: ${row.inRange ? 'in range' : row.ok ? 'within 15 percent' : 'OUT'}`}`);
  }
  console.log('crossing, Chowk mouth and forecourt (once):');
  for (const [k, row] of Object.entries(r.places.rows)) console.log(`  ${k.padEnd(24)} ${row.elsewhere ? `elsewhere: ${row.elsewhere}` : `${row.n} in ${row.range.join(' to ')}: ${row.inRange ? 'in range' : row.ok ? 'within 15 percent' : 'OUT'}${row.note ? ` (${row.note})` : ''}`}`);
  const c8 = r.checks.row8_handcarts;
  console.log(`row 8 handcarts: ${c8.value} per 100 m (${c8.n}) in 2 to 5: ${c8.inRange ? 'in range' : 'OUT'}`);
  console.log(`audit: ${r.checks.audit.n} props in a lane, crossing, junction or doorway (${Object.entries(r.audit).map(([a, v]) => `${a} ${v.n}`).join(', ')})`);
  const kb = r.checks.kerb;
  console.log(`kerb: ${kb.checked} ${kb.kinds.join(', ')} on the golden street, overhangs: ${kb.overhangs}${kb.list.length ? ` (${kb.list.map((o) => `${o.k} ${o.area} (${o.x}, ${o.z}) ${o.clear} of ${o.want} m`).join('; ')})` : ''}; city-wide ${kb.city}: ${kb.ok ? 'ok' : 'OUT'}`);
  const jb = r.checks.jaali;
  console.log(`jaali beds: ${jb.beds} on the golden street, not closed all round: ${jb.open}${jb.list.length ? ` (${jb.list.map((b) => `${b.area} (${b.x}, ${b.z}) ${b.laid} of ${b.want}`).join('; ')})` : ''}: ${jb.ok ? 'ok' : 'OUT'}`);
  if (!r.checks.preview.ok) console.log(`PREVIEW bake: ${r.checks.preview.kinds.join(', ')} laid under the critic bar for a builder's look (DRESS_PREVIEW); not a counted result`);
  console.log(`report: ${path.relative(ROOT, file)}`);
  return r.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
