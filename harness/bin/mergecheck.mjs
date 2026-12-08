#!/usr/bin/env node
// npm run check:merge (P2-1080): the per-merge check. Typecheck, the tests of the changed area and a boot smoke, in minutes.
//   node harness/bin/mergecheck.mjs                 plan and run for the files changed against origin/main (tree included)
//   node harness/bin/mergecheck.mjs --dry           print the plan, run nothing
//   --base <ref>      compare against another ref (default origin/main, through git merge-base)
//   --commit <sha>    replay: take the files a merged commit changed (against its first parent), run on the current tree
//   --changed a,b     simulate the changed files (repo relative)
// Mapping: harness/verify/merge_check.json (its "_doc" has the rules; selection code harness/bin/mergecheck_plan.mjs).
// Steps, stopping at the first failure: typecheck (tsc twice; godot parse only when a game/ file changed), vitest related
// (the import graph, as vitest related walks it) plus the mapped test files, ranked and capped, the mapped Godot suites (GODOT_TEST_ONLY), and the smoke
// (verify --only boot_title,hooks_contract plus at most 2 mapped scenarios --no-checks) only when game/ or a smoke area changed.
// Takes one heavy lock slot. Prints one summary line with the times and the load, writes harness/reports/mergecheck/<sha>.json.
// Exit 1 on a failed test, a failed scenario or any console error; 2 on a wrong flag.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';
import { planMerge, describePlan } from './mergecheck_plan.mjs';
import { changedScenarioNames } from './quickset.mjs';

const USAGE = (() => {
  const all = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
  const end = all.findIndex((l) => !l.startsWith('//'));
  return all.slice(0, end < 0 ? all.length : end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
})();
const KNOWN = ['dry', 'base', 'commit', 'changed', 'help', 'h'];
const readJ = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const sh = (cmd) => execSync(cmd, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const load = () => Number(os.loadavg()[0].toFixed(1));
const CORES = os.cpus().length;
const fmt = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}m${String(Math.round(sec % 60)).padStart(2, '0')}s` : `${Math.round(sec)}s`);

/** The changed files and where they came from. */
function changedFiles(args) {
  if (typeof args.changed === 'string') return { changed: lines(args.changed.replace(/,/g, '\n')), from: 'simulated by --changed', base: null };
  if (typeof args.commit === 'string') {
    const sha = sh(`git rev-parse --verify ${args.commit}^{commit}`).trim();
    const subject = sh(`git log -1 --format=%s ${sha}`).trim();
    return { changed: lines(sh(`git diff --name-only ${sha}^1 ${sha}`)), from: `replay of ${sha.slice(0, 9)} "${subject.slice(0, 60)}" against its first parent, run on the current tree`, base: `${sha}^1`, replay: sha };
  }
  const ref = typeof args.base === 'string' ? args.base : 'origin/main';
  const base = sh(`git merge-base ${ref} HEAD`).trim();
  const tracked = lines(sh(`git diff --name-only ${base}`));
  const untracked = lines(sh('git ls-files --others --exclude-standard'));
  return { changed: [...new Set([...tracked, ...untracked])], from: `against ${ref} (merge base ${base.slice(0, 9)}), tree included`, base };
}

const TIMES = path.join(ROOT, 'harness/reports/mergecheck/vitest_times.json');
const SKIP_DIR = /^(node_modules|harness\/(reports|state|requests|look_proof)|tools\/godot|game|public|dist|\.)/;

/** Reverse import graph of the tooling: repo file -> the files that import it (relative specifiers only). */
export function importGraph(root = ROOT, tops = ['tools', 'harness']) {
  const files = [];
  const walk = (rel) => {
    let ents = [];
    try { ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) { if (!SKIP_DIR.test(r) && e.name !== 'node_modules' && !e.name.startsWith('.')) walk(r); }
      else if (/\.(mjs|ts|mts|js)$/.test(e.name) && !e.name.endsWith('.d.ts')) files.push(r);
    }
  };
  for (const t of tops) walk(t);
  const have = new Set(files);
  const resolve = (from, spec) => {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    for (const c of [base, base.replace(/\.js$/, '.ts'), `${base}.ts`, `${base}.mjs`, `${base}.js`, `${base}/index.ts`]) if (have.has(c)) return c;
    return null;
  };
  const importers = new Map();
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.[^'"]+)['"]/g;
  for (const f of files) {
    let text = '';
    try { text = fs.readFileSync(path.join(root, f), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(re)) {
      const to = resolve(f, m[1]);
      if (!to || to === f) continue;
      if (!importers.has(to)) importers.set(to, []);
      importers.get(to).push(f);
    }
  }
  return importers;
}

/** Merges the per-file times of a vitest JSON report into vitest_times.json (seconds, the last run wins). */
function recordTimes(jsonFile) {
  const rep = readJ(jsonFile, null);
  if (!rep?.testResults) return 0;
  const times = readJ(TIMES, {});
  let n = 0;
  for (const r of rep.testResults) {
    if (!Number.isFinite(r.endTime) || !Number.isFinite(r.startTime)) continue;
    times[path.relative(ROOT, r.name).split(path.sep).join('/')] = Math.round((r.endTime - r.startTime) / 100) / 10;
    n++;
  }
  fs.mkdirSync(path.dirname(TIMES), { recursive: true });
  fs.writeFileSync(TIMES, JSON.stringify(times, null, 1) + '\n');
  return n;
}

/** The index planMerge reads: vitest test files and texts, Godot suites, class names, scenarios. */
function buildIndex(changed, base) {
  let vitestTests = [];
  try { vitestTests = JSON.parse(execSync('npx vitest list --filesOnly --json', { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] })).map((x) => path.relative(ROOT, x.file).split(path.sep).join('/')); } catch (e) { console.log(`merge check: vitest list failed (${e.message.split('\n')[0]}); vitest plan from the changed test files only`); }
  const texts = new Map();
  const testText = (t) => { if (!texts.has(t)) { try { texts.set(t, fs.readFileSync(path.join(ROOT, t), 'utf8')); } catch { texts.set(t, ''); } } return texts.get(t); };
  const runner = fs.readFileSync(path.join(ROOT, 'game/tests/run_tests.gd'), 'utf8');
  const suites = [...runner.matchAll(/"res:\/\/tests\/(test_[^"]+\.gd)"/g)].map((m) => ({ name: m[1], text: (() => { try { return fs.readFileSync(path.join(ROOT, 'game/tests', m[1]), 'utf8'); } catch { return ''; } })() }));
  const classOf = (f) => { if (!f.endsWith('.gd')) return null; try { const m = fs.readFileSync(path.join(ROOT, f), 'utf8').match(/^class_name\s+(\w+)/m); return m ? m[1] : null; } catch { return null; } };
  const all = readJ(path.join(ROOT, 'harness/verify/scenarios.json'), { scenarios: [] }).scenarios || [];
  let changedScenarios = [];
  if (base && changed.includes('harness/verify/scenarios.json')) {
    try { changedScenarios = changedScenarioNames(JSON.parse(sh(`git show ${base}:harness/verify/scenarios.json`)).scenarios || [], all); } catch { /* new file */ }
  }
  const smokeIndex = { quick: readJ(path.join(ROOT, 'harness/verify/quick.json'), { areas: [] }), all, timings: readJ(path.join(ROOT, 'harness/reports/timings.json'), {}), changedScenarios };
  return { index: { vitestTests, testText, suites, classOf, importers: importGraph(), times: readJ(TIMES, {}) }, smokeIndex };
}

/** Runs one command, echoing its output; resolves {ok, sec, out}. */
function run(cmd, argv, env = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, argv, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const tee = (d) => { out += d; process.stdout.write(d); };
    p.stdout.on('data', tee);
    p.stderr.on('data', tee);
    p.on('close', (code) => resolve({ ok: code === 0, code, sec: (Date.now() - t0) / 1000, out }));
    p.on('error', (e) => resolve({ ok: false, code: -1, sec: (Date.now() - t0) / 1000, out: String(e) }));
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2), { booleans: ['dry', 'help', 'h'] });
  const chk = checkCliArgs(args, KNOWN, USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  const cfg = readJ(path.join(ROOT, 'harness/verify/merge_check.json'), null);
  if (!cfg) { console.log('merge check: harness/verify/merge_check.json is missing or not JSON'); return 1; }
  const src = changedFiles(args);
  const { index, smokeIndex } = buildIndex(src.changed, src.base);
  const plan = planMerge({ cfg, changed: src.changed, index, smokeIndex });
  for (const l of describePlan(plan, { changedFrom: src.from })) console.log(l);
  if (args.dry) { console.log('merge check: --dry, nothing run'); return 0; }

  const head = sh('git rev-parse --short HEAD').trim();
  const sha = src.replay ? src.replay.slice(0, 9) : head;
  const dirty = !src.replay && sh('git status --porcelain --untracked-files=no').trim() !== '';
  const { acquire } = await import('./heavylock.mjs');
  const release = await acquire(`check:merge ${sha}`);
  const t0 = Date.now();
  const report = { sha, head, dirty, replay: !!src.replay, changedFrom: src.from, startedAt: new Date().toISOString(), cores: CORES, loadStart: load(), plan, steps: [], ok: false };
  const steps = [];
  steps.push({ name: 'typecheck', label: () => 'typecheck', cmds: [['npx', ['tsc', '--noEmit']], ['npx', ['tsc', '--noEmit', '-p', 'tsconfig.tools.json']], ...(plan.typecheck.godotParse ? [['node', ['harness/bin/godot.mjs', 'parse']]] : [])] });
  const vfiles = plan.vitest.tests.map((t) => t.file);
  const vjson = path.join(os.tmpdir(), `mergecheck-vitest-${process.pid}.json`);
  if (vfiles.length) steps.push({ name: 'vitest', label: (out) => `vitest ${(out.match(/Test Files\s+.*?\((\d+)\)/) || [])[1] ?? '?'} files`, env: Object.fromEntries(Object.entries(cfg.vitestEnv || {}).filter(([k]) => !k.startsWith('_'))), after: () => { recordTimes(vjson); fs.rmSync(vjson, { force: true }); }, cmds: [['npx', ['vitest', 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${vjson}`, ...vfiles]]] });
  if (plan.godot.suites.length) steps.push({ name: 'godot', label: () => `godot ${plan.godot.suites.length} suites`, cmds: [['node', ['harness/bin/godot.mjs', 'test']]], env: { GODOT_TEST_ONLY: plan.godot.suites.map((s) => `/${s.name}`).join(',') } });
  if (plan.smoke) steps.push({ name: 'smoke', label: () => `smoke ${plan.smoke.scenarios.length} scenarios`, cmds: [['node', ['harness/bin/verify.mjs', '--only', plan.smoke.scenarios.join(','), '--no-checks']]] });
  let failed = null;
  try {
    for (const s of steps) {
      if (failed) { report.steps.push({ name: s.name, ran: false }); continue; }
      console.log(`\n== merge check: ${s.name} (load ${load()} on ${CORES} cores)`);
      const rec = { name: s.name, ran: true, ok: true, sec: 0, loadStart: load() };
      let out = '';
      for (const [c, a] of s.cmds) {
        const r = await run(c, a, s.env);
        rec.sec += r.sec;
        out += r.out;
        if (!r.ok) { rec.ok = false; rec.failed = `${c} ${a.join(' ').slice(0, 120)} (exit ${r.code})`; break; }
      }
      if (s.name === 'smoke' && rec.ok) { // verify wrote latest.json on this run; a failed run already failed the step
        const latest = readJ(path.join(ROOT, 'harness/reports/latest.json'), {});
        rec.consoleErrors = (latest.consoleErrors || []).length;
        if (rec.consoleErrors) { rec.ok = false; rec.failed = rec.failed || `${rec.consoleErrors} console errors (harness/reports/latest.json)`; }
      }
      if (s.after) s.after();
      rec.loadEnd = load();
      rec.label = s.label(out);
      report.steps.push(rec);
      if (!rec.ok) failed = rec;
    }
  } finally { release(); }
  report.ok = !failed;
  report.totalSec = (Date.now() - t0) / 1000;
  report.loadEnd = load();
  report.finishedAt = new Date().toISOString();
  if (failed) report.failed = `${failed.name}: ${failed.failed}`;
  const dir = path.join(ROOT, 'harness/reports/mergecheck');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${sha}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  const parts = report.steps.map((r) => (r.ran ? `${r.label} ${fmt(r.sec)}${r.ok ? '' : ' FAILED'}` : `${r.name} not run`));
  console.log(`\ncheck:merge ${report.ok ? 'OK' : 'FAIL'} ${sha}${dirty ? ' (+tree)' : ''} in ${fmt(report.totalSec)}: ${parts.join(', ')} (load ${report.loadStart} to ${report.loadEnd} on ${CORES} cores)${failed ? `; failed: ${report.failed}` : ''}; ${path.relative(ROOT, file)}`);
  return report.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => process.exit(c), (e) => { console.log(`merge check: ${e.message}`); process.exit(1); });
