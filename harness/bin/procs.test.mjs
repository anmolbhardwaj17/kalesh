// Process registry and reaper (P2-142). Every real process here is a `sleep` this test starts itself, in a scratch root
// (HARNESS_ROOT), so the reaper never sees the machine's own processes as this repo's.
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { planReap, familyOrphan, liveProcesses, descendants, checkoutOf } from './procs.mjs';

const ROOT = '/repo';
const T0 = Date.parse('2026-11-16T10:00:00Z');
const proc = (pid, ppid, comm, args = comm, start = T0) => ({ pid, ppid, comm, args, start, lstart: `L${pid}` });
const entry = (pid, task, purpose = 'p') => ({ pid, task, purpose, kind: 'heavy', checkout: ROOT, lstart: `L${pid}`, started: new Date(T0).toISOString() });
const base = { root: ROOT, self: 9999, now: T0 + 3600e3, branchOf: () => '' };

describe('reap plan (pure)', () => {
  const table = [proc(1, 0, '/sbin/launchd'), proc(9999, 500, 'node'), proc(500, 1, 'zsh'),
    proc(10, 500, 'node', 'node harness/bin/verify.mjs'), proc(11, 10, '/Applications/Godot.app/Contents/MacOS/Godot', 'Godot --path /repo/game --quit-after 7200'),
    proc(20, 500, 'node', 'node harness/bin/verify.mjs')];
  it('reaps a registered process of a finished task with its children and keeps one of a task still doing', () => {
    const r = planReap({ ...base, table, registry: [entry(10, 'P1-001'), entry(20, 'P1-002')], statuses: { 'P1-001': 'done', 'P1-002': 'doing' } });
    expect(r.kill.map((k) => k.pid)).toEqual([10]);
    expect(r.kill[0].tree.map((x) => x.pid)).toEqual([10, 11]);
    expect(r.keep.find((k) => k.pid === 20).reason).toContain('doing');
  });
  it('never reaps a reused pid (start time differs) and prunes its entry', () => {
    const r = planReap({ ...base, table, registry: [{ ...entry(10, 'P1-001'), lstart: 'other' }], statuses: { 'P1-001': 'done' } });
    expect(r.kill).toEqual([]); expect(r.prune).toEqual([10]);
  });
  it('keeps entries with no task, an unknown task, and itself or its parents', () => {
    const r = planReap({ ...base, table, registry: [entry(10, ''), entry(20, 'ZZ-1'), entry(500, 'P1-001'), entry(9999, 'P1-001')], statuses: { 'P1-001': 'done' } });
    expect(r.kill).toEqual([]);
  });
  it('keeps a tree that holds a protected pid (the dashboard) or cloudflared', () => {
    const t = [...table, proc(12, 10, '/usr/local/bin/cloudflared')];
    expect(planReap({ ...base, table: t, registry: [entry(10, 'P1-001')], statuses: { 'P1-001': 'done' } }).kill).toEqual([]);
    expect(planReap({ ...base, table, registry: [entry(10, 'P1-001')], statuses: { 'P1-001': 'done' }, protect: new Set([11]) }).kill).toEqual([]);
  });
  it('a --task reap only touches that task', () => {
    const r = planReap({ ...base, table, registry: [entry(10, 'P1-001'), entry(20, 'P1-002')], statuses: { 'P1-001': 'done', 'P1-002': 'done' }, task: 'P1-002' });
    expect(r.kill.map((k) => k.pid)).toEqual([20]);
  });
  it('reaps an orphan harness Godot of a finished task branch, keeps young ones, editors, play copies, other repos and the owner\'s apps', () => {
    const godot = '/Applications/Godot.app/Contents/MacOS/Godot';
    const t = [proc(1, 0, '/sbin/launchd'), proc(9999, 1, 'node'),
      proc(30, 1, godot, 'Godot --path /repo/game --quit-after 7200 -- --debug'),
      proc(31, 1, godot, 'Godot --path /repo/game --editor'),
      proc(32, 1, godot, 'Godot --path /repo/harness/reports/play/abc/game --quit-after 120'),
      proc(33, 1, godot, 'Godot --path /other/game --quit-after 7200'),
      proc(34, 1, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
      proc(35, 1, godot, 'Godot --path /repo/.worktrees/lane2/game --quit-after 7200', T0 + 3600e3 - 5000),
      proc(36, 1, '/opt/homebrew/bin/ffmpeg', 'ffmpeg -i a.mp4 b.mp4'),
      proc(37, 1, '/opt/homebrew/bin/ffmpeg', 'ffmpeg -i a.mp4 b.mp4')];
    const cwds = new Map([[30, '/repo'], [31, '/repo'], [32, '/repo'], [33, '/other'], [34, '/'], [35, '/repo/.worktrees/lane2'], [36, '/repo/.worktrees/map'], [37, '/repo/.worktrees/lane2']]);
    const branchOf = (dir) => ({ '/repo': 'P1-001', '/repo/.worktrees/map': 'P1-003', '/repo/.worktrees/lane2': 'P1-002' })[dir] || '';
    const r = planReap({ ...base, table: t, registry: [], statuses: { 'P1-001': 'done', 'P1-002': 'doing', 'P1-003': 'done' }, cwds, branchOf });
    expect(r.kill.map((k) => k.pid).sort()).toEqual([30, 36]);
    expect(r.keep.map((k) => k.pid).sort()).toEqual([35, 37]);
    expect(r.keep.find((k) => k.pid === 35).reason).toBe('orphan, too young');
    expect(r.keep.find((k) => k.pid === 37).reason).toContain('P1-002 is doing');
  });
  it('an orphan whose task cannot be named is kept', () => {
    const t = [proc(1, 0, '/sbin/launchd'), proc(40, 1, '/opt/homebrew/bin/ffmpeg', 'ffmpeg x')];
    const r = planReap({ ...base, table: t, registry: [], statuses: {}, cwds: new Map([[40, '/repo/.worktrees/verify']]) });
    expect(r.kill).toEqual([]); expect(r.keep[0].reason).toContain('cannot be named');
  });
  it('familyOrphan needs ppid 1 and a repo path; checkoutOf finds the worktree', () => {
    expect(familyOrphan(proc(1, 2, '/x/ffmpeg'), { root: ROOT, cwd: '/repo' })).toBeNull();
    expect(familyOrphan(proc(1, 1, '/x/node'), { root: ROOT, cwd: '/repo' })).toBeNull();
    expect(familyOrphan(proc(1, 1, '/x/ffmpeg', 'ffmpeg -i /repo/a.mp4'), { root: ROOT, cwd: '/' })).toBe('ffmpeg');
    expect(checkoutOf('/repo/.worktrees/map/game', ROOT)).toBe('/repo/.worktrees/map');
    expect(checkoutOf('/repo/game', ROOT)).toBe(ROOT);
  });
  it('liveProcesses lists purpose, age and children, and leaves out dead entries', () => {
    const live = liveProcesses({ table, registry: [entry(10, 'P1-001', 'verify quick'), entry(77, 'P1-001')], now: T0 + 125e3 });
    expect(live).toHaveLength(1);
    expect(live[0]).toMatchObject({ pid: 10, purpose: 'verify quick', task: 'P1-001', ageS: 125, children: ['Godot'] });
    expect(descendants(table, 500).map((p) => p.pid).sort((a, b) => a - b)).toEqual([10, 11, 20, 9999]);
  });
});

describe('registry and reaper on real processes (fake sleeps, scratch root)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'procs-test-'));
  const script = path.resolve(import.meta.dirname, 'procs.mjs');
  const env = { ...process.env, HARNESS_ROOT: root, KALESH_PROCS_DIR: '' };
  delete env.KALESH_PROCS_DIR;
  fs.mkdirSync(path.join(root, 'harness', 'state'), { recursive: true });
  fs.writeFileSync(path.join(root, 'harness', 'state', 'backlog.json'), JSON.stringify({ phases: [], tasks: [{ id: 'T1-001', status: 'done' }, { id: 'T1-002', status: 'doing' }] }));
  const run = (...a) => execFileSync('node', [script, ...a], { env, cwd: root, encoding: 'utf8' });
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const kids = [];
  afterAll(() => { for (const p of kids) { try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } } fs.rmSync(root, { recursive: true, force: true }); });

  it('registers, lists, and reap --yes kills a fake leftover and an orphan, keeping a live task\'s process', async () => {
    const dead = spawn('sleep', ['300'], { stdio: 'ignore' }); kids.push(dead.pid);
    const live = spawn('sleep', ['301'], { stdio: 'ignore' }); kids.push(live.pid);
    run('register', '--pid', String(dead.pid), '--task', 'T1-001', '--purpose', 'fake leftover');
    run('register', '--pid', String(live.pid), '--task', 'T1-002', '--purpose', 'fake live check');
    // A fake orphan: sleep under the name ffmpeg (a symlink: macOS kills a copied system binary), started from the scratch root
    // by a shell that exits, so its parent becomes pid 1.
    const ff = path.join(root, 'ffmpeg');
    fs.symlinkSync('/bin/sleep', ff);
    execFileSync('git', ['init', '-q', '-b', 'task/T1-001-x'], { cwd: root });
    const orphan = Number(execFileSync('sh', ['-c', `"${ff}" 302 >/dev/null 2>&1 & echo $!`], { cwd: root, encoding: 'utf8' }).trim()); kids.push(orphan);
    const list = run('list');
    expect(list).toContain('fake leftover'); expect(list).toContain('fake live check');
    const dry = run('reap', '--min-age', '0');
    expect(dry).toContain(`would reap ${dead.pid}`); expect(dry).toContain(`would reap ${orphan}`); expect(dry).toContain(`keep ${live.pid}`);
    expect(alive(dead.pid) && alive(orphan)).toBe(true);
    const out = run('reap', '--yes', '--min-age', '0');
    expect(out).toContain(`reap ${dead.pid}`);
    await new Promise((r) => setTimeout(r, 300));
    expect(alive(orphan)).toBe(false);
    expect(dead.exitCode !== null || dead.signalCode !== null).toBe(true);
    expect(alive(live.pid)).toBe(true);
    expect(fs.existsSync(path.join(root, 'harness', 'state', 'procs', `${dead.pid}.json`))).toBe(false);
    expect(run('list')).not.toContain('fake leftover');
    live.kill('SIGKILL');
  }, 30000);
});

describe('task.mjs done runs the reaper (scratch root)', () => {
  it('kills the registered process of the task just closed and keeps another task\'s', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'procs-done-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(path.join(root, 'harness', d), { recursive: true });
    fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ game: 'T', owner: 'O' }));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(path.join(root, 'harness', 'state', 'state.json'), '{}');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'journal.md'), '');
    const t = (id) => ({ id, phase: 'P1', title: id, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'doing', attempts: 1, notes: [] });
    fs.writeFileSync(path.join(root, 'harness', 'state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P1', name: 'P1', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [t('T1-001'), t('T1-002')] }));
    const env = { ...process.env, HARNESS_ROOT: root };
    delete env.KALESH_PROCS_DIR;
    const a = spawn('sleep', ['303'], { stdio: 'ignore' }); const b = spawn('sleep', ['304'], { stdio: 'ignore' });
    const procsCli = path.resolve(import.meta.dirname, 'procs.mjs');
    try {
      execFileSync('node', [procsCli, 'register', '--pid', String(a.pid), '--task', 'T1-001', '--purpose', 'left behind'], { env });
      execFileSync('node', [procsCli, 'register', '--pid', String(b.pid), '--task', 'T1-002', '--purpose', 'still working'], { env });
      const out = execFileSync('node', [path.resolve(import.meta.dirname, 'task.mjs'), 'done', 'T1-001', '--summary', 'x'], { env, encoding: 'utf8' });
      expect(out).toContain('done T1-001');
      expect(out).toContain(`reap ${a.pid} sleep: registered "left behind"`);
      await new Promise((r) => setTimeout(r, 300));
      expect(a.exitCode !== null || a.signalCode !== null).toBe(true);
      expect(b.exitCode === null && b.signalCode === null).toBe(true);
    } finally {
      a.kill('SIGKILL'); b.kill('SIGKILL'); fs.rmSync(root, { recursive: true, force: true });
    }
  }, 30000);
});
