// The beat map: tempo and downbeats on generated click tracks, the drop on a generated build and drop, the grid fit
// and drift, the share of cuts on a beat, the listen sheet and the listen command on the demo project's click track.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterAll } from 'vitest';
import { beatMap, fitGrid, fitProgressive, gridDrift, beatShare, editBeatShare, editCutTimes, SR } from '../src/beat.mjs';
import { listenSheet, SHEET_W } from '../src/listen.mjs';
import { pngSize } from '../src/raster.mjs';
import { scanLibrary } from '../src/music.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
const FRAME = 1 / 30;

const scratch = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-beat-')); scratch.push(d); return d; };
afterAll(() => { for (const d of scratch) fs.rmSync(d, { recursive: true, force: true }); });

/** A click track: a 1.5 kHz click per beat from `offset`, louder on every fourth beat starting at beat `accent`. */
function clicks({ bpm, secs = 30, offset = 0.37, accent = 1, amp = 1, from = 0, to = secs, out = new Float32Array(SR * secs) }) {
  const P = 60 / bpm;
  for (let k = 0; offset + k * P < secs; k++) {
    const t = offset + k * P;
    if (t < from || t >= to) continue;
    const s = Math.round(t * SR), a = (k % 4 === accent ? 0.8 : 0.36) * amp;
    for (let i = 0; i < SR * 0.2 && s + i < out.length; i++) out[s + i] += a * Math.sin((2 * Math.PI * 1500 * i) / SR) * Math.exp((-60 * i) / SR);
  }
  return out;
}

describe('tempo and downbeats on click tracks', () => {
  for (const bpm of [90, 96, 128]) {
    it(`${bpm} BPM: tempo within 1 BPM, every downbeat within 1 frame at 30 fps`, () => {
      const P = 60 / bpm, offset = 0.37;
      const m = beatMap(clicks({ bpm, offset }), SR);
      const truth = [];
      for (let k = 1; offset + k * P < 30; k += 4) truth.push(offset + k * P);
      const worst = Math.max(...truth.map((t) => Math.min(...m.downbeats.map((d) => Math.abs(d - t)))));
      const beatErr = Math.max(...m.beats.map((b) => { const k = Math.round((b - offset) / P); return Math.abs(b - (offset + k * P)); }));
      console.log(`click ${bpm}: ${m.tempo.bpm} BPM (off ${Math.abs(m.tempo.bpm - bpm).toFixed(4)}), ${m.downbeats.length}/${truth.length} downbeats, worst downbeat ${(worst * 1000).toFixed(2)} ms, worst beat ${(beatErr * 1000).toFixed(2)} ms, residual ${m.tempo.fit.residual_ms} ms`);
      expect(Math.abs(m.tempo.bpm - bpm)).toBeLessThan(1);
      expect(m.downbeats.length).toBe(truth.length);
      expect(worst).toBeLessThan(FRAME);
      expect(beatErr).toBeLessThan(FRAME);
      // the half and double check is reported, and the chosen level is the true one with no hint
      expect(m.tempo.check.chosen.by).toBe('salience times the prior');
      expect(m.tempo.check.half.bpm).toBeCloseTo(bpm / 2, 0);
      expect(m.tempo.check.double.bpm).toBeCloseTo(bpm * 2, 0);
    });
  }

  it('a bpm hint picks the metrical level, and the fit still comes from the onsets', () => {
    const m = beatMap(clicks({ bpm: 128 }), SR, { bpm_hint: 63 });
    expect(Math.abs(m.tempo.bpm - 64)).toBeLessThan(0.05);
    expect(m.tempo.check.chosen.by).toMatch(/63 BPM hint/);
  });
});

describe('sections and the drop', () => {
  it('finds the drop of a quiet build into a loud section within 0.5 s, and names the build before it', () => {
    const bpm = 120, secs = 64, dropAt = 0.37 + 64 * 0.5; // beat 64 at 120 BPM
    const x = clicks({ bpm, secs, amp: 0.12, to: dropAt });
    clicks({ bpm, secs, amp: 1, from: dropAt, out: x });
    // a bass line under the loud part
    for (let i = Math.round(dropAt * SR); i < x.length; i++) x[i] += 0.3 * Math.sin((2 * Math.PI * 55 * i) / SR);
    const m = beatMap(x, SR);
    console.log(`drop: ${m.drop && m.drop.t} s (truth ${dropAt}), sections ${m.sections.map((s) => `${s.name} ${s.start_s}`).join(' | ')}`);
    expect(m.drop).not.toBeNull();
    expect(Math.abs(m.drop.t - dropAt)).toBeLessThan(0.5);
    const names = m.sections.map((s) => s.name);
    expect(names).toContain('drop');
    expect(names[names.indexOf('drop') - 1]).toBe('build');
  });

  it('a track with even energy has no drop', () => {
    expect(beatMap(clicks({ bpm: 100 }), SR).drop).toBeNull();
  });
});

describe('grid fit and drift', () => {
  it('fits the period and first beat by least squares through jitter and stray onsets, grown from a seed window', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const P = 0.6, onsets = [];
    for (let k = 0; k < 300; k++) onsets.push({ t: 1.2 + k * P + (rnd() - 0.5) * 0.01, s: 1 });
    for (let k = 0; k < 100; k++) onsets.push({ t: rnd() * 180, s: 0.3 });
    onsets.sort((a, b) => a.t - b.t);
    // a 0.3 percent period error walks 1.8 beats off over the track: one global fit cannot hold it, the grown one does
    expect(Math.abs(fitGrid(onsets, 0.602, 1.19).period - P)).toBeGreaterThan(1e-3);
    const g = fitProgressive(onsets, 0.602, 1.19, 0, 10);
    expect(Math.abs(g.period - P)).toBeLessThan(1e-4);
    expect(Math.abs(g.first - 1.2)).toBeLessThan(0.005);
  });

  it('reads 0 drift on a steady grid and catches a slip of 2 frames', () => {
    const P = 0.5, steady = [], slipping = [];
    for (let k = 0; k < 240; k++) {
      steady.push({ t: k * P, s: 1 });
      slipping.push({ t: k * P + (k * P > 60 ? 0.0667 : 0), s: 1 });
    }
    const grid = { period: P, first: 0 };
    expect(gridDrift(steady, grid, { duration: 120 }).max_ms).toBe(0);
    expect(gridDrift(slipping, grid, { duration: 120 }).max_ms).toBeGreaterThan(60);
  });
});

describe('cuts on the beat', () => {
  it('an edit with 5 of 6 cuts on beats reports 83 percent', () => {
    // 120 BPM at 30 fps: a beat every 15 frames. Six cuts at 30, 60, 90, 120, 150 (beats) and 157 (7 frames off).
    const lengths = [30, 30, 30, 30, 30, 7, 23];
    const clips = lengths.map((n, i) => ({ source: `s${i}`, in: 0, out: n, cut: 'cut' }));
    const edit = { piece: 't', stage: 'cut', fps: 30, shape: '1080x1920', clips };
    const map = { beats: Array.from({ length: 20 }, (_, k) => k * 0.5) };
    expect(editCutTimes(edit).map((t) => Math.round(t * 30))).toEqual([30, 60, 90, 120, 150, 157]);
    const r = editBeatShare(edit, map);
    console.log(`beat share: ${r.on} of ${r.total}, ${r.percent} percent, misses ${JSON.stringify(r.misses)}`);
    expect(r).toMatchObject({ total: 6, on: 5, percent: 83 });
    expect(r.misses).toEqual([{ t: 5.233, off_frames: 7 }]);
    // the off-beat join made a seam (a planned handover, not a cut): 5 of 5 on the beat
    clips[6].cut = 'seam';
    expect(editBeatShare(edit, map)).toMatchObject({ total: 5, on: 5, percent: 100 });
  });

  it('a cut one frame from a beat counts, two frames does not; the track start offset moves the cuts', () => {
    expect(beatShare([1 + FRAME], [0, 1, 2]).on).toBe(1);
    expect(beatShare([1 + 2 * FRAME], [0, 1, 2]).on).toBe(0);
    const edit = { fps: 30, clips: [{ in: 0, out: 15, cut: 'cut' }, { in: 0, out: 15, cut: 'cut' }] };
    expect(editBeatShare(edit, { beats: [0.75] }, { start_s: 0.25 }).percent).toBe(100);
  });
});

describe('the listen sheet and the listen command', () => {
  it('draws one sheet under 1600 px with the drop as a red line', () => {
    const x = clicks({ bpm: 120, secs: 20 });
    const map = beatMap(x, SR);
    map.drop = { t: 10, bar: 5 };
    const r = listenSheet(x, SR, map, { title: 'CLICK', cuts: [5, 5.2] });
    expect(r.w).toBe(SHEET_W);
    expect(r.w).toBeLessThan(1600);
    expect(r.h).toBeLessThan(1600);
    const dx = Math.round(64 + (10 / 20) * (SHEET_W - 80));
    expect(r.at(dx, 300)).toEqual([235, 60, 60]);
  });

  it('listen on the demo click track writes the beat map and the sheet, and reads the demo edit at 96 BPM', () => {
    makeDemo();
    const out = tmp();
    const track = path.join(DEMO, 'audio', 'click_96bpm.wav');
    const r = run('listen', track, '--out', out, '--edit', path.join(DEMO, 'pieces', 'demo01', 'edit.json'));
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/tempo {5}96\.0\d\d BPM/);
    expect(r.stdout).toMatch(/cuts {6}\d+ of 1 within 1 frame/);
    const map = JSON.parse(fs.readFileSync(path.join(out, 'click_96bpm.beats.json'), 'utf8'));
    expect(Math.abs(map.tempo.bpm - 96)).toBeLessThan(0.05);
    expect(map.downbeats[0]).toBeLessThan(FRAME);
    const size = pngSize(fs.readFileSync(path.join(out, 'click_96bpm.listen.png')));
    expect(size.w).toBeLessThan(1600);
  });

  it('a wrong flag or a bad value prints the usage and exits 2; a missed hand mark exits 1', () => {
    for (const args of [['listen', 'x.wav', '--wrong', '1'], ['listen'], ['listen', 'x.wav', '--fps', 'fast'], ['listen', 'x.wav', '--start', '2']]) {
      const r = run(...args);
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/cutroom listen <track>/);
    }
    makeDemo();
    const r = run('listen', path.join(DEMO, 'audio', 'click_96bpm.wav'), '--out', tmp(), '--expect-drop', '5');
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/FAIL {6}drop none against the hand mark 5 s/);
  });

  it('the music folder scan skips a beat map beside its track', () => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'calm'));
    fs.writeFileSync(path.join(dir, 'calm', 'a.wav'), '');
    fs.writeFileSync(path.join(dir, 'calm', 'a.beats.json'), '{}');
    expect(scanLibrary(dir).errors).toEqual([]);
  });
});
