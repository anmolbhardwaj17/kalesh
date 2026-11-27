// P2-511: the pass cache (tools/passcache/cache.mjs, harness/bin/passcache.mjs). Every run here is on a scratch
// HARNESS_ROOT under the system temp folder (HARNESS_STATE=local), never on the repo's state or reports.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, pathsOf, probeKey, pathKey, recordFile, recordOf, uncached } from './cache.mjs';
import { parse } from '../../harness/bin/passcache.mjs';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'harness', 'bin', 'passcache.mjs');
let root;
const w = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const run = (...args) => {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

beforeEach(() => { root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'passcache-'))); });
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('pathsOf turns a tracked run into inputs and outputs', () => {
  it('keeps reads, modules, listings and probes under the root, and a written path only as an output', () => {
    const a = (r) => path.join(root, r);
    const log = { reads: [a('in.json'), a('out.json'), '/elsewhere/x', a('node_modules/p/index.js')], writes: [a('out.json'), a('o/2.json')], dirs: [a('d')], probes: [a('in.json'), a('maybe.json')] };
    const p = pathsOf(log, [pathToFileURL(a('tools/pass.mjs')).href, 'node:fs'], root);
    expect(p.outputs).toEqual(['o/2.json', 'out.json']);
    expect(p.inputs).toEqual({ d: 'dir', 'in.json': 'file', 'maybe.json': 'probe', 'package-lock.json': 'file', 'tools/pass.mjs': 'file' });
  });
});

describe('check holds a record only while everything matches', () => {
  it('a fresh record holds; an input, a probe or an output that changed breaks it, with the path named', () => {
    w('in.json', '1'); w('out.json', 'o');
    const paths = { inputs: { 'in.json': 'file', 'gone.json': 'probe', d: 'dir' }, outputs: ['out.json'] };
    fs.mkdirSync(path.join(root, 'd'));
    const rec = recordOf({ name: 'x', args: ['--a'], paths, root });
    expect(rec.inputs).toMatchObject({ 'gone.json': 'absent', 'in.json': pathKey(path.join(root, 'in.json')) });
    expect(check(rec, { args: ['--a'], root }).fresh).toBe(true);
    expect(check(rec, { args: ['--b'], root }).why).toMatch(/args were/);
    w('d/new.txt', '');
    expect(check(rec, { args: ['--a'], root }).why).toBe('input d changed');
    fs.rmSync(path.join(root, 'd', 'new.txt'));
    w('gone.json', '');
    expect(check(rec, { args: ['--a'], root }).why).toBe('input gone.json changed');
    fs.rmSync(path.join(root, 'gone.json'));
    w('out.json', 'edited');
    expect(check(rec, { args: ['--a'], root }).why).toMatch(/output out.json/);
    w('out.json', 'o'); w('in.json', '2');
    expect(check(rec, { args: ['--a'], root }).why).toBe('input in.json changed');
  });
  it('refuses no record, another version and a record with no outputs', () => {
    expect(check(null, { args: [], root }).why).toBe('no record');
    expect(check({ version: 0 }, { args: [], root }).fresh).toBe(false);
    expect(check({ version: 1, args: [], inputs: {}, outputs: {} }, { args: [], root }).why).toMatch(/no outputs/);
  });
  it('keys a missing path, a file and a folder apart', () => {
    w('f', 'x'); fs.mkdirSync(path.join(root, 'dd'));
    expect([probeKey(path.join(root, 'f')), probeKey(path.join(root, 'dd')), probeKey(path.join(root, 'no'))]).toEqual(['is:file', 'is:dir', 'absent']);
    expect(pathKey(path.join(root, 'dd'))).toMatch(/^dir:/);
  });
  it('never caches a look, and names a record by its args', () => {
    expect(uncached(['--dry'])).toBe(true);
    expect(uncached(['--near', '1,2,3'])).toBe(true);
    expect(uncached(['--tiles', 'x'])).toBe(false);
    expect(recordFile('/r', 'plots', [])).not.toBe(recordFile('/r', 'plots', ['--tiles', 'x']));
  });
});

describe('passcache.mjs runs, records and skips a pass (scratch HARNESS_ROOT)', () => {
  it('refuses a bad command line', () => {
    expect(parse([]).exit).toBe(2);
    expect(parse(['Bad', 'x.mjs']).exit).toBe(2);
    expect(parse(['ok']).exit).toBe(2);
    expect(parse(['ok', 'x.mjs', '--tiles', 't', '--pass-force'])).toEqual({ name: 'ok', script: 'x.mjs', args: ['--tiles', 't'], force: true });
  });
  it('skips the second run, reruns when an input, a module or an output changes, and never records a failure', () => {
    w('tools/lib.mjs', 'export const k = 2;\n');
    w('tools/pass.mjs', [
      "import fs from 'node:fs';",
      "import { readFileSync, existsSync } from 'node:fs';",
      "import { k } from './lib.mjs';",
      "const n = Number(readFileSync('data/in.txt', 'utf8'));",
      "if (existsSync('data/fail')) process.exit(3);",
      "fs.mkdirSync('out', { recursive: true });",
      "fs.writeFileSync('out/r.txt', String(n * k));",
      "console.log('PASS RAN');",
    ].join('\n'));
    w('data/in.txt', '5');
    w('package-lock.json', '{}');
    const first = run('demo', 'tools/pass.mjs');
    expect(first.out).toMatch(/PASS RAN/);
    expect(first.out).toMatch(/recorded \d+ inputs and 1 outputs/);
    expect(fs.readFileSync(path.join(root, 'out/r.txt'), 'utf8')).toBe('10');
    const rec = JSON.parse(fs.readFileSync(recordFile(path.join(root, 'harness/reports/passes'), 'demo', []), 'utf8'));
    expect(Object.keys(rec.inputs)).toEqual(expect.arrayContaining(['data/in.txt', 'data/fail', 'tools/pass.mjs', 'tools/lib.mjs', 'package-lock.json']));
    expect(Object.keys(rec.outputs)).toEqual(['out/r.txt']);
    const second = run('demo', 'tools/pass.mjs');
    expect(second.out).toMatch(/skipped/);
    expect(second.out).not.toMatch(/PASS RAN/);
    // a module the pass imports changed
    w('tools/lib.mjs', 'export const k = 3;\n');
    expect(run('demo', 'tools/pass.mjs').out).toMatch(/input tools\/lib.mjs changed[\s\S]*PASS RAN/);
    expect(fs.readFileSync(path.join(root, 'out/r.txt'), 'utf8')).toBe('15');
    // an output edited by hand
    w('out/r.txt', 'x');
    expect(run('demo', 'tools/pass.mjs').out).toMatch(/output out\/r.txt[\s\S]*PASS RAN/);
    // a probed path that appears: the pass fails, nothing is recorded, the next run runs again
    w('data/fail', '');
    const bad = run('demo', 'tools/pass.mjs');
    expect(bad.status).toBe(3);
    expect(bad.out).toMatch(/nothing recorded/);
    fs.rmSync(path.join(root, 'data/fail'));
    expect(run('demo', 'tools/pass.mjs').out).toMatch(/runs \(no record\)[\s\S]*PASS RAN/);
    // --pass-force runs it, --dry is never cached
    expect(run('demo', 'tools/pass.mjs', '--pass-force').out).toMatch(/PASS RAN/);
    expect(run('demo', 'tools/pass.mjs', '--dry').out).toMatch(/PASS RAN/);
    expect(run('demo', 'tools/pass.mjs', '--dry').out).toMatch(/PASS RAN/);
  });
});
