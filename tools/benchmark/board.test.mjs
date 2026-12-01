// P2-084: benchmark board views, poses, scorecard, ranked gaps, changed views, replay match and the data files.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { LINES, jobOf, checkViews, checkScores, judge, checkRecord, rankGaps, changedViews, batches, replayMatch, taskDrafts, hourOf, criticBrief, sheetPath, RIDE_DIRS } from './board.mjs';
import { WAITING } from './refs.mjs';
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
  it('a finding may name the rule it breaks, only a rule of the register', () => {
    const ids = new Set(['a']);
    const rules = new Set(['body', 'zfight']);
    expect(checkRecord({ view: 'a', scores: all(7), findings: [{ line: 'shape', rule: 'body', severity: 'gap', note: 'hump' }] }, ids, rules)).toEqual([]);
    expect(checkRecord({ view: 'a', scores: all(7), findings: [{ line: 'shape', rule: 'made_up', severity: 'gap', note: 'x' }] }, ids, rules)[0]).toMatch(/not a rule of the register/);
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
  it('passes a people sheet pose through and refuses one with no camera (P2-738)', () => {
    const q = { bodies: ['mh_male_o1m'], pos: [0, 1.5, 1.5], target: [0, 1.4, 0], skin: [[0.5, 0.15, 0, 0]] };
    const j = jobOf({ id: 'x', pose: { sheet: q, fov: 38 } });
    expect(j.sheet).toEqual(q);
    expect(j.fov).toBe(38);
    expect(j.ground).toBe(false);
    expect(() => jobOf({ id: 'y', pose: { sheet: { bodies: ['a'] } } })).toThrow(/pose.sheet/);
  });
  it('shares the reality match poses', () => {
    const rj = { jobs: [{ id: 'kit_door', player: [1, 2, 3], views: { d2: { pos: [0, 1, 0], target: [0, 1, 5] } } }] };
    expect(jobOf({ id: 'x', pose: { reality: { id: 'kit_door', view: 'd2' } } }, rj)).toMatchObject({ pos: [0, 1, 0], player: [1, 2, 3] });
    expect(() => jobOf({ id: 'x', pose: { reality: { id: 'nope', view: 'd2' } } }, rj)).toThrow(/no reality job/);
  });
  it('puts a vehicle at a spot with the camera round it or the game chase camera, and refuses a bad ride', () => {
    const j = jobOf({ id: 'car', pose: { ride: { use: 'car', at: [1, 2], heading: 90, dir: 'three', dist: 4 } } });
    expect(j.ride).toMatchObject({ use: 'car', at: [1, 2], heading: 90, dir: 'three' });
    expect(j.ground).toBe(true);
    expect(jobOf({ id: 'c', time: 'night', pose: { ride: { use: 'auto', at: [0, 0], chase: true } } }).ride.chase).toBe(true);
    expect(() => jobOf({ id: 'x', pose: { ride: { at: [0, 0] } } })).toThrow(/use/);
    expect(() => jobOf({ id: 'x', pose: { ride: { use: 'car', at: [0] } } })).toThrow(/at/);
    expect(() => jobOf({ id: 'x', pose: { ride: { use: 'car', at: [0, 0], dir: 'above' } } })).toThrow(/dir above/);
    expect(RIDE_DIRS).toContain('back3_l');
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
  it('catches by a blocker or gap finding tagged with the complaint rule; a polish tag or another rule is no catch', () => {
    const cs = [{ id: 'c4', views: ['v4'], lines: ['shape'], match: 'hump', rule: 'body' }];
    const tagged = (sev, rule) => [{ view: 'v4', scores: { ...all(8), shape: 6 }, findings: [{ line: 'shape', rule, severity: sev, note: 'the jacket bunches up over the shoulder' }] }];
    const hit = replayMatch({ complaints: cs, scores: tagged('gap', 'body') })[0];
    expect(hit.caught).toBe(true);
    expect(hit.hits[0].by).toBe('critic rule body shape 6');
    expect(replayMatch({ complaints: cs, scores: tagged('polish', 'body') })[0].caught).toBe(false);
    expect(replayMatch({ complaints: cs, scores: tagged('gap', 'toy') })[0].caught).toBe(false);
    // no rule on the complaint: only the words count
    expect(replayMatch({ complaints: [{ ...cs[0], rule: undefined }], scores: tagged('gap', 'body') })[0].caught).toBe(false);
  });
});

describe('critic brief (the safeguard: only scripted board shots, never builder shots, scores or the complaints)', () => {
  const view = (id, extra = {}) => ({ id, class: 'people', tier: 'd2', time: 'day', what: `view ${id}`, ...extra });
  const rules = [
    { id: 'body', line: 'shape', by: 'critic', text: 'People have believable bodies.' },
    { id: 'zfight', line: 'consistency', by: 'auto:flicker', text: 'No z-fighting.' },
    { id: 'mission', line: 'game', by: 'not_board', text: 'Missions are fun.', instead: 'playtest' },
  ];
  const keys = [
    { key: 'a', view: view('a'), ref: { shots: ['08'], frames: [], waiting: ['08'], status: WAITING } },
    { key: 'b__fcb3c79', view: view('b'), ref: { shots: ['07'], frames: [{ num: '07', game: 'GTA V', file: '07_cars_gta.png' }], waiting: [], status: 'on disk' } },
  ];
  const brief = criticBrief({ run: 'r1', n: 1, total: 1, keys, rules });
  it('names only the run sheets as images, one per key', () => {
    const images = brief.match(/[\w./-]+\.(png|jpe?g|webp)/gi) || [];
    expect(images.sort()).toEqual([sheetPath('r1', 'a'), sheetPath('r1', 'b__fcb3c79')].sort());
    for (const im of images) expect(im).toMatch(/^harness\/reports\/benchmark\/r1\/sheets\//);
  });
  it('lists the board rules with their ids under their lines, not the ones no picture shows', () => {
    expect(brief).toContain('[body] People have believable bodies.');
    expect(brief).toContain('[zfight] No z-fighting.');
    expect(brief).not.toContain('Missions are fun.');
  });
  it('says when a view waits for the owner frame and names a frame on disk by shot', () => {
    expect(brief).toMatch(/a: .*waiting for the owner's frame \(shot 08\)/);
    expect(brief).toMatch(/b__fcb3c79: .*reference frame: shot 07, GTA V/);
  });
  it('holds no builder scores or shots and no owner complaint, on the real register and ledger', () => {
    const ROOTR = path.resolve(import.meta.dirname, '..', '..');
    const reg = boardRules(JSON.parse(fs.readFileSync(path.join(ROOTR, 'harness/data/rules.json'), 'utf8')));
    const led = JSON.parse(fs.readFileSync(path.join(ROOTR, 'harness/data/benchmark_complaints.json'), 'utf8'));
    const data = JSON.parse(fs.readFileSync(path.join(ROOTR, 'harness/data/benchmark.json'), 'utf8'));
    const ks = data.views.map((v) => ({ key: v.id, view: v, ref: { shots: v.gameRef.shot, frames: [], waiting: v.gameRef.shot, status: WAITING } }));
    const b = criticBrief({ run: 'r2', n: 1, total: 1, keys: ks, rules: reg });
    expect(b).not.toMatch(/benchmark_complaints|builder|self-score|reality\.mjs score|harness\/reports\/(?!benchmark\/r2\/sheets\/)[\w/]+\.(png|jpe?g)/);
    for (const c of led.complaints) if (String(c.said || '').length > 25) expect(b, c.id).not.toContain(c.said.slice(0, 25));
    expect((b.match(/\.jpg/g) || []).length).toBe(data.views.length);
  });
});

describe('critic brief: the reference frames come from the target board (P2-143)', () => {
  // a scratch root with two game frames of the target board on disk; the views are in its area at day and night
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'critic-target-'));
  const gameF = (id, n, g, extra = {}) => ({ id, kind: 'game', file: `harness/design/reference/games/${n}_street_${g}.jpg`, game: g === 'gta' ? 'GTA V' : 'Watch Dogs 2', shot: n, why: 'w', signed: null, ...extra });
  const tb = { districts: [{ id: 'pd01', district: 'PD', street: 's', zones: ['PD-01'], areas: ['chandni_chowk_main'], lights: {
    day: { frames: [gameF('d_g1', '01', 'gta'), gameF('d_g2', '01', 'wd2', { signed: { words: 'yes', date: '2026-11-18', by: 'owner' } })] },
    dusk: { frames: [] }, night: { frames: [gameF('n_g1', '03', 'gta')] } } }] };
  for (const f of ['01_street_gta.jpg', '01_street_wd2.jpg']) { fs.mkdirSync(path.join(root, 'harness/design/reference/games'), { recursive: true }); fs.writeFileSync(path.join(root, 'harness/design/reference/games', f), 'x'); }
  const view = (id, extra) => ({ id, class: 'shopfronts', tier: 'd15', area: 'chandni_chowk_main', time: 'day', what: `view ${id}`, gameRef: { shot: ['21'], game: 'GTA V' }, ...extra });
  const own = { 21: [{ num: '21', game: 'GTA V', file: '21_shop_gta.jpg' }] };
  it('a street view takes the target frame first, signed first, with its status; files not on disk are left out', async () => {
    const { refOf } = await import('../../harness/bin/benchmark.mjs');
    const r = refOf(view('a'), own, tb, root);
    expect(r.status).toBe('target board');
    expect(r.frames.map((f) => f.target?.id || f.file)).toEqual(['d_g2', 'd_g1', '21_shop_gta.jpg']);
    expect(r.frames[0]).toMatchObject({ path: 'harness/design/reference/games/01_street_wd2.jpg', abs: path.join(root, 'harness/design/reference/games/01_street_wd2.jpg') });
    expect(r.target.frames.map((t) => [t.id, t.status])).toEqual([['d_g2', 'signed'], ['d_g1', 'default']]);
    // night frames are not on disk: the view falls back to its own shot frames
    expect(refOf(view('n', { time: 'night' }), own, tb, root)).toMatchObject({ status: 'on disk', target: null });
    // a close view keeps its close frame on the sheet and still carries the target
    const c = refOf(view('c', { tier: 'd2' }), own, tb, root);
    expect(c.frames.map((f) => f.target?.id || f.file)).toEqual(['21_shop_gta.jpg', 'd_g2', 'd_g1']);
    const brief = criticBrief({ run: 'r3', n: 1, total: 1, rules: [], keys: [{ key: 'a', view: view('a'), ref: r }, { key: 'c', view: view('c', { tier: 'd2' }), ref: c }, { key: 'j', view: view('j', { area: 'janpath' }), ref: refOf(view('j', { area: 'janpath' }), own, tb, root) }] });
    expect(brief).toMatch(/- a: .*target board frame d_g2 \(pd01, day, signed by the owner 2026-11-18\): Watch Dogs 2, shot 01; judge craft against it and content against the real photo/);
    expect(brief).toMatch(/- c: .*reference frame: shot 21, GTA V \(the close bar, on the sheet\); the street bar of its district is target board frame d_g2/);
    expect(brief).toMatch(/- j: .*reference frame: shot 21, GTA V\)$/m);
    // still no image but the sheets
    expect((brief.match(/[\w./-]+\.(png|jpe?g|webp)/gi) || []).every((im) => im.startsWith('harness/reports/benchmark/r3/sheets/'))).toBe(true);
    fs.rmSync(root, { recursive: true, force: true });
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
