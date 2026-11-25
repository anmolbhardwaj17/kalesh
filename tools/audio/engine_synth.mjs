#!/usr/bin/env node
// Engine loop synth (P2-328, harness/design/VEHICLE_PLATFORM.md section 5): the placeholder loop bank of a platform
// engine, made from its cylinder count, fuel and rpm. Eight loops: idle, low, mid and high, each on load and off load.
// The real recordings are requested from the owner (assets.mjs sfx-add, ids sfx_engine_<family>_<band>_<load>); the
// game plays these until the owner's files arrive (game/vehicles/platform/engine_audio.gd).
//   node tools/audio/engine_synth.mjs [--chassis ladder_suv] [--engine d22_130] [--seconds 1.6] [--rate 22050]
// Writes game/audio/placeholder/engine/<family>_<band>_<load>.wav (16 bit mono PCM with a `smpl` forward loop over the
// whole file, so the Godot importer and AudioStreamWAV.load_from_file both loop it) and the bank
// game/data/audio/engine_<engine>.json (each loop's id, band, load, rpm, file, length, level).
// How a loop is made (all deterministic, seeded by the engine id):
//  - firing events: cylinders / 2 a turn (four stroke) at the band's rpm, each cylinder its own fixed strength (the
//    lumpy cycle rate under the firing note), a little jitter per event (more off load: the overrun burble);
//  - each event a pressure pulse (an alpha function, narrower on load: brighter), through a low pass (the silencer:
//    closed further off load) and three exhaust resonances;
//  - a diesel adds a short high noise burst at each event (the clatter, louder on load and at low rpm), a petrol a
//    faint one; a little broadband mechanical noise and, on load, intake roar;
//  - every event and filter wraps round the loop end (the filters run twice over the loop and keep the second pass),
//    so the loop is seamless; a whole number of engine cycles fits the loop.
// Every loop is normalised to the same RMS (LEVEL_DB): the game sets the level by rpm and load, not the files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Where each band sits between idle (0) and the redline (1). */
export const BANDS = Object.freeze({ idle: 0, low: 0.19, mid: 0.46, high: 0.76 });
export const LOADS = Object.freeze(['on', 'off']);
/** The RMS every loop is normalised to (dB full scale). */
export const LEVEL_DB = -18;
export const SAMPLE_RATE = 22050;
export const SECONDS = 1.6;

/** A seeded random source in [0, 1) (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** The sound family of an engine id: its first part (d22_130 -> d22). */
export const family = (engineId) => String(engineId).split('_')[0];

/** The rpm of a band for an engine ({idle_rpm, redline_rpm}). */
export function bandRpm(engine, band) {
  if (!(band in BANDS)) throw new Error(`unknown band ${band}`);
  return Math.round(engine.idle_rpm + BANDS[band] * (engine.redline_rpm - engine.idle_rpm));
}

/** The firing frequency (Hz) of a four stroke engine at an rpm. */
export const firingHz = (rpm, cylinders) => (rpm / 60) * (cylinders / 2);

/** The eight loops of an engine: id, band, load, rpm, file names (game res:// path and the repo path). */
export function loopPlan(engineId, engine) {
  const fam = family(engineId);
  const out = [];
  for (const band of Object.keys(BANDS)) {
    for (const load of LOADS) {
      const name = `${fam}_${band}_${load}`;
      out.push({ id: `sfx_engine_${name}`, band, load, rpm: bandRpm(engine, band), file: `res://audio/placeholder/engine/${name}.wav`, repoFile: `game/audio/placeholder/engine/${name}.wav` });
    }
  }
  return out;
}

// RBJ biquads (direct form 1), coefficients for one sample rate
function biquad(kind, f0, q, sr) {
  const w = (2 * Math.PI * f0) / sr;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (kind === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; }
  else if (kind === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cs) / a0, a2: (1 - al) / a0 };
}

/** A biquad run round a loop: twice over it, the second pass kept (the state carries over the wrap). */
export function circular(x, c) {
  const n = x.length;
  const y = new Float64Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const v = x[i];
      const o = c.b0 * v + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = o;
      if (pass === 1) y[i] = o;
    }
  }
  return y;
}

const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

/**
 * One loop: {rpm, load ('on'|'off'), cylinders, fuel, idleRpm, redlineRpm, seconds, sampleRate, seed}.
 * Answers {samples (Float32Array, -1..1), cycles, firingHz, seconds}.
 */
export function synthLoop(o) {
  const sr = o.sampleRate ?? SAMPLE_RATE;
  const cyl = Math.max(1, Math.round(o.cylinders));
  const on = o.load === 'on';
  const diesel = String(o.fuel) === 'diesel';
  const cycleS = 120 / o.rpm;
  const cycles = Math.max(4, Math.round((o.seconds ?? SECONDS) / cycleS));
  const n = Math.round(cycles * cycleS * sr);
  const events = cycles * cyl;
  const fi = n / events;
  const rand = rng(o.seed ?? 1);
  const span = Math.max(1, (o.redlineRpm ?? 4500) - (o.idleRpm ?? 800));
  const rf = Math.min(1, Math.max(0, (o.rpm - (o.idleRpm ?? 800)) / span));
  const pulse = new Float64Array(n);
  const burst = new Float64Array(n);
  const cylAmp = Array.from({ length: cyl }, () => 1 + 0.08 * (rand() * 2 - 1));
  const jitter = on ? 0.04 : 0.2;
  const width = fi * (on ? 0.15 : 0.24);
  const clatter = (diesel ? (on ? 0.5 : 0.18) : 0.06) * (1.25 - 0.45 * rf);
  const burstLen = Math.round(0.0035 * sr);
  for (let k = 0; k < events; k++) {
    const t0 = k * fi + fi * 0.01 * (rand() * 2 - 1);
    const a = cylAmp[k % cyl] * (1 + jitter * (rand() * 2 - 1)) * (on ? 1 : 0.55);
    const len = Math.ceil(width * 7);
    const s0 = Math.floor(t0);
    for (let j = 0; j <= len; j++) {
      const tau = s0 + j - t0;
      if (tau < 0) continue;
      const u = tau / width;
      pulse[(s0 + j) % n] += a * u * Math.exp(1 - u);
    }
    const ca = clatter * (0.7 + 0.6 * rand());
    for (let j = 0; j < burstLen * 4; j++) burst[(s0 + j) % n] += ca * (rand() * 2 - 1) * Math.exp(-j / burstLen);
  }
  // the pulse train without its mean (no DC)
  const mean = pulse.reduce((s, v) => s + v, 0) / n;
  for (let i = 0; i < n; i++) pulse[i] -= mean;
  const lp = circular(circular(pulse, biquad('lp', on ? 1500 : 800, 0.7, sr)), biquad('lp', on ? 2600 : 1400, 0.7, sr));
  const r1 = circular(pulse, biquad('bp', 95, 1.6, sr));
  const r2 = circular(pulse, biquad('bp', 230, 2.5, sr));
  const r3 = circular(pulse, biquad('bp', 540, 2.2, sr));
  const cl = circular(circular(burst, biquad('hp', 1700, 0.7, sr)), biquad('lp', 5200, 0.7, sr));
  const noise = new Float64Array(n);
  for (let i = 0; i < n; i++) noise[i] = rand() * 2 - 1;
  const mech = circular(noise, biquad('lp', 2400, 0.6, sr));
  const intake = on ? circular(circular(noise.map((v, i) => noise[(i * 7 + 3) % n]), biquad('bp', 420, 0.8, sr)), biquad('lp', 900, 0.7, sr)) : null;
  const out = new Float64Array(n);
  const lr = rms(lp) || 1;
  for (let i = 0; i < n; i++) {
    let v = lp[i] / lr + (1.1 * r1[i] + 0.8 * r2[i] + 0.45 * r3[i]) / lr + cl[i] * 3.0 + mech[i] * (0.18 + 0.12 * rf);
    if (intake) v += intake[i] * 0.9;
    out[i] = v;
  }
  // the loop at LEVEL_DB RMS, its peaks rounded off past 0.9 (never clips)
  const g = Math.pow(10, LEVEL_DB / 20) / (rms(out) || 1);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = out[i] * g;
    samples[i] = Math.abs(v) <= 0.9 ? v : Math.sign(v) * (0.9 + 0.1 * Math.tanh((Math.abs(v) - 0.9) / 0.1));
  }
  return { samples, cycles, firingHz: firingHz(o.rpm, cyl), seconds: n / sr };
}

/** 16 bit mono PCM WAV bytes; with `loop` a `smpl` chunk holding one forward loop over the whole file. */
export function wavBytes(samples, sampleRate = SAMPLE_RATE, loop = true) {
  const n = samples.length;
  const dataBytes = n * 2;
  const smplBytes = loop ? 8 + 36 + 24 : 0;
  const buf = Buffer.alloc(12 + 24 + 8 + dataBytes + smplBytes);
  let p = 0;
  const str = (s) => { buf.write(s, p, 'ascii'); p += 4; };
  const u32 = (v) => { buf.writeUInt32LE(v >>> 0, p); p += 4; };
  const u16 = (v) => { buf.writeUInt16LE(v, p); p += 2; };
  str('RIFF'); u32(buf.length - 8); str('WAVE');
  str('fmt '); u32(16); u16(1); u16(1); u32(sampleRate); u32(sampleRate * 2); u16(2); u16(16);
  str('data'); u32(dataBytes);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), p); p += 2; }
  if (loop) {
    str('smpl'); u32(36 + 24);
    u32(0); u32(0); u32(Math.round(1e9 / sampleRate)); u32(60); u32(0); u32(0); u32(0); u32(1); u32(0);
    u32(0); u32(0); u32(0); u32(n - 1); u32(0); u32(0);
  }
  return buf;
}

/** Reads a 16 bit mono WAV back: {sampleRate, samples (Float32Array), loop: [start, end] or null}. */
export function readWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let p = 12;
  let sampleRate = 0;
  let samples = null;
  let loop = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    const body = p + 8;
    if (id === 'fmt ') sampleRate = buf.readUInt32LE(body + 4);
    else if (id === 'data') {
      samples = new Float32Array(size / 2);
      for (let i = 0; i < samples.length; i++) samples[i] = buf.readInt16LE(body + i * 2) / 32767;
    } else if (id === 'smpl' && buf.readUInt32LE(body + 28) > 0) loop = [buf.readUInt32LE(body + 36 + 8), buf.readUInt32LE(body + 36 + 12)];
    p = body + size + (size % 2);
  }
  return { sampleRate, samples, loop };
}

/** The bank of one engine: every loop made and described. */
export function makeBank(chassis, engineId, o = {}) {
  const engine = chassis.engines?.[engineId];
  if (!engine) throw new Error(`chassis ${chassis.id} has no engine ${engineId}`);
  if (!(engine.cylinders > 0) || !engine.fuel) throw new Error(`engine ${engineId} needs cylinders and fuel`);
  const sr = o.sampleRate ?? SAMPLE_RATE;
  const loops = loopPlan(engineId, engine).map((l) => {
    const r = synthLoop({ rpm: l.rpm, load: l.load, cylinders: engine.cylinders, fuel: engine.fuel, idleRpm: engine.idle_rpm, redlineRpm: engine.redline_rpm, seconds: o.seconds ?? SECONDS, sampleRate: sr, seed: hash(`${engineId}:${l.band}:${l.load}`) });
    const peak = r.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return { ...l, samples: r.samples, cycles: r.cycles, firingHz: Math.round(r.firingHz * 100) / 100, seconds: Math.round(r.seconds * 10000) / 10000, rmsDb: Math.round(20 * Math.log10(rms(r.samples)) * 10) / 10, peakDb: Math.round(20 * Math.log10(peak) * 10) / 10 };
  });
  const json = {
    _doc: `Engine loop bank of ${engineId} (P2-328): written by tools/audio/engine_synth.mjs from the chassis ${chassis.id} engine (cylinders, fuel, idle and redline rpm). Each loop: its sound id (the owner's recording replaces the placeholder file when it arrives in public/assets/manifest.json), band, load, the rpm it was made at (the game pitches it by the engine rpm over this), the placeholder file, its length and level. game/vehicles/platform/engine_audio.gd plays it on the player's car.`,
    engine: engineId, chassis: chassis.id, family: family(engineId), cylinders: engine.cylinders, fuel: engine.fuel,
    idleRpm: engine.idle_rpm, redlineRpm: engine.redline_rpm, sampleRate: sr, levelDb: LEVEL_DB,
    loops: loops.map(({ samples, repoFile, ...rest }) => rest),
  };
  return { loops, json };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  return o;
}

async function main() {
  const a = args(process.argv.slice(2));
  const chassisId = a.chassis || 'ladder_suv';
  const chassis = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/chassis', `${chassisId}.json`), 'utf8'));
  const engineId = a.engine || chassis.engine;
  const { loops, json } = makeBank(chassis, engineId, { seconds: a.seconds ? Number(a.seconds) : undefined, sampleRate: a.rate ? Number(a.rate) : undefined });
  for (const l of loops) {
    const file = path.join(ROOT, l.repoFile);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, wavBytes(l.samples, json.sampleRate));
    console.log(`${l.repoFile}  ${l.rpm} rpm ${l.load} load  ${l.seconds} s  ${l.cycles} cycles  rms ${l.rmsDb} dB  peak ${l.peakDb} dB`);
  }
  const out = path.join(ROOT, 'game/data/audio', `engine_${engineId}.json`);
  fs.writeFileSync(out, JSON.stringify(json, null, 2) + '\n');
  console.log(`wrote ${path.relative(ROOT, out)} (${loops.length} loops)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
