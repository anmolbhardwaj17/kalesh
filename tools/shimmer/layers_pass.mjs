// The placement pass driver (P2-076 round 4; incremental since P2-511, docs/ARCHITECTURE.md "Incremental bake
// passes"): `node harness/bin/shimmer.mjs layers` runs game/world/kits/tools/placement_pass.gd headless over the tiles of
// a tile folder whose inputs changed (tools/shimmer/layers_plan.mjs) and writes game/data/layers/<folder>/<id>.json,
// index.json and the manifest inputs.json. Prints the plan (how many tiles, why, by kit), the times and the folder's
// digest (md5 of every tile file and the index without its `at`): a full run and an incremental one give the same.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SETS, pinSet } from '../../harness/bin/genstore.mjs';
import { MANIFEST, NOT_TILES, adoptable, entryOf, kitsLine, manifestOf, planLine, planOf, restamp, shards, staleTiles } from './layers_plan.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(HERE, '..', '..');
/** The tile folders of the layers pass (game/world/streaming/tile_index.gd FOLDERS) and their layers folders. */
export const LAYER_SETS = { full: 'tiles', test: 'test_tiles', grey: 'tiles_frame' };
/** One tile line of the placement pass ("layers <id> <instances> <fights> <left> <moves> <drops> <ms>"), or null. */
export function layerLine(line) {
  const m = /^layers (\S+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)$/.exec(String(line).trim());
  if (!m) return null;
  const [, id, ...n] = m;
  const [instances, fights, left, moves, drops, ms] = n.map(Number);
  return { id, instances, fights, left, moves, drops, ms };
}

/** The index of a layers folder from its tile files ({id: parsed file}): sums, the tiles left with fights, and the
 *  bake and library they were made for. Refuses files of more than one bake or library. */
export function layersIndex(files, at = new Date().toISOString()) {
  const ids = Object.keys(files).sort();
  const bakes = [...new Set(ids.map((id) => files[id].bakeHash))];
  const libs = [...new Set(ids.map((id) => files[id].lib))];
  if (bakes.length > 1) throw new Error(`layers files of ${bakes.length} bakes (${bakes.join(', ')}): run the pass over the whole set`);
  if (libs.length > 1) throw new Error(`layers files of ${libs.length} module libraries (${libs.join(', ')}): run the pass over the whole set`);
  const sum = (k) => ids.reduce((s, id) => s + (Number(files[id][k]) || 0), 0);
  const count = (k) => ids.reduce((s, id) => s + Object.values(files[id][k] || {}).reduce((t, l) => t + (k === 'moves' ? l.length / 4 : l.length), 0), 0);
  return {
    _doc: 'P2-076 placement layers (node harness/bin/shimmer.mjs layers, game/world/kits/placement_layers.gd): the steps that keep two placed facade modules or pieces out of one plane, one file a tile. Read by game/world/systems/buildings.gd when bakeHash is the tiles\' one.',
    at, bakeHash: bakes[0] ?? null, lib: libs[0] ?? null, tiles: ids.length,
    instances: sum('instances'), fights: sum('fights'), left: sum('left'), moves: count('moves'), drops: count('drops'), modulesOut: sum('modulesOut'),
    leftTiles: ids.filter((id) => files[id].left > 0),
  };
}

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const secs = (ms) => (ms / 1000).toFixed(1);

/** The tile files of a layers folder: {id: absolute path}. */
export function tileFiles(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json') && !NOT_TILES.has(f)) out[f.slice(0, -5)] = path.join(dir, f);
  return out;
}

/** The digest of a layers folder: md5 over every tile file (name and bytes, sorted) and index.json without `at`. */
export function folderDigest(dir) {
  const h = crypto.createHash('md5');
  const files = tileFiles(dir);
  for (const id of Object.keys(files).sort()) h.update(`${id}\n`).update(fs.readFileSync(files[id])).update('\n');
  const idx = readJ(path.join(dir, 'index.json'), null);
  if (idx) { delete idx.at; h.update(JSON.stringify(idx)); }
  return h.digest('hex').slice(0, 16);
}

/** Runs the placement pass engine with `args`; each stdout line goes to `onLine`. {code, out, err}. */
function engine(bin, root, args, onLine = () => {}) {
  return new Promise((resolve) => {
    const c = spawn(bin, ['--headless', '--path', path.join(root, 'game'), '-s', 'res://world/kits/tools/placement_pass.gd', '--', ...args], { cwd: root });
    let buf = '';
    let out = '';
    let err = '';
    c.stdout.on('data', (d) => {
      buf += d;
      out += d;
      let k;
      while ((k = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, k)); buf = buf.slice(k + 1); }
    });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => { if (buf) onLine(buf); resolve({ code, out, err }); });
  });
}

const failed = (r) => r.code !== 0 || /SCRIPT ERROR|^ERROR/m.test(r.err);
const errLines = (r) => r.err.split('\n').filter((l) => /ERROR|layers:/.test(l)).slice(0, 10).join('\n');

/** `shimmer.mjs layers` with its parsed flags. Exit code: 0 ok, 1 a failed engine, a refusal or fights left. */
export async function layersPass(flags, root = DEFAULT_ROOT) {
  const folder = LAYER_SETS[flags.set || 'full'];
  const out = path.join(root, 'game', 'data', 'layers', folder);
  const tindex = readJ(path.join(root, 'game', 'world', folder, 'index.json'), null);
  if (!tindex || !Array.isArray(tindex.tiles)) { console.error(`layers: no tile index at game/world/${folder}/index.json (bake first)`); return 1; }
  const jobs = Number(flags.jobs || 4);
  const res = `res://world/${folder}/`;
  const bin = execFileSync(process.execPath, [path.join(root, 'harness', 'bin', 'godot.mjs'), 'path'], { encoding: 'utf8' }).trim();
  const t0 = Date.now();
  const pr = await engine(bin, root, [res, '--plan']);
  const plan = failed(pr) ? null : planOf(pr.out);
  if (!plan) { console.error(`layers: the plan step failed (exit ${pr.code})\n${errLines(pr)}`); return 1; }
  if (plan.bakeHash !== tindex.bakeHash) { console.error(`layers: the engine read bake ${plan.bakeHash}, the index is ${tindex.bakeHash}`); return 1; }
  const tPlan = Date.now() - t0;
  console.log(`layers plan in ${secs(tPlan)} s: global ${plan.global.slice(0, 8)} (${plan.codeFiles ?? '?'} code files), library ${plan.lib}, kits ${Object.entries(plan.kits).map(([k, v]) => `${k} ${v.slice(0, 6)}`).join(', ')}`);
  const hashOf = Object.fromEntries(tindex.tiles.map((t) => [t.id, t.hash]));
  const manifest = flags.full ? null : readJ(path.join(out, MANIFEST), null);
  const entries = { ...(manifest?.tiles ?? {}) };
  const have = new Set(Object.keys(tileFiles(out)));
  if (flags.adopt) {
    const a = adoptable(readJ(path.join(out, 'index.json'), null), plan);
    if (!a.ok) { console.error(`layers --adopt refused: ${a.reason} (run the pass: node harness/bin/shimmer.mjs layers --full)`); return 1; }
    const todo = [...have].filter((id) => hashOf[id] && !entries[id]);
    const ta = Date.now();
    const runs = await Promise.all(shards(todo, jobs).map((ids) => engine(bin, root, [res, '0', '1', ids.join(','), '--kits-only'], (l) => {
      const k = kitsLine(l);
      if (k) entries[k.id] = entryOf(plan, hashOf[k.id], k.kits);
    })));
    const bad = runs.filter(failed);
    for (const b of bad) console.error(errLines(b));
    if (bad.length) return 1;
    console.log(`layers adopt (${a.reason}): ${todo.filter((id) => entries[id]).length} tiles keyed from a kits-only run in ${secs(Date.now() - ta)} s`);
  }
  const force = typeof flags.tiles === 'string' ? flags.tiles.split(',').filter(Boolean) : [];
  const r = staleTiles({ plan, tiles: tindex.tiles, manifest: { tiles: entries }, have, force, full: !!flags.full });
  console.log(`layers ${folder}: ${planLine(r, tindex.tiles.length)}`);
  if (flags.dry) {
    for (const s of r.stale.slice(0, 60)) console.log(`  ${s.id}: ${s.why}${s.kits ? ` (${s.kits.join(', ')})` : ''}`);
    if (r.stale.length > 60) console.log(`  ... and ${r.stale.length - 60} more`);
    return 0;
  }
  if (flags.full) fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  // a stale tile loses its entry first: an engine that fails on it leaves it stale for the next run
  for (const s of r.stale) delete entries[s.id];
  const tr = Date.now();
  const ran = new Set();
  const runs = await Promise.all(shards(r.stale.map((s) => s.id), jobs).map((ids) => engine(bin, root, [res, '0', '1', ids.join(',')], (line) => {
    const l = layerLine(line);
    if (l) console.log(`  ${l.id}: ${l.instances} placements, ${l.fights} fights, ${l.left} left, ${l.moves} stepped, ${l.drops} left out (${(l.ms / 1000).toFixed(1)} s)`);
    const k = kitsLine(line);
    if (k) { entries[k.id] = entryOf(plan, hashOf[k.id], k.kits); ran.add(k.id); }
  })));
  const bad = runs.filter(failed);
  for (const b of bad) console.error(errLines(b));
  const missed = r.stale.filter((s) => !ran.has(s.id)).map((s) => s.id);
  const tRun = Date.now() - tr;
  for (const id of r.gone) { fs.rmSync(path.join(out, `${id}.json`), { force: true }); delete entries[id]; }
  let restamped = 0;
  const files = tileFiles(out);
  for (const id of r.keep) {
    const text = fs.readFileSync(files[id], 'utf8');
    const next = restamp(text, plan);
    if (next !== text) { fs.writeFileSync(files[id], next); restamped++; }
  }
  const docs = {};
  for (const [id, f] of Object.entries(files)) docs[id] = readJ(f, {});
  // index.json and inputs.json are rewritten only when more than the index's `at` changed (a no-change run leaves the
  // folder as it was, so git shows nothing)
  const was = readJ(path.join(out, 'index.json'), null);
  let idx = layersIndex(docs);
  if (was && JSON.stringify({ ...was, at: idx.at }) === JSON.stringify(idx)) idx = was;
  else writeJ(path.join(out, 'index.json'), idx);
  for (const id of Object.keys(entries)) if (!hashOf[id]) delete entries[id];
  const man = manifestOf(plan, entries);
  if (JSON.stringify(man) !== JSON.stringify(manifest)) writeJ(path.join(out, MANIFEST), man);
  console.log(`layers ${folder}: ran ${ran.size} of ${tindex.tiles.length} tiles in ${secs(tRun)} s, kept ${r.keep.length} (${restamped} restamped), removed ${r.gone.length}; whole pass ${secs(Date.now() - t0)} s (plan ${secs(tPlan)} s)`);
  console.log(`layers ${folder}: ${idx.tiles} tiles, ${idx.instances} placements, ${idx.fights} fights, ${idx.left} left, ${idx.moves} stepped, ${idx.drops} left out (bake ${idx.bakeHash}, library ${idx.lib})`);
  console.log(`layers digest ${folderDigest(out)}`);
  // P2-512: the layers folders are gitignored; their pin (game/data/layers/<folder>.pin) and the shared store carry them
  const gset = SETS.find((s) => path.join(root, s.dir) === out);
  if (gset) { const p = pinSet(root, gset); if (p.status === 'pinned') console.log(`layers pin ${gset.pin}: ${p.digest.slice(0, 12)}${p.changed ? ' (written: commit it)' : ' (unchanged)'}`); }
  if (missed.length) console.error(`layers: no result for ${missed.length} tiles (${missed.slice(0, 10).join(', ')}): they stay stale`);
  if (idx.leftTiles.length) console.log(`  tiles with fights left: ${idx.leftTiles.join(', ')}`);
  return bad.length || missed.length ? 1 : idx.left ? 1 : 0;
}
