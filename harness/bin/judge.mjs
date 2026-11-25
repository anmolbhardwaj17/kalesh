#!/usr/bin/env node
// Look judge (P2-136, system audit S8 and S24): builds the blind review packet of a zone for the look-judge agent
// (.claude/agents/look-judge.md), reveals its second half after the blind comparison, and records the judge's answers as
// the zone's report harness/data/judge/<zone>/<date>.json, the only way a zone becomes final (zones.mjs final).
// usage: node harness/bin/judge.mjs <command>   (--help prints this; a wrong command, flag or zone exits 2)
//   <zone> [--shoot [--parts walk,board,edges]] [--scope zone|golden] [--task <id>] [--seed N] [--walk-views N] [--walk-run <name>] [--board-run <name>]
//                      build the packet in harness/reports/judge/<zone>/<date>_<n>/ from walk shots, the zone's board
//                      views (and a golden zone's 30 fixed views), the target board, dated photos, catalog objects,
//                      boundary views with every neighbour, the drive across every transition belt it touches and the
//                      last accepted state; --shoot shoots them first with life on (traffic and people; walk, board
//                      views, boundaries, drives; off screen under the heavy lock); without it the newest runs are used
//                      and whatever is not shot is listed as missing. --scope golden keeps the walk inside the zone's
//                      golden corridor (blueprint golden.corridor) for the golden sign-off; zone (default) is the
//                      zone-final scope
//   reveal <packet>    after the judge wrote compare.json (the blind pairs): opens the second half of the packet
//   record <packet> [--check]   checks compare.json and judgement.json and writes the report (--check: check only)
//   exam [...]         the judge's entrance exam (P2-139): the calibration packet, --check, --grade, --status (exam --help)
// Never in a packet: a builder's shots (harness/reports/shots, look), summaries, notes, journal, state, scores, critic
// records, build or task names (SOURCES below; tested in judge.test.mjs). Formats: BENCHMARK.md "Look judge".
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, H, R, parseArgs, checkCliArgs } from './lib.mjs';
import { closeMatches } from './cliguard.mjs';
import { blendRefusal, readBlocks, JUDGE_AGENT_REL } from './zones.mjs';
import { renderDigest } from './brief_lib.mjs';
import { boardRules } from './rules_lib.mjs';
import { zoneRect } from '../../tools/walk/walk.mjs';
import { HOURS, LINES, SEVERITIES } from '../../tools/benchmark/board.mjs';
import { LEDGER_CLASSES } from '../../tools/benchmark/ledger.mjs';
import { framesByShot, resolveGameRef } from '../../tools/benchmark/refs.mjs';
import { entriesOfZone, targetOf, LIGHTS } from '../../tools/benchmark/target.mjs';
import { loadBoard as loadTargetBoard, fileOn, shaOn, BOARD_REL } from './targetboard.mjs';
import * as P from '../../tools/judge/packet.mjs';
import { importJudge } from './reality.mjs';

export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(4, 19).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
/** What --shoot shoots (all by default; --parts walk,board,edges picks). */
export const PARTS = ['walk', 'board', 'edges'];
export const FLAGS = { zone: ['shoot', 'parts', 'scope', 'seed', 'walk-views', 'walk-run', 'board-run', 'task'], reveal: [], record: ['check'] };

/** Where every file copied or read into a packet may come from (repo paths), and what may never feed one. */
export const SOURCES = {
  allow: [
    /^harness\/reports\/walk\/[^/]+\/shots\/[\w.-]+\.png$/, /^harness\/reports\/walk\/[^/]+\/walk\.json$/,
    /^harness\/reports\/benchmark\/[^/]+\/shots\/[\w.-]+\.png$/, /^harness\/reports\/benchmark\/[^/]+\/auto\.json$/,
    /^harness\/reports\/judge\/[^/]+\/edges\/(plan\.json|shots\/[\w.-]+\.png)$/,
    /^harness\/design\/areas\/[\w-]+_(board|layout_top)\.jpg$/, /^harness\/design\/areas\/current_photos\.json$/,
    /^harness\/design\/reference\/.+\.(jpe?g|png|webp|avif)$/i,
    /^harness\/design\/target\/[\w-]+\/[\w.-]+\.(jpe?g|png|webp)$/,
    /^harness\/design\/(WORLD_LOGIC|BENCHMARK)\.md$/, /^harness\/design\/map\/STAGE2_DISTRICTS\.md$/, /^harness\/design\/map\/block_sheet\.json$/, /^harness\/data\/map\/blocks\.json$/,
    /^harness\/data\/(zones|rules|brief_digest|reality_catalog|reality_refs|benchmark|target_board)\.json$/, /^harness\/data\/blueprints\/[\w-]+\.json$/, /^harness\/data\/areas\/areas\.geojson$/,
    /^harness\/data\/judge\/[\w-]+\/[\w.-]+\.json$/, /^game\/world\/tiles\/[\w./-]+$/, /^harness\/look_proof\/(approved|style_stylised_b_[a-z]+)\/[\w.-]+\.png$/, /^harness\/reports\/areaphotos\/[\w-]+\/w1280\/[0-9a-f]{16}\.jpg$/, /^\.claude\/agents\/look-judge\.md$/,
  ],
  deny: [/^harness\/state\//, /^harness\/reports\/(shots|look|verify|gate|sweep|frames|play)\//, /(^|\/)scores\.json$/, /critic_\d+/, /reality_scores\.json$/, /backlog/, /journal/, /^progress\//, /summary/i, /^harness\/reports\/latest\.json$/],
};
/** Problems of a packet's source list: every source allowed, none denied. */
export function checkSources(list) {
  return (list || []).filter((s) => SOURCES.deny.some((re) => re.test(s)) || !SOURCES.allow.some((re) => re.test(s))).map((s) => `${s} may not feed a judge packet`);
}

const JUDGE_DIR = () => H('reports', 'judge');
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const sha256 = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };
const pad = (n) => String(n).padStart(2, '0');
const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };

/** The command line: {exit, text} to stop, or {exit: null, cmd, o}. zones: the zone list of zones.json. */
export function checkArgs(argv, zones) {
  if (argv[0] === 'exam') return { exit: null, cmd: 'exam', o: { argv: argv.slice(1) } };
  const a = parseArgs(argv, { booleans: ['shoot', 'check', 'help'] });
  if (a.help || a.h) return { exit: 0, text: usage() };
  const first = a._.shift();
  if (!first) return { exit: 2, text: `judge: name a zone or a command\n\n${usage()}` };
  const cmd = first === 'reveal' || first === 'record' ? first : 'zone';
  const target = cmd === 'zone' ? first : a._.shift();
  const c = checkCliArgs(a, FLAGS[cmd], usage());
  if (c.exit !== null) return c;
  if (cmd !== 'zone') {
    if (!target) return { exit: 2, text: `judge: ${cmd} takes the packet folder\n\n${usage()}` };
    return { exit: null, cmd, o: { packet: path.resolve(ROOT, target), check: !!a.check } };
  }
  const z = (zones || []).find((x) => x.id === target);
  if (!z) {
    const near = closeMatches(target, (zones || []).map((x) => x.id), 3);
    return { exit: 2, text: `judge: no zone ${target} in harness/data/zones.json${near.length ? ` (close: ${near.join(', ')})` : ''}\n\n${usage()}` };
  }
  const parts = a.parts === undefined ? PARTS : String(a.parts).split(',').filter(Boolean);
  if (a.parts !== undefined && (!a.shoot || !parts.length || parts.some((p) => !PARTS.includes(p)))) return { exit: 2, text: `judge: --parts goes with --shoot and lists ${PARTS.join(', ')}\n\n${usage()}` };
  const o = { zone: z, shoot: !!a.shoot, parts, scope: 'zone', seed: null, walkViews: P.WALK_VIEWS, walkRun: null, boardRun: null, task: null };
  if (a.scope !== undefined) {
    if (!P.SCOPES.includes(String(a.scope))) return { exit: 2, text: `judge: --scope is ${P.SCOPES.join(' or ')}\n\n${usage()}` };
    o.scope = String(a.scope);
  }
  if (a.task !== undefined) {
    if (a.task === true || !/^P\d+-\d+$/.test(String(a.task))) return { exit: 2, text: `judge: --task wants the id of the task under review (P2-159)\n\n${usage()}` };
    o.task = String(a.task);
  }
  for (const [k, key, min] of [['seed', 'seed', 1], ['walk-views', 'walkViews', 1]]) {
    if (a[k] === undefined) continue;
    const v = Number(a[k]);
    if (!Number.isInteger(v) || v < min) return { exit: 2, text: `judge: --${k} ${a[k]} is not a whole number of at least ${min}\n\n${usage()}` };
    o[key] = v;
  }
  for (const [k, key] of [['walk-run', 'walkRun'], ['board-run', 'boardRun']]) {
    if (a[k] === undefined) continue;
    if (a[k] === true || !/^[\w.-]+$/.test(String(a[k]))) return { exit: 2, text: `judge: --${k} wants a run name\n\n${usage()}` };
    o[key] = String(a[k]);
  }
  return { exit: null, cmd, o };
}

// ---------- collecting the inputs ----------

/** The walk run of a zone: named, or the newest judge run (judge_<zone>_..., shot by --shoot on a committed state) of
 * the current build, or of a given build with the seed, in the packet's scope (walk.json scope.id, zone when absent;
 * P2-429). A builder's own walk runs are never picked unless named. */
const scopeOfWalk = (w) => w?.scope?.id || 'zone';
function walkRun(zone, { name, build = null, seed = null, scope = 'zone' } = {}) {
  const dir = H('reports', 'walk');
  if (name) { const w = readJ(path.join(dir, name, 'walk.json')); return w && w.zone === zone.id && scopeOfWalk(w) === scope ? { name, w } : null; }
  let best = null;
  if (!fs.existsSync(dir)) return null;
  for (const n of fs.readdirSync(dir)) {
    if (!n.startsWith(`judge_${zone.id}_`)) continue;
    const w = readJ(path.join(dir, n, 'walk.json'));
    if (!w || w.zone !== zone.id || scopeOfWalk(w) !== scope || (seed != null && w.seed !== seed)) continue;
    if (build ? !(w.build && (String(w.build).startsWith(build.slice(0, 7)) || build.startsWith(String(w.build)))) : w.build) continue;
    if (!best || String(w.created) > String(best.w.created)) best = { name: n, w };
  }
  return best;
}

/** The benchmark run with the zone's board shots: named, else the newest judge_<zone>_ run (never a builder's run). */
function boardRun(zone, name) {
  const dir = H('reports', 'benchmark');
  if (name) return fs.existsSync(path.join(dir, name, 'shots')) ? name : null;
  if (!fs.existsSync(dir)) return null;
  const mine = fs.readdirSync(dir).filter((n) => n.startsWith(`judge_${zone.id}_`) && fs.existsSync(path.join(dir, n, 'shots'))).sort();
  return mine.length ? mine.at(-1) : null;
}

/** The last accepted state: the newest report of the zone that says final and names its build, or null. */
function baselineOf(zone) {
  const dir = H('data', 'judge', zone.id);
  if (!fs.existsSync(dir)) return null;
  const finals = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ file: rel(path.join(dir, f)), d: readJ(path.join(dir, f)) }))
    .filter((r) => r.d?.zone === zone.id && r.d?.verdict === 'final' && r.d?.build).sort((a, b) => String(b.d.at).localeCompare(String(a.d.at)));
  return finals.length ? { report: finals[0].file, build: finals[0].d.build, at: finals[0].d.at } : null;
}

function resolveReal(view, refs, photos) {
  return (view.real || []).map((r) => {
    if (r.reality) { const x = (refs[r.reality] || [])[r.pick || 0]; return x ? { file: x.file, date: x.date, title: x.title } : null; }
    if (r.area) { const list = photos[r.area] || []; const ds = list.map((p) => String(p.date || p.year || '')).filter(Boolean).sort(); return { file: `harness/design/areas/${r.area}_board.jpg`, date: ds.length ? `${ds[0].slice(0, 7)} to ${ds.at(-1).slice(0, 7)}` : null, title: `${r.area} area board of dated photos` }; }
    return r.file ? { file: r.file, date: r.date || null, title: r.title || null } : null;
  }).filter(Boolean);
}

/** Geometry of the zone's edges: boundary poses and transition drives on the baked tiles, or a reason they cannot be.
 * P2-429: a boundary line with no standing spot round its middle takes the fallback pose (the nearest walkable cell
 * within 30 m of the line; then the same on the open ground of a site compound the line runs through), and says so in
 * `how`; a neighbour with no baked tile is 'neighbour not baked' (`notBaked`), not a route failure; a drive end inside a
 * walled site snaps to the nearest road of its zone. */
async function planEdges(zone, zones, geo, neighbours, belts) {
  const boundaries = neighbours.map((nb, i) => ({ id: `b${pad(i + 1)}`, neighbour: nb.id, name: nb.name, district: nb.district, tier: nb.tier, site: P.boundarySite(zone, zones.find((z) => z.id === nb.id), geo), poses: {}, how: {}, why: {} }));
  const transitions = belts.map((t) => ({ ...t, frames: [], route: null }));
  if (!geo.baked) return { boundaries, transitions, jobs: [], reason: 'no baked tiles in game/world/tiles' };
  const { loadWorld } = await import('../../tools/walk/io.mjs');
  const { rasterize } = await import('../../tools/walk/walk.mjs');
  const world = (rect) => loadWorld(R('game'), rect, 100);
  const raster = (rect, w = world(rect)) => rasterize({ tiles: w.tiles, landmarks: w.landmarks, rect });
  const jobs = [];
  const unbaked = (z) => { const u = P.unbakedTiles(z, geo.tileIds, geo); return u.length && u.length === (z?.tiles || []).length ? u : null; };
  if (boundaries.length) {
    const zr = zoneRect(zone, geo);
    const rect = { x0: zr.x0 - 150, z0: zr.z0 - 150, x1: zr.x1 + 150, z1: zr.z1 + 150 };
    const w = world(rect);
    const r = raster(rect, w);
    let open = null;
    for (const b of boundaries) {
      const nb = zones.find((z) => z.id === b.neighbour);
      const nu = unbaked(nb);
      if (nu) { b.notBaked = nu; b.why.all = `neighbour not baked: ${nb.id} tiles ${nu.join(', ')}`; continue; }
      if (!b.site) continue;
      const line = P.boundaryLine(zone, nb, geo);
      const sites = P.sitesAt(w.landmarks, ...b.site.point);
      for (const dir of ['out', 'in']) {
        let pose = P.poseAcross(r, b.site, dir);
        if (!pose) {
          pose = P.fallbackAcross(r, b.site, line, dir);
          if (pose) b.how[dir] = `no standing spot round the middle of the line: fallback pose on the nearest walkable cell, ${pose.fallback.dist} m from the line`;
        }
        if (!pose && sites.length) {
          open ||= rasterize({ tiles: w.tiles, landmarks: P.openSites(w.landmarks), rect });
          pose = P.poseAcross(open, b.site, dir);
          if (pose) pose.fallback = { dist: pose.back, open: sites.map((x) => x.id) };
          else pose = P.fallbackAcross(open, b.site, line, dir);
          if (pose) { pose.fallback = { ...pose.fallback, open: sites.map((x) => x.id) }; b.how[dir] = `the line lies inside the compound of ${sites.map((x) => x.name).join(', ')} (no road or footpath within ${P.FALLBACK.reach} m of it): fallback pose on the compound's open ground, ${pose.fallback.dist} m from the line`; }
        }
        if (!pose) { b.why[dir] = `no walkable cell within ${P.FALLBACK.reach} m of the line on the ${dir === 'out' ? `${zone.id}` : `${nb.id}`} side${sites.length ? ` (also on the open ground of ${sites.map((x) => x.name).join(', ')})` : ''}`; continue; }
        b.poses[dir] = pose;
        for (const light of ['day', 'night']) jobs.push(P.poseJob(`${b.id}_${dir}_${light}`, pose, HOURS[light], { fov: P.BOUNDARY.fov, settle: P.BOUNDARY.settle }));
      }
    }
  }
  for (const t of transitions) {
    const other = zones.find((z) => z.id === t.other);
    const nu = unbaked(other);
    if (nu) { t.notBaked = nu; t.why = `neighbour not baked: ${other.id} tiles ${nu.join(', ')}`; continue; }
    const ends = P.driveEnds(zone, other, geo);
    if (!ends) { t.why = 'no tiles to drive between'; continue; }
    const r = raster({ x0: Math.min(ends.a[0], ends.b[0]) - 200, z0: Math.min(ends.a[1], ends.b[1]) - 200, x1: Math.max(ends.a[0], ends.b[0]) + 200, z1: Math.max(ends.a[1], ends.b[1]) + 200 });
    const snap = {};
    const endOf = (p, z, k) => {
      const near = P.nearestRoad(r, ...p);
      if (near) return near;
      const far = P.nearestRoadIn(r, ...p, zoneRect(z, geo));
      if (far) snap[k] = `the ${k === 'a' ? 'start' : 'end'} ${p.join(',')} has no road within ${P.DRIVE.search} m: moved to the nearest road of ${z.id}, ${far.d} m away`;
      return far?.at || null;
    };
    const a = endOf(ends.a, zone, 'a'), b = endOf(ends.b, other, 'b');
    const route = a && b ? P.roadRoute(r, a, b) : null;
    if (!route) { t.why = `no road route from ${(a || ends.a).join(',')} to ${(b || ends.b).join(',')}`; continue; }
    const d = P.driveFrames(r, route);
    Object.assign(t, { frames: d.frames, length: d.length, step: d.step, seconds: d.seconds, kmh: P.DRIVE.kmh, from_at: a, to_at: b, ...(Object.keys(snap).length ? { snapped: Object.values(snap) } : {}) });
    for (const f of d.frames) jobs.push(P.poseJob(`${t.id}_f${pad(f.i)}`, f, HOURS.day, { fov: P.DRIVE.fov, settle: P.DRIVE.settle, pair: false }));
  }
  return { boundaries, transitions, jobs, reason: null };
}

/** Life in view per shot (P2-429): what the shot runs counted just before each shot (benchmark_shots.js with life on:
 * traffic('view') and people('view')), from their verify reports. {board, walk, edges}: {key: {vehicles, rolling,
 * people, walking}}; a run shot without life gives {}. Kept in the sealed key and printed, never in the packet. */
export function lifeOf(boardRun, walk, zoneId) {
  const from = (file) => {
    const rep = readJ(file);
    const sc = Object.entries(rep?.scenarios || {}).find(([k]) => k.endsWith('_life'));
    return sc?.[1]?.summary?.life || {};
  };
  return {
    board: boardRun ? from(H('reports', 'benchmark', boardRun, 'shoot_current.json')) : {},
    walk: walk ? from(H('reports', 'walk', walk.name, 'shoot.json')) : {},
    edges: zoneId ? from(path.join(JUDGE_DIR(), zoneId, 'edges', 'shoot.json')) : {},
  };
}

function run(script, args, env = {}) {
  console.log(`judge: node ${rel(script)} ${args.join(' ')}`);
  const r = spawnSync(process.execPath, [script, ...args], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  return r.status === 0;
}

/** Shoots the boundary views and drive frames (the walk_shots_life scenario on the judge's jobs: traffic and people
 * on, P2-429). Returns ok. */
function shootEdges(zoneId, jobs) {
  const dir = path.join(JUDGE_DIR(), zoneId, 'edges');
  fs.rmSync(path.join(dir, 'shots'), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'shots'), { recursive: true });
  writeJ(H('reports', 'walk', 'jobs.json'), { _doc: 'Judge edge jobs (written by node harness/bin/judge.mjs <zone> --shoot; do not edit). Read by harness/verify/scripts/benchmark_shots.js through the walk_shots scenario.', run: `judge_${zoneId}`, jobs });
  const ok = run(H('bin', 'verify.mjs'), ['--only', 'walk_shots_life', '--no-build', '--no-checks', '--jobs', '1', '--shots', path.join(dir, 'shots'), '--report', path.join(dir, 'shoot.json')]);
  if (ok) writeJ(path.join(dir, 'plan.json'), { jobs });
  return ok;
}

// ---------- the packet ----------

async function toJpeg(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try { const sharp = (await import('sharp')).default; await sharp(src).resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(dst); }
  catch { fs.copyFileSync(src, dst); }
}

/** Builds the packet of a zone. Returns {dir, packet, key, sealed}. */
export async function buildPacket(o, { now = new Date() } = {}) {
  const zone = o.zone;
  const zonesData = readJ(H('data', 'zones.json'), { zones: [] });
  const zones = zonesData.zones || [];
  const sources = new Set(['harness/data/zones.json']);
  const read = (relp, d = null) => { sources.add(relp); return readJ(R(relp), d); };
  const readText = (relp) => { sources.add(relp); try { return fs.readFileSync(R(relp), 'utf8'); } catch { return ''; } };
  const date = now.toISOString().slice(0, 10);
  const zdir = path.join(JUDGE_DIR(), zone.id);
  let n = 1;
  while (fs.existsSync(path.join(zdir, `${date}_${n}`))) n++;
  const pid = `${date}_${n}`;
  const dir = path.join(zdir, pid);
  const sealed = path.join(zdir, '.sealed', pid);
  const seed = o.seed ?? (parseInt(crypto.createHash('sha256').update(`${zone.id}/${pid}`).digest('hex').slice(0, 6), 16) % 9973) + 1;
  const missing = [];
  const miss = (what, why, blocksFinal) => missing.push({ what, why, blocksFinal });

  // tile geometry and areas
  const idx = readJ(R('game', 'world', 'tiles', 'index.json'));
  if (idx) sources.add('game/world/tiles/index.json');
  const geo = { size: idx?.size ?? 250, offset: idx?.offset ?? [0, 0], baked: !!idx, tileIds: (idx?.tiles || []).map((t) => t.id) };
  // the scope (P2-429): zone, or golden (the walk inside the golden corridor of the zone's blueprint study)
  const bpDir = H('data', 'blueprints');
  const blueprints = (fs.existsSync(bpDir) ? fs.readdirSync(bpDir) : []).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => ({ f: `harness/data/blueprints/${f}`, d: readJ(path.join(bpDir, f)) })).filter((b) => b.d);
  const studyFile = blueprints.find((b) => P.goldenOf([b.d], zone.id));
  if (studyFile) sources.add(studyFile.f);
  const golden = !!studyFile;
  const judgeScope = P.judgeScopeOf(o.scope || 'zone', { zone, blueprints: blueprints.map((b) => b.d), offset: geo.offset });
  const softGolden = judgeScope.id === 'golden';
  const rect = zoneRect(zone, geo);
  let areas = [];
  const gj = read('harness/data/areas/areas.geojson', { features: [] });
  if (gj.features?.length) { const { areaLookup } = await import('../../tools/reality/catalog.mjs'); areas = P.zoneAreas(rect, areaLookup(gj.features, geo.offset)); }
  let block = null;
  try { const b = readBlocks(); sources.add(b.file); block = b.blocks.find((x) => x.id === zone.id) || null; } catch { /* zones only */ }

  // the last accepted state
  const baseline = baselineOf(zone);
  if (baseline) sources.add(baseline.report);
  else miss('the last accepted state of the zone', 'no report has made this zone final yet: every view is judged against the target and the photos only', false);

  // shooting first, when asked
  const neighbours = P.neighboursOf(zone, zones);
  const rows = P.parseTransitions(readText('harness/design/map/STAGE2_DISTRICTS.md'));
  const belts = P.beltsOf(zone, zones, rows);
  const edges = await planEdges(zone, zones, geo, neighbours, belts.touched);
  const board = read('harness/data/benchmark.json', { views: [] });
  const areaIds = new Set(areas.map((a) => a.id));
  // the zone's area views, and a golden zone's 30 fixed views whatever the area share (P2-429)
  const boardViews = P.packetBoardViews(board.views, [...areaIds], { zoneId: zone.id, golden });
  const walkName = `judge_${zone.id}_${pid}_s${seed}`;
  const parts = new Set(o.shoot ? o.parts || PARTS : []);
  if (o.shoot) {
    // every game run with life on: traffic and people (P2-429)
    const wscope = ['--scope', judgeScope.id, '--life'];
    if (parts.has('walk') && !run(H('bin', 'walkshots.mjs'), [zone.id, '--seed', String(seed), '--run', walkName, ...wscope])) miss('walk shots', 'the walk shot run failed (see its output)', true);
    if (parts.has('walk') && baseline) run(H('bin', 'walkshots.mjs'), [zone.id, '--seed', String(seed), '--build', baseline.build.slice(0, 12), '--run', `${walkName}_base`, ...wscope]);
    if (parts.has('board') && boardViews.length) {
      const bn = `judge_${zone.id}_${pid}`;
      if (run(H('bin', 'benchmark.mjs'), ['shoot', '--views', boardViews.map((v) => v.id).join(','), '--run', bn, '--life'])) {
        if (baseline) run(H('bin', 'benchmark.mjs'), ['shoot', '--views', boardViews.map((v) => v.id).join(','), '--build', baseline.build.slice(0, 12), '--run', bn, '--life']);
        run(H('bin', 'benchmark.mjs'), ['auto', '--run', bn]);
      }
    }
    if (parts.has('edges') && edges.jobs.length && !shootEdges(zone.id, edges.jobs)) miss('boundary and drive shots', 'the edge shot run failed (see its output)', true);
  }

  // walk shots
  const copies = [];
  const viewsB = [], keyViews = [], pairs = [], keyPairs = [];
  const wr = walkRun(zone, { name: o.walkRun || (parts.has('walk') ? walkName : null), scope: judgeScope.id });
  let candWalk = [];
  let walkIn = null;
  if (!wr) miss('walk shots of the zone', `no judge walk run of ${zone.id} in scope ${judgeScope.id} on the current build: node harness/bin/judge.mjs ${zone.id} --shoot${judgeScope.id === 'zone' ? '' : ` --scope ${judgeScope.id}`} (or --walk-run <name>)`, true);
  else {
    sources.add(`harness/reports/walk/${wr.name}/walk.json`);
    candWalk = P.pickWalk(wr.w.shots, o.walkViews);
    const stops = wr.w.stops || [];
    walkIn = { stops: stops.length, inside: judgeScope.rects ? stops.filter((st) => P.inRects(judgeScope.rects, st.x, st.z)).length : stops.length };
  }
  const bw = wr && baseline ? walkRun(zone, { build: baseline.build, seed: wr.w.seed, scope: judgeScope.id }) : null;
  if (bw) sources.add(`harness/reports/walk/${bw.name}/walk.json`);
  const bwKeys = new Set((bw?.w.shots || []).filter((s) => s.shot).map((s) => s.key));
  let vi = 0;
  for (const s of candWalk) {
    const id = `v${pad(++vi)}`;
    const flags = (s.checks || []).filter((c) => !c.ok).map((c) => ({ check: c.check, note: c.note }));
    viewsB.push({ id, kind: 'walk', image: `views/${id}.jpg`, light: s.light, d: s.d, on: s.on, flags });
    keyViews.push({ id, kind: 'walk', source: `walk ${wr.name} ${s.key}`, light: s.light, d: s.d, flags: flags.map((f) => f.check) });
    copies.push({ from: s.shot, to: `views/${id}.jpg`, phase: 'b' });
    if (bwKeys.has(s.key)) keyPairs.push({ view: id, from: s.shot, base: bw.w.shots.find((x) => x.key === s.key).shot, light: s.light, d: s.d });
  }

  // board views
  const refs = read('harness/data/reality_refs.json', { refs: {} }).refs || {};
  const photos = read('harness/design/areas/current_photos.json', {});
  const gamesDir = H('design', 'reference', 'games');
  const frames = framesByShot(fs.existsSync(gamesDir) ? fs.readdirSync(gamesDir) : []);
  const refCopy = (file, phase = 'a') => {
    // a frame of the target board may live only in the main checkout (game frames are local and gitignored)
    if (!file || !fileOn(ROOT, file)) return null;
    const to = `refs/${file.replace(/^harness\/design\//, '').replace(/[/]/g, '__').replace(/\.(png|webp|jpeg)$/i, '.jpg')}`;
    if (!copies.some((c) => c.to === to)) copies.push({ from: file, to, phase });
    return to;
  };
  const br = boardViews.length ? boardRun(zone, o.boardRun || (parts.has('board') ? `judge_${zone.id}_${pid}` : null)) : null;
  const auto = br ? read(`harness/reports/benchmark/${br}/auto.json`, {}) || {} : {};
  if (boardViews.length && !br) miss(`the ${boardViews.length} board views of the zone`, `no judge board run holds them: node harness/bin/judge.mjs ${zone.id} --shoot (or --board-run <name>)`, true);
  const waiting = new Set();
  const goldenIds = new Set(golden ? P.goldenViews(board.views, zone.id).map((v) => v.id) : []);
  for (const v of boardViews) {
    const shot = br ? `harness/reports/benchmark/${br}/shots/${v.id}.png` : null;
    if (!shot || !fs.existsSync(R(shot))) { if (br) miss(`board view ${v.id}`, `not shot in the board run`, false); continue; }
    const id = `v${pad(++vi)}`;
    const real = resolveReal(v, refs, photos).map((x) => ({ ...x, image: refCopy(x.file) })).map(({ file, ...x }) => x);
    const g = resolveGameRef(v, frames);
    for (const w of g.waiting) waiting.add(w);
    const game = g.frames.slice(0, 2).map((f) => ({ shot: f.num, game: f.game, image: refCopy(`harness/design/reference/games/${f.file}`) }));
    const flags = (auto[v.id] || []).filter((c) => !c.ok).map((c) => ({ check: c.check, note: c.note }));
    const entry = { id, kind: 'board', image: `views/${id}.jpg`, class: v.class, tier: v.tier, light: v.time, what: v.what, real, game, want: v.gameRef?.want || null, flags, ...(goldenIds.has(v.id) ? { golden: true } : {}) };
    viewsB.push(entry);
    keyViews.push({ id, kind: 'board', source: `board ${br} ${v.id}`, light: v.time, d: v.tier, flags: flags.map((f) => f.check), ...(goldenIds.has(v.id) ? { golden: true } : {}) });
    copies.push({ from: shot, to: `views/${id}.jpg`, phase: 'b' });
    if (baseline && br) {
      const sd = R('harness', 'reports', 'benchmark', br, 'shots');
      const b = fs.readdirSync(sd).find((f) => f.startsWith(`${v.id}__`) && !f.endsWith('__b.png') && baseline.build.startsWith(f.slice(v.id.length + 2, -4)));
      if (b) keyPairs.push({ view: id, from: shot, base: `harness/reports/benchmark/${br}/shots/${b}`, light: v.time, what: v.what, real, game });
    }
  }
  if (waiting.size) miss(`the owner's game frames for shot numbers ${[...waiting].sort().join(', ')}`, "waiting for the owner's frame: judged on the photos and the game shot", false);

  // the target board (P2-143, harness/data/target_board.json): the zone's frames per light, game frames for craft and
  // dated photos for content, each with the owner's sign or 'default, not signed'
  const tb = loadTargetBoard(ROOT);
  if (tb) sources.add(BOARD_REL);
  const tEntries = tb ? entriesOfZone(tb, zone.id) : [];
  const target = [];
  const unsignedLights = [], emptyLights = [];
  for (const light of LIGHTS) {
    const t = targetOf(tEntries, light, (f) => shaOn(ROOT, f));
    const frames = [...t.game, ...t.photo, ...t.owner, ...t.ours];
    if (!frames.length) emptyLights.push(light);
    const wanted = tEntries.map((e) => e.lights?.[light]?.wanted).filter(Boolean);
    if (wanted.length) miss(`a content photo of the street for ${light}`, wanted.join('; '), false);
    for (const f of frames) {
      const image = refCopy(f.file);
      if (!image) { miss(`target frame ${f.id} (${light}, ${f.kind})`, `${f.file} is not on this machine`, false); continue; }
      target.push({ light, kind: f.kind, judgedFor: f.judgedFor, image, why: f.why, ...(f.view ? { view: f.view } : {}), ...(f.kind === 'game' ? { game: f.game, shot: f.shot } : {}), ...(f.kind === 'photo' || f.kind === 'owner' ? { date: f.date, title: f.title } : {}), signed: f.status === 'signed', status: f.statusText });
    }
    if (frames.length && !frames.some((f) => f.status === 'signed')) unsignedLights.push(light);
  }
  if (!target.length) miss('the target board frames of the zone', `${BOARD_REL} has no frames for this zone yet (P2-143); a zone cannot become final without them`, true);
  else if (emptyLights.length) miss(`the target board frames for ${emptyLights.join(', ')}`, `${BOARD_REL} has no frames for this zone in that light yet; views in it are judged on the photos alone and the zone cannot become final`, true);
  if (target.length && unsignedLights.length) miss(`the owner's sign on the target frames for ${unsignedLights.join(', ')}`, 'those frames are the default target, not signed by the owner yet (the Board page Sign button); judge against them, but the zone cannot become final until he signs a frame of every light', true);
  const areaRefs = areas.map((a) => {
    const list = photos[a.id] || [];
    const dated = list.filter((p) => p.date || p.year);
    if (dated.length < 3) miss(`dated photos of ${a.id}`, `${dated.length} dated photos; a checker needs three or more per place`, true);
    return { id: a.id, share: a.share, board: refCopy(`harness/design/areas/${a.id}_board.jpg`), layout: refCopy(`harness/design/areas/${a.id}_layout_top.jpg`), photos: dated.map((p) => ({ title: p.title, date: p.date || String(p.year), url: p.url, note: p.note || null })) };
  });
  if (!areas.length) miss('the area of the zone', 'no area of harness/data/areas/areas.geojson covers it, so no dated photo set or board views', true);

  // catalog objects of the zone's areas (names and photos only: never a score)
  const cat = read('harness/data/reality_catalog.json', { entries: [] });
  const objects = (cat.entries || []).map((e) => ({ e, count: [...areaIds].reduce((s, a) => s + (e.usage?.areas?.[a] || 0), 0) })).filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || a.e.id.localeCompare(b.e.id)).slice(0, 20)
    .map(({ e, count }) => ({ id: e.id, name: e.name, kind: e.kind, count, refs: (e.refs || []).slice(0, 3).map((r) => ({ date: r.date, title: r.title, image: refCopy(r.file, 'b') })).filter((r) => r.image) }));

  // boundaries and drives
  const plan = readJ(path.join(zdir, 'edges', 'plan.json'));
  if (plan) sources.add(`harness/reports/judge/${zone.id}/edges/plan.json`);
  const shotsOk = plan && JSON.stringify(plan.jobs) === JSON.stringify(edges.jobs);
  const edgeShot = (key) => { const f = `harness/reports/judge/${zone.id}/edges/shots/${key}.png`; return shotsOk && fs.existsSync(R(f)) ? f : null; };
  const boundaries = edges.boundaries.map((b) => {
    const images = [];
    for (const dir of ['out', 'in']) for (const light of ['day', 'night']) {
      const k = `${b.id}_${dir}_${light}`;
      const f = edgeShot(k);
      if (f) { images.push({ key: k, dir, light, image: `boundaries/${k}.jpg` }); copies.push({ from: f, to: `boundaries/${k}.jpg`, phase: 'b' }); }
    }
    const why = [b.why?.all, ...['out', 'in'].filter((d) => b.why?.[d]).map((d) => `${d}: ${b.why[d]}`)].filter(Boolean).join('; ');
    if (b.notBaked) miss(`boundary views ${b.id} with ${b.neighbour}`, b.why.all, !softGolden);
    else if (!images.length) miss(`boundary views ${b.id} with ${b.neighbour}`, edges.reason || why || (b.site ? `not shot yet: node harness/bin/judge.mjs ${zone.id} --shoot` : 'no shared edge found'), true);
    else if (images.length < Object.keys(b.poses).length * 2 || why) miss(`part of the boundary views ${b.id} with ${b.neighbour}`, why || `${images.length} of ${Object.keys(b.poses).length * 2} shot`, true);
    const how = b.how && Object.keys(b.how).length ? b.how : null;
    return { id: b.id, neighbour: b.neighbour, name: b.name, district: b.district, tier: b.tier, site: b.site, poses: b.poses, planned: Object.keys(b.poses).length * 2, shots: images.length, images, ...(how ? { fallback: how } : {}), ...(b.notBaked ? { notBaked: b.notBaked, blocksFinal: !softGolden } : {}) };
  });
  const transitions = [];
  for (const t of edges.transitions) {
    const images = [];
    for (const f of t.frames) { const k = `${t.id}_f${pad(f.i)}`; const s = edgeShot(k); if (s) { images.push({ key: k, t: f.t, s: f.s, image: `drives/${k}.jpg` }); copies.push({ from: s, to: `drives/${k}.jpg`, phase: 'b' }); } }
    if (t.notBaked) miss(`the drive ${t.id} from ${t.from} to ${t.to}`, t.why, !softGolden);
    else if (!images.length) miss(`the drive ${t.id} from ${t.from} to ${t.to}`, edges.reason || t.why || `not shot yet: node harness/bin/judge.mjs ${zone.id} --shoot`, true);
    transitions.push({ id: t.id, from: t.from, to: t.to, crosses: t.crosses, change: t.change, other: t.other, otherName: t.otherName, kmh: t.kmh ?? P.DRIVE.kmh, everyS: t.step ? Math.round((t.step / (P.DRIVE.kmh / 3.6)) * 100) / 100 : P.DRIVE.everyS, length: t.length ?? null, seconds: t.seconds ?? null, frames: images.length, planned: t.frames.length, strip: images.length ? `drives/${t.id}_strip.jpg` : null, images, ...(t.snapped ? { snapped: t.snapped } : {}), ...(t.notBaked ? { notBaked: t.notBaked, blocksFinal: !softGolden } : {}) });
  }

  // the blind pairs: numbered in a seeded random order (the number says nothing about the view), a and b at random
  const shuffled = P.shuffle(keyPairs, seed);
  const order = P.blindOrder(shuffled.length, seed + 1);
  shuffled.forEach((p, i) => {
    const id = `c${pad(i + 1)}`;
    const cand = order[i] ? 'b' : 'a';
    const baseL = cand === 'a' ? 'b' : 'a';
    copies.push({ from: p.from, to: `compare/${id}/${cand}.jpg`, phase: 'a' }, { from: p.base, to: `compare/${id}/${baseL}.jpg`, phase: 'a' });
    pairs.push({ id, a: `compare/${id}/a.jpg`, b: `compare/${id}/b.jpg`, light: p.light, ...(p.what ? { what: p.what, real: p.real, game: p.game } : {}) });
    p.id = id;
    p.candidate = cand;
  });

  // rules and inputs
  const reg = read('harness/data/rules.json', { rules: [] });
  const dg = read('harness/data/brief_digest.json', { lines: [] });
  const digest = renderDigest(reg, dg, 'look', 'verifier');
  const register = boardRules(reg);
  const headings = P.logicHeadings(readText('harness/design/WORLD_LOGIC.md'));
  sources.add(JUDGE_AGENT_REL);
  const inputs = { [JUDGE_AGENT_REL]: sha256(R(JUDGE_AGENT_REL)), digest: digest.hash };
  const build = git('rev-parse', 'HEAD');
  const dirty = !!git('status', '--porcelain', '--', 'game');

  const zoneInfo = { id: zone.id, name: zone.name, tier: zone.tier, district: zone.district, anchor: block?.anchor || null, type: block?.type || null, purpose: block?.purpose || null, areas: areaRefs };
  const phaseB = {
    views: viewsB, sheets: [], boundaries, transitions, objects, headings, ledgerClasses: LEDGER_CLASSES, lines: LINES, severities: P.JUDGE_SEVERITIES,
    shotKeys: [...boundaries.flatMap((b) => b.images.map((x) => x.key)), ...transitions.flatMap((t) => t.images.map((x) => x.key))],
  };
  // the scope (owner 2026-11-18): the task under review and the open builder tasks that bring more to this zone. Read
  // from the backlog read-only and never listed as a source: only ids, titles and the reviewed task's acceptance get in
  const backlog = readJ(H('state', 'backlog.json'), { tasks: [] });
  if (o.task && !(backlog.tasks || []).some((t) => t.id === o.task)) throw new Error(`no task ${o.task} in the backlog`);
  const scope = P.scopeOf({ zone: { ...zone, state: zonesData.zones?.find((x) => x.id === zone.id)?.state }, tasks: backlog.tasks || [], review: o.task });
  const packet = {
    _doc: 'Look judge packet (P2-136). Read BRIEF.md first. Every picture here was shot by script; no builder chose one.',
    packet: pid, zone: zoneInfo, scope, judgeScope: { id: judgeScope.id, rects: judgeScope.rects, note: judgeScope.note }, phase: pairs.length ? 'compare' : 'judge', revealed: !pairs.length, target, pairs,
    far: belts.far, missing, answer: { compare: 'compare.json', judgement: 'judgement.json', reveal: `node harness/bin/judge.mjs reveal ${rel(dir)}`, record: `node harness/bin/judge.mjs record ${rel(dir)}` },
  };
  const key = {
    zone: zone.id, name: zone.name, packet: rel(dir), created: now.toISOString(), seed, build, dirty, inputs, baseline,
    walkRun: wr?.name || null, baselineWalkRun: bw?.name || null, boardRun: br, judgeScope: { id: judgeScope.id, rects: judgeScope.rects }, walkIn, life: lifeOf(br, wr, zone.id),
    pairs: keyPairs.map((p) => ({ id: p.id, view: p.view, candidate: p.candidate })), views: keyViews,
    boundaries: boundaries.map((b) => ({ id: b.id, neighbour: b.neighbour, name: b.name, shots: b.shots, planned: b.planned, ...(b.fallback ? { fallback: b.fallback } : {}), ...(b.notBaked ? { notBaked: b.notBaked, blocksFinal: b.blocksFinal } : {}) })),
    transitions: transitions.map((t) => ({ id: t.id, from: t.from, to: t.to, crosses: t.crosses, other: t.other, frames: t.frames, planned: t.planned, ...(t.notBaked ? { notBaked: t.notBaked, blocksFinal: t.blocksFinal } : {}) })),
    missing, sources: [...new Set([...sources, ...copies.map((c) => c.from)])].sort(),
  };
  const bad = checkSources(key.sources);
  if (bad.length) throw new Error(`refused: ${bad.join('; ')}`);

  // write: phase a into the packet, phase b sealed until reveal
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(sealed, { recursive: true });
  for (const c of copies) await toJpeg(fileOn(ROOT, c.from) || R(c.from), path.join(c.phase === 'a' ? dir : path.join(sealed, 'open'), c.to));
  const { contactBoard } = await import('../../tools/benchmark/sheet.mjs');
  for (const t of transitions.filter((x) => x.images.length)) {
    await contactBoard({ views: t.images.map((x) => ({ id: x.key })), shotOf: (k) => path.join(sealed, 'open', 'drives', `${k}.jpg`), scoreOf: () => null, checksOf: () => [], title: `Drive ${t.id}: ${t.from} to ${t.to} across ${t.crosses}, ${t.kmh} km/h, a frame every ${t.everyS} s`, out: path.join(sealed, 'open', t.strip) });
  }
  writeJ(path.join(sealed, 'key.json'), key);
  writeJ(path.join(sealed, 'phase_b.json'), phaseB);
  writeJ(path.join(sealed, 'open', 'judgement.template.json'), judgementTemplate(phaseB));
  writeJ(path.join(dir, 'packet.json'), packet);
  fs.writeFileSync(path.join(dir, 'BRIEF.md'), briefText({ packet, phaseB, digest: digest.text, register, dir: rel(dir) }));
  if (!pairs.length) { writeJ(path.join(dir, 'compare.json'), { pairs: [] }); reveal(dir, { quiet: true }); }
  else writeJ(path.join(dir, 'compare.template.json'), { pairs: pairs.map((p) => ({ id: p.id, closer: null, weakest: { a: '', b: '' } })) });
  return { dir, packet, key, sealed };
}

export function judgementTemplate(b) {
  return {
    views: b.views.map((v) => ({ id: v.id, bar: null, weakest: '' })),
    findings: [],
    logic: b.headings.map((h) => ({ heading: h, ok: null, answer: '' })),
    objects: [],
    boundaries: b.boundaries.map((x) => ({ id: x.id, oneLevel: null, kitChange: null, pass: null, note: x.shots ? '' : 'not shot' })),
    transitions: b.transitions.map((x) => ({ id: x.id, line: null, blend: null, marker: null, oneCity: null, pass: null, note: x.frames ? '' : 'no drive frames' })),
    verdict: null,
    reasons: [],
  };
}

function briefText({ packet, phaseB, digest, register, dir }) {
  const z = packet.zone;
  const L = [];
  L.push(`# Look judge packet ${packet.packet}: ${z.id} ${z.name}`, '');
  L.push(`Zone ${z.id} (${z.tier}, district ${z.district})${z.anchor ? `, anchor: ${z.anchor}` : ''}. ${z.type ? `Type: ${z.type}. ` : ''}${z.purpose || ''}`, '');
  L.push('Every picture was shot by script (a seeded walk every 10 m, the fixed board views, views across each boundary, a drive across each district transition). No builder chose a shot, and no build, task or author is named anywhere. Judge only what is here.', '');
  const sc = packet.scope;
  if (sc) {
    L.push('## Scope (what is judged now)', '');
    L.push(`Stage: ${sc.stage}. Under review: ${sc.review ? `${sc.review.id} ${sc.review.title}` : 'no single task (the whole zone as built)'}.`);
    if (sc.review?.accept?.length) L.push('It must deliver:', ...sc.review.accept.map((x) => `- ${x}`));
    L.push(`Planned later (a missing thing one of these brings is severity later, with its id): ${sc.later.length ? '' : 'nothing: everything is in scope.'}`, ...sc.later.map((t) => `- ${t.id} ${t.title}`));
    L.push('', sc.rule, '');
  }
  if (packet.judgeScope) {
    L.push('## What the pictures cover', '');
    L.push(`Scope ${packet.judgeScope.id}: ${packet.judgeScope.note}. Every picture was shot with the street's life on (traffic and people), after the zone's life woke.`, '');
  }
  L.push('## Steps', '');
  if (packet.pairs.length) {
    L.push(`1. Blind comparison (${packet.pairs.length} pairs in compare/). Each pair shows the same view in two builds, a and b, in random order. Compare both with the target board (target, refs/) and the dated photos. Write compare.json from compare.template.json: per pair closer (a, b or same: which is closer to the target) and weakest.a, weakest.b (where each is weakest, in plain words).`);
    L.push(`2. Run \`${packet.answer.reveal}\`. It refuses until every pair is answered, then opens views/, boundaries/, drives/ and judgement.template.json. compare.json is locked from then on.`);
  } else L.push('1. No blind pairs: this zone has no accepted state yet (see missing). The packet is open: views/, boundaries/, drives/ and judgement.template.json are here.');
  L.push(`${packet.pairs.length ? 3 : 2}. Read every picture at about 1600 px (they are already that size). Write judgement.json from judgement.template.json:`);
  L.push('   - views: per view bar (true only when it meets the final bar: D 8 and C 8, BENCHMARK.md "How a checker scores a pair", no import flag) and weakest (where it is weakest). No numbers: a view is a comparison with the target and the photos, not a score.');
  L.push(`   - findings: {view (a view, boundary shot or frame key, or b01 or t01), class (${phaseB.ledgerClasses.join(', ')}), rule (optional, a rule id below), severity (${phaseB.severities.join(', ')}), task (with severity later: the later task that brings it), note (what and where)}.`);
  L.push('   - logic: every WORLD_LOGIC.md heading below with ok and an answer that names the views it rests on.');
  L.push(`   - objects: the catalog objects you can see, rescored worst first per REALITY_MATCH.md: {id, view, scores: {line: 0 to 10 in halves} on ${phaseB.lines.join(', ')}, note}.`);
  L.push('   - boundaries: per boundary oneLevel (one fidelity level in each view: no finished zone beside an unfinished one), kitChange (a change of kit, palette or wear at the line), pass (oneLevel and no kitChange), note.');
  L.push('   - transitions: per drive line (a line where the district ends), blend (the 100 to 250 m blend of height, plot size, palette and props), marker (the landmark that marks the change is there), oneCity (it feels like one city), pass (no line, blend, marker, one city), note.');
  L.push('   - verdict: final or not_final; reasons: plain lines, worst first. Final needs every view at the bar, no blocker or gap finding, every WORLD_LOGIC heading ok, every boundary and drive passing, and no missing input marked "needed for final".');
  L.push(`${packet.pairs.length ? 4 : 3}. Run \`${packet.answer.record}\`. It checks both files against this packet and writes the zone's report; fix what it names and run it again.`, '');
  L.push('## Severity', '', 'A close range flaw in a view the player can reach is a blocker; polish is only for views the player cannot reach (VERIFY.md "Severity rule").', '');
  L.push('## Missing inputs', '');
  if (!packet.missing.length) L.push('None.');
  for (const m of packet.missing) L.push(`- ${m.what}: ${m.why}${m.blocksFinal ? ' (needed for final)' : ''}`);
  L.push('', '## What is in the packet', '');
  L.push(`- target board: ${packet.target.length ? `${packet.target.length} frames (packet.json target; game frames are the bar for craft only, dated photos say what the street holds)` : 'none yet'}`);
  for (const t of packet.target) L.push(`  - ${t.light} ${t.kind} ${t.image}: ${t.kind === 'game' ? `${t.game}, shot ${t.shot}` : t.kind === 'photo' ? `photo ${t.date}` : t.kind === 'owner' ? `owner photo ${t.date}` : 'our street'}${t.view ? `, only for the view ${t.view}` : ''}, ${t.status}. ${t.why || ''}`);
  for (const a of z.areas) L.push(`- area ${a.id} (${Math.round(a.share * 100)} percent of the zone): photo board ${a.board || 'none'}, layout ${a.layout || 'none'}, ${a.photos.length} dated photos (packet.json zone.areas)`);
  L.push(`- views: ${phaseB.views.length} (${phaseB.views.filter((v) => v.kind === 'walk').length} walk, ${phaseB.views.filter((v) => v.kind === 'board').length} board${phaseB.views.some((v) => v.golden) ? `, ${phaseB.views.filter((v) => v.golden).length} of them the golden street's fixed views` : ''}; flags are scripted checks that point at a picture, they never pass one)`);
  for (const b of phaseB.boundaries) L.push(`- boundary ${b.id} with ${b.neighbour} ${b.name} (${b.tier}): ${b.shots} shots (out: from this zone looking into it; in: the other way; day and night)${b.fallback ? `; fallback pose (${Object.entries(b.fallback).map(([d, w]) => `${d}: ${w}`).join('; ')})` : ''}${b.notBaked ? `; neighbour not baked (tiles ${b.notBaked.join(', ')})` : ''}`);
  for (const t of phaseB.transitions) L.push(`- drive ${t.id}, ${t.from} to ${t.to}, crossing ${t.crosses} (${t.change}): ${t.frames} frames${t.length ? ` over ${t.length} m at ${t.kmh} km/h` : ''}${t.strip ? `, strip ${t.strip}` : ''}`);
  for (const f of packet.far || []) L.push(`- not touched: the ${f.from} to ${f.to} belt (nearest zone of the other district ${f.dist ?? '?'} tiles away)`);
  L.push(`- catalog objects: ${phaseB.objects.map((o) => o.id).join(', ') || 'none'}`);
  L.push('', '## WORLD_LOGIC.md headings', '', ...phaseB.headings.map((h) => `- ${h}`), '');
  L.push(digest.replace(/^## Rule digest: look task, verifier/, '## Rule digest (look work)'), '');
  L.push('## The rule register (rule ids for findings)', '', ...register.map((r) => `- ${r.id} [${r.line}]: ${r.text}`), '');
  L.push(`Packet folder: ${dir}`);
  return L.join('\n') + '\n';
}

/** Opens the second half of a packet once compare.json answers every pair; locks compare.json. */
export function reveal(dir, { quiet = false } = {}) {
  const packet = readJ(path.join(dir, 'packet.json'));
  if (!packet) throw new Error(`${rel(dir)} is not a judge packet (no packet.json)`);
  const sealed = path.join(path.dirname(dir), '.sealed', path.basename(dir));
  if (packet.revealed && fs.existsSync(path.join(dir, 'compare.lock.json'))) throw new Error('the packet is already open');
  const cmp = readJ(path.join(dir, 'compare.json'));
  const errs = cmp ? P.checkCompare(cmp, packet.pairs) : ['compare.json is missing'];
  if (errs.length) throw new Error(`reveal refused: ${errs.join('; ')}`);
  const b = readJ(path.join(sealed, 'phase_b.json'));
  if (!b) throw new Error('the sealed half of the packet is gone; build the packet again');
  fs.cpSync(path.join(sealed, 'open'), dir, { recursive: true });
  writeJ(path.join(dir, 'compare.lock.json'), { sha256: sha256(path.join(dir, 'compare.json')) });
  writeJ(path.join(dir, 'packet.json'), { ...packet, phase: 'judge', revealed: true, ...b });
  if (!quiet) console.log(`packet open: ${rel(dir)} (views/, boundaries/, drives/, judgement.template.json); compare.json is locked`);
}

/** Checks the judge's two files and writes the report. Returns {file, report} (file null with check). */
export function record(dir, { check = false, now = new Date() } = {}) {
  const packet = readJ(path.join(dir, 'packet.json'));
  if (!packet) throw new Error(`${rel(dir)} is not a judge packet (no packet.json)`);
  if (!packet.revealed) throw new Error(`the packet is not open yet: write compare.json, then ${packet.answer.reveal}`);
  const key = readJ(path.join(path.dirname(dir), '.sealed', path.basename(dir), 'key.json'));
  if (!key) throw new Error('the sealed key of the packet is gone; build the packet again');
  const compare = readJ(path.join(dir, 'compare.json'));
  const lock = readJ(path.join(dir, 'compare.lock.json'));
  if (!lock || lock.sha256 !== sha256(path.join(dir, 'compare.json'))) throw new Error('compare.json changed after the packet was opened: the blind comparison cannot be redone with the builds in view');
  const j = readJ(path.join(dir, 'judgement.json'));
  const errs = [...P.checkCompare(compare, packet.pairs), ...P.checkJudgement(j, { ...packet, boundaries: packet.boundaries, transitions: packet.transitions, scope: packet.scope })];
  if (errs.length) throw new Error(`judgement refused (${errs.length}):\n  ${errs.join('\n  ')}`);
  const at = now.toISOString();
  const report = P.makeReport({ key, compare, judgement: j, at });
  // a golden scope report is held back only by the edges that block it (an unbaked neighbour does not, P2-429)
  const blendView = { ...report, boundaries: report.boundaries.filter((x) => x.blocksFinal !== false), transitions: report.transitions.filter((x) => x.blocksFinal !== false) };
  if (report.verdict === 'final' && blendRefusal(blendView)) throw new Error(`judgement refused: the report ${blendRefusal(blendView)}`);
  if (check) return { file: null, report };
  const out = H('data', 'judge', key.zone);
  let name = `${at.slice(0, 10)}.json`;
  for (let i = 2; fs.existsSync(path.join(out, name)); i++) name = `${at.slice(0, 10)}_${i}.json`;
  writeJ(path.join(out, name), report);
  // P2-137: the report's object scores go into harness/data/reality_scores.json as scorer judge (the only counting
  // scores); a problem there never undoes the report
  let reality;
  try { reality = importJudge(report, rel(path.join(out, name))); } catch (e) { reality = { error: e.message }; }
  return { file: rel(path.join(out, name)), report, reality };
}

/** The job log lines of a packet (P2-429): the scope and where the walk stops lie, the golden fixed views, life in view
 * per board frame (and the walk and edge totals), the boundary fallbacks and the drives' snapped ends. */
export function packetLines(b, key) {
  const out = [];
  const sc = key.judgeScope || { id: 'zone' };
  if (key.walkIn) out.push(`scope ${sc.id}: ${sc.rects ? `${key.walkIn.inside} of ${key.walkIn.stops} walk stops inside ${sc.rects.map((r) => `${r.id} (x ${r.x0} to ${r.x1}, z ${r.z0} to ${r.z1})`).join(' or ')}` : `${key.walkIn.stops} walk stops anywhere in the zone`}`);
  const gold = (key.views || []).filter((v) => v.golden).length;
  if (gold) out.push(`golden fixed views in the packet: ${gold}`);
  const life = key.life || {};
  const fmt = (x) => `${x.vehicles ?? '?'} moving vehicles (${x.rolling ?? '?'} rolling), ${x.people ?? '?'} people (${x.walking ?? '?'} walking)`;
  for (const [k, x] of Object.entries(life.board || {})) out.push(`life ${k}: ${fmt(x)}`);
  for (const part of ['walk', 'edges']) {
    const rows = Object.values(life[part] || {});
    if (rows.length) out.push(`life ${part}: ${rows.length} shots, ${rows.filter((x) => x.vehicles > 0).length} with moving vehicles, ${rows.filter((x) => x.people > 0).length} with people in view`);
  }
  for (const x of b.boundaries || []) for (const [d, w] of Object.entries(x.fallback || {})) out.push(`boundary ${x.id} ${d}: ${w}`);
  for (const t of b.transitions || []) for (const w of t.snapped || []) out.push(`drive ${t.id}: ${w}`);
  return out;
}

async function main(argv) {
  const zones = readJ(H('data', 'zones.json'), { zones: [] }).zones || [];
  const ca = checkArgs(argv, zones);
  if (ca.exit !== null) { console.log(ca.text); return ca.exit; }
  if (ca.cmd === 'exam') return (await import('./judge_exam.mjs')).main(ca.o.argv);
  if (ca.cmd === 'reveal') { reveal(ca.o.packet); return 0; }
  if (ca.cmd === 'record') {
    const r = record(ca.o.packet, { check: ca.o.check });
    const c = r.report.counts;
    console.log(`${r.file ? `report ${r.file}` : 'judgement ok (check only, nothing written)'}: ${r.report.zone} ${r.report.verdict}; ${c.views} views (${c.compared} compared, ${c.closer} closer to the target than the last accepted state), ${c.underBar} under the bar, ${c.findings} findings; boundaries ${r.report.boundaries.filter((b) => b.pass).length} of ${r.report.boundaries.length} pass, drives ${r.report.transitions.filter((t) => t.pass).length} of ${r.report.transitions.length} pass`);
    if (r.reality) console.log(r.reality.error ? `reality scores not recorded: ${r.reality.error} (rerun: node harness/bin/reality.mjs judge ${r.file})` : `reality scores: ${r.reality.written.length} objects recorded as scorer judge${r.reality.skipped.length ? `, skipped ${r.reality.skipped.map((k) => `${k.id} (${k.why})`).join(', ')}` : ''}`);
    if (r.file && r.report.verdict === 'final') console.log(r.report.judgeScope?.id === 'golden' ? `golden scope: this report signs the golden corridor of ${r.report.zone}, not the zone (zones.mjs final needs a zone-wide report)` : `next: node harness/bin/zones.mjs final ${r.report.zone}`);
    return 0;
  }
  const t0 = Date.now();
  const { dir, packet, key } = await buildPacket(ca.o);
  const b = readJ(path.join(dir, 'packet.json'));
  console.log(`packet ${rel(dir)} for ${key.zone} ${key.name} (${((Date.now() - t0) / 1000).toFixed(1)} s): ${(b.views || key.views).length} views, ${packet.pairs.length} blind pairs, ${key.boundaries.length} boundaries (${key.boundaries.reduce((s, x) => s + x.shots, 0)} of ${key.boundaries.reduce((s, x) => s + x.planned, 0)} shots), ${key.transitions.length} drives (${key.transitions.reduce((s, x) => s + x.frames, 0)} of ${key.transitions.reduce((s, x) => s + x.planned, 0)} frames), ${packet.target.length} target frames`);
  for (const line of packetLines(b, key)) console.log(`  ${line}`);
  for (const m of key.missing) console.log(`  missing: ${m.what}${m.blocksFinal ? ' (needed for final)' : ''}: ${m.why}`);
  console.log(`run the judge: spawn the look-judge agent (.claude/agents/look-judge.md, Opus) with the one line prompt "JUDGE ${rel(dir)}". It reads ${rel(dir)}/BRIEF.md, writes ${packet.pairs.length ? 'compare.json, runs judge.mjs reveal, then ' : ''}judgement.json and runs ${packet.answer.record}.`);
  return 0;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(`judge: ${e.message}`); process.exit(1); });
}
