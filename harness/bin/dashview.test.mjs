import { describe, it, expect } from 'vitest';
import { isParked, makeableNow, cardCounts, playtestsWaiting, greySummary, lastScenarioRuns, greyTasks, perfTrend, forYouItems, GREY_TASKS } from './dashview.mjs';

const card = (id, extra = {}) => ({ id, prompt: 'make it', status: 'waiting', priority: 2, batch: 'B1', kind: 'texture', ...extra });

describe('art cards: now vs parked', () => {
  it('parks "Later" batches and parked: true', () => {
    expect(isParked(card('a', { batch: 'Later: vehicles (wait for the spec)' }))).toBe(true);
    expect(isParked(card('a', { batch: 'later' }))).toBe(true);
    expect(isParked(card('a', { parked: true }))).toBe(true);
    expect(isParked(card('a', { batch: 'B2-walls' }))).toBe(false);
    expect(isParked(card('a', { batch: null }))).toBe(false);
  });
  it('makeable now needs a prompt, an open status and no parking', () => {
    expect(makeableNow(card('a'))).toBe(true);
    expect(makeableNow(card('a', { status: 'ready' }))).toBe(false);
    expect(makeableNow(card('a', { prompt: '' }))).toBe(false);
    expect(makeableNow(card('a', { status: 'redo', batch: 'Later: x' }))).toBe(false);
    expect(makeableNow({ id: 'v', status: 'waiting' }, { voice: true })).toBe(true);
  });
  it('counts now, priority 1, redo and parked apart', () => {
    const c = cardCounts({
      images: [card('a', { priority: 1 }), card('b', { status: 'redo' }), card('c', { batch: 'Later: v' }), card('d', { batch: 'Later: v', status: 'redo' }), card('e', { status: 'ready' })],
      sfx: [card('s')], music: [], lines: [{ id: 'l1', status: 'waiting' }],
    });
    expect(c).toMatchObject({ now: 4, priority1: 1, redo: 1, parked: 2, parkedRedo: 1, parkedBatches: ['Later: v'] });
  });
});

describe('playtests waiting', () => {
  const phases = [{ id: 'P0', status: 'done', name: 'Adopt', playtest: ['a'] }, { id: 'P1', status: 'done', name: 'Pilot', playtest: ['a', 'b'] }, { id: 'P2', status: 'active', playtest: ['x'] }];
  it('the newest done phase waits until its notes arrive', () => {
    expect(playtestsWaiting(phases, []).map((p) => [p.id, p.items])).toEqual([['P1', 2]]);
    expect(playtestsWaiting(phases, [{ text: 'Playtest notes for P1:\nOK: a' }])).toEqual([]);
  });
});

describe('grey test summary', () => {
  const frame = { ok: true, network: { draft: '24' }, tiles: { bakeHash: 'f1', tiles: 2000 }, pieces: { built: { km: 368.2 } }, gates: { ok: true }, invariants: [{ id: 'A', ok: true }, { id: 'B', ok: false }], findings: [1, 2], roadUnderGround: { points: 53, tiles: 19 }, reach: { bareStubs: 0, withBarriers: { car: { notReached: { pieces: 27 } } } } };
  const edges = { bakeHash: 'f1', reach: { modes: { car: { designMain: { laneKm: 903.3, reachedLaneKm: 893.8, notReached: { pieces: 30 } } }, auto: { designMain: { laneKm: 100, reachedLaneKm: 50, notReached: { pieces: 3 } } } }, bareStubs: { count: 2 } }, push: { ok: true, tally: { 'car:held': 68, 'car:short': 1, 'auto:short': 2 } } };
  it('reads hash, reach per mode, stubs, road under ground and the push', () => {
    const g = greySummary(frame, edges, { frameAt: 't1' });
    expect(g.bakeHash).toBe('f1');
    expect(g.at).toBe('t1');
    expect(g.invariantsFailed).toEqual(['B']);
    expect(g.reach[0]).toMatchObject({ mode: 'car', pct: 98.9, notReached: 30 });
    expect(g.reach[1]).toMatchObject({ mode: 'auto', pct: 50 });
    expect(g.reach[2]).toMatchObject({ mode: 'two_wheeler', pct: null, notReached: null });
    expect(g.bareStubs).toBe(2);
    expect(g.roadUnderGround).toEqual({ points: 53, tiles: 19 });
    expect(g.push).toEqual({ ok: true, short: 3 });
  });
  it('falls back to the frame bake alone, and null with neither', () => {
    const g = greySummary(frame, null);
    expect(g.reach[0]).toMatchObject({ notReached: 27, pct: null });
    expect(g.bareStubs).toBe(0);
    expect(g.push).toBe(null);
    expect(greySummary(null, null)).toBe(null);
  });
});

describe('last scenario runs', () => {
  it('keeps the newest result per scenario', () => {
    const reps = [
      { at: '2026-11-16T08:00:00Z', mode: 'only', scenarios: { grey_core_drive: { ok: false, errors: ['script harness/verify/scripts/x.js: stuck at 10 m'] } } },
      { at: '2026-11-16T09:00:00Z', mode: 'only', commit: 'abc', scenarios: { grey_core_drive: { ok: true, ms: 5 } } },
      { at: '2026-11-16T07:00:00Z', mode: 'only', scenarios: { grey_edges_push: { ok: false, errors: ['script a.js: auto got past'] } } },
    ];
    const r = lastScenarioRuns(reps);
    expect(r.grey_core_drive).toMatchObject({ ok: true, commit: 'abc', at: '2026-11-16T09:00:00Z', error: null });
    expect(r.grey_edges_push).toMatchObject({ ok: false, error: 'auto got past' });
    expect(lastScenarioRuns([], ['x'])).toEqual({ x: null });
  });
});

describe('grey tasks', () => {
  it('lists the named tasks and open grey titled ones, in id order', () => {
    const tasks = [
      { id: 'P2-206', title: 'Grey test 15', status: 'todo' },
      { id: 'P2-192', title: 'Grey test 2', status: 'done' },
      { id: 'P2-999', title: 'Grey test 99: new', status: 'todo' },
      { id: 'P2-998', title: 'Grey test 98: old', status: 'skipped' },
      { id: 'P2-10', title: 'Something else', status: 'todo' },
    ];
    expect(greyTasks(tasks).map((t) => t.id)).toEqual(['P2-192', 'P2-206', 'P2-999']);
    expect(GREY_TASKS).toContain('P2-193');
  });
});

describe('perf trend', () => {
  it('keeps the last n points per scene, oldest first', () => {
    const reps = [3, 1, 2].map((i) => ({ at: `2026-11-16T0${i}:00:00Z`, commit: `c${i}`, scenarios: { perf_baseline: { perf: { cpuMs: { p95: i + 0.123 }, drawCalls: 700 + i } }, other: { ok: true } } }));
    const t = perfTrend(reps, null, 2);
    expect(t).toHaveLength(1);
    expect(t[0].name).toBe('perf_baseline');
    expect(t[0].points.map((p) => p.commit)).toEqual(['c2', 'c3']);
    expect(t[0].points[1]).toMatchObject({ cpuP95: 3.12, drawCalls: 703 });
    // the same run read twice (two checkouts) counts once
    expect(perfTrend([...reps, ...reps], null, 12)[0].points).toHaveLength(3);
  });
});

describe('for you now', () => {
  it('orders notices, sign-offs, playtests, redo and cards, capped at max', () => {
    const r = forYouItems({
      notices: [{ text: 'Push failed\nmore' }],
      signoffs: [{ label: 'Style', signed: true }, { label: 'Map', signed: false }],
      phases: [{ id: 'P1', name: 'Pilot', status: 'done', playtest: ['a'] }],
      inbox: [],
      requests: { images: [card('a', { status: 'redo' }), card('b', { priority: 1 }), card('c', { batch: 'Later: v' })] },
      play: { builtAt: '2026-11-16T10:00:00Z', sha: 'abc' }, now: Date.parse('2026-11-16T12:00:00Z'),
    }, 5);
    expect(r.items.map((i) => i.kind)).toEqual(['notice', 'signoff', 'playtest', 'redo', 'cards']);
    expect(r.items[0].text).toBe('Push failed');
    expect(r.items[4].text).toBe('1 art card to make, 1 of them priority 1.');
    expect(r.more).toBe(1);
    expect(r.cards.parked).toBe(1);
    // badge: 2 cards now (b, and a as a redo) + 1 notice + 1 playtest + 1 unsigned; the parked card is not counted
    expect(r.badge).toBe(5);
  });
  it('is empty when nothing needs the owner', () => {
    expect(forYouItems({}).items).toEqual([]);
    expect(forYouItems({}).badge).toBe(0);
  });
});
