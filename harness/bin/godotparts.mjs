// (P2-1187) The Godot test suite in parts, each with its own wall limit, and the per-test timings.
//
// `node harness/bin/godot.mjs test` (npm run test:godot) runs game/tests/run_tests.gd once per part of
// harness/verify/godot_parts.json: the main part runs every test except the slow set (GODOT_TEST_SKIP), the slow part
// runs only the slow set (GODOT_TEST_PICK). Both parts run in every npm run test:godot, so the window still runs every
// test; only the limit is per part. A test is "<suite> <test>": the suite file's base name and the test method, the label
// of the runner's PASS lines. The config is refused (nothing runs) when a slow label names no suite of SUITES or no test
// method of its suite, appears twice, or a limit is not a positive number.
//
//   node harness/bin/godotparts.mjs            prints the parts plan and checks the config
//   node harness/bin/godotparts.mjs times      prints the 10 slowest tests of the last run (harness/reports/godot_tests/last.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.HARNESS_ROOT
  ? path.resolve(process.env.HARNESS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const PARTS_FILE = 'harness/verify/godot_parts.json';
export const TIMES_FILE = 'harness/reports/godot_tests/last.json';
const LABEL = /^(test_\w+) (test_\w+)$/;

/** The parts config of `root`. */
export function readParts(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, PARTS_FILE), 'utf8'));
}

/** The suites of run_tests.gd SUITES in order, each {name: 'test_x.gd', text} with its file text ('' when missing). */
export function readSuites(root = ROOT) {
  const runner = fs.readFileSync(path.join(root, 'game/tests/run_tests.gd'), 'utf8');
  return [...runner.matchAll(/"res:\/\/tests\/(test_[^"]+\.gd)"/g)].map((m) => {
    let text = '';
    try { text = fs.readFileSync(path.join(root, 'game/tests', m[1]), 'utf8'); } catch { /* missing: refused by checkParts */ }
    return { name: m[1], text };
  });
}

/** The test methods of a suite file text (the runner calls every method whose name begins with test_). */
export function testsOf(text) {
  return [...String(text).matchAll(/^(?:static\s+)?func\s+(test_\w+)\s*\(/gm)].map((m) => m[1]);
}

/** Reasons the config is refused (empty when it is fine). */
export function checkParts(cfg, suites) {
  const errors = [];
  const byName = new Map(suites.map((s) => [s.name.replace(/\.gd$/, ''), s]));
  for (const part of ['main', 'slow']) {
    const lim = cfg?.[part]?.limitS;
    if (!(typeof lim === 'number' && Number.isFinite(lim) && lim > 0)) errors.push(`${part}.limitS must be a positive number of seconds (is ${JSON.stringify(lim)})`);
  }
  const tests = cfg?.slow?.tests;
  if (!Array.isArray(tests)) { errors.push('slow.tests must be a list of {test: "<suite> <test>", why}'); return errors; }
  const seen = new Set();
  for (const e of tests) {
    const label = typeof e === 'string' ? e : e?.test;
    const m = LABEL.exec(String(label ?? ''));
    if (!m) { errors.push(`slow test ${JSON.stringify(label)} is not "<suite> <test>" (e.g. "test_traffic_space test_pose_bound")`); continue; }
    if (seen.has(label)) { errors.push(`slow test ${label} is listed twice`); continue; }
    seen.add(label);
    const s = byName.get(m[1]);
    if (!s) { errors.push(`slow test ${label}: suite ${m[1]}.gd is not in run_tests.gd SUITES`); continue; }
    if (!testsOf(s.text).includes(m[2])) errors.push(`slow test ${label}: ${m[1]}.gd has no method ${m[2]}`);
  }
  return errors;
}

/** True when the runner's GODOT_TEST_ONLY filter (comma separated parts of a suite path) keeps suite `name` (test_x.gd). */
export function onlyKeeps(only, name) {
  const list = String(only || '').split(',').map((o) => o.trim()).filter(Boolean);
  return !list.length || list.some((o) => `res://tests/${name}`.includes(o));
}

/**
 * The parts to run, in order: [{name, limitMs, env, tests}] where tests is how many tests the part runs. A part with no
 * test under the GODOT_TEST_ONLY filter is left out (the runner fails a run that passes nothing). Limits are the config's,
 * times `busyFactor` when busy; `overrideMs` (KALESH_GODOT_TEST_MS) replaces every part's limit.
 */
export function planParts(cfg, suites, { only = '', busy = false, busyFactor = 3, overrideMs = 0 } = {}) {
  const slow = (cfg.slow.tests || []).map((e) => (typeof e === 'string' ? e : e.test));
  const slowSet = new Set(slow);
  const kept = suites.filter((s) => onlyKeeps(only, s.name));
  const all = kept.flatMap((s) => testsOf(s.text).map((t) => `${s.name.replace(/\.gd$/, '')} ${t}`));
  const mainN = all.filter((l) => !slowSet.has(l)).length;
  const pick = slow.filter((l) => all.includes(l));
  const lim = (s) => (overrideMs > 0 ? overrideMs : Math.round(s * 1000 * (busy ? busyFactor : 1)));
  const parts = [];
  if (mainN > 0) parts.push({ name: 'main', limitMs: lim(cfg.main.limitS), env: { GODOT_TEST_SKIP: slow.join(','), GODOT_TEST_PICK: '' }, tests: mainN });
  if (pick.length) parts.push({ name: 'slow', limitMs: lim(cfg.slow.limitS), env: { GODOT_TEST_SKIP: '', GODOT_TEST_PICK: pick.join(',') }, tests: pick.length });
  return parts;
}

/** The result lines of a runner output: [{label, status: PASS|FAIL|SKIP, sec}] (lines without seconds are left out). */
export function parseResults(out) {
  const res = [];
  for (const line of String(out).split(/\r?\n/)) {
    let m = /^(PASS|FAIL) (test_\w+ test_\w+) \((?:\d+ checks, )?([\d.]+) s\)$/.exec(line);
    if (!m) m = /^(SKIP) (test_\w+ test_\w+): .* \(([\d.]+) s\)$/.exec(line);
    if (m) res.push({ label: m[2], status: m[1], sec: Number(m[3]) });
  }
  return res;
}

/** The runner's summary {passed, failed}, or null when it never printed it (it died or was cut). */
export function summaryOf(out) {
  const m = /^godot tests: (\d+) passed, (\d+) failed$/m.exec(String(out));
  return m ? { passed: Number(m[1]), failed: Number(m[2]) } : null;
}

/** The n slowest results, slowest first. */
export function slowest(results, n = 10) {
  return [...results].sort((a, b) => b.sec - a.sec).slice(0, n);
}

/** The table lines of the n slowest results, each with its part when it has one. */
export function timingTable(results, n = 10) {
  const top = slowest(results, n);
  const total = results.reduce((s, r) => s + r.sec, 0);
  return [`godot test timings: the ${top.length} slowest of ${results.length} tests (${total.toFixed(1)} s in tests):`,
    ...top.map((r, i) => `  ${String(i + 1).padStart(2)}. ${r.sec.toFixed(2).padStart(7)} s  ${r.label}${r.part ? `  [${r.part}]` : ''}`)];
}

function main(argv) {
  const cfg = readParts();
  const suites = readSuites();
  if (argv[2] === 'times') {
    let last;
    try { last = JSON.parse(fs.readFileSync(path.join(ROOT, TIMES_FILE), 'utf8')); } catch { console.log(`godotparts: no ${TIMES_FILE} yet (npm run test:godot writes it)`); return 1; }
    console.log(`last run ${last.at} (load ${last.load}, GODOT_TEST_ONLY ${last.only || 'none'})`);
    for (const p of last.parts) console.log(`  part ${p.name}: ${p.sec} s of ${p.limitS} s, ${p.passed} passed, ${p.failed} failed${p.timedOut ? ', TIMED OUT' : ''}`);
    for (const l of timingTable(last.tests)) console.log(l);
    return 0;
  }
  const errors = checkParts(cfg, suites);
  if (errors.length) { for (const e of errors) console.log(`godotparts: REFUSED ${e}`); return 1; }
  for (const p of planParts(cfg, suites, { only: process.env.GODOT_TEST_ONLY || '' })) console.log(`part ${p.name}: ${p.tests} tests, limit ${p.limitMs / 1000} s quiet`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv));
