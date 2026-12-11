// The beat map of a track: onsets, a tempo grid fitted to them by least squares, the half and double tempo check,
// downbeats, sections by energy (intro, build, drop, main, break, outro) and the drop. Pure: it reads mono samples,
// so the tests feed it generated clicks and the command feeds it what ffmpeg decodes (media.mjs readAudio).
//   beatMap(samples, sr, opts)       the whole map: { duration_s, tempo, beats, downbeats, sections, drop, drops, ... }
//   onsetEnvelope(samples, sr)       band-wise spectral flux per hop, the low band and the loudness per hop
//   pickOnsets(env, samples, sr)     onset times, each refined to the millisecond on the signal's attack
//   fitGrid(onsets, period, phase)   least-squares grid: t = first + k * period over the onsets near a grid line
//   gridDrift(onsets, grid, opts)    how far the grid walks off the onsets inside any window (20 s by default)
//   beatShare(cutTimes, beats, opts) the share of cuts within one frame of a beat
//   editBeatShare(edit, map, opts)   the same for an edit list (its cuts derived from its clips)
import { deriveCuts } from './schemas.mjs';

export const SR = 22050;
export const HOP = 128;
const NW = 512;
const BPM_MIN = 50;
const BPM_MAX = 220;
/** The tempo prior: a log-normal bump at 110 BPM, 0.8 octave wide. It only breaks octave ties. */
const PRIOR_BPM = 110;
const PRIOR_OCT = 0.8;
const BAR = 4;

const r3 = (v) => Math.round(v * 1000) / 1000;
const r2 = (v) => Math.round(v * 100) / 100;
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
export const prior = (bpm) => Math.exp(-(Math.log2(bpm / PRIOR_BPM) ** 2) / (2 * PRIOR_OCT ** 2));

/** An in-place radix-2 FFT of size n (a power of two): fft(re, im). */
export function makeFft(n) {
  const bits = Math.log2(n);
  if (!Number.isInteger(bits)) throw new Error(`beat: fft size ${n} is not a power of two`);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let k = 0; k < half; k++) {
          const a = s + k, b = a + half, c = cos[k * step], d = sin[k * step];
          const tr = re[b] * c - im[b] * d, ti = re[b] * d + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  };
}

export const hann = (n) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));

/** Log-spaced bands over the FFT bins (the lowest bands are single bins), so a kick counts as much as a hat. */
function bands(n, sr, count = 20) {
  const nyq = n / 2, f0 = 40, f1 = Math.min(11000, sr / 2);
  const edges = [];
  for (let b = 0; b <= count; b++) edges.push(Math.max(1, Math.min(nyq, Math.round((f0 * (f1 / f0) ** (b / count) * n) / sr))));
  const out = [];
  for (let b = 0; b < count; b++) if (edges[b + 1] > edges[b]) out.push([edges[b], edges[b + 1]]);
  return out;
}

/**
 * Per hop (HOP samples): flux (band-wise positive spectral change, log compressed), low (dB of the band under 150 Hz),
 * rms (dB of the whole signal) and spec (the log band energies, for chord change at the bar). fps = sr / HOP.
 */
export function onsetEnvelope(samples, sr = SR) {
  const n = Math.max(0, Math.floor((samples.length - NW) / HOP) + 1);
  const fft = makeFft(NW), win = hann(NW), bs = bands(NW, sr);
  const re = new Float64Array(NW), im = new Float64Array(NW);
  const flux = new Float64Array(n), rms = new Float64Array(n), low = new Float64Array(n);
  const spec = [];
  let prev = null;
  // two one-pole low passes at 150 Hz for the kick and bass band
  const a = Math.exp((-2 * Math.PI * 150) / sr);
  const lp = new Float64Array(samples.length);
  let y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) { y1 = (1 - a) * samples[i] + a * y1; y2 = (1 - a) * y1 + a * y2; lp[i] = y2; }
  for (let f = 0; f < n; f++) {
    const o = f * HOP;
    let e = 0, el = 0;
    for (let i = 0; i < NW; i++) { const v = samples[o + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; el += lp[o + i] * lp[o + i]; }
    rms[f] = 10 * Math.log10(1e-10 + e / NW);
    low[f] = 10 * Math.log10(1e-10 + el / NW);
    fft(re, im);
    const cur = new Float64Array(bs.length);
    for (let b = 0; b < bs.length; b++) {
      let s = 0;
      for (let k = bs[b][0]; k < bs[b][1]; k++) s += re[k] * re[k] + im[k] * im[k];
      cur[b] = Math.log1p((1000 * s) / (bs[b][1] - bs[b][0]) / NW);
    }
    if (prev) { let s = 0; for (let b = 0; b < cur.length; b++) s += Math.max(0, cur[b] - prev[b]); flux[f] = s; }
    if (f % 4 === 0) spec.push(cur);
    prev = cur;
  }
  return { flux, rms, low, spec, fps: sr / HOP, n };
}

/** Time in seconds of the middle of hop frame f. */
const frameTime = (f, sr) => (f * HOP + NW / 2) / sr;

/** Onsets: peaks of the flux over its local mean, each moved to the steepest rise of the signal's 1 ms envelope. */
export function pickOnsets(env, samples, sr = SR) {
  const { flux, n } = env;
  const g = mean(flux);
  const sd = Math.sqrt(mean(Array.from(flux, (v) => (v - g) ** 2)));
  const W = Math.round(0.15 * env.fps), P = 4;
  // a block envelope of the pre-emphasised signal in dB; a block is ms samples (about 1 ms), so times convert by ms / sr
  const ms = Math.round(sr / 1000), nm = Math.floor(samples.length / ms);
  const db = new Float64Array(nm);
  for (let i = 0; i < nm; i++) {
    let s = 0;
    for (let j = i * ms; j < (i + 1) * ms; j++) { const y = samples[j] - 0.95 * (j ? samples[j - 1] : 0); s += y * y; }
    db[i] = 10 * Math.log10(1e-12 + s / ms);
  }
  const out = [];
  let sum = 0, lo = 0, hi = 0;
  for (let f = 0; f < n; f++) {
    while (hi < Math.min(n, f + W + 1)) sum += flux[hi++];
    while (lo < f - W) sum -= flux[lo++];
    const v = flux[f];
    if (v < sum / (hi - lo) + 0.5 * sd || v <= 0) continue;
    let peak = true;
    for (let k = Math.max(0, f - P); k <= Math.min(n - 1, f + P) && peak; k++) if (flux[k] > v || (flux[k] === v && k < f)) peak = false;
    if (!peak) continue;
    const a = Math.max(10, Math.floor(((f - 1) * HOP) / ms)), b = Math.min(nm - 1, Math.ceil((f * HOP + NW) / ms));
    let best = -Infinity, at = Math.round((frameTime(f, sr) * sr) / ms);
    for (let i = a; i <= b; i++) {
      let m = Infinity;
      for (let j = i - 8; j < i; j++) if (db[j] < m) m = db[j];
      const rise = db[i] - m;
      if (rise > best) { best = rise; at = i; }
    }
    const t = ((at + 0.5) * ms) / sr;
    if (out.length && t - out[out.length - 1].t < 0.03) { if (v > out[out.length - 1].s) out[out.length - 1] = { t, s: v, f }; continue; }
    out.push({ t, s: v, f });
  }
  return out;
}

/** The best phase of a period on the flux: the mean flux at grid frames (each the max of 3 frames) over the mean flux. */
export function comb(flux, period) {
  const n = flux.length, g = mean(flux) || 1;
  let best = { score: -1, phase: 0 };
  for (let ph = 0; ph < period; ph += 1) {
    let s = 0, c = 0;
    for (let t = ph; t < n; t += period) {
      const i = Math.round(t);
      let m = flux[i] ?? 0;
      if (i > 0 && flux[i - 1] > m) m = flux[i - 1];
      if (i + 1 < n && flux[i + 1] > m) m = flux[i + 1];
      s += m; c++;
    }
    if (c && s / c / g > best.score) best = { score: s / c / g, phase: ph };
  }
  return best;
}

/** A gaussian blur of a series with sigma in samples. */
function blur(x, sigma) {
  const r = Math.ceil(3 * sigma), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const ks = k.reduce((a, b) => a + b, 0), out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) { let s = 0; for (let j = -r; j <= r; j++) s += (x[i + j] ?? 0) * k[j + r]; out[i] = s / ks; }
  return out;
}

/** Autocorrelation of the flux (mean removed) for lags 1..maxLag frames. */
function acfOf(flux, maxLag) {
  const g = mean(flux), x = Array.from(flux, (v) => v - g), n = x.length;
  const acf = new Float64Array(maxLag + 2);
  for (let L = 1; L <= maxLag + 1 && L < n; L++) { let s = 0; for (let i = 0; i + L < n; i++) s += x[i] * x[i + L]; acf[L] = s / Math.max(1, n - L); }
  return acf;
}

/** A local maximum of the acf refined by a parabola through it and its neighbours: a lag in fractional frames. */
const parabolic = (acf, L) => {
  const a = acf[L - 1], b = acf[L], c = acf[L + 1], d = a - 2 * b + c;
  return d < 0 ? L + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : L;
};

/** Acf peaks between lo and hi frames, strongest first: [{ lag (fractional), v }]. */
function acfPeaks(acf, lo, hi, top = 6) {
  const peaks = [];
  for (let L = Math.max(2, Math.floor(lo)); L <= Math.min(acf.length - 2, Math.ceil(hi)); L++) {
    if (acf[L] > acf[L - 1] && acf[L] >= acf[L + 1] && acf[L] > 0) peaks.push({ lag: parabolic(acf, L), v: acf[L] });
  }
  return peaks.sort((x, y) => y.v - x.v).slice(0, top);
}

/**
 * Comb salience of a period in windows of win frames: each window takes its own best phase, so a period a little
 * off (or a track that breathes) still scores. { score: the mean window score, phase, at: the best window's start }.
 */
export function combLocal(flux, period, win) {
  if (flux.length <= win * 1.5) return { ...comb(flux, period), at: 0 };
  let sum = 0, n = 0, best = { score: -1 };
  for (let a = 0; a + win <= flux.length; a += Math.floor(win / 2)) {
    const c = comb(flux.subarray(a, a + win), period);
    sum += c.score; n++;
    if (c.score > best.score) best = { score: c.score, phase: a + c.phase, at: a };
  }
  return { score: sum / n, phase: best.phase, at: best.at };
}

/**
 * Least-squares grid: each onset near a grid line (within tol of the period) pins t = first + k * period, weighted
 * by its strength. Rounds narrow the window, and the last round drops points over 2.5 robust deviations.
 * Returns { period, first, inliers, residual_ms }.
 */
export function fitGrid(onsets, period, phase) {
  let P = period, a = phase, used = [];
  for (const tol of [0.15, 0.1, 0.08, 0]) {
    used = [];
    for (const o of onsets) {
      const k = Math.round((o.t - a) / P), d = o.t - (a + k * P);
      if (Math.abs(d) < (tol || 0.08) * P) used.push({ k, t: o.t, w: o.s, d });
    }
    if (!tol && used.length > 8) {
      const ds = used.map((u) => u.d).sort((x, y) => x - y), med = ds[ds.length >> 1];
      const mad = Math.max(0.002, used.map((u) => Math.abs(u.d - med)).sort((x, y) => x - y)[used.length >> 1] * 1.4826);
      used = used.filter((u) => Math.abs(u.d - med) <= 2.5 * mad);
    }
    if (used.length < 3) break;
    let sw = 0, sk = 0, st = 0, skk = 0, skt = 0;
    for (const u of used) { sw += u.w; sk += u.w * u.k; st += u.w * u.t; skk += u.w * u.k * u.k; skt += u.w * u.k * u.t; }
    const den = sw * skk - sk * sk;
    if (Math.abs(den) < 1e-12) break;
    P = (sw * skt - sk * st) / den;
    a = (st - P * sk) / sw;
  }
  const res = used.map((u) => u.t - (a + u.k * P));
  return { period: P, first: a, inliers: used.length, residual_ms: r2(Math.sqrt(mean(res.map((r) => r * r))) * 1000) };
}

/**
 * The grid grown out from a seed window: fit on the onsets of [t0, t1], then double the span and refit, until it
 * covers the track. A small period error never compounds over many beats before the fit has corrected it.
 */
export function fitProgressive(onsets, period, phase, t0, t1) {
  let g = { period, first: phase }, lo = t0, hi = t1;
  const end = onsets.length ? onsets[onsets.length - 1].t + 1 : t1;
  for (;;) {
    const part = onsets.filter((o) => o.t >= lo && o.t <= hi);
    if (part.length >= 4) g = fitGrid(part, g.period, g.first);
    if (lo <= 0 && hi >= end) break;
    const w = hi - lo;
    lo = Math.max(0, lo - w / 2); hi = Math.min(end, hi + w / 2);
  }
  return fitGrid(onsets, g.period, g.first);
}

/** The grid beat times from first to the end, shifted so the first beat is at or after 0. */
export function gridBeats(first, period, duration) {
  let t0 = first - Math.floor(first / period) * period;
  if (t0 < 0) t0 += period;
  const beats = [];
  for (let t = t0; t < duration - 1e-9; t += period) beats.push(t);
  return beats;
}

/**
 * Drift of the grid against the onsets: the grid's offset in a window is where the distances from the stronger half
 * of the onsets to their nearest beat (within 0.15 of a beat, short of the sixteenths) cluster, following one cluster
 * from window to window (clusterOffset); drift is how far that offset moves between two windows whose starts are
 * window_s apart (stepped by step_s). A steady grid on a steady track stays near 0 whatever the onsets' spread.
 * { window_s, windows, max_ms, mean_ms, worst_at_s, offsets: [{ at, ms }] }.
 */
export function gridDrift(onsets, grid, { window_s = 20, step_s = 5, duration } = {}) {
  const P = grid.period, end = duration ?? (onsets.length ? onsets[onsets.length - 1].t : 0);
  const floor = onsets.map((o) => o.s).sort((a, b) => a - b)[Math.floor(onsets.length / 2)] ?? 0;
  const tol = 0.15 * P;
  const offsets = [];
  const all = [];
  for (const o of onsets) {
    if (o.s < floor) continue;
    const k = Math.round((o.t - grid.first) / P), d = o.t - (grid.first + k * P);
    if (Math.abs(d) < tol) all.push(d);
  }
  let prev = all.length ? clusterOffset(all) : null;
  for (let w0 = 0; w0 + window_s <= end + 1e-9; w0 += step_s) {
    const ds = [];
    for (const o of onsets) {
      if (o.t < w0 || o.t >= w0 + window_s || o.s < floor) continue;
      const k = Math.round((o.t - grid.first) / P), d = o.t - (grid.first + k * P);
      if (Math.abs(d) < tol) ds.push(d);
    }
    if (ds.length < 8) continue;
    prev = clusterOffset(ds, prev);
    offsets.push({ at: w0, ms: r2(prev * 1000) });
  }
  const rows = [];
  for (const o of offsets) {
    const later = offsets.find((x) => Math.abs(x.at - (o.at + window_s)) < 1e-6);
    if (later) rows.push({ at: o.at, drift_ms: Math.abs(later.ms - o.ms) });
  }
  if (!rows.length) return { window_s, windows: 0, max_ms: null, mean_ms: null, worst_at_s: null, offsets };
  const worst = rows.reduce((m, r) => (r.drift_ms > m.drift_ms ? r : m));
  return { window_s, windows: rows.length, max_ms: r2(worst.drift_ms), mean_ms: r2(mean(rows.map((r) => r.drift_ms))), worst_at_s: worst.at, offsets };
}

/** Kernel density (8 ms) of a list of offsets at x. */
const density = (ds, x) => ds.reduce((s, d) => s + Math.exp(-((x - d) ** 2) / (2 * 0.008 ** 2)), 0);

/**
 * The offset of a cluster in a list of offsets (seconds): among the density peaks of at least 30 percent of the
 * densest, the one nearest `near` (or the densest when near is null); then the mean within 15 ms of it. Following
 * the nearest cluster keeps one kind of attack (say the kick) from window to window, where the densest can hop.
 */
export function clusterOffset(ds, near = null) {
  const dens = ds.map((d) => density(ds, d));
  const top = Math.max(...dens);
  const peaks = ds.filter((d, i) => dens[i] >= 0.3 * top && ds.every((e, j) => Math.abs(e - d) > 0.01 || dens[j] <= dens[i]));
  const pick = near === null ? ds[dens.indexOf(top)] : peaks.reduce((m, p) => (Math.abs(p - near) < Math.abs(m - near) ? p : m), peaks[0]);
  return mean(ds.filter((d) => Math.abs(d - pick) <= 0.015));
}

/** The value of a per hop series at time t: the max over +-2 frames. */
const at = (series, t, sr) => {
  const f = Math.round((t * sr - NW / 2) / HOP);
  let m = -Infinity;
  for (let i = Math.max(0, f - 2); i <= Math.min(series.length - 1, f + 2); i++) if (series[i] > m) m = series[i];
  return m === -Infinity ? 0 : m;
};

/** The mean of a per hop series between t0 and t1. */
const span = (series, t0, t1, sr) => {
  const a = Math.max(0, Math.round((t0 * sr - NW / 2) / HOP)), b = Math.min(series.length, Math.round((t1 * sr - NW / 2) / HOP));
  let s = 0;
  for (let i = a; i < b; i++) s += series[i];
  return b > a ? s / (b - a) : series[Math.min(series.length - 1, a)] ?? 0;
};

const zs = (a) => { const m = mean(a), sd = Math.sqrt(mean(a.map((v) => (v - m) ** 2))) || 1; return a.map((v) => (v - m) / sd); };

/** Scales a list to 0..1 between its 5th and 95th percentiles (clamped). */
function pctScale(a) {
  const s = [...a].sort((x, y) => x - y), lo = s[Math.floor(0.05 * (s.length - 1))], hi = s[Math.floor(0.95 * (s.length - 1))];
  return a.map((v) => (hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0.5));
}

/**
 * Tempo: acf peaks between BPM_MIN and BPM_MAX, each with its half and double, scored by windowed comb salience times
 * the prior (or the one nearest a bpm hint); the winner is fitted to the onsets from its strongest window outwards.
 */
function tempo(env, onsets, sr, hint) {
  const { flux, fps } = env;
  const win = Math.round(10 * fps);
  const acf = acfOf(flux, Math.ceil((60 * fps) / 25));
  // candidates are scored on a flux blurred by 2 frames, so a period a hair off still meets its onsets in a window
  const soft = blur(flux, 2);
  const lagOf = (bpm) => (60 * fps) / bpm;
  /** The acf peak nearest a lag (within 6 percent), else the lag itself. */
  const snap = (lag) => {
    const p = acfPeaks(acf, lag * 0.94, lag * 1.06, 12).sort((x, y) => Math.abs(x.lag - lag) - Math.abs(y.lag - lag))[0];
    return p ? p.lag : lag;
  };
  const score = (lag) => {
    const bpm = lagOf(lag), c = combLocal(soft, lag, win);
    return { lag, bpm, salience: c.score, phase: c.phase, at: c.at, score: c.score * prior(bpm) };
  };
  const cands = [];
  const add = (lag) => {
    const bpm = lagOf(lag);
    if (bpm < BPM_MIN - 1 || bpm > BPM_MAX + 1 || cands.some((c) => Math.abs(c.lag - lag) / lag < 0.02)) return;
    cands.push(score(snap(lag)));
  };
  for (const p of acfPeaks(acf, lagOf(BPM_MAX), lagOf(BPM_MIN))) { add(p.lag); add(p.lag * 2); add(p.lag / 2); }
  if (!cands.length) return null;
  cands.sort((x, y) => y.score - x.score);
  // a bpm hint (the sidecar's, or --bpm) only picks the metrical level; the period still comes from the acf and the fit
  const best = hint ? { ...score(snap(lagOf(hint))), hint: true } : cands[0];
  const near = (bpm) => {
    if (bpm < 25 || bpm > 400) return { bpm: r2(bpm), salience: null, score: null, why: 'outside 25 to 400 BPM' };
    const c = score(lagOf(bpm) <= acf.length - 2 ? snap(lagOf(bpm)) : lagOf(bpm));
    return { bpm: r2(c.bpm), salience: r3(c.salience), score: r3(c.score) };
  };
  const t0 = frameTime(best.at, sr), period = best.lag / fps;
  const grid = fitProgressive(onsets, period, frameTime(best.phase, sr), t0, t0 + 10);
  // a grid on the off-beats (hats louder than kicks) moves half a beat when the low band is stronger there
  const P = grid.period, dur = env.n / fps;
  const lowOn = mean(gridBeats(grid.first, P, dur).map((t) => at(diffPos(env.low), t, sr)));
  const lowOff = mean(gridBeats(grid.first + P / 2, P, dur).map((t) => at(diffPos(env.low), t, sr)));
  let shifted = false, fit = grid;
  if (lowOff > lowOn * 1.25) {
    const g2 = fitGrid(onsets, P, grid.first + P / 2);
    if (g2.inliers >= grid.inliers * 0.5) { fit = g2; shifted = true; }
  }
  return {
    bpm: r3(60 / fit.period),
    period_s: Math.round(fit.period * 1e6) / 1e6,
    first_beat_s: r3(gridBeats(fit.first, fit.period, dur)[0] ?? fit.first),
    fit: { onsets: onsets.length, inliers: fit.inliers, residual_ms: fit.residual_ms, half_beat_shift: shifted },
    check: { chosen: { ...near(best.bpm), by: best.hint ? `the ${hint} BPM hint` : 'salience times the prior' }, half: near(best.bpm / 2), double: near(best.bpm * 2), prior_bpm: PRIOR_BPM, hint_bpm: hint || null },
    _grid: fit,
  };
}

const diffCache = new WeakMap();
/** The positive first difference of a series (rises only), cached per series. */
function diffPos(s) {
  if (!diffCache.has(s)) { const d = new Float64Array(s.length); for (let i = 1; i < s.length; i++) d[i] = Math.max(0, s[i] - s[i - 1]); diffCache.set(s, d); }
  return diffCache.get(s);
}

/** Bar phase (which beat of every four is the one): kick rise, flux and chord change at the beat, each z-scored. */
function downbeats(env, beats, sr) {
  if (beats.length < BAR * 2) return { phase: 0, confidence: 0, scores: [] };
  const low = zs(beats.map((t) => at(diffPos(env.low), t, sr)));
  const fl = zs(beats.map((t) => at(env.flux, t, sr)));
  const specAt = (t) => env.spec[Math.max(0, Math.min(env.spec.length - 1, Math.round((t * sr - NW / 2) / HOP / 4)))];
  const ch = zs(beats.map((t, i) => {
    if (!i) return 0;
    const a = specAt(t + 0.05), b = specAt(beats[i - 1] + 0.05);
    let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]);
    return s;
  }));
  const scores = [0, 1, 2, 3].map((p) => {
    const idx = beats.map((_, i) => i).filter((i) => i % BAR === p);
    return mean(idx.map((i) => low[i] + fl[i] + ch[i]));
  });
  const order = [...scores].sort((a, b) => b - a);
  return { phase: scores.indexOf(order[0]), confidence: r2(order[0] - order[1]), scores: scores.map(r3) };
}

/** Energy per beat, 0..1: loudness, the low band and the onset density, each scaled between its 5th and 95th percentile. */
function beatEnergy(env, beats, period, sr) {
  const ends = beats.map((t, i) => beats[i + 1] ?? t + period);
  const rms = pctScale(beats.map((t, i) => span(env.rms, t, ends[i], sr)));
  const low = pctScale(beats.map((t, i) => span(env.low, t, ends[i], sr)));
  const on = pctScale(beats.map((t, i) => span(env.flux, t, ends[i], sr)));
  return beats.map((_, i) => 0.5 * rms[i] + 0.3 * low[i] + 0.2 * on[i]);
}

/**
 * Drop candidates: at each beat, the mean energy of the next 8 beats against the 8 before, scaled by how long the
 * energy stayed low before it (a long build is a bigger drop). Peaks 16 beats apart, strongest first.
 */
export function dropCandidates(e, { win = 8, run = 32, min = 0.15 } = {}) {
  const sorted = [...e].sort((a, b) => a - b), high = sorted[Math.floor(0.6 * (sorted.length - 1))] ?? 0;
  const sc = e.map((_, i) => {
    if (i < 2 || i + win > e.length) return 0;
    const after = mean(e.slice(i, i + win)), before = mean(e.slice(Math.max(0, i - win), i));
    if (after < high * 0.9) return 0;
    // the build: beats before it that sit clearly under the level the drop lands on (a short gap is no build)
    let lowRun = 0;
    for (let j = i - 1; j >= 0 && e[j] < after - 0.2 && lowRun < run; j--) lowRun++;
    return Math.max(0, after - before) * (0.4 + (0.6 * lowRun) / run);
  });
  const peaks = [];
  sc.forEach((v, i) => { if (v >= min && v >= Math.max(...sc.slice(Math.max(0, i - 2), i + 3))) peaks.push({ beat: i, score: v }); });
  peaks.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const p of peaks) if (kept.every((k) => Math.abs(k.beat - p.beat) >= run)) kept.push(p);
  // the drop is the hit itself: the beat within 2 of the peak with the biggest one-beat rise
  for (const k of kept) {
    let best = k.beat, rise = -Infinity;
    for (let i = Math.max(1, k.beat - 2); i <= Math.min(e.length - 1, k.beat + 2); i++) if (e[i] - e[i - 1] > rise) { rise = e[i] - e[i - 1]; best = i; }
    k.beat = best;
  }
  return kept;
}

/** Section boundaries (beat indexes) where the energy of 8 beats after differs from the 8 before, plus the drop. */
function sections(e, beats, duration, dropBeat, phase) {
  const win = 8, nov = e.map((_, i) => (i < win || i + win > e.length ? 0 : Math.abs(mean(e.slice(i, i + win)) - mean(e.slice(i - win, i)))));
  let cuts = [];
  nov.forEach((v, i) => { if (v >= 0.2 && v >= Math.max(...nov.slice(Math.max(0, i - 4), i + 5))) cuts.push(i); });
  // a boundary snaps to the nearest downbeat within 2 beats; the drop stays where it was measured
  cuts = cuts.map((i) => { const d = ((i - phase) % BAR + BAR) % BAR; return d <= 2 ? i - d : i + (BAR - d); }).filter((i) => i > 0 && i < e.length);
  if (dropBeat !== null) cuts = cuts.filter((i) => Math.abs(i - dropBeat) >= BAR).concat(dropBeat);
  cuts = [...new Set(cuts)].sort((a, b) => a - b).filter((i, k, all) => !k || i - all[k - 1] >= win);
  const starts = [0, ...cuts], sorted = [...e].sort((a, b) => a - b), high = sorted[Math.floor(0.6 * (sorted.length - 1))] ?? 0;
  const out = starts.map((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : e.length;
    const energy = mean(e.slice(s, end));
    return { name: energy >= high * 0.9 ? 'main' : 'break', start_s: k ? r3(beats[s]) : 0, end_s: k + 1 < starts.length ? r3(beats[end]) : r3(duration), beat: s, energy: r2(energy) };
  });
  out.forEach((s, k) => {
    if (dropBeat !== null && s.beat === dropBeat) { s.name = 'drop'; if (k > 0 && out[k - 1].energy < s.energy) out[k - 1].name = 'build'; }
  });
  if (out.length > 1 && out[0].name !== 'drop' && out[0].end_s <= duration * 0.3) out[0].name = 'intro';
  const last = out[out.length - 1];
  if (out.length > 1 && last.name !== 'drop' && last.start_s >= duration * 0.7) last.name = 'outro';
  return out;
}

/**
 * The beat map of mono samples at sr. opts.fps: the frame rate the drift is also given in (default 30); opts.bpm_hint:
 * a rough tempo that picks the metrical level (half, double, or a 3:4 pattern) when the music leaves it open.
 * Returns { duration_s, sample_rate, tempo, drift, bar_phase, beats, downbeats, sections, drop, drops, energy_per_bar }.
 */
export function beatMap(samples, sr = SR, { fps = 30, bpm_hint = null } = {}) {
  const duration = samples.length / sr;
  const env = onsetEnvelope(samples, sr);
  const onsets = pickOnsets(env, samples, sr);
  const tp = onsets.length >= 4 ? tempo(env, onsets, sr, bpm_hint) : null;
  if (!tp) return { duration_s: r3(duration), sample_rate: sr, tempo: null, onsets: onsets.length, beats: [], downbeats: [], sections: [], drop: null, drops: [], error: 'too few onsets for a tempo' };
  const grid = tp._grid;
  delete tp._grid;
  const beats = gridBeats(grid.first, grid.period, duration);
  const db = downbeats(env, beats, sr);
  const e = beatEnergy(env, beats, grid.period, sr);
  const cands = dropCandidates(e);
  const isDown = (i) => (((i - db.phase) % BAR) + BAR) % BAR === 0;
  const asDrop = (c) => ({ t: r3(beats[c.beat]), beat: c.beat, bar: Math.floor((c.beat - db.phase) / BAR) + 1, on_downbeat: isDown(c.beat), score: r3(c.score) });
  const drop = cands.length ? asDrop(cands[0]) : null;
  const drift = gridDrift(onsets, grid, { duration });
  drift.max_frames = drift.max_ms === null ? null : r2((drift.max_ms / 1000) * fps);
  drift.fps = fps;
  const bars = [];
  for (let i = db.phase; i < e.length; i += BAR) bars.push(r2(mean(e.slice(i, i + BAR))));
  return {
    duration_s: r3(duration),
    sample_rate: sr,
    tempo: tp,
    drift,
    bar_phase: db.phase,
    downbeat_confidence: db.confidence,
    beats: beats.map(r3),
    downbeats: beats.filter((_, i) => isDown(i)).map(r3),
    sections: sections(e, beats, duration, drop ? drop.beat : null, db.phase),
    drop,
    drops: cands.slice(0, 3).map(asDrop),
    energy_per_bar: bars,
    energy_per_beat: e.map(r2),
  };
}

/**
 * The share of cuts within tol_frames frames of a beat: { total, on, share, percent, misses: [{ t, off_frames }] }.
 * cutTimes and beats in seconds.
 */
export function beatShare(cutTimes, beats, { fps = 30, tol_frames = 1 } = {}) {
  const tol = tol_frames / fps + 1e-6;
  const misses = [];
  let on = 0;
  for (const t of cutTimes) {
    let lo = 0, hi = beats.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (beats[m] < t) lo = m + 1; else hi = m; }
    const d = Math.min(...[beats[lo - 1], beats[lo]].filter((b) => b !== undefined).map((b) => Math.abs(b - t)));
    if (d <= tol) on++; else misses.push({ t: r3(t), off_frames: r2(d * fps) });
  }
  const share = cutTimes.length ? on / cutTimes.length : 0;
  return { total: cutTimes.length, on, share, percent: Math.round(share * 100), misses };
}

/** The cut times of an edit list in track seconds: start_s is where in the track the edit's frame 0 sits. */
export const editCutTimes = (edit, { start_s = 0 } = {}) => deriveCuts(edit).filter((c) => c.at > 0).map((c) => start_s + c.at / edit.fps);

/** beatShare for an edit list against a beat map, at the edit's frame rate. */
export const editBeatShare = (edit, map, { start_s = 0 } = {}) => beatShare(editCutTimes(edit, { start_s }), map.beats, { fps: edit.fps });
