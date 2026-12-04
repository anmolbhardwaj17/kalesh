// The full tile set of the city (P1-018). Baked tiles are gitignored (game/world/tiles/, hundreds of MB), so a fresh clone,
// the verify snapshot worktree (snapshot.mjs) and a play copy (playcopy.mjs) have none. The repo commits the hash the full
// set must carry (game/world/tiles.hash, written by every whole bake of the game's tile folder) and a small test block
// (game/world/test_tiles/, started with --tiles=test). A snapshot or play copy takes the full set from the main
// checkout only when its index.json bakeHash is the one the commit expects, and stops with the rebake message otherwise.
// The copy is a clone on APFS (cp -c: instant, no extra space, a later rebake in the main checkout cannot change it).
//   node harness/bin/tileset.mjs check [<checkout>]      does that checkout's game/world/tiles/ carry its tiles.hash?
//   node harness/bin/tileset.mjs write [<checkout>]      write tiles.hash from the tiles that are there (after a bake without it)
// `check` also names the route fixtures read from the tiles (harness/data/fixtures/stream_routes.json, city_routes.json,
// city_paths.json) whose bakeHash is not the commit's tiles.hash: rerun their generator (P1-034).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib.mjs';

export const TILES_DIR = path.join('game', 'world', 'tiles');
export const HASH_FILE = path.join('game', 'world', 'tiles.hash');
export const REBAKE = 'rebake: npm run bake -- pilot';
// P2-206: the gitignored tile sets a copy may need. `pilot` is the city's full set; `frame` the grey test's (--grey,
// game/world/tiles_frame/, `npm run bake -- frame`). Every function below takes one (default: pilot).
export const SETS = {
  pilot: { name: 'pilot', dir: TILES_DIR, hash: HASH_FILE, rebake: REBAKE },
  frame: { name: 'frame', dir: path.join('game', 'world', 'tiles_frame'), hash: path.join('game', 'world', 'tiles_frame.hash'), rebake: 'rebake: npm run bake -- frame' },
};

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** The hash a checkout expects: {bakeHash, tiles, bytes, stage}, or null when it has no tiles.hash (it expects no full set). */
export function expectedTiles(checkout, set = SETS.pilot) {
  const j = readJson(path.join(checkout, set.hash));
  return j && typeof j.bakeHash === 'string' ? j : null;
}

/** The tiles a checkout holds: {bakeHash, tiles} from index.json, or null. */
export function haveTiles(checkout, set = SETS.pilot) {
  const j = readJson(path.join(checkout, set.dir, 'index.json'));
  return j && typeof j.bakeHash === 'string' ? { bakeHash: j.bakeHash, tiles: Array.isArray(j.tiles) ? j.tiles : [] } : null;
}

/**
 * Is the tile folder of `from` the full set that `want` (an expectedTiles result) names? Checks the hash in index.json and
 * that every listed tile file is there with the size the index gives (a half copied or cut folder fails).
 * Returns {ok, reason}; the reason names both hashes and ends with the rebake command.
 */
export function checkSet(from, want, set = SETS.pilot, { anyHash = false } = {}) {
  const have = haveTiles(from, set);
  if (!have) return { ok: false, reason: `no tiles in ${path.join(from, set.dir)}; ${set.rebake}` };
  if (have.bakeHash !== want.bakeHash && !anyHash) {
    return { ok: false, hashOnly: completeReason(from, have, set) === null, reason: `the tiles in ${path.join(from, set.dir)} have bake hash ${have.bakeHash}, but ${set.hash} expects ${want.bakeHash}; ${set.rebake}` };
  }
  const bad = completeReason(from, have, set);
  if (bad) return { ok: false, reason: bad };
  return { ok: true, reason: `${have.tiles.length} tiles, bake hash ${have.bakeHash}` };
}

/** Null when every tile the index lists is there with its size, else the reason. */
function completeReason(from, have, set) {
  const dir = path.join(from, set.dir);
  for (const t of have.tiles) {
    let size = -1;
    try { size = fs.statSync(path.join(dir, t.file)).size; } catch { /* missing */ }
    if (size !== t.bytes) return `tile ${t.file} in ${dir} is ${size < 0 ? 'missing' : `${size} bytes (index: ${t.bytes})`}; ${set.rebake}`;
  }
  return null;
}

export function cloneDir(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // APFS clone: instant and copy on write. Other systems fall back to a plain recursive copy.
  if (process.platform === 'darwin') {
    const r = spawnSync('cp', ['-cR', src, dest], { stdio: 'ignore' });
    if (r.status === 0) return;
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.cpSync(src, dest, { recursive: true });
}

/**
 * Gives the checkout `dest` (a snapshot worktree or an unpacked play copy) a full tile set (`set`, default the pilot's)
 * from `source` (the main checkout). dest's own hash file says which bake it needs; none means it expects no tiles (an
 * older commit) and nothing happens. Returns {ok, status: 'none' | 'kept' | 'copied' | 'stale' | 'mismatch', reason,
 * bakeHash, expected}. `allowStale` (P2-206, play copies only, never verify): a complete set whose bake hash is not the
 * one dest expects is still copied, as status 'stale', so the owner can play a bake the commit does not name yet.
 */
export function provideTiles(dest, source = ROOT, set = SETS.pilot, { allowStale = false } = {}) {
  const want = expectedTiles(dest, set);
  if (!want) return { ok: true, status: 'none', reason: `${set.hash} is not in this commit: no full tile set expected` };
  const target = path.join(dest, set.dir);
  const base = { expected: want.bakeHash };
  const here = checkSet(dest, want, set);
  if (here.ok) return { ...base, ok: true, status: 'kept', bakeHash: want.bakeHash, reason: `tiles already there (bake hash ${want.bakeHash})` };
  const sameDir = path.resolve(source) === path.resolve(dest);
  let c = sameDir ? here : checkSet(source, want, set);
  let stale = false;
  if (!c.ok && allowStale && c.hashOnly) { c = checkSet(sameDir ? dest : source, want, set, { anyHash: true }); stale = c.ok; }
  if (!c.ok) return { ...base, ok: false, status: 'mismatch', bakeHash: haveTiles(source, set)?.bakeHash ?? null, reason: c.reason };
  const got = haveTiles(sameDir ? dest : source, set).bakeHash;
  if (!sameDir) {
    fs.rmSync(target, { recursive: true, force: true });
    cloneDir(path.join(source, set.dir), target);
    const after = checkSet(dest, want, set, { anyHash: stale });
    if (!after.ok) return { ...base, ok: false, status: 'mismatch', bakeHash: got, reason: `after the copy: ${after.reason}` };
  }
  if (stale) return { ...base, ok: true, status: 'stale', bakeHash: got, reason: `STALE: ${haveTiles(dest, set).tiles.length} tiles of bake ${got}, but ${set.hash} names ${want.bakeHash} (played anyway: --stale-frame)` };
  return { ...base, ok: true, status: 'copied', bakeHash: got, reason: c.reason };
}

// P2-553: the composite city (game/world/tiles_city/, `npm run rimtiles`, P2-468): rim tiles and the composite index made
// from the pilot and frame sets. No hash file of its own: it is good for a checkout when the two bakes it was made from
// are the ones the checkout's tiles.hash and tiles_frame.hash name, and every rim tile it lists is there at its size.
export const COMPOSITE_DIR = path.join('game', 'world', 'tiles_city');
export const COMPOSITE_REBAKE = 'rebuild: npm run rimtiles';
/** The far meshes of a set (<set dir>/lod/, tools/bake/lod/build.ts): its index.json says which bake they are of. */
export const LOD_DIR = 'lod';

/**
 * Is the composite in `from` made from the pilot bake `wantPilot` and the frame bake `wantFrame`, with every tile file of
 * its own folder there at the size its index gives? {ok, reason, compositeHash}. Reads files only.
 */
export function checkComposite(from, wantPilot, wantFrame) {
  const idx = readJson(path.join(from, COMPOSITE_DIR, 'index.json'));
  if (!idx || !Array.isArray(idx.tiles)) return { ok: false, reason: `no composite city in ${path.join(from, COMPOSITE_DIR)}; ${COMPOSITE_REBAKE}` };
  const p = idx.pilot?.bakeHash, f = idx.frame?.bakeHash;
  if (p !== wantPilot || f !== wantFrame) {
    return { ok: false, compositeHash: idx.compositeHash ?? null, reason: `the composite in ${path.join(from, COMPOSITE_DIR)} was made from pilot bake ${p} and frame bake ${f}, the commit names ${wantPilot} and ${wantFrame}; ${COMPOSITE_REBAKE}` };
  }
  const world = path.join(from, 'game', 'world');
  const own = path.basename(COMPOSITE_DIR) + '/';
  for (const t of idx.tiles) {
    if (typeof t.file !== 'string' || !t.file.startsWith(own)) continue;
    let size = -1;
    try { size = fs.statSync(path.join(world, t.file)).size; } catch { /* missing */ }
    if (typeof t.bytes === 'number' && size !== t.bytes) return { ok: false, compositeHash: idx.compositeHash ?? null, reason: `composite tile ${t.file} is ${size < 0 ? 'missing' : `${size} bytes (index: ${t.bytes})`}; ${COMPOSITE_REBAKE}` };
  }
  return { ok: true, compositeHash: idx.compositeHash ?? null, reason: `${idx.tiles.length} tiles, composite ${idx.compositeHash}` };
}

/**
 * Gives `dest` the composite city of `source` (P2-553) when dest expects both the pilot and the frame set and the
 * composite in source was made from those two bakes. Never a stop: without it the city streams the pilot alone
 * (city_index.gd fallback). {ok, status: 'none' | 'kept' | 'copied' | 'replaced' | 'mismatch', reason, compositeHash}. A copy in dest that is good
 * for the same bakes but is another composite than source's (rimtiles rerun, P2-636) is replaced, and the line says both hashes.
 */
export function provideComposite(dest, source = ROOT) {
  const p = expectedTiles(dest, SETS.pilot);
  const f = expectedTiles(dest, SETS.frame);
  if (!p || !f) return { ok: true, status: 'none', reason: 'the commit names no pilot and frame bake: no composite expected' };
  const here = checkComposite(dest, p.bakeHash, f.bakeHash);
  if (here.ok) {
    const same = path.resolve(source) === path.resolve(dest);
    // (P2-636) A composite of the right two bakes is not always the source's current one: `npm run rimtiles` makes a new
    // composite (new compositeHash, other rim tiles) from the same pilot and frame bakes, so a snapshot kept a stale copy and
    // city scenarios failed falsely. When the source's composite is good for these bakes and its index differs, replace dest's.
    let replaced = null;
    if (!same) {
      const c = checkComposite(source, p.bakeHash, f.bakeHash);
      const idx = (d) => { try { return fs.readFileSync(path.join(d, COMPOSITE_DIR, 'index.json'), 'utf8'); } catch { return null; } };
      if (c.ok && idx(source) !== idx(dest)) {
        const target = path.join(dest, COMPOSITE_DIR);
        fs.rmSync(target, { recursive: true, force: true });
        cloneDir(path.join(source, COMPOSITE_DIR), target);
        const after = checkComposite(dest, p.bakeHash, f.bakeHash);
        if (!after.ok) return { ok: false, status: 'mismatch', compositeHash: c.compositeHash, reason: `after the copy: ${after.reason}` };
        replaced = { from: here.compositeHash, to: c.compositeHash };
      }
    }
    // (P2-554) the composite's far meshes (lod/, npm run farlod:city) come with it when they are of the same composite
    const now = replaced ? checkComposite(dest, p.bakeHash, f.bakeHash) : here;
    const lod = provideCompositeLod(dest, source, now.compositeHash);
    if (replaced) return { ok: true, status: 'replaced', compositeHash: replaced.to, reason: `the copy here was composite ${replaced.from}, replaced by the source's current ${replaced.to} (${now.reason}); far meshes ${lod}` };
    return { ok: true, status: 'kept', compositeHash: here.compositeHash, reason: `already there (${here.reason}); far meshes ${lod}` };
  }
  if (path.resolve(source) === path.resolve(dest)) return { ok: false, status: 'mismatch', compositeHash: here.compositeHash ?? null, reason: here.reason };
  const c = checkComposite(source, p.bakeHash, f.bakeHash);
  if (!c.ok) return { ok: false, status: 'mismatch', compositeHash: c.compositeHash ?? null, reason: c.reason };
  const target = path.join(dest, COMPOSITE_DIR);
  fs.rmSync(target, { recursive: true, force: true });
  cloneDir(path.join(source, COMPOSITE_DIR), target);
  const after = checkComposite(dest, p.bakeHash, f.bakeHash);
  if (!after.ok) return { ok: false, status: 'mismatch', compositeHash: c.compositeHash, reason: `after the copy: ${after.reason}` };
  return { ok: true, status: 'copied', compositeHash: c.compositeHash, reason: c.reason };
}

/**
 * Gives a set of `dest` the far meshes of `source` (<set dir>/lod/, P2-553): cloned when source has them and dest has
 * none or others (their index.json differs), and only onto the same bake (the far meshes carry the bake hash; far_ring.gd
 * draws none of another bake). {status: 'none' | 'kept' | 'copied' | 'skipped', reason}.
 */
export function provideLod(dest, source = ROOT, set = SETS.pilot) {
  const src = path.join(source, set.dir, LOD_DIR);
  const dst = path.join(dest, set.dir, LOD_DIR);
  const srcIdx = (() => { try { return fs.readFileSync(path.join(src, 'index.json'), 'utf8'); } catch { return null; } })();
  if (srcIdx === null) return { status: 'none', reason: `no far meshes in ${src}` };
  if (path.resolve(src) === path.resolve(dst)) return { status: 'kept', reason: 'same folder' };
  const have = haveTiles(dest, set);
  const theirs = haveTiles(source, set);
  if (!have || !theirs || have.bakeHash !== theirs.bakeHash) return { status: 'skipped', reason: `the ${set.name} tiles here are of bake ${have?.bakeHash ?? 'none'}, the far meshes of bake ${theirs?.bakeHash ?? 'none'}` };
  const dstIdx = (() => { try { return fs.readFileSync(path.join(dst, 'index.json'), 'utf8'); } catch { return null; } })();
  if (dstIdx === srcIdx) return { status: 'kept', reason: 'the same far meshes are there' };
  fs.rmSync(dst, { recursive: true, force: true });
  cloneDir(src, dst);
  return { status: 'copied', reason: `far meshes of bake ${theirs.bakeHash}` };
}

/** (P2-554) Copies source's composite far meshes into dest's composite when they are of `compositeHash` and differ. */
function provideCompositeLod(dest, source, compositeHash) {
  const src = path.join(source, COMPOSITE_DIR, LOD_DIR), dst = path.join(dest, COMPOSITE_DIR, LOD_DIR);
  if (path.resolve(src) === path.resolve(dst)) return 'here';
  const read = (d) => { try { return fs.readFileSync(path.join(d, 'index.json'), 'utf8'); } catch { return null; } };
  const s = read(src);
  if (s === null) return 'none in the source (npm run farlod:city)';
  let hash = null;
  try { hash = JSON.parse(s).bakeHash; } catch { /* a broken index is not copied */ }
  if (hash !== compositeHash) return `the source's are of composite ${hash}, not ${compositeHash}`;
  if (read(dst) === s) return 'kept';
  fs.rmSync(dst, { recursive: true, force: true });
  cloneDir(src, dst);
  return 'copied';
}

// P2-645: the frame planting (game/world/tiles_frame/veg/, P2-472 and P2-473: verges, medians, roundabout beds and trees of the
// frame tiles, `npm run vegetation:frame`, gitignored). Its index.json carries the bakeHash of the frame set it was planted for;
// vegetation.gd (set_frame) switches the planting off with a warning when that is not the frame set's bake. A copy takes it only
// when it matches the frame tiles the copy carries (a clone of the set folder brings an older veg/ along, a kept set none).
export const VEG_DIR = 'veg';
export const VEG_REBAKE = 'npm run vegetation:frame';

// P2-1009: the frame masses (game/world/tiles_frame/masses/, P2-475: the grey building blockout of the frame tiles,
// `node tools/bake/areas/masses.mjs`, gitignored) travel the same way: index.json carries the frame bake, masses.gd drops
// masses of another bake with a warning, and a rerun of the pass changes them without a frame rebake (a kept set).
export const MASSES_DIR = 'masses';
export const MASSES_REBAKE = 'node tools/bake/areas/masses.mjs';
/** The per-tile layers of the frame set that copy on their own: folder, rebuild command, what the line calls it, what is missing without it. */
export const FRAME_LAYERS = {
  veg: { dir: VEG_DIR, rebake: VEG_REBAKE, label: 'frame planting', what: 'frame planting', without: 'the frame tiles have no verges or trees' },
  masses: { dir: MASSES_DIR, rebake: MASSES_REBAKE, label: 'frame masses', what: 'frame masses', without: 'the frame tiles have no buildings' },
};

/** Does `from`'s frame layer (default the planting) match the frame bake `frameBake`, with every tile file its index lists there? {ok, status: 'ok' | 'missing' | 'stale', tiles, reason}. */
export function checkVeg(from, frameBake, layer = FRAME_LAYERS.veg) {
  const dir = path.join(from, SETS.frame.dir, layer.dir);
  const idx = readJson(path.join(dir, 'index.json'));
  if (!idx || typeof idx.tiles !== 'object' || idx.tiles === null) return { ok: false, status: 'missing', tiles: 0, reason: `no ${layer.what} in ${dir}; ${layer.rebake}` };
  const ids = Object.keys(idx.tiles);
  if (idx.bakeHash !== frameBake) return { ok: false, status: 'stale', tiles: ids.length, reason: `the ${layer.what} in ${dir} is of frame bake ${idx.bakeHash}, the frame set is ${frameBake}; ${layer.rebake}` };
  const gone = ids.find((id) => !fs.existsSync(path.join(dir, `${id}.json`)));
  if (gone !== undefined) return { ok: false, status: 'stale', tiles: ids.length, reason: `the ${layer.what} in ${dir} lacks tile ${gone}.json; ${layer.rebake}` };
  return { ok: true, status: 'ok', tiles: ids.length, reason: `${ids.length} tiles, frame bake ${frameBake}` };
}

/**
 * Gives `dest` the frame layer (default the planting) of `source` when it is of the frame bake dest carries (provideTiles
 * of the frame set comes first). Never a stop: without it the frame tiles are bare. {ok, status: 'none' | 'kept' |
 * 'copied' | 'missing' | 'stale', tiles, reason}; 'missing' and 'stale' name the rebuild and are printed as a warning
 * (vegLine).
 */
export function provideVeg(dest, source = ROOT, layer = FRAME_LAYERS.veg) {
  const bake = haveTiles(dest, SETS.frame)?.bakeHash;
  if (!bake) return { ok: true, status: 'none', tiles: 0, reason: `no frame set here: no ${layer.what} expected` };
  const here = checkVeg(dest, bake, layer);
  const same = path.resolve(source) === path.resolve(dest);
  if (same) return { ...here, status: here.ok ? 'kept' : here.status };
  const src = checkVeg(source, bake, layer);
  if (!src.ok) {
    // a good copy already in dest survives a source that has none or another bake
    if (here.ok) return { ...here, status: 'kept', reason: `${here.reason} (the source's ${layer.what}: ${src.reason})` };
    return here.status === 'stale' ? here : src;
  }
  const idx = (d) => { try { return fs.readFileSync(path.join(d, SETS.frame.dir, layer.dir, 'index.json'), 'utf8'); } catch { return null; } };
  if (here.ok && idx(source) === idx(dest)) return { ...here, status: 'kept' };
  const target = path.join(dest, SETS.frame.dir, layer.dir);
  fs.rmSync(target, { recursive: true, force: true });
  cloneDir(path.join(source, SETS.frame.dir, layer.dir), target);
  const after = checkVeg(dest, bake, layer);
  if (!after.ok) return { ...after, reason: `after the copy: ${after.reason}` };
  return { ...src, status: 'copied' };
}

/** P2-1009: the frame masses of `source` for `dest`, as provideVeg does the planting. */
export function provideMasses(dest, source = ROOT) { return provideVeg(dest, source, FRAME_LAYERS.masses); }

/** The line a copy or snapshot prints for a provideVeg (or provideMasses) result: '<label>: copied (<n> tiles)', or a warning naming the rebuild. */
export function vegLine(r, layer = FRAME_LAYERS.veg) {
  if (r.status === 'none') return null;
  if (r.status === 'copied' || r.status === 'kept') return `${layer.label}: ${r.status} (${r.tiles} tiles)`;
  return `${layer.label}: WARNING ${r.status}: ${r.reason}  <-- ${layer.without}`;
}

/** P2-1009: the line for a provideMasses result. */
export function massesLine(r) { return vegLine(r, FRAME_LAYERS.masses); }

/** The baked libraries' store (P2-509, gitignored): entries are read only under their sources' key, so a copy may share it. */
export const BAKED_DIR = path.join('game', 'world', 'baked', 'lib');

/**
 * Gives `dest` the baked store of `source` (P2-553, play copies: without it the copy builds every kit, landmark, plot
 * and the frame's infra in script on its first run). A clone that replaces dest's; a stale entry is rebuilt in game as
 * ever. {status: 'none' | 'copied', libs}.
 */
export function provideBaked(dest, source = ROOT) {
  const src = path.join(source, BAKED_DIR);
  if (!fs.existsSync(src) || path.resolve(src) === path.resolve(path.join(dest, BAKED_DIR))) return { status: 'none', libs: 0 };
  const dst = path.join(dest, BAKED_DIR);
  fs.rmSync(dst, { recursive: true, force: true });
  cloneDir(src, dst);
  return { status: 'copied', libs: fs.readdirSync(dst).filter((f) => fs.statSync(path.join(dst, f)).isDirectory()).length };
}

/** Route fixtures read from the baked tiles, each with its generator: a bake that changes tiles.hash makes them stale. */
export const TILE_FIXTURES = [
  { file: 'harness/data/fixtures/stream_routes.json', gen: 'node tools/fixtures/gen_stream_routes.mjs' },
  { file: 'harness/data/fixtures/city_routes.json', gen: 'node tools/fixtures/gen_city_routes.mjs' },
  { file: 'harness/data/fixtures/city_paths.json', gen: 'node tools/fixtures/gen_city_paths.mjs' },
  // the planting of the vegetation pass (P2-037): trees placed on other tiles may stand on a moved road
  { file: 'game/data/vegetation/index.json', gen: 'npm run plots && npm run vegetation' },
  // the placement layers (P2-076 round 4): the steps that keep two placed facade modules out of one plane, per tile
  { file: 'game/data/layers/tiles/index.json', gen: 'node harness/bin/shimmer.mjs layers' },
];

/** The tile fixtures of a checkout made from other tiles than its tiles.hash names: [{file, bakeHash, gen}] (none without tiles.hash). */
export function staleFixtures(checkout) {
  const want = expectedTiles(checkout);
  if (!want) return [];
  const out = [];
  for (const f of TILE_FIXTURES) {
    const j = readJson(path.join(checkout, f.file));
    if (!j) continue;
    if (j.bakeHash !== want.bakeHash) out.push({ file: f.file, bakeHash: j.bakeHash ?? null, gen: f.gen });
  }
  return out;
}

/** Writes tiles.hash from the tiles in a checkout (the bake does it itself; this is for a folder baked before it did). */
export function writeExpected(checkout) {
  const idx = readJson(path.join(checkout, TILES_DIR, 'index.json'));
  if (!idx) throw new Error(`no tiles in ${path.join(checkout, TILES_DIR)}; ${REBAKE}`);
  const doc = {
    _doc: 'The bake hash of the full tile set (game/world/tiles/index.json bakeHash) that the repo expects. Written by a whole bake; harness/bin/tileset.mjs gives a snapshot or play copy the tiles only when they carry this hash.',
    stage: idx.stage, bakeHash: idx.bakeHash, tiles: idx.tiles.length, bytes: idx.bytes.total,
  };
  fs.writeFileSync(path.join(checkout, HASH_FILE), JSON.stringify(doc, null, 1) + '\n');
  return doc;
}

// P2-692: the far ring a scenario's world draws. The city boots the set its query names (--tiles=full: the pilot alone,
// --tiles=city or no arg: the composite when its index is there, as game_args.gd city_tiles), the composite falls back
// to the pilot alone when it is not of the pilot and frame bakes on disk (city_index.gd _stale), and far_ring.gd draws
// the far meshes of that set (<set>/lod/, of its bake or composite hash) or none. `--style-off=far` draws none,
// `farcity` the pilot's own (world_stream.gd). This answers before the game boots, from the files the game reads.
const FRAME_HEAD = 2048;
function frameHash(checkout) {
  try {
    const fd = fs.openSync(path.join(checkout, SETS.frame.dir, 'index.json'), 'r');
    const buf = Buffer.alloc(FRAME_HEAD);
    const n = fs.readSync(fd, buf, 0, FRAME_HEAD, 0);
    fs.closeSync(fd);
    return /"bakeHash"\s*:\s*"([^"]*)"/.exec(buf.subarray(0, n).toString('utf8'))?.[1] ?? null;
  } catch { return null; }
}

/** The far ring of the world a scenario query boots: {ok, set, hash, reason}; reason says what is missing and the fix. */
export function farRingInputs(checkout, query = '') {
  const q = new URLSearchParams(String(query).replace(/^[?&]+/, ''));
  const off = (q.get('style-off') || '').split(',');
  if (off.includes('far')) return { ok: false, set: null, hash: null, reason: 'the query switches the far ring off (style-off=far)' };
  const tiles = q.get('tiles') || '';
  const pilot = haveTiles(checkout);
  const cityIdx = tiles === '' || tiles === 'city' ? readJson(path.join(checkout, COMPOSITE_DIR, 'index.json')) : null;
  let set = 'pilot', dir = TILES_DIR, hash = pilot?.bakeHash ?? null, why = '', fix = 'node tools/bake/lod/build.ts game/world/tiles';
  if (tiles !== '' && tiles !== 'city' && tiles !== 'full') return { ok: false, set: tiles, hash: null, reason: `the far ring needs the pilot or the composite city, the query streams --tiles=${tiles}` };
  if (cityIdx && Array.isArray(cityIdx.tiles)) {
    const stale = !pilot ? 'there is no pilot set' : cityIdx.pilot?.bakeHash !== pilot.bakeHash ? `it was made from pilot bake ${cityIdx.pilot?.bakeHash}, the pilot set is ${pilot.bakeHash}`
      : cityIdx.frame?.bakeHash !== frameHash(checkout) ? `it was made from frame bake ${cityIdx.frame?.bakeHash}, the frame set is ${frameHash(checkout) ?? 'missing'}` : '';
    if (stale) why = `the composite city is not used (${stale}; ${COMPOSITE_REBAKE}), so the pilot streams alone: `;
    else if (!off.includes('farcity')) { set = 'city'; dir = COMPOSITE_DIR; hash = cityIdx.compositeHash ?? null; fix = 'npm run farlod:city'; }
  } else if (tiles === 'city') return { ok: false, set: 'city', hash: null, reason: `no composite city in ${COMPOSITE_DIR}; ${COMPOSITE_REBAKE}` };
  if (!pilot) return { ok: false, set: 'pilot', hash: null, reason: `no pilot tile set in ${TILES_DIR}; ${REBAKE}` };
  const lod = readJson(path.join(checkout, dir, LOD_DIR, 'index.json'));
  if (!lod) return { ok: false, set, hash, reason: `${why}no far meshes in ${path.join(dir, LOD_DIR)} (${fix})` };
  if (lod.bakeHash !== hash) return { ok: false, set, hash, reason: `${why}the far meshes in ${path.join(dir, LOD_DIR)} are of ${lod.bakeHash}, the ${set} set is ${hash} (${fix})` };
  return { ok: true, set, hash, reason: `${why}far meshes of ${set} ${hash}` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir] = process.argv.slice(2);
  const root = path.resolve(dir || ROOT);
  if (cmd === 'write') console.log(JSON.stringify(writeExpected(root)));
  else if (cmd === 'check') {
    const want = expectedTiles(root);
    if (!want) { console.log(`TILES none expected (${HASH_FILE} missing)`); }
    else {
      const r = checkSet(root, want);
      console.log(`${r.ok ? 'TILES ok' : 'TILES MISMATCH'}: ${r.reason}`);
      for (const f of staleFixtures(root)) console.log(`FIXTURE STALE: ${f.file} was made from bake ${f.bakeHash}, tiles.hash is ${want.bakeHash}; run ${f.gen}`);
      process.exitCode = r.ok ? 0 : 1;
    }
  } else { console.log('usage: tileset.mjs check|write [<checkout>]'); process.exitCode = 2; }
}
