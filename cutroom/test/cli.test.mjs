import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { parseArgv } from '../bin/cutroom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

describe('cutroom CLI', () => {
  it('doctor prints each config part as ok on the demo config', () => {
    const r = run('doctor', '--config', path.join(HERE, 'fixtures', 'demo', 'cutroom.config.json'));
    expect(r.status).toBe(0);
    for (const part of ['adapter', 'style', 'pieces', 'output', 'rules']) expect(r.stdout).toMatch(new RegExp(`^  ok    ${part}`, 'm'));
    expect(r.stdout).toMatch(/all 5 parts ok/);
  });

  it('doctor names the broken parts and exits 1', () => {
    const r = run('doctor', '--config', path.join(HERE, 'fixtures', 'bad', 'cutroom.config.json'));
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/FAIL {2}adapter .*missing method capture/);
    expect(r.stdout).toMatch(/4 problems/);
  });

  it('a wrong flag or command prints the usage and exits 2', () => {
    for (const args of [['doctor', '--wrong'], ['doctor', '--config'], ['dance'], [], ['cuts']]) {
      const r = run(...args);
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/cutroom doctor \[--config <file>\]/);
    }
    expect(parseArgv(['doctor', '--wrong=1']).error).toBe('unknown flag --wrong');
  });

  it('--help prints the usage and exits 0', () => {
    const r = run('--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/cutroom validate <kind> <file>/);
  });

  it('validate and cuts work on the demo piece', () => {
    const edit = path.join(HERE, 'fixtures', 'demo', 'pieces', 'demo01', 'edit.json');
    expect(run('validate', 'edit', edit).status).toBe(0);
    const bad = run('validate', 'look', edit);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toMatch(/look: id is required/);
    expect(run('validate', 'nope', edit).status).toBe(2);
    expect(run('cuts', edit).stdout).toMatch(/120 {2}smash {2}clip 0 -> 1/);
  });
});
