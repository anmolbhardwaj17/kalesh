// P2-328: the engine loop synth (tools/audio/engine_synth.mjs): the plan of eight loops and their ids, the firing note
// at the band's rpm from the cylinder count, a seamless wrap, the level, and the WAV with its loop chunk.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANDS, LEVEL_DB, bandRpm, family, firingHz, loopPlan, makeBank, readWav, synthLoop, wavBytes } from './engine_synth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const chassis = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/chassis/ladder_suv.json'), 'utf8'));
const d22 = chassis.engines.d22_130;

/** The lag (samples) in [lo, hi] where the autocorrelation peaks. */
function bestLag(x, lo, hi) {
  let best = lo;
  let bv = -Infinity;
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0;
    for (let i = 0; i < x.length; i++) s += x[i] * x[(i + lag) % x.length];
    if (s > bv) { bv = s; best = lag; }
  }
  return best;
}

describe('engine synth', () => {
  it('plans eight loops with sfx ids from the engine family', () => {
    const plan = loopPlan('d22_130', d22);
    expect(family('d22_130')).toBe('d22');
    expect(plan.map((l) => l.id)).toEqual(['idle', 'low', 'mid', 'high'].flatMap((b) => [`sfx_engine_d22_${b}_on`, `sfx_engine_d22_${b}_off`]));
    expect(bandRpm(d22, 'idle')).toBe(800);
    const rpms = Object.keys(BANDS).map((b) => bandRpm(d22, b));
    expect(rpms).toEqual([...rpms].sort((a, b) => a - b));
    expect(rpms[3]).toBeLessThan(d22.redline_rpm);
  });

  it('fires at the cylinder count over two turns, and the loop wraps without a step', () => {
    for (const [rpm, cyl] of [[800, 4], [2500, 4], [1500, 3]]) {
      const sr = 22050;
      const r = synthLoop({ rpm, load: 'on', cylinders: cyl, fuel: 'diesel', idleRpm: 800, redlineRpm: 4500, seconds: 1.0, sampleRate: sr, seed: 7 });
      expect(r.firingHz).toBeCloseTo((rpm / 60) * (cyl / 2), 6);
      const period = sr / firingHz(rpm, cyl);
      const lag = bestLag(r.samples, Math.round(period * 0.6), Math.round(period * 1.4));
      expect(Math.abs(lag - period) / period).toBeLessThan(0.03);
      // a whole number of engine cycles fits the loop
      expect(Math.abs(r.seconds * rpm / 120 - r.cycles)).toBeLessThan(0.01);
      // the step across the wrap is no bigger than the steps inside the loop
      const steps = [];
      for (let i = 1; i < r.samples.length; i++) steps.push(Math.abs(r.samples[i] - r.samples[i - 1]));
      steps.sort((a, b) => a - b);
      const wrap = Math.abs(r.samples[0] - r.samples[r.samples.length - 1]);
      expect(wrap).toBeLessThanOrEqual(steps[Math.floor(steps.length * 0.999)]);
    }
  });

  it('normalises every loop to the same level and never clips', () => {
    const { loops, json } = makeBank(chassis, 'd22_130', { seconds: 0.6 });
    expect(loops).toHaveLength(8);
    for (const l of loops) {
      expect(Math.abs(l.rmsDb - LEVEL_DB)).toBeLessThan(0.6);
      expect(l.peakDb).toBeLessThan(-0.5);
    }
    expect(json.cylinders).toBe(4);
    expect(json.fuel).toBe('diesel');
    expect(json.loops.every((l) => l.file.startsWith('res://audio/placeholder/engine/') && !('samples' in l))).toBe(true);
  });

  it('is deterministic and off load is not the on load loop', () => {
    const o = { rpm: 1500, cylinders: 4, fuel: 'diesel', seconds: 0.5, seed: 3 };
    const a = synthLoop({ ...o, load: 'on' }).samples;
    const b = synthLoop({ ...o, load: 'on' }).samples;
    const c = synthLoop({ ...o, load: 'off' }).samples;
    expect(Buffer.from(a.buffer).equals(Buffer.from(b.buffer))).toBe(true);
    expect(Buffer.from(a.buffer).equals(Buffer.from(c.buffer))).toBe(false);
  });

  it('writes a 16 bit WAV with a forward loop over the whole file', () => {
    const s = new Float32Array([0, 0.5, -0.5, 0.25, 0]);
    const w = readWav(wavBytes(s, 22050));
    expect(w.sampleRate).toBe(22050);
    expect(w.samples.length).toBe(5);
    expect(w.samples[1]).toBeCloseTo(0.5, 3);
    expect(w.loop).toEqual([0, 4]);
    expect(readWav(wavBytes(s, 22050, false)).loop).toBe(null);
  });

  it('the committed bank matches the chassis engine', () => {
    const bank = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/audio/engine_d22_130.json'), 'utf8'));
    expect(bank.loops.map((l) => l.rpm)).toEqual(loopPlan('d22_130', d22).map((l) => l.rpm));
    for (const l of bank.loops) {
      const w = readWav(fs.readFileSync(path.join(ROOT, 'game', l.file.replace('res://', ''))));
      expect(w.loop).not.toBe(null);
      expect(w.samples.length / w.sampleRate).toBeCloseTo(l.seconds, 3);
    }
  });
});
