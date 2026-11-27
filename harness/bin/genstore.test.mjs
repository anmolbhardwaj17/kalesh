// P2-512: the generated sets out of git (genstore.mjs) and the growth table (repogrowth.mjs). Every test works in its own
// scratch folder (a temp git repo where git is needed), never on the real checkout, store or harness state.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SETS, digestOf, scanDir, readPin, pinSet, setStatus, ensure, stagedSetFiles, precommitProblems, storeDir } from './genstore.mjs';
import { growthByDay, kindOf, table } from './repogrowth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TT = SETS.find((s) => s.id === 'test_tiles');
let tmp, root, store;
const write = (rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const read = (rel, at = root) => fs.readFileSync(path.join(at, rel), 'utf8');
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GENSTORE_DIR: '' } });
  return { ...r, out: `${r.stdout}${r.stderr}` };
};

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'genstore-'));
  root = path.join(tmp, 'repo');
  store = path.join(tmp, 'store');
  fs.mkdirSync(root);
});
afterEach(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

describe('genstore: pins and digests', () => {
  it('digests by name and content, not by order, and a pin reads back only when its digest matches its list', () => {
    expect(digestOf({ a: ['1'.repeat(64), 1], b: ['2'.repeat(64), 2] })).toBe(digestOf({ b: ['2'.repeat(64), 2], a: ['1'.repeat(64), 1] }));
    write(`${TT.dir}/a.ktl`, 'A');
    write(`${TT.dir}/sub/b.json`, '{}');
    write(`${TT.dir}/.DS_Store`, 'junk');
    const r = pinSet(root, TT, store);
    expect(r.status).toBe('pinned');
    const pin = readPin(path.join(root, TT.pin));
    expect(Object.keys(pin.list).sort()).toEqual(['a.ktl', 'sub/b.json']);
    expect(pin.digest).toBe(scanDir(path.join(root, TT.dir)).digest);
    // a hand-edited list breaks the digest: the pin is refused, and so is a path that climbs out
    const bad = JSON.parse(read(TT.pin));
    bad.list['a.ktl'][1] = 99;
    fs.writeFileSync(path.join(root, TT.pin), JSON.stringify(bad));
    expect(readPin(path.join(root, TT.pin))).toBe(null);
    bad.list = { '../x': ['3'.repeat(64), 1] };
    bad.digest = digestOf(bad.list);
    fs.writeFileSync(path.join(root, TT.pin), JSON.stringify(bad));
    expect(readPin(path.join(root, TT.pin))).toBe(null);
    expect(setStatus(root, TT, store).status).toBe('badpin');
  });

  it('an empty or missing folder is not pinned, and a second pin of the same files writes nothing new', () => {
    expect(pinSet(root, TT, store).status).toBe('empty');
    write(`${TT.dir}/a.ktl`, 'A');
    expect(pinSet(root, TT, store)).toMatchObject({ added: 1, changed: true });
    expect(pinSet(root, TT, store)).toMatchObject({ added: 0, changed: false });
  });

  it('the store is shared per clone: a worktree and its main checkout name the same .genstore', () => {
    git(root, 'init', '-q');
    write('f.txt', 'x');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'one');
    const wt = path.join(tmp, 'wt');
    git(root, 'worktree', 'add', '-q', '--detach', wt);
    const env = { ...process.env, GENSTORE_DIR: '' };
    expect(fs.realpathSync(path.dirname(storeDir(wt, env)))).toBe(fs.realpathSync(root));
    expect(storeDir(wt, { GENSTORE_DIR: store })).toBe(store);
  });
});

describe('genstore: ensure', () => {
  it('none without a pin; restores a missing set; replaces an older pinned one; ok when it matches', () => {
    expect(ensure(root, { store }).every((r) => r.status === 'none')).toBe(true);
    write(`${TT.dir}/a.ktl`, 'old');
    pinSet(root, TT, store);
    write(`${TT.dir}/a.ktl`, 'new');
    write(`${TT.dir}/b.ktl`, 'B');
    pinSet(root, TT, store);
    // missing: restored from the store
    fs.rmSync(path.join(root, TT.dir), { recursive: true });
    expect(ensure(root, { store }).find((r) => r.set === 'test_tiles').status).toBe('restored');
    expect(read(`${TT.dir}/a.ktl`)).toBe('new');
    // an older set that was pinned once (a merge brought a newer pin): replaced, the extra file goes
    const newer = read(TT.pin);
    fs.rmSync(path.join(root, TT.dir), { recursive: true });
    write(`${TT.dir}/a.ktl`, 'old');
    write(`${TT.dir}/stray.json`, '{}');
    pinSet(root, TT, store);
    fs.writeFileSync(path.join(root, TT.pin), newer);
    expect(setStatus(root, TT, store).status).toBe('stale');
    expect(ensure(root, { store }).find((r) => r.set === 'test_tiles').status).toBe('restored');
    expect(fs.readdirSync(path.join(root, TT.dir)).sort()).toEqual(['a.ktl', 'b.ktl']);
    expect(ensure(root, { store }).find((r) => r.set === 'test_tiles').status).toBe('ok');
  });

  it('refuses to overwrite files that were never pinned (a rebuild not pinned yet) unless forced, and keeps them in the store', () => {
    write(`${TT.dir}/a.ktl`, 'committed');
    pinSet(root, TT, store);
    write(`${TT.dir}/a.ktl`, 'fresh rebuild');
    const r = ensure(root, { store }).find((x) => x.set === 'test_tiles');
    expect(r.status).toBe('refused');
    expect(r.reason).toMatch(/genstore\.mjs pin test_tiles/);
    expect(read(`${TT.dir}/a.ktl`)).toBe('fresh rebuild');
    expect(ensure(root, { store, force: true }).find((x) => x.set === 'test_tiles').status).toBe('restored');
    expect(read(`${TT.dir}/a.ktl`)).toBe('committed');
    // the forced-over rebuild is still in the store: known now, so pinning it again needs no rebuild
    write(`${TT.dir}/a.ktl`, 'fresh rebuild');
    expect(setStatus(root, TT, store).status).toBe('stale');
  });

  it('says what to rebuild when the store lacks the files (a fresh clone on another machine)', () => {
    write(`${TT.dir}/a.ktl`, 'A');
    pinSet(root, TT, store);
    fs.rmSync(path.join(root, TT.dir), { recursive: true });
    const r = ensure(root, { store: path.join(tmp, 'empty') }).find((x) => x.set === 'test_tiles');
    expect(r.status).toBe('lacking');
    expect(r.reason).toContain('npm run bake -- pilot --tiles');
  });
});

describe('genstore: the pre-commit refusal', () => {
  it('finds staged files of a set, and only those', () => {
    expect(stagedSetFiles(['game/world/test_tiles/a.ktl', 'game/world/test_tiles.pin', 'game/data/layers/tiles/x.json', 'game/data/layers/index.json', 'game/world/tiles.hash'])).toEqual(['game/world/test_tiles/a.ktl', 'game/data/layers/tiles/x.json']);
  });

  it('refuses staged set files, a stale pin, a broken pin and a pin whose files the store lacks; passes a clean commit', () => {
    write(`${TT.dir}/a.ktl`, 'A');
    pinSet(root, TT, store);
    const pins = (id) => (id === 'test_tiles' ? read(TT.pin) : null);
    const staged = (s) => pins(s.id);
    expect(precommitProblems(root, ['game/world/test_tiles.pin'], staged, store)).toEqual([]);
    expect(precommitProblems(root, ['game/world/test_tiles/a.ktl'], staged, store)[0]).toMatch(/generated files staged/);
    write(`${TT.dir}/a.ktl`, 'changed, not pinned');
    expect(precommitProblems(root, [], staged, store)[0]).toMatch(/is not the staged pin/);
    expect(precommitProblems(root, [], (s) => (s.id === 'test_tiles' ? '{"digest":"x"}' : null), store)[0]).toMatch(/not a valid pin/);
    write(`${TT.dir}/a.ktl`, 'A');
    expect(precommitProblems(root, [], staged, path.join(tmp, 'empty'))[0]).toMatch(/store lacks 1 files/);
  });

  it('end to end in a scratch clone: the hooks refuse a staged tile, and a worktree merge that untracks the set gets it back', () => {
    // a scratch repo whose first commit tracks the test block (before P2-512: no genstore.mjs, no hooks), a lane worktree
    // made from it, then the P2-512 commit on main with this genstore.mjs and the hooks
    git(root, 'init', '-q', '-b', 'main');
    git(root, 'config', 'core.hooksPath', '.githooks');
    write(`${TT.dir}/a.ktl`, 'tile');
    git(root, 'add', '.');
    expect(git(root, 'commit', '-qm', 'tracked block').status).toBe(0);
    const wt = path.join(tmp, 'lane');
    git(root, 'worktree', 'add', '-q', '-b', 'lane', wt);
    expect(read(`${TT.dir}/a.ktl`, wt)).toBe('tile');
    fs.mkdirSync(path.join(root, 'harness', 'bin'), { recursive: true });
    fs.copyFileSync(path.join(HERE, 'genstore.mjs'), path.join(root, 'harness', 'bin', 'genstore.mjs'));
    fs.mkdirSync(path.join(root, '.githooks'));
    for (const h of ['pre-commit', 'post-merge', 'post-checkout']) { fs.copyFileSync(path.join(HERE, '..', '..', '.githooks', h), path.join(root, '.githooks', h)); fs.chmodSync(path.join(root, '.githooks', h), 0o755); }
    write('.gitignore', `${TT.dir}/\n.genstore/\n`);
    expect(spawnSync(process.execPath, [path.join(root, 'harness/bin/genstore.mjs'), 'pin', 'test_tiles'], { cwd: root, env: { ...process.env, HARNESS_ROOT: root, GENSTORE_DIR: '' } }).status).toBe(0);
    git(root, 'rm', '-r', '-q', '--cached', TT.dir);
    git(root, 'add', '.');
    expect(git(root, 'commit', '-qm', 'untrack').status).toBe(0);
    // a later staged tile is refused by the pre-commit hook
    write(`${TT.dir}/a.ktl`, 'tile');
    git(root, 'add', '-f', `${TT.dir}/a.ktl`);
    const refused = git(root, 'commit', '-qm', 'sneak');
    expect(refused.status).not.toBe(0);
    expect(refused.out).toMatch(/pre-commit refused: 1 generated files staged/);
    git(root, 'rm', '-q', '--cached', `${TT.dir}/a.ktl`);
    // the lane merges main: git deletes the untracked files, the post-merge hook gives them back from the shared store
    const m = git(wt, 'merge', '-q', '--no-edit', 'main');
    expect(m.status, m.out).toBe(0);
    expect(m.out).toMatch(/genstore test_tiles: restored/);
    expect(read(`${TT.dir}/a.ktl`, wt)).toBe('tile');
    expect(git(wt, 'ls-files', TT.dir).stdout.trim()).toBe('');
  });
});

describe('repogrowth', () => {
  it('counts each blob once on its first day, by kind, and leaves deletions out', () => {
    const z = '0'.repeat(40);
    const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
    const log = [
      'C 2026-11-20', '', `:000000 100644 ${z} ${a} A\tgame/world/test_tiles/x.ktl`, `:000000 100644 ${z} ${b} A\tharness/look_proof/s/v.png`,
      'C 2026-11-21', '', `:100644 100644 ${a} ${a} M\tgame/world/test_tiles/copy.ktl`, `:100644 000000 ${b} ${z} D\tharness/look_proof/s/v.png`, `:000000 100644 ${z} ${c} A\tdocs/x.md`,
    ].join('\n');
    const sizes = new Map([[a, 1048576], [b, 2097152], [c, 10]]);
    const g = growthByDay(log, sizes);
    expect(g['2026-11-20']).toEqual({ total: 3145728, gen: 1048576, look_proof: 2097152 });
    expect(g['2026-11-21']).toEqual({ total: 10, other: 10 });
    const t = table(g, 14);
    expect(t[1]).toMatch(/^2026-11-20 +1\.0 +2\.0 /);
    expect(t.at(-1)).toMatch(/^mean\/day/);
    expect(kindOf('game/data/layers/tiles/1_1.json')).toBe('gen');
    expect(kindOf('game/data/layers/tiles.pin')).toBe('other');
  });
});
