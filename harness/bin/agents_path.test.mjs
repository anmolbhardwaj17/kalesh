// P2-270: agents.mjs and the dashboard use ONE agents file (PATHS.agents) from every checkout, cwd and env. The bug: under
// some processes the path fell back to the checkout's own harness/state/agents.json, so `set` in one place never reached
// the dashboard reading the state tree copy. Runs on a scratch git repo with a linked worktree, never the real state.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { commonDirOf, liveStateFile } from './statestore.mjs';
import { recentCommits } from './lib.mjs';

const SCRIPT = path.resolve(import.meta.dirname, 'agents.mjs');
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function scratchRepo() {
  const main = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agents-path-')));
  g(main, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(main, 'README'), 'x\n');
  g(main, 'add', 'README');
  g(main, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'first');
  const lane2 = path.join(main, '.worktrees', 'lane2');
  g(main, 'worktree', 'add', '-q', '--detach', lane2);
  return { main, lane2 };
}
// The env each process might carry: plain, a test runner's VITEST, and HARNESS_STATE=local.
const ENVS = [{}, { VITEST: 'true' }, { HARNESS_STATE: 'local' }];
const run = (root, cwd, env, ...a) => execFileSync('node', [SCRIPT, ...a], { cwd, env: { ...process.env, VITEST: '', HARNESS_STATE: '', ...env, HARNESS_ROOT: root }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

describe('one agents file (P2-270)', () => {
  it('an agent set from the main checkout or from .worktrees/lane2 is listed from the other, whatever the cwd or env', () => {
    const { main, lane2 } = scratchRepo();
    for (const env of ENVS) {
      const tag = Object.keys(env).join('') || 'plain';
      run(main, os.tmpdir(), env, 'set', `from-main-${tag}`, '--lane', 'main', '--task', 'T1', '--what', 'x');
      run(lane2, lane2, env, 'set', `from-lane2-${tag}`, '--lane', 'lane2', '--task', 'T2', '--what', 'y');
    }
    for (const env of ENVS) for (const [root, cwd] of [[main, main], [lane2, os.tmpdir()]]) {
      const out = run(root, cwd, env, 'list');
      for (const e of ENVS) {
        const tag = Object.keys(e).join('') || 'plain';
        expect(out, `list from ${root} with ${JSON.stringify(env)}`).toContain(`from-main-${tag}`);
        expect(out, `list from ${root} with ${JSON.stringify(env)}`).toContain(`from-lane2-${tag}`);
      }
    }
    // The shared file sits beside the state tree's files in the common dir; no checkout got its own copy.
    const shared = path.join(main, '.git', 'harness-state', 'harness', 'state', 'agents.json');
    expect(JSON.parse(fs.readFileSync(shared, 'utf8')).agents).toHaveLength(6);
    expect(fs.existsSync(path.join(main, 'harness', 'state', 'agents.json'))).toBe(false);
    expect(fs.existsSync(path.join(lane2, 'harness', 'state', 'agents.json'))).toBe(false);
    fs.rmSync(main, { recursive: true, force: true });
  });
  it('resolves the common dir from the files alone and keeps a scratch root local', () => {
    const { main, lane2 } = scratchRepo();
    expect(commonDirOf(main)).toBe(path.join(main, '.git'));
    expect(commonDirOf(lane2)).toBe(path.join(main, '.git'));
    expect(liveStateFile(lane2, 'agents.json')).toBe(liveStateFile(main, 'agents.json'));
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-plain-'));
    expect(commonDirOf(plain)).toBe(null);
    expect(liveStateFile(plain, 'agents.json')).toBe(path.join(plain, 'harness', 'state', 'agents.json'));
    fs.rmSync(main, { recursive: true, force: true }); fs.rmSync(plain, { recursive: true, force: true });
  });
  it('warns about a stray checkout copy and `where` prints the shared file', () => {
    const { main, lane2 } = scratchRepo();
    fs.mkdirSync(path.join(lane2, 'harness', 'state'), { recursive: true });
    fs.writeFileSync(path.join(lane2, 'harness', 'state', 'agents.json'), '{"agents":[]}\n');
    const r = execFileSync('node', [SCRIPT, 'where'], { env: { ...process.env, HARNESS_ROOT: lane2 }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    expect(r.trim()).toBe(path.join(main, '.git', 'harness-state', 'harness', 'state', 'agents.json'));
    const p = spawnSync('node', [SCRIPT, 'list'], { env: { ...process.env, HARNESS_ROOT: lane2 }, encoding: 'utf8' });
    expect(p.status).toBe(0);
    expect(p.stderr).toContain('stray copy');
    fs.rmSync(main, { recursive: true, force: true });
  });
});

describe('dashboard commits (P2-270)', () => {
  it('reads the first folder where git log works and names the reason when none does', () => {
    const { main } = scratchRepo();
    const gone = path.join(main, 'gone');
    const ok = recentCommits([gone, main]);
    expect(ok.error).toBe(null);
    expect(ok.commits).toHaveLength(1);
    expect(ok.commits[0]).toMatch(/^[0-9a-f]{7,} first$/);
    const bad = recentCommits([gone, main], 12, () => { const e = new Error('x'); e.stderr = 'fatal: not a git repository'; throw e; });
    expect(bad.commits).toEqual([]);
    expect(bad.error).toContain('fatal: not a git repository');
    expect(recentCommits([gone]).error).toContain('does not exist');
    fs.rmSync(main, { recursive: true, force: true });
  });
});
