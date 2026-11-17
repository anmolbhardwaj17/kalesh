// P2-084: benchmark board views, poses, scorecard, ranked gaps, changed views, replay match and the data files.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { LINES, jobOf, checkViews, checkScores, judge, checkRecord, rankGaps, changedViews, batches, replayMatch, taskDrafts, hourOf } from './board.mjs';
import { LINES as REALITY_LINES } from '../reality/scores.mjs';
import { boardRules } from '../../harness/bin/rules_lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));

describe('scorecard', () => {
  it('is the reality match scorecard plus fidelity consistency', () => {
    expect(LINES.slice(0, REALITY_LINES.length)).toEqual(REALITY_LINES);
    expect(LINES.at(-1)).toBe('consistency');
  });
  it('checks lines and judges the bar', () => {
    expect(checkScores(all(8))).toEqual([]);
    expect(checkScores({ ...all(8), light: 7.3 })[0]).toMatch(/halves/);
    expect(judge(all(8)).pass).toBe(true);
    const j = judge({ ...all(9), wear: 5 });
    expect(j.pass).toBe(false);
    expect(j.low).toEqual(['wear']);
  });
  it('checks critic records', () => {
    const ids = new Set(['a']);
    expect(checkRecord({ view: 'a', scores: all(7), findings: [{ line: 'wear', severity: 'gap', note: 'crisp paint' }] }, ids)).toEqual([]);
    expect(checkRecord({ view: 'b', scores: all(7), findings: [{ line: 'nope', severity: 'meh', note: '' }] }, ids).length).toBe(4);
  });
});

describe('poses', () => {
  it('turns a facade bay into the city_kit_shots camera', () => {
    const j = jobOf({ id: 'x', time: 'night', pose: { facade: [10, 200, 20, 1, 0, 2, 1, 0, 1.6, 1.3] } });
    expect(j.pos).toEqual([12, 201.6, 21]);
    expect(j.target).toEqual([10, 201.3, 20]);
    expect(j.hour).toBe(22);
    expect(j.ground).toBe(false);
  });
  it('stands an eye pose over the ground with the player behind it', () => {
    const j = jobOf({ id: 'x', pose: { eye: [0, 0], target: [0, -10, -1.5], h: 1.5 } });
    expect(j.ground).toBe(true);
    expect(j.target).toEqual([0, -1.5, -10]);
    expect(j.player).toEqual([0, 0, 14]);
  });
  it('shares the reality match poses', () => {
    const rj = { jobs: [{ id: 'kit_door', player: [1, 2, 3], views: { d2: { pos: [0, 1, 0], target: [0, 1, 5] } } }] };
    expect(jobOf({ id: 'x', pose: { reality: { id: 'kit_door', view: 'd2' } } }, rj)).toMatchObject({ pos: [0, 1, 0], player: [1, 2, 3] });
    expect(() => jobOf({ id: 'x', pose: { reality: { id: 'nope', view: 'd2' } } }, rj)).toThrow(/no reality job/);
  });
  it('knows the hours', () => {
    expect(hourOf({ id: 'a', time: 'golden' })).toBe(17.75);
    expect(hourOf({ id: 'a', time: 6.5 })).toBe(6.5);
    expect(() => hourOf({ id: 'a', time: 'noonish' })).toThrow();
  });
});

describe('gaps and tasks', () => {
  const views = [{ id: 'a', class: 'roads', tier: 'd2' }, { id: 'b', class: 'signs', tier: 'd15' }, { id: 'c', class: 'roads', tier: 'd60' }];
  const scores = [
    { view: 'a', scores: { ...all(6), wear: 4 }, findings: [{ line: 'wear', severity: 'blocker', note: 'zebra is crisp and new' }] },
    { view: 'b', scores: all(9), findings: [] },
  ];
  it('ranks the views under the bar worst first and leaves passing ones out', () => {
    const g = rankGaps({ views, scores, auto: { c: [{ check: 'flat', ok: false, note: '30% flat' }] }, classes: { roads: { weight: 1 } } });
    expect(g.map((x) => x.view)).toEqual(['a', 'c']);
    expect(g[0].weight).toBeGreaterThan(g[1].weight);
  });
  it('drafts tasks with the view and sheet attached', () => {
    const g = rankGaps({ views, scores, classes: {} });
    const d = taskDrafts(g, { phase: 'P2', run: 'r1' });
    expect(d).toHaveLength(1);
    expect(d[0].desc).toContain('harness/reports/benchmark/r1/sheets/a.jpg');
    expect(d[0].title).toMatch(/^Board gap a/);
  });
  it('batches keep classes together', () => {
    const b = batches(['a', 'b', 'c'], views, 2);
    expect(b.flat().sort()).toEqual(['a', 'b', 'c']);
    expect(b.length).toBe(2);
  });
});

describe('changed views', () => {
  const data = { sharedFiles: ['game/render/day_cycle.gd'], areas: { ito: ['harness/design/areas/ito*'] }, classes: { roads: { files: ['game/render/shaders/road_b.gdshader'] }, signs: { files: ['game/world/kits/textures/**'] } }, views: [{ id: 'r', class: 'roads', area: 'cp' }, { id: 's', class: 'signs', area: 'ito' }] };
  it('maps files to views by class, area and shared files', () => {
    expect([...changedViews(data, ['game/render/shaders/road_b.gdshader']).keys()]).toEqual(['r']);
    expect([...changedViews(data, ['game/world/kits/textures/boards/a.png']).keys()]).toEqual(['s']);
    expect([...changedViews(data, ['harness/design/areas/ito_layout.md']).keys()]).toEqual(['s']);
    expect([...changedViews(data, ['game/render/day_cycle.gd']).keys()].sort()).toEqual(['r', 's']);
    expect(changedViews(data, ['README.md']).size).toBe(0);
  });
});

describe('replay match', () => {
  const complaints = [
    { id: 'c1', views: ['v1'], lines: ['light'], match: 'yellow|amber', auto: ['cast'] },
    { id: 'c2', views: ['v2'], lines: ['mounting'], match: 'float' },
    { id: 'c3', views: ['v3'], lines: ['shape'], match: 'hump' },
  ];
  it('catches by auto check or by a low line with matching words, not by a low score alone', () => {
    const scores = [
      { view: 'v2', scores: { ...all(8), mounting: 5 }, findings: [{ line: 'mounting', severity: 'blocker', note: 'the shrubs float over the soil' }] },
      { view: 'v3', scores: { ...all(8), shape: 6 }, findings: [{ line: 'shape', severity: 'gap', note: 'the jacket reads stiff' }] },
    ];
    const r = replayMatch({ complaints, scores, auto: { v1: [{ check: 'cast', ok: false, note: '70% warm' }] } });
    expect(r.map((x) => x.caught)).toEqual([true, true, false]);
    expect(r[0].hits[0].by).toBe('auto cast');
    expect(r[2].scoreOnly.view).toBe('v3');
  });
});

describe('the data files', () => {
  const data = read('harness/data/benchmark.json');
  const c = read('harness/data/benchmark_complaints.json');
  const rules = { rules: boardRules(read('harness/data/rules.json')) };
  it('every view is valid and has a pose', () => {
    expect(checkViews(data)).toEqual([]);
    const rj = read('harness/data/reality_jobs.json');
    for (const v of data.views) expect(() => jobOf(v, rj)).not.toThrow();
    expect(data.views.length).toBeGreaterThanOrEqual(40);
  });
  it('every owner complaint names board views, lines, a build and a pattern', () => {
    const ids = new Set(data.views.map((v) => v.id));
    // reel complaints (class reel, P2-133) are judged on the rendered cut, not on board views
    for (const x of c.complaints.filter((y) => y.class !== 'reel')) {
      expect(x.views.length, x.id).toBeGreaterThan(0);
      for (const v of x.views) expect(ids.has(v), `${x.id}: ${v}`).toBe(true);
      for (const l of x.lines) expect(LINES).toContain(l);
      expect(c.builds).toContain(x.build);
      expect(() => new RegExp(x.match, 'i')).not.toThrow();
    }
    for (const w of ['doors', 'median', 'yellow', 'tunnel', 'marigold', 'danny', 'signs', 'interior', 'zfight', 'cp_park']) expect(c.complaints.some((x) => x.id.includes(w)), w).toBe(true);
  });
  it('every rule sits under a scorecard line and says who checks it', () => {
    for (const r of rules.rules) {
      expect(LINES).toContain(r.line);
      expect(r.by).toMatch(/^(critic|view|not_board|auto:(cast|flat|speckle|flicker|sheen))$/);
      if (r.by === 'not_board') expect(r.instead).toBeTruthy();
    }
    expect(rules.rules.some((r) => r.line === 'consistency' && /consistent within the view/.test(r.text))).toBe(true);
  });
});
