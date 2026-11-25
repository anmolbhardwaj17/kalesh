// P2-069: reality match scores, status, worst first, coverage and redo requests.
import { describe, it, expect } from 'vitest';
import { LINES, checkScores, judge, applyScore, setStatus, statusOf, rows, coverage, redoRequest, openRequests, scorerOf, counts, meetsBar, countedPass, normalizeRecord, checkJudgeReport, recordJudgeScores, viewClasses, barOf, oneRoundPass, streetStanding } from './scores.mjs';

const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));

describe('scores', () => {
  it('checks every line is 0 to 10 in halves', () => {
    expect(checkScores(all(7))).toEqual([]);
    expect(checkScores({ ...all(7), wear: undefined })).toEqual(['wear: missing']);
    expect(checkScores({ ...all(7), light: 11 })[0]).toMatch(/light/);
    expect(checkScores({ ...all(7), light: 7.3 })[0]).toMatch(/halves/);
  });
  it('passes on average 7.5 with no line under 6 (owner 2026-11-19)', () => {
    expect(judge(all(8)).pass).toBe(true);
    expect(judge({ ...all(9), wear: 5 }).pass).toBe(false);
    expect(judge({ ...all(9), wear: 5 }).low).toEqual(['wear']);
    expect(judge(all(7)).pass).toBe(false);
  });
  it('keeps the previous score as history and counts fix rounds', () => {
    const data = { objects: [] };
    const a = applyScore(data, 'plot_bins', all(3), { date: '2026-11-15', note: 'boxes' });
    expect(a.status).toBe('redo');
    expect(a.round).toBe(1);
    const b = applyScore(data, 'plot_bins', all(8), { date: '2026-11-16', scorer: 'judge' });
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
  applyScore(data, 'kit_ac', all(8), { date: '2026-11-15', scorer: 'critic' });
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

describe('scorers (P2-137): only critic, judge and owner scores count', () => {
  const report = (objects, extra = {}) => ({ _doc: 'Look judge report (P2-136; ...)', zone: 'RL-01', at: '2026-11-18T07:12:14.332Z', verdict: 'not_final', packet: 'harness/reports/judge/RL-01/2026-11-18_1', judge: { '.claude/agents/look-judge.md': 'abc' }, objects, ...extra });
  const REL = 'harness/data/judge/RL-01/2026-11-18.json';

  it('a builder score that meets the bar is not a pass; a judge score is', () => {
    const data = { objects: [] };
    const b = applyScore(data, 'plot_bins', all(9), { date: '2026-11-15' });
    expect(b).toMatchObject({ scorer: 'builder', verified: false, meets: true, pass: false, status: 'unverified' });
    expect(statusOf({ id: 'plot_bins' }, b)).toBe('unverified');
    expect(countedPass(b)).toBe(false);
    const j = applyScore(data, 'plot_bins', all(9), { date: '2026-11-18', scorer: 'judge' });
    expect(j).toMatchObject({ scorer: 'judge', verified: true, meets: true, pass: true, status: 'ok' });
    expect(statusOf({ id: 'plot_bins' }, j)).toBe('ok');
    // the self score that met the bar was not a fix round, and it stays in the history marked builder, never a pass
    expect(j.round).toBe(1);
    expect(j.history[0]).toMatchObject({ scorer: 'builder', pass: false, average: 9 });
    for (const s of ['critic', 'owner']) expect(applyScore({ objects: [] }, 'x', all(8), { scorer: s }).pass).toBe(true);
  });
  it('a failing score of any scorer is a redo; the bar is the same for all', () => {
    expect(applyScore({ objects: [] }, 'x', { ...all(9), wear: 5 }, { scorer: 'judge' })).toMatchObject({ pass: false, meets: false, status: 'redo' });
    expect(applyScore({ objects: [] }, 'x', all(7), {})).toMatchObject({ pass: false, meets: false, status: 'redo' });
  });
  it('refuses an unknown scorer and a bad id', () => {
    expect(() => applyScore({ objects: [] }, 'x', all(8), { scorer: 'verifier' })).toThrow(/scorer verifier is not one of builder, critic, judge, owner/);
    expect(() => applyScore({ objects: [] }, '../x', all(8), {})).toThrow(/bad object id/);
  });
  it('reads the scorer of scores written before P2-137 as builder: free text never counts', () => {
    for (const by of ['builder (self score)', 'builder', 'builder (P2-069 first sweep, self score)', 'verifier', '', undefined]) expect(scorerOf({ by, average: 8 })).toBe('builder');
    expect(scorerOf({ by: 'look judge RL-01 2026-11-18' })).toBe('judge');
    expect(scorerOf({ scorer: 'owner', by: 'builder' })).toBe('owner');
    expect(scorerOf(null)).toBe(null);
    const old = { id: 'tunnel_wall', by: 'builder (self score)', scores: all(8.5), average: 8.5, pass: true };
    expect(meetsBar(old)).toBe(true);
    expect(counts(old)).toBe(false);
    expect(statusOf(null, old)).toBe('unverified');
    expect(normalizeRecord({ ...old })).toMatchObject({ scorer: 'builder', verified: false, meets: true, pass: false });
    expect(normalizeRecord({ id: 'y', scores: null, average: null, status: 'in_progress' })).toEqual({ id: 'y', scores: null, average: null, status: 'in_progress' });
  });
  it('rows and coverage carry the scorer column and count the scores per scorer', () => {
    const catalog = { entries: [{ id: 'a', name: 'A', kind: 'street_prop' }, { id: 'b', name: 'B', kind: 'street_prop' }, { id: 'c', name: 'C', kind: 'street_prop' }] };
    const data = { objects: [] };
    applyScore(data, 'a', all(9), {});
    applyScore(data, 'b', all(9), { scorer: 'judge' });
    applyScore(data, 'tunnel', all(4), {});
    const r = rows(catalog, data);
    expect(Object.fromEntries(r.map((x) => [x.id, [x.scorer, x.verified, x.status]]))).toEqual({ a: ['builder', false, 'unverified'], b: ['judge', true, 'ok'], c: [null, false, 'not_scored'], tunnel: ['builder', false, 'redo'] });
    const c = coverage(catalog, data);
    expect(c).toMatchObject({ total: 3, scored: 2, ok: 1, unverified: 1, not_scored: 1, byScorer: { builder: 2, critic: 0, judge: 1, owner: 0 }, verifiedScores: 1, unverifiedScores: 2 });
  });
  it('checks a judge report: path, header, zone, time, agent hash, objects', () => {
    expect(checkJudgeReport(report([]), REL)).toEqual([]);
    expect(checkJudgeReport(report([]), 'harness/data/reality_scores.json')[0]).toMatch(/is not a judge report/);
    expect(checkJudgeReport(report([]), 'harness/data/judge/IT-S1/2026-11-18.json').join()).toMatch(/not in harness\/data\/judge\/RL-01/);
    expect(checkJudgeReport({ ...report([]), judge: {} }, REL).join()).toMatch(/agent hash/);
    expect(checkJudgeReport({ ...report([]), _doc: 'builder notes' }, REL).join()).toMatch(/header/);
    expect(checkJudgeReport({ ...report([]), objects: undefined, at: 'never' }, REL)).toEqual(['no time (at)', 'no objects list']);
    expect(checkJudgeReport(null)).toEqual(['not a JSON object']);
  });
  it('records a judge report as scorer judge: full objects written, partial ones skipped, extra lines kept', () => {
    const data = { objects: [] };
    applyScore(data, 'plot_bench', all(8.5), { date: '2026-11-15', task: 'P2-069' });
    const r = recordJudgeScores(data, report([
      { id: 'plot_bench', view: 'v15', scores: { ...all(5), consistency: 6 }, note: 'slats are one block' },
      { id: 'wall_chain', view: 'v13', scores: { shape: 4 } },
      { id: 'Bad Id', scores: all(5) },
    ]), { rel: REL, refsOf: (id) => (id === 'plot_bench' ? ['harness/design/reference/reality/plot_bench/00.jpg'] : []), sheetOf: (v) => `harness/reports/judge/RL-01/2026-11-18_1/views/${v}.jpg` });
    expect(r.written.map((x) => x.id)).toEqual(['plot_bench']);
    expect(r.skipped.map((x) => x.id)).toEqual(['wall_chain', 'Bad Id']);
    expect(r.skipped[0].why).toMatch(/not scored on every line/);
    const rec = data.objects.find((o) => o.id === 'plot_bench');
    expect(rec).toMatchObject({ scorer: 'judge', verified: true, pass: false, status: 'redo', date: '2026-11-18', task: null, by: 'look judge RL-01 2026-11-18', extra: { consistency: 6 }, notes: 'slats are one block', refs: ['harness/design/reference/reality/plot_bench/00.jpg'] });
    expect(rec.source).toMatchObject({ report: REL, zone: 'RL-01', view: 'v15' });
    expect(rec.sheet).toBe('harness/reports/judge/RL-01/2026-11-18_1/views/v15.jpg');
    expect(Object.keys(rec.scores)).toEqual(LINES);
    expect(rec.history[0]).toMatchObject({ scorer: 'builder', average: 8.5, pass: false });
    expect(data.objects.some((o) => o.id === 'wall_chain')).toBe(false);
  });
  it('an older report never replaces a newer counting score; a refused report writes nothing', () => {
    const data = { objects: [] };
    applyScore(data, 'plot_bench', all(9), { date: '2026-11-20', scorer: 'owner' });
    const r = recordJudgeScores(data, report([{ id: 'plot_bench', scores: all(5) }]), { rel: REL });
    expect(r.written).toEqual([]);
    expect(r.skipped[0].why).toMatch(/newer owner score \(2026-11-20\)/);
    expect(data.objects[0].scorer).toBe('owner');
    expect(() => recordJudgeScores(data, { objects: [{ id: 'plot_bench', scores: all(10) }] }, { rel: REL })).toThrow(/judge report refused/);
    expect(() => recordJudgeScores({ objects: { plot_bench: {} } }, report([]), { rel: REL })).toThrow(/no objects list/);
    expect(data.objects[0].average).toBe(9);
  });
});

// Owner 2026-11-19 (decisions.md "Prop bar by how close the player gets"): the bar comes from the kind's view class in
// the asset library; since owner 2026-11-19 ("for props anything above 7.5 should be ok") both classes pass at 7.5, no line under 6.
describe('view class bar', () => {
  const r75 = { ...all(7.5) };
  it('road, walk-up and unclassed kinds all pass at 7.5, no line under 6', () => {
    expect(barOf('road').average).toBe(7.5);
    expect(barOf('walkup').average).toBe(7.5);
    expect(barOf(undefined).average).toBe(7.5);
    expect(judge(r75, 'road').pass).toBe(true);
    expect(judge(r75, 'walkup').pass).toBe(true);
    expect(judge(r75).pass).toBe(true);
    expect(judge(all(7), 'walkup').pass).toBe(false);
    expect(judge({ ...all(8), wear: 5.5 }, 'road').pass).toBe(false);
    expect(judge({ ...all(7.5), wear: 7 }, 'road').pass).toBe(false);
  });
  it('the class comes from the asset library, never from the score', () => {
    const lib = { kinds: [{ id: 'rail', view: 'road' }, { id: 'jaali', view: 'walkup' }, { id: 'odd', view: 'far' }, { id: 'none' }] };
    const v = viewClasses(lib);
    expect([...v.entries()]).toEqual([['rail', 'road'], ['jaali', 'walkup']]);
    // a stored meets (written under the old bar) is judged again under the class when the scores are there
    const rec = { id: 'rail', scorer: 'critic', scores: r75, average: 7.5, meets: false, pass: false, status: 'redo' };
    expect(meetsBar(rec, v.get('rail'))).toBe(true);
    expect(countedPass(rec, v.get('rail'))).toBe(true);
    expect(countedPass(rec, v.get('jaali'))).toBe(true);
    expect(statusOf(null, rec, [], 'road')).toBe('ok');
    expect(statusOf(null, rec, [], 'walkup')).toBe('ok');
    // a builder self score never passes, whatever the class
    expect(countedPass({ ...rec, scorer: 'builder' }, 'road')).toBe(false);
  });
  it('a critic score records under the class; normalize re-reads old records; a redo set by hand stays', () => {
    const data = { objects: [] };
    const road = applyScore(data, 'rail', r75, { scorer: 'critic', view: 'road' });
    expect(road).toMatchObject({ view: 'road', meets: true, pass: true, status: 'ok' });
    const walk = applyScore(data, 'jaali', r75, { scorer: 'critic', view: 'walkup' });
    expect(walk).toMatchObject({ view: 'walkup', meets: true, pass: true, status: 'ok' });
    expect(applyScore(data, 'x', r75, { scorer: 'critic', view: 'far' }).view).toBeUndefined();
    const old = { id: 'rail2', scorer: 'critic', scores: r75, average: 7.5, meets: false, pass: false, status: 'redo' };
    expect(normalizeRecord({ ...old }, 'road')).toMatchObject({ view: 'road', meets: true, pass: true, status: 'ok' });
    expect(normalizeRecord({ ...old }, 'walkup')).toMatchObject({ view: 'walkup', meets: true, pass: true, status: 'ok' });
    const byHand = { ...old };
    setStatus({ objects: [byHand] }, 'rail2', 'redo', 'owner asked');
    expect(normalizeRecord(byHand, 'road')).toMatchObject({ meets: true, status: 'redo' });
    expect(statusOf(null, byHand, [], 'road')).toBe('redo');
  });
  it('rows and coverage count passes under each kind\'s class', () => {
    const catalog = { entries: [{ id: 'rail', name: 'R', kind: 'street_prop' }, { id: 'jaali', name: 'J', kind: 'street_prop' }] };
    const data = { objects: [] };
    applyScore(data, 'rail', r75, { scorer: 'critic' });
    applyScore(data, 'jaali', r75, { scorer: 'critic' });
    const views = new Map([['rail', 'road'], ['jaali', 'walkup']]);
    const r = rows(catalog, data, [], views);
    expect(r.find((x) => x.id === 'rail')).toMatchObject({ status: 'ok', view: 'road', bar: 7.5 });
    expect(r.find((x) => x.id === 'jaali')).toMatchObject({ status: 'ok', view: 'walkup', bar: 7.5 });
    expect(coverage(catalog, data, [], views)).toMatchObject({ ok: 2, redo: 0 });
    expect(coverage(catalog, data)).toMatchObject({ ok: 2, redo: 0 });
  });
});

describe('the one round rule on the street (P2-351)', () => {
  const sc = (avg, low = avg) => ({ shape: low, size: avg, material: avg, wear: avg, detail: avg, mounting: avg, light: avg, game: avg });
  it('passes a critic score of 7.0 or more with no line under 6, given on or after 2026-11-24', () => {
    expect(oneRoundPass({ scorer: 'critic', date: '2026-11-25', scores: sc(7.25, 6.5) })).toBe(true);
    expect(oneRoundPass({ scorer: 'critic', date: '2026-11-24', scores: sc(7) })).toBe(true);
    expect(oneRoundPass({ scorer: 'critic', date: '2026-11-25', scores: sc(7.5, 5.5) })).toBe(false);
    expect(oneRoundPass({ scorer: 'critic', date: '2026-11-25', scores: sc(6.5, 6) })).toBe(false);
    expect(oneRoundPass({ scorer: 'critic', date: '2026-11-20', scores: sc(7.25, 6.5) })).toBe(false);
    for (const scorer of ['builder', 'judge', 'owner']) expect(oneRoundPass({ scorer, date: '2026-11-25', scores: sc(7.25, 6.5) })).toBe(false);
  });
  it('keeps a kind whose latest counting score passed it, never by a builder score, and leaves the record alone', () => {
    const kiosk = { id: 'kiosk', scorer: 'critic', date: '2026-11-25', scores: sc(7.25, 6.5), average: 7.25, pass: false, history: [{ scorer: 'critic', date: '2026-11-21', pass: true, average: 7.81, scores: sc(7.81) }] };
    const selfOnly = { id: 'self', scorer: 'builder', date: '2026-11-25', scores: sc(7.25, 6.5), average: 7.25, pass: false, history: [{ scorer: 'critic', date: '2026-11-25', pass: false, average: 6.5, scores: sc(6.5) }] };
    const keptByBar = { id: 'bar', scorer: 'builder', date: '2026-11-25', scores: sc(6), average: 6, pass: false, history: [{ scorer: 'critic', date: '2026-11-21', pass: true, average: 7.6, scores: sc(7.6) }] };
    const old = { id: 'old', scorer: 'critic', date: '2026-11-20', scores: sc(7.25, 6.5), average: 7.25, pass: false };
    const before = JSON.stringify(kiosk);
    const s = streetStanding([kiosk, selfOnly, keptByBar, old]);
    expect(s.get('kiosk')).toMatchObject({ pass: true });
    expect(s.get('kiosk').why).toContain('one round rule');
    expect(s.get('self').pass).toBe(false);
    expect(s.get('bar')).toMatchObject({ pass: true, why: 'prop bar' });
    expect(s.get('kiosk')).toMatchObject({ oneRound: true });
    // the one round flag reads the lines, not a stored average (P2-301 records stored 7.5 over lines of 6.88)
    const stored = { id: 'tarp', scorer: 'critic', date: '2026-11-24', average: 7.5, pass: true, scores: { ...sc(7), shape: 7, material: 6, wear: 6, size: 8 } };
    expect(streetStanding([stored]).get('tarp')).toMatchObject({ pass: true, oneRound: false, why: 'prop bar' });
    expect(s.get('old').pass).toBe(false);
    expect(JSON.stringify(kiosk)).toBe(before);
  });
});
