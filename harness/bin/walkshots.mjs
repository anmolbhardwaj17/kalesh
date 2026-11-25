#!/usr/bin/env node
// Walk shots (P2-135, system audit S8 and S17): a seeded walk along the footpaths and roads of a zone, a stop every
// 10 m, each stop shot from 2, 15 and 60 m back on a seeded random heading, by day and by night, so no judge sees
// builder-picked shots. Every shot gets the board's auto checks (cast, flat, speckle, flicker, sheen:
// tools/benchmark/autocheck.mjs) and the clone and pattern check (identical plants or props in view, rows at a fixed
// spacing, zigzags and parallel double rows: tools/walk/walk.mjs on the placement data, tools/walk/image.mjs on the shot).
// usage: node harness/bin/walkshots.mjs <zone> [flags]   (--help prints this; a wrong flag or zone exits 2)
//   <zone>            a zone id of harness/data/zones.json, e.g. RL-01 (India Gate and the hexagon)
//   --seed N          the walk and the headings (default 1): the same seed gives the same poses
//   --stations N      stops on the walk (default 12; each gives 6 shots: 2, 15, 60 m by day and by night)
//   --step M          metres between stops (default 10)
//   --start x,z       start the walk here (world metres) instead of a seeded spot
//   --build <sha>     an old build (benchmark.mjs build <sha>): shot there, its own planting is checked
//   --run <name>      the run folder harness/reports/walk/<name>/ (default <zone>_<build or current>_s<seed>[_golden])
//   --scope zone|golden   zone (default): anywhere in the zone; golden: only inside the zone's golden corridor
//                     (blueprint golden.corridor, the corridor and the Chowk mouth; P2-429), for the golden sign-off
//   --life            shoot with the street's life on (traffic and people: scenario walk_shots_life; the judge's runs)
//   --plan            plan only: poses and the placement checks to walk.json, no game run
//   --check           checks and sheets again on the shots of the run (no game run)
// The game runs through verify (scenario walk_shots, or walk_shots_life: off screen, under the heavy lock). Writes
// harness/reports/walk/<run>/: shots/, walk.json (every shot: stop, pose, checks, flags), sheet_day.jpg, sheet_night.jpg.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';
import { closeMatches } from './cliguard.mjs';
import { HOURS } from '../../tools/benchmark/board.mjs';
import { zoneRect, rasterize, walkStops, posesOf, jobOf, cloneCheck, inView, DISTANCES } from '../../tools/walk/walk.mjs';
import { SCOPES, judgeScopeOf } from '../../tools/judge/packet.mjs';

export const FLAGS = ['seed', 'stations', 'step', 'start', 'build', 'run', 'scope', 'life', 'plan', 'check'];
export const LIGHTS = { day: HOURS.day, night: HOURS.night };
export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split("\n").slice(6, 21).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
export const WALK_DIR = () => path.join(ROOT, 'harness', 'reports', 'walk');
/** The scenario's job file (harness/verify/scenarios.json walk_shots reads it as window.__scriptData). */
export const JOBS_FILE = () => path.join(WALK_DIR(), 'jobs.json');

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const rel = (f) => path.relative(ROOT, f);

/** The command line: {exit, text} to stop (0 for --help, 2 for a wrong flag, value, zone or stray word) or {exit: null,
 * o} with the options. zones: the zone list of zones.json. */
export function checkArgs(argv, zones) {
  const a = parseArgs(argv, { booleans: ['plan', 'check', 'life', 'help'] });
  const zone = a._.shift();
  const c = checkCliArgs(a, [...FLAGS, 'help'], usage());
  if (c.exit !== null) return c;
  if (!zone) return { exit: 2, text: `walkshots: name a zone\n\n${usage()}` };
  const z = (zones || []).find((x) => x.id === zone);
  if (!z) {
    const near = closeMatches(zone, (zones || []).map((x) => x.id));
    return { exit: 2, text: `walkshots: no zone ${zone} in harness/data/zones.json${near.length ? ` (close: ${near.join(', ')})` : ''}\n\n${usage()}` };
  }
  const num = (k, d, min) => {
    if (a[k] === undefined) return d;
    const v = Number(a[k]);
    return Number.isFinite(v) && v >= min ? v : NaN;
  };
  const o = { zone: z, seed: num('seed', 1, 0), stations: num('stations', 12, 1), step: num('step', 10, 1), build: null, run: null, plan: !!a.plan, check: !!a.check, start: null, scope: 'zone', life: !!a.life };
  if (a.scope !== undefined) {
    if (!SCOPES.includes(String(a.scope))) return { exit: 2, text: `walkshots: --scope is ${SCOPES.join(' or ')}\n\n${usage()}` };
    o.scope = String(a.scope);
  }
  for (const k of ['seed', 'stations', 'step']) if (Number.isNaN(o[k]) || (k === 'stations' && !Number.isInteger(o[k]))) return { exit: 2, text: `walkshots: --${k} ${a[k]} is not a ${k === 'step' ? 'number of metres of at least 1' : 'whole number'}${k === 'stations' ? ' of at least 1' : ''}\n\n${usage()}` };
  if (a.start !== undefined) {
    const p = String(a.start).split(',').map(Number);
    if (p.length !== 2 || !p.every(Number.isFinite)) return { exit: 2, text: `walkshots: --start wants x,z in world metres\n\n${usage()}` };
    o.start = p;
  }
  for (const k of ['build', 'run']) {
    if (a[k] === undefined) continue;
    if (a[k] === true || !/^[\w.-]+$/.test(String(a[k]))) return { exit: 2, text: `walkshots: --${k} wants a name (letters, digits, - _ .)\n\n${usage()}` };
    o[k] = String(a[k]);
  }
  if (o.plan && o.check) return { exit: 2, text: `walkshots: --plan and --check do not go together\n\n${usage()}` };
  o.run ||= `${z.id}_${o.build || 'current'}_s${o.seed}${o.scope === 'zone' ? '' : `_${o.scope}`}`;
  return { exit: null, o };
}

/** The shots of a plan: per stop and pose, a day and a night shot, keyed w<stop>_d<distance>_<light>. */
export function shotList(stops, poses) {
  const out = [];
  for (const [light, hour] of Object.entries(LIGHTS)) {
    for (const s of stops) for (const p of poses[s.i]) {
      const key = `w${String(s.i).padStart(2, '0')}_d${p.d}_${light}`;
      out.push({ key, stop: s.i, d: p.d, light, hour, job: jobOf(key, p, hour) });
    }
  }
  return out;
}

/** The parsed blueprint files of harness/data/blueprints (the golden studies live there). */
export function readBlueprints(root = ROOT) {
  const dir = path.join(root, 'harness', 'data', 'blueprints');
  return (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => readJ(path.join(dir, f), null)).filter(Boolean);
}

/** Plans a walk: the zone's world rectangle, the raster, the stops and poses (inside the scope's rectangles with
 * --scope golden), the placement records. */
export async function planWalk(o, gameDir) {
  const { loadWorld, loadPlacements, tileIndex } = await import('../../tools/walk/io.mjs');
  const idx = tileIndex(gameDir);
  if (!idx) throw new Error(`no baked tiles in ${rel(path.join(gameDir, 'world', 'tiles'))}`);
  const rect = zoneRect(o.zone, { size: idx.size ?? 250, offset: idx.offset ?? [0, 0] });
  const scope = judgeScopeOf(o.scope || 'zone', { zone: o.zone, blueprints: o.scope === 'golden' ? readBlueprints() : [], offset: idx.offset ?? [0, 0] });
  const world = loadWorld(gameDir, rect, 100);
  const r = rasterize({ tiles: world.tiles, landmarks: world.landmarks, rect: { x0: rect.x0 - 100, z0: rect.z0 - 100, x1: rect.x1 + 100, z1: rect.z1 + 100 } });
  const { stops, jumps } = walkStops(r, rect, { stations: o.stations, step: o.step, seed: o.seed, start: o.start, within: scope.rects });
  const items = loadPlacements(gameDir, rect, { origins: world.origins, size: world.size });
  const trees = items.filter((it) => it.cls === 'tree').map((it) => ({ x: it.x, y: it.y, z: it.z, h: it.h, r: it.spread * it.h }));
  const poses = Object.fromEntries(stops.map((s) => [s.i, posesOf(r, s, { seed: o.seed, trees })]));
  return { rect, scope: { id: scope.id, rects: scope.rects }, stops, jumps, poses, items, shots: shotList(stops, poses) };
}

/** Runs every check on the shots of a plan. Returns the rows of walk.json. */
export async function checkShots(plan, shotsDir) {
  const { runChecks } = await import('../../tools/benchmark/autocheck.mjs');
  const { imageMeasures, IMAGE_LIMITS } = await import('../../tools/walk/image.mjs');
  const rows = [];
  const dayImg = {};
  for (const s of plan.shots) {
    const stop = plan.stops[s.stop];
    const pose = plan.poses[s.stop].find((p) => p.d === s.d);
    const shot = path.join(shotsDir, `${s.key}.png`);
    const night = s.light === 'night';
    const auto = await runChecks({ id: s.key, pair: true, road: stop.cls === 'road' }, { shot, pairShot: path.join(shotsDir, `${s.key}__b.png`), night, golden: false });
    const own = await imageMeasures(shot);
    // occlusion is geometry: the night shot is judged on the day shot of the same pose
    const dk = `${s.stop}_${s.d}`;
    if (!night) dayImg[dk] = own;
    const im = dayImg[dk] || own;
    const cc = cloneCheck(plan.items, pose, { seen: im ? im.seen : null });
    const rep = own?.repeat ?? null;
    const repeat = { check: 'repeat', ok: !rep || rep.value <= IMAGE_LIMITS.repeat, value: rep?.value ?? null, limit: IMAGE_LIMITS.repeat, note: rep ? `${Math.round(rep.value * 1000) / 10}% of ${rep.patches} leafy patches have a copy elsewhere in the frame` : 'no shot' };
    const checks = [...auto, cc.clone, cc.pattern, repeat];
    rows.push({ key: s.key, stop: s.stop, d: s.d, light: s.light, hour: s.hour, at: [stop.x, stop.z], on: stop.cls, pose: { cam: pose.cam, target: pose.target, heading: pose.heading, blocked: pose.blocked, player: pose.player }, inView: inView(plan.items, pose).length, shot: fs.existsSync(shot) ? rel(shot) : null, checks, flags: checks.filter((c) => !c.ok).map((c) => c.check) });
  }
  return rows;
}

/** Counts of a run: shots by light, flags by check. */
export function tally(rows) {
  const by = {};
  for (const r of rows) for (const f of r.flags) by[f] = (by[f] || 0) + 1;
  const shot = rows.filter((r) => r.shot);
  return { shots: shot.length, day: shot.filter((r) => r.light === 'day').length, night: shot.filter((r) => r.light === 'night').length, planned: rows.length, flagged: rows.filter((r) => r.flags.length).length, by };
}

async function sheets(rows, dir, title) {
  const { contactBoard } = await import('../../tools/benchmark/sheet.mjs');
  const out = [];
  for (const light of Object.keys(LIGHTS)) {
    const list = rows.filter((r) => r.light === light);
    if (!list.length) continue;
    const by = new Map(list.map((r) => [r.key, r]));
    out.push(await contactBoard({ views: list.map((r) => ({ id: r.key })), shotOf: (id) => path.join(dir, 'shots', `${id}.png`), scoreOf: () => null, checksOf: (id) => by.get(id).checks, title: `${title}, ${light}: ${list.length} shots (FLAG = a check over its limit)`, out: path.join(dir, `sheet_${light}.jpg`) }));
  }
  return out;
}

function gameDirOf(o) {
  if (!o.build) return path.join(ROOT, 'game');
  const ready = path.join(ROOT, 'harness', 'reports', 'benchmark', 'builds', o.build, 'game');
  return ready;
}

async function main() {
  const zones = readJ(path.join(ROOT, 'harness', 'data', 'zones.json'), { zones: [] }).zones;
  const ca = checkArgs(process.argv.slice(2), zones);
  if (ca.exit !== null) { console.log(ca.text); process.exit(ca.exit); }
  const o = ca.o;
  const dir = path.join(WALK_DIR(), o.run);
  let gameDir = gameDirOf(o);
  if (o.build && !fs.existsSync(path.join(gameDir, 'project.godot'))) {
    if (o.check) throw new Error(`no build ${o.build} (node harness/bin/benchmark.mjs build ${o.build})`);
    const { prepareBuild } = await import('./benchmark.mjs');
    gameDir = prepareBuild(o.build);
  }
  const t0 = Date.now();
  const plan = await planWalk(o, gameDir);
  const label = `${o.zone.id} ${o.zone.name}, ${o.build ? `build ${o.build}` : 'current build'}, seed ${o.seed}`;
  console.log(`walk ${label}: ${plan.stops.length} stops ${o.step} m apart (${plan.jumps} fresh starts), ${plan.shots.length} shots planned, ${plan.items.length} placed plants and props near the zone (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const meta = { run: o.run, zone: o.zone.id, name: o.zone.name, build: o.build, seed: o.seed, step: o.step, stations: o.stations, start: o.start, rect: plan.rect, scope: plan.scope, life: !!o.life, created: new Date().toISOString(), stops: plan.stops, jumps: plan.jumps, poses: plan.poses };
  if (plan.scope.rects) {
    const { inRects } = await import('../../tools/judge/packet.mjs');
    console.log(`scope ${plan.scope.id}: ${plan.stops.filter((st) => inRects(plan.scope.rects, st.x, st.z)).length} of ${plan.stops.length} stops inside ${plan.scope.rects.map((x) => `${x.id} (x ${x.x0} to ${x.x1}, z ${x.z0} to ${x.z1})`).join(' or ')}; stops ${plan.stops.map((st) => `${st.x},${st.z}`).join(' ')}`);
  }
  let shootOk = true;
  let consoleErrors = null;
  if (!o.plan && !o.check) {
    fs.rmSync(path.join(dir, 'shots'), { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'shots'), { recursive: true });
    writeJ(JOBS_FILE(), { _doc: 'Walk shot jobs (written by node harness/bin/walkshots.mjs; do not edit). Read by harness/verify/scripts/benchmark_shots.js through the walk_shots scenario.', run: o.run, build: o.build, jobs: plan.shots.map((s) => s.job) });
    const env = { ...process.env };
    if (o.build) env.HARNESS_GODOT_PROJECT = gameDir;
    const report = path.join(dir, 'shoot.json');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'verify.mjs'), '--only', o.life ? 'walk_shots_life' : 'walk_shots', '--no-build', '--no-checks', '--jobs', '1', '--shots', path.join(dir, 'shots'), '--report', report], { cwd: ROOT, stdio: 'inherit', env });
    const rep = readJ(report, null);
    shootOk = r.status === 0 && !!rep?.ok;
    consoleErrors = rep ? (rep.consoleErrors || []).length + Object.values(rep.scenarios || {}).reduce((n, s) => n + (s.errors || []).length, 0) : null;
    meta.shoot = { ok: shootOk, consoleErrors, report: rel(report), failReason: rep?.failReason || null };
  } else if (o.check) meta.shoot = readJ(path.join(dir, 'walk.json'), {}).shoot || null;
  const rows = await checkShots(plan, path.join(dir, 'shots'));
  const t = tally(rows);
  writeJ(path.join(dir, 'walk.json'), { _doc: 'Walk shots (P2-135, node harness/bin/walkshots.mjs): the seeded walk, every pose, and per shot the board auto checks plus clone, pattern and repeat with their flags.', ...meta, tally: t, shots: rows });
  const sh = t.shots ? await sheets(rows, dir, `Walk ${label}`) : [];
  for (const r of rows.filter((x) => x.flags.length).slice(0, 12)) console.log(`  ${r.key.padEnd(16)} ${r.flags.join(',').padEnd(22)} ${r.checks.filter((c) => !c.ok).map((c) => c.note).join(' | ').slice(0, 150)}`);
  console.log(`walk shots: ${t.shots} of ${t.planned} written (${t.day} day, ${t.night} night) at ${plan.stops.length} stops; ${t.flagged} flagged: ${Object.entries(t.by).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}${consoleErrors != null ? `; console errors ${consoleErrors}` : ''}`);
  console.log(`-> ${rel(path.join(dir, 'walk.json'))}${sh.length ? `; sheets ${sh.map(rel).join(', ')}` : ''}`);
  if (!shootOk) { console.log(`walkshots: the game run failed (${meta.shoot?.failReason || 'see the report'})`); process.exit(1); }
}

export { DISTANCES };
if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) main().catch((e) => { console.log(`walkshots: ${e.message}`); process.exit(1); });
