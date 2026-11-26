#!/usr/bin/env node
// One heavy check at a time across every worktree of this repo (owner 2026-11-15: the machine lagged with several
// builders running test suites and game checks together). The lock lives in the git common dir, so all worktrees
// share it. Re-entrant through KALESH_HEAVY_LOCK=1 (a verify run that calls npm test does not wait on itself).
// Library: await acquire('label') at the start of a heavy command. CLI: node harness/bin/heavylock.mjs -- <cmd ...>
// Slots (P2-513, owner 2026-11-27 "so we can't do anything about it"): the lock has SLOTS slots (kit.config.json
// heavySlots, default 2; KALESH_HEAVY_SLOTS overrides). Shots, scenarios and tests take one slot, so two heavy checks
// share the machine; a run that measures cost calls exclusive() and holds every slot while it measures.
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STALE_MS = 90 * 60 * 1000;
function slotCount() {
  const env = Number(process.env.KALESH_HEAVY_SLOTS);
  if (env >= 1) return Math.floor(env);
  try { const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'kit.config.json'), 'utf8')); if (Number(c.heavySlots) >= 1) return Math.floor(c.heavySlots); } catch {}
  return 2;
}
export const SLOTS = slotCount();

function lockDir(slot = 0) {
  let common;
  try { common = execSync('git rev-parse --git-common-dir', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { common = path.join(ROOT, '.git'); }
  return path.join(path.resolve(ROOT, common), slot ? `kalesh-heavy.lock.${slot}` : 'kalesh-heavy.lock');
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
      const old = o && Date.now() - Date.parse(o.at) > STALE_MS;
      if (!o || !alive(o.pid) || old) { fs.rmSync(dir, { recursive: true, force: true }); continue; }
      return o.pid === process.pid;
    }
  }
}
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
    await new Promise((r) => setTimeout(r, 5000));
  }
  process.env.KALESH_HEAVY_LOCK = '1';
  reg?.({ purpose: label, kind: 'heavy' });
  const release = () => { for (const k of held) releaseSlot(k); held.clear(); };
  process.on('exit', release);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(130); });
  return release;
}

/** P2-513: hold every slot (a run that measures cost). Waits until the other slots are free; returns a release for the
 *  extra slots only (the slot from acquire stays held). A process that holds no slot yet takes them all. */
export async function exclusive(label = 'cost measure') {
  if (process.env.KALESH_HEAVY_SLOTS_HELD === 'all') return () => {};
  const extra = [];
  let told = false;
  for (let k = 0; k < SLOTS; k++) {
    if (held.has(k)) continue;
    while (!tryTake(k, `${label} (exclusive)`)) {
      if (!told) { console.log(`heavylock: ${label} waits for every slot to measure alone`); told = true; }
      await new Promise((r) => setTimeout(r, 3000));
    }
    held.add(k); extra.push(k);
  }
  process.env.KALESH_HEAVY_SLOTS_HELD = 'all';
  return () => { for (const k of extra) { releaseSlot(k); held.delete(k); } delete process.env.KALESH_HEAVY_SLOTS_HELD; };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--');
  const cmd = i >= 0 ? process.argv.slice(i + 1) : [];
  if (!cmd.length) { console.log(`usage: node harness/bin/heavylock.mjs -- <command ...>\nslots: ${SLOTS}\n${Array.from({ length: SLOTS }, (_, k) => `slot ${k}: ${lockDir(k)} owner: ${JSON.stringify(readOwner(lockDir(k)))}`).join('\n')}`); process.exit(0); }
  await acquire(cmd.join(' ').slice(0, 80));
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: process.env, shell: false });
  child.on('exit', (code, sig) => process.exit(code ?? (sig ? 1 : 0)));
}
