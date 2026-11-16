// Tests for dependency enforcement and the new-approach rule (P2-130). CLI runs use a scratch copy of the harness
// (HARNESS_ROOT, HARNESS_STATE=local) so the real state is never touched.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDeps, sameApproach, approachCheck, doneWithOpenDeps } from './deps.mjs';

vi.setConfig({ testTimeout: 30000 });

const TASK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'task.mjs');
const phase = (id, extra = {}) => ({ id, name: `Phase ${id}`, goal: '', exit: [], milestones: [], status: 'planned', playtest: [], ...extra });
const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });

describe('deps.mjs pure logic', () => {
  it('a partial or skipped dependency is satisfied; todo, doing, blocked and missing are not', () => {
    const b = { tasks: [task('A', 'x', { status: 'partial' }), task('B', 'x', { status: 'skipped' }), task('C', 'x', { status: 'done' }),
      task('D', 'x'), task('E', 'x', { status: 'doing' }), task('F', 'x', { status: 'blocked' }),
      task('G', 'x', { deps: ['A', 'B', 'C', 'D', 'E', 'F', 'Z'] })] };
    expect(openDeps(b, b.tasks[6]).map((d) => `${d.id}:${d.status}`)).toEqual(['D:todo', 'E:doing', 'F:blocked', 'Z:missing']);
  });

  it('sameApproach: equal, reworded and contained texts match; different techniques do not', () => {
    expect(sameApproach('Use the Poly Haven brick texture', 'use poly haven brick texture!')).toBe(true);
    expect(sameApproach('hand-modelled shutters', 'hand modelled shutters in Blender')).toBe(true);
    expect(sameApproach('Poly Haven PBR textures on a box', 'procedural shader with noise masks')).toBe(false);
    expect(sameApproach('', 'x')).toBe(false);
  });

  it('approachCheck: only look work after a failed round needs it; repeats are refused', () => {
    const look = task('L', 'Area pass: ITO', { notes: ['attempt 1 failed: bland'], status: 'todo' });
    expect(approachCheck(look, undefined)).toMatchObject({ required: true });
    expect(approachCheck(look, undefined).error).toContain('--approach');
    expect(approachCheck(look, true).error).toContain('--approach');
    expect(approachCheck(look, 'photo textures from Poly Haven')).toEqual({ required: true, approach: 'photo textures from Poly Haven' });
    const second = { ...look, approaches: [{ attempt: 2, approach: 'photo textures from Poly Haven' }] };
    expect(approachCheck(second, 'Poly Haven photo textures').error).toContain('same as the one tried in attempt 2');
    expect(approachCheck(second, 'procedural noise shader').error).toBeUndefined();
    // No failed round yet: not required, an approach is just recorded. Tooling and resumes are never held.
    expect(approachCheck(task('N', 'Area pass: A'), undefined)).toEqual({ required: false, approach: null });
    expect(approachCheck(task('N', 'Area pass: A'), 'x y').approach).toBe('x y');
    expect(approachCheck(task('T', 'task.mjs enforces dependencies', { notes: ['attempt 1 failed: r'] }), undefined).required).toBe(false);
    expect(approachCheck({ ...look, status: 'doing' }, undefined).required).toBe(false);
  });

  it('doneWithOpenDeps: still-open deps and deps closed after the task are listed; partial and skipped deps are fine', () => {
    const b = { tasks: [
      task('A', 'a', { status: 'done', done: '2026-11-01T00:00:00Z' }),
      task('B', 'b', { status: 'todo' }),
      task('C', 'c', { status: 'partial', partial: { at: '2026-11-02T00:00:00Z' } }),
      task('D', 'd', { status: 'skipped' }),
      task('E', 'e', { status: 'done', done: '2026-11-03T00:00:00Z', deps: ['A', 'B', 'C', 'D'] }),
      task('F', 'f', { status: 'done', done: '2026-11-01T12:00:00Z', deps: ['C'] }), // C was merged after F closed
      task('G', 'g', { status: 'partial', partial: { at: '2026-11-04T00:00:00Z' }, deps: ['B'] }),
      task('H', 'h', { status: 'done', done: '2026-11-05T00:00:00Z', deps: ['A', 'C', 'D'] }),
    ] };
    const r = doneWithOpenDeps(b);
    expect(r.map((x) => x.id)).toEqual(['E', 'F', 'G']);
    expect(r[0].open.map((o) => o.id)).toEqual(['B']);
    expect(r[1].open[0].why).toContain('after F');
  });
});

describe('task.mjs start and done enforce dependencies and approaches', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const backlog = () => JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8'));
  const writeBacklog = (b) => fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify(b));
  const get = (id) => backlog().tasks.find((t) => t.id === id);
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'deps-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    writeBacklog({
      phases: [phase('P2', { status: 'active', planned: true })],
      tasks: [
        task('P2-001', 'Area pass: Connaught Place'),
        task('P2-002', 'Area pass: ITO', { deps: ['P2-001'] }),
        task('P2-003', 'task.mjs tooling thing', { deps: ['P2-001'] }),
        task('P2-004', 'Area pass: Karol Bagh', { status: 'partial', partial: { at: '2026-11-01T00:00:00Z', followup: 'P2-001', lane: 'main', reason: 'r' } }),
        task('P2-005', 'Something after a partial', { deps: ['P2-004'] }),
        task('P2-006', 'Lighting rig'),
      ],
    });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('start and done refuse open deps; a partial dep is fine', () => {
    const s = run('start', 'P2-002');
    expect(s.status).toBe(1);
    expect(s.stderr).toContain('start P2-002 refused');
    expect(s.stderr).toContain('P2-001 (todo)');
    expect(get('P2-002').status).toBe('todo');
    const d = run('done', 'P2-002', '--summary', 's', '--no-reap');
    expect(d.status).toBe(1);
    expect(d.stderr).toContain('done P2-002 refused');
    expect(get('P2-002').status).toBe('todo');
    expect(run('start', 'P2-005').status).toBe(0); // dep P2-004 is partial
    expect(run('done', 'P2-005', '--summary', 's', '--no-reap').status).toBe(0);
    expect(run('start', 'P2-001').status).toBe(0);
    expect(run('done', 'P2-001', '--summary', 's', '--no-reap').status).toBe(0);
    expect(run('start', 'P2-002').status).toBe(0); // dep now done
  });

  it('--force-deps overrides, needs a reason, is recorded on the task and journaled', () => {
    expect(run('start', 'P2-003', '--force-deps').status).toBe(2);
    expect(get('P2-003').status).toBe('todo');
    const s = run('start', 'P2-003', '--force-deps', 'tooling does not need P2-001 output');
    expect(s.status, s.stderr).toBe(0);
    expect(s.stdout).toContain('FORCED over open deps: P2-001:todo');
    const t = get('P2-003');
    expect(t.status).toBe('doing');
    expect(t.forcedDeps).toMatchObject([{ cmd: 'start', reason: 'tooling does not need P2-001 output', deps: ['P2-001:todo'] }]);
    const d = run('done', 'P2-003', '--summary', 's', '--no-reap', '--force-deps', 'still not needed');
    expect(d.status, d.stderr).toBe(0);
    expect(get('P2-003').forcedDeps.map((f) => f.cmd)).toEqual(['start', 'done']);
    const j = fs.readFileSync(file('state', 'journal.md'), 'utf8');
    expect(j).toContain('[P2-003] start (attempt 1)');
    expect(j).toContain('[FORCED over open deps P2-001:todo: tooling does not need P2-001 output]');
    expect(j).toContain('[FORCED over open deps P2-001:todo: still not needed]');
    const rep = run('deps-report').stdout;
    expect(rep).toContain('P2-003 [done');
    expect(rep).toContain('FORCED');
    expect(rep).toContain('Forced with --force-deps: 1');
  });

  it('after a failed round a look task needs a new --approach; a tooling task does not', () => {
    // First round: no approach needed; an approach given is recorded.
    expect(run('start', 'P2-006', '--approach', 'procedural box lights').status).toBe(0);
    expect(run('fail', 'P2-006', '--reason', 'flat and dark').status).toBe(0);
    const s2 = run('start', 'P2-006');
    expect(s2.status).toBe(1);
    expect(s2.stderr).toContain('needs --approach');
    expect(s2.stderr).toContain('procedural box lights');
    expect(get('P2-006').status).toBe('todo');
    const same = run('start', 'P2-006', '--approach', 'Procedural box lights');
    expect(same.status).toBe(1);
    expect(same.stderr).toContain('same as the one tried in attempt 1');
    const ok = run('start', 'P2-006', '--approach', 'baked light probes from the HDRI');
    expect(ok.status, ok.stderr).toBe(0);
    expect(get('P2-006').approaches.map((a) => a.attempt)).toEqual([1, 2]);
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('[approach: baked light probes from the HDRI]');
    // A tooling task restarts after a fail without --approach.
    const b = backlog(); b.tasks.find((t) => t.id === 'P2-003').deps = []; writeBacklog(b);
    expect(run('start', 'P2-003').status).toBe(0);
    expect(run('fail', 'P2-003', '--reason', 'tests red').status).toBe(0);
    expect(run('start', 'P2-003').status).toBe(0);
    // Resuming a task already doing is never held.
    expect(run('start', 'P2-006', '--approach', 'baked light probes from the HDRI').status).toBe(0);
  });

  it('deps-report lists a task closed while a dependency was open', () => {
    const b = backlog();
    b.tasks.find((t) => t.id === 'P2-002').status = 'done';
    b.tasks.find((t) => t.id === 'P2-002').done = '2026-11-10T00:00:00Z';
    writeBacklog(b);
    const rep = run('deps-report').stdout;
    expect(rep).toContain('Closed with open dependencies: 1');
    expect(rep).toContain('P2-002 [done 2026-11-10]');
    expect(rep).toContain('P2-001 (still todo)');
  });
});
