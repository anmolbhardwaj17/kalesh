// The finish end to end on the demo project (ffmpeg only, no engine): the grade01 piece (the grey ramp, a street
// clip, a pink card) is assembled into a scratch output, then graded with test looks in a scratch style pack. The
// demo media is made first, so a fresh checkout passes. Prints the numbers each acceptance line asks for.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readConfig } from '../src/config.mjs';
import { loadFormats } from '../src/formats.mjs';
import { assemble, Refusal } from '../src/assemble.mjs';
import { finish, measureBars } from '../src/finish.mjs';
import { gradeColor, withTrim, cubeText } from '../src/lut.mjs';
import { readFrames, run } from '../src/media.mjs';
import { pngSize } from '../src/raster.mjs';
import { makeDemo, RAMP_PATCHES } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const LONG = 240000;
const W = 1920, H = 1080;
const RAMP_FRAME = 24; // clip 0, the grey ramp
const STREET_FRAME = 72; // clip 1, the street (its sky is flat)
let tmp, cfg, rows, gradeDir;

// darker and harder: every patch moves at least 5 of 255 and none reaches black or white
const RAMP_GRADE = { exposure: -0.4, contrast: 1.3 };
const LOOKS = {
  ramp: { id: 'ramp', grade: RAMP_GRADE },
  ramp_lb: { id: 'ramp_lb', grade: RAMP_GRADE, letterbox: 2.39 },
  ramp_grain0: { id: 'ramp_grain0', grade: RAMP_GRADE, grain: { amount: 0 } },
  ramp_grain: { id: 'ramp_grain', grade: RAMP_GRADE, grain: { amount: 0.3 } },
  inverted: { id: 'inverted', grade: {}, lut: 'inverted.cube' },
  typo: { id: 'typo', grade: { exposur: 0.3 } },
};

/** Writes a grade file and returns its path. */
function gradeFile(name, doc) {
  const f = path.join(gradeDir, `${name}.json`);
  fs.writeFileSync(f, JSON.stringify({ piece: 'grade01', ...doc }));
  return f;
}
const graded = () => path.join(tmp, 'out', 'cuts', 'grade01', 'grade01_1920x1080_graded.mp4');
const master = () => path.join(tmp, 'out', 'cuts', 'grade01', 'grade01_1920x1080.mp4');
/** The mean colour of a box (centre x, y, half size h) of one frame at full size. */
function boxMean(file, frame, cx, cy, h = 40) {
  const [f] = readFrames(file, { width: W, height: H, select: [frame] }).frames;
  const s = [0, 0, 0];
  for (let y = cy - h; y < cy + h; y++) for (let x = cx - h; x < cx + h; x++) for (let c = 0; c < 3; c++) s[c] += f[(y * W + x) * 3 + c];
  return s.map((v) => v / (4 * h * h));
}
/** The md5 of every decoded frame. */
const frameMd5 = (file) => String(run('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-map', '0:v', '-f', 'framemd5', '-'])).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').pop().trim());
const PATCH_X = RAMP_PATCHES.map((_, k) => 192 + 384 * k);
const PATCH_Y = 810;
const fin = (grade, extra = {}) => finish({ cfg, piece: 'grade01', gradeFile: gradeFile(`g${Math.random().toString(36).slice(2, 8)}`, grade), rows, sheet: false, ...extra });

beforeAll(async () => {
  makeDemo();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-finish-'));
  gradeDir = path.join(tmp, 'grades');
  fs.mkdirSync(gradeDir);
  // the piece: the demo's grade01 with its sources made absolute
  const pdir = path.join(tmp, 'pieces', 'grade01');
  fs.mkdirSync(pdir, { recursive: true });
  const src = path.join(DEMO, 'pieces', 'grade01');
  const edit = JSON.parse(fs.readFileSync(path.join(src, 'edit.json'), 'utf8'));
  for (const c of edit.clips) c.source = path.resolve(src, c.source);
  fs.writeFileSync(path.join(pdir, 'edit.json'), JSON.stringify(edit));
  fs.copyFileSync(path.join(src, 'piece.json'), path.join(pdir, 'piece.json'));
  fs.copyFileSync(path.join(src, 'grade.json'), path.join(pdir, 'grade.json'));
  // the style pack: the demo's, plus the test looks
  const looks = path.join(tmp, 'style', 'looks');
  fs.mkdirSync(looks, { recursive: true });
  fs.copyFileSync(path.join(DEMO, 'style', 'looks', 'clean.json'), path.join(looks, 'clean.json'));
  for (const [id, doc] of Object.entries(LOOKS)) fs.writeFileSync(path.join(looks, `${id}.json`), JSON.stringify(doc));
  fs.writeFileSync(path.join(looks, 'inverted.cube'), cubeText((rgb) => rgb.map((v) => 1 - v), 17, 'inverted'));
  fs.writeFileSync(path.join(tmp, 'cutroom.config.json'), JSON.stringify({ adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips') }, style: './style', pieces: './pieces', output: './out', rules: [] }));
  cfg = readConfig(path.join(tmp, 'cutroom.config.json'));
  rows = loadFormats().rows;
  await assemble({ cfg, piece: 'grade01' });
}, LONG);
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

describe('cutroom finish on the demo master', () => {
  it('moves the grey ramp by the set exposure and contrast within 2 of 255 on 5 patches', async () => {
    const r = await fin({ look: 'ramp' });
    expect(r.ok).toBe(true);
    const g = LOOKS.ramp.grade;
    const lines = [`grade exposure ${g.exposure} stops, contrast ${g.contrast} (frame ${RAMP_FRAME}, 80 px boxes)`, '  patch  before  want   got    off'];
    let worst = 0;
    RAMP_PATCHES.forEach((v, k) => {
      const before = boxMean(master(), RAMP_FRAME, PATCH_X[k], PATCH_Y)[1];
      const want = gradeColor([before / 255, before / 255, before / 255], g)[1] * 255;
      const got = boxMean(graded(), RAMP_FRAME, PATCH_X[k], PATCH_Y);
      const off = got[1] - want;
      worst = Math.max(worst, Math.abs(off), Math.abs(got[0] - want), Math.abs(got[2] - want));
      lines.push(`  ${String(v).padStart(5)}  ${before.toFixed(1).padStart(6)}  ${want.toFixed(1).padStart(5)}  ${got[1].toFixed(1).padStart(5)}  ${(off >= 0 ? '+' : '') + off.toFixed(2)}`);
      expect(Math.abs(got[1] - before), `patch ${v} moved`).toBeGreaterThan(5);
    });
    lines.push(`  worst channel off ${worst.toFixed(2)} of 255`);
    console.log(lines.join('\n'));
    expect(worst).toBeLessThanOrEqual(2);
  }, LONG);

  it('applies a trim to its clip only', async () => {
    const plain = await fin({ look: 'ramp' });
    const ramp0 = boxMean(graded(), RAMP_FRAME, PATCH_X[2], PATCH_Y);
    const sky0 = boxMean(graded(), STREET_FRAME, 400, 300);
    const trim = { clip: 1, exposure: -0.5, temperature: -0.3 };
    const r = await fin({ look: 'ramp', trims: [trim] });
    expect([plain.segments.length, r.segments.length]).toEqual([1, 2]);
    const ramp1 = boxMean(graded(), RAMP_FRAME, PATCH_X[2], PATCH_Y);
    const sky1 = boxMean(graded(), STREET_FRAME, 400, 300);
    const skyBefore = boxMean(master(), STREET_FRAME, 400, 300);
    const want = gradeColor(skyBefore.map((v) => v / 255), withTrim(LOOKS.ramp.grade, trim)).map((v) => v * 255);
    console.log(`trim on clip 1: ramp patch ${ramp0.map((v) => v.toFixed(1))} -> ${ramp1.map((v) => v.toFixed(1))} (clip 0, untouched); sky ${sky0.map((v) => v.toFixed(1))} -> ${sky1.map((v) => v.toFixed(1))}, want ${want.map((v) => v.toFixed(1))}`);
    ramp0.forEach((v, c) => expect(Math.abs(ramp1[c] - v)).toBeLessThan(0.5));
    // a coloured sky, not grey: an 8-bit yuv 4:2:0 round trip alone moves (80, 108, 136) to (80, 107, 134), so 4 here
    sky1.forEach((v, c) => expect(Math.abs(v - want[c]), `sky channel ${c}`).toBeLessThanOrEqual(4));
    expect(sky1[0]).toBeLessThan(sky0[0] - 10);
  }, LONG);

  it('letterbox 2.39 draws 138 px bars, measured; grain 0 leaves every frame identical; grain 0.3 changes them', async () => {
    const lb = await fin({ look: 'ramp_lb' });
    const bars = measureBars(graded(), W, H, 100);
    console.log(`letterbox 2.39 on ${W}x${H}: planned ${lb.letterbox.bar} px, measured top ${bars.top} and bottom ${bars.bottom} (report ${lb.letterbox.measured.top} and ${lb.letterbox.measured.bottom})`);
    expect(Math.abs(bars.top - 138)).toBeLessThanOrEqual(1);
    expect(Math.abs(bars.bottom - 138)).toBeLessThanOrEqual(1);
    expect(lb.letterbox.ok).toBe(true);

    await fin({ look: 'ramp' });
    const none = frameMd5(graded());
    const r0 = await fin({ look: 'ramp_grain0' });
    const zero = frameMd5(graded());
    const same = none.filter((h, i) => h === zero[i]).length;
    const r3 = await fin({ look: 'ramp_grain' });
    const grain = frameMd5(graded());
    const differ = none.filter((h, i) => h !== grain[i]).length;
    console.log(`grain 0: ${same} of ${none.length} frames identical to no grain at all (strength ${r0.grain.strength}); grain 0.3 (strength ${r3.grain.strength}): ${differ} of ${none.length} frames differ`);
    expect(none.length).toBe(144);
    expect(same).toBe(144);
    expect(differ).toBe(144);
    expect(r3.filter).toMatch(/noise=c0s=12/);
    expect(r0.filter).not.toMatch(/noise/);
  }, LONG);

  it('runs the look\'s own LUT after the grade', async () => {
    await fin({ look: 'inverted' });
    const before = boxMean(master(), RAMP_FRAME, PATCH_X[0], PATCH_Y)[1];
    const got = boxMean(graded(), RAMP_FRAME, PATCH_X[0], PATCH_Y)[1];
    console.log(`inverted LUT: patch ${before.toFixed(1)} -> ${got.toFixed(1)} (want ${(255 - before).toFixed(1)})`);
    expect(Math.abs(got - (255 - before))).toBeLessThanOrEqual(2);
  }, LONG);

  it('writes the before and after sheet under 1600 px', async () => {
    const r = await finish({ cfg, piece: 'grade01', rows });
    expect(r.ok).toBe(true);
    const size = pngSize(fs.readFileSync(r.files.sheet));
    console.log(`sheet ${r.files.sheet}: ${size.w}x${size.h}, frames ${r.sheet.frames.join(', ')}, grades ${r.segments.length}, bars ${r.letterbox.measured.top}/${r.letterbox.measured.bottom}`);
    expect(size.w).toBeLessThanOrEqual(1600);
    expect(r.sheet.frames).toHaveLength(6);
  }, LONG);
});

describe('cutroom finish refuses', () => {
  const refused = async (grade, extra = {}) => {
    try { await fin(grade, extra); } catch (e) { if (e instanceof Refusal) return e.lines.join('\n'); throw e; }
    return null;
  };
  it('a look with an unknown key, an unknown look, and no grade file: there is no default look', async () => {
    expect(await refused({ look: 'typo' })).toMatch(/look typo: grade\.exposur is not a known field/);
    expect(await refused({ look: 'noir' })).toMatch(/look noir is not in the style pack \(looks: clean, inverted, ramp.*\); there is no default look/);
    let msg = null;
    try { await finish({ cfg, piece: 'grade01', gradeFile: path.join(gradeDir, 'missing.json'), rows }); } catch (e) { msg = e.lines.join('\n'); }
    expect(msg).toMatch(/no grade file at .*there is no default/);
    expect(await refused({ look: 'ramp', colour: 'teal' })).toMatch(/grade: colour is not a known field/);
  }, LONG);

  it('a trim past the clips, a letterbox the row does not draw, and a missing master', async () => {
    expect(await refused({ look: 'ramp', trims: [{ clip: 3, exposure: 1 }] })).toMatch(/trims\[0\]\.clip 3 is past the edit's 3 clips/);
    expect(await refused({ look: 'ramp', trims: [{ clip: 1 }, { clip: 1 }] })).toMatch(/trims\[1\]\.clip repeats 1/);
    expect(await refused({ look: 'ramp', letterbox: 1.85 })).toMatch(/letterbox 1\.85: the format row teaser_wide draws 2\.39 on 1920x1080/);
    expect(await refused({ look: 'ramp', letterbox: 1.5 })).toMatch(/letterbox 1\.5: the format row teaser_wide draws 2\.39/);
    expect(await refused({ look: 'ramp' }, { draft: true })).toMatch(/no conformed master at .*grade01_1920x1080_draft\.mp4 \(run cutroom assemble grade01 --draft\)/);
  }, LONG);

  it('the CLI: a run prints the bars; a wrong flag prints the usage and exits 2', () => {
    const r = spawnSync(process.execPath, [BIN, 'finish', 'grade01', '--config', path.join(tmp, 'cutroom.config.json')], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/bars {3}ok {4}letterbox 2\.39: 138 px top and bottom planned \(active 804 px\), measured 138 top and 138 bottom/);
    expect(r.stdout).toMatch(/grade {2}g1 {2}clips 1 {2}frames 48\.\.95 {2}trimmed: exp -0\.33/);
    for (const args of [['finish', 'grade01', '--look', 'clean'], ['finish'], ['finish', 'grade01', '--grade']]) {
      const bad = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
      expect(bad.status, args.join(' ')).toBe(2);
      expect(bad.stderr).toMatch(/cutroom finish <piece> \[--draft\] \[--grade <file>\]/);
    }
  }, LONG);
});
