// Benchmark board auto checks (P2-084): scripted image measures on the board shots, no AI. Each returns
// {check, ok, value, limit, note}. The limits were set on the board shots of 2026-11-15 (the current build and the
// builds before the owner's fixes, harness/reports/benchmark/); a check flags a picture, the critic says why.
//   cast     night or golden frames that are one warm colour (owner: "too yellow", "too orange")
//   flat     daylight blocks of a single flat colour below the sky (flat-colour surfaces, material library rule)
//   speckle  per-pixel noise and dither: a regular dotted or speckled pattern (owner: kerb top speckle, dotted shadow),
//            over a share of the frame or as one connected band (a dithered shadow edge is thin: a share misses it)
//   flicker  two shots 1 cm apart (pair views): patches that flip between them are z-fighting (owner: wall paint over
//            a window, poster backing cards)
//   sheen    night frames whose lower third (the road) is a broad bright glossy sheet (owner: "road too shiny")
import fs from 'node:fs';
import sharp from 'sharp';

export const LIMITS = {
  castNightWarm: 0.6, // share of lit pixels that are strongly warm (r > g > b, (r - b) / r over 0.35) at night
  // (2026-11-15: the current night views 0.03 to 0.52, the amber pre-fix ones 0.67 to 0.90)
  castGoldenWarm: 0.72, // the same share in golden light (warm light is right; a whole orange frame is not)
  flatShare: 0.25, // share of 16 px blocks below the sky with a spread under 1.6 levels (day only)
  // (2026-11-15: the image-textured doors and walls 0.03 to 0.07, the flat pre-fix ones 0.27 to 0.36; lawns and close
  // stone of the current build 0.2 to 0.35 point the critic at them)
  speckle: 0.07, // share of 16 px blocks whose pixel-to-blur energy is over 9 levels while their blur is smooth
  ditherRun: 16, // largest connected band of 8 px dither blocks (residual lag-1 correlation under -0.3, energy over 5)
  // (2026-11-18: foliage, grass and distant detail at most 3 blocks; dithered shadow edges 16 to 285, read by eye: the
  // owner's dotted shadow (P2-104 gali shot) 106, India Gate base 121 to 285, Janpath shop 84, the leads' feet 46 to 63)
  flicker: 0.0015, // share of pixels that change over 48 levels between the pair, after a 3 x 3 erosion
  sheen: 0.12, // share of lower-third pixels at night brighter than 0.5 and not a saturated lamp colour (glossy road)
  // (2026-11-18: matte night roads of every build 0 to 0.09, the tunnel mouth's lit walls 0.10; the glossy road of
  // 2a7fc67 before P2-105, the owner's "too shiny", 0.14 at eye height and 0.29 behind the car; until 2026-11-18 the
  // check took near-grey pixels over 0.55 only, which missed the warm glossy pool of that build)
};

async function raw(file, width) {
  const img = sharp(file).removeAlpha();
  const { data, info } = await (width ? img.resize(width) : img).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, c: info.channels };
}
const lum = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

/** Warm cast: share of lit pixels (luminance over 0.08) that are strongly warm. */
export function warmShare({ data, w, h, c }) {
  let lit = 0;
  let warm = 0;
  for (let i = 0; i < w * h * c; i += c) {
    const L = lum(data, i);
    if (L < 0.08) continue;
    lit++;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r > g && g > b && (r - b) / Math.max(1, r) > 0.35) warm++;
  }
  return lit ? warm / lit : 0;
}

/** Block stats of luminance: for each 16 px block its spread (std dev in levels), its mean and whether it looks like
 * sky (bluish or very bright and in the top 45%). */
function blocks({ data, w, h, c }, size = 16) {
  const out = [];
  for (let by = 0; by + size <= h; by += size) {
    for (let bx = 0; bx + size <= w; bx += size) {
      let s = 0, s2 = 0, rs = 0, bs = 0;
      for (let y = by; y < by + size; y++) for (let x = bx; x < bx + size; x++) {
        const i = (y * w + x) * c;
        const v = lum(data, i) * 255;
        s += v; s2 += v * v; rs += data[i]; bs += data[i + 2];
      }
      const n = size * size;
      const mean = s / n;
      const sd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
      const top = by < h * 0.45;
      out.push({ bx, by, mean, sd, sky: top && (bs > rs * 1.04 || mean > 215) });
    }
  }
  return out;
}

/** Flat colour share: blocks below the sky with almost no spread (lit ones only). */
export function flatShare(img) {
  const b = blocks(img).filter((x) => !x.sky && x.mean > 30);
  return b.length ? b.filter((x) => x.sd < 1.6).length / b.length : 0;
}

/** Speckle: blocks where the pixels jump against their 3 x 3 neighbourhood mean (high residual energy) while the
 * block is otherwise even at the 3 px scale (low spread of the blurred values: a smooth surface, not foliage or edges)
 * and the residual does not run in strokes (its lag-1 correlation is not positive: dither, halftone dots, per-pixel
 * noise), as a share of the lit blocks below the top third. */
export function speckleShare({ data, w, h, c }) {
  const L = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) L[p] = lum(data, p * c) * 255;
  const B = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    let m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += L[p + dy * w + dx];
    B[p] = m / 9;
  }
  const size = 16;
  let n = 0, hits = 0;
  for (let by = Math.floor(h * 0.35); by + size <= h - 2; by += size) {
    for (let bx = 1; bx + size <= w - 2; bx += size) {
      let e = 0, mean = 0, cnt = 0, bs = 0, bs2 = 0, rr = 0, r1 = 0;
      for (let y = by; y < by + size; y++) for (let x = bx; x < bx + size; x++) {
        const p = y * w + x;
        const r = L[p] - B[p];
        const rx = L[p + 1] - B[p + 1];
        const ry = L[p + w] - B[p + w];
        e += Math.abs(r); mean += L[p]; cnt++;
        bs += B[p]; bs2 += B[p] * B[p];
        rr += r * r; r1 += r * (rx + ry) * 0.5;
      }
      mean /= cnt;
      if (mean < 25) continue;
      n++;
      const energy = e / cnt;
      const bm = bs / cnt;
      const structure = Math.sqrt(Math.max(0, bs2 / cnt - bm * bm));
      const rho = rr > 0 ? r1 / rr : 0;
      if (energy > 6 && structure < energy * 1.5 && rho < 0.05) hits++;
    }
  }
  return n ? hits / n : 0;
}

/** Dither band: the largest 4-connected group of 8 px blocks below the top third whose residual against the 3 x 3 mean
 * flips sign from pixel to pixel (lag-1 correlation under -0.3, the signature of ordered dither and halftone dots, not
 * of foliage, grain or edges) with an energy over 5 levels. A dithered shadow edge is a long band of such blocks; noise
 * in leaves gives single blocks. Returns {run, blocks}. */
export function ditherRun({ data, w, h, c }) {
  const L = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) L[p] = lum(data, p * c) * 255;
  const B = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    let m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += L[p + dy * w + dx];
    B[p] = m / 9;
  }
  const size = 8;
  const hit = new Set();
  const y0 = Math.floor(h * 0.35);
  for (let by = y0; by + size <= h - 2; by += size) {
    for (let bx = 1; bx + size <= w - 2; bx += size) {
      let e = 0, rr = 0, r1 = 0, mean = 0;
      for (let y = by; y < by + size; y++) for (let x = bx; x < bx + size; x++) {
        const p = y * w + x;
        const r = L[p] - B[p];
        e += Math.abs(r); rr += r * r; r1 += r * ((L[p + 1] - B[p + 1]) + (L[p + w] - B[p + w])) * 0.5; mean += L[p];
      }
      const n = size * size;
      if (mean / n < 25) continue;
      if (e / n > 5 && rr > 0 && r1 / rr < -0.3) hit.add(`${bx},${by}`);
    }
  }
  let run = 0;
  const seen = new Set();
  for (const k of hit) {
    if (seen.has(k)) continue;
    seen.add(k);
    const stack = [k];
    let n = 0;
    while (stack.length) {
      const [x, y] = stack.pop().split(',').map(Number);
      n++;
      for (const [dx, dy] of [[size, 0], [-size, 0], [0, size], [0, -size]]) {
        const kk = `${x + dx},${y + dy}`;
        if (hit.has(kk) && !seen.has(kk)) { seen.add(kk); stack.push(kk); }
      }
    }
    run = Math.max(run, n);
  }
  return { run, blocks: hit.size };
}

/** Flicker between a pair of shots: share of pixels that change by more than 48 levels, eroded 3 x 3 so thin edge
 * shimmer (sub-pixel moves of edges) drops out and only patches remain. */
export function flickerShare(a, b) {
  if (a.w !== b.w || a.h !== b.h) return 1;
  const { w, h, c } = a;
  const m = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * c;
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    m[p] = d > 48 ? 1 : 0;
  }
  let hits = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (!m[p]) continue;
    let all = true;
    for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!m[p + dy * w + dx]) { all = false; break; }
    if (all) hits++;
  }
  return hits / (w * h);
}

/** Night sheen: share of the lower third that is bright (over 0.5) and not a saturated colour (chroma under 0.5: a
 * glossy sheet in white or warm lamp light, not a sodium orange lamp head or a yellow car body). */
export function sheenShare({ data, w, h, c }) {
  let n = 0, hits = 0;
  for (let y = Math.floor(h * 0.67); y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * c;
    n++;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (lum(data, i) > 0.5 && (mx - mn) / Math.max(1, mx) < 0.5) hits++;
  }
  return n ? hits / n : 0;
}

const r4 = (v) => Math.round(v * 10000) / 10000;

/** The checks for one view (its `checks` list or the defaults for its light) on its shot(s). Returns a list. */
export async function runChecks(view, { shot, pairShot = null, night, golden }) {
  if (!fs.existsSync(shot)) return [{ check: 'shot', ok: false, value: null, limit: null, note: 'no shot' }];
  const img = await raw(shot, 960);
  const want = view.checks || [...(night || golden ? ['cast'] : ['flat']), 'speckle', ...(view.pair ? ['flicker'] : []), ...(night && view.road ? ['sheen'] : [])];
  const out = [];
  for (const k of want) {
    if (k === 'cast' && (night || golden)) {
      const v = warmShare(img);
      const lim = night ? LIMITS.castNightWarm : LIMITS.castGoldenWarm;
      out.push({ check: 'cast', ok: v <= lim, value: r4(v), limit: lim, note: `${Math.round(v * 100)}% of lit pixels strongly warm (${night ? 'night' : 'golden'} limit ${Math.round(lim * 100)}%)` });
    } else if (k === 'flat' && !night) {
      const v = flatShare(img);
      out.push({ check: 'flat', ok: v <= LIMITS.flatShare, value: r4(v), limit: LIMITS.flatShare, note: `${Math.round(v * 100)}% of the blocks below the sky are one flat colour` });
    } else if (k === 'speckle') {
      // full resolution: dither and per-pixel noise vanish when the shot is scaled down
      const full = await raw(shot);
      const v = speckleShare(full);
      const d = ditherRun(full);
      const band = d.run >= LIMITS.ditherRun;
      out.push({ check: 'speckle', ok: v <= LIMITS.speckle && !band, value: r4(v), limit: LIMITS.speckle, run: d.run, runLimit: LIMITS.ditherRun, note: `${Math.round(v * 1000) / 10}% of the blocks carry per-pixel speckle or dither; ${band ? `a dotted band of ${d.run} dither blocks (a dithered shadow edge or halftone, limit ${LIMITS.ditherRun})` : `largest dither band ${d.run} blocks`}` });
    } else if (k === 'flicker') {
      if (!pairShot || !fs.existsSync(pairShot)) { out.push({ check: 'flicker', ok: true, value: null, limit: LIMITS.flicker, note: 'no pair shot' }); continue; }
      const v = flickerShare(await raw(shot), await raw(pairShot));
      out.push({ check: 'flicker', ok: v <= LIMITS.flicker, value: r4(v), limit: LIMITS.flicker, note: `${Math.round(v * 10000) / 100}% of the frame flips between two shots 1 cm apart (z-fighting)` });
    } else if (k === 'sheen' && night) {
      const v = sheenShare(img);
      out.push({ check: 'sheen', ok: v <= LIMITS.sheen, value: r4(v), limit: LIMITS.sheen, note: `${Math.round(v * 100)}% of the road third is a bright grey sheet at night` });
    }
  }
  return out;
}
