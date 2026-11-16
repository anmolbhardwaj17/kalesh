#!/usr/bin/env node
// One heavy check at a time across every worktree of this repo (owner 2026-11-15: the machine lagged with several
// builders running test suites and game checks together). The lock lives in the git common dir, so all worktrees
// share it. Re-entrant through KALESH_HEAVY_LOCK=1 (a verify run that calls npm test does not wait on itself).
// Library: await acquire('label') at the start of a heavy command. CLI: node harness/bin/heavylock.mjs -- <cmd ...>
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STALE_MS = 90 * 60 * 1000;

function lockDir() {
  let common;
  try { common = execSync('git rev-parse --git-common-dir', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { common = path.join(ROOT, '.git'); }
  return path.join(path.resolve(ROOT, common), 'kalesh-heavy.lock');
}

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

function readOwner(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')); } catch { return null; }
}

export async function acquire(label = 'heavy check') {
  if (process.env.KALESH_HEAVY_LOCK === '1') return () => {};
  // Process registry (P2-142): every heavy check is listed with its purpose; its Godot and Chromium runs show as its children.
  const reg = await import('./procs.mjs').then((m) => m.registerSelf).catch(() => null);
  reg?.({ purpose: `${label} (waiting for the heavy lock)`, kind: 'heavy' });
  const dir = lockDir();
  let told = false;
  for (;;) {
    try {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'owner.json'), JSON.stringify({ pid: process.pid, label, cwd: process.cwd(), at: new Date().toISOString() }));
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const o = readOwner(dir);
      const old = o && Date.now() - Date.parse(o.at) > STALE_MS;
      if (!o || !alive(o.pid) || old) { fs.rmSync(dir, { recursive: true, force: true }); continue; }
      if (!told) { console.log(`heavylock: waiting for "${o.label}" (pid ${o.pid}, ${o.cwd}) to finish`); told = true; }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  process.env.KALESH_HEAVY_LOCK = '1';
  reg?.({ purpose: label, kind: 'heavy' });
  const release = () => { const o = readOwner(dir); if (o && o.pid === process.pid) fs.rmSync(dir, { recursive: true, force: true }); };
  process.on('exit', release);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(130); });
  return release;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--');
  const cmd = i >= 0 ? process.argv.slice(i + 1) : [];
  if (!cmd.length) { console.log(`usage: node harness/bin/heavylock.mjs -- <command ...>\nlock: ${lockDir()}\nowner: ${JSON.stringify(readOwner(lockDir()))}`); process.exit(0); }
  await acquire(cmd.join(' ').slice(0, 80));
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: process.env, shell: false });
  child.on('exit', (code, sig) => process.exit(code ?? (sig ? 1 : 0)));
}
