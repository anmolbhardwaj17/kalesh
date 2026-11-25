#!/usr/bin/env node
// Benchmark board (P2-084, harness/design/BENCHMARK.md): fixed views by asset class at 2, 15 and 60 m (and 1 to 3 m and
// 10 m for landmarks), each beside a dated real photo and a Watch Dogs 2 or GTA V frame of the owner's shot list, shot by
// script (no AI), one critic agent per batch on the single scorecard, ranked gaps, and the safeguard replay on the builds
// before the owner's fixes. The view-level layer over the reality match (harness/bin/reality.mjs); shares its sheet code.
// usage: node harness/bin/benchmark.mjs <command> [flags]   (--help prints this; a wrong command or flag exits 2)
//   views                                                 list and check the views (harness/data/benchmark.json)
//   refs                                                  the shot list numbers: views per shot, frames on disk, waiting
//   rules                                                 the rule register on the board: who checks each, not enforced
//   shoot [--views a,b | --changed [<base>]] [--build <sha>] [--run <name>] [--life]   shoot (off screen, verify
//                                                         benchmark_shots; --life: traffic and people on, the judge's runs)
//   changed [<base>] [--shoot] [--run <name>]             the views the changed files touch (default origin/main);
//                                                         --shoot shoots them, runs auto and sheet: the verifier's views
//   auto [--run <name>]                                   the scripted image checks -> <run>/auto.json
//   sheet [--run <name>]                                  per view sheets and the contact board (the dashboard)
//   critic [--run <name>] [--size 15] [--builds a,b] [--skip a,b] [--tag x] [--unscored]   one brief per batch
//   score --run <name> --file <json> [--check] [--by <who>]   import a critic's records (--check: validate only)
//   gaps [--run <name>] [--tasks [--dry]] [--max 5] [--top 15] [--phase P2]   ranked gaps; --tasks adds tasks
//   build <sha>                                           an old build for the replay (current tiles cloned in)
//   replay --shoot|--plan [--run <name>] [--builds a,b] | --report --run <name>   the safeguard replay
//   status                                                the latest run
// Runs live in harness/reports/benchmark/<run>/ (shots/, sheets/, board.jpg, auto.json, scores.json, gaps.json,
// replay.json); harness/reports/benchmark/latest.json points at the newest finished one.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { boardRules } from './rules_lib.mjs';
import { jobOf, checkViews, checkRecord, rankGaps, changedViews, batches, replayMatch, taskDrafts, criticBrief, hourOf, HOURS } from '../../tools/benchmark/board.mjs';
import { parseShotList, framesByShot, resolveGameRef, checkShots, refsReport, WAITING } from '../../tools/benchmark/refs.mjs';
import { viewTargetFrames } from '../../tools/benchmark/target.mjs';
import { fileOn, shaOn } from './targetboard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FILES = {
  views: path.join(ROOT, 'harness', 'data', 'benchmark.json'),
  complaints: path.join(ROOT, 'harness', 'data', 'benchmark_complaints.json'),
  // the rule registry (P2-124); the critic's register is its rows with a `board` entry (rules_lib.mjs boardRules)
  rules: path.join(ROOT, 'harness', 'data', 'rules.json'),
  jobs: path.join(ROOT, 'harness', 'data', 'benchmark_jobs.json'),
  realityJobs: path.join(ROOT, 'harness', 'data', 'reality_jobs.json'),
  realityRefs: path.join(ROOT, 'harness', 'data', 'reality_refs.json'),
  areaPhotos: path.join(ROOT, 'harness', 'design', 'areas', 'current_photos.json'),
  // the owner's Watch Dogs 2 and GTA V frames (local, gitignored) and the shot list that numbers them
  games: path.join(ROOT, 'harness', 'design', 'reference', 'games'),
  shotList: path.join(ROOT, 'harness', 'design', 'reference', 'games', 'SHOT_LIST.md'),
  // the target board (P2-143): the signed (or default) frames per district and light, read first for a view's reference
  targetBoard: path.join(ROOT, 'harness', 'data', 'target_board.json'),
  reports: path.join(ROOT, 'harness', 'reports', 'benchmark'),
  builds: path.join(ROOT, 'harness', 'reports', 'benchmark', 'builds'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n'); };
const rel = (f) => path.relative(ROOT, f);

function opts(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') o.help = true;
    else if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else o._.push(a);
  }
  return o;
}

/** The flags of each command and how many plain words it takes (build <sha>, changed [<base>]). */
export const COMMANDS = {
  views: { flags: [], words: 0 }, refs: { flags: [], words: 0 }, rules: { flags: [], words: 0 },
  shoot: { flags: ['views', 'changed', 'build', 'run', 'life'], words: 0 },
  changed: { flags: ['shoot', 'run'], words: 1 },
  auto: { flags: ['run'], words: 0 }, sheet: { flags: ['run'], words: 0 },
  critic: { flags: ['run', 'size', 'builds', 'skip', 'tag', 'unscored'], words: 0 },
  score: { flags: ['run', 'file', 'check', 'by'], words: 0 },
  gaps: { flags: ['run', 'tasks', 'dry', 'max', 'top', 'phase'], words: 0 },
  build: { flags: [], words: 1, need: 1 },
  replay: { flags: ['shoot', 'plan', 'report', 'run', 'builds'], words: 0 },
  status: { flags: [], words: 0 },
};
/** The usage: the header lines of this file. */
export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 23).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
/** {exit, text} for a command line: 0 with the usage on --help or no command, 2 with the usage for an unknown command,
 * an unknown flag or a stray word, null to go on. */
export function checkArgs(cmd, o) {
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || o.help) return { exit: 0, text: usage() };
  const c = COMMANDS[cmd];
  if (!c) return { exit: 2, text: `benchmark: unknown command ${cmd}\n\n${usage()}` };
  const bad = Object.keys(o).filter((k) => k !== '_' && !c.flags.includes(k)).map((k) => `--${k}`);
  if (o._.length > c.words) bad.push(...o._.slice(c.words));
  if (bad.length) return { exit: 2, text: `benchmark: unknown for ${cmd}: ${bad.join(' ')}\n\n${usage()}` };
  if (c.need && o._.length < c.need) return { exit: 2, text: `benchmark: ${cmd} needs <sha>\n\n${usage()}` };
  return { exit: null };
}

const board = () => readJ(FILES.views, { views: [], classes: {} });
const shotRows = () => { try { return parseShotList(fs.readFileSync(FILES.shotList, 'utf8')); } catch { return []; } };
/** The owner's frames on disk now, by shot number (re-read on every call: a frame dropped in is picked up at once). */
const frames = () => { try { return framesByShot(fs.readdirSync(FILES.games)); } catch { return {}; } };
/** A view's reference frames with paths from the repo root: the target board's game frames of the view's area and light
 * first (signed ones first; P2-143), then the shot list frames of the view (refs.mjs). `abs` is where the file is on
 * this machine (game frames are local to the main checkout). */
export function refOf(view, fr = frames(), tb = readJ(FILES.targetBoard, null), root = ROOT) {
  const r = resolveGameRef(view, fr);
  const t = tb ? viewTargetFrames(view, tb, { exists: (f) => !!fileOn(root, f), shaOf: (f) => shaOn(root, f) }) : [];
  const own = r.frames.map((f) => ({ ...f, path: rel(path.join(FILES.games, f.file)) })).filter((f) => !t.some((x) => x.path === f.path));
  // a close view (d2, c1) keeps its own close shot frame in the sheet's reference slot: a street frame is no bar for a
  // door at 2 m; the target frame still comes with it (the brief names both)
  const close = ['d2', 'c1'].includes(view.tier) && own.length;
  const all = (close ? [...own, ...t] : [...t, ...own]).map((f) => ({ ...f, abs: fileOn(root, f.path) }));
  return { ...r, frames: all, target: t.length ? { entry: t[0].target.entry, light: t[0].target.light, frames: t.map((x) => ({ ...x.target, game: x.game, num: x.num })) } : null, status: t.length ? 'target board' : r.status };
}
const runDir = (run) => path.join(FILES.reports, run);
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
const latest = () => readJ(path.join(FILES.reports, 'latest.json'), null);
function pickRun(o) {
  if (o.run && o.run !== true) return String(o.run);
  const l = latest();
  if (l?.run) return l.run;
  throw new Error('no run: pass --run <name> (harness/reports/benchmark/<name>/)');
}
const runMeta = (run) => readJ(path.join(runDir(run), 'run.json'), null);
/** Shot key of a view in a build: the view id for the current build, <view>__<sha> for an old one. */
export const keyOf = (view, build) => (build ? `${view}__${build}` : view);
export const splitKey = (key) => { const m = /^(.*)__([0-9a-f]{7,})$/.exec(key); return m ? { view: m[1], build: m[2] } : { view: key, build: null }; };

/** The dated real photos of a view resolved to files: {reality, pick} from the reality refs, {area} the area board. */
export function resolveReal(view) {
  const refs = readJ(FILES.realityRefs, { refs: {} }).refs || {};
  const photos = readJ(FILES.areaPhotos, {});
  return (view.real || []).map((r) => {
    if (r.reality) {
      const x = (refs[r.reality] || [])[r.pick || 0];
      return x ? { file: x.file, date: x.date, title: x.title, source: `${x.author || ''} ${x.lic || ''}`.trim() } : { file: null, date: null, title: `no reality ref ${r.reality}`, source: '' };
    }
    if (r.area) {
      const list = photos[r.area] || [];
      const dates = list.map((p) => String(p.date || p.year || '')).filter(Boolean).sort();
      return { file: `harness/design/areas/${r.area}_board.jpg`, date: dates.length ? `${dates[0].slice(0, 7)} to ${dates.at(-1).slice(0, 7)}` : null, title: `${r.area} area board (dated current photos, P2-049)`, source: `${list.length} Commons photos` };
    }
    return r;
  });
}

function jobsFor(viewIds, build) {
  const data = board();
  const rj = readJ(FILES.realityJobs, null);
  return data.views.filter((v) => viewIds.includes(v.id)).map((v) => ({ ...jobOf(v, rj), key: keyOf(v.id, build) }));
}

/** An old build under harness/reports/benchmark/builds/<sha>/game: a kept play copy cloned, or git archive of the
 * commit; the current tile set and import cache cloned in (copy on write), then a headless import. */
export function prepareBuild(sha) {
  const dst = path.join(FILES.builds, sha, 'game');
  if (fs.existsSync(path.join(dst, 'project.godot')) && fs.existsSync(path.join(dst, '.godot'))) return dst;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const play = path.join(ROOT, 'harness', 'reports', 'play', sha, 'game');
  const run = (cmd, args, extra = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...extra }); if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${(r.stderr || '').slice(0, 300)}`); return r; };
  if (fs.existsSync(path.join(play, 'project.godot'))) run('cp', ['-cR', play, dst]);
  else {
    const tar = spawnSync('sh', ['-c', `git archive ${sha} game | tar -x -C "${path.dirname(dst)}"`], { cwd: ROOT, encoding: 'utf8' });
    if (tar.status !== 0) throw new Error(`git archive ${sha}: ${tar.stderr}`);
  }
  const tiles = path.join(dst, 'world', 'tiles');
  if (!fs.existsSync(path.join(tiles, 'index.json'))) { fs.rmSync(tiles, { recursive: true, force: true }); run('cp', ['-cR', path.join(ROOT, 'game', 'world', 'tiles'), tiles]); }
  if (!fs.existsSync(path.join(dst, '.godot'))) {
    const cache = fs.existsSync(path.join(ROOT, 'game', '.godot')) ? path.join(ROOT, 'game', '.godot') : null;
    if (cache) run('cp', ['-cR', cache, path.join(dst, '.godot')]);
  }
  const bin = run(process.execPath, [path.join(ROOT, 'harness', 'bin', 'godot.mjs'), 'path'], { cwd: ROOT }).stdout.trim();
  run(bin, ['--headless', '--path', dst, '--import'], { timeout: 600000 });
  return dst;
}

/** Shoots keys of one build into <run>/shots through verify (the heavy lock is verify's). life: the street's life on
 * (scenario benchmark_shots_life: traffic and people, P2-429). */
function shoot(run, viewIds, build, life = false) {
  const dir = runDir(run);
  const shots = path.join(dir, 'shots');
  fs.mkdirSync(shots, { recursive: true });
  const jobs = jobsFor(viewIds, build);
  writeJ(FILES.jobs, { _doc: 'Benchmark board shot jobs (written by node harness/bin/benchmark.mjs shoot from harness/data/benchmark.json; do not edit). Read by harness/verify/scripts/benchmark_shots.js.', run, build: build || null, jobs });
  const env = { ...process.env };
  if (build) env.HARNESS_GODOT_PROJECT = prepareBuild(build);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'verify.mjs'), '--only', life ? 'benchmark_shots_life' : 'benchmark_shots', '--no-build', '--no-checks', '--jobs', '1', '--shots', shots, '--report', path.join(dir, `shoot_${build || 'current'}.json`)], { cwd: ROOT, stdio: 'inherit', env });
  const meta = runMeta(run) || { run, created: new Date().toISOString(), builds: {} };
  meta.builds[build || 'current'] = [...new Set([...(meta.builds[build || 'current'] || []), ...viewIds])];
  meta.commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  writeJ(path.join(dir, 'run.json'), meta);
  return r.status ?? 1;
}

/** Every key of a run with its view. */
function runKeys(run) {
  const meta = runMeta(run);
  if (!meta) throw new Error(`no run ${run}`);
  const views = new Map(board().views.map((v) => [v.id, v]));
  const out = [];
  for (const [b, ids] of Object.entries(meta.builds)) for (const id of ids) if (views.has(id)) out.push({ key: keyOf(id, b === 'current' ? null : b), view: views.get(id), build: b === 'current' ? null : b });
  return out;
}

function gitChanged(base) {
  const a = spawnSync('git', ['diff', '--name-only', base], { cwd: ROOT, encoding: 'utf8' });
  if (a.status !== 0) throw new Error(`git diff ${base}: ${a.stderr}`);
  const u = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  return [...new Set([...a.stdout.split('\n'), ...u.stdout.split('\n')].filter(Boolean))];
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = opts(rest);
  const ca = checkArgs(cmd, o);
  if (ca.exit !== null) { console.log(ca.text); process.exit(ca.exit); }
  switch (cmd) {
    case 'views': {
      const data = board();
      const bad = checkViews(data);
      const by = {};
      for (const v of data.views) { by[v.class] ||= {}; by[v.class][v.tier] = (by[v.class][v.tier] || 0) + 1; }
      console.log(`benchmark views: ${data.views.length} in ${Object.keys(by).length} classes`);
      for (const [c, t] of Object.entries(by)) console.log(`  ${c.padEnd(11)} ${Object.entries(t).map(([k, n]) => `${k} ${n}`).join(', ')}`);
      const rj = readJ(FILES.realityJobs, null);
      for (const v of data.views) { try { jobOf(v, rj); } catch (e) { bad.push(e.message); } }
      bad.push(...checkShots(data.views, shotRows()));
      const fr = frames();
      const waiting = data.views.filter((v) => resolveGameRef(v, fr).status === WAITING).length;
      console.log(`reference frames: ${data.views.length - waiting} of ${data.views.length} views have an owner frame on disk; ${waiting} ${WAITING} (shot list numbers: benchmark.mjs refs)`);
      if (bad.length) { console.log(`problems:\n  ${bad.join('\n  ')}`); process.exit(1); }
      return;
    }
    case 'refs': {
      const data = board();
      const rows = shotRows();
      if (!rows.length) { console.log(`benchmark: no shot list at ${rel(FILES.shotList)}`); process.exit(1); }
      const r = refsReport(data.views, rows, frames());
      for (const x of r.shots) console.log(`${x.num.padEnd(4)}${x.part} ${(x.frames.length ? `${x.frames.length} frame${x.frames.length > 1 ? 's' : ''}` : WAITING).padEnd(30)} ${x.what.slice(0, 60).padEnd(60)} ${x.views.join(', ') || '(no view yet)'}`);
      console.log(`shot list: ${rows.length} shots, ${r.named} named by a board view, ${r.onDisk} with a frame on disk (${rel(FILES.games)}); ${r.viewsWaiting.length} of ${data.views.length} views ${WAITING}`);
      if (r.unused.length) console.log(`no board view yet for shots ${r.unused.join(', ')} (the target board, P2-143, adds them)`);
      if (r.stray.length) console.log(`frames whose number is not on the shot list: ${r.stray.join(', ')}`);
      return;
    }
    case 'rules': {
      const rules = boardRules(readJ(FILES.rules, { rules: [] }));
      const by = {};
      for (const r of rules) by[r.by || 'missing'] = (by[r.by || 'missing'] || 0) + 1;
      console.log(`board rules (harness/data/rules.json rows with a board entry): ${rules.length}`);
      for (const [k, n] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(14)} ${n}`);
      const no = rules.filter((r) => !r.by);
      if (no.length) console.log(`problems: rules with no by field: ${no.map((r) => r.id).join(', ')}`);
      const off = rules.filter((r) => r.by === 'not_board');
      console.log(`not enforced on the board (no picture or script checks them): ${off.length}`);
      for (const r of off) console.log(`  ${r.id.padEnd(20)} ${r.text.slice(0, 90)}  -> instead: ${r.instead || '?'}`);
      if (no.length) process.exit(1);
      return;
    }
    case 'shoot': {
      const data = board();
      let ids;
      if (o.views) ids = String(o.views).split(',');
      else if (o.changed) {
        const hit = changedViews(data, gitChanged(o.changed === true ? 'origin/main' : String(o.changed)));
        ids = [...hit.keys()];
        for (const [v, why] of hit) console.log(`  ${v}: ${why}`);
        if (!ids.length) { console.log('benchmark: no view touched by the changed files'); return; }
      } else ids = data.views.map((v) => v.id);
      const run = o.run && o.run !== true ? String(o.run) : stamp();
      const build = o.build && o.build !== true ? String(o.build) : null;
      console.log(`benchmark shoot: ${ids.length} views${build ? ` in build ${build}` : ''}${o.life ? ' with life on' : ''} -> ${rel(runDir(run))}`);
      process.exit(shoot(run, ids, build, !!o.life));
      return;
    }
    case 'auto': {
      const { runChecks } = await import('../../tools/benchmark/autocheck.mjs');
      const run = pickRun(o);
      const shots = path.join(runDir(run), 'shots');
      const out = {};
      let flags = 0;
      for (const k of runKeys(run)) {
        const h = hourOf(k.view);
        out[k.key] = await runChecks(k.view, { shot: path.join(shots, `${k.key}.png`), pairShot: path.join(shots, `${k.key}__b.png`), night: h >= 19.5 || h < 5.5, golden: h >= 17 && h < 19.5 });
        const bad = out[k.key].filter((c) => !c.ok);
        flags += bad.length;
        console.log(`${k.key.padEnd(34)} ${out[k.key].map((c) => `${c.ok ? 'ok' : 'FLAG'} ${c.check} ${c.value}`).join('  ')}`);
      }
      writeJ(path.join(runDir(run), 'auto.json'), out);
      console.log(`auto checks: ${flags} flags -> ${rel(path.join(runDir(run), 'auto.json'))}`);
      return;
    }
    case 'sheet': {
      const { viewSheet, contactBoard } = await import('../../tools/benchmark/sheet.mjs');
      const run = pickRun(o);
      const dir = runDir(run);
      const auto = readJ(path.join(dir, 'auto.json'), {});
      const scores = new Map((readJ(path.join(dir, 'scores.json'), { records: [] }).records || []).map((r) => [r.view, r]));
      const keys = runKeys(run);
      const fr = frames();
      for (const k of keys) {
        await viewSheet({ view: { ...k.view, real: resolveReal(k.view) }, ref: refOf(k.view, fr), shot: path.join(dir, 'shots', `${k.key}.png`), rec: scores.get(k.key) || null, checks: auto[k.key] || [], meta: { run, build: k.build, root: ROOT }, out: path.join(dir, 'sheets', `${k.key}.jpg`) });
      }
      const boardFile = await contactBoard({ views: keys.map((k) => ({ id: k.key })), shotOf: (id) => path.join(dir, 'shots', `${id}.png`), scoreOf: (id) => scores.get(id), checksOf: (id) => auto[id], title: `Benchmark board ${run}: ${keys.length} views (average on the board scorecard; FLAG = an auto check)`, out: path.join(dir, 'board.jpg') });
      writeJ(path.join(FILES.reports, 'latest.json'), { ...(latest()?.replay ? { replay: latest().replay } : {}), run, board: rel(boardFile), sheets: rel(path.join(dir, 'sheets')), views: keys.length, scored: scores.size, updated: new Date().toISOString() });
      console.log(`${keys.length} sheets -> ${rel(path.join(dir, 'sheets'))}; board ${rel(boardFile)}`);
      return;
    }
    case 'critic': {
      const run = pickRun(o);
      // --builds a,b: only the keys of those builds (current for the current build); --tag: a prefix for the brief names
      const onlyB = o.builds && o.builds !== true ? String(o.builds).split(',') : null;
      const skip = o.skip && o.skip !== true ? String(o.skip).split(',') : [];
      // --unscored: only the keys no critic has scored yet in this run
      const scored = o.unscored ? new Set((readJ(path.join(runDir(run), 'scores.json'), { records: [] }).records || []).map((r) => r.view)) : new Set();
      const keys = runKeys(run).filter((k) => (!onlyB || onlyB.includes(k.build || 'current')) && !skip.includes(k.key) && !skip.includes(k.view.id) && !scored.has(k.key));
      const tag = o.tag && o.tag !== true ? String(o.tag) : '';
      const groups = batches(keys.map((k) => k.key), keys.map((k) => ({ id: k.key, class: k.view.class })), Number(o.size || 15));
      const rules = boardRules(readJ(FILES.rules, { rules: [] }));
      const fr = frames();
      groups.forEach((g, i) => {
        const f = path.join(runDir(run), `critic_${tag}${i + 1}.md`);
        const ks = keys.filter((k) => g.includes(k.key)).map((k) => ({ ...k, ref: refOf(k.view, fr) }));
        fs.writeFileSync(f, criticBrief({ run, n: `${tag}${i + 1}`, total: groups.length, keys: ks, rules }));
        console.log(`batch ${i + 1}: ${g.length} views -> ${rel(f)}`);
      });
      console.log(`Spawn one critic agent (Sonnet) per batch with: "Read <brief> and do exactly what it says." Then: benchmark.mjs gaps --run ${run}`);
      return;
    }
    case 'score': {
      const run = pickRun(o);
      if (!o.file) throw new Error('score --file <critic json>');
      const recs = JSON.parse(fs.readFileSync(path.resolve(ROOT, String(o.file)), 'utf8'));
      const keys = new Set(runKeys(run).map((k) => k.key));
      const ruleIds = new Set(boardRules(readJ(FILES.rules, { rules: [] })).map((r) => r.id));
      const bad = (Array.isArray(recs) ? recs : []).flatMap((r) => checkRecord(r, keys, ruleIds));
      if (!Array.isArray(recs)) bad.push('the file must hold an array of records');
      if (bad.length) { console.log(`problems:\n  ${bad.join('\n  ')}`); process.exit(1); }
      // --check: validate only (critics run in parallel; the orchestrator imports their files one after another)
      if (o.check) { console.log(`ok: ${recs.length} records, no problems`); return; }
      const f = path.join(runDir(run), 'scores.json');
      const data = readJ(f, { records: [] });
      for (const r of recs) { const i = data.records.findIndex((x) => x.view === r.view); const rec = { ...r, by: o.by || 'critic', date: new Date().toISOString().slice(0, 10) }; if (i >= 0) data.records[i] = rec; else data.records.push(rec); }
      writeJ(f, data);
      console.log(`${recs.length} records -> ${rel(f)} (${data.records.length} of ${keys.size} views scored)`);
      return;
    }
    case 'gaps': {
      const run = pickRun(o);
      const dir = runDir(run);
      const keys = runKeys(run);
      const data = board();
      const gaps = rankGaps({ views: keys.map((k) => ({ ...k.view, id: k.key })), scores: readJ(path.join(dir, 'scores.json'), { records: [] }).records, auto: readJ(path.join(dir, 'auto.json'), {}), classes: data.classes });
      writeJ(path.join(dir, 'gaps.json'), { run, ranked: gaps });
      console.log(`ranked gaps (${gaps.length} of ${keys.length} views under the bar or flagged) -> ${rel(path.join(dir, 'gaps.json'))}`);
      for (const g of gaps.slice(0, Number(o.top || 15))) console.log(`${String(g.weight).padStart(5)}  ${g.view.padEnd(34)} ${g.average ?? '  - '}  ${[...g.findings.filter((f) => f.severity === 'blocker').map((f) => f.note), ...g.auto].slice(0, 1).join('').slice(0, 110)}`);
      const l = latest();
      if (l?.run === run) writeJ(path.join(FILES.reports, 'latest.json'), { ...l, gaps: gaps.slice(0, 10).map((g) => ({ view: g.view, weight: g.weight, average: g.average, top: g.findings[0]?.note || g.auto[0] || g.summary })) });
      if (o.tasks) {
        const phase = o.phase || 'P2';
        const drafts = taskDrafts(gaps, { phase, run, max: Number(o.max || 5) });
        for (const d of drafts) {
          const args = ['add', '--phase', d.phase, '--title', d.title, '--desc', d.desc, '--accept', d.accept.join('|'), '--agent', d.agent, '--priority', String(d.priority), '--kind', d.kind];
          if (o.dry) { console.log(`DRY task.mjs ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`); continue; }
          const r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'task.mjs'), ...args], { cwd: ROOT, encoding: 'utf8' });
          console.log((r.stdout || r.stderr).trim());
        }
      }
      return;
    }
    case 'changed': {
      const files = gitChanged(o._[0] || 'origin/main');
      const hit = changedViews(board(), files);
      console.log(`${files.length} changed files touch ${hit.size} views`);
      for (const [v, why] of hit) console.log(`  ${v}: ${why}`);
      if (!hit.size) return;
      if (!o.shoot) { console.log(`shoot them, check them and make their sheets: node harness/bin/benchmark.mjs changed ${o._[0] || 'origin/main'} --shoot`); return; }
      // the verifier's board views of a look task (BENCHMARK.md "Cadence"): shoot, auto checks, sheets, in one command
      const run = o.run && o.run !== true ? String(o.run) : `changed_${stamp()}`;
      const st = shoot(run, [...hit.keys()], null);
      if (st) { console.log(`benchmark: the shoot failed (exit ${st}); see ${rel(path.join(runDir(run), 'shoot_current.json'))}`); process.exit(st); }
      const self = fileURLToPath(import.meta.url);
      for (const c of ['auto', 'sheet']) {
        const r = spawnSync(process.execPath, [self, c, '--run', run], { cwd: ROOT, stdio: 'inherit' });
        if (r.status) process.exit(r.status);
      }
      console.log(`read these board sheets (about 1600 px each):\n${[...hit.keys()].map((v) => `  ${rel(path.join(runDir(run), 'sheets', `${v}.jpg`))}`).join('\n')}`);
      return;
    }
    case 'build': {
      const sha = o._[0];
      if (!sha) throw new Error('build <sha>');
      console.log(rel(prepareBuild(sha)));
      return;
    }
    case 'replay': {
      const c0 = readJ(FILES.complaints, { complaints: [] });
      // reel complaints and complaints with no kept build are not board replays (the complaint ledger, P2-133)
      const c = { ...c0, complaints: (c0.complaints || []).filter((x) => x.build && (x.views || []).length) };
      if (o.shoot || o.plan) {
        // per build, the views its complaints name; a view named by complaints of two builds is shot in both
        const plan = {};
        const only = o.builds && o.builds !== true ? String(o.builds).split(',') : null;
        for (const x of c.complaints) if (!only || only.includes(x.build)) for (const v of x.views) (plan[x.build] ||= new Set()).add(v);
        const run = o.run && o.run !== true ? String(o.run) : `replay_${stamp()}`;
        for (const [b, ids] of Object.entries(plan)) console.log(`build ${b}: ${ids.size} views (${[...ids].join(', ')})`);
        if (o.plan) return;
        let status = 0;
        for (const [b, ids] of Object.entries(plan)) { const s = shoot(run, [...ids], b); if (s) { status = s; console.log(`benchmark: build ${b} shoot failed (exit ${s}); the other builds still run`); } }
        console.log(`replay shots -> ${rel(runDir(run))}. Next: benchmark.mjs auto, sheet, critic --run ${run}; the critics score; then replay --report --run ${run}`);
        process.exit(status);
      }
      const run = pickRun(o);
      const dir = runDir(run);
      const scores = (readJ(path.join(dir, 'scores.json'), { records: [] }).records || []);
      const auto = readJ(path.join(dir, 'auto.json'), {});
      // complaint views are matched in the complaint's own build
      const res = c.complaints.map((x) => {
        const keyed = { ...x, views: x.views.map((v) => keyOf(v, x.build)) };
        const [m] = replayMatch({ complaints: [keyed], scores, auto });
        return { ...m, build: x.build, fixed: x.fixed, note: x.note || null };
      });
      const caught = res.filter((r) => r.caught).length;
      writeJ(path.join(dir, 'replay.json'), { run, date: new Date().toISOString().slice(0, 10), complaints: res.length, caught, missed: res.filter((r) => !r.caught).map((r) => r.id), results: res, notViews: c.notViews || [] });
      for (const r of res) console.log(`${r.caught ? 'CAUGHT' : 'MISSED'}  ${r.id.padEnd(22)} ${r.caught ? r.hits.map((h) => `${splitKey(h.view).view} (${h.by})`).slice(0, 2).join('; ') : r.scoreOnly ? `score only: ${r.scoreOnly.view} ${r.scoreOnly.lines.join(', ')}` : 'not flagged'}`);
      console.log(`replay: ${caught} of ${res.length} owner complaints flagged without being told -> ${rel(path.join(dir, 'replay.json'))}`);
      const l = latest();
      writeJ(path.join(FILES.reports, 'latest.json'), { ...(l || {}), replay: { run, caught, complaints: res.length, file: rel(path.join(dir, 'replay.json')) } });
      process.exit(caught === res.length ? 0 : 1);
      return;
    }
    case 'status': {
      const l = latest();
      if (!l) { console.log('no benchmark run yet: node harness/bin/benchmark.mjs shoot'); return; }
      console.log(JSON.stringify(l, null, 1));
      return;
    }
    default:
      console.log(usage());
  }
}

export { HOURS };
// realpath: a copy under a symlinked folder (macOS /var is /private/var) still runs its main
if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) main().catch((e) => { console.log(`benchmark: ${e.message}`); process.exit(1); });
