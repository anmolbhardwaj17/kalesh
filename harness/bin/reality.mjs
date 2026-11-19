#!/usr/bin/env node
// Reality match (P2-069, harness/design/REALITY_MATCH.md): the object catalog, the shot jobs, the sheets, the scores and
// the owner's redo requests. Never touches the backlog: the orchestrator reads `requests` and turns them into tasks.
// usage: node harness/bin/reality.mjs <command> [flags]   (--help prints this; a wrong command or flag exits 2)
//   catalog                      list every visible object kind -> harness/data/reality_catalog.json
//   jobs                         sweep list -> shot jobs harness/data/reality_jobs.json
//   shoot [--night|--day] [--ids a,b]   render the jobs (verify --only reality_shots[_night], off screen)
//   sheet <id ...> | --all [--shots <dir>]   sheets harness/reports/reality/<id>.jpg
//   score <id> --shape 7 --size 8 --material 6 --wear 5 --detail 6 --mounting 7 --light 7 --game 6 --note "..."
//         [--task P2-069] [--by "label"] [--sheet no]   a builder self score: recorded as scorer builder, shown
//         unverified, never a pass (P2-137). --scorer critic|judge|owner is refused: those come from their own records
//   judge <harness/data/judge/<zone>/<date>.json> [--check]   records the report's object scores as scorer judge
//         (judge.mjs record runs it on every new report)
//   critic <report.md|report.json> [--check]   records a verifier or critic report as scorer critic (P2-260): role
//         verifier|critic, task, snapshot commit (it must hold a "[<task>] ..." commit), date, and per kind the 8 lines
//         each with a one-line why (format: tools/reality/rescore.mjs header). Refused: a builder role, an unknown task or
//         commit, a future date, a report already recorded. Kept as harness/data/critic/<task>/<date>.json
//   The owner's score comes from the Props page (POST /api/props/score, scorer owner); no command writes it.
//   scorers [--write]            scores per scorer and how many count; --write fills scorer, verified and meets on old rows
//   list [--all] [--kind street_prop] [--status redo] [--scorer builder]   worst first, with the scorer column
//   coverage                     scored, ok, unverified, redo, not scored, missing; scores per scorer
//   status <id> in_progress|redo|ok [--note "..."]
//   redo <id> --note "..." [--by cli]   a redo request (as the dashboard Props page writes it)
//   requests [--ack <rid> --task <id>]   open redo requests (for the orchestrator)
//   dupes [--json]               near-duplicate prop definitions in game code (registry rule)
//   refs-find <id ...> [--max 12] | refs-pick <id> 1,4,6 [--from <id>] [--append] | refs-add <id> <Commons file title>
//                                reference photos (tools/reality/refs.mjs)
// HARNESS_ROOT=<scratch copy> points every file at a copy (tests).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCatalog, visibility } from '../../tools/reality/catalog.mjs';
import { LINES, SCORERS, applyScore, setStatus, rows, coverage, redoRequest, openRequests, readJSONL, appendJSONL, recordJudgeScores, normalizeRecord, scorerOf, counts, viewClasses } from '../../tools/reality/scores.mjs';
import { buildJobs, DAY_VIEWS, NIGHT_VIEWS } from '../../tools/reality/jobs.mjs';
import { scanGame } from '../../tools/reality/dupes.mjs';
import { normalizeCriticReport, checkCriticReport, recordCriticScores, reportHash } from '../../tools/reality/rescore.mjs';

import { ROOT, PATHS, parseArgs, checkCliArgs } from './lib.mjs';

export const usage = () => { const L = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n'); const end = L.findIndex((l, i) => i > 3 && !l.startsWith('//')); return L.slice(3, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'); };
/** The flags each command reads (P2-137: a wrong flag prints the usage and exits 2) and how many words it takes. */
export const FLAGS = {
  catalog: [], jobs: [], shoot: ['night', 'day', 'ids'], sheet: ['all', 'shots'],
  score: [...LINES, 'note', 'task', 'by', 'sheet', 'scorer'], judge: ['check'], critic: ['check'], scorers: ['write'],
  list: ['all', 'kind', 'status', 'scorer'], coverage: [], status: ['note'], redo: ['note', 'by'], requests: ['ack', 'task'],
  dupes: ['json'], 'refs-find': ['max'], 'refs-pick': ['from', 'append'], 'refs-add': [],
};
/** When the files that define an object last changed (P2-155 round 2, the sheet's stale score check): now (the newest
 * file time) when one has changes not committed, else the last commit that touched them; null when git cannot say. */
function defsChangedAt(entry) {
  const files = [...new Set((entry.defs || []).map((d) => d.file).filter(Boolean))].filter((f) => fs.existsSync(path.join(ROOT, f)));
  if (!files.length) return null;
  const st = spawnSync('git', ['status', '--porcelain', '--', ...files], { cwd: ROOT, encoding: 'utf8' });
  if (st.status !== 0) return null;
  if (st.stdout.trim()) return new Date(Math.max(...files.map((f) => fs.statSync(path.join(ROOT, f)).mtimeMs))).toISOString();
  const lg = spawnSync('git', ['log', '-1', '--format=%cI', '--', ...files], { cwd: ROOT, encoding: 'utf8' });
  return lg.status === 0 && lg.stdout.trim() ? lg.stdout.trim() : null;
}

const WORDS = { catalog: 0, jobs: 0, shoot: 0, sheet: Infinity, score: 1, judge: 1, critic: 1, scorers: 0, list: 0, coverage: 0, status: 2, redo: 1, requests: 0, dupes: 0, 'refs-find': Infinity, 'refs-pick': 2, 'refs-add': Infinity };
const BOOLEANS = ['all', 'night', 'day', 'check', 'write', 'json', 'append'];

/** Parses and checks a command line: {exit: null, cmd, o} to go on, or {exit, text}. */
export function checkArgs(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') return { exit: cmd ? 0 : 2, text: usage() };
  if (!FLAGS[cmd]) return { exit: 2, text: `unknown command ${cmd}\n\n${usage()}` };
  const o = parseArgs(rest, { booleans: BOOLEANS });
  const n = WORDS[cmd];
  const r = checkCliArgs({ ...o, _: o._.slice(n) }, FLAGS[cmd], usage());
  if (r.exit !== null) return r;
  return { exit: null, cmd, o };
}
export const FILES = {
  catalog: path.join(ROOT, 'harness', 'data', 'reality_catalog.json'),
  scores: path.join(ROOT, 'harness', 'data', 'reality_scores.json'),
  refs: path.join(ROOT, 'harness', 'data', 'reality_refs.json'),
  sweep: path.join(ROOT, 'harness', 'data', 'reality_sweep.json'),
  jobs: path.join(ROOT, 'harness', 'data', 'reality_jobs.json'),
  redo: path.join(ROOT, 'harness', 'state', 'props_redo.jsonl'),
  reports: path.join(ROOT, 'harness', 'reports', 'reality'),
  library: path.join(ROOT, 'harness', 'data', 'asset_library.json'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');

export function writeCatalog() {
  const c = buildCatalog(ROOT);
  const refs = readJ(FILES.refs, { refs: {} }).refs || {};
  const sweep = new Set((readJ(FILES.sweep, { objects: [] }).objects || []).map((s) => s.id));
  const entries = c.entries.map((e) => ({ ...e, visibility: visibility(e), sweep: sweep.has(e.id), refs: refs[e.id] || [] }));
  const out = {
    _doc: 'Reality match catalog (P2-069, tools/reality/catalog.mjs; do not edit by hand, run node harness/bin/reality.mjs catalog). Every visible object kind the game draws, found from the code and the baked data: id, name, kind, status (present, or missing: the owner asked for it and the game does not draw it yet), defs (file, line, symbol), usage (instances in the pilot, by area, tiles; estimated for kit pieces from the module placements and the kit shares; runtime for things placed while playing), visibility (a rough rank), sweep (in the shot sweep list), refs (dated reference photos, harness/data/reality_refs.json). Scores: harness/data/reality_scores.json. outside_areas: in the pilot but outside the 11 area outlines.',
    generated: new Date().toISOString().slice(0, 10),
    bakeHash: c.bakeHash,
    tiles: c.tiles,
    count: entries.length,
    kinds: Object.fromEntries([...new Set(entries.map((e) => e.kind))].map((k) => [k, entries.filter((e) => e.kind === k).length])),
    entries,
  };
  writeJ(FILES.catalog, out);
  return out;
}

const catalog = () => readJ(FILES.catalog, null) || writeCatalog();
const scores = () => readJ(FILES.scores, { _doc: '', objects: [] });
const requests = () => readJSONL(FILES.redo);
/** id -> view class (road, walkup) of the asset library: the bar each kind's score is read under (owner 2026-11-19). */
const views = () => viewClasses(readJ(FILES.library, { kinds: [] }));

function fmtRow(r) {
  const s = r.average == null ? '  -  ' : r.average.toFixed(2);
  const who = r.scorer ? `${r.scorer}${r.verified ? '' : ' unverified'}` : '-';
  const bar = r.view ? `${r.view} ${r.bar}` : '';
  return `${s.padStart(5)}  ${r.status.padEnd(11)} ${who.padEnd(16)} ${bar.padEnd(11)} ${r.id.padEnd(30)} ${String(r.usage ?? '').padStart(7)}  ${r.name}${r.note ? `  (${r.note.slice(0, 80)})` : ''}`;
}

async function main(argv) {
  const ca = checkArgs(argv);
  if (ca.exit !== null) { console.log(ca.text); return ca.exit; }
  const { cmd, o } = ca;
  switch (cmd) {
    case 'catalog': {
      const c = writeCatalog();
      console.log(`reality catalog: ${c.count} object kinds (${Object.entries(c.kinds).map(([k, n]) => `${k} ${n}`).join(', ')}) -> ${path.relative(ROOT, FILES.catalog)}`);
      console.log(`missing (asked for, not drawn yet): ${c.entries.filter((e) => e.status === 'missing').map((e) => e.id).join(', ')}`);
      return;
    }
    case 'jobs': {
      const sweep = readJ(FILES.sweep, { objects: [] });
      const { jobs, missing } = buildJobs(sweep, { root: ROOT, tiles: path.join(ROOT, 'game', 'world', 'tiles') });
      writeJ(FILES.jobs, { _doc: 'Shot jobs of the reality sweep (tools/reality/jobs.mjs from harness/data/reality_sweep.json; do not edit). Read by harness/verify/scripts/reality_shots.js.', dayViews: DAY_VIEWS, nightViews: NIGHT_VIEWS, jobs });
      console.log(`reality jobs: ${jobs.length} objects${missing.length ? `, not found in the tiles: ${missing.join(', ')}` : ''} -> ${path.relative(ROOT, FILES.jobs)}`);
      return;
    }
    case 'shoot': {
      const shots = path.join(FILES.reports, 'shots');
      fs.mkdirSync(shots, { recursive: true });
      const names = o.night === true ? ['reality_shots_night'] : o.day === true ? ['reality_shots'] : ['reality_shots', 'reality_shots_night'];
      // --ids a,b shoots only those jobs (the jobs file carries the list while the run lasts)
      const jobsData = readJ(FILES.jobs, null);
      if (!jobsData) throw new Error('no jobs: run node harness/bin/reality.mjs jobs first');
      if (o.ids) writeJ(FILES.jobs, { ...jobsData, only: String(o.ids).split(',') });
      let r;
      try {
        r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'verify.mjs'), '--only', names.join(','), '--no-build', '--no-checks', '--jobs', '1', '--shots', shots, '--report', path.join(FILES.reports, 'shoot_report.json')], { cwd: ROOT, stdio: 'inherit' });
      } finally { if (o.ids) writeJ(FILES.jobs, jobsData); }
      return r.status ?? 1;
    }
    case 'sheet': {
      const { makeSheet } = await import('../../tools/reality/sheet.mjs');
      const c = catalog();
      const data = scores();
      const ids = o.all ? (readJ(FILES.jobs, { jobs: [] }).jobs || []).map((j) => j.id) : o._;
      for (const id of ids) {
        const entry = c.entries.find((e) => e.id === id);
        if (!entry) { console.log(`sheet: ${id} is not in the catalog`); continue; }
        const rec = (data.objects || []).find((x) => x.id === id) || null;
        const refs = (readJ(FILES.refs, { refs: {} }).refs || {})[id] || entry.refs || [];
        const out = await makeSheet({ entry, rec, refs, shots: o.shots ? path.resolve(o.shots) : path.join(FILES.reports, 'shots'), out: path.join(FILES.reports, `${id}.jpg`), root: ROOT, changedAt: defsChangedAt(entry), view: views().get(id) || null });
        console.log(path.relative(ROOT, out));
      }
      return;
    }
    case 'score': {
      const id = o._[0];
      if (!id) { console.log(`score <id> --shape n ... (lines: ${LINES.join(', ')})\n\n${usage()}`); return 2; }
      if (o.scorer !== undefined && o.scorer !== 'builder') {
        const how = { judge: 'node harness/bin/reality.mjs judge <harness/data/judge/<zone>/<date>.json> (judge.mjs record runs it)', critic: 'a verifier or critic report file: node harness/bin/reality.mjs critic <report.md|report.json> (the orchestrator runs it)', owner: 'the owner on the Props page (/props, Score it)' }[o.scorer];
        console.log(`score refused: this command writes builder self scores only (scorer builder, unverified). ${SCORERS.includes(o.scorer) ? `A ${o.scorer} score comes from ${how}.` : `scorer ${o.scorer} is not one of ${SCORERS.join(', ')}.`}`);
        return 2;
      }
      const s = Object.fromEntries(LINES.map((l) => [l, o[l] === undefined || o[l] === true ? undefined : Number(o[l])]));
      const data = scores();
      const refs = ((readJ(FILES.refs, { refs: {} }).refs || {})[id] || []).map((r) => r.file);
      const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout?.trim();
      const rec = applyScore(data, id, s, { scorer: 'builder', ...(o.task ? { task: String(o.task) } : {}), by: typeof o.by === 'string' ? o.by : 'builder (self score)', note: typeof o.note === 'string' ? o.note : '', commit: commit || undefined, refs: refs.length ? refs : undefined });
      writeJ(FILES.scores, data);
      console.log(`${id}: average ${rec.average} ${rec.meets ? 'meets the bar, UNVERIFIED (builder self score: an independent judge must pass it)' : 'REDO'} (round ${rec.round})`);
      if (o.sheet !== 'no') { const { makeSheet } = await import('../../tools/reality/sheet.mjs'); const entry = catalog().entries.find((e) => e.id === id); if (entry) await makeSheet({ entry, rec, refs: (readJ(FILES.refs, { refs: {} }).refs || {})[id] || [], shots: path.join(FILES.reports, 'shots'), out: path.join(FILES.reports, `${id}.jpg`), root: ROOT, view: views().get(id) || null }); }
      return 0;
    }
    case 'judge': {
      if (!o._[0]) { console.log(`judge <harness/data/judge/<zone>/<date>.json>\n\n${usage()}`); return 2; }
      // a repo path (from the root), else from the current folder; the check runs on the real repo path
      const a = String(o._[0]);
      const file = path.isAbsolute(a) ? a : fs.existsSync(path.join(ROOT, a)) ? path.join(ROOT, a) : path.resolve(a);
      if (!fs.existsSync(file)) throw new Error(`judge: no file ${a}`);
      const relFile = path.relative(fs.realpathSync(ROOT), fs.realpathSync(file));
      const report = readJ(file, null);
      const { written, skipped } = importJudge(report, relFile, { check: !!o.check });
      console.log(`${o.check ? 'would record' : 'recorded'} ${written.length} judge scores from ${relFile}${o.check ? '' : ` -> ${path.relative(ROOT, FILES.scores)}`}${written.length ? `: ${written.map((r) => `${r.id} ${r.average}${r.pass ? ' PASS' : ' REDO'}`).join(', ')}` : ''}`);
      for (const k of skipped) console.log(`  skipped ${k.id}: ${k.why}`);
      return 0;
    }
    case 'critic': {
      if (!o._[0]) { console.log(`critic <report.md|report.json>\n\n${usage()}`); return 2; }
      const a = String(o._[0]);
      const file = path.isAbsolute(a) ? a : fs.existsSync(path.join(ROOT, a)) ? path.join(ROOT, a) : path.resolve(a);
      if (!fs.existsSync(file)) throw new Error(`critic: no file ${a}`);
      const relFile = path.relative(fs.realpathSync(ROOT), fs.realpathSync(file)).split(path.sep).join('/');
      const text = fs.readFileSync(file, 'utf8');
      let input = text;
      if (/\.json$/i.test(file)) { try { input = JSON.parse(text); } catch { throw new Error(`critic: ${a} is not JSON`); } }
      const { rep, rel, written, skipped } = importCritic(input, relFile, { check: !!o.check });
      console.log(`${o.check ? 'would record' : 'recorded'} ${written.length} critic scores (${rep.role} ${rep.task} at ${rep.commit.slice(0, 7)}) from ${relFile}${written.length && !o.check ? ` -> ${path.relative(ROOT, FILES.scores)}, kept as ${rel}` : ''}${written.length ? `: ${written.map((r) => `${r.id} ${r.average}${r.pass ? ' PASS' : ' REDO'}`).join(', ')}` : ''}`);
      for (const k of skipped) console.log(`  skipped ${k.id}: ${k.why}`);
      return 0;
    }
    case 'scorers': {
      const data = scores();
      const recs = (data.objects || []).filter((r) => r.average != null);
      const vw = views();
      if (o.write) { for (const r of data.objects || []) normalizeRecord(r, vw.get(r.id)); writeJ(FILES.scores, data); }
      const by = Object.fromEntries(SCORERS.map((s) => [s, recs.filter((r) => scorerOf(r) === s).length]));
      console.log(`reality scores: ${recs.length} scored entries; ${SCORERS.map((s) => `${s} ${by[s]}`).join(', ')}; counting (critic, judge, owner) ${recs.filter(counts).length}, unverified ${recs.filter((r) => !counts(r)).length}${o.write ? ` -> ${path.relative(ROOT, FILES.scores)} (scorer, verified, meets filled)` : ''}`);
      return 0;
    }
    case 'list': {
      let r = rows(catalog(), scores(), requests(), views());
      if (o.kind) r = r.filter((x) => x.kind === o.kind);
      if (o.status) r = r.filter((x) => x.status === o.status);
      if (o.scorer) r = r.filter((x) => x.scorer === o.scorer);
      if (!o.all && !o.kind && !o.status && !o.scorer) r = r.filter((x) => x.average != null || x.status === 'redo' || x.status === 'in_progress');
      console.log('  avg  status      scorer           view bar    id                               usage  name');
      for (const x of r) console.log(fmtRow(x));
      if (!o.all) console.log('(scored and open items; --all for every catalog entry)');
      return;
    }
    case 'coverage': {
      const c = coverage(catalog(), scores(), requests(), views());
      console.log(`reality coverage: ${c.total} kinds; scored ${c.scored} (${c.scoredShare}% of the drawn ones), ok ${c.ok}, unverified ${c.unverified}, redo ${c.redo}, in progress ${c.in_progress}, not scored ${c.not_scored}, missing ${c.missing}`);
      console.log(`scores by scorer: ${SCORERS.map((s) => `${s} ${c.byScorer[s]}`).join(', ')}; ${c.verifiedScores} count, ${c.unverifiedScores} unverified`);
      return;
    }
    case 'status': {
      const [id, st] = o._;
      const data = scores();
      setStatus(data, id, st, o.note);
      writeJ(FILES.scores, data);
      console.log(`${id}: ${st}`);
      return;
    }
    case 'redo': {
      const id = o._[0];
      const req = redoRequest(id, o.note || '', o.by || 'cli');
      appendJSONL(FILES.redo, req);
      console.log(`redo request ${req.rid} for ${id} -> ${path.relative(ROOT, FILES.redo)}`);
      return;
    }
    case 'requests': {
      if (o.ack) { appendJSONL(FILES.redo, { rid: String(o.ack), done: true, task: o.task || null, ackTs: new Date().toISOString() }); console.log(`closed ${o.ack}`); return; }
      const open = openRequests(requests());
      if (!open.length) { console.log('no open redo requests'); return; }
      for (const r of open) console.log(`${r.rid}  ${r.ts.slice(0, 16)}  ${r.id}  by ${r.by}: ${r.note || '(no note)'}`);
      console.log(`${open.length} open. Make a task for each, then: node harness/bin/reality.mjs requests --ack <rid> --task <task id>`);
      return;
    }
    case 'dupes': {
      const d = scanGame(ROOT);
      if (o.json) { console.log(JSON.stringify(d, null, 1)); return; }
      for (const [w, list] of Object.entries(d).sort((a, b) => new Set(b[1].map((x) => x.file)).size - new Set(a[1].map((x) => x.file)).size)) {
        const files = [...new Set(list.map((x) => x.file))];
        console.log(`${w}: ${files.length} files`);
        for (const f of files) console.log(`   ${f}: ${list.filter((x) => x.file === f).map((x) => `${x.name}:${x.line}`).slice(0, 8).join(', ')}`);
      }
      return;
    }
    case 'refs-find': {
      const { findRefs } = await import('../../tools/reality/refs.mjs');
      const ids = o._.length ? o._ : (readJ(FILES.sweep, { objects: [] }).objects || []).map((s) => s.id);
      for (const id of ids) {
        const r = await findRefs(id, { root: ROOT, max: Number(o.max || 12) });
        console.log(`${id}: ${r.candidates} candidates${r.sheet ? ' -> ' + path.relative(ROOT, r.sheet) : ''}`);
      }
      return;
    }
    case 'refs-pick': {
      const { pickRefs } = await import('../../tools/reality/refs.mjs');
      const [id, list] = o._;
      // --from <other id> takes the candidates another object's search found; --append keeps the ones already kept
      const kept = pickRefs(id, String(list).split(',').map(Number), { root: ROOT, from: o.from || id, append: !!o.append });
      console.log(`${id}: kept ${kept.length} -> harness/data/reality_refs.json`);
      return;
    }
    case 'refs-add': {
      const { addRef } = await import('../../tools/reality/refs.mjs');
      const [id, ...title] = o._;
      const list = await addRef(id, title.join(' '), { root: ROOT });
      console.log(`${id}: ${list.length} kept -> harness/data/reality_refs.json`);
      return;
    }
  }
  return 0;
}

/** Records the object scores of a judge report (rel: its repo path) into harness/data/reality_scores.json as scorer
 * judge; check: nothing written. Used by `reality.mjs judge` and by judge.mjs record. Returns {written, skipped}. */
export function importJudge(report, rel, { check = false } = {}) {
  const data = scores();
  const refs = readJ(FILES.refs, { refs: {} }).refs || {};
  // the picture the judge scored an object on: views/v16.jpg, boundaries/b01_out_day.jpg or drives/t01_f48.jpg of the packet
  const sheetOf = (view) => {
    const sub = /^v\d+$/.test(view) ? 'views' : /^b\d+_/.test(view) ? 'boundaries' : /^t\d+_f\d+$/.test(view) ? 'drives' : null;
    const f = sub && report?.packet ? `${report.packet}/${sub}/${view}.jpg` : null;
    return f && fs.existsSync(path.join(ROOT, f)) ? f : null;
  };
  const r = recordJudgeScores(data, report, { rel: String(rel).split(path.sep).join('/'), refsOf: (id) => (refs[id] || []).map((x) => x.file), sheetOf });
  if (!check && r.written.length) writeJ(FILES.scores, data);
  return r;
}

const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });

/** Records a verifier or critic report (P2-260; input: the markdown text or the parsed JSON, from: its path) into
 * harness/data/reality_scores.json as scorer critic, after the guards of checkCriticReport against this repo (the task
 * in the backlog, the commit holding the task's work), and keeps the report as harness/data/critic/<task>/<date>.json.
 * check: nothing written. Throws "critic report refused: ..." on a refused or repeated report. */
export function importCritic(input, from, { check = false, today = new Date().toISOString().slice(0, 10) } = {}) {
  const rep = normalizeCriticReport(input);
  const tasks = readJ(PATHS.backlog, { tasks: [] }).tasks || [];
  const commitOf = (c) => { const r = git('rev-parse', '--verify', '--quiet', `${c}^{commit}`); return r.status === 0 ? r.stdout.trim() : null; };
  const holdsTask = (sha, task) => (git('log', '--format=%s', '-n', '2000', sha).stdout || '').split('\n').some((s) => s.startsWith(`[${task}]`));
  const bad = checkCriticReport(rep, { taskExists: (id) => tasks.some((t) => t.id === id), commitOf, holdsTask, today });
  if (bad.length) throw new Error(`critic report refused: ${bad.join('; ')}`);
  const sha = commitOf(rep.commit);
  const date = (rep.date || today).slice(0, 10);
  const dir = path.join(ROOT, 'harness', 'data', 'critic', rep.task);
  const hash = reportHash(rep);
  const kept = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort() : [];
  const same = kept.find((n) => readJ(path.join(dir, n), {}).hash === hash);
  if (same) throw new Error(`critic report refused: already recorded in harness/data/critic/${rep.task}/${same}`);
  let name = `${date}.json`;
  for (let n = 2; kept.includes(name); n++) name = `${date}_${n}.json`;
  const rel = `harness/data/critic/${rep.task}/${name}`;
  const data = scores();
  const lib = readJ(FILES.library, { kinds: [] });
  const catalogIds = new Set([...(readJ(FILES.catalog, { entries: [] }).entries || []).map((e) => e.id), ...(data.objects || []).map((x) => x.id), ...(lib.kinds || []).map((k) => k.id)]);
  const vw = viewClasses(lib);
  const refs = readJ(FILES.refs, { refs: {} }).refs || {};
  const r = recordCriticScores(data, { ...rep, date }, { rel, sha, known: (id) => catalogIds.has(id), refsOf: (id) => (refs[id] || []).map((x) => x.file), viewOf: (id) => vw.get(id) || null, today });
  if (!check && r.written.length) {
    fs.mkdirSync(dir, { recursive: true });
    writeJ(path.join(ROOT, rel), { _doc: 'Critic report (P2-260, recorded by node harness/bin/reality.mjs critic; do not edit). The scores of a verifier or critic, recorded as scorer critic in harness/data/reality_scores.json.', role: rep.role, task: rep.task, commit: rep.commit, sha, date, hash, from, imported: new Date().toISOString(), recorded: r.written.map((x) => x.id), skipped: r.skipped, objects: rep.objects });
    writeJ(FILES.scores, data);
  }
  return { rep, rel, ...r };
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c ?? 0), (e) => { console.log(`reality: ${e.message}`); process.exit(1); });
}
