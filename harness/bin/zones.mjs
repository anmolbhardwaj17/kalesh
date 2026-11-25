#!/usr/bin/env node
// Zone states (P2-138, system audit S3, target system 2): every place of the map is blockout or final, and only the look
// judge makes a place final. Pure logic plus a small CLI; the dashboard (Map health), shoot.mjs, reel.mjs and playcopy.mjs
// read the states through zoneStates() and zonesView(). Node built-ins only (plus brief_lib.mjs for the rule digest).
//
// usage: node harness/bin/zones.mjs <command>
//   list [--state blockout|final] [--tier walkable|set|strip]   every zone with its state
//   show <zone>                     one zone, its judge report and its history
//   check                           zones.json matches the block data, every state is valid (exit 1 otherwise)
//   sync [--force]                  rebuild zones.json from the block data; states, reports and history are kept
//   final <zone>                    refused without a passing judge report from a judge whose last exam passed
//   blockout <zone> --reason "..."  send a final zone back to blockout (a regression), recorded in its history
//   --help                          this text
//
// The zones are the 82 blocks of the final map (FINAL_MAP.md, decisions 2026-11-16), each with its tier (walkable, set,
// strip). Ground outside a block is drive-through or backdrop and is never a zone. Block data: harness/data/map/blocks.json
// once P2-210 exports it, until then its source harness/design/map/block_sheet.json (reach A walkable, S set, H strip).
//
// What `final` reads (the contract the judge P2-136 and its exam P2-139 write):
//   .claude/agents/look-judge.md and harness/bin/judge.mjs   the judge exists (P2-136)
//   harness/data/judge_exam.json   { at, passed, reason?, inputs: { "<repo path>": "<sha256>" } } or { runs: [that] }: the
//                                  last run counts; it must have passed, and every file in inputs (look-judge.md at least)
//                                  must still have that sha256, else the exam is stale and reruns (P2-139). An input
//                                  "digest:<type>:<role>" is the rule digest of that brief, rendered again (inputHash)
//   harness/data/judge/<zone>/<date>.json   { zone, at, verdict: "final" | "not_final", reasons: [...], boundaries: [...],
//                                  transitions: [...] }: the newest one counts; it must say final, name this zone, be dated
//                                  at or after the passing exam, and every boundary view and transition drive in it must
//                                  pass (blendRefusal; the full format is BENCHMARK.md "Look judge", judge.mjs record)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT, H, R, readJSON, writeJSON, parseArgs } from './lib.mjs';
import { closeMatches } from './cliguard.mjs';
import { renderDigest } from './brief_lib.mjs';

export const STATES = ['blockout', 'final'];
export const TIERS = ['walkable', 'set', 'strip'];
/** Block sheet reach letters (block_sheet.json `reach`) to tiers. */
export const REACH_TIER = { A: 'walkable', S: 'set', H: 'strip' };
export const JUDGE_TASKS = { judge: 'P2-136', exam: 'P2-139' };
export const JUDGE_AGENT_REL = '.claude/agents/look-judge.md';

export const zonesFile = () => H('data', 'zones.json');
export const blocksFiles = () => [H('data', 'map', 'blocks.json'), H('design', 'map', 'block_sheet.json')];
export const examFile = () => H('data', 'judge_exam.json');
export const reportDir = (zone) => H('data', 'judge', zone);

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

/** The tier of a block record: its `tier` when P2-210 writes one, else from the block sheet's reach letter. */
export function tierOf(b) {
  if (TIERS.includes(b?.tier)) return b.tier;
  return REACH_TIER[b?.reach] || null;
}

/** The base zone list of the block data (every zone blockout). Throws on a block without id, tier or tiles. */
export function zonesFromBlocks(blocks) {
  const seen = new Set();
  return (blocks || []).map((b) => {
    if (!b?.id) throw new Error('a block has no id');
    if (seen.has(b.id)) throw new Error(`block ${b.id} is listed twice`);
    seen.add(b.id);
    const tier = tierOf(b);
    if (!tier) throw new Error(`block ${b.id} has no tier (reach ${b.reach ?? 'missing'})`);
    if (!Array.isArray(b.tiles) || !b.tiles.length) throw new Error(`block ${b.id} has no tiles`);
    return { id: b.id, district: b.district || null, name: b.name || b.id, tier, tiles: [...b.tiles], state: 'blockout', report: null, exam: null, date: null, history: [] };
  });
}

/** Reads the block data: { file, blocks }. The P2-210 export wins over its design source. */
export function readBlocks(files = blocksFiles()) {
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    const j = readJSON(f);
    const blocks = Array.isArray(j) ? j : j.blocks;
    if (!Array.isArray(blocks)) throw new Error(`${rel(f)} has no blocks list`);
    return { file: rel(f), blocks };
  }
  throw new Error(`no block data: ${files.map(rel).join(' or ')}`);
}

export const zonesOf = (data) => (Array.isArray(data?.zones) ? data.zones : []);
export const zoneById = (data, id) => zonesOf(data).find((z) => z.id === id) || null;

/**
 * Rebuilds the zone list from the block data and keeps each zone's state, report, date and history. A final zone whose
 * block is gone, or whose tier or tiles changed, is refused without force (it was judged as another place).
 * Returns { data, added, removed, changed } or { error }.
 */
export function syncZones(current, blocks, { source, force = false, zoneMap = null } = {}) {
  let base;
  try { base = zonesFromBlocks(blocks); } catch (e) { return { error: e.message }; }
  const old = new Map(zonesOf(current).map((z) => [z.id, z]));
  const ids = new Set(base.map((z) => z.id));
  const removed = [...old.keys()].filter((id) => !ids.has(id));
  const added = base.filter((z) => !old.has(z.id)).map((z) => z.id);
  const changed = base.filter((z) => old.has(z.id) && (old.get(z.id).tier !== z.tier || old.get(z.id).tiles.join() !== z.tiles.join())).map((z) => z.id);
  const lostFinal = [...removed, ...changed].filter((id) => old.get(id)?.state === 'final');
  if (lostFinal.length && !force) return { error: `final zones whose block is gone or changed: ${lostFinal.join(', ')}. They were judged as other places. Use --force to drop them back (removed ones are dropped, changed ones go to blockout).` };
  const zones = base.map((z) => {
    const o = old.get(z.id);
    if (!o) return z;
    const keep = { state: STATES.includes(o.state) ? o.state : 'blockout', report: o.report ?? null, exam: o.exam ?? null, date: o.date ?? null, history: Array.isArray(o.history) ? o.history : [] };
    if (keep.state === 'final' && changed.includes(z.id)) return { ...z, history: [...keep.history, { at: new Date().toISOString(), to: 'blockout', why: 'its block changed in the block data (sync --force)' }] };
    return { ...z, ...keep };
  });
  // the district zones (P2-121): the building zones of the zone map, each with its building set; kept as they are when no map is given
  const districtZones = zoneMap ? districtZonesFromMap(zoneMap) : current?.districtZones;
  return { data: { _doc: DOC, source: source || current?.source || null, zones, ...(districtZones ? { districtZonesSource: ZONE_MAP_REL, districtZones } : {}) }, added, removed, changed };
}

export const ZONE_MAP_REL = 'harness/data/areas/zone_map.json';
export const zoneMapFile = () => H('data', 'areas', 'zone_map.json');

/** The district zones of the zone map (P2-121) as zones.json lists them: id, district, block, name, building set, archetype. */
export function districtZonesFromMap(map) {
  return (map?.zones || []).map((z) => ({ id: z.id, district: z.district, block: z.block ?? null, name: z.name, set: z.set, archetype: z.archetype }));
}

/** Problems of the district zone list against the zone map: [] when it lists exactly the map's zones. */
export function checkDistrictZones(data, zoneMap) {
  if (!zoneMap) return [];
  const want = districtZonesFromMap(zoneMap);
  const have = Array.isArray(data?.districtZones) ? data.districtZones : null;
  if (!have) return ['zones.json has no districtZones: the zone map has zones (run zones.mjs sync)'];
  const out = [];
  const byId = new Map(have.map((z) => [z.id, z]));
  for (const z of want) {
    const h = byId.get(z.id);
    if (!h) out.push(`${z.id} is a district zone of the zone map but not in zones.json (run zones.mjs sync)`);
    else if (h.set !== z.set || h.name !== z.name || h.district !== z.district || (h.block ?? null) !== z.block) out.push(`${z.id}: zones.json differs from the zone map (run zones.mjs sync)`);
  }
  for (const h of have) if (!want.some((z) => z.id === h.id)) out.push(`${h.id} is a district zone in zones.json but not in the zone map`);
  return out;
}

export const DOC = 'Zone states (P2-138) and the district zones (P2-121: `districtZones`, the building zones of harness/data/areas/zone_map.json, each with its building set of the district bible; sync copies them from the zone map). One row per block of the final map: blockout or final. Written only by node harness/bin/zones.mjs (sync, final, blockout); final needs a passing judge report from a judge whose last exam passed. report: the judge report that made it final; exam: the date of that passing exam; date: when it became final.';

/** Problems of a zone list against the block data: [] when they match and every state is valid. */
export function checkZones(data, blocks) {
  const out = [];
  let base;
  try { base = zonesFromBlocks(blocks); } catch (e) { return [e.message]; }
  const have = new Map(zonesOf(data).map((z) => [z.id, z]));
  for (const b of base) {
    const z = have.get(b.id);
    if (!z) { out.push(`${b.id} is a block but not a zone (run zones.mjs sync)`); continue; }
    if (z.tier !== b.tier) out.push(`${b.id}: tier ${z.tier} in zones.json, ${b.tier} in the block data`);
    if ((z.tiles || []).join() !== b.tiles.join()) out.push(`${b.id}: tiles differ from the block data`);
  }
  for (const z of zonesOf(data)) {
    if (!base.some((b) => b.id === z.id)) out.push(`${z.id} is a zone but not a block`);
    if (!STATES.includes(z.state)) out.push(`${z.id}: state ${z.state} is not blockout or final`);
    if (z.state === 'final' && (!z.report || !z.exam || !z.date)) out.push(`${z.id} is final without a judge report, exam and date`);
    if (z.state === 'blockout' && z.report) out.push(`${z.id} is blockout but still names a judge report`);
  }
  return out;
}

/** The run of the exam file that counts (the last), or null. */
export function lastExam(exam) {
  if (!exam || typeof exam !== 'object') return null;
  if (Array.isArray(exam.runs)) return exam.runs.length ? exam.runs[exam.runs.length - 1] : null;
  return exam;
}

/**
 * Whether the judge's last exam counts: { ok, reason, at }. `hashOf(repoPath)` gives a file's sha256 now (null when
 * missing). The exam must have passed and every file it was taken against (look-judge.md at least) must be unchanged.
 */
export function examStatus(exam, hashOf) {
  const run = lastExam(exam);
  if (!run) return { ok: false, reason: `the judge has not taken its entrance exam (harness/data/judge_exam.json has no run; ${JUDGE_TASKS.exam} builds it)` };
  const at = run.at || null;
  const passed = run.passed === true || run.verdict === 'pass';
  if (!passed) return { ok: false, at, reason: `the judge's last exam (${at || 'no date'}) failed${run.reason ? `: ${run.reason}` : ''}. Its verdicts do not count until a rerun passes (judge.mjs exam, ${JUDGE_TASKS.exam})` };
  if (!at || !Number.isFinite(Date.parse(at))) return { ok: false, reason: 'the last exam run has no date (at)' };
  const inputs = run.inputs && typeof run.inputs === 'object' ? run.inputs : {};
  if (!inputs[JUDGE_AGENT_REL]) return { ok: false, at, reason: `the last exam does not record which judge it examined (inputs["${JUDGE_AGENT_REL}"] sha256 missing)` };
  for (const [p, sha] of Object.entries(inputs)) {
    const now = hashOf(p);
    if (now !== sha) return { ok: false, at, reason: `${p} ${now ? 'changed' : 'is gone'} since the last exam (${at}): the exam reruns whenever look-judge.md or the rule digest changes (judge.mjs exam)` };
  }
  return { ok: true, at, reason: null };
}

/** The newest judge report of a zone from [{ file, data }] (by `at`, then by file name), or null. */
export function newestReport(reports) {
  const t = (r) => { const v = Date.parse(r.data?.at); return Number.isFinite(v) ? v : -Infinity; };
  return [...(reports || [])].sort((a, b) => t(b) - t(a) || String(b.file).localeCompare(String(a.file)))[0] || null;
}

/**
 * Why a report cannot make its zone final for the blending rule (owner 2026-11-17), or null: it must hold the boundary
 * views with every neighbour and the drives across every transition belt the zone touches (judge.mjs writes both lists,
 * empty when there are none), and every one of them must pass. A view or drive that was not shot does not pass.
 */
export function blendRefusal(report) {
  if (!Array.isArray(report?.boundaries) || !Array.isArray(report?.transitions)) return 'has no boundary views or transition drives (a report of judge.mjs record holds both lists)';
  const b = report.boundaries.filter((x) => x?.pass !== true);
  if (b.length) return `has a failing boundary view: ${b.map((x) => `${x.id ?? '?'} with ${x.neighbour ?? '?'}${x.note ? ` (${x.note})` : ''}`).join('; ')}`;
  const t = report.transitions.filter((x) => x?.pass !== true);
  if (t.length) return `has a failing transition drive: ${t.map((x) => `${x.id ?? '?'} ${x.from ?? '?'} to ${x.to ?? '?'}${x.note ? ` (${x.note})` : ''}`).join('; ')}`;
  return null;
}

/**
 * Why `final <zone>` is refused, or null when it may go ahead. `ctx`: { data (zones.json), id, judge: { agent, tool }
 * (do the files exist), exam (judge_exam.json or null), reports ([{ file, data }] of the zone), hashOf }.
 */
export function finalRefusal({ data, id, judge, exam, reports, hashOf }) {
  const z = zoneById(data, id);
  if (!z) {
    const c = closeMatches(id, zonesOf(data).map((x) => x.id), 3);
    return `No zone ${id}. The zones are the ${zonesOf(data).length} blocks of the block data${c.length ? ` (close: ${c.join(', ')})` : ''}. Ground outside a block is drive-through or backdrop and never becomes final as a walkable zone.`;
  }
  if (z.state === 'final') return `${id} is already final (report ${z.report}, ${String(z.date).slice(0, 10)}).`;
  if (!judge?.agent || !judge?.tool) return `Refused: the look judge does not exist yet. ${JUDGE_TASKS.judge} builds it (${JUDGE_AGENT_REL}, harness/bin/judge.mjs) and ${JUDGE_TASKS.exam} its entrance exam (harness/data/judge_exam.json). Until both are done no zone becomes final; ${id} stays blockout.`;
  if (!exam) return `Refused: the judge has not taken its entrance exam (harness/data/judge_exam.json is missing; ${JUDGE_TASKS.exam} builds it). ${id} stays blockout.`;
  const ex = examStatus(exam, hashOf);
  if (!ex.ok) return `Refused: ${ex.reason}. ${id} stays blockout.`;
  const r = newestReport(reports);
  if (!r) return `Refused: no judge report for ${id} in harness/data/judge/${id}/ (node harness/bin/judge.mjs ${id} builds the blind packet; the judge writes the report). ${id} stays blockout.`;
  if (r.data?.zone !== id) return `Refused: the newest report ${r.file} is for zone ${r.data?.zone ?? '(none)'}, not ${id}.`;
  if (r.data?.verdict !== 'final') {
    const why = Array.isArray(r.data?.reasons) && r.data.reasons.length ? `: ${r.data.reasons.slice(0, 3).join('; ')}` : '';
    return `Refused: the newest judge report ${r.file} says ${r.data?.verdict ?? 'nothing'}, not final${why}. ${id} stays blockout.`;
  }
  if (r.data?.judgeScope?.id && r.data.judgeScope.id !== 'zone') return `Refused: the newest judge report ${r.file} judged the ${r.data.judgeScope.id} scope only (judge.mjs --scope, P2-429), not the whole zone. Run node harness/bin/judge.mjs ${id} --shoot for a zone-wide report. ${id} stays blockout.`;
  const blend = blendRefusal(r.data);
  if (blend) return `Refused: the newest judge report ${r.file} ${blend}. ${id} stays blockout.`;
  const rAt = Date.parse(r.data?.at);
  if (!Number.isFinite(rAt)) return `Refused: the report ${r.file} has no date (at).`;
  if (rAt < Date.parse(ex.at)) return `Refused: the report ${r.file} (${r.data.at}) is older than the exam that passed (${ex.at}): it came from a judge that was not examined. Run the judge on ${id} again.`;
  return null;
}

/** Marks a zone final (after finalRefusal returned null). Returns the new data. */
export function markFinal(data, id, { report, exam, at }) {
  return { ...data, zones: zonesOf(data).map((z) => (z.id === id ? { ...z, state: 'final', report, exam, date: at, history: [...(z.history || []), { at, to: 'final', report }] } : z)) };
}

/** Sends a final zone back to blockout. Returns { data } or { error }. */
export function markBlockout(data, id, { reason, at }) {
  const z = zoneById(data, id);
  if (!z) return { error: `No zone ${id}.` };
  if (z.state === 'blockout') return { error: `${id} is already blockout.` };
  const why = reason && reason !== true ? String(reason).trim() : '';
  if (!why) return { error: 'blockout needs --reason "...": why the zone is no longer final' };
  return { data: { ...data, zones: zonesOf(data).map((x) => (x.id === id ? { ...x, state: 'blockout', report: null, exam: null, date: null, history: [...(x.history || []), { at, to: 'blockout', why, report: x.report }] } : x)) } };
}

/** { id: state } of every zone (what shots, reels and the play copy read). */
export function zoneStates(data) {
  return Object.fromEntries(zonesOf(data).map((z) => [z.id, z.state]));
}

/** Counts by state and tier: { total, final, blockout, byTier: { walkable: { final, blockout } ... }, finalIds }. */
export function zoneCounts(data) {
  const byTier = Object.fromEntries(TIERS.map((t) => [t, { final: 0, blockout: 0 }]));
  let final = 0;
  const finalIds = [];
  for (const z of zonesOf(data)) {
    const s = z.state === 'final' ? 'final' : 'blockout';
    if (s === 'final') { final++; finalIds.push(z.id); }
    if (byTier[z.tier]) byTier[z.tier][s]++;
  }
  return { total: zonesOf(data).length, final, blockout: zonesOf(data).length - final, byTier, finalIds };
}

/** One plain line about a zone for shot and reel logs: "PD-01 Red Fort crossing (walkable): blockout, not the final look". */
export function zoneLine(data, id) {
  const z = zoneById(data, id);
  if (!z) return null;
  return `${z.id} ${z.name} (${z.tier}): ${z.state === 'final' ? `final since ${String(z.date).slice(0, 10)} (judge report ${z.report})` : 'blockout, not the final look'}`;
}

/** What the dashboard map draws: the tiles of each zone with its state, plus the counts. Small on purpose. */
export function zonesView(data) {
  const zones = zonesOf(data).map((z) => ({ id: z.id, name: z.name, district: z.district, tier: z.tier, state: z.state === 'final' ? 'final' : 'blockout', date: z.date || null, tiles: z.tiles || [] }));
  return { counts: zoneCounts(data), zones };
}

/**
 * The dashboard's zone map (Map health tab): zonesView plus the map edge polygon (harness/design/map/roads/edge.json, game
 * km, x east and y north; block tiles are 250 m, x east and z south). Read again only when a file changes. Null without
 * zones.json.
 */
const dashCache = { key: '', v: null };
export function dashboardZones(file = zonesFile(), edgeFile = H('design', 'map', 'roads', 'edge.json')) {
  const mt = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const key = `${mt(file)}|${mt(edgeFile)}|${file}`;
  if (key === dashCache.key) return dashCache.v;
  const data = readZones(file);
  let edge = null;
  try { const e = JSON.parse(fs.readFileSync(edgeFile, 'utf8')); if (Array.isArray(e.polygon)) edge = e.polygon; } catch { /* no edge: tiles only */ }
  dashCache.key = key;
  dashCache.v = data ? { ...zonesView(data), edge, tileM: 250 } : null;
  return dashCache.v;
}

/** The zone file of a checkout, or null when it does not exist or does not parse. */
export function readZones(file = zonesFile()) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// ---------- CLI ----------

const USAGE = `usage: node harness/bin/zones.mjs <command>
  list [--state blockout|final] [--tier walkable|set|strip]   every zone with its state
  show <zone>                     one zone, its judge report and its history
  check                           zones.json matches the block data, every state is valid (exit 1 otherwise)
  sync [--force]                  rebuild zones.json from the block data; states, reports and history are kept
  final <zone>                    refused without a passing judge report from a judge whose last exam passed (P2-136, P2-139)
  blockout <zone> --reason "..."  send a final zone back to blockout, recorded in its history
  --help                          this text`;

const FLAGS = { list: ['state', 'tier'], show: [], check: [], sync: ['force'], final: [], blockout: ['reason'] };
const ARGC = { list: 0, show: 1, check: 0, sync: 0, final: 1, blockout: 1 };

const sha256 = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };
/** An exam input's hash now (P2-139): a repo file's sha256, or for "digest:<type>:<role>" the hash of that rule digest as
 * the brief renders it from rules.json and brief_digest.json (the exam reruns when the digest changes, not on any new
 * rule row elsewhere). null when missing. */
export function inputHash(p) {
  const m = /^digest:([\w-]+):([\w-]+)$/.exec(String(p));
  if (!m) return sha256(R(p));
  try { return renderDigest(readJSON(H('data', 'rules.json')), readJSON(H('data', 'brief_digest.json'), { lines: [] }), m[1], m[2]).hash; } catch { return null; }
}

function readReports(id) {
  const dir = reportDir(id);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ file: rel(path.join(dir, f)), data: readJSON(path.join(dir, f), null) })).filter((r) => r.data);
}

function main(argv) {
  const args = parseArgs(argv, { booleans: ['force', 'help'] });
  const fail = (text, code = 2) => { (code === 2 ? console.error : console.log)(text); return code; };
  if (args.help || args.h || argv.length === 0) { console.log(USAGE); return argv.length === 0 ? 2 : 0; }
  const [cmd, ...pos] = args._;
  if (!FLAGS[cmd]) return fail(`unknown command ${cmd ?? '(none)'}\n\n${USAGE}`);
  const bad = Object.keys(args).filter((k) => k !== '_' && !FLAGS[cmd].includes(k));
  if (bad.length) return fail(`unknown flag ${bad.map((k) => `--${k}`).join(' ')} for ${cmd}\n\n${USAGE}`);
  if (pos.length !== ARGC[cmd]) return fail(`${cmd} takes ${ARGC[cmd] ? 'one zone id' : 'no zone id'}\n\n${USAGE}`);
  const at = new Date().toISOString();

  if (cmd === 'sync') {
    const { file, blocks } = readBlocks();
    const r = syncZones(readZones(), blocks, { source: file, force: !!args.force, zoneMap: readJSON(zoneMapFile(), null) });
    if (r.error) return fail(`zones sync refused: ${r.error}`, 1);
    writeJSON(zonesFile(), r.data);
    const c = zoneCounts(r.data);
    console.log(`zones.json: ${c.total} zones from ${file} (${c.final} final, ${c.blockout} blockout); added ${r.added.length}, removed ${r.removed.length}${r.removed.length ? ` (${r.removed.join(', ')})` : ''}, changed ${r.changed.length}${r.data.districtZones ? `; ${r.data.districtZones.length} district zones from ${ZONE_MAP_REL}` : ''}`);
    return 0;
  }
  const data = readZones();
  if (!data) return fail('harness/data/zones.json is missing or broken: run node harness/bin/zones.mjs sync', 1);

  if (cmd === 'check') {
    const { file, blocks } = readBlocks();
    const p = [...checkZones(data, blocks), ...checkDistrictZones(data, readJSON(zoneMapFile(), null))];
    const c = zoneCounts(data);
    if (p.length) { console.log(`zones check: ${p.length} problems against ${file}\n${p.map((x) => '  ' + x).join('\n')}`); return 1; }
    console.log(`zones check: ok, ${c.total} zones match ${file} (${c.final} final, ${c.blockout} blockout)${data.districtZones ? `; ${data.districtZones.length} district zones match ${ZONE_MAP_REL}` : ''}`);
    return 0;
  }
  if (cmd === 'list') {
    if (args.state !== undefined && !STATES.includes(args.state)) return fail(`--state is blockout or final\n\n${USAGE}`);
    if (args.tier !== undefined && !TIERS.includes(args.tier)) return fail(`--tier is walkable, set or strip\n\n${USAGE}`);
    const rows = zonesOf(data).filter((z) => (!args.state || z.state === args.state) && (!args.tier || z.tier === args.tier));
    const c = zoneCounts(data);
    console.log(`${c.total} zones: ${c.final} final, ${c.blockout} blockout${rows.length !== c.total ? ` (${rows.length} listed)` : ''}`);
    for (const z of rows) console.log(`  ${z.id.padEnd(6)} ${z.state.padEnd(8)} ${z.tier.padEnd(8)} ${z.name}${z.state === 'final' ? `  (${String(z.date).slice(0, 10)}, ${z.report})` : ''}`);
    return 0;
  }
  const id = pos[0];
  if (cmd === 'show') {
    const z = zoneById(data, id);
    if (!z) return fail(finalRefusal({ data, id }), 1);
    console.log(zoneLine(data, id));
    console.log(`  district ${z.district}, tiles ${z.tiles.join(' ')}`);
    const reports = readReports(id);
    console.log(`  judge reports: ${reports.length ? reports.map((r) => `${r.file} (${r.data.verdict})`).join(', ') : 'none'}`);
    for (const h of z.history || []) console.log(`  ${h.at.slice(0, 16)} -> ${h.to}${h.why ? `: ${h.why}` : ''}${h.report ? ` (${h.report})` : ''}`);
    return 0;
  }
  if (cmd === 'final') {
    const judge = { agent: fs.existsSync(R(JUDGE_AGENT_REL)), tool: fs.existsSync(H('bin', 'judge.mjs')) };
    const exam = readJSON(examFile(), null);
    const reports = readReports(id);
    const no = finalRefusal({ data, id, judge, exam, reports, hashOf: inputHash });
    if (no) return fail(no, 1);
    const report = newestReport(reports);
    writeJSON(zonesFile(), markFinal(data, id, { report: report.file, exam: examStatus(exam, inputHash).at, at }));
    console.log(`${id} is final: ${report.file}`);
    return 0;
  }
  if (cmd === 'blockout') {
    const r = markBlockout(data, id, { reason: args.reason, at });
    if (r.error) return fail(r.error, 1);
    writeJSON(zonesFile(), r.data);
    console.log(`${id} is blockout again: ${args.reason}`);
    return 0;
  }
  return 2;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
