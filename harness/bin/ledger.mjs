#!/usr/bin/env node
// The complaint ledger (P2-133, system audit S11; logic in tools/benchmark/ledger.mjs, data in
// harness/data/benchmark_complaints.json). Every owner look complaint is a class, a permanent board view, a rule
// registry row and the check that should have caught it. A new complaint in a class with an enforced check opens a
// priority 1 bug on that check (task.mjs add --kind bug). The dashboard Rules tab shows repeats per class per week.
// Usage: node harness/bin/ledger.mjs <command> [flags]
//   coverage [--inbox <file>]            every inbox message of the ledger range is a complaint, a notView or triaged
//   check                                the ledger is sound (classes, views, rules, triage kinds, held items)
//   repeats                              repeats per class per week (target zero)
//   held                                 the 32 tasks held behind P2-165, each with its ledger classes and views
//   status                               totals, caught states, classes with an enforced check
//   add --id <c_x> --said "<words>" --class <c> --rule <id> (--views a,b | --reel "<cut>") [--date YYYY-MM-DD]
//       [--inbox <msg id>] [--check auto:x,critic:y] [--phase P2] [--dry]
//                                        files a new complaint; with an enforced check it runs task.mjs add (P1 bug)
//   replay-sync --run <dir>              the caught state of every complaint from a finished replay run
//   cost (--files a,b | --commit <sha> | --tree) [--measure]
//                                        the permanent views those files re-shoot in verify --quick, and the time;
//                                        --measure shoots them once (verify --only ledger_views) and prints the minutes
//   --help                               this text
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, PATHS } from './lib.mjs';
import { jobOf } from '../../tools/benchmark/board.mjs';
import { LEDGER_CLASSES, checkLedger, coverage, repeats, enforcedChecks, bugDraft, caughtState, replayResults, quickViews, ledgerSummary } from '../../tools/benchmark/ledger.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FILES = {
  ledger: path.join(ROOT, 'harness', 'data', 'benchmark_complaints.json'),
  board: path.join(ROOT, 'harness', 'data', 'benchmark.json'),
  rules: path.join(ROOT, 'harness', 'data', 'rules.json'),
  realityJobs: path.join(ROOT, 'harness', 'data', 'reality_jobs.json'),
  quickJobs: path.join(ROOT, 'harness', 'reports', 'ledger', 'quick_jobs.json'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n'); };
const readInbox = (f) => { try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

export const USAGE = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split("\n").slice(5, 19).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
const FLAGS = {
  coverage: ['inbox'], check: [], repeats: [], held: [], status: [],
  add: ['id', 'said', 'class', 'rule', 'views', 'reel', 'date', 'inbox', 'check', 'phase', 'dry'],
  'replay-sync': ['run'], cost: ['files', 'commit', 'tree', 'measure'],
};

/** Parses `--k v` and `--flag`; returns {cmd, o, bad} where bad names an unknown command or flag. */
export function parseArgs(argv) {
  const [cmd, ...rest] = argv;
  const o = {};
  let bad = null;
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') return { cmd: 'help', o, bad };
  if (!(cmd in FLAGS)) return { cmd, o, bad: `unknown command ${cmd}` };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--help' || a === '-h') return { cmd: 'help', o, bad: null };
    if (!a.startsWith('--')) { bad ||= `unexpected argument ${a}`; continue; }
    const k = a.slice(2);
    if (!FLAGS[cmd].includes(k)) { bad ||= `unknown flag --${k} for ${cmd}`; continue; }
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; }
  }
  return { cmd, o, bad };
}

const load = () => ({ ledger: readJ(FILES.ledger, { complaints: [] }), board: readJ(FILES.board, { views: [] }), rules: readJ(FILES.rules, { rules: [] }) });
const list = (v) => (v && v !== true ? String(v).split(',').map((x) => x.trim()).filter(Boolean) : []);

/** The board jobs of the permanent views `changed` re-shoots (verify --quick runs them as the ledger_views scenario). */
export function quickJobs(changed, data = load()) {
  const pick = quickViews({ ledger: data.ledger, board: data.board, changed });
  const rj = readJ(FILES.realityJobs, null);
  const byId = new Map(data.board.views.map((v) => [v.id, v]));
  const jobs = pick.views.map((id) => ({ ...jobOf(byId.get(id), rj), key: `ledger_${id}` }));
  return { pick, jobs };
}
export function writeQuickJobs(jobs, file = FILES.quickJobs) {
  writeJ(file, { _doc: 'The permanent ledger views of this tree, written by verify --quick (harness/bin/ledger.mjs quickJobs); read by harness/verify/scripts/benchmark_shots.js as the ledger_views scenario.', jobs });
  return file;
}

function filesOf(o) {
  if (o.files) return list(o.files);
  if (o.commit) return execSync(`git show --name-only --pretty=format: ${String(o.commit)}`, { cwd: ROOT, encoding: 'utf8' }).split('\n').map((x) => x.trim()).filter(Boolean);
  if (o.tree) return execSync('git status --porcelain --untracked-files=all', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop());
  return null;
}

function cmdAdd(o, data) {
  const need = ['id', 'said', 'class', 'rule'].filter((k) => !o[k] || o[k] === true);
  if (need.length) return { code: 2, out: [`add needs ${need.map((k) => `--${k}`).join(', ')}`] };
  const c = { id: String(o.id), date: o.date && o.date !== true ? String(o.date) : new Date().toISOString().slice(0, 10), ...(o.inbox && o.inbox !== true ? { inbox: String(o.inbox) } : {}), said: String(o.said), class: String(o.class), rule: String(o.rule), views: list(o.views), ...(o.reel && o.reel !== true ? { reel: String(o.reel) } : {}), ...(list(o.check).length ? { check: list(o.check) } : {}), build: null, fixed: null };
  if (!LEDGER_CLASSES.includes(c.class)) return { code: 2, out: [`class ${c.class} is not a ledger class: ${LEDGER_CLASSES.join(', ')}`] };
  const probs = checkLedger({ complaints: [...data.ledger.complaints, c] }, { board: data.board, rules: data.rules });
  if (probs.length) return { code: 2, out: ['refused:', ...probs.map((p) => `  ${p}`)] };
  const earlier = data.ledger.complaints.filter((x) => x.class === c.class && String(x.date) <= c.date).length;
  const hits = enforcedChecks(c, data.rules);
  const out = [`complaint ${c.id}: class ${c.class}${earlier ? `, repeat ${earlier + 1} of the class` : ', first of its class'}`];
  if (o.dry) out.push('dry run: the ledger is not written');
  else { data.ledger.complaints.push(c); writeJ(FILES.ledger, data.ledger); out.push(`written to ${path.relative(ROOT, FILES.ledger)}`); }
  if (!hits.length) { out.push(`no enforced check in class ${c.class}: no bug (the rule ${c.rule} is ${data.rules.rules.find((r) => r.id === c.rule)?.status || 'unknown'})`); return { code: 0, out, bug: null }; }
  const d = bugDraft(c, hits, { phase: o.phase && o.phase !== true ? String(o.phase) : 'P2', earlier });
  const args = ['add', '--phase', d.phase, '--title', d.title, '--desc', d.desc, '--accept', d.accept.join('|'), '--agent', d.agent, '--priority', String(d.priority), '--kind', d.kind, '--type', d.type];
  if (o.dry) { out.push(`DRY task.mjs ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`); return { code: 0, out, bug: d }; }
  const r = spawnSync(process.execPath, [path.join(HERE, 'task.mjs'), ...args], { cwd: ROOT, encoding: 'utf8', env: process.env });
  out.push(`bug on the check: ${(r.stdout || r.stderr || '').trim()}`);
  return { code: r.status === 0 ? 0 : 1, out, bug: d };
}

function cmdCost(o, data) {
  const files = filesOf(o);
  if (!files) return { code: 2, out: ['cost needs --files a,b, --commit <sha> or --tree'] };
  const { pick, jobs } = quickJobs(files, data);
  const out = [`${files.length} changed files (${pick.skipped} skipped as map data or tooling, ${pick.files} mapped): ${pick.views.length} permanent views re-shoot, estimate ${pick.estSec} s added to verify --quick (cap ${pick.capSec} s)`];
  for (const v of pick.views) out.push(`  ${v}: ${pick.why[v]}`);
  if (pick.trimmed.length) out.push(`  trimmed to fit the cap (${pick.trimmed.length}): ${pick.trimmed.join(', ')}`);
  if (o.measure && jobs.length) {
    const file = writeQuickJobs(jobs);
    const t0 = Date.now();
    const rep = path.join(ROOT, 'harness', 'reports', 'ledger', 'measure.json');
    const r = spawnSync(process.execPath, [path.join(HERE, 'verify.mjs'), '--only', 'ledger_views', '--no-build', '--no-checks', '--jobs', '1', '--shots', path.join(ROOT, 'harness', 'reports', 'ledger', 'shots'), '--report', rep], { cwd: ROOT, stdio: 'inherit', env: process.env });
    const wall = (Date.now() - t0) / 1000;
    const sc = readJ(rep, {}).scenarios?.ledger_views || {};
    out.push(`measured: ${jobs.length} views, scenario ${((sc.ms || 0) / 1000).toFixed(1)} s, verify wall ${wall.toFixed(1)} s (${(wall / 60).toFixed(2)} min; the quick run shares its boot and pool, so its added time is about the scenario time), exit ${r.status}, jobs ${path.relative(ROOT, file)}`);
  } else if (o.measure) out.push('measured: 0 views, 0 s added (nothing to shoot)');
  return { code: 0, out };
}

export function run(argv) {
  const { cmd, o, bad } = parseArgs(argv);
  if (bad) return { code: 2, out: [`ledger: ${bad}`, USAGE] };
  if (cmd === 'help') return { code: 0, out: [USAGE] };
  const data = load();
  switch (cmd) {
    case 'check': {
      const p = checkLedger(data.ledger, data);
      return { code: p.length ? 1 : 0, out: p.length ? ['problems:', ...p.map((x) => `  ${x}`)] : [`ledger ok: ${data.ledger.complaints.length} complaints, ${Object.keys(data.ledger.triage || {}).length} triaged messages, ${Object.keys(data.ledger.held || {}).filter((k) => !k.startsWith('_')).length} held tasks`] };
    }
    case 'coverage': {
      const inbox = readInbox(o.inbox && o.inbox !== true ? path.resolve(String(o.inbox)) : PATHS.inbox);
      const c = coverage({ inbox, ledger: data.ledger });
      const out = [`ledger coverage ${c.range}: ${c.messages} inbox messages; ${c.complaints} belong to complaints (source or echo), ${c.notViews} notViews, ${Object.values(c.triaged).reduce((a, b) => a + b, 0)} triaged (${Object.entries(c.triaged).map(([k, n]) => `${k} ${n}`).join(', ')}); ${c.missing.length} missing`];
      if (c.missing.length) out.push(`  missing: ${c.missing.join(', ')}`);
      if (c.stale.length) out.push(`  triaged ids not in the range: ${c.stale.join(', ')}`);
      return { code: c.missing.length || !c.messages ? 1 : 0, out };
    }
    case 'repeats': {
      const r = repeats(data.ledger.complaints, data.ledger.evidence);
      const out = [`repeats per class per week (target zero; a repeat = a complaint in a class that already had one): ${r.weeks.join(', ')}`];
      for (const [cls, row] of Object.entries(r.classes).sort()) out.push(`  ${cls.padEnd(16)} ${r.weeks.map((w) => `${w} ${row[w] ? `${row[w].repeats} of ${row[w].complaints}` : '-'}`).join('  ')}`);
      out.push(`  ${'total'.padEnd(16)} ${r.weeks.map((w) => `${w} ${r.total[w] || 0}`).join('  ')}`);
      return { code: 0, out };
    }
    case 'held': {
      const p = checkLedger({ complaints: data.ledger.complaints, held: data.ledger.held }, data).filter((x) => x.startsWith('held'));
      const rows = Object.entries(data.ledger.held || {}).filter(([k]) => !k.startsWith('_'));
      const out = [`held tasks: ${rows.length}; every item has a class and a view: ${p.length ? 'no' : 'yes'}`];
      for (const [t, h] of rows) out.push(`  ${t}: ${[...new Set(h.items.map((i) => i.class))].join(', ')}  (${h.items.length} items; views ${[...new Set(h.items.flatMap((i) => i.views))].join(', ')})`);
      if (p.length) out.push(...p.map((x) => `  problem: ${x}`));
      return { code: p.length ? 1 : 0, out };
    }
    case 'status': {
      const s = ledgerSummary({ ledger: data.ledger, rules: data.rules });
      const out = [`complaint ledger: ${s.complaints} complaints; ${Object.entries(s.states).map(([k, n]) => `${k} ${n}`).join(', ')} (caught = its check flagged the old build)`];
      for (const [cls, b] of Object.entries(s.byClass).sort()) out.push(`  ${cls.padEnd(16)} ${String(b.complaints).padStart(2)} complaints, caught ${b.caught}, missed ${b.missed}, not replayed ${b['not replayed']}; enforced check: ${b.enforced ? 'yes' : 'no'}`);
      const miss = data.ledger.complaints.filter((c) => caughtState(c, data.rules) !== 'caught').map((c) => c.id);
      out.push(`  not caught yet: ${miss.join(', ')}`);
      return { code: 0, out };
    }
    case 'add': return cmdAdd(o, data);
    case 'replay-sync': {
      if (!o.run || o.run === true) return { code: 2, out: ['replay-sync needs --run <dir> (harness/reports/benchmark/<run>)'] };
      const dir = path.resolve(ROOT, String(o.run));
      const scores = readJ(path.join(dir, 'scores.json'), { records: [] }).records || [];
      const auto = readJ(path.join(dir, 'auto.json'), {});
      let shotKeys = [];
      try { shotKeys = fs.readdirSync(path.join(dir, 'shots')).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)); } catch { /* no shots */ }
      const res = replayResults(data.ledger.complaints, { run: path.basename(dir), scores, auto, shotKeys });
      let n = 0;
      for (const c of data.ledger.complaints) if (c.id in res) { if (res[c.id]) c.replay = res[c.id]; else delete c.replay; n++; }
      writeJ(FILES.ledger, data.ledger);
      const states = {};
      for (const c of data.ledger.complaints) { const s = caughtState(c, data.rules); states[s] = (states[s] || 0) + 1; }
      return { code: 0, out: [`replay ${path.basename(dir)}: ${n} board complaints looked up, ${Object.values(res).filter(Boolean).length} with shots in the run; ${Object.entries(states).map(([k, v]) => `${k} ${v}`).join(', ')}`] };
    }
    case 'cost': return cmdCost(o, data);
    default: return { code: 2, out: [USAGE] };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = run(process.argv.slice(2));
  console.log(r.out.join('\n'));
  process.exit(r.code);
}
