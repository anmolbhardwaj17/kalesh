#!/usr/bin/env node
// P2-436: the stair-step check of sun shadow edges (the look judge PD-01 2026-11-25, v07 and b02_out_day: "leaf shadows
// on the road and median at full size have hard, stair-stepped pixel edges"). A shadow edge drawn from a coarse shadow
// map runs along the shadow texels and jumps a texel at a time, so the edge line in the shot is a saw: this measures
// how big the saw's teeth are, in screen pixels.
// How: over the ground part of the shot (rows below `--top`, default 0.45 of the height), every place where the
// luminance crosses the middle of a strong local contrast (max over min 1.6 or more in a 9 px window, a lit patch
// against its shadow) is an edge sample, found to a fraction of a pixel along the column (an edge that runs across the
// frame) or the row (one that runs up it). Samples are chained pixel to pixel (over a jump of up to 8 px, a tread's riser); along each chain of 12 or more a window of
// 11 samples gets a least squares quadratic (the edge's own curve) and the spread of the samples round it, highest
// minus lowest, is the step there: a smooth edge gives a few tenths of a pixel, a staircase about its tread height.
// Prints per shot the windows, the median and 95th percentile step, the largest, and the share of windows whose step
// is over the limit (2 px). A shot passes when its 95th percentile is 2 px or less.
// usage: node tools/look/shadow_steps.mjs <shot.png> [more shots] [--ref <same view, sun shadow off> per shot]
//        [--top 0.45] [--limit 2] [--window 11] [--json]
import sharp from 'sharp';

export const DEFAULTS = { top: 0.45, contrast: 1.6, minLuma: 0.04, window: 11, chainMin: 12, link: 8, limit: 2 };

/** Luminance (0 to 1, sRGB weights on the stored values) of an RGB or RGBA buffer. */
export function lumaOf(buf, w, h, ch) {
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (0.2126 * buf[i * ch] + 0.7152 * buf[i * ch + 1] + 0.0722 * buf[i * ch + 2]) / 255;
  return L;
}

/** Local min and max over a (2r+1) square (separable). */
function minMax(L, w, h, r) {
  const mn1 = new Float32Array(w * h), mx1 = new Float32Array(w * h), mn = new Float32Array(w * h), mx = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = Infinity, b = -Infinity;
    for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) { const v = L[y * w + k]; if (v < a) a = v; if (v > b) b = v; }
    mn1[y * w + x] = a; mx1[y * w + x] = b;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = Infinity, b = -Infinity;
    for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { const i = k * w + x; if (mn1[i] < a) a = mn1[i]; if (mx1[i] > b) b = mx1[i]; }
    mn[y * w + x] = a; mx[y * w + x] = b;
  }
  return { mn, mx };
}

/** Least squares quadratic through (t, v) pairs; returns the spread of the residuals (max minus min). */
export function residualSpread(ts, vs) {
  const n = ts.length;
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, b0 = 0, b1 = 0, b2 = 0;
  const t0 = ts[Math.floor(n / 2)];
  for (let i = 0; i < n; i++) {
    const t = ts[i] - t0, v = vs[i];
    s0 += 1; s1 += t; s2 += t * t; s3 += t * t * t; s4 += t * t * t * t; b0 += v; b1 += v * t; b2 += v * t * t;
  }
  // solve [[s0 s1 s2][s1 s2 s3][s2 s3 s4]] c = b (Cramer)
  const det = (a) => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
  const M = [s0, s1, s2, s1, s2, s3, s2, s3, s4];
  const D = det(M);
  if (Math.abs(D) < 1e-9) return 0;
  const col = (k, b) => M.map((m, i) => (i % 3 === k ? b[Math.floor(i / 3)] : m));
  const B = [b0, b1, b2];
  const c0 = det(col(0, B)) / D, c1 = det(col(1, B)) / D, c2 = det(col(2, B)) / D;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = ts[i] - t0;
    const r = vs[i] - (c0 + c1 * t + c2 * t * t);
    if (r < lo) lo = r;
    if (r > hi) hi = r;
  }
  return hi - lo;
}

/** The edge samples of one orientation: `across` true finds edges that run across the frame (a crossing down a column,
 * position along x, value y). Returns chains [[{t, v}]]. */
function chainsOf(L, w, h, y0, mm, o, across) {
  const samples = new Map(); // t -> [{v, s}]
  const lenT = across ? w : h;
  for (let t = 0; t < lenT; t++) {
    const list = [];
    const vEnd = across ? h - 1 : w - 1;
    for (let v = across ? y0 : 0; v < vEnd; v++) {
      const i0 = across ? v * w + t : t * w + v;
      const i1 = across ? (v + 1) * w + t : t * w + v + 1;
      if (!across && t < y0) break;
      const lo = mm.mn[i0], hi = mm.mx[i0];
      if (hi < o.minLuma || hi / Math.max(lo, 1e-3) < o.contrast) continue;
      const mid = (lo + hi) / 2;
      const a = L[i0] - mid, b = L[i1] - mid;
      if ((a < 0) === (b < 0) || a === b) continue;
      // the step must run along this direction: across the other axis the luminance changes less
      const ia = across ? v * w + Math.min(w - 1, t + 1) : Math.min(h - 1, t + 1) * w + v;
      const ib = across ? v * w + Math.max(0, t - 1) : Math.max(0, t - 1) * w + v;
      if (Math.abs(L[ia] - L[ib]) * 0.5 > Math.abs(L[i1] - L[i0])) continue;
      list.push({ v: v + a / (a - b), s: Math.sign(b - a) });
    }
    samples.set(t, list);
  }
  const chains = [];
  const used = new Set();
  for (let t = 0; t < lenT; t++) {
    for (const [k, smp] of (samples.get(t) || []).entries()) {
      if (used.has(`${t}:${k}`)) continue;
      const chain = [{ t, v: smp.v }];
      used.add(`${t}:${k}`);
      let cur = smp;
      for (let u = t + 1; u < lenT; u++) {
        const next = (samples.get(u) || []).map((q, j) => ({ q, j })).filter(({ q, j }) => q.s === cur.s && !used.has(`${u}:${j}`) && Math.abs(q.v - cur.v) <= o.link);
        if (!next.length) break;
        next.sort((p, q) => Math.abs(p.q.v - cur.v) - Math.abs(q.q.v - cur.v));
        used.add(`${u}:${next[0].j}`);
        cur = next[0].q;
        chain.push({ t: u, v: cur.v });
      }
      if (chain.length >= o.chainMin) chains.push(chain);
    }
  }
  return chains;
}

/** The step measure of a luminance image: {windows, chains, p50, p95, max, over (share of windows over the limit)}. */
export function edgeSteps(L, w, h, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const y0 = Math.floor(h * o.top);
  const mm = minMax(L, w, h, 4);
  const steps = [];
  let chains = 0;
  for (const across of [true, false]) {
    for (const c of chainsOf(L, w, h, y0, mm, o, across)) {
      chains++;
      for (let i = 0; i + o.window <= c.length; i += Math.ceil(o.window / 2)) {
        const part = c.slice(i, i + o.window);
        steps.push(residualSpread(part.map((p) => p.t), part.map((p) => p.v)));
      }
    }
  }
  steps.sort((a, b) => a - b);
  const q = (f) => (steps.length ? steps[Math.min(steps.length - 1, Math.floor(f * steps.length))] : 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  return { windows: steps.length, chains, p50: r2(q(0.5)), p95: r2(q(0.95)), max: r2(steps.length ? steps[steps.length - 1] : 0), over: r2(steps.filter((s) => s > o.limit).length / Math.max(1, steps.length)), limit: o.limit, ok: q(0.95) <= o.limit };
}

/** With `ref`, the same view shot with the sun's shadow off (--style-off=sunshadow): the measure runs on the shadow
 * factor (the shot over the reference, 0 in full shadow to 1 in sun), so only sun shadow edges count, never a paving
 * joint, a kerb or a texture. */
export async function measureFile(file, opts = {}) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  let L = lumaOf(data, info.width, info.height, info.channels);
  if (opts.ref) {
    const r = await sharp(opts.ref).raw().toBuffer({ resolveWithObject: true });
    if (r.info.width !== info.width || r.info.height !== info.height) throw new Error(`${opts.ref}: not the size of ${file}`);
    const R = lumaOf(r.data, r.info.width, r.info.height, r.info.channels);
    L = L.map((v, i) => Math.min(1.2, v / Math.max(R[i], 0.02)));
  }
  return edgeSteps(L, info.width, info.height, opts);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes('--help')) {
    console.log('usage: node tools/look/shadow_steps.mjs <shot.png> [more shots] [--top 0.45] [--limit 2] [--json]');
    process.exit(argv.length ? 0 : 2);
  }
  const opts = {};
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--top') opts.top = Number(argv[++i]);
    else if (argv[i] === '--limit') opts.limit = Number(argv[++i]);
    else if (argv[i] === '--json') opts.json = true;
    else if (argv[i] === '--ref') opts.refs = (opts.refs || []).concat(argv[++i]);
    else if (argv[i] === '--window') opts.window = Number(argv[++i]);
    else files.push(argv[i]);
  }
  const out = {};
  for (const [k, f] of files.entries()) out[f] = await measureFile(f, { ...opts, ref: opts.refs ? opts.refs[k] : undefined });
  if (opts.json) console.log(JSON.stringify(out, null, 1));
  else for (const [f, r] of Object.entries(out)) console.log(`${r.ok ? 'ok  ' : 'STEP'} ${f}: step p95 ${r.p95} px (limit ${r.limit}), p50 ${r.p50}, max ${r.max}, ${Math.round(r.over * 100)}% of ${r.windows} windows over the limit, ${r.chains} edge chains`);
}
