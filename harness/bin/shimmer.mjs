#!/usr/bin/env node
// P2-076 shimmer check: no z-fighting or flicker anywhere (WORLD_LOGIC.md "Coplanar layers").
// usage: node harness/bin/shimmer.mjs <command> [flags]   (--help prints this; a wrong command or flag exits 2)
//   jobs [--check]                 write harness/data/shimmer_jobs.json from the board's views and the coverage views
//                                  (harness/data/shimmer_views.json); --check only says whether it is up to date
//   tiles [--tiles x_z,x_z] [--all-materials]   the coplanar overlap audit of the baked tiles (game/world/tiles):
//                                  two drawn faces within 1 mm and 1 degree that overlap; the kit envelope meshes the
//                                  city draws from infra.json instead are left out unless --all-materials
//   scan [--views a,b] [--build]   the flicker scan and the placed-kit audit in the game (verify --only shimmer_scan,
//                                  off screen, heavy lock), then report
//   report [<verify report.json>]  the scan's numbers per view, the fighting surfaces and the crops
//                                  (default harness/reports/shimmer/scan.json, else harness/reports/latest.json)
//   layers [--set full|test|grey] [--tiles a,b] [--jobs N]   the placement pass after a bake: the layer resolver
//                                  (game/world/kits/placement_layers.gd) over every tile, N engines at once (default 4);
//                                  writes game/data/layers/<tile folder>/<id>.json and index.json
// Writes harness/reports/shimmer/report.json (scan) and tiles.json (tiles). Exit 1 when anything flips or overlaps.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jobOf } from '../../tools/benchmark/board.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(HERE, '..', '..');
const F = {
  board: path.join(ROOT, 'harness', 'data', 'benchmark.json'),
  coverage: path.join(ROOT, 'harness', 'data', 'shimmer_views.json'),
  realityJobs: path.join(ROOT, 'harness', 'data', 'reality_jobs.json'),
  jobs: path.join(ROOT, 'harness', 'data', 'shimmer_jobs.json'),
  out: path.join(ROOT, 'harness', 'reports', 'shimmer'),
  tiles: path.join(ROOT, 'game', 'world', 'tiles'),
};
/** The kit envelope meshes (game/world/systems/ground_roads.gd KIT_ENVELOPES): colliders only when the tile folder has
 *  infra.json, so they are not drawn and cannot fight. */
export const KIT_ENVELOPES = ['barrier', 'fascia', 'retaining', 'abutment', 'pier', 'underside', 'railbed', 'fob', 'platform', 'wall', 'ceiling'];
export const COMMANDS = {
  jobs: { flags: ['check'], words: 0 },
  tiles: { flags: ['tiles', 'all-materials'], words: 0 },
  scan: { flags: ['views', 'build'], words: 0 },
  report: { flags: [], words: 1 },
  layers: { flags: ['set', 'tiles', 'jobs'], words: 0 },
};
/** Flags that take a value. */
const VALUED = ['tiles', 'views', 'set', 'jobs'];
/** The tile folders of the layers pass (game/world/streaming/tile_index.gd FOLDERS) and their layers folders. */
export const LAYER_SETS = { full: 'tiles', test: 'test_tiles', grey: 'tiles_frame' };
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const rel = (f) => path.relative(ROOT, f);

export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split("\n").slice(1, 16).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

/** {cmd, flags, words} or {exit, text} for a command line: --help 0, a wrong command or flag 2 (with the usage). */
export function parse(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) return { exit: 0, text: usage() };
  const [cmd, ...rest] = argv;
  const spec = COMMANDS[cmd];
  if (!spec) return { exit: 2, text: `shimmer: unknown command ${cmd}\n${usage()}` };
  const flags = {};
  const words = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (!spec.flags.includes(k)) return { exit: 2, text: `shimmer ${cmd}: unknown flag ${a}\n${usage()}` };
      const v = rest[i + 1];
      if (v !== undefined && !v.startsWith('--') && VALUED.includes(k)) { flags[k] = v; i++; } else flags[k] = true;
      if (VALUED.includes(k) && flags[k] === true) return { exit: 2, text: `shimmer ${cmd}: ${a} needs a value\n${usage()}` };
    } else words.push(a);
  }
  if (words.length > spec.words) return { exit: 2, text: `shimmer ${cmd}: too many words (${words.join(' ')})\n${usage()}` };
  if (cmd === 'layers') {
    if (flags.set !== undefined && !LAYER_SETS[flags.set]) return { exit: 2, text: `shimmer layers: no tile set ${flags.set} (${Object.keys(LAYER_SETS).join(', ')})\n${usage()}` };
    if (flags.jobs !== undefined && !(Number.isInteger(Number(flags.jobs)) && Number(flags.jobs) >= 1 && Number(flags.jobs) <= 8)) return { exit: 2, text: `shimmer layers: --jobs takes 1 to 8\n${usage()}` };
  }
  return { cmd, flags, words };
}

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

/** The scan's jobs: every board view whose pose has no moving actor (not lead, not ride) and every coverage view, as
 *  camera jobs (tools/benchmark/board.mjs jobOf). Refuses a coverage id that repeats a board id. */
export function buildJobs(board, coverage, realityJobs = null) {
  const ids = new Set();
  const jobs = [];
  for (const v of [...(board.views || []), ...(coverage.views || [])]) {
    if (ids.has(v.id)) throw new Error(`shimmer view ${v.id} is listed twice`);
    ids.add(v.id);
    const p = v.pose || {};
    if (p.lead || p.ride) continue;
    const j = jobOf(v, realityJobs);
    if (!Array.isArray(j.target)) continue;
    jobs.push({ key: v.id, hour: j.hour, pos: j.pos, target: j.target, fov: j.fov, ground: j.ground, eyeH: j.eyeH, player: j.player, settle: j.settle, coverage: (coverage.views || []).includes(v) });
  }
  return jobs.sort((a, b) => a.hour - b.hour);
}

function jobsFile() {
  const board = readJ(F.board, null);
  const cov = readJ(F.coverage, null);
  if (!board || !cov) throw new Error(`cannot read ${rel(F.board)} or ${rel(F.coverage)}`);
  const jobs = buildJobs(board, cov, readJ(F.realityJobs, null));
  return { _doc: 'P2-076 shimmer scan jobs (written by node harness/bin/shimmer.mjs jobs from harness/data/benchmark.json and harness/data/shimmer_views.json; do not edit). Read by harness/verify/scripts/shimmer_scan.js.', owner: cov.owner, jobs };
}

/** The report of a scan's verify result: {ok, totals, fixture, views: [...flipping], coplanar: [...], kits: [...]}. */
export function summarize(sc) {
  const v = sc?.value || sc?.summary || sc;
  if (!v || !v.views) return null;
  const flipping = Object.entries(v.views).filter(([, x]) => x.pixels).map(([key, x]) => ({ key, ...x }));
  const coplanar = Object.entries(v.tris || {}).filter(([, x]) => x.groups.length).map(([key, x]) => ({ key, ...x }));
  const fixtureOk = !!(v.fixture && v.fixture.fightPixels > 0 && !v.fixture.gapPixels);
  return { ok: fixtureOk && !flipping.length && !coplanar.length && !(v.kits?.groups || []).length, fixture: v.fixture, fixtureOk, totals: v.totals, flipping, coplanar, kits: v.kits?.groups || [] };
}

function scenarioOf(report) {
  const sc = report?.scenarios?.shimmer_scan;
  return sc ? (sc.summary && sc.summary.views ? sc.summary : sc.value || sc.result || sc) : null;
}

function printReport(s) {
  const t = s.totals || {};
  console.log(`shimmer scan: ${t.views} views, ${t.flipPixels} flipping px in ${t.flipViews} views, ${t.coplanarGroups} coplanar groups near the views, ${t.kitGroups} in kit pieces`);
  console.log(`fixture: ${s.fixtureOk ? 'caught' : 'NOT CAUGHT'} (${JSON.stringify(s.fixture)})`);
  for (const f of s.flipping) {
    console.log(`  FLIP ${f.key}: ${f.pixels} px, ${f.blocks} blocks`);
    for (const p of f.pairs.slice(0, 3)) console.log(`      ${p.pixels} px  ${p.a.mesh} [${p.a.material}] ${p.a.node}\n          vs ${p.b.mesh} [${p.b.material}] ${p.b.node}`);
    for (const r of f.regions.slice(0, 2)) if (r.crop) console.log(`      crop ${rel(r.crop)}`);
  }
  for (const c of s.coplanar) for (const g of c.groups.slice(0, 4)) console.log(`  COPLANAR ${c.key}: ${g.pairs} pairs ${g.area} m2 at ${JSON.stringify(g.at)}\n      ${g.a}\n      ${g.b}`);
  for (const g of s.kits.slice(0, 20)) console.log(`  KIT ${g.view}: ${g.pairs} pairs ${g.area} m2  ${g.a} / ${g.b}`);
}

export async function main(argv) {
  const p = parse(argv);
  if (p.exit !== undefined) {
    (p.exit ? console.error : console.log)(p.text);
    return p.exit;
  }
  if (p.cmd === 'jobs') {
    const next = jobsFile();
    const cur = readJ(F.jobs, null);
    const same = cur && JSON.stringify(cur.jobs) === JSON.stringify(next.jobs);
    if (p.flags.check) {
      console.log(same ? `${rel(F.jobs)} is up to date (${next.jobs.length} jobs)` : `${rel(F.jobs)} is out of date: node harness/bin/shimmer.mjs jobs`);
      return same ? 0 : 1;
    }
    writeJ(F.jobs, next);
    console.log(`${rel(F.jobs)}: ${next.jobs.length} jobs (${next.jobs.filter((j) => j.coverage).length} coverage views)`);
    return 0;
  }
  if (p.cmd === 'tiles') {
    const { auditTiles } = await import('../../tools/shimmer/scan.mjs');
    const names = typeof p.flags.tiles === 'string' ? p.flags.tiles.split(',') : null;
    const skip = p.flags['all-materials'] || !fs.existsSync(path.join(F.tiles, 'infra.json')) ? [] : KIT_ENVELOPES;
    const r = auditTiles(F.tiles, { names, skip });
    writeJ(path.join(F.out, 'tiles.json'), { at: new Date().toISOString(), skip, ...r });
    console.log(`tiles: ${r.files} tiles, ${r.triangles} drawn triangles, ${r.pairs} coplanar pairs in ${r.tiles.length} tiles${skip.length ? ` (kit envelopes left out: ${skip.join(', ')})` : ''}`);
    for (const t of r.tiles.slice(0, 40)) for (const g of t.groups.slice(0, 3)) console.log(`  ${t.tile}: ${g.pairs} pairs ${g.area} m2 at ${JSON.stringify(g.at)}  ${g.a} / ${g.b}`);
    console.log(r.pairs ? 'COPLANAR TILES: FAIL' : 'COPLANAR TILES: OK');
    return r.pairs ? 1 : 0;
  }
  if (p.cmd === 'scan') {
    const data = jobsFile();
    if (typeof p.flags.views === 'string') {
      const want = p.flags.views.split(',');
      const miss = want.filter((k) => !data.jobs.some((j) => j.key === k));
      if (miss.length) { console.error(`shimmer scan: no such view ${miss.join(', ')}`); return 2; }
    }
    writeJ(F.jobs, { ...data, ...(typeof p.flags.views === 'string' ? { only: p.flags.views.split(',') } : {}) });
    fs.rmSync(path.join(F.out, 'latest'), { recursive: true, force: true });
    const report = path.join(F.out, 'scan.json');
    const args = [path.join(ROOT, 'harness', 'bin', 'verify.mjs'), '--only', 'shimmer_scan', '--no-checks', '--jobs', '1', '--report', report];
    if (!p.flags.build) args.push('--no-build');
    const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
    // the committed jobs file never keeps a view filter
    writeJ(F.jobs, data);
    if (!fs.existsSync(report)) return r.status || 1;
    return main(['report', report]);
  }
  if (p.cmd === 'layers') {
    const folder = LAYER_SETS[p.flags.set || 'full'];
    const out = path.join(ROOT, 'game', 'data', 'layers', folder);
    const only = typeof p.flags.tiles === 'string' ? p.flags.tiles : '';
    const jobs = Number(p.flags.jobs || 4);
    if (!only) fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const { execFileSync, spawn } = await import('node:child_process');
    const bin = execFileSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'godot.mjs'), 'path'], { encoding: 'utf8' }).trim();
    const t0 = Date.now();
    const runs = Array.from({ length: jobs }, (_, i) => new Promise((resolve) => {
      const c = spawn(bin, ['--headless', '--path', path.join(ROOT, 'game'), '-s', 'res://world/kits/tools/placement_pass.gd', '--', `res://world/${folder}/`, String(i), String(jobs), ...(only ? [only] : [])], { cwd: ROOT });
      let buf = '';
      let err = '';
      c.stdout.on('data', (d) => {
        buf += d;
        let k;
        while ((k = buf.indexOf('\n')) >= 0) {
          const l = layerLine(buf.slice(0, k));
          buf = buf.slice(k + 1);
          if (l) console.log(`  ${l.id}: ${l.instances} placements, ${l.fights} fights, ${l.left} left, ${l.moves} stepped, ${l.drops} left out (${(l.ms / 1000).toFixed(1)} s)`);
        }
      });
      c.stderr.on('data', (d) => { err += d; });
      c.on('close', (code) => resolve({ code, err }));
    }));
    const done = await Promise.all(runs);
    const bad = done.filter((d) => d.code !== 0 || /SCRIPT ERROR|^ERROR/m.test(d.err));
    for (const b of bad) console.error(b.err.split('\n').filter((l) => /ERROR|layers:/.test(l)).slice(0, 10).join('\n'));
    const files = {};
    for (const f of fs.readdirSync(out)) if (f.endsWith('.json') && f !== 'index.json') files[f.slice(0, -5)] = readJ(path.join(out, f), {});
    const idx = layersIndex(files);
    writeJ(path.join(out, 'index.json'), idx);
    console.log(`layers ${folder}: ${idx.tiles} tiles, ${idx.instances} placements, ${idx.fights} fights, ${idx.left} left, ${idx.moves} stepped, ${idx.drops} left out (bake ${idx.bakeHash}, library ${idx.lib}) in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    if (idx.leftTiles.length) console.log(`  tiles with fights left: ${idx.leftTiles.join(', ')}`);
    return bad.length ? 1 : idx.left ? 1 : 0;
  }
  if (p.cmd === 'report') {
    const file = p.words[0] ? path.resolve(p.words[0]) : fs.existsSync(path.join(F.out, 'scan.json')) ? path.join(F.out, 'scan.json') : path.join(ROOT, 'harness', 'reports', 'latest.json');
    const s = summarize(scenarioOf(readJ(file, null)));
    if (!s) { console.error(`${file} holds no shimmer_scan run (node harness/bin/shimmer.mjs scan)`); return 2; }
    writeJ(path.join(F.out, 'report.json'), { at: new Date().toISOString(), from: rel(file), ...s });
    printReport(s);
    console.log(s.ok ? 'SHIMMER: OK' : 'SHIMMER: FAIL');
    return s.ok ? 0 : 1;
  }
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`shimmer: ${e.message}`); process.exit(1); });
}
