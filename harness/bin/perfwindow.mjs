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
//  5. Loaded machine (P2-309): verify.mjs fails a load time or frame time line over budget only in a clean window; in a
//     loaded one it prints WARN with the load and "not judged" and the report keeps the line in `unjudged`, which the
//     phase gate refuses (gatecheck.mjs unjudgedLines). Counts (draw calls, triangles, memory) are judged at any load.
// Pure maths and the wait loop here (perfwindow.test.mjs); verify.mjs and godotdriver.mjs (window.__perfWindow for page
// scripts) use them.
//
// CLI (P2-309): one quiet perf session that measures the open perf lines together.
//   node harness/bin/perfwindow.mjs --now
//       prints the load now and whether it is a quiet window
//   node harness/bin/perfwindow.mjs --session <scenario,scenario,...> [--wait-min 60] [--poll-min 2] [--anyway] [--build] [--dry]
//       waits up to --wait-min minutes (polling every --poll-min) for the 1 minute load to fall to perfWindow.quietLoad,
//       then runs the named scenarios together in one verify --only (no checks, no build unless --build) and writes
//       harness/reports/perf/session_<date>.json: the wait, each scenario's numbers, and its perf window verdict. With no
//       clean window in the time it records "not judged" and exits 0 (--anyway still runs them, every number not judged).
//       It never asks anyone to pause anything: the other project keeps running and the session waits for it.
//   node harness/bin/perfwindow.mjs --ratio <body ms>/<mule ms> [--load <n>] [--max-ratio 1.35]
//       judges a platform car row against the suv_mule row of the same session (P2-464, judgeRatio): ok at ratio <= the
//       line, fail over it (exit 1), not judged at load over the quiet limit. Wrong flag: this usage, exit 2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// HARNESS_ROOT points the harness at a scratch copy (tests); never set in normal use (lib.mjs)
const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(HERE, '../..');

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

/** The ratio line of a platform car row (decisions.md 2026-11-26 "Platform car row cost judged against the mule row"). */
export const ROW_RATIO_MAX = 1.35;

/**
 * A cost judged against a reference cost of the same session (P2-464): the platform car body's row against the suv_mule
 * row, measured in the same quiet window. 'ok' at ratio <= maxRatio, else 'fail'; 'not_judged' when the load read around
 * the two rows went over the quiet limit (`loadMax` > `limit`), when the window was not clean (`clean` false) or when the
 * reference has no positive reading. Returns {level, ratio, maxRatio, message}.
 */
export function judgeRatio({ ms, refMs, maxRatio = ROW_RATIO_MAX, loadMax = null, limit = PERF_WINDOW_DEFAULTS.quietLoad, clean = true, label = 'cost', refLabel = 'reference' }) {
  const ratio = num(ms) && num(refMs) && refMs > 0 ? r3(ms / refMs) : null;
  const nums = `${label} ${num(ms) ? ms.toFixed(3) : '-'} ms against ${refLabel} ${num(refMs) ? refMs.toFixed(3) : '-'} ms: ratio ${ratio == null ? '-' : ratio.toFixed(2)}, line ${maxRatio}`;
  if (num(loadMax) && loadMax > limit) return { level: 'not_judged', ratio, maxRatio, message: `${nums}; not judged: load ${loadMax.toFixed(1)} over the quiet limit ${limit}` };
  if (clean === false) return { level: 'not_judged', ratio, maxRatio, message: `${nums}; not judged: not a quiet window` };
  if (ratio == null) return { level: num(ms) ? 'not_judged' : 'fail', ratio, maxRatio, message: `${nums}; ${num(ms) ? `not judged: no ${refLabel} reading` : 'no reading'}` };
  return { level: ratio <= maxRatio ? 'ok' : 'fail', ratio, maxRatio, message: nums };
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

// ---------- the quiet perf session (P2-309) ----------

export const SESSION_DEFAULTS = Object.freeze({ waitMs: 60 * 60 * 1000, pollMs: 2 * 60 * 1000 });

/** One verify result reduced to the numbers a perf session keeps. */
export function sessionRow(r) {
  if (!r) return { ran: false };
  const p = r.perf || null;
  const pw = r.perfWindow || null;
  return {
    ran: true, ok: !!r.ok, errors: (r.errors || []).slice(0, 3), loadMs: r.loadMs ?? null,
    ...(p ? { perf: { frameP95Ms: p.frameP95Ms ?? null, cpuP95Ms: p.cpuMs?.p95 ?? null, gpuCostMs: p.gpuCost?.ms ?? null, avgFps: p.avgFps ?? null, drawCalls: p.drawCalls ?? null, triangles: p.triangles ?? null, load: p.load ?? null } } : {}),
    clean: pw ? pw.clean !== false : null,
    window: pw ? Object.fromEntries(Object.entries(pw.poses || {}).map(([k, w]) => [k, { costMs: w.costMs ?? null, budgetMs: w.budgetMs ?? null, spread: w.spread ?? null, loadMax: w.loadMax ?? null, ratio: w.ratio ?? null, clean: w.clean !== false, reasons: w.reasons || [] }])) : null,
    notJudged: pw?.notJudged || [], unjudged: r.unjudged || [],
    summary: r.summary ?? null,
  };
}

/**
 * The session: wait for a quiet window (up to waitMs, polling every pollMs), then `run(names)` (returns a verify report)
 * when the window came or `anyway`. Returns the session record; `judged` is false when no clean window came (no run, or
 * a run whose every number is not judged). `load`, `sleep`, `now`, `run` are injected for the tests.
 */
export async function runSession({ scenarios, waitMs = SESSION_DEFAULTS.waitMs, pollMs = SESSION_DEFAULTS.pollMs, limit = PERF_WINDOW_DEFAULTS.quietLoad, anyway = false, load = readLoad, sleep, now = Date.now, run, log = () => {} }) {
  const startedAt = new Date(now()).toISOString();
  const polls = [];
  const wait = await waitQuiet({ limit, waitMs, pollMs, load, now, ...(sleep ? { sleep } : {}), onWait: (l, ms) => { polls.push({ atS: Math.round(ms / 1000), load: l }); log(`perf session: load ${l} over ${limit}, waiting (${Math.round(ms / 60000)} of ${Math.round(waitMs / 60000)} min)`); } });
  const rec = { mode: 'perfsession', startedAt, finishedAt: null, scenarios, limit, wait: { ...wait, polls }, judged: false, verdict: 'not judged', reason: null, verify: null, results: {} };
  if (!wait.quiet) rec.reason = `no clean window in ${Math.round(waitMs / 60000)} min (load ${wait.load}, limit ${limit})`;
  if (wait.quiet || anyway) {
    const rep = run ? await run(scenarios) : null;
    rec.verify = rep ? { ok: !!rep.ok, failReason: rep.failReason || null, commit: rep.commit || null, report: rep.__file || null, unjudged: rep.unjudged || [] } : { ok: false, failReason: 'no verify report' };
    for (const n of scenarios) rec.results[n] = sessionRow(rep?.scenarios?.[n]);
    const notClean = Object.entries(rec.results).filter(([, r]) => r.clean === false || r.unjudged?.length).map(([n]) => n);
    rec.judged = wait.quiet && !notClean.length;
    if (wait.quiet && notClean.length) rec.reason = `the load rose during the run: not judged ${notClean.join(', ')}`;
    if (!wait.quiet) rec.reason += '; run anyway (--anyway): every number not judged';
  }
  rec.verdict = rec.judged ? 'judged' : 'not judged';
  rec.finishedAt = new Date(now()).toISOString();
  return rec;
}

const SESSION_USAGE = HEADER_USAGE();
function HEADER_USAGE() {
  const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const a = lines.findIndex((l) => l.startsWith('// CLI (P2-309)'));
  const out = [];
  for (let i = a; i >= 0 && i < lines.length && lines[i].startsWith('//'); i++) out.push(lines[i].replace(/^\/\/ ?/, ''));
  return out.join('\n');
}

const CLI_FLAGS = new Set(['session', 'wait-min', 'poll-min', 'anyway', 'build', 'dry', 'now', 'ratio', 'load', 'max-ratio', 'help', 'h']);
const CLI_BOOLS = new Set(['anyway', 'build', 'dry', 'now', 'help', 'h']);

/** Parses the CLI. Returns {opts} or {error}. */
export function parseSessionArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const m = /^--?([a-z-]+)(?:=(.*))?$/.exec(a);
    if (!m || !CLI_FLAGS.has(m[1])) return { error: `unknown argument ${a}` };
    if (CLI_BOOLS.has(m[1])) { o[m[1]] = true; continue; }
    const v = m[2] ?? argv[++i];
    if (v == null || String(v).startsWith('--')) return { error: `--${m[1]} needs a value` };
    o[m[1]] = v;
  }
  if (o.help || o.h) return { opts: o };
  if (o.ratio != null) {
    const m = /^([0-9.]+)\/([0-9.]+)$/.exec(String(o.ratio));
    if (!m || !(Number(m[1]) >= 0) || !(Number(m[2]) > 0)) return { error: `--ratio wants <body ms>/<mule ms>, got ${o.ratio}` };
    o.bodyMs = Number(m[1]);
    o.muleMs = Number(m[2]);
    for (const k of ['load', 'max-ratio']) if (o[k] != null && !(Number(o[k]) >= 0)) return { error: `--${k} must be a number, got ${o[k]}` };
    return { opts: o };
  }
  if (o.load != null || o['max-ratio'] != null) return { error: '--load and --max-ratio go with --ratio' };
  if (!o.now && !o.session) return { error: 'name --session <scenarios>, --ratio or --now' };
  for (const k of ['wait-min', 'poll-min']) if (o[k] != null && !(Number(o[k]) >= 0)) return { error: `--${k} must be a number of minutes, got ${o[k]}` };
  if (o.session) o.scenarios = String(o.session).split(',').map((x) => x.trim()).filter(Boolean);
  if (o.session && !o.scenarios.length) return { error: '--session needs at least one scenario name' };
  return { opts: o };
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

async function cli(argv) {
  const { opts, error } = parseSessionArgs(argv);
  if (error) { console.log(`perfwindow: ${error}\n\n${SESSION_USAGE}`); return 2; }
  if (opts.help || opts.h) { console.log(SESSION_USAGE); return 0; }
  const cfg = perfWindowConfig();
  if (opts.ratio != null) {
    const v = judgeRatio({ ms: opts.bodyMs, refMs: opts.muleMs, maxRatio: opts['max-ratio'] != null ? Number(opts['max-ratio']) : ROW_RATIO_MAX, loadMax: opts.load != null ? Number(opts.load) : null, limit: cfg.quietLoad, label: 'body row', refLabel: 'mule row' });
    console.log(`${v.level === 'not_judged' ? 'NOT JUDGED' : v.level.toUpperCase()}: ${v.message}`);
    return v.level === 'fail' ? 1 : 0;
  }
  if (opts.now) {
    const l = readLoad();
    console.log(`load ${l} (limit ${cfg.quietLoad}): ${l <= cfg.quietLoad ? 'a quiet window' : 'not quiet'}`);
    return 0;
  }
  const waitMs = opts['wait-min'] != null ? Number(opts['wait-min']) * 60000 : SESSION_DEFAULTS.waitMs;
  const pollMs = opts['poll-min'] != null ? Math.max(1000, Number(opts['poll-min']) * 60000) : SESSION_DEFAULTS.pollMs;
  const dir = path.join(ROOT, 'harness', 'reports', 'perf');
  const name = `session_${stamp()}`;
  const out = path.join(dir, `${name}.json`);
  const verifyReport = path.join(dir, name, 'verify.json');
  const vargs = [path.join(HERE, 'verify.mjs'), '--only', opts.scenarios.join(','), '--no-checks', ...(opts.build ? [] : ['--no-build']), '--jobs', '1', '--report', verifyReport, '--shots', path.join(dir, name, 'shots')];
  console.log(`perf session: ${opts.scenarios.length} scenario(s): ${opts.scenarios.join(' ')}`);
  console.log(`  wait up to ${Math.round(waitMs / 60000)} min for load <= ${cfg.quietLoad}, polling every ${Math.round(pollMs / 1000)} s; then: node ${vargs.map((a) => (path.isAbsolute(a) ? path.relative(ROOT, a) : a)).join(' ')}`);
  if (opts.dry) { console.log('  --dry: nothing run'); return 0; }
  const run = async () => {
    fs.mkdirSync(path.dirname(verifyReport), { recursive: true });
    const r = spawnSync(process.execPath, vargs, { cwd: ROOT, stdio: 'inherit', env: process.env, timeout: 4 * 3600 * 1000 });
    let rep = null;
    try { rep = JSON.parse(fs.readFileSync(verifyReport, 'utf8')); } catch { rep = { ok: false, failReason: `verify exited ${r.status} with no report` }; }
    rep.__file = path.relative(ROOT, verifyReport);
    return rep;
  };
  const rec = await runSession({ scenarios: opts.scenarios, waitMs, pollMs, limit: cfg.quietLoad, anyway: !!opts.anyway, run, log: (l) => console.log(`  ${l}`) });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(out, JSON.stringify(rec, null, 2) + '\n');
  console.log(`\nPERF SESSION: ${rec.verdict.toUpperCase()}${rec.reason ? ` (${rec.reason})` : ''}; ${windowText(rec.wait)}`);
  for (const [n, r] of Object.entries(rec.results)) {
    const pf = r.perf ? ` p95 ${r.perf.frameP95Ms ?? '-'} ms, ${r.perf.drawCalls ?? '-'} calls` : '';
    const w = r.window ? ' ' + Object.entries(r.window).map(([k, x]) => `${k} ${x.costMs != null ? x.costMs.toFixed(3) : '-'}/${x.budgetMs ?? '-'} ms${x.clean ? '' : ' NOT CLEAN'}`).join(', ') : '';
    console.log(`  ${n}: ${!r.ran ? 'did not run' : r.ok ? 'ok' : `FAIL ${r.errors[0] || ''}`}${pf}${w}${r.unjudged?.length ? ` (unjudged: ${r.unjudged.join('; ')})` : ''}`);
  }
  console.log(`report: ${path.relative(ROOT, out)}`);
  return rec.verify && !rec.verify.ok && rec.judged ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  cli(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e); process.exitCode = 1; });
}
