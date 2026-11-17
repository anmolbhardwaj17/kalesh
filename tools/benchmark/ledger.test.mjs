// The complaint ledger logic (P2-133): coverage, repeats, the bug on a missed check, caught states, the quick views
// and their cap, the refusals of checkLedger; and the real ledger data (every complaint of 13 to 15 Nov, the held tasks).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isoWeek, localDate, coverage, repeats, enforcedChecks, bugDraft, caughtState, replayResults, quickViews, checkLedger, ledgerViews, ledgerSummary, LEDGER_CLASSES } from './ledger.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

const RULES = { rules: [
  { id: 'night_colour', class: 'light_logic', status: 'enforced', enforced_by: ['auto:cast', 'critic:night_colour'] },
  { id: 'glow_natural', class: 'light_logic', status: 'enforced', enforced_by: ['critic:glow_natural'] },
  { id: 'wl_time', class: 'light_logic', status: 'not_enforced', enforced_by: [] },
  { id: 'ci_frame', class: 'reel', status: 'pending', enforced_by: [] },
  { id: 're_vertical', class: 'reel', status: 'enforced', enforced_by: ['script:harness/bin/reel.mjs#1080x1920'] },
  { id: 'old_photos', class: 'not_from_photos', status: 'not_enforced', enforced_by: [] },
] };
const BOARD = { sharedFiles: ['game/render/style_runner.gd'], classes: { lamps: { files: ['game/render/street_lamp*.gd'] }, roads: { files: ['game/render/road_look.gd'] } }, areas: {}, views: [
  { id: 'lamps_a', class: 'lamps' }, { id: 'lamps_b', class: 'lamps' }, { id: 'road_a', class: 'roads' }, { id: 'road_b', class: 'roads' }, { id: 'unused', class: 'roads' },
] };
const C = (o) => ({ date: '2026-11-14', said: 'x', class: 'light_logic', rule: 'night_colour', views: ['lamps_a'], ...o });

describe('dates and weeks', () => {
  it('ISO weeks start on Monday and cross the year correctly', () => {
    expect(isoWeek('2026-11-13')).toBe('2026-W46');
    expect(isoWeek('2026-11-15')).toBe('2026-W46'); // Sunday
    expect(isoWeek('2026-11-16')).toBe('2026-W47'); // Monday
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
    expect(isoWeek('2026-01-01')).toBe('2026-W01');
    expect(() => isoWeek('soon')).toThrow();
  });
  it('local dates use the owner offset (IST is +330 min)', () => {
    expect(localDate('2026-11-14T20:00:00Z', 330)).toBe('2026-11-15');
    expect(localDate('2026-11-14T18:00:00Z', 330)).toBe('2026-11-14');
  });
});

describe('coverage', () => {
  const ledger = { ledger: { range: { from: '2026-11-13', to: '2026-11-15', utcOffsetMin: 330 } }, complaints: [C({ id: 'c1', inbox: 'mmaaaaaa1', also: ['mmaaaaaa2'] })], notViews: [{ id: 'n', inbox: 'mmaaaaaa3, mmaaaaaa9' }], triage: { mmaaaaaa4: 'process', mmold0001: 'map' } };
  const inbox = [
    { id: 'mmaaaaaa1', ts: '2026-11-13T10:00:00Z' }, { id: 'mmaaaaaa2', ts: '2026-11-14T10:00:00Z' }, { id: 'mmaaaaaa3', ts: '2026-11-14T11:00:00Z' },
    { id: 'mmaaaaaa4', ts: '2026-11-15T10:00:00Z' }, { id: 'mmaaaaaa5', ts: '2026-11-15T12:00:00Z' },
    { id: 'mmaaaaaa6', ts: '2026-11-15T19:00:00Z' }, // 16 Nov in IST: outside the range
    { id: 'mmaaaaaa7', ts: '2026-11-12T18:40:00Z' }, // 13 Nov 00:10 IST: inside
  ];
  it('names every message of the range that is not a complaint, a notView or triaged', () => {
    const r = coverage({ inbox, ledger });
    expect(r.messages).toBe(6);
    expect(r.complaints).toBe(2);
    expect(r.notViews).toBe(1);
    expect(r.triaged).toEqual({ process: 1 });
    expect(r.missing).toEqual(['mmaaaaaa5', 'mmaaaaaa7']);
    expect(r.stale).toEqual(['mmold0001']);
  });
  it('an empty inbox covers nothing and misses nothing', () => {
    expect(coverage({ inbox: [], ledger })).toMatchObject({ messages: 0, missing: [] });
  });
});

describe('repeats per class per week', () => {
  it('the first complaint of a class is not a repeat, every later one is, by date then order', () => {
    const r = repeats([C({ id: 'b', date: '2026-11-15' }), C({ id: 'a', date: '2026-11-13' }), C({ id: 'x', class: 'reel', date: '2026-11-14' }), C({ id: 'c', date: '2026-11-17' })]);
    expect(r.weeks).toEqual(['2026-W46', '2026-W47']);
    expect(r.classes.light_logic['2026-W46']).toMatchObject({ complaints: 2, repeats: 1, ids: ['a', 'b'] });
    expect(r.classes.light_logic['2026-W47']).toMatchObject({ complaints: 1, repeats: 1 });
    expect(r.classes.reel['2026-W46']).toMatchObject({ complaints: 1, repeats: 0 });
    expect(r.total).toEqual({ '2026-W46': 1, '2026-W47': 1 });
  });
  it('no complaints, no weeks', () => { expect(repeats([])).toEqual({ weeks: [], classes: {}, total: {} }); });
});

describe('the check that should have caught it', () => {
  it('its own enforced rule, narrowed by its check list', () => {
    expect(enforcedChecks(C({}), RULES)).toEqual([{ rule: 'night_colour', checks: ['auto:cast', 'critic:night_colour'] }]);
    expect(enforcedChecks(C({ check: ['auto:cast'] }), RULES)).toEqual([{ rule: 'night_colour', checks: ['auto:cast'] }]);
    expect(enforcedChecks(C({ check: ['critic:unrelated'] }), RULES)).toEqual([{ rule: 'night_colour', checks: ['auto:cast', 'critic:night_colour'] }]);
  });
  it('an unenforced rule falls back to the frame-judging checks of its class', () => {
    expect(enforcedChecks(C({ rule: 'wl_time' }), RULES).map((h) => h.rule)).toEqual(['night_colour', 'glow_natural']);
  });
  it('a class with no enforced judging check gives none (a format script never counts)', () => {
    expect(enforcedChecks(C({ class: 'reel', rule: 'ci_frame' }), RULES)).toEqual([]);
    expect(enforcedChecks(C({ class: 'not_from_photos', rule: 'old_photos' }), RULES)).toEqual([]);
  });
  it('the bug draft is priority 1 on the check, names the views and is a bug with 3 acceptance lines', () => {
    const c = C({ id: 'c_new', inbox: 'mmabcdef1' });
    const d = bugDraft(c, enforcedChecks(c, RULES), { earlier: 2 });
    expect(d).toMatchObject({ priority: 1, kind: 'bug', type: 'bug', agent: 'builder', phase: 'P2' });
    expect(d.title).toBe('Check missed a light_logic complaint: auto:cast, critic:night_colour (c_new)');
    expect(d.desc).toContain('a repeat (2 earlier in this class)');
    expect(d.desc).toContain('lamps_a');
    expect(d.desc).toContain('inbox mmabcdef1');
    expect(d.accept).toHaveLength(3);
  });
});

describe('caught states', () => {
  it('caught only when the replay flagged the old build through its own check', () => {
    expect(caughtState(C({}), RULES)).toBe('not replayed');
    expect(caughtState(C({ replay: { run: 'r', caught: false, by: [] } }), RULES)).toBe('missed');
    expect(caughtState(C({ replay: { run: 'r', caught: true, by: ['auto cast'] } }), RULES)).toBe('caught');
    expect(caughtState(C({ replay: { run: 'r', caught: true, by: ['critic light 5'] } }), RULES)).toBe('caught');
    // an auto check the complaint does not name is not its catch
    expect(caughtState(C({ rule: 'glow_natural', replay: { run: 'r', caught: true, by: ['auto speckle'] } }), RULES)).toBe('missed');
  });
  it('replay results key each complaint by its build; unshot complaints are not replayed', () => {
    const cs = [C({ id: 'a', build: 'abc1234', lines: ['light'], match: 'amber', auto: ['cast'] }), C({ id: 'b', build: 'fff0000', lines: ['light'], match: 'x' }), C({ id: 'r', class: 'reel', views: [] })];
    const res = replayResults(cs, { run: 'r1', auto: { 'lamps_a__abc1234': [{ check: 'cast', ok: false, note: 'warm' }] }, shotKeys: ['lamps_a__abc1234'] });
    expect(res.a).toMatchObject({ run: 'r1', caught: true, by: ['auto cast'] });
    expect(res.b).toBeNull();
    expect('r' in res).toBe(false);
  });
});

describe('quick views (the time cost)', () => {
  const ledger = { ledger: { quick: { maxSec: 12, msPerView: 4000, bootMs: 2000, skip: ['tools/bake/**', 'game/world/tiles/**', 'harness/**'] } }, complaints: [C({ views: ['lamps_a', 'lamps_b', 'road_a'] })], held: { 'P2-1': { items: [{ class: 'empty', views: ['road_b'] }] } } };
  it('tooling and map data add nothing', () => {
    const r = quickViews({ ledger, board: BOARD, changed: ['harness/bin/x.mjs', 'tools/bake/a.ts', 'game/world/tiles/1_2.ktl'] });
    expect(r).toMatchObject({ views: [], estSec: 0, skipped: 3, files: 0 });
  });
  it('a look change re-shoots only the ledger views its globs touch', () => {
    const r = quickViews({ ledger, board: BOARD, changed: ['game/render/street_lamps.gd'] });
    expect(r.views).toEqual(['lamps_a', 'lamps_b']);
    expect(r.estSec).toBe(10);
    expect(r.why.lamps_a).toContain('class lamps');
  });
  it('views no complaint names are never shot, and the cap trims the rest', () => {
    const r = quickViews({ ledger, board: BOARD, changed: ['game/render/style_runner.gd'] });
    expect(r.views).toEqual(['lamps_a', 'lamps_b']); // 2 s + 2 x 4 s fits 12 s; a third would not
    expect(r.trimmed).toEqual(['road_a', 'road_b']); // complaint views before held views
    expect([...r.views, ...r.trimmed]).not.toContain('unused');
  });
  it('the ledger views weigh complaints over held items', () => {
    expect([...ledgerViews(ledger)]).toEqual([['lamps_a', 2], ['lamps_b', 2], ['road_a', 2], ['road_b', 1]]);
  });
});

describe('checkLedger refusals', () => {
  it('refuses a bad class, a missing view, a missing rule, a reel with no cut, bad triage and a broken held item', () => {
    const bad = checkLedger({
      complaints: [C({ id: 'a', class: 'nice' }), C({ id: 'b', views: [] }), C({ id: 'c', views: ['nope'] }), C({ id: 'd', rule: 'missing' }), C({ id: 'e', class: 'reel', views: [] }), C({ id: 'a' }), C({ id: 'f', date: '14 Nov' }), C({ id: 'g', check: ['eyes'] })],
      triage: { mm1234567: 'chat' },
      held: { 'P2-1': { items: [{ class: 'empty', views: [], complaint: 'zz' }] }, 'P2-2': { items: [] } },
    }, { board: BOARD, rules: RULES });
    const txt = bad.join('\n');
    for (const s of ['a: class nice', 'b: no permanent view', 'c: view nope', 'd: rule missing', 'e: a reel complaint names the cut', 'a: duplicate id', 'f: date', 'g: check eyes', 'triage mm1234567: kind chat', 'held P2-1 item 1: no permanent view', 'complaint zz', 'held P2-2: no items']) expect(txt).toContain(s);
  });
  it('a sound ledger has no problems', () => {
    expect(checkLedger({ complaints: [C({ id: 'a' }), C({ id: 'r', class: 'reel', rule: 'ci_frame', views: [], reel: 'cut 1' })], triage: { mm1234567: 'map: x' } }, { board: BOARD, rules: RULES })).toEqual([]);
  });
});

describe('the real ledger (harness/data/benchmark_complaints.json)', () => {
  const ledger = read('harness/data/benchmark_complaints.json');
  const board = read('harness/data/benchmark.json');
  const rules = read('harness/data/rules.json');
  it('is sound against the board views and the rule registry', () => {
    expect(checkLedger(ledger, { board, rules })).toEqual([]);
  });
  it('holds the 13 to 15 Nov complaints, every one with a class and a view or a cut', () => {
    expect(ledger.complaints.length).toBeGreaterThanOrEqual(53);
    for (const c of ledger.complaints) {
      expect(LEDGER_CLASSES, c.id).toContain(c.class);
      expect(c.class === 'reel' ? Boolean(c.reel) : c.views.length > 0, c.id).toBe(true);
    }
  });
  it('maps each of the 32 held tasks to ledger classes with views', () => {
    const held = Object.keys(ledger.held).filter((k) => !k.startsWith('_'));
    expect(held).toHaveLength(32);
    for (const id of ['P2-001', 'P2-014', 'P2-036', 'P2-040', 'P2-102', 'P2-112', 'P2-116', 'P2-166']) expect(held).toContain(id);
    const s = ledgerSummary({ ledger, rules });
    for (const h of s.held) expect(h.classes.length, h.task).toBeGreaterThan(0);
  });
});
