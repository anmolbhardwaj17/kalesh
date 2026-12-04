import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkSet, expectedTiles, provideTiles, provideComposite, provideLod, provideBaked, provideVeg, vegLine, provideMasses, massesLine, BAKED_DIR, checkComposite, staleFixtures, writeExpected, TILES_DIR, HASH_FILE, SETS, COMPOSITE_DIR, farRingInputs } from './tileset.mjs';
import { playArgs, frameState, frameRecord, choiceArgs, PLAY_CHOICES, cityBootOk, compositeTiles } from './playcopy.mjs';
import { treeHash } from './lib.mjs';

// P1-018: a snapshot worktree or play copy gets the gitignored full tile set from the main checkout only when its bake
// hash is the one the commit expects (game/world/tiles.hash); the tree hash counts tiles.hash and never the tiles.

let main;
let dest;
const put = (root, f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A fake baked set: tiles of 10 bytes each and an index that lists them, with the given hash. */
function bake(root, hash, names = ['0_0', '1_0']) {
  const dir = path.join(root, TILES_DIR);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const n of names) put(root, `${TILES_DIR}/${n}.ktl`, `tile-${n}`.padEnd(10, '.'));
  put(root, `${TILES_DIR}/index.json`, JSON.stringify({ stage: 'pilot', bakeHash: hash, bytes: { total: names.length * 10 }, tiles: names.map((n) => ({ id: n, file: `${n}.ktl`, bytes: 10 })) }));
}

beforeEach(() => {
  main = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-tileset-main-'));
  dest = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-tileset-dest-'));
});
afterEach(() => { fs.rmSync(main, { recursive: true, force: true }); fs.rmSync(dest, { recursive: true, force: true }); });

describe('provideTiles (snapshot.mjs, playcopy.mjs)', () => {
  it('expects nothing when the commit has no tiles.hash', () => {
    expect(provideTiles(dest, main)).toMatchObject({ ok: true, status: 'none' });
    expect(fs.existsSync(path.join(dest, TILES_DIR))).toBe(false);
  });

  it('copies the full set when the main checkout carries the expected hash', () => {
    bake(main, 'abc123');
    put(main, HASH_FILE, JSON.stringify({ bakeHash: 'abc123' }));
    put(dest, HASH_FILE, JSON.stringify({ bakeHash: 'abc123' }));
    const r = provideTiles(dest, main);
    expect(r).toMatchObject({ ok: true, status: 'copied' });
    expect(fs.readdirSync(path.join(dest, TILES_DIR)).sort()).toEqual(['0_0.ktl', '1_0.ktl', 'index.json']);
    // a copy, not a link: a rebake in the main checkout leaves it alone
    bake(main, 'def456');
    expect(checkSet(dest, expectedTiles(dest)).ok).toBe(true);
    expect(provideTiles(dest, main)).toMatchObject({ ok: true, status: 'kept' });
  });

  it('stops with the rebake message when the hashes differ', () => {
    bake(main, 'old111');
    put(dest, HASH_FILE, JSON.stringify({ bakeHash: 'new222' }));
    const r = provideTiles(dest, main);
    expect(r.ok).toBe(false);
    expect(r.status).toBe('mismatch');
    expect(r.reason).toContain('old111');
    expect(r.reason).toContain('new222');
    expect(r.reason).toContain('rebake: npm run bake -- pilot');
    expect(fs.existsSync(path.join(dest, TILES_DIR))).toBe(false);
  });

  it('stops when the main checkout has no tiles, or a tile is cut short', () => {
    put(dest, HASH_FILE, JSON.stringify({ bakeHash: 'abc123' }));
    expect(provideTiles(dest, main)).toMatchObject({ ok: false, status: 'mismatch' });
    bake(main, 'abc123');
    fs.writeFileSync(path.join(main, TILES_DIR, '1_0.ktl'), 'short');
    const r = provideTiles(dest, main);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('1_0.ktl');
    expect(r.reason).toContain('rebake: npm run bake -- pilot');
  });

  it('replaces an old set in the destination', () => {
    bake(dest, 'old111');
    put(dest, HASH_FILE, JSON.stringify({ bakeHash: 'new222' }));
    bake(main, 'new222', ['5_5']);
    expect(provideTiles(dest, main)).toMatchObject({ ok: true, status: 'copied' });
    expect(fs.readdirSync(path.join(dest, TILES_DIR)).sort()).toEqual(['5_5.ktl', 'index.json']);
  });

  it('writeExpected records the hash of the tiles that are there', () => {
    bake(main, 'abc123');
    expect(writeExpected(main)).toMatchObject({ bakeHash: 'abc123', tiles: 2, bytes: 20 });
    expect(expectedTiles(main).bakeHash).toBe('abc123');
  });
});

describe('route fixtures read from the tiles (P1-034)', () => {
  it('names the fixtures made from other tiles than tiles.hash, with their generator', () => {
    expect(staleFixtures(main)).toEqual([]);
    put(main, HASH_FILE, JSON.stringify({ bakeHash: 'new' }));
    put(main, 'harness/data/fixtures/stream_routes.json', JSON.stringify({ bakeHash: 'new' }));
    put(main, 'harness/data/fixtures/city_routes.json', JSON.stringify({ bakeHash: 'old' }));
    expect(staleFixtures(main)).toEqual([{ file: 'harness/data/fixtures/city_routes.json', bakeHash: 'old', gen: 'node tools/fixtures/gen_city_routes.mjs' }]);
  });
});

describe('treeHash with tiles (P1-018)', () => {
  it('counts tiles.hash and the test block, never the full set', () => {
    put(main, '.gitignore', 'game/world/tiles/\n');
    put(main, 'game/project.godot', 'x\n');
    put(main, HASH_FILE, '{"bakeHash":"a"}\n');
    put(main, 'game/world/test_tiles/0_0.ktl', 'block');
    git(main, 'init', '-q');
    git(main, 'add', '-A');
    git(main, 'commit', '-q', '-m', 'base');
    const before = treeHash(main);
    expect(before).toMatch(/^[0-9a-f]{40}$/);
    bake(main, 'a');
    expect(treeHash(main)).toBe(before);
    bake(main, 'zzz', ['9_9']);
    expect(treeHash(main)).toBe(before);
    put(main, HASH_FILE, '{"bakeHash":"b"}\n');
    expect(treeHash(main)).not.toBe(before);
    put(main, HASH_FILE, '{"bakeHash":"a"}\n');
    expect(treeHash(main)).toBe(before);
    put(main, 'game/world/test_tiles/0_0.ktl', 'other block');
    expect(treeHash(main)).not.toBe(before);
  });
});

// P2-206: the grey test's frame set goes into a play copy the same way, and --stale-frame lets a complete set of another
// bake through, marked as stale.
describe('the frame tile set of the grey test (P2-206)', () => {
  const frameBake = (root, hash, names = ['0_0', '-1_2']) => {
    const dir = SETS.frame.dir;
    fs.rmSync(path.join(root, dir), { recursive: true, force: true });
    for (const n of names) put(root, `${dir}/${n}.ktl`, `f-${n}`.padEnd(12, '.'));
    put(root, `${dir}/index.json`, JSON.stringify({ stage: 'frame', bakeHash: hash, tiles: names.map((n) => ({ id: n, file: `${n}.ktl`, bytes: 12 })) }));
  };
  const want = (root, hash) => put(root, SETS.frame.hash, JSON.stringify({ stage: 'frame', bakeHash: hash }));

  it('clones the frame set when its bake hash is the one the commit names', () => {
    frameBake(main, 'f1'); want(dest, 'f1');
    expect(provideTiles(dest, main, SETS.frame)).toMatchObject({ ok: true, status: 'copied', bakeHash: 'f1', expected: 'f1' });
    expect(fs.readFileSync(path.join(dest, SETS.frame.dir, '-1_2.ktl'), 'utf8')).toMatch(/^f--1_2/);
    expect(frameState(dest)).toMatchObject({ ok: true, status: 'kept' });
    // the pilot set is not touched
    expect(fs.existsSync(path.join(dest, TILES_DIR))).toBe(false);
  });

  it('refuses another bake, unless --stale-frame, and then says STALE', () => {
    frameBake(main, 'f2'); want(dest, 'f1');
    const r = provideTiles(dest, main, SETS.frame);
    expect(r).toMatchObject({ ok: false, status: 'mismatch' });
    expect(r.reason).toMatch(/npm run bake -- frame/);
    const s = provideTiles(dest, main, SETS.frame, { allowStale: true });
    expect(s).toMatchObject({ ok: true, status: 'stale', bakeHash: 'f2', expected: 'f1' });
    expect(s.reason).toMatch(/^STALE/);
    expect(frameState(dest)).toMatchObject({ ok: false, status: 'stale', bakeHash: 'f2' });
    expect(frameRecord(frameState(dest), true)).toEqual({ status: 'stale', bakeHash: 'f2', expected: 'f1' });
    expect(frameRecord(frameState(dest), false).status).toBe('mismatch');
    // a cut set is never let through, stale or not
    fs.writeFileSync(path.join(main, SETS.frame.dir, '0_0.ktl'), 'x');
    expect(provideTiles(dest, main, SETS.frame, { allowStale: true })).toMatchObject({ ok: false, status: 'mismatch' });
  });

  it('a commit with no frame hash expects no frame set', () => {
    expect(provideTiles(dest, main, SETS.frame)).toMatchObject({ ok: true, status: 'none' });
    expect(frameState(dest)).toMatchObject({ ok: false, status: 'none' });
  });

  it('sends --grey and the game args after the separator, and keeps the owner start (Meera in a car) only without --grey', () => {
    expect(playArgs(['--grey', '--quit-after', '600'])).toEqual({ engine: ['--quit-after', '600'], game: ['--grey'], grey: true });
    expect(playArgs([])).toEqual({ engine: [], game: ['--spawn=chandni_bollards_nsm', '--lead=meera', '--vehicle=sedan_sultan'], grey: false });
    expect(playArgs(['--resolution', '1280x720', '--spawn=cp_inner_circle'])).toEqual({ engine: ['--resolution', '1280x720'], game: ['--spawn=cp_inner_circle', '--lead=meera'], grey: false });
    expect(playArgs(['--quit-after', '60', '--', '--grey', '--mute'])).toEqual({ engine: ['--quit-after', '60'], game: ['--grey', '--mute'], grey: true });
  });

  it('P2-455: the Bichhoo play choice starts the game with --vehicle=suv_bichhoo at the owner start', () => {
    expect(choiceArgs('bichhoo')).toEqual(['--vehicle=suv_bichhoo']);
    expect(playArgs(choiceArgs('bichhoo'))).toEqual({ engine: [], game: ['--vehicle=suv_bichhoo', '--spawn=chandni_bollards_nsm', '--lead=meera'], grey: false });
    expect(PLAY_CHOICES.find((c) => c.id === 'bichhoo').command).toBe('npm run play -- --vehicle=suv_bichhoo');
  });

  it('P2-289: a --lead and a --vehicle given on the play command win over the owner start and go to the game', () => {
    expect(playArgs(['--lead=danny', '--vehicle=auto'])).toEqual({ engine: [], game: ['--lead=danny', '--vehicle=auto', '--spawn=chandni_bollards_nsm'], grey: false });
    expect(playArgs(['--', '--spawn=cp_auto_stand', '--lead=bittu'])).toEqual({ engine: [], game: ['--spawn=cp_auto_stand', '--lead=bittu'], grey: false });
  });
});

describe('the composite city and the far meshes of a copy (P2-553)', () => {
  const sets = (root, p, f) => {
    put(root, HASH_FILE, JSON.stringify({ bakeHash: p }));
    put(root, SETS.frame.hash, JSON.stringify({ bakeHash: f }));
  };
  const comp = (root, p, f, rim = ['3_4']) => {
    fs.rmSync(path.join(root, COMPOSITE_DIR), { recursive: true, force: true });
    for (const n of rim) put(root, `${COMPOSITE_DIR}/${n}.ktl`, `rim-${n}`.padEnd(9, '.'));
    const tiles = [{ id: '0_0', set: 'pilot', file: 'tiles/0_0.ktl', bytes: 10 }, ...rim.map((n) => ({ id: n, set: 'rim', file: `tiles_city/${n}.ktl`, bytes: 9 })), { id: '9_9', set: 'frame', file: 'tiles_frame/9_9.ktl', bytes: 12 }];
    put(root, `${COMPOSITE_DIR}/index.json`, JSON.stringify({ stage: 'city', pilot: { bakeHash: p }, frame: { bakeHash: f }, compositeHash: `c-${p}-${f}`, tiles }));
  };

  it('clones the composite made from the two bakes the commit names, and keeps it after', () => {
    sets(dest, 'p1', 'f1');
    comp(main, 'p1', 'f1');
    expect(provideComposite(dest, main)).toMatchObject({ ok: true, status: 'copied', compositeHash: 'c-p1-f1' });
    expect(fs.readFileSync(path.join(dest, COMPOSITE_DIR, '3_4.ktl'), 'utf8')).toMatch(/^rim-3_4/);
    expect(compositeTiles(dest)).toBe(3);
    comp(main, 'p2', 'f1');
    expect(provideComposite(dest, main)).toMatchObject({ ok: true, status: 'kept' });
  });

  it('P2-636: replaces a copy of the same two bakes that is another composite than the source\'s, and says both hashes', () => {
    sets(dest, 'p1', 'f1');
    comp(main, 'p1', 'f1', ['3_4']);
    expect(provideComposite(dest, main)).toMatchObject({ status: 'copied' });
    // rimtiles run again in main: same bakes, new composite hash and another rim tile
    comp(main, 'p1', 'f1', ['3_4', '5_6']);
    const idx = JSON.parse(fs.readFileSync(path.join(main, COMPOSITE_DIR, 'index.json'), 'utf8'));
    idx.compositeHash = 'c-new';
    fs.writeFileSync(path.join(main, COMPOSITE_DIR, 'index.json'), JSON.stringify(idx));
    const r = provideComposite(dest, main);
    expect(r).toMatchObject({ ok: true, status: 'replaced', compositeHash: 'c-new' });
    expect(r.reason).toMatch(/was composite c-p1-f1, replaced by the source's current c-new/);
    expect(JSON.parse(fs.readFileSync(path.join(dest, COMPOSITE_DIR, 'index.json'), 'utf8')).compositeHash).toBe('c-new');
    expect(fs.existsSync(path.join(dest, COMPOSITE_DIR, '5_6.ktl'))).toBe(true);
    // again: the same composite is kept, nothing copied
    expect(provideComposite(dest, main)).toMatchObject({ ok: true, status: 'kept', compositeHash: 'c-new' });
  });

  it('P2-636: keeps dest\'s good composite when the source\'s is cut short or of other bakes, and never touches the source itself', () => {
    sets(dest, 'p1', 'f1');
    comp(main, 'p1', 'f1');
    provideComposite(dest, main);
    comp(main, 'p1', 'f1', ['3_4', '5_6']);
    fs.writeFileSync(path.join(main, COMPOSITE_DIR, '5_6.ktl'), 'x');
    expect(provideComposite(dest, main)).toMatchObject({ ok: true, status: 'kept', compositeHash: 'c-p1-f1' });
    expect(fs.existsSync(path.join(dest, COMPOSITE_DIR, '5_6.ktl'))).toBe(false);
    sets(main, 'p1', 'f1');
    expect(provideComposite(main, main)).toMatchObject({ ok: false, status: 'mismatch' });
  });

  it('refuses a composite of another bake or with a rim tile cut short, with the rebuild command', () => {
    sets(dest, 'p1', 'f1');
    comp(main, 'p1', 'f0');
    const r = provideComposite(dest, main);
    expect(r).toMatchObject({ ok: false, status: 'mismatch' });
    expect(r.reason).toMatch(/frame bake f0.*f1.*npm run rimtiles/);
    comp(main, 'p1', 'f1');
    fs.writeFileSync(path.join(main, COMPOSITE_DIR, '3_4.ktl'), 'x');
    expect(checkComposite(main, 'p1', 'f1').reason).toMatch(/3_4\.ktl is 1 bytes/);
    expect(provideComposite(dest, main).ok).toBe(false);
    expect(fs.existsSync(path.join(dest, COMPOSITE_DIR))).toBe(false);
  });

  it('expects no composite when the commit names no frame set', () => {
    put(dest, HASH_FILE, JSON.stringify({ bakeHash: 'p1' }));
    comp(main, 'p1', 'f1');
    expect(provideComposite(dest, main)).toMatchObject({ ok: true, status: 'none' });
  });

  it('brings the far meshes of the same bake, and only when they differ', () => {
    bake(main, 'p1'); bake(dest, 'p1');
    expect(provideLod(dest, main)).toMatchObject({ status: 'none' });
    put(main, `${TILES_DIR}/lod/index.json`, JSON.stringify({ bakeHash: 'p1', n: 1 }));
    put(main, `${TILES_DIR}/lod/shells/0_0.kfl`, 'far');
    expect(provideLod(dest, main)).toMatchObject({ status: 'copied' });
    expect(fs.readFileSync(path.join(dest, TILES_DIR, 'lod/shells/0_0.kfl'), 'utf8')).toBe('far');
    expect(provideLod(dest, main)).toMatchObject({ status: 'kept' });
    put(main, `${TILES_DIR}/lod/index.json`, JSON.stringify({ bakeHash: 'p1', n: 2 }));
    expect(provideLod(dest, main)).toMatchObject({ status: 'copied' });
    bake(dest, 'p0');
    expect(provideLod(dest, main)).toMatchObject({ status: 'skipped' });
  });

  it('a copy gets the baked store of its source', () => {
    expect(provideBaked(dest, main)).toEqual({ status: 'none', libs: 0 });
    put(main, `${BAKED_DIR}/infra_tiles_frame/1_2.abc.res`, 'x');
    put(dest, `${BAKED_DIR}/old/1.res`, 'y');
    expect(provideBaked(dest, main)).toEqual({ status: 'copied', libs: 1 });
    expect(fs.existsSync(path.join(dest, BAKED_DIR, 'old'))).toBe(false);
  });

  it('a city boot passes on the composite with every tile and no error line', () => {
    const hello = { booted: true, city: { sets: {} }, indexTiles: 2000, errors: 0, engineErrors: 0 };
    expect(cityBootOk(hello, 2000)).toEqual({ ok: true, why: [] });
    expect(cityBootOk({ ...hello, city: null }, 2000).why.join()).toMatch(/pilot streamed alone/);
    expect(cityBootOk({ ...hello, indexTiles: 314 }, 2000).why.join()).toMatch(/314 tiles in the index, the composite lists 2000/);
    expect(cityBootOk({ ...hello, engineErrors: 2 }, 2000).ok).toBe(false);
    expect(cityBootOk(hello, null).ok).toBe(false);
  });
});

describe('the frame planting of a copy or snapshot (P2-645)', () => {
  const FRAME = path.join('game', 'world', 'tiles_frame');
  const frameBake = (root, hash) => put(root, `${FRAME}/index.json`, JSON.stringify({ stage: 'frame', bakeHash: hash, bytes: { total: 0 }, tiles: [] }));
  /** A fake planting: index.json with the bake hash it was planted for and one json per listed tile. */
  const plant = (root, hash, ids = ['0_0', '1_0', '2_0']) => {
    fs.rmSync(path.join(root, FRAME, 'veg'), { recursive: true, force: true });
    for (const id of ids) put(root, `${FRAME}/veg/${id}.json`, '{}');
    put(root, `${FRAME}/veg/index.json`, JSON.stringify({ version: 1, bakeHash: hash, tiles: Object.fromEntries(ids.map((i) => [i, 1])) }));
  };

  it('copies the planting that matches the frame bake and says how many tiles', () => {
    frameBake(main, 'f1'); frameBake(dest, 'f1'); plant(main, 'f1');
    const r = provideVeg(dest, main);
    expect(r).toMatchObject({ ok: true, status: 'copied', tiles: 3 });
    expect(vegLine(r)).toBe('frame planting: copied (3 tiles)');
    expect(fs.readdirSync(path.join(dest, FRAME, 'veg')).sort()).toEqual(['0_0.json', '1_0.json', '2_0.json', 'index.json']);
    // a clone, then kept until the source's planting changes
    expect(vegLine(provideVeg(dest, main))).toBe('frame planting: kept (3 tiles)');
    plant(main, 'f1', ['0_0', '1_0']);
    expect(provideVeg(dest, main)).toMatchObject({ status: 'copied', tiles: 2 });
    expect(fs.existsSync(path.join(dest, FRAME, 'veg', '2_0.json'))).toBe(false);
  });

  it('warns when the source has no planting, naming npm run vegetation:frame', () => {
    frameBake(main, 'f1'); frameBake(dest, 'f1');
    const r = provideVeg(dest, main);
    expect(r).toMatchObject({ ok: false, status: 'missing' });
    expect(vegLine(r)).toMatch(/^frame planting: WARNING missing: .*npm run vegetation:frame/);
    expect(fs.existsSync(path.join(dest, FRAME, 'veg'))).toBe(false);
  });

  it('warns when the planting is of another frame bake, or cut short, and copies nothing', () => {
    frameBake(main, 'f2'); frameBake(dest, 'f2'); plant(main, 'f1');
    const r = provideVeg(dest, main);
    expect(r).toMatchObject({ ok: false, status: 'stale' });
    expect(r.reason).toMatch(/frame bake f1, the frame set is f2; npm run vegetation:frame/);
    expect(vegLine(r)).toMatch(/WARNING stale/);
    expect(fs.existsSync(path.join(dest, FRAME, 'veg'))).toBe(false);
    plant(main, 'f2'); fs.rmSync(path.join(main, FRAME, 'veg', '1_0.json'));
    expect(provideVeg(dest, main)).toMatchObject({ status: 'stale' });
  });

  it('keeps a good planting in dest when the source has none, and reports a stale one that came along with the set clone', () => {
    frameBake(main, 'f1'); frameBake(dest, 'f1'); plant(dest, 'f1');
    expect(provideVeg(dest, main)).toMatchObject({ ok: true, status: 'kept', tiles: 3 });
    plant(dest, 'f0');
    expect(provideVeg(dest, main)).toMatchObject({ ok: false, status: 'stale' });
  });

  it('expects nothing without a frame set, and never touches the source when it is the dest', () => {
    plant(main, 'f1');
    expect(provideVeg(dest, main)).toMatchObject({ status: 'none' });
    expect(vegLine(provideVeg(dest, main))).toBeNull();
    frameBake(main, 'f1');
    expect(provideVeg(main, main)).toMatchObject({ status: 'kept', tiles: 3 });
  });
});

describe('the frame masses of a copy or snapshot (P2-1009)', () => {
  const FRAME = path.join('game', 'world', 'tiles_frame');
  const frameBake = (root, hash) => put(root, `${FRAME}/index.json`, JSON.stringify({ stage: 'frame', bakeHash: hash, bytes: { total: 0 }, tiles: [] }));
  const mass = (root, hash, ids = ['0_0', '1_0']) => {
    fs.rmSync(path.join(root, FRAME, 'masses'), { recursive: true, force: true });
    for (const id of ids) put(root, `${FRAME}/masses/${id}.json`, '{"m":[]}');
    put(root, `${FRAME}/masses/index.json`, JSON.stringify({ version: 1, bakeHash: hash, tiles: Object.fromEntries(ids.map((i) => [i, 3])) }));
  };

  it('copies masses of the frame bake, refreshes them after a rerun on a kept set, and warns on another bake', () => {
    frameBake(main, 'f1'); frameBake(dest, 'f1'); mass(main, 'f1');
    expect(massesLine(provideMasses(dest, main))).toBe('frame masses: copied (2 tiles)');
    expect(fs.readdirSync(path.join(dest, FRAME, 'masses')).sort()).toEqual(['0_0.json', '1_0.json', 'index.json']);
    expect(massesLine(provideMasses(dest, main))).toBe('frame masses: kept (2 tiles)');
    // a rerun of the masses pass on the same frame bake reaches a dest whose frame set is kept
    mass(main, 'f1', ['0_0', '1_0', '2_0']);
    expect(provideMasses(dest, main)).toMatchObject({ status: 'copied', tiles: 3 });
    // the planting is left alone
    expect(fs.existsSync(path.join(dest, FRAME, 'veg'))).toBe(false);
    mass(main, 'f0'); mass(dest, 'f0');
    const r = provideMasses(dest, main);
    expect(r).toMatchObject({ ok: false, status: 'stale' });
    expect(massesLine(r)).toMatch(/^frame masses: WARNING stale: .*node tools\/bake\/areas\/masses\.mjs.*no buildings/);
  });
});

describe('playcopy.mjs usage (P2-645)', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(import.meta.dirname, 'playcopy.mjs'), ...a], { encoding: 'utf8' });
  it('prints the usage on --help (exit 0) and on a wrong flag (exit 2)', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toMatch(/^Usage: node harness\/bin\/playcopy.mjs/);
    const b = run('--no-such-flag');
    expect(b.status).toBe(2);
    expect(b.stderr).toMatch(/unknown flag or extra argument --no-such-flag\nUsage:/);
  });
});

// P2-692: city_lod_140 and far_ring_cost booted --tiles=full (the pilot alone, whose far meshes no bake makes since the
// composite city got its own, P2-554) and failed inside the game. verify now checks the world's far meshes before booting.
describe('the far ring of a scenario world (P2-692)', () => {
  const lod = (root, dir, hash) => put(root, `${dir}/lod/index.json`, JSON.stringify({ version: 1, bakeHash: hash }));
  const city = (root, pilot, frame, compositeHash) => put(root, `${COMPOSITE_DIR}/index.json`, JSON.stringify({ stage: 'city', compositeHash, pilot: { bakeHash: pilot }, frame: { bakeHash: frame }, tiles: [] }));
  const frameSet = (root, hash) => put(root, `${SETS.frame.dir}/index.json`, JSON.stringify({ stage: 'frame', bakeHash: hash, tiles: [] }));

  it('the pilot alone (--tiles=full) with no far meshes is named, with the bake that makes them', () => {
    bake(main, 'p1'); frameSet(main, 'f1'); city(main, 'p1', 'f1', 'c1'); lod(main, COMPOSITE_DIR, 'c1');
    const r = farRingInputs(main, 'time=15&tiles=full');
    expect(r).toMatchObject({ ok: false, set: 'pilot', hash: 'p1' });
    expect(r.reason).toMatch(/no far meshes in game\/world\/tiles\/lod.*build\.ts/);
  });

  it('the city default boots the composite and finds its far meshes of the composite hash', () => {
    bake(main, 'p1'); frameSet(main, 'f1'); city(main, 'p1', 'f1', 'c1'); lod(main, COMPOSITE_DIR, 'c1');
    expect(farRingInputs(main, 'time=15')).toMatchObject({ ok: true, set: 'city', hash: 'c1' });
    expect(farRingInputs(main, 'tiles=city')).toMatchObject({ ok: true, set: 'city' });
  });

  it('far meshes of another composite and a stale composite are named, never a pass', () => {
    bake(main, 'p1'); frameSet(main, 'f1'); city(main, 'p1', 'f1', 'c2'); lod(main, COMPOSITE_DIR, 'c1');
    expect(farRingInputs(main, 'time=15').reason).toMatch(/are of c1, the city set is c2.*farlod:city/);
    city(main, 'p0', 'f1', 'c1');
    const r = farRingInputs(main, 'time=15');
    expect(r).toMatchObject({ ok: false, set: 'pilot' });
    expect(r.reason).toMatch(/composite city is not used \(it was made from pilot bake p0/);
  });

  it('the far ring switched off, another tile set or no tiles at all is not a pass', () => {
    expect(farRingInputs(main, 'time=15').reason).toMatch(/no pilot tile set/);
    bake(main, 'p1'); lod(main, TILES_DIR, 'p1');
    expect(farRingInputs(main, 'time=15')).toMatchObject({ ok: true, set: 'pilot' });
    expect(farRingInputs(main, 'style-off=far').ok).toBe(false);
    expect(farRingInputs(main, 'tiles=test').ok).toBe(false);
  });

  it('every scenario whose script fails without a far ring declares needs farRing (checked before boot)', () => {
    const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
    const list = JSON.parse(fs.readFileSync(path.join(repo, 'harness/verify/scenarios.json'), 'utf8')).scenarios;
    const needy = list.filter((sc) => (sc.steps || []).some((st) => st.script && /S\.failed\([^)]*no far ring/.test(fs.readFileSync(path.join(repo, st.script), 'utf8'))));
    expect(needy.length).toBeGreaterThanOrEqual(7);
    expect(needy.filter((sc) => !(sc.needs || []).includes('farRing')).map((sc) => sc.name)).toEqual([]);
  });
});
