#!/usr/bin/env node
// Process registry and reaper (P2-142, audit S20): what is running on this machine for this repo, and why.
//   node harness/bin/procs.mjs register --task <id> --purpose "<one line>" [--pid <pid>] [--kind shell]
//   node harness/bin/procs.mjs run --task <id> --purpose "<one line>" -- <command ...>   (a long shell, registered while it runs)
//   node harness/bin/procs.mjs list [--json]        node harness/bin/procs.mjs unregister <pid>
//   node harness/bin/procs.mjs reap [--task <id>] [--yes] [--min-age <s>]   (a dry run unless --yes)
// Registry: one JSON file per pid in <git common dir>/kalesh-procs/ (shared by every worktree, like the heavy lock); a scratch
// copy (HARNESS_ROOT) keeps its own under harness/state/procs/. heavylock.mjs registers every heavy check (verify, shoot,
// motion, reel, npm test); their Godot, Chromium and ffmpeg runs are their children and are listed under them.
// The reaper kills only what it can prove belongs to a finished task
// (done, skipped or blocked in the freshest backlog of all checkouts):
//  1. a registered process of that task (its start time still matches, so a reused pid is never hit), with its children;
//  2. an orphan (parent gone, ppid 1) Godot, ffmpeg, Remotion or Chromium run started from this repo (its working folder or
//     command line is in the repo; a Godot also carries the harness's --quit-after), whose checkout's task branch is that task.
// It never touches: the dashboard port, cloudflared, Godot editors and play copies, apps under /Applications (except a harness
// Godot run), itself or its parents, anything of a task still doing, anything whose task it cannot name.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, readJSON, nowISO, config } from './lib.mjs';
import { stateFile } from './statestore.mjs';

const mainRoot = (root) => (path.basename(path.dirname(root)) === '.worktrees' ? path.dirname(path.dirname(root)) : root);
export const MAIN = mainRoot(ROOT);
const TASK_BRANCH = /^task\/([A-Z0-9]+-\d+)/;
const FAMILY = /godot|ffmpeg|ffprobe|remotion|chromium|chrome-headless-shell|headless_shell|google chrome for testing/i;
const EDITOR_ARGS = /(^|\s)(-e|--editor|-p|--project-manager)(\s|$)/;
const PROTECTED_NAMES = /cloudflared/i;

/** The registry folder: KALESH_PROCS_DIR, else a scratch copy's own folder, else the git common dir (all worktrees share it). */
export function procsDir() {
  if (process.env.KALESH_PROCS_DIR) return path.resolve(process.env.KALESH_PROCS_DIR);
  if (process.env.HARNESS_ROOT) return path.join(ROOT, 'harness', 'state', 'procs');
  let common;
  try { common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { common = path.join(MAIN, '.git'); }
  return path.join(path.resolve(ROOT, common), 'kalesh-procs');
}

// ---- the process table ----------------------------------------------------------------------------------------------

/** Every process: { pid, ppid, start (ms), lstart (the raw ps string), comm (executable path), args }. */
export function processTable() {
  const env = { ...process.env, LC_ALL: 'C', LANG: 'C' };
  const run = (fmt) => execFileSync('ps', ['-axww', '-o', fmt], { encoding: 'utf8', env, maxBuffer: 32 * 1024 * 1024 });
  const comm = new Map();
  for (const l of run('pid=,comm=').split('\n')) { const m = l.match(/^\s*(\d+)\s+(.*)$/); if (m) comm.set(Number(m[1]), m[2].trim()); }
  const out = [];
  for (const l of run('pid=,ppid=,lstart=,args=').split('\n')) {
    const m = l.match(/^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/);
    if (!m) continue;
    const pid = Number(m[1]);
    out.push({ pid, ppid: Number(m[2]), lstart: m[3].replace(/\s+/g, ' '), start: Date.parse(m[3]), comm: comm.get(pid) || '', args: m[4] });
  }
  return out;
}

/** Working folders of the given pids (lsof), as a Map pid -> path. */
export function cwdOf(pids) {
  const res = new Map();
  if (!pids.length) return res;
  let txt = '';
  try { txt = execFileSync('lsof', ['-a', '-p', pids.join(','), '-d', 'cwd', '-Fn'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { txt = e.stdout || ''; }
  let cur = 0;
  for (const l of txt.split('\n')) { if (l[0] === 'p') cur = Number(l.slice(1)); else if (l[0] === 'n' && cur) res.set(cur, l.slice(1)); }
  return res;
}

/** Pids listening on the dashboard port (never reaped). */
function listenersOn(port) {
  try { return execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean).map(Number); } catch { return []; }
}

export function descendants(table, pid) {
  const kids = new Map();
  for (const p of table) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p); }
  const out = []; const stack = [pid]; const seen = new Set([pid]);
  while (stack.length) for (const c of kids.get(stack.pop()) || []) if (!seen.has(c.pid)) { seen.add(c.pid); out.push(c); stack.push(c.pid); }
  return out;
}

export function ancestors(table, pid) {
  const by = new Map(table.map((p) => [p.pid, p]));
  const out = new Set(); let p = by.get(pid);
  while (p && p.ppid > 1 && !out.has(p.ppid)) { out.add(p.ppid); p = by.get(p.ppid); }
  return out;
}

// ---- the registry -------------------------------------------------------------------------------------------------

/** The task a checkout works on, from its branch name (task/<id>-slug), or ''. */
export function branchTask(dir) {
  try { return (execFileSync('git', ['-C', dir, 'symbolic-ref', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().match(TASK_BRANCH) || [])[1] || ''; } catch { return ''; }
}

/** Registers a process. Returns the entry. The task defaults to KALESH_TASK, then the checkout's task branch. */
export function register({ pid = process.pid, task, purpose, kind = 'shell', owner } = {}, dir = procsDir()) {
  const me = processTable().find((p) => p.pid === Number(pid));
  if (!me) throw new Error(`no process ${pid}`);
  const entry = {
    pid: Number(pid), task: String(task ?? process.env.KALESH_TASK ?? branchTask(ROOT) ?? '').trim(),
    purpose: String(purpose || '').replace(/\s+/g, ' ').trim() || path.basename(me.comm), kind: String(kind),
    checkout: ROOT, owner: Number(owner ?? me.ppid), started: new Date(me.start).toISOString(), lstart: me.lstart,
    cmd: me.args.slice(0, 300), registeredAt: nowISO(),
  };
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${entry.pid}.json`);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(entry, null, 2) + '\n');
  fs.renameSync(`${file}.tmp`, file);
  return entry;
}

export function unregister(pid, dir = procsDir()) {
  const file = path.join(dir, `${Number(pid)}.json`);
  if (!fs.existsSync(file)) return false;
  fs.rmSync(file, { force: true });
  return true;
}

/** Registers this process and removes the entry when it exits. Never throws (a registry problem must not stop a check). */
export function registerSelf(opts) {
  try {
    const e = register({ ...opts, pid: process.pid });
    process.on('exit', () => { try { fs.rmSync(path.join(procsDir(), `${e.pid}.json`), { force: true }); } catch { /* gone */ } });
    return e;
  } catch { return null; }
}

export function readRegistry(dir = procsDir()) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)); } catch { return []; }
  const out = [];
  for (const f of names) { try { out.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* half written */ } }
  return out;
}

// ---- the plan -----------------------------------------------------------------------------------------------------

/**
 * Task statuses { id: status } from the freshest backlog of all checkouts (the main one and every .worktrees/<name>): each
 * checkout holds the backlog of its own branch, and the orchestrator writes task.mjs state in whichever one it is working in,
 * so the main checkout's copy is often hours old (seen 2026-11-16: a done task read as todo there). Freshest = newest `updated`.
 */
export function taskStatuses(root = MAIN) {
  // P2-114: the state tree's backlog is the one every checkout shares; the old per checkout copies stay as candidates (freshest wins).
  const files = [stateFile(root, 'harness/state/backlog.json'), path.join(root, 'harness', 'state', 'backlog.json')];
  try { for (const d of fs.readdirSync(path.join(root, '.worktrees'))) files.push(path.join(root, '.worktrees', d, 'harness', 'state', 'backlog.json')); } catch { /* no worktrees */ }
  let best = null; let bestAt = -1;
  for (const f of files) {
    const b = readJSON(f, null);
    if (!b?.tasks) continue;
    let at = Date.parse(b.updated || '');
    if (!Number.isFinite(at)) { try { at = fs.statSync(f).mtimeMs; } catch { at = 0; } }
    if (at > bestAt) { best = b; bestAt = at; }
  }
  return Object.fromEntries((best?.tasks || []).map((t) => [t.id, t.status]));
}

// Only these count as finished. `todo` does not: a stale backlog shows a running task as todo, and a failed task goes back to
// todo while its builder may still be cleaning up.
const FINISHED = new Set(['done', 'skipped', 'blocked', 'partial']); // partial (P2-129): merged, its builder is gone

const under = (p, root) => { const a = String(p || '').toLowerCase(); const r = root.toLowerCase().replace(/\/$/, ''); return a === r || a.startsWith(r + '/'); };

/** The checkout folder holding a path: <main>/.worktrees/<name>, else the main checkout. */
export function checkoutOf(p, main = MAIN) {
  const wt = path.join(main, '.worktrees') + '/';
  if (String(p).toLowerCase().startsWith(wt.toLowerCase())) return path.join(main, '.worktrees', String(p).slice(wt.length).split('/')[0]);
  return main;
}

/** Is this unregistered process a harness run of the right family, started from this repo? (cwd may be undefined.) */
export function familyOrphan(p, { root = MAIN, cwd } = {}) {
  if (p.ppid !== 1) return null;
  const name = path.basename(p.comm || '');
  if (!FAMILY.test(name) || PROTECTED_NAMES.test(p.comm)) return null;
  const isGodot = /godot/i.test(name);
  if (isGodot && (!/--quit-after/.test(p.args) || EDITOR_ARGS.test(p.args))) return null;
  if (/\/harness\/reports\/play\//.test(p.args) || (cwd && /\/harness\/reports\/play\//.test(cwd))) return null;
  if (/^\/(Applications|System)\//.test(p.comm) && !isGodot) return null;
  if (!under(cwd, root) && !p.args.toLowerCase().includes(root.toLowerCase())) return null;
  return name;
}

/**
 * Pure: what to reap. Inputs are the process table, the registry, the task statuses, the cwd map and the protected pids.
 * Returns { kill: [{ pid, lstart, name, task, reason, tree: [{pid, lstart, name}] }], keep: [{ pid, name, task, reason }], prune: [pid] }.
 */
export function planReap({ table, registry, statuses, cwds = new Map(), protect = new Set(), self = process.pid, root = MAIN, task = null,
  minAgeMs = 60000, now = Date.now(), branchOf = branchTask }) {
  const by = new Map(table.map((p) => [p.pid, p]));
  const guard = new Set([self, ...ancestors(table, self), ...protect]);
  const kill = []; const keep = []; const prune = []; const taken = new Set();
  const done = (t) => !!t && FINISHED.has(statuses[t]);
  const tree = (p) => [p, ...descendants(table, p.pid)].map((x) => ({ pid: x.pid, lstart: x.lstart, name: path.basename(x.comm || x.args.split(' ')[0]) }));
  const blocked = (p) => [p, ...descendants(table, p.pid)].find((x) => guard.has(x.pid) || PROTECTED_NAMES.test(x.comm));
  for (const e of registry) {
    const p = by.get(e.pid);
    if (!p || p.lstart !== e.lstart) { prune.push(e.pid); continue; }
    taken.add(p.pid);
    const name = path.basename(p.comm);
    if (task && e.task !== task) continue;
    if (!done(e.task)) { keep.push({ pid: p.pid, name, task: e.task, reason: e.task ? (statuses[e.task] ? `task ${e.task} is ${statuses[e.task]}` : `task ${e.task} is not in the backlog`) : 'no task' }); continue; }
    const b = blocked(p);
    if (b) { keep.push({ pid: p.pid, name, task: e.task, reason: `protected (pid ${b.pid})` }); continue; }
    kill.push({ pid: p.pid, lstart: p.lstart, name, task: e.task, reason: `registered "${e.purpose}", task ${e.task} is ${statuses[e.task]}`, tree: tree(p) });
  }
  const regTask = new Map(registry.map((e) => [e.pid, e.task]));
  for (const p of table) {
    if (taken.has(p.pid) || guard.has(p.pid)) continue;
    const cwd = cwds.get(p.pid);
    const name = familyOrphan(p, { root, cwd });
    if (!name) continue;
    if (kill.some((k) => k.tree.some((x) => x.pid === p.pid))) continue;
    const t = regTask.get(p.pid) || (cwd && under(cwd, root) ? branchOf(checkoutOf(cwd, root)) : '');
    if (task && t !== task) continue;
    if (now - p.start < minAgeMs) { keep.push({ pid: p.pid, name, task: t, reason: 'orphan, too young' }); continue; }
    if (!done(t)) { keep.push({ pid: p.pid, name, task: t, reason: t ? `orphan, but task ${t} is ${statuses[t] || 'unknown'}` : 'orphan, but its task cannot be named' }); continue; }
    const b = blocked(p);
    if (b) { keep.push({ pid: p.pid, name, task: t, reason: `protected (pid ${b.pid})` }); continue; }
    kill.push({ pid: p.pid, lstart: p.lstart, name, task: t, reason: `orphan ${name} (parent gone), task ${t} is ${statuses[t]}`, tree: tree(p) });
  }
  return { kill, keep, prune };
}

/** Gathers the live inputs and plans. */
export function plan({ task = null, minAgeMs = 60000, dir = procsDir(), statuses = {} } = {}) {
  const table = processTable();
  const registry = readRegistry(dir);
  const ports = [Number(config().dashboardPort) || 4488, 4488];
  const protect = new Set(ports.flatMap(listenersOn));
  const cands = table.filter((p) => p.ppid === 1 && FAMILY.test(path.basename(p.comm || '')) && !/^\/System\//.test(p.comm)).map((p) => p.pid);
  // lsof prints resolved paths (/private/var/...); map them back onto MAIN as the repo knows it.
  let real = MAIN; try { real = fs.realpathSync(MAIN); } catch { /* keep */ }
  const cwds = new Map([...cwdOf(cands)].map(([pid, c]) => [pid, real !== MAIN && c.toLowerCase().startsWith(real.toLowerCase()) ? MAIN + c.slice(real.length) : c]));
  return { table, registry, ...planReap({ table, registry, statuses: { ...taskStatuses(), ...statuses }, cwds, protect, task, minAgeMs }) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Sends TERM to every planned tree, then KILL to survivors whose start time still matches. Returns the pids signalled. */
export async function kill(planned, { graceMs = 3000 } = {}) {
  const targets = planned.flatMap((k) => k.tree);
  const same = () => { const now = new Map(processTable().map((p) => [p.pid, p.lstart])); return targets.filter((t) => now.get(t.pid) === t.lstart); };
  for (const t of same()) { try { process.kill(t.pid, 'SIGTERM'); } catch { /* gone */ } }
  const until = Date.now() + graceMs;
  while (Date.now() < until && same().length) await sleep(150);
  for (const t of same()) { try { process.kill(t.pid, 'SIGKILL'); } catch { /* gone */ } }
  return targets.map((t) => t.pid);
}

/** Plans, prints and (with yes) kills and prunes. Returns { killed, wouldKill, kept, pruned }. */
// statuses: task statuses that override the main checkout's backlog (task.mjs done passes the task it just closed, since it may
// run in another checkout, such as .worktrees/state).
export async function reap({ task = null, yes = false, minAgeMs = 60000, quiet = false, log = console.log, statuses = {} } = {}) {
  const dir = procsDir();
  const p = plan({ task, minAgeMs, dir, statuses });
  const say = quiet ? () => {} : log;
  for (const k of p.kill) say(`${yes ? 'reap' : 'would reap'} ${k.pid} ${k.name}${k.tree.length > 1 ? ` (+${k.tree.length - 1} children)` : ''}: ${k.reason}`);
  if (!quiet && !yes) for (const k of p.keep) log(`keep ${k.pid} ${k.name}: ${k.reason}`);
  let killed = [];
  if (yes) {
    if (p.kill.length) killed = await kill(p.kill);
    for (const pid of [...p.prune, ...p.kill.map((k) => k.pid)]) fs.rmSync(path.join(dir, `${pid}.json`), { force: true });
  }
  if (!p.kill.length && !quiet) say(task ? `reap: nothing of ${task} to reap` : 'reap: nothing to reap');
  return { killed, wouldKill: p.kill, kept: p.keep, pruned: yes ? p.prune : [] };
}

// ---- the dashboard view -------------------------------------------------------------------------------------------

/** Live registered processes with age and children, for the dashboard and `list`. Dead entries are left out. */
export function liveProcesses({ table = processTable(), registry = readRegistry(), now = Date.now() } = {}) {
  const by = new Map(table.map((p) => [p.pid, p]));
  return registry.filter((e) => by.get(e.pid)?.lstart === e.lstart).map((e) => {
    const kids = descendants(table, e.pid);
    const counts = {};
    for (const k of kids) { const n = path.basename(k.comm || '?'); counts[n] = (counts[n] || 0) + 1; }
    return { pid: e.pid, task: e.task, purpose: e.purpose, kind: e.kind, lane: path.basename(e.checkout) === path.basename(MAIN) ? 'main' : path.basename(e.checkout),
      started: e.started, ageS: Math.round((now - Date.parse(e.started)) / 1000), children: Object.entries(counts).map(([n, c]) => (c > 1 ? `${n} x${c}` : n)) };
  }).sort((a, b) => a.started.localeCompare(b.started));
}

const age = (s) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

// ---- CLI ----------------------------------------------------------------------------------------------------------

function parse(argv) {
  const pos = []; const o = {}; let rest = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--') { rest = argv.slice(i + 1); break; }
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else pos.push(argv[i]);
  }
  return { pos, o, rest };
}

async function main(argv) {
  const { pos, o, rest } = parse(argv);
  const cmd = pos[0];
  if (cmd === 'register') {
    const e = register({ pid: o.pid ? Number(o.pid) : process.ppid, task: o.task === true ? '' : o.task, purpose: o.purpose, kind: o.kind || 'shell' });
    console.log(`registered ${e.pid} (${e.task || 'no task'}): ${e.purpose}`); return 0;
  }
  if (cmd === 'unregister') { console.log(unregister(pos[1]) ? `unregistered ${pos[1]}` : `no entry for ${pos[1]}`); return 0; }
  if (cmd === 'run') {
    if (!rest?.length) { console.log('usage: procs.mjs run --task <id> --purpose "<one line>" -- <command ...>'); return 1; }
    registerSelf({ task: o.task === true ? undefined : o.task, purpose: o.purpose || rest.join(' ').slice(0, 80), kind: o.kind || 'shell' });
    const child = spawn(rest[0], rest.slice(1), { stdio: 'inherit' });
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { child.kill(s); });
    return await new Promise((r) => child.on('exit', (c, s) => r(c ?? (s ? 1 : 0))));
  }
  if (cmd === 'list') {
    const live = liveProcesses();
    if (o.json) { console.log(JSON.stringify(live, null, 2)); return 0; }
    if (!live.length) console.log('no registered processes running');
    for (const p of live) console.log(`${p.pid}  ${p.task || '-'}  ${p.lane}  ${age(p.ageS)}  ${p.purpose}${p.children.length ? `  [${p.children.join(', ')}]` : ''}`);
    return 0;
  }
  if (cmd === 'reap') {
    const r = await reap({ task: o.task && o.task !== true ? o.task : null, yes: !!o.yes, minAgeMs: o['min-age'] !== undefined ? Number(o['min-age']) * 1000 : 60000 });
    if (!o.yes && r.wouldKill.length) console.log('dry run: add --yes to reap');
    return 0;
  }
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  return cmd ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.log(`procs: ${e.message}`); process.exitCode = 1; });
}
