// P2-1078: the refine register (refine_lib.mjs) and its task.mjs commands. CLI runs use a scratch root (HARNESS_ROOT,
// HARNESS_STATE=local), never the real state; the last block only reads the committed seed.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  emptyRegister, addRow, closeRow, listRows, parseRowSpec, openCounts, classesDue, statusLine, renderPage, countPageRows,
  parsePage, importRows, nextId, refineSpecsFromArgv, refineUsageError, SEVS,
} from './refine_lib.mjs';
import { parseArgs } from './lib.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const TASK = path.join(HERE, 'task.mjs');
const AT = '2026-12-09T10:00:00.000Z';

describe('refine_lib', () => {
  const add = (d, spec, extra = {}) => { const r = addRow(d, { ...parseRowSpec(spec), source: 'self', ...extra }, { at: AT }); if (r.error) throw new Error(r.error); return r.data; };

  it('parses 4 and 5 part rows and refuses others', () => {
    expect(parseRowSpec('car|traffic ring|ito t 74|cuts in')).toEqual({ sev: 'car', system: 'traffic ring', class: '', where: 'ito t 74', what: 'cuts in' });
    expect(parseRowSpec('10m|people|density|Laxmi Nagar|few walkers').class).toBe('density');
    expect(parseRowSpec('car|a|b').error).toMatch(/3 parts/);
    expect(parseRowSpec('car|a|b|c|d|e').error).toMatch(/6 parts/);
  });

  it('adds rows with ids R-001 up, checks sev and source, closes with --by', () => {
    let d = add(emptyRegister(), 'car|traffic ring|ito|cuts in', { from: 'P2-1' });
    d = add(d, 'perf|traffic ring|ring|tick 1.7 ms');
    expect(d.rows.map((r) => [r.id, r.date, r.state, r.from])).toEqual([['R-001', '2026-12-09', 'open', 'P2-1'], ['R-002', '2026-12-09', 'open', '']]);
    expect(addRow(d, { ...parseRowSpec('far|x|y|z'), source: 'self' }, { at: AT }).error).toMatch(/sev must be one of/);
    expect(addRow(d, { ...parseRowSpec('car|x|y|z'), source: 'player' }, { at: AT }).error).toMatch(/source must be one of/);
    expect(addRow(d, { ...parseRowSpec('car|x||z'), source: 'self' }, { at: AT }).error).toMatch(/needs where/);
    expect(closeRow(d, 'R-001', { at: AT }).error).toMatch(/needs --by/);
    expect(closeRow(d, 'R-009', { by: 'P2-2', at: AT }).error).toMatch(/no refine row R-009/);
    const c = closeRow(d, 'R-001', { by: 'P2-2', note: 'fixed', at: AT });
    expect(c.row.closed).toEqual({ at: AT, by: 'P2-2', note: 'fixed' });
    expect(closeRow(c.data, 'R-001', { by: 'P2-3', at: AT }).error).toMatch(/already closed/);
    expect(nextId(c.data)).toBe('R-003');
    expect(openCounts(c.data)).toEqual({ total: 1, bySev: { car: 0, '10m': 0, '3m': 0, perf: 1, check: 0 } });
  });

  it('lists by system, sev and class, sorted by sev then id; open only unless all', () => {
    let d = emptyRegister();
    for (const s of ['3m|lamps|detail|look-dev|bolts', 'car|traffic ring|overlap|ito|cuts in', '10m|Traffic Ring|overlap|cp|cuts in again', 'car|people|density|ln|few']) d = add(d, s);
    d = closeRow(d, 'R-004', { by: 'P2-9', at: AT }).data;
    expect(listRows(d).map((r) => r.id)).toEqual(['R-002', 'R-003', 'R-001']);
    expect(listRows(d, { system: 'traffic ring' }).map((r) => r.id)).toEqual(['R-002', 'R-003']);
    expect(listRows(d, { sev: '10m' }).map((r) => r.id)).toEqual(['R-003']);
    expect(listRows(d, { cls: 'overlap' }).map((r) => r.id)).toEqual(['R-002', 'R-003']);
    expect(listRows(d, { all: true }).map((r) => r.id)).toEqual(['R-002', 'R-004', 'R-003', 'R-001']);
  });

  it('a system with 2 open rows of one class is a class fix due; "tone, wear" counts for both classes', () => {
    let d = add(emptyRegister(), 'car|traffic ring|overlap|ito|a');
    expect(classesDue(d)).toEqual([]);
    d = add(d, '10m|traffic ring|overlap|cp|b');
    d = add(d, '10m|CP kit|tone, wear|bay|c');
    d = add(d, '3m|CP kit|wear|column|d');
    d = add(d, '3m|lamps|wear|x|e');
    expect(classesDue(d)).toEqual([{ system: 'CP kit', class: 'wear', ids: ['R-003', 'R-004'] }, { system: 'traffic ring', class: 'overlap', ids: ['R-001', 'R-002'] }]);
    expect(statusLine(d)).toBe('refine: 5 open (car 1, 10m 2, 3m 2, perf 0, check 0)  class fix due: CP kit/wear, traffic ring/overlap  -> run: node harness/bin/task.mjs refine classes');
    d = closeRow(d, 'R-002', { by: 'P2-5', at: AT }).data;
    expect(classesDue(d).map((g) => g.system)).toEqual(['CP kit']);
  });

  it('the page holds every row once, a | in a cell survives, and parsePage reads it back', () => {
    let d = add(emptyRegister(), 'car|traffic ring|ito|cuts in', { from: 'P2-1, P2-2' });
    d = addRow(d, { sev: 'check', system: 'tool', where: 'a | b', what: 'pipe | inside', source: 'window' }, { at: AT }).data;
    d = closeRow(d, 'R-001', { by: 'P2-3', note: 'soak test', at: AT }).data;
    const md = renderPage({ ...d, notes: ['a note'] });
    expect(countPageRows(md)).toEqual({ open: 1, closed: 1, total: 2 });
    expect(md).toContain('## Notes\n\n- a note');
    const back = parsePage(md);
    expect(back.find((r) => r.id === 'R-002')).toMatchObject({ where: 'a | b', what: 'pipe | inside', source: 'window', state: 'open' });
    expect(back.find((r) => r.id === 'R-001')).toMatchObject({ state: 'closed', from: 'P2-1, P2-2', closed: { at: '2026-12-09', by: 'P2-3', note: 'soak test' } });
    // import keeps ids and adds only the missing ones
    const r = importRows({ rows: [d.rows[0]] }, back);
    expect(r.added.map((x) => x.id)).toEqual(['R-002']);
    expect(r.data.rows.map((x) => x.id)).toEqual(['R-001', 'R-002']);
  });

  it('reads repeated --refine flags from argv (parseArgs would join them with the row separator)', () => {
    expect(refineSpecsFromArgv(['done', 'P2-1', '--refine', 'car|a|b|c', '--summary', 's', '--refine=10m|d|e|f'])).toEqual({ specs: ['car|a|b|c', '10m|d|e|f'] });
    expect(refineSpecsFromArgv(['done', 'P2-1', '--refine']).error).toMatch(/needs a row/);
  });

  it('usage check: --help exits 0, a wrong subcommand, flag or word count exits 2 with the usage', () => {
    const u = (...a) => refineUsageError(parseArgs(['refine', ...a], { booleans: ['all', 'json'] }));
    expect(u('list')).toBe(null);
    expect(u('list', '--system', 'x', '--all')).toBe(null);
    expect(u('--help').exit).toBe(0);
    expect(u().exit).toBe(2);
    expect(u('bogus').exit).toBe(2);
    expect(u('list', '--sytem', 'x').text).toContain('unknown --sytem');
    expect(u('close').exit).toBe(2);
    expect(u('close', 'R-1', 'extra').exit).toBe(2);
    expect(u('list', '--system').text).toContain('needs a value');
    expect(u('list', '--bad').text).toContain('refine list [--system s]');
  });
});

describe('task.mjs refine on a scratch state', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const reg = () => JSON.parse(fs.readFileSync(file('state', 'refine.json'), 'utf8'));
  const page = () => fs.readFileSync(file('design', 'REFINE.md'), 'utf8');
  const task = (id, status = 'todo') => ({ id, phase: 'P2', title: `Task ${id}`, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status, attempts: 1, notes: [] });
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'refine-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({
      phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }],
      tasks: [task('P2-100', 'doing'), task('P2-101', 'doing'), task('P2-102')],
    }));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('done --refine (repeated) marks the task done and adds one row per flag with the task id; a bad row marks nothing', () => {
    const bad = run('done', 'P2-101', '--summary', 'x', '--refine', 'far|a|b|c', '--no-reap');
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('sev must be one of');
    expect(bad.stderr).toContain('done <id> --summary');
    expect(JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).tasks[1].status).toBe('doing');
    expect(fs.existsSync(file('state', 'refine.json'))).toBe(false);
    const ok = run('done', 'P2-100', '--summary', 'built it', '--refine', 'car|traffic ring|ito t 74|cuts in', '--refine', '3m|lamps|detail|sheet|bolts', '--no-reap');
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('done P2-100');
    expect(ok.stdout).toContain('refine R-001 added');
    expect(ok.stdout).toContain('refine.json: 2 rows (2 open); harness/design/REFINE.md: 2 rows (2 open)');
    expect(JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).tasks[0].status).toBe('done');
    expect(reg().rows.map((r) => [r.id, r.sev, r.system, r.class, r.from, r.source, r.state])).toEqual([
      ['R-001', 'car', 'traffic ring', '', 'P2-100', 'self', 'open'], ['R-002', '3m', 'lamps', 'detail', 'P2-100', 'self', 'open']]);
    expect(countPageRows(page()).total).toBe(2);
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('refine R-002 added from P2-100 [3m] lamps: bolts');
    // done with no --refine writes no register
    expect(run('done', 'P2-101', '--summary', 'x', '--no-reap').status).toBe(0);
    expect(reg().rows).toHaveLength(2);
    // a wrong flag on done prints its usage and exits 2
    const wf = run('done', 'P2-102', '--summry', 'x');
    expect(wf.status).toBe(2);
    expect(wf.stderr).toContain('unknown --summry');
  });

  it('refine add, list, close, classes and the status line', () => {
    expect(run('refine', 'list').stdout).toContain('No rows match.');
    expect(run('status').stdout).toContain('refine: 0 open (car 0, 10m 0, 3m 0, perf 0, check 0)');
    const a = run('refine', 'add', '10m|people ring|density|Laxmi Nagar|few walkers', '--source', 'owner', '--msg', 'mm1');
    expect(a.status, a.stderr).toBe(0);
    expect(a.stdout).toContain('R-001 added');
    const b = run('refine', 'add', '--sev', 'car', '--system', 'People Ring', '--class', 'density', '--where', 'CP', '--what', 'empty pavement');
    expect(b.status, b.stderr).toBe(0);
    expect(run('refine', 'add', '--sev', 'perf', '--system', 'boot', '--where', 'quick', '--what', 'slow load', '--source', 'window').status).toBe(0);
    expect(reg().rows[0]).toMatchObject({ source: 'owner', from: 'mm1', class: 'density' });
    expect(reg().rows[1]).toMatchObject({ source: 'self', system: 'People Ring' });
    const l = run('refine', 'list', '--system', 'people ring');
    expect(l.stdout).toContain('2 open rows');
    expect(l.stdout.indexOf('R-002')).toBeLessThan(l.stdout.indexOf('R-001')); // car before 10m
    expect(run('refine', 'list', '--sev', 'perf').stdout).toContain('R-003 [perf] boot');
    const st = run('status').stdout;
    expect(st).toContain('refine: 3 open (car 1, 10m 1, 3m 0, perf 1, check 0)  class fix due: people ring/density');
    expect(JSON.parse(run('status', '--json').stdout).refine).toEqual({ open: 3, by_sev: { car: 1, '10m': 1, '3m': 0, perf: 1, check: 0 }, class_fix_due: ['people ring/density'] });
    expect(run('refine', 'classes').stdout).toContain('people ring: class "density", 2 open rows (R-001, R-002)  class fix due');
    expect(run('refine', 'close', 'R-001').status).toBe(2); // no --by
    const c = run('refine', 'close', 'R-001', '--by', 'P2-102', '--note', 'denser ring');
    expect(c.status, c.stderr).toBe(0);
    expect(c.stdout).toContain('R-001 closed by P2-102');
    expect(run('refine', 'close', 'R-001', '--by', 'P2-102').status).toBe(1);
    expect(run('refine', 'close', 'R-077', '--by', 'P2-102').status).toBe(2);
    expect(run('refine', 'classes').stdout).toContain('No class fix due');
    expect(run('refine', 'list', '--all').stdout).toContain('R-001 [10m] people ring / density  Laxmi Nagar: few walkers  (from mm1)  [closed');
    const pc = countPageRows(page());
    expect(pc).toEqual({ open: 2, closed: 1, total: 3 });
    expect(run('refine', 'page').stdout).toContain('refine.json: 3 rows (2 open); harness/design/REFINE.md: 3 rows (2 open)');
  });

  it('wrong subcommand or flag prints the usage and exits 2 without touching the state; --help exits 0', () => {
    for (const a of [['refine'], ['refine', 'bogus'], ['refine', 'list', '--sytem', 'x'], ['refine', 'add', 'car|a|b|c', '--sev', 'car'], ['refine', 'add', 'car|a|b']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr).toContain('refine add "sev|system|where|what"');
    }
    const h = run('refine', '--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('refine close R-n --by <task id>');
    expect(run('help').stdout).toContain('refine classes');
    expect(fs.existsSync(file('state', 'refine.json'))).toBe(false);
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toBe('');
  });

  it('refine import adds the rows of a hand-kept page the state lacks', () => {
    fs.mkdirSync(file('design'), { recursive: true });
    fs.writeFileSync(path.join(root, 'old.md'), [
      '| Id | Date | Source | System | Class | Sev | Where | What | From |', '|---|---|---|---|---|---|---|---|---|',
      '| R-004 | 12-08 | self | traffic ring | overlap | car | ito | cuts in | P2-1016 |',
      '| R-008 | 12-08 | self | frame masses | overlap | car | tiles | overlap | P2-959 | closed 12-09: none found |',
    ].join('\n'));
    const r = run('refine', 'import', path.join(root, 'old.md'));
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('imported 2 rows (R-004, R-008)');
    expect(reg().rows.find((x) => x.id === 'R-008').closed).toEqual({ at: '2026-12-09', by: 'orchestrator', note: 'none found' });
    expect(run('refine', 'import', path.join(root, 'old.md')).stdout).toContain('imported 0 rows');
    expect(run('refine', 'add', 'car|a|b|c').stdout).toContain('R-009 added');
  });
});

describe('the state tree carries the register and its page (git mode, no remote)', () => {
  let tmp;
  afterEach(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
  it('a tree made before P2-1078 (harness/state only) is widened to the page; one state commit holds both files', () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'refine-git-'));
    const repo = path.join(tmp, 'repo');
    const git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
    const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), text); };
    fs.mkdirSync(repo);
    git(repo, 'init', '-q', '-b', 'main'); git(repo, 'config', 'user.name', 'T'); git(repo, 'config', 'user.email', 't@t');
    put('harness/kit.config.json', JSON.stringify({ game: 'T', owner: 'Anmol' }));
    put('harness/data/milestones.json', JSON.stringify({ milestones: [] }));
    put('harness/state/state.json', '{}'); put('harness/state/journal.md', '');
    put('harness/state/backlog.json', JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [] }));
    put('harness/design/REFINE.md', '# hand page\n'); put('harness/design/OTHER.md', 'x\n');
    git(repo, 'add', '-A'); git(repo, 'commit', '-qm', 'seed');
    const tree = path.join(repo, '.git', 'harness-state');
    git(repo, 'worktree', 'add', '-q', '--detach', '--no-checkout', tree, 'main');
    git(tree, 'sparse-checkout', 'set', '--no-cone', '/harness/state/');
    git(tree, 'checkout', '-q', '--detach', 'main');
    expect(fs.existsSync(path.join(tree, 'harness', 'design', 'REFINE.md'))).toBe(false);
    const env = { ...process.env, HARNESS_ROOT: repo, HARNESS_STATE_PUSH: '0' }; delete env.HARNESS_STATE;
    const r = spawnSync(process.execPath, [TASK, 'refine', 'add', 'car|traffic ring|ito|cuts in'], { env, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(git(tree, 'sparse-checkout', 'list').split('\n')).toEqual(['/harness/state/', '/harness/design/REFINE.md']);
    expect(git(tree, 'show', '--name-only', '--format=%s', 'HEAD').split('\n').filter(Boolean).sort()).toEqual(['harness/design/REFINE.md', 'harness/state/journal.md', 'harness/state/refine.json', 'state: refine add'].sort());
    expect(git(tree, 'show', 'HEAD:harness/design/REFINE.md')).toContain('| R-001 |');
    expect(fs.existsSync(path.join(tree, 'harness', 'design', 'OTHER.md'))).toBe(false);
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });
});

describe('the committed seed (read only)', () => {
  const REPO = path.resolve(HERE, '..', '..');
  it('harness/state/refine.json and harness/design/REFINE.md hold the same rows', () => {
    const data = JSON.parse(fs.readFileSync(path.join(REPO, 'harness', 'state', 'refine.json'), 'utf8'));
    const md = fs.readFileSync(path.join(REPO, 'harness', 'design', 'REFINE.md'), 'utf8');
    const pc = countPageRows(md);
    expect(pc.total).toBe(data.rows.length);
    expect(pc.open).toBe(data.rows.filter((r) => r.state === 'open').length);
    expect(parsePage(md).map((r) => r.id).sort()).toEqual(data.rows.map((r) => r.id).sort());
    for (const r of data.rows) expect(SEVS).toContain(r.sev);
  });
});
