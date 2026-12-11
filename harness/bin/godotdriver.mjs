// The Godot driver (P0-026): the same interface verify.mjs and shoot.mjs use from browser.mjs, for the Godot game.
// kit.config.json "target": "godot" picks it (driver.mjs). A "page" is one run of the pinned Godot on game/:
//   launch()                       resolves the pinned engine; returns {browser, gl} (no browser: a handle for close())
//   startServer()                  nothing to serve; returns {url, close} so callers stay the same
//   openPage(browser, spec, size)  launches Godot windowed at size (or headless) with -- --debug --debug-port=N --verify
//                                  and the spec's game args, connects to the debug server; returns {page, log}
//   waitReady(page)                window.__game.ready (the newest snapshot says ready)
//   debugCall(page, name, args)    a hook through the window shim (godotshim.mjs)
//   runStep(ctx, step)             the scenario steps of browser.mjs runStep that make sense for Godot
// Page-side scripts run in a node vm whose global is the window shim (godotshim.mjs), so they run unchanged.
// A console error is any ERROR, SCRIPT ERROR, USER ERROR line in Godot's output, an `error` event from the game (its
// Logger, game/debug/debug_logger.gd) or a console.error in a script. Shots are the debug server's shot(path): the
// window's viewport as a PNG. Headless runs (scenario `headless: true`) have no shots and no perf.
// Env: HARNESS_GODOT_ARGS adds engine args (for example "--rendering-driver vulkan" for GPU times on macOS);
// HARNESS_QUERY adds game args the way it adds page params ("a=1&b" becomes "--a=1 --b"); HARNESS_GODOT_LOG=<file> keeps
// every engine line in that file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { launchGame, freePort, portOpen, GodotDebugClient, lineSplitter } from './godotclient.mjs';
import { resolveGodot, godotConfig, errorLines } from './godot.mjs';
import { makeGame, makeWindow, evaluateIn } from './godotshim.mjs';
import { waitWithBudget } from './budgetwait.mjs';
import { waitForPredicate, waitForError } from './waitpredicate.mjs';
import { LOAD_PER_CORE_MAX } from './perfgate.mjs';
import { ROW_RATIO_MAX, judgeCost, judgeRatio, pairStats, pairText, perfWindowConfig, readLoad, refKey, waitQuiet, windowText, windowVerdict } from './perfwindow.mjs';
import { ROOT, config } from './lib.mjs';
import { FENCE_AT, FENCE_TEXT, isFenceEvent, isFenceLine } from './fencewarn.mjs';
import { loadZone } from '../../tools/plots/zone_views.mjs';
import { digestDiff, loadNow, parseRelaunchStep, progressDigest, quitReplyProblem, relaunchLine, relaunchRefusal, removeSlot, nextQuery, stripSaveArgs } from './relaunch_lib.mjs';

export const kind = 'godot';
export { npmRun } from './browser.mjs';

/** Script steps with a budget of this many ms or more get automatic progress marks (same rule as browser.mjs). */
export const AUTO_PROGRESS_MIN_MS = 150000;
const ERROR_LINE = /^\s*(ERROR|SCRIPT ERROR|USER ERROR|USER SCRIPT ERROR)\b/;
const WARNING_LINE = /^\s*(WARNING|USER WARNING|SCRIPT WARNING)\b/;
/** The engine's source line printed under an error or warning. */
const AT_LINE = /^\s+at:\s/;
/** Frames before Godot quits on its own: a safety net only, close() ends every run. About an hour at 60 fps, 25 minutes at the 145 fps a windowed run draws. */
const QUIT_AFTER = 216000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** What one line of engine output is: 'error', 'warning' or null. */
export function classifyLine(line) {
  if (ERROR_LINE.test(line)) return 'error';
  if (WARNING_LINE.test(line)) return 'warning';
  return null;
}

/** Page params as game args: "a=1&b&c=x y" becomes ["--a=1", "--b", "--c=x y"]; a value "1" or "true" is a flag. */
export function queryArgs(query) {
  const out = [];
  for (const part of String(query || '').replace(/^[?&]+/, '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = decodeURIComponent(i < 0 ? part : part.slice(0, i)).replace(/^-+/, '');
    const v = i < 0 ? '' : decodeURIComponent(part.slice(i + 1));
    if (!k) continue;
    out.push(v === '' || v === '1' || v === 'true' ? `--${k}` : `--${k}=${v}`);
  }
  return out;
}

/** The game args (after `--`) for a scenario spec {quality, query, lockstep}, beside --debug, --debug-port and --verify. */
export function specArgs(spec = {}, env = process.env) {
  const a = [];
  if (spec.quality) a.push(`--quality=${spec.quality}`);
  if (spec.lockstep) a.push('--lockstep');
  a.push(...queryArgs(spec.query), ...queryArgs(env.HARNESS_QUERY));
  return [...new Set(a)];
}

export function engineArgs(env = process.env) {
  return String(env.HARNESS_GODOT_ARGS || '').split(/\s+/).filter(Boolean);
}

/** The engine; `gl` is filled from the first game's hello (adapter, driver). */
export async function launch() {
  // HARNESS_EXPORTED_APP: run the scenarios on an exported build (godotclient.mjs launchGame), no engine lookup.
  const exportedBin = process.env.HARNESS_EXPORTED_APP || '';
  const g = exportedBin ? { path: exportedBin, cfg: godotConfig() } : await resolveGodot({ allowDownload: true });
  const gl = { renderer: `Godot ${g.cfg.version}`, vendor: '', software: false, driver: 'godot', binary: g.path };
  return { browser: { kind, gl, binary: g.path, version: g.cfg.version, close: async () => undefined }, gl };
}

export async function startServer() {
  return { url: 'godot:', close: async () => undefined };
}

/**
 * One Godot run. spec: {quality, query, lockstep, headless, args: [extra game args]}; size: {width, height}.
 * Never throws: a run that could not start is a page whose waitReady says why.
 */
export async function openPage(browser, spec = {}, { width = 1280, height = 720 } = {}) {
  const { page, log, onLog } = newPage(browser, !!spec.headless, width, height);
  page.launch = { browser, spec, width, height, onLog };
  await startRun(page, spec);
  wireGame(page);
  return { page, log };
}

/**
 * Starts one game process for the page (openPage, and again for a relaunch step): page.run and page.client, or
 * page.startError. `extraArgs` go after the spec's game args (the relaunch's --save-continue=<slot>); `dropSave` leaves
 * the save fixture out (a relaunch continues the save the game kept). Never throws.
 */
async function startRun(page, spec, { extraArgs = [], dropSave = false } = {}) {
  const { browser, width, height, onLog } = page.launch;
  const { log } = page;
  const headless = page.headless;
  page.startError = null;
  try {
    const base = [...specArgs(spec), ...(spec.args || [])];
    const run = await launchGame({
      // spec.quitAfter: a longer cap for a scenario whose step budgets need it (verify.mjs), never a shorter one
      debug: true, verify: true, headless, resolution: `${width}x${height}`, quitAfter: Math.max(QUIT_AFTER, Math.round(Number(spec.quitAfter) || 0)), binary: browser?.binary,
      extra: [...(dropSave ? stripSaveArgs(base) : base), ...extraArgs], engineExtra: engineArgs(), onLog,
      // HARNESS_GODOT_PROJECT=<folder with project.godot> runs the scenarios on another copy of the game (benchmark.mjs
      // --build <sha>: an old build for the safeguard replay); unset, the main checkout's game/
      projectDir: process.env.HARNESS_GODOT_PROJECT || undefined,
    });
    page.run = run;
    page.client = run.client;
    page.exited = false;
    // a run the page retired (a relaunch quit it on purpose) is no crash
    run.exited.then((code) => { if (page.run !== run || run.retired) return; page.exited = true; page.exitCode = code; if (!page.closed) page.exitedEarly = code; });
    const client = run.client;
    client.listeners.add((s) => {
      for (const e of s.events || []) if (e.type === 'error') log.eventErrors.push(e);
    });
    const r = client.hello?.renderer;
    if (r && browser?.gl && !headless) Object.assign(browser.gl, { renderer: `Godot ${browser.version} ${r.adapter || '?'} (${r.driver || '?'}, ${r.method || '?'})`, vendor: r.vendor || '' });
  } catch (e) {
    page.startError = String(e.message || e).split('\n')[0];
    log.errors.push({ text: `godot did not start: ${String(e.message || e).slice(0, 600)}` });
    page.exited = true;
  }
}

/** A page object with its log (shared by openPage and attachPage). */
function newPage(browser, headless, width, height) {
  const log = { errors: [], warnings: [], failedRequests: [], lines: [], eventErrors: [], loadWarnings: [] };
  const page = {
    kind, headless, size: [width, height], log, binary: browser?.binary, run: null, client: null, startError: null, closed: false,
    asyncErrors: [],
    evaluate: async (fnOrSrc, arg) => {
      if (page.closed || page.exited) throw new Error('the game has been closed (Godot exited)');
      return evaluateIn(page.win, fnOrSrc, arg);
    },
    waitForTimeout: (ms) => sleep(ms),
    close: () => closePage(page),
  };
  // HARNESS_GODOT_LOG=<file> appends every engine line to that file (P2-691): with HARNESS_GODOT_ARGS=--verbose it names
  // the resources a quit-time "N resources still in use at exit" line counts, which the 400 line tail drops.
  const keep = process.env.HARNESS_GODOT_LOG || '';
  const onLog = (line) => {
    if (keep) { try { fs.appendFileSync(keep, `${line}\n`); } catch { /* best effort */ } }
    log.lines.push(line);
    if (log.lines.length > 400) log.lines.splice(0, log.lines.length - 400);
    logLine(log, line);
  };
  return { page, log, onLog };
}

/**
 * Sorts one engine output line into log.errors and log.warnings. (P2-625) The engine's source line under an ERROR
 * ("   at: material_casts_shadows (servers/...cpp:123)") goes on that error as `at`: an engine error that names no
 * function cannot be traced after a run that shows it once in four.
 */
export function logLine(log, line) {
  const k = classifyLine(line);
  if (k === 'error') log.errors.push({ text: line.trim() });
  else if (k === 'warning' && log.warnings.length < 50) log.warnings.push(line.trim());
  else if (!k && AT_LINE.test(line) && log.prevKind === 'error' && log.errors.length) {
    const last = log.errors[log.errors.length - 1];
    last.at ??= line.trim().replace(/^at:\s*/, '');
    // P2-759: the Metal fence timeout (this exact text and source line only) is a load warning, judged by fencewarn.mjs
    if (isFenceLine(last.text, last.at)) (log.loadWarnings ||= []).push(log.errors.pop());
  }
  log.prevKind = k;
}

function wireGame(page) {
  const game = page.client
    ? makeGame(page.client, { onAsyncError: (m, e) => page.asyncErrors.push(`${m}: ${String(e.message || e)}`) })
    : { ready: false, version: '', debug: undefined };
  page.game = game;
  page.win = makeWindow(game, { onConsoleError: (text) => page.log.errors.push({ text: `console.error in a script: ${text}` }) });
}

/**
 * P2-483: a page on a game that is already running (the warm game of harness/bin/warmgame.mjs): a new debug client on
 * its port, its engine output read from the keeper's log file from now on. close() parks the game (warm({idle: true}))
 * and disconnects; it never quits it. warm: {port, logFile, godotPid}. Never throws, like openPage.
 */
export async function attachPage(browser, warm, { width = 1280, height = 720 } = {}) {
  const { page, log, onLog } = newPage(browser, false, width, height);
  page.warm = warm;
  page.tail = tailLog(warm.logFile, onLog);
  const client = new GodotDebugClient();
  try {
    await client.connect(warm.port, { timeoutMs: 5000 });
    page.client = client;
    client.listeners.add((s) => { for (const e of s.events || []) if (e.type === 'error') log.eventErrors.push(e); });
    const r = client.hello?.renderer;
    if (r && browser?.gl) Object.assign(browser.gl, { renderer: `Godot ${browser.version} ${r.adapter || '?'} (${r.driver || '?'}, ${r.method || '?'})`, vendor: r.vendor || '' });
  } catch (e) {
    page.startError = `the warm game did not answer: ${String(e.message || e).split('\n')[0]}`;
    log.errors.push({ text: page.startError });
    page.exited = true;
  }
  wireGame(page);
  return { page, log };
}

/** Follows a growing log file from its current end: onLine for each new line; stop() reads what is left and ends. */
export function tailLog(file, onLine) {
  let pos = 0;
  try { pos = fs.statSync(file).size; } catch { /* not there yet */ }
  const push = lineSplitter(onLine);
  const read = () => {
    try {
      const size = fs.statSync(file).size;
      if (size < pos) pos = 0; // a new keeper started a new log
      if (size === pos) return;
      const fd = fs.openSync(file, 'r');
      try { const buf = Buffer.alloc(size - pos); fs.readSync(fd, buf, 0, buf.length, pos); pos = size; push(buf); } finally { fs.closeSync(fd); }
    } catch { /* gone */ }
  };
  const timer = setInterval(read, 100);
  return { read, stop() { clearInterval(timer); read(); push('\n'); } };
}

/** Ends the run: quit() and wait, kill after 10 s. Error events that no ERROR line already reported count as errors. */
async function closePage(page) {
  if (page.closed) return;
  page.closed = true;
  if (page.warm && page.client && !page.client.closed) {
    // a warm game is parked, never quit (P2-483); its last output lines reach the log through the tail
    try { await Promise.race([page.client.call('warm', { idle: true }), sleep(5000)]); } catch { /* gone */ }
  }
  page.tail?.stop();
  const run = page.run;
  if (run && !page.exited) {
    try { await Promise.race([page.client.call('quit'), sleep(5000)]); } catch { /* already gone */ }
    const code = await Promise.race([run.exited, sleep(10000).then(() => 'timeout')]);
    if (code === 'timeout') { run.proc.kill('SIGKILL'); await run.exited; }
    // A game that dies while it quits (an abort or a segfault in its cleanup, P1-019: a node freed twice) is a crash.
    else if (code !== 0 || run.exitSignal) page.log.errors.push({ text: `godot crashed while quitting (exit code ${code}${run.exitSignal ? `, ${run.exitSignal}` : ''})` });
  }
  page.client?.close();
  // P2-1141: the continued run deletes its save folder when it quits; one left behind (a crash) goes here
  if (page.saveDir) { try { removeSlot(page.saveDir); } catch { /* not a harness folder: leave it */ } }
  const lines = page.log.errors.map((e) => e.text).join('\n');
  let fenceEvents = 0;
  for (const e of page.log.eventErrors) {
    // P2-759: the fence timeout's Logger event: its engine line is already a load warning (or one is added for it)
    if (isFenceEvent(e)) {
      const lw = (page.log.loadWarnings ||= []);
      if (++fenceEvents > lw.length) lw.push({ text: FENCE_TEXT, at: FENCE_AT, event: true });
      continue;
    }
    const msg = String(e.data?.message ?? e.message ?? JSON.stringify(e.data ?? e));
    if (!lines.includes(msg)) page.log.errors.push({ text: `error event: ${msg}${e.data?.file ? ` (${e.data.file}:${e.data.line})` : ''}` });
    else if (e.data?.function) {
      // (P2-625) the same error as an engine line: name its function and file there when the line had no `at`
      const same = page.log.errors.find((x) => !x.at && x.text.includes(msg));
      if (same) same.at = `${e.data.function} (${e.data.file}:${e.data.line})`;
    }
  }
  // A run that ended on its own (a crash) before close is an error too.
  if (page.exitedEarly !== undefined) page.log.errors.push({ text: `godot exited on its own (code ${page.exitedEarly}) before the run ended` });
}

/** A boot whose snapshots stop for this long before it says ready has a hung main thread (P2-216): it never recovers. */
export const BOOT_HANG_MS = 10000;

/**
 * window.__game.ready. Fails early (hung: true) when the snapshots stop for BOOT_HANG_MS before ready: the game's main
 * thread hangs and waiting out the timeout only costs time. The reason always carries bootDiagnosis.
 */
export async function waitReady(page, timeoutMs = 45000, { hangMs = BOOT_HANG_MS } = {}) {
  if (page.startError) return { ok: false, reason: page.startError };
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (page.game.ready) return { ok: true };
    if (page.exited) return { ok: false, reason: `the game exited (code ${page.exitCode}) before it was ready` };
    const last = page.client?.lastSnapshotAt;
    if (last && Date.now() - last > hangMs) return { ok: false, hung: true, reason: `the game hung while it booted, no snapshot for ${Math.round((Date.now() - last) / 1000)} s (${bootDiagnosis(page)})` };
    await sleep(50);
  }
  return { ok: false, reason: `the debug server connected but no snapshot said ready (${bootDiagnosis(page)})` };
}

/**
 * The main thread's stack of a hung game (macOS `sample`, 2 s): written to `file`, and the top frames of the main
 * thread returned as one line ({file, top}), or null where `sample` is missing or the game is gone.
 */
export function sampleHang(page, file) {
  const pid = page.run?.proc?.pid;
  if (!pid || page.exited || process.platform !== 'darwin') return null;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    spawnSync('sample', [String(pid), '2', '-file', file], { stdio: 'ignore', timeout: 20000 });
    return { file: path.relative(ROOT, file), top: mainThreadTop(fs.readFileSync(file, 'utf8')) };
  } catch { return null; }
}

/** The deepest named frames of the main thread in a `sample` report (the call tree under com.apple.main-thread). */
export function mainThreadTop(text, n = 6) {
  const lines = String(text).split('\n');
  const i = lines.findIndex((l) => /com\.apple\.main-thread/.test(l));
  if (i < 0) return '';
  const frames = [];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j];
    if (/^\s*\d+\s+Thread_/.test(l) || !l.trim()) break;
    // "    +   2345 Foo::bar(int) (in Godot) + 12  [0x...]": keep the name, deepest last
    const m = l.match(/^[\s+!:|]*\d+\s+(.+?)\s+\(in ([^)]+)\)/);
    if (m) frames.push(`${m[1].replace(/\s+\+\s+\d+$/, '')} (${m[2]})`);
  }
  return frames.slice(-n).reverse().join(' < ');
}

/**
 * Why a boot never said ready (P2-216), from what the harness already holds: the snapshots (none, stopped: the main thread
 * hangs; still coming: the game runs but its world never booted), the world block of the last one and the last engine lines.
 */
export function bootDiagnosis(page, now = Date.now()) {
  const c = page.client;
  const parts = [];
  const snap = c?.snapshot;
  if (!c || !c.snapshots) parts.push('no snapshot at all after the hello');
  else {
    const age = snap?.w != null && c.lastSnapshotAt ? now - c.lastSnapshotAt : null;
    parts.push(`${c.snapshots} snapshots, last at frame ${snap?.frame ?? '?'}${age != null ? `, ${(age / 1000).toFixed(1)} s ago` : ''}`);
    if (age != null && age > 5000) parts.push('snapshots stopped: the main thread hangs');
    const st = snap?.state || {};
    parts.push(`scene ${st.scene ?? '?'}`);
    const w = st.world;
    if (w) parts.push(`world booted ${!!w.booted}, ${w.tiles ?? '?'} tiles live, queue ${JSON.stringify(w.queue ?? null)}`);
  }
  if (page.exited) parts.push(`the game exited (code ${page.exitCode})`);
  const tail = (page.log?.lines || []).filter((l) => /^(tiles|landmarks|game|WARNING|ERROR)|ring|worker/i.test(l.trim())).slice(-4).map((l) => l.trim().slice(0, 200));
  if (tail.length) parts.push(`last lines: ${tail.join(' || ')}`);
  return parts.join('; ');
}

/** Hooks a `call` step reads from the newest snapshot; every other one is a request whose answer (or error) it waits for. */
const SNAPSHOT_READS = new Set(['state', 'clock', 'events']);

/** A hook by name; resolves {ok, value|error} like browser.mjs debugCall. */
export async function debugCall(page, name, args = [], timeoutMs = 60000) {
  const d = page.game?.debug;
  if (!d || typeof d[name] !== 'function') return { ok: false, error: `__game.debug.${name} is not a function` };
  const read = SNAPSHOT_READS.has(name) || (name === 'hold' && (!args.length || args[0] == null));
  let handle;
  const timer = new Promise((r) => { handle = setTimeout(() => r({ ok: false, error: `${name} timed out after ${timeoutMs} ms` }), timeoutMs); });
  const call = Promise.resolve().then(() => (read ? d[name](...args) : page.client.call(name, ...args))).then(
    (v) => ({ ok: true, value: v === undefined ? null : JSON.parse(JSON.stringify(v)) }),
    (e) => ({ ok: false, error: String(e.message || e).split('\n')[0] }),
  );
  try { return await Promise.race([call, timer]); } finally { clearTimeout(handle); }
}

/** Launches the game WITHOUT --debug (headless) and probes its port and the default port (hooks_no_debug). */
export async function probeNoDebug({ bootMs = 30000, binary } = {}) {
  const port = await freePort();
  // An exported build prints to a pipe in blocks (the release engine does not flush stdout per line), so its boot line
  // only arrives when it exits: it gets a short life of its own (900 frames headless) and is read after it quits.
  const exported = !!process.env.HARNESS_EXPORTED_APP;
  const run = await launchGame({ binary, debug: false, headless: true, verify: true, port, quitAfter: exported ? 900 : QUIT_AFTER, extra: [`--debug-port=${port}`] });
  const defaultPort = Number(config().godot?.debugPort) || null;
  try {
    const t0 = Date.now();
    const booted = () => run.log.some((l) => l.startsWith('game: boot'));
    if (!exported) while (!booted() && Date.now() - t0 < bootMs && run.proc.exitCode === null) await sleep(100);
    let open = false;
    let probes = 0;
    for (let i = 0; i < 6 && run.proc.exitCode === null; i++) {
      probes++;
      if (await portOpen(port, 300)) open = true;
      if (defaultPort && await portOpen(defaultPort, 300)) open = true;
      await sleep(200);
    }
    if (exported) await Promise.race([run.exited, sleep(Math.max(1000, bootMs - (Date.now() - t0)))]);
    const bootLine = run.log.find((l) => l.startsWith('game: boot')) || null;
    return { booted: !!bootLine, bootLine, open, probes, port, defaultPort, debugServerLine: run.log.some((l) => l.startsWith('debug server:')), errors: errorLines(run.log.join('\n')) };
  } finally {
    run.proc.kill();
    await run.exited;
  }
}

// Steps the Godot target cannot run: raw keys and mouse, browser-only emulation, reload, viewport changes mid-run.
const BROWSER_ONLY = { key: 'raw keys', hold: 'raw keys', click: 'mouse clicks', emulate: 'media emulation', cpuThrottle: 'CPU throttling', reload: 'reload', viewport: 'viewport changes (use the scenario `viewport` option)' };
const ACTION_KEYS = new Set(['relaunch', 'call', 'eval', 'waitFor', 'settle', 'key', 'hold', 'input', 'script', 'viewport', 'reload', 'emulate', 'click', 'perf', 'shot', 'sheets', 'cpuThrottle']);

/** One scenario step (browser.mjs runStep for Godot). ctx = {page, shotsDir, shots[], perf}. */
export async function runStep(ctx, step) {
  const { wait, ...action } = step;
  if (!Object.keys(action).some((k) => ACTION_KEYS.has(k))) {
    if (wait) { await sleep(wait); return { ok: true }; }
    return { ok: false, error: `unknown step ${JSON.stringify(step)}` };
  }
  const r = await runAction(ctx, step);
  if (wait && r && r.ok) await sleep(wait);
  return r;
}

async function runAction(ctx, step) {
  const { page } = ctx;
  for (const k of Object.keys(BROWSER_ONLY)) if (step[k] !== undefined) return { ok: false, error: `${k} step: the godot target has no ${BROWSER_ONLY[k]} (drive the game with input steps)` };
  if (step.relaunch !== undefined) return relaunch(ctx, step);
  if (step.call) return debugCall(page, step.call, step.args || [], step.timeout || 60000);
  if (step.eval) {
    try { return { ok: true, value: await page.evaluate(`(async () => (${step.eval}))()`) }; }
    catch (e) { return { ok: false, error: String(e.message || e).split('\n')[0] }; }
  }
  if (step.waitFor) {
    const w = await waitForPredicate(page, step.waitFor, { timeoutMs: step.timeout || 20000 });
    if (w.ok) return { ok: true };
    const s = page.game.debug?.state();
    return { ok: false, error: waitForError(step.waitFor, w, s ? { scene: s.scene ?? null, level: s.level ?? null } : null) };
  }
  if (step.settle !== undefined) return settle(page, Number(step.settle));
  if (step.input) {
    const D = page.game.debug;
    D.input(step.input, step.value ?? 1);
    if (step.ms) { await sleep(step.ms); D.input(step.input, 0); }
    await D.frames(1);
    return page.asyncErrors.length ? { ok: false, error: page.asyncErrors.shift() } : { ok: true };
  }
  if (step.script) return runScript(ctx, step);
  if (step.sheets) {
    const sum = ctx.scriptResult && ctx.scriptResult.summary;
    if (!sum || !Array.isArray(sum.sheets)) return { ok: false, error: 'sheets: the last script returned no summary.sheets' };
    try {
      const { drawAll } = await import('./seqsheet.mjs');
      for (const f of await drawAll(sum, ctx.shotsDir)) if (f.endsWith('.png')) ctx.shots.push(path.relative(ROOT, f));
      return { ok: true };
    } catch (e) { return { ok: false, error: `sheets: ${String(e.message || e).split('\n')[0]}` }; }
  }
  if (step.perf) {
    if (page.headless) return { ok: false, error: 'perf: a headless run renders nothing (drop `headless` from the scenario)' };
    const r = await debugCall(page, 'perf', [step.perf], step.perf + 30000);
    if (r.ok) ctx.perf = r.value;
    return r;
  }
  if (step.shot) return shot(ctx, String(step.shot));
  return { ok: false, error: `unknown step ${JSON.stringify(step)}` };
}

/**
 * P2-1141: the relaunch step ({relaunch: true | {query}}; relaunch_lib.mjs, docs/GAME_HOOKS.md "Quit and continue").
 * Quits the game the way a player closes its window (quit({window: true, keepSave: true}): the "quit" autosave, the run's
 * save folder kept), waits for the process to end, starts the game again on the same page with --save-continue=<slot>
 * and no save fixture, and waits until the play scene loaded the profile (state().progress started, lastLoad ok):
 * control is back. The page's log keeps both runs' lines. Prints the times with the load and the save digest before
 * and after; a digest that changed fails the step. Later scripts read the summary as window.__relaunch.
 */
async function relaunch(ctx, step) {
  const { page } = ctx;
  const opt = parseRelaunchStep(step);
  if (!opt.ok) return { ok: false, error: opt.error };
  const refused = relaunchRefusal(page);
  if (refused) return { ok: false, error: refused };
  const t0 = Date.now();
  const deadline = t0 + opt.timeoutMs;
  const old = page.run;
  let reply;
  try { reply = await page.client.call('quit', { window: true, keepSave: true }); } catch (e) { return { ok: false, error: `relaunch: the quit hook failed: ${String(e.message || e).split('\n')[0]}` }; }
  // a kept folder is removed when the page closes, even when the step fails here
  if (reply && reply.kept && typeof reply.dir === 'string' && reply.dir) page.saveDir = reply.dir;
  const why = quitReplyProblem(reply);
  if (why) return { ok: false, error: `relaunch: ${why}` };
  old.retired = true;
  const code = await Promise.race([old.exited, sleep(20000).then(() => 'timeout')]);
  if (code === 'timeout') { old.proc.kill('SIGKILL'); await old.exited; return { ok: false, error: 'relaunch: the game did not quit within 20 s of the window close' }; }
  if (code !== 0 || old.exitSignal) page.log.errors.push({ text: `godot crashed while quitting for the relaunch (exit code ${code}${old.exitSignal ? `, ${old.exitSignal}` : ''})` });
  page.client?.close();
  const quitMs = Date.now() - t0;
  const spec = { ...page.launch.spec, query: nextQuery(page.launch.spec.query, opt.query) };
  page.launch.spec = spec;
  await startRun(page, spec, { extraArgs: [`--save-continue=${reply.slot}`], dropSave: true });
  wireGame(page);
  const ready = await waitReady(page, Math.max(10000, deadline - Date.now()));
  if (!ready.ok) return { ok: false, error: `relaunch: the game did not come back: ${ready.reason}` };
  const readyMs = Date.now() - t0;
  // control back: the play scene has its player and SaveGame loaded the kept profile
  const prog = () => page.client?.snapshot?.state?.progress || null;
  while (!(prog()?.started && prog()?.lastLoad) && Date.now() < deadline && !page.exited) await sleep(50);
  const p = prog();
  const controlMs = Date.now() - t0;
  const before = progressDigest(reply.progress);
  const after = progressDigest(p);
  const summary = { slot: reply.slot, quitMs, readyMs, controlMs, load: loadNow(), quitSave: reply.progress.lastSave, quitSettings: reply.progress.settings ?? null, lastLoad: p?.lastLoad ?? null, before, after, diff: p ? digestDiff(before, after) : ['no progress after the relaunch'], query: spec.query };
  console.log(`  ${relaunchLine(summary)}`);
  (ctx.relaunches ||= []).push(summary);
  page.win.__relaunch = JSON.parse(JSON.stringify(summary));
  if (!p || !p.started) return { ok: false, error: `relaunch: the save did not start within ${Math.round(opt.timeoutMs / 1000)} s (no play scene with a player)`, value: summary };
  if (!p.lastLoad.ok) return { ok: false, error: `relaunch: the continue did not load the kept save (lastLoad ${JSON.stringify(p.lastLoad)})`, value: summary };
  if (summary.diff.length) return { ok: false, error: `relaunch: the save changed across the relaunch: ${summary.diff.join('; ')}`, value: summary };
  return { ok: true, value: summary };
}

/** `{settle: s}`: s seconds of SIM pass, polled once per frame; the wall cap only catches a sim that stopped. */
async function settle(page, sec) {
  const D = page.game.debug;
  try {
    const c0 = D.clock();
    const t = c0.t + sec - 1e-9;
    const cap = 15000 + (sec / Math.max(0.25, c0.scale)) * 8000;
    const w0 = Date.now();
    while (D.clock().t < t) {
      if (Date.now() - w0 > cap) return { ok: false, error: `settle ${sec} s of sim: the sim moved ${(D.clock().t - c0.t).toFixed(2)} s in ${Math.round(cap / 1000)} s of wall time (paused ${D.clock().paused})` };
      await D.frames(1);
    }
    return { ok: true };
  } catch (e) { return { ok: false, error: `settle: ${String(e.message || e).split('\n')[0]}` }; }
}

/** A shot of the game window through the debug server. Names ending _<w>x<h> must have that size. */
async function shot(ctx, rawName) {
  const { page } = ctx;
  const name = rawName.replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (page.headless) return { ok: false, error: `shot ${name}: a headless run renders nothing (drop \`headless\` from the scenario)` };
  const file = path.resolve(ctx.shotsDir, `${name}.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    await page.client.call('shot', file);
  } catch (e) { return { ok: false, error: `shot ${name}: ${String(e.message || e).split('\n')[0]}` }; }
  ctx.shots.push(path.relative(ROOT, file));
  const { shotSizeProblem } = await import('./browser.mjs');
  const sized = shotSizeProblem(name, file);
  if (sized) return { ok: false, error: sized, file };
  return { ok: true, file };
}

/** The page-script globals the browser exposes (browser.mjs), for the shim. */
function scriptGlobals(ctx) {
  const { page } = ctx;
  return {
    __shot: async (name) => {
      if (page.headless) { (ctx.skippedShots ||= []).push(String(name)); return false; }
      const r = await shot(ctx, String(name));
      if (!r.ok) (ctx.problems ||= []).push(r.error);
      return r.ok;
    },
    __hostLoad: () => {
      const avg1 = os.loadavg()[0];
      const cores = os.cpus().length;
      return { avg1: Math.round(avg1 * 100) / 100, cores, perCore: Math.round((avg1 / cores) * 100) / 100, loaded: avg1 / cores > LOAD_PER_CORE_MAX };
    },
    // P2-108: the perf window for page scripts that measure a cost (harness/bin/perfwindow.mjs): the quiet limit, a wait for
    // it, the load now, the same-run reference value for this driver, the pair median and the clean verdict.
    __perfWindow: (() => {
      const cfg = perfWindowConfig();
      const key = refKey(page.client?.hello?.renderer?.driver);
      const quietRefMs = cfg.reference.quietFrameMs[key] ?? null;
      return {
        config: { quietLoad: cfg.quietLoad, scriptWaitMs: cfg.scriptWaitMs, maxRefRatio: cfg.maxRefRatio, pairs: cfg.pairs, dropLargest: cfg.dropLargest, refBallastN: cfg.reference.ballastN, refKey: key, quietRefMs },
        load: () => readLoad(),
        // marks the script's progress while it waits, so the step budget does not read the wait as a stall
        waitQuiet: (o = {}) => waitQuiet({ limit: cfg.quietLoad, waitMs: o.maxMs ?? cfg.scriptWaitMs, pollMs: Math.min(cfg.pollMs, 5000), onWait: (l, ms) => { const prev = page.win.__scriptProgress; page.win.__scriptProgress = { n: (prev?.n || 0) + 1, at: Date.now(), label: `waiting for a quiet window: load ${l} (limit ${cfg.quietLoad}), ${Math.round(ms / 1000)} s` }; } }),
        pairStats: (pairs) => pairStats(pairs, { drop: cfg.dropLargest }),
        pairText,
        verdict: (o = {}) => windowVerdict({ limit: cfg.quietLoad, maxRefRatio: cfg.maxRefRatio, quietRefMs, ...o }),
        judge: judgeCost,
        judgeRatio: (o = {}) => judgeRatio({ limit: cfg.quietLoad, ...o }),
        ratioMax: ROW_RATIO_MAX,
        text: windowText,
      };
    })(),
    __pageCpu: async () => null,
    __probeNoDebug: (opts) => probeNoDebug({ ...(opts || {}), binary: page.binary }),
    // P2-076 shimmer check (scenario shimmer_scan): the frame and triangle checks run here, on the files the game wrote
    __shimmer: async (cmd, a, b) => shimmerCall(cmd, a, b),
    __recStart: async () => { throw new Error('screen recording needs the web target (screencast.mjs)'); },
    __recStop: async () => null,
    __realInput: async () => { throw new Error('__realInput needs the web target; drive the game with debug.input'); },
    // P2-365: a zone of harness/data/zone_views.json, checked (tools/plots/zone_views.mjs loadZone): {ok, id, zone} or
    // {ok: false, reason}; the zone scripts (zone_views.js, zone_life.js, zone_people.js) read their views and rows here
    __zoneViews: (id) => JSON.parse(JSON.stringify(loadZone(String(id || ''), ROOT))),
    // P2-365: runs another page-side script of harness/verify/scripts with these params (a thin wrapper such as
    // golden_pd01_views.js calls zone_views.js with zone PD-01) and returns its result; the step's params come back after
    // P2-1141: also a milestone play script (harness/verify/milestones/<ID>.js) as a helper of a longer play, with
    // opts.data (a repo file, read as the step's `data`) as its window.__scriptData while it runs
    __runScript: async (rel, params = {}, opts = {}) => {
      const file = nestedScriptPath(rel);
      const prev = page.win.__scriptParams;
      const prevData = page.win.__scriptData;
      page.win.__scriptParams = JSON.parse(JSON.stringify(params || {}));
      if (opts && opts.data) page.win.__scriptData = JSON.parse(fs.readFileSync(path.resolve(ROOT, String(opts.data)), 'utf8'));
      try { return await evaluateIn(page.win, `(async () => {\n${fs.readFileSync(file, 'utf8')}\n})()`); } finally { page.win.__scriptParams = prev; page.win.__scriptData = prevData; }
    },
  };
}

/** P2-365: the file of a script `__runScript` may run: a .js file under harness/verify/scripts (or, P2-1141, a milestone
 * play script under harness/verify/milestones), else it throws. */
export function nestedScriptPath(rel, root = ROOT) {
  const dirs = [path.join(root, 'harness', 'verify', 'scripts'), path.join(root, 'harness', 'verify', 'milestones')];
  const file = path.resolve(root, String(rel || ''));
  if (!dirs.some((d) => file.startsWith(d + path.sep)) || !file.endsWith('.js') || !fs.existsSync(file)) throw new Error(`__runScript: ${rel} is not a script of harness/verify/scripts or harness/verify/milestones`);
  return file;
}

/** The shimmer check's file side for a script (tools/shimmer/scan.mjs, loaded on first use): dir, view, tris. */
async function shimmerCall(cmd, a, b) {
  const m = await import('../../tools/shimmer/scan.mjs');
  const dir = process.env.HARNESS_SHIMMER_DIR ? path.resolve(process.env.HARNESS_SHIMMER_DIR) : path.join(ROOT, 'harness', 'reports', 'shimmer', 'latest');
  if (cmd === 'dir') return dir;
  if (cmd === 'view') return m.analyzeView(a, { cropDir: path.join(dir, 'crops'), keep: process.env.HARNESS_SHIMMER_KEEP === 'all', ...(b || {}) });
  // HARNESS_SHIMMER_KEEP=1 keeps the triangle dumps for a closer look (=all the code frames too)
  const keep = ['1', 'all'].includes(process.env.HARNESS_SHIMMER_KEEP);
  if (cmd === 'tris') return m.analyzeDumpFile(a, { keep, ...(b || {}) });
  throw new Error(`__shimmer: unknown command ${cmd} (dir, view, tris)`);
}

async function runScript(ctx, step) {
  const { page } = ctx;
  if (!page.win || !page.game.debug) return { ok: false, error: `script ${step.script}: the game is not running` };
  try {
    Object.assign(page.win, scriptGlobals(ctx));
    if (step.data) {
      const readData = (f) => JSON.parse(fs.readFileSync(path.resolve(ROOT, f), 'utf8'));
      page.win.__scriptData = typeof step.data === 'string' ? readData(step.data) : Object.fromEntries(Object.entries(step.data).map(([k, f]) => [k, readData(f)]));
    }
    // `params`: a few plain values of the scenario for a script that several scenarios share (window.__scriptParams)
    page.win.__scriptParams = step.params ? JSON.parse(JSON.stringify(step.params)) : {};
    const lib = fs.readFileSync(path.join(ROOT, 'harness', 'verify', 'scripts', 'lib', 'sim.js'), 'utf8');
    const autoProgress = (step.timeout || 180000) >= AUTO_PROGRESS_MIN_MS;
    page.win.__scriptProgress = null;
    page.win.__scriptLog = null;
    page.win.__scriptAutoProgress = autoProgress;
    evaluateIn(page.win, `window.__sim = ${lib.replace(/^(\/\/.*\n)+/, '')};`);
    const src = fs.readFileSync(path.resolve(ROOT, step.script), 'utf8');
    const limit = step.timeout || 180000;
    const stallMs = step.stallMs || 90000;
    const run = Promise.resolve().then(() => evaluateIn(page.win, `(async () => {\n${src}\n})()`)).catch((e) => ({ ok: false, reason: String(e.message || e).split('\n')[0] }));
    const w = await waitWithBudget(page, run, { budgetMs: limit, stallMs, slowCap: step.slowCap || 3, markName: '__scriptProgress' });
    let v = w.done ? w.value : { ok: false, reason: `script timed out after ${w.ms} ms (budget ${limit} ms; ${w.why})` };
    if (v && v.ok === true && w.ms > limit && Array.isArray(v.log)) v.log.push(`[harness] ran ${w.ms} ms, past its ${limit} ms budget while making progress: a loaded machine`);
    if (v && v.ok === false && /^script timed out/.test(String(v.reason)) && Array.isArray(page.win.__scriptLog)) {
      const trail = page.win.__scriptLog.slice(-6).map((x) => String(x).slice(0, 400));
      if (trail.length) v = { ...v, reason: `${v.reason}; last log: ${trail.join(' || ')}`, log: trail };
    }
    // Results cross from the vm realm: copy them into plain node objects.
    v = v === undefined ? v : JSON.parse(JSON.stringify(v));
    if (page.asyncErrors.length && v && v.ok === true) v = { ...v, ok: false, reason: `a hook request failed: ${page.asyncErrors.join('; ')}` };
    if (ctx.skippedShots?.length && v && Array.isArray(v.log)) v.log.push(`[harness] headless run: ${ctx.skippedShots.length} script shot(s) skipped (${ctx.skippedShots.join(', ')})`);
    ctx.scriptResult = v;
    if (!v || v.ok !== true) return { ok: false, error: `script ${step.script}: ${(v && v.reason) || 'returned no ok'}`, value: v };
    return { ok: true, value: v };
  } catch (e) { return { ok: false, error: String(e.message || e).split('\n')[0] }; }
}
