#!/usr/bin/env node
// Benchmark board (P2-084, harness/design/BENCHMARK.md): fixed views by asset class at 2, 15 and 60 m (and 1 to 3 m and
// 10 m for landmarks), each beside a dated real photo and a Watch Dogs 2 or GTA V frame, shot by script (no AI), one
// critic agent per batch on the single scorecard, ranked gaps, and the safeguard replay on the builds before the
// owner's fixes. The view-level layer over the reality match (harness/bin/reality.mjs); shares its sheet code and lines.
//   node harness/bin/benchmark.mjs views                         list and check the views (harness/data/benchmark.json)
//   node harness/bin/benchmark.mjs shoot [--views a,b | --changed [<base>]] [--build <sha>] [--run <name>]
//                                                                shoot (off screen, verify --only benchmark_shots)
//   node harness/bin/benchmark.mjs auto [--run <name>]           the scripted image checks -> <run>/auto.json
//   node harness/bin/benchmark.mjs sheet [--run <name>]          per view sheets and the contact board (the dashboard)
//   node harness/bin/benchmark.mjs critic [--run <name>] [--size 15] [--builds a,b] [--tag x] [--unscored]   one brief per batch, one critic each
//   node harness/bin/benchmark.mjs score --run <name> --file <json> [--check]   import a critic's records (--check: validate only)
//   node harness/bin/benchmark.mjs gaps [--run <name>] [--tasks [--dry]] [--max 5]   ranked gaps; --tasks adds tasks
//   node harness/bin/benchmark.mjs changed [<base>]              the views the changed files touch (default origin/main)
//   node harness/bin/benchmark.mjs build <sha>                   an old build for the replay (current tiles cloned in)
//   node harness/bin/benchmark.mjs replay --shoot [--run <name>] [--builds a,b] | --report --run <name>   the safeguard replay
//   node harness/bin/benchmark.mjs status                        the latest run
// Runs live in harness/reports/benchmark/<run>/ (shots/, sheets/, board.jpg, auto.json, scores.json, gaps.json,
// replay.json); harness/reports/benchmark/latest.json points at the newest finished one.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { boardRules } from './rules_lib.mjs';
import { jobOf, checkViews, checkRecord, rankGaps, changedViews, batches, replayMatch, taskDrafts, LINES, LINE_TEXT, hourOf, HOURS } from '../../tools/benchmark/board.mjs';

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
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else o._.push(a);
  }
  return o;
}

const board = () => readJ(FILES.views, { views: [], classes: {} });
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

/** Shoots keys of one build into <run>/shots through verify (the heavy lock is verify's). */
function shoot(run, viewIds, build) {
  const dir = runDir(run);
  const shots = path.join(dir, 'shots');
  fs.mkdirSync(shots, { recursive: true });
  const jobs = jobsFor(viewIds, build);
  writeJ(FILES.jobs, { _doc: 'Benchmark board shot jobs (written by node harness/bin/benchmark.mjs shoot from harness/data/benchmark.json; do not edit). Read by harness/verify/scripts/benchmark_shots.js.', run, build: build || null, jobs });
  const env = { ...process.env };
  if (build) env.HARNESS_GODOT_PROJECT = prepareBuild(build);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'verify.mjs'), '--only', 'benchmark_shots', '--no-build', '--no-checks', '--jobs', '1', '--shots', shots, '--report', path.join(dir, `shoot_${build || 'current'}.json`)], { cwd: ROOT, stdio: 'inherit', env });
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

function criticBrief(run, n, keys, total) {
  const rules = boardRules(readJ(FILES.rules, { rules: [] }));
  const byLine = Object.fromEntries(LINES.map((l) => [l, rules.filter((r) => r.line === l && r.by !== 'not_board' && r.by !== 'view')]));
  const sheets = keys.map((k) => `- ${k.key}: ${rel(path.join(runDir(run), 'sheets', `${k.key}.jpg`))} (${k.view.class}, ${k.view.tier}, ${k.view.time || 'day'}: ${k.view.what})`);
  return `# Benchmark board critic, run ${run}, batch ${n} of ${total}

You are the look critic of the benchmark board (harness/design/BENCHMARK.md). Judge each view below on its sheet: the
game shot (left, large), the dated real photo of the place or object (top right) and, when present, a Watch Dogs 2 or
GTA V frame (bottom right). Read each sheet (Read the jpg; each is about 1600 px). Judge only what you see. Be strict
and specific: the bar is "would this frame sit next to a Watch Dogs 2 or GTA V frame of the same kind without looking
cheap?", in the signed stylised look (simplified and warm, not photoreal), matched to the real place in the photo.

Score each view 0 to 10 in halves on every line of the scorecard. 8 is the bar; under 6 is a fail.
${LINES.map((l) => `- ${l} (${LINE_TEXT[l]}):\n${byLine[l].map((r) => `  - ${r.text}`).join('\n')}`).join('\n')}

For every line under 8 write at least one finding: what exactly is wrong, where in the frame, in plain words (name the
thing: "the bushes hover 20 cm over the median soil", not "placement could improve"). Severity: blocker (emptiness,
anything broken or illogical, anything the rules above name), gap (clearly under the bar), polish (only in a view the player cannot reach, VERIFY.md "Severity rule").

Views (${keys.length}):
${sheets.join('\n')}

Write your result as one JSON file, ${rel(path.join(runDir(run), `critic_${n}.json`))}: an array with one record per view:
{"view": "<key as listed>", "scores": {${LINES.map((l) => `"${l}": n`).join(', ')}}, "findings": [{"line": "<line>", "severity": "blocker|gap|polish", "note": "..."}], "summary": "one line"}
Then run: node harness/bin/benchmark.mjs score --run ${run} --check --file ${rel(path.join(runDir(run), `critic_${n}.json`))}
and fix the file until that command prints no problems (the orchestrator imports it without --check). Do not read other files of the repo except the sheets listed
here and harness/design/STYLE_BIBLE.md if you need the signed look. Reply with one line per view: key, average, the
worst finding.
`;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = opts(rest);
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
      const missing = data.views.filter((v) => !v.gameRef?.file || !fs.existsSync(path.join(ROOT, v.gameRef.file))).length;
      console.log(`reference frames on disk: ${data.views.length - missing} of ${data.views.length} (local, gitignored: harness/design/reference/games/)`);
      if (bad.length) { console.log(`problems:\n  ${bad.join('\n  ')}`); process.exit(1); }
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
      console.log(`benchmark shoot: ${ids.length} views${build ? ` in build ${build}` : ''} -> ${rel(runDir(run))}`);
      process.exit(shoot(run, ids, build));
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
      for (const k of keys) {
        await viewSheet({ view: { ...k.view, real: resolveReal(k.view) }, shot: path.join(dir, 'shots', `${k.key}.png`), rec: scores.get(k.key) || null, checks: auto[k.key] || [], meta: { run, build: k.build, root: ROOT }, out: path.join(dir, 'sheets', `${k.key}.jpg`) });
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
      groups.forEach((g, i) => {
        const f = path.join(runDir(run), `critic_${tag}${i + 1}.md`);
        fs.writeFileSync(f, criticBrief(run, `${tag}${i + 1}`, keys.filter((k) => g.includes(k.key)), groups.length));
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
      const bad = (Array.isArray(recs) ? recs : []).flatMap((r) => checkRecord(r, keys));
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
      if (hit.size) console.log(`shoot them: node harness/bin/benchmark.mjs shoot --views ${[...hit.keys()].join(',')}`);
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
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 19).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

export { HOURS };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(`benchmark: ${e.message}`); process.exit(1); });
