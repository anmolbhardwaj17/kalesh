#!/usr/bin/env node
// One heavy check at a time across every worktree of this repo (owner 2026-11-15: the machine lagged with several
// builders running test suites and game checks together). The lock lives in the git common dir, so all worktrees
// share it. Re-entrant through KALESH_HEAVY_LOCK=1 (a verify run that calls npm test does not wait on itself).
// Library: await acquire('label') at the start of a heavy command. CLI: node harness/bin/heavylock.mjs -- <cmd ...>
// Slots (P2-513, owner 2026-11-27 "so we can't do anything about it"): the lock has SLOTS slots (kit.config.json
// heavySlots, default 2; KALESH_HEAVY_SLOTS overrides). Shots, scenarios and tests take one slot, so two heavy checks
// share the machine; a run that measures cost calls exclusive() and holds every slot while it measures.
// No deadlock (P2-529): plain acquire() never waits while it holds a slot, and exclusive() first gives up the slot its
// process (or the heavylock parent that started it, KALESH_HEAVY_HOLDER) holds, then takes slot 0, 1, ... in index
// order. Every holder that waits while holding takes slots in the same order, so no two runs wait on each other.
// KALESH_HEAVY_LOCK_DIR puts the slots in another directory (the unit tests use a scratch one).
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STALE_MS = 90 * 60 * 1000;
const POLL_MS = Number(process.env.KALESH_HEAVY_POLL_MS) > 0 ? Number(process.env.KALESH_HEAVY_POLL_MS) : 0; // tests only
const wait = (ms) => new Promise((r) => setTimeout(r, POLL_MS || ms));
function slotCount() {
  const env = Number(process.env.KALESH_HEAVY_SLOTS);
  if (env >= 1) return Math.floor(env);
  try { const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'kit.config.json'), 'utf8')); if (Number(c.heavySlots) >= 1) return Math.floor(c.heavySlots); } catch {}
  return 2;
}
export const SLOTS = slotCount();

function lockDir(slot = 0) {
  const name = slot ? `kalesh-heavy.lock.${slot}` : 'kalesh-heavy.lock';
  if (process.env.KALESH_HEAVY_LOCK_DIR) return path.join(path.resolve(process.env.KALESH_HEAVY_LOCK_DIR), name);
  let common;
  try { common = execSync('git rev-parse --git-common-dir', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { common = path.join(ROOT, '.git'); }
  return path.join(path.resolve(ROOT, common), name);
}
/** Takes slot `slot` if it is free or stale; true when this process now holds it. */
function tryTake(slot, label) {
  const dir = lockDir(slot);
  for (;;) {
    try {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'owner.json'), JSON.stringify({ pid: process.pid, label, cwd: process.cwd(), at: new Date().toISOString(), slot }));
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const o = readOwner(dir);
      // P2-529: a slot whose owner file is not written yet is being taken right now (mkdir, then write), not stale
      if (!o && young(dir)) return false;
      const old = o && Date.now() - Date.parse(o.at) > STALE_MS;
      if (!o || !alive(o.pid) || old) { fs.rmSync(dir, { recursive: true, force: true }); continue; }
      return o.pid === process.pid;
    }
  }
}
function young(dir) { try { return Date.now() - fs.statSync(dir).mtimeMs < 10000; } catch { return false; } }
function releaseSlot(slot) { const dir = lockDir(slot); const o = readOwner(dir); if (o && o.pid === process.pid) fs.rmSync(dir, { recursive: true, force: true }); }
const held = new Set();

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

function readOwner(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')); } catch { return null; }
}

export async function acquire(label = 'heavy check') {
  if (process.env.KALESH_HEAVY_LOCK === '1') return () => {};
  // Process registry (P2-142): every heavy check is listed with its purpose; its Godot and Chromium runs show as its children.
  const reg = await import('./procs.mjs').then((m) => m.registerSelf).catch(() => null);
  reg?.({ purpose: `${label} (waiting for the heavy lock)`, kind: 'heavy' });
  let told = false;
  for (;;) {
    let got = -1;
    for (let k = 0; k < SLOTS && got < 0; k++) if (tryTake(k, label)) got = k;
    if (got >= 0) { held.add(got); break; }
    if (!told) {
      const owners = Array.from({ length: SLOTS }, (_, k) => readOwner(lockDir(k))).filter(Boolean).map((o) => `"${o.label}" (pid ${o.pid})`);
      console.log(`heavylock: waiting for a free slot of ${SLOTS}: ${owners.join(', ')}`); told = true;
    }
    await wait(5000);
  }
  process.env.KALESH_HEAVY_LOCK = '1';
  process.env.KALESH_HEAVY_HOLDER = String(process.pid); // a child that calls exclusive() gives this slot up while it waits
  reg?.({ purpose: label, kind: 'heavy' });
  const release = () => { for (const k of held) releaseSlot(k); held.clear(); };
  process.on('exit', release);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(130); });
  return release;
}

/** P2-513: hold every slot (a run that measures cost); returns a release that gives back exactly what was held before.
 *  P2-529: the slots this process holds (or its heavylock parent holds, when the run was started under the CLI) are
 *  given up first, then slot 0, 1, ... are taken in index order, so two cost runs never each hold one slot and wait for
 *  the other's (the 63 min deadlock of P2-511). The release hands the earlier slots back to their earlier owners. */
export async function exclusive(label = 'cost measure') {
  if (process.env.KALESH_HEAVY_SLOTS_HELD === 'all') return () => {};
  const parent = process.env.KALESH_HEAVY_LOCK === '1' ? Number(process.env.KALESH_HEAVY_HOLDER) || 0 : 0;
  const before = new Map(); // slot -> its owner record before this call (ours or our heavylock parent's)
  for (let k = 0; k < SLOTS; k++) {
    const o = readOwner(lockDir(k));
    if (o && (o.pid === process.pid || (parent && o.pid === parent && o.pid !== process.pid))) before.set(k, o);
  }
  for (const k of before.keys()) { fs.rmSync(lockDir(k), { recursive: true, force: true }); held.delete(k); }
  let told = false;
  for (let k = 0; k < SLOTS; k++) {
    while (!tryTake(k, `${label} (exclusive)`)) {
      if (!told) { console.log(`heavylock: ${label} waits for every slot to measure alone`); told = true; }
      await wait(3000);
    }
    held.add(k);
  }
  process.env.KALESH_HEAVY_SLOTS_HELD = 'all';
  console.log(`heavylock: ${label} holds every slot (${SLOTS}) and measures alone`);
  let done = false;
  const release = () => {
    if (done) return; done = true;
    for (let k = 0; k < SLOTS; k++) {
      const o = before.get(k);
      if (o) { // still ours: hand it back to its earlier owner without letting go of the directory
        try { fs.writeFileSync(path.join(lockDir(k), 'owner.json'), JSON.stringify(o)); } catch { /* removed meanwhile */ }
        if (o.pid !== process.pid) held.delete(k);
      } else { releaseSlot(k); held.delete(k); }
    }
    delete process.env.KALESH_HEAVY_SLOTS_HELD;
  };
  process.on('exit', release);
  return release;
}

/** P2X-009: the owner record of every held slot ([{slot, pid, label, at, cwd}]), for a caller that must not start
 *  while a certain run holds the lock (the film capture refuses during a window run). */
export function slotOwners() {
  return Array.from({ length: SLOTS }, (_, k) => readOwner(lockDir(k))).map((o, slot) => (o ? { ...o, slot } : null)).filter(Boolean);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--');
  const cmd = i >= 0 ? process.argv.slice(i + 1) : [];
  if (!cmd.length) { console.log(`usage: node harness/bin/heavylock.mjs -- <command ...>\nslots: ${SLOTS}\n${Array.from({ length: SLOTS }, (_, k) => `slot ${k}: ${lockDir(k)} owner: ${JSON.stringify(readOwner(lockDir(k)))}`).join('\n')}`); process.exit(0); }
  await acquire(cmd.join(' ').slice(0, 80));
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: process.env, shell: false });
  child.on('exit', (code, sig) => process.exit(code ?? (sig ? 1 : 0)));
}
