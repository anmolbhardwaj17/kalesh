// P2-1080: the plan of npm run check:merge (mergecheck_plan.mjs) and the flag handling of mergecheck.mjs.
import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globRe, names, planMerge, describePlan, relatedTests } from './mergecheck_plan.mjs';
import { importGraph } from './mergecheck.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(ROOT, 'harness/bin/mergecheck.mjs');

const cfg = {
  ownFolderMax: 3,
  maxGodotSuites: 3,
  smoke: { core: ['boot_title', 'hooks_contract'], maxExtras: 2, maxScenarioSec: 100 },
  ignore: ['harness/state/', 'harness/reports/'],
  areas: [
    { path: 'harness/verify/scripts/', smoke: true },
    { path: 'game/world/', godot: ['test_tiles.gd'] },
    { path: 'game/world/streaming/', godot: ['test_streaming.gd'], scenarios: ['all_a', 'stream_a', 'perf_a', 'slow_a'] },
    { path: 'tools/bake/', vitest: ['tools/bake/**/*.test.ts'] },
  ],
};
const texts = {
  'harness/bin/a.test.mjs': "import './a.mjs'",
  'harness/bin/b.test.mjs': "spawn('harness/bin/lonely.mjs')",
  'harness/bin/c.test.mjs': '',
  'harness/bin/d.test.mjs': "readFileSync('harness/data/rules.json')",
  'tools/bake/x.test.ts': '',
  'tools/bake/deep/y.test.ts': '',
  'tools/geo/p.test.ts': '',
  'tools/misc/m.test.ts': '',
};
const index = {
  vitestTests: Object.keys(texts),
  testText: (t) => texts[t] || '',
  suites: [
    { name: 'test_tiles.gd', text: '' },
    { name: 'test_streaming.gd', text: '' },
    { name: 'test_vehicle.gd', text: 'preload("res://vehicles/car.gd")' },
    { name: 'test_traffic.gd', text: 'var c := TrafficCar.new()' },
    { name: 'test_plots.gd', text: 'preload("res://world/plots/plot_a.gd")' },
  ],
  classOf: (f) => (f === 'game/ai/traffic_car.gd' ? 'TrafficCar' : null),
  importers: new Map([['harness/bin/a.mjs', ['harness/bin/a.test.mjs', 'harness/bin/mid.mjs']], ['harness/bin/mid.mjs', ['harness/bin/c.test.mjs']]]),
};
const smokeIndex = {
  all: [{ name: 'boot_title' }, { name: 'hooks_contract' }, { name: 'stream_a' }, { name: 'perf_a', perf: true }, { name: 'slow_a' }, { name: 'drive_q' }, { name: 'all_a', allOnly: true }],
  timings: { slow_a: 300000, stream_a: 10000 },
  quick: { areas: [{ path: 'game/vehicles/', scenarios: ['drive_q'] }] },
};
const plan = (changed) => planMerge({ cfg, changed, index, smokeIndex });
const testsOf = (p) => p.vitest.tests.map((t) => t.file);

describe('mergecheck plan', () => {
  it('globs: * stays in a folder, ** crosses folders', () => {
    expect(globRe('tools/bake/*.test.ts').test('tools/bake/x.test.ts')).toBe(true);
    expect(globRe('tools/bake/*.test.ts').test('tools/bake/deep/y.test.ts')).toBe(false);
    expect(globRe('tools/bake/**/*.test.ts').test('tools/bake/deep/y.test.ts')).toBe(true);
    expect(globRe('tools/bake/**/*.test.ts').test('tools/bake/x.test.ts')).toBe(true);
  });

  it('a file is named as a whole word, not inside a longer name', () => {
    expect(names('lib.mjs').test("import { x } from './lib.mjs';")).toBe(true);
    expect(names('lib.mjs').test("import { x } from './refine_lib.mjs';")).toBe(false);
    expect(names('harness/data/rules.json').test("read('harness/data/rules.json')")).toBe(true);
  });

  it('a harness only change runs vitest related plus the sibling test and starts no game', () => {
    const p = plan(['harness/bin/a.mjs', 'harness/state/journal.md']);
    expect(p.vitest.related).toEqual(['harness/bin/a.mjs']);
    // the sibling first, then a test that imports it through mid.mjs
    expect(testsOf(p)).toEqual(['harness/bin/a.test.mjs', 'harness/bin/c.test.mjs']);
    expect(p.vitest.tests[1].why).toBe('imports a.mjs (2 steps)');
    expect(p.godot.suites).toEqual([]);
    expect(p.smoke).toBeNull();
    expect(p.typecheck.godotParse).toBe(false);
    expect(p.files.find((f) => f.file === 'harness/state/journal.md').ignored).toBe(true);
    expect(describePlan(p, { changedFrom: 'x' }).join('\n')).toContain('no game starts');
  });

  it('an unmapped path runs the tests of its own folder and says so, never the full suite', () => {
    const p = plan(['tools/geo/new_thing.ts']);
    expect(testsOf(p)).toEqual(['tools/geo/p.test.ts']);
    expect(p.files[0].how).toMatch(/no mapping: 1 vitest of its own folder tools\/geo/);
    expect(p.files[0].how).toMatch(/never the full suite/);
    expect(testsOf(p).length).toBeLessThan(index.vitestTests.length);
  });

  it('an unmapped file in a big folder runs only the folder tests that name it', () => {
    const p = plan(['harness/bin/lonely.mjs']);
    expect(testsOf(p)).toEqual(['harness/bin/b.test.mjs']);
    expect(p.files[0].how).toMatch(/only those naming lonely\.mjs/);
  });

  it('an unmapped data file also runs the tests that name its repo path', () => {
    const p = plan(['harness/data/rules.json']);
    expect(testsOf(p)).toEqual(['harness/bin/d.test.mjs']);
    expect(p.files[0].how).toMatch(/0 vitest of its own folder harness\/data, 1 more naming its path/);
  });

  it('an unmapped folder with no tests runs nothing and says so', () => {
    const p = plan(['public/assets/textures/t.webp']);
    expect(testsOf(p)).toEqual([]);
    expect(p.files[0].how).toMatch(/no mapping: 0 vitest/);
  });

  it('a tools change takes its area globs, no Godot and no smoke', () => {
    const p = plan(['tools/bake/roads.ts']);
    expect(testsOf(p).sort()).toEqual(['tools/bake/deep/y.test.ts', 'tools/bake/x.test.ts']);
    expect(p.vitest.related).toEqual(['tools/bake/roads.ts']);
    expect(p.godot.suites).toEqual([]);
    expect(p.smoke).toBeNull();
  });

  it('a game/world change: most specific area suites, suites naming it, godot parse, smoke with area scenarios', () => {
    const p = plan(['game/world/streaming/loader.gd']);
    expect(p.godot.suites.map((s) => s.name)).toEqual(['test_streaming.gd']);
    expect(p.typecheck.godotParse).toBe(true);
    expect(p.vitest.related).toEqual([]);
    // perf_a is never taken, slow_a is over maxScenarioSec
    expect(p.smoke.scenarios).toEqual(['boot_title', 'hooks_contract', 'stream_a']);
    expect(p.smoke.skipped.join(' ')).toMatch(/perf_a \(perf/);
    expect(p.smoke.skipped.join(' ')).toMatch(/all_a \(allOnly/);
    expect(p.smoke.skipped.join(' ')).toMatch(/slow_a \(last 300 s/);
  });

  it('a game file with no area: suites naming its res:// path or class_name, smoke extras from quick.json', () => {
    const p = plan(['game/vehicles/car.gd', 'game/ai/traffic_car.gd']);
    expect(p.godot.suites.map((s) => s.name)).toEqual(['test_vehicle.gd', 'test_traffic.gd']);
    expect(p.smoke.scenarios).toEqual(['boot_title', 'hooks_contract', 'drive_q']);
  });

  it('an unmapped game file nothing names: suites loading from its folder', () => {
    const p = plan(['game/world/plots/plot_b.gd']);
    // the game/world/ area gives test_tiles.gd; test_plots.gd loads from game/world/plots/ but the area maps the file
    expect(p.godot.suites.map((s) => s.name)).toEqual(['test_tiles.gd']);
    const q = planMerge({ cfg: { ...cfg, areas: [] }, changed: ['game/world/plots/plot_b.gd'], index, smokeIndex });
    expect(q.godot.suites.map((s) => s.name)).toEqual(['test_plots.gd']);
    expect(q.files[0].how).toMatch(/1 godot suites loading from game\/world\/plots/);
  });

  it('a changed suite or test file runs itself; a test change under game/tests starts no smoke', () => {
    const p = plan(['game/tests/test_vehicle.gd', 'harness/bin/c.test.mjs']);
    expect(p.godot.suites.map((s) => s.name)).toEqual(['test_vehicle.gd']);
    expect(testsOf(p)).toEqual(['harness/bin/c.test.mjs']);
    expect(p.smoke).toBeNull();
  });

  it('related walks the import graph up to its depth and stops at test files', () => {
    const imp = new Map([['m.mjs', ['x.test.mjs', 'n.mjs']], ['n.mjs', ['o.mjs', 'y.test.mjs']], ['o.mjs', ['z.test.mjs']]]);
    const tests = new Set(['x.test.mjs', 'y.test.mjs', 'z.test.mjs']);
    expect([...relatedTests('m.mjs', imp, tests, 4)]).toEqual([['x.test.mjs', 1], ['y.test.mjs', 2], ['z.test.mjs', 3]]);
    expect([...relatedTests('m.mjs', imp, tests, 2).keys()]).toEqual(['x.test.mjs', 'y.test.mjs']);
  });

  it('vitest files are capped by count and time, a changed test always runs, faster first within a tier', () => {
    const tight = { ...cfg, ownFolderMax: 99, maxVitestFiles: 2, vitestBudgetSec: 100, vitestWorkers: 1 };
    const idx = { ...index, times: { 'harness/bin/b.test.mjs': 1, 'harness/bin/d.test.mjs': 500 } };
    const p = planMerge({ cfg: tight, changed: ['harness/bin/lonely.mjs', 'harness/bin/c.test.mjs'], index: idx, smokeIndex });
    // c.test changed; own folder: b (1 s) first, then a and c? a (8 s guess) fits the count of 2, d (500 s) is over
    expect(testsOf(p)).toEqual(['harness/bin/c.test.mjs', 'harness/bin/b.test.mjs']);
    expect(p.vitest.capped).toEqual(['harness/bin/a.test.mjs', 'harness/bin/d.test.mjs']);
    expect(describePlan(p, { changedFrom: 'x' }).join('\n')).toMatch(/skipped by the cap \(2, the window runs them\)/);
  });

  it('the import graph of the real tree finds the importers of quickset.mjs', () => {
    const g = importGraph();
    expect(g.get('harness/bin/quickset.mjs')).toEqual(expect.arrayContaining(['harness/bin/quickset.test.mjs', 'harness/bin/verify.mjs', 'harness/bin/mergecheck_plan.mjs']));
  });

  it('Godot suites are capped, changed suites first', () => {
    const big = { ...cfg, areas: [{ path: 'game/', godot: ['test_tiles.gd', 'test_streaming.gd', 'test_vehicle.gd', 'test_traffic.gd'] }] };
    const p = planMerge({ cfg: big, changed: ['game/x.gd', 'game/tests/test_plots.gd'], index, smokeIndex });
    expect(p.godot.suites.map((s) => s.name)).toEqual(['test_plots.gd', 'test_tiles.gd', 'test_streaming.gd']);
    expect(p.godot.capped).toEqual(['test_vehicle.gd', 'test_traffic.gd']);
  });

  it('a smoke area outside game/ starts the smoke; a suite name not in SUITES is a note', () => {
    const p = plan(['harness/verify/scripts/drive.js']);
    expect(p.smoke.scenarios).toEqual(['boot_title', 'hooks_contract']);
    const q = planMerge({ cfg: { ...cfg, areas: [{ path: 'game/', godot: ['test_gone.gd'] }] }, changed: ['game/a.gd'], index, smokeIndex });
    expect(q.notes.join(' ')).toMatch(/test_gone\.gd .* not in run_tests\.gd SUITES/);
  });

  it('the real merge_check.json parses and names only existing suites and tests', () => {
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/verify/merge_check.json'), 'utf8'));
    const runner = fs.readFileSync(path.join(ROOT, 'game/tests/run_tests.gd'), 'utf8');
    for (const a of real.areas) {
      for (const s of a.godot || []) expect(runner, `${a.path}: ${s}`).toContain(`"res://tests/${s}"`);
      for (const g of a.vitest || []) if (!g.includes('*')) expect(fs.existsSync(path.join(ROOT, g)), `${a.path}: ${g}`).toBe(true);
    }
  });
});

describe('mergecheck cli', () => {
  it('a wrong flag prints the usage and exits non-zero', () => {
    const r = spawnSync('node', [CLI, '--bogus'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/unknown --bogus/);
    expect(r.stdout).toMatch(/--dry\s+print the plan, run nothing/);
  });

  it('--dry with --changed prints the plan and runs nothing', () => {
    const out = execFileSync('node', [CLI, '--dry', '--changed', 'harness/bin/quickset.mjs'], { cwd: ROOT, encoding: 'utf8' });
    expect(out).toMatch(/merge check plan: 1 changed files \(simulated by --changed\)/);
    expect(out).toMatch(/harness\/bin\/quickset.test.mjs \(sibling test[,)]/);
    expect(out).toMatch(/smoke: none/);
    expect(out).toMatch(/--dry, nothing run/);
  });
});
