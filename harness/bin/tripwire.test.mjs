// P2-481: tripwires warn instead of failing. The library on a scratch log and a scratch root, and testguard end to end
// from a copy in a scratch checkout (as testguard.test.mjs does), its report under a scratch HARNESS_ROOT.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOG_ENV, NAMES, REPORT_REL, finishRun, readLog, summaryLines, tripwire, writeReport } from './tripwire.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let dir;
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tripwire-test-')); });
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('tripwire()', () => {
  it('prints one WARN line per breach, logs them as JSON lines and returns them', () => {
    const log = path.join(dir, 'a.jsonl');
    const lines = [];
    const got = tripwire('module_size_ts', ['tools/x.ts: 801 lines', 'tools/y.ts: 900 lines'], { env: { [LOG_ENV]: log }, warn: (l) => lines.push(l) });
    expect(got).toHaveLength(2);
    expect(lines).toEqual(['WARN tripwire module_size_ts: tools/x.ts: 801 lines', 'WARN tripwire module_size_ts: tools/y.ts: 900 lines']);
    expect(readLog(log)).toEqual([
      { name: 'module_size_ts', item: 'tools/x.ts: 801 lines', source: 'vitest' },
      { name: 'module_size_ts', item: 'tools/y.ts: 900 lines', source: 'vitest' },
    ]);
  });
  it('no breach: nothing printed, no log file made', () => {
    const log = path.join(dir, 'none.jsonl');
    const lines = [];
    expect(tripwire('rule_rows', [], { env: { [LOG_ENV]: log }, warn: (l) => lines.push(l) })).toEqual([]);
    expect(tripwire('rule_rows', null, { env: { [LOG_ENV]: log }, warn: (l) => lines.push(l) })).toEqual([]);
    expect(tripwire('rule_rows', ['', null, undefined], { env: { [LOG_ENV]: log }, warn: (l) => lines.push(l) })).toEqual([]);
    expect(lines).toEqual([]);
    expect(fs.existsSync(log)).toBe(false);
  });
  it('without the log variable it only prints', () => {
    const lines = [];
    expect(tripwire('crowd_counts', ['day 300'], { env: {}, warn: (l) => lines.push(l) })).toEqual(['day 300']);
    expect(lines).toHaveLength(1);
  });
  it('refuses an unknown name, so a typo cannot hide a new tripwire', () => {
    expect(() => tripwire('module_size', ['x'], { env: {}, warn: () => {} })).toThrow(/unknown name "module_size"/);
    expect(NAMES).toEqual(['module_size_ts', 'module_size_gd', 'agent_file_bytes', 'rule_rows', 'crowd_counts']);
  });
});

describe('readLog, summaryLines, writeReport, finishRun', () => {
  it('skips bad lines and repeats; reads the Godot runner lines too; a missing file is empty', () => {
    const log = path.join(dir, 'mixed.jsonl');
    fs.writeFileSync(log, [
      JSON.stringify({ name: 'module_size_gd', item: 'test_module_size x: res://a.gd has 601 lines', source: 'godot' }),
      'not json',
      JSON.stringify({ name: 'crowd_counts' }),
      JSON.stringify({ name: 'module_size_gd', item: 'test_module_size x: res://a.gd has 601 lines', source: 'godot' }),
      JSON.stringify({ name: 'rule_rows', item: 'unmapped VERIFY.md:9' }),
      '',
    ].join('\n'));
    expect(readLog(log)).toEqual([
      { name: 'module_size_gd', item: 'test_module_size x: res://a.gd has 601 lines', source: 'godot' },
      { name: 'rule_rows', item: 'unmapped VERIFY.md:9', source: 'unknown' },
    ]);
    expect(readLog(path.join(dir, 'missing.jsonl'))).toEqual([]);
  });
  it('the summary names each warning, or says there are none', () => {
    expect(summaryLines([])).toEqual(['[tripwire] no warnings']);
    const s = summaryLines([{ name: 'rule_rows', item: 'unmapped X:1', source: 'vitest' }]);
    expect(s[0]).toMatch(/^\[tripwire\] WARN 1 tripwire warning\(s\), not failures/);
    expect(s[1]).toBe('  rule_rows (vitest): unmapped X:1');
  });
  it('writes the dashboard report under the given root and removes the log', () => {
    const root = path.join(dir, 'root');
    const log = path.join(dir, 'run.jsonl');
    tripwire('agent_file_bytes', ['.claude/agents/look-judge.md: 7761 bytes'], { env: { [LOG_ENV]: log }, warn: () => {} });
    const out = [];
    const entries = finishRun(log, root, { log: (l) => out.push(l), at: '2026-12-02T00:00:00.000Z' });
    expect(entries).toHaveLength(1);
    expect(out[0]).toMatch(/WARN 1 tripwire/);
    expect(JSON.parse(fs.readFileSync(path.join(root, REPORT_REL), 'utf8'))).toEqual({ at: '2026-12-02T00:00:00.000Z', count: 1, warnings: [{ name: 'agent_file_bytes', item: '.claude/agents/look-judge.md: 7761 bytes', source: 'vitest' }] });
    expect(fs.existsSync(log)).toBe(false);
    // a clean run overwrites the report with count 0
    writeReport(root, [], { at: 'x' });
    expect(JSON.parse(fs.readFileSync(path.join(root, REPORT_REL), 'utf8')).count).toBe(0);
  });
});

describe('testguard.mjs passes the log to its child and reports the warnings', () => {
  // a copy of the guard in a scratch checkout, so it fingerprints scratch reports, never the real ones
  let guard;
  beforeAll(() => {
    const co = path.join(dir, 'checkout');
    fs.mkdirSync(path.join(co, 'harness', 'bin'), { recursive: true });
    fs.mkdirSync(path.join(co, 'harness', 'reports', 'map'), { recursive: true });
    for (const f of ['testguard.mjs', 'livelanes.mjs', 'tripwire.mjs']) fs.copyFileSync(path.join(HERE, f), path.join(co, 'harness', 'bin', f));
    guard = path.join(co, 'harness', 'bin', 'testguard.mjs');
  });
  it('a child that logs a tripwire exits 0; the guard prints the summary and writes the report in HARNESS_ROOT', () => {
    const root = path.join(dir, 'guardroot');
    fs.mkdirSync(root, { recursive: true });
    const child = `const fs=require('fs');fs.appendFileSync(process.env.${LOG_ENV},JSON.stringify({name:'crowd_counts',item:'forced breach: day 300',source:'probe'})+'\\n')`;
    const env = { ...process.env, HARNESS_ROOT: root };
    delete env[LOG_ENV];
    const r = spawnSync(process.execPath, [guard, '--', process.execPath, '-e', child], { encoding: 'utf8', env, timeout: 60000 });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/\[tripwire\] WARN 1 tripwire warning/);
    expect(r.stdout).toMatch(/crowd_counts \(probe\): forced breach: day 300/);
    expect(JSON.parse(fs.readFileSync(path.join(root, REPORT_REL), 'utf8')).warnings[0].item).toBe('forced breach: day 300');
  });
  it('a failing child still fails the guard (tripwires never hide a real failure)', () => {
    const root = path.join(dir, 'guardroot2');
    fs.mkdirSync(root, { recursive: true });
    const r = spawnSync(process.execPath, [guard, '--', process.execPath, '-e', 'process.exit(3)'], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root }, timeout: 60000 });
    expect(r.status).toBe(3);
    expect(r.stdout).toMatch(/\[tripwire\] no warnings/);
  });
});
