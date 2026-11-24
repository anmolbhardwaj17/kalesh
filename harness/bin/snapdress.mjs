// The street dressing of a verify snapshot (P2-315). tools/plots/dress_write.mjs writes game/world/tiles/dress.json and
// game/world/tiles/dress/<id>.json after the bake, into the gitignored tile folder, and a builder regenerates them without
// a rebake (tiles.hash unchanged). tileset.mjs keeps a snapshot's tile folder when it already passes the hash check, so the
// snapshot carried the dress of an older snapshot, or none: the P2-311 verifier saw no forecourt barricades. This clones the
// main checkout's dress into the snapshot after the tiles are there, but only when it is consistent (dress.json lists the
// tile files that exist, with the prop and life counts it states) and made for the tiles the snapshot's tiles.hash names
// (its bakeHash); anything else is refused with the reason and the snapshot keeps what it has.
//   node harness/bin/snapdress.mjs check [<checkout>]   digest, tile count and whether the dress is consistent (exit 1 when not)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib.mjs';
import { TILES_DIR, expectedTiles, cloneDir } from './tileset.mjs';

export const DRESS_INDEX = path.join(TILES_DIR, 'dress.json');
export const DRESS_DIR = path.join(TILES_DIR, 'dress');
const USAGE = 'Usage: node harness/bin/snapdress.mjs check [<checkout>]   (the dress digest of a checkout; exit 1 when dress.json and dress/ disagree)';
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/**
 * What a checkout's dress is: {present, ok, reason, bakeHash, tiles, digest}. `ok` is true when dress.json parses, every tile
 * it lists has its file with the prop and life counts it states, and dress/ holds no other file. `digest` (sha1 of dress.json
 * and every dress file, by name) is the tree hash check: equal digests mean equal dressing.
 */
export function dressState(checkout) {
  const idxFile = path.join(checkout, DRESS_INDEX);
  const dir = path.join(checkout, DRESS_DIR);
  if (!fs.existsSync(idxFile)) return { present: false, ok: false, reason: `no ${DRESS_INDEX}`, bakeHash: null, tiles: 0, digest: null };
  const raw = fs.readFileSync(idxFile);
  const idx = (() => { try { return JSON.parse(raw.toString('utf8')); } catch { return null; } })();
  const base = { present: true, bakeHash: idx?.bakeHash ?? null, tiles: 0, digest: null };
  if (!idx || typeof idx.tiles !== 'object' || idx.tiles === null) return { ...base, ok: false, reason: `${DRESS_INDEX} does not parse or has no tiles` };
  const ids = Object.keys(idx.tiles).sort();
  const h = crypto.createHash('sha1').update(raw);
  let files;
  try { files = fs.readdirSync(dir).sort(); } catch { return { ...base, tiles: ids.length, ok: false, reason: `no ${DRESS_DIR} folder` }; }
  const want = new Set(ids.map((id) => `${id}.json`));
  const extra = files.filter((f) => !want.has(f));
  if (extra.length) return { ...base, tiles: ids.length, ok: false, reason: `${DRESS_DIR} holds ${extra.length} file(s) dress.json does not list (${extra[0]})` };
  for (const id of ids) {
    const buf = (() => { try { return fs.readFileSync(path.join(dir, `${id}.json`)); } catch { return null; } })();
    if (!buf) return { ...base, tiles: ids.length, ok: false, reason: `tile ${id} is in dress.json but ${DRESS_DIR}/${id}.json is missing` };
    let rec = null;
    try { rec = JSON.parse(buf.toString('utf8')); } catch { /* counted below */ }
    const [nd, nl] = idx.tiles[id] ?? [];
    if (!rec || !Array.isArray(rec.d) || !Array.isArray(rec.life) || rec.d.length !== nd || rec.life.length !== nl) {
      return { ...base, tiles: ids.length, ok: false, reason: `tile ${id} disagrees with dress.json (${rec ? `${rec.d?.length}/${rec.life?.length}` : 'unreadable'} against ${nd}/${nl})` };
    }
    h.update(`${id}\0`).update(buf);
  }
  return { ...base, tiles: ids.length, ok: true, reason: `${ids.length} tiles, bake hash ${idx.bakeHash}`, digest: h.digest('hex').slice(0, 12) };
}

/**
 * Gives `dest` (a snapshot worktree) the dress of `source` (the main checkout). Returns {status, reason, digest?}:
 * 'none' (dest has no tiles.hash: it expects no full tile set), 'missing' (source has no dress: dest is left alone),
 * 'refused' (source dress inconsistent, or made for other tiles than dest's tiles.hash: dest is left alone),
 * 'kept' (equal digests), 'copied' (cloned, then checked equal to the source). Never runs on the source itself.
 */
export function provideDress(dest, source = ROOT) {
  if (path.resolve(dest) === path.resolve(source)) throw new Error('provideDress: the snapshot is the main checkout');
  const want = expectedTiles(dest);
  if (!want) return { status: 'none', reason: 'game/world/tiles.hash is not in this commit: no dress expected' };
  const src = dressState(source);
  if (!src.present) return { status: 'missing', reason: `the main checkout has no dress (${src.reason}); the snapshot keeps its own` };
  if (!src.ok) return { status: 'refused', reason: `the main checkout's dress is inconsistent: ${src.reason}; rerun the dressing step there (npm run plots)` };
  if (src.bakeHash !== want.bakeHash) return { status: 'refused', reason: `the main checkout's dress is for bake hash ${src.bakeHash}, but this commit's tiles.hash names ${want.bakeHash}; the snapshot keeps its own` };
  const here = dressState(dest);
  if (here.ok && here.digest === src.digest) return { status: 'kept', reason: `dress already equal (${src.reason})`, digest: src.digest };
  fs.rmSync(path.join(dest, DRESS_DIR), { recursive: true, force: true });
  fs.rmSync(path.join(dest, DRESS_INDEX), { force: true });
  cloneDir(path.join(source, DRESS_DIR), path.join(dest, DRESS_DIR));
  fs.copyFileSync(path.join(source, DRESS_INDEX), path.join(dest, DRESS_INDEX), fs.constants.COPYFILE_FICLONE);
  const after = dressState(dest);
  if (!after.ok || after.digest !== src.digest) return { status: 'refused', reason: `after the copy the dress differs from the source (${after.reason})` };
  return { status: 'copied', reason: src.reason, digest: src.digest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (cmd === '--help' || cmd === '-h') { console.log(USAGE); process.exit(0); }
  if (cmd !== 'check' || rest.length || (dir && dir.startsWith('-'))) { console.error(`snapdress: ${cmd ? `unknown argument ${[cmd, dir, ...rest].filter(Boolean).join(' ')}` : 'needs a command'}\n${USAGE}`); process.exit(2); }
  const s = dressState(path.resolve(dir || ROOT));
  console.log(`${s.ok ? 'OK' : 'BAD'} dress ${s.reason}${s.digest ? ` digest ${s.digest}` : ''}`);
  process.exit(s.ok ? 0 : 1);
}
