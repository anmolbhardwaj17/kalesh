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
//   layers [--set full|test|grey] [--tiles a,b] [--jobs N] [--full|--dry|--adopt]   the placement pass after a bake:
//                                  the layer resolver (game/world/kits/placement_layers.gd), N engines (default 4), on
//                                  the tiles whose inputs changed (P2-511: tile bytes, pass code, the kits they place;
//                                  inputs.json); --tiles forces those, --full runs all, --dry only lists, --adopt keys
//                                  a folder made before inputs.json; writes game/data/layers/<tile folder>/<id>.json
// Writes harness/reports/shimmer/report.json (scan) and tiles.json (tiles). Exit 1 when anything flips or overlaps.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jobOf } from '../../tools/benchmark/board.mjs';
import { layersPass, LAYER_SETS } from '../../tools/shimmer/layers_pass.mjs';
export { layerLine, layersIndex, LAYER_SETS } from '../../tools/shimmer/layers_pass.mjs';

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
  layers: { flags: ['set', 'tiles', 'jobs', 'full', 'dry', 'adopt'], words: 0 },
};
/** Flags that take a value. */
const VALUED = ['tiles', 'views', 'set', 'jobs'];
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const rel = (f) => path.relative(ROOT, f);

export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split("\n").slice(1, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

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
    if ([flags.full, flags.dry, flags.adopt].filter(Boolean).length > 1) return { exit: 2, text: `shimmer layers: --full, --dry and --adopt do not go together\n${usage()}` };
    if (flags.full && flags.tiles) return { exit: 2, text: `shimmer layers: --full runs every tile, --tiles only some: pick one\n${usage()}` };
  }
  return { cmd, flags, words };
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
  if (p.cmd === 'layers') return layersPass(p.flags);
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
