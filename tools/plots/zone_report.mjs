#!/usr/bin/env node
// The zone placement report (P2-365, from the golden street's P2-160 report; GOLDEN_STREET.md section 6 rows 3, 8, 14
// and 17): what the street dressing laid in a zone's rings and places, read from the plot pass's report
// (harness/reports/map/dressing/metric.json: props per kind in each ring and place, the beds, the final placement
// audit), against
// 1. the asset library: every kind laid must be approved (its intake passed and a critic, judge or owner score passes,
//    or the owner accepted it below the bar: harness/data/dressing.json accepted_by_owner); a kind whose model the
//    intake took after its counting score is flagged `rescore` (the verifier scores it again);
// 2. the blueprint (harness/data/blueprints/<area>.json, place `report.blueprint` of the zone, per100m.props): each
//    ring's count per 100 m of each kind inside its range (15 percent slack at either end), the ring's total within 15
//    percent of the sum of the midpoints; the places counted once; kinds another system places are listed with it;
// 3. the audit: 0 props of the zone in a lane, on a crossing, a junction or a doorway.
// The zone's rings, places and rows come from harness/data/zone_views.json (tools/plots/zone_views.mjs).
// usage: node tools/plots/zone_report.mjs --zone <id> [--json]   writes harness/reports/zones/<id>_placement.json (or the
// zone's report.file); exit 1 when a check fails, 2 on a wrong flag or a zone the file refuses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { streetStanding } from '../reality/scores.mjs';
import { loadZone, viewPrefix } from './zone_views.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJ = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
export const USAGE = 'usage: node tools/plots/zone_report.mjs --zone <id> [--json]   the placement report of a zone of harness/data/zone_views.json (--help: this line)';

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
  // (P2-1012) a Blender-made kind the look-dev lock approved has no judge score to name: its reason says the route
  if (lib.state === 'approved' && lib.approvedBy === 'lookdev_lock') return { state: 'approved', why: (lib.stateReason || []).join('; '), rescore: false, lock: true };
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

/** The report of one zone (`zone`: a checked record of zone_views.json with its `id`) from the plot pass's metric, the
 * library, the dressing data and the blueprint. Pure. */
export function report({ zone, metric, library, dressing, blueprint, oneRound = new Map() }) {
  const rings = zone.rings || {};
  const places = zone.places || [];
  const rep = zone.report || {};
  const elsewhere = rep.elsewhere || {};
  const bedsOf = rep.beds || null;
  const byArea = metric.byArea || {};
  const owner = new Set(dressing.accepted_by_owner || []);
  const libOf = new Map((library.kinds || []).map((k) => [k.id, k]));
  const props = blueprint[rep.blueprint].per100m.props;
  const out = { bakeHash: metric.bakeHash, kinds: {}, rings: {}, places: {}, audit: {}, checks: {} };
  const areas = [...Object.keys(rings), ...places];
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
  // the median beds of the zone (a ring the plot pass lays them in): the fence metres and the beds are blueprint rows
  const beds = bedsOf ? (metric.beds || []).filter((b) => b.ring === bedsOf.ring) : [];
  const bedKinds = bedsOf ? bedsOf.kinds || [] : [];
  let ringsOk = true;
  for (const [ring, { group, m }] of Object.entries(rings)) {
    if (ring.startsWith('_')) continue;
    const counts = byArea[ring] || {};
    const rows = {};
    let mid = 0;
    let got = 0;
    for (const [k, range] of Object.entries(props[group] || {})) {
      if (k.startsWith('_') || !Array.isArray(range)) continue;
      if (elsewhere[k]) { rows[k] = { elsewhere: elsewhere[k], range }; continue; }
      let n = counts[k] || 0;
      if (bedsOf && k === bedsOf.fence_row) n = Math.round(beds.reduce((s, b) => s + b.fenceM, 0) * 10) / 10;
      else if (bedsOf && k === bedsOf.beds_row) n = beds.length;
      const r = judgeRow(n, range, m);
      rows[k] = r;
      if (!k.endsWith('_m') && !k.endsWith('_beds')) { mid += (range[0] + range[1]) / 2; got += r.value; }
    }
    // kinds laid that the blueprint group does not count (handcarts: GOLDEN_STREET row 8; the bed plants)
    for (const [k, n] of Object.entries(counts)) if (!rows[k] && !bedKinds.includes(k)) rows[k] = { n, value: Math.round(((n * 100) / m) * 100) / 100, extra: true };
    const within = mid > 0 ? Math.abs(got / mid - 1) : 0;
    const ok = within <= SLACK;
    ringsOk &&= ok;
    out.rings[ring] = { per100: Math.round(got * 100) / 100, blueprint: mid, within: Math.round(within * 1000) / 1000, ok, rows };
  }
  // the places counted once (blueprint group `report.once.group`): counts of `once.area`, plus the kinds `add` sums
  // from other areas, and the rows `as` reads from one kind of another area
  const once = rep.once || null;
  const placeRows = {};
  if (once) {
    const counts = { ...(byArea[once.area] || {}) };
    for (const [k, range] of Object.entries(props[once.group] || {})) {
      if (k.startsWith('_') || !Array.isArray(range)) continue;
      if (elsewhere[k]) { placeRows[k] = { elsewhere: elsewhere[k], range }; continue; }
      let n = counts[k] || 0;
      for (const a of (once.add || {})[k] || []) n += (byArea[a] || {})[k] || 0;
      const as = (once.as || {})[k];
      if (as) n = (byArea[as[0]] || {})[as[1]] || 0;
      const note = (once.notes || {})[k];
      placeRows[k] = note ? { ...judgeRow(n, range, 0), note } : judgeRow(n, range, 0);
    }
  }
  const prefix = viewPrefix(zone.id);
  out.places = { rows: placeRows, ...Object.fromEntries(places.map((a) => [a.startsWith(prefix) ? a.slice(prefix.length) : a, { ...(byArea[a] || {}) }])) };
  // GOLDEN_STREET row 8: handcarts and vendor carts per 100 m in the areas the row names
  const r8 = (zone.rows || {}).row8;
  if (r8) {
    const carts = (r8.areas || []).reduce((s, a) => s + (r8.kinds || []).reduce((t, k) => t + ((byArea[a] || {})[k] || 0), 0), 0);
    out.checks.row8_handcarts = judgeRow(carts, r8.per100, rings[r8.ring].m);
  }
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
  // P2-321 (owner 2026-11-24): every bus shelter of the zone (and the areas `report.more` adds) stands fully on its
  // footpath, its kerb_m back from every kerb stone; every jaali bed of its median closed all round
  const golden = new Set([...areas, ...(rep.more || [])]);
  const kerbKinds = Object.entries(dressing.kinds || {}).filter(([, v]) => v.kerb_m).map(([k]) => k);
  const shelters = [...golden].reduce((s, a) => s + kerbKinds.reduce((t, k) => t + ((byArea[a] || {})[k] || 0), 0), 0);
  const overhangs = (metric.overhangs || []).filter((o) => golden.has(o.area));
  out.checks.kerb = { kinds: kerbKinds, checked: shelters, overhangs: overhangs.length, list: overhangs, city: (metric.overhangs || []).length, ok: Array.isArray(metric.overhangs) && overhangs.length === 0 };
  const jaali = (metric.screenRings || []).filter((r) => golden.has(r.area));
  const open = jaali.filter((r) => r.laid < r.want);
  // (a zone with no median beds has no jaali to close)
  out.checks.jaali = { beds: jaali.length, open: open.length, list: open, ok: Array.isArray(metric.screenRings) && (jaali.length > 0 || !bedsOf) && open.length === 0 };
  // (P2-353) a builder's preview lays kinds under the critic bar (DRESS_PREVIEW): never a counted result
  out.checks.preview = { kinds: metric.preview || [], ok: !(metric.preview || []).length };
  out.ok = out.checks.preview.ok && out.checks.placeholders.ok && out.checks.candidates.ok && ringsOk && out.checks.audit.ok && (!out.checks.row8_handcarts || out.checks.row8_handcarts.ok) && out.checks.kerb.ok && out.checks.jaali.ok;
  return out;
}

/** The inputs of a zone's report read from the repo. */
export function inputs(z) {
  return {
    zone: { id: z.id, ...z.zone },
    metric: readJ('harness/reports/map/dressing/metric.json'),
    library: readJ('harness/data/asset_library.json'),
    dressing: readJ('harness/data/dressing.json'),
    blueprint: readJ(`harness/data/blueprints/${z.zone.area}.json`),
    // the kinds kept on the street by the one round rule (the same rule as the plot pass, dress_input.mjs placeable)
    oneRound: new Map([...streetStanding(readJ('harness/data/reality_scores.json').objects)].filter(([, v]) => v.oneRound).map(([k, v]) => [k, v.oneWhy])),
  };
}

/** Runs the report of zone `id`, writes its file and prints it (or its JSON); returns the exit code. */
export function run(id, { json = false } = {}) {
  const z = loadZone(id, ROOT);
  if (!z.ok) { console.log(`${z.reason}\n${USAGE}`); return 2; }
  const blueprintFile = `harness/data/blueprints/${z.zone.area}.json`;
  if (!fs.existsSync(path.join(ROOT, blueprintFile))) { console.log(`zone ${id}: no blueprint ${blueprintFile}`); return 2; }
  const inp = inputs(z);
  if (!inp.blueprint[(z.zone.report || {}).blueprint]?.per100m?.props) { console.log(`zone ${id}: ${blueprintFile} has no place ${(z.zone.report || {}).blueprint} with per100m.props (zone_views.json report.blueprint)`); return 2; }
  const r = report(inp);
  const file = path.join(ROOT, (z.zone.report || {}).file || `harness/reports/zones/${id}_placement.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(r, null, 1) + '\n');
  if (json) { console.log(JSON.stringify(r, null, 1)); return r.ok ? 0 : 1; }
  const missing = [...Object.keys(z.zone.rings || {}), ...(z.zone.places || [])].filter((a) => !a.startsWith('_') && !(inp.metric.byArea || {})[a]);
  console.log(`${id} placement (bake ${r.bakeHash}): ${r.ok ? 'OK' : 'NOT OK'}`);
  if (missing.length) console.log(`  not in metric.json byArea (the plot pass did not count them): ${missing.join(', ')}`);
  console.log(`kinds laid: ${Object.keys(r.kinds).length}, placeholders: ${r.checks.placeholders.n}, candidates waiting for a counting score: ${r.checks.candidates.n}${r.checks.candidates.n ? ` (${r.checks.candidates.kinds.join(', ')})` : ''}${r.checks.rescore.length ? `; model changed since its counting score (rescore due): ${r.checks.rescore.join(', ')}` : ''}`);
  for (const [k, v] of Object.entries(r.kinds)) if (v.state !== 'approved') console.log(`  ${k}: ${v.state} (${v.why})`);
  for (const [ring, v] of Object.entries(r.rings)) {
    console.log(`${ring}: ${v.per100} per 100 m against the blueprint's ${v.blueprint} (${(v.within * 100).toFixed(1)} percent off) ${v.ok ? 'ok' : 'OFF'}`);
    for (const [k, row] of Object.entries(v.rows)) console.log(`  ${k.padEnd(24)} ${row.elsewhere ? `elsewhere: ${row.elsewhere}` : row.extra ? `${row.value} per 100 m (${row.n}), not a blueprint row` : `${row.value} (${row.n}) in ${row.range.join(' to ')}: ${row.inRange ? 'in range' : row.ok ? 'within 15 percent' : 'OUT'}`}`);
  }
  if (Object.keys(r.places.rows).length) console.log(`${(z.zone.places || []).join(', ')} (once):`);
  for (const [k, row] of Object.entries(r.places.rows)) console.log(`  ${k.padEnd(24)} ${row.elsewhere ? `elsewhere: ${row.elsewhere}` : `${row.n} in ${row.range.join(' to ')}: ${row.inRange ? 'in range' : row.ok ? 'within 15 percent' : 'OUT'}${row.note ? ` (${row.note})` : ''}`}`);
  const c8 = r.checks.row8_handcarts;
  if (c8) console.log(`row 8 handcarts: ${c8.value} per 100 m (${c8.n}) in ${c8.range.join(' to ')}: ${c8.inRange ? 'in range' : 'OUT'}`);
  console.log(`audit: ${r.checks.audit.n} props in a lane, crossing, junction or doorway (${Object.entries(r.audit).map(([a, v]) => `${a} ${v.n}`).join(', ')})`);
  const kb = r.checks.kerb;
  console.log(`kerb: ${kb.checked} ${kb.kinds.join(', ')} in the zone, overhangs: ${kb.overhangs}${kb.list.length ? ` (${kb.list.map((o) => `${o.k} ${o.area} (${o.x}, ${o.z}) ${o.clear} of ${o.want} m`).join('; ')})` : ''}; city-wide ${kb.city}: ${kb.ok ? 'ok' : 'OUT'}`);
  const jb = r.checks.jaali;
  console.log(`jaali beds: ${jb.beds} in the zone, not closed all round: ${jb.open}${jb.list.length ? ` (${jb.list.map((b) => `${b.area} (${b.x}, ${b.z}) ${b.laid} of ${b.want}`).join('; ')})` : ''}: ${jb.ok ? 'ok' : 'OUT'}`);
  if (!r.checks.preview.ok) console.log(`PREVIEW bake: ${r.checks.preview.kinds.join(', ')} laid under the critic bar for a builder's look (DRESS_PREVIEW); not a counted result`);
  console.log(`report: ${path.relative(ROOT, file)}`);
  return r.ok ? 0 : 1;
}

/** argv to {zone, json} or {exit, text}: --zone <id> and --json only; --help prints the usage. */
export function parseCli(argv) {
  const out = { zone: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { exit: 0, text: USAGE };
    if (a === '--json') out.json = true;
    else if (a === '--zone' && argv[i + 1] && !argv[i + 1].startsWith('--')) out.zone = argv[++i];
    else if (a.startsWith('--zone=')) out.zone = a.slice(7);
    else return { exit: 2, text: `unknown ${a}\n${USAGE}` };
  }
  if (!out.zone) return { exit: 2, text: `no --zone given\n${USAGE}` };
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = parseCli(process.argv.slice(2));
  if (a.exit !== undefined) { console.log(a.text); process.exit(a.exit); }
  process.exit(run(a.zone, { json: a.json }));
}
