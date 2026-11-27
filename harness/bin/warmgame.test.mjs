// P2-483: the warm game's logic (warmgame.mjs). Pure parts and the state file on a scratch root; the CLI's usage and
// its refusal of a wrong flag. No game runs here: the two-call timing is shoot.mjs --warm (harness/state/knowledge).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  warmKey, gameFingerprint, reuseVerdict, idleExpired, idleMs, readState, writeState, clearState, warmPaths, stopWarm,
  IDLE_MIN_DEFAULT, USAGE, pixelDiff,
} from './warmgame.mjs';

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));
const spec = { binary: '/g/godot', project: 'game', extra: ['--quality=medium'], engineExtra: [], size: [1280, 720], show: '', exported: '' };
const live = (pids) => (pid) => pids.includes(pid);

let root;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'warmgame-')); });
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('warmKey', () => {
  it('is the same for the same launch and differs on args, size, engine args, binary and window env', () => {
    expect(warmKey(spec)).toBe(warmKey({ ...spec }));
    expect(warmKey({ ...spec, extra: ['--quality=high'] })).not.toBe(warmKey(spec));
    expect(warmKey({ ...spec, size: [1920, 1080] })).not.toBe(warmKey(spec));
    expect(warmKey({ ...spec, engineExtra: ['--rendering-driver', 'vulkan'] })).not.toBe(warmKey(spec));
    expect(warmKey({ ...spec, binary: '/other' })).not.toBe(warmKey(spec));
    expect(warmKey({ ...spec, show: '1' })).not.toBe(warmKey(spec));
  });
  it('fills defaults, so a spec with no size is the 1280x720 launch', () => {
    const { size, ...noSize } = spec;
    expect(warmKey(noSize)).toBe(warmKey(spec));
  });
});

describe('gameFingerprint', () => {
  it('changes when a game file changes, not when a skipped folder (import cache, library store, tests) changes', () => {
    const g = path.join(root, 'game');
    for (const d of ['core', '.godot', 'world/baked/lib', 'tests']) fs.mkdirSync(path.join(g, d), { recursive: true });
    fs.writeFileSync(path.join(g, 'core', 'a.gd'), 'x');
    const a = gameFingerprint(g);
    expect(a.files).toBe(1);
    fs.writeFileSync(path.join(g, '.godot', 'cache'), 'y');
    fs.writeFileSync(path.join(g, 'world/baked/lib', 'entry.bin'), 'z');
    fs.writeFileSync(path.join(g, 'tests', 'test_a.gd'), 't');
    expect(gameFingerprint(g).hash).toBe(a.hash);
    fs.writeFileSync(path.join(g, 'core', 'a.gd'), 'xx');
    expect(gameFingerprint(g).hash).not.toBe(a.hash);
    fs.writeFileSync(path.join(g, 'core', 'b.gd'), 'new');
    expect(gameFingerprint(g).files).toBe(2);
  });
  it('a missing folder is an empty fingerprint, not a throw', () => {
    expect(gameFingerprint(path.join(root, 'nope')).files).toBe(0);
  });
});

describe('reuseVerdict (the refusal)', () => {
  const key = warmKey(spec);
  const st = { keeperPid: 10, godotPid: 11, port: 5000, key, fingerprint: 'f1', ready: true, busy: null };
  const want = { key, fingerprint: 'f1', pid: 99 };
  it('uses a ready game with the same key and files', () => {
    expect(reuseVerdict(st, want, { isAlive: live([10, 11]) })).toEqual({ action: 'use' });
  });
  it('starts one when there is none or its keeper is gone', () => {
    expect(reuseVerdict(null, want).action).toBe('start');
    expect(reuseVerdict(st, want, { isAlive: live([11]) })).toMatchObject({ action: 'start', reason: expect.stringMatching(/keeper/) });
  });
  it('restarts a game started with other args, and one whose game files changed', () => {
    expect(reuseVerdict({ ...st, key: 'other' }, want, { isAlive: live([10, 11]) })).toMatchObject({ action: 'restart', reason: expect.stringMatching(/other args/) });
    expect(reuseVerdict({ ...st, fingerprint: 'f0' }, want, { isAlive: live([10, 11]) })).toMatchObject({ action: 'restart', reason: expect.stringMatching(/game\/ changed/) });
  });
  it('restarts when the game died under a live keeper, or failed to start', () => {
    expect(reuseVerdict(st, want, { isAlive: live([10]) })).toMatchObject({ action: 'restart', reason: expect.stringMatching(/game \(pid 11\) is gone/) });
    expect(reuseVerdict({ ...st, ready: false, error: 'boom' }, want, { isAlive: live([10]) })).toMatchObject({ action: 'restart', reason: expect.stringMatching(/boom/) });
  });
  it('refuses a game busy with another live call (that call runs cold), but not one busy with a dead pid or itself', () => {
    expect(reuseVerdict({ ...st, busy: 50 }, want, { isAlive: live([10, 11, 50]) })).toMatchObject({ action: 'cold', reason: expect.stringMatching(/busy with pid 50/) });
    expect(reuseVerdict({ ...st, busy: 50 }, want, { isAlive: live([10, 11]) }).action).toBe('use');
    expect(reuseVerdict({ ...st, busy: 99 }, want, { isAlive: live([10, 11, 99]) }).action).toBe('use');
  });
  it('waits for a game with this key that is still booting', () => {
    expect(reuseVerdict({ ...st, ready: false, godotPid: null }, want, { isAlive: live([10]) }).action).toBe('wait');
  });
});

describe('idleExpired', () => {
  const now = Date.parse('2026-11-27T02:00:00Z');
  const st = { ready: true, busy: null, lastUsed: '2026-11-27T01:49:00Z' };
  it('quits a game unused past the idle time', () => {
    expect(idleExpired(st, now, 10 * 60000, { isAlive: () => false })).toBe(true);
    expect(idleExpired(st, now, 12 * 60000, { isAlive: () => false })).toBe(false);
  });
  it('never quits a game in use by a live call or one still booting', () => {
    expect(idleExpired({ ...st, busy: 7 }, now, 60000, { isAlive: (p) => p === 7 })).toBe(false);
    expect(idleExpired({ ...st, busy: 7 }, now, 60000, { isAlive: () => false })).toBe(true);
    expect(idleExpired({ ...st, ready: false }, now, 60000)).toBe(false);
    expect(idleExpired(null, now, 60000)).toBe(false);
  });
  it('reads the idle minutes from KALESH_WARM_IDLE_MIN, default 10', () => {
    expect(idleMs({})).toBe(IDLE_MIN_DEFAULT * 60000);
    expect(idleMs({ KALESH_WARM_IDLE_MIN: '2' })).toBe(120000);
    expect(idleMs({ KALESH_WARM_IDLE_MIN: '-1' })).toBe(IDLE_MIN_DEFAULT * 60000);
  });
});

describe('state file (scratch root)', () => {
  it('writes, reads and clears under harness/reports/warm of the root it is given', () => {
    expect(readState(root)).toBe(null);
    writeState({ keeperPid: 1, key: 'k' }, root);
    expect(fs.existsSync(path.join(root, 'harness', 'reports', 'warm', 'game.json'))).toBe(true);
    expect(warmPaths(root).log).toBe(path.join(root, 'harness', 'reports', 'warm', 'game.log'));
    expect(readState(root)).toEqual({ keeperPid: 1, key: 'k' });
    expect(clearState(root, 2)).toBe(false); // another keeper's state stays
    expect(readState(root)).not.toBe(null);
    expect(clearState(root, 1)).toBe(true);
    expect(readState(root)).toBe(null);
  });
  it('a broken state file reads as none', () => {
    fs.mkdirSync(warmPaths(root).dir, { recursive: true });
    fs.writeFileSync(warmPaths(root).state, '{nope');
    expect(readState(root)).toBe(null);
  });
  it('stop with no game says so; stop of a dead keeper clears its state', async () => {
    expect(await stopWarm(root)).toEqual({ stopped: false, reason: 'no warm game' });
    writeState({ keeperPid: 999999, godotPid: 999998 }, root);
    expect((await stopWarm(root, { timeoutMs: 200 })).stopped).toBe(true);
    expect(readState(root)).toBe(null);
  });
});

describe('pixelDiff', () => {
  it('counts pixels over the tolerance and the mean difference; other sizes are null', () => {
    const a = new Uint8Array([0, 0, 0, 255, 100, 100, 100, 255]);
    const b = new Uint8Array([5, 5, 5, 255, 130, 100, 100, 255]);
    const d = pixelDiff(a, b);
    expect(d.offShare).toBe(0.5);
    expect(d.meanDiff).toBeCloseTo((5 + 10) / 2);
    expect(pixelDiff(a, a).offShare).toBe(0);
    expect(pixelDiff(a, new Uint8Array(4))).toBe(null);
  });
});

describe('CLI', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(SELF_DIR, 'warmgame.mjs'), ...a], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });
  it('--help prints the usage and exits 0', () => {
    const r = run('--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(USAGE.split('\n')[0]);
  });
  it('a wrong flag or no command prints the usage and exits 2', () => {
    for (const a of [['--bogus'], [], ['status', '--x'], ['serve'], ['diff', 'a.png']]) {
      const r = run(...a);
      expect(r.status).toBe(2);
      expect(r.stdout).toContain('usage: node harness/bin/warmgame.mjs');
    }
  });
  it('status on a scratch root with no game', () => {
    const r = run('status');
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('warm game: none');
  });
});
