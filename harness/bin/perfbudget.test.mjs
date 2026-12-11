import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalize, judgeBudgets, loadBudgets, sceneLimits, parseArgs, pickPerf, USAGE } from './perfbudget.mjs';
import { drawCallsText, perfTable, perfSummary } from './perfgate.mjs';

const perf = (p95, extra = {}) => ({ cpuMs: { p50: p95 * 0.8, p95, max: p95 * 1.2 }, p95FrameMs: p95, avgFps: 1000 / Math.max(p95, 16.7), drawCalls: 100, triangles: 100000, ...extra });

describe('perf budgets', () => {
  const b = normalize({ frameMs: { warn: 10, fail: 20 }, loadMs: { warn: 1000, fail: 3000 }, presets: { default: { drawCalls: { warn: 150, fail: 300 } } } });

  it('passes a page inside every budget', () => {
    const r = judgeBudgets({ perf: perf(8), loadMs: 500, budgets: b });
    expect(r.fails).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('fails a frame time over the fail budget and warns between warn and fail', () => {
    expect(judgeBudgets({ perf: perf(25), budgets: b }).fails.join()).toMatch(/frame time/);
    expect(judgeBudgets({ perf: perf(12), budgets: b }).warnings.join()).toMatch(/frame time/);
  });

  it('judges load time and draw calls', () => {
    expect(judgeBudgets({ loadMs: 4000, budgets: b }).fails.join()).toMatch(/load time/);
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 200 }), budgets: b }).warnings.join()).toMatch(/draw calls/);
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 400 }), budgets: b }).fails.join()).toMatch(/draw calls/);
  });

  it('never judges frame time on software GL', () => {
    expect(judgeBudgets({ perf: perf(80), budgets: b, software: true }).fails).toEqual([]);
  });

  it('lets a scenario override one budget', () => {
    const r = judgeBudgets({ perf: perf(8, { drawCalls: 400 }), budgets: b, scenario: { budget: { drawCalls: { warn: 500, fail: 900 } } } });
    expect(r.fails).toEqual([]);
  });

  it('falls back to defaults with no file', () => {
    const d = normalize(null);
    expect(d.frameMsFail).toBe(22);
    expect(judgeBudgets({ perf: perf(10), budgets: d }).fails).toEqual([]);
  });

  // The block game/debug/debug_server.gd perf(ms) answers on Godot: cpuMs and gpuMs stats, p95FrameMs a number, gpuMB video memory.
  const godotPerf = (over = {}) => ({
    windowMs: 3000, frames: 360, cpuMs: { p50: 0.2, p95: 0.3, max: 0.5 }, p95FrameMs: 8.4, avgFps: 120, drawCalls: 18, drawCallsAvg: 18,
    triangles: 116, trianglesAvg: 116, gpuMB: 90, textureMB: 20, bufferMB: 10, renderer: 'Apple M2 Pro (Apple8)', ...over,
  });

  it('reads a Godot perf block: cpuMs, p95FrameMs, drawCalls, triangles, gpuMB', () => {
    const budgets = normalize({ presets: { default: { gpuMB: { warn: 64, fail: 256 }, triangles: { warn: 100, fail: 1000 } } } });
    const ok = judgeBudgets({ perf: godotPerf(), budgets });
    expect(ok.frame.level).toBe('ok');
    expect(ok.fails).toEqual([]);
    expect(ok.warnings.join()).toMatch(/GPU memory 90 MB/);
    expect(ok.warnings.join()).toMatch(/triangles 116/);
    expect(judgeBudgets({ perf: godotPerf({ gpuMB: 300 }), budgets }).fails.join()).toMatch(/GPU memory/);
    expect(judgeBudgets({ perf: godotPerf({ cpuMs: { p50: 20, p95: 30, max: 40 } }), budgets }).fails.join()).toMatch(/frame time/);
  });

  it('judges Godot gpuMs when the Vulkan driver reports it, and works without it on Metal', () => {
    const slow = godotPerf({ gpuMs: { p50: 20, p95: 30, max: 40 }, p95FrameMs: 31, avgFps: 32 });
    expect(judgeBudgets({ perf: slow }).fails.join()).toMatch(/gpu p95/);
    expect(judgeBudgets({ perf: godotPerf({ gpuNote: 'the renderer reported no GPU time' }) }).frame.bound).toBe('cpu');
  });
});

describe('scene kind (look or city)', () => {
  // The signed numbers: look 600 / 1,000 draw calls, city 2,500 / 3,500.
  const kinds = normalize({
    presets: { default: { drawCalls: { warn: 600, fail: 1000 } } },
    scenes: { look: { drawCalls: { warn: 600, fail: 1000 } }, city: { drawCalls: { warn: 2500, fail: 3500 }, triangles: { warn: 6e6, fail: 9e6 } } },
  });
  const calls = (n, extra = {}) => judgeBudgets({ perf: perf(8, { drawCalls: n }), budgets: kinds, ...extra });

  it('judges a city scene with the city draw calls', () => {
    const warn = calls(2600, { sceneKind: 'city' });
    expect(warn.fails).toEqual([]);
    expect(warn.warnings.join()).toMatch(/draw calls 2600 is over the warn budget 2500/);
    expect(calls(3600, { sceneKind: 'city' }).fails.join()).toMatch(/draw calls 3600 is over the fail budget 3500/);
    expect(calls(2400, { sceneKind: 'city' })).toMatchObject({ fails: [], warnings: [], sceneKind: 'city' });
  });

  it('judges a look scene with the look draw calls', () => {
    expect(calls(700, { sceneKind: 'look' }).warnings.join()).toMatch(/draw calls 700 is over the warn budget 600/);
    expect(calls(1100, { sceneKind: 'look' }).fails.join()).toMatch(/draw calls 1100 is over the fail budget 1000/);
  });

  it('judges a scene with no kind as look', () => {
    expect(calls(700).warnings.join()).toMatch(/over the warn budget 600/);
    expect(calls(1100).fails.join()).toMatch(/over the fail budget 1000/);
    expect(calls(700).sceneKind).toBe('look');
    expect(calls(2600).fails.join()).toMatch(/draw calls 2600 is over the fail budget 1000/);
  });

  it('reads the kind from the scenario `scene`, and a scenario budget still overrides', () => {
    expect(calls(2600, { scenario: { scene: 'city' } }).warnings.join()).toMatch(/warn budget 2500/);
    expect(calls(3000, { scenario: { scene: 'city', budget: { drawCalls: { warn: 4000, fail: 5000 } } } })).toMatchObject({ fails: [], warnings: [] });
    expect(calls(2600, { sceneKind: 'look', scenario: { scene: 'city' } }).fails.join()).toMatch(/fail budget 1000/);
  });

  it('judges an unknown kind as look and says so', () => {
    const r = calls(700, { sceneKind: 'moon' });
    expect(r.sceneKind).toBe('look');
    expect(r.warnings.join()).toMatch(/scene kind "moon"/);
  });

  it('keeps frame time, fps floor and load the same for both kinds', () => {
    for (const sceneKind of ['look', 'city']) {
      expect(judgeBudgets({ perf: perf(25), budgets: kinds, sceneKind }).fails.join()).toMatch(/frame time/);
      expect(judgeBudgets({ loadMs: 99999, budgets: kinds, sceneKind }).fails.join()).toMatch(/load time/);
    }
  });

  it('falls back to the presets when the file has no scenes block, and the city triangles come from the block', () => {
    expect(sceneLimits(normalize(null), 'city').drawCalls).toEqual({ warn: 400, fail: 1000 });
    expect(sceneLimits(kinds, 'city').triangles.fail).toBe(9e6);
  });

  it('the signed perf_budgets.json has look 600 / 1,000 and city 2,500 / 3,500', () => {
    const b = loadBudgets();
    expect(b.scenes.look.drawCalls).toEqual({ warn: 600, fail: 1000 });
    expect(b.scenes.city.drawCalls).toEqual({ warn: 2500, fail: 3500 });
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 2600 }), budgets: b, sceneKind: 'city' }).warnings.join()).toMatch(/draw calls/);
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 3600 }), budgets: b, sceneKind: 'city' }).fails.join()).toMatch(/draw calls/);
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 1100 }), budgets: b }).fails.join()).toMatch(/draw calls/);
  });
});

// P2-1189: the perf hook reports drawCalls3d (main viewport visible plus shadow) and canvasDrawCalls (the HUD); the 3D calls
// are judged against the scene kind's drawCalls line and the canvas calls against the top-level canvasDrawCalls block.
describe('3D and HUD canvas draw calls judged apart (P2-1189)', () => {
  const b = loadBudgets();
  const split = (d3, canvas, extra = {}) => perf(8, { drawCalls: d3 + canvas, drawCalls3d: d3, canvasDrawCalls: canvas, triangles: 100000, ...extra });
  const dcLines = (r) => [...r.fails, ...r.warnings].filter((l) => /draw calls/.test(l));

  it('the signed file carries the canvas block warn 150 fail 250 and the look 3D line is unchanged', () => {
    expect(b.canvasDrawCalls).toEqual({ warn: 150, fail: 250 });
    expect(sceneLimits(b, 'look').drawCalls).toEqual({ warn: 600, fail: 1000 });
  });

  it('3D 993 with canvas 139 passes the fail lines (the total 1,132 would have failed)', () => {
    const r = judgeBudgets({ perf: split(993, 139), budgets: b });
    expect(r.fails).toEqual([]);
    expect(r.warnings.join()).toMatch(/3D draw calls 993 is over the warn budget 600/);
    expect(r.warnings.join()).not.toMatch(/HUD canvas/);
  });

  it('3D 1001 fails on the 3D line alone', () => {
    const r = judgeBudgets({ perf: split(1001, 139), budgets: b });
    expect(r.fails).toEqual(['3D draw calls 1001 is over the fail budget 1000']);
  });

  it('canvas 251 fails on the canvas line alone, 151 warns, 150 is clean', () => {
    expect(judgeBudgets({ perf: split(300, 251), budgets: b }).fails).toEqual(['HUD canvas draw calls 251 is over the fail budget 250']);
    const w = judgeBudgets({ perf: split(300, 151), budgets: b });
    expect(w.fails).toEqual([]);
    expect(w.warnings).toEqual(['HUD canvas draw calls 151 is over the warn budget 150']);
    expect(dcLines(judgeBudgets({ perf: split(300, 150), budgets: b }))).toEqual([]);
  });

  it('the exact fail numbers pass (over, not at, fails)', () => {
    expect(judgeBudgets({ perf: split(1000, 250), budgets: b }).fails).toEqual([]);
  });

  it('a perf without the split is judged on its total as before', () => {
    const r = judgeBudgets({ perf: perf(8, { drawCalls: 1132 }), budgets: b });
    expect(r.fails).toEqual(['draw calls 1132 is over the fail budget 1000']);
    expect(judgeBudgets({ perf: perf(8, { drawCalls: 900 }), budgets: b }).fails).toEqual([]);
  });

  it('a 3D count with no canvas count judges the 3D line and skips the canvas line', () => {
    const r = judgeBudgets({ perf: perf(8, { drawCalls: 2000, drawCalls3d: 400 }), budgets: b });
    expect(dcLines(r)).toEqual([]);
  });

  it('a city scene judges 3D against the city line and the canvas against the same canvas block', () => {
    expect(judgeBudgets({ perf: split(3000, 139), budgets: b, sceneKind: 'city' }).fails).toEqual([]);
    expect(judgeBudgets({ perf: split(3501, 139), budgets: b, sceneKind: 'city' }).fails.join()).toMatch(/3D draw calls 3501/);
    expect(judgeBudgets({ perf: split(3000, 251), budgets: b, sceneKind: 'city' }).fails.join()).toMatch(/HUD canvas draw calls 251/);
  });

  it('a scenario budget overrides the canvas block, and its drawCalls overrides the 3D line', () => {
    const scenario = { budget: { canvasDrawCalls: { warn: 300, fail: 400 }, drawCalls: { warn: 1200, fail: 1500 } } };
    expect(judgeBudgets({ perf: split(1100, 300), budgets: b, scenario }).fails).toEqual([]);
  });

  it('defaults carry the canvas block when the file has none, and a file block wins', () => {
    expect(normalize(null).canvasDrawCalls).toEqual({ warn: 150, fail: 250 });
    expect(normalize({ canvasDrawCalls: { _doc: 'x', warn: 10, fail: 20 } }).canvasDrawCalls).toEqual({ warn: 10, fail: 20 });
    expect(judgeBudgets({ perf: split(10, 21), budgets: normalize({ canvasDrawCalls: { warn: 10, fail: 20 } }) }).fails.join()).toMatch(/HUD canvas/);
  });

  it('prints both counts on the report line and the perf table, and the total for an old perf', () => {
    expect(drawCallsText(split(993, 139))).toBe('draw calls 3D 993 + HUD 139');
    expect(drawCallsText(perf(8, { drawCalls: 1132 }))).toBe('draw calls 1132');
    expect(drawCallsText(null)).toBe('draw calls -');
    expect(drawCallsText(split(993, 139), true)).toBe('993+139');
    expect(drawCallsText({ drawCalls3d: 993 }, true)).toBe('993+-');
    const t = perfTable([{ name: 'perf_baseline', perf: split(993, 139) }]);
    expect(t[0]).toMatch(/calls 3D\+HUD/);
    expect(t[1]).toMatch(/993\+139/);
    expect(perfSummary(split(993, 139))).toMatchObject({ drawCalls3d: 993, canvasDrawCalls: 139, drawCalls: 1132 });
  });
});

describe('perfbudget command line (P2-1189)', () => {
  const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'perfbudget.mjs');
  const run = (args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

  it('parses its flags and refuses an unknown flag, a missing value, a bad kind and --scenario alone', () => {
    expect(parseArgs([])).toEqual({ perf: null, scenario: null, sceneKind: null, help: false });
    expect(parseArgs(['--perf', 'a.json', '--scenario', 'perf_baseline', '--scene-kind', 'city'])).toMatchObject({ perf: 'a.json', scenario: 'perf_baseline', sceneKind: 'city' });
    expect(parseArgs(['--bogus']).error).toMatch(/unknown argument --bogus/);
    expect(parseArgs(['--perf']).error).toMatch(/needs a value/);
    expect(parseArgs(['--perf', '--help']).error).toMatch(/needs a value/);
    expect(parseArgs(['--scene-kind', 'moon']).error).toMatch(/one of look, city/);
    expect(parseArgs(['--scenario', 'x']).error).toMatch(/needs --perf/);
  });

  it('picks a bare perf block or a verify report scenario (object or list), and refuses what has none', () => {
    const p = { drawCalls: 5 };
    expect(pickPerf(p).perf).toBe(p);
    expect(pickPerf({ scenarios: { boot_title: { ok: true }, perf_baseline: { perf: p } } }).scenario.name).toBe('perf_baseline');
    expect(pickPerf({ scenarios: [{ name: 'a', perf: p }] }, 'a').perf).toBe(p);
    expect(pickPerf({ scenarios: { a: { ok: true } } }, 'a').error).toMatch(/has no perf/);
    expect(pickPerf({ scenarios: { a: { ok: true } } }, 'b').error).toMatch(/no scenario b/);
    expect(pickPerf({ scenarios: {} }).error).toMatch(/no scenario with a perf/);
    expect(pickPerf({ hello: 1 }).error).toMatch(/no perf block/);
    expect(pickPerf(null).error).toMatch(/not a JSON object/);
  });

  it('a wrong flag prints the usage and exits non-zero; --help prints it and exits 0', () => {
    const bad = run(['--nope']);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain(USAGE);
    const help = run(['--help']);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain(USAGE);
  });

  it('judges a perf file from a scratch folder: split passes, canvas 251 exits 1', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perfbudget-'));
    try {
      const ok = path.join(dir, 'ok.json');
      fs.writeFileSync(ok, JSON.stringify({ scenarios: { perf_baseline: { perf: { drawCalls: 1132, drawCalls3d: 993, canvasDrawCalls: 139 } } } }));
      const r = run(['--perf', ok]);
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/perf_baseline: draw calls 3D 993 \+ HUD 139 \(look\)/);
      const badFile = path.join(dir, 'bad.json');
      fs.writeFileSync(badFile, JSON.stringify({ drawCalls: 551, drawCalls3d: 300, canvasDrawCalls: 251 }));
      const f = run(['--perf', badFile]);
      expect(f.status).toBe(1);
      expect(f.stdout).toMatch(/FAIL HUD canvas draw calls 251/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
