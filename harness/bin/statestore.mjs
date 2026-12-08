// One place for task state (P2-114). Every checkout (the main one, .worktrees/*) used to carry its own copy of
// harness/state/{backlog,state}.json, journal.md and friends, so every task branch edited them and every merge conflicted.
// Now the state files live in ONE state worktree in the git common dir (<common>/harness-state, a sparse checkout of
// harness/state, detached, created on demand). Every state writer takes a lock, syncs that tree to origin/main, changes the
// files there, commits "state: ..." and pushes it straight to main. Readers (status, next, the dashboard, procs) read the same
// tree, so they see the same state from every checkout. Task branches carry code and docs only.
//
// Local mode (no state tree, files in the checkout itself, nothing committed): a root that is not a git checkout (a scratch
// copy of the harness made by a test) or HARNESS_STATE=local. Node built-ins only; nothing here imports lib.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/** The files the state tree owns (relative to the tree). Anything else under harness/state stays a normal tracked file. */
export const STATE_FILES = [
  'harness/state/backlog.json', 'harness/state/state.json', 'harness/state/journal.md', 'harness/state/inbox.jsonl',
  'harness/state/inbox_acks.jsonl', 'harness/state/notices.jsonl', 'harness/state/milestones_status.json', 'harness/state/promises.json',
  'harness/state/replan.json', 'harness/state/refine.json', 'harness/design/REFINE.md',
];
/** The sparse patterns of the state tree: harness/state plus the refine page (P2-1078), which task.mjs writes from refine.json. */
export const SPARSE = ['/harness/state/', '/harness/design/REFINE.md'];
const TREE_NAME = 'harness-state';
const LOCK_NAME = 'harness-state.lock';

function git(cwd, args, { timeout = 60000, env } = {}) {
  try {
    const out = execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, env: env ? { ...process.env, ...env } : process.env });
    return { ok: true, out: out.trim() };
  } catch (e) { return { ok: false, out: String(e.stdout || '').trim(), err: String(e.stderr || e.message || '').trim() }; }
}
const warn = (m) => process.stderr.write(`state: ${m}\n`);

const infoCache = new Map();
/** { mode: 'git', common, tree, remote, branch } or { mode: 'local' } for a root. Cached per process. */
export function stateInfo(root) {
  const key = path.resolve(root);
  if (infoCache.has(key)) return infoCache.get(key);
  let info = { mode: 'local' };
  if (process.env.HARNESS_STATE !== 'local' && fs.existsSync(path.join(key, '.git'))) {
    const c = git(key, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    if (c.ok && c.out) {
      const remote = git(key, ['remote', 'get-url', 'origin']).ok && process.env.HARNESS_STATE_PUSH !== '0';
      info = { mode: 'git', common: c.out, tree: path.join(c.out, TREE_NAME), remote, branch: process.env.HARNESS_STATE_BRANCH || 'main', root: key };
    }
  }
  infoCache.set(key, info);
  return info;
}

/**
 * The git common dir of a checkout, read from the files alone (P2-270): no git process, no environment variable. A main
 * checkout's .git folder, or for a linked worktree the folder its ".git" file points at, followed by that folder's "commondir".
 * Null when the root is not a git checkout (a scratch copy made by a test).
 */
export function commonDirOf(root) {
  const dotgit = path.join(path.resolve(root), '.git');
  let st;
  try { st = fs.statSync(dotgit); } catch { return null; }
  if (st.isDirectory()) return dotgit;
  let gitdir;
  try { const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotgit, 'utf8')); if (!m) return null; gitdir = path.resolve(path.dirname(dotgit), m[1].trim()); }
  catch { return null; }
  try { return path.resolve(gitdir, fs.readFileSync(path.join(gitdir, 'commondir'), 'utf8').trim()); } catch { return gitdir; }
}

/**
 * A live (not committed) file of harness/state that every checkout and every process must share, such as agents.json (P2-270):
 * <common dir>/harness-state/harness/state/<name>, the same folder as the state tree's files. Resolved from the files alone, so
 * the cwd, a failing git, VITEST or HARNESS_STATE=local can never send one process to a different copy. A root that is not a
 * git checkout (a scratch copy) keeps it in its own harness/state.
 */
export function liveStateFile(root, name) {
  const common = commonDirOf(root);
  return common ? path.join(common, TREE_NAME, 'harness', 'state', name) : path.join(path.resolve(root), 'harness', 'state', name);
}
/** The live files ensureTree keeps when it (re)creates the tree folder. */
export const LIVE_FILES = ['agents.json'];

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** A mkdir lock in the common dir shared by every checkout. Steals a lock whose owner died or that is older than 3 minutes. */
function lock(info, name, waitMs = 90000) {
  const dir = path.join(info.common, name);
  const start = Date.now();
  for (;;) {
    try { fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'pid'), String(process.pid)); return () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } }; }
    catch {
      let stale = false;
      try {
        const pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
        stale = (pid && !alive(pid)) || Date.now() - fs.statSync(dir).mtimeMs > 180000;
      } catch { stale = Date.now() - (fs.existsSync(dir) ? fs.statSync(dir).mtimeMs : 0) > 5000; }
      if (stale) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* raced */ } continue; }
      if (Date.now() - start > waitMs) throw new Error(`state lock ${name} busy for ${waitMs / 1000} s`);
      sleep(100);
    }
  }
}

function baseRef(info) {
  if (info.remote) { git(info.root, ['fetch', '--quiet', 'origin', info.branch], { timeout: 30000 }); if (git(info.root, ['rev-parse', '--verify', '--quiet', `origin/${info.branch}`]).ok) return `origin/${info.branch}`; }
  for (const r of [info.branch, 'HEAD']) if (git(info.root, ['rev-parse', '--verify', '--quiet', r]).ok) return r;
  return 'HEAD';
}

/** A tree made before a pattern joined SPARSE gets the full list (P2-1078: the refine page). One git call when it is current. */
function ensureSparse(tree) {
  const have = git(tree, ['sparse-checkout', 'list']).out.split('\n').map((l) => l.trim()).filter(Boolean);
  if (SPARSE.every((p) => have.includes(p))) return;
  const r = git(tree, ['sparse-checkout', 'set', '--no-cone', ...SPARSE]);
  if (!r.ok) warn(`could not widen the state tree to ${SPARSE.join(' ')}: ${r.err}`);
}

/** Creates the state tree when it is missing. Returns its path. */
function ensureTree(info) {
  if (fs.existsSync(path.join(info.tree, '.git'))) return info.tree;
  const release = lock(info, LOCK_NAME + '.create');
  try {
    if (fs.existsSync(path.join(info.tree, '.git'))) return info.tree;
    git(info.root, ['worktree', 'prune']);
    const keep = {}; // live files written before the tree existed (P2-270) survive its creation
    for (const f of LIVE_FILES) { try { keep[f] = fs.readFileSync(path.join(info.tree, 'harness', 'state', f)); } catch { /* none */ } }
    try { fs.rmSync(info.tree, { recursive: true, force: true }); } catch { /* none */ }
    const base = baseRef(info);
    let r = git(info.root, ['worktree', 'add', '--detach', '--no-checkout', info.tree, base]);
    if (!r.ok) throw new Error(`cannot create the state worktree: ${r.err}`);
    git(info.tree, ['sparse-checkout', 'set', '--no-cone', ...SPARSE]);
    r = git(info.tree, ['checkout', '--detach', base]);
    if (!r.ok) throw new Error(`cannot check out the state worktree: ${r.err}`);
    for (const [f, bytes] of Object.entries(keep)) { try { fs.mkdirSync(path.join(info.tree, 'harness', 'state'), { recursive: true }); fs.writeFileSync(path.join(info.tree, 'harness', 'state', f), bytes); } catch { /* best effort */ } }
    return info.tree;
  } finally { release(); }
}

const resolved = new Map();
/**
 * The folder that holds harness/state for this root: the state tree (created on demand) or the root itself in local mode.
 * A read only process fast-forwards the tree to main at most once a minute (a state commit can arrive from another machine);
 * writers always sync. Under vitest an absent tree is not created (a unit test must not fetch or add worktrees to the real
 * repo): the root's own files are read instead.
 */
export function stateBase(root) {
  const info = stateInfo(root);
  if (info.mode === 'local') return path.resolve(root);
  const k = path.resolve(root);
  if (!resolved.has(k)) {
    if (process.env.VITEST && !process.env.HARNESS_STATE_CREATE && !fs.existsSync(path.join(info.tree, '.git'))) return k;
    ensureTree(info);
    refreshIfStale(info);
    resolved.set(k, info.tree);
  }
  return resolved.get(k);
}

const markerOf = (info) => path.join(info.common, `${TREE_NAME}.synced`);
const touchMarker = (info) => { try { fs.writeFileSync(markerOf(info), new Date().toISOString()); } catch { /* ok */ } };

function refreshIfStale(info) {
  if (process.env.VITEST || !info.remote) return;
  try { if (Date.now() - fs.statSync(markerOf(info)).mtimeMs < 60000) return; } catch { /* never synced */ }
  let release;
  try { release = lock(info, LOCK_NAME, 0); } catch { return; } // a writer is busy: it syncs anyway
  try { syncTree(info); touchMarker(info); } catch { /* offline: read what is there */ } finally { release(); }
}

/** A state file of a root without creating anything: the tree's copy when the tree exists, else the root's own. */
export function stateFile(root, rel) {
  const info = stateInfo(root);
  if (info.mode === 'git' && fs.existsSync(path.join(info.tree, '.git'))) return path.join(info.tree, rel);
  return path.join(root, rel);
}

const ident = (tree) => (git(tree, ['config', 'user.name']).out ? [] : ['-c', 'user.name=harness-state', '-c', 'user.email=state@harness.local']);
const present = (tree) => STATE_FILES.filter((f) => fs.existsSync(path.join(tree, f)));
const dirty = (tree) => git(tree, ['status', '--porcelain', '--', ...STATE_FILES]).out.split('\n').filter(Boolean).length > 0;

function commitAll(tree, message) {
  if (!dirty(tree)) return false;
  git(tree, ['add', '-A', '--', ...present(tree)]);
  const r = git(tree, [...ident(tree), 'commit', '--quiet', '--no-verify', '-m', message]);
  if (!r.ok) { warn(`commit failed: ${r.err}`); return false; }
  return true;
}

/** Brings the tree to the freshest main (fast-forward, or a rebase of local unpushed state commits). */
function syncTree(info) {
  const tree = info.tree;
  if (dirty(tree)) commitAll(tree, 'state: recovered uncommitted state'); // an earlier run was killed mid-write
  if (!info.remote) return;
  const f = git(info.root, ['fetch', '--quiet', 'origin', info.branch], { timeout: 30000 });
  if (!f.ok) { warn(`fetch failed (offline?), using the local state: ${f.err}`); return; }
  const target = `origin/${info.branch}`;
  if (!git(tree, ['rev-parse', '--verify', '--quiet', target]).ok) return;
  const anc = (a, b) => git(tree, ['merge-base', '--is-ancestor', a, b]).ok;
  if (anc('HEAD', target)) { git(tree, ['checkout', '--quiet', '--detach', target]); return; }
  if (anc(target, 'HEAD')) return; // ahead: a push is still owed
  const r = git(tree, [...ident(tree), 'rebase', '--quiet', target]);
  if (!r.ok) { git(tree, ['rebase', '--abort']); warn(`could not rebase local state commits onto ${target}: ${r.err}`); }
}

function pushTree(info) {
  if (!info.remote) return true;
  for (let i = 0; i < 4; i++) {
    const p = git(info.tree, ['push', '--quiet', 'origin', `HEAD:refs/heads/${info.branch}`], { timeout: 60000 });
    if (p.ok) return true;
    syncTree(info); // rejected because main moved: rebase onto it and try again
  }
  warn('push of the state commit failed; it stays in the state tree and goes out with the next state write');
  return false;
}

const open = new Map(); // root -> { info, release, depth }
/** Starts a state write: lock, then sync the tree. Reentrant. In local mode it only counts. */
export function beginWrite(root) {
  const k = path.resolve(root);
  const cur = open.get(k);
  if (cur) { cur.depth++; return; }
  const info = stateInfo(root);
  if (info.mode === 'local') { open.set(k, { info, release: () => {}, depth: 1 }); return; }
  ensureTree(info);
  resolved.set(k, info.tree);
  const release = lock(info, LOCK_NAME);
  try { syncTree(info); ensureSparse(info.tree); touchMarker(info); } catch (e) { release(); throw e; }
  open.set(k, { info, release, depth: 1 });
}

/** Ends a state write. ok: commit and push what changed (message); not ok: put the files back as they were. */
export function endWrite(root, { ok = true, message = 'state: update' } = {}) {
  const k = path.resolve(root);
  const cur = open.get(k);
  if (!cur) return;
  if (--cur.depth > 0) return;
  open.delete(k);
  try {
    if (cur.info.mode === 'local') return;
    const tree = cur.info.tree;
    if (ok) {
      const committed = commitAll(tree, message);
      const ahead = cur.info.remote && Number(git(tree, ['rev-list', '--count', `origin/${cur.info.branch}..HEAD`]).out || 0) > 0;
      if (committed || ahead) pushTree(cur.info);
    }
    else {
      const tracked = git(tree, ['ls-files', '--', ...STATE_FILES]).out.split('\n').filter(Boolean);
      if (tracked.length) git(tree, ['checkout', '--quiet', '--', ...tracked]);
      const loose = present(tree).filter((f) => !tracked.includes(f));
      if (loose.length) git(tree, ['clean', '-fq', '--', ...loose]);
    }
  } finally { cur.release(); }
}

/** Runs fn (sync) as one state write. */
export function withStateWrite(root, message, fn) {
  beginWrite(root);
  let ok = false;
  try { const r = fn(); ok = true; return r; } finally { endWrite(root, { ok, message }); }
}
