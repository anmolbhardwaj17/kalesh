// Perf window (P2-108): perf numbers are taken on a quiet machine, against a reference measured in the same run.
//
// Why: five tasks (P2-100, 103, 104, 108, the P2-010 rerun) chased GPU costs measured while other builders baked or ran
// their checks on the same Mac. One shared-GPU window of 3.5 to 4.7 ms pulled a 4 pair median over a 2 ms budget.
//
// The rules (decisions.md 2026-11-16, P2-108):
//  1. Wait for a quiet window. Before a perf scenario boots, and again before each measured pose, the 1 minute load
//     average must be at or under `quietLoad` (kit.config.json perfWindow, 6 on this 12 core Mac). The harness waits up to
//     `waitMs` (in a script `scriptWaitMs`) for it, printing the load. A run that goes on above the limit is forced.
//  2. A reference scene in the same run: the GPU ballast alone (3D off, a fixed shader load of `ballastN` iterations,
//     harness/bin/ballast.mjs) is a scene whose cost never changes with the game. Its frame time against the quiet value in
//     perf_budgets.json `perfReference.quietFrameMs` is the slow down of the machine right now (`ratio`); every cost is
//     also printed as a share of it. A ratio over `maxRefRatio` means the GPU is shared even when the load looks low.
//  3. Clean or not: a number is clean when every load read around it was at or under the limit and the reference ratio was
//     at or under `maxRefRatio`. A number that is not clean never passes and never fails a budget: it is printed as "not
//     judged", and a phase gate reruns it (gatecheck.mjs).
//  4. A/B costs: the median of 8 alternating pairs with the single largest pair dropped, printed with its spread. Kept
//     pairs that spread wider than the budget (and are not all over it) make the number not clean (P2-155 round 3).
// Pure maths and the wait loop here (perfwindow.test.mjs); verify.mjs and godotdriver.mjs (window.__perfWindow for page
// scripts) use them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const PERF_WINDOW_DEFAULTS = Object.freeze({
  quietLoad: 6,
  waitMs: 15 * 60 * 1000,
  pollMs: 10000,
  scriptWaitMs: 90000,
  maxRefRatio: 1.25,
  pairs: 8,
  dropLargest: 1,
});

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
const r3 = (v) => (num(v) ? Math.round(v * 1000) / 1000 : null);

function readJSON(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

/** The reference key: the render driver and whether the window was shown (a parked window reads slower on macOS). */
export function refKey(driver, shown = process.env.HARNESS_SHOW_WINDOW === '1') {
  return `${String(driver || 'default').toLowerCase()}/${shown ? 'shown' : 'parked'}`;
}

/**
 * The perf window settings: kit.config.json `perfWindow` over the defaults, with the reference from perf_budgets.json
 * `perfReference` ({ballastN, quietFrameMs: {<refKey>: ms}}). Env HARNESS_QUIET_LOAD and HARNESS_QUIET_WAIT_MS override.
 */
export function perfWindowConfig({ root = ROOT, env = process.env } = {}) {
  const kit = readJSON(path.join(root, 'harness', 'kit.config.json'))?.perfWindow || {};
  const budgets = readJSON(path.join(root, 'harness', 'verify', 'perf_budgets.json'))?.perfReference || {};
  const cfg = { ...PERF_WINDOW_DEFAULTS };
  for (const k of Object.keys(PERF_WINDOW_DEFAULTS)) if (num(kit[k])) cfg[k] = kit[k];
  const envNum = (k) => (env[k] != null && String(env[k]).trim() !== '' && num(Number(env[k])) ? Number(env[k]) : null);
  if (envNum('HARNESS_QUIET_LOAD') != null) cfg.quietLoad = envNum('HARNESS_QUIET_LOAD');
  if (envNum('HARNESS_QUIET_WAIT_MS') != null) cfg.waitMs = envNum('HARNESS_QUIET_WAIT_MS');
  cfg.scriptWaitMs = Math.min(cfg.scriptWaitMs, cfg.waitMs);
  cfg.reference = { ballastN: num(budgets.ballastN) ? budgets.ballastN : 1200, quietFrameMs: budgets.quietFrameMs && typeof budgets.quietFrameMs === 'object' ? { ...budgets.quietFrameMs } : {} };
  return cfg;
}

/** The 1 minute load average now, rounded. */
export function readLoad() { return r2(os.loadavg()[0]); }

/**
 * Waits until the load is at or under `limit`, polling every `pollMs`, for at most `waitMs`. Returns
 * {loadStart, load, limit, waitedMs, quiet, forced}: `forced` is a run that goes on above the limit after the whole wait.
 * `onWait(load, waitedMs)` is told about each poll above the limit (print it, or mark a script's progress).
 */
export async function waitQuiet({ limit = PERF_WINDOW_DEFAULTS.quietLoad, waitMs = PERF_WINDOW_DEFAULTS.waitMs, pollMs = PERF_WINDOW_DEFAULTS.pollMs, load = readLoad, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, onWait = null } = {}) {
  const t0 = now();
  const loadStart = load();
  let cur = loadStart;
  while (!(cur <= limit) && now() - t0 < waitMs) {
    if (onWait) onWait(cur, now() - t0);
    await sleep(Math.max(1, Math.min(pollMs, waitMs - (now() - t0))));
    cur = load();
  }
  const quiet = cur <= limit;
  return { loadStart, load: cur, limit, waitedMs: now() - t0, quiet, forced: !quiet };
}

/**
 * The cost from A/B pairs (on minus off): drops the `drop` largest pairs (when at least 3 stay), then the median of the
 * rest. Returns {ms, n, kept, dropped, min, max, spread} (`spread` = max - min of the kept pairs), or null for no pair.
 */
export function pairStats(pairs, { drop = PERF_WINDOW_DEFAULTS.dropLargest } = {}) {
  const all = (pairs || []).filter(num);
  if (!all.length) return null;
  const sorted = all.slice().sort((a, b) => a - b);
  const d = sorted.length - drop >= 3 ? drop : 0;
  const kept = sorted.slice(0, sorted.length - d);
  const m = kept.length >> 1;
  const ms = kept.length % 2 ? kept[m] : (kept[m - 1] + kept[m]) / 2;
  return { ms: r3(ms), n: all.length, kept: kept.length, dropped: sorted.slice(sorted.length - d).map(r3), min: r3(kept[0]), max: r3(kept[kept.length - 1]), spread: r3(kept[kept.length - 1] - kept[0]) };
}

/** The reference ratio: the reference frame now over its quiet value (1.1 = the machine runs 10 percent slow), or null. */
export function refRatio(refMs, quietMs) {
  return num(refMs) && num(quietMs) && quietMs > 0 ? r3(refMs / quietMs) : null;
}

/**
 * Is a measurement clean? `loads` are the load averages read around it, `refMs` the reference frame of the same run (the
 * slowest reading), `quietRefMs` its quiet value. Returns {clean, limit, loadMax, refMs, quietRefMs, ratio, reasons}.
 * No load reading at all is not clean. A missing quiet reference leaves the ratio unjudged (the reason says so).
 */
export function windowVerdict({ loads = [], limit = PERF_WINDOW_DEFAULTS.quietLoad, refMs = null, quietRefMs = null, maxRefRatio = PERF_WINDOW_DEFAULTS.maxRefRatio, spread = null, minMs = null, budget = null } = {}) {
  const ls = (loads || []).filter(num);
  const loadMax = ls.length ? Math.max(...ls) : null;
  const ratio = refRatio(refMs, quietRefMs);
  const reasons = [];
  const notes = [];
  if (loadMax == null) reasons.push('no load reading');
  else if (loadMax > limit) reasons.push(`load ${loadMax.toFixed(1)} over the quiet limit ${limit}`);
  if (ratio != null && ratio > maxRefRatio) reasons.push(`reference frame ${refMs.toFixed(2)} ms is x${ratio.toFixed(2)} its quiet ${quietRefMs.toFixed(2)} ms (limit x${maxRefRatio}): the GPU is shared`);
  if (ratio == null && num(refMs)) notes.push('no quiet reference value for this driver: ratio not judged');
  // P2-155 round 3: pairs that spread wider than the budget measure the machine, not the scene (the round 2 verifier
  // read 0.44 and 0.51 ms of a 0.3 ms budget at spreads of 0.61 and 2.18 ms, with the reference at x1.18; the same
  // commit reads 0.11 and 0.04 ms at spreads of 0.09 and 0.12 in a quiet run). Unless every kept pair is over the budget
  // (a sure fail), such a number is not judged.
  if (num(spread) && num(budget) && spread > budget && !(num(minMs) && minMs > budget)) reasons.push(`the pairs spread ${spread.toFixed(2)} ms, wider than the budget ${budget} ms: the GPU is noisy`);
  return { clean: reasons.length === 0, limit, loadMax: r2(loadMax), refMs: r3(refMs), quietRefMs: r3(quietRefMs), ratio, maxRefRatio, reasons, notes };
}

/**
 * A cost against its budget: 'ok', 'fail' or 'not_judged' (the window was not clean: it neither passes nor fails).
 * Returns {level, message}.
 */
export function judgeCost({ ms, budget, clean, label = 'cost' }) {
  if (clean === false) return { level: 'not_judged', message: `${label} ${num(ms) ? ms.toFixed(3) : '-'} ms not judged against ${budget} ms: not a quiet window` };
  if (!num(ms)) return { level: 'fail', message: `${label}: no reading` };
  return ms <= budget ? { level: 'ok', message: `${label} ${ms.toFixed(3)} ms, budget ${budget} ms` } : { level: 'fail', message: `${label} ${ms.toFixed(3)} ms, budget ${budget} ms` };
}

/** "load 2.1 at start (limit 6, waited 0 s), max 2.4; ref 19.80 ms x1.01; clean" for logs and reports. */
export function windowText(w) {
  if (!w) return 'perf window n/a';
  const parts = [];
  if (num(w.loadStart)) parts.push(`load ${w.loadStart.toFixed(1)} at start (limit ${w.limit}, waited ${Math.round((w.waitedMs || 0) / 1000)} s${w.forced ? ', FORCED above the limit' : ''})`);
  if (num(w.loadMax)) parts.push(`load max ${w.loadMax.toFixed(1)}`);
  if (num(w.refMs)) parts.push(`ref ${w.refMs.toFixed(2)} ms${num(w.ratio) ? ` x${w.ratio.toFixed(2)} of quiet` : ''}`);
  if (w.clean != null) parts.push(w.clean ? 'clean' : `NOT CLEAN (${(w.reasons || []).join('; ')})`);
  return parts.join(', ');
}

/** The pairs text: "1.912 ms (median of 7 of 8, dropped 4.7, spread 0.31: 1.71 to 2.02)". */
export function pairText(s) {
  if (!s) return 'no pairs';
  return `${s.ms.toFixed(3)} ms (median of ${s.kept} of ${s.n}${s.dropped.length ? `, dropped ${s.dropped.join(', ')}` : ''}, spread ${s.spread.toFixed(2)}: ${s.min.toFixed(2)} to ${s.max.toFixed(2)})`;
}
