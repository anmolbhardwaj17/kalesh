// Performance budgets, read from harness/verify/perf_budgets.json (Phase 0 style discovery measures a baseline on the target
// machine and writes the numbers there; the owner signs them off with the style). verify.mjs judges every perf window and
// every page load against them; lookproof.mjs --perf writes a before and after table with the same numbers.
//
// File format (every key optional; missing keys fall back to DEFAULTS):
//   {
//     "status": "draft" | "signed",          signed = agreed in Phase 0 (decisions.md has the quote)
//     "target": "M1 MacBook Air, 1080p, medium preset",
//     "windowMs": 3000,                      length of one perf window (debug.perf(ms))
//     "frameMs": { "warn": 16.6, "fail": 22 },   p95 frame time (the larger of CPU and GPU, perfgate.mjs)
//     "fpsFloor": 45,                        average fps under this fails
//     "loadMs": { "warn": 4000, "fail": 12000 },  page open to window.__game.ready
//     "presets": {                           per quality preset (scenario `quality`), "default" for scenarios without one
//       "default": { "drawCalls": { "warn": 300, "fail": 600 }, "triangles": { "warn": 500000, "fail": 1500000 }, "gpuMB": { "warn": 256, "fail": 512 } }
//     }
//   }
//     "scenes": {                            per scene KIND: the draw call, triangle and video memory budgets
//       "look": { "drawCalls": {...}, "triangles": {...}, "gpuMB": {...} },   stand-in look scenes, lookproof sets (the default kind)
//       "city": { "drawCalls": {...}, ... }                                    streamed city scenes (real tiles, crowds, traffic)
//     }
// A scenario (`scene: "city"`) or a lookproof run (`--scene-kind city`) names its kind; none means "look". The kind's block
// replaces the preset's limits for the keys it carries (a city scene needs no copy of the block in its own `budget`). Frame time,
// fps floor and load do not depend on the kind. SCENE_KINDS lists the kinds.
// A scenario may carry its own `budget` object with the same keys (frameMs, fpsFloor, loadMs, drawCalls, triangles, gpuMB)
// to tighten or loosen one number for that scene; say why in its `_note`.
// Software GL (no GPU) never judges frame time or fps: the numbers mean nothing there.
// P2-309: the timed lines (load time, frame time with its fps floor) depend on what else runs on the machine. Passed a
// perf window verdict (`windows.load`, `windows.frame`: perfwindow.mjs windowVerdict, {clean, loadMax, limit, reasons})
// that is not clean, a timed line over its fail budget is not judged: it goes to `unjudged` and prints as a WARN with the
// load, never to `fails`. Counts (draw calls, triangles, GPU memory) do not change with the load and are always judged.
// P2-1189: a perf block that carries drawCalls3d (main viewport visible plus shadow) has its 3D calls judged against the
// scene kind's drawCalls line and its canvasDrawCalls (the HUD) against the top-level "canvasDrawCalls" block (a scenario
// `budget.canvasDrawCalls` overrides it); an older perf with only the total `drawCalls` is judged on the total as before.
//
// Usage: node harness/bin/perfbudget.mjs [--perf <file.json>] [--scenario <name>] [--scene-kind look|city] [--help]
//   no --perf: prints the draw call limits of the scene kind (3D and HUD canvas).
//   --perf: judges a perf block, or the perf of one scenario of a verify report (harness/reports/verify-*.json, --scenario
//   picks it, else the first with a perf), and prints the draw call line, fails and warnings; exits 1 on a fail.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, readJSON, config } from './lib.mjs';
import { frameTimeGate, drawCallsText } from './perfgate.mjs';

export const SCENE_KINDS = ['look', 'city'];
export const DEFAULT_SCENE_KIND = 'look';
const SCENE_KEYS = ['drawCalls', 'triangles', 'gpuMB'];

export const DEFAULTS = {
  status: 'default',
  windowMs: 3000,
  frameMs: { warn: 16.6, fail: 22 },
  fpsFloor: 45,
  loadMs: { warn: 5000, fail: 15000 },
  presets: { default: { drawCalls: { warn: 400, fail: 1000 }, triangles: { warn: 750000, fail: 2000000 }, gpuMB: { warn: 384, fail: 768 } } },
  canvasDrawCalls: { warn: 150, fail: 250 },
};

/** The budgets with defaults filled in, plus `gateOpts` for perfgate.frameTimeGate and `source` for the report. */
export function loadBudgets(file = path.join(ROOT, config().perfBudgetsFile || 'harness/verify/perf_budgets.json')) {
  const raw = readJSON(file, null);
  return normalize(raw, raw ? path.relative(ROOT, file) : 'built-in defaults (no perf_budgets.json)');
}

export function normalize(raw, source = 'inline') {
  const b = { ...DEFAULTS, ...(raw || {}) };
  b.frameMs = { ...DEFAULTS.frameMs, ...(raw?.frameMs || {}) };
  b.loadMs = { ...DEFAULTS.loadMs, ...(raw?.loadMs || {}) };
  b.presets = { ...DEFAULTS.presets, ...(raw?.presets || {}) };
  b.scenes = raw?.scenes && typeof raw.scenes === 'object' ? raw.scenes : {};
  const canvas = raw?.canvasDrawCalls;
  b.canvasDrawCalls = canvas && typeof canvas === 'object' ? { warn: canvas.warn, fail: canvas.fail } : { ...DEFAULTS.canvasDrawCalls };
  b.frameMsWarn = b.frameMs.warn;
  b.frameMsFail = b.frameMs.fail;
  b.gateOpts = { warnMs: b.frameMs.warn, failMs: b.frameMs.fail, fpsFloor: b.fpsFloor };
  b.source = `${source}${b.status ? ` (${b.status})` : ''}`;
  return b;
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * The scene kind to judge with: an explicit `sceneKind`, else the scenario's `scene`, else "look". Returns { kind, unknown }
 * (an unknown name is judged as look and reported as a warning).
 */
export function resolveSceneKind(sceneKind, scenario) {
  const asked = sceneKind ?? scenario?.scene ?? null;
  if (asked == null || asked === '') return { kind: DEFAULT_SCENE_KIND, unknown: null };
  return SCENE_KINDS.includes(asked) ? { kind: asked, unknown: null } : { kind: DEFAULT_SCENE_KIND, unknown: String(asked) };
}

/** The draw call, triangle and video memory limits for a quality preset and a scene kind (see the file format above). */
export function sceneLimits(budgets, kind = DEFAULT_SCENE_KIND, quality = null) {
  const preset = { ...(budgets.presets.default || {}), ...(budgets.presets[quality] || {}) };
  const scene = budgets.scenes?.[kind] || {};
  const out = {};
  for (const k of SCENE_KEYS) {
    // The look kind keeps the quality preset first (the older rule); every other kind's own block wins over the preset.
    out[k] = kind === DEFAULT_SCENE_KIND ? (preset[k] || scene[k]) : (scene[k] || preset[k]);
  }
  return out;
}

/** One limit check: value against {warn, fail}. Pushes into fails / warnings. */
function limit(name, value, lim, unit, fails, warnings) {
  if (!num(value) || !lim) return;
  if (num(lim.fail) && value > lim.fail) fails.push(`${name} ${Math.round(value * 10) / 10}${unit} is over the fail budget ${lim.fail}${unit}`);
  else if (num(lim.warn) && value > lim.warn) warnings.push(`${name} ${Math.round(value * 10) / 10}${unit} is over the warn budget ${lim.warn}${unit}`);
}

/**
 * Judge one page against the budgets. perf: the debug.perf block (or null); loadMs: page open to ready; quality: the
 * scenario's preset; sceneKind: "look" or "city" (default: scenario.scene, else look); scenario: its own `budget`
 * overrides; windows: {load, frame} perf window verdicts (P2-309, above). Returns { fails: [], warnings: [], unjudged: [],
 * frame, sceneKind } (frame = the perfgate verdict, or null when no perf was measured).
 */
/** "load 8.3, limit 6" from a window verdict, for the not judged lines. */
export function windowLoadText(w) {
  const l = num(w?.loadMax) ? w.loadMax.toFixed(1) : '-';
  const why = (w?.reasons || []).find((r) => !/^load /.test(r));
  return `load ${l}, limit ${w?.limit ?? '-'}${why ? `; ${why}` : ''}`;
}

/** Moves a timed fail of a window that is not clean to `unjudged` (and a WARN line), else keeps it a fail. */
function timedFail(msg, w, fails, warnings, unjudged) {
  if (w && w.clean === false) {
    const line = `${msg}: not judged (${windowLoadText(w)})`;
    unjudged.push(line);
    warnings.push(line);
  } else fails.push(msg);
}

export function judgeBudgets({ perf = null, loadMs = null, quality = null, sceneKind = null, budgets = normalize(null), software = false, scenario = {}, windows = {} }) {
  const fails = [];
  const warnings = [];
  const unjudged = [];
  const o = scenario?.budget || {};
  const { kind, unknown } = resolveSceneKind(sceneKind, scenario);
  if (unknown) warnings.push(`scene kind "${unknown}" is not one of ${SCENE_KINDS.join(', ')}: judged as ${kind}`);
  const limits = sceneLimits(budgets, kind, quality);
  const lim = (k) => o[k] || limits[k];
  const loadFails = [];
  limit('load time', loadMs, o.loadMs || budgets.loadMs, ' ms', loadFails, warnings);
  for (const f of loadFails) timedFail(f, windows.load, fails, warnings, unjudged);
  let frame = null;
  if (perf) {
    if (!software) {
      const opts = { ...budgets.gateOpts, ...(o.frameMs ? { warnMs: o.frameMs.warn, failMs: o.frameMs.fail } : {}), ...(num(o.fpsFloor) ? { fpsFloor: o.fpsFloor } : {}) };
      frame = frameTimeGate(perf, opts);
      if (frame.level === 'fail') timedFail(`frame time: ${frame.message}`, windows.frame, fails, warnings, unjudged);
      else if (frame.level === 'warn') warnings.push(`frame time: ${frame.message}`);
    }
    if (num(perf.drawCalls3d)) {
      // P2-1189: the 3D calls against the kind's line, the HUD canvas calls against their own block
      limit('3D draw calls', perf.drawCalls3d, lim('drawCalls'), '', fails, warnings);
      limit('HUD canvas draw calls', perf.canvasDrawCalls, o.canvasDrawCalls || budgets.canvasDrawCalls, '', fails, warnings);
    } else limit('draw calls', perf.drawCalls, lim('drawCalls'), '', fails, warnings);
    limit('triangles', perf.triangles, lim('triangles'), '', fails, warnings);
    const gpuMB = num(perf.gpuMB) ? perf.gpuMB : num(perf.textureMB) ? perf.textureMB + (perf.renderbufferMB || 0) : null;
    limit('GPU memory', gpuMB, lim('gpuMB'), ' MB', fails, warnings);
  }
  return { fails, warnings, unjudged, frame, sceneKind: kind };
}

export const USAGE = 'usage: node harness/bin/perfbudget.mjs [--perf <file.json>] [--scenario <name>] [--scene-kind look|city] [--help]';

/** Parses the command line: {perf, scenario, sceneKind, help} or {error}. */
export function parseArgs(argv) {
  const out = { perf: null, scenario: null, sceneKind: null, help: false };
  const takes = { '--perf': 'perf', '--scenario': 'scenario', '--scene-kind': 'sceneKind' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (takes[a]) {
      const v = argv[i + 1];
      if (v == null || v.startsWith('--')) return { error: `${a} needs a value` };
      out[takes[a]] = v;
      i++;
    } else return { error: `unknown argument ${a}` };
  }
  if (out.sceneKind && !SCENE_KINDS.includes(out.sceneKind)) return { error: `--scene-kind must be one of ${SCENE_KINDS.join(', ')}` };
  if (out.scenario && !out.perf) return { error: '--scenario needs --perf <verify report>' };
  return out;
}

/**
 * The perf block and scenario of a file: a bare perf block, or a verify report's scenario (report.scenarios, an object by
 * name or a list; the named one, else the first with a perf). Returns {perf, scenario} or {error}.
 */
export function pickPerf(doc, scenarioName = null) {
  if (!doc || typeof doc !== 'object') return { error: 'the file is not a JSON object' };
  const raw = doc.scenarios;
  if (!raw || typeof raw !== 'object') return num(doc.drawCalls) || num(doc.drawCalls3d) ? { perf: doc, scenario: null } : { error: 'no perf block (drawCalls) and no scenarios' };
  const list = Array.isArray(raw) ? raw : Object.entries(raw).map(([name, v]) => ({ name, ...v }));
  const sc = scenarioName ? list.find((s) => s.name === scenarioName) : list.find((s) => s.perf);
  if (!sc) return { error: scenarioName ? `no scenario ${scenarioName} in the report` : 'no scenario with a perf in the report' };
  if (!sc.perf) return { error: `scenario ${sc.name} has no perf` };
  return { perf: sc.perf, scenario: sc };
}

function main(argv) {
  const a = parseArgs(argv);
  if (a.error) { console.error(`perfbudget: ${a.error}\n${USAGE}`); return 2; }
  if (a.help) { console.log(USAGE); return 0; }
  const budgets = loadBudgets();
  if (!a.perf) {
    const kind = a.sceneKind || DEFAULT_SCENE_KIND;
    const d = sceneLimits(budgets, kind).drawCalls || {};
    console.log(`${kind}: 3D draw calls warn ${d.warn ?? '-'} fail ${d.fail ?? '-'}; HUD canvas draw calls warn ${budgets.canvasDrawCalls.warn ?? '-'} fail ${budgets.canvasDrawCalls.fail ?? '-'} (${budgets.source})`);
    return 0;
  }
  const p = pickPerf(readJSON(path.resolve(a.perf), null), a.scenario);
  if (p.error) { console.error(`perfbudget: ${a.perf}: ${p.error}`); return 2; }
  const r = judgeBudgets({ perf: p.perf, budgets, sceneKind: a.sceneKind || p.perf.sceneKind || null, scenario: p.scenario || {}, software: true });
  console.log(`${p.scenario ? p.scenario.name + ': ' : ''}${drawCallsText(p.perf)} (${r.sceneKind})`);
  for (const f of r.fails) console.log(`  FAIL ${f}`);
  for (const w of r.warnings) console.log(`  WARN ${w}`);
  return r.fails.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
