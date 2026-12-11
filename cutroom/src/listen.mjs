// The listen sheet: one PNG under 1600 px that shows a track to a reader who cannot hear it. Top to bottom: the
// header (tempo, drop, drift), the sections with the energy line, the waveform with the downbeats, the spectrogram
// (log frequency), the beat grid with bar numbers, the cuts of an edit when given (green on a beat, red off it), and
// the time axis. The drop is a red line through every strip.
//   listenSheet(samples, sr, map, { title, cuts, fps })   a Raster (call .png() for the file)
//   listenTrack(file, { out, fps, cuts, bpm })              decode, map and write <name>.beats.json and <name>.listen.png
//                                                         beside the file (or in out): { map, json, png, size }
import fs from 'node:fs';
import path from 'node:path';
import { Raster, textWidth } from './raster.mjs';
import { makeFft, hann, beatMap, SR } from './beat.mjs';
import { readAudio } from './media.mjs';

export const SHEET_W = 1560;
const L = 64; // left margin for the strip labels
const R = 16;
const PW = SHEET_W - L - R;
const BG = [14, 14, 18];
const DIM = [120, 120, 130];
const INK = [230, 230, 235];
const RED = [235, 60, 60];
const SECTION = { intro: [70, 90, 140], build: [170, 130, 40], drop: [200, 50, 50], main: [60, 120, 80], break: [70, 70, 90], outro: [90, 70, 120] };
// spectrogram colours, dark to bright
const RAMP = [[0, 0, 4], [60, 15, 110], [150, 40, 110], [230, 90, 50], [250, 200, 60], [252, 252, 200]];

const ramp = (v) => {
  const x = Math.max(0, Math.min(1, v)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i;
  return RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * f));
};

/** Mixes a colour into one pixel: a = 0 keeps it, 1 replaces it. */
function blend(r, x, y, c, a) {
  if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
  const o = (y * r.w + x) * 3;
  for (let k = 0; k < 3; k++) r.data[o + k] = Math.round(r.data[o + k] * (1 - a) + c[k] * a);
}
const vline = (r, x, y0, y1, c, a = 1) => { for (let y = y0; y < y1; y++) blend(r, Math.round(x), y, c, a); };

/** A step for time ticks so there are at most about 24 labels. */
const tickStep = (dur) => [1, 2, 5, 10, 15, 20, 30, 60, 120].find((s) => dur / s <= 24) ?? 300;

const fmt = (t) => (t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${Math.round(t)}S`);

/** The sheet of a track: samples at sr and its beat map. opts.cuts: cut times in seconds; opts.fps for on-beat colour. */
export function listenSheet(samples, sr, map, { title = 'TRACK', cuts = null, fps = 30 } = {}) {
  const dur = samples.length / sr;
  const X = (t) => L + (t / dur) * PW;
  const rows = { head: [0, 58], sec: [62, 112], wave: [118, 258], spec: [264, 504], grid: [510, 546] };
  let y = rows.grid[1] + 6;
  if (cuts) { rows.cut = [y, y + 30]; y += 36; }
  rows.axis = [y, y + 26];
  const r = new Raster(SHEET_W, y + 30, BG);

  // header
  const tp = map.tempo;
  r.text(12, 10, `LISTEN  ${title}`, 2, INK);
  const head = tp
    ? `${dur.toFixed(1)} S   ${tp.bpm.toFixed(2)} BPM   FIRST BEAT ${tp.first_beat_s.toFixed(3)} S   FIT ${tp.fit.inliers}/${tp.fit.onsets} ONSETS, ${tp.fit.residual_ms} MS   DRIFT ${map.drift.max_ms ?? '-'} MS/${map.drift.window_s} S   DROP ${map.drop ? `${map.drop.t.toFixed(2)} S (BAR ${map.drop.bar})` : 'NONE'}`
    : `${dur.toFixed(1)} S   NO TEMPO: ${map.error || ''}`;
  r.text(12, 36, head, 2, DIM);

  // labels
  for (const [k, name] of [['sec', 'SECTION'], ['wave', 'WAVE'], ['spec', 'SPECTRUM'], ['grid', 'GRID'], ['cut', 'CUTS']]) {
    if (!rows[k]) continue;
    r.rect(L, rows[k][0], PW, rows[k][1] - rows[k][0], [24, 24, 30]);
    r.text(6, rows[k][0] + 4, name.slice(0, 9), 1, DIM);
  }

  // sections and the energy line
  const [s0, s1] = rows.sec;
  for (const s of map.sections || []) {
    const x0 = Math.round(X(s.start_s)), x1 = Math.round(X(s.end_s));
    r.rect(x0, s0, Math.max(1, x1 - x0 - 1), s1 - s0, SECTION[s.name] || DIM);
    const label = s.name.toUpperCase();
    if (textWidth(label, 2) + 6 < x1 - x0) r.text(x0 + 4, s0 + 4, label, 2, INK);
    else if (textWidth(label, 1) + 4 < x1 - x0) r.text(x0 + 2, s0 + 4, label, 1, INK);
  }
  const eb = map.energy_per_beat || [];
  for (let i = 1; i < eb.length; i++) {
    const xa = Math.round(X(map.beats[i - 1])), xb = Math.round(X(map.beats[i]));
    const ya = Math.round(s1 - 3 - eb[i - 1] * (s1 - s0 - 22)), yb = Math.round(s1 - 3 - eb[i] * (s1 - s0 - 22));
    for (let x = xa; x <= xb; x++) { const yy = Math.round(ya + ((yb - ya) * (x - xa)) / Math.max(1, xb - xa)); r.rect(x, yy, 1, 2, [250, 250, 250]); }
  }

  // waveform: min and max per column, the RMS brighter
  const [w0, w1] = rows.wave, mid = (w0 + w1) / 2, amp = (w1 - w0) / 2 - 2;
  for (let c = 0; c < PW; c++) {
    const a = Math.floor((c / PW) * samples.length), b = Math.max(a + 1, Math.floor(((c + 1) / PW) * samples.length));
    let lo = 0, hi = 0, ss = 0;
    for (let i = a; i < b; i++) { const v = samples[i]; if (v < lo) lo = v; if (v > hi) hi = v; ss += v * v; }
    const rms = Math.sqrt(ss / (b - a));
    r.rect(L + c, Math.round(mid - hi * amp), 1, Math.max(1, Math.round((hi - lo) * amp)), [70, 110, 160]);
    r.rect(L + c, Math.round(mid - rms * amp), 1, Math.max(1, Math.round(2 * rms * amp)), [150, 200, 240]);
  }
  for (const t of map.downbeats || []) vline(r, X(t), w0, w1, [255, 255, 255], 0.18);

  // spectrogram: one 2048 point FFT per column, rows on a log frequency scale from 30 Hz to 11 kHz
  const [p0, p1] = rows.spec, ph = p1 - p0, N = 2048, fft = makeFft(N), win = hann(N);
  const re = new Float64Array(N), im = new Float64Array(N), f0 = 30, f1 = Math.min(11000, sr / 2);
  const cols = [];
  let top = -Infinity;
  for (let c = 0; c < PW; c++) {
    const centre = Math.floor(((c + 0.5) / PW) * samples.length);
    for (let i = 0; i < N; i++) { const j = centre - N / 2 + i; re[i] = (j >= 0 && j < samples.length ? samples[j] : 0) * win[i]; im[i] = 0; }
    fft(re, im);
    const col = new Float64Array(ph);
    for (let row = 0; row < ph; row++) {
      const fa = f0 * (f1 / f0) ** (row / ph), fb = f0 * (f1 / f0) ** ((row + 1) / ph);
      const ka = Math.max(1, Math.floor((fa * N) / sr)), kb = Math.max(ka + 1, Math.ceil((fb * N) / sr));
      let m = 0;
      for (let k = ka; k < kb && k < N / 2; k++) m = Math.max(m, re[k] * re[k] + im[k] * im[k]);
      col[row] = 10 * Math.log10(1e-12 + m);
      if (col[row] > top) top = col[row];
    }
    cols.push(col);
  }
  for (let c = 0; c < PW; c++) for (let row = 0; row < ph; row++) {
    const [cr, cg, cb] = ramp((cols[c][row] - (top - 80)) / 80);
    const o = ((p1 - 1 - row) * r.w + L + c) * 3;
    r.data[o] = cr; r.data[o + 1] = cg; r.data[o + 2] = cb;
  }
  for (const hz of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    if (hz < f0 || hz > f1 || hz > f1 * 0.8) continue;
    const yy = Math.round(p1 - (Math.log(hz / f0) / Math.log(f1 / f0)) * ph);
    r.text(6, yy - 3, hz >= 1000 ? `${hz / 1000}K` : String(hz), 1, DIM);
    for (let x = L; x < L + 6; x++) blend(r, x, yy, INK, 0.8);
  }

  // the grid: a short tick per beat, a long one per downbeat, the bar number every 8 bars
  const [g0, g1] = rows.grid;
  for (const t of map.beats || []) vline(r, X(t), g1 - 10, g1, [170, 170, 180]);
  (map.downbeats || []).forEach((t, i) => {
    vline(r, X(t), g0 + 12, g1, [255, 255, 255]);
    if (i % 8 === 0) r.text(Math.round(X(t)) + 2, g0 + 2, String(i + 1), 1, INK);
  });

  // cuts: green within one frame of a beat, red off it
  if (cuts) {
    const [c0, c1] = rows.cut;
    for (const t of cuts) {
      const d = Math.min(...(map.beats || []).map((b) => Math.abs(b - t)));
      const ok = d <= 1 / fps + 1e-6;
      r.rect(Math.round(X(t)) - 1, c0 + 3, 3, c1 - c0 - 6, ok ? [80, 220, 100] : RED);
    }
  }

  // the drop through every strip
  if (map.drop) {
    const x = Math.round(X(map.drop.t));
    for (let k = -1; k <= 1; k++) vline(r, x + k, rows.sec[0], rows.axis[0], RED, k ? 0.5 : 1);
    const label = `DROP ${map.drop.t.toFixed(2)}`;
    const lx = Math.min(SHEET_W - R - textWidth(label, 2) - 2, x + 4);
    r.rect(lx - 2, rows.wave[0] + 2, textWidth(label, 2) + 4, 18, [40, 10, 10]);
    r.text(lx, rows.wave[0] + 4, label, 2, [255, 120, 120]);
  }

  // time axis
  const [a0] = rows.axis, step = tickStep(dur);
  for (let t = 0; t <= dur + 1e-9; t += step) {
    const x = Math.round(X(t));
    vline(r, x, a0, a0 + 8, INK);
    const s = fmt(t);
    r.text(Math.max(0, Math.min(SHEET_W - textWidth(s, 2), x - textWidth(s, 2) / 2)), a0 + 11, s, 2, DIM);
  }
  return r;
}

/** The bpm a track's sidecar names (<name>.json beside it), or null. */
export function sidecarBpm(file) {
  const side = path.join(path.dirname(file), `${path.basename(file, path.extname(file))}.json`);
  try { const b = JSON.parse(fs.readFileSync(side, 'utf8')).bpm; return typeof b === 'number' ? b : null; } catch { return null; }
}

/**
 * Decodes a track (or the sound of any media file), makes its beat map and writes <name>.beats.json and
 * <name>.listen.png beside it, or in `out`. cuts (seconds) are drawn on the sheet. Returns { map, json, png, size }.
 */
export function listenTrack(file, { out, fps = 30, cuts = null, bpm = null, made = new Date().toISOString().slice(0, 10) } = {}) {
  const samples = readAudio(file, { rate: SR });
  if (samples.length < SR) throw new Error(`listen: ${path.basename(file)} has under 1 s of sound`);
  const hint = bpm ?? sidecarBpm(file);
  const map = beatMap(samples, SR, { fps, bpm_hint: hint });
  const name = path.basename(file, path.extname(file));
  const dir = out || path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const doc = { version: 1, track: path.basename(file), made, sidecar_bpm: sidecarBpm(file), ...map };
  const json = path.join(dir, `${name}.beats.json`);
  fs.writeFileSync(json, `${JSON.stringify(doc, null, 1)}\n`);
  const sheet = listenSheet(samples, SR, map, { title: name.toUpperCase(), cuts, fps });
  const png = path.join(dir, `${name}.listen.png`);
  fs.writeFileSync(png, sheet.png());
  return { map: doc, json, png, size: [sheet.w, sheet.h] };
}
