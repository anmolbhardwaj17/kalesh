#!/usr/bin/env node
// Reality match (P2-069, harness/design/REALITY_MATCH.md): the object catalog, the shot jobs, the sheets, the scores and
// the owner's redo requests. Never touches the backlog: the orchestrator reads `requests` and turns them into tasks.
//   node harness/bin/reality.mjs catalog                      list every visible object kind -> harness/data/reality_catalog.json
//   node harness/bin/reality.mjs jobs                         sweep list -> shot jobs harness/data/reality_jobs.json
//   node harness/bin/reality.mjs shoot [--night] [--ids a,b]  render the jobs (verify --only reality_shots[_night], off screen)
//   node harness/bin/reality.mjs sheet <id ...> | --all       sheets harness/reports/reality/<id>.jpg
//   node harness/bin/reality.mjs score <id> --shape 7 --size 8 --material 6 --wear 5 --detail 6 --mounting 7 --light 7
//                                --game 6 --note "..." [--task P2-069] [--by "verifier"]
//   node harness/bin/reality.mjs list [--all] [--kind street_prop] [--status redo]   worst first
//   node harness/bin/reality.mjs coverage                     scored, ok, redo, not scored, missing
//   node harness/bin/reality.mjs status <id> in_progress|redo|ok [--note "..."]
//   node harness/bin/reality.mjs redo <id> --note "..."       a redo request (as the dashboard Props page writes it)
//   node harness/bin/reality.mjs requests [--ack <rid> --task <id>]   open redo requests (for the orchestrator)
//   node harness/bin/reality.mjs dupes [--json]               near-duplicate prop definitions in game code (registry rule)
//   node harness/bin/reality.mjs refs-find <id ...> | refs-pick <id> 1,4,6 [--from <id>] [--append] | refs-add <id> <Commons file title>
//                                                             reference photos (tools/reality/refs.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCatalog, visibility } from '../../tools/reality/catalog.mjs';
import { LINES, applyScore, setStatus, rows, coverage, redoRequest, openRequests, readJSONL, appendJSONL } from '../../tools/reality/scores.mjs';
import { buildJobs, DAY_VIEWS, NIGHT_VIEWS } from '../../tools/reality/jobs.mjs';
import { scanGame } from '../../tools/reality/dupes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FILES = {
  catalog: path.join(ROOT, 'harness', 'data', 'reality_catalog.json'),
  scores: path.join(ROOT, 'harness', 'data', 'reality_scores.json'),
  refs: path.join(ROOT, 'harness', 'data', 'reality_refs.json'),
  sweep: path.join(ROOT, 'harness', 'data', 'reality_sweep.json'),
  jobs: path.join(ROOT, 'harness', 'data', 'reality_jobs.json'),
  redo: path.join(ROOT, 'harness', 'state', 'props_redo.jsonl'),
  reports: path.join(ROOT, 'harness', 'reports', 'reality'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');

function opts(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else o._.push(a);
  }
  return o;
}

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

function fmtRow(r) {
  const s = r.average == null ? '  -  ' : r.average.toFixed(2);
  return `${s.padStart(5)}  ${r.status.padEnd(11)} ${r.id.padEnd(30)} ${String(r.usage ?? '').padStart(7)}  ${r.name}${r.note ? `  (${r.note.slice(0, 80)})` : ''}`;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = opts(rest);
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
      process.exit(r.status ?? 1);
      return;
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
        const out = await makeSheet({ entry, rec, refs, shots: o.shots ? path.resolve(o.shots) : path.join(FILES.reports, 'shots'), out: path.join(FILES.reports, `${id}.jpg`), root: ROOT });
        console.log(path.relative(ROOT, out));
      }
      return;
    }
    case 'score': {
      const id = o._[0];
      if (!id) throw new Error('score <id> --shape n ... (lines: ' + LINES.join(', ') + ')');
      const s = Object.fromEntries(LINES.map((l) => [l, o[l] === undefined ? undefined : Number(o[l])]));
      const data = scores();
      const refs = ((readJ(FILES.refs, { refs: {} }).refs || {})[id] || []).map((r) => r.file);
      const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
      const rec = applyScore(data, id, s, { task: o.task || null, by: o.by || 'builder (self score)', note: o.note || '', commit, refs: refs.length ? refs : undefined });
      writeJ(FILES.scores, data);
      console.log(`${id}: average ${rec.average} ${rec.pass ? 'PASS' : 'REDO'} (round ${rec.round})`);
      if (o.sheet !== 'no') { const { makeSheet } = await import('../../tools/reality/sheet.mjs'); const entry = catalog().entries.find((e) => e.id === id); if (entry) await makeSheet({ entry, rec, refs: (readJ(FILES.refs, { refs: {} }).refs || {})[id] || [], shots: path.join(FILES.reports, 'shots'), out: path.join(FILES.reports, `${id}.jpg`), root: ROOT }); }
      return;
    }
    case 'list': {
      let r = rows(catalog(), scores(), requests());
      if (o.kind) r = r.filter((x) => x.kind === o.kind);
      if (o.status) r = r.filter((x) => x.status === o.status);
      if (!o.all && !o.kind && !o.status) r = r.filter((x) => x.average != null || x.status === 'redo' || x.status === 'in_progress');
      console.log('  avg  status      id                               usage  name');
      for (const x of r) console.log(fmtRow(x));
      if (!o.all) console.log('(scored and open items; --all for every catalog entry)');
      return;
    }
    case 'coverage': {
      const c = coverage(catalog(), scores(), requests());
      console.log(`reality coverage: ${c.total} kinds; scored ${c.scored} (${c.scoredShare}% of the drawn ones), ok ${c.ok}, redo ${c.redo}, in progress ${c.in_progress}, not scored ${c.not_scored}, missing ${c.missing}`);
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
    default:
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(`reality: ${e.message}`); process.exit(1); });
