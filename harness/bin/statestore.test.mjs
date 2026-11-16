// P2-114: task state is written through the state worktree and lands on main, so task branches never conflict on it.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
for (const k of ['VITEST', 'HARNESS_ROOT', 'HARNESS_STATE', 'HARNESS_STATE_PUSH', 'HARNESS_STATE_BRANCH']) delete ENV[k];

const git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, env: ENV, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')} in ${cwd}: ${r.stderr}${r.stdout}`); return r.stdout.trim(); };
const gitTry = (cwd, ...a) => spawnSync('git', a, { cwd, env: ENV, encoding: 'utf8' });
const task = (cwd, ...a) => spawnSync(process.execPath, [path.join(cwd, 'harness/bin/task.mjs'), ...a], { cwd, env: ENV, encoding: 'utf8' });
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

describe('state off task branches (P2-114)', { timeout: 240000 }, () => {
  let tmp; let origin; let dev; let integ;
  const IDS = ['T1-001', 'T1-002', 'T1-003'];
  const wt = (id) => path.join(tmp, 'wt', id);

  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'statestore-'));
    origin = path.join(tmp, 'origin.git'); dev = path.join(tmp, 'dev'); integ = path.join(tmp, 'integ');
    const seed = path.join(tmp, 'seed');
    git(tmp, 'init', '--bare', '-b', 'main', origin);
    fs.mkdirSync(path.join(seed, 'harness/bin'), { recursive: true });
    for (const f of fs.readdirSync(HERE)) if (f.endsWith('.mjs') && !f.endsWith('.test.mjs')) fs.copyFileSync(path.join(HERE, f), path.join(seed, 'harness/bin', f));
    fs.copyFileSync(path.join(REPO, '.gitattributes'), path.join(seed, '.gitattributes'));
    fs.copyFileSync(path.join(REPO, '.gitignore'), path.join(seed, '.gitignore'));
    put(path.join(seed, 'harness/kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    put(path.join(seed, 'harness/data/milestones.json'), JSON.stringify({ milestones: [] }));
    const tasks = IDS.map((id) => ({ id, phase: 'P1', title: `task ${id}`, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], created: 'x' }));
    put(path.join(seed, 'harness/state/backlog.json'), JSON.stringify({ phases: [{ id: 'P1', name: 'One', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks }, null, 2) + '\n');
    put(path.join(seed, 'harness/state/state.json'), '{}\n');
    put(path.join(seed, 'harness/state/journal.md'), '# Journal\n');
    put(path.join(seed, 'harness/state/decisions.md'), '# Decisions\n\n- base\n');
    put(path.join(seed, 'harness/state/knowledge.md'), '# Knowledge\n');
    git(tmp, 'init', '-b', 'main', seed);
    git(seed, 'add', '-A'); git(seed, 'commit', '-m', 'seed');
    git(seed, 'remote', 'add', 'origin', origin); git(seed, 'push', 'origin', 'main');
    git(tmp, 'clone', origin, dev); git(tmp, 'clone', origin, integ);
  });
  afterAll(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

  it('three task branches: start, note, done from their own checkouts, merged in a row with no state conflict and nothing lost', () => {
    for (const id of IDS) {
      git(dev, 'worktree', 'add', '-b', `task/${id}`, wt(id), 'main');
      // The branch carries code and a builder's decisions.md line, never task state.
      put(path.join(wt(id), `src/${id}.txt`), `code of ${id}\n`);
      fs.appendFileSync(path.join(wt(id), 'harness/state/decisions.md'), `- decision of ${id}\n`);
      git(wt(id), 'add', '-A'); git(wt(id), 'commit', '-m', `[${id}] work`);
    }
    for (const id of IDS) {
      expect(task(wt(id), 'start', id).stdout).toContain(`started ${id}`);
      expect(task(wt(id), 'note', id, `a note on ${id}`).stdout).toContain('noted');
    }
    for (const id of IDS) {
      const r = task(wt(id), 'done', id, '--summary', `finished ${id}`, '--no-reap');
      expect(r.status, r.stderr + r.stdout).toBe(0);
      git(wt(id), 'push', 'origin', `task/${id}`);
      // No task checkout ever shows a changed state file.
      expect(git(wt(id), 'status', '--porcelain')).toBe('');
    }
    // The orchestrator merges the three PRs in a row (a merge commit each, main updated before every merge).
    for (const id of IDS) {
      git(integ, 'fetch', 'origin');
      git(integ, 'merge', '--no-edit', 'origin/main');
      const m = gitTry(integ, 'merge', '--no-ff', '--no-edit', `origin/task/${id}`);
      expect(m.status, `merge of ${id}: ${m.stdout}${m.stderr}`).toBe(0);
      git(integ, 'push', 'origin', 'main');
    }
    git(integ, 'fetch', 'origin'); git(integ, 'merge', '--no-edit', 'origin/main');
    // Everything is on main: statuses, notes, journal lines, and the builders' decisions lines (union merge).
    const backlog = JSON.parse(git(integ, 'show', 'origin/main:harness/state/backlog.json'));
    for (const id of IDS) {
      const t = backlog.tasks.find((x) => x.id === id);
      expect(t.status).toBe('done');
      expect(t.summary).toBe(`finished ${id}`);
      expect(t.notes).toContain(`a note on ${id}`);
      expect(t.attempts).toBe(1);
      expect(fs.existsSync(path.join(integ, `src/${id}.txt`))).toBe(true);
    }
    const journal = git(integ, 'show', 'origin/main:harness/state/journal.md');
    for (const id of IDS) { expect(journal).toContain(`[${id}] start`); expect(journal).toContain(`[${id}] done: finished ${id}`); }
    const dec = git(integ, 'show', 'origin/main:harness/state/decisions.md');
    for (const id of IDS) expect(dec).toContain(`- decision of ${id}`);
    expect(JSON.parse(git(integ, 'show', 'origin/main:harness/state/state.json')).lastTaskDone).toBe(IDS[2]);
  });

  it('every checkout reads the same state, notices and agents live in the tree, and the integrator checkout stays clean', () => {
    for (const id of IDS) {
      const r = task(wt(id), 'show', 'T1-001');
      expect(JSON.parse(r.stdout).status).toBe('done');
      expect(task(wt(id), 'next').stdout).toContain('PHASE_GATE');
    }
    const n = spawnSync(process.execPath, [path.join(wt('T1-002'), 'harness/bin/notice.mjs'), 'add', 'push failed somewhere'], { cwd: wt('T1-002'), env: ENV, encoding: 'utf8' });
    expect(n.stdout + n.stderr).toContain('N1 added');
    const l = spawnSync(process.execPath, [path.join(wt('T1-003'), 'harness/bin/notice.mjs'), 'list'], { cwd: wt('T1-003'), env: ENV, encoding: 'utf8' });
    expect(l.stdout).toContain('push failed somewhere');
    git(integ, 'fetch', 'origin');
    expect(git(integ, 'show', 'origin/main:harness/state/notices.jsonl')).toContain('push failed somewhere');
    expect(git(integ, 'status', '--porcelain')).toBe('');
  });

  it('a failing command leaves no state change behind, and a state write with a moved main rebases on it', () => {
    const bad = task(wt('T1-001'), 'note', 'T9-999', 'nope');
    expect(bad.status).toBe(2);
    const treeDir = path.join(git(wt('T1-001'), 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'harness-state');
    expect(git(treeDir, 'status', '--porcelain')).toBe('');
    // Another machine's state commit lands on main between two writes: the next write starts from it.
    git(integ, 'fetch', 'origin'); git(integ, 'merge', '--no-edit', 'origin/main');
    const bl = JSON.parse(fs.readFileSync(path.join(integ, 'harness/state/backlog.json'), 'utf8'));
    bl.tasks.find((t) => t.id === 'T1-002').notes.push('from elsewhere');
    put(path.join(integ, 'harness/state/backlog.json'), JSON.stringify(bl, null, 2) + '\n');
    git(integ, 'commit', '-am', 'state: elsewhere'); git(integ, 'push', 'origin', 'main');
    expect(task(wt('T1-001'), 'note', 'T1-001', 'after elsewhere').stdout).toContain('noted');
    git(integ, 'fetch', 'origin');
    const fin = JSON.parse(git(integ, 'show', 'origin/main:harness/state/backlog.json'));
    expect(fin.tasks.find((t) => t.id === 'T1-002').notes).toContain('from elsewhere');
    expect(fin.tasks.find((t) => t.id === 'T1-001').notes).toContain('after elsewhere');
  });

  it('local mode: a root that is not a git checkout keeps the state in its own files', async () => {
    const { stateInfo, stateBase } = await import('./statestore.mjs');
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'statelocal-'));
    try { expect(stateInfo(d).mode).toBe('local'); expect(stateBase(d)).toBe(path.resolve(d)); } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });
});
