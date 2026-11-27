#!/usr/bin/env node
// Generated sets out of git (P2-512, scaling review 2026-11-27 change 5b). The test tile block and the per-tile layers
// JSON were recommitted 17 to 25 times each. They are gitignored now: each commit carries only a small pin file (the
// sha256 of every file of the set) and the files live in a content store shared by every checkout of this clone
// (<main checkout>/.genstore/objects/<sha256>, gitignored, one copy per distinct file). A checkout gets the files the
// commit names back from the store (an APFS clone), so snapshots, play copies, worktrees and npm test find their inputs.
//
//   node harness/bin/genstore.mjs status [<checkout>]        each set: ok, stale, missing or none (no pin: an older commit)
//   node harness/bin/genstore.mjs ensure [<checkout>] [--force] [--quiet]
//        give the checkout the files its pins name. Refuses to overwrite files that were never pinned (a rebuild you forgot
//        to pin: pin it, or --force to take the committed set; the old files are kept in the store either way).
//        Exit 1 when a set cannot be given (the store lacks its files: rebuild it with the command printed).
//   node harness/bin/genstore.mjs pin [<set>...]              after a rebuild: store the set's files, write its pin (all sets
//        with files when none named). The layers pass (shimmer.mjs layers) pins on its own.
//   node harness/bin/genstore.mjs precommit                   the pre-commit hook: refuses a commit that stages files of a
//        set, or whose set on disk differs from the staged pin (pin it, or ensure to put the committed one back).
//   node harness/bin/genstore.mjs hook <post-merge|post-checkout> [args]   the hooks in .githooks/ call this (quiet ensure)
// Store: GENSTORE_DIR, else .genstore/ of the main checkout (git rev-parse --git-common-dir), else <checkout>/.genstore.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : HERE_ROOT;

/** The generated sets: a folder written by a tool, gitignored, and its committed pin. */
export const SETS = [
  {
    id: 'test_tiles', dir: 'game/world/test_tiles', pin: 'game/world/test_tiles.pin',
    rebuild: 'npm run bake -- pilot --tiles 8_-6,9_-6,8_-5,9_-5,-4_-7,-3_-7,-4_-8,-3_-8,-3_-6 --out game/world/test_tiles --offline && node harness/bin/genstore.mjs pin test_tiles',
  },
  { id: 'layers_tiles', dir: 'game/data/layers/tiles', pin: 'game/data/layers/tiles.pin', rebuild: 'node harness/bin/shimmer.mjs layers --set full' },
  { id: 'layers_test', dir: 'game/data/layers/test_tiles', pin: 'game/data/layers/test_tiles.pin', rebuild: 'node harness/bin/shimmer.mjs layers --set test' },
];
const JUNK = new Set(['.DS_Store']);
const SHA = /^[0-9a-f]{64}$/;

export const setById = (id) => SETS.find((s) => s.id === id) || null;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** The store folder for a checkout: GENSTORE_DIR, else the main checkout's .genstore (shared by its worktrees). */
export function storeDir(root, env = process.env) {
  if (env.GENSTORE_DIR) return path.resolve(env.GENSTORE_DIR);
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  const common = r.status === 0 ? r.stdout.trim() : '';
  if (common && path.basename(common) === '.git') return path.join(path.dirname(common), '.genstore');
  return path.join(root, '.genstore');
}

/** Every file of a folder, recursive: {relative posix path: absolute path}; junk files left out. */
function listFiles(dir, rel = '', out = {}) {
  let ents;
  try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (JUNK.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) listFiles(dir, r, out);
    else if (e.isFile()) out[r] = path.join(dir, r);
  }
  return out;
}

/** The digest of a file list {name: [sha, bytes]}: sha256 over the sorted "name sha bytes" lines. */
export function digestOf(list) {
  const h = crypto.createHash('sha256');
  for (const name of Object.keys(list).sort()) h.update(`${name} ${list[name][0]} ${list[name][1]}\n`);
  return h.digest('hex');
}

/** The set as it is on disk: {digest, files, bytes, list} or null when the folder is missing or empty. */
export function scanDir(dir) {
  const files = listFiles(dir);
  const names = Object.keys(files).sort();
  if (!names.length) return null;
  const list = {};
  let bytes = 0;
  for (const n of names) { const buf = fs.readFileSync(files[n]); list[n] = [sha256(buf), buf.length]; bytes += buf.length; }
  return { digest: digestOf(list), files: names.length, bytes, list };
}

/** A pin file's content, checked: {set, digest, files, bytes, list} or null (none, or not a valid pin). */
export function readPin(file) {
  const j = readJson(file);
  if (!j || typeof j.digest !== 'string' || !j.list || typeof j.list !== 'object') return null;
  for (const [n, v] of Object.entries(j.list)) {
    if (!Array.isArray(v) || !SHA.test(v[0]) || !Number.isInteger(v[1]) || n.includes('..') || n.startsWith('/')) return null;
  }
  if (digestOf(j.list) !== j.digest) return null;
  return j;
}

function cloneFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_FICLONE);
}

const objectPath = (store, sha) => path.join(store, 'objects', sha.slice(0, 2), sha);
const knownPath = (store, set, digest) => path.join(store, 'known', set.id, `${digest}.json`);

/** Saves the files of a scanned folder into the store (only the ones it lacks) and records the digest as known. */
export function storeScan(store, set, dir, scan) {
  let added = 0;
  for (const [n, [sha]] of Object.entries(scan.list)) {
    const o = objectPath(store, sha);
    if (fs.existsSync(o)) continue;
    const buf = fs.readFileSync(path.join(dir, n));
    if (sha256(buf) !== sha) throw new Error(`${path.join(dir, n)} changed while it was stored`);
    fs.mkdirSync(path.dirname(o), { recursive: true });
    const tmp = `${o}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, o);
    added++;
  }
  const k = knownPath(store, set, scan.digest);
  fs.mkdirSync(path.dirname(k), { recursive: true });
  fs.writeFileSync(k, JSON.stringify({ digest: scan.digest, files: scan.files, bytes: scan.bytes, list: scan.list }) + '\n');
  return added;
}

/** Writes the pin of a set from its files on disk and stores them. Returns {status: 'pinned'|'empty', digest?, added?}. */
export function pinSet(root, set, store = storeDir(root)) {
  const dir = path.join(root, set.dir);
  const scan = scanDir(dir);
  if (!scan) return { status: 'empty', reason: `${set.dir} has no files: nothing to pin` };
  const added = storeScan(store, set, dir, scan);
  const pin = {
    _doc: `P2-512 generated set ${set.id}: ${set.dir} is gitignored; this pin names its files (sha256, bytes). node harness/bin/genstore.mjs ensure gives a checkout these files from the store; rebuild: ${set.rebuild}`,
    set: set.id, dir: set.dir, digest: scan.digest, files: scan.files, bytes: scan.bytes, list: scan.list,
  };
  const pf = path.join(root, set.pin);
  const text = JSON.stringify(pin, null, 1) + '\n';
  const was = fs.existsSync(pf) ? fs.readFileSync(pf, 'utf8') : null;
  if (was !== text) fs.writeFileSync(pf, text);
  return { status: 'pinned', digest: scan.digest, added, changed: was !== text, files: scan.files, bytes: scan.bytes };
}

/** One set of one checkout: {status: none|ok|stale|missing|unpinned, ...}. `none`: the commit has no pin (files tracked). */
export function setStatus(root, set, store = storeDir(root)) {
  const pin = readPin(path.join(root, set.pin));
  if (!pin) return { set: set.id, status: fs.existsSync(path.join(root, set.pin)) ? 'badpin' : 'none' };
  const scan = scanDir(path.join(root, set.dir));
  const lacking = Object.values(pin.list).filter(([sha]) => !fs.existsSync(objectPath(store, sha))).length;
  if (scan && scan.digest === pin.digest) return { set: set.id, status: 'ok', pin, scan, lacking };
  const known = scan ? fs.existsSync(knownPath(store, set, scan.digest)) : false;
  return { set: set.id, status: scan ? (known ? 'stale' : 'unpinned') : 'missing', pin, scan, lacking };
}

/**
 * Gives `root` the files of every set its pins name, from `store`. A folder whose files were pinned once (an older set)
 * is replaced; one never pinned (a rebuild not pinned yet) is kept unless force (and stored first either way).
 * Returns [{set, status: none|ok|restored|refused|lacking|badpin, reason}].
 */
export function ensure(root, { store = storeDir(root), force = false } = {}) {
  const out = [];
  for (const set of SETS) {
    const st = setStatus(root, set, store);
    if (st.status === 'none' || st.status === 'ok') { out.push({ set: set.id, status: st.status, reason: st.status === 'ok' ? `${st.pin.files} files` : 'no pin (the commit tracks the files)' }); continue; }
    if (st.status === 'badpin') { out.push({ set: set.id, status: 'badpin', reason: `${set.pin} is not a valid pin (digest or list broken): git checkout it again, or rebuild: ${set.rebuild}` }); continue; }
    const dir = path.join(root, set.dir);
    if (st.status === 'unpinned' && !force) {
      out.push({ set: set.id, status: 'refused', reason: `${set.dir} holds files that were never pinned (digest ${st.scan.digest.slice(0, 12)}): if you rebuilt them, node harness/bin/genstore.mjs pin ${set.id}; to take the committed set instead, ensure --force (your files stay in the store)` });
      continue;
    }
    if (st.lacking) {
      out.push({ set: set.id, status: 'lacking', reason: `the store ${store} lacks ${st.lacking} of the ${st.pin.files} files ${set.pin} names; rebuild: ${set.rebuild}` });
      continue;
    }
    if (st.scan) storeScan(store, set, dir, st.scan); // never lose files: what is replaced stays in the store
    const tmp = `${dir}.genstore-${process.pid}`;
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const [n, [sha]] of Object.entries(st.pin.list)) cloneFile(objectPath(store, sha), path.join(tmp, n));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.renameSync(tmp, dir);
    out.push({ set: set.id, status: 'restored', reason: `${st.pin.files} files (${st.status === 'missing' ? 'were missing' : `replaced ${st.scan.digest.slice(0, 12)}`})` });
  }
  return out;
}

/** Paths staged for adding or changing under a set's folder (the refusal of the pre-commit hook). */
export function stagedSetFiles(names) {
  return names.filter((n) => SETS.some((s) => n === s.dir || n.startsWith(`${s.dir}/`)));
}

/** The pre-commit check of a checkout: [] when the commit may go, else the reasons. `stagedPin(set)` reads the staged pin. */
export function precommitProblems(root, staged, stagedPin, store = storeDir(root)) {
  const bad = [];
  const files = stagedSetFiles(staged);
  if (files.length) bad.push(`${files.length} generated files staged (${files.slice(0, 3).join(', ')}${files.length > 3 ? ', ...' : ''}): they are gitignored now (P2-512); unstage them with git rm --cached and commit the pin instead (node harness/bin/genstore.mjs pin)`);
  for (const set of SETS) {
    const text = stagedPin(set);
    if (text === null) continue; // no pin in this commit
    let pin = null;
    try { pin = JSON.parse(text); } catch { /* broken */ }
    if (!pin || typeof pin.digest !== 'string' || !pin.list || digestOf(pin.list) !== pin.digest) { bad.push(`${set.pin} as staged is not a valid pin`); continue; }
    const scan = scanDir(path.join(root, set.dir));
    if (scan && scan.digest !== pin.digest) bad.push(`${set.dir} on disk (${scan.digest.slice(0, 12)}) is not the staged pin (${pin.digest.slice(0, 12)}): node harness/bin/genstore.mjs pin ${set.id} if you rebuilt it, then git add ${set.pin}; or ensure to put the committed set back`);
    const lacking = Object.values(pin.list).filter(([sha]) => !fs.existsSync(objectPath(store, sha))).length;
    if (lacking) bad.push(`the store lacks ${lacking} files of the staged ${set.pin}: node harness/bin/genstore.mjs pin ${set.id}`);
  }
  return bad;
}

const git = (root, args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const line = (r) => `genstore ${r.set}: ${r.status} (${r.reason})`;

export function main(argv, root = DEFAULT_ROOT) {
  const args = argv.slice(2);
  const cmd = args[0] || 'help';
  const pos = args.slice(1).filter((a) => !a.startsWith('--'));
  const quiet = args.includes('--quiet');
  if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 19).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  if (cmd === 'status' || cmd === 'ensure') {
    const at = pos[0] ? path.resolve(pos[0]) : root;
    if (cmd === 'status') {
      const store = storeDir(at);
      for (const set of SETS) { const s = setStatus(at, set, store); console.log(`genstore ${set.id}: ${s.status}${s.pin ? ` (pin ${s.pin.digest.slice(0, 12)}, ${s.pin.files} files${s.lacking ? `, store lacks ${s.lacking}` : ''})` : ''}`); }
      return 0;
    }
    const res = ensure(at, { force: args.includes('--force') });
    const failed = res.filter((r) => ['refused', 'lacking', 'badpin'].includes(r.status));
    for (const r of res) if (!quiet || r.status !== 'ok' && r.status !== 'none') (failed.includes(r) ? console.error : console.log)(line(r));
    return failed.length ? 1 : 0;
  }
  if (cmd === 'pin') {
    const ids = pos.length ? pos : SETS.map((s) => s.id);
    let code = 0;
    for (const id of ids) {
      const set = setById(id);
      if (!set) { console.error(`genstore pin: no set ${id} (${SETS.map((s) => s.id).join(', ')})`); code = 2; continue; }
      const r = pinSet(root, set);
      if (r.status === 'empty') { if (pos.length) { console.error(`genstore pin ${id}: ${r.reason}`); code = 1; } continue; }
      console.log(`genstore pin ${id}: ${r.digest.slice(0, 12)}, ${r.files} files, ${(r.bytes / 1048576).toFixed(1)} MB, ${r.added} new in the store${r.changed ? `, ${set.pin} written` : ', pin unchanged'}`);
    }
    return code;
  }
  if (cmd === 'precommit') {
    root = process.env.GENSTORE_HOOK_ROOT || process.cwd(); // git runs hooks at the top of the checkout being committed
    const staged = git(root, ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']).stdout.split('\0').filter(Boolean);
    const stagedPin = (set) => { const r = git(root, ['show', `:${set.pin}`]); return r.status === 0 ? r.stdout : null; };
    const bad = precommitProblems(root, staged, stagedPin);
    for (const b of bad) console.error(`pre-commit refused: ${b}`);
    return bad.length ? 1 : 0;
  }
  if (cmd === 'hook') {
    // post-checkout <prev> <new> <flag>: only branch checkouts (flag 1); post-merge <squash>. Never fails the git command.
    if (pos[0] === 'post-checkout' && pos[3] !== '1') return 0;
    root = process.env.GENSTORE_HOOK_ROOT || process.cwd();
    try {
      const res = ensure(root);
      for (const r of res) if (r.status !== 'ok' && r.status !== 'none') console.error(line(r));
    } catch (e) { console.error(`genstore ${pos[0] || 'hook'}: ${e.message}`); }
    return 0;
  }
  console.error(`genstore: unknown command ${cmd} (status, ensure, pin, precommit, hook)`);
  return 2;
}

// realpath: a script under a symlinked folder (/var -> /private/var on macOS) must still run
const isMain = () => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (process.argv[1] && isMain()) process.exitCode = main(process.argv);
