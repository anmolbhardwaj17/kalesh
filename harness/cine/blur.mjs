// Motion blur maths of the plates (P2-490, harness/design/REELS.md "Plates"): Movie Maker renders 8 sub-frames per
// delivered frame (240 fps for 30 fps plates) and each delivered frame is the average of the first `open` sub-frames
// of its group (a half-open shutter: 4 of 8, a 180 degree shutter). The ffmpeg filter does the blend on the plate;
// blendRef is the same maths in plain JS for the tests. Also the checks of a blurred plate: the edge spread of the
// strongest vertical edge, repeated frames, and the audio slice of the game's sound stem. No processes, no files.

/** The production shutter: 240 fps rendered, 30 fps delivered, the first 4 of each 8 sub-frames blended. */
export const SHUTTER = Object.freeze({ renderFps: 240, outFps: 30, open: 4 });

/**
 * The shutter of a plate: {renderFps, outFps, open, sub (sub-frames per delivered frame), angle (degrees)}. Throws on
 * a render rate that is not a whole multiple of the delivered rate or an open count outside 1..sub.
 */
export function shutterPlan({ renderFps = SHUTTER.renderFps, outFps = SHUTTER.outFps, open = SHUTTER.open } = {}) {
  const sub = renderFps / outFps;
  if (!Number.isInteger(renderFps) || !Number.isInteger(outFps) || renderFps <= 0 || outFps <= 0) throw new Error(`shutter: whole frame rates only (${renderFps}, ${outFps})`);
  if (!Number.isInteger(sub)) throw new Error(`shutter: render rate ${renderFps} is not a whole multiple of ${outFps}`);
  if (!Number.isInteger(open) || open < 1 || open > sub) throw new Error(`shutter: open must be 1 to ${sub} sub-frames (got ${open})`);
  return { renderFps, outFps, open, sub, angle: (360 * open) / sub };
}

/** The sub-frames rendered for a plate of `outFrames` delivered frames: outFrames x sub. */
export function renderFrames(outFrames, plan) { return outFrames * plan.sub; }

/** Which rendered frames make each delivered frame: [{out, from, to}] (to inclusive), whole groups only. */
export function blendGroups(count, plan) {
  const out = [];
  for (let g = 0; (g + 1) * plan.sub <= count; g++) out.push({ out: g, from: g * plan.sub, to: g * plan.sub + plan.open - 1 });
  return out;
}

/**
 * The ffmpeg filter that blends a run of rendered frames (already trimmed to the shot) into delivered frames: keep
 * the open sub-frames of each group, average each run of `open` (tmix, equal weights), keep the last of each run (the
 * one whose average spans exactly its group's open sub-frames), retime to the delivered rate.
 */
export function blendFilter(plan) {
  const { sub, open, outFps } = plan;
  const parts = [];
  if (open < sub) parts.push(`select='lt(mod(n\\,${sub})\\,${open})'`);
  if (open > 1) parts.push(`tmix=frames=${open}:weights='${Array(open).fill(1).join(' ')}'`, `select='eq(mod(n\\,${open})\\,${open - 1})'`);
  parts.push(`setpts=N/${outFps}/TB`);
  return parts.join(',');
}

/** blendFilter in JS: frames are equal length arrays of 8-bit samples; returns the delivered frames (rounded). */
export function blendRef(frames, plan) {
  return blendGroups(frames.length, plan).map(({ from, to }) => {
    const n = to - from + 1;
    const acc = new Float64Array(frames[from].length);
    for (let f = from; f <= to; f++) for (let i = 0; i < acc.length; i++) acc[i] += frames[f][i];
    return Uint8Array.from(acc, (v) => Math.round(v / n));
  });
}

/**
 * Width in px of a rising or falling step in a 1D profile between its 10% and 90% points (linear interpolation
 * between samples), measured round index `at` with plateaus read `half` samples to each side. A sharp edge with one
 * mixed pixel reads under 1 px; a box blur of width W reads about 0.8 W.
 */
export function stepWidth(profile, at, half) { return stepSpan(profile, at, half).width; }

/** stepWidth with where the step is: {width, centre} (centre: the middle of the 10 and 90% points, or `at`). */
export function stepSpan(profile, at, half) {
  const lo = Math.max(0, at - half);
  const hi = Math.min(profile.length - 1, at + half);
  const a = profile[lo];
  const b = profile[hi];
  const d = b - a;
  if (Math.abs(d) < 1e-9) return { width: 0, centre: at };
  const frac = (v) => (v - a) / d; // 0 at the left plateau, 1 at the right
  const cross = (level) => { // the first crossing of `level` from the left
    for (let x = lo; x < hi; x++) {
      const f0 = frac(profile[x]);
      const f1 = frac(profile[x + 1]);
      if (f0 < level && f1 >= level) return x + (level - f0) / (f1 - f0);
    }
    return null;
  };
  const crossBack = (level) => { // the last crossing of `level`, read from the right
    for (let x = hi; x > lo; x--) {
      const f0 = frac(profile[x - 1]);
      const f1 = frac(profile[x]);
      if (f0 < level && f1 >= level) return x - 1 + (level - f0) / (f1 - f0);
    }
    return null;
  };
  const x10 = cross(0.1);
  const x90 = crossBack(0.9);
  return x10 === null || x90 === null ? { width: 0, centre: at } : { width: Math.max(0, x90 - x10), centre: (x10 + x90) / 2 };
}

/**
 * The edge spread of a grey frame (w x h, 1 byte a pixel): how wide its vertical edges are along a row. Each row of the
 * band (fractions of the height) is scanned for steps: a peak of the horizontal gradient whose ends `half` px to each
 * side differ by `minContrast` or more, measured 10 to 90% (stepSpan) in the widest window round it (up to `half`) that is
 * still one ramp. Steps are chained down the rows while the step
 * centre moves under 1.5 px a row; a chain of `minRun` rows or more (as a fraction of the height) that stays within
 * 1/8 of its length of upright is a vertical edge (a pole, a wall corner), and its width is the median of its rows.
 * Texture, foliage and slanted lines never make such chains. spreadPx is the median width of the vertical edges: under
 * 1 px for a still frame, about 0.8 W under a horizontal motion blur of W px. {spreadPx (null under `minEdges` edges),
 * edges: [{x, y0, y1, width}] (the longest first, up to 12)}.
 */
export function edgeSpread(grey, w, h, { band = [0.1, 0.9], half = 32, minContrast = 30, minRun = 0.03, minEdges = 3 } = {}) {
  const y0 = Math.floor(band[0] * h);
  const y1 = Math.max(y0 + 1, Math.floor(band[1] * h));
  const row = new Float64Array(w);
  let open = []; // chains still running: {x0, y0, x, y, widths}
  const done = [];
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) row[x] = grey[y * w + x];
    const steps = [];
    let last = -half;
    for (let x = half; x < w - half; x++) {
      const g = Math.abs(row[x + 1] - row[x - 1]);
      if (g < 3 || g < Math.abs(row[x] - row[x - 2]) || g < Math.abs(row[x + 2] - row[x])) continue; // a local peak
      if (x - last < 3) continue;
      // the widest window round the peak that is still one ramp (its ends span 85% of its range): a thin pole's far
      // side or the next feature ends it, a motion blurred staircase does not
      let hw = 0;
      for (const k of HALVES) {
        if (k > half) break;
        let lo = Infinity; let hi = -Infinity;
        for (let i = x - k; i <= x + k; i++) { lo = Math.min(lo, row[i]); hi = Math.max(hi, row[i]); }
        if (Math.abs(row[x + k] - row[x - k]) < 0.85 * (hi - lo)) break;
        hw = k;
      }
      if (!hw || Math.abs(row[x + hw] - row[x - hw]) < minContrast) continue;
      const win = row.subarray(x - hw, x + hw + 1);
      const sp = stepSpan(win, hw, hw);
      steps.push({ x: x - hw + sp.centre, width: sp.width });
      last = x;
    }
    const next = [];
    const used = new Set();
    for (const c of open) {
      let k = -1;
      for (let i = 0; i < steps.length; i++) if (!used.has(i) && Math.abs(steps[i].x - c.x) < 1.5 && (k < 0 || Math.abs(steps[i].x - c.x) < Math.abs(steps[k].x - c.x))) k = i;
      if (k < 0) { done.push(c); continue; }
      used.add(k);
      c.x = steps[k].x; c.y = y; c.widths.push(steps[k].width);
      next.push(c);
    }
    for (let i = 0; i < steps.length; i++) if (!used.has(i)) next.push({ x0: steps[i].x, y0: y, x: steps[i].x, y, widths: [steps[i].width] });
    open = next;
  }
  done.push(...open);
  const need = Math.max(3, Math.round(minRun * h));
  const edges = done.filter((c) => c.widths.length >= need && Math.abs(c.x - c.x0) <= c.widths.length / 8)
    .map((c) => ({ x: Number(c.x0.toFixed(1)), y0: c.y0, y1: c.y, width: median(c.widths) }))
    .sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0));
  return { spreadPx: edges.length >= minEdges ? median(edges.map((e) => e.width)) : null, edges: edges.slice(0, 12), count: edges.length };
}

const HALVES = [2, 3, 4, 6, 8, 12, 16, 24, 32];

function median(v) { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; }

/** Mean absolute difference of two equal length 8-bit frames. */
export function frameDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

/** Repeated frames in a row of frame differences (diff[i] is frame i+1 against frame i): the indexes under `eps`. */
export function repeatedFrames(diffs, eps = 0.02) {
  return diffs.map((d, i) => (d < eps ? i + 1 : -1)).filter((i) => i >= 0);
}

/**
 * The audio of rendered frames first..first+count-1 in Movie Maker's track, which writes sampleRate / renderFps
 * samples per frame: {startSample, endSample (exclusive), seconds}. Throws when a frame is not a whole number of samples.
 */
export function audioSlice({ first, count, renderFps, sampleRate }) {
  const per = sampleRate / renderFps;
  if (!Number.isInteger(per)) throw new Error(`audio: ${sampleRate} Hz is not a whole number of samples per frame at ${renderFps} fps`);
  return { startSample: first * per, endSample: (first + count) * per, seconds: count / renderFps };
}
