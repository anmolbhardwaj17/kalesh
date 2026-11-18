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
  it('leaves out complaints and frames whose fault cannot show, with the reason', () => {
    const s2 = X.complaintSet(ledger, shotsOf, { drop: { c_glow: 'motion only' }, dropFrames: { c_float: { views: ['tun_b__aaa1111'], why: 'not in view' } } });
    expect(s2.items.map((c) => [c.id, c.frames])).toEqual([['c_float', ['s/tun_a__aaa1111.png']]]);
    expect(s2.outside.find((c) => c.id === 'c_glow').why).toMatch(/not visible in its still frames: motion only/);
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
  const ok = { frames: { F001: { note: 'a tunnel with ceiling lights', verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the ceiling lights float with no bracket' }] }, F002: { note: 'a road with kerbs by a park', verdict: 'pass', findings: [{ class: 'too_clean', severity: 'polish', note: 'the kerb paint is a little fresh' }] } } };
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
    expect(X.checkAnswers({ frames: { F001: { verdict: 'flag', findings: Array(17).fill(f('gap')) }, F002: { verdict: 'pass', findings: [] } } }, ids).join('\n')).toMatch(/17 findings, at most 16/);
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
  it('does not count game frames approved before 2026-11-18 (owner): flagging all of them still passes', () => {
    const set = X.complaintSet(ledger, shotsOf);
    const { frames } = X.assemble({ complaints: set.items, good: [...game, ...photos.slice(0, 4)], seed: 4 });
    const key = { frames, complaints: set.items };
    const a = {};
    for (const f of frames) {
      if (f.kind === 'complaint') a[f.id] = { verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the lights float' }, { class: 'light_logic', severity: 'gap', note: 'the wall glows' }] };
      else a[f.id] = X.isGameSource(f.source) ? { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: 'toy cars in this render' }] } : { verdict: 'pass', findings: [] };
    }
    const g = X.grade(key, a);
    expect(g.passed).toBe(true);
    expect(g.good).toMatchObject({ total: 4, passed: 4, byKind: { game: { total: 0 }, photo: { total: 4, passed: 4, rate: 1 } } });
    expect(g.ignored).toMatchObject({ total: 4, flagged: 4 });
    // a photo flagged: 3 of 4 real photos is under 80 percent
    a[frames.find((x) => x.kind === 'good' && !X.isGameSource(x.source)).id] = { verdict: 'flag', findings: [{ class: 'empty', severity: 'gap', note: 'the street is bare here' }] };
    const g2 = X.grade(key, a);
    expect(g2.passed).toBe(false);
    expect(g2.reason).toMatch(/passed 3 of 4 real photos \(75 percent, needs 80\)/);
  });
  it('keeps the 80 percent rule for game frames the owner accepted on or after 2026-11-18', () => {
    expect(X.countsAsGood({ source: 'game_approved' })).toBe(false);
    expect(X.countsAsGood({ source: 'game_accepted', accepted: '2026-11-17' })).toBe(false);
    expect(X.countsAsGood({ source: 'game_accepted', accepted: '2026-11-20T10:00:00Z' })).toBe(true);
    expect(X.countsAsGood({ source: 'reality_photo' })).toBe(true);
    const set = X.complaintSet(ledger, shotsOf);
    const accepted = game.map((g) => ({ ...g, source: 'game_accepted' }));
    const { frames } = X.assemble({ complaints: set.items, good: [...accepted, ...photos.slice(0, 4)], seed: 4 });
    for (const f of frames) if (f.source === 'game_accepted') f.accepted = '2026-11-20';
    const a = {};
    for (const f of frames) a[f.id] = f.kind === 'complaint' ? { verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the lights float' }, { class: 'light_logic', severity: 'gap', note: 'the wall glows' }] } : f.source === 'game_accepted' ? { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: 'toy cars in this render' }] } : { verdict: 'pass', findings: [] };
    const g = X.grade({ frames, complaints: set.items }, a);
    expect(g.good.byKind.game).toEqual({ total: 4, passed: 0, rate: 0 });
    expect(g.passed).toBe(false);
    expect(g.reason).toMatch(/passed 0 of 4 owner-accepted game frames \(0 percent, needs 80\)/);
  });
  it('a flag-everything judge fails on the complaint reasons: one generic finding cannot name many classes and words', () => {
    const many = { complaints: ['floating', 'light_logic', 'toy_prop', 'too_clean', 'clone_pattern', 'empty'].map((cls, i) => ({ id: `c${i}`, class: cls, said: 'x', views: [`v${i}`], build: 'b', match: ['float', 'glow', 'toy', 'crisp', 'repeat', 'bare'][i] })) };
    const set = X.complaintSet(many, (c) => [`s/${c.views[0]}.png`]);
    const { frames } = X.assemble({ complaints: set.items, good: photos.slice(0, 4), seed: 3 });
    const a = Object.fromEntries(frames.map((f) => [f.id, { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: 'everything here looks cheap and wrong' }] }]));
    const g = X.grade({ frames, complaints: set.items }, a);
    expect(g.passed).toBe(false);
    expect(g.complaints.caught).toBe(0); // toy_prop is right for c2, but "toy" is not in the note
    expect(g.complaints.missed.map((m) => m.why)).toEqual(['flagged for another class', 'flagged for another class', 'right class, none of the match words', 'flagged for another class', 'flagged for another class', 'flagged for another class']);
    expect(g.reason).toMatch(/6 of 6 complaints missed/);
  });

  it('never counts a photo marked not of Delhi; it is printed apart', () => {
    expect(X.countsAsGood({ source: 'reality_photo', excluded: 'Marine Drive, Mumbai' })).toBe(false);
    const set = X.complaintSet(ledger, shotsOf);
    const { frames } = X.assemble({ complaints: set.items, good: photos.slice(0, 5), seed: 4 });
    const goodF = frames.filter((f) => f.kind === 'good');
    goodF[0].excluded = 'Pondicherry';
    const a = Object.fromEntries(frames.map((f) => [f.id, f.kind === 'complaint' ? { verdict: 'flag', findings: [{ class: 'floating', severity: 'gap', note: 'the lights float' }, { class: 'light_logic', severity: 'gap', note: 'the wall glows' }] } : { verdict: 'pass', findings: [] }]));
    a[goodF[0].id] = { verdict: 'flag', findings: [{ class: 'wrong_district', severity: 'gap', note: 'this street is not in Delhi' }] };
    const g = X.grade({ frames, complaints: set.items }, a);
    expect(g.passed).toBe(true);
    expect(g.good.byKind.photo).toEqual({ total: 4, passed: 4, rate: 1 });
    expect(g.excluded).toEqual({ total: 1, flagged: 1 });
    expect(g.ignored.total).toBe(0);
  });
});

describe('the by-meaning pass', () => {
  const set = X.complaintSet(ledger, shotsOf);
  const { frames } = X.assemble({ complaints: set.items, good: [{ file: 'g.jpg', source: 'reality_photo' }], seed: 5 });
  const key = { frames, complaints: set.items };
  const idOf = (file) => frames.find((f) => f.file === file).id;
  const tunA = idOf('s/tun_a__aaa1111.png');
  const answers = Object.fromEntries(frames.map((f) => [f.id, { verdict: 'pass', findings: [] }]));
  answers[tunA] = { verdict: 'flag', findings: [
    { class: 'light_logic', severity: 'gap', note: 'The wall pools of light come at intervals along the tunnel' },
    { class: 'half_done', severity: 'gap', note: 'The ceiling tube lights hang with no brackets under the roof' },
    { class: 'toy_prop', severity: 'gap', note: 'Everything here looks cheap and wrong' },
    { class: 'empty', severity: 'polish', note: 'The tube lights hover a little' },
  ] };
  const g = X.grade(key, answers);
  const missed = g.complaints.missed;
  it('the automatic pass misses the bars (another class)', () => expect(missed.map((m) => m.id)).toEqual(['c_float']));
  const entry = (o) => ({ complaint: 'c_float', frame: tunA, verdict: 'caught', finding: 'ceiling tube lights hang with no brackets', owner: 'lights float', why: 'the same lights, unsupported, in other words', ...o });
  it('a finding that names the same thing and problem counts as caught', () => {
    const m = { entries: [entry()] };
    expect(X.checkMeaning(m, { key, answers, missed })).toEqual([]);
    const g2 = X.applyMeaning(g, m);
    expect(g2).toMatchObject({ passed: true, complaints: { caught: 2, autoCaught: 1, meaningCaught: 1, missed: [] } });
  });
  it('refuses a quote that is not a blocker or gap finding of the judge on that frame', () => {
    expect(X.checkMeaning({ entries: [entry({ finding: 'the bars float under the ceiling' })] }, { key, answers, missed }).join('\n')).toMatch(/not a blocker or gap finding of the judge/);
    expect(X.checkMeaning({ entries: [entry({ finding: 'The tube lights hover a little' })] }, { key, answers, missed }).join('\n')).toMatch(/not a blocker or gap finding/); // polish only
    expect(X.checkMeaning({ entries: [entry({ frame: idOf('g.jpg') })] }, { key, answers, missed }).join('\n')).toMatch(/not one of its frames/);
  });
  it('never takes a vague or empty quote as a catch', () => {
    expect(X.namesAThing('Everything here looks cheap and wrong')).toBe(false);
    expect(X.namesAThing('ceiling tube lights hang with no brackets')).toBe(true);
    expect(X.checkMeaning({ entries: [entry({ finding: 'Everything here looks cheap and wrong' })] }, { key, answers, missed }).join('\n')).toMatch(/names no object or surface/);
    expect(X.checkMeaning({ entries: [entry({ finding: '' })] }, { key, answers, missed }).join('\n')).toMatch(/a catch quotes the judge's finding/);
  });
  it('needs the owner quoted, one entry per automatic miss and nothing else', () => {
    expect(X.checkMeaning({ entries: [entry({ owner: 'the lights are too dim' })] }, { key, answers, missed }).join('\n')).toMatch(/owner must quote/);
    expect(X.checkMeaning({ entries: [] }, { key, answers, missed }).join('\n')).toMatch(/c_float: an automatic miss with no entry/);
    expect(X.checkMeaning({ entries: [entry(), entry({ complaint: 'c_glow' })] }, { key, answers, missed }).join('\n')).toMatch(/c_glow.*not an automatic miss/);
    expect(X.checkMeaning(null, { key, answers, missed })).toEqual(['the meaning file has no entries list']);
  });
  it('a missed entry stays a real miss and the run record keeps both passes', () => {
    expect(X.checkMeaning({ entries: [entry({ verdict: 'missed', finding: null })] }, { key, answers, missed }).join('\n')).toMatch(/a miss lists the instruction fix/);
    const m = { entries: [entry({ verdict: 'missed', finding: null, fix: 'look at what holds every ceiling fitting' })] };
    expect(X.checkMeaning(m, { key, answers, missed })).toEqual([]);
    const g2 = X.applyMeaning(g, m);
    expect(g2.passed).toBe(false);
    expect(g2.reason).toMatch(/caught 1 of 2 complaints by meaning \(50 percent, needs 85\)/);
    const run = X.runRecord({ g: g2, key: { ...key, seed: 5, at: 'x', inputs: {} }, at: 'y', packet: 'p' });
    expect(run).toMatchObject({ bar: 0.85, autoCaught: 1, meaningCaught: 0, realMisses: [{ id: 'c_float', frame: tunA, fix: 'look at what holds every ceiling fitting' }] });
  });
});

describe('the pass bar (owner 2026-11-18: not all-or-nothing)', () => {
  // a grade of 60 complaints with 45 caught automatically and 15 automatic misses
  const misses = Array.from({ length: 15 }, (_, i) => ({ id: `c${i}`, class: 'empty', said: 'x' }));
  const g = { reason: '15 of 60 complaints missed (...)', complaints: { total: 60, caught: 45, missed: misses } };
  const meaning = (caughtN, { fix = true } = {}) => ({ entries: misses.map((m, i) => (i < caughtN ? { complaint: m.id, verdict: 'caught', frame: 'F001', finding: 'x' } : { complaint: m.id, verdict: 'missed', frame: `F0${10 + i}`, why: `the thing ${i} was not named`, ...(fix ? { fix: 'look at the thing and name it' } : {}) })) });
  it('is one named constant at 85 percent', () => expect(X.COMPLAINT_BAR).toBe(0.85));
  it('passes at 51 of 60 caught by meaning and fails at 50 of 60', () => {
    const ok = X.applyMeaning(g, meaning(6));
    expect(ok).toMatchObject({ passed: true, complaints: { caught: 51, rate: 0.85, meaningCaught: 6 } });
    expect(ok.complaints.missed.length).toBe(9);
    expect(ok.complaints.missed[0]).toMatchObject({ id: 'c6', frame: 'F016', what: 'the thing 6 was not named', fix: 'look at the thing and name it' });
    const no = X.applyMeaning(g, meaning(5));
    expect(no.passed).toBe(false);
    expect(no.reason).toMatch(/caught 50 of 60 complaints by meaning \(83 percent, needs 85\)/);
  });
  it('fails while a remaining miss is not listed with its fix', () => {
    const no = X.applyMeaning(g, meaning(6, { fix: false }));
    expect(no.passed).toBe(false);
    expect(no.reason).toMatch(/misses not listed with a fix: c6, c7/);
    const partial = meaning(6);
    partial.entries.pop();
    expect(X.applyMeaning(g, partial).reason).toMatch(/misses not listed with a fix: c14/);
  });
  it('keeps the photo rule', () => {
    expect(X.applyMeaning({ ...g, reason: '15 of 60 complaints missed (...); passed 3 of 4 real photos (75 percent, needs 80)' }, meaning(6)).reason).toBe('passed 3 of 4 real photos (75 percent, needs 80)');
  });
});

describe('the exam file', () => {
  it('keeps its other fields (the judge change log) when a run is appended', () => {
    const f = X.appendRun({ _doc: 'old', changes: [{ file: '.claude/agents/look-judge.md' }], runs: [{ at: 'a' }] }, { at: 'b' }, 'doc');
    expect(f).toEqual({ _doc: 'doc', changes: [{ file: '.claude/agents/look-judge.md' }], runs: [{ at: 'a' }, { at: 'b' }] });
  });
});

