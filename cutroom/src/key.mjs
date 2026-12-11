// The keyer: a logo or wordmark delivered on a flat plain background, cut out tight into a card image with alpha.
//   keyFlat(rgba, W, H, opts)       { rgba, w, h, box, bg, stats } or throws a KeyRefusal (a background that is not
//                                   flat, an image already cut out, nothing on it)
//   fringe(rgba, W, H, bg, opts)    the matte's edge and how much of it still carries the old background colour
//   naiveKey(rgba, W, H, bg, tol)   a plain threshold key (no choke, no clean-up): the counter-example the fringe
//                                   measure must catch
//   keyFile(input, output, opts)    decode any image ffmpeg reads, key it, write the PNG and its .key.json record
// How it keys: the background colour is the median of the frame's outer ring, which must be flat. A pixel is
// background-like within `inner` of it (largest channel difference), foreground from `outer` on, edge in between.
// Background-like regions that touch the frame or hold at least `minHole` pixels (the counter of a letter) are cut;
// smaller specks inside the art stay. Edge pixels next to the cut get a soft alpha by their distance; the matte is
// choked by `choke` pixels and softened by one pixel; then every pixel of the soft edge takes the colour of the
// nearest solid foreground pixel, so no trace of the old background colour is left on the edge (the light or dark
// fringe). The result is trimmed to its alpha with `pad` pixels, on even edges.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { run } from './media.mjs';
import { encodePng } from './raster.mjs';

export class KeyRefusal extends Error {
  constructor(lines) { super(lines.join('\n')); this.lines = lines; }
}

export const KEY_DEFAULTS = { inner: 8, outer: 28, minHole: 64, choke: 1, pad: 2, ring: 2, flatShare: 0.95 };
/** The fringe measure: an edge pixel of at least minAlpha within tol of the old background is a fringe pixel. */
export const FRINGE_DEFAULTS = { tol: 24, minAlpha: 0.1 };
/** The share of fringe pixels on the edge a keyed card may keep, in percent. */
export const MAX_FRINGE_PCT = 0.5;

const dist3 = (a, o, c) => Math.max(Math.abs(a[o] - c[0]), Math.abs(a[o + 1] - c[1]), Math.abs(a[o + 2] - c[2]));
const median = (v) => { const s = Float64Array.from(v).sort(); return s[s.length >> 1]; };
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The outer ring's median colour and the share of the ring within `inner` of it. */
export function ringColour(rgba, W, H, ring = KEY_DEFAULTS.ring, inner = KEY_DEFAULTS.inner) {
  const idx = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < ring || y < ring || x >= W - ring || y >= H - ring) idx.push((y * W + x) * 4);
  const bg = [0, 1, 2].map((c) => median(idx.map((o) => rgba[o + c])));
  const flat = idx.filter((o) => dist3(rgba, o, bg) <= inner).length / idx.length;
  const clear = idx.filter((o) => rgba[o + 3] < 250).length / idx.length;
  return { bg, flat, clear };
}

/** Keys a flat background off an rgba image. */
export function keyFlat(rgba, W, H, opts = {}) {
  const o = { ...KEY_DEFAULTS, ...opts };
  const N = W * H;
  const ringC = ringColour(rgba, W, H, o.ring, o.inner);
  if (ringC.clear > 0.5) throw new KeyRefusal([`key: the image is already cut out (${Math.round(ringC.clear * 100)}% of its outer ring is see-through): use it as it is`]);
  if (ringC.flat < o.flatShare) throw new KeyRefusal([`key: the background is not flat: ${(ringC.flat * 100).toFixed(1)}% of the outer ${o.ring} px is within ${o.inner} of rgb(${ringC.bg.join(', ')}), want ${Math.round(o.flatShare * 100)}%`]);
  const bg = ringC.bg;
  const d = new Uint8Array(N);
  for (let i = 0; i < N; i++) d[i] = dist3(rgba, i * 4, bg);

  // background regions: background-like components that touch the frame or are big enough to be a counter
  const cut = new Uint8Array(N);
  const seen = new Uint8Array(N);
  const stack = new Int32Array(N);
  const small = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || d[s] > o.inner) continue;
    let n = 0, top = 0, edge = false;
    const members = [];
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const i = stack[--top];
      members.push(i); n++;
      const x = i % W, y = (i - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j >= 0 && !seen[j] && d[j] <= o.inner) { seen[j] = 1; stack[top++] = j; }
      }
    }
    if (edge || n >= o.minHole) for (const i of members) cut[i] = 1;
    else small.push(members);
  }
  // a small background-like speck within 2 px of the cut is a sliver of the background, not part of the art
  let reach = cut;
  for (let k = 0; k < 2; k++) reach = dilate(reach, W, H);
  for (const members of small) if (members.some((i) => reach[i])) for (const i of members) cut[i] = 1;
  const foreground = N - cut.reduce((a, v) => a + v, 0);
  if (!foreground) throw new KeyRefusal([`key: nothing to key: every pixel is the background rgb(${bg.join(', ')})`]);

  // near the cut: within 2 px (8-neighbour steps)
  let near = cut;
  for (let k = 0; k < 2; k++) near = dilate(near, W, H);
  const a = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (cut[i]) a[i] = 0;
    else if (d[i] >= o.outer || !near[i]) a[i] = 1;
    else a[i] = Math.min(1, Math.max(0, (d[i] - o.inner) / (o.outer - o.inner)));
  }
  let m = a;
  for (let k = 0; k < o.choke; k++) m = minFilter(m, W, H);
  m = boxBlur(m, W, H);

  // colour: every soft or edge pixel takes the colour of the nearest solid foreground pixel (multi-source BFS)
  const out = Buffer.alloc(N * 4);
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = m[i] >= 0.999 && d[i] >= o.outer && !near[i] ? 1 : 0;
  const src = new Int32Array(N).fill(-1);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (solid[i]) { src[i] = i; queue[qt++] = i; }
  while (qh < qt) {
    const i = queue[qh++];
    const x = i % W, y = (i - x) / W;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (src[j] < 0) { src[j] = src[i]; queue[qt++] = j; }
    }
  }
  for (let i = 0; i < N; i++) {
    const alpha = Math.round(m[i] * 255);
    const from = solid[i] || src[i] < 0 || (m[i] >= 0.999 && d[i] >= o.outer) ? i : src[i];
    out[i * 4] = rgba[from * 4]; out[i * 4 + 1] = rgba[from * 4 + 1]; out[i * 4 + 2] = rgba[from * 4 + 2]; out[i * 4 + 3] = alpha;
  }

  // trim to the alpha, padded, on even edges
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(0, x0 - o.pad); y0 = Math.max(0, y0 - o.pad); x1 = Math.min(W, x1 + 1 + o.pad); y1 = Math.min(H, y1 + 1 + o.pad);
  x0 -= x0 % 2; y0 -= y0 % 2; if ((x1 - x0) % 2) x1 = Math.min(W, x1 + 1); if ((y1 - y0) % 2) y1 = Math.min(H, y1 + 1);
  const w = x1 - x0, h = y1 - y0;
  const trimmed = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) out.copy(trimmed, y * w * 4, ((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4);
  const fr = fringe(trimmed, w, h, bg);
  return { rgba: trimmed, w, h, box: { x0, y0, x1, y1 }, bg, stats: { ring_flat: Math.round(ringC.flat * 10000) / 100, ...fr } };
}

/** The 8-neighbour dilation of a 0/1 mask. */
function dilate(mask, W, H) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1 && !v; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && mask[ny * W + nx]) v = 1;
    }
    out[y * W + x] = v;
  }
  return out;
}

/** The 3x3 minimum of a float matrix (one pixel of choke); outside the frame counts as 0. */
function minFilter(a, W, H) {
  const out = new Float32Array(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      v = Math.min(v, nx >= 0 && ny >= 0 && nx < W && ny < H ? a[ny * W + nx] : 0);
    }
    out[y * W + x] = v;
  }
  return out;
}

/** The 3x3 mean of a float matrix (one pixel of soft edge). */
function boxBlur(a, W, H) {
  const out = new Float32Array(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) { s += a[ny * W + nx]; n++; }
    }
    out[y * W + x] = s / n;
  }
  return out;
}

/**
 * The matte's edge band (pixels with alpha within `band` pixels of a clear pixel or the frame's edge) and its fringe:
 * band pixels of at least minAlpha whose colour is within tol of the old background (a halo, or a sliver of the old
 * ground left between parts of the art). { edge, fringe, fringe_pct, tone } (tone: light or dark, the old ground's).
 */
export function fringe(rgba, W, H, bg, opts = {}) {
  const o = { band: 2, ...FRINGE_DEFAULTS, ...opts };
  let edge = 0, bad = 0;
  const minA = Math.round(o.minAlpha * 255);
  let clear = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) clear[i] = rgba[i * 4 + 3] ? 0 : 1;
  for (let k = 0; k < o.band; k++) clear = dilate(clear, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (!rgba[i + 3]) continue;
    const frameEdge = x < o.band || y < o.band || x >= W - o.band || y >= H - o.band;
    if (!frameEdge && !clear[y * W + x]) continue;
    edge++;
    if (rgba[i + 3] >= minA && dist3(rgba, i, bg) <= o.tol) bad++;
  }
  return { edge, fringe: bad, fringe_pct: edge ? Math.round((bad / edge) * 1e5) / 1e3 : 0, tone: luma(bg) >= 128 ? 'light' : 'dark' };
}

/** A plain threshold key: opaque wherever the colour is over tol from bg, nothing cleaned. */
export function naiveKey(rgba, W, H, bg, tol = KEY_DEFAULTS.inner) {
  const out = Buffer.from(rgba);
  for (let i = 0; i < W * H; i++) out[i * 4 + 3] = dist3(rgba, i * 4, bg) > tol ? 255 : 0;
  return out;
}

/** An image file's size by ffprobe, and its pixels as straight rgba. */
export function readImageRgba(file) {
  const j = JSON.parse(String(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file])));
  const s = j.streams && j.streams[0];
  if (!s || !s.width) throw new KeyRefusal([`key: ${file} is not an image ffmpeg reads`]);
  const buf = run('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  if (buf.length !== s.width * s.height * 4) throw new KeyRefusal([`key: ${file} decoded to ${buf.length} bytes, want ${s.width * s.height * 4}`]);
  return { rgba: buf, W: s.width, H: s.height };
}

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
/** Where a keyed card's record lives: <output without .png>.key.json. */
export const recordPath = (output) => output.replace(/\.png$/i, '') + '.key.json';

/**
 * Keys input into output (a .png) and writes the record beside it: the source and its sha1, the background, the box,
 * the size, the fringe and the options. Refuses (KeyRefusal) when the fringe is over maxFringePct.
 */
export function keyFile(input, output, { maxFringePct = MAX_FRINGE_PCT, ...opts } = {}) {
  if (!/\.png$/i.test(output)) throw new KeyRefusal([`key: the output must be a .png, got ${output}`]);
  if (!fs.existsSync(input)) throw new KeyRefusal([`key: no image at ${input}`]);
  const t0 = Date.now();
  const src = readImageRgba(input);
  const k = keyFlat(src.rgba, src.W, src.H, opts);
  const naive = fringe(naiveKey(src.rgba, src.W, src.H, k.bg, opts.inner ?? KEY_DEFAULTS.inner), src.W, src.H, k.bg);
  const record = {
    kind: 'key', source: path.relative(path.dirname(path.resolve(output)), path.resolve(input)), source_sha1: sha1(fs.readFileSync(input)), output: path.basename(output),
    source_size: [src.W, src.H], size: [k.w, k.h], box: k.box, bg: k.bg, options: { ...KEY_DEFAULTS, ...opts },
    edge: k.stats.edge, fringe: k.stats.fringe, fringe_pct: k.stats.fringe_pct, tone: k.stats.tone, max_fringe_pct: maxFringePct,
    naive_fringe_pct: naive.fringe_pct, ring_flat_pct: k.stats.ring_flat, seconds: (Date.now() - t0) / 1000,
  };
  if (k.stats.fringe_pct >= maxFringePct) {
    throw new KeyRefusal([`key: ${k.stats.fringe} of ${k.stats.edge} edge pixels (${k.stats.fringe_pct}%) still carry the ${record.tone} background rgb(${k.bg.join(', ')}), the limit is under ${maxFringePct}%`]);
  }
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  fs.writeFileSync(output, encodePng(k.w, k.h, k.rgba, 4));
  record.output_sha1 = sha1(fs.readFileSync(output));
  fs.writeFileSync(recordPath(output), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}
