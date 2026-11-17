// Tests for the promises list (P2-132). CLI runs use a scratch copy of the harness (HARNESS_ROOT, HARNESS_STATE=local)
// so the real state is never touched.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisePhrase, addPromise, keepPromise, openList, ackRefusal, ageDays, emptyList, nextId } from './promises.mjs';

vi.setConfig({ testTimeout: 30000 });

const TASK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'task.mjs');
const task = (id, status = 'todo') => ({ id, phase: 'P2', title: `Task ${id}`, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status, attempts: 0, notes: [] });

describe('promises.mjs pure logic', () => {
  it('detects standing promises, not plain answers', () => {
    expect(promisePhrase('From now on every look change gets a score')).toBe('From now on');
    expect(promisePhrase('I will always check the shots')).toBe('always');
    expect(promisePhrase('a look critic checks the pilot every few tasks')).toBe('every few tasks');
    expect(promisePhrase('P2-069 builds it, and every builder, verifier and critic uses it')).toBe('every builder');
    expect(promisePhrase('The checker will check each frame')).toBe('will check');
    expect(promisePhrase('Added task P2-150 for the shutters.')).toBeNull();
    expect(promisePhrase('Fixed: the road is 7 m wide now.')).toBeNull();
    expect(promisePhrase('')).toBeNull();
  });

  it('add, list and kept: ids, by-tasks, age, refusal while a task is open', () => {
    const backlog = { tasks: [task('P2-136', 'todo'), task('P2-137', 'done')] };
    let d = emptyList();
    expect(addPromise(d, { text: '', by: 'P2-136' }).error).toContain('needs the promise text');
    expect(addPromise(d, { text: 'x', by: undefined }).error).toContain('needs --by');
    expect(addPromise(d, { text: 'x', by: 'P2-1', since: 'last week' }).error).toContain('--at needs a date');
    expect(addPromise(d, { text: 'x', by: 'P2-1', since: '2026-11-14T08:52:39Z', at: 'now' }).promise.added).toBe('2026-11-14T08:52:39.000Z');
    const a = addPromise(d, { text: 'A look critic runs every few tasks', by: 'P2-136, RULE-9', msg: 'mmw1', at: '2026-11-10T00:00:00.000Z' });
    d = a.data;
    expect(a.promise).toMatchObject({ id: 'PR-1', by: ['P2-136', 'RULE-9'], msg: 'mmw1', kept: null });
    d = addPromise(d, { text: 'Reality scores are used everywhere', by: 'P2-137', at: '2026-11-12T00:00:00.000Z' }).data;
    expect(nextId(d)).toBe('PR-3');
    const open = openList(d, backlog, new Date('2026-11-16T12:00:00Z'));
    expect(open.map((p) => [p.id, p.ageDays, p.ready])).toEqual([['PR-1', 6, false], ['PR-2', 4, true]]);
    expect(open[0].tasks).toEqual([{ id: 'P2-136', title: 'Task P2-136', status: 'todo' }, { id: 'RULE-9', title: null, status: 'rule' }]);
    expect(keepPromise(d, backlog, 'PR-9', { at: 'x' }).error).toContain('No promise PR-9');
    expect(keepPromise(d, backlog, 'PR-1', { at: '2026-11-16T00:00:00Z' }).error).toContain('P2-136 is todo');
    const forced = keepPromise(d, backlog, 'PR-1', { at: '2026-11-16T00:00:00Z', force: true, note: 'rule is live' });
    expect(forced.promise.kept).toMatchObject({ forced: true, note: 'rule is live' });
    const ok = keepPromise(d, backlog, 'PR-2', { at: '2026-11-16T00:00:00Z' });
    expect(ok.promise.kept.forced).toBe(false);
    expect(openList(ok.data, backlog).map((p) => p.id)).toEqual(['PR-1']);
    expect(keepPromise(ok.data, backlog, 'PR-2', { at: 'y' }).error).toContain('already kept');
    expect(ageDays({ added: '2026-11-16T10:00:00Z' }, new Date('2026-11-16T11:00:00Z'))).toBe(0);
  });

  it('ackRefusal: a standing promise needs --promise (known) or --no-promise with a reason', () => {
    const d = addPromise(emptyList(), { text: 't', by: 'P2-1', at: '2026-11-10T00:00:00Z' }).data;
    expect(ackRefusal(d, 'Added a task for it.', {})).toBeNull();
    expect(ackRefusal(d, 'From now on every task gets checked.', {})).toContain('promise add');
    expect(ackRefusal(d, 'From now on every task gets checked.', { promise: true })).toContain('promise add');
    expect(ackRefusal(d, 'From now on every task gets checked.', { promise: 'PR-1' })).toBeNull();
    expect(ackRefusal(d, 'From now on every task gets checked.', { promise: 'PR-7' })).toContain('PR-7: not on the list');
    expect(ackRefusal(d, 'We will always do it.', { noPromise: 'a figure of speech' })).toBeNull();
    expect(ackRefusal(d, 'We will always do it.', { noPromise: true })).toContain('needs a reason');
  });
});

describe('task.mjs promise commands and the inbox-ack gate', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const promises = () => JSON.parse(fs.readFileSync(file('state', 'promises.json'), 'utf8')).promises;
  const acks = () => fs.readFileSync(file('state', 'inbox_acks.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'promises-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    // inbox-ack only accepts open inbox messages (P2-221), so the acks below need their messages.
    fs.writeFileSync(file('state', 'inbox.jsonl'), ['m1', 'm2', 'm3'].map((id) => JSON.stringify({ id, ts: '2026-11-16T00:00:00Z', text: 'x' })).join('\n') + '\n');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({
      phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }],
      tasks: [task('P2-136'), task('P2-137', 'done')],
    }));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('promise add, list and kept', () => {
    expect(run('promise', 'list').stdout).toContain('No open promises.');
    expect(run('promise', 'add', 'A look critic runs every few tasks').status).toBe(2); // no --by
    const a = run('promise', 'add', 'A look critic runs every few tasks', '--by', 'P2-136', '--msg', 'mmw1');
    expect(a.status, a.stderr).toBe(0);
    expect(a.stdout).toContain('PR-1 added, made true by P2-136');
    expect(run('promise', 'add', 'Scores everywhere', '--by', 'P2-137').status).toBe(0);
    const l = run('promise', 'list').stdout;
    expect(l).toContain('Promises not yet true: 2');
    expect(l).toContain('PR-1 (0 d) A look critic runs every few tasks');
    expect(l).toContain('made true by: P2-136 todo');
    expect(l).toContain('[message mmw1]');
    expect(l).toContain('PR-2 (0 d) Scores everywhere');
    expect(l).toContain('(every task done: confirm with promise kept)');
    const st = run('status').stdout;
    expect(st).toContain('promises: 2 not yet true (oldest 0 d, 1 with every task done');
    expect(JSON.parse(run('status', '--json').stdout).promises_open.map((p) => p.id)).toEqual(['PR-1', 'PR-2']);
    const k1 = run('promise', 'kept', 'PR-1');
    expect(k1.status).toBe(1);
    expect(k1.stderr).toContain('P2-136 is todo');
    expect(run('promise', 'kept', 'PR-2', '--note', 'scores live').status).toBe(0);
    expect(run('promise', 'kept', 'PR-1', '--force', '--note', 'rule written').status).toBe(0);
    expect(promises().map((p) => [p.id, !!p.kept, p.kept.forced])).toEqual([['PR-1', true, true], ['PR-2', true, false]]);
    expect(run('promise', 'list').stdout).toContain('No open promises.');
    expect(run('promise', 'list', '--all').stdout).toContain('PR-2 kept');
    expect(run('status').stdout).toContain('promises: none open');
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('promise PR-1 kept (FORCED while tasks were open): rule written');
    expect(run('promise', 'bogus').status).toBe(2);
  });

  it('inbox-ack with "from now on" and no --promise is refused; with --promise or --no-promise it is recorded', () => {
    const reply = 'Understood. From now on every builder uses the score.';
    const r = run('inbox-ack', 'm1', '--reply', reply);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('inbox-ack m1 refused');
    expect(r.stderr).toContain('promise add');
    expect(fs.existsSync(file('state', 'inbox_acks.jsonl'))).toBe(false);
    expect(run('inbox-ack', 'm1', '--reply', reply, '--promise', 'PR-1').stderr).toContain('PR-1: not on the list');
    expect(run('promise', 'add', 'Every builder uses the score', '--by', 'P2-137').status).toBe(0);
    const ok = run('inbox-ack', 'm1', '--reply', reply, '--promise', 'PR-1');
    expect(ok.status, ok.stderr).toBe(0);
    const n = run('inbox-ack', 'm2', '--reply', 'I will always say so.', '--no-promise', 'figure of speech');
    expect(n.status, n.stderr).toBe(0);
    const plain = run('inbox-ack', 'm3', '--reply', 'Added task P2-150.', '--tasks', 'P2-150');
    expect(plain.status).toBe(0);
    expect(acks()).toMatchObject([{ id: 'm1', promises: ['PR-1'] }, { id: 'm2', noPromise: 'figure of speech' }, { id: 'm3', tasks: ['P2-150'] }]);
  });
});
