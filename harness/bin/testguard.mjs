#!/usr/bin/env node
// Test guard (P2-256, owner 2026-11-18): a test run must leave the real reports of its checkout alone. The owner saw the
// dashboard's live builder strip (livelanes.mjs scanReports) fill with map and inspector pictures that test bakes and
// page tests wrote during npm test, hiding the task's own shots. npm test runs through this guard: it fingerprints
// (mtime and size) every file under harness/reports/map and harness/reports/inspector and every picture the live strip
// can show (scanReports with no limit), runs the command, fingerprints again, and fails the run when anything was
// added, changed or removed. A test writes its pictures and reports into its own temp folder (a bake: beside its
// healthFile), never into harness/reports.
//   node harness/bin/testguard.mjs -- <cmd ...>      run <cmd>, then fail (exit 1) if it touched a guarded file
// Tripwires (P2-481): the child gets KALESH_TRIPWIRE_LOG (a temp file); after the run the guard prints the tripwire
// warnings the tests logged and writes harness/reports/tripwires.json (under HARNESS_ROOT when set) for the dashboard.
// Library: fingerprint(root), diffPrints(before, after), guardedLabel(change).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanReports } from './livelanes.mjs';
import { LOG_ENV, finishRun } from './tripwire.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Folders of harness/reports where every file is guarded, at any depth. */
export const GUARD_ALL = ['map', 'inspector'];

function walk(dir, rel, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const r = `${rel}/${e.name}`;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out);
    else if (e.isFile()) {
      try { const s = fs.statSync(path.join(dir, e.name)); out.set(r, `${s.mtimeMs}:${s.size}`); } catch { /* gone */ }
    }
  }
}

/**
 * The guarded files of a checkout: Map of the path under harness/reports to "mtimeMs:size". Every file under the
 * GUARD_ALL folders, and every picture the dashboard's live strip can list. A checkout with no harness/reports: empty.
 */
export function fingerprint(root = ROOT) {
  const base = path.join(root, 'harness', 'reports');
  const out = new Map();
  for (const d of GUARD_ALL) walk(path.join(base, d), d, out);
  for (const p of scanReports(root, Infinity)) {
    if (out.has(p.name)) continue;
    try { const s = fs.statSync(path.join(base, p.name)); out.set(p.name, `${s.mtimeMs}:${s.size}`); } catch { /* gone */ }
  }
  return out;
}

/** What changed between two fingerprints: [{ file, change: 'added' | 'changed' | 'removed' }], sorted by file. */
export function diffPrints(before, after) {
  const out = [];
  for (const [f, v] of after) {
    if (!before.has(f)) out.push({ file: f, change: 'added' });
    else if (before.get(f) !== v) out.push({ file: f, change: 'changed' });
  }
  for (const f of before.keys()) if (!after.has(f)) out.push({ file: f, change: 'removed' });
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

export function guardedLabel(c) { return `${c.change} harness/reports/${c.file}`; }

/** The report printed after a run: null when nothing guarded was touched. */
export function guardReport(changes, limit = 200) {
  if (!changes.length) return null;
  const lines = changes.slice(0, limit).map((c) => `  ${guardedLabel(c)}`);
  if (changes.length > limit) lines.push(`  ... and ${changes.length - limit} more`);
  return `[testguard] FAIL: the test run touched ${changes.length} file(s) of the real reports (harness/reports/map, inspector, or a picture the dashboard's live strip shows). A test writes into its own temp folder (a bake: pass healthFile and keep its pictures beside it):\n${lines.join('\n')}`;
}

async function main() {
  const i = process.argv.indexOf('--');
  const cmd = i >= 0 ? process.argv.slice(i + 1) : [];
  if (!cmd.length) {
    console.error('usage: node harness/bin/testguard.mjs -- <cmd ...>');
    process.exit(2);
  }
  const before = fingerprint(ROOT);
  const twLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-tripwire-')), 'log.jsonl');
  const code = await new Promise((resolve) => {
    const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', cwd: process.cwd(), env: { ...process.env, [LOG_ENV]: twLog } });
    child.on('error', (e) => { console.error(`[testguard] could not run ${cmd[0]}: ${e.message}`); resolve(2); });
    child.on('exit', (c, sig) => resolve(c ?? (sig ? 1 : 0)));
  });
  finishRun(twLog, process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : ROOT);
  try { fs.rmSync(path.dirname(twLog), { recursive: true, force: true }); } catch { /* gone */ }
  const report = guardReport(diffPrints(before, fingerprint(ROOT)));
  if (report) {
    console.error(report);
    process.exit(code || 1);
  }
  console.log(`[testguard] ok: the real reports are untouched (${before.size} guarded files)`);
  process.exit(code);
}

// run as a script: compare real paths (a temp folder or checkout behind a symlink, like /var and /private/var on macOS)
const real = (f) => { try { return fs.realpathSync(f); } catch { return path.resolve(f); } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) await main();
