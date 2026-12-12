// The picture preflight (src/checks/): each check on its own facts, the edge cases, the refusal when a check has no
// case, the rules coming from data, the frame measures on generated video, the facts of a piece and the CLI on the
// demo project. No game, no engine: ffmpeg only, outputs in a temp folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { runPicture, loadRules, rhythmShots, repeatedFrames, PICTURE_CHECKS, HOUSE_RULES } from '../src/checks/picture.mjs';
import { readCalibration, missingCases, readFacts, checkCut, calibrate } from '../src/checks/index.mjs';
import { measureVideo, frameStats, frameDiff } from '../src/checks/measure.mjs';
import { factsFromPiece, pathLength } from '../src/checks/facts.mjs';
import { loadFormats, BUILTIN_FORMATS } from '../src/formats.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const ROWS = loadFormats([BUILTIN_FORMATS]).rows;
const ROW = ROWS.get('short_vertical');
const RULES = loadRules();
let tmp;

beforeAll(() => { makeDemo(); tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-checks-')); });
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

const shot = (id, at, frames, extra = {}) => ({ id, at, frames, cut: 'cut', kind: 'footage', subject: null, ...extra });
const facts = (shots, extra = {}) => ({ piece: 't', fps: 30, frames: shots.reduce((n, s) => Math.max(n, s.at + s.frames), 0), shots, ...extra });
const one = (id, f, measure = null, row = ROW) => runPicture({ facts: f, measure, row, rules: RULES }).find((c) => c.id === id);
const measureOf = (diffs, first = { luma: 120, std: 50 }) => ({ fps: 30, frames: diffs.length, first, diffs });
const ff = (args) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...args]); if (r.status !== 0) throw new Error(String(r.stderr)); };

describe('house rules data', () => {
  it('every check has its numbers and stage in data, none in code', () => {
    for (const id of PICTURE_CHECKS) expect(RULES[id]?.stage, id).toMatch(/^(plan|edit)$/);
    expect(RULES.dead_shots.travel_pct_max).toBe(5);
    expect(RULES.subject_frame.height_pct).toEqual({ min: 30, max: 55 });
    expect(JSON.parse(fs.readFileSync(HOUSE_RULES, 'utf8')).checks.transitions.window_s).toBe(25);
  });
  it('a project file laid over the house data changes the verdict', () => {
    const f = facts([shot('a', 0, 60, { cut: 'cut' }), shot('b', 60, 60, { cut: 'whip' }), shot('c', 120, 300, { cut: 'flash' })]);
    expect(one('transitions', f).pass).toBe(true);
    const over = path.join(tmp, 'house.json');
    fs.writeFileSync(over, JSON.stringify({ checks: { transitions: { max: 1 } } }));
    const rules = loadRules([over]);
    expect(rules.transitions.window_s).toBe(25);
    expect(runPicture({ facts: f, row: ROW, rules }).find((c) => c.id === 'transitions').pass).toBe(false);
  });
});

describe('the checks', () => {
  it('length: inside the row, at both edges, and a row with no length', () => {
    expect(one('length', facts([shot('a', 0, 360)])).pass).toBe(true); // 12 s, the row's min
    expect(one('length', facts([shot('a', 0, 359)])).pass).toBe(false);
    expect(one('length', facts([shot('a', 0, 901)])).pass).toBe(false);
    expect(one('length', facts([shot('a', 0, 10)]), null, { ...ROW, length_s: null }).pass).toBe(true);
  });
  it('equal shots: all within 15 percent fails; one take, a seam and too few shots never do; the row sets the share', () => {
    const eq = facts([shot('a', 0, 75), shot('b', 75, 75), shot('c', 150, 80), shot('d', 230, 70), shot('end', 300, 60, { kind: 'card' })]);
    expect(one('equal_shots', eq)).toMatchObject({ pass: false, limit: 15 });
    expect(one('equal_shots', eq, null, { ...ROW, pacing: { ...ROW.pacing, slideshow_within_pct: 5 } }).pass).toBe(true);
    const take = facts([shot('a', 0, 44, { kind: 'still' }), shot('b', 44, 355, { cut: 'seam' }), shot('end', 399, 36, { kind: 'card' })]);
    expect(rhythmShots(take)).toHaveLength(1);
    expect(one('equal_shots', take)).toMatchObject({ pass: true, note: 'one take' });
    expect(one('equal_shots', facts([shot('a', 0, 75), shot('b', 75, 75)])).pass).toBe(true);
    expect(one('equal_shots', facts([shot('a', 0, 40), shot('b', 40, 75), shot('c', 115, 75)])).pass).toBe(true);
  });
  it('same subject: over half the shots at a similar size fails; sizes far apart or unmeasured do not count', () => {
    const sub = (h) => ({ subject: { id: 'arch', height_pct: h } });
    const f = facts([shot('a', 0, 60, sub([20])), shot('b', 60, 60, sub([25])), shot('c', 120, 60, sub([18, 22])), shot('d', 180, 60), shot('e', 240, 60)]);
    expect(one('same_subject', f)).toMatchObject({ pass: false, value: 0.6 });
    const far = facts([shot('a', 0, 60, sub([10])), shot('b', 60, 60, sub([25])), shot('c', 120, 60, sub([60])), shot('d', 180, 60), shot('e', 240, 60)]);
    expect(one('same_subject', far).pass).toBe(true);
    const unmeasured = facts([shot('a', 0, 60, { subject: { id: 'arch' } }), shot('b', 60, 60, sub([20])), shot('c', 120, 60, { subject: { id: 'arch' } }), shot('d', 180, 60)]);
    expect(one('same_subject', unmeasured).pass).toBe(true);
  });
  it('dead shots: one held over 1.5 s fails, two short ones fail, movers or travel save a shot', () => {
    const dead = (frames, extra = {}) => ({ travel_m: 2, subject_m: 100, movers: 0, frames, ...extra });
    expect(one('dead_shots', facts([shot('a', 0, 46, dead(46))])).pass).toBe(false); // 1.53 s
    expect(one('dead_shots', facts([shot('a', 0, 45, dead(45))])).pass).toBe(true); // 1.5 s, one short dead shot
    expect(one('dead_shots', facts([shot('a', 0, 30, dead(30)), shot('b', 30, 30, dead(30))])).pass).toBe(false);
    expect(one('dead_shots', facts([shot('a', 0, 90, dead(90, { movers: 3 }))])).pass).toBe(true);
    expect(one('dead_shots', facts([shot('a', 0, 90, dead(90, { travel_m: 5 }))])).pass).toBe(true); // exactly 5 percent
    expect(one('dead_shots', facts([shot('a', 0, 90, dead(90, { movers: null }))])).note).toMatch(/movers not measured/);
  });
  it('repeated frames: counted outside holds only; a slow move is not a repeat; no video fails', () => {
    const moving = Array.from({ length: 300 }, (_, i) => (i ? 2 + 0.01 * (i % 5) : null));
    const f = facts([shot('a', 0, 240), shot('end', 240, 60, { kind: 'card' })]);
    for (let i = 241; i < 300; i++) moving[i] = 0;
    expect(one('repeated_frames', f, measureOf(moving))).toMatchObject({ pass: true, value: 0 });
    const slowmo = moving.map((d, i) => (i && i < 240 && i % 3 === 0 ? 0.03 : d));
    expect(one('repeated_frames', f, measureOf(slowmo)).pass).toBe(false);
    const slow = Array.from({ length: 300 }, (_, i) => (i ? 0.2 + 0.001 * i : null));
    expect(one('repeated_frames', facts([shot('a', 0, 300)]), measureOf(slow)).pass).toBe(true);
    expect(one('repeated_frames', f)).toMatchObject({ pass: false, note: expect.stringMatching(/no video/) });
    expect(repeatedFrames([null, 0, 0.01, 3], RULES.repeated_frames)).toEqual([1, 2]);
  });
  it('subject frame: the band, the margin and the horizon from the shots and the scout', () => {
    const s = (h, m = 10, hz = 0) => facts([shot('a', 0, 90, { subject: { id: 'arch', height_pct: h, margin_pct: m }, horizon_deg: hz })]);
    expect(one('subject_frame', s([20, 35])).pass).toBe(true); // reaches the band inside the shot
    expect(one('subject_frame', s([13, 25])).pass).toBe(false);
    expect(one('subject_frame', s([60])).pass).toBe(false);
    expect(one('subject_frame', s([40], 4)).pass).toBe(false);
    expect(one('subject_frame', s([40], 10, 1)).pass).toBe(false);
    expect(one('subject_frame', s([40], 10, -0.9)).pass).toBe(true);
    const scout = facts([shot('a', 0, 90)], { scout: [{ shot: 'k', height_pct: 70, horizon_deg: 0 }] });
    expect(one('subject_frame', scout).note).toMatch(/k 70 percent high/);
    expect(one('subject_frame', facts([shot('a', 0, 90)]))).toMatchObject({ pass: true, note: expect.stringMatching(/no subject/) });
  });
  it('first frame: dark, empty, fine, and no video', () => {
    const f = facts([shot('a', 0, 60)]);
    expect(one('first_frame', f, measureOf([null], { luma: 20, std: 30 })).note).toMatch(/dark/);
    expect(one('first_frame', f, measureOf([null], { luma: 120, std: 3 })).note).toMatch(/empty/);
    expect(one('first_frame', f, measureOf([null], { luma: 120, std: 30 })).pass).toBe(true);
    expect(one('first_frame', f).pass).toBe(false);
  });
  it('hook line: by the row\'s time, late, missing, and a row with no hook time', () => {
    const t = (at, role = 'line') => facts([shot('a', 0, 400)], { text: [{ text: 'x', at, out: at + 60, role }] });
    expect(one('hook_line', t(15)).pass).toBe(true);
    expect(one('hook_line', t(16)).pass).toBe(false);
    expect(one('hook_line', t(0, 'title')).note).toMatch(/no hook line/);
    expect(one('hook_line', t(300), null, { ...ROW, pacing: { ...ROW.pacing, hook: {} } }).pass).toBe(true);
  });
  it('stills: over 2 beats of the track, above native size, layers too, and a default beat with no track', () => {
    const st = (frames, scale = 1, bpm = 120) => facts([shot('p', 0, frames, { kind: 'still', scale })], { bpm });
    expect(one('stills', st(30)).pass).toBe(true); // 1 s, exactly 2 beats at 120
    expect(one('stills', st(31)).pass).toBe(false);
    expect(one('stills', st(30, 1.2)).pass).toBe(false);
    expect(one('stills', st(31, 1, null)).limit.hold_s).toBe(1);
    const layer = facts([shot('a', 0, 300)], { bpm: 96, stills: [{ id: 'cutout', at: 10, frames: 90, scale: null }] });
    expect(one('stills', layer).note).toMatch(/cutout held 3 s/);
  });
  it('transitions: over 2 styled inside any 25 s window; hard cuts, jumps and seams do not count', () => {
    const cuts = (list, gap = 60) => facts(list.map((c, i) => shot(`s${i}`, i * gap, gap, { cut: c })));
    expect(one('transitions', cuts(['cut', 'whip', 'flash', 'dissolve'])).pass).toBe(false);
    expect(one('transitions', cuts(['cut', 'whip', 'flash', 'jump', 'seam', 'match'])).pass).toBe(true);
    expect(one('transitions', cuts(['cut', 'whip', 'flash', 'dissolve'], 400)).pass).toBe(true); // 13 s apart
  });
});

describe('no check without a case', () => {
  const cal = () => readCalibration(path.join(DEMO, 'calibration'));
  it('the demo set names a case for every check', () => {
    expect(cal().errors).toEqual([]);
    expect(missingCases(cal())).toEqual([]);
  });
  it('a check with no case, or a case the set does not hold, refuses the whole run', async () => {
    const c = cal();
    delete c.checks.stills;
    c.checks.length = 'nowhere';
    expect(missingCases(c)).toEqual(['length', 'stills']);
    await expect(checkCut({ facts: facts([shot('a', 0, 400)]), row: ROW, rules: RULES, cal: c })).rejects.toThrow(/no check without a case: length, stills name no case/);
  });
  it('the calibration file refuses a rejected case with no owner words and words that name no check', () => {
    const dir = path.join(tmp, 'cal_bad');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'cases.json'), JSON.stringify({ checks: {}, cases: [{ id: 'a', verdict: 'rejected', format: 'short_vertical', facts: 'a.json' }, { id: 'b', verdict: 'maybe', facts: 'b.json', words: [{ text: 'x', checks: ['vibes'] }] }] }));
    expect(readCalibration(dir).errors).toEqual(['case a: a rejected case carries the owner\'s words', 'case b: verdict must be one of rejected, draft, approved, got maybe', 'case b: words "x" name vibes, which is no check']);
    expect(readCalibration(path.join(tmp, 'none')).errors[0]).toMatch(/no calibration set/);
  });
  it('a facts file is checked against its schema', () => {
    const f = path.join(tmp, 'bad.facts.json');
    fs.writeFileSync(f, JSON.stringify({ piece: 'x', fps: 30, frames: 10, shots: [{ id: 'a', at: 0, frames: 10, cut: 'teleport', kind: 'footage' }] }));
    expect(() => readFacts(f)).toThrow(/shots\[0\]\.cut/);
    expect(readFacts(path.join(DEMO, 'calibration', 'slideshow.facts.json')).piece).toBe('slideshow');
  });
  it('the demo set calibrates: the rejected cut fails for its words, the approved one passes, each check names its case', async () => {
    const rows = await calibrate({ cal: cal(), rows: ROWS, rules: RULES });
    expect(rows.map((r) => [r.case.id, r.ok])).toEqual([['slideshow', true], ['one_take', true]]);
    expect(rows[0].matched.map((m) => m.check).sort()).toEqual(['equal_shots', 'stills']);
    for (const r of rows) for (const c of r.result.checks) expect(c.case, c.id).toMatch(/^(slideshow|one_take)$/);
  });
});

describe('frame measures', () => {
  it('pure stats and differences', () => {
    expect(frameStats(Buffer.from([0, 0, 255, 255]))).toEqual({ luma: 127.5, std: 127.5 });
    expect(frameDiff(Buffer.from([10, 20]), Buffer.from([12, 16]))).toBe(3);
  });
  it('a black open and frozen frames in a generated cut, measured in a second', async () => {
    const file = path.join(tmp, 'frozen.mp4');
    // 0.5 s black, then 1 s of moving test pattern, then the last frame held for 1 s
    ff(['-f', 'lavfi', '-i', 'color=black:s=96x170:r=30:d=0.5', '-f', 'lavfi', '-i', 'testsrc2=s=96x170:r=30:d=1', '-filter_complex', '[0][1]concat=n=2:v=1,tpad=stop_mode=clone:stop_duration=1', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', file]);
    const t = Date.now();
    const m = await measureVideo(file, { width: 96 });
    expect(Date.now() - t).toBeLessThan(5000);
    expect(m.frames).toBe(75);
    expect(m.first.luma).toBeLessThan(20);
    const f = facts([shot('black', 0, 15), shot('pattern', 15, 30), shot('held', 45, 30)]);
    const first = one('first_frame', f, m);
    expect(first.pass).toBe(false);
    const rep = one('repeated_frames', f, m);
    expect(rep.pass).toBe(false);
    expect(one('repeated_frames', { ...f, shots: f.shots.map((s) => ({ ...s, hold: s.id !== 'pattern' })) }, m).pass).toBe(true);
  });
});

describe('facts of a piece', () => {
  it('shots from the edit list: a seam joins one take, a clip under a card is the card, keys give travel and distance', () => {
    const edit = {
      piece: 'p', fps: 30, shape: '1080x1920',
      clips: [{ source: 'top', in: 0, out: 30, cut: 'cut' }, { source: 'fall', in: 0, out: 300, cut: 'seam' }, { source: 'card.png', in: 0, out: 30, cut: 'cut' }],
      text: [{ text: 'The line.', at: 6, out: 60, style: 'hook' }, { text: 'a label', at: 90, out: 120, style: 'small' }],
      cards: [{ card: 'end', at: 330, out: 360 }],
    };
    const plan = { shots: [{ id: 'top', capture: { kind: 'image', image: 'plate.png', fit: 'cover', frame: [{ t: 0, zoom: 1 }, { t: 1, zoom: 1.1 }] } }, { id: 'fall', capture: { keys: [{ t: 0, pos: [0, 100, 0], look: [0, 0, 0] }, { t: 10, pos: [0, 0, 0], look: [0, 0, -10] }] } }] };
    const png = path.join(tmp, 'plate.png');
    ff(['-f', 'lavfi', '-i', 'color=gray:s=1188x2112:d=0.04', '-frames:v', '1', png]);
    const f = factsFromPiece({ id: 'p', edit, plan, brief: { line: 'The line.' }, bpm: 81, textStyles: { styles: { hook: { fade_frames: 5 } } }, findFile: (x) => path.join(tmp, x), scoutLog: { stills: [{ shot: 'k', label: 'k0', shape: 'vertical', subject: null, tiltDeg: 0, movers: { movers: 4 } }, { shot: 'k', shape: 'landscape', tiltDeg: 3 }] } });
    expect(f.frames).toBe(360);
    expect(f.shots.map((s) => [s.id, s.kind, s.cut])).toEqual([['top', 'still', 'cut'], ['fall', 'footage', 'seam'], ['clip3', 'card', 'cut']]);
    expect(f.shots[0].scale).toBe(1);
    expect(f.shots[1]).toMatchObject({ travel_m: 100, subject_m: 100 });
    expect(f.text).toEqual([{ text: 'The line.', at: 11, out: 60, role: 'line' }, { text: 'a label', at: 90, out: 120, role: 'label' }]);
    expect(f.scout).toEqual([{ shot: 'k', label: 'k0', shape: 'vertical', subject: null, height_pct: null, margin_pct: null, horizon_deg: 0, movers: 4 }]);
    expect(pathLength([{ pos: [0, 0, 0] }, { pos: [3, 4, 0] }, { pos: [3, 4, 12] }])).toBe(17);
    const all = runPicture({ facts: f, row: ROW, rules: RULES });
    expect(all.find((c) => c.id === 'equal_shots').note).toBe('one take');
    expect(all.find((c) => c.id === 'hook_line').pass).toBe(true);
  });
});

describe('cutroom check on the demo project', () => {
  const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { cwd: DEMO, encoding: 'utf8' });
  it('--cases prints every case check by check with its case and calibrates', () => {
    const r = run('check', '--cases');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/FAIL {2}equal_shots .* case slideshow/);
    expect(r.stdout).toMatch(/owner: "every shot is the same length, it feels like slides"/);
    expect(r.stdout).toMatch(/calibration: 1 of 1 rejected cuts fail for the owner's reason; calibrated/);
    expect(r.stdout).toMatch(/time \d+\.\d s, load /);
  });
  it('refuses with no calibration set in the config, and on wrong arguments', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(DEMO, 'cutroom.config.json'), 'utf8'));
    delete cfg.calibration;
    const file = path.join(DEMO, `nocal.${process.pid}.json`);
    fs.writeFileSync(file, JSON.stringify(cfg));
    try {
      const r = run('check', '--cases', '--config', file);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/names no calibration set .*no check without a case/);
    } finally { fs.rmSync(file, { force: true }); }
    expect(run('check').status).toBe(2);
    expect(run('check', 'a', '--cases').status).toBe(2);
  });
  it('a piece with no edit list is refused', () => {
    const r = run('check', 'nopiece');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/no edit list/);
  });
});
