// P2-069: reality match scores, status, worst first, coverage and redo requests.
import { describe, it, expect } from 'vitest';
import { LINES, checkScores, judge, applyScore, setStatus, statusOf, rows, coverage, redoRequest, openRequests } from './scores.mjs';

const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));

describe('scores', () => {
  it('checks every line is 0 to 10 in halves', () => {
    expect(checkScores(all(7))).toEqual([]);
    expect(checkScores({ ...all(7), wear: undefined })).toEqual(['wear: missing']);
    expect(checkScores({ ...all(7), light: 11 })[0]).toMatch(/light/);
    expect(checkScores({ ...all(7), light: 7.3 })[0]).toMatch(/halves/);
  });
  it('passes on average 8 with no line under 6', () => {
    expect(judge(all(8)).pass).toBe(true);
    expect(judge({ ...all(9), wear: 5 }).pass).toBe(false);
    expect(judge({ ...all(9), wear: 5 }).low).toEqual(['wear']);
    expect(judge({ ...all(8), wear: 7.5 }).pass).toBe(false);
  });
  it('keeps the previous score as history and counts fix rounds', () => {
    const data = { objects: [] };
    const a = applyScore(data, 'plot_bins', all(3), { date: '2026-11-15', note: 'boxes' });
    expect(a.status).toBe('redo');
    expect(a.round).toBe(1);
    const b = applyScore(data, 'plot_bins', all(8), { date: '2026-11-16' });
    expect(b.pass).toBe(true);
    expect(b.round).toBe(2);
    expect(b.history).toHaveLength(1);
    expect(b.history[0].average).toBe(3);
    expect(data.objects).toHaveLength(1);
    expect(() => applyScore(data, 'x', { shape: 2 })).toThrow(/missing/);
  });
  it('sets a work status', () => {
    const data = { objects: [] };
    setStatus(data, 'plot_booth', 'in_progress');
    expect(data.objects[0].status).toBe('in_progress');
    expect(() => setStatus(data, 'plot_booth', 'done')).toThrow();
  });
});

describe('status, rows and coverage', () => {
  const catalog = { entries: [
    { id: 'plot_bins', name: 'Bins', kind: 'street_prop', usage: { count: 25 }, visibility: 1000 },
    { id: 'plot_booth', name: 'Booth', kind: 'street_prop', usage: { count: 13 }, visibility: 500 },
    { id: 'kit_ac', name: 'AC', kind: 'kit_piece', usage: { count: 9 }, visibility: 10 },
    { id: 'bus_stop', name: 'Bus stop', kind: 'street_prop', status: 'missing', usage: { count: 0 } },
  ] };
  const data = { objects: [] };
  applyScore(data, 'plot_bins', all(3), { date: '2026-11-15' });
  applyScore(data, 'kit_ac', all(8), { date: '2026-11-15' });
  it('gives each entry a status', () => {
    expect(statusOf(catalog.entries[0], data.objects[0])).toBe('redo');
    expect(statusOf(catalog.entries[1], null)).toBe('not_scored');
    expect(statusOf(catalog.entries[3], null)).toBe('missing');
    expect(statusOf(catalog.entries[2], data.objects[1])).toBe('ok');
  });
  it('an owner redo after the last score turns ok into redo until it is closed', () => {
    const req = { ...redoRequest('kit_ac', 'looks like a box', 'owner', new Date('2026-11-16T10:00:00Z')) };
    expect(statusOf(catalog.entries[2], data.objects[1], [req])).toBe('redo');
    expect(statusOf(catalog.entries[2], data.objects[1], [{ ...req, done: true }])).toBe('ok');
  });
  it('lists worst first: scored by average, then unscored by visibility, missing last', () => {
    const r = rows(catalog, data);
    expect(r.map((x) => x.id)).toEqual(['plot_bins', 'kit_ac', 'plot_booth', 'bus_stop']);
  });
  it('counts coverage', () => {
    const c = coverage(catalog, data);
    expect(c).toMatchObject({ total: 4, scored: 2, ok: 1, redo: 1, not_scored: 1, missing: 1 });
    expect(c.scoredShare).toBeCloseTo(66.7, 1);
  });
});

describe('redo requests', () => {
  it('makes a request line and closes it with an ack line', () => {
    const r = redoRequest('plot_booth', ' a blue box, not a booth ', 'owner', new Date('2026-11-15T12:00:00Z'));
    expect(r).toMatchObject({ id: 'plot_booth', note: 'a blue box, not a booth', by: 'owner', done: false });
    expect(() => redoRequest('../x', 'n')).toThrow();
    expect(openRequests([r])).toHaveLength(1);
    expect(openRequests([r, { rid: r.rid, done: true, task: 'P2-200' }])).toHaveLength(0);
  });
});
