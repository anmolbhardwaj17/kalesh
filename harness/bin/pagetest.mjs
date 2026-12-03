// Shared setup and teardown for the vitest page tests that drive a real page in Chromium (P2-999): the dashboard tests
// (maphealth, stages, triage, zones) and the map inspector (tools/inspector/page.test.mjs). Under three-lane load (two
// heavy lock slots held, load 30 to 80 on 12 cores) their hooks hit vitest's default 10 s hook timeout: the measured
// slow part was the teardown: the afterAll hooks were the only ones on that default, and the inspector's took 8.9 s at
// load 64 while launch plus server start took 1.5 to 3.2 s. This module gives those hooks:
//   PAGE_HOOK_MS      one generous hook timeout for setup and teardown (they only start and stop things; every page
//                     check stays inside the tests with its own timeout, so a wrong page still fails),
//   openBrowser()     launch() plus the Chromium process ids, so a teardown that hangs can kill them,
//   startDashboard()  the dashboard on a free port, waited for on /api/ping; a dashboard that never answers FAILS the
//                     suite (it used to skip it, which hid a broken server),
//   teardown()        browser close and server close each bounded, then a kill; never throws,
//   clock.report()    one line per file: setup and teardown time with the load, printed in every run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { launch } from './browser.mjs';
import { freePort } from './godotclient.mjs';

/** Timeout of a page test's beforeAll and afterAll (ms). */
export const PAGE_HOOK_MS = 120000;
/** How long a browser or server close may take before its processes are killed (ms). */
export const CLOSE_MS = 20000;
/** How long the dashboard may take to answer /api/ping (ms). */
export const DASHBOARD_START_MS = 60000;

const load = () => `load ${os.loadavg()[0].toFixed(1)} on ${os.cpus().length} cores`;

/**
 * Times one file's setup and teardown. Setup starts at the first `step(name, fn)` (each step is timed as a part) and
 * ends at `ready()`; `report(teardownMs)` prints the line. Created at collection, so it never counts earlier tests.
 */
export function setupClock(file) {
  let t0 = null;
  const parts = {};
  let setupMs = null;
  let loadStart = '';
  return {
    async step(name, fn) {
      const s = Date.now();
      if (t0 == null) { t0 = s; loadStart = load(); }
      try { return await fn(); } finally { parts[name] = Date.now() - s; }
    },
    ready() { if (t0 != null) setupMs = Date.now() - t0; },
    get setupMs() { return setupMs; },
    report(teardownMs) {
      const p = Object.entries(parts).map(([k, v]) => `${k} ${v}`).join(', ');
      const setup = setupMs != null ? `${setupMs} ms` : t0 != null ? `not finished after ${Date.now() - t0} ms` : 'not run';
      console.log(`[page test] ${path.basename(file)}: setup ${setup}${p ? ` (${p})` : ''}, teardown ${teardownMs} ms; ${loadStart || load()} at start, ${load()} at end`);
    },
  };
}

/** launch() plus the pids of Chromium's own processes (empty when the CDP call fails). Throws like launch(). */
export async function openBrowser() {
  const { browser, gl } = await launch();
  let pids = [];
  try {
    const s = await browser.newBrowserCDPSession();
    const info = await Promise.race([s.send('SystemInfo.getProcessInfo'), new Promise((r) => setTimeout(() => r(null), 5000))]);
    pids = (info?.processInfo ?? []).map((p) => p.id).filter((id) => Number.isInteger(id) && id > 0);
    await s.detach().catch(() => {});
  } catch { /* no pids: a hung close then only times out */ }
  return { browser, gl, pids };
}

/** Starts harness/bin/dashboard.mjs (`script` in tests) with `env` on a free port and waits for /api/ping. Throws when it never answers. */
export async function startDashboard(env, { deadlineMs = DASHBOARD_START_MS, script = path.join(import.meta.dirname, 'dashboard.mjs') } = {}) {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const proc = spawn(process.execPath, [script], { env: { ...process.env, ...env, HARNESS_DASHBOARD_PORT: String(port) }, stdio: 'ignore' });
  let exited = null;
  proc.once('exit', (code, sig) => { exited = `exited with ${code ?? sig}`; });
  const end = Date.now() + deadlineMs;
  while (Date.now() < end && !exited) {
    try { if ((await fetch(`${url}/api/ping`, { signal: AbortSignal.timeout(5000) })).ok) return { proc, url, port }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill('SIGKILL');
  throw new Error(`the dashboard did not answer /api/ping ${exited ? `(it ${exited})` : `in ${deadlineMs / 1000} s`}, ${load()}`);
}

const settle = (p, ms) => {
  let timer;
  return Promise.race([Promise.resolve(p).then(() => true, () => true), new Promise((r) => { timer = setTimeout(() => r(false), ms); })]).finally(() => clearTimeout(timer));
};

/**
 * Stops what a page test started and never throws: each browser close and server close gets CLOSE_MS, then the
 * browser's processes are killed. `servers` are { close(), server? } (a raw http server gets its connections cut
 * first); `procs` are child processes; `dirs` are removed. Returns the teardown time in ms.
 */
export async function teardown({ browser = null, pids = [], servers = [], procs = [], dirs = [], closeMs = CLOSE_MS } = {}) {
  const t0 = Date.now();
  if (browser && !(await settle(browser.close(), closeMs))) {
    for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
    console.warn(`[page test] Chromium did not close in ${closeMs / 1000} s (${load()}); killed ${pids.length ? pids.join(', ') : 'nothing (no pids)'}`);
  }
  for (const s of servers) {
    if (!s) continue;
    s.server?.closeAllConnections?.();
    if (!(await settle(s.close(), closeMs))) console.warn(`[page test] a server did not close in ${closeMs / 1000} s (${load()})`);
  }
  for (const p of procs) { try { p?.kill(); } catch { /* gone */ } }
  for (const d of dirs) if (d) fs.rmSync(d, { recursive: true, force: true });
  return Date.now() - t0;
}
