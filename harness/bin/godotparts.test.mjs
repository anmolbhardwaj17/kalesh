import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkParts, onlyKeeps, parseResults, planParts, readParts, readSuites, slowest, summaryOf, testsOf, timingTable } from './godotparts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const SUITES = [
  { name: 'test_a.gd', text: 'extends RefCounted\nfunc test_one() -> void:\n\tpass\nfunc test_two() -> void:\n\tpass\nfunc _helper() -> void:\n\tpass\n' },
  { name: 'test_traffic_b.gd', text: 'func test_soak() -> void:\n\tpass\nstatic func test_static_one() -> void:\n\tpass\nfunc test_quick() -> void:\n\tpass\n' },
  { name: 'test_all_slow.gd', text: 'func test_long() -> void:\n\tpass\n' },
];
const cfg = (tests, main = 420, slow = 300) => ({ main: { limitS: main }, slow: { limitS: slow, tests } });

describe('godotparts: the config is checked before anything runs', () => {
  it('reads test methods the way the runner calls them (every test_* method, static ones too, no helpers)', () => {
    expect(testsOf(SUITES[0].text)).toEqual(['test_one', 'test_two']);
    expect(testsOf(SUITES[1].text)).toEqual(['test_soak', 'test_static_one', 'test_quick']);
    expect(testsOf('')).toEqual([]);
  });
  it('accepts a slow set of real labels, as strings or {test, why}', () => {
    expect(checkParts(cfg([{ test: 'test_traffic_b test_soak', why: 'soak' }, 'test_all_slow test_long']), SUITES)).toEqual([]);
    expect(checkParts(cfg([]), SUITES)).toEqual([]);
  });
  it('refuses a label of a suite that is not in SUITES, a missing method, a bad form and a duplicate', () => {
    const e = checkParts(cfg(['test_gone test_x', 'test_a test_three', 'test_a', 'test_a test_one', 'test_a test_one', { why: 'no test' }]), SUITES);
    expect(e).toHaveLength(5);
    expect(e[0]).toMatch(/suite test_gone\.gd is not in run_tests\.gd SUITES/);
    expect(e[1]).toMatch(/test_a\.gd has no method test_three/);
    expect(e[2]).toMatch(/is not "<suite> <test>"/);
    expect(e[3]).toMatch(/test_a test_one is listed twice/);
    expect(e[4]).toMatch(/is not "<suite> <test>"/);
  });
  it('refuses a limit that is missing, zero, negative or not a number, and a slow set that is not a list', () => {
    expect(checkParts(cfg([], 0, 300), SUITES)[0]).toMatch(/main\.limitS must be a positive number/);
    expect(checkParts(cfg([], 420, -1), SUITES)[0]).toMatch(/slow\.limitS must be a positive number/);
    expect(checkParts(cfg([], '420', 300), SUITES)[0]).toMatch(/main\.limitS/);
    expect(checkParts({ main: { limitS: 420 } }, SUITES)).toEqual(['slow.limitS must be a positive number of seconds (is undefined)', 'slow.tests must be a list of {test: "<suite> <test>", why}']);
  });
});

describe('godotparts: the parts plan', () => {
  it('runs every test once: the main part skips the slow set, the slow part picks only it', () => {
    const p = planParts(cfg(['test_traffic_b test_soak', 'test_all_slow test_long']), SUITES);
    expect(p.map((x) => x.name)).toEqual(['main', 'slow']);
    expect(p[0].env).toEqual({ GODOT_TEST_SKIP: 'test_traffic_b test_soak,test_all_slow test_long', GODOT_TEST_PICK: '' });
    expect(p[1].env).toEqual({ GODOT_TEST_SKIP: '', GODOT_TEST_PICK: 'test_traffic_b test_soak,test_all_slow test_long' });
    expect(p[0].tests + p[1].tests).toBe(6);
    expect(p.map((x) => x.limitMs)).toEqual([420000, 300000]);
  });
  it('has no slow part when the slow set is empty', () => {
    const p = planParts(cfg([]), SUITES);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ name: 'main', tests: 6, env: { GODOT_TEST_SKIP: '', GODOT_TEST_PICK: '' } });
  });
  it('follows GODOT_TEST_ONLY like the runner: a slow test of a kept suite still runs, a part with no test is left out', () => {
    const c = cfg(['test_traffic_b test_soak', 'test_all_slow test_long']);
    expect(planParts(c, SUITES, { only: 'test_traffic_b' }).map((x) => [x.name, x.tests, x.env.GODOT_TEST_PICK])).toEqual([['main', 2, ''], ['slow', 1, 'test_traffic_b test_soak']]);
    expect(planParts(c, SUITES, { only: '/test_a.gd' }).map((x) => x.name)).toEqual(['main']);
    // a suite of slow tests only: no main part (the runner fails a run that passes nothing)
    expect(planParts(c, SUITES, { only: 'test_all_slow' }).map((x) => [x.name, x.tests])).toEqual([['slow', 1]]);
    expect(planParts(c, SUITES, { only: 'test_nothing' })).toEqual([]);
    expect(onlyKeeps(' test_a , x', 'test_a.gd')).toBe(true);
    expect(onlyKeeps('', 'test_a.gd')).toBe(true);
    expect(onlyKeeps('test_b', 'test_a.gd')).toBe(false);
  });
  it('widens each limit by the busy factor, and KALESH_GODOT_TEST_MS replaces every limit', () => {
    const c = cfg(['test_traffic_b test_soak']);
    expect(planParts(c, SUITES, { busy: true }).map((x) => x.limitMs)).toEqual([1260000, 900000]);
    expect(planParts(c, SUITES, { busy: true, overrideMs: 5000 }).map((x) => x.limitMs)).toEqual([5000, 5000]);
  });
});

describe('godotparts: timings from the runner output', () => {
  const out = [
    'PASS test_a test_one (3 checks, 0.12 s)',
    '    a print line of the test (2.00 s)',
    'FAIL test_a test_two (4.50 s)',
    '    expected 1 got 2',
    'SKIP test_traffic_b test_quick: no tiles in this checkout (0.01 s)',
    'PASS test_traffic_b test_soak (9 checks, 78.40 s)',
    'PASS test_old test_line (5 checks)',
    'godot tests: 2 passed, 1 failed',
  ].join('\n');
  it('reads PASS, FAIL and SKIP lines with their seconds and leaves out lines without them', () => {
    expect(parseResults(out)).toEqual([
      { label: 'test_a test_one', status: 'PASS', sec: 0.12 },
      { label: 'test_a test_two', status: 'FAIL', sec: 4.5 },
      { label: 'test_traffic_b test_quick', status: 'SKIP', sec: 0.01 },
      { label: 'test_traffic_b test_soak', status: 'PASS', sec: 78.4 },
    ]);
    expect(parseResults('')).toEqual([]);
  });
  it('reads the summary, and null when the run was cut before it', () => {
    expect(summaryOf(out)).toEqual({ passed: 2, failed: 1 });
    expect(summaryOf('PASS test_a test_one (1 checks, 0.1 s)')).toBeNull();
  });
  it('tables the slowest first, at most n, with the part', () => {
    const r = parseResults(out).map((x) => ({ ...x, part: x.label.includes('soak') ? 'slow' : 'main' }));
    expect(slowest(r, 2).map((x) => x.sec)).toEqual([78.4, 4.5]);
    const t = timingTable(r, 2);
    expect(t[0]).toBe('godot test timings: the 2 slowest of 4 tests (83.0 s in tests):');
    expect(t[1]).toMatch(/^ {3}1\. {3}78\.40 s {2}test_traffic_b test_soak {2}\[slow\]$/);
    expect(timingTable([], 10)).toEqual(['godot test timings: the 0 slowest of 0 tests (0.0 s in tests):']);
  });
});

describe('godotparts: files', () => {
  it('reads the config and SUITES of a scratch root (HARNESS_ROOT copy, never the real state)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'godotparts-'));
    try {
      fs.mkdirSync(path.join(tmp, 'harness/verify'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'game/tests'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'harness/verify/godot_parts.json'), JSON.stringify(cfg(['test_a test_one'])));
      fs.writeFileSync(path.join(tmp, 'game/tests/run_tests.gd'), 'const SUITES := [\n\t"res://tests/test_a.gd",\n\t"res://tests/test_missing.gd",\n]\n');
      fs.writeFileSync(path.join(tmp, 'game/tests/test_a.gd'), SUITES[0].text);
      const suites = readSuites(tmp);
      expect(suites.map((s) => [s.name, s.text.length > 0])).toEqual([['test_a.gd', true], ['test_missing.gd', false]]);
      expect(checkParts(readParts(tmp), suites)).toEqual([]);
      expect(checkParts(cfg(['test_missing test_x']), suites)[0]).toMatch(/test_missing\.gd has no method test_x/);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  it('the repo config names only real tests and both parts together run every test of SUITES once', () => {
    const suites = readSuites(ROOT);
    const c = readParts(ROOT);
    expect(checkParts(c, suites)).toEqual([]);
    const all = suites.reduce((n, s) => n + testsOf(s.text).length, 0);
    expect(planParts(c, suites).reduce((n, p) => n + p.tests, 0)).toBe(all);
  });
});
