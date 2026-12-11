// What the assembly measures and draws once the titles are laid over the cut. It taps the joined picture just before
// the first title and just after the last one (raw yuv420p, before the master's encode), at each title's first, middle
// and last frame, then:
//   compositeCheck   outside the titles' alpha the picture must be unchanged: luma where the alpha is 0, chroma where
//                    the whole 2x2 block's alpha is 0 (4:2:0 carries one chroma sample per block)
//   phoneSheet       each title's middle frame at phone width (PHONE_W), clean beside the same frame with the safe
//                    rectangle (green), the keep-outs (red) and the title's box (yellow): text sizes are judged here
import { run } from './media.mjs';
import { Raster } from './raster.mjs';

export const PHONE_W = 390;
const COLS = 4;
const GAP = 8;

/** The frames tapped for a set of title layers: each one's first, middle and last frame, sorted, once each. */
export function tapFrames(layers) {
  const s = new Set();
  for (const l of layers) for (const f of [l.at, Math.floor((l.at + l.out - 1) / 2), l.out - 1]) s.add(f);
  return [...s].sort((a, b) => a - b);
}

/** The select filter that keeps those frames, numbered from 0 again. */
export const tapFilter = (frames) => `select='${frames.map((f) => `eq(n\\,${f})`).join('+')}',setpts=N`;

/** One frame's alpha of a title clip ({ file, kind, w, h }), frame k of its own (a still has one). */
export function clipAlpha(layer, k) {
  const sel = layer.kind === 'video' ? `select=eq(n\\,${k}),` : '';
  const buf = run('ffmpeg', ['-v', 'error', '-nostdin', '-i', layer.file, '-vf', `${sel}format=rgba,alphaextract`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  if (buf.length !== layer.w * layer.h) throw new Error(`overlay: ${layer.file} frame ${k} has ${buf.length} alpha bytes, want ${layer.w * layer.h}`);
  return buf;
}

/** The full frame alpha of every title layer showing on timeline frame f (the largest where they meet). */
export function frameAlpha(layers, f, W, H, alphaOf = clipAlpha) {
  const a = Buffer.alloc(W * H);
  for (const l of layers) {
    if (f < l.at || f >= l.out) continue;
    const src = alphaOf(l, l.kind === 'video' ? f - l.at : 0);
    for (let y = 0; y < l.h; y++) {
      const ty = l.y + y;
      if (ty < 0 || ty >= H) continue;
      for (let x = 0; x < l.w; x++) {
        const tx = l.x + x;
        if (tx >= 0 && tx < W && src[y * l.w + x] > a[ty * W + tx]) a[ty * W + tx] = src[y * l.w + x];
      }
    }
  }
  return a;
}

/**
 * Compares one yuv420p frame before and after the titles: { max_y, max_uv, max, outside, inside, changed_inside }.
 * max_*: the largest code difference where the alpha is 0 (chroma: where the whole block is); outside: those
 * luma pixels; inside: pixels under alpha; changed_inside: how many of them the titles changed.
 */
export function compositeDiff(before, after, alpha, W, H) {
  let maxY = 0, maxUV = 0, outside = 0, inside = 0, changed = 0;
  for (let i = 0; i < W * H; i++) {
    const d = Math.abs(before[i] - after[i]);
    if (alpha[i] === 0) { outside++; if (d > maxY) maxY = d; } else { inside++; if (d) changed++; }
  }
  const cw = W / 2, ch = H / 2, plane = cw * ch;
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      const p = 2 * cy * W + 2 * cx;
      if (alpha[p] || alpha[p + 1] || alpha[p + W] || alpha[p + W + 1]) continue;
      for (const off of [W * H, W * H + plane]) {
        const d = Math.abs(before[off + cy * cw + cx] - after[off + cy * cw + cx]);
        if (d > maxUV) maxUV = d;
      }
    }
  }
  return { max_y: maxY, max_uv: maxUV, max: Math.max(maxY, maxUV), outside, inside, changed_inside: changed };
}

/** Splits a raw yuv420p stream into frames of W x H. */
export function yuvFrames(buf, W, H) {
  const size = (W * H * 3) / 2;
  const out = [];
  for (let o = 0; o + size <= buf.length; o += size) out.push(buf.subarray(o, o + size));
  return out;
}

/** The composite check over every tapped frame: { frames: [{ frame, ...diff }], max, changed_inside }. */
export function compositeCheck({ before, after, frames, W, H, layers, alphaOf = clipAlpha }) {
  const b = yuvFrames(before, W, H), a = yuvFrames(after, W, H);
  if (b.length !== frames.length || a.length !== frames.length) throw new Error(`overlay: tapped ${b.length} and ${a.length} frames, want ${frames.length}`);
  const cache = new Map();
  const cached = (l, k) => { const key = `${l.file}#${k}`; if (!cache.has(key)) cache.set(key, alphaOf(l, k)); return cache.get(key); };
  const rows = frames.map((f, i) => ({ frame: f, ...compositeDiff(b[i], a[i], frameAlpha(layers, f, W, H, cached), W, H) }));
  return { frames: rows, max: Math.max(0, ...rows.map((r) => r.max)), changed_inside: rows.reduce((n, r) => n + r.changed_inside, 0) };
}

/** A yuv420p frame as rgb24 at w x h (ffmpeg's area scaler). */
function phoneRgb(yuv, W, H, w, h) {
  return run('ffmpeg', ['-v', 'error', '-nostdin', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${W}x${H}`, '-i', '-',
    '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: yuv });
}

// the sheet font has no brackets or double quotes
const clean = (s) => String(s).replace(/\n/g, ' / ').replace(/\[/g, '(').replace(/\]/g, ')').replace(/"/g, "'").replace(/[^\x20-\x7e]/g, '?');

function outline(R, x0, y0, x1, y1, c) {
  R.rect(x0, y0, x1 - x0, 1, c); R.rect(x0, y1 - 1, x1 - x0, 1, c);
  R.rect(x0, y0, 1, y1 - y0, c); R.rect(x1 - 1, y0, 1, y1 - y0, c);
}

/**
 * The phone sheet: per title, its middle frame after the titles at PHONE_W wide, clean, then annotated. events:
 * the manifest's events; safe: { rect, avoid, platforms }. Returns { png, w, h, frames }.
 */
export function phoneSheet({ after, frames, W, H, events, safe, title = '' }) {
  const all = yuvFrames(after, W, H);
  const tw = PHONE_W, th = 2 * Math.round((PHONE_W * H) / W / 2);
  const k = tw / W;
  const lab = 40, head = 44;
  const rows = Math.ceil((events.length * 2) / COLS);
  const R = new Raster(COLS * tw + (COLS + 1) * GAP, head + rows * (th + lab + GAP) + GAP, [16, 17, 20]);
  R.text(GAP, 8, clean(`${title}  ${W}X${H}  PHONE ${tw} PX WIDE (X${k.toFixed(3)})`), 2, [235, 235, 235]);
  R.text(GAP, 28, clean(`EACH TITLE AT ITS MIDDLE FRAME: CLEAN, THEN GREEN SAFE RECT OF ${safe.platforms.join(' + ')}, RED KEEP-OUT, YELLOW TITLE BOX`), 1, [170, 170, 180]);
  const used = [];
  events.forEach((e, i) => {
    const f = Math.floor((e.at + e.out - 1) / 2);
    const idx = frames.indexOf(f);
    if (idx < 0) throw new Error(`overlay: frame ${f} of ${e.id} was not tapped`);
    used.push(f);
    const rgb = phoneRgb(all[idx], W, H, tw, th);
    for (const side of [0, 1]) {
      const n = i * 2 + side;
      const x = GAP + (n % COLS) * (tw + GAP), y = head + Math.floor(n / COLS) * (th + lab + GAP);
      R.blit(rgb, tw, th, x, y);
      if (side) {
        const r = safe.rect;
        outline(R, x + r[0] * k, y + r[1] * k, x + r[2] * k, y + r[3] * k, [60, 220, 90]);
        for (const a of safe.avoid) outline(R, x + a[0] * k, y + a[1] * k, x + Math.min(a[2], W) * k, y + Math.min(a[3], H) * k, [235, 70, 70]);
        outline(R, x + e.box.x0 * k, y + e.box.y0 * k, x + e.box.x1 * k, y + e.box.y1 * k, [250, 225, 90]);
      }
      const what = e.kind === 'text' ? `"${e.text}"` : `CARD ${e.card}`;
      const size = e.kind === 'text' ? e.sizes.map((s) => `${s.px} PX = ${(s.px * k).toFixed(1)} ON PHONE`).join(', ') : `${e.width} PX WIDE = ${(e.width * k).toFixed(0)} ON PHONE`;
      R.text(x, y + th + 4, clean(`${e.id} F${f} ${side ? 'BOXES' : 'CLEAN'}`), 2, side ? [250, 225, 90] : [235, 235, 235]);
      R.text(x, y + th + 22, clean(what).slice(0, 64), 1, [210, 210, 215]);
      R.text(x, y + th + 32, clean(size).slice(0, 64), 1, [150, 150, 160]);
    }
  });
  return { png: R.png(), w: R.w, h: R.h, frames: used };
}
