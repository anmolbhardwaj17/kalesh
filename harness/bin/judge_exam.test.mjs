// Tests for the look judge's entrance exam CLI (P2-139, node harness/bin/judge.mjs exam -> judge_exam.mjs) on a scratch
// copy of the harness (HARNESS_ROOT, HARNESS_STATE=local; the real ledger, exam file and zones are never touched): usage
// and wrong flags, the packet (every complaint with a view, at least as many good frames, nothing that labels a frame,
// the key sealed outside it), the format check, the grade refusals (bad answers, a changed judge, a second grade), the
// run written to harness/data/judge_exam.json, and zones.mjs final refusing while the last exam failed or went stale.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const HERE = import.meta.dirname;
const CLI = path.join(HERE, 'judge.mjs');
const ZCLI = path.join(HERE, 'zones.mjs');

describe('judge.mjs exam on a scratch root', () => {
  let root;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  const env = () => ({ ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' });
  const run = (...a) => spawnSync(process.execPath, [CLI, 'exam', ...a], { env: env(), encoding: 'utf8' });
  const zrun = (...a) => spawnSync(process.execPath, [ZCLI, ...a], { env: env(), encoding: 'utf8' });
  const J = (rel) => JSON.parse(fs.readFileSync(f(rel), 'utf8'));
  const img = (rgb, w = 64, h = 36) => sharp({ create: { width: w, height: h, channels: 3, background: rgb } }).png().toBuffer();
  const packets = () => fs.readdirSync(f('harness/reports/judge/_exam')).filter((n) => !n.startsWith('.')).sort();
  const keyOf = (pid) => J(`harness/reports/judge/_exam/.sealed/${pid}/key.json`);
  /** Answers for every part of a packet from its sealed key: `catchAll` flags every complaint frame for its reason. */
  const answer = (pid, { catchAll = true, skip = [], flagGood = 0, flagGame = false, generic = false } = {}) => {
    const key = keyOf(pid);
    let flagged = 0;
    const byPart = {};
    for (const fr of key.frames) {
      // every note says something about its own frame (the id stands in for what a judge saw)
      const at = (t) => `${t} (seen in ${fr.id})`;
      let a = { verdict: 'pass', findings: [] };
      if (fr.kind === 'complaint') {
        const cs = key.complaints.filter((c) => fr.complaints.includes(c.id) && (catchAll || !skip.includes(c.id)) && !skip.includes(c.id));
        if (generic) a = { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: at('everything here looks cheap and wrong') }] };
        else if (cs.length) a = { verdict: 'flag', findings: cs.map((c) => ({ class: c.class, severity: 'gap', note: at(`the thing here: ${c.match.split('|')[0]} in the frame`) })) };
        else a = { verdict: 'flag', findings: [{ class: 'empty', severity: 'gap', note: at('the street is bare with nothing in it') }] };
      } else if (flagGame && fr.source.startsWith('game')) { a = { verdict: 'flag', findings: [{ class: 'toy_prop', severity: 'gap', note: at('the cars are toy boxes in this render') }] };
      } else if (flagged < flagGood && !fr.source.startsWith('game')) { flagged++; a = { verdict: 'flag', findings: [{ class: 'too_clean', severity: 'gap', note: at('the surface looks too clean here') }] }; }
      (byPart[fr.part] ||= {})[fr.id] = { note: at('a street frame with shops and a road'), ...a };
    }
    for (const [p, frames] of Object.entries(byPart)) put(`harness/reports/judge/_exam/${pid}/${p}/answers.json`, { frames });
  };

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-exam-'));
    put('harness/kit.config.json', { game: 'T' });
    put('harness/bin/judge.mjs', '// stand-in: zones.mjs checks that the judge tool exists\n');
    put('.claude/agents/look-judge.md', '# look judge v1\n');
    put('harness/data/rules.json', { classes: { floating: 'Floating or unsupported [ledger]', light_logic: 'Light with no logic [ledger]' }, rules: [{ id: 'fittings', text: 'Every fitting has a bracket.', class: 'floating', scope: 'look' }] });
    put('harness/data/brief_digest.json', { cap: 6144, lines: [{ id: 'lk', for: ['look'], text: 'Look rule line one.' }] });
    put('harness/data/areas/areas.geojson', { features: [{ properties: { id: 'ito', name: 'ITO crossing' } }] });
    put('harness/design/areas/ito_board.jpg', await sharp({ create: { width: 64, height: 36, channels: 3, background: '#777' } }).jpeg().toBuffer());
    put('harness/data/benchmark.json', { views: [{ id: 'tunnel_a', area: 'pragati_maidan' }, { id: 'road_ito', area: 'ito' }, { id: 'median', area: 'ito' }] });
    put('harness/data/benchmark_complaints.json', { complaints: [
      { id: 'c_bars', date: '2026-11-14', class: 'floating', said: 'bars float under the ceiling', views: ['tunnel_a'], build: 'aaa1111', match: 'float|bracket', rule: 'fittings', replay: { run: 'replay2' } },
      { id: 'c_pools', date: '2026-11-14', class: 'light_logic', said: 'the wall glows at intervals', views: ['tunnel_a'], build: 'aaa1111', match: 'glow|pool', rule: 'light', replay: { run: 'replay2' } },
      { id: 'c_paint', date: '2026-11-15', class: 'too_clean', said: 'road paint too crisp', views: ['road_ito', 'median'], build: 'bbb2222', match: 'crisp|clean', rule: 'wear', replay: { run: 'replay2' } },
      { id: 'r_cuts', date: '2026-11-15', class: 'reel', said: 'too many transitions', views: [], reel: 'the shorts', rule: 'reel' },
    ] });
    for (const n of ['tunnel_a__aaa1111.png', 'road_ito__bbb2222.png', 'median__bbb2222.png', 'median__bbb2222__b.png', 'road_ito__ccc3333.png']) put(`harness/reports/benchmark/replay2/shots/${n}`, await img('#345'));
    // decoys that must never feed a packet: a builder shot and critic notes
    put('harness/reports/benchmark/replay2/replay.json', { results: [{ id: 'c_bars', hits: [{ note: 'DECOY CRITIC NOTE' }] }] });
    put('harness/reports/shots/tunnel_a.png', await img('#f00'));
    // good frames: owner photos (one plan to skip, the tunnel photos stand in as the tunnel's reference) and reality photos
    put('harness/design/reference/owner/ito/01_crossing.jpg', await sharp({ create: { width: 80, height: 50, channels: 3, background: '#9a8' } }).jpeg().toBuffer());
    put('harness/design/reference/owner/ito/04_satellite_plan.png', await img('#0a0'));
    put('harness/design/reference/owner/pragati_maidan_tunnel/01_ramp.jpg', await sharp({ create: { width: 80, height: 50, channels: 3, background: '#a98' } }).jpeg().toBuffer());
    const refs = {};
    for (let i = 0; i < 6; i++) {
      const file = `harness/design/reference/reality/obj${i % 3}/${i}.jpg`;
      put(file, await sharp({ create: { width: 70, height: 40, channels: 3, background: { r: 20 * i, g: 90, b: 140 } } }).jpeg().toBuffer());
      (refs[`obj${i % 3}`] ||= []).push({ file, date: '2025', title: `New Delhi photo ${i}` });
    }
    put('harness/design/reference/reality/obj0/tall.jpg', await sharp({ create: { width: 40, height: 80, channels: 3, background: '#123' } }).jpeg().toBuffer());
    refs.obj0.push({ file: 'harness/design/reference/reality/obj0/tall.jpg', date: '2025', title: 'a tall photo' });
    // a photo from outside Delhi (its title names no Delhi place) and one on the not-Delhi list: never good frames
    put('harness/design/reference/reality/obj1/mumbai.jpg', await sharp({ create: { width: 90, height: 50, channels: 3, background: '#a11' } }).jpeg().toBuffer());
    refs.obj1.push({ file: 'harness/design/reference/reality/obj1/mumbai.jpg', date: '2025', title: 'Marine Drive, Mumbai.jpg' });
    put('harness/design/reference/reality/plot_bins/01.jpg', await sharp({ create: { width: 90, height: 50, channels: 3, background: '#1a1' } }).jpeg().toBuffer());
    refs.plot_bins = [{ file: 'harness/design/reference/reality/plot_bins/01.jpg', date: '2026', title: 'State Highway 57 near Delhi.jpg' }];
    put('harness/data/reality_refs.json', { refs });
    // owner-approved game frames: the look proof set and a signed stylised B set (a duplicate and a HUD view are dropped)
    const sv = await img('#5a6', 192, 108);
    put('harness/look_proof/approved/street_eye.png', sv);
    put('harness/look_proof/style_stylised_b_golden/street_eye.png', sv);
    put('harness/look_proof/approved/hud_play.png', await img('#666', 192, 108));
    put('harness/look_proof/style_stylised_b_night/junction.png', await img('#213', 192, 108));
    const zones = [{ id: 'RL-01', district: 'RL', name: 'India Gate', tier: 'walkable', tiles: ['0_0'], state: 'blockout', report: null, exam: null, date: null, history: [] }];
    put('harness/data/zones.json', { zones });
    put('harness/design/map/block_sheet.json', { blocks: [{ id: 'RL-01', district: 'RL', name: 'India Gate', reach: 'A', tiles: ['0_0'] }] });
  });
  afterAll(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); });

  it('prints its usage on --help and exits 2 on a wrong flag or a bad combination', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toMatch(/usage: node harness\/bin\/judge\.mjs exam/);
    for (const a of [['--bogus'], ['--grade'], ['--check', 'a.json', '--grade', 'b'], ['--seed', '0'], ['--status', '--seed', '3'], ['stray']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout).toMatch(/usage: node harness\/bin\/judge\.mjs exam/);
    }
    expect(spawnSync(process.execPath, [CLI, '--help'], { env: env(), encoding: 'utf8' }).stdout).toMatch(/exam \[\.\.\.\]/);
  });

  it('refuses a final zone before any exam and says no exam ran', () => {
    expect(run('--status').status).toBe(1);
    const z = zrun('final', 'RL-01');
    expect(z.status).toBe(1);
    expect(z.stdout).toMatch(/has not taken its entrance exam/);
  });

  it('builds a packet with every complaint that has a view, at least as many good frames, and no label in it', () => {
    const r = run('--part-size', '4');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/complaints: 3 in the exam of 4 in the ledger \(1 reel complaints outside the look judge, 0 not visible in a still and left out, 0 missing\), on 4 frames/);
    expect(r.stdout).toMatch(/good frames: 3: 3 real Delhi photos and 0 owner-accepted game frames/);
    expect(r.stdout).toMatch(/all 1280 by 720/);
    expect(r.stdout).toMatch(/EXAM harness\/reports\/judge\/_exam\/\d{4}-\d\d-\d\d_1\/p1/);
    const pid = packets()[0];
    const key = keyOf(pid);
    expect(key.counts).toMatchObject({ complaints: 3, outside: 1, complaintFrames: 4, good: 3, frames: 7, parts: 2 });
    expect(key.frames.find((x) => x.file.endsWith('tunnel_a__aaa1111.png')).complaints).toEqual(['c_bars', 'c_pools']);
    expect(key.frames.some((x) => x.file.endsWith('road_ito__ccc3333.png'))).toBe(false); // only the build before the fix
    expect(key.skipped.map((s) => s.file).sort()).toEqual(['harness/design/reference/owner/ito/04_satellite_plan.png', 'harness/design/reference/reality/obj0/tall.jpg', 'harness/design/reference/reality/obj1/mumbai.jpg', 'harness/design/reference/reality/plot_bins/01.jpg', 'harness/look_proof/approved/hud_play.png', 'harness/look_proof/approved/street_eye.png', 'harness/look_proof/style_stylised_b_golden/street_eye.png', 'harness/look_proof/style_stylised_b_night/junction.png']);
    expect(key.skipped.find((x) => x.file.endsWith('night/junction.png')).why).toMatch(/approved before 2026-11-18 .*ignore old screenshots/);
    expect(key.frames.some((x) => x.source.startsWith('game'))).toBe(false);
    expect(key.frames.some((x) => x.file.includes('pragati_maidan_tunnel'))).toBe(false); // the tunnel's reference, not a frame
    expect(key.inputs['.claude/agents/look-judge.md']).toMatch(/^[0-9a-f]{64}$/);
    expect(key.inputs['digest:look:verifier']).toMatch(/^[0-9a-f]+$/);
    // nothing in the packet says which frame is which
    const dir = f('harness/reports/judge/_exam', pid);
    const files = fs.readdirSync(dir, { recursive: true }).map(String);
    expect(files.filter((x) => x.endsWith('.jpg') && x.includes('frames')).every((x) => /frames\/F\d{3}\.jpg$/.test(x))).toBe(true);
    const text = files.filter((x) => /\.(json|md)$/.test(x)).map((x) => fs.readFileSync(path.join(dir, x), 'utf8')).join('\n');
    for (const leak of ['look_proof', 'stylised', 'c_bars', 'c_pools', 'c_paint', 'aaa1111', 'bbb2222', 'replay', 'tunnel_a', 'reality', 'owner_photo', 'complaint"', 'DECOY', '"good"']) expect(text, leak).not.toContain(leak);
    expect(fs.existsSync(path.join(dir, 'key.json'))).toBe(false);
    expect(fs.readFileSync(path.join(dir, 'p1', 'EXAM.md'), 'utf8')).toMatch(/Never read[\s\S]*\.sealed[\s\S]*harness\/data\//);
    expect(fs.existsSync(path.join(dir, 'refs', 'pragati_maidan_01.jpg'))).toBe(true);
    // every frame has the shape and size of the complaint renders, so format tells nothing
    for (const x of files.filter((y) => /frames\/F\d{3}\.jpg$/.test(y))) {
      const b = fs.readFileSync(path.join(dir, x));
      expect([b.readUInt16BE(b.indexOf(Buffer.from([0xff, 0xc0])) + 7), b.readUInt16BE(b.indexOf(Buffer.from([0xff, 0xc0])) + 5)], x).toEqual([1280, 720]);
    }
  });

  it('checks the format of one part without grading', () => {
    const pid = packets()[0];
    const tpl = `harness/reports/judge/_exam/${pid}/p1/answers.template.json`;
    const c = run('--check', tpl);
    expect(c.status).toBe(1);
    expect(c.stdout).toMatch(/verdict must be pass or flag/);
    answer(pid);
    const ok = run('--check', `harness/reports/judge/_exam/${pid}/p1/answers.json`);
    expect(ok.status, ok.stdout).toBe(0);
    expect(fs.existsSync(f('harness/data/judge_exam.json'))).toBe(false);
  });

  it('--check refuses empty notes and notes copied across frames (a script filling a part)', () => {
    const pid = packets()[0];
    const file = `harness/reports/judge/_exam/${pid}/p1/answers.json`;
    const keep = fs.readFileSync(f(file), 'utf8');
    const ans = J(file);
    const ids = Object.keys(ans.frames);
    const same = { frames: Object.fromEntries(ids.map((id) => [id, { note: 'A street with shops on both sides', verdict: 'pass', findings: [] }])) };
    put(file, same);
    const r = run('--check', file);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(new RegExp(`${ids.join(', ')}: the same note on ${ids.length} frames`));
    put(file, { frames: Object.fromEntries(ids.map((id) => [id, { note: '', verdict: 'pass', findings: [] }])) });
    expect(run('--check', file).stdout).toMatch(/note must say what you saw in this frame/);
    put(file, { frames: Object.fromEntries(ids.map((id, i) => [id, { note: `frame ${i}: a lane with shutters and a cart`, verdict: 'flag', findings: [{ class: 'empty', severity: 'gap', note: 'the lane has nobody in it' }] }])) });
    expect(run('--check', file).stdout).toMatch(/the same finding note on \d+ frames/);
    fs.writeFileSync(f(file), keep);
    expect(run('--check', file).status).toBe(0);
  });

  it('refuses to grade bad or missing answers and writes nothing', () => {
    const pid = packets()[0];
    const p2 = `harness/reports/judge/_exam/${pid}/p2/answers.json`;
    const keep = fs.readFileSync(f(p2), 'utf8');
    fs.rmSync(f(p2));
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/p2: no answers\.json/);
    fs.writeFileSync(f(p2), keep);
    expect(fs.existsSync(f('harness/data/judge_exam.json'))).toBe(false);
  });

  it('grades a failed exam, names the miss, and zones.mjs final refuses while it stands', () => {
    const pid = packets()[0];
    answer(pid, { skip: ['c_pools'] });
    const r = run('--grade', `harness/reports/judge/_exam/${pid}/p1/answers.json`);
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).toMatch(/exam FAILED: caught 2 of 3 complaints; real photos passed 3 of 3 \(100 percent, needs 80 percent\); owner-accepted game frames none yet \(counted from 2026-11-18\)/);
    expect(r.stdout).toMatch(/missed c_pools \(light_logic, flagged for another class\): "the wall glows at intervals"/);
    const ex = J('harness/data/judge_exam.json');
    expect(ex.runs.length).toBe(1);
    expect(ex.runs[0]).toMatchObject({ passed: false, packet: `harness/reports/judge/_exam/${pid}`, counts: { complaints: 3, caught: 2, goodFrames: 3, goodPassed: 3, ignoredGame: { total: 0 } } });
    expect(ex.runs[0].inputs).toEqual(keyOf(pid).inputs);
    const z = zrun('final', 'RL-01');
    expect(z.status).toBe(1);
    expect(z.stdout).toMatch(/Refused: the judge's last exam .* failed: 1 of 3 complaints missed \(c_pools\)/);
    const again = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(again.status).toBe(2);
    expect(again.stdout).toMatch(/graded already/);
  });

  it('refuses answers from a judge that changed after its packet was built', () => {
    expect(run('--part-size', '4').status).toBe(0);
    const pid = packets()[1];
    answer(pid);
    put('.claude/agents/look-judge.md', '# look judge v2 (a fix after the failed exam)\n');
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/\.claude\/agents\/look-judge\.md changed after the packet was built/);
    expect(J('harness/data/judge_exam.json').runs.length).toBe(1);
  });

  it('a rerun on a new packet passes; zones.mjs final then gets past the exam, until look-judge.md or the digest changes', () => {
    expect(run('--part-size', '4', '--seed', '77').status).toBe(0);
    const pid = packets()[2];
    expect(keyOf(pid).frames.map((x) => x.file)).not.toEqual(keyOf(packets()[0]).frames.map((x) => x.file)); // reshuffled
    answer(pid, { flagGood: 0 });
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/exam PASSED: caught 3 of 3 complaints; real photos passed 3 of 3/);
    expect(J('harness/data/judge_exam.json').runs.length).toBe(2);
    expect(run('--status').stdout).toMatch(/it counts/);
    // past the exam step: the refusal is now about the missing zone report
    expect(zrun('final', 'RL-01').stdout).toMatch(/no judge report for RL-01/);
    // the rule digest changes: the exam is stale and final refuses again
    const rules = J('harness/data/brief_digest.json');
    put('harness/data/brief_digest.json', { ...rules, lines: [...rules.lines, { id: 'lk2', for: ['look'], text: 'A new look rule line.' }] });
    const st = run('--status');
    expect(st.status).toBe(1);
    expect(st.stdout).toMatch(/digest:look:verifier changed since the last exam/);
    expect(zrun('final', 'RL-01').stdout).toMatch(/Refused: digest:look:verifier changed since the last exam/);
    put('harness/data/brief_digest.json', rules);
    expect(run('--status').status).toBe(0);
    put('.claude/agents/look-judge.md', '# look judge v3\n');
    expect(zrun('final', 'RL-01').stdout).toMatch(/Refused: \.claude\/agents\/look-judge\.md changed since the last exam/);
  });

  it('fails an exam whose good frames are flagged under 80 percent', () => {
    expect(run('--part-size', '4').status).toBe(0);
    const pid = packets()[3];
    answer(pid, { flagGood: 1 });
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/real photos passed 2 of 3 \(67 percent, needs 80 percent\)/);
    expect(r.stdout).toMatch(/good (game|photo) frame flagged F\d{3} \(/);
    expect(J('harness/data/judge_exam.json').runs.at(-1).passed).toBe(false);
  });

  it('game frames count only when the owner accepted them on or after 2026-11-18; flagging those fails', () => {
    put('harness/data/judge_exam_accepted.json', { frames: { 'harness/look_proof/style_stylised_b_night/junction.png': '2026-11-20', 'harness/look_proof/approved/street_eye.png': '2026-11-10' } });
    expect(run('--part-size', '4').status).toBe(0);
    fs.rmSync(f('harness/data/judge_exam_accepted.json'));
    const pid = packets()[4];
    const games = keyOf(pid).frames.filter((x) => x.source.startsWith('game'));
    expect(games.map((x) => [x.file, x.accepted])).toEqual([['harness/look_proof/style_stylised_b_night/junction.png', '2026-11-20']]);
    answer(pid, { flagGame: true });
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).toMatch(/exam FAILED: caught 3 of 3 complaints; real photos passed 2 of 2 \(100 percent, needs 80 percent\); owner-accepted game frames 0 of 1 \(0 percent, needs 80 percent\)/);
    expect(J('harness/data/judge_exam.json').runs.at(-1)).toMatchObject({ passed: false, counts: { goodGame: { total: 1, passed: 0 }, goodPhoto: { total: 2, passed: 2 } } });
  });

  it('a judge that flags every game render with one generic finding fails on the complaint reasons', () => {
    expect(run('--part-size', '4').status).toBe(0);
    const pid = packets()[5];
    answer(pid, { flagGame: true, generic: true });
    const r = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).toMatch(/exam FAILED: caught 0 of 3 complaints; real photos passed 3 of 3/);
    for (const id of ['c_bars', 'c_pools', 'c_paint']) expect(r.stdout).toMatch(new RegExp(`missed ${id} \\(\\w+, flagged for another class\\)`));
    expect(J('harness/data/judge_exam.json').runs.at(-1).reason).toMatch(/3 of 3 complaints missed/);
  });

  it('--extend adds the next part of unused Delhi photos, and --grade then needs every part', async () => {
    // area board photos cached at 1280 px (Delhi by construction)
    const crypto = await import('node:crypto');
    const titles = ['ITO crossing 2024 a.jpg', 'ITO crossing 2024 b.jpg', 'ITO crossing 2024 c.jpg'];
    put('harness/design/areas/current_photos.json', { ito: titles.map((t) => ({ title: t, date: '2024-01-01', view: 'street', old: false })) });
    for (const [i, t] of titles.entries()) put(`harness/reports/areaphotos/ito/w1280/${crypto.createHash('md5').update('File:' + t).digest('hex').slice(0, 16)}.jpg`, await sharp({ create: { width: 160, height: 90, channels: 3, background: { r: 200, g: 40 * i, b: 10 } } }).jpeg().toBuffer());
    expect(run('--part-size', '4').status).toBe(0);
    const pid = packets()[6];
    const before = keyOf(pid);
    expect(run('--extend', `harness/reports/judge/_exam/${pid}`, '--seed', '3').status).toBe(2); // build flags never go with --extend
    expect(run('--photos', '2').status).toBe(2);
    const r = run('--extend', `harness/reports/judge/_exam/${pid}`, '--photos', '3');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/part p3 added .*: 3 real Delhi photos \(.*\), F008 to F010, all 1280 by 720/);
    expect(r.stdout).toMatch(/run the judge on the new part: EXAM harness\/reports\/judge\/_exam\/[\d-]+_7\/p3/);
    const key = keyOf(pid);
    expect(key.frames.length).toBe(before.frames.length + 3);
    expect(key.frames.filter((f) => f.part === 'p3').every((f) => f.kind === 'good' && !before.frames.some((b) => b.file === f.file))).toBe(true);
    expect(key.extended[0]).toMatchObject({ part: 'p3', added: 3 });
    const dir = f('harness/reports/judge/_exam', pid);
    expect(J(`harness/reports/judge/_exam/${pid}/packet.json`).prompts.at(-1)).toBe(`EXAM harness/reports/judge/_exam/${pid}/p3`);
    expect(fs.readFileSync(path.join(dir, 'p3', 'EXAM.md'), 'utf8')).toMatch(/part 3 of 3/);
    expect(fs.readdirSync(path.join(dir, 'p3', 'frames')).sort()).toEqual(['F008.jpg', 'F009.jpg', 'F010.jpg']);
    // grading needs every part, the new one too
    answer(pid);
    fs.rmSync(path.join(dir, 'p3', 'answers.json'));
    const g = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(g.status).toBe(2);
    expect(g.stdout).toMatch(/p3: no answers\.json/);
    answer(pid);
    const ok = run('--grade', `harness/reports/judge/_exam/${pid}`);
    expect(ok.status, ok.stdout).toBe(0);
    expect(ok.stdout).toMatch(/real photos passed 6 of 6/);
    expect(run('--extend', `harness/reports/judge/_exam/${pid}`).stdout).toMatch(/graded already/);
  });

  it('--meaning regrades a graded packet once, by meaning, as a new run that names the earlier one', () => {
    expect(run('--part-size', '4').status).toBe(0);
    const pid = packets().at(-1);
    answer(pid, { skip: ['c_pools'] });
    // the judge names the glow under another class: an automatic miss
    const key = keyOf(pid);
    const fr = key.frames.find((x) => x.complaints.includes('c_pools'));
    const file = `harness/reports/judge/_exam/${pid}/${fr.part}/answers.json`;
    const ans = J(file);
    ans.frames[fr.id].findings.push({ class: 'empty', severity: 'gap', note: `the wall glows in bright bands at intervals (seen in ${fr.id})` });
    put(file, ans);
    expect(run('--grade', `harness/reports/judge/_exam/${pid}`).status).toBe(1);
    const before = J('harness/data/judge_exam.json').runs.at(-1);
    expect(run('--meaning', 'x.json').status).toBe(2); // --meaning goes with --grade
    put('m_bad.json', { entries: [{ complaint: 'c_pools', frame: fr.id, verdict: 'caught', finding: 'the wall pools of light come at intervals', owner: 'the wall glows at intervals', why: 'quotes a finding the judge never wrote' }] });
    const bad = run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_bad.json');
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/meaning file refused .*\n.*not a blocker or gap finding of the judge/);
    put('m_ok.json', { entries: [{ complaint: 'c_pools', frame: fr.id, verdict: 'caught', finding: 'the wall glows in bright bands at intervals', owner: 'the wall glows at intervals', why: 'the same wall glow at intervals, under empty' }] });
    const ok = run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_ok.json');
    expect(ok.status, ok.stdout).toBe(0);
    expect(ok.stdout).toMatch(/by meaning: caught 2 automatically and 1 more by meaning, 3 of 3 \(100 percent, needs 85 percent\); real misses 0/);
    const last = J('harness/data/judge_exam.json').runs.at(-1);
    expect(last).toMatchObject({ passed: true, bar: 0.85, autoCaught: 2, meaningCaught: 1, realMisses: [], meaningFile: 'm_ok.json', regradeOf: before.at });
    expect(run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_ok.json').stdout).toMatch(/has a by-meaning grade already/);
    // one more regrade only when the bar changed: here the last by-meaning run already has the current bar
    expect(run('--bar-change').status).toBe(2);
    expect(run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_ok.json', '--bar-change').stdout).toMatch(/the bar is still 0\.85/);
    // an older by-meaning run (graded at the old all-or-nothing bar, no bar recorded) may be regraded once
    const ex = J('harness/data/judge_exam.json');
    delete ex.runs.at(-1).bar;
    put('harness/data/judge_exam.json', ex);
    const rb = run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_ok.json', '--bar-change');
    expect(rb.status, rb.stdout).toBe(0);
    expect(rb.stdout).toMatch(/for the bar change 1 to 0\.85/);
    const r2 = J('harness/data/judge_exam.json').runs.at(-1);
    expect(r2).toMatchObject({ barChange: { from: 1, to: 0.85 }, regradeOf: [before.at, last.at] });
    expect(run('--grade', `harness/reports/judge/_exam/${pid}`, '--meaning', 'm_ok.json', '--bar-change').stdout).toMatch(/regraded for a bar change already/);
  });
});

