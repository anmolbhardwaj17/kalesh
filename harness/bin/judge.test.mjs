// Tests for the look judge's CLI (P2-136, harness/bin/judge.mjs) on a scratch copy of the harness (HARNESS_ROOT,
// HARNESS_STATE=local; the real state, zones and reports are never touched): usage and wrong flags, the packet's file
// sources (no builder shot, summary, note, score or build name gets in, with decoys planted), the blind pairs and the
// reveal lock, the record refusals, the report zones.mjs reads, and the agent file.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { checkSources, SOURCES } from './judge.mjs';
import { tripwire } from './tripwire.mjs';

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'judge.mjs');
const ZCLI = path.join(HERE, 'zones.mjs');
const BUILD = 'abcdef1234567890abcdef1234567890abcdef12';

describe('packet sources', () => {
  it('allows scripted shots, references and design rules; denies builder shots, state, scores, critics and summaries', () => {
    const ok = ['harness/reports/walk/judge_RL-01_x_s3/shots/w00_d2_day.png', 'harness/reports/benchmark/judge_RL-01_x/shots/ig_lawns_d15.png', 'harness/reports/judge/RL-01/edges/shots/t01_f03.png', 'harness/design/areas/india_gate_kartavya_path_board.jpg', 'harness/design/reference/reality/plot_bench/00.jpg', 'harness/design/reference/owner/downloads_archive/A B.png', 'harness/design/target/RL-01/01.jpg', 'harness/design/WORLD_LOGIC.md', 'harness/data/rules.json', 'harness/data/judge/RL-01/2026-11-20.json', '.claude/agents/look-judge.md'];
    expect(checkSources(ok)).toEqual([]);
    const bad = ['harness/reports/shots/builder_close.png', 'harness/reports/look/set/a.png', 'harness/state/journal.md', 'harness/state/backlog.json', 'harness/data/reality_scores.json', 'harness/reports/benchmark/run/scores.json', 'harness/reports/benchmark/run/critic_1.json', 'progress/a.jpg', 'harness/reports/task_summary.md', 'harness/reports/latest.json', 'src/x.js'];
    expect(checkSources(bad).length).toBe(bad.length);
    expect(SOURCES.deny.length).toBeGreaterThan(5);
  });
});

describe('judge.mjs CLI on a scratch root', () => {
  let root;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const zrun = (...a) => spawnSync(process.execPath, [ZCLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const J = (rel) => JSON.parse(fs.readFileSync(f(rel), 'utf8'));
  const png = (rgb) => sharp({ create: { width: 64, height: 36, channels: 3, background: rgb } }).png().toBuffer();
  const walkJson = (run, build, seed) => ({ zone: 'RL-01', build, seed, created: '2026-11-18T05:00:00Z', shots: ['w00_d2_day', 'w00_d15_night', 'w01_d60_day'].map((key, i) => ({ key, stop: i, d: [2, 15, 60][i], light: key.endsWith('day') ? 'day' : 'night', on: 'footpath', shot: `harness/reports/walk/${run}/shots/${key}.png`, checks: [{ check: 'clone', ok: i !== 0, note: '6 of 8 trees have a twin' }] })) });

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-'));
    put('harness/kit.config.json', { game: 'T' });
    const zones = [
      { id: 'RL-01', district: 'RL', name: 'India Gate', tier: 'walkable', tiles: ['0_0', '1_0'], state: 'blockout', report: null, exam: null, date: null, history: [] },
      { id: 'RL-H1', district: 'RL', name: 'Lawns', tier: 'strip', tiles: ['-1_0'], state: 'blockout', report: null, exam: null, date: null, history: [] },
      { id: 'IT-S1', district: 'IT', name: 'High Court', tier: 'set', tiles: ['2_1'], state: 'blockout', report: null, exam: null, date: null, history: [] },
    ];
    put('harness/data/zones.json', { zones });
    put('harness/design/map/block_sheet.json', { blocks: zones.map((z) => ({ id: z.id, district: z.district, name: z.name, reach: { walkable: 'A', strip: 'H', set: 'S' }[z.tier], tiles: z.tiles, anchor: z.id === 'RL-01' ? 'India Gate' : null })) });
    for (const rel of ['harness/design/WORLD_LOGIC.md', 'harness/design/map/STAGE2_DISTRICTS.md']) put(rel, fs.readFileSync(path.join(REPO, rel), 'utf8'));
    put('harness/data/rules.json', { rules: [{ id: 'wd2_bar', text: 'Would this frame sit next to a game frame.', class: 'look_style', scope: 'look', board: { line: 'detail', by: 'critic' } }] });
    put('harness/data/brief_digest.json', { cap: 6144, lines: [{ id: 'lk', for: ['look'], text: 'Look rule line.' }] });
    // one area over everything, three dated photos, its board picture
    put('harness/data/areas/areas.geojson', { features: [{ properties: { id: 'ig' }, geometry: { coordinates: [[[76, 28], [78, 28], [78, 29.5], [76, 29.5], [76, 28]]] } }] });
    put('harness/design/areas/current_photos.json', { ig: [1, 2, 3].map((i) => ({ title: `Photo ${i}`, date: `2025-0${i}-01`, url: `https://example.org/${i}` })) });
    put('harness/design/areas/ig_board.jpg', await sharp({ create: { width: 64, height: 36, channels: 3, background: '#888' } }).jpeg().toBuffer());
    put('harness/data/benchmark.json', { views: [{ id: 'ig_lawns_d15', class: 'parks', tier: 'd15', area: 'ig', time: 'day', what: 'the lawns', real: [{ area: 'ig' }], gameRef: { shot: ['05'] } }] });
    put('harness/data/reality_catalog.json', { entries: [{ id: 'plot_bench', name: 'Bench', kind: 'street_prop', usage: { areas: { ig: 12 } }, refs: [] }, { id: 'other', name: 'Other', kind: 'x', usage: { areas: { elsewhere: 4 } } }] });
    put('harness/data/reality_scores.json', { objects: { plot_bench: { builder: { scores: { shape: 9 }, note: 'DECOY SELF SCORE' } } } });
    // the judge's own runs: a walk and a board run of the current build, and a baseline walk of the accepted build
    for (const [name, build] of [['judge_RL-01_2026-11-18_1_s5', null], ['judge_RL-01_2026-11-18_1_s5_base', BUILD.slice(0, 7)]]) {
      put(`harness/reports/walk/${name}/walk.json`, walkJson(name, build, 5));
      for (const s of walkJson(name, build, 5).shots) put(s.shot, await png(build ? '#204060' : '#406020'));
    }
    put('harness/reports/benchmark/judge_RL-01_2026-11-18_1/shots/ig_lawns_d15.png', await png('#605040'));
    put('harness/reports/benchmark/judge_RL-01_2026-11-18_1/auto.json', { ig_lawns_d15: [{ check: 'flat', ok: false, note: 'a flat lawn' }] });
    // decoys a packet must never pick up: a builder's shots and walk run, notes, summaries, the latest board run
    put('harness/reports/shots/builder_close.png', await png('#ff00ff'));
    put('harness/reports/walk/RL-01_current_s1/walk.json', walkJson('RL-01_current_s1', null, 1));
    for (const s of walkJson('RL-01_current_s1', null, 1).shots) put(s.shot, await png('#ff00ff'));
    put('harness/state/journal.md', 'DECOY SUMMARY: the builder says India Gate is about 7 out of 10\n');
    put('harness/reports/benchmark/latest.json', { run: 'p2083_fix1' });
    put('harness/reports/benchmark/p2083_fix1/shots/ig_lawns_d15.png', await png('#ff00ff'));
    put('harness/reports/benchmark/p2083_fix1/scores.json', { records: [{ view: 'ig_lawns_d15', summary: 'DECOY CRITIC' }] });
    put('.claude/agents/look-judge.md', '# look judge (scratch)\n');
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('usage on --help; a wrong flag, command, zone or value exits 2 with the usage; nothing is built', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('usage: node harness/bin/judge.mjs');
    for (const a of [[], ['RL-01', '--bogus'], ['RL-1'], ['RL-01', '--seed', 'x'], ['RL-01', '--parts', 'walk'], ['RL-01', '--shoot', '--parts', 'sky'], ['reveal'], ['record', 'p', '--shoot'], ['RL-01', 'extra']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout, a.join(' ')).toContain('usage: node harness/bin/judge.mjs');
    }
    expect(run('RL-1').stdout).toContain('close: RL-01');
    expect(fs.existsSync(f('harness', 'reports', 'judge'))).toBe(false);
    expect(run('record', 'harness/reports/judge/none').status).toBe(1);
  });

  it('a first packet (no accepted state) is open at once, lists what is missing, and holds no builder material', () => {
    const r = run('RL-01');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const dir = /packet (harness\/reports\/judge\/RL-01\/[\w-]+)/.exec(r.stdout)[1];
    expect(r.stdout).toContain('run the judge: spawn the look-judge agent');
    const pk = J(`${dir}/packet.json`);
    expect(pk.revealed).toBe(true);
    expect(pk.pairs).toEqual([]);
    expect(pk.views.map((v) => [v.id, v.kind])).toEqual([['v01', 'walk'], ['v02', 'walk'], ['v03', 'walk'], ['v04', 'board']]);
    expect(pk.views[0].flags).toEqual([{ check: 'clone', note: '6 of 8 trees have a twin' }]);
    expect(pk.views[3]).toMatchObject({ what: 'the lawns', flags: [{ check: 'flat', note: 'a flat lawn' }] });
    // boundaries with both neighbours and the drive across the ITO belt are in it (not shot: no tiles in a scratch root)
    expect(pk.boundaries.map((b) => [b.id, b.neighbour, b.shots])).toEqual([['b01', 'IT-S1', 0], ['b02', 'RL-H1', 0]]);
    expect(pk.transitions.map((t) => [t.id, t.from, t.to, t.other])).toEqual([['t01', 'ITO', 'Raisina and Lutyens', 'IT-S1']]);
    expect(pk.objects.map((o) => o.id)).toEqual(['plot_bench']);
    expect(pk.headings.length).toBe(6);
    const miss = pk.missing.map((m) => `${m.what}|${m.blocksFinal}`).join('\n');
    for (const m of ['the last accepted state of the zone|false', 'the target board frames of the zone|true', 'boundary views b02 with RL-H1|true', 'the drive t01 from ITO to Raisina and Lutyens|true', "the owner's game frames for shot numbers 05|false"]) expect(miss).toContain(m);
    for (const n of ['BRIEF.md', 'judgement.template.json', 'compare.json', 'views/v01.jpg', 'views/v04.jpg', 'refs/areas__ig_board.jpg']) expect(fs.existsSync(f(dir, n)), n).toBe(true);
    // the sources: all allowed, the decoys absent, and no packet file names a build, a run or a decoy
    const key = J(`harness/reports/judge/RL-01/.sealed/${path.basename(dir)}/key.json`);
    expect(checkSources(key.sources)).toEqual([]);
    expect(key.sources.some((s) => /RL-01_current_s1|p2083|harness\/reports\/shots|state|scores/.test(s))).toBe(false);
    expect(key.walkRun).toBe('judge_RL-01_2026-11-18_1_s5');
    const texts = fs.readdirSync(f(dir)).filter((n) => /\.(md|json)$/.test(n)).map((n) => fs.readFileSync(f(dir, n), 'utf8')).join('\n');
    for (const bad of ['DECOY', 'judge_RL-01_2026', 'p2083', BUILD.slice(0, 7), 'reality_scores', 'builder says']) expect(texts, bad).not.toContain(bad);
    // the views are the judge run's pictures (green), never the builder's (magenta)
    return sharp(f(dir, 'views', 'v01.jpg')).stats().then((s) => { expect(s.channels[1].mean).toBeGreaterThan(s.channels[0].mean); expect(s.channels[2].mean).toBeLessThan(80); });
  });

  it('a final verdict is refused while a boundary or drive is unshot; a not_final one is recorded and zones refuses final', () => {
    const dir = fs.readdirSync(f('harness', 'reports', 'judge', 'RL-01')).filter((n) => !n.startsWith('.')).sort()[0];
    const P = `harness/reports/judge/RL-01/${dir}`;
    const t = J(`${P}/judgement.template.json`);
    t.views.forEach((v) => { v.bar = true; v.weakest = 'kerbs too clean'; });
    t.logic.forEach((l) => { l.ok = true; l.answer = 'holds'; });
    t.verdict = 'final';
    t.reasons = ['looks done'];
    put(`${P}/judgement.json`, t);
    const no = run('record', P);
    expect(no.status).toBe(1);
    expect(no.stdout).toMatch(/verdict final is not allowed: boundary views not passed: b01 \(IT-S1\), b02 \(RL-H1\); transition drives not passed: t01/);
    expect(fs.existsSync(f('harness', 'data', 'judge', 'RL-01'))).toBe(false);
    t.verdict = 'not_final';
    t.reasons = ['boundaries and the drive are not shot', 'no target board yet'];
    t.findings = [{ view: 'v01', class: 'clone_pattern', severity: 'gap', note: 'the hedge rows repeat' }];
    put(`${P}/judgement.json`, t);
    // P2-137: the judge's object scores land in reality_scores.json as scorer judge (the decoy file is replaced by a
    // real one with a builder self score first, so the import has a list to write to)
    t.objects = [{ id: 'plot_bench', view: 'v01', scores: { shape: 5, size: 6, material: 5, wear: 5, detail: 4.5, mounting: 6, light: 6, game: 5, consistency: 6 }, note: 'slats are one block' }];
    put(`${P}/judgement.json`, t);
    const decoy = fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8');
    put('harness/data/reality_scores.json', { objects: [{ id: 'plot_bench', by: 'builder (self score)', date: '2026-11-15', scores: { shape: 9, size: 9, material: 9, wear: 9, detail: 9, mounting: 9, light: 9, game: 9 }, average: 9, pass: true }] });
    expect(run('record', P, '--check').stdout).toContain('check only, nothing written');
    expect(J('harness/data/reality_scores.json').objects[0].by).toBe('builder (self score)');
    const ok = run('record', P);
    expect(ok.status, ok.stdout).toBe(0);
    expect(ok.stdout).toContain('reality scores: 1 objects recorded as scorer judge');
    expect(J('harness/data/reality_scores.json').objects[0]).toMatchObject({ id: 'plot_bench', scorer: 'judge', verified: true, pass: false, average: 5.31, extra: { consistency: 6 }, history: [{ scorer: 'builder', pass: false }] });
    fs.writeFileSync(f('harness/data/reality_scores.json'), decoy);
    const file = /report (harness\/data\/judge\/RL-01\/[\w.-]+\.json)/.exec(ok.stdout)[1];
    const rep = J(file);
    expect(rep).toMatchObject({ zone: 'RL-01', verdict: 'not_final', counts: { views: 4, compared: 0 } });
    expect(rep.views.every((v) => v.closer === null && typeof v.weakest === 'string')).toBe(true);
    expect(rep.boundaries.map((b) => [b.neighbour, b.pass])).toEqual([['IT-S1', false], ['RL-H1', false]]);
    expect(rep.logic.length).toBe(6);
    // zones.mjs reads it: final refused (the judge exists here but has no exam; the report would also be refused)
    expect(zrun('final', 'RL-01').stdout).toContain('Refused');
  });

  it('with an accepted state the packet starts blind: reveal waits for compare.json, which is locked after it', async () => {
    put('harness/data/judge/RL-01/2026-11-10.json', { zone: 'RL-01', at: '2026-11-10T10:00:00Z', verdict: 'final', reasons: [], build: BUILD, boundaries: [], transitions: [] });
    put(`harness/reports/benchmark/judge_RL-01_2026-11-18_1/shots/ig_lawns_d15__${BUILD.slice(0, 7)}.png`, await png('#204060'));
    const r = run('RL-01', '--seed', '5');
    expect(r.status, r.stdout).toBe(0);
    const P = /packet (harness\/reports\/judge\/RL-01\/[\w-]+)/.exec(r.stdout)[1];
    const pk = J(`${P}/packet.json`);
    expect(pk.revealed).toBe(false);
    expect(pk.pairs.length).toBe(4);
    expect(pk.views).toBeUndefined();
    expect(fs.existsSync(f(P, 'views'))).toBe(false);
    expect(fs.existsSync(f(P, 'compare', 'c01', 'a.jpg')) && fs.existsSync(f(P, 'compare', 'c01', 'b.jpg'))).toBe(true);
    // the pair pictures carry no label: a and b are both plain jpgs; the key with the order is sealed outside the packet
    const key = J(`harness/reports/judge/RL-01/.sealed/${path.basename(P)}/key.json`);
    expect(new Set(key.pairs.map((p) => p.candidate)).size).toBeGreaterThanOrEqual(1);
    expect(key.baseline).toMatchObject({ build: BUILD });
    expect(run('record', P).stdout).toContain('not open yet');
    const rv = run('reveal', P);
    expect(rv.status).toBe(1);
    expect(rv.stdout).toContain('compare.json is missing');
    const compare = { pairs: pk.pairs.map((p) => ({ id: p.id, closer: key.pairs.find((k) => k.id === p.id).candidate, weakest: { a: 'flat lawn', b: 'clean kerb' } })) };
    put(`${P}/compare.json`, { pairs: compare.pairs.slice(1) });
    expect(run('reveal', P).stdout).toContain(`pair ${compare.pairs[0].id}: not answered`);
    put(`${P}/compare.json`, compare);
    expect(run('reveal', P).status).toBe(0);
    expect(J(`${P}/packet.json`).views.length).toBe(4);
    expect(run('reveal', P).stdout).toContain('already open');
    const t = J(`${P}/judgement.template.json`);
    t.views.forEach((v) => { v.bar = false; v.weakest = 'no people'; });
    t.logic.forEach((l) => { l.ok = true; l.answer = 'holds'; });
    t.verdict = 'not_final';
    t.reasons = ['no people'];
    put(`${P}/judgement.json`, t);
    // the comparison cannot be redone once the builds are in view
    put(`${P}/compare.json`, { pairs: compare.pairs.map((p) => ({ ...p, closer: 'same' })) });
    expect(run('record', P).stdout).toContain('compare.json changed after the packet was opened');
    put(`${P}/compare.json`, compare);
    const ok = run('record', P);
    expect(ok.status, ok.stdout).toBe(0);
    const rep = J(/report (harness\/data\/judge\/RL-01\/[\w.-]+\.json)/.exec(ok.stdout)[1]);
    expect(rep.views.every((v) => v.closer === 'yes')).toBe(true);
    expect(rep.counts).toMatchObject({ compared: 4, closer: 4, underBar: 4 });
    expect(rep.baseline.build).toBe(BUILD);
  });

  it('the packet carries the scope: the task under review and the later tasks; later findings name one and block final', () => {
    // a scratch backlog (read-only for the tool): the reviewed task, an open later builder task, a done one, a planner one
    put('harness/state/backlog.json', { tasks: [
      { id: 'P2-901', title: 'RL-01 buildings and ground', desc: 'Build RL-01 to the target frames.', accept: ['Every facade of RL-01 matches the photos'], status: 'doing', agent: 'builder', notes: ['DECOY builder note'] },
      { id: 'P2-902', title: 'RL-01 people', desc: 'Crowds on RL-01.', accept: [], status: 'todo', agent: 'builder', summary: 'DECOY summary' },
      { id: 'P2-903', title: 'RL-01 lamps', desc: 'x', accept: [], status: 'done', agent: 'builder' },
      { id: 'P2-904', title: 'RL-01 gate', desc: 'x', accept: [], status: 'todo', agent: 'orchestrator' },
      { id: 'P2-905', title: 'RL-012 other zone', desc: 'not this zone', accept: [], status: 'todo', agent: 'builder' },
    ] });
    expect(run('RL-01', '--task', 'nope').status).toBe(2);
    expect(run('RL-01', '--task', 'P2-999').stdout).toMatch(/no task P2-999 in the backlog/);
    const r = run('RL-01', '--task', 'P2-901', '--seed', '7');
    expect(r.status, r.stdout).toBe(0);
    const P = /packet (harness\/reports\/judge\/RL-01\/[\w-]+)/.exec(r.stdout)[1];
    const pk = J(`${P}/packet.json`);
    expect(pk.scope).toMatchObject({ stage: 'blockout walkable', review: { id: 'P2-901', title: 'RL-01 buildings and ground', accept: ['Every facade of RL-01 matches the photos'] }, later: [{ id: 'P2-902', title: 'RL-01 people' }] });
    const brief = fs.readFileSync(f(P, 'BRIEF.md'), 'utf8');
    expect(brief).toMatch(/## Scope \(what is judged now\)[\s\S]*Under review: P2-901[\s\S]*- P2-902 RL-01 people[\s\S]*severity later/);
    expect(brief + JSON.stringify(pk)).not.toContain('DECOY');
    // blind pairs first (an accepted state exists), then the judgement
    const key = J(`harness/reports/judge/RL-01/.sealed/${path.basename(P)}/key.json`);
    expect(key.sources.some((x) => /backlog/.test(x))).toBe(false);
    put(`${P}/compare.json`, { pairs: pk.pairs.map((p) => ({ id: p.id, closer: 'same', weakest: { a: 'flat lawn', b: 'clean kerb' } })) });
    expect(run('reveal', P).status).toBe(0);
    const t = J(`${P}/judgement.template.json`);
    t.views.forEach((v) => { v.bar = true; v.weakest = 'no people yet'; });
    t.logic.forEach((l) => { l.ok = true; l.answer = 'holds'; });
    t.verdict = 'not_final';
    t.reasons = ['people come later'];
    t.findings = [{ view: 'v01', class: 'empty', severity: 'later', task: 'P2-903', note: 'no people on the lawns yet' }];
    put(`${P}/judgement.json`, t);
    expect(run('record', P, '--check').stdout).toMatch(/a later finding names the later task that brings it \(task: P2-902\)/);
    t.findings[0].task = 'P2-902';
    t.verdict = 'final';
    put(`${P}/judgement.json`, t);
    const fin = run('record', P);
    expect(fin.status).toBe(1);
    expect(fin.stdout).toMatch(/verdict final with a later finding/);
    t.verdict = 'not_final';
    put(`${P}/judgement.json`, t);
    const ok = run('record', P);
    expect(ok.status, ok.stdout).toBe(0);
    const rep = J(/report (harness\/data\/judge\/RL-01\/[\w.-]+\.json)/.exec(ok.stdout)[1]);
    expect(rep.findings).toEqual([expect.objectContaining({ severity: 'later', task: 'P2-902' })]);
    fs.rmSync(f('harness/state/backlog.json'));
  });

  it('P2-143: the target frames come from target_board.json per light, with the owner\'s sign; unsigned lights block final', async () => {
    const g = (id, n, s, extra = {}) => ({ id, kind: 'game', file: `harness/design/reference/games/${n}_street_${s}.jpg`, game: s === 'gta' ? 'GTA V' : 'Watch Dogs 2', shot: n, why: `why ${id}`, signed: null, ...extra });
    const ph = (id, extra = {}) => ({ id, kind: 'photo', file: `harness/design/target/RL-01/${id}.jpg`, title: `${id}.jpg`, date: '2025-02-01', author: 'A', lic: 'CC0', source: 'https://example.org/p', why: `why ${id}`, signed: null, ...extra });
    const signed = { words: 'yes, the bar', date: '2026-11-18', by: 'owner' };
    put('harness/data/target_board.json', { districts: [
      { id: 'rl01', district: 'RL', street: 'lawns', zones: ['RL-01'], lights: {
        day: { frames: [g('d_g1', '09', 'gta', { signed }), g('d_g2', '09', 'wd2'), ph('d_p1'), ph('d_p2')] },
        dusk: { frames: [g('k_g1', '02', 'gta'), ph('k_p1')] },
        night: { open: 'no night photo yet' } } },
      { id: 'other', district: 'IT', street: 'court', zones: ['IT-S1'], lights: { day: { frames: [g('o_g1', '12', 'gta')] }, dusk: { open: 'x' }, night: { open: 'x' } } },
    ] });
    for (const x of ['harness/design/reference/games/09_street_gta.jpg', 'harness/design/reference/games/02_street_gta.jpg', 'harness/design/reference/games/12_street_gta.jpg', 'harness/design/target/RL-01/d_p1.jpg', 'harness/design/target/RL-01/k_p1.jpg']) put(x, await sharp({ create: { width: 64, height: 36, channels: 3, background: '#335577' } }).jpeg().toBuffer());
    const r = run('RL-01', '--seed', '9');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('4 target frames');
    const P = /packet (harness\/reports\/judge\/RL-01\/[\w-]+)/.exec(r.stdout)[1];
    const pk = J(`${P}/packet.json`);
    expect(pk.target.map((t) => [t.light, t.kind, t.signed, t.status])).toEqual([
      ['day', 'game', true, 'signed by the owner 2026-11-18'], ['day', 'photo', false, 'default, not signed'],
      ['dusk', 'game', false, 'default, not signed'], ['dusk', 'photo', false, 'default, not signed'],
    ]);
    expect(pk.target[0]).toMatchObject({ judgedFor: 'craft', game: 'GTA V', shot: '09', why: 'why d_g1' });
    expect(pk.target[1]).toMatchObject({ judgedFor: 'content', date: '2025-02-01' });
    for (const t of pk.target) expect(fs.existsSync(f(P, t.image)), t.image).toBe(true);
    // the other zone's frame never gets in; frames not on this machine are listed, not blocking
    expect(JSON.stringify(pk.target)).not.toContain('12_street');
    const miss = pk.missing.map((m) => `${m.what}|${m.blocksFinal}`).join('\n');
    expect(miss).toContain('target frame d_g2 (day, game)|false');
    expect(miss).toContain('target frame d_p2 (day, photo)|false');
    expect(miss).toContain("the owner's sign on the target frames for dusk|true");
    expect(miss).toContain('the target board frames for night|true');
    expect(miss).not.toContain('the target board frames of the zone');
    const key = J(`harness/reports/judge/RL-01/.sealed/${path.basename(P)}/key.json`);
    expect(key.sources).toContain('harness/data/target_board.json');
    expect(key.sources).toContain('harness/design/reference/games/09_street_gta.jpg');
    expect(checkSources(key.sources)).toEqual([]);
    const brief = fs.readFileSync(f(P, 'BRIEF.md'), 'utf8');
    expect(brief).toMatch(/- target board: 4 frames/);
    expect(brief).toMatch(/  - day game refs\/[\w.-]+\.jpg: GTA V, shot 09, signed by the owner 2026-11-18\. why d_g1/);
    // an empty entry for the zone still says the target board is missing (blocks final)
    put('harness/data/target_board.json', { districts: [] });
    const r2 = run('RL-01', '--seed', '10');
    const pk2 = J(`${/packet (harness\/reports\/judge\/RL-01\/[\w-]+)/.exec(r2.stdout)[1]}/packet.json`);
    expect(pk2.target).toEqual([]);
    expect(pk2.missing.map((m) => `${m.what}|${m.blocksFinal}`).join('\n')).toContain('the target board frames of the zone|true');
    fs.rmSync(f('harness/data/target_board.json'));
  });
});

describe('the agent file', () => {
  const t = fs.readFileSync(path.join(REPO, '.claude', 'agents', 'look-judge.md'), 'utf8');
  // P2-481: the 6 KB cap is a tripwire: over it warns (agent_file_bytes), the content checks stay hard
  it('is Opus, plain text, and names its packet, its limits and the record command; over 6 KB warns', () => {
    expect(t).toMatch(/^---\nname: look-judge\n/);
    expect(t).toMatch(/\nmodel: opus\n/);
    tripwire('agent_file_bytes', Buffer.byteLength(t) > 6144 ? [`.claude/agents/look-judge.md: ${Buffer.byteLength(t)} bytes, over the 6144 byte cap: move detail into the judge's linked docs`] : []);
    expect(t).not.toMatch(/—/);
    for (const s of ['Godot', 'judge.mjs reveal', 'judge.mjs record', 'harness/state/', '.sealed', 'a close range flaw in a view the player can reach is a blocker', 'polish is only for views the player cannot reach', 'One fidelity level per view'.toLowerCase(), 'the 100 to 250 m blend', 'WORLD_LOGIC.md', 'REALITY_MATCH.md', 'BENCHMARK.md "Look judge"']) expect(t.toLowerCase(), s).toContain(s.toLowerCase());
  });
});
