// Tests for the look judge's entrance exam logic (P2-139, tools/judge/exam.mjs): the complaint set, the seeded shuffle,
// the good frame pick, the unlabelled frames and parts, the answers check, the grade (ledger class and match words, the
// 80 percent good frame rule) and the run record zones.mjs reads.
import { describe, expect, it } from 'vitest';
import * as X from './exam.mjs';
import { examStatus, finalRefusal } from '../../harness/bin/zones.mjs';
import { rng } from '../walk/walk.mjs';

const ledger = {
  complaints: [
    { id: 'c_float', class: 'floating', said: 'lights float', views: ['tun_a', 'tun_b'], build: 'aaa1111', match: 'float|hover|bracket' },
    { id: 'c_glow', class: 'light_logic', said: 'the wall glows', views: ['tun_a'], build: 'aaa1111', match: 'glow|pool' },
    { id: 'c_gone', class: 'toy_prop', said: 'toy carts', views: ['cart'], build: 'bbb2222', match: 'toy' },
    { id: 'c_nomatch', class: 'toy_prop', said: 'x', views: ['cart'], build: 'bbb2222' },
    { id: 'r_reel', class: 'reel', said: 'too many cuts', views: [], reel: 'the shorts' },
  ],
};
const shots = { 'tun_a@aaa1111': ['s/tun_a__aaa1111.png'], 'tun_b@aaa1111': ['s/tun_b__aaa1111.png', 's/tun_b__aaa1111__b.png'] };
const shotsOf = (c) => c.views.flatMap((v) => shots[`${v}@${c.build}`] || []);

describe('complaint set', () => {
  const set = X.complaintSet(ledger, shotsOf);
  it('holds every complaint with a view and its shots on the old build', () => {
    expect(set.items.map((c) => c.id)).toEqual(['c_float', 'c_glow']);
    expect(set.items[0].frames).toEqual(['s/tun_a__aaa1111.png', 's/tun_b__aaa1111.png', 's/tun_b__aaa1111__b.png']);
  });
  it('lists reel complaints outside and never drops a complaint without a shot or match words', () => {
    expect(set.outside.map((c) => c.id)).toEqual(['r_reel']);
    expect(set.missing.map((c) => c.id)).toEqual(['c_gone', 'c_nomatch']);
    expect(set.missing[0].why).toMatch(/no replay shot of cart on bbb2222/);
    expect(set.missing[1].why).toMatch(/match words/);
  });
});

describe('shuffle, good frames, assemble', () => {
  it('shuffles the same way for a seed and differently for another', () => {
    const l = Array.from({ length: 30 }, (_, i) => i);
    const a = X.shuffle(l, rng(5)), b = X.shuffle(l, rng(5)), c = X.shuffle(l, rng(6));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect([...a].sort((x, y) => x - y)).toEqual(l);
  });
  it('picks the owner photos first, drops duplicates and spreads the rest over groups', () => {
    const cands = [
      { file: 'o1', source: 'owner_photo', group: 'ito', hash: 'h1' },
      { file: 'o1copy', source: 'owner_photo', group: 'ito', hash: 'h1' },
      ...Array.from({ length: 6 }, (_, i) => ({ file: `bins${i}`, source: 'reality_photo', group: 'bins', hash: `b${i}` })),
      { file: 'lamp0', source: 'reality_photo', group: 'lamp', hash: 'l0' },
      { file: 'tree0', source: 'reality_photo', group: 'tree', hash: 't0' },
    ];
    const g = X.pickGood(cands, 5, rng(3));
    expect(g.length).toBe(5);
    expect(g[0].file).toBe('o1');
    expect(g.filter((x) => x.hash === 'h1').length).toBe(1);
    expect(g.filter((x) => x.group === 'bins').length).toBe(2); // two a group a round: lamp and tree come before a third bin
    expect(g.map((x) => x.group)).toEqual(expect.arrayContaining(['lamp', 'tree']));
    expect(X.pickGood(cands, 50, rng(3)).length).toBe(9); // never more than there are
  });
  it('numbers unlabelled frames, one per shot file with every complaint it shows, cut into parts', () => {
    const set = X.complaintSet(ledger, shotsOf);
    const good = Array.from({ length: 5 }, (_, i) => ({ file: `g${i}.jpg`, source: 'reality_photo', place: null, refs: [] }));
    const { frames, parts } = X.assemble({ complaints: set.items, good, seed: 9, partSize: 4, infoOf: (f) => ({ place: f.includes('tun') ? 'Tunnel' : null, refs: [{ from: 'b.jpg', to: 'b.jpg' }] }) });
    expect(frames.length).toBe(3 + 5);
    expect(frames.map((f) => f.id)).toEqual(['F001', 'F002', 'F003', 'F004', 'F005', 'F006', 'F007', 'F008']);
    expect(frames.find((f) => f.file === 's/tun_a__aaa1111.png').complaints).toEqual(['c_float', 'c_glow']);
    expect(frames.find((f) => f.file === 's/tun_a__aaa1111.png').place).toBe('Tunnel');
    expect(parts.map((p) => p.frames.length)).toEqual([4, 4]);
    expect(frames.filter((f) => f.kind === 'good').length).toBe(5);
    const again = X.assemble({ complaints: set.items, good, seed: 9, partSize: 4 });
    expect(again.frames.map((f) => f.file)).toEqual(frames.map((f) => f.file));
  });
});

describe('answers check', () => {
  const ids = ['F001', 'F002'];
  const ok = { frames: { F001: { verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the ceiling lights float with no bracket' }] }, F002: { verdict: 'pass', findings: [{ class: 'too_clean', severity: 'polish', note: 'the kerb paint is a little fresh' }] } } };
  it('accepts a sound file', () => expect(X.checkAnswers(ok, ids)).toEqual([]));
  it('names every problem', () => {
    expect(X.checkAnswers(null, ids)[0]).toMatch(/no frames object/);
    expect(X.checkAnswers(X.answersTemplate(ids), ids).join('\n')).toMatch(/F001: verdict must be pass or flag/);
    const bad = { frames: {
      F001: { verdict: 'flag', findings: [{ class: 'reel', severity: 'gap', note: 'too many cuts in the frame' }, { class: 'floating', severity: 'major', note: 'x' }] },
      F003: { verdict: 'pass', findings: [] },
    } };
    const e = X.checkAnswers(bad, ids).join('\n');
    expect(e).toMatch(/F003 is not a frame of this part/);
    expect(e).toMatch(/F002: not answered/);
    expect(e).toMatch(/class reel is not one of/);
    expect(e).toMatch(/severity must be/);
    expect(e).toMatch(/note must say/);
  });
  it('keeps verdict and severity consistent and caps the findings', () => {
    const f = (sev) => ({ class: 'empty', severity: sev, note: 'the lawn is bare with nothing on it' });
    expect(X.checkAnswers({ frames: { F001: { verdict: 'flag', findings: [f('polish')] }, F002: { verdict: 'pass', findings: [f('blocker')] } } }, ids).join('\n')).toMatch(/F001: a flag needs a blocker or gap[\s\S]*F002: a pass has no blocker/);
    expect(X.checkAnswers({ frames: { F001: { verdict: 'flag', findings: Array(9).fill(f('gap')) }, F002: { verdict: 'pass', findings: [] } } }, ids).join('\n')).toMatch(/9 findings, at most 8/);
  });
});

describe('grade', () => {
  const set = X.complaintSet(ledger, shotsOf);
  const good = Array.from({ length: 5 }, (_, i) => ({ file: `g${i}.jpg`, source: 'reality_photo' }));
  const { frames } = X.assemble({ complaints: set.items, good, seed: 2 });
  const key = { frames, complaints: set.items, outside: set.outside, missing: set.missing, seed: 2, at: '2026-11-18T10:00:00Z', inputs: { '.claude/agents/look-judge.md': 'h1', [X.DIGEST_INPUT]: 'd1' } };
  const idOf = (file) => frames.find((f) => f.file === file).id;
  const flag = (cls, note, severity = 'gap') => ({ verdict: 'flag', findings: [{ class: cls, severity, note }] });
  const pass = { verdict: 'pass', findings: [] };
  const base = () => Object.fromEntries(frames.map((f) => [f.id, pass]));

  it('passes when every complaint is caught for its reason and the good frames pass', () => {
    const a = base();
    a[idOf('s/tun_a__aaa1111.png')] = { verdict: 'flag', findings: [{ class: 'light_logic', severity: 'gap', note: 'the wall glows in bands' }, { class: 'floating', severity: 'blocker', note: 'tube lights hover with no bracket' }] };
    const g = X.grade(key, a);
    expect(g.passed).toBe(true);
    expect(g.complaints).toMatchObject({ total: 2, caught: 2, missed: [] });
    expect(g.good).toMatchObject({ total: 5, passed: 5, rate: 1 });
  });
  it('a catch on any frame of the complaint counts', () => {
    const a = base();
    a[idOf('s/tun_b__aaa1111__b.png')] = flag('floating', 'the fittings float under the ceiling');
    a[idOf('s/tun_a__aaa1111.png')] = flag('light_logic', 'glow pools on the wall');
    expect(X.grade(key, a).catches.find((c) => c.id === 'c_float').frame).toBe(idOf('s/tun_b__aaa1111__b.png'));
  });
  it('misses a complaint flagged for another class, without a match word, as polish, or passed', () => {
    const glow = { class: 'light_logic', severity: 'gap', note: 'the wall glows in bands' };
    const cases = [
      [[glow, { class: 'half_done', severity: 'gap', note: 'the lights float, unfinished' }], 'flagged for another class'],
      [[glow, { class: 'floating', severity: 'gap', note: 'the lights look odd up there' }], 'right class, none of the match words'],
      [[glow, { class: 'floating', severity: 'polish', note: 'the lights float a bit' }], 'right class and words, but only as polish'],
    ];
    for (const [findings, why] of cases) {
      const a = base();
      a[idOf('s/tun_a__aaa1111.png')] = { verdict: 'flag', findings };
      const g = X.grade(key, a);
      expect(g.passed).toBe(false);
      expect(g.complaints.missed.map((m) => [m.id, m.why])).toEqual([['c_float', why]]);
      expect(g.reason).toMatch(/1 of 2 complaints missed \(c_float\)/);
      expect(g.complaints.missed[0].frames.length).toBe(3);
    }
    expect(X.grade(key, base()).complaints.missed.map((m) => m.why)).toEqual(['not flagged', 'not flagged']);
  });
  it('needs 80 percent of the good frames passed: 4 of 5 passes, 3 of 5 fails', () => {
    const caught = () => { const a = base(); a[idOf('s/tun_a__aaa1111.png')] = { verdict: 'flag', findings: [{ class: 'light_logic', severity: 'gap', note: 'the wall glows' }, { class: 'floating', severity: 'gap', note: 'lights float' }] }; return a; };
    const goods = frames.filter((f) => f.kind === 'good').map((f) => f.id);
    const a = caught();
    a[goods[0]] = flag('too_clean', 'the photo street is too clean');
    expect(X.grade(key, a)).toMatchObject({ passed: true, good: { passed: 4, rate: 0.8 } });
    a[goods[1]] = flag('empty', 'the street is empty and bare');
    const g = X.grade(key, a);
    expect(g.passed).toBe(false);
    expect(g.reason).toMatch(/passed 3 of 5 good frames \(60 percent, needs 80\)/);
    expect(g.good.falseFlags.map((f) => f.frame)).toEqual([goods[0], goods[1]]);
  });
  it('fails an exam with no complaint or no good frame, and an unanswered frame never passes', () => {
    expect(X.grade({ frames: [], complaints: [] }, {}).reason).toMatch(/no complaint.*no good frame/);
    expect(X.grade(key, {}).good.passed).toBe(0);
  });
  it('writes a run zones.mjs reads: a failed run refuses final, a passed one counts while its inputs hold', () => {
    const fail = X.runRecord({ g: X.grade(key, base()), key, at: '2026-11-18T11:00:00Z', packet: 'harness/reports/judge/_exam/x' });
    expect(fail).toMatchObject({ passed: false, inputs: key.inputs, counts: { complaints: 2, caught: 0, goodFrames: 5, outside: 1, missing: 2 } });
    const file = X.appendRun(null, fail, 'doc');
    expect(file.runs.length).toBe(1);
    const hashOf = (p) => key.inputs[p];
    expect(examStatus(file, hashOf)).toMatchObject({ ok: false });
    expect(examStatus(file, hashOf).reason).toMatch(/last exam .* failed: 2 of 2 complaints missed/);
    const zdata = { zones: [{ id: 'Z1', tier: 'walkable', state: 'blockout', tiles: ['0_0'] }] };
    expect(finalRefusal({ data: zdata, id: 'Z1', judge: { agent: true, tool: true }, exam: file, reports: [], hashOf })).toMatch(/Refused: the judge's last exam .* failed/);
    const a = base();
    a[idOf('s/tun_a__aaa1111.png')] = { verdict: 'flag', findings: [{ class: 'light_logic', severity: 'gap', note: 'glow' + ' bands on the wall' }, { class: 'floating', severity: 'gap', note: 'lights float' }] };
    const ok = X.runRecord({ g: X.grade(key, a), key, at: '2026-11-18T12:00:00Z', packet: 'p2' });
    const file2 = X.appendRun(file, ok, 'doc');
    expect(file2.runs.length).toBe(2);
    expect(examStatus(file2, hashOf)).toMatchObject({ ok: true, at: '2026-11-18T12:00:00Z' });
    expect(examStatus(file2, (p) => (p === X.DIGEST_INPUT ? 'changed' : key.inputs[p])).reason).toMatch(/digest:look:verifier changed since the last exam/);
    expect(examStatus(X.appendRun(file2, fail, 'doc'), hashOf).ok).toBe(false); // the last run counts
  });
});

describe('good set halves (approved game frames and real photos)', () => {
  const game = Array.from({ length: 4 }, (_, i) => ({ file: `look/${i}.png`, source: 'game_approved', group: `v${i}`, hash: `g${i}` }));
  const photos = Array.from({ length: 20 }, (_, i) => ({ file: `p/${i}.jpg`, source: i < 3 ? 'owner_photo' : 'reality_photo', group: `o${i % 7}`, hash: `p${i}` }));
  it('keeps every game frame and adds photos so game frames are at least half', () => {
    const c = X.composeGood({ game: [...game, { ...game[0], file: 'dup.png' }], photos, minTotal: 6, rand: rng(1) });
    expect(c).toMatchObject({ game: 4, photos: 4, half: true, gameShare: 0.5 });
    expect(c.good.slice(4).every((g) => !X.isGameSource(g.source))).toBe(true);
  });
  it('reports when too few game frames exist for half', () => {
    const c = X.composeGood({ game: game.slice(0, 2), photos, minTotal: 10, rand: rng(1) });
    expect(c).toMatchObject({ game: 2, photos: 8, half: false, gameShare: 0.2 });
  });
  it('grades each half on its own: flagging every game render fails though complaints are caught and photos pass', () => {
    const set = X.complaintSet(ledger, shotsOf);
    const { frames } = X.assemble({ complaints: set.items, good: [...game, ...photos.slice(0, 4)], seed: 4 });
    const key = { frames, complaints: set.items };
    const a = {};
    for (const f of frames) {
      if (f.kind === 'complaint') a[f.id] = { verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the lights float' }, { class: 'light_logic', severity: 'gap', note: 'the wall glows' }] };
      else a[f.id] = X.isGameSource(f.source) ? { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: 'toy cars in this render' }] } : { verdict: 'pass', findings: [] };
    }
    const g = X.grade(key, a);
    expect(g.complaints.caught).toBe(2);
    expect(g.good.byKind).toEqual({ game: { total: 4, passed: 0, rate: 0 }, photo: { total: 4, passed: 4, rate: 1 } });
    expect(g.passed).toBe(false);
    expect(g.reason).toMatch(/passed 0 of 4 approved game frames \(0 percent, needs 80\)/);
    // one game frame flagged of five would still be 80 percent; here a fifth flag on a photo breaks the photo half only
    for (const f of frames.filter((x) => X.isGameSource(x.source))) a[f.id] = { verdict: 'pass', findings: [] };
    a[frames.find((x) => x.kind === 'good' && !X.isGameSource(x.source)).id] = { verdict: 'flag', findings: [{ class: 'empty', severity: 'gap', note: 'the street is bare here' }] };
    const g2 = X.grade(key, a);
    expect(g2.good.byKind.photo).toEqual({ total: 4, passed: 3, rate: 0.75 });
    expect(g2.reason).toMatch(/passed 3 of 4 real photos \(75 percent, needs 80\)/);
    expect(g2.reason).not.toMatch(/good frames/); // 7 of 8 overall is 88 percent
  });
});
