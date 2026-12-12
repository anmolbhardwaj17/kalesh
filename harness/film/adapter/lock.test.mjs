// P2X-009: the film adapter's heavy lock (lock.mjs): one hold per shot, the process mark cleared between holds, the
// refusal during a window run, and the lock log check. The real heavylock runs on a scratch lock folder
// (KALESH_HEAVY_LOCK_DIR), never the repo's.
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { shotLock, checkLockLog, readLockLog, windowHolder } from './lock.mjs';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-filmlock-'));
afterAll(() => fs.rmSync(scratch, { recursive: true, force: true }));

const fakeAcquire = () => {
  const calls = [];
  const fn = async (label) => { calls.push(['acquire', label]); return () => calls.push(['release', label]); };
  fn.calls = calls;
  return fn;
};

describe('one hold per shot', () => {
  it('writes an acquire and a release per shot to the log, and clears the holder mark so the next shot takes the lock again', async () => {
    const env = {};
    const acq = async () => { env.KALESH_HEAVY_LOCK = '1'; env.KALESH_HEAVY_HOLDER = '1'; return () => {}; };
    const logFile = path.join(scratch, 'a', 'lock.log');
    const hold = shotLock({ logFile, acquireFn: acq, owners: () => [], env });
    for (const id of ['s1', 's2']) {
      const release = await hold(id);
      expect(env.KALESH_HEAVY_LOCK).toBe('1');
      release();
      release(); // twice is once
      expect(env.KALESH_HEAVY_LOCK).toBeUndefined();
    }
    const ev = readLockLog(logFile);
    expect(ev.map((e) => `${e.shot} ${e.event}`)).toEqual(['s1 acquire', 's1 release', 's2 acquire', 's2 release']);
    expect(checkLockLog(ev, ['s1', 's2'])).toMatchObject({ ok: true, errors: [] });
    expect(hold.events).toHaveLength(4);
  });
  it('keeps the mark of a parent holder and logs the hold as inherited', async () => {
    const env = { KALESH_HEAVY_LOCK: '1' };
    const hold = shotLock({ acquireFn: fakeAcquire(), owners: () => [], env });
    (await hold('s'))();
    expect(env.KALESH_HEAVY_LOCK).toBe('1');
    expect(hold.events.every((e) => e.inherited)).toBe(true);
  });
  it('takes and gives back a real slot of the heavy lock each shot (scratch lock folder)', async () => {
    const prev = { ...process.env };
    process.env.KALESH_HEAVY_LOCK_DIR = path.join(scratch, 'slots');
    process.env.KALESH_PROCS_DIR = path.join(scratch, 'procs'); // the process registry too: never the real one
    delete process.env.KALESH_HEAVY_LOCK;
    fs.mkdirSync(process.env.KALESH_HEAVY_LOCK_DIR, { recursive: true });
    try {
      const { slotOwners } = await import('../../bin/heavylock.mjs');
      const hold = shotLock({ owners: slotOwners });
      for (const id of ['a', 'b']) {
        const release = await hold(id);
        expect(slotOwners().filter((o) => o.pid === process.pid)).toHaveLength(1); // one slot, never two
        release();
        expect(slotOwners().filter((o) => o.pid === process.pid)).toHaveLength(0);
      }
      expect(checkLockLog(hold.events, ['a', 'b']).ok).toBe(true);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in prev)) delete process.env[k];
      Object.assign(process.env, prev);
    }
  });
});

describe('no capture during a window run', () => {
  it('finds a window run among the slot owners, not other checks and not itself', () => {
    expect(windowHolder([{ pid: 1, label: 'node harness/bin/window.mjs' }])).toMatchObject({ pid: 1 });
    expect(windowHolder([{ pid: 2, label: 'perf set (exclusive)' }])).toMatchObject({ pid: 2 });
    expect(windowHolder([{ pid: 3, label: 'verify only melee_three_thugs' }, null])).toBeNull();
    expect(windowHolder([{ pid: process.pid, label: 'window' }])).toBeNull();
  });
  it('refuses before it waits, and after it got a slot when a window run started meanwhile (giving the slot back)', async () => {
    const acq = fakeAcquire();
    const hold = shotLock({ acquireFn: acq, owners: () => [{ pid: 9, label: 'window run' }], env: {} });
    await expect(hold('s')).rejects.toThrow(/a window run holds the heavy lock \("window run", pid 9\)/);
    expect(acq.calls).toEqual([]);
    let n = 0;
    const acq2 = fakeAcquire();
    const later = shotLock({ acquireFn: acq2, owners: () => (n++ ? [{ pid: 9, label: 'window' }] : []), env: {} });
    await expect(later('s')).rejects.toThrow(/window run/);
    expect(acq2.calls.map((c) => c[0])).toEqual(['acquire', 'release']);
    expect(later.events).toEqual([]);
  });
});

describe('the lock log check', () => {
  const e = (shot, event) => ({ shot, event });
  it('fails two acquires of one shot, an overlap, a shot never released and a shot with no hold', () => {
    expect(checkLockLog([e('a', 'acquire'), e('a', 'release'), e('a', 'acquire'), e('a', 'release')]).errors).toEqual(['a: 2 acquire and 2 release, want one pair']);
    expect(checkLockLog([e('a', 'acquire'), e('b', 'acquire'), e('b', 'release'), e('a', 'release')]).errors[0]).toMatch(/b: acquired while a still held/);
    expect(checkLockLog([e('a', 'acquire')]).errors).toContain('a: never released');
    expect(checkLockLog([], ['a']).errors).toEqual(['a: no lock hold']);
    expect(readLockLog(path.join(scratch, 'none.log'))).toEqual([]);
  });
});
