// P2-084: the benchmark board command line: --help, a wrong command or flag (usage and exit 2), and the read-only
// listings (views, refs, rules) on a scratch copy of the harness data, never the real state.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkArgs, COMMANDS, usage } from './benchmark.mjs';

const REAL = path.resolve(import.meta.dirname, '..', '..');
const opt = (flags = {}, words = []) => ({ _: words, ...flags });

describe('benchmark.mjs arguments', () => {
  it('prints the usage on --help, -h or no command and exits 0', () => {
    for (const [c, o] of [[undefined, opt()], ['--help', opt()], ['views', opt({ help: true })]]) expect(checkArgs(c, o)).toEqual({ exit: 0, text: usage() });
    expect(usage()).toMatch(/^Benchmark board/);
    expect(usage()).toMatch(/usage: node harness\/bin\/benchmark\.mjs/);
    for (const c of Object.keys(COMMANDS)) expect(usage(), c).toMatch(new RegExp(`\\n  ${c}\\b`));
  });
  it('refuses an unknown command, an unknown flag, a stray word and a missing sha with the usage, exit 2', () => {
    expect(checkArgs('shot', opt()).exit).toBe(2);
    const r = checkArgs('shoot', opt({ veiws: 'a' }));
    expect(r.exit).toBe(2);
    expect(r.text).toContain('--veiws');
    expect(r.text).toContain(usage());
    expect(checkArgs('views', opt({}, ['extra'])).exit).toBe(2);
    expect(checkArgs('build', opt()).exit).toBe(2);
  });
  it('goes on with the flags and words a command takes', () => {
    expect(checkArgs('shoot', opt({ views: 'a,b', run: 'x' })).exit).toBeNull();
    expect(checkArgs('changed', opt({ shoot: true }, ['HEAD~1'])).exit).toBeNull();
    expect(checkArgs('build', opt({}, ['abc1234'])).exit).toBeNull();
    expect(checkArgs('gaps', opt({ tasks: true, dry: true, max: '3' })).exit).toBeNull();
  });
});

describe('benchmark.mjs listings on a scratch copy', () => {
  let root;
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'harness', 'bin', 'benchmark.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-cli-'));
    const cp = (f) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.cpSync(path.join(REAL, f), path.join(root, f), { recursive: true }); };
    for (const f of ['harness/bin', 'tools/benchmark', 'tools/reality', 'harness/data/benchmark.json', 'harness/data/rules.json', 'harness/data/reality_jobs.json', 'harness/data/benchmark_complaints.json', 'harness/design/reference/games/SHOT_LIST.md', 'harness/kit.config.json', 'package.json']) cp(f);
    fs.symlinkSync(path.join(REAL, 'node_modules'), path.join(root, 'node_modules'));
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
  it('a wrong flag prints the usage and exits 2', () => {
    const r = run('views', '--bogus');
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('--bogus');
    expect(r.stdout).toContain('usage: node harness/bin/benchmark.mjs');
  });
  it('views checks the views and the shot numbers and counts the frames waiting for the owner', () => {
    const r = run('views');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/reference frames: 0 of \d+ views have an owner frame on disk; \d+ waiting for the owner's frame/);
  });
  it('refs picks a frame up as soon as its file is in the folder', () => {
    expect(run('refs').stdout).toMatch(/0 with a frame on disk/);
    fs.writeFileSync(path.join(root, 'harness/design/reference/games/05_footpath_close_gta.png'), 'x');
    const r = run('refs');
    expect(r.stdout).toMatch(/^05 +A 1 frame /m);
    expect(r.stdout).toMatch(/1 with a frame on disk/);
  });
  it('rules prints who checks each board rule and the count not enforced on the board', () => {
    const r = run('rules');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/not enforced on the board \(no picture or script checks them\): \d+/);
    expect(r.stdout).not.toMatch(/rules with no by field/);
  });
});
