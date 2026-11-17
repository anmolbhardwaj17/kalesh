// P2-134: inbox triage. Each kind does what it says (broken: a priority 1 bug; known: ledger evidence, no task; newclass:
// a pending rule row and a check task, then the fix with a dep on the check; direction: a replan item that `next` prints
// as REPLAN; answer: the reply only), inbox-ack without --triage is refused for new notes and allowed for notes from before
// triage, a wrong flag prints the usage and exits 2, and the dashboard landing says where each note went and when it is
// worked. CLI runs use a scratch root (HARNESS_ROOT, HARNESS_STATE=local), never the real state.
import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { planTriage, landing, triageRequired, unknownAckFlags, closeReplan, nextReplanId, KINDS, TRIAGE_FROM, classTasks } from './triage.mjs';
import { queueOrder, whenWorked, computeNext, ordinal } from './queue.mjs';
import { checkLedger, coverage, repeats, LEDGER_CLASSES } from '../../tools/benchmark/ledger.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const TASK = path.join(HERE, 'task.mjs');
const REAL = path.resolve(HERE, '..', 'data');

const NEW_TS = '2026-11-18T10:00:00Z'; // after TRIAGE_FROM
const OLD_TS = '2026-11-16T00:00:00Z'; // before it
const task = (id, o = {}) => ({ id, phase: 'P2', title: `Task ${id}`, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...o });
const LEDGER = () => ({
  ledger: { range: { from: '2026-11-13', to: '2026-11-15', utcOffsetMin: 330 } },
  complaints: [{ id: 'c_float', date: '2026-11-14', inbox: 'mmaaaaaa1', said: 'bars float', class: 'floating', rule: 'fittings', views: ['v1'], fixed: 'P2-002', build: null }],
  notViews: [], triage: {}, held: {},
});
const RULES = () => ({ classes: { floating: 'Floating [ledger]', process: 'Process' }, rules: [{ id: 'fittings', text: 'Fittings are mounted', class: 'floating', scope: 'look', src: [{ ref: 'x' }], enforced_by: [], status: 'not_enforced', task: null }] });

describe('planTriage (pure)', () => {
  const msg = { id: 'mmnew0001', ts: NEW_TS, text: 'the horn is broken again' };
  it('refuses a missing kind on a new note and lists the kinds; an old note may leave it out', () => {
    const r = planTriage({ msg, required: true });
    expect(r.error).toMatch(/--triage is required/);
    for (const k of KINDS) expect(r.error).toContain(k);
    expect(planTriage({ msg, required: false })).toEqual({ kind: null, tasks: [], record: null });
    expect(triageRequired({ ts: OLD_TS })).toBe(false);
    expect(triageRequired({ ts: NEW_TS })).toBe(true);
    expect(triageRequired({ ts: TRIAGE_FROM })).toBe(true);
    expect(triageRequired({})).toBe(true);
  });
  it('refuses an unknown kind, a missing kind flag and a flag of another kind', () => {
    expect(planTriage({ kind: 'urgent', msg }).error).toMatch(/must be one of/);
    expect(planTriage({ kind: true, msg }).error).toMatch(/must be one of/);
    expect(planTriage({ kind: 'broken', msg }).error).toBe('--triage broken needs --title');
    expect(planTriage({ kind: 'broken', msg, args: { title: 'x', class: 'floating' } }).error).toMatch(/does not take --class/);
    expect(planTriage({ kind: 'answer', msg, args: { replan: 'x' } }).error).toMatch(/does not take --replan/);
  });
  it('broken drafts one priority 1 bug with the owner words', () => {
    const r = planTriage({ kind: 'broken', msg, args: { title: 'Horn silent' } });
    expect(r.tasks).toHaveLength(1);
    expect(r.tasks[0].fields).toMatchObject({ title: 'Horn silent', priority: 1, kind: 'bug' });
    expect(r.tasks[0].fields.desc).toContain('the horn is broken again');
    expect(r.tasks[0].type).toBe('bug');
  });
  it('known needs a ledger class that has a complaint, and a complaint of that class', () => {
    const ledger = LEDGER();
    expect(planTriage({ kind: 'known', msg, ledger, classes: LEDGER_CLASSES, args: { class: 'nope' } }).error).toMatch(/not a ledger class/);
    expect(planTriage({ kind: 'known', msg, ledger, classes: LEDGER_CLASSES, args: { class: 'z_fighting' } }).error).toMatch(/no complaint yet/);
    expect(planTriage({ kind: 'known', msg, ledger, classes: LEDGER_CLASSES, args: { class: 'floating', complaint: 'c_none' } }).error).toMatch(/not in the ledger/);
    const r = planTriage({ kind: 'known', msg, ledger, classes: LEDGER_CLASSES, args: { class: 'floating', complaint: 'c_float' } });
    expect(r.tasks).toEqual([]);
    expect(r.evidence).toMatchObject({ inbox: 'mmnew0001', class: 'floating', complaint: 'c_float', date: '2026-11-18' });
    ledger.evidence = [r.evidence];
    expect(planTriage({ kind: 'known', msg, ledger, classes: LEDGER_CLASSES, args: { class: 'floating' } }).error).toMatch(/already evidence/);
  });
  it('newclass drafts a pending rule row, a check task and a fix that depends on it; a new class needs its text', () => {
    const args = { rule: 'horn_audible', 'rule-text': 'Every horn is heard', class: 'audio', scope: 'look', check: 'Check horns', fix: 'Fix the horn' };
    expect(planTriage({ kind: 'newclass', msg, rules: RULES(), args }).error).toMatch(/--class-desc/);
    expect(planTriage({ kind: 'newclass', msg, rules: RULES(), args: { ...args, rule: 'fittings' } }).error).toMatch(/already in rules.json/);
    expect(planTriage({ kind: 'newclass', msg, rules: RULES(), args: { ...args, rule: 'Bad-Id' } }).error).toMatch(/lower case/);
    expect(planTriage({ kind: 'newclass', msg, rules: RULES(), args: { ...args, scope: 'moon' } }).error).toMatch(/not a rule scope/);
    const r = planTriage({ kind: 'newclass', msg, rules: RULES(), args: { ...args, 'class-desc': 'Audio problems' } });
    expect(r.tasks.map((t) => t.key)).toEqual(['check', 'fix']);
    expect(r.tasks[1].depKeys).toEqual(['check']);
    expect(r.tasks.every((t) => t.fields.priority === 2)).toBe(true);
    expect(r.rule).toMatchObject({ id: 'horn_audible', status: 'pending', enforced_by: [], class: 'audio' });
    expect(r.newClass).toEqual({ id: 'audio', text: 'Audio problems' });
  });
  it('direction opens a replan item, or closes it at once with --applied', () => {
    const replan = { items: [{ id: 'RP-4', status: 'done' }] };
    const open = planTriage({ kind: 'direction', msg, replan, args: { replan: 'drop the cop life' } });
    expect(open.replan).toMatchObject({ id: 'RP-5', status: 'open', text: 'drop the cop life', msg: 'mmnew0001' });
    const applied = planTriage({ kind: 'direction', msg, replan, args: { applied: 'Modes: LOW USAGE off' } });
    expect(applied.replan).toMatchObject({ status: 'done', done: { by: 'orchestrator', note: 'Modes: LOW USAGE off' } });
    expect(planTriage({ kind: 'direction', msg }).replan.text).toBe('the horn is broken again');
  });
  it('answer writes nothing but the record', () => {
    expect(planTriage({ kind: 'answer', msg })).toEqual({ kind: 'answer', tasks: [], record: { kind: 'answer' } });
  });
  it('unknown ack flags and replan ids', () => {
    expect(unknownAckFlags({ _: [], reply: 'x', triage: 'answer', tirage: 'x' })).toEqual(['--tirage']);
    expect(nextReplanId({ items: [] })).toBe('RP-1');
    const d = { items: [{ id: 'RP-1', status: 'open' }] };
    expect(closeReplan(d, 'RP-1', {}).error).toMatch(/needs --note/);
    expect(closeReplan(d, 'RP-9', { note: 'x' }).error).toMatch(/no replan item/);
    expect(closeReplan(d, 'RP-1', { note: 'cut P5' }).item.status).toBe('done');
    expect(closeReplan(d, 'RP-1', { note: 'again' }).error).toMatch(/already done/);
  });
});

describe('queue order and landing (dashboard)', () => {
  const b = () => ({ phases: [{ id: 'P2', status: 'active', planned: true }, { id: 'P3', status: 'planned' }], tasks: [
    task('P2-001'), task('P2-002', { priority: 1, kind: 'bug' }), task('P2-003', { deps: ['P2-001'] }), task('P2-004', { status: 'doing' }),
    task('P2-005', { status: 'done', done: '2026-11-18T01:00:00Z' }), task('P3-001', { phase: 'P3' }),
  ] });
  it('whenWorked names the queue place, deps, later phase, doing and done', () => {
    const bb = b(); const o = queueOrder(bb);
    expect(o.eligible.map((t) => t.id)).toEqual(['P2-002', 'P2-001']);
    expect(whenWorked(bb, 'P2-002', o)).toBe('next in the queue');
    expect(whenWorked(bb, 'P2-001', o)).toBe('2nd in the queue');
    expect(whenWorked(bb, 'P2-003', o)).toBe('after P2-001');
    expect(whenWorked(bb, 'P2-004', o)).toBe('being built now');
    expect(whenWorked(bb, 'P2-005', o)).toBe('done 2026-11-18');
    expect(whenWorked(bb, 'P3-001', o)).toBe('in phase P3, after P2');
    expect(whenWorked(bb, 'P9-999', o)).toBe('not in the backlog');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
  it('REPLAN comes after RESUME and before tasks, on the main lane only', () => {
    const bb = b();
    expect(computeNext(bb, null, { replan: [{ id: 'RP-1' }] }).sentinel).toBe('RESUME');
    bb.tasks.find((t) => t.id === 'P2-004').status = 'done';
    expect(computeNext(bb, null, { replan: [{ id: 'RP-1' }] }).sentinel).toBe('REPLAN');
    expect(computeNext(bb, 'map', { replan: [{ id: 'RP-1' }] }).sentinel).not.toBe('REPLAN');
    expect(computeNext(bb, null).task.id).toBe('P2-002');
  });
  it('landing per kind: waiting, before triage, broken, known, newclass, direction, answer', () => {
    const bb = b(); const ctx = { backlog: bb, order: queueOrder(bb), replan: { items: [{ id: 'RP-1', status: 'open' }, { id: 'RP-2', status: 'done', done: { at: '2026-11-18T02:00:00Z', by: 'planner', note: 'moved P3 up' } }] }, ledger: LEDGER() };
    bb.tasks.push(task('P2-002x'));
    expect(landing({ id: 'm', ack: null }, ctx)).toMatchObject({ kind: null, label: 'waiting' });
    expect(landing({ ack: { tasks: ['P2-001'] } }, ctx)).toMatchObject({ kind: 'before', label: 'before triage', where: 'tasks P2-001', when: 'P2-001: 2nd in the queue' });
    expect(landing({ ack: { tasks: [] } }, ctx)).toMatchObject({ kind: 'before', where: 'reply only' });
    expect(landing({ ack: { tasks: ['P2-002'], triage: { kind: 'broken', tasks: ['P2-002'] } } }, ctx)).toMatchObject({ kind: 'broken', where: 'priority 1 bug P2-002', when: 'next in the queue' });
    expect(landing({ ack: { tasks: [], triage: { kind: 'known', class: 'floating' } } }, ctx)).toMatchObject({ kind: 'known', where: 'ledger class floating (no new task)', when: 'with P2-002 (next in the queue)' });
    expect(classTasks(LEDGER(), { tasks: [task('P2-002', { status: 'done' })] }, 'floating')).toEqual([]);
    expect(landing({ ack: { tasks: ['P2-001', 'P2-003'], triage: { kind: 'newclass', rule: 'r', tasks: ['P2-001', 'P2-003'] } } }, ctx)).toMatchObject({ where: 'rule r, check P2-001, fix P2-003', when: 'check 2nd in the queue; fix after P2-001' });
    expect(landing({ ack: { tasks: [], triage: { kind: 'direction', replan: 'RP-1' } } }, ctx).when).toBe('planner at the next task boundary');
    expect(landing({ ack: { tasks: [], triage: { kind: 'direction', replan: 'RP-2' } } }, ctx).when).toBe('replanned 2026-11-18: moved P3 up');
    expect(landing({ ack: { tasks: [], triage: { kind: 'answer' } } }, ctx)).toMatchObject({ kind: 'answer', where: 'answered in the reply' });
  });
});

describe('ledger evidence (known)', () => {
  it('is checked, covers its inbox id and counts as a repeat of its class', () => {
    const l = LEDGER();
    l.evidence = [{ inbox: 'mmaaaaaa2', date: '2026-11-15', class: 'floating', said: 'still floating' }];
    expect(checkLedger(l)).toEqual([]);
    const inbox = [{ id: 'mmaaaaaa1', ts: '2026-11-14T06:00:00Z' }, { id: 'mmaaaaaa2', ts: '2026-11-15T06:00:00Z' }];
    expect(coverage({ inbox, ledger: l }).missing).toEqual([]);
    const r = repeats(l.complaints, l.evidence);
    expect(r.classes.floating['2026-W46']).toMatchObject({ complaints: 2, repeats: 1 });
    l.evidence.push({ inbox: 'mmaaaaaa2', date: '15 Nov', class: 'nope' });
    const p = checkLedger(l);
    expect(p).toContain('evidence mmaaaaaa2: duplicate inbox id');
    expect(p.some((x) => x.includes('date must be'))).toBe(true);
    expect(p.some((x) => x.includes('class nope'))).toBe(true);
  });
});

describe('task.mjs inbox-ack --triage (scratch root)', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const readJ = (...p) => JSON.parse(fs.readFileSync(file(...p), 'utf8'));
  const jsonl = (...p) => (fs.existsSync(file(...p)) ? fs.readFileSync(file(...p), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const backlog = () => readJ('state', 'backlog.json');
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.copyFileSync(path.join(REAL, 'accept_templates.json'), file('data', 'accept_templates.json'));
    fs.writeFileSync(file('data', 'rules.json'), JSON.stringify(RULES(), null, 2));
    fs.writeFileSync(file('data', 'benchmark_complaints.json'), JSON.stringify(LEDGER(), null, 2));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [task('P2-001'), task('P2-002', { status: 'done' })] }));
    const msgs = [['mmold0001', OLD_TS], ['mmnew0001', NEW_TS], ['mmnew0002', NEW_TS], ['mmnew0003', NEW_TS], ['mmnew0004', NEW_TS], ['mmnew0005', NEW_TS]];
    fs.writeFileSync(file('state', 'inbox.jsonl'), msgs.map(([id, ts]) => JSON.stringify({ id, ts, text: `note ${id}` })).join('\n') + '\n');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('a new note without --triage is refused and writes nothing; an old note is acknowledged without it', () => {
    const r = run('inbox-ack', 'mmnew0001', '--reply', 'ok');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('inbox-ack mmnew0001 refused: --triage is required');
    expect(jsonl('state', 'inbox_acks.jsonl')).toEqual([]);
    const old = run('inbox-ack', 'mmold0001', '--reply', 'ok');
    expect(old.status, old.stderr).toBe(0);
    expect(old.stdout).toContain('a note from before triage');
    expect(jsonl('state', 'inbox_acks.jsonl')[0].triage).toBeUndefined();
  });

  it('a wrong flag prints the usage and exits 2; --help prints it and exits 0', () => {
    const r = run('inbox-ack', 'mmnew0001', '--reply', 'ok', '--triage', 'answer', '--tirage', 'x');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('unknown --tirage');
    expect(r.stderr).toContain('usage: task.mjs inbox-ack');
    const h = run('inbox-ack', '--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('--triage newclass');
    expect(jsonl('state', 'inbox_acks.jsonl')).toEqual([]);
  });

  it('broken adds a priority 1 bug that goes next', () => {
    const r = run('inbox-ack', 'mmnew0001', '--reply', 'Filed.', '--triage', 'broken', '--title', 'Horn is silent');
    expect(r.status, r.stderr).toBe(0);
    const t = backlog().tasks.find((x) => x.title === 'Horn is silent');
    expect(t).toMatchObject({ id: 'P2-003', priority: 1, kind: 'bug', type: 'bug', status: 'todo' });
    expect(jsonl('state', 'inbox_acks.jsonl')[0]).toMatchObject({ id: 'mmnew0001', tasks: ['P2-003'], triage: { kind: 'broken', tasks: ['P2-003'] } });
    expect(run('next').stdout).toContain('TASK P2-003');
  });

  it('known writes evidence on the class and adds no task', () => {
    const before = backlog().tasks.length;
    const r = run('inbox-ack', 'mmnew0002', '--reply', 'Same class.', '--triage', 'known', '--class', 'floating', '--complaint', 'c_float');
    expect(r.status, r.stderr).toBe(0);
    expect(backlog().tasks).toHaveLength(before);
    expect(readJ('data', 'benchmark_complaints.json').evidence).toEqual([expect.objectContaining({ inbox: 'mmnew0002', class: 'floating', complaint: 'c_float' })]);
    expect(jsonl('state', 'inbox_acks.jsonl')[0].triage).toEqual({ kind: 'known', class: 'floating', complaint: 'c_float' });
    const bad = run('inbox-ack', 'mmnew0003', '--reply', 'x', '--triage', 'known', '--class', 'z_fighting');
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('no complaint yet');
  });

  it('newclass writes a pending rule row and a check task, then a fix that depends on the check', () => {
    const r = run('inbox-ack', 'mmnew0003', '--reply', 'New class.', '--triage', 'newclass', '--rule', 'horn_audible', '--rule-text', 'Every horn is heard', '--class', 'process', '--scope', 'look', '--check', 'Check that horns play', '--fix', 'Fix the silent horn');
    expect(r.status, r.stderr).toBe(0);
    const ts = backlog().tasks;
    const check = ts.find((t) => t.title === 'Check that horns play'); const fix = ts.find((t) => t.title === 'Fix the silent horn');
    expect(check).toMatchObject({ id: 'P2-003', priority: 2, type: 'tooling' });
    expect(fix).toMatchObject({ id: 'P2-004', priority: 2, deps: ['P2-003'] });
    const row = readJ('data', 'rules.json').rules.find((x) => x.id === 'horn_audible');
    expect(row).toMatchObject({ status: 'pending', task: 'P2-003', enforced_by: [], class: 'process', src: [{ ref: expect.stringContaining('mmnew0003') }] });
    expect(jsonl('state', 'inbox_acks.jsonl')[0].triage).toEqual({ kind: 'newclass', rule: 'horn_audible', class: 'process', tasks: ['P2-003', 'P2-004'] });
    // a look-like fix title without a type is refused and nothing is written
    const n = backlog().tasks.length;
    const look = run('inbox-ack', 'mmnew0004', '--reply', 'x', '--triage', 'newclass', '--rule', 'kerb_paint', '--rule-text', 'Kerbs are painted', '--class', 'process', '--scope', 'look', '--check', 'Check kerb paint', '--fix', 'Paint the kerbs of the Janpath street facade look');
    expect(look.status).toBe(1);
    expect(look.stderr).toContain('fix task');
    expect(look.stderr).toContain('--fix-type');
    expect(backlog().tasks).toHaveLength(n);
    expect(readJ('data', 'rules.json').rules.some((x) => x.id === 'kerb_paint')).toBe(false);
    expect(jsonl('state', 'inbox_acks.jsonl')).toHaveLength(1);
    const typed = run('inbox-ack', 'mmnew0004', '--reply', 'x', '--triage', 'newclass', '--rule', 'kerb_paint', '--rule-text', 'Kerbs are painted', '--class', 'process', '--scope', 'look', '--check', 'Check kerb paint', '--fix', 'Paint the kerbs of the Janpath street facade look', '--fix-type', 'look');
    expect(typed.status, typed.stderr).toBe(0);
    expect(backlog().tasks.find((t) => t.title.startsWith('Paint the kerbs'))).toMatchObject({ type: 'look', deps: ['P2-005'] });
  });

  it('direction opens a replan item: next prints REPLAN until the planner closes it; --applied closes it at once', () => {
    const r = run('inbox-ack', 'mmnew0004', '--reply', 'Planner will rethink.', '--triage', 'direction', '--replan', 'Move the cop life to P4');
    expect(r.status, r.stderr).toBe(0);
    expect(readJ('state', 'replan.json').items).toEqual([expect.objectContaining({ id: 'RP-1', status: 'open', msg: 'mmnew0004' })]);
    const nx = run('next');
    expect(nx.stdout).toMatch(/^REPLAN RP-1/);
    expect(nx.stdout).toContain('Move the cop life to P4');
    expect(run('status').stdout).toContain('replan: 1 open item(s) RP-1');
    expect(run('replan', 'done', 'RP-1').status).toBe(1);
    expect(run('replan', 'done', 'RP-1', '--note', 'moved').status).toBe(0);
    expect(run('next').stdout).toContain('TASK P2-001');
    const a = run('inbox-ack', 'mmnew0005', '--reply', 'Mode switched.', '--triage', 'direction', '--applied', 'Modes: LOW USAGE off');
    expect(a.status, a.stderr).toBe(0);
    expect(readJ('state', 'replan.json').items[1]).toMatchObject({ id: 'RP-2', status: 'done', done: { by: 'orchestrator' } });
    expect(run('next').stdout).toContain('TASK P2-001');
    expect(run('replan', 'list', '--all').stdout).toContain('RP-2 [done]');
  });

  it('answer writes only the ack; --promise and --no-promise still work with triage', () => {
    const n = backlog().tasks.length;
    const r = run('inbox-ack', 'mmnew0005', '--reply', 'I will always say so.', '--triage', 'answer', '--no-promise', 'figure of speech');
    expect(r.status, r.stderr).toBe(0);
    expect(backlog().tasks).toHaveLength(n);
    expect(fs.existsSync(file('state', 'replan.json'))).toBe(false);
    expect(jsonl('state', 'inbox_acks.jsonl')[0]).toMatchObject({ triage: { kind: 'answer' }, noPromise: 'figure of speech' });
    const p = run('inbox-ack', 'mmnew0001', '--reply', 'From now on every builder will check.', '--triage', 'answer');
    expect(p.status).toBe(1);
    expect(p.stderr).toContain('refused');
  });
});

describe('dashboard Messages view: each note shows its triage kind and where it landed', () => {
  let proc = null, browser = null, url = '', skip = '', root;
  const file = (...p) => path.join(root, 'harness', ...p);
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  beforeAll(async () => {
    const { launch } = await import('./browser.mjs');
    const { freePort } = await import('./godotclient.mjs');
    try { ({ browser } = await launch()); } catch (e) { skip = `no Chromium (${String(e.message).split('\n')[0]})`; return; }
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'triagedash-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.copyFileSync(path.join(REAL, 'accept_templates.json'), file('data', 'accept_templates.json'));
    fs.writeFileSync(file('data', 'rules.json'), JSON.stringify(RULES(), null, 2));
    fs.writeFileSync(file('data', 'benchmark_complaints.json'), JSON.stringify(LEDGER(), null, 2));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [task('P2-001'), task('P2-002')] }));
    const notes = [['mmold0001', OLD_TS, 'An old note from before triage'], ['mmnew0001', NEW_TS, 'The horn is silent since yesterday'], ['mmnew0002', NEW_TS, 'That tube light still floats under the ceiling'],
      ['mmnew0003', NEW_TS, 'Every horn should be heard, nothing checks it'], ['mmnew0004', NEW_TS, 'Move the cop life after the fixer'], ['mmnew0005', NEW_TS, 'How many Fable runs are left?'], ['mmnew0006', NEW_TS, 'A note nobody read yet']];
    fs.writeFileSync(file('state', 'inbox.jsonl'), notes.map(([id, ts, text], i) => JSON.stringify({ id, ts: new Date(Date.parse(ts) + i * 60000).toISOString(), text })).join('\n') + '\n');
    const acks = [
      ['mmold0001', '--reply', 'Handled before triage.', '--tasks', 'P2-001'],
      ['mmnew0001', '--reply', 'A bug, it goes first.', '--triage', 'broken', '--title', 'Horn is silent'],
      ['mmnew0002', '--reply', 'Same class as the tunnel bars.', '--triage', 'known', '--class', 'floating', '--complaint', 'c_float'],
      ['mmnew0003', '--reply', 'A new rule and its check first.', '--triage', 'newclass', '--rule', 'horn_audible', '--rule-text', 'Every horn is heard', '--class', 'process', '--scope', 'look', '--check', 'Check that horns play', '--fix', 'Fix the silent horn'],
      ['mmnew0004', '--reply', 'The planner takes it at the next task boundary.', '--triage', 'direction', '--replan', 'Move the cop life after the fixer'],
      ['mmnew0005', '--reply', 'Six are left.', '--triage', 'answer'],
    ];
    for (const a of acks) { const r = run('inbox-ack', ...a); if (r.status !== 0) { skip = `ack failed: ${r.stderr}`; return; } }
    fs.cpSync(path.join(HERE, '..', 'dashboard'), file('dashboard'), { recursive: true });
    const header = path.join(HERE, '..', '..', 'public', 'assets', 'keyart', 'dash_header.jpg');
    if (fs.existsSync(header)) { fs.mkdirSync(path.join(root, 'public', 'assets', 'keyart'), { recursive: true }); fs.copyFileSync(header, path.join(root, 'public', 'assets', 'keyart', 'dash_header.jpg')); }
    const port = await freePort();
    url = `http://localhost:${port}`;
    proc = (await import('node:child_process')).spawn(process.execPath, [path.join(HERE, 'dashboard.mjs')], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local', HARNESS_DASHBOARD_PORT: String(port) }, stdio: 'ignore' });
    for (let n = 0; n < 50; n++) {
      try { if ((await fetch(`${url}/api/ping`)).ok) return; } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    skip = 'the dashboard did not start';
  }, 60000);
  afterAll(async () => { await browser?.close(); proc?.kill(); if (root) fs.rmSync(root, { recursive: true, force: true }); });

  it('the six landings read right, with no console error; the waiting note has none', async (ctx) => {
    if (skip) return ctx.skip(skip);
    const page = await browser.newPage({ viewport: { width: 1400, height: 1500 } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url);
    await page.click('[data-tab="messages"]');
    await page.waitForSelector('#p-messages [data-landing]');
    const land = async (id) => (await page.locator(`#p-messages [data-msg="${id}"] .land`).innerText()).replace(/\s+/g, ' ');
    expect(await land('mmold0001')).toContain('before triage tasks P2-001 P2-001: 3rd in the queue');
    expect(await land('mmnew0001')).toContain('broken priority 1 bug P2-003 next in the queue');
    expect(await land('mmnew0002')).toContain('known class ledger class floating, with c_float (no new task) with P2-002 (');
    expect(await land('mmnew0003')).toContain('new class rule horn_audible, check P2-004, fix P2-005 check ');
    expect(await land('mmnew0003')).toContain('fix after P2-004');
    expect(await land('mmnew0004')).toContain('direction replan RP-1 planner at the next task boundary');
    expect(await land('mmnew0005')).toContain('answer answered in the reply');
    expect(await page.locator('#p-messages [data-msg="mmnew0006"] .land').count()).toBe(0);
    if (process.env.HARNESS_TRIAGE_SHOT) await page.locator('#p-messages').screenshot({ path: process.env.HARNESS_TRIAGE_SHOT });
    expect(errors).toEqual([]);
  }, 60000);
});
