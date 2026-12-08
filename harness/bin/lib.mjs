// Shared helpers for harness scripts. Node built-ins only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { execSync, execFileSync } from 'node:child_process';
import { stateBase, stateFile, beginWrite, endWrite, withStateWrite, liveStateFile } from './statestore.mjs';

// HARNESS_ROOT points the whole harness at a scratch copy (tests run in one); it is never set in normal use.
export const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const H = (...p) => path.join(ROOT, 'harness', ...p);
export const R = (...p) => path.join(ROOT, ...p);

// P2-114: the state files (backlog, state, journal, inbox, notices, milestone status, agents) live in the state worktree of
// the git common dir (harness/bin/statestore.mjs), not in the checkout, so every checkout reads and writes the same ones.
// The getters resolve the folder on first use (a scratch root or HARNESS_STATE=local keeps them in the root itself).
const SP = (f) => path.join(stateBase(ROOT), 'harness', 'state', f);
export const PATHS = {
  get backlog() { return SP('backlog.json'); },
  get state() { return SP('state.json'); },
  get journal() { return SP('journal.md'); },
  decisions: H('state', 'decisions.md'),
  knowledge: H('state', 'knowledge.md'),
  get inbox() { return SP('inbox.jsonl'); },
  get inboxAcks() { return SP('inbox_acks.jsonl'); },
  // P2B-106: dashboard notices (push failures and similar), managed with harness/bin/notice.mjs.
  get notices() { return SP('notices.jsonl'); },
  // P2-132: promises the replies made, tracked until true (harness/bin/promises.mjs).
  get promises() { return SP('promises.json'); },
  // P2-134: replan items, owner notes triaged as direction (harness/bin/triage.mjs); open ones make `next` print REPLAN.
  get replan() { return SP('replan.json'); },
  // P2-1078: the refine register (harness/bin/refine_lib.mjs), written only by task.mjs; its page is written beside it in the
  // state tree (statestore.mjs STATE_FILES), so every state write lands both on main together.
  get refine() { return SP('refine.json'); },
  get refinePage() { return path.join(stateBase(ROOT), 'harness', 'design', 'REFINE.md'); },
  // Agents now (P2-050): who is working, one line each, managed with harness/bin/agents.mjs. Live file, not committed.
  // P2-270: one path for every process (agents.mjs, the dashboard) from any checkout, cwd or env: <common>/harness-state/
  // harness/state/agents.json, resolved from the files alone (statestore.mjs liveStateFile), never the checkout's own copy.
  get agents() { return liveStateFile(ROOT, 'agents.json'); },
  // Milestones: the playable end-to-end units of the game (levels, missions, stages, quests). Word and files in kit.config.json.
  get milestoneStatus() { return SP('milestones_status.json'); },
  milestones: H('data', 'milestones.json'),
  config: H('kit.config.json'),
  reqAssets: H('requests', 'assets.json'),
  reqSfx: H('requests', 'sfx.json'),
  reqMusic: H('requests', 'music.json'),
  reqVoice: H('requests', 'voice.json'),
  reportLatest: H('reports', 'latest.json'),
  reportHistory: H('reports', 'history'),
  shots: H('reports', 'shots'),
  inboxDir: R('assets_inbox'),
  publicAssets: R('public', 'assets'),
  manifest: R('public', 'assets', 'manifest.json'),
};

/** A state write (P2-114): lock the state tree, sync it to main; endStateWrite commits "state: ..." and pushes it. Reentrant. */
export const beginStateWrite = () => beginWrite(ROOT);
export const endStateWrite = (opts) => endWrite(ROOT, opts);
/** Runs fn as one state write and lands it on main (use for any script that writes the state files). */
export const stateWrite = (message, fn) => withStateWrite(ROOT, message, fn);
/** Path of a state file of another root (harness/bin scripts that take a root): the state tree's copy when there is one. */
export const stateFileOf = (root, rel) => stateFile(root, rel);

/** harness/kit.config.json merged over the defaults (see harness/kit.config.json for what each key means). */
export const CONFIG_DEFAULTS = {
  game: 'the game', owner: 'the owner', milestoneWord: 'level', milestoneScripts: 'harness/verify/milestones',
  pageQuery: 'debug=1&verify=1', buildDir: 'dist', publicDir: 'public', dashboardPort: 4477, sessionLogLimitMB: 15,
  artPass: { intents: 8, tasksSince: 6 }, perfBudgetsFile: 'harness/verify/perf_budgets.json',
  treeHashPaths: null, target: 'web',
};
let configCache = null;
export function config() {
  if (configCache) return configCache;
  let c = {};
  try { c = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'kit.config.json'), 'utf8')); } catch { /* defaults */ }
  configCache = { ...CONFIG_DEFAULTS, ...c, artPass: { ...CONFIG_DEFAULTS.artPass, ...(c.artPass || {}) } };
  return configCache;
}

export function readJSON(file, fallback = undefined) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { if (fallback !== undefined) return fallback; throw new Error(`Cannot read ${path.relative(ROOT, file)}: ${e.message}`); }
}

export function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

export function readJSONL(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

export function appendJSONL(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + '\n');
}

export function nowISO() { return new Date().toISOString(); }
export function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function appendJournal(line) {
  fs.mkdirSync(path.dirname(PATHS.journal), { recursive: true });
  fs.appendFileSync(PATHS.journal, `- ${stamp()} ${line.replace(/\s+/g, ' ').trim()}\n`);
}

export function git(cmd) {
  try { return execSync(`git ${cmd}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
  catch { return ''; }
}

/**
 * The newest commits of the first folder in `dirs` where git log works (P2-270: the dashboard Commits list said "No commits
 * yet" when its one git call failed silently). { commits: ['<sha> <subject>', ...], error: null } or { commits: [], error }
 * naming why, so the page can show the reason instead of an empty list. `run` is for tests.
 */
export function recentCommits(dirs, n = 12, run = (dir) => execFileSync('git', ['-C', dir, 'log', '--oneline', `-${n}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 })) {
  let error = 'no folder to read';
  for (const dir of [...new Set(dirs.filter(Boolean))]) {
    if (!fs.existsSync(dir)) { error = `${dir} does not exist`; continue; }
    try { return { commits: String(run(dir)).split('\n').map((l) => l.trim()).filter(Boolean), error: null }; }
    catch (e) { error = `git log in ${dir} failed: ${String(e.stderr || e.message || e).trim().split('\n')[0]}`; }
  }
  return { commits: [], error };
}

// Parse "--flag value" and "--flag=value" plus positionals. `booleans` (P5-089) names flags that never take a value, so
// `--no-build camera_jump` keeps camera_jump as a positional instead of no-build="camera_jump".
export function parseArgs(argv, { booleans = [], repeat = [] } = {}) {
  // repeat: flags that may be given more than once; their values are joined with '|' instead of the last one winning silently.
  const put = (out, k, v) => { out[k] = repeat.includes(k) && typeof out[k] === 'string' && typeof v === 'string' ? `${out[k]}|${v}` : v; };
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) { put(out, a.slice(2, eq), a.slice(eq + 1)); continue; }
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--') || booleans.includes(key)) out[key] = true;
      else { put(out, key, next); i++; }
    } else out._.push(a);
  }
  return out;
}

/**
 * P5-057: the flag check of a measuring tool, before it builds or writes anything. `known` lists the long flags the tool
 * reads (without `--`). Returns { exit: null } to go on, { exit: 0, text: usage } for --help / -h, or { exit: 2, text }
 * for an unknown flag or a stray word (a typo must never start a long run that overwrites committed proof).
 */
export function checkCliArgs(args, known, usage) {
  if (args.help || args.h || args._.includes('-h')) return { exit: 0, text: usage };
  const unknown = Object.keys(args).filter((k) => k !== '_' && !known.includes(k)).map((k) => `--${k}`);
  const stray = args._.map(String);
  if (unknown.length || stray.length) return { exit: 2, text: `unknown ${[...unknown, ...stray].join(' ')}\n\n${usage}` };
  return { exit: null };
}
/** Parses argv with parseArgs and applies checkCliArgs: prints usage and exits on --help or an unknown flag. */
export function cliArgs(argv, known, usage) {
  const args = parseArgs(argv);
  const r = checkCliArgs(args, known, usage);
  if (r.exit === 0) { console.log(r.text); process.exit(0); }
  if (r.exit !== null) { console.log(r.text); process.exit(r.exit); }
  return args;
}

// ---- asset request status (derived from files, never stored) ----
export function manifest() { return readJSON(PATHS.manifest, { images: {}, audio: {}, models: {} }); }
// The delivered file of an id, whichever kind it is: image, audio or rigged model.
export function manifestEntry(man, id) { return man.images?.[id] || man.audio?.[id] || man.models?.[id]; }
export function inboxFile(id) {
  if (!fs.existsSync(PATHS.inboxDir)) return null;
  const f = fs.readdirSync(PATHS.inboxDir).find((n) => n.startsWith(id + '.') && fs.statSync(path.join(PATHS.inboxDir, n)).isFile());
  return f ? path.join(PATHS.inboxDir, f) : null;
}
// waiting: nothing uploaded | received: uploaded, not processed yet | ready: in the game | redo: Claude asked for a new version
export function statusOf(id, req, man = manifest()) {
  const inMan = manifestEntry(man, id);
  if (req?.redo && (!inMan || Date.parse(inMan.ingestedAt || 0) < Date.parse(req.redo.at))) return inboxFile(id) ? 'received' : 'redo';
  if (inMan) return 'ready';
  if (inboxFile(id)) return 'received';
  return 'waiting';
}

// Lists: ids are comma-separated; free-text lists (acceptance criteria) are '|' separated.
export function splitList(v, sep = /[|,]/) {
  if (!v || v === true) return [];
  return String(v).split(sep).map((s) => s.trim()).filter(Boolean);
}

// Tiny lock so parallel agents (and the dashboard's ingest) do not lose writes to harness/requests/*.json.
const LOCK = path.join(ROOT, 'harness', 'state', '.requests.lock');
export function withLock(fn) {
  const start = Date.now();
  for (;;) {
    try { fs.mkdirSync(path.dirname(LOCK), { recursive: true }); fs.mkdirSync(LOCK); break; }
    catch {
      try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 30000) fs.rmdirSync(LOCK); } catch { /* raced */ }
      if (Date.now() - start > 20000) throw new Error('requests lock busy for 20 s');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(LOCK); } catch { /* ok */ } }
}

/**
 * The paths whose content decides a verify run: the game (src, the Godot project in game/, tools/, public, index.html, package and build config, the
 * milestone data in harness/data) and the verify scripts and their inputs (harness/bin, harness/verify, the look proof
 * poses). Everything else (docs, harness/state, harness/reports, harness/design, harness/requests, look proof output,
 * CLAUDE.md, .claude, assets_inbox, and junk a verifier leaves untracked in its snapshot) is left out of treeHash.
 * kit.config.json `treeHashPaths` replaces the list for a repo with another layout.
 */
/** Bump when TREE_HASH_PATHS, TREE_SKIP, TREE_STRIP or the hash method changes: reports record it, so freshreport can say why an older run never matches. */
export const TREE_RULE = 4;
export const TREE_HASH_PATHS = [
  'src', 'public', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.node.json',
  'vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vitest.config.ts', 'vitest.config.mts', 'build',
  'harness/bin', 'harness/verify', 'harness/data', 'harness/look_proof/poses.json', 'game', 'tools',
];
/**
 * P2-306: score and state files under the hashed paths, left out of treeHash. Judges, critics, triage and the brief
 * tools write them after a builder's quick run (a score, rule or ledger commit); the game and the bake never read them
 * (the dressing reads reality_scores.json only when `npm run plots` runs, and its output in game/ is hashed). Exact
 * paths (a folder: all of it): harness/data/areas/rules.json, the zoning rules, still counts. Every other harness/data
 * file (dressing.json, zones.json, the fixtures, the areas) stays in. The checks hash (checkcache.mjs) adds them back,
 * since tests read them.
 */
export const TREE_SKIP = ['harness/data/reality_scores.json', 'harness/data/rules.json', 'harness/data/brief_digest.json', 'harness/data/benchmark_complaints.json', 'harness/data/critic'];
/** P2-306: the state fields of a kind in harness/data/asset_library.json (set from the scores by asset_library.mjs), and its date. */
export function stripLibraryState(doc) {
  const out = { ...doc };
  delete out.generated;
  out.kinds = (doc.kinds || []).map((k) => {
    const kk = { ...k };
    delete kk.score; delete kk.state; delete kk.stateReason;
    if (kk.intake && typeof kk.intake === 'object') { kk.intake = { ...kk.intake }; delete kk.intake.state; delete kk.intake.stateReason; }
    return kk;
  });
  return out;
}
/** P2-306: files hashed through a filter (path -> parsed JSON -> the JSON that counts). A file that does not parse is hashed as it is. */
export const TREE_STRIP = { 'harness/data/asset_library.json': stripLibraryState };
/** The hashed paths: kit.config.json `treeHashPaths`, else TREE_HASH_PATHS. */
export function treeHashPaths() { const c = config().treeHashPaths; return Array.isArray(c) && c.length ? c : TREE_HASH_PATHS; }

/**
 * Content hash of the TREE_HASH_PATHS part of the working tree as git would commit it (tracked plus untracked, ignored
 * files left out). A builder's uncommitted tree and the verify snapshot of the commit made from it give the same hash,
 * so the verifier can reuse the builder's quick run (owner, 2026-10-09). It starts from an empty index, so
 * nothing outside the allow list (state commits, docs, a snapshot's node_modules symlink, look proof junk) counts, and
 * neither do the TREE_SKIP files or the TREE_STRIP state fields (P2-306: a score commit after the builder's run keeps it).
 * full: true (the checks hash, P2-304) hashes TREE_SKIP and TREE_STRIP files whole, as the tests read them.
 */
export function treeHash(root = ROOT, { files = null, full = false } = {}) {
  const idx = path.join(os.tmpdir(), `harness-tree-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.idx`);
  try {
    const env = { ...process.env, GIT_INDEX_FILE: idx };
    // git add fails on a pathspec that matches nothing, so pass only the ones present (a deleted path just drops out).
    const paths = treeHashPaths().filter((p) => fs.existsSync(path.join(root, p)));
    const skip = full ? [] : TREE_SKIP.map((p) => `:(exclude,literal)${p}`);
    if (paths.length) execFileSync('git', ['add', '-A', '--', ...paths, ...skip], { cwd: root, env, stdio: 'ignore' });
    if (!full) {
      for (const [rel, strip] of Object.entries(TREE_STRIP)) {
        const f = path.join(root, rel);
        if (!fs.existsSync(f) || !paths.some((p) => rel === p || rel.startsWith(`${p}/`))) continue;
        let text;
        try { text = JSON.stringify(strip(JSON.parse(fs.readFileSync(f, 'utf8')))); } catch { continue; } // not JSON: hashed as it is
        const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: root, env, input: text, encoding: 'utf8' }).trim();
        execFileSync('git', ['update-index', '--add', '--cacheinfo', `100644,${blob},${rel}`], { cwd: root, env, stdio: 'ignore' });
      }
    }
    // files (P2-304, the checks cache): extra single files (relative to root) hashed with the paths, taken literally.
    const extra = (files || []).filter((f) => fs.existsSync(path.join(root, f)));
    if (extra.length) execFileSync('git', ['--literal-pathspecs', 'add', '-f', '--pathspec-from-file=-', '--pathspec-file-nul'], { cwd: root, env, input: extra.join('\0'), stdio: ['pipe', 'ignore', 'ignore'] });
    return execFileSync('git', ['write-tree'], { cwd: root, env, encoding: 'utf8' }).trim();
  } catch { return null; } finally { try { fs.unlinkSync(idx); } catch { /* none */ } }
}

// Power source and battery percent (macOS `pmset -g batt`), so a battery run, which throttles the GPU, is visible in a perf
// report (verify.mjs, lookproof.mjs).
export function powerInfo() {
  try {
    const out = execSync('pmset -g batt', { encoding: 'utf8', timeout: 4000 });
    const source = /'(.+?)'/.exec(out)?.[1] || 'unknown';
    const pct = /(\d+)%/.exec(out)?.[1];
    return { source, batteryPct: pct === undefined ? null : Number(pct) };
  } catch { return { source: 'unknown', batteryPct: null }; }
}
