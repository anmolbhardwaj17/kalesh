import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// P2-304: verify.mjs runs typecheck and npm test once per code state. Each test runs the real verify.mjs on a scratch
// HARNESS_ROOT (HARNESS_STATE=local) whose package.json scripts only log that they ran; the run stops after the checks
// (--no-build and no build output), so no game starts. The real heavy lock is never taken (KALESH_HEAVY_LOCK=1).

const BIN = path.dirname(fileURLToPath(import.meta.url));
const VERIFY = path.join(BIN, 'verify.mjs');
let dir;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const ran = () => { try { return fs.readFileSync(path.join(dir, 'ran.log'), 'utf8').split('\n').filter(Boolean); } catch { return []; } };
const cacheFiles = () => { try { return fs.readdirSync(path.join(dir, 'harness', 'reports', 'checks')); } catch { return []; } };
function verify(...extra) {
  const env = { ...process.env, HARNESS_ROOT: dir, HARNESS_STATE: 'local', KALESH_HEAVY_LOCK: '1', FORCE_COLOR: '0' };
  delete env.HARNESS_TARGET;
  const r = spawnSync(process.execPath, [VERIFY, '--no-build', '--report', path.join(dir, 'out', 'report.json'), ...extra], { cwd: dir, env, encoding: 'utf8', timeout: 60000 });
  const report = (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'out', 'report.json'), 'utf8')); } catch { return null; } })();
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, report };
}

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-checkcache-')));
  git(dir, 'init', '-q');
  const log = (name) => `node -e "const fs=require('fs');fs.appendFileSync('ran.log','${name}\\\\n');process.exit(fs.existsSync('fail.${name}')?1:0)"`;
  put('package.json', JSON.stringify({ name: 'scratch', private: true, scripts: { typecheck: log('typecheck'), test: log('test') } }, null, 2));
  put('.gitignore', 'harness/reports/*\nout/\nran.log\nfail.*\n');
  put('harness/kit.config.json', JSON.stringify({ target: 'web', buildDir: 'dist' }));
  put('harness/bin/tool.mjs', '// a harness tool\n');
  put('game/main.gd', 'extends Node\n');
  put('docs/ARCHITECTURE.md', '# A\n');
  put('harness/design/VERIFY.md', '# V\n');
  put('harness/state/backlog.json', '{}\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
});
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

describe('verify.mjs checks cache (P2-304)', () => {
  it('records a passing run, then a run of the same code skips both and prints checks FRESH', () => {
    const a = verify();
    expect(a.out).toContain('checks not cached:');
    expect(a.out).toMatch(/checks recorded: [0-9a-f]{40}/);
    expect(ran()).toEqual(['typecheck', 'test']);
    expect(cacheFiles()).toHaveLength(1);
    const hash = cacheFiles()[0].replace(/\.json$/, '');
    expect(a.report.checksCache).toMatchObject({ hash, hit: false });
    const b = verify();
    expect(b.out).toMatch(new RegExp(`checks FRESH ${hash} \\(passed \\d{4}-\\d\\d-\\d\\dT[^)]+\\)`));
    expect(ran()).toEqual(['typecheck', 'test']);
    expect(b.report.checks.test).toMatchObject({ ran: false, ok: true, cached: true });
    expect(b.report.checksCache).toMatchObject({ hash, hit: true });
    expect(typeof b.report.checksMs).toBe('number');
    // Not a check failure: the scratch has no build output, so the run stops right after the checks.
    expect(b.report.failReason).toContain('does not exist after the build');
  }, 90000);

  it('misses after an edit to a hashed path (code or a doc the tests read), not after a state file or a photo', () => {
    verify();
    put('harness/state/backlog.json', '{"tasks":[]}\n');
    put('harness/design/reference/new.jpg', 'jpg');
    expect(verify().out).toContain('checks FRESH');
    expect(ran()).toEqual(['typecheck', 'test']);
    put('harness/bin/tool.mjs', '// changed\n');
    expect(verify().out).toContain('checks not cached:');
    expect(ran()).toEqual(['typecheck', 'test', 'typecheck', 'test']);
    put('docs/ARCHITECTURE.md', '# A\nnew row\n');
    expect(verify().out).toContain('checks not cached:');
    expect(ran()).toHaveLength(6);
    expect(cacheFiles()).toHaveLength(3);
  }, 120000);

  it('never caches a failed run, and a failed run drops the entry of its hash', () => {
    put('fail.test', '');
    const a = verify();
    expect(a.code).toBe(1);
    expect(a.report.failReason).toMatch(/^test failed/);
    expect(a.out).not.toContain('checks recorded');
    expect(cacheFiles()).toEqual([]);
    fs.rmSync(path.join(dir, 'fail.test'));
    put('fail.typecheck', '');
    expect(verify().report.failReason).toMatch(/^typecheck failed/);
    expect(cacheFiles()).toEqual([]);
    fs.rmSync(path.join(dir, 'fail.typecheck'));
    verify();
    expect(cacheFiles()).toHaveLength(1);
    put('fail.test', '');
    const c = verify('--checks');
    expect(c.report.failReason).toMatch(/^test failed/);
    expect(cacheFiles()).toEqual([]);
  }, 120000);

  it('--checks runs both even when the code is cached', () => {
    verify();
    const f = verify('--checks');
    expect(f.out).toContain('checks forced (--checks)');
    expect(f.out).not.toContain('checks FRESH');
    expect(ran()).toEqual(['typecheck', 'test', 'typecheck', 'test']);
    expect(f.report.checksCache).toMatchObject({ hit: false, forced: true });
    expect(verify().out).toContain('checks FRESH');
  }, 90000);

  it('a wrong flag prints the usage and exits non-zero, running nothing', () => {
    const a = verify('--chekcs');
    expect(a.code).toBe(2);
    expect(a.out).toContain('unknown flag --chekcs; close matches: --checks');
    expect(a.out).toContain('Options: --no-build');
    expect(a.out).toContain('--checks (run them even when cached)');
    const b = verify('--checks', '--no-checks');
    expect(b.code).toBe(2);
    expect(b.out).toContain('cannot go together');
    expect(ran()).toEqual([]);
  }, 60000);

  it('a worktree of the repo (a verify snapshot) shares the main checkout cache', async () => {
    const { cacheDir, checkHash } = await import('./checkcache.mjs');
    const wt = path.join(dir, '.wt');
    put('.gitignore', 'harness/reports/*\nout/\nran.log\nfail.*\n.wt/\n');
    git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'ignore wt');
    git(dir, 'worktree', 'add', '-q', '--detach', wt);
    expect(cacheDir(wt)).toBe(path.join(dir, 'harness', 'reports', 'checks'));
    expect(checkHash(wt)).toBe(checkHash(dir));
    git(dir, 'worktree', 'remove', '--force', wt);
  }, 30000);
});
