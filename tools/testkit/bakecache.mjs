#!/usr/bin/env node
// The folder of the shared test bake (sharedbake.mjs) and who may delete what in it (P2-1003).
//
// node_modules is one folder shared by symlink between the main checkout and the worktrees (blender, verify2, lane2
// links its packages too), so node_modules/.cache/kalesh-bake holds the bakes of several checkouts at once, one folder
// per cache key. Until P2-1003 a new key deleted every other key's folder: two npm test runs from checkouts with
// different keys deleted each other's bake mid-read (ENOENT under kalesh-bake/<key>/full/..., 2026-12-03).
//
// Now each process that reads a key leaves a lease (<key>/.meta/leases/<pid>.json, gone on exit, a dead pid's lease
// does not count) and touches <key>/.meta/used on every read; each checkout writes the key it uses last to
// .roots/<hash of its path>.json. A key folder is never deleted while it has a live lease, a slot lock younger than
// the stale time, or a read in the last GRACE_MS. Past that it goes when:
//   replaced  no checkout's last key is this one (the checkout moved on) and it has been idle REPLACED_IDLE_MS;
//   old       idle for MAX_IDLE_MS;
//   cap       the whole cache is over its cap: least recently used first, only keys idle for IDLE_MS.
// A key goes by rename to .trash-<key>-<pid>-<time> first; a lease that appeared meanwhile puts it back. The cap is
// KALESH_BAKE_CACHE_GB (default 4 GB, about five keys of 740 MB).
//
// Usage: node tools/testkit/bakecache.mjs [status|trim] [--json] [--help]
//   status (default)  every key with its size, last use, live leases, locks and the checkouts that use it, and the total
//   trim              apply the rules above now (no key of this command is kept: the in-use rules still hold)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CACHE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CACHE = path.join(CACHE_ROOT, 'node_modules', '.cache', 'kalesh-bake');
export const STALE_LOCK_MS = 30 * 60 * 1000;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
export const RULES = {
  graceMs: 30 * MIN,
  replacedIdleMs: 30 * MIN,
  idleMs: 2 * HOUR,
  maxIdleMs: 3 * 24 * HOUR,
  staleLockMs: STALE_LOCK_MS,
  capBytes: Math.round((Number(process.env.KALESH_BAKE_CACHE_GB) || 4) * 1024 ** 3),
};

const USAGE = 'Usage: node tools/testkit/bakecache.mjs [status|trim] [--json] [--help]   (the shared test bake cache in node_modules/.cache/kalesh-bake: status lists keys, sizes and leases; trim applies the in-use, idle and cap rules)';

const rootId = (root) => crypto.createHash('sha256').update(path.resolve(root)).digest('hex').slice(0, 16);
const mtime = (p) => {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
};

/** Is this pid a live process on this machine? (EPERM: alive, owned by someone else.) */
export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** Total bytes of the files under dir. */
export function dirBytes(dir) {
  let total = 0;
  let ents;
  try {
    ents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += dirBytes(p);
    else {
      try {
        total += fs.statSync(p).size;
      } catch { /* gone meanwhile */ }
    }
  }
  return total;
}

/**
 * Mark `key` as used by this process from checkout `root`: the lease (removed when the process exits), the last use
 * time and the checkout's last key. Cheap enough to call on every read.
 */
export function touchKey(cache, key, root, pid = process.pid) {
  const meta = path.join(cache, key, '.meta');
  const leases = path.join(meta, 'leases');
  fs.mkdirSync(leases, { recursive: true });
  const lease = path.join(leases, `${pid}.json`);
  fs.writeFileSync(lease, JSON.stringify({ pid, root: path.resolve(root), at: new Date().toISOString() }));
  fs.writeFileSync(path.join(meta, 'used'), new Date().toISOString());
  const roots = path.join(cache, '.roots');
  fs.mkdirSync(roots, { recursive: true });
  const rec = path.join(roots, `${rootId(root)}.json`);
  fs.writeFileSync(`${rec}.${pid}.tmp`, JSON.stringify({ root: path.resolve(root), key, at: new Date().toISOString() }));
  fs.renameSync(`${rec}.${pid}.tmp`, rec);
  return lease;
}

/** Remove this process's lease of `key` (on exit). */
export function releaseKey(cache, key, pid = process.pid) {
  try {
    fs.rmSync(path.join(cache, key, '.meta', 'leases', `${pid}.json`), { force: true });
  } catch { /* the folder is gone */ }
}

/** The live leases of a key folder; the files of dead pids are removed on the way. */
function liveLeases(dir, alive, prune) {
  const out = [];
  const leases = path.join(dir, '.meta', 'leases');
  let names = [];
  try {
    names = fs.readdirSync(leases);
  } catch {
    return out;
  }
  for (const n of names) {
    const m = /^(\d+)\.json$/.exec(n);
    if (!m) continue;
    const pid = Number(m[1]);
    if (alive(pid)) {
      let root = '';
      try {
        root = JSON.parse(fs.readFileSync(path.join(leases, n), 'utf8')).root ?? '';
      } catch { /* half written */ }
      out.push({ pid, root });
    } else if (prune) fs.rmSync(path.join(leases, n), { force: true });
  }
  return out;
}

/** The checkouts' last keys: { key: [root, ...] }. Records of checkouts that no longer exist are dropped. */
function rootRecords(cache, prune) {
  const dir = path.join(cache, '.roots');
  const byKey = {};
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return byKey;
  }
  for (const n of names) {
    if (!n.endsWith('.json')) continue;
    try {
      const r = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
      if (prune && r.root && !fs.existsSync(r.root)) {
        fs.rmSync(path.join(dir, n), { force: true });
        continue;
      }
      (byKey[r.key] ??= []).push(r.root);
    } catch { /* half written */ }
  }
  return byKey;
}

/**
 * Every key folder of the cache with its state: { key, bytes, lastUse, idleMs, leases, locks, roots, meta }.
 * `lastUse` is the .meta/used time, or for a folder of older code with no .meta the newest time of its slots.
 */
export function scan(cache, { now = Date.now(), alive = pidAlive, prune = false, staleLockMs = STALE_LOCK_MS } = {}) {
  const roots = rootRecords(cache, prune);
  const keys = [];
  let names = [];
  try {
    names = fs.readdirSync(cache, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort();
  } catch {
    return keys;
  }
  for (const key of names) {
    const dir = path.join(cache, key);
    const meta = fs.existsSync(path.join(dir, '.meta'));
    let lastUse = mtime(path.join(dir, '.meta', 'used'));
    const locks = [];
    let children = [];
    try {
      children = fs.readdirSync(dir);
    } catch { /* gone meanwhile */ }
    for (const c of children) {
      const t = mtime(path.join(dir, c));
      if (c.endsWith('.lock')) {
        if (now - t < staleLockMs) locks.push(c);
      } else if (!meta && c !== '.meta') lastUse = Math.max(lastUse, t, mtime(path.join(dir, c, 'done.json')));
    }
    if (!lastUse) lastUse = mtime(dir);
    keys.push({ key, bytes: dirBytes(dir), lastUse, idleMs: Math.max(0, now - lastUse), leases: liveLeases(dir, alive, prune), locks, roots: roots[key] ?? [], meta });
  }
  return keys;
}

/** Why a key is kept no matter what ('' when it may go): the caller's key, a live lease, a fresh lock, a recent read. */
function protectedWhy(k, keep, rules) {
  if (keep && k.key === keep) return 'own key';
  if (k.leases.length) return `leased by pid ${k.leases.map((l) => l.pid).join(',')}`;
  if (k.locks.length) return `slot lock ${k.locks.join(',')}`;
  if (k.idleMs < rules.graceMs) return `read ${Math.round(k.idleMs / MIN)} min ago`;
  return '';
}

/**
 * Decide which key folders go (pure: no file is touched). Returns { remove: [{key, bytes, why}], keep: [{key, bytes,
 * why}], totalBytes (before), afterBytes, capBytes, overCap (still over after the plan) }.
 */
export function planTrim(keys, { keep = '', rules = RULES } = {}) {
  const remove = [];
  const kept = [];
  const candidates = [];
  for (const k of keys) {
    const why = protectedWhy(k, keep, rules);
    if (why) kept.push({ key: k.key, bytes: k.bytes, why });
    else if (k.meta && !k.roots.length && k.idleMs >= rules.replacedIdleMs) remove.push({ key: k.key, bytes: k.bytes, why: `replaced, idle ${fmtAge(k.idleMs)}` });
    else if (k.idleMs >= rules.maxIdleMs) remove.push({ key: k.key, bytes: k.bytes, why: `old, idle ${fmtAge(k.idleMs)}` });
    else candidates.push(k);
  }
  const totalBytes = keys.reduce((s, k) => s + k.bytes, 0);
  let after = totalBytes - remove.reduce((s, r) => s + r.bytes, 0);
  // least recently used first
  for (const k of candidates.sort((a, b) => a.lastUse - b.lastUse)) {
    if (after > rules.capBytes && k.idleMs >= rules.idleMs) {
      remove.push({ key: k.key, bytes: k.bytes, why: `over cap, idle ${fmtAge(k.idleMs)}` });
      after -= k.bytes;
    } else kept.push({ key: k.key, bytes: k.bytes, why: k.idleMs < rules.idleMs ? `used ${fmtAge(k.idleMs)} ago` : 'under cap' });
  }
  return { remove, keep: kept, totalBytes, afterBytes: after, capBytes: rules.capBytes, overCap: after > rules.capBytes };
}

/**
 * Apply the plan: each key goes by rename to a .trash folder first, and comes back when a lease appeared in it
 * meanwhile (a process that started to read it). Leftover .trash folders of killed runs go too. One trim at a time
 * (.trim.lock; a busy lock skips the trim, the next read trims). Returns the plan with `removed` (keys really gone).
 */
export function trimCache(cache, { keep = '', rules = RULES, now = Date.now(), alive = pidAlive } = {}) {
  const lock = path.join(cache, '.trim.lock');
  try {
    fs.mkdirSync(cache, { recursive: true });
    fs.mkdirSync(lock);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    if (now - mtime(lock) < 10 * MIN) return { skipped: 'another trim runs', remove: [], removed: [], keep: [], totalBytes: 0, afterBytes: 0, capBytes: rules.capBytes, overCap: false };
    fs.rmSync(lock, { recursive: true, force: true });
    return trimCache(cache, { keep, rules, now, alive });
  }
  try {
    for (const n of fs.readdirSync(cache)) {
      const m = /^\.trash-.*-(\d+)-\d+$/.exec(n);
      if (m && !alive(Number(m[1]))) fs.rmSync(path.join(cache, n), { recursive: true, force: true });
    }
    const plan = planTrim(scan(cache, { now, alive, prune: true, staleLockMs: rules.staleLockMs }), { keep, rules });
    const removed = [];
    for (const r of plan.remove) {
      const dir = path.join(cache, r.key);
      const trash = path.join(cache, `.trash-${r.key}-${process.pid}-${now}`);
      try {
        fs.renameSync(dir, trash);
      } catch {
        continue; // gone meanwhile
      }
      if (liveLeases(trash, alive, false).length && !fs.existsSync(dir)) {
        fs.renameSync(trash, dir);
        continue;
      }
      fs.rmSync(trash, { recursive: true, force: true });
      removed.push(r);
    }
    return { ...plan, removed };
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

export const fmtGB = (b) => `${(b / 1024 ** 3).toFixed(2)} GB`;
export function fmtAge(ms) {
  if (ms < HOUR) return `${Math.round(ms / MIN)} min`;
  if (ms < 48 * HOUR) return `${(ms / HOUR).toFixed(1)} h`;
  return `${Math.round(ms / (24 * HOUR))} d`;
}

/** One line for a test log: the key, the cache total against its cap, and what a trim removed. */
export function cacheLine(key, root, result) {
  const gone = result.removed?.length ? `; removed ${result.removed.map((r) => `${r.key} (${r.why})`).join(', ')}` : '';
  const over = result.overCap ? ' OVER CAP (every other key is in use)' : '';
  return `sharedbake: key ${key} from ${root}; cache ${fmtGB(result.afterBytes)} of cap ${fmtGB(result.capBytes)}${over}${gone}`;
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  const json = argv.includes('--json');
  const rest = argv.filter((a) => a !== '--json');
  const bad = rest.filter((a) => a.startsWith('-'));
  const cmd = rest.filter((a) => !a.startsWith('-'));
  if (bad.length || cmd.length > 1 || (cmd[0] && !['status', 'trim'].includes(cmd[0]))) {
    console.error(`bakecache: unknown ${bad[0] ?? cmd[1] ?? cmd[0]}`);
    console.error(USAGE);
    return 2;
  }
  if (cmd[0] === 'trim') {
    const r = trimCache(CACHE);
    if (json) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(r.skipped ? `bakecache: trim skipped (${r.skipped})` : `bakecache: removed ${r.removed.length ? r.removed.map((x) => `${x.key} ${fmtGB(x.bytes)} (${x.why})`).join(', ') : 'nothing'}`);
      if (!r.skipped) console.log(`bakecache: ${fmtGB(r.afterBytes)} of cap ${fmtGB(r.capBytes)}${r.overCap ? ' OVER CAP (the rest is in use)' : ''}`);
    }
    return 0;
  }
  const keys = scan(CACHE);
  const plan = planTrim(keys);
  if (json) {
    console.log(JSON.stringify({ cache: CACHE, keys, plan }, null, 2));
    return 0;
  }
  console.log(`bakecache: ${CACHE}`);
  for (const k of keys) {
    const leases = k.leases.length ? ` leases ${k.leases.map((l) => `${l.pid}@${path.basename(l.root)}`).join(',')}` : '';
    const locks = k.locks.length ? ` locks ${k.locks.join(',')}` : '';
    const roots = k.roots.length ? ` last key of ${k.roots.map((r) => path.relative(CACHE_ROOT, r) || '.').join(',')}` : '';
    const goes = plan.remove.find((r) => r.key === k.key);
    console.log(`  ${k.key}  ${fmtGB(k.bytes)}  idle ${fmtAge(k.idleMs)}${k.meta ? '' : ' (no .meta: older code)'}${leases}${locks}${roots}${goes ? `  -> a trim removes it (${goes.why})` : ''}`);
  }
  console.log(`bakecache: ${keys.length} keys, ${fmtGB(plan.totalBytes)} of cap ${fmtGB(plan.capBytes)}${plan.totalBytes > plan.capBytes ? ' OVER CAP' : ''}`);
  return 0;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
