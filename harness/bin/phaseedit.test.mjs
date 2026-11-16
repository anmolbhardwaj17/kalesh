// Tests for task.mjs phase-edit (P2-097), run on a scratch copy of the harness (HARNESS_ROOT) so the real state is
// never touched. One test edits a copy of the real backlog.json and checks nothing else in it changed.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Each test spawns task.mjs several times; under load that can pass 5 s (as in signoffs.test.mjs).
vi.setConfig({ testTimeout: 30000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TASK = path.join(HERE, 'task.mjs');
const REAL_BACKLOG = path.join(HERE, '..', 'state', 'backlog.json');

const phase = (id, extra = {}) => ({ id, name: `Phase ${id}`, goal: `goal ${id}`, exit: ['e1', 'e2'], milestones: [], status: 'planned', playtest: [], ...extra });
const task = (id, phaseId, extra = {}) => ({ id, phase: phaseId, title: `t ${id}`, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });

describe('task.mjs phase-edit', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root }, encoding: 'utf8' });
  const backlog = () => JSON.parse(fs.readFileSync(path.join(root, 'harness', 'state', 'backlog.json'), 'utf8'));
  const journal = () => fs.readFileSync(path.join(root, 'harness', 'state', 'journal.md'), 'utf8');
  const writeBacklog = (b) => fs.writeFileSync(path.join(root, 'harness', 'state', 'backlog.json'), JSON.stringify(b));
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'phaseedit-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(path.join(root, 'harness', d), { recursive: true });
    fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(path.join(root, 'harness', 'state', 'state.json'), '{}');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'journal.md'), '');
    writeBacklog({
      phases: [phase('P1', { status: 'done', planned: true }), phase('P2', { status: 'active', planned: true }), phase('P3')],
      tasks: [task('P1-001', 'P1', { status: 'done' }), task('P2-001', 'P2'), task('P3-001', 'P3')],
    });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('changes only the given fields of a copy of the real backlog.json and journals it', () => {
    const real = JSON.parse(fs.readFileSync(REAL_BACKLOG, 'utf8'));
    const target = real.phases.find((p) => p.status !== 'done' && p.status !== 'active');
    expect(target).toBeTruthy();
    writeBacklog(real);
    const r = run('phase-edit', target.id, '--name', 'New name', '--exit-add', 'extra line', '--planned', 'false');
    expect(r.status, r.stderr).toBe(0);
    const after = backlog();
    const p = after.phases.find((x) => x.id === target.id);
    expect(p).toEqual({ ...target, name: 'New name', exit: [...(target.exit || []), 'extra line'], planned: false });
    // Every other phase and every task is unchanged; only the updated stamp moves.
    expect(after.phases.filter((x) => x.id !== target.id)).toEqual(real.phases.filter((x) => x.id !== target.id));
    expect(after.tasks).toEqual(real.tasks);
    expect(Object.keys(after).sort()).toEqual([...new Set([...Object.keys(real), 'updated'])].sort());
    expect(journal()).toContain(`phase ${target.id} edited: name, exit+, planned false`);
  });

  it('--goal alone keeps name and exit; --exit replaces the list; repeated --exit and --exit-add add up', () => {
    expect(run('phase-edit', 'P3', '--goal', 'new goal').status).toBe(0);
    expect(backlog().phases[2]).toMatchObject({ name: 'Phase P3', goal: 'new goal', exit: ['e1', 'e2'] });
    expect(backlog().phases[2].planned).toBeUndefined();
    expect(run('phase-edit', 'P3', '--exit', 'a|b', '--exit', 'c').status).toBe(0);
    expect(backlog().phases[2].exit).toEqual(['a', 'b', 'c']);
    expect(run('phase-edit', 'P3', '--exit-add', 'd', '--exit-add', 'e|f').status).toBe(0);
    expect(backlog().phases[2].exit).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(run('phase-edit', 'P3', '--exit', 'x', '--exit-add', 'y').status).toBe(0);
    expect(backlog().phases[2].exit).toEqual(['x', 'y']);
  });

  it('refuses a done phase, an unknown phase, no fields and a bad --planned value, and writes nothing', () => {
    const before = fs.readFileSync(path.join(root, 'harness', 'state', 'backlog.json'), 'utf8');
    const done = run('phase-edit', 'P1', '--name', 'x');
    expect(done.status).toBe(2);
    expect(done.stderr).toContain('P1 is done');
    expect(run('phase-edit', 'P9', '--name', 'x').status).toBe(2);
    expect(run('phase-edit', 'P3').status).toBe(2);
    expect(run('phase-edit', 'P3', '--planned', 'maybe').status).toBe(2);
    expect(run('phase-edit', 'P3', '--planned').status).toBe(2);
    expect(fs.readFileSync(path.join(root, 'harness', 'state', 'backlog.json'), 'utf8')).toBe(before);
    expect(journal()).toBe('');
  });

  it('planned false on a phase with seed tasks makes next print PHASE_NEEDS_PLANNING once it is active; planned clears it', () => {
    // P3 holds a seed task and has no planned flag: once active it would run the seed without a PLAN_PHASE.
    expect(run('phase-edit', 'P3', '--planned', 'false').status).toBe(0);
    expect(backlog().phases[2].planned).toBe(false);
    // While P2 is active, next still gives P2's task.
    expect(run('next').stdout).toMatch(/^TASK P2-001/);
    // Close P2: P3 becomes active and asks for planning despite its seed task.
    const b = backlog(); b.tasks[1].status = 'done'; writeBacklog(b);
    expect(run('phase-done', 'P2').status).toBe(0);
    expect(backlog().phases[2].status).toBe('active');
    expect(run('next').stdout).toMatch(/^PHASE_NEEDS_PLANNING P3/);
    expect(run('planned', 'P3').status).toBe(0);
    expect(backlog().phases[2].planned).toBe(true);
    expect(run('next').stdout).toMatch(/^TASK P3-001/);
    // --planned true does the same as planned <P>.
    expect(run('phase-edit', 'P3', '--planned', 'false').status).toBe(0);
    expect(run('next').stdout).toMatch(/^PHASE_NEEDS_PLANNING P3/);
    expect(run('phase-edit', 'P3', '--planned', 'true').status).toBe(0);
    expect(run('next').stdout).toMatch(/^TASK P3-001/);
  });

  it('help lists phase-edit', () => {
    const r = run('help');
    expect(r.stdout).toContain('phase-edit <P>');
    expect(r.stdout).toContain('--planned false|true');
  });

  it('phase-flag still adds a single --exit-add line once', () => {
    expect(run('phase-flag', 'P3', 'signoff', '--exit-add', 'style signed').status).toBe(0);
    expect(run('phase-flag', 'P3', 'signoff', '--exit-add', 'style signed').status).toBe(0);
    expect(backlog().phases[2].exit.filter((e) => e === 'style signed')).toHaveLength(1);
  });
});
