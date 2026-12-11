// The timeline view of a mix: one PNG, 1560 px wide, everything on one time axis so a reader who cannot hear the
// piece sees where each sound sits against the picture. Top to bottom: the header (loudness, true peak, the verdict),
// the master's waveform with the beat grid behind it, the beat grid (downbeats tall), the cuts with their type, the
// text events, one lane per cue (its span; a J lead or L tail lighter; ducks and the silence shaded; a white tick at
// the planned start and a green or red tick at the measured one), and the axis in seconds and frames. The cuts run
// as yellow lines through every strip.
//   timelineSheet({ wave, waveRate, plan, edit, report, music })   a Raster (call .png() for the file)
import { Raster, textWidth } from './raster.mjs';
import { timelineBeats } from './sound.mjs';
import { deriveCuts } from './schemas.mjs';

const W = 1560;
const LM = 230; // left margin: the lane labels
const RM = 16;
const PW = W - LM - RM;
const BG = [14, 14, 18];
const PANEL = [24, 24, 30];
const DIM = [120, 120, 130];
const INK = [230, 230, 235];
const CUT = [240, 200, 40];
const OK = [80, 210, 110];
const BAD = [235, 60, 60];
const KIND = { music: [70, 120, 220], bed: [60, 150, 130], stem: [170, 120, 60], hit: [220, 70, 70], whoosh: [190, 190, 210], riser: [200, 140, 220], silence: [90, 90, 100], sfx: [210, 170, 60], voice: [230, 110, 170] };

function blend(r, x, y, c, a) {
  if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
  const o = (y * r.w + x) * 3;
  for (let k = 0; k < 3; k++) r.data[o + k] = Math.round(r.data[o + k] * (1 - a) + c[k] * a);
}
const vline = (r, x, y0, y1, c, a = 1) => { for (let y = y0; y < y1; y++) blend(r, Math.round(x), y, c, a); };
const shade = (r, x0, x1, y0, y1, c, a) => { for (let x = Math.max(0, Math.floor(x0)); x < Math.min(r.w, Math.ceil(x1)); x++) vline(r, x, y0, y1, c, a); };
const tickStep = (dur) => [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => dur / s <= 16) ?? 120;

/** The sheet. wave: the master as mono samples at waveRate. */
export function timelineSheet({ wave, waveRate, plan, edit, report, music = null }) {
  const dur = plan.length / plan.rate;
  const X = (t) => LM + (t / dur) * PW;
  const XF = (f) => X(f / plan.fps);
  const lanes = plan.tracks;
  const rows = { head: [0, 62], wave: [70, 210], grid: [216, 240], cut: [246, 272], text: [278, 302] };
  let y = rows.text[1] + 10;
  const laneH = 26;
  rows.lanes = [y, y + lanes.length * laneH];
  y = rows.lanes[1] + 6;
  rows.axis = [y, y + 40];
  const r = new Raster(W, y + 44, BG);

  // header
  const L = report.loudness;
  r.text(12, 10, `MIX  ${report.piece.toUpperCase()}   ${dur.toFixed(2)} S  ${plan.frames} F AT ${plan.fps} FPS   ${lanes.length} CUES${report.missing.length ? `, ${report.missing.length} MISSING` : ''}`, 2, INK);
  const head = `I ${L.lufs.toFixed(1)} LUFS (TARGET ${L.target_lufs})   TP ${L.true_peak_db === null ? '-' : L.true_peak_db.toFixed(1)} DBTP (LIMIT ${L.tp_limit_db})   ONSETS ${report.onsets.filter((o) => o.ok).length}/${report.onsets.length} WITHIN 1 F   ${report.ok ? 'OK' : 'CHECK FAILS'}`;
  r.text(12, 38, head, 2, report.ok ? OK : BAD);

  // strip labels and panels
  const label = (row, s) => r.text(12, Math.round((row[0] + row[1]) / 2) - 7, s, 2, DIM);
  for (const k of ['wave', 'grid', 'cut', 'text', 'lanes']) r.rect(LM, rows[k][0], PW, rows[k][1] - rows[k][0], PANEL);
  label(rows.wave, 'MASTER'); label(rows.grid, 'BEATS'); label(rows.cut, 'CUTS'); label(rows.text, 'TEXT');

  // beat grid behind the waveform and in its strip
  const beats = music ? timelineBeats(music, music.beat_map, plan.rate) : [];
  for (const b of beats) {
    const x = X(b.t);
    vline(r, x, rows.wave[0], rows.wave[1], [90, 90, 140], b.down ? 0.7 : 0.3);
    vline(r, x, b.down ? rows.grid[0] + 2 : rows.grid[0] + 10, rows.grid[1] - 2, b.down ? INK : [170, 170, 180]);
    r.rect(x - 1, b.down ? rows.grid[0] + 2 : rows.grid[0] + 10, 3, 3, b.down ? INK : [170, 170, 180]);
  }
  // the waveform: min and max per column
  const mid = (rows.wave[0] + rows.wave[1]) / 2, half = (rows.wave[1] - rows.wave[0]) / 2 - 4;
  for (let px = 0; px < PW; px++) {
    const a = Math.floor((px / PW) * wave.length), b = Math.max(a + 1, Math.floor(((px + 1) / PW) * wave.length));
    let lo = 0, hi = 0;
    for (let k = a; k < b && k < wave.length; k++) { if (wave[k] < lo) lo = wave[k]; if (wave[k] > hi) hi = wave[k]; }
    vline(r, LM + px, Math.round(mid - hi * half), Math.round(mid - lo * half) + 1, [150, 190, 240]);
  }
  // text events
  for (const ev of edit.text || []) {
    const x0 = XF(ev.at), x1 = XF(ev.out);
    r.rect(x0, rows.text[0] + 4, Math.max(2, x1 - x0), rows.text[1] - rows.text[0] - 8, [70, 70, 90]);
    const s = String(ev.text).toUpperCase().slice(0, Math.max(0, Math.floor((x1 - x0 - 8) / 12)));
    r.text(Math.round(x0) + 4, rows.text[0] + 5, s, 2, INK);
  }
  // cue lanes
  const onset = new Map(report.onsets.map((o) => [o.id, o]));
  lanes.forEach((t, i) => {
    const y0 = rows.lanes[0] + i * laneH, y1 = y0 + laneH - 4;
    const c = KIND[t.kind] || DIM;
    const missing = t.kind !== 'silence' && !t.file;
    r.text(12, y0 + 5, `${t.id.slice(0, 11).toUpperCase()} ${t.kind.slice(0, 6).toUpperCase()}`, 2, missing ? BAD : INK);
    const xa = XF(Math.max(0, t.startF)), xp = XF(t.at), xe = XF(t.at + t.frames), xl = XF(Math.min(plan.frames, t.endF));
    if (missing) { for (let x = Math.floor(xp); x < xe; x += 6) r.rect(x, y0 + 2, 3, y1 - y0 - 4, BAD); return; }
    r.rect(xp, y0 + 2, Math.max(2, xe - xp), y1 - y0 - 4, c);
    if (xa < xp) r.rect(xa, y0 + 6, xp - xa, y1 - y0 - 12, c.map((v) => Math.round(v * 0.55)));
    if (xl > xe) r.rect(xe, y0 + 6, xl - xe, y1 - y0 - 12, c.map((v) => Math.round(v * 0.55)));
    // ducks and the silence, only where the cue sounds
    const clipX = (a, b) => [Math.max(a, xa), Math.min(b, xl)];
    for (const d of t.ducks) shade(r, ...clipX(X((d.s0 - d.attack) / plan.rate), X((d.s1 + d.release) / plan.rate)), y0 + 2, y1 - 2, [10, 10, 14], 0.55);
    for (const m of t.mutes) shade(r, ...clipX(X(m.s0 / plan.rate), X(m.s1 / plan.rate)), y0 + 2, y1 - 2, [0, 0, 0], 0.85);
    const o = onset.get(t.id);
    if (o) {
      vline(r, X(o.planned_frame / plan.fps), y0 - 1, y1 + 1, INK);
      if (o.measured_frame !== null) r.rect(X(o.measured_frame / plan.fps) - 1, y1 - 6, 3, 7, o.ok ? OK : BAD);
    }
    if (t.kind === 'silence') shade(r, xp, xe, rows.wave[0], rows.wave[1], [0, 0, 0], 0.4);
  });
  // cuts through everything, with their type
  for (const cut of deriveCuts(edit).filter((c) => c.at > 0)) {
    const x = XF(cut.at);
    vline(r, x, rows.wave[0], rows.lanes[1], CUT, 0.9);
    vline(r, x + 1, rows.wave[0], rows.lanes[1], CUT, 0.9);
    const s = `${cut.at} ${cut.type}`.toUpperCase();
    r.text(Math.min(W - RM - textWidth(s, 2), Math.round(x) + 4), rows.cut[0] + 6, s, 2, CUT);
  }
  // the axis: seconds above, frames below
  const step = tickStep(dur);
  const fmt = (v) => (step < 1 ? v.toFixed(2) : String(Math.round(v)));
  for (let s = 0; s <= dur + 1e-6; s += step) {
    const x = Math.round(X(s));
    vline(r, x, rows.axis[0], rows.axis[0] + 8, INK);
    const a = `${fmt(s)}S`, b = `${Math.round(s * plan.fps)}F`;
    r.text(Math.max(LM - 20, Math.min(W - textWidth(a, 2), x - textWidth(a, 2) / 2)), rows.axis[0] + 11, a, 2, DIM);
    r.text(Math.max(LM - 20, Math.min(W - textWidth(b, 2), x - textWidth(b, 2) / 2)), rows.axis[0] + 27, b, 2, [90, 90, 100]);
  }
  return r;
}
