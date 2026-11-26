#!/usr/bin/env node
// Layout study gate (P2-147, system audit S15): `task.mjs start` refuses an area or landmark task (by its template type,
// harness/data/accept_templates.json) unless every zone it works in has
//   1. a layout study harness/design/areas/<area>_layout.md with its facts file <area>_layout_facts.json (checkable
//      facts the zone-fit check loads: tools/bake/areas/zonefit_io.mjs, tools/bake/sources/areastage.ts),
//   2. a blueprint harness/data/blueprints/<area>.json,
//   3. target frames in harness/data/target_board.json: at least one frame in every light (day, dusk, night) of the board
//      entries that name the zone or its areas.
// A blueprint may hold zone places: a top-level object with a `zone` field (golden for PD-01, pd02 for PD-02: the zone
// study's plots, sightlines and counts, P2-158 and P2-366). The status names the place of each zone and the board
// entries its frames come from; neither is required for READY (a zone study adds its place).
// A zone is a block zone of the final map (harness/data/zones.json, e.g. PD-01) or a drawn area (harness/data/areas/
// areas.geojson id, e.g. cp_inner_circle). A block zone maps to drawn areas through the facts files' `zones` lists and the
// target board entries' `areas`. A task names its zones with `task.mjs start <id> --zone <ids>` (kept on the task as
// `zones`); without that, block zone ids and drawn area ids in its title count. Override: `--force-study "reason"`
// (recorded on the task as `forcedStudy`, journaled), for an area task that is not about one zone (an interior kit, the
// backdrop ring) or a deliberate exception. Facts file format: harness/design/areas/LAYOUT_SUMMARY.md "Checkable facts".
//
// usage: node harness/bin/studygate.mjs <command>
//   status [<zone, area or task id> ...] [--json]   what each zone has and lacks (default: every zone a facts file
//                                                   or the target board names); exit 0
//   check                                           every facts file is valid (exit 1 otherwise)
//   --help                                          this text
// A wrong flag or command prints this text and exits 2. Pure logic plus a small CLI; node built-ins and harness/bin only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';

// The target board lookups of tools/benchmark/target.mjs, kept here so task.mjs needs nothing outside harness/bin (a copy
// of harness/bin alone must run it; studygate.test.mjs keeps them equal to target.mjs).
export const LIGHTS = ['day', 'dusk', 'night'];
export const entriesOfZone = (board, zoneId) => (board?.districts || []).filter((e) => (e.zones || []).includes(zoneId));
export const entriesOfArea = (board, area) => (area ? (board?.districts || []).filter((e) => (e.areas || []).includes(area)) : []);

export const USAGE = `usage: node harness/bin/studygate.mjs <command>
  status [<zone, area or task id> ...] [--json]   what each zone has and lacks (layout study, facts, blueprint, target frames)
  check                                           every layout facts file is valid (exit 1 otherwise)
  --help                                          this text
The gate itself runs in: node harness/bin/task.mjs start <id> [--zone <zone or area ids>] [--force-study "reason"]`;

/** Template types (accept_templates.json `types`) whose tasks need a complete layout study to start. */
export const GATED_TYPES = ['area', 'landmark'];
/** Check kinds of a fact; the same list as FACT_KINDS of tools/bake/areas/zonefit.ts (a test keeps them equal). */
export const FACT_KINDS = ['only_kits', 'no_types', 'max_floors', 'no_props', 'only_species', 'no_species'];
/** A block zone id of the final map: two letters, a dash, an optional letter and one or two digits (PD-01, PD-S1, RL-H1). */
const ZONE_RE = /\b[A-Z]{2}-[A-Z]?\d{1,2}\b/g;

export const studyPath = (area) => `harness/design/areas/${area}_layout.md`;
export const factsPath = (area) => `harness/design/areas/${area}_layout_facts.json`;
export const blueprintPath = (area) => `harness/data/blueprints/${area}.json`;

/** Problems of a facts file itself (the rules of checkFactsFile in zonefit.ts, plus the file name and `zones`). */
export function factsProblems(f, area, areaIds = null) {
  const out = [];
  if (!f || typeof f !== 'object') return ['not a JSON object'];
  if (f.area !== area) out.push(`area is "${f.area}", the file name says ${area}`);
  if (areaIds && !areaIds.has(f.area)) out.push(`area ${f.area} is no drawn area of harness/data/areas/areas.geojson`);
  if (typeof f.study !== 'string' || !f.study.endsWith('_layout.md')) out.push('study must name the layout study file');
  if (f.zones !== undefined && (!Array.isArray(f.zones) || f.zones.some((z) => typeof z !== 'string' || !z.match(/^[A-Z]{2}-[A-Z]?\d{1,2}$/)))) out.push('zones must be a list of block zone ids like PD-01');
  const facts = Array.isArray(f.facts) ? f.facts : [];
  if (!facts.length) out.push('no facts');
  const seen = new Set();
  for (const fact of facts) {
    if (!fact?.id || seen.has(fact.id)) out.push(`fact id "${fact?.id}" is missing or twice`);
    seen.add(fact?.id);
    if (!fact?.text || String(fact.text).length < 12 || !fact.source) out.push(`fact ${fact?.id} needs its text and its source`);
    if (fact?.check !== null && !FACT_KINDS.includes(fact?.check?.kind)) out.push(`fact ${fact?.id} has an unknown check kind (null, or one of ${FACT_KINDS.join(', ')})`);
  }
  return out;
}

const readJSONFile = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

/**
 * What the gate reads, from a repo root: { areaIds, zoneIds, studies, facts: {area: {file, problems}}, blueprints:
 * {area: {problems}}, board }. Missing files give empty parts (a repo without a target board has no frames).
 */
export function loadStudyContext(root = ROOT) {
  const p = (...x) => path.join(root, ...x);
  const geo = readJSONFile(p('harness', 'data', 'areas', 'areas.geojson'));
  const geoIds = new Set((geo?.features || []).map((f) => f?.properties?.id).filter(Boolean));
  const zonesJson = readJSONFile(p('harness', 'data', 'zones.json'));
  const zoneIds = new Set((zonesJson?.zones || []).map((z) => z.id));
  const board = readJSONFile(p('harness', 'data', 'target_board.json'));
  for (const e of board?.districts || []) for (const z of e.zones || []) zoneIds.add(z);
  const dir = p('harness', 'design', 'areas');
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  const studies = new Set(names.filter((n) => n.endsWith('_layout.md')).map((n) => n.slice(0, -'_layout.md'.length)));
  const facts = {};
  for (const n of names.filter((x) => x.endsWith('_layout_facts.json'))) {
    const area = n.slice(0, -'_layout_facts.json'.length);
    const file = readJSONFile(path.join(dir, n));
    facts[area] = { file, problems: file ? factsProblems(file, area, geoIds.size ? geoIds : null) : ['not valid JSON'] };
    for (const z of file?.zones || []) zoneIds.add(z);
  }
  const bdir = p('harness', 'data', 'blueprints');
  const blueprints = {};
  if (fs.existsSync(bdir)) for (const n of fs.readdirSync(bdir).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
    const area = n.slice(0, -5);
    const bp = readJSONFile(path.join(bdir, n));
    const problems = [];
    if (!bp) problems.push('not valid JSON');
    else {
      if (bp.area !== area) problems.push(`area is "${bp.area}", the file name says ${area}`);
      // the format of tools/bake/areas/blueprints.ts: blocks is a list; an open-ground area may draw only clear rings
      if (!Array.isArray(bp.blocks)) problems.push('blocks must be a list');
      else if (!bp.blocks.length && !(bp.clear || []).length && !Object.keys(bp.restyle || {}).length) problems.push('draws nothing (no blocks, clear rings or restyle)');
    }
    blueprints[area] = { problems, places: placesOf(bp) };
  }
  const areaIds = new Set([...geoIds, ...studies, ...Object.keys(facts)]);
  return { areaIds, zoneIds, studies, facts, blueprints, board };
}

/** The zone places of a parsed blueprint: { zoneId: place key } for every top-level object with a `zone` string. */
export function placesOf(bp) {
  const out = {};
  if (!bp || typeof bp !== 'object') return out;
  for (const [k, v] of Object.entries(bp)) if (!k.startsWith('_') && v && typeof v === 'object' && !Array.isArray(v) && typeof v.zone === 'string' && v.zone) out[v.zone] = k;
  return out;
}

/** Block zone ids and drawn area ids named in a text (whole words). */
export function namedZones(text, ctx) {
  const s = String(text || '');
  const out = [];
  for (const m of s.match(ZONE_RE) || []) if (ctx.zoneIds.has(m) && !out.includes(m)) out.push(m);
  for (const a of ctx.areaIds) if (new RegExp(`(^|[^a-z0-9_])${a}([^a-z0-9_]|$)`).test(s) && !out.includes(a)) out.push(a);
  return out;
}

/** The zones a task works in: `--zone` (comma list) when given, else its `zones`/`zone`/`area` fields, else its title. */
export function zonesOfTask(t, ctx, zoneArg = undefined) {
  const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => String(x).trim()).filter(Boolean);
  if (zoneArg !== undefined && zoneArg !== null && zoneArg !== true) return { zones: [...new Set(list(zoneArg))], from: '--zone' };
  const fields = [...list(t?.zones), ...list(t?.zone), ...list(t?.area)];
  if (fields.length) return { zones: [...new Set(fields)], from: 'task' };
  return { zones: namedZones(t?.title, ctx), from: 'title' };
}

/** A zone or area id to { kind: 'zone' | 'area' | 'unknown', areas, zones } (the drawn areas it covers, its block zones). */
export function resolveZone(id, ctx) {
  const isArea = ctx.areaIds.has(id);
  const isZone = ctx.zoneIds.has(id);
  if (isArea) {
    const zones = [...(ctx.facts[id]?.file?.zones || [])];
    return { kind: 'area', areas: [id], zones };
  }
  if (isZone) {
    const areas = new Set();
    for (const [a, f] of Object.entries(ctx.facts)) if ((f.file?.zones || []).includes(id)) areas.add(a);
    for (const e of entriesOfZone(ctx.board, id)) for (const a of e.areas || []) areas.add(a);
    return { kind: 'zone', areas: [...areas].sort(), zones: [id] };
  }
  return { kind: 'unknown', areas: [], zones: [] };
}

/**
 * One area's study, facts and blueprint: { area, study, facts, factCount, blueprint, places: [{zone, place}], missing:
 * [text] }. `zones`: the block zones asked about (their places only); none: every place of the blueprint.
 */
export function areaParts(area, ctx, zones = null) {
  const missing = [];
  const study = ctx.studies.has(area);
  if (!study) missing.push(`layout study ${studyPath(area)}`);
  const f = ctx.facts[area];
  const facts = !!f && !f.problems.length;
  if (!f) missing.push(`facts file ${factsPath(area)}`);
  else if (f.problems.length) missing.push(`a valid facts file ${factsPath(area)} (${f.problems[0]})`);
  const b = ctx.blueprints[area];
  const blueprint = !!b && !b.problems.length;
  if (!b) missing.push(`blueprint ${blueprintPath(area)}`);
  else if (b.problems.length) missing.push(`a valid blueprint ${blueprintPath(area)} (${b.problems[0]})`);
  const all = Object.entries(b?.places || {}).map(([zone, place]) => ({ zone, place }));
  const places = zones && zones.length ? all.filter((x) => zones.includes(x.zone)) : all;
  return { area, study, facts, factCount: f?.file?.facts?.length || 0, blueprint, places, missing };
}

/** Frames per light of the board entries naming the zones or areas: { entries: [id], perLight: {day: n, ...}, missingLights }. */
export function targetFrames(zones, areas, board) {
  const entries = new Map();
  for (const z of zones) for (const e of entriesOfZone(board, z)) entries.set(e.id, e);
  for (const a of areas) for (const e of entriesOfArea(board, a)) entries.set(e.id, e);
  const lights = Array.isArray(board?.lights) && board.lights.length ? board.lights : LIGHTS;
  const perLight = {};
  for (const l of lights) perLight[l] = [...entries.values()].reduce((n, e) => n + (e.lights?.[l]?.frames?.length || 0), 0);
  return { entries: [...entries.keys()], perLight, missingLights: lights.filter((l) => !perLight[l]) };
}

/** The whole status of one zone or area id: { id, kind, areas, zones, parts: [areaParts], frames, missing: [text], ok }. */
export function zoneStatus(id, ctx) {
  const r = resolveZone(id, ctx);
  const missing = [];
  if (r.kind === 'unknown') missing.push(`a known zone: ${id} is neither a block zone of harness/data/zones.json nor a drawn area`);
  else if (!r.areas.length) missing.push(`a layout study that covers ${id} (no facts file lists it in its zones and no target board entry names an area for it)`);
  const parts = r.areas.map((a) => areaParts(a, ctx, r.kind === 'zone' ? r.zones : null));
  for (const p of parts) for (const m of p.missing) missing.push(`${p.area}: ${m}`);
  const frames = targetFrames(r.zones, r.areas, ctx.board);
  if (r.kind !== 'unknown') {
    if (!ctx.board) missing.push('target frames: harness/data/target_board.json is missing');
    else if (!frames.entries.length) missing.push(`target frames: no target board entry names ${[...new Set([...r.zones, ...r.areas])].join(' or ')}`);
    else if (frames.missingLights.length) missing.push(`target frames for ${frames.missingLights.join(', ')} (board entries ${frames.entries.join(', ')})`);
  }
  return { id, kind: r.kind, areas: r.areas, zones: r.zones, parts, frames, missing, ok: missing.length === 0 };
}

/** One line per zone for a refusal or the status command. */
export function statusLine(s) {
  const frames = s.frames.entries.length ? Object.entries(s.frames.perLight).map(([l, n]) => `${l} ${n}`).join(', ') : 'none';
  const place = (p) => ((p.places || []).length ? `, place ${p.places.map((x) => (s.kind === 'zone' ? x.place : `${x.place} (${x.zone})`)).join(', ')}` : '');
  const parts = s.parts.map((p) => `${p.area} (study ${p.study ? 'ok' : 'MISSING'}, facts ${p.facts ? p.factCount : 'MISSING'}, blueprint ${p.blueprint ? 'ok' : 'MISSING'}${place(p)})`).join('; ');
  const from = s.frames.entries.length ? ` from ${s.frames.entries.join(', ')}` : '';
  return `${s.id} [${s.kind}${s.zones.length && s.kind === 'area' ? ` in ${s.zones.join(', ')}` : ''}]: ${parts || 'no drawn area'}; target frames ${frames}${from}: ${s.ok ? 'READY' : `missing ${s.missing.join('; ')}`}`;
}

/**
 * The gate of `task.mjs start`. Returns { gated: false } for other task types and resumed tasks (status doing);
 * { gated: true, ok: true, zones, from, statuses } when every zone is complete; { gated: true, ok: true, forced: {reason,
 * zones, missing} } when --force-study overrides a refusal; { error, exit } otherwise (exit 2 for a bad flag, 1 for a refusal).
 */
export function studyGate(t, ctx, { zone, force } = {}) {
  if (!GATED_TYPES.includes(t?.type) || t?.status === 'doing') return { gated: false };
  if (zone === true) return { error: `--zone needs ids: --zone <block zone or drawn area id>[,...]`, exit: 2 };
  if (force === true) return { error: `--force-study needs a reason: --force-study "why ${t.id} may start without a complete layout study"`, exit: 2 };
  const { zones, from } = zonesOfTask(t, ctx, zone);
  const reason = force ? String(force) : null;
  const how = 'Write what is missing first (P2-147: the layout study and its facts file, the blueprint, the target frames; harness/design/areas/LAYOUT_SUMMARY.md "Checkable facts"), or override with --force-study "reason" (recorded on the task and journaled).';
  if (!zones.length) {
    const missing = ['the zone: the task names no block zone or drawn area'];
    if (reason) return { gated: true, ok: true, zones: [], from, statuses: [], forced: { reason, zones: [], missing } };
    return { exit: 1, error: `start ${t.id} refused: a ${t.type} task starts only in a zone with a layout study, a blueprint and target frames (P2-147), and this task names no zone. Name it: task.mjs start ${t.id} --zone <block zone or drawn area id>[,...] (studied areas: ${[...ctx.studies].sort().join(', ') || 'none'}), or --force-study "reason" when the task is not about one zone.` };
  }
  const statuses = zones.map((z) => zoneStatus(z, ctx));
  const bad = statuses.filter((s) => !s.ok);
  if (!bad.length) return { gated: true, ok: true, zones, from, statuses };
  if (reason) return { gated: true, ok: true, zones, from, statuses, forced: { reason, zones, missing: bad.flatMap((s) => s.missing.map((m) => `${s.id}: ${m}`)) } };
  return { exit: 1, error: [`start ${t.id} refused: a ${t.type} task starts only in a zone with a layout study, a blueprint and target frames (P2-147). Zones (from ${from}):`, ...statuses.map((s) => `  ${statusLine(s)}`), how].join('\n') };
}

// ------------------------------------------------------------------ CLI

function main(argv) {
  const args = parseArgs(argv, { booleans: ['json'] });
  const cmd = args._[0];
  const rest = { ...args, _: args._.slice(1) };
  if (args.help || args.h || cmd === 'help' || cmd === '-h') { console.log(USAGE); return 0; }
  if (cmd === 'check') {
    const r = checkCliArgs({ ...rest, _: rest._ }, [], USAGE);
    if (r.exit !== null) { console.log(r.text); return r.exit; }
    const ctx = loadStudyContext();
    const files = Object.entries(ctx.facts);
    const bad = files.filter(([, f]) => f.problems.length);
    for (const [a, f] of files) console.log(`${factsPath(a)}: ${f.problems.length ? `BAD ${f.problems.join('; ')}` : `ok, ${f.file.facts.length} facts (${f.file.facts.filter((x) => x.check).length} with a check), zones ${(f.file.zones || []).join(', ') || 'none'}`}`);
    const noFacts = [...ctx.studies].filter((a) => !ctx.facts[a]);
    for (const a of noFacts) console.log(`${studyPath(a)}: no facts file ${factsPath(a)}`);
    console.log(`${files.length} facts files, ${bad.length} bad; ${noFacts.length} layout studies without a facts file`);
    return bad.length || noFacts.length ? 1 : 0;
  }
  if (cmd === 'status') {
    const r = checkCliArgs({ ...rest, _: [] }, ['json'], USAGE);
    if (r.exit !== null) { console.log(r.text); return r.exit; }
    const ctx = loadStudyContext();
    let ids = rest._.map(String);
    if (ids.some((x) => /^P\d+-\d+$/.test(x))) {
      const b = readJSONFile(path.join(ROOT, 'harness', 'state', 'backlog.json'));
      ids = ids.flatMap((x) => { if (!/^P\d+-\d+$/.test(x)) return [x]; const t = b?.tasks?.find((y) => y.id === x); if (!t) { console.log(`no task ${x}`); return []; } const z = zonesOfTask(t, ctx); console.log(`${x} (${t.type || 'no type'}${GATED_TYPES.includes(t.type) ? ', gated' : ', not gated'}): zones from ${z.from}: ${z.zones.join(', ') || 'none'}`); return z.zones; });
    }
    if (!ids.length) {
      const all = new Set();
      for (const f of Object.values(ctx.facts)) for (const z of f.file?.zones || []) all.add(z);
      for (const e of ctx.board?.districts || []) for (const z of e.zones || []) all.add(z);
      ids = [...all].sort();
    }
    const out = ids.map((id) => zoneStatus(id, ctx));
    if (args.json) console.log(JSON.stringify(out.map((s) => ({ id: s.id, kind: s.kind, areas: s.areas, zones: s.zones, places: s.parts.flatMap((p) => p.places.map((x) => ({ area: p.area, ...x }))), frames: s.frames, missing: s.missing, ok: s.ok })), null, 1));
    else { for (const s of out) console.log(statusLine(s)); console.log(`${out.filter((s) => s.ok).length} of ${out.length} zones ready for area and landmark work`); }
    return 0;
  }
  console.log(`${cmd ? `unknown command ${cmd}` : 'no command'}\n\n${USAGE}`);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
