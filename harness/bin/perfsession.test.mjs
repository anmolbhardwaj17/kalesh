// P2-309: load and perf lines fail only in a quiet window (perfbudget.mjs windows), the gate refuses unjudged lines
// (gatecheck.mjs, task.mjs gate in a scratch HARNESS_ROOT), and the quiet perf session (perfwindow.mjs --session) waits,
// gives up after its time without asking anyone to pause, and prints its usage on a wrong flag. Never touches the real
// state or reports: every CLI run gets a scratch HARNESS_ROOT with HARNESS_STATE=local.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalize, judgeBudgets } from './perfbudget.mjs';
import { windowVerdict, runSession, parseSessionArgs, sessionRow } from './perfwindow.mjs';
import { failedItems, fullRunReasons, decideRetry, unjudgedLines } from './gatecheck.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const perf = (p95) => ({ cpuMs: { p50: p95 * 0.8, p95, max: p95 * 1.2 }, p95FrameMs: p95, avgFps: 1000 / Math.max(p95, 8.3), drawCalls: 100, triangles: 100000 });
const b = normalize({ frameMs: { warn: 10, fail: 12 }, fpsFloor: 55, loadMs: { warn: 8000, fail: 10000 }, presets: { default: { drawCalls: { warn: 150, fail: 300 } } } });
const quiet = windowVerdict({ loads: [3.1, 3.4], limit: 6 });
const loaded = windowVerdict({ loads: [5.5, 9.2], limit: 6 });

describe('a timed line fails only in a quiet window (P2-309)', () => {
  it('a clean window: a load time or frame time over budget fails as before', () => {
    const r = judgeBudgets({ perf: perf(14), loadMs: 11200, budgets: b, windows: { load: quiet, frame: quiet } });
    expect(r.fails.join(' ')).toMatch(/load time 11200 ms is over the fail budget 10000/);
    expect(r.fails.join(' ')).toMatch(/frame time/);
    expect(r.unjudged).toEqual([]);
    // no window at all (older callers): the same
    expect(judgeBudgets({ loadMs: 11200, budgets: b }).fails.join(' ')).toMatch(/load time/);
  });
  it('a loaded window: the same lines turn WARN with the load and "not judged", and are listed as unjudged', () => {
    const r = judgeBudgets({ perf: perf(14), loadMs: 11200, budgets: b, windows: { load: loaded, frame: loaded } });
    expect(r.fails).toEqual([]);
    expect(r.unjudged).toHaveLength(2);
    expect(r.unjudged[0]).toBe('load time 11200 ms is over the fail budget 10000 ms: not judged (load 9.2, limit 6)');
    expect(r.warnings.join(' ')).toContain('not judged (load 9.2, limit 6)');
    expect(r.unjudged[1]).toMatch(/^frame time: .*not judged \(load 9\.2, limit 6\)/);
  });
  it('a reference frame over its ratio is not clean even at a low load, and says why', () => {
    const shared = windowVerdict({ loads: [2], limit: 6, refMs: 20, quietRefMs: 14.22, maxRefRatio: 1.25 });
    const r = judgeBudgets({ perf: perf(14), budgets: b, windows: { frame: shared } });
    expect(r.fails).toEqual([]);
    expect(r.unjudged[0]).toMatch(/not judged \(load 2\.0, limit 6; reference frame 20\.00 ms is x1\.41/);
  });
  it('counts do not depend on the load: draw calls over budget fail in a loaded window', () => {
    const r = judgeBudgets({ perf: { ...perf(8), drawCalls: 400 }, budgets: b, windows: { load: loaded, frame: loaded } });
    expect(r.fails.join(' ')).toMatch(/draw calls 400 is over the fail budget 300/);
  });
  it('a line inside its budget in a loaded window is no unjudged line (a pass under load is a pass)', () => {
    expect(judgeBudgets({ perf: perf(8), loadMs: 6000, budgets: b, windows: { load: loaded, frame: loaded } }).unjudged).toEqual([]);
  });
});

describe('the gate refuses an unjudged perf or load line (P2-309)', () => {
  const rep = () => ({
    mode: 'all', ok: true, commit: 'aaaa1111', startedAt: '2026-11-25T06:00:00.000Z', finishedAt: '2026-11-25T08:00:00.000Z', consoleErrors: [], checks: {},
    boot: { ok: true, ms: 10400, unjudged: ['load time 10400 ms is over the fail budget 10000 ms: not judged (load 8.1, limit 6)'] },
    scenarios: { city_north_up: { ok: true, errors: [], unjudged: ['load time 10800 ms is over the fail budget 10000 ms: not judged (load 9.0, limit 6)'] }, calm: { ok: true, errors: [] } },
    milestones: {},
  });
  it('names each unjudged line as a gate item and a full run reason', () => {
    const r = rep();
    expect(unjudgedLines(r).map((l) => l.split(':')[0])).toEqual(['boot', 'city_north_up']);
    const ids = failedItems(r).items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['boot:load', 'scenario:city_north_up']));
    expect(ids).not.toContain('scenario:calm');
    expect(fullRunReasons(r).join(' ')).toContain('2 perf or load line(s) not judged, not a quiet window: boot, city_north_up');
  });
  it('a retry proves them only with judged numbers: an unjudged quick line or boot keeps the gate shut', () => {
    const all = rep();
    const base = { mode: 'gateretry', commit: 'b', tree: 't', startedAt: '2026-11-25T09:00:00.000Z', finishedAt: '2026-11-25T09:30:00.000Z', allCommit: all.commit, allStartedAt: all.startedAt, items: { 'scenario:city_north_up': { kind: 'run', ok: true } }, milestones: { results: {} }, consoleErrors: {} };
    const good = { ...base, quick: { ok: true, checks: {}, boot: { ok: true, unjudged: [] }, unjudged: [] } };
    expect(decideRetry({ all, retry: good, tree: 't' }).ok).toBe(true);
    const busyBoot = { ...base, quick: { ok: true, checks: {}, boot: { ok: true, unjudged: ['load time 10300 ms ...: not judged (load 7.0, limit 6)'] }, unjudged: [] } };
    expect(decideRetry({ all, retry: busyBoot, tree: 't' }).reasons.join(' ')).toContain('boot:load: not judged again');
    const busyQuick = { ...good, quick: { ...good.quick, unjudged: ['material_audit: not judged in a loaded window: load time 10170 ms'] } };
    expect(decideRetry({ all, retry: busyQuick, tree: 't' }).reasons.join(' ')).toContain('verify --quick line not judged');
  });

  describe('task.mjs gate in a scratch root', () => {
    let root;
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'perfsession-gate-'));
      for (const d of ['state', 'data', 'reports', 'requests', 'verify']) fs.mkdirSync(path.join(root, 'harness', d), { recursive: true });
      fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ game: 'T', owner: 'O' }));
      fs.writeFileSync(path.join(root, 'harness', 'data', 'milestones.json'), JSON.stringify({ milestones: [] }));
      fs.writeFileSync(path.join(root, 'harness', 'state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P1', name: 'One', goal: '', exit: ['x'], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [] }));
      fs.writeFileSync(path.join(root, 'harness', 'state', 'state.json'), '{}');
      fs.writeFileSync(path.join(root, 'harness', 'state', 'decisions.md'), '# Decisions\n');
      fs.writeFileSync(path.join(root, 'harness', 'state', 'journal.md'), '');
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
    const gate = () => spawnSync(process.execPath, [path.join(HERE, 'task.mjs'), 'gate', 'P1'], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
    it('refuses a phase gate whose full run has an unjudged line, and passes once it is judged', () => {
      const r = rep();
      fs.writeFileSync(path.join(root, 'harness', 'reports', 'latest.json'), JSON.stringify(r));
      let g = gate();
      expect(g.status).toBe(1);
      expect(g.stdout).toContain('not judged, not a quiet window: boot, city_north_up');
      const clean = { ...r, finishedAt: '2026-11-25T10:00:00.000Z', boot: { ok: true, ms: 9100 }, scenarios: { city_north_up: { ok: true, errors: [] }, calm: { ok: true, errors: [] } } };
      fs.writeFileSync(path.join(root, 'harness', 'reports', 'latest.json'), JSON.stringify(clean));
      g = gate();
      expect(g.stdout).not.toContain('not judged');
      expect(g.stdout).toContain('GATE P1 PASSED');
    });
  });
});

describe('the quiet perf session (perfwindow.mjs --session, P2-309)', () => {
  const clock = () => { let t = Date.parse('2026-11-25T10:00:00.000Z'); return { now: () => t, sleep: async (ms) => { t += ms; } }; };
  it('gives up after its time with no clean window: records not judged, never runs the scenarios', async () => {
    const c = clock();
    let ran = 0;
    const rec = await runSession({ scenarios: ['props_street_cost'], waitMs: 60 * 60000, pollMs: 2 * 60000, limit: 6, load: () => 11.4, run: async () => { ran++; return {}; }, ...c });
    expect(ran).toBe(0);
    expect(rec).toMatchObject({ judged: false, verdict: 'not judged', verify: null });
    expect(rec.wait).toMatchObject({ quiet: false, forced: true, waitedMs: 60 * 60000 });
    expect(rec.wait.polls).toHaveLength(30);
    expect(rec.reason).toBe('no clean window in 60 min (load 11.4, limit 6)');
  });
  it('waits for the window, runs the named scenarios together and keeps each number with its verdict', async () => {
    const c = clock();
    const loads = [9, 8, 5.2];
    const seen = [];
    const report = { ok: true, scenarios: {
      props_street_cost: { ok: true, errors: [], loadMs: 8000, perfWindow: { clean: true, poses: { street: { costMs: 0.21, budgetMs: 0.3, spread: 0.05, loadMax: 5.4, ratio: 1.02, clean: true, reasons: [] } }, notJudged: [] } },
      perf_baseline: { ok: true, errors: [], perf: { frameP95Ms: 6.2, cpuMs: { p95: 6.2 }, avgFps: 120, drawCalls: 811 }, perfWindow: { clean: true, poses: {} } },
    } };
    const rec = await runSession({ scenarios: ['props_street_cost', 'perf_baseline'], waitMs: 60 * 60000, pollMs: 2 * 60000, limit: 6, load: () => loads.shift(), run: async (n) => { seen.push(n); return report; }, ...c });
    expect(seen).toEqual([['props_street_cost', 'perf_baseline']]);
    expect(rec.wait).toMatchObject({ quiet: true, waitedMs: 4 * 60000 });
    expect(rec).toMatchObject({ judged: true, verdict: 'judged' });
    expect(rec.results.props_street_cost.window.street).toMatchObject({ costMs: 0.21, budgetMs: 0.3, clean: true });
    expect(rec.results.perf_baseline.perf).toMatchObject({ frameP95Ms: 6.2, drawCalls: 811 });
  });
  it('a window lost during the run makes those numbers not judged', async () => {
    const rep = { ok: true, scenarios: { a: { ok: true, perfWindow: { clean: false, poses: {}, notJudged: ['x'] } } } };
    const rec = await runSession({ scenarios: ['a'], waitMs: 1000, pollMs: 100, limit: 6, load: () => 2, run: async () => rep, ...clock() });
    expect(rec.judged).toBe(false);
    expect(rec.reason).toContain('the load rose during the run: not judged a');
    expect(sessionRow(undefined)).toEqual({ ran: false });
  });
  it('parses its flags and refuses a wrong one', () => {
    expect(parseSessionArgs(['--session', 'a,b', '--wait-min', '5']).opts).toMatchObject({ scenarios: ['a', 'b'], 'wait-min': '5' });
    expect(parseSessionArgs(['--sesion', 'a']).error).toContain('unknown argument --sesion');
    expect(parseSessionArgs(['--wait-min', 'x', '--session', 'a']).error).toContain('--wait-min must be a number');
    expect(parseSessionArgs([]).error).toContain('--session');
  });

  describe('the CLI in a scratch root', () => {
    let root;
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'perfsession-cli-'));
      fs.mkdirSync(path.join(root, 'harness', 'verify'), { recursive: true });
      fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ perfWindow: { quietLoad: 6 } }));
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
    const cli = (args, env = {}) => spawnSync(process.execPath, [path.join(HERE, 'perfwindow.mjs'), ...args], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local', ...env }, encoding: 'utf8' });
    it('a wrong flag prints the usage and exits non-zero', () => {
      const r = cli(['--sessions', 'x']);
      expect(r.status).toBe(2);
      expect(r.stdout).toContain('unknown argument --sessions');
      expect(r.stdout).toContain('perfwindow.mjs --session <scenario,scenario,...>');
    });
    it('with no clean window in its time it writes a not judged session report and exits 0', () => {
      const r = cli(['--session', 'perf_baseline', '--wait-min', '0'], { HARNESS_QUIET_LOAD: '-1' });
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('PERF SESSION: NOT JUDGED (no clean window in 0 min');
      const dir = path.join(root, 'harness', 'reports', 'perf');
      const f = fs.readdirSync(dir).find((x) => /^session_\d{4}-\d\d-\d\d_\d{4}\.json$/.test(x));
      expect(f).toBeTruthy();
      const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      expect(rec).toMatchObject({ mode: 'perfsession', judged: false, verdict: 'not judged', scenarios: ['perf_baseline'], verify: null });
    });
  });
});
