import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { parseArgv } from '../bin/cutroom.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

describe('cutroom CLI', () => {
  it('doctor prints each config part as ok on the demo config', () => {
    const r = run('doctor', '--config', path.join(DEMO, 'cutroom.config.json'));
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
    const edit = path.join(DEMO, 'pieces', 'demo01', 'edit.json');
    expect(run('validate', 'edit', edit).status).toBe(0);
    const bad = run('validate', 'look', edit);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toMatch(/look: id is required/);
    expect(run('validate', 'nope', edit).status).toBe(2);
    expect(run('cuts', edit).stdout).toMatch(/78 {2}smash {2}clip 0 -> 1/);
  });

  it('scout and capture run the demo through the footage adapter and print the numbers', () => {
    makeDemo();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-cli-'));
    try {
      const cfg = path.join(tmp, 'cutroom.config.json');
      fs.writeFileSync(cfg, JSON.stringify({
        adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips'), sidecar: path.join(DEMO, 'footage.json') },
        style: path.join(DEMO, 'style'), pieces: path.join(DEMO, 'pieces'), output: './out',
      }));
      const s = run('scout', '--config', cfg);
      expect(s.status, s.stderr).toBe(0);
      expect(s.stdout).toMatch(/cutroom scout: 6 clips/);
      expect(s.stdout).toMatch(/^ {2}market_noon {6}540x960 {7}25 {5}75 {3}3\.00 {2}10\.\.75/m);
      expect(fs.existsSync(path.join(tmp, 'out', 'scout', 'all', 'shotlog.png'))).toBe(true);
      const c = run('capture', '--config', cfg, '--piece', 'demo01', '--level', 'final', '--shape', '1080x1920');
      expect(c.status, c.stderr).toBe(0);
      expect(c.stdout).toMatch(/6 plates, level final, shape 1080x1920/);
      expect(c.stdout).toMatch(/s02 {3}street_day .* in 15 out 75 {2}plate 3\.\.87 \(head 12, tail 12\) {2}source, reframe/);
      const man = JSON.parse(fs.readFileSync(path.join(tmp, 'out', 'plates', 'demo01_final_1080x1920.json'), 'utf8'));
      expect(man.plates.length).toBe(6);
      expect(path.resolve(path.join(tmp, 'out', 'plates'), man.plates[0].file)).toBe(path.join(DEMO, 'clips', 'roof_dusk.mp4'));
      // refusals: a missing flag or a bad level is a usage error (2); an unknown piece is a failed check (1)
      expect(run('capture', '--config', cfg, '--piece', 'demo01', '--level', 'final').status).toBe(2);
      const bad = run('capture', '--config', cfg, '--piece', 'demo01', '--level', 'draft', '--shape', '1080x1920');
      expect([bad.status, bad.stderr]).toEqual([2, expect.stringMatching(/level must be previs or final/)]);
      const none = run('capture', '--config', cfg, '--piece', 'nope', '--level', 'final', '--shape', '1080x1920');
      expect([none.status, none.stderr]).toEqual([1, expect.stringMatching(/no plan at/)]);
      expect(run('scout', '--config', path.join(tmp, 'missing.json')).status).toBe(1);
      // --plan: a plan file outside the pieces folder names its own piece; with --piece too, or neither, a usage error
      const planFile = path.join(DEMO, 'pieces', 'demo01', 'plan.json');
      const cp = run('capture', '--config', cfg, '--plan', planFile, '--level', 'previs', '--shape', '1080x1920');
      expect(cp.status, cp.stderr).toBe(0);
      expect(fs.existsSync(path.join(tmp, 'out', 'plates', 'demo01_previs_1080x1920.json'))).toBe(true);
      expect(run('capture', '--config', cfg, '--plan', planFile, '--piece', 'demo01', '--level', 'final', '--shape', '1080x1920').status).toBe(2);
      expect(run('capture', '--config', cfg, '--level', 'final', '--shape', '1080x1920').status).toBe(2);
      expect(run('scout', '--config', cfg, '--plan', planFile, '--piece', 'demo01').status).toBe(2);
      const sp = run('scout', '--config', cfg, '--plan', planFile);
      expect(sp.status, sp.stderr).toBe(0);
      expect(run('capture', '--config', cfg, '--plan', path.join(tmp, 'nope.json'), '--level', 'final', '--shape', '1080x1920').status).toBe(1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('demo makes nothing when the media is there', () => {
    makeDemo();
    const r = run('demo');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/cutroom demo: 0 made, 17 kept/);
  });
});
