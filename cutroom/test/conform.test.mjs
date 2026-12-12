// The conform plan and the measures as pure logic: no media, no ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { validate, deriveCuts, clipFrames, editFrames } from '../src/schemas.mjs';
import { planConform, sourceOffset, selectKeeps, selectExpr, weight, maskExpr, fitGeometry, moveView, moveExprs, viewShare, stripFrames, num } from '../src/conform.mjs';
import { cutFrame, departWeight, analysisMask, frameStats, seamStep } from '../src/conform_check.mjs';
import { mezzArgs, joinGraph, draftStamp } from '../src/assemble.mjs';
import { parseArgv } from '../bin/cutroom.mjs';

const DEMO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'demo');
const TEN = JSON.parse(fs.readFileSync(path.join(DEMO, 'pieces', 'conform10', 'edit.json'), 'utf8'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const paths = (r) => r.errors.map((e) => e.path);

const video = (over = {}) => ({ kind: 'video', file: '/x/a.mp4', label: 'a.mp4', width: 540, height: 960, fps: 30, frames: 90, plate_in: 0, plate_out: 90, ...over });
const still = (over = {}) => ({ kind: 'image', file: '/x/s.png', label: 's.png', width: 1600, height: 1200, ...over });
const MOVE = { from: { x: 0.5, y: 0.5, zoom: 1 }, to: { x: 0.5, y: 0.5, zoom: 1.2 } };
const edit = (clips, over = {}) => ({ piece: 'p', stage: 'cut', fps: 30, shape: '1080x1920', clips, ...over });

/** An ffmpeg expression in N and n evaluated in JS (the few functions the masks and select use). */
function evalExpr(expr, vars) {
  const js = expr.replace(/\bN\b/g, String(vars.N ?? 0)).replace(/\bn\b/g, String(vars.n ?? 0));
  // eslint-disable-next-line no-new-func
  return Function('min', 'max', 'floor', 'ceil', 'eq', 'clip', `return ${js};`)(Math.min, Math.max, Math.floor, Math.ceil, (a, b) => (a === b ? 1 : 0), (v, a, b) => Math.min(b, Math.max(a, v)));
}

describe('frames, rates and cuts', () => {
  it('a clip fills (out - in) / rate frames; the cuts follow; transitions add no frames', () => {
    expect(clipFrames({ in: 0, out: 60 })).toBe(60);
    expect(clipFrames({ in: 0, out: 60, rate: 2 })).toBe(30);
    expect(clipFrames({ in: 0, out: 60, rate: 1.2 })).toBe(50);
    expect(clipFrames({ in: 0, out: 61, rate: 2 })).toBe(31);
    expect(clipFrames({ in: 10, out: 20, rate: 0.5 })).toBe(20);
    const e = edit([{ source: 'a', in: 0, out: 60, cut: 'cut', rate: 2 }, { source: 'b', in: 0, out: 30, cut: 'dissolve', cut_frames: 6 }]);
    expect(deriveCuts(e)).toEqual([{ at: 30, type: 'dissolve', frames: 6, from: 0, to: 1 }]);
    expect(editFrames(e)).toBe(60);
    expect(deriveCuts(TEN).map((c) => c.at)).toEqual([30, 64, 94, 124, 154, 184, 214, 251, 281]);
    expect(editFrames(TEN)).toBe(321);
  });

  it('the select expression keeps exactly the frames sourceOffset shows, for any rate of 1 or more', () => {
    for (const rate of [1, 1.2, 1.25, 1.5, 2, 2.5, 3, 7 / 3, 4.1]) {
      const shown = new Set(Array.from({ length: 200 }, (_, k) => sourceOffset(k, rate)));
      for (let n = 0; n < 200 * rate - rate; n++) {
        expect(selectKeeps(n, rate), `rate ${rate} n ${n}`).toBe(shown.has(n));
        expect(evalExpr(selectExpr(rate), { n }) === 1, `expr rate ${rate} n ${n}`).toBe(shown.has(n));
      }
    }
    // frame for frame and every second frame
    expect(Array.from({ length: 5 }, (_, k) => sourceOffset(k, 2))).toEqual([0, 2, 4, 6, 8]);
    expect(Array.from({ length: 6 }, (_, k) => sourceOffset(k, 1.2))).toEqual([0, 1, 2, 3, 4, 6]);
  });

  it('schema rules: a transition needs its length, a hard cut has none, only stills move, overlays end inside the cut', () => {
    const e = copy(TEN);
    delete e.clips[1].cut_frames;
    e.clips[4].cut_frames = 3;
    e.clips[2].move = MOVE;
    e.clips[0].rate = 2;
    e.overlays = [{ source: 'x.png', at: 300, out: 400 }];
    expect(paths(validate('edit', e))).toEqual(['clips[0].rate', 'clips[1].cut_frames', 'clips[2].move', 'clips[4].cut_frames', 'overlays[0].out']);
    const f = copy(TEN);
    f.clips[1].cut = 'flash';
    f.clips[1].cut_frames = 4;
    expect(validate('edit', f).ok).toBe(true);
    expect(validate('edit', TEN).ok).toBe(true);
  });
});

describe('transitions', () => {
  it('every transition leaves the outgoing picture on its first frame and is complete after it', () => {
    for (const n of [1, 2, 6, 7, 12]) {
      const d = Array.from({ length: n }, (_, i) => weight('dissolve', 1, i, n));
      expect(d[0]).toBeGreaterThan(0);
      expect(d[n - 1]).toBeLessThan(1);
      for (let i = 1; i < n; i++) expect(d[i]).toBeGreaterThan(d[i - 1]);
      // a dip reaches its colour at the middle and leaves it after
      const s1 = Array.from({ length: n }, (_, i) => weight('dip_black', 1, i, n));
      const s2 = Array.from({ length: n }, (_, i) => weight('dip_black', 2, i, n));
      expect(s1[0]).toBeGreaterThan(0);
      if (n % 2 === 1) { const mid = (n - 1) / 2; expect([s1[mid], s2[mid]]).toEqual([1, 0]); }
      expect(Math.max(...s2)).toBeLessThan(1);
      expect(weight('flash', 1, 0, n)).toBe(1);
      // the mask expressions give the same weights (0..255)
      for (let i = 0; i < n; i++) {
        for (const [t, st] of [['dissolve', 1], ['whip', 1], ['dip_white', 1], ['dip_white', 2], ['flash', 1]]) {
          expect(evalExpr(maskExpr(t, st, n), { N: i })).toBeCloseTo(255 * weight(t, st, i, n), 6);
        }
      }
    }
    expect(departWeight('cut', 0)).toBe(1);
    expect(departWeight('dissolve', 6)).toBeCloseTo(1 / 7);
    expect(() => weight('smash', 1, 0, 1)).toThrow(/no weights/);
  });
});

describe('framing', () => {
  it('fill covers and crops at the focus, fit pads, a match is native', () => {
    expect(fitGeometry(540, 960, 1080, 1920)).toEqual({ mode: 'fill', sw: 1080, sh: 1920, x: 0, y: 0 });
    expect(fitGeometry(1080, 1920, 1080, 1920).mode).toBe('native');
    const g = fitGeometry(960, 540, 1080, 1920);
    expect([g.sh, g.sw >= 1080, g.x]).toEqual([1920, true, 2 * Math.round((g.sw / 2 - 540) / 2)]);
    expect(fitGeometry(960, 540, 1080, 1920, 'fill', [0, 0.5]).x).toBe(0);
    expect(fitGeometry(960, 540, 1080, 1920, 'fill', [1, 0.5]).x).toBe(g.sw - 1080);
    expect(fitGeometry(960, 540, 1080, 1920, 'fit')).toEqual({ mode: 'fit', sw: 1080, sh: 608, x: 0, y: 656 });
  });

  it('a still move eases between its views; the expressions match the view', () => {
    const mv = { ...MOVE, ease: 'in_out', frames: 31 };
    expect(moveView(mv, 0, { frames: 31 })).toEqual({ x: 0.5, y: 0.5, zoom: 1 });
    expect(moveView(mv, 30, { frames: 31 }).zoom).toBeCloseTo(1.2);
    expect(moveView(mv, 15, { frames: 31 }).zoom).toBeCloseTo(1.1);
    expect(moveView(mv, 50, { frames: 31 }).zoom).toBeCloseTo(1.2); // a tail handle holds the end view
    const e = moveExprs(mv, { frames: 31, iw: 1600, ih: 1200, W: 1080, H: 1920 });
    for (const k of [0, 7, 15, 30]) {
      const z = moveView(mv, k, { frames: 31 }).zoom;
      expect(evalExpr(e.h, { n: k })).toBe(Math.max(1920, Math.ceil((1200 * 1.6 * z) / 2) * 2));
    }
    expect(viewShare(1600, 1200, 1080, 1920, 1).h).toBeCloseTo(1);
  });
});

describe('planConform refusals and the plan', () => {
  it('plans the ten clip demo edit: starts, lengths, transitions in, tails out', () => {
    const src = TEN.clips.map((c) => (/\.png$/.test(c.source) ? still() : video({ fps: /market/.test(c.source) ? 25 : /temple/.test(c.source) ? 24 : 30 })));
    const p = planConform(TEN, src);
    expect(p.ok, JSON.stringify(p.errors)).toBe(true);
    expect(p.length).toBe(321);
    expect(p.clips.map((c) => [c.T, c.L, c.n, c.tail])).toEqual([[0, 30, 0, 6], [30, 34, 6, 7], [64, 30, 7, 0], [94, 30, 4, 0], [124, 30, 0, 6], [154, 30, 6, 7], [184, 30, 7, 0], [214, 37, 0, 8], [251, 30, 8, 0], [281, 40, 0, 0]]);
    expect(p.clips[4].speed).toBe(1.2);
    expect(p.clips[1].last).toBe(6 + 34 + 7 - 1);
  });

  it('refuses a playback rate under 1 unless the style pack allows it', () => {
    const e = edit([{ source: 'a.mp4', in: 0, out: 30, cut: 'cut', rate: 0.5 }, { source: 'b.mp4', in: 0, out: 30, cut: 'cut' }]);
    const r = planConform(e, [video(), video({ fps: 60, frames: 120, plate_out: 120 })]);
    expect(paths(r)).toEqual(['clips[0].rate', 'clips[1].rate']);
    expect(r.errors[0].message).toMatch(/plays at 0.5x .*under 1 is refused/);
    expect(r.errors[1].message).toMatch(/a 60 fps plate on a 30 fps cut/);
    const ok = planConform(e, [video(), video({ fps: 60, frames: 120, plate_out: 120 })], { slowOk: true });
    expect(ok.ok).toBe(true);
    expect(ok.clips[0].L).toBe(60);
    // rate 2 on the 60 fps plate plays in real time
    e.clips[1].rate = 2;
    expect(planConform(e, [video({ fps: 15 }), video({ fps: 60, frames: 120, plate_out: 120 })]).errors.map((x) => x.path)).toEqual([]);
  });

  it('refuses short handles, a transition longer than its clip, a plate range overrun, a still with no move or a view off the image', () => {
    const e = edit([
      { source: 'a.mp4', in: 50, out: 85, cut: 'cut' },
      { source: 'b.mp4', in: 0, out: 5, cut: 'dissolve', cut_frames: 8 },
      { source: 'c.mp4', in: 2, out: 95, cut: 'cut' },
      { source: 's.png', in: 0, out: 30, cut: 'cut' },
      { source: 't.png', in: 0, out: 30, cut: 'cut', move: { from: { x: 0.1, y: 0.5, zoom: 1 }, to: { x: 0.5, y: 0.7, zoom: 1 } } },
      { source: 'gone', in: 0, out: 10, cut: 'cut' },
    ]);
    const r = planConform(e, [video(), video(), video({ plate_in: 4 }), still(), still(), undefined]);
    expect(paths(r)).toEqual(['clips[1].cut_frames', 'clips[1].cut_frames', 'clips[2].in', 'clips[2].out', 'clips[3].move', 'clips[4].move.from.x', 'clips[4].move.to.y', 'clips[5].source']);
    expect(r.errors[0].message).toMatch(/needs 8 frames of a.mp4 after its out \(85\); its plate holds 5/);
    expect(r.errors[1].message).toMatch(/dissolve \(8 frames\) is longer than the clip \(5 frames\)/);
    expect(r.errors[4].message).toMatch(/a still needs its designed move/);
  });

  it('an opening transition comes in from a colour and needs no outgoing clip', () => {
    const e = edit([{ source: 'a.mp4', in: 0, out: 30, cut: 'dip_black', cut_frames: 10 }]);
    const p = planConform(e, [video()]);
    expect([p.ok, p.clips[0].n, p.cuts[0].at]).toEqual([true, 10, 0]);
    const g = joinGraph(p, { mezz: ['m0.mkv'] });
    expect(g.filter).toMatch(/color=c=black:s=1080x1920:r=30,trim=end_frame=10/);
  });
});

describe('the ffmpeg arguments', () => {
  const src = TEN.clips.map((c) => (/\.png$/.test(c.source) ? still({ file: c.source }) : video({ file: c.source })));
  const plan = planConform(TEN, src);

  it('a mezzanine is the clip range plus its tail, retimed and fitted, lossless', () => {
    const a = mezzArgs(plan.clips[1], plan).join(' ');
    expect(a).toMatch(/trim=start_frame=6:end_frame=47,/);
    expect(a).toMatch(/-qp 0 .*-frames:v 41/);
    const s = mezzArgs(plan.clips[0], plan).join(' ');
    expect(s).toMatch(/-loop 1 -i .*card_green\.png/);
    expect(s).toMatch(/scale=w='.*':h='.*':eval=frame/);
    const fast = planConform(edit([{ source: 'a.mp4', in: 0, out: 60, cut: 'cut', rate: 2 }]), [video()]);
    expect(mezzArgs(fast.clips[0], fast).join(' ')).toContain(`select='${selectExpr(2)}'`);
  });

  it('the join has one segment per transition and per body, the overlay track and the stamp on top, two outputs', () => {
    const stamp = { file: 's.png', ...draftStamp(1080) };
    const g = joinGraph(plan, { mezz: plan.clips.map((c, i) => `m${i}.mkv`), overlays: [{ file: 'o.png', kind: 'image', at: 10, out: 40 }], stamp });
    const segs = plan.clips.filter((c) => c.n).length + plan.clips.filter((c) => c.L > c.n).length;
    expect(g.filter).toContain(`concat=n=${segs}:v=1:a=0`);
    expect(g.filter).toMatch(/setpts=N\+10,format=yuva420p\[o0\]/);
    expect(g.filter).toMatch(/\[vs\]split=2\[vm\]\[vq\];\[vq\]scale=540:960/);
    expect(g.inputs.filter((x) => x === '-i')).toHaveLength(12);
    // each split hands out exactly the branches that are used
    for (const [i, c] of plan.clips.entries()) {
      const k = (c.L > c.n ? 1 : 0) + (c.n ? 1 : 0) + (c.tail ? 1 : 0);
      expect(g.filter).toContain(`split=${k}${Array.from({ length: k }, (_, j) => `[m${i}_${j}]`).join('')}`);
      for (let j = 0; j < k; j++) expect(g.filter.split(`[m${i}_${j}]`).length - 1, `m${i}_${j}`).toBe(2);
    }
    expect(num(0.1 + 0.2)).toBe('0.3');
  });
});

describe('the measures', () => {
  it('the cut frame is the first frame off the outgoing picture', () => {
    const means = [[10, 10, 10], [10, 10, 10], [11, 10, 10], [40, 10, 10], [80, 10, 10]];
    expect(cutFrame(means, () => [10, 10, 10], 0, 4, 6)).toBe(3);
    expect(cutFrame(means, () => [10, 10, 10], 0, 2, 6)).toBe(null);
  });

  it('a seam meets when its step is no bigger than the shot around it, and joins with no length', () => {
    // a still pushing in (steps 0.005) handed to the game on frame 6: matched, then a colour jump of 0.149
    const steps = [0, 0.005, 0.004, 0.005, 0.006, 0.004, 0.006, 0.002, 0.002, 0.001];
    expect(seamStep(steps, 6)).toEqual({ at: 6, step: 0.006, local: 0.002, limit: 0.02, meets: true });
    const jump = [...steps];
    jump[6] = 0.149;
    expect(seamStep(jump, 6)).toMatchObject({ step: 0.149, meets: false });
    // a fast move each side raises the limit: 3 x the median step
    expect(seamStep([0, 0.03, 0.03, 0.03, 0.08, 0.03, 0.03, 0.03], 4)).toMatchObject({ local: 0.03, limit: 0.09, meets: true });
    const e = edit([{ source: 'a', in: 0, out: 30, cut: 'cut' }, { source: 'b', in: 0, out: 30, cut: 'seam' }]);
    expect(validate('edit', e).ok).toBe(true);
    const plan = planConform(e, [video(), video()]);
    expect(plan.clips.map((c) => [c.T, c.n, c.cut])).toEqual([[0, 0, 'cut'], [30, 0, 'seam']]);
    expect(plan.cuts).toEqual([]);
  });

  it('the analysis mask leaves out the stamp and overlay boxes', () => {
    const m = analysisMask(36, 64, 1080, 1920, [{ x: 0, y: 0, w: 1080, h: 960 }]);
    expect(m.reduce((a, b) => a + b, 0)).toBe(36 * 31);
    const buf = Buffer.alloc(4 * 3, 0);
    buf[9] = 255;
    expect(frameStats(buf, Uint8Array.from([0, 0, 0, 1])).mean).toEqual([255, 0, 0]);
  });

  it('the strip has a frame every fps/10 per clip and a frame each side of every cut', () => {
    const plan = planConform(TEN, TEN.clips.map((c) => (/\.png$/.test(c.source) ? still() : video())));
    const rows = stripFrames(plan);
    for (const c of plan.cuts) {
      if (c.at === 0) continue;
      expect(rows[c.to].frames[0]).toBe(c.at);
      expect(rows[c.from].frames.at(-1)).toBe(c.at - 1);
    }
    expect(rows[0].frames.slice(0, 4)).toEqual([0, 3, 6, 9]);
  });
});

describe('the assemble command line', () => {
  it('takes --draft as a switch and refuses a value or a wrong flag', () => {
    expect(parseArgv(['assemble', 'p', '--draft']).flags.draft).toBe(true);
    expect(parseArgv(['assemble', 'p', '--draft=yes']).error).toBe('flag --draft takes no value');
    expect(parseArgv(['assemble', 'p', '--drft']).error).toBe('unknown flag --drft');
    expect(parseArgv(['assemble']).error).toBe('assemble takes 1 argument, got 0');
    expect(parseArgv(['doctor', '--draft']).error).toBe('unknown flag --draft for doctor');
  });
});
