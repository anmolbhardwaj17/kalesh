#!/usr/bin/env node
// Build monitor for the owner. Zero dependencies. http://localhost:<dashboardPort> (kit.config.json, default 4477)
// Read-only view of the harness state (with notices from harness/state/notices.jsonl), plus two writes: mentor messages
// (inbox) and file uploads (assets_inbox).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { debtList, PARTIAL } from './partials.mjs';
import { forcedList } from './deps.mjs';
import { openList as openPromises, emptyList as emptyPromises } from './promises.mjs';
import { PATHS, ROOT, R, H, config, readJSON, readJSONL, appendJSONL, nowISO, recentCommits, manifest, manifestEntry, statusOf, stateWrite } from './lib.mjs';
import { perfSummary } from './perfgate.mjs';
import { readNotices, openNotices } from './notice.mjs';
import { readAgents } from './agents.mjs';
import { mainRootOf, liveLanes, resolveLaneFile } from './livelanes.mjs';
import { signoffStates } from './signoffs.mjs';
import { loadStages, stagePanels } from './stages.mjs';
import { scriptIds, milestoneCounts, isRequired, loadMilestones } from './milestoneset.mjs';
import { readCopies, COPY_ROOT, PLAY_COMMAND, PLAY_CHOICES, choiceArgs } from './playcopy.mjs';
import { HEALTH_FILE, mapHealth } from './maphealth.mjs';
import { dashboardZones } from './zones.mjs';
import { inspectorHandler } from '../../tools/inspector/server.mjs';
import { propsHandler } from './propsapi.mjs';
import { boardHandler } from './boardapi.mjs';
import { greytestHandler } from './greytestapi.mjs';
import { zoningHandler } from './zoningapi.mjs';
import { worldHandler } from './worldapi.mjs';
import { referencesHandler, refDir } from './references.mjs';
import { dashboardSummary } from './rules_lib.mjs';
import { rulesPayload } from './rulesview.mjs';
import { ledgerSummary } from '../../tools/benchmark/ledger.mjs';
import { landing, emptyReplan } from './triage.mjs';
import { queueOrder } from './queue.mjs';
import { plan as reapPlan, liveProcesses } from './procs.mjs';
import { greySummary, lastScenarioRuns, greyTasks, perfTrend, forYouItems, GREY_SCENARIOS } from './dashview.mjs';

const PORT = Number(process.env.HARNESS_DASHBOARD_PORT || config().dashboardPort || 4477);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json' };
const UPLOAD_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'glb', 'fbx']);

function tail(file, n) { try { return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('- ')).slice(-n); } catch { return []; } }
function mtime(file) { try { return fs.statSync(file).mtimeMs; } catch { return 0; } }

function shotsList() {
  if (!fs.existsSync(PATHS.shots)) return [];
  // art_* shots (an art bench, if the game has one) stay out of the newest list.
  return fs.readdirSync(PATHS.shots).filter((f) => f.endsWith('.png') && !f.startsWith('art_'))
    // Sorted by when a shot first appeared (birth time), so the regression set that every verify run re-takes under the same names
    // does not keep pushing itself back to the top. t is the last update, used for cache busting and "ago".
    .map((f) => { const st = fs.statSync(path.join(PATHS.shots, f)); return { name: f, t: st.mtimeMs, first: st.birthtimeMs || st.mtimeMs }; })
    .sort((a, b) => b.first - a.first).slice(0, 80);
}

// Live view of every lane (owner 2026-11-14, P2-066): the newest pictures each running agent wrote, from the main checkout and
// from every worktree under .worktrees/ (see livelanes.mjs). The dashboard runs from the main checkout; when it runs from a
// worktree (a test), MAIN is the checkout above .worktrees, so the lanes are the same.
const MAIN = mainRootOf(ROOT);
const AGENTS_FILE = PATHS.agents; // the state tree's copy (P2-114): the same file from every checkout
const VERIFY_SHOTS = path.join(MAIN, '.worktrees', 'verify', 'harness', 'reports', 'shots');

// Look shots (owner 2026-11-10): the newest lookproof views (harness/look_proof/<set>/*.png, approved excluded), added to the
// main lane. Names are relative to LOOK_ROOT. The map, inspector, road bench and flakecheck folders are covered by the lane scan.
const LOOK_ROOT = path.join(MAIN, 'harness');
function lookItems() {
  const out = [];
  const lp = path.join(LOOK_ROOT, 'look_proof');
  try { for (const set of fs.readdirSync(lp)) { if (set === 'approved') continue; const d = path.join(lp, set); if (!fs.statSync(d).isDirectory()) continue;
    for (const v of fs.readdirSync(d)) if (v.endsWith('.png')) { const name = 'look_proof/' + set + '/' + v; out.push({ name, t: fs.statSync(path.join(d, v)).mtimeMs, url: '/lshots/' + name.split('/').map(encodeURIComponent).join('/') }); } } } catch { /* none yet */ }
  return out;
}

// Frame time panel (P2-118): the newest run that measured perf, from latest.json, the report history or a sweep summary.
// Runs with frame time in ms (cpuMs) win over older fps only runs. Cached on the newest file's mtime, so polling stays cheap.
const SWEEP_DIR = path.join(path.dirname(PATHS.reportLatest), 'sweep');
let perfCache = { key: '', value: null };
function lastPerf() {
  const files = [];
  const add = (dir, re, kind) => { try { for (const f of fs.readdirSync(dir)) if (re.test(f)) files.push({ file: path.join(dir, f), kind, t: mtime(path.join(dir, f)) }); } catch { /* none yet */ } };
  if (fs.existsSync(PATHS.reportLatest)) files.push({ file: PATHS.reportLatest, kind: 'report', t: mtime(PATHS.reportLatest) });
  add(PATHS.reportHistory, /\.json$/, 'report');
  add(SWEEP_DIR, /^[0-9a-f]+\.json$/, 'sweep');
  files.sort((a, b) => b.t - a.t);
  const key = files.slice(0, 3).map((f) => `${f.file}:${f.t}`).join('|');
  if (key === perfCache.key) return perfCache.value;
  let legacy = null;
  let found = null;
  for (const f of files.slice(0, 60)) {
    const j = readJSON(f.file, null);
    if (!j) continue;
    let rows;
    if (f.kind === 'sweep') rows = Object.entries(j.perf || {}).map(([name, p]) => ({ name, ...p }));
    else rows = Object.entries(j.scenarios || {}).filter(([, x]) => x && x.perf).map(([name, x]) => ({ name, ok: x.ok, ...perfSummary(x.perf) }));
    if (!rows.length) continue;
    const entry = { from: f.kind === 'sweep' ? `sweep ${j.sha}` : `${j.mode} run`, at: j.finishedAt || j.at || null, commit: j.commit || j.sha || null, rows };
    if (rows.some((r) => r.cpuMs)) { found = entry; break; }
    if (!legacy) legacy = entry;
  }
  perfCache = { key, value: found || legacy };
  return perfCache.value;
}

// Owner view (P2-222): the grey test panel and the perf trend. Report files are read once per mtime and kept reduced to what
// the page needs (grey scenario results and perf summaries), so a poll costs a directory listing per folder.
const GREY_DIR = path.join(MAIN, 'harness', 'reports', 'greytest');
const jsonCache = new Map();
function cachedJSON(file, reduce = (j) => j) {
  const mt = mtime(file);
  if (!mt) return null;
  const c = jsonCache.get(file);
  if (c && c.mt === mt) return c.v;
  const j = readJSON(file, null);
  const v = j ? reduce(j) : null;
  jsonCache.set(file, { mt, v });
  return v;
}
function reduceReport(j) {
  const scenarios = {};
  for (const [name, x] of Object.entries(j.scenarios || {})) {
    if (!x) continue;
    if (GREY_SCENARIOS.includes(name)) scenarios[name] = { ok: x.ok, errors: (x.errors || []).slice(0, 1), ms: x.ms ?? null };
    else if (x.perf) { const p = perfSummary(x.perf); scenarios[name] = { ok: x.ok, perf: { cpuMs: p?.cpuMs ? { p95: p.cpuMs.p95 } : null, drawCalls: p?.drawCalls ?? null } }; }
  }
  return { at: j.finishedAt || j.at || null, mode: j.mode || null, commit: j.commit || j.sha || null, scenarios };
}
// Report files: latest.json and history/ of this checkout and of the main checkout (the same folder in normal use), and for
// the grey runs also of every worktree (the map lane runs the grey scenarios there).
function reportFiles(withLanes) {
  const roots = [...new Set([ROOT, MAIN])];
  if (withLanes) { try { for (const d of fs.readdirSync(path.join(MAIN, '.worktrees'))) roots.push(path.join(MAIN, '.worktrees', d)); } catch { /* no worktrees */ } }
  const files = [];
  for (const r of [...new Set(roots)]) {
    const rep = path.join(r, 'harness', 'reports');
    files.push(path.join(rep, 'latest.json'));
    try { for (const f of fs.readdirSync(path.join(rep, 'history'))) if (f.endsWith('.json')) files.push(path.join(rep, 'history', f)); } catch { /* none yet */ }
  }
  return [...new Set(files)];
}
// P2-223: the stages (harness/data/stages.json) decide which panel Overview shows and which fold into Map health.
const STAGES_FILE = H('data', 'stages.json');
function stagesInfo(tasks, st) { return stagePanels(loadStages(STAGES_FILE), tasks, st); }
function greyInfo(tasks, stages) {
  const frameFile = path.join(GREY_DIR, 'frame_bake.json'), edgeFile = path.join(GREY_DIR, 'edge_reach.json');
  const iso = (t) => (t ? new Date(t).toISOString() : null);
  const summary = greySummary(cachedJSON(frameFile), cachedJSON(edgeFile), { frameAt: iso(mtime(frameFile)), edgesAt: iso(mtime(edgeFile)) });
  const reports = reportFiles(true).map((f) => cachedJSON(f, reduceReport)).filter(Boolean);
  const grey = stages?.all?.find((x) => x.id === 'grey');
  return { summary, runs: lastScenarioRuns(reports, GREY_SCENARIOS), tasks: grey ? grey.tasks : greyTasks(tasks) };
}
function perfTrendInfo() {
  const reports = reportFiles(false).map((f) => cachedJSON(f, reduceReport)).filter(Boolean);
  return perfTrend(reports, null, 12);
}

// Progress and time estimates, all derived from the backlog (no guessing beyond what is recorded).
// Task time = started to done (build plus independent verification). Runs over 6 h are usage-limit pauses and are left out.
// Overall percent weights each phase by its milestone count (at least 1). Rough by design.
function progressInfo(tasks, phases) {
  const mins = tasks.filter((t) => t.started && t.done).map((t) => (Date.parse(t.done) - Date.parse(t.started)) / 60000).filter((m) => m > 0 && m < 360).sort((a, b) => a - b);
  const q = (f) => (mins.length ? mins[Math.min(mins.length - 1, Math.floor(mins.length * f))] : null);
  const median = q(0.5), p75 = q(0.75);
  const doneLike = (t) => t.status === 'done' || t.status === 'skipped';
  let wSum = 0, wDone = 0;
  const per = phases.map((ph) => {
    const list = tasks.filter((t) => t.phase === ph.id); const d = list.filter(doneLike).length;
    const frac = ph.status === 'done' ? 1 : list.length ? d / list.length : 0;
    const w = Math.max(1, (ph.milestones || []).length); wSum += w; wDone += w * frac;
    return { id: ph.id, name: ph.name, status: ph.status, done: d, total: list.length, pct: Math.round(frac * 100) };
  });
  const active = phases.find((ph) => ph.status === 'active');
  const doing = tasks.filter((t) => t.status === 'doing').map((t) => ({ id: t.id, title: t.title, elapsedMin: t.started ? Math.round((Date.now() - Date.parse(t.started)) / 60000) : null }));
  let phaseEta = null;
  if (active && median) {
    const left = tasks.filter((t) => t.phase === active.id && !doneLike(t));
    const todo = left.filter((t) => t.status !== 'doing').length;
    const curLeft = doing.length ? Math.max(5, median - Math.max(...doing.map((d) => d.elapsedMin || 0))) : 0;
    phaseEta = { phase: active.id, tasksLeft: left.length, lowMin: Math.round(curLeft + todo * median), highMin: Math.round(curLeft + todo * (p75 || median)) };
  }
  // Whole game (rough): open tasks in planned phases, plus a guess for phases not planned yet (at least 15 tasks, or 3.5 per
  // milestone), timed at the real recent pace (wall hours per task done over the last 48 h, retries and idle gaps included).
  let gameEta = null;
  {
    let left = 0, guessed = 0;
    for (const ph of phases) {
      if (ph.status === 'done') continue;
      const open = tasks.filter((t) => t.phase === ph.id && !doneLike(t)).length;
      if (ph.planned !== false || ph.status === 'active') { left += open; continue; }
      const est = Math.max(15, Math.round((ph.milestones || []).length * 3.5), open);
      left += est; guessed += est - open;
    }
    const since = Date.now() - 48 * 3600e3;
    const recent = tasks.filter((t) => t.status === 'done' && t.done && Date.parse(t.done) > since).length;
    // Fewer than 10 finished tasks is too few to trust the pace: assume at least 1 hour per task until then.
    const rawH = recent >= 4 ? 48 / recent : (median ? median / 60 : 1);
    const hPerTask = mins.length < 10 ? Math.max(1, rawH) : rawH;
    const hours = left * hPerTask;
    gameEta = { tasksLeft: left, guessedTasks: guessed, hoursPerTask: Math.round(hPerTask * 100) / 100, lowDays: Math.round((hours * 0.8) / 24 * 10) / 10, highDays: Math.round((hours * 1.3) / 24 * 10) / 10 };
  }
  // Whole game percent: tasks done over the whole game's size. Until every phase is planned, the size is at least
  // config.gameSizeEstimate.tasks (a rough guess for the full game), so an early phase cannot read as a big share of the game.
  const doneCount = tasks.filter(doneLike).length;
  const known = doneCount + (gameEta ? gameEta.tasksLeft : 0);
  const floor = Number(config().gameSizeEstimate?.tasks) || 0;
  const sized = floor > known;
  const total = Math.max(known, floor, 1);
  if (gameEta && sized) { const extra = total - known; gameEta.guessedTasks += extra; gameEta.tasksLeft += extra; const hours = gameEta.tasksLeft * gameEta.hoursPerTask; gameEta.lowDays = Math.round((hours * 0.8) / 24 * 10) / 10; gameEta.highDays = Math.round((hours * 1.3) / 24 * 10) / 10; }
  const overallPct = Math.round((1000 * doneCount) / total) / 10;
  return { overallPct, overallTasks: { done: doneCount, total, estimated: sized || (gameEta && gameEta.guessedTasks > 0) }, phaseWeightedPct: Math.round((100 * wDone) / Math.max(1, wSum)), phases: per, taskMinutes: { median: median && Math.round(median), p75: p75 && Math.round(p75), samples: mins.length }, doing, phaseEta, gameEta };
}

// Processes (P2-142): every registered process (heavy checks, long shells) with its purpose, age and children, plus what the
// reaper would take (left-overs of finished tasks). Read only; cached, since it runs ps and lsof.
let procsCache = { at: 0, v: null };
function processesInfo() {
  if (Date.now() - procsCache.at < 8000 && procsCache.v) return procsCache.v;
  let v;
  try {
    const p = reapPlan();
    v = { live: liveProcesses({ table: p.table, registry: p.registry }), leftovers: p.kill.map((k) => ({ pid: k.pid, name: k.name, task: k.task, reason: k.reason, children: k.tree.length - 1 })) };
  } catch (e) { v = { live: [], leftovers: [], error: e.message }; }
  procsCache = { at: Date.now(), v };
  return v;
}

// The raw complaint ledger (P2-134: notes triaged known land on its classes), re-read only when the file changes.
let ledgerRawCache = { at: -1, data: null };
function ledgerRaw() {
  const f = H('data', 'benchmark_complaints.json'); const at = mtime(f);
  if (at !== ledgerRawCache.at) ledgerRawCache = { at, data: readJSON(f, null) };
  return ledgerRawCache.data;
}

function buildState() {
  const backlog = readJSON(PATHS.backlog, { phases: [], tasks: [] });
  const st = readJSON(PATHS.state, {});
  const milestones = loadMilestones();
  const mstatus = readJSON(PATHS.milestoneStatus, {});
  const report = readJSON(PATHS.reportLatest, null);
  const man = manifest();
  const acks = readJSONL(PATHS.inboxAcks);
  const ackById = Object.fromEntries(acks.map((a) => [a.id, a]));
  // P2-134: each note with where it landed (triage kind, task, class or replan item) and when it will be worked.
  const landCtx = { backlog, order: queueOrder(backlog), replan: readJSON(PATHS.replan, emptyReplan()), ledger: ledgerRaw() };
  const inbox = readJSONL(PATHS.inbox).map((m) => { const x = { ...m, ack: ackById[m.id] || null }; return { ...x, landing: landing(x, landCtx) }; }).reverse();
  const req = (file, key) => (readJSON(file, { [key]: [] })[key] || []).map((r) => ({ ...r, status: statusOf(r.id, r, man), file: manifestEntry(man, r.id)?.path || null, ingestedAt: manifestEntry(man, r.id)?.ingestedAt || null, info: man.models?.[r.id] ? { triangles: man.models[r.id].triangles ?? '?', materials: man.models[r.id].materials ?? '?', warnings: man.models[r.id].warnings || [] } : undefined }));
  const voice = readJSON(PATHS.reqVoice, { voices: [], lines: [] });
  const tasks = backlog.tasks || [];
  const stages = stagesInfo(tasks, st);
  const done = tasks.filter((t) => t.status === 'done' || t.status === 'skipped').length;
  const scripts = scriptIds();
  const mc = milestoneCounts(milestones, mstatus, scripts);
  const cfg = config();
  const agents = readAgents(AGENTS_FILE);
  const commits = recentCommits([ROOT, MAIN]);
  const reqs = { images: req(PATHS.reqAssets, 'requests'), sfx: req(PATHS.reqSfx, 'requests'), music: req(PATHS.reqMusic, 'requests'), voices: voice.voices || [], lines: (voice.lines || []).map((l) => ({ ...l, status: statusOf(l.id, l, man), file: man.audio?.[l.id]?.path || null })) };
  return {
    now: nowISO(),
    game: cfg.game, owner: cfg.owner, milestoneWord: cfg.milestoneWord,
    lastActivity: Math.max(mtime(PATHS.journal), mtime(PATHS.backlog), mtime(PATHS.reportLatest)),
    phases: backlog.phases,
    tasks,
    // core = required milestones, side = optional ones (back = optional with a play script), the shape the page reads.
    // P2-129: partials are debt, not progress: they are not in tasksDone, and the Debt list shows each with its follow-up.
    debt: debtList(backlog),
    // P2-130: tasks started or closed with --force-deps (open dependencies overridden, with the reason).
    forcedDeps: forcedList(backlog),
    // P2-132: promises made in replies that are not yet true, with age and the tasks that make them true.
    promises: openPromises(readJSON(PATHS.promises, emptyPromises()), backlog),
    progress: { tasksDone: done, tasksPartial: tasks.filter((t) => t.status === PARTIAL).length, tasksTotal: tasks.length, milestones: mc, core: { total: mc.required.total, playable: mc.required.playable }, side: { total: mc.optional.total, playable: mc.optional.playable, back: mc.optional.scripted } },
    state: st,
    // The three Phase 0 sign-offs (style, architecture, game design) with their state and the owner's words.
    signoffs: signoffStates(st),
    current: tasks.find((t) => t.status === 'doing') || null,
    eta: progressInfo(tasks, backlog.phases || []),
    // `missions` and `chapters` are the page's names for milestones and their groups (milestones.json `chapter`, optional;
    // `chapters` in milestones.json may give each group a title).
    missions: milestones.map((m) => ({ id: m.id, chapter: m.chapter ?? null, act: m.act ?? null, lead: m.lead || null, slice: !!m.slice, districts: m.districts || [], title: m.title || '', summary: m.summary || '', tags: m.tags || [], core: isRequired(m), solution: scripts.has(m.id), status: mstatus[m.id]?.status || 'planned', verify: report?.milestones?.[m.id] ? { ok: report.milestones[m.id].ok, reason: report.milestones[m.id].reason } : null })),
    chapters: (() => {
      const named = readJSON(PATHS.milestones, {}).chapters || [];
      const ns = [...new Set(milestones.map((m) => m.chapter ?? null))];
      return ns.map((n) => { const c = named.find((x) => x.n === n); return { n, title: c?.title || (n == null ? `All ${cfg.milestoneWord}s` : `Part ${n}`), sub: c?.sub || '' }; });
    })(),
    report: report && { mode: report.mode, ok: report.ok, finishedAt: report.finishedAt, durationMs: report.durationMs, gl: report.gl, failReason: report.failReason, consoleErrors: (report.consoleErrors || []).slice(0, 5), checks: Object.fromEntries(Object.entries(report.checks || {}).map(([k, v]) => [k, { ran: v.ran, ok: v.ok }])), scenarios: Object.fromEntries(Object.entries(report.scenarios || {}).map(([k, v]) => [k, { ok: v.ok, error: v.errors?.[0] || null, perf: v.perf || null }])), missionsRun: Object.keys(report.milestones || {}).length, missionsOk: Object.values(report.milestones || {}).filter((m) => m.ok).length },
    perf: lastPerf(),
    // P2-481: the tripwire warnings of the last npm test (testguard.mjs writes harness/reports/tripwires.json).
    tripwires: readJSON(H('reports', 'tripwires.json'), null),
    // The map health of the last bake (P1-011), the same numbers as harness/reports/map/health.json.
    mapHealth: mapHealth(),
    // P2-138: the zone states (harness/data/zones.json) drawn on the Map health map, final and blockout in two colours.
    zones: dashboardZones(),
    // The rule registry counts (P2-124); the list itself is /api/rules.
    rules: (() => { const r = rulesInfo(); return r && !r.error ? { total: r.total, status: r.status, pendingByTask: r.pendingByTask } : r; })(),
    shots: shotsList(),
    live: liveLanes(MAIN, agents, lookItems()),
    requests: reqs,
    inbox,
    notices: openNotices(readNotices()),
    // Agents now (P2-050): one line per running builder or verifier, from PATHS.agents (P2-270: the one shared file).
    agents,
    agentsFile: AGENTS_FILE,
    processes: processesInfo(),
    journal: tail(PATHS.journal, 80),
    // P2-270: the checkout's newest commits (the main checkout when this root is gone); the reason when git log fails.
    commits: commits.commits,
    commitsError: commits.error,
    playCommand: PLAY_COMMAND,
    play: playInfo(),
    // P2-222: the grey test panel, the perf trend and "For you now" (dashview.mjs).
    stages,
    grey: greyInfo(tasks, stages),
    perfTrend: perfTrendInfo(),
    forYou: forYouItems({ notices: openNotices(readNotices()), phases: backlog.phases || [], inbox, requests: reqs, signoffs: signoffStates(st), play: playInfo() }),
  };
}

// The rule registry (P2-124): counts in the state, the full list of rules nothing enforces from /api/rules (the Rules tab
// asks for it when it opens). Re-read only when rules.json changes.
const RULES_FILE = H('data', 'rules.json');
let rulesCache = { at: -1, data: null };
function rulesInfo() {
  const at = mtime(RULES_FILE);
  if (at !== rulesCache.at) {
    let data = null;
    try { const reg = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8')); data = rulesPayload(dashboardSummary(reg), reg); } catch (e) { data = { error: `harness/data/rules.json: ${e.message}` }; }
    rulesCache = { at, data };
  }
  return rulesCache.data;
}

// The complaint ledger (P2-133): repeats per class per week, caught states and the held tasks, for the Rules tab.
// Re-read only when the ledger or rules.json changes.
const LEDGER_FILE = H('data', 'benchmark_complaints.json');
let ledgerCache = { at: '', data: null };
function ledgerInfo() {
  const at = `${mtime(LEDGER_FILE)}:${mtime(RULES_FILE)}`;
  if (at !== ledgerCache.at) {
    let data = null;
    try { data = ledgerSummary({ ledger: JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8')), rules: JSON.parse(fs.readFileSync(RULES_FILE, 'utf8')) }); } catch (e) { data = { error: `harness/data/benchmark_complaints.json: ${e.message}` }; }
    ledgerCache = { at, data };
  }
  return ledgerCache.data;
}

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function playInfo() {
  const c = readCopies()[0];
  let building = false;
  try { const pid = Number(fs.readFileSync(path.join(COPY_ROOT, '.lock'), 'utf8')); process.kill(pid, 0); building = true; } catch { /* idle */ }
  return { sha: c?.sha || null, subject: c?.subject || null, builtAt: c?.builtAt || null, building, command: PLAY_COMMAND, choices: PLAY_CHOICES };
}

function serveFile(res, roots, rel, cache = 'no-store') {
  rel = path.normalize(decodeURIComponent(rel)).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  for (const root of roots) {
    const f = path.join(root, rel);
    if ((f === root || f.startsWith(root + path.sep)) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache });
      fs.createReadStream(f).pipe(res); return true;
    }
  }
  return false;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function knownRequest(id) {
  const ids = [
    ...(readJSON(PATHS.reqAssets, { requests: [] }).requests || []).map((r) => r.id),
    ...(readJSON(PATHS.reqSfx, { requests: [] }).requests || []).map((r) => r.id),
    ...(readJSON(PATHS.reqMusic, { requests: [] }).requests || []).map((r) => r.id),
    ...(readJSON(PATHS.reqVoice, { lines: [] }).lines || []).map((r) => r.id),
  ];
  return ids.includes(id);
}

// Phone access through a tunnel (owner, 2026-10-15): requests that come through a proxy (cloudflared adds
// cf-connecting-ip, others x-forwarded-for) need the secret from harness/state/.dash_token, given once as ?k=
// and then kept in a cookie. Direct localhost requests are unchanged.
const TOKEN_FILE = H('state', '.dash_token');
const dashToken = () => { try { return fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { return ''; } };
function tunnelAllowed(req, url, res) {
  if (!req.headers['cf-connecting-ip'] && !req.headers['x-forwarded-for']) return true;
  const tok = dashToken();
  if (!tok) return false;
  const cookie = /(?:^|;\s*)hk=([^;]+)/.exec(req.headers.cookie || '');
  if (cookie && cookie[1] === tok) return true;
  if (url.searchParams.get('k') === tok) {
    res.setHeader('Set-Cookie', `hk=${tok}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);
    return true;
  }
  return false;
}

// The map inspector (tools/inspector/, P1-001) lives on this port under /inspector/ and /api/inspector/.
const inspector = inspectorHandler();
// The Props page (P2-069): the reality match catalog, scores and the owner's redo marks (propsapi.mjs).
const props = propsHandler(ROOT, H('dashboard'));
// The Board page (P2-084): the latest benchmark board run, ranked gaps and the safeguard replay (boardapi.mjs).
const boardPage = boardHandler(ROOT, H('dashboard'));
// The Grey test page (P2-206): how to play the grey map, the drives, checks and walls, and the six questions. The answers
// go to the inbox (source greytest); KALESH_GREYTEST_INBOX=<file> sends them to a scratch file instead (harness tests).
const greyInbox = () => process.env.KALESH_GREYTEST_INBOX || PATHS.inbox;
const greyPage = greytestHandler(ROOT, H('dashboard'), {
  inbox: greyInbox,
  append: (lines) => (process.env.KALESH_GREYTEST_INBOX ? lines.forEach((l) => appendJSONL(greyInbox(), l)) : stateWrite('state: grey test answers', () => lines.forEach((l) => appendJSONL(PATHS.inbox, l)))),
});

// The Zoning page (P2-121): the district heat map, the bible, every zone with its building set, the zone-fit check.
const zoningPage = zoningHandler(ROOT, H('dashboard'));
// The World page (P2-956): the world status sheet, every block against the 12 common level lines (worldapi.mjs).
const worldPage = worldHandler(ROOT, H('dashboard'));

// The References tab (P2-249): the game frames an agent found for the owner's shot list, read from the main checkout's
// harness/design/reference/games/ (gitignored pictures plus frames.json), at /api/references and /refimg/<file>.
const refsPage = referencesHandler(refDir(MAIN));

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const p = url.pathname;
    if (!tunnelAllowed(req, url, res)) return send(res, 403, 'Forbidden', 'text/plain');
    if (await inspector(req, res, url)) return;
    if (await props(req, res, url)) return;
    if (await boardPage(req, res, url)) return;
    if (await greyPage(req, res, url)) return;
    if (await zoningPage(req, res, url)) return;
    if (await worldPage(req, res, url)) return;
    if (await refsPage(req, res, url)) return;
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, [H('dashboard')], 'index.html') || send(res, 404, 'missing dashboard', 'text/plain');
    // P2-222: the dashboard as it was before the redesign, one click away (links both ways).
    if (req.method === 'GET' && (p === '/classic' || p === '/classic/' || p === '/classic.html')) return serveFile(res, [H('dashboard')], 'classic.html') || send(res, 404, 'missing classic dashboard', 'text/plain');
    if (req.method === 'GET' && p.startsWith('/fonts/')) return serveFile(res, [H('dashboard/fonts')], p.slice(7), 'public, max-age=86400') || send(res, 404, 'no font', 'text/plain');
    if (req.method === 'GET' && p === '/logo') { const f = ['logo.png', 'logo.jpg', 'logo.webp'].find((n) => fs.existsSync(H('dashboard', n))); return (f && serveFile(res, [H('dashboard')], f)) || send(res, 404, 'no logo', 'text/plain'); }
    if (req.method === 'GET' && p === '/api/ping') return send(res, 200, { ok: true });
    if (req.method === 'GET' && p === '/api/state') return send(res, 200, buildState());
    if (req.method === 'GET' && p === '/api/rules') return send(res, 200, rulesInfo() || { error: 'no rules.json' });
    if (req.method === 'GET' && p === '/api/ledger') return send(res, 200, ledgerInfo() || { error: 'no ledger' });
    if (req.method === 'GET' && p.startsWith('/lshots/')) return serveFile(res, [LOOK_ROOT], p.slice(8)) || send(res, 404, 'no shot', 'text/plain');
    // Pictures from any lane (main checkout or .worktrees/<lane>): /lane/<lane>/<path under harness/reports>, images only (livelanes.mjs).
    if (req.method === 'GET' && p.startsWith('/lane/')) {
      const rest = p.slice(6); const i = rest.indexOf('/');
      let f = null;
      try { f = i > 0 ? resolveLaneFile(MAIN, rest.slice(0, i), decodeURIComponent(rest.slice(i + 1))) : null; } catch { f = null; }
      if (!f) return send(res, 404, 'no picture', 'text/plain');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'image/png', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res); return;
    }
    if (req.method === 'GET' && p.startsWith('/vshots/')) return serveFile(res, [VERIFY_SHOTS], p.slice(8)) || send(res, 404, 'no shot', 'text/plain');
    // the map report folder of the last bake (health.json, the repaired site pictures)
    if (req.method === 'GET' && p.startsWith('/map/')) return serveFile(res, [path.dirname(HEALTH_FILE)], p.slice(5)) || send(res, 404, 'no map report', 'text/plain');
    if (req.method === 'GET' && p.startsWith('/shots/')) return serveFile(res, [PATHS.shots], p.slice(7)) || send(res, 404, 'no shot', 'text/plain');
    if (req.method === 'GET' && p.startsWith('/assets/')) return serveFile(res, [PATHS.publicAssets], p.slice(8)) || send(res, 404, 'no asset', 'text/plain');
    if (req.method === 'GET' && (p === '/play' || p.startsWith('/play/'))) {
      // P0-027: the game is Godot, so there is no page to open. /play/ (old bookmarks) says how to run the newest verified build.
      const c = readCopies()[0];
      const body = `<!doctype html><meta charset="utf-8"><title>Play</title><body style="background:#111;color:#e8e6e1;font:16px/1.5 -apple-system,'SF Pro Text',system-ui,sans-serif;max-width:560px;margin:12vh auto;padding:0 20px"><h1 style="font-weight:600;font-size:22px">Play the latest verified build</h1><p>The game runs in Godot, not in the browser. Open a terminal in the project folder and run:</p><pre style="background:#1b1b1b;border:1px solid #2c2c2c;border-radius:8px;padding:12px 14px;font-size:15px">${PLAY_COMMAND}</pre><p>It starts as Meera in a car. Other starts (P2-289):</p>${PLAY_CHOICES.slice(1).map((x) => `<p style="margin:4px 0">${x.label}:</p><pre style="background:#1b1b1b;border:1px solid #2c2c2c;border-radius:8px;padding:8px 14px;font-size:14px;margin:0 0 10px">${x.command}</pre>`).join('')}<p style="color:#9a968e">${c ? `Current copy: ${c.sha} (${String(c.subject || '').replace(/[<&]/g, '')}).` : 'No copy yet: the command builds one from the newest verified commit.'}</p>`;
      return send(res, 200, body, 'text/html; charset=utf-8');
    }
    if (req.method === 'POST' && p === '/api/play') {
      // The sidebar Play button: opens the latest stable copy in a Godot window on this machine (playcopy.mjs --play).
      // Only from this machine: a window opened through the tunnel would appear on the Mac, not for the remote viewer.
      if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) return send(res, 403, { error: 'Play opens a window on the Mac, so it only works from this machine.' });
      fs.mkdirSync(PATHS.shots, { recursive: true });
      const log = fs.openSync(path.join(PATHS.shots, '..', 'play.log'), 'a');
      // ?grey=1 (the Grey test page button, P2-237): the same copy on the grey map (npm run play -- --grey).
      const q = new URL(req.url, 'http://x').searchParams;
      const grey = q.get('grey') === '1';
      // ?choice=<id> (P2-420): a play button beside Play, its args from the PLAY_CHOICES row (Test SUV: --vehicle=suv_mule)
      const choice = q.get('choice') ? choiceArgs(q.get('choice')) : [];
      if (choice === null) return send(res, 400, { error: `No play choice ${q.get('choice')}.` });
      const child = spawn(process.execPath, [H('bin', 'playcopy.mjs'), '--play', ...(grey ? ['--grey'] : []), ...choice], { cwd: ROOT, stdio: ['ignore', log, log], detached: true });
      child.unref();
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/playcopy') {
      // P4-073: the dashboard's Refresh button. Builds the newest verified commit in the background (playcopy.mjs --verified).
      if (playInfo().building) return send(res, 409, { error: 'A copy is already building.' });
      fs.mkdirSync(PATHS.shots, { recursive: true });
      const log = fs.openSync(path.join(PATHS.shots, '..', 'playcopy.log'), 'a');
      const child = spawn(process.execPath, [H('bin', 'playcopy.mjs'), '--verified'], { cwd: ROOT, stdio: ['ignore', log, log], detached: true });
      child.unref();
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/inbox') {
      const body = JSON.parse((await readBody(req, 100000)).toString() || '{}');
      const text = String(body.text || '').trim();
      if (!text) return send(res, 400, { error: 'empty message' });
      const msg = { id: `m${Date.now().toString(36)}`, ts: nowISO(), text, source: 'dashboard' };
      stateWrite('state: inbox message', () => appendJSONL(PATHS.inbox, msg));
      return send(res, 200, msg);
    }
    if (req.method === 'PUT' && p === '/api/upload') {
      const id = String(url.searchParams.get('id') || '');
      const name = String(url.searchParams.get('name') || '');
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!/^[A-Za-z0-9_]+$/.test(id) || !knownRequest(id)) return send(res, 400, { error: `unknown request id ${id}` });
      if (!UPLOAD_EXT.has(ext)) return send(res, 400, { error: `unsupported file type .${ext}` });
      const data = await readBody(req, (ext === 'glb' || ext === 'fbx' ? 200 : 40) * 1024 * 1024);
      fs.mkdirSync(PATHS.inboxDir, { recursive: true });
      for (const f of fs.readdirSync(PATHS.inboxDir)) if (f.startsWith(id + '.') && fs.statSync(path.join(PATHS.inboxDir, f)).isFile()) fs.unlinkSync(path.join(PATHS.inboxDir, f));
      fs.writeFileSync(path.join(PATHS.inboxDir, `${id}.${ext}`), data);
      const child = spawn(process.execPath, [H('bin', 'ingest.mjs'), '--id', id], { cwd: ROOT, stdio: 'ignore', detached: true });
      child.unref();
      return send(res, 200, { ok: true, id, bytes: data.length });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    if (String(e.message) === 'too large') return send(res, 413, { error: 'This file is too big to upload (models up to 200 MB, images and audio up to 40 MB). For a model, keep it under about 30 MB.' });
    send(res, 500, { error: String(e.message || e) });
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`Dashboard already running on http://localhost:${PORT}`); process.exit(0); }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => console.log(`${config().game} dashboard: http://localhost:${PORT}`));
