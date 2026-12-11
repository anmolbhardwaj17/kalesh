// P2-1141: quit and continue in the harness, the pure side. The scenario step {relaunch: true | {query}} (godotdriver.mjs
// runStep) quits the running game the way a player closes its window (the debug quit({window: true, keepSave: true}):
// every node gets NOTIFICATION_WM_CLOSE_REQUEST, so SaveGame writes its "quit" autosave, and the run's save folder is
// kept), then starts the game again with --save-continue=<slot> and no save fixture, so the play scene loads the profile
// (Continue). This file holds what the step decides (refusals, the game args of the next run, the save digest before
// and after, the printed line), the scenario lint and the leftover save folders; relaunch.mjs is its command and
// relaunch.test.mjs its tests. docs/GAME_HOOKS.md "Quit and continue (relaunch)".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Keys a relaunch step may carry beside `relaunch` (the step's own wall budget and nothing else). */
export const STEP_KEYS = ['relaunch', 'timeout'];
/** Keys of the object form {relaunch: {...}}. */
export const RELAUNCH_KEYS = ['query'];
/** The wall budget of the whole step (quit, boot, the profile loaded) when the step names none. */
export const DEFAULT_TIMEOUT_MS = 180000;
/** A plain slot name, the same rule as SaveGame.continue_arg (game/core/save_service.gd). */
export const SLOT_RE = /^[A-Za-z0-9_-]{1,40}$/;
/** Kept save folders older than this are leftovers of a run that died between its two launches. */
export const LEFTOVER_AGE_H = 6;

/**
 * The step's options: {ok: true, query: string|null, timeoutMs} or {ok: false, error}. `query` null keeps the scenario's
 * own query (its save fixture dropped); a string replaces it (the second run may start at another pin or hour, as a
 * player who continues later). A query that names a save fixture is refused: a relaunch continues the save it kept.
 */
export function parseRelaunchStep(step) {
  if (!step || typeof step !== 'object' || step.relaunch === undefined) return { ok: false, error: 'not a relaunch step' };
  const extra = Object.keys(step).filter((k) => !STEP_KEYS.includes(k));
  if (extra.length) return { ok: false, error: `relaunch step: unknown key(s) ${extra.join(', ')} (allowed: ${STEP_KEYS.join(', ')})` };
  const timeoutMs = step.timeout === undefined ? DEFAULT_TIMEOUT_MS : Number(step.timeout);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 10000) return { ok: false, error: `relaunch step: timeout ${step.timeout} (want a number of ms, 10000 or more)` };
  const r = step.relaunch;
  if (r === true) return { ok: true, query: null, timeoutMs };
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, error: `relaunch step: relaunch must be true or {query} (got ${JSON.stringify(r)})` };
  const bad = Object.keys(r).filter((k) => !RELAUNCH_KEYS.includes(k));
  if (bad.length) return { ok: false, error: `relaunch step: unknown option(s) ${bad.join(', ')} (allowed: ${RELAUNCH_KEYS.join(', ')})` };
  if (r.query === undefined) return { ok: true, query: null, timeoutMs };
  if (typeof r.query !== 'string') return { ok: false, error: 'relaunch step: query must be a string of page params' };
  if (/(^|[?&])-*save-(fixture|continue)\b/.test(r.query)) return { ok: false, error: `relaunch step: the query names a save fixture or slot (${r.query}); a relaunch continues the save the game kept` };
  return { ok: true, query: r.query, timeoutMs };
}

/** Game args without a save fixture or an older continue slot (both belong to the first launch only). */
export function stripSaveArgs(args) {
  return (args || []).filter((a) => !/^--save-(fixture|continue)(=|$)/.test(String(a)));
}

/** The query of the next run: the step's own, or the scenario's without its save fixture. */
export function nextQuery(specQuery, stepQuery) {
  const q = stepQuery ?? specQuery ?? '';
  return String(q).replace(/^[?&]+/, '').split('&').filter((p) => p && !/^-*save-(fixture|continue)(=|$)/.test(p)).join('&');
}

/**
 * Why this page cannot be relaunched, or null: a warm game is parked and never quit (P2-483), a closed or dead run has
 * nothing to close, a web page has no game process.
 */
export function relaunchRefusal(page) {
  if (!page) return 'relaunch: no page';
  if (page.kind && page.kind !== 'godot') return 'relaunch: the web target has no game process to quit (godot target only)';
  if (page.warm) return 'relaunch: a warm game (shoot.mjs --warm) is parked, never quit; run the scenario through verify.mjs';
  if (page.closed) return 'relaunch: the page is closed';
  if (page.exited || !page.run || !page.client) return 'relaunch: the game is not running';
  return null;
}

/** What the quit reply must show: the window path ran, the save had started, the quit autosave wrote and the folder was kept. */
export function quitReplyProblem(reply) {
  if (!reply || typeof reply !== 'object' || reply.window !== true) return `the quit hook did not take the window close path (reply ${JSON.stringify(reply)}); is the game older than P2-1141?`;
  const p = reply.progress;
  if (!p) return 'the game has no SaveGame (state().progress is null)';
  if (!p.started) return 'the save never started (no play scene with a player before the quit), so nothing was saved';
  const ls = p.lastSave;
  if (!ls || ls.reason !== 'quit' || ls.ok !== true) return `the quit autosave did not write (lastSave ${JSON.stringify(ls)})`;
  if (!reply.kept) return 'the game did not keep its save folder (keepSave needs a harness run)';
  if (!SLOT_RE.test(String(reply.slot || ''))) return `the kept save folder has no plain slot name (${JSON.stringify(reply.slot)})`;
  return null;
}

/** The part of state().progress a continue must keep: seq, the playing lead, each lead's money, the flags set, the missions. */
export function progressDigest(p) {
  if (!p) return null;
  const money = {};
  for (const [l, r] of Object.entries(p.leads || {}).sort((a, b) => a[0].localeCompare(b[0]))) money[l] = r && r.money;
  const missions = {};
  for (const [id, m] of Object.entries(p.missions || {}).sort((a, b) => a[0].localeCompare(b[0]))) missions[id] = { passes: m && m.passes, bestS: m && m.bestS, medal: m && m.medal };
  return { seq: p.seq, lead: p.lead, money, flags: [...(p.flagsSet || [])].map(String).sort(), missions };
}

/** The differences between two digests, as short lines (empty when the continue kept everything). */
export function digestDiff(before, after) {
  if (!before || !after) return [`no ${before ? 'after' : 'before'} digest`];
  const out = [];
  if (before.seq !== after.seq) out.push(`seq ${before.seq} -> ${after.seq}`);
  if (before.lead !== after.lead) out.push(`lead ${before.lead} -> ${after.lead}`);
  for (const l of new Set([...Object.keys(before.money), ...Object.keys(after.money)])) {
    if (before.money[l] !== after.money[l]) out.push(`${l} money ${before.money[l]} -> ${after.money[l]}`);
  }
  if (before.flags.join() !== after.flags.join()) out.push(`flags [${before.flags}] -> [${after.flags}]`);
  if (JSON.stringify(before.missions) !== JSON.stringify(after.missions)) out.push(`missions ${JSON.stringify(before.missions)} -> ${JSON.stringify(after.missions)}`);
  return out;
}

/** The load as the step prints it: 1 minute average, cores and per core. */
export function loadNow() {
  const avg1 = os.loadavg()[0];
  const cores = os.cpus().length || 1;
  return { avg1: Math.round(avg1 * 100) / 100, cores, perCore: Math.round((avg1 / cores) * 100) / 100 };
}

/** The line the step prints: the times (quit, boot to ready, quit to control back), the load and the digests. */
export function relaunchLine(s) {
  const sec = (ms) => (ms == null ? '?' : `${(ms / 1000).toFixed(1)} s`);
  const d = (x) => (x ? `seq ${x.seq}, money ${JSON.stringify(x.money)}, flags [${x.flags.join(' ')}], missions ${Object.keys(x.missions).join(' ') || 'none'}` : 'none');
  return `relaunch: quit ${sec(s.quitMs)}, ready ${sec(s.readyMs)}, quit to control back ${sec(s.controlMs)} (load ${s.load?.avg1} on ${s.load?.cores} cores, ${s.load?.perCore} per core); slot ${s.slot}\n`
    + `  before: ${d(s.before)}\n  after:  ${d(s.after)}${s.diff?.length ? `\n  DIFF: ${s.diff.join('; ')}` : ''}`;
}

/** P2-1141 lint of scenarios.json: every relaunch step parses, never comes first, and runs on a godot scenario. */
export function checkScenarios(list) {
  const problems = [];
  let steps = 0;
  for (const sc of list || []) {
    (sc.steps || []).forEach((st, i) => {
      if (!st || st.relaunch === undefined) return;
      steps++;
      const r = parseRelaunchStep(st);
      if (!r.ok) problems.push(`${sc.name} step ${i + 1}: ${r.error}`);
      if (i === 0) problems.push(`${sc.name} step ${i + 1}: a relaunch as the first step quits a game that saved nothing yet`);
      if (sc.headless === true) problems.push(`${sc.name}: a relaunch scenario must draw (the continue is read in a shot)`);
    });
  }
  return { steps, problems };
}

/** Godot's user data folder of the project (no custom user dir): where user://saves_harness/ lives. */
export function userDataDir(projectName = 'Kalesh', { platform = process.platform, home = os.homedir(), env = process.env } = {}) {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Godot', 'app_userdata', projectName);
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Godot', 'app_userdata', projectName);
  return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'godot', 'app_userdata', projectName);
}

/** The project name in a project.godot text (config/name), or null. */
export function projectName(text) {
  const m = String(text || '').match(/^config\/name="([^"]+)"/m);
  return m ? m[1] : null;
}

/**
 * The harness save folders under `dir` (user://saves_harness/) with their newest file time, and which are leftovers:
 * no file written for `maxAgeH` hours (a live run writes at least its first autosave; a kept folder lives only for the
 * seconds between a quit and the next boot). `now` in ms.
 */
export function harnessSlots(dir, { now = Date.now(), maxAgeH = LEFTOVER_AGE_H } = {}) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    let st;
    try { st = fs.statSync(p); } catch { continue; }
    if (!st.isDirectory()) continue;
    let newest = st.mtimeMs;
    for (const f of fs.readdirSync(p)) {
      try { newest = Math.max(newest, fs.statSync(path.join(p, f)).mtimeMs); } catch { /* gone */ }
    }
    const ageH = (now - newest) / 3600000;
    out.push({ name, path: p, ageH: Math.round(ageH * 100) / 100, leftover: ageH >= maxAgeH });
  }
  return out.sort((a, b) => b.ageH - a.ageH);
}

/** Removes one harness save folder (files, then the folder); never anything outside a saves_harness folder. */
export function removeSlot(p) {
  const abs = path.resolve(String(p || ''));
  if (path.basename(path.dirname(abs)) !== 'saves_harness' || !SLOT_RE.test(path.basename(abs))) throw new Error(`refusing to remove ${abs}: not a folder of saves_harness`);
  if (!fs.existsSync(abs)) return false;
  fs.rmSync(abs, { recursive: true, force: true });
  return true;
}
