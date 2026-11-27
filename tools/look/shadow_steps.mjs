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
//        [--top 0.45] [--limit 2] [--window 11] [--json] [--rise]
//        --rise (P2-478): the step counted is the spread less the edge's own rise width (25% to 75% of its contrast,
//        across it): under a soft filter averaged by a temporal AA a one-texel tread inside a wider ramp is not seen
//        node tools/look/shadow_steps.mjs --texel <poses.json>  (the hard filter bound on leaf shadows, texelSteps below;
//        tools/look/shadow_texel_poses.json: v07 and pd01_market_fp_n at 4096 and 8192, old and new splits)
import fs from 'node:fs';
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
      // (P2-478) the edge's rise: pixels from 25% to 75% of the local range along this direction (a soft edge is wide)
      let rise = 0;
      if (o.rise) {
        const at = (k) => L[across ? k * w + t : t * w + k];
        const lim = across ? h - 1 : w - 1;
        const q1 = lo + 0.25 * (hi - lo), q3 = lo + 0.75 * (hi - lo);
        const up = b > a;
        let k0 = v, k1 = v + 1;
        while (k0 > 0 && v - k0 < 12 && (up ? at(k0) > q1 : at(k0) < q3)) k0--;
        while (k1 < lim && k1 - v < 12 && (up ? at(k1) < q3 : at(k1) > q1)) k1++;
        rise = k1 - k0 - 1;
      }
      list.push({ v: v + a / (a - b), s: Math.sign(b - a), rise });
    }
    samples.set(t, list);
  }
  const chains = [];
  const used = new Set();
  for (let t = 0; t < lenT; t++) {
    for (const [k, smp] of (samples.get(t) || []).entries()) {
      if (used.has(`${t}:${k}`)) continue;
      const chain = [{ t, v: smp.v, rise: smp.rise }];
      used.add(`${t}:${k}`);
      let cur = smp;
      for (let u = t + 1; u < lenT; u++) {
        const next = (samples.get(u) || []).map((q, j) => ({ q, j })).filter(({ q, j }) => q.s === cur.s && !used.has(`${u}:${j}`) && Math.abs(q.v - cur.v) <= o.link);
        if (!next.length) break;
        next.sort((p, q) => Math.abs(p.q.v - cur.v) - Math.abs(q.q.v - cur.v));
        used.add(`${u}:${next[0].j}`);
        cur = next[0].q;
        chain.push({ t: u, v: cur.v, rise: cur.rise });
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
  const rises = [];
  let chains = 0;
  for (const across of [true, false]) {
    for (const c of chainsOf(L, w, h, y0, mm, o, across)) {
      chains++;
      for (let i = 0; i + o.window <= c.length; i += Math.ceil(o.window / 2)) {
        const part = c.slice(i, i + o.window);
        const st = residualSpread(part.map((p) => p.t), part.map((p) => p.v));
        if (!o.rise) { steps.push(st); continue; }
        // (P2-478) a step shows only where the edge is sharper than the step: a ramp as wide as the tread or wider
        // turns the saw into a gentle wave. The visible step is the spread less the edge's mean rise width.
        const rw = part.reduce((acc, p) => acc + p.rise, 0) / part.length;
        rises.push(rw);
        steps.push(Math.max(0, st - rw));
      }
    }
  }
  steps.sort((a, b) => a - b);
  const q = (f) => (steps.length ? steps[Math.min(steps.length - 1, Math.floor(f * steps.length))] : 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  rises.sort((a, b) => a - b);
  const riseP50 = rises.length ? r2(rises[Math.floor(rises.length / 2)]) : null;
  return { windows: steps.length, chains, riseP50, p50: r2(q(0.5)), p95: r2(q(0.95)), max: r2(steps.length ? steps[steps.length - 1] : 0), over: r2(steps.filter((s) => s > o.limit).length / Math.max(1, steps.length)), limit: o.limit, ok: q(0.95) <= o.limit };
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

/** (P2-436) The bound on the steps of a hard filtered sun shadow: a shadow edge from the hard filter (one bilinear
 * compare tap, stylised_b.gd) steps one shadow texel at a time, so the tallest step an edge can show is one texel's
 * footprint on the ground, in screen pixels. The image measure above cannot tell a texel saw from a leaf's own teeth on
 * dappled leaf shadows (it reads about the same with the sun's shadow off), so this is the edge check of record for them.
 * How (Godot's directional PSSM, renderer_scene_cull.cpp): split i covers view depth d[i-1] to d[i] (the split shares of
 * the shadow distance); its shadow map is an orthographic square round the slice's bounding sphere, radius r, drawn into
 * a quarter of the atlas (4 splits: atlas / 2 texels a side), so a texel is 2 r / (atlas / 2) metres on a side across
 * the sun. On flat ground the texel's two sides are the light's horizontal axis (w) and its up axis laid along the
 * ground away from the sun (w / sin(elevation)). Each side is projected onto the screen at every ground pixel of the
 * frame (a ray from the pinhole camera to the ground plane); the larger is the step there.
 * pose: {cam: [x, y, z], target: [x, y, z], ground (y of the ground plane), fov (vertical degrees), size: [w, h]}
 * sun: {azimuth (compass degrees, 0 north, 90 east), elevation (degrees)}; shadow: {distance, splits: [3 shares], atlas}
 * Returns {max, p95, over (share of ground pixels over the limit), perSplit: [{from, to, texelM, maxPx}], ok}. */
export function texelSteps(pose, sun, shadow, opts = {}) {
  const limit = opts.limit ?? DEFAULTS.limit;
  const [W, H] = pose.size ?? [1280, 720];
  const fov = ((pose.fov ?? 70) * Math.PI) / 180;
  const f = H / 2 / Math.tan(fov / 2);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => mul(a, 1 / Math.hypot(...a));
  const fwd = norm(sub(pose.target, pose.cam));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const aspect = W / H;
  // the slice of split i: its 8 corners (view depth along fwd) and their bounding sphere (centre the corners' mean)
  const ends = [0, ...shadow.splits.map((k) => k * shadow.distance), shadow.distance];
  const near = opts.near ?? 0.05;
  const tanV = Math.tan(fov / 2);
  const perSplit = [];
  for (let i = 0; i < ends.length - 1; i++) {
    const corners = [];
    for (const d of [Math.max(ends[i], near), ends[i + 1]]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) corners.push(add(mul(fwd, d), add(mul(right, sx * d * tanV * aspect), mul(up, sy * d * tanV))));
    const c = mul(corners.reduce(add, [0, 0, 0]), 1 / corners.length);
    const r = Math.max(...corners.map((p) => Math.hypot(...sub(p, c))));
    perSplit.push({ from: ends[i], to: ends[i + 1], texelM: (2 * r) / (shadow.atlas / 2), maxPx: 0 });
  }
  // the sun: direction to it, and the light's two texel axes laid on the ground
  const az = (sun.azimuth * Math.PI) / 180;
  const el = (sun.elevation * Math.PI) / 180;
  const toSun = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
  const ax = norm(cross([0, 1, 0], toSun)); // horizontal, across the sun
  const along = mul(norm([-toSun[0], 0, -toSun[2]]), 1 / Math.sin(el)); // the light's up axis on the ground, per metre of texel
  const project = (p) => {
    const v = sub(p, pose.cam);
    const z = dot(v, fwd);
    return z <= 1e-3 ? null : [W / 2 + (f * dot(v, right)) / z, H / 2 - (f * dot(v, up)) / z];
  };
  const steps = [];
  const step = opts.every ?? 4;
  for (let py = 0; py < H; py += step) for (let px = 0; px < W; px += step) {
    const dir = norm(add(fwd, add(mul(right, ((px + 0.5 - W / 2) / f)), mul(up, -((py + 0.5 - H / 2) / f)))));
    if (dir[1] >= -1e-4) continue;
    const t = (pose.ground - pose.cam[1]) / dir[1];
    const g = add(pose.cam, mul(dir, t));
    const depth = dot(sub(g, pose.cam), fwd);
    const k = perSplit.findIndex((s) => depth >= s.from && depth < s.to);
    if (k < 0) continue;
    const w = perSplit[k].texelM;
    const s0 = project(g);
    let px1 = 0;
    for (const a of [mul(ax, w), mul(along, w)]) {
      const s1 = project(add(g, a));
      const s2 = project(sub(g, a));
      if (s0 && s1 && s2) px1 = Math.max(px1, (Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) + Math.hypot(s2[0] - s0[0], s2[1] - s0[1])) / 2);
    }
    steps.push(px1);
    perSplit[k].maxPx = Math.max(perSplit[k].maxPx, px1);
  }
  steps.sort((a, b) => a - b);
  const r2 = (v) => Math.round(v * 100) / 100;
  const max = steps.length ? steps[steps.length - 1] : 0;
  return { pixels: steps.length * step * step, max: r2(max), p95: r2(steps.length ? steps[Math.floor(0.95 * (steps.length - 1))] : 0), over: r2(steps.filter((v) => v > limit).length / Math.max(1, steps.length)), limit, perSplit: perSplit.map((s) => ({ ...s, texelM: Math.round(s.texelM * 10000) / 10000, maxPx: r2(s.maxPx) })), ok: max <= limit };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes('--help')) {
    console.log('usage: node tools/look/shadow_steps.mjs <shot.png> [more shots] [--top 0.45] [--limit 2] [--json]');
    process.exit(argv.length ? 0 : 2);
  }
  if (argv[0] === '--texel') {
    // node tools/look/shadow_steps.mjs --texel <poses.json> : [{name, pose, sun, shadow}] (texelSteps above)
    const jobs = JSON.parse(fs.readFileSync(argv[1], 'utf8'));
    for (const j of jobs) {
      const r = texelSteps(j.pose, j.sun, j.shadow);
      console.log(`${r.ok ? 'ok  ' : 'STEP'} ${j.name}: atlas ${j.shadow.atlas}, shadow texel on screen max ${r.max} px (limit ${r.limit}), p95 ${r.p95}, ${Math.round(r.over * 100)}% of the ground over the limit; splits ${r.perSplit.map((s) => `${s.from.toFixed(1)}-${s.to.toFixed(1)} m ${(s.texelM * 1000).toFixed(1)} mm ${s.maxPx} px`).join(', ')}`);
    }
    process.exit(0);
  }
  const opts = {};
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--top') opts.top = Number(argv[++i]);
    else if (argv[i] === '--limit') opts.limit = Number(argv[++i]);
    else if (argv[i] === '--json') opts.json = true;
    else if (argv[i] === '--ref') opts.refs = (opts.refs || []).concat(argv[++i]);
    else if (argv[i] === '--window') opts.window = Number(argv[++i]);
    else if (argv[i] === '--rise') opts.rise = true;
    else files.push(argv[i]);
  }
  const out = {};
  for (const [k, f] of files.entries()) out[f] = await measureFile(f, { ...opts, ref: opts.refs ? opts.refs[k] : undefined });
  if (opts.json) console.log(JSON.stringify(out, null, 1));
  else for (const [f, r] of Object.entries(out)) console.log(`${r.ok ? 'ok  ' : 'STEP'} ${f}: step p95 ${r.p95} px (limit ${r.limit}), p50 ${r.p50}, max ${r.max}, ${Math.round(r.over * 100)}% of ${r.windows} windows over the limit, ${r.chains} edge chains${r.riseP50 != null ? `; visible step (spread less the edge's rise width, --rise), rise p50 ${r.riseP50} px` : ''}`);
}
