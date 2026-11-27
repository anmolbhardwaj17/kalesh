// P2-508: the worst-case frame logic (worstcase_lib.mjs) and the CLI on a scratch HARNESS_ROOT.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PD01_RECT, PROJECTED, compareRows, cumulative, entryM, pd01Routes, place, renderReport, sliceRoute, streamLine, worstWindow } from './worstcase_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// a straight drive north (-Z) along x = 1320 from z = 0 to z = -5000: PD-01 (z -4150 to -4420) lies at 4150 m
const line = (z1 = -5000, step = 100) => {
  const pts = [];
  for (let z = 0; z >= z1; z -= step) pts.push([1320, 210, z]);
  return pts;
};

describe('routes', () => {
  it('cumulative length uses x and z only', () => {
    expect(cumulative([[0, 0, 0], [3, 50, -4], [3, 0, -14]])).toEqual([0, 5, 15]);
  });
  it('sliceRoute cuts and interpolates both ends', () => {
    const r = sliceRoute(line(-1000), 150, 420);
    expect(r.lengthM).toBe(270);
    expect(r.points[0]).toEqual([1320, 210, -150]);
    expect(r.points.at(-1)).toEqual([1320, 210, -420]);
    expect(r.points.map((p) => p[2])).toEqual([-150, -200, -300, -400, -420]);
  });
  it('sliceRoute refuses a range outside the route or empty', () => {
    expect(() => sliceRoute(line(-1000), -1, 100)).toThrow(/outside/);
    expect(() => sliceRoute(line(-1000), 0, 1001)).toThrow(/outside/);
    expect(() => sliceRoute(line(-1000), 300, 300)).toThrow(/outside/);
    expect(() => sliceRoute([[0, 0, 0]], 0, 1)).toThrow(/2 or more/);
  });
  it('entryM finds the first metre inside the box, null when never inside, 0 when it starts inside', () => {
    expect(entryM(line(), PD01_RECT)).toBe(4150);
    expect(entryM(line(-3000), PD01_RECT)).toBe(null);
    expect(entryM(line().slice(42), PD01_RECT)).toBe(0);
  });
  it('pd01Routes enters PD-01 at 40 s of the 200 km/h drive and starts the 140 drive 150 m before it', () => {
    const r = pd01Routes({ bakeHash: 'abc', routes: { across: { points: line(-8000) } } });
    expect(r.bakeHash).toBe('abc');
    expect(r.pd01EntryM).toBe(4150);
    expect(r.routes.pd01_200.enterS).toBeCloseTo(40, 1);
    expect(r.routes.pd01_200.lengthM).toBeGreaterThanOrEqual((200 / 3.6) * 60 + 200);
    expect(r.routes.pd01_140.fromM).toBe(4000);
  });
  it('pd01Routes moves the 200 drive back when the route ends soon after PD-01', () => {
    const r = pd01Routes({ routes: { across: { points: line(-5000) } } });
    expect(r.routes.pd01_200.fromM + r.routes.pd01_200.lengthM).toBeLessThanOrEqual(5000.5);
    expect(r.routes.pd01_200.enterS).toBeGreaterThan(40);
  });
  it('pd01Routes refuses a fixture without across, a route that misses PD-01, a route too short', () => {
    expect(() => pd01Routes({ routes: {} })).toThrow(/no routes.across/);
    expect(() => pd01Routes({ routes: { across: { points: line(-3000) } } })).toThrow(/never enters/);
    const short = [[1320, 210, -4100], [1320, 210, -4500]];
    expect(() => pd01Routes({ routes: { across: { points: short } } })).toThrow(/too short/);
  });
  it('the committed fixture is cut from the committed stream routes of the same bake', () => {
    const root = path.resolve(HERE, '..', '..');
    const src = JSON.parse(fs.readFileSync(path.join(root, 'harness/data/fixtures/stream_routes.json'), 'utf8'));
    const fx = JSON.parse(fs.readFileSync(path.join(root, 'harness/data/fixtures/stream_routes_pd01.json'), 'utf8'));
    const fresh = pd01Routes(src);
    expect(fx.bakeHash).toBe(src.bakeHash);
    expect(fx.routes.pd01_200.points).toEqual(fresh.routes.pd01_200.points);
    expect(fx.routes.pd01_140.points).toEqual(fresh.routes.pd01_140.points);
  });
});

const windowOf = (p95, extra = {}) => ({ worst: { p95Ms: p95, cpuP95Ms: p95 - 1, gpuCostP95Ms: 7, drawCalls: 2400, triangles: 4_800_000, videoMB: 900, load: 2.1, clean: true, split: { sim: { p50: 1, p95: 2, mean: 1.1 } }, bySystem: { 'people.gd': 0.4 }, ...extra }, base: { p95Ms: 9, triangles: 3_000_000, drawCalls: 1500 } });

describe('the table against the projection', () => {
  it('place: below, inside, above, a missing number and no projection', () => {
    expect(place(11, [12, 15])).toBe('below');
    expect(place(12, [12, 15])).toBe('inside');
    expect(place(15.01, [12, 15])).toBe('above');
    expect(place(null, [12, 15])).toBe('not measured');
    expect(place(Number.NaN, [12, 15])).toBe('not measured');
    expect(place(3, null)).toBe('measured (no projection)');
  });
  it('worstWindow picks the view with the largest p95 and gives triangles in millions', () => {
    const w = worstWindow({ windows: { a: windowOf(10), b: windowOf(13.5) } });
    expect(w.view).toBe('b');
    expect(w.trianglesM).toBe(4.8);
    expect(worstWindow({ windows: {} })).toBe(null);
    expect(worstWindow(undefined)).toBe(null);
  });
  it('compareRows: a quiet run is judged, one row a projected metric, base beside it', () => {
    const rows = compareRows({ ok: true, summary: { judged: true, windows: { a: windowOf(13) } } });
    expect(rows).toHaveLength(PROJECTED.length);
    const frame = rows.find((r) => r.metric.startsWith('Frame p95'));
    expect(frame).toMatchObject({ measured: 13, base: 9, place: 'inside', status: 'judged', load: 2.1 });
    expect(rows.find((r) => r.metric.startsWith('Triangles')).base).toBe(3);
  });
  it('compareRows refuses to judge a loaded window and a run whose stand-ins did not load', () => {
    const loaded = compareRows({ ok: true, summary: { judged: false, windows: { a: windowOf(13, { clean: false, load: 9 }) } } });
    expect(loaded.every((r) => r.status === 'not judged (loaded)')).toBe(true);
    expect(loaded[0].measured).toBe(13);
    const refused = compareRows({ ok: false, summary: { windows: { a: windowOf(13) } } });
    expect(refused.every((r) => r.status === 'refused')).toBe(true);
  });
  it('compareRows: a scenario that did not run, or ran without windows', () => {
    expect(compareRows(null).every((r) => r.status === 'not run' && r.measured === null)).toBe(true);
    expect(compareRows({ ok: false, summary: {} }).every((r) => r.status === 'not measured')).toBe(true);
  });
  it('streamLine counts frames over 33 ms and names the worst', () => {
    const s = streamLine('stream_200_pd01', { ok: true, summary: { over33: 2, frameMs: { p95: 9.1, max: 48 }, worst: { t: 41.2, ms: 48, logicMs: 30, drawMs: 12, coreMs: 0.9 }, load: 3, judged: true } });
    expect(s).toMatchObject({ status: 'ok', over33: 2, maxMs: 48, worst: { t: 41.2, ms: 48 } });
    expect(streamLine('x', null)).toEqual({ name: 'x', status: 'not run' });
    expect(streamLine('x', { ok: false, summary: { worstList: [{ t: 1, ms: 40 }] } }).worst.ms).toBe(40);
  });
  it('renderReport has the projection table, the split, the files and the stream rows', () => {
    const rows = compareRows({ ok: true, summary: { judged: true, windows: { a: windowOf(13) } } });
    const md = renderReport({ rows, split: { sim: { p50: 1, p95: 2, mean: 1.1 } }, bySystem: { 'people.gd': 0.4 }, processNodes: { 'traffic.gd': 3 }, streams: [streamLine('stream_200_pd01', null)], meta: { date: 'd', source: 's', load: 2 } });
    expect(md).toMatch(/\| Frame p95 \(ms; warn 10, fail 12\) \| 8.2 to 9.3 day \| 12 to 15 \| 9 \| 13 \| inside \| judged \|/);
    expect(md).toMatch(/\| sim \| 1 \| 2 \| 1.1 \|/);
    expect(md).toMatch(/\| people.gd \| 0.4 \|/);
    expect(md).toMatch(/\| traffic.gd \| 3 \|/);
    expect(md).toMatch(/\| stream_200_pd01 \| not run \|/);
    expect(md).not.toMatch(/—/);
  });
});

describe('worstcase.mjs on a scratch HARNESS_ROOT', () => {
  const run = (root, ...a) => execFileSync('node', [path.join(HERE, 'worstcase.mjs'), ...a], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });
  it('route writes the fixture and report writes the table from a given verify report', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'worstcase-'));
    fs.mkdirSync(path.join(root, 'harness/data/fixtures'), { recursive: true });
    fs.writeFileSync(path.join(root, 'harness/data/fixtures/stream_routes.json'), JSON.stringify({ bakeHash: 'h1', routes: { across: { points: line(-8000) } } }));
    expect(run(root, 'route')).toMatch(/PD-01 at 4150 m/);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'harness/data/fixtures/stream_routes_pd01.json'), 'utf8')).bakeHash).toBe('h1');
    fs.mkdirSync(path.join(root, 'harness/reports'), { recursive: true });
    const rep = path.join(root, 'harness/reports/v.json');
    fs.writeFileSync(rep, JSON.stringify({ commit: 'c1', scenarios: { worst_case_frame: { ok: true, summary: { judged: false, loads: [5], perfWindow: { limit: 4 }, windows: { a: windowOf(14, { clean: false, load: 5 }) } } } } }));
    const out = run(root, 'report', '--from', rep);
    expect(out).toMatch(/not judged \(loaded\)/);
    expect(out).toMatch(/Not a quiet window/);
    const files = fs.readdirSync(path.join(root, 'harness/reports/perf/worst_case'));
    expect(files.filter((f) => f.endsWith('.md'))).toHaveLength(1);
    fs.rmSync(root, { recursive: true, force: true });
  });
  it('report refuses a missing verify report, an unknown flag stops before writing', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'worstcase-'));
    expect(() => run(root, 'report', '--from', 'nope.json')).toThrow();
    expect(() => run(root, 'report', '--form', 'x')).toThrow();
    expect(fs.existsSync(path.join(root, 'harness/reports/perf/worst_case'))).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
