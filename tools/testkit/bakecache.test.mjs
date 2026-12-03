// The shared test bake cache (P2-1003): a key folder in use is never deleted; old idle keys are still trimmed; the
// cache stays under its cap.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { planTrim, releaseKey, RULES, scan, touchKey, trimCache } from './bakecache.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 4, 12);
const RULES_KB = { ...RULES, capBytes: 3100 };

/** A cache folder with key folders of `bytes` each, last read `idleMs` before NOW. */
function cache() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-'));
  const put = (key, { bytes = 1000, idleMs = 0, meta = true, root = '' } = {}) => {
    const k = path.join(dir, key);
    fs.mkdirSync(path.join(k, 'full'), { recursive: true });
    fs.writeFileSync(path.join(k, 'full', 'tiles.bin'), Buffer.alloc(bytes));
    fs.writeFileSync(path.join(k, 'full', 'done.json'), '{}');
    const t = new Date(NOW - idleMs);
    if (meta) {
      fs.mkdirSync(path.join(k, '.meta', 'leases'), { recursive: true });
      fs.writeFileSync(path.join(k, '.meta', 'used'), '');
      fs.utimesSync(path.join(k, '.meta', 'used'), t, t);
    }
    for (const p of [path.join(k, 'full', 'done.json'), path.join(k, 'full'), k]) fs.utimesSync(p, t, t);
    if (root) {
      fs.mkdirSync(path.join(dir, '.roots'), { recursive: true });
      fs.writeFileSync(path.join(dir, '.roots', `${key}.json`), JSON.stringify({ root, key }));
    }
    return k;
  };
  const lease = (key, pid) => fs.writeFileSync(path.join(dir, key, '.meta', 'leases', `${pid}.json`), JSON.stringify({ pid, root: '/x' }));
  return { dir, put, lease };
}

describe('bake cache trim (P2-1003)', () => {
  it('a key in use is never deleted: own key, a live lease, a fresh slot lock, a recent read, even old, replaced and far over the cap', () => {
    const c = cache();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-root-'));
    c.put('own', { idleMs: 9 * 24 * H });
    c.put('leased', { idleMs: 9 * 24 * H });
    c.lease('leased', 4242);
    c.put('locked', { idleMs: 9 * 24 * H });
    fs.mkdirSync(path.join(c.dir, 'locked', 'full.lock'));
    fs.utimesSync(path.join(c.dir, 'locked', 'full.lock'), new Date(NOW - 60000), new Date(NOW - 60000));
    c.put('recent', { idleMs: 5 * 60 * 1000 });
    c.put('other_checkout', { idleMs: 1 * H, root });
    const alive = (pid) => pid === 4242;
    const r = trimCache(c.dir, { keep: 'own', rules: { ...RULES_KB, capBytes: 100 }, now: NOW, alive });
    expect(r.removed).toEqual([]);
    expect(fs.readdirSync(c.dir).filter((n) => !n.startsWith('.')).sort()).toEqual(['leased', 'locked', 'other_checkout', 'own', 'recent']);
    expect(Object.fromEntries(r.keep.map((k) => [k.key, k.why]))).toEqual({
      own: 'own key', leased: 'leased by pid 4242', locked: 'slot lock full.lock', recent: 'read 5 min ago', other_checkout: 'used 1.0 h ago',
    });
    expect(r.overCap).toBe(true);
    fs.rmSync(c.dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('old idle keys are still trimmed: replaced after 30 min, any key after 3 days, a dead pid\'s lease and a stale lock do not count', () => {
    const c = cache();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-root-'));
    c.put('own');
    c.put('replaced', { idleMs: 40 * 60 * 1000 });
    c.put('replaced_young', { idleMs: 20 * 60 * 1000 });
    c.put('current_elsewhere', { idleMs: 40 * 60 * 1000, root });
    c.put('ancient', { idleMs: 4 * 24 * H, root });
    c.put('dead_lease', { idleMs: 40 * 60 * 1000 });
    c.lease('dead_lease', 999999);
    c.put('stale_lock', { idleMs: 4 * 24 * H, root });
    fs.mkdirSync(path.join(c.dir, 'stale_lock', 'full.lock'));
    fs.utimesSync(path.join(c.dir, 'stale_lock', 'full.lock'), new Date(NOW - 2 * H), new Date(NOW - 2 * H));
    c.put('legacy', { idleMs: 40 * 60 * 1000, meta: false });
    const r = trimCache(c.dir, { keep: 'own', rules: { ...RULES_KB, capBytes: 1e9 }, now: NOW, alive: () => false });
    expect(Object.fromEntries(r.removed.map((x) => [x.key, x.why.split(',')[0]]))).toEqual({ replaced: 'replaced', dead_lease: 'replaced', ancient: 'old', stale_lock: 'old' });
    // a folder of older code (no .meta) is never taken for replaced: only old or over the cap
    expect(fs.readdirSync(c.dir).filter((n) => !n.startsWith('.')).sort()).toEqual(['current_elsewhere', 'legacy', 'own', 'replaced_young']);
    expect(fs.readdirSync(c.dir).filter((n) => n.startsWith('.trash'))).toEqual([]);
    fs.rmSync(c.dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('over the cap the least recently used idle keys go first until the cache is under the cap; keys read within 2 h stay', () => {
    const c = cache();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-root-'));
    c.put('own', { root });
    c.put('a', { idleMs: 10 * H, root });
    c.put('b', { idleMs: 5 * H, root });
    c.put('c', { idleMs: 3 * H, root });
    c.put('d', { idleMs: 1 * H, root });
    const keys = scan(c.dir, { now: NOW, alive: () => false });
    const total = keys.reduce((s, k) => s + k.bytes, 0);
    expect(total).toBeGreaterThan(5000);
    const plan = planTrim(keys, { keep: 'own', rules: RULES_KB });
    expect(plan.remove.map((x) => x.key)).toEqual(['a', 'b']);
    expect(plan.afterBytes).toBeLessThanOrEqual(RULES_KB.capBytes + 200);
    expect(plan.overCap).toBe(plan.afterBytes > RULES_KB.capBytes);
    // a tighter cap cannot take d (read 1 h ago) or own: still over, and said so
    const tight = planTrim(keys, { keep: 'own', rules: { ...RULES_KB, capBytes: 500 } });
    expect(tight.remove.map((x) => x.key)).toEqual(['a', 'b', 'c']);
    expect(tight.overCap).toBe(true);
    fs.rmSync(c.dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('touchKey leaves a lease and the checkout\'s last key; a checkout that moves on makes its old key replaced', () => {
    const c = cache();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-root-'));
    touchKey(c.dir, 'k1', root, 7001);
    let k = scan(c.dir, { alive: (p) => p === 7001 });
    expect(k.map((x) => [x.key, x.leases.map((l) => l.pid), x.roots])).toEqual([['k1', [7001], [path.resolve(root)]]]);
    releaseKey(c.dir, 'k1', 7001);
    touchKey(c.dir, 'k2', root, 7001);
    k = scan(c.dir, { alive: (p) => p === 7001 });
    expect(k.map((x) => [x.key, x.leases.length, x.roots.length])).toEqual([['k1', 0, 0], ['k2', 1, 1]]);
    fs.rmSync(c.dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('a real second process holding a key keeps it through a trim with zero grace and a tiny cap; once it exits the key goes', async () => {
    const c = cache();
    const rootB = fs.mkdtempSync(path.join(os.tmpdir(), 'bakecache-root-'));
    c.put('mine');
    c.put('theirs', { idleMs: 5 * 24 * H });
    // the other checkout's test process: reads its key (lease), then waits until told to stop
    const child = spawn(process.execPath, ['--input-type=module', '-e', `
      import { touchKey, releaseKey } from ${JSON.stringify(path.join(HERE, 'bakecache.mjs'))};
      touchKey(${JSON.stringify(c.dir)}, 'theirs', ${JSON.stringify(rootB)});
      process.once('exit', () => releaseKey(${JSON.stringify(c.dir)}, 'theirs'));
      console.log('leased');
      process.stdin.once('data', () => process.exit(0));
    `], { stdio: ['pipe', 'pipe', 'inherit'] });
    await new Promise((res) => child.stdout.once('data', res));
    const zero = { ...RULES, graceMs: 0, replacedIdleMs: 0, idleMs: 0, maxIdleMs: 0, capBytes: 1 };
    const during = trimCache(c.dir, { keep: 'mine', rules: zero });
    expect(during.removed).toEqual([]);
    expect(during.keep.find((x) => x.key === 'theirs').why).toBe(`leased by pid ${child.pid}`);
    expect(fs.existsSync(path.join(c.dir, 'theirs', 'full', 'done.json'))).toBe(true);
    child.stdin.write('x');
    await new Promise((res) => child.once('exit', res));
    const after = trimCache(c.dir, { keep: 'mine', rules: zero });
    expect(after.removed.map((x) => x.key)).toEqual(['theirs']);
    expect(fs.existsSync(path.join(c.dir, 'mine', 'full', 'done.json'))).toBe(true);
    fs.rmSync(c.dir, { recursive: true, force: true });
    fs.rmSync(rootB, { recursive: true, force: true });
  });

  it('the command prints its usage on --help and on a wrong flag (exit 2)', () => {
    const cli = path.join(HERE, 'bakecache.mjs');
    const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
    expect(help.status).toBe(0);
    expect(help.stdout).toMatch(/^Usage: node tools\/testkit\/bakecache\.mjs/);
    const bad = spawnSync(process.execPath, [cli, '--frobnicate'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/unknown --frobnicate[\s\S]*Usage:/);
  });
});
