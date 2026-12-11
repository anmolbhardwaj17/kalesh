// The shot log sheets of the footage adapter: one contact sheet per clip and one log sheet with a row per clip.
// Every sheet is at most MAX_W wide. Thumbs outside the clip's in and out points are dimmed; timecodes under each.
import { Raster, resize, textWidth } from '../../src/raster.mjs';

export const MAX_W = 1600;
const BG = [18, 18, 20];
const PANEL = [30, 30, 34];
const INK = [235, 235, 235];
const DIM_INK = [150, 150, 155];
const RANGE = [70, 190, 110];
const BAR = [240, 170, 60];
const DIM = 0.3;

const fmt = (v, d = 2) => Number(v).toFixed(d);
const inRange = (e, f) => f >= e.in && f < e.out;

/** Thumb size for a clip in a box: the largest that fits maxW x maxH, keeping the clip's shape. */
export function fitThumb(width, height, maxW, maxH) {
  const s = Math.min(maxW / width, maxH / height);
  return { w: Math.max(2, Math.floor(width * s)), h: Math.max(2, Math.floor(height * s)) };
}

/** Frames to show for a clip: n evenly spaced from the first to the last. */
export function thumbFrames(frames, n) {
  if (frames <= 0) return [];
  if (n <= 1 || frames === 1) return [0];
  const k = Math.min(n, frames);
  return Array.from({ length: k }, (_, i) => Math.round((i * (frames - 1)) / (k - 1)));
}

const infoLines = (e) => [
  `${e.width}x${e.height}  ${fmt(e.fps, e.fps % 1 ? 3 : 0)} FPS`,
  `${e.frames} F  ${fmt(e.duration_s)} S  ${e.codec}${e.has_audio ? ' +A' : ''}`,
  `IN  ${e.tc_in}`,
  `OUT ${e.tc_out}`,
  `MOTION ${fmt(e.motion.mean, 4)}`,
];

function bars(r, x, y, w, h, perSecond, scale) {
  r.rect(x, y, w, h, PANEL);
  const n = Math.max(1, perSecond.length);
  const bw = Math.max(1, Math.floor((w - 4) / n) - 2);
  perSecond.forEach((v, i) => {
    const bh = Math.round(((h - 4) * Math.min(1, v / scale)) || 0);
    r.rect(x + 2 + i * (bw + 2), y + h - 2 - bh, bw, bh, BAR);
  });
}

/** The contact sheet of one clip. thumbs: [{ frame, tc, rgb, w, h }] at the size thumbSizeFor gave. */
export function clipSheet(e, thumbs) {
  const m = 16;
  const cols = e.width >= e.height ? 3 : 6;
  const rows = Math.ceil(thumbs.length / cols) || 1;
  const tw = thumbs[0] ? thumbs[0].w : 100;
  const th = thumbs[0] ? thumbs[0].h : 100;
  const head = 28 + 12 + infoLines(e).length * 20 + 8;
  const cellH = th + 8 + 14 + 14;
  const graphH = 70;
  const w = Math.min(MAX_W, m * 2 + cols * tw + (cols - 1) * 12);
  const h = m + head + rows * cellH + 24 + graphH + m;
  const r = new Raster(Math.max(w, 600), h, BG);
  r.text(m, m, e.id, 4, INK);
  infoLines(e).forEach((l, i) => r.text(m, m + 40 + i * 20, l, 2, DIM_INK));
  if (e.what) r.text(Math.min(r.w - m - textWidth(e.what.slice(0, 60), 2), m + textWidth(e.id, 4) + 32), m + 8, e.what.slice(0, 60), 2, INK);
  const top = m + head;
  thumbs.forEach((t, i) => {
    const x = m + (i % cols) * (tw + 12);
    const y = top + Math.floor(i / cols) * cellH;
    const inside = inRange(e, t.frame);
    r.blit(t.rgb, t.w, t.h, x, y, inside ? 1 : DIM);
    r.rect(x, y + th + 2, t.w, 4, inside ? RANGE : PANEL);
    r.text(x, y + th + 10, `${t.tc}  F${t.frame}`, 2, inside ? INK : DIM_INK);
  });
  const gy = top + rows * cellH + 4;
  r.text(m, gy, 'MOTION PER SECOND', 2, DIM_INK);
  bars(r, m, gy + 20, r.w - m * 2, graphH - 20, e.motion.per_second, Math.max(e.motion.peak, 1e-3));
  return r;
}

/** Thumb size on a clip sheet: 3 across for wide clips, 6 across for tall ones, under MAX_W. */
export function thumbSizeFor(e) {
  const cols = e.width >= e.height ? 3 : 6;
  const maxW = Math.floor((MAX_W - 32 - (cols - 1) * 12) / cols);
  return fitThumb(e.width, e.height, Math.min(maxW, e.width), Math.min(e.height, 480));
}

/** The timecode label that fits a width: the full code, then without hours, then seconds and frames; scale 2, else 1. */
export function tcLabel(tc, w) {
  for (const sc of [2, 1]) for (const l of [tc, tc.slice(3), tc.slice(6)]) if (textWidth(l, sc) <= w) return [l, sc];
  return [tc.slice(6), 1];
}

/** The shot log sheet: a header and one row per clip (label panel, thumbs with timecodes, motion bars). */
export function logSheet(title, entries, thumbsById) {
  const m = 16;
  const labelW = 330;
  const gap = 8;
  const header = 48;
  const scale = Math.max(1e-3, ...entries.map((e) => e.motion.peak));
  const layout = entries.map((e) => {
    const thumbs = thumbsById[e.id] || [];
    const n = Math.max(1, thumbs.length);
    const maxTw = Math.floor((MAX_W - m * 2 - labelW - gap - n * gap) / n);
    const size = fitThumb(e.width, e.height, maxTw, 150);
    const rowH = Math.max(size.h + 26, 30 + infoLines(e).length * 20 + 40);
    return { e, thumbs, size, rowH };
  });
  const h = m + header + layout.reduce((s, l) => s + l.rowH + gap, 0) + m;
  const w = Math.min(MAX_W, Math.max(900, ...layout.map((l) => m * 2 + labelW + gap + l.thumbs.length * (l.size.w + gap))));
  const r = new Raster(w, h, BG);
  r.text(m, m, title, 3, INK);
  let y = m + header;
  for (const { e, thumbs, size, rowH } of layout) {
    r.rect(m, y, labelW, rowH, PANEL);
    r.text(m + 10, y + 10, e.id, 2, INK);
    infoLines(e).forEach((l, i) => r.text(m + 10, y + 34 + i * 18, l.slice(0, 26), 2, DIM_INK));
    bars(r, m + 10, y + rowH - 34, labelW - 20, 26, e.motion.per_second, scale);
    let x = m + labelW + gap;
    for (const t of thumbs) {
      const rgb = t.w === size.w && t.h === size.h ? t.rgb : resize(t.rgb, t.w, t.h, size.w, size.h);
      const inside = inRange(e, t.frame);
      r.blit(rgb, size.w, size.h, x, y, inside ? 1 : DIM);
      r.rect(x, y + size.h + 2, size.w, 3, inside ? RANGE : PANEL);
      const [label, sc] = tcLabel(t.tc, size.w);
      r.text(x, y + size.h + 9, label, sc, inside ? INK : DIM_INK);
      x += size.w + gap;
    }
    y += rowH + gap;
  }
  return r;
}
