// Tests for the zone states (P2-138): the pure logic of zones.mjs, the CLI on a scratch copy of the harness (HARNESS_ROOT,
// HARNESS_STATE=local, so the real zones.json and state are never touched), the reel and play copy readers, and the
// dashboard's zone map in Chromium on a scratch root (skipped when Chromium is missing).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import {
  tierOf, zonesFromBlocks, syncZones, checkZones, examStatus, newestReport, finalRefusal, blendRefusal, markFinal, markBlockout, zoneStates,
  zoneCounts, zoneLine, zonesView, readBlocks, dashboardZones, JUDGE_AGENT_REL, checkDistrictZones, districtZonesFromMap,
} from './zones.mjs';
import { validateStoryboard } from './reel_lib.mjs';
import { copyZones } from './playcopy.mjs';
import { launch } from './browser.mjs';
import { freePort } from './godotclient.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = import.meta.dirname;
const ZONES_CLI = path.join(HERE, 'zones.mjs');

const block = (id, reach, tiles, extra = {}) => ({ id, district: id.slice(0, 2), name: `Block ${id}`, reach, tiles, state: 'blockout', ...extra });
const BLOCKS = [block('PD-01', 'A', ['2_-19', '2_-20']), block('PD-S1', 'S', ['3_-19']), block('JP-H1', 'H', ['10_-5', '11_-5'])];
const AGENT_SHA = 'a'.repeat(64);
const hashes = (map) => (p) => (p in map ? map[p] : null);
const passExam = (at = '2026-11-20T10:00:00Z', inputs = { [JUDGE_AGENT_REL]: AGENT_SHA }) => ({ at, passed: true, inputs });
const PASSING = { boundaries: [{ id: 'b01', neighbour: 'PD-S1', pass: true }], transitions: [{ id: 't01', from: 'Purani Dilli', to: 'Station', pass: true }] };
const report = (zone, verdict, at = '2026-11-21T10:00:00Z', file = `harness/data/judge/${zone}/2026-11-21.json`, extra = PASSING) => ({ file, data: { zone, at, verdict, reasons: verdict === 'final' ? [] : ['the shopfronts are flat boxes'], ...extra } });

describe('zones.mjs pure logic', () => {
  it('tiers come from the block data: tier when given, else reach A, S, H', () => {
    expect([tierOf({ reach: 'A' }), tierOf({ reach: 'S' }), tierOf({ reach: 'H' }), tierOf({ tier: 'set', reach: 'A' }), tierOf({ reach: 'B' })]).toEqual(['walkable', 'set', 'strip', 'set', null]);
  });

  it('every zone starts blockout; a broken block is an error', () => {
    const z = zonesFromBlocks(BLOCKS);
    expect(z.map((x) => [x.id, x.tier, x.state, x.report])).toEqual([['PD-01', 'walkable', 'blockout', null], ['PD-S1', 'set', 'blockout', null], ['JP-H1', 'strip', 'blockout', null]]);
    expect(() => zonesFromBlocks([block('X', 'Q', ['0_0'])])).toThrow('no tier');
    expect(() => zonesFromBlocks([block('X', 'A', [])])).toThrow('no tiles');
    expect(() => zonesFromBlocks([BLOCKS[0], BLOCKS[0]])).toThrow('listed twice');
    expect(() => zonesFromBlocks([{ reach: 'A', tiles: ['0_0'] }])).toThrow('no id');
  });

  it('sync keeps states and history, adds and removes blocks, and refuses to drop a final zone without force', () => {
    const first = syncZones(null, BLOCKS, { source: 'x.json' });
    expect([first.added.length, first.removed.length, first.changed.length]).toEqual([3, 0, 0]);
    const fin = markFinal(first.data, 'PD-01', { report: 'r.json', exam: 'e', at: '2026-11-21T00:00:00Z' });
    const again = syncZones(fin, [...BLOCKS, block('PD-02', 'A', ['4_-19'])]);
    expect(again.added).toEqual(['PD-02']);
    expect(again.data.zones.find((z) => z.id === 'PD-01')).toMatchObject({ state: 'final', report: 'r.json', history: [{ to: 'final' }] });
    expect(again.data.source).toBe('x.json');
    // PD-01 gone, or its tiles changed: refused without force
    expect(syncZones(fin, BLOCKS.slice(1)).error).toContain('PD-01');
    expect(syncZones(fin, [block('PD-01', 'A', ['9_9']), ...BLOCKS.slice(1)]).error).toContain('judged as other places');
    const forced = syncZones(fin, [block('PD-01', 'A', ['9_9']), ...BLOCKS.slice(1)], { force: true });
    expect(forced.data.zones[0]).toMatchObject({ state: 'blockout', tiles: ['9_9'] });
    expect(forced.data.zones[0].history.at(-1).why).toContain('block changed');
    expect(syncZones(fin, BLOCKS.slice(1), { force: true }).removed).toEqual(['PD-01']);
    // a blockout zone may go or change freely
    expect(syncZones(first.data, BLOCKS.slice(1)).removed).toEqual(['PD-01']);
  });

  it('check lists every mismatch with the block data and every bad state', () => {
    const d = syncZones(null, BLOCKS).data;
    expect(checkZones(d, BLOCKS)).toEqual([]);
    const bad = { zones: [{ ...d.zones[0], state: 'done' }, { ...d.zones[1], tier: 'walkable' }, { ...d.zones[2], state: 'final' }, { id: 'ZZ-1', tier: 'set', tiles: ['0_0'], state: 'blockout', report: 'x' }] };
    const p = checkZones(bad, [...BLOCKS, block('PD-03', 'A', ['5_5'])]);
    expect(p).toEqual(expect.arrayContaining([
      'PD-03 is a block but not a zone (run zones.mjs sync)',
      'PD-S1: tier walkable in zones.json, set in the block data',
      'ZZ-1 is a zone but not a block',
      'PD-01: state done is not blockout or final',
      'JP-H1 is final without a judge report, exam and date',
      'ZZ-1 is blockout but still names a judge report',
    ]));
  });

  it('exam: missing, failed, undated, not naming the judge, stale, passed', () => {
    const h = hashes({ [JUDGE_AGENT_REL]: AGENT_SHA, 'harness/data/rules.json': 'b'.repeat(64) });
    expect(examStatus(null, h).reason).toContain('has not taken its entrance exam');
    expect(examStatus({ runs: [] }, h).ok).toBe(false);
    expect(examStatus({ at: '2026-11-20T00:00:00Z', passed: false, reason: '3 complaints missed' }, h).reason).toContain('failed: 3 complaints missed');
    expect(examStatus({ passed: true, inputs: { [JUDGE_AGENT_REL]: AGENT_SHA } }, h).reason).toContain('no date');
    expect(examStatus({ at: '2026-11-20T00:00:00Z', passed: true, inputs: {} }, h).reason).toContain('does not record which judge');
    expect(examStatus(passExam('2026-11-20T00:00:00Z', { [JUDGE_AGENT_REL]: 'c'.repeat(64) }), h).reason).toContain('changed since the last exam');
    expect(examStatus(passExam('2026-11-20T00:00:00Z', { [JUDGE_AGENT_REL]: AGENT_SHA, 'harness/data/gone.json': 'd' }), h).reason).toContain('is gone since the last exam');
    expect(examStatus(passExam(), h)).toEqual({ ok: true, at: '2026-11-20T10:00:00Z', reason: null });
    // runs: the last one counts, a pass then a fail is a fail
    expect(examStatus({ runs: [passExam(), { at: '2026-11-22T00:00:00Z', passed: false }] }, h).ok).toBe(false);
    expect(examStatus({ runs: [{ at: '2026-11-19T00:00:00Z', passed: false }, passExam()] }, h).ok).toBe(true);
    expect(examStatus({ ...passExam(), passed: undefined, verdict: 'pass' }, h).ok).toBe(true);
  });

  it('the newest report counts (by date, then file name)', () => {
    const a = report('PD-01', 'final', '2026-11-21T00:00:00Z', 'a.json');
    const b = report('PD-01', 'not_final', '2026-11-22T00:00:00Z', 'b.json');
    const c = { file: 'c.json', data: { zone: 'PD-01', verdict: 'final' } };
    expect(newestReport([a, b, c]).file).toBe('b.json');
    expect(newestReport([])).toBeNull();
  });

  it('final is refused at every missing step and allowed only with a judge, a passed fresh exam and a final report', () => {
    const data = syncZones(null, BLOCKS).data;
    const judge = { agent: true, tool: true };
    const hashOf = hashes({ [JUDGE_AGENT_REL]: AGENT_SHA });
    const ok = { data, id: 'PD-01', judge, exam: passExam(), reports: [report('PD-01', 'final')], hashOf };
    expect(finalRefusal(ok)).toBeNull();
    // not a zone: the ground outside a block never becomes final
    expect(finalRefusal({ ...ok, id: 'PD-1' })).toMatch(/^No zone PD-1\. .*close: PD-01.*drive-through or backdrop/);
    // the judge or its tool does not exist yet: names P2-136 and P2-139
    for (const j of [{ agent: false, tool: false }, { agent: true, tool: false }, { agent: false, tool: true }, undefined]) {
      const r = finalRefusal({ ...ok, judge: j });
      expect(r).toContain('the look judge does not exist yet');
      expect(r).toContain('P2-136');
      expect(r).toContain('P2-139');
    }
    expect(finalRefusal({ ...ok, exam: null })).toContain('has not taken its entrance exam');
    expect(finalRefusal({ ...ok, exam: { at: '2026-11-20T00:00:00Z', passed: false } })).toContain('last exam (2026-11-20T00:00:00Z) failed');
    expect(finalRefusal({ ...ok, hashOf: hashes({ [JUDGE_AGENT_REL]: 'e'.repeat(64) }) })).toContain('changed since the last exam');
    expect(finalRefusal({ ...ok, reports: [] })).toContain('no judge report for PD-01');
    expect(finalRefusal({ ...ok, reports: [report('PD-01', 'not_final')] })).toContain('says not_final, not final: the shopfronts are flat boxes');
    expect(finalRefusal({ ...ok, reports: [report('PD-01', 'final'), report('PD-01', 'not_final', '2026-11-22T00:00:00Z', 'later.json')] })).toContain('later.json says not_final');
    expect(finalRefusal({ ...ok, reports: [report('PD-02', 'final')] })).toContain('is for zone PD-02, not PD-01');
    expect(finalRefusal({ ...ok, reports: [report('PD-01', 'final', 'yesterday')] })).toContain('has no date');
    expect(finalRefusal({ ...ok, reports: [report('PD-01', 'final', '2026-11-19T00:00:00Z')] })).toContain('older than the exam that passed');
    // a report at the same moment as the exam counts; sets and strips can become final too
    expect(finalRefusal({ ...ok, reports: [report('PD-01', 'final', '2026-11-20T10:00:00Z')] })).toBeNull();
    expect(finalRefusal({ ...ok, id: 'JP-H1', reports: [report('JP-H1', 'final')] })).toBeNull();
    const fin = markFinal(data, 'PD-01', { report: 'r.json', exam: '2026-11-20T10:00:00Z', at: '2026-11-21T12:00:00Z' });
    expect(finalRefusal({ ...ok, data: fin })).toContain('already final');
  });

  it('P2-136 blending rule: a final report with a failing boundary view or transition drive cannot make its zone final', () => {
    const data = syncZones(null, BLOCKS).data;
    const ok = { data, id: 'PD-01', judge: { agent: true, tool: true }, exam: passExam(), hashOf: hashes({ [JUDGE_AGENT_REL]: AGENT_SHA }) };
    const with_ = (extra) => finalRefusal({ ...ok, reports: [report('PD-01', 'final', undefined, undefined, extra)] });
    expect(with_(PASSING)).toBeNull();
    expect(with_({ boundaries: [], transitions: [] })).toBeNull(); // a zone with no neighbour and no belt
    expect(with_({})).toContain('has no boundary views or transition drives');
    expect(with_({ boundaries: [] })).toContain('has no boundary views or transition drives');
    const b = with_({ ...PASSING, boundaries: [{ id: 'b01', neighbour: 'PD-S1', pass: true }, { id: 'b02', neighbour: 'PD-02', pass: false, note: 'finished fronts beside grey boxes' }] });
    expect(b).toBe('Refused: the newest judge report harness/data/judge/PD-01/2026-11-21.json has a failing boundary view: b02 with PD-02 (finished fronts beside grey boxes). PD-01 stays blockout.');
    expect(with_({ ...PASSING, boundaries: [{ id: 'b01', neighbour: 'PD-S1', pass: null, note: 'not shot' }] })).toContain('failing boundary view: b01 with PD-S1 (not shot)');
    const t = with_({ ...PASSING, transitions: [{ id: 't01', from: 'Purani Dilli', to: 'Station', pass: false, note: 'a hard line at Ajmeri Gate' }] });
    expect(t).toContain('has a failing transition drive: t01 Purani Dilli to Station (a hard line at Ajmeri Gate)');
    expect(blendRefusal({ boundaries: [{ pass: true }], transitions: [{ pass: 'yes' }] })).toContain('failing transition drive');
  });

  it('final, blockout, counts, lines and the dashboard view', () => {
    const data = syncZones(null, BLOCKS).data;
    const fin = markFinal(data, 'PD-S1', { report: 'harness/data/judge/PD-S1/x.json', exam: '2026-11-20T10:00:00Z', at: '2026-11-21T12:00:00Z' });
    expect(checkZones(fin, BLOCKS)).toEqual([]);
    expect(zoneStates(fin)).toEqual({ 'PD-01': 'blockout', 'PD-S1': 'final', 'JP-H1': 'blockout' });
    expect(zoneCounts(fin)).toEqual({ total: 3, final: 1, blockout: 2, finalIds: ['PD-S1'], byTier: { walkable: { final: 0, blockout: 1 }, set: { final: 1, blockout: 0 }, strip: { final: 0, blockout: 1 } } });
    expect(zoneLine(fin, 'PD-01')).toBe('PD-01 Block PD-01 (walkable): blockout, not the final look');
    expect(zoneLine(fin, 'PD-S1')).toBe('PD-S1 Block PD-S1 (set): final since 2026-11-21 (judge report harness/data/judge/PD-S1/x.json)');
    expect(zoneLine(fin, 'nope')).toBeNull();
    expect(zonesView(fin).zones.map((z) => [z.id, z.state, z.tiles.length])).toEqual([['PD-01', 'blockout', 2], ['PD-S1', 'final', 1], ['JP-H1', 'blockout', 2]]);
    expect(markBlockout(fin, 'PD-01', { reason: 'x', at: 't' }).error).toContain('already blockout');
    expect(markBlockout(fin, 'PD-S1', { reason: true, at: 't' }).error).toContain('needs --reason');
    expect(markBlockout(fin, 'XX', { reason: 'x', at: 't' }).error).toContain('No zone XX');
    const back = markBlockout(fin, 'PD-S1', { reason: 'the shutters regressed', at: '2026-11-25T00:00:00Z' }).data;
    expect(back.zones[1]).toMatchObject({ state: 'blockout', report: null, exam: null, date: null });
    expect(back.zones[1].history.map((h) => h.to)).toEqual(['final', 'blockout']);
    expect(checkZones(back, BLOCKS)).toEqual([]);
  });
});

describe('the real zones.json', () => {
  it('lists every block of the block data as a zone, all blockout today', () => {
    const real = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'zones.json'), 'utf8'));
    const { blocks } = readBlocks([path.join(HERE, '..', 'data', 'map', 'blocks.json'), path.join(HERE, '..', 'design', 'map', 'block_sheet.json')]);
    expect(checkZones(real, blocks)).toEqual([]);
    const c = zoneCounts(real);
    expect(c.total).toBe(blocks.length);
    expect(c.total).toBeGreaterThanOrEqual(82);
    expect(c.final).toBe(0);
    expect(c.byTier.walkable.blockout + c.byTier.set.blockout + c.byTier.strip.blockout).toBe(c.total);
  });

  it('lists the district zones of the zone map, each with its building set (P2-121)', () => {
    const real = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'zones.json'), 'utf8'));
    const map = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'areas', 'zone_map.json'), 'utf8'));
    expect(checkDistrictZones(real, map)).toEqual([]);
    expect(real.districtZones).toHaveLength(map.zones.length);
    expect(real.districtZones.find((z) => z.id === 'RL/Z-BUNG')).toEqual({ id: 'RL/Z-BUNG', district: 'RL', block: null, name: 'Lutyens bungalows, behind the hedges', set: 'lutyens_bungalow', archetype: 'lutyens_bungalow' });
  });

  it('sync copies the district zones, keeps them when no map is given, and check finds a drift', () => {
    const blocks = [{ id: 'PD-01', reach: 'A', tiles: ['1_1'] }];
    const map = { zones: [{ id: 'PD/PD-01', district: 'PD', block: 'PD-01', name: 'Red Fort crossing', set: 'heritage_fort_precinct', archetype: 'heritage_fort_precinct', rings: [] }, { id: 'PD/Z-MID', district: 'PD', block: null, name: 'The lanes', set: 'old_city_lanes', archetype: 'old_city_dense', rings: [] }] };
    const a = syncZones(null, blocks, { zoneMap: map });
    expect(a.data.districtZones).toEqual(districtZonesFromMap(map));
    expect(a.data.districtZones[1]).toEqual({ id: 'PD/Z-MID', district: 'PD', block: null, name: 'The lanes', set: 'old_city_lanes', archetype: 'old_city_dense' });
    expect(syncZones(a.data, blocks).data.districtZones).toEqual(a.data.districtZones);
    expect(checkDistrictZones(a.data, map)).toEqual([]);
    expect(checkDistrictZones({ zones: [] }, map)).toEqual(['zones.json has no districtZones: the zone map has zones (run zones.mjs sync)']);
    const drift = { ...a.data, districtZones: [{ ...a.data.districtZones[0], set: 'old_city_bazaar' }, { id: 'PD/Z-GONE', district: 'PD', block: null, name: 'x', set: 'y' }] };
    expect(checkDistrictZones(drift, map)).toEqual(['PD/PD-01: zones.json differs from the zone map (run zones.mjs sync)', 'PD/Z-MID is a district zone of the zone map but not in zones.json (run zones.mjs sync)', 'PD/Z-GONE is a district zone in zones.json but not in the zone map']);
    expect(checkDistrictZones({ zones: [] }, null)).toEqual([]);
  });
});

describe('zones.mjs CLI on a scratch root', () => {
  let root;
  const file = (...p) => path.join(root, ...p);
  const run = (...a) => spawnSync(process.execPath, [ZONES_CLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const zones = () => JSON.parse(fs.readFileSync(file('harness', 'data', 'zones.json'), 'utf8'));
  const put = (rel, data) => { fs.mkdirSync(path.dirname(file(rel)), { recursive: true }); fs.writeFileSync(file(rel), typeof data === 'string' ? data : JSON.stringify(data)); };
  const sha = (rel) => crypto.createHash('sha256').update(fs.readFileSync(file(rel))).digest('hex');
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'zones-'));
    put('harness/design/map/block_sheet.json', { blocks: BLOCKS });
    put('harness/kit.config.json', { game: 'T' });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('usage on --help, no command, a wrong flag, a wrong command or a missing zone id; nothing written', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('usage: node harness/bin/zones.mjs');
    for (const a of [[], ['list', '--bogus'], ['final', 'PD-01', '--force'], ['frobnicate'], ['final'], ['show', 'a', 'b'], ['sync', 'PD-01']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout + r.stderr, a.join(' ')).toContain('usage: node harness/bin/zones.mjs');
    }
    expect(fs.existsSync(file('harness', 'data', 'zones.json'))).toBe(false);
  });

  it('sync writes every block as blockout; check passes; list and show work; P2-210 blocks.json wins over the design sheet', () => {
    expect(run('list').status).toBe(1); // no zones.json yet
    const s = run('sync');
    expect(s.status, s.stderr).toBe(0);
    expect(s.stdout).toContain('3 zones from harness/design/map/block_sheet.json (0 final, 3 blockout)');
    expect(zones().zones.every((z) => z.state === 'blockout')).toBe(true);
    expect(run('check').stdout).toContain('zones check: ok, 3 zones');
    expect(run('list', '--tier', 'set').stdout).toContain('PD-S1  blockout set');
    expect(run('list', '--state', 'nope').status).toBe(2);
    expect(run('show', 'PD-01').stdout).toContain('PD-01 Block PD-01 (walkable): blockout, not the final look');
    expect(run('show', 'XX').status).toBe(1);
    put('harness/data/map/blocks.json', { blocks: [...BLOCKS, block('PD-02', 'A', ['4_-19'], { tier: 'walkable' })] });
    expect(run('check').status).toBe(1);
    expect(run('sync').stdout).toContain('4 zones from harness/data/map/blocks.json');
  });

  it('final is refused until the judge, its passed exam and a final report exist; then it writes; blockout sends it back', () => {
    run('sync');
    const before = fs.readFileSync(file('harness', 'data', 'zones.json'), 'utf8');
    const no = (pattern) => { const r = run('final', 'PD-01'); expect(r.status).toBe(1); expect(r.stdout).toMatch(pattern); expect(fs.readFileSync(file('harness', 'data', 'zones.json'), 'utf8')).toBe(before); };
    no(/the look judge does not exist yet\. P2-136 builds it .* P2-139 its entrance exam/);
    put('.claude/agents/look-judge.md', '# look judge v1\n');
    no(/look judge does not exist yet/); // the agent alone is not enough
    put('harness/bin/judge.mjs', '// judge\n');
    no(/has not taken its entrance exam \(harness\/data\/judge_exam\.json is missing; P2-139/);
    put('harness/data/judge_exam.json', { runs: [{ at: '2026-11-20T10:00:00Z', passed: false, reason: '2 of 11 complaints missed', inputs: { [JUDGE_AGENT_REL]: sha('.claude/agents/look-judge.md') } }] });
    no(/last exam .* failed: 2 of 11 complaints missed/);
    put('harness/data/judge_exam.json', { runs: [{ at: '2026-11-20T10:00:00Z', passed: true, inputs: { [JUDGE_AGENT_REL]: sha('.claude/agents/look-judge.md') } }] });
    no(/no judge report for PD-01/);
    put('harness/data/judge/PD-01/2026-11-21.json', { zone: 'PD-01', at: '2026-11-21T10:00:00Z', verdict: 'not_final', reasons: ['the stalls are boxes'] });
    no(/says not_final, not final: the stalls are boxes/);
    put('harness/data/judge/PD-01/2026-11-22.json', { zone: 'PD-01', at: '2026-11-22T10:00:00Z', verdict: 'final', reasons: [], boundaries: [{ id: 'b01', neighbour: 'PD-S1', pass: false, note: 'a change of kit at the line' }], transitions: [] });
    no(/has a failing boundary view: b01 with PD-S1 \(a change of kit at the line\)/);
    put('harness/data/judge/PD-01/2026-11-22.json', { zone: 'PD-01', at: '2026-11-22T10:00:00Z', verdict: 'final', reasons: [], boundaries: [{ id: 'b01', neighbour: 'PD-S1', pass: true }], transitions: [] });
    put('.claude/agents/look-judge.md', '# look judge v2, edited after the exam\n');
    no(/changed since the last exam .* the exam reruns whenever look-judge\.md or the rule digest changes/);
    put('.claude/agents/look-judge.md', '# look judge v1\n');
    const ok = run('final', 'PD-01');
    expect(ok.status, ok.stdout + ok.stderr).toBe(0);
    expect(ok.stdout).toContain('PD-01 is final: harness/data/judge/PD-01/2026-11-22.json');
    expect(zones().zones[0]).toMatchObject({ state: 'final', report: 'harness/data/judge/PD-01/2026-11-22.json', exam: '2026-11-20T10:00:00Z' });
    expect(run('check').status).toBe(0);
    expect(run('list', '--state', 'final').stdout).toContain('PD-01  final');
    expect(run('final', 'PD-01').stdout).toContain('already final');
    // the block data drops PD-01: sync refuses without --force
    put('harness/design/map/block_sheet.json', { blocks: BLOCKS.slice(1) });
    expect(run('sync').status).toBe(1);
    put('harness/design/map/block_sheet.json', { blocks: BLOCKS });
    expect(run('blockout', 'PD-01').status).toBe(1);
    const back = run('blockout', 'PD-01', '--reason', 'the stalls regressed');
    expect(back.status).toBe(0);
    expect(zones().zones[0]).toMatchObject({ state: 'blockout', report: null });
    expect(run('show', 'PD-01').stdout).toContain('-> blockout: the stalls regressed');
  });
});

describe('readers: reels and the play copy', () => {
  it('a reel shot of a blockout zone, or of no zone, is a warning; a final zone or no zone field is quiet', () => {
    const sb = { shots: [
      { id: 'a', duration_s: 2, zone: 'PD-01', keys: [{ pos: [0, 1, 0] }] },
      { id: 'b', duration_s: 2, zone: 'PD-S1', keys: [{ pos: [0, 1, 0] }] },
      { id: 'c', duration_s: 2, zone: 'XX-9', keys: [{ pos: [0, 1, 0] }] },
      { id: 'd', duration_s: 2, keys: [{ pos: [0, 1, 0] }] },
    ] };
    const v = validateStoryboard(sb, { zones: { 'PD-01': 'blockout', 'PD-S1': 'final' } });
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual(['shot a: zone PD-01 is blockout: the reel shows work in progress, not the final look', 'shot c: zone XX-9 is not a zone of harness/data/zones.json']);
    expect(validateStoryboard(sb).warnings).toEqual([]); // no zone file: nothing to say
  });

  it('the play copy records the zone states of its commit', () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'zones-git-'));
    try {
      const g = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
      g('init', '-q');
      fs.mkdirSync(path.join(repo, 'harness', 'data'), { recursive: true });
      fs.writeFileSync(path.join(repo, 'a.txt'), 'x');
      g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'one');
      expect(copyZones('HEAD', repo)).toBeNull(); // no zones.json at that commit
      const d = markFinal(syncZones(null, BLOCKS).data, 'JP-H1', { report: 'r', exam: 'e', at: '2026-11-21T00:00:00Z' });
      fs.writeFileSync(path.join(repo, 'harness', 'data', 'zones.json'), JSON.stringify(d));
      g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'two');
      expect(copyZones('HEAD', repo)).toEqual({ final: 1, total: 3, finalIds: ['JP-H1'] });
    } finally { fs.rmSync(repo, { recursive: true, force: true }); }
  });

  it('dashboardZones adds the map edge and is null without zones.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zones-dash-'));
    try {
      const zf = path.join(dir, 'zones.json'), ef = path.join(dir, 'edge.json');
      expect(dashboardZones(zf, ef)).toBeNull();
      fs.writeFileSync(zf, JSON.stringify(syncZones(null, BLOCKS).data));
      fs.writeFileSync(ef, JSON.stringify({ polygon: [[0, 0], [1, 0], [1, 1]] }));
      const v = dashboardZones(zf, ef);
      expect(v.edge).toHaveLength(3);
      expect(v.tileM).toBe(250);
      expect(v.counts.total).toBe(3);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('dashboard: the Map health map colours final and blockout zones', () => {
  let proc = null, browser = null, url = '', skip = '', root = '';
  const file = (...p) => path.join(root, 'harness', ...p);
  beforeAll(async () => {
    try { ({ browser } = await launch()); } catch (e) { skip = `no Chromium (${String(e.message).split('\n')[0]})`; return; }
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'zones-ui-'));
    for (const d of ['state', 'data', 'reports', 'requests', 'dashboard', 'design/map/roads']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [], tasks: [] }));
    const d = markFinal(syncZones(null, BLOCKS).data, 'PD-S1', { report: 'r.json', exam: 'e', at: '2026-11-21T00:00:00Z' });
    fs.writeFileSync(file('data', 'zones.json'), JSON.stringify(d));
    fs.writeFileSync(file('design', 'map', 'roads', 'edge.json'), JSON.stringify({ polygon: [[-1, 6], [4, 6], [4, 0], [-1, 0]] }));
    fs.cpSync(path.join(HERE, '..', 'dashboard'), file('dashboard'), { recursive: true });
    const header = path.join(HERE, '..', '..', 'public', 'assets', 'keyart', 'dash_header.jpg'); // a 404 would be a console error
    if (fs.existsSync(header)) { fs.mkdirSync(path.join(root, 'public', 'assets', 'keyart'), { recursive: true }); fs.copyFileSync(header, path.join(root, 'public', 'assets', 'keyart', 'dash_header.jpg')); }
    const port = await freePort();
    url = `http://localhost:${port}`;
    proc = spawn(process.execPath, [path.join(HERE, 'dashboard.mjs')], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local', HARNESS_DASHBOARD_PORT: String(port) }, stdio: 'ignore' });
    for (let n = 0; n < 50; n++) {
      try { if ((await fetch(`${url}/api/ping`)).ok) return; } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    skip = 'the dashboard did not start';
  }, 30000);
  afterAll(async () => { await browser?.close(); proc?.kill(); if (root) fs.rmSync(root, { recursive: true, force: true }); });

  it('one final zone in green, two blockout in grey, with the count in the heading', async (ctx) => {
    if (skip) return ctx.skip(skip);
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url);
    await page.click('[data-tab="map"]');
    await page.waitForSelector('#p-map #zonesMap');
    expect(await page.locator('#zonesHead').innerText()).toBe('Zones: 1 of 3 final');
    const fill = (id) => page.locator(`[data-zone="${id}"]`).getAttribute('fill');
    expect(await page.locator('[data-zone-state="final"]').count()).toBe(1);
    expect(await page.locator('[data-zone-state="blockout"]').count()).toBe(2);
    expect(await fill('PD-S1')).toBe('var(--moss)');
    expect(await fill('PD-01')).toBe('#4a4a4a');
    expect(await page.locator('[data-zone="JP-H1"] rect').count()).toBe(2);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);
});
