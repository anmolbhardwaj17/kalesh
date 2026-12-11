#!/usr/bin/env node
// Verification. Builds the game, runs it (kit.config.json "target": godot runs the Godot game through godotdriver.mjs, web
// runs the page in Chromium through browser.mjs), runs scenarios, plays milestones with their play scripts.
//   node harness/bin/verify.mjs --quick            typecheck + tests + build + boot + quick scenario set (default)
//   node harness/bin/verify.mjs --milestone L03    build + boot + that milestone's play script (comma list allowed)
//   node harness/bin/verify.mjs --all              everything: checks, every scenario incl. perf, every milestone with a play script
//   node harness/bin/verify.mjs --only a,b*        typecheck + tests + build + boot + only the named scenarios (prefix* allowed)
//   --quick --dry [--changed a,b] prints the quick set and why each mapped scenario is in it, runs nothing
//   --all --dry (or --only a,b --dry) prints the run order (perf scenarios first and alone, the pool, the solo ones, milestones)
// Checks cache (P2-304, checkcache.mjs): a passing typecheck plus npm test is recorded in harness/reports/checks/<hash>.json
//   (hash of the code and the files the tests read); a later run of the same hash skips both and prints
//   "checks FRESH <hash> (passed <time>)". A failed run is never recorded. --checks ignores the cache and runs them.
// Options: --no-build (reuse the build), --no-checks (skip typecheck and tests), --checks (run them even when cached), --headed, --jobs N (pages side by side,
//   default 4 on web, 2 on godot), --repeat N (with --only: each scenario N times and a pass table; flakecheck.mjs drives it), --report <file>,
//   --shots <dir>, --query "a=1" (extra page params for milestone pages), --base-url <url> (test a served copy, no build)
// Writes harness/reports/latest.json (+ history/) and screenshots in harness/reports/shots/. Exit code 1 if not ok.
// Budgets (frame time, draw calls, triangles, GPU memory, load time) come from harness/verify/perf_budgets.json, which
// Phase 0 style discovery fills in (docs/GAME_HOOKS.md says what the game must expose for each number).
// Loaded machine (P2-309): a load time or frame time over its fail budget fails only in a quiet window (perfwindow.mjs:
// 1 minute load at or under kit.config.json perfWindow.quietLoad, and the reference frame for perf); otherwise it prints
// WARN with the load and "not judged", the scenario stays ok, and the line lands in report.unjudged (and the scenario's
// or boot's `unjudged`), which task.mjs gate refuses. Draw calls, triangles and GPU memory are judged at any load.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { PATHS, ROOT, R, readJSON, writeJSON, nowISO, parseArgs, git, treeHash, TREE_RULE, powerInfo, config } from './lib.mjs';
import { npmRun } from './browser.mjs';
import { loadDriver } from './driver.mjs';
import { farRingInputs } from './tileset.mjs';
import { bootWithRetry } from './bootretry.mjs';
import { coldBootLine, wantsWarmReboot } from './coldboot.mjs';
import { pickQuick, describePick, changedScenarioNames, useCommitFiles } from './quickset.mjs';
import { quickJobs, writeQuickJobs } from './ledger.mjs';
import { frameTimeGate, loadText, perfSummary, perfTable, repeatList, runOrder, drawCallsText } from './perfgate.mjs';
import { checkVerifyArgs, scenarioNames, milestoneIds, VERIFY_BOOLEANS } from './cliguard.mjs';
import { loadBudgets, judgeBudgets } from './perfbudget.mjs';
import { ballastPerf, measureBlank } from './ballast.mjs';
import { perfWindowConfig, readLoad, refKey, waitQuiet, windowText, windowVerdict } from './perfwindow.mjs';
import { judgeFence, otherGodots } from './fencewarn.mjs';

// The usage: the comment block at the top of this file (--help prints it; a wrong flag prints it up to the "Writes" line).
const HEADER = (() => {
  const lines = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1);
  const end = lines.findIndex((l) => !l.startsWith('//'));
  return lines.slice(0, end < 0 ? lines.length : end).map((l) => l.replace(/^\/\/ ?/, ''));
})();
const USAGE = HEADER.slice(0, Math.max(1, HEADER.findIndex((l) => l.startsWith('Writes')))).join('\n');
if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log(HEADER.join('\n')); process.exit(0); }
const args = parseArgs(process.argv.slice(2), { booleans: VERIFY_BOOLEANS });
{
  const chk = checkVerifyArgs(args, { scenarios: scenarioNames(ROOT), milestones: milestoneIds(ROOT), usage: USAGE });
  if (chk.exit !== null) { console.log(chk.text); process.exit(chk.exit); }
}
const CFG = config();
// The driver of the target (driver.mjs): launch, openPage, waitReady, debugCall, runStep for Godot or the browser.
const DRV = await loadDriver(CFG);
const { startServer, launch, openPage, waitReady, debugCall, runStep } = DRV;
const GODOT = DRV.kind === 'godot';
const BUDGETS = loadBudgets();
const mode = args.all ? 'all' : args.milestone ? 'milestone' : args.only ? 'only' : 'quick';
const onlyPats = args.only ? String(args.only).split(',').map((x) => x.trim()).filter(Boolean) : null;
const picked = (name) => !onlyPats || onlyPats.some((p) => (p.endsWith('*') ? name.startsWith(p.slice(0, -1)) : name === p));
const REPEAT = Math.max(0, Number(args.repeat || 0) | 0);
const FC_DIR = path.join(ROOT, 'harness', 'reports', 'flakecheck');
const REPORT_OUT = args.report ? path.resolve(String(args.report)) : REPEAT ? path.join(FC_DIR, 'last.json') : PATHS.reportLatest;
const shotsDir = args.shots ? path.resolve(String(args.shots)) : REPEAT ? path.join(FC_DIR, 'shots') : PATHS.shots;
const JOBS = Math.max(1, Number(args.jobs || process.env.HARNESS_JOBS || (GODOT ? 2 : 4)) | 0);
const TIMINGS_FILE = path.join(path.dirname(PATHS.reportLatest), 'timings.json');
const SCEN_FILE = path.join(ROOT, 'harness', 'verify', 'scenarios.json');
const report = { mode, driver: DRV.kind, ok: false, startedAt: nowISO(), finishedAt: null, commit: git('rev-parse --short HEAD') || null, gl: null, budgets: BUDGETS.source, checks: {}, boot: null, consoleErrors: [], warnings: [], failedRequests: [], scenarios: {}, milestones: {}, failReason: null };
if (mode === 'quick' || mode === 'all') { report.tree = treeHash(); report.treeRule = TREE_RULE; }
const fail = (why) => { if (!report.failReason) report.failReason = why; };

const quickCandidate = (s) => !s.allOnly || s.quickMapped === true;

let quickChanged = [];
/** --quick: the core set plus the scenarios mapped to the changed files (harness/verify/quick.json, quickset.mjs). */
function quickPick(all, list) {
  const q = readJSON(path.join(ROOT, 'harness', 'verify', 'quick.json'), { core: [], areas: [] });
  let changed = [];
  let changedScenarios = [];
  const simulated = typeof args.changed === 'string';
  if (simulated) changed = args.changed.split(',').map((x) => x.trim()).filter(Boolean);
  else {
    try { changed = execSync('git status --porcelain --untracked-files=all', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop()); } catch { /* not a git tree */ }
  }
  // A clean tree (a verifier's snapshot of the builder's commit) maps the last commit's files instead.
  let base = 'HEAD';
  if (!simulated && useCommitFiles(changed)) {
    try {
      const files = execSync('git show --name-only --pretty=format: HEAD', { cwd: ROOT, encoding: 'utf8' }).split('\n').map((x) => x.trim()).filter(Boolean);
      if (files.length) { console.log(`quick: no mappable change in the tree; mapping the last commit's ${files.length} files`); changed = files; base = 'HEAD~1'; }
    } catch { /* no git or no parent */ }
  }
  if (changed.includes('harness/verify/scenarios.json')) {
    try {
      const head = JSON.parse(execSync(`git show ${base}:harness/verify/scenarios.json`, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] })).scenarios || [];
      changedScenarios = changedScenarioNames(head, all);
    } catch { /* new file or no git */ }
  }
  quickChanged = changed;
  const r = pickQuick({ quick: q, all, list, changed, changedScenarios, timings: readJSON(TIMINGS_FILE, {}), jobs: JOBS });
  report.quickSet = { core: r.core.length, changedFiles: changed.length, mappedFiles: r.mappedFiles, picked: r.picked.length, of: list.length, cap: r.cap, extras: r.extras, capped: r.capped, estSec: r.estSec, ...(simulated ? { simulated: true, changed } : {}) };
  for (const l of describePick(r, { of: list.length, changedCount: changed.length, jobs: JOBS })) console.log(l);
  return r.picked;
}

function pickScenarios() {
  const all = readJSON(SCEN_FILE, { scenarios: [] }).scenarios || [];
  const mapped = mode === 'quick' && !args.full;
  let list = all.filter((s) => (mode === 'all' || mode === 'only' || (mapped ? quickCandidate(s) : !s.allOnly)) && picked(s.name));
  if (mapped) list = quickPick(all, list);
  if (mapped) { const lv = ledgerViews(all); if (lv) list = [...list, lv]; }
  return list;
}

// P2-133: the permanent views of the owner complaints (the complaint ledger) that the changed files touch are re-shot
// inside this one quick run, as the ledger_views scenario, capped at the ledger's quick.maxSec (5 minutes).
function ledgerViews(all) {
  const sc = all.find((s) => s.name === 'ledger_views');
  if (!sc) return null;
  let r;
  try { r = quickJobs(quickChanged); } catch (e) { console.log(`ledger views: skipped (${e.message})`); return null; }
  const { pick, jobs } = r;
  report.ledgerViews = { views: pick.views.length, estSec: pick.estSec, capSec: pick.capSec, trimmed: pick.trimmed, skippedFiles: pick.skipped, mappedFiles: pick.files };
  if (!jobs.length) { console.log(`ledger views: 0 (${pick.files} of ${quickChanged.length} changed files can touch a permanent view; none does): 0 s added`); return null; }
  console.log(`ledger views: ${jobs.length} permanent views, about ${pick.estSec} s added (cap ${pick.capSec} s)${pick.trimmed.length ? `; trimmed ${pick.trimmed.length}: ${pick.trimmed.join(', ')}` : ''}`);
  if (!args.dry) writeQuickJobs(jobs);
  return sc;
}

function milestoneList() {
  if (mode === 'milestone') return String(args.milestone).split(',').map((s) => s.trim()).filter(Boolean);
  if (mode !== 'all') return [];
  return milestoneIds(ROOT);
}

// perf scenarios measure in --all and --only; --quick measures only those marked `perfQuick: true` (keep one cheap one).
const measuresPerf = (sc) => !!(sc.perf && (mode === 'all' || mode === 'only' || sc.perfQuick === true));
const runsAlone = (sc) => measuresPerf(sc) || sc.solo === true;
const orderOf = (list) => runOrder(list, { measures: measuresPerf, solo: runsAlone });
// P2-108: scenarios that measure perf (frame time, or a GPU cost script marked `perfWindow: true`) wait for a quiet machine
// before the game boots (harness/bin/perfwindow.mjs; --quick waits at most a minute) and are judged only when clean.
const PERF_WINDOW = perfWindowConfig();
const needsWindow = (sc) => measuresPerf(sc) || sc.perfWindow === true;

if (args.dry) {
  if (mode === 'quick') { console.log(pickScenarios().map((s) => s.name).join(' ')); process.exit(0); }
  const o = orderOf(pickScenarios());
  console.log(`verify ${mode} --dry: run order`);
  console.log(`  1. perf, alone and first (${o.perf.length}): ${o.perf.map((s) => s.name).join(' ') || '-'}`);
  console.log(`  2. pool, ${JOBS} page(s) side by side (${o.pool.length}): ${o.pool.map((s) => s.name).join(' ') || '-'}`);
  console.log(`  3. alone after the pool (${o.after.length}): ${o.after.map((s) => s.name).join(' ') || '-'}`);
  const ms = milestoneList();
  if (ms.length) console.log(`  4. milestones, one at a time (${ms.length}): ${ms.join(' ')}`);
  process.exit(0);
}

function pageUrl(base, { quality, query = '', lockstep } = {}) {
  const q = [CFG.pageQuery, quality ? `quality=${encodeURIComponent(quality)}` : '', lockstep ? 'lockstep=1' : '', String(query || '').replace(/^[?&]+/, ''), String(process.env.HARNESS_QUERY || '').replace(/^[?&]+/, '')].filter(Boolean).join('&');
  return `${base}index.html${q ? `?${q}` : ''}`;
}

async function freshPage(browser, base, opts = {}) {
  // Godot: a fresh game run with the scenario's game args (godotdriver.mjs specArgs); web: the page URL with its params.
  const target = GODOT ? { quality: opts.quality, query: opts.query, lockstep: opts.lockstep, headless: opts.headless, quitAfter: opts.quitAfter } : pageUrl(base, opts);
  const open = () => openPage(browser, target, { dpr: opts.dpr || 1, width: opts.viewport?.[0], height: opts.viewport?.[1] });
  // P2-216: a boot whose main thread hangs (the snapshots stop before ready) is sampled and booted once more, with the
  // reason printed and kept on the result (bootRetry), so the flake stays visible and the scenario still runs.
  return bootWithRetry(DRV, open, { label: opts.label || 'page', noRetry: !!opts.noRetry });
}

/** A boot retry as a report line (report.bootRetries) and a warning. */
function noteBootRetry(name, r) {
  if (!r) return;
  (report.bootRetries ||= []).push({ name, ...r });
  report.warnings.push(`${name}: boot retried once (${r.reason})`);
}

function absorb(log) {
  report.consoleErrors.push(...log.errors);
  report.warnings.push(...log.warnings.slice(0, 20));
  report.failedRequests.push(...log.failedRequests.slice(0, 20));
}

const ballastCache = {};

/** One perf window (debug.perf(ms), docs/GAME_HOOKS.md) with the machine load around it. */
async function measurePerf(ctx, ms, quiet = null) {
  const before = os.loadavg()[0];
  const r = await runStep(ctx, { perf: ms });
  // Godot: the window is capped at 120 fps, so a plain gpuMs is the idle frame. Add the ballast cost (perf.gpuCost, the GPU
  // number perfgate.mjs judges) from a second window with the GPU kept busy; the plain window stays for CPU, fps and counts.
  if (r.ok && ctx.perf && GODOT && ctx.page.client) ctx.perf = await ballastPerf(ctx.page.client, ctx.perf, { windowMs: ms, cache: ballastCache, key: String(ctx.page.client.hello?.renderer?.driver || 'default') });
  if (r.ok && ctx.perf) {
    const after = os.loadavg()[0];
    ctx.perf.load = { avg1: Math.round(Math.max(before, after) * 100) / 100, cores: os.cpus().length };
    // P2-108: the same-run reference (the ballast alone at a fixed size) and the clean verdict of this window
    let refMs = null;
    if (GODOT && ctx.page.client) {
      try { refMs = (await measureBlank(ctx.page.client, PERF_WINDOW.reference.ballastN)).frameMs?.p50 ?? null; } catch { refMs = null; }
    }
    const key = refKey(ctx.page.client?.hello?.renderer?.driver);
    const v = windowVerdict({ loads: [quiet?.load, before, after, readLoad()], limit: PERF_WINDOW.quietLoad, refMs, quietRefMs: PERF_WINDOW.reference.quietFrameMs[key] ?? null, maxRefRatio: PERF_WINDOW.maxRefRatio });
    ctx.perf.window = { ...v, refKey: key, loadStart: quiet?.loadStart ?? null, waitedMs: quiet?.waitedMs ?? 0, forced: quiet?.forced ?? false, costShareOfRef: refMs && ctx.perf.gpuCost?.ms != null ? Math.round((ctx.perf.gpuCost.ms / refMs) * 10000) / 10000 : null };
    // HARNESS_PERF_STRICT=1: the GPU timer p95 over the fail budget fails on its own (perfgate.mjs).
    ctx.perf.strict = process.env.HARNESS_PERF_STRICT === '1';
  }
  return r;
}

/** P2-309: the load window of a boot, from the load read before it and after ready (no reference frame there). */
function bootWindow(loads) { return windowVerdict({ loads, limit: PERF_WINDOW.quietLoad }); }

/** P2-309: lines over budget in a loaded window: on the result (`unjudged`) and in report.unjudged, which the gate refuses. */
function noteUnjudged(res, name, lines) {
  if (!lines?.length) return;
  res.unjudged = [...(res.unjudged || []), ...lines];
  (report.unjudged ||= []).push(...lines.map((l) => `${name}: ${l}`));
}

/**
 * P2-759: the Metal fence timeout of a loaded run (fencewarn.mjs) is a counted load warning; the run (scenario or
 * milestone) is run once more, since a frame past the timeout may draw from buffers the GPU still reads.
 */
function judgeRunFence(name, log, loads) {
  const f = judgeFence(log, { loads: [...loads, readLoad()], others: otherGodots(), quietLoad: PERF_WINDOW.quietLoad });
  if (f) console.log(`  ${name}: ${f.line}`);
  return f;
}
function noteFence(name, f, rerun) {
  if (!f?.loaded) return;
  (report.loadWarnings ||= []).push({ name, count: f.count, load: f.load, others: f.others, rerun });
  report.warnings.push(`${name}: ${f.line}${rerun ? ', run once more' : ''}`);
}
async function withFenceRerun(name, once) {
  const first = await once();
  const r = first.res;
  if (!(r.ok && r.fence?.loaded)) { noteFence(name, r.fence, false); return first; }
  noteFence(name, r.fence, true);
  console.log(`  ${name}: run once more after the fence timeout under load`);
  const again = await once();
  again.res.fenceFirst = r.fence;
  noteFence(name, again.res.fence, false);
  return again;
}

async function runScenario(browser, base, sc, solo) { return withFenceRerun(sc.name, () => runScenarioOnce(browser, base, sc, solo)); }

async function runScenarioOnce(browser, base, sc, solo) {
  const t0 = Date.now();
  let quiet = null;
  if (needsWindow(sc)) {
    const waitMs = mode === 'quick' ? Math.min(PERF_WINDOW.waitMs, 60000) : PERF_WINDOW.waitMs;
    let told = false;
    quiet = await waitQuiet({ limit: PERF_WINDOW.quietLoad, waitMs, pollMs: PERF_WINDOW.pollMs, onWait: (l, w) => { if (!told || w % 60000 < PERF_WINDOW.pollMs) console.log(`  perf window ${sc.name}: load ${l} over ${PERF_WINDOW.quietLoad}, waiting (${Math.round(w / 1000)} s of ${Math.round(waitMs / 1000)} s)`); told = true; } });
    console.log(`  perf window ${sc.name}: ${windowText(quiet)}`);
  }
  // the game quits on its own after a number of frames (godotdriver.mjs QUIT_AFTER, a safety net): a scenario whose steps
  // may take longer than that cap gets a cap from its own step budgets, at 240 frames a second (P2-192: grey_structures
  // ended at 25 minutes with 'not connected', 216000 frames at 145 fps)
  const budgetS = (sc.steps || []).reduce((n, st) => n + (Number(st.timeout) || 0), 0) / 1000;
  const loadBefore = readLoad();
  const { page, log, ready, loadMs, bootRetry } = await freshPage(browser, base, { label: sc.name, quality: sc.quality, query: sc.query, dpr: sc.dpr, viewport: sc.viewport, lockstep: sc.lockstep, headless: GODOT && sc.headless === true, quitAfter: Math.ceil(budgetS * 240) });
  noteBootRetry(sc.name, bootRetry);
  // P2-309: the load time is judged only when the machine was quiet while the game booted (perfwindow.mjs)
  const loadWin = bootWindow([loadBefore, readLoad()]);
  const ctx = { page, shotsDir: sc.baseName ? path.join(shotsDir, `r${sc.name.split('#').pop()}`) : shotsDir, shots: [], perf: null };
  const res = { ok: true, shots: ctx.shots, errors: [], loadMs, ...(bootRetry ? { bootRetry } : {}) };
  if (!ready.ok) { res.ok = false; res.errors.push(ready.reason); }
  else {
    for (const step of sc.steps || []) {
      const r = await runStep(ctx, step);
      if (!r.ok) { res.ok = false; res.errors.push(r.error); break; }
    }
    if (ctx.scriptResult) {
      res.script = { ok: ctx.scriptResult.ok, reason: ctx.scriptResult.reason || null, log: ctx.scriptResult.log || null };
      if (ctx.scriptResult.metrics) res.metrics = ctx.scriptResult.metrics;
      if (ctx.scriptResult.summary) res.summary = ctx.scriptResult.summary;
      // P2-108: a cost script's perf window (city_buildings_busiest.js): clean or not, with the load and the reference
      const pw = ctx.scriptResult.summary?.perfWindow;
      if (pw) res.perfWindow = { clean: pw.clean !== false, quiet, limit: pw.limit, poses: pw.poses || {}, notJudged: ctx.scriptResult.summary?.notJudged || [] };
    }
    if (res.ok && measuresPerf(sc) && GODOT && sc.headless) { res.ok = false; res.errors.push('perf: a headless scenario has no frame times (drop `headless`)'); }
    if (res.ok && measuresPerf(sc)) {
      const power = powerInfo();
      const r = await measurePerf(ctx, sc.perfMs || BUDGETS.windowMs, quiet);
      if (r.ok) {
        res.perf = ctx.perf;
        // A fail is measured once more before it counts (a stray background job can spike one window).
        if (!report.gl.software && frameTimeGate(res.perf, BUDGETS.gateOpts).level === 'fail') {
          const first = frameTimeGate(res.perf, BUDGETS.gateOpts).p95;
          const again = await measurePerf(ctx, sc.perfMs || BUDGETS.windowMs, quiet);
          if (again.ok) { res.perf = ctx.perf; res.perf.firstP95Ms = first; }
        }
        res.perf.power = power;
      } else res.errors.push(`perf: ${r.error} (the game must expose debug.perf(ms), docs/GAME_HOOKS.md)`);
    }
  }
  // Closed before the error check: a Godot run's last output lines (and error events) land in the log on close.
  await page.close();
  const fence = judgeRunFence(sc.name, log, [loadBefore]);
  if (fence) res.fence = { count: fence.count, load: fence.load, others: fence.others, loaded: fence.loaded, line: fence.line };
  if (ctx.problems?.length) { res.ok = false; res.errors.push(...ctx.problems.slice(0, 3)); }
  if (log.errors.length) { res.ok = false; res.errors.push(`${log.errors.length} console error(s)`); }
  // Budgets (perf_budgets.json): frame time, draw calls, triangles, GPU memory, per quality preset; load time on every page.
  const b = judgeBudgets({ perf: res.perf, loadMs: res.loadMs, quality: sc.quality, budgets: BUDGETS, software: !!report.gl?.software, scenario: sc, windows: { load: loadWin, frame: res.perf?.window || null } });
  for (const w of b.warnings) report.warnings.push(`${sc.name}: ${w}`);
  if (b.fails.length) { res.ok = false; res.errors.push(...b.fails); }
  noteUnjudged(res, sc.name, b.unjudged);
  if (res.perf?.window) res.perfWindow = { clean: res.perf.window.clean, quiet, limit: res.perf.window.limit, poses: { frame: res.perf.window }, notJudged: res.perf.window.clean ? [] : [`frame time not judged: ${res.perf.window.reasons.join('; ')}`] };
  if (res.perfWindow && !res.perfWindow.clean) {
    (report.perfNotClean ||= []).push(sc.name);
    const why = res.perfWindow.notJudged[0] || 'not a quiet window';
    report.warnings.push(`${sc.name}: perf not judged (not a quiet window): ${why}`);
  }
  if (res.perf) Object.assign(res.perf, { judged: !report.gl.software, frameGate: b.frame?.level ?? null, frameP95Ms: b.frame?.p95 ?? null, sceneKind: b.sceneKind });
  if (!res.ok) fail(`scenario ${sc.name}: ${res.errors[0]}`);
  res.ms = Date.now() - t0;
  res.parallel = !solo;
  console.log(`  scenario ${sc.name}: ${res.ok ? 'ok' : 'FAIL ' + res.errors.join('; ')}${res.perf ? ` (p95 ${b.frame?.p95 != null ? b.frame.p95.toFixed(1) : '-'} ms, ${res.perf.avgFps != null ? res.perf.avgFps.toFixed(1) : '-'} fps, ${drawCallsText(res.perf)}, ${res.perf.triangles != null ? Math.round(res.perf.triangles / 1000) + 'k' : '-'} tris, ${loadText(res.perf)})` : ''}`);
  for (const w of b.warnings) console.log(`    WARN ${w}`);
  if (res.perfWindow) {
    for (const [id, w] of Object.entries(res.perfWindow.poses)) console.log(`    perf window ${id}: ${w.costMs != null ? `cost ${w.costMs.toFixed(3)} ms${w.budgetMs != null ? ` (budget ${w.budgetMs})` : ''}${w.spread != null ? `, spread ${w.spread.toFixed(2)}` : ''}, ` : ''}${windowText(w)}${w.costShareOfRef != null ? `, cost / ref ${w.costShareOfRef}` : ''}`);
    if (!res.perfWindow.clean) console.log(`    NOT CLEAN: the budget is not judged (${res.perfWindow.notJudged.join('; ') || 'not a quiet window'})`);
  }
  // P2-464: a script's own result lines (platform_row_cost.js: both rows, the ratio, the load, the street target)
  for (const l of Array.isArray(res.summary?.printLines) ? res.summary.printLines.slice(0, 6) : []) console.log(`    ${l}`);
  return { res, log };
}

async function runScenarios(browser, base) {
  let list = pickScenarios();
  if (onlyPats && !list.length) fail(`--only matched no scenario: ${onlyPats.join(',')}`);
  if (REPEAT) list = repeatList(list, REPEAT); // perf and solo scenarios too (P1-040), still one at a time
  const hints = readJSON(TIMINGS_FILE, {});
  const done = new Map();
  // P2-692: a scenario that needs the far ring (`needs: ["farRing"]`) checks the files of the world its query boots
  // first (tileset.mjs farRingInputs): a missing or stale far mesh set is a named input failure, before any lock or boot
  const noLog = () => ({ errors: [], warnings: [], failedRequests: [] });
  for (const sc of list) {
    if (!(sc.needs || []).includes('farRing')) continue;
    const far = farRingInputs(ROOT, sc.query);
    console.log(`  inputs ${sc.name}: ${far.ok ? 'ok' : 'FAIL'}, ${far.reason}`);
    if (far.ok) continue;
    const res = { ok: false, shots: [], errors: [`inputs: no far ring in this world: ${far.reason}`], inputs: { farRing: far }, ms: 0 };
    done.set(sc.name, { res, log: noLog() });
    fail(`scenario ${sc.name}: ${res.errors[0]}`);
  }
  const { perf, pool, after } = orderOf(list.filter((sc) => !done.has(sc.name)));
  if (perf.length) console.log(`  perf first, alone (${perf.length}): ${perf.map((s) => s.name).join(' ')}`);
  // P2-513: a cost measure holds every heavy lock slot, so no other heavy check shares the machine while it measures
  const alone = perf.length ? await (await import('./heavylock.mjs')).exclusive(`verify perf ${perf.map((s) => s.name).join(',').slice(0, 60)}`) : null;
  for (const sc of perf) done.set(sc.name, await runScenario(browser, base, sc, true));
  alone?.();
  const hint = (s) => hints[s.baseName || s.name] || 0;
  const round = (s) => (s.baseName ? Number(s.name.split('#').pop()) : 0);
  const queue = pool.map((s, i) => ({ s, i })).sort((a, b) => round(a.s) - round(b.s) || hint(b.s) - hint(a.s) || a.i - b.i);
  const jobs = Math.min(JOBS, queue.length);
  const worker = async () => { while (queue.length) { const { s } = queue.shift(); done.set(s.name, await runScenario(browser, base, s, jobs <= 1)); } };
  await Promise.all(Array.from({ length: jobs }, worker));
  for (const sc of after) done.set(sc.name, await runScenario(browser, base, sc, true));
  for (const sc of list) { const d = done.get(sc.name); if (!d) continue; absorb(d.log); report.scenarios[sc.name] = d.res; }
  if (!REPEAT) try { const t = { ...hints }; for (const [n, d] of done) if (!d.res.inputs) t[n] = d.res.ms; writeJSON(TIMINGS_FILE, t); } catch { /* optional */ }
}

/** A milestone run: a fresh page, then its play script (harness/verify/milestones/<id>.js) with a long budget. */
async function runMilestone(browser, base, id) {
  const { res, log } = await withFenceRerun(id, () => runMilestoneOnce(browser, base, id));
  absorb(log);
  report.milestones[id] = res;
  if (!res.ok) fail(`${CFG.milestoneWord} ${id}: ${res.reason}`);
  console.log(`  ${CFG.milestoneWord} ${id}: ${res.ok ? 'ok' : 'FAIL ' + res.reason} (${Math.round(res.ms / 1000)} s)`);
}

async function runMilestoneOnce(browser, base, id) {
  const t0 = Date.now();
  const loadBefore = readLoad();
  const meta = (readJSON(PATHS.milestones, { milestones: [] }).milestones || []).find((m) => m.id === id) || {};
  // P2-1076: a milestone may name its own page params (milestones.json `query`, e.g. M01's spawn pin at the stand)
  const query = [typeof meta.query === 'string' ? meta.query : '', typeof args.query === 'string' ? args.query : ''].filter(Boolean).join('&');
  // P2-1125: and its own viewport (milestones.json `viewport` [w, h], e.g. M01's HUD at 1920x1080)
  const viewport = Array.isArray(meta.viewport) && meta.viewport.length === 2 ? meta.viewport : undefined;
  const { page, log, ready, loadMs, bootRetry } = await freshPage(browser, base, { label: id, query, viewport });
  noteBootRetry(id, bootRetry);
  const res = { ok: false, ms: 0, reason: null, shots: [], loadMs };
  const ctx = { page, shotsDir, shots: res.shots, perf: null };
  try {
    if (!ready.ok) throw new Error(ready.reason);
    await runStep(ctx, { shot: `${id}_start` });
    const script = path.join(CFG.milestoneScripts, `${id}.js`);
    const r = await runStep(ctx, { script, timeout: Number(meta.budgetMs || 300000), data: meta.data || undefined });
    const v = ctx.scriptResult || {};
    res.ok = r.ok; res.reason = r.ok ? null : r.error; res.log = Array.isArray(v.log) ? v.log.slice(-30) : null;
    if (v.summary) res.summary = v.summary;
    await runStep(ctx, { shot: `${id}_end` });
  } catch (e) {
    res.ok = false; res.reason = String(e.message || e);
    try { await runStep(ctx, { shot: `${id}_error` }); } catch { /* ignore */ }
  }
  await page.close();
  const fence = judgeRunFence(id, log, [loadBefore]);
  if (fence) res.fence = { count: fence.count, load: fence.load, others: fence.others, loaded: fence.loaded, line: fence.line };
  if (ctx.problems?.length) { res.ok = false; res.reason = res.reason || ctx.problems[0]; }
  res.consoleErrors = log.errors.length;
  if (log.errors.length) { res.ok = false; res.reason = res.reason || `${log.errors.length} console error(s)`; }
  res.ms = Date.now() - t0;
  return { res, log };
}

async function main() {
  await (await import('./heavylock.mjs')).acquire(`verify ${mode}${mode === 'milestone' ? ' ' + args.milestone : ''}${mode === 'only' ? ' ' + onlyPats.join(',').slice(0, 60) : ''}`);
  fs.mkdirSync(shotsDir, { recursive: true });
  console.log(`verify ${mode}${mode === 'milestone' ? ' ' + args.milestone : ''}${mode === 'only' ? ' ' + onlyPats.join(',') : ''}`);
  const BASE_URL = typeof args['base-url'] === 'string' ? String(args['base-url']).replace(/\/?$/, '/') : null;
  const steps = BASE_URL ? [] : mode === 'milestone' || args['no-checks'] ? ['build'] : ['typecheck', 'test', 'build'];
  if (args['no-build'] && steps.includes('build')) steps.splice(steps.indexOf('build'), 1);
  // P2-304: typecheck and npm test once per code state (checkcache.mjs); every failing step is reported, the first one fails the run.
  const { runChecks } = await import('./checkcache.mjs');
  runChecks({ steps, force: !!args.checks, run: npmRun, report, commit: report.commit, timeoutFor: (s) => (s === 'test' ? { timeoutMs: 1200000 } : {}) });
  for (const s of steps) {
    const r = report.checks[s];
    if (!r) continue;
    if (!r.ran && s === 'build') fail('package.json has no "build" script');
    if (r.ran && !r.ok) fail(`${s} failed:\n${r.tail}`);
  }
  // Godot: the build is the headless import, which fills the import folder (kit.config.json buildDir, game/.godot).
  const built = GODOT ? R(CFG.buildDir) : R(CFG.buildDir, 'index.html');
  if (!BASE_URL && !report.failReason && !fs.existsSync(built)) fail(`${path.relative(ROOT, built)} does not exist after the build`);
  if (report.failReason) return;
  const server = BASE_URL ? { url: BASE_URL, close: async () => undefined } : await startServer();
  let browser;
  try {
    const l = await launch({ headed: !!args.headed });
    browser = l.browser; report.gl = l.gl; report.perfJudged = !l.gl.software;
    if (!GODOT) console.log(`  webgl: ${l.gl.renderer}${l.gl.software ? ' (software: perf not judged)' : ''}`);
    // Boot: the page loads and window.__game.ready turns true. Its load time is judged against the budget.
    let bootLoad0 = readLoad();
    let { page, log, ready, loadMs, bootRetry } = await freshPage(browser, server.url, { label: 'boot' });
    noteBootRetry('boot', bootRetry);
    let bootWin = bootWindow([bootLoad0, readLoad()]);
    // P2-1062 (coldboot.mjs): a first boot that fails only its load time budget is booted once more and the warm boot judged
    let coldMs = null;
    const first = judgeBudgets({ loadMs, budgets: BUDGETS, software: !!l.gl.software, windows: { load: bootWin } });
    if (wantsWarmReboot({ readyOk: ready.ok, fails: first.fails })) {
      coldMs = loadMs;
      console.log(`  boot: cold first boot ${coldMs} ms (${first.fails[0]}), booting once more`);
      await page.close();
      absorb(log);
      bootLoad0 = readLoad();
      ({ page, log, ready, loadMs, bootRetry } = await freshPage(browser, server.url, { label: 'boot' }));
      noteBootRetry('boot', bootRetry);
      bootWin = bootWindow([bootLoad0, readLoad()]);
      report.warnings.push(coldBootLine(coldMs, loadMs, BUDGETS.loadMs?.fail));
    }
    report.boot = { ok: ready.ok, ms: loadMs, reason: ready.reason || null, ...(coldMs != null ? { coldMs } : {}) };
    const ctx = { page, shotsDir, shots: [], perf: null };
    await runStep(ctx, { shot: 'boot' });
    report.boot.shots = ctx.shots;
    if (ready.ok) {
      const st = await debugCall(page, 'state', [], 10000);
      report.boot.state = st.ok ? st.value : st.error;
      report.version = await page.evaluate(() => window.__game && window.__game.version).catch(() => null);
    }
    const bb = judgeBudgets({ loadMs, budgets: BUDGETS, software: !!l.gl.software, windows: { load: bootWin } });
    for (const w of bb.warnings) report.warnings.push(`boot: ${w}`);
    if (bb.fails.length) { report.boot.ok = false; report.boot.reason = bb.fails[0]; }
    noteUnjudged(report.boot, 'boot', bb.unjudged);
    for (const w of bb.unjudged) console.log(`  WARN boot ${w}`);
    await page.close();
    absorb(log);
    if (log.errors.length && report.boot.ok) { report.boot.ok = false; report.boot.reason = `${log.errors.length} console error(s), first: ${log.errors[0].text}`; }
    if (GODOT) console.log(`  driver: godot, ${l.gl.renderer}`);
    console.log(`  boot: ${report.boot.ok ? 'ok' : 'FAIL ' + report.boot.reason} (${loadMs} ms to ready)`);
    if (!report.boot.ok) { fail(`boot: ${report.boot.reason}`); return; }
    if (mode !== 'milestone') await runScenarios(browser, server.url);
    const ms = milestoneList();
    if (mode === 'all') report.milestonesExpected = ms;
    for (const id of ms) await runMilestone(browser, server.url, id);
  } catch (e) {
    fail(String(e.message || e));
  } finally {
    try { await browser?.close(); } catch { /* ignore */ }
    await server.close();
  }
}

function printRepeat() {
  const by = new Map();
  for (const [n, r] of Object.entries(report.scenarios)) {
    const base = n.split('#')[0];
    const row = by.get(base) || { runs: 0, pass: 0, reasons: new Map(), ms: [] };
    row.runs++; if (r.ok) row.pass++; else { const k = String(r.errors?.[0] ?? 'failed').slice(0, 160); row.reasons.set(k, (row.reasons.get(k) || 0) + 1); }
    row.ms.push(r.ms || 0); by.set(base, row);
  }
  report.repeat = { runs: REPEAT, jobs: JOBS, table: Object.fromEntries([...by].map(([n, r]) => [n, { pass: r.pass, runs: r.runs, reasons: Object.fromEntries(r.reasons), msMax: Math.max(...r.ms) }])) };
  console.log(`\n  FLAKECHECK (${REPEAT} runs each, --jobs ${JOBS})`);
  for (const [n, r] of by) {
    console.log(`    ${n.padEnd(28)} ${`${r.pass}/${r.runs}`.padEnd(6)} ${(Math.max(...r.ms) / 1000).toFixed(1)} s${r.pass < r.runs ? '  FLAKY' : ''}`);
    for (const [why, c] of r.reasons) console.log(`      ${c}x ${why}`);
  }
}

function finish() {
  const rows = Object.entries(report.scenarios).filter(([, r]) => r?.perf).map(([name, r]) => ({ name, perf: r.perf }));
  if (rows.length) {
    report.perfSummary = Object.fromEntries(rows.map(({ name, perf }) => [name, perfSummary(perf)]));
    console.log(`\n  FRAME TIME (ms; budgets from ${BUDGETS.source}: p95 warn ${BUDGETS.frameMsWarn}, fail ${BUDGETS.frameMsFail})`);
    for (const l of perfTable(rows)) console.log(l);
  }
  if (report.perfNotClean?.length) console.log(`\n  PERF NOT JUDGED (not a quiet window, limit load ${PERF_WINDOW.quietLoad}): ${report.perfNotClean.join(' ')}`);
  if (report.unjudged?.length) {
    console.log(`\n  UNJUDGED (over budget in a loaded window, limit load ${PERF_WINDOW.quietLoad}; a phase gate refuses them until a quiet rerun):`);
    for (const l of report.unjudged) console.log(`    WARN ${l}`);
  }
  if (REPEAT) printRepeat();
  if (report.consoleErrors.length) fail(`${report.consoleErrors.length} console error(s), first: ${report.consoleErrors[0].text}`);
  report.ok = !report.failReason;
  report.finishedAt = nowISO();
  report.durationMs = Date.parse(report.finishedAt) - Date.parse(report.startedAt);
  report.consoleErrors = report.consoleErrors.slice(0, 50);
  report.failedRequests = [...new Set(report.failedRequests)].slice(0, 30);
  writeJSON(REPORT_OUT, report);
  const nM = Object.keys(report.milestones).length;
  const okM = Object.values(report.milestones).filter((m) => m.ok).length;
  if (REPORT_OUT === PATHS.reportLatest) {
    fs.mkdirSync(PATHS.reportHistory, { recursive: true });
    writeJSON(path.join(PATHS.reportHistory, `${report.finishedAt.replace(/[:.]/g, '-')}-${mode}.json`), report);
    const hist = fs.readdirSync(PATHS.reportHistory).sort();
    for (const f of hist.slice(0, Math.max(0, hist.length - 40))) fs.unlinkSync(path.join(PATHS.reportHistory, f));
  }
  console.log(`\nVERIFY ${mode.toUpperCase()}${REPEAT ? ` x${REPEAT}` : ''}: ${report.ok ? 'OK' : 'FAIL'}${nM ? `  ${CFG.milestoneWord}s ${okM}/${nM}` : ''}  scenarios ${Object.values(report.scenarios).filter((s) => s.ok).length}/${Object.keys(report.scenarios).length}  console errors ${report.consoleErrors.length}${report.loadWarnings?.length ? `  load warnings ${report.loadWarnings.reduce((n, w) => n + w.count, 0)} (fence timeouts: ${[...new Set(report.loadWarnings.map((w) => w.name))].join(', ')})` : ''}${report.bootRetries?.length ? `  boot retries ${report.bootRetries.length} (${report.bootRetries.map((b) => b.name).join(', ')})` : ''}`);
  if (!report.ok) console.log(`reason: ${report.failReason}`);
  console.log(`report: ${path.relative(ROOT, REPORT_OUT)}   screenshots: ${path.relative(ROOT, shotsDir)}/`);
  process.exitCode = report.ok ? 0 : 1;
}

main().then(finish, (e) => { fail(String(e.stack || e)); finish(); });
