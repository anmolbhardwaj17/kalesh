// P2X-009: harness/bin/film.mjs, the thin CLI over cutroom with the Kalesh config: its usage, a wrong flag or command
// printing it with a non-zero exit, the config added to the commands that read it, and the refusal of scout and
// capture while a window run holds the heavy lock (a scratch lock folder, never the repo's).
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cutroomArgs, CONFIG } from './film.mjs';

const FILM = path.join(path.dirname(fileURLToPath(import.meta.url)), 'film.mjs');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-film-cli-'));
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));
const run = (args, env = {}) => spawnSync(process.execPath, [FILM, ...args], { encoding: 'utf8', env: { ...process.env, KALESH_HEAVY_LOCK_DIR: path.join(scratch, 'locks'), KALESH_PROCS_DIR: path.join(scratch, 'procs'), ...env } });

describe('film.mjs', () => {
  it('prints its usage line with --help and exits 0', () => {
    const r = run(['--help']);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/node harness\/bin\/film\.mjs <cutroom command> \[args\]/);
    expect(r.stdout).toMatch(/cutroom doctor/);
  });
  it('prints the usage and exits non-zero on a wrong flag, a wrong command or no command', () => {
    for (const args of [['scout', '--bogus'], ['nope'], [], ['capture', '--plan', 'x.json', '--level', 'draft', '--shape', '1080x1920']]) {
      const r = run(args);
      expect(r.status, args.join(' ')).not.toBe(0);
      expect(`${r.stdout}${r.stderr}`, args.join(' ')).toMatch(/node harness\/bin\/film\.mjs <cutroom command>/);
    }
  });
  it('adds the Kalesh config to the commands that read one, unless given', () => {
    expect(cutroomArgs(['next', 'p1'])).toEqual(['next', 'p1', '--config', CONFIG]);
    expect(cutroomArgs(['scout', '--config', 'x.json'])).toEqual(['scout', '--config', 'x.json']);
    expect(cutroomArgs(['cuts', 'e.json'])).toEqual(['cuts', 'e.json']);
    expect(cutroomArgs(['music', '--dir', 'm'])).toEqual(['music', '--dir', 'm']);
  });
  it('runs cutroom doctor on the Kalesh config: every part ok', () => {
    const r = run(['doctor']);
    expect(r.stdout).toMatch(/ok {4}adapter {2}adapter\/index\.mjs/);
    expect(r.status).toBe(0);
  });
  it('refuses scout and capture while a window run holds the heavy lock', () => {
    const slot = path.join(scratch, 'locks', 'kalesh-heavy.lock');
    fs.mkdirSync(slot, { recursive: true });
    fs.writeFileSync(path.join(slot, 'owner.json'), JSON.stringify({ pid: process.pid, label: 'node harness/bin/window.mjs', at: new Date().toISOString(), slot: 0 }));
    try {
      for (const args of [['scout'], ['capture', '--plan', 'x.json', '--level', 'previs', '--shape', '1080x1920']]) {
        const r = run(args);
        expect(r.status, args[0]).toBe(1);
        expect(r.stderr).toMatch(/refused: a window run holds the heavy lock/);
      }
    } finally { fs.rmSync(slot, { recursive: true, force: true }); }
  });
});
