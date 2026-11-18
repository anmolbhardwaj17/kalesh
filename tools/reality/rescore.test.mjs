// P2-260: the critic report parser, its guards and the owner score (pure; the CLI runs in harness/bin/reality_critic.test.mjs).
import { describe, it, expect } from 'vitest';
import { LINES, applyScore } from './scores.mjs';
import { parseCell, parseCriticMarkdown, normalizeCriticReport, checkCriticReport, missingWhy, standingScore, recordCriticScores, recordOwnerScore, reportHash } from './rescore.mjs';

const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));
const whyAll = (t = 'as the photo') => Object.fromEntries(LINES.map((l) => [l, t]));
const ctx = { taskExists: (id) => id === 'P2-155', commitOf: (c) => (c.startsWith('cff2f30b') ? 'cff2f30b1234567' : c === 'abcdef1' ? 'abcdef1000' : null), holdsTask: (sha) => sha === 'cff2f30b1234567', today: '2026-11-19' };
const good = (extra = {}) => ({ role: 'verifier', task: 'P2-155', commit: 'cff2f30b', date: '2026-11-19', objects: [{ id: 'x', scores: all(8), why: whyAll(), note: '' }], ...extra });

describe('cells and the markdown table', () => {
  it('reads a score and its why in the usual spellings', () => {
    expect(parseCell('8: same taper')).toEqual({ score: 8, why: 'same taper' });
    expect(parseCell('7.5 - paint too clean')).toEqual({ score: 7.5, why: 'paint too clean' });
    expect(parseCell('6 (no rust at the foot)')).toEqual({ score: 6, why: 'no rust at the foot' });
    expect(parseCell('**9** reads right')).toEqual({ score: 9, why: 'reads right' });
    expect(parseCell('9')).toEqual({ score: 9, why: '' });
    expect(Number.isNaN(parseCell('good').score)).toBe(true);
  });
  it('reads the header lines, the kind column, per-line why columns and the row why; stops after the table', () => {
    const text = [
      'SCORES', '- **role**: Verifier', 'task: `P2-155`', 'commit: CFF2F30B', 'at: 2026-11-19', '',
      `| Kind | ${LINES.join(' | ')} | wear why | Why |`, `|${'---|'.repeat(LINES.length + 3)}`,
      `| bollard_steel | ${LINES.map((l) => (l === 'wear' ? '5' : `9: ${l} ok`)).join(' | ')} | no chipped paint | reads as steel |`,
      '', '| kind | shape |', '|---|---|', '| other | 1 |',
    ].join('\n');
    const r = normalizeCriticReport(text);
    expect(r).toMatchObject({ role: 'verifier', task: 'P2-155', commit: 'cff2f30b', date: '2026-11-19' });
    expect(r.objects).toHaveLength(1);
    expect(r.objects[0]).toMatchObject({ id: 'bollard_steel', note: 'reads as steel', scores: { wear: 5, shape: 9 }, why: { wear: 'no chipped paint', shape: 'shape ok' } });
    expect(parseCriticMarkdown('no table at all').objects).toEqual([]);
  });
  it('reads the JSON form with kind for id and "n: why" strings', () => {
    const r = normalizeCriticReport({ role: 'critic', task: 'P2-155', commit: 'cff2f30b', objects: [{ kind: 'a', scores: { ...all(9), wear: '6: too clean' } }] });
    expect(r.objects[0]).toMatchObject({ id: 'a', scores: { wear: 6, shape: 9 }, why: { wear: 'too clean' } });
    expect(normalizeCriticReport(null)).toBe(null);
  });
  it('hashes what the report says, not where it came from', () => {
    expect(reportHash(good())).toBe(reportHash({ ...good(), date: '2026-11-18' }));
    expect(reportHash(good())).not.toBe(reportHash(good({ commit: 'abcdef1' })));
  });
});

describe('the guards', () => {
  it('passes a good report', () => expect(checkCriticReport(good(), ctx)).toEqual([]));
  it('refuses a builder or unknown role, a missing role', () => {
    expect(checkCriticReport(good({ role: 'builder' }), ctx)[0]).toMatch(/role builder cannot score/);
    expect(checkCriticReport(good({ role: 'owner' }), ctx)[0]).toMatch(/role owner cannot score/);
    expect(checkCriticReport(good({ role: '' }), ctx)[0]).toMatch(/no role/);
  });
  it('refuses a bad or unknown task, a bad or unknown commit, a commit without the task work', () => {
    expect(checkCriticReport(good({ task: 'P2155' }), ctx)[0]).toMatch(/no task id .*got P2155/);
    expect(checkCriticReport(good({ task: 'P2-999' }), ctx)[0]).toMatch(/task P2-999 is not in the backlog/);
    expect(checkCriticReport(good({ commit: 'HEAD' }), ctx)[0]).toMatch(/no snapshot commit/);
    expect(checkCriticReport(good({ commit: '1234567' }), ctx)[0]).toMatch(/not a commit of this repo/);
    expect(checkCriticReport(good({ commit: 'abcdef1' }), ctx)[0]).toMatch(/does not hold the work of P2-155/);
  });
  it('refuses a future date (one day of slack for the time zone) and a bad date; no objects', () => {
    expect(checkCriticReport(good({ date: '2026-11-20' }), ctx)).toEqual([]);
    expect(checkCriticReport(good({ date: '2026-11-21' }), ctx)[0]).toMatch(/in the future/);
    expect(checkCriticReport(good({ date: 'soon' }), ctx)[0]).toMatch(/not YYYY-MM-DD/);
    expect(checkCriticReport(good({ objects: [] }), ctx)[0]).toMatch(/no objects/);
    expect(checkCriticReport(null)[0]).toMatch(/not a report/);
  });
  it('a line under 8 needs its own why; a line at 8 or more may use the row why', () => {
    expect(missingWhy({ scores: { ...all(9), wear: 5 }, why: {}, note: 'reads right' })).toEqual(['wear']);
    expect(missingWhy({ scores: all(9), why: {}, note: '' })).toEqual(LINES);
    expect(missingWhy({ scores: { ...all(9), wear: 5 }, why: { wear: 'too clean' }, note: 'ok' })).toEqual([]);
  });
  it('a newer counting score stands, and the owner score of the same day; builder scores never stand', () => {
    const owner = applyScore({ objects: [] }, 'x', all(9), { scorer: 'owner', date: '2026-11-19' });
    expect(standingScore(owner, '2026-11-19')).toMatch(/newer owner score/);
    expect(standingScore(owner, '2026-11-20')).toBe(null);
    const judge = applyScore({ objects: [] }, 'x', all(9), { scorer: 'judge', date: '2026-11-19' });
    expect(standingScore(judge, '2026-11-19')).toBe(null);
    expect(standingScore(judge, '2026-11-18')).toMatch(/newer judge score/);
    expect(standingScore(applyScore({ objects: [] }, 'x', all(9), { date: '2026-12-01' }), '2026-11-19')).toBe(null);
  });
});

describe('recording', () => {
  it('writes critic scores with the why per line; skips repeats, unknown kinds and half rows', () => {
    const data = { objects: [] };
    const rep = good({ objects: [
      { id: 'a', scores: { ...all(9), wear: 5 }, why: { wear: 'no rust' }, note: 'reads right' },
      { id: 'a', scores: all(9), why: whyAll(), note: '' },
      { id: 'ghost', scores: all(9), why: whyAll(), note: '' },
      { id: 'Bad', scores: all(9), why: whyAll(), note: '' },
      { id: 'b', scores: { shape: 9 }, why: {}, note: '' },
    ] });
    const r = recordCriticScores(data, rep, { rel: 'harness/data/critic/P2-155/2026-11-19.json', sha: 'cff2f30b1234567', known: (id) => id !== 'ghost' });
    expect(r.written.map((x) => x.id)).toEqual(['a']);
    expect(r.skipped).toEqual([
      { id: 'a', why: 'listed twice in the report' },
      { id: 'ghost', why: 'not a known object kind (reality catalog, scores or asset library)' },
      { id: 'Bad', why: 'bad object id' },
      expect.objectContaining({ id: 'b', why: expect.stringMatching(/not scored on every line/) }),
    ]);
    expect(data.objects[0]).toMatchObject({ scorer: 'critic', verified: true, by: 'verifier P2-155 cff2f30', commit: 'cff2f30', task: 'P2-155', status: 'redo', notes: 'reads right', why: { wear: 'no rust', shape: 'reads right' }, source: { report: 'harness/data/critic/P2-155/2026-11-19.json', role: 'verifier' } });
  });
  it('a refused scores file writes nothing', () => {
    expect(() => recordCriticScores({ objects: {} }, good())).toThrow(/no objects list/);
  });
  it('the owner score: scorer owner, counts, every line in halves, numbers from form strings', () => {
    const data = { objects: [] };
    applyScore(data, 'x', all(9), { date: '2026-11-15' });
    const rec = recordOwnerScore(data, 'x', all('8.5'), { note: ' right now ', now: new Date('2026-11-19T10:00:00Z') });
    expect(rec).toMatchObject({ scorer: 'owner', verified: true, pass: true, status: 'ok', date: '2026-11-19', by: 'owner (Props page)', notes: 'right now', task: null, source: { page: 'props' } });
    expect(rec.history[0]).toMatchObject({ scorer: 'builder', pass: false });
    expect(() => recordOwnerScore(data, 'x', { ...all(9), game: '' })).toThrow(/game: missing/);
    expect(() => recordOwnerScore(data, 'x', { ...all(9), game: 11 })).toThrow(/game: 11 is not 0 to 10/);
    expect(() => recordOwnerScore(data, '../x', all(9))).toThrow(/bad object id/);
  });
});
