// P2-304: the test suite once per code state. verify.mjs records a passing typecheck plus npm test run under the checks
// hash and skips both on a later run with the same hash ("checks FRESH <hash> (passed <time>)"). A failed run is never
// written (and drops any entry of its hash); --checks ignores the cache. Entries: harness/reports/checks/<hash>.json of the
// MAIN checkout (the git common dir's folder), so a verify snapshot or lane worktree of the same code reuses the builder's run.
//
// The checks hash is lib.mjs treeHash (TREE_HASH_PATHS: the game, tools, harness/bin, verify, data) plus the other text
// files the tests and the typecheck read: harness/bench, tsconfig.tools.json, kit.config.json (the pinned engine), docs,
// the text files of harness/design, .claude/agents, CLAUDE.md and harness/state/knowledge. Pictures in those folders
// and the live state files (backlog, journal) are left out; so are gitignored inputs (bake caches in harness/reports/map,
// data/pilot*): a change there alone never misses, so after a rebake run verify with --checks. Unlike the verify tree hash
// (freshreport), it hashes the score and state files whole (lib.mjs TREE_SKIP, TREE_STRIP; P2-306): tests read them.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, treeHash, readJSON, writeJSON, nowISO } from './lib.mjs';

/** Bump when CHECK_EXTRA_PATHS or the hash method changes: an entry of another rule never matches. */
export const CHECK_RULE = 1;
export const CHECK_EXTRA_PATHS = ['harness/bench', 'tsconfig.tools.json', 'harness/kit.config.json', 'docs', 'harness/design', '.claude/agents', 'CLAUDE.md', 'harness/state/knowledge'];
/** Media files under the extra paths do not decide a test (reference photos, boards): left out of the hash. */
const MEDIA = /\.(jpe?g|png|webp|gif|bmp|tiff?|mp4|mov|webm|pdf|psd|exr|hdr|zip)$/i;
const KEEP = 60;

/** The text files under CHECK_EXTRA_PATHS as git would see them (tracked plus untracked, ignored left out). */
export function extraFiles(root = ROOT) {
  const present = CHECK_EXTRA_PATHS.filter((p) => fs.existsSync(path.join(root, p)));
  if (!present.length) return [];
  try {
    const out = execFileSync('git', ['ls-files', '-z', '-c', '-o', '--exclude-standard', '--', ...present], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
    return [...new Set(out.split('\0').filter((f) => f && !MEDIA.test(f)))].sort();
  } catch { return []; }
}

/** The checks hash of root's working tree, or null outside git. */
export function checkHash(root = ROOT) {
  // full: the score and state files that treeHash leaves out (lib.mjs TREE_SKIP, TREE_STRIP; P2-306) count here, since tests read them.
  return treeHash(root, { files: extraFiles(root), full: true });
}

/** harness/reports/checks of the main checkout (a worktree shares it), or of root itself outside git. */
export function cacheDir(root = ROOT) {
  let base = root;
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (path.basename(common) === '.git') base = path.dirname(common);
  } catch { /* not a git tree */ }
  return path.join(base, 'harness', 'reports', 'checks');
}

/** The passing entry of this hash, or null. */
export function lookup(hash, root = ROOT) {
  if (!hash) return null;
  const e = readJSON(path.join(cacheDir(root), `${hash}.json`), null);
  return e && e.ok === true && e.hash === hash && e.rule === CHECK_RULE ? e : null;
}

/** Writes a passing run (both steps ran and passed). Returns the file, or null when it is not a pass. */
export function record(hash, checks, { root = ROOT, commit = null } = {}) {
  if (!hash || !checks?.typecheck?.ran || !checks.typecheck.ok || !checks?.test?.ran || !checks.test.ok) return null;
  const dir = cacheDir(root);
  const file = path.join(dir, `${hash}.json`);
  writeJSON(file, { ok: true, hash, rule: CHECK_RULE, passedAt: nowISO(), commit, root, typecheckMs: checks.typecheck.ms, testMs: checks.test.ms });
  prune(dir);
  return file;
}

/** A failed run of this hash: drop any entry (a flaky or outside-the-hash failure must not keep passing). */
export function forget(hash, root = ROOT) {
  if (!hash) return;
  try { fs.unlinkSync(path.join(cacheDir(root), `${hash}.json`)); } catch { /* none */ }
}

function prune(dir) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const { f } of files.slice(KEEP)) fs.unlinkSync(path.join(dir, f));
  } catch { /* best effort */ }
}

/**
 * The checks step of verify.mjs. steps: the npm scripts it would run (typecheck, test, build). Runs what it must through
 * run(script) (npmRun), fills report.checks and report.checksCache, logs through log(line). Returns { ok, failed } with
 * failed the first failing script and its tail. Only a run that holds both typecheck and test uses the cache.
 * report.checksMs: the time spent in the typecheck and tests (with the hash and the lookup), the build left out.
 */
export function runChecks({ steps, force = false, run, report, log = console.log, root = ROOT, commit = null, timeoutFor = () => ({}) }) {
  const t0 = Date.now();
  const cached = steps.includes('typecheck') && steps.includes('test');
  let hash = null;
  let todo = [...steps];
  if (cached) {
    hash = checkHash(root);
    const hit = force ? null : lookup(hash, root);
    if (hit) {
      log(`  checks FRESH ${hash} (passed ${hit.passedAt})`);
      report.checks.typecheck = { ran: false, ok: true, cached: true, ms: 0, tail: `cached pass ${hit.passedAt}` };
      report.checks.test = { ran: false, ok: true, cached: true, ms: 0, tail: `cached pass ${hit.passedAt}` };
      report.checksCache = { hash, hit: true, passedAt: hit.passedAt };
      report.checksMs = Date.now() - t0;
      todo = todo.filter((s) => s !== 'typecheck' && s !== 'test');
    } else {
      log(`  checks ${force ? 'forced (--checks)' : 'not cached'}: ${hash ? hash : 'no hash (not a git tree)'}`);
      report.checksCache = { hash, hit: false, forced: !!force };
    }
  }
  let failed = null;
  for (const s of todo) {
    const r = run(s, timeoutFor(s));
    report.checks[s] = r;
    log(`  ${s}: ${!r.ran ? 'skipped (' + r.tail + ')' : r.ok ? `ok (${Math.round(r.ms / 1000)} s)` : 'FAIL'}`);
    if (!failed && ((!r.ran && s === 'build') || (r.ran && !r.ok))) failed = { step: s, result: r };
    if (s === 'test' && cached && report.checksCache && !report.checksCache.hit) {
      // The typecheck and the tests are done: write or drop the entry before the build.
      const tc = report.checks.typecheck; const ts = report.checks.test;
      if (tc?.ran && tc.ok && ts?.ran && ts.ok) {
        const after = checkHash(root);
        if (hash && after === hash) {
          const file = record(hash, report.checks, { root, commit });
          if (file) { report.checksCache.recorded = path.relative(root, file); log(`  checks recorded: ${hash}`); }
        } else log(`  checks not recorded: the tree changed during the run (${hash} -> ${after})`);
      } else forget(hash, root);
    }
    if (s === 'test') report.checksMs = Date.now() - t0;
  }
  if (report.checksMs === undefined) report.checksMs = Date.now() - t0;
  return { ok: !failed, failed };
}
