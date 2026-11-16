// Tests for the partial state (P2-129): task.mjs partial, the per-lane limit in next, gates on open partials, status
// counts. Run on a scratch copy of the harness (HARNESS_ROOT, HARNESS_STATE=local) so the real state is never touched.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { laneOf, isLookWork, holdReason, debtList, followupChain, countedPartials } from './partials.mjs';

vi.setConfig({ testTimeout: 30000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TASK = path.join(HERE, 'task.mjs');

const phase = (id, extra = {}) => ({ id, name: `Phase ${id}`, goal: '', exit: [], milestones: [], status: 'planned', playtest: [], ...extra });
const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });

describe('partials.mjs inference', () => {
  it('reads lane and look work from real backlog titles', () => {
    expect(laneOf({ title: 'Reel scout with numbers: stills at every key' })).toBe('reel');
    expect(laneOf({ title: 'Grey test 2: road heights right on the frame' })).toBe('map');
    expect(laneOf({ title: "The game's bake reads the final road map" })).toBe('map');
    expect(laneOf({ title: 'Area pass: ITO with Pragati Maidan' })).toBe('main');
    expect(laneOf({ title: 'Area pass: ITO', lane: 'map' })).toBe('map');
    for (const t of ['Area pass: ITO with Pragati Maidan', 'Vehicles round 3: heavy vehicles detail, draw calls, paint',
      'Night street light follow-up: density of light sources', 'Golden street props placed by recipe from the asset library',
      'Shop interiors follow-up: grazing-angle streaks, glass reflection', 'Vegetation round 2: photo side by sides']) expect(isLookWork({ title: t }), t).toBe(true);
    for (const t of ['task.mjs enforces dependencies, and a new approach after a failed round', 'Two feeds on the dashboard: work in progress',
      'Reel plates with motion blur at 30 fps delivery', 'Complaint ledger: classes, permanent test views', 'Grey test 10: fly mode with the 206 places',
      'Map inspector step 4: the area view and the landmark view', 'Consolidate decisions, journal and knowledge files']) expect(isLookWork({ title: t }), t).toBe(false);
    expect(isLookWork({ title: 'Art cards: the pilot hero landmarks', kind: 'art' })).toBe(false);
    expect(isLookWork({ title: 'Consolidate files', look: true })).toBe(true);
    expect(isLookWork({ title: 'Area pass: ITO', look: false })).toBe(false);
  });

  it('a chain of partials counts once and its whole follow-up chain may go out', () => {
    const b = { tasks: [
      task('P2-001', 'Area pass: A', { status: 'partial', partial: { followup: 'P2-002', lane: 'main', reason: 'r' } }),
      task('P2-002', 'Area pass: A follow-up', { status: 'partial', partial: { followup: 'P2-003', lane: 'main', reason: 'r' } }),
      task('P2-003', 'Area pass: A round 3'),
      task('P2-004', 'Area pass: B'),
    ] };
    expect(countedPartials(b, 'main').map((t) => t.id)).toEqual(['P2-001']);
    expect(followupChain(b, 'P2-001').map((c) => c.id)).toEqual(['P2-002', 'P2-003']);
    expect(holdReason(b, b.tasks[2])).toBeNull();
    expect(holdReason(b, b.tasks[3])).toMatch(/lane main has open partial P2-001/);
    expect(debtList(b).map((d) => d.id)).toEqual(['P2-001', 'P2-002']);
  });
});

describe('task.mjs partial', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const backlog = () => JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8'));
  const writeBacklog = (b) => fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify(b));
  const setStatus = (id, status) => { const b = backlog(); b.tasks.find((t) => t.id === id).status = status; writeBacklog(b); };
  const nextId = () => run('next').stdout.split('\n')[0];
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'partials-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    writeBacklog({
      phases: [phase('P2', { status: 'active', planned: true }), phase('P3', { planned: true })],
      tasks: [
        task('P2-001', 'Area pass: Connaught Place', { status: 'done', summary: 'merged at about 7' }),
        task('P2-002', 'Area pass: ITO with Pragati Maidan', { priority: 2 }),
        task('P2-003', 'Connaught Place area follow-up: shop fronts and lights', { deps: ['P2-001'] }),
        task('P2-004', 'task.mjs enforces dependencies', { priority: 4 }),
        task('P2-005', 'Reel scout with numbers', { priority: 1 }),
        task('P2-006', 'Vehicles round 3: heavy vehicles detail', { status: 'done' }),
        task('P2-007', 'Vehicles round 4', { priority: 5 }),
      ],
    });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('a new partial blocks a new look task in the same lane, allows its follow-up and a tooling task', () => {
    setStatus('P2-005', 'done');
    expect(nextId()).toBe('TASK P2-002  [P2] Area pass: ITO with Pragati Maidan'); // nothing held yet
    const r = run('partial', 'P2-001', '--reason', 'shop fronts at 6', '--followup', 'P2-003');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('P2-001 partial, follow-up P2-003, lane main');
    const t = backlog().tasks.find((x) => x.id === 'P2-001');
    expect(t).toMatchObject({ status: 'partial', partial: { reason: 'shop fronts at 6', followup: 'P2-003', lane: 'main' } });
    // The follow-up (a look task too, its dep is the partial) goes out; the new look task P2-002 is held, though it ranks higher.
    const nx = run('next').stdout;
    expect(nx.split('\n')[0]).toBe('TASK P2-003  [P2] Connaught Place area follow-up: shop fronts and lights');
    expect(nx).toContain('Follow-up of partial P2-001');
    expect(nx).toContain('Held by an open partial (P2-129): P2-002');
    // With the follow-up finished but the partial still open, only non-look work goes out.
    setStatus('P2-003', 'done');
    expect(nextId()).toBe('TASK P2-004  [P2] task.mjs enforces dependencies');
    // Closing the partial frees the lane.
    const d = run('done', 'P2-001', '--summary', 'follow-up brought it to the bar', '--no-reap');
    expect(d.status, d.stderr).toBe(0);
    expect(d.stdout).toContain('partial closed');
    expect(backlog().tasks.find((x) => x.id === 'P2-001')).toMatchObject({ status: 'done', summary: 'merged at about 7' });
    expect(nextId()).toBe('TASK P2-002  [P2] Area pass: ITO with Pragati Maidan');
  });

  it('a partial in one lane does not hold look work of another lane, and --lane filters next', () => {
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-003').status).toBe(0);
    expect(run('tag', 'P2-002', '--lane', 'map').stdout).toContain('P2-002: lane map, look work yes (inferred)');
    expect(nextId()).toBe('TASK P2-005  [P2] Reel scout with numbers');
    expect(run('next', '--lane', 'map').stdout.split('\n')[0]).toBe('TASK P2-002  [P2] Area pass: ITO with Pragati Maidan');
    expect(run('next', '--lane', 'main').stdout.split('\n')[0]).toBe('TASK P2-003  [P2] Connaught Place area follow-up: shop fronts and lights');
  });

  it('a legacy partial is debt but holds nothing; one counted partial per lane unless chained or forced', () => {
    setStatus('P2-005', 'done');
    expect(run('partial', 'P2-006', '--reason', 'old debt', '--followup', 'P2-007', '--legacy').status).toBe(0);
    expect(nextId()).toBe('TASK P2-002  [P2] Area pass: ITO with Pragati Maidan');
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-003').status).toBe(0);
    // A second counted partial in lane main is refused...
    setStatus('P2-002', 'done');
    const r2 = run('partial', 'P2-002', '--reason', 'r2', '--followup', 'P2-004');
    expect(r2.status).toBe(1);
    expect(r2.stderr).toContain('lane main already has an open partial: P2-001');
    expect(backlog().tasks.find((x) => x.id === 'P2-002').status).toBe('done');
    // ...unless it continues the chain (the follow-up merged below the bar too)...
    setStatus('P2-003', 'done');
    const r3 = run('partial', 'P2-003', '--reason', 'still at 6.5', '--followup', 'P2-007');
    expect(r3.status, r3.stderr).toBe(0);
    expect(r3.stdout).toContain('continues the chain of P2-001');
    // ...or is forced, which is recorded.
    const r4 = run('partial', 'P2-002', '--reason', 'r2', '--followup', 'P2-004', '--force');
    expect(r4.status, r4.stderr).toBe(0);
    expect(backlog().tasks.find((x) => x.id === 'P2-002').partial.forced).toBe(true);
    const list = run('partials').stdout;
    expect(list).toContain('Debt: 4 open partial(s)');
    expect(list).toContain('P2-001 -> P2-003 (partial) -> P2-007 (todo) [lane main]');
    expect(list).toContain('P2-006 -> P2-007 (todo) [legacy]');
  });

  it('refuses bad input', () => {
    expect(run('partial', 'P2-001', '--followup', 'P2-003').status).toBe(2); // no reason
    expect(run('partial', 'P2-001', '--reason', 'r').status).toBe(2); // no follow-up
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-999').stderr).toContain('No follow-up task P2-999');
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-001').status).toBe(2);
    expect(run('partial', 'P2-002', '--reason', 'r', '--followup', 'P2-003').stderr).toContain('P2-002 is todo');
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-003', '--lane', 'moon').stderr).toContain('unknown lane moon');
  });

  it('gate and phase-done fail with an open partial; status counts done and partial separately', () => {
    for (const id of ['P2-002', 'P2-003', 'P2-004', 'P2-005', 'P2-007']) setStatus(id, 'done');
    expect(run('partial', 'P2-006', '--reason', 'old debt', '--followup', 'P2-007', '--legacy').status).toBe(0);
    const g = run('gate', 'P2');
    expect(g.status).toBe(1);
    expect(g.stdout).toContain('Open partials');
    expect(g.stdout).toContain('P2-006 (follow-up P2-007)');
    expect(g.stdout).not.toMatch(/Open tasks: .*P2-006/);
    const f = run('gate', '--final');
    expect(f.stdout).toContain('Open partials');
    const pd = run('phase-done', 'P2');
    expect(pd.status).toBe(1);
    expect(pd.stderr).toContain('P2-006 (partial)');
    const st = run('status').stdout;
    expect(st).toContain('tasks: 6 done, 1 partial, 0 todo');
    expect(st).toContain('debt: 1 open partial(s), 0 counted against a lane');
    expect(JSON.parse(run('status', '--json').stdout).tasks).toMatchObject({ done: 6, partial: 1 });
    // With every partial closed, open partials leave the gate reasons.
    expect(run('done', 'P2-006', '--summary', 'closed', '--no-reap').status).toBe(0);
    expect(run('gate', 'P2').stdout).not.toContain('Open partials');
  });

  it('a restarted partial that fails goes back to partial; done on its follow-up names the partial', () => {
    expect(run('partial', 'P2-001', '--reason', 'r', '--followup', 'P2-003').status).toBe(0);
    expect(run('start', 'P2-001').status).toBe(0);
    expect(run('fail', 'P2-001', '--reason', 'no better').stdout).toContain('P2-001 back to partial');
    expect(backlog().tasks.find((x) => x.id === 'P2-001').status).toBe('partial');
    const d = run('done', 'P2-003', '--summary', 's', '--no-reap');
    expect(d.stdout).toContain('partial P2-001 waits on P2-003');
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('[P2-001] partial: r (follow-up P2-003, lane main)');
  });
});
