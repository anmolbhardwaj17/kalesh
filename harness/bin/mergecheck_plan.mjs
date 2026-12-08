// The plan of `npm run check:merge` (P2-1080): which typecheck parts, vitest files, Godot suites and smoke scenarios a set
// of changed files needs. Pure logic over an index the caller builds (mergecheck.mjs reads git and the files), so
// mergecheck.test.mjs covers every rule without a game or a repo. The rules are in harness/verify/merge_check.json "_doc".
import path from 'node:path';
import { areasFor, pickQuick } from './quickset.mjs';

/** A repo-path glob (`*` within a folder, `**` across folders) as a RegExp. */
export function globRe(glob) {
  let s = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { s += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') s += '[^/]*';
    else if (c === '?') s += '[^/]';
    else s += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${s}$`);
}

/** A file name or path as a whole word in a test's text: `lib.mjs` matches './lib.mjs', not 'refine_lib.mjs'. */
export const names = (needle) => new RegExp(`(^|[^\\w.-])${needle.replace(/[.+^${}()|[\]\\*?]/g, '\\$&')}(?![\\w])`);

const CODE = /\.(ts|mts|mjs|js)$/;
const VITEST_TEST = /\.test\.(ts|mts|mjs|js)$/;
const GODOT_SUITE = /^game\/tests\/(test_[^/]+\.gd)$/;

/** Test files that import `file` through at most `depth` import steps: Map test -> steps (1 = imports it directly). */
export function relatedTests(file, importers, testSet, depth = 4) {
  const out = new Map();
  if (!importers) return out;
  let front = [file];
  const seen = new Set(front);
  for (let d = 1; d <= depth && front.length; d++) {
    const next = [];
    for (const m of front) {
      for (const imp of importers.get(m) || []) {
        if (seen.has(imp)) continue;
        seen.add(imp);
        if (testSet.has(imp)) out.set(imp, d);
        else next.push(imp);
      }
    }
    front = next;
  }
  return out;
}

/** True for a changed file the check ignores (state, reports, proof outputs). */
export function ignored(file, cfg) {
  return (cfg.ignore || []).some((p) => file.startsWith(p));
}

/**
 * @param {object} o
 * @param {object} o.cfg               merge_check.json
 * @param {string[]} o.changed         changed files, repo relative
 * @param {object} o.index
 * @param {string[]} o.index.vitestTests          every vitest test file (repo relative)
 * @param {(file: string) => string} o.index.testText   the text of a vitest test file
 * @param {{name: string, text: string}[]} o.index.suites  the Godot suites in SUITES order (name = file name)
 * @param {(file: string) => string|null} [o.index.classOf] the class_name of a game .gd file
 * @param {object} [o.smokeIndex]       { quick, all, timings, changedScenarios } for the quick.json extras
 */
export function planMerge({ cfg, changed, index, smokeIndex = null }) {
  const areas = cfg.areas || [];
  const ownMax = Number.isFinite(cfg.ownFolderMax) ? cfg.ownFolderMax : 20;
  const vitestSet = new Set(index.vitestTests);
  const suiteNames = new Set(index.suites.map((s) => s.name));
  const files = [];
  const related = new Set();
  const vitest = new Map(); // test file -> {tier, why}: 0 changed, 1 sibling, 2 area, 3 imports it, 4 names it or own folder, 5+ imports it through others
  const godot = new Map(); // suite -> {rank, why}
  const smokeFiles = [];
  const areaScenarios = [];
  const notes = [];
  let gameChanged = false;
  const addTest = (t, why, tier) => {
    if (!vitestSet.has(t)) return;
    const c = vitest.get(t);
    if (!c || tier < c.tier) vitest.set(t, { tier, why });
  };
  const addSuite = (s, rank, why) => {
    if (!suiteNames.has(s)) { notes.push(`godot suite ${s} (${why}) is not in run_tests.gd SUITES`); return; }
    const c = godot.get(s);
    if (!c || rank < c.rank) godot.set(s, { rank, why });
  };
  const naming = (needle) => { const re = names(needle); return index.vitestTests.filter((t) => re.test(index.testText(t))); };

  for (const f of changed) {
    if (ignored(f, cfg)) { files.push({ file: f, how: 'ignored (state, reports or proof output)', ignored: true }); continue; }
    const how = [];
    const hit = areasFor(f, areas);
    let mapped = hit.length > 0;
    for (const a of hit) {
      for (const g of a.vitest || []) {
        const re = globRe(g);
        const ts = index.vitestTests.filter((t) => re.test(t));
        if (!ts.length) notes.push(`area ${a.path}: vitest ${g} matches no test file`);
        for (const t of ts) addTest(t, `area ${a.path}`, 2);
      }
      for (const s of a.godot || []) addSuite(s, 1, `area ${a.path}`);
      for (const s of a.scenarios || []) areaScenarios.push({ name: s, spec: a.path.length, why: `${f} (area ${a.path})` });
      if (a.smoke) smokeFiles.push(f);
    }
    if (hit.length) how.push(`area ${hit.map((a) => a.path).join(', ')}`);
    const inGame = f.startsWith('game/');
    if (inGame) gameChanged = true;
    if (inGame && !f.startsWith('game/tests/')) smokeFiles.push(f);
    const suite = f.match(GODOT_SUITE);
    if (suite) { addSuite(suite[1], 0, 'changed suite'); how.push('changed suite'); mapped = true; }
    if (VITEST_TEST.test(f)) { addTest(f, 'changed test', 0); how.push('changed test'); mapped = true; }
    else if (CODE.test(f) && !inGame) {
      related.add(f);
      const stem = f.replace(CODE, '');
      const sib = ['.test.mjs', '.test.ts', '.test.mts', '.test.js'].map((x) => stem + x).find((t) => vitestSet.has(t));
      if (sib) { addTest(sib, 'sibling test', 1); how.push(`sibling ${path.basename(sib)}`); mapped = true; }
      // related: the tests that import it, directly or through other modules (the import graph vitest related walks)
      const rel = relatedTests(f, index.importers, vitestSet, cfg.relatedDepth || 4);
      for (const [t, d] of rel) addTest(t, d === 1 ? `imports ${path.basename(f)}` : `imports ${path.basename(f)} (${d} steps)`, d === 1 ? 3 : 4 + d);
      how.push(`related ${rel.size} tests`);
    }
    if (inGame && !suite) {
      // the GDScript side of `related`: suites that load the file by its res:// path or use its class_name
      const res = `res://${f.slice('game/'.length)}`;
      const cls = index.classOf ? index.classOf(f) : null;
      const clsRe = cls ? new RegExp(`\\b${cls}\\b`) : null;
      const refs = index.suites.filter((s) => s.text.includes(res) || (clsRe && clsRe.test(s.text))).map((s) => s.name);
      for (const s of refs) addSuite(s, 2, `names ${path.basename(f)}`);
      if (refs.length) { how.push(`${refs.length} suites name it`); mapped = true; }
    }
    if (!mapped) {
      // no area, no sibling test, nothing names it: the tests of its own folder, and the tests that name its repo path
      const dir = path.posix.dirname(f);
      let own = index.vitestTests.filter((t) => path.posix.dirname(t) === dir);
      const many = own.length > ownMax;
      if (many) { const re = names(path.basename(f)); own = own.filter((t) => re.test(index.testText(t))); }
      for (const t of own) addTest(t, `own folder ${dir}`, 4);
      const named = naming(f).filter((t) => !own.includes(t));
      for (const t of named) addTest(t, `names ${f}`, 4);
      let gd = [];
      if (inGame) {
        const resDir = `res://${dir.slice('game/'.length)}/`;
        gd = index.suites.filter((s) => s.text.includes(resDir)).map((s) => s.name);
        for (const s of gd) addSuite(s, 3, `own folder ${dir}`);
      }
      const parts = [`${own.length} vitest of its own folder ${dir}${many ? ` (the folder has over ${ownMax}: only those naming ${path.basename(f)})` : ''}`];
      if (named.length) parts.push(`${named.length} more naming its path`);
      if (inGame) parts.push(`${gd.length} godot suites loading from ${dir}`);
      how.push(`no mapping: ${parts.join(', ')}; never the full suite`);
    }
    files.push({ file: f, how: how.join('; ') || 'nothing to run' });
  }

  // Godot: changed suites, then area suites, then suites naming the file, then own-folder suites; capped
  const maxSuites = Number.isFinite(cfg.maxGodotSuites) ? cfg.maxGodotSuites : 10;
  const order = index.suites.map((s) => s.name);
  const rankedSuites = [...godot.entries()].sort((a, b) => a[1].rank - b[1].rank || order.indexOf(a[0]) - order.indexOf(b[0]));
  const suites = rankedSuites.slice(0, maxSuites).map(([name, v]) => ({ name, why: v.why }));
  const suitesCapped = rankedSuites.slice(maxSuites).map(([name]) => name);

  // vitest: ranked by tier, then the faster first; a changed test always runs, the rest within the count and time caps
  const times = index.times || {};
  const maxFiles = Number.isFinite(cfg.maxVitestFiles) ? cfg.maxVitestFiles : 30;
  const budget = Number.isFinite(cfg.vitestBudgetSec) ? cfg.vitestBudgetSec : 240;
  const guess = Number.isFinite(cfg.vitestGuessSec) ? cfg.vitestGuessSec : 8;
  const workers = Number.isFinite(cfg.vitestWorkers) ? cfg.vitestWorkers : 3;
  const sec = (t) => (Number.isFinite(times[t]) ? times[t] : guess);
  const rankedTests = [...vitest.entries()].sort((a, b) => a[1].tier - b[1].tier || sec(a[0]) - sec(b[0]) || a[0].localeCompare(b[0]));
  const tests = [];
  const testsCapped = [];
  let estSec = 0;
  for (const [file, v] of rankedTests) {
    const add = sec(file) / workers;
    if (v.tier > 0 && (tests.length >= maxFiles || estSec + add > budget)) { testsCapped.push(file); continue; }
    tests.push({ file, why: v.why, sec: Number.isFinite(times[file]) ? times[file] : null });
    estSec += add;
  }

  const smoke = smokeFiles.length ? pickSmoke({ cfg, smokeFiles, areaScenarios, smokeIndex }) : null;
  return {
    files,
    typecheck: { tsc: true, godotParse: gameChanged },
    vitest: { related: [...related], tests, capped: testsCapped, estSec: Math.round(estSec) },
    godot: { suites, capped: suitesCapped },
    smoke,
    notes: [...new Set(notes)],
  };
}

/** boot_title and hooks_contract plus at most smoke.maxExtras: area scenarios first, then quick.json's, no perf ones. */
export function pickSmoke({ cfg, smokeFiles, areaScenarios, smokeIndex }) {
  const sc = cfg.smoke || {};
  const core = sc.core || ['boot_title', 'hooks_contract'];
  const max = Number.isFinite(sc.maxExtras) ? sc.maxExtras : 2;
  const maxMs = (Number.isFinite(sc.maxScenarioSec) ? sc.maxScenarioSec : 120) * 1000;
  const all = smokeIndex?.all || [];
  const byName = new Map(all.map((s) => [s.name, s]));
  const timings = smokeIndex?.timings || {};
  const skipped = [];
  const extras = [];
  const ok = (name, why) => {
    if (core.includes(name) || extras.some((e) => e.name === name)) return false;
    const s = byName.get(name);
    if (all.length && !s) { skipped.push(`${name} (no such scenario)`); return false; }
    if (s?.perf) { skipped.push(`${name} (perf: window only)`); return false; }
    if (s?.allOnly && s.quickMapped !== true) { skipped.push(`${name} (allOnly: window and gates)`); return false; }
    if ((timings[name] || 0) > maxMs) { skipped.push(`${name} (last ${Math.round(timings[name] / 1000)} s, over ${maxMs / 1000} s)`); return false; }
    return true;
  };
  for (const a of [...areaScenarios].sort((x, y) => y.spec - x.spec)) {
    if (extras.length >= max) break;
    if (ok(a.name, a.why)) extras.push({ name: a.name, why: a.why });
  }
  if (extras.length < max && smokeIndex?.quick) {
    const list = all.filter((s) => (!s.allOnly || s.quickMapped === true) && !core.includes(s.name));
    const r = pickQuick({ quick: { ...smokeIndex.quick, core: [] }, all, list, changed: smokeFiles, changedScenarios: smokeIndex.changedScenarios || [], timings, maxExtras: 1000 });
    for (const e of r.extras) {
      if (extras.length >= max) break;
      if (ok(e.name, e.why)) extras.push({ name: e.name, why: `${e.why} (quick.json)` });
    }
  }
  return { scenarios: [...core, ...extras.map((e) => e.name)], extras, skipped, files: smokeFiles.length };
}

/** The plan as printed lines. */
export function describePlan(plan, { changedFrom }) {
  const L = [`merge check plan: ${plan.files.length} changed files (${changedFrom})`];
  const skip = plan.files.filter((f) => f.ignored);
  for (const f of plan.files) if (!f.ignored) L.push(`  ${f.file}: ${f.how}`);
  if (skip.length) L.push(`  ${skip.length} more ignored (state, reports or proof output): ${skip.slice(0, 3).map((f) => f.file).join(', ')}${skip.length > 3 ? ', ...' : ''}`);
  L.push(`typecheck: tsc (game and tools)${plan.typecheck.godotParse ? ' + godot parse (a game/ file changed)' : '; no godot parse (no game/ file changed)'}`);
  const v = plan.vitest;
  if (!v.tests.length) L.push(`vitest: nothing to run${v.capped.length ? ` (${v.capped.length} skipped by the cap)` : ''}`);
  else {
    L.push(`vitest: ${v.tests.length} test files, about ${v.estSec} s (${v.related.length} changed modules walked through the import graph)`);
    for (const t of v.tests) L.push(`  ${t.file} (${t.why}${t.sec != null ? `, last ${t.sec} s` : ''})`);
    if (v.capped.length) L.push(`  skipped by the cap (${v.capped.length}, the window runs them): ${v.capped.slice(0, 8).join(' ')}${v.capped.length > 8 ? ' ...' : ''}`);
  }
  const g = plan.godot;
  if (!g.suites.length) L.push('godot suites: none');
  else L.push(`godot suites (${g.suites.length}): ${g.suites.map((s) => `${s.name} (${s.why})`).join(', ')}`);
  if (g.capped.length) L.push(`  skipped by the cap: ${g.capped.join(' ')}`);
  if (!plan.smoke) L.push('smoke: none (no game/ file and no smoke area changed: no game starts)');
  else {
    L.push(`smoke: verify --only ${plan.smoke.scenarios.join(',')} --no-checks (from ${plan.smoke.files} files)`);
    for (const e of plan.smoke.extras) L.push(`  + ${e.name}: ${e.why}`);
    if (plan.smoke.skipped.length) L.push(`  not taken: ${plan.smoke.skipped.join(', ')}`);
  }
  for (const n of plan.notes) L.push(`note: ${n}`);
  return L;
}
