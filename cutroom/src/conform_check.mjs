// The conform measured on the master it made, and the frame strip an agent reads instead of watching.
//   measureMaster(master, plan, { mezz, stamp })  per planned cut the frame where the picture first leaves the
//       outgoing clip (from the mean colours of the master against the outgoing mezzanine run on), repeated frames
//       (two master frames alike where the mezzanine frames differ), frame exactness (each body frame matches its
//       own mezzanine frame better than the ones each side), the length against the sum of the clips, and the DRAFT
//       stamp on 10 sampled frames; per seam (a planned pixel-matched join, not a cut) whether its two frames meet
//   cutFrame(...) / departWeight(...)             the pure parts, tested on numbers
//   stripSheet(master, plan, { title })           one row per clip: a frame every fps/10 frames plus the last
//       before the next cut (yellow) and the first after it (red), each with its timeline frame number
// Analysis frames are small (36 px wide for a tall cut) and leave out the rows under the stamp.
import { readFrames, probe, run } from './media.mjs';
import { Raster, encodePng } from './raster.mjs';
import { weight, stripFrames } from './conform.mjs';

export const SHEET_W = 1560;
const SEARCH = 8; // frames each side of a planned cut that the measure looks at
const MOVES = 0.003; // a mezzanine pair that differs less than this (mean abs, 0..1) is a still moment: not judged
const SEAM_FLOOR = 0.02; // a seam may always step this much (mean abs grey, 0..1) between its two frames
const SEAM_TIMES = 3; // ... or this many times the steps of the frames each side of it

/**
 * A seam on the master: the step from the outgoing clip's last frame to the incoming clip's first (mean abs grey,
 * 0..1) against the steps of up to 3 frame pairs each side. It meets when the step is no bigger than
 * max(SEAM_FLOOR, SEAM_TIMES x their median): a pixel-matched handover moves no more than the shot around it.
 * steps: the grey steps of the master pairs (steps[f] = frame f against f - 1), at: the seam frame.
 */
export function seamStep(steps, at) {
  const near = [];
  for (let k = 1; k <= 3; k++) for (const f of [at - k, at + k]) if (f >= 1 && f < steps.length) near.push(steps[f]);
  near.sort((a, b) => a - b);
  const local = near.length ? near[Math.floor((near.length - 1) / 2)] : 0;
  const limit = Math.max(SEAM_FLOOR, SEAM_TIMES * local);
  const step = steps[at] ?? 0;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { at, step: r3(step), local: r3(local), limit: r3(limit), meets: step <= limit };
}

export const analysisSize = (W, H) => {
  const aw = W >= H ? 64 : 36;
  return { aw, ah: 2 * Math.round((aw * H) / W / 2) };
};

/** The analysis pixels to use: everything outside the boxes ({ x, y, w, h } in frame pixels), with a pixel spare. */
export function analysisMask(aw, ah, W, H, boxes = []) {
  const keep = new Uint8Array(aw * ah).fill(1);
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor((b.x / W) * aw) - 1), x1 = Math.min(aw, Math.ceil(((b.x + b.w) / W) * aw) + 1);
    const y0 = Math.max(0, Math.floor((b.y / H) * ah) - 1), y1 = Math.min(ah, Math.ceil(((b.y + b.h) / H) * ah) + 1);
    for (let y = y0; y < y1; y++) keep.fill(0, y * aw + x0, y * aw + x1);
  }
  return keep;
}

/** Mean colour and grey values of a frame's pixels where the mask keeps them. */
export function frameStats(buf, mask) {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i];
  const grey = new Float32Array(n);
  const mean = [0, 0, 0];
  for (let i = 0, k = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const o = i * 3;
    mean[0] += buf[o]; mean[1] += buf[o + 1]; mean[2] += buf[o + 2];
    grey[k++] = (buf[o] * 0.299 + buf[o + 1] * 0.587 + buf[o + 2] * 0.114) / 255;
  }
  return { mean: mean.map((v) => v / Math.max(1, n)), grey };
}

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function greyDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

/** How far the first frame of a cut moves off the outgoing picture toward its target, as a share (0..1]. */
export function departWeight(cut, n) {
  if (cut === 'cut' || cut === 'smash' || cut === 'match' || cut === 'flash') return 1;
  return weight(cut, 1, 0, n); // dissolve and whip: toward the incoming clip; dips: toward their colour
}

/**
 * The measured cut frame: the first frame from `from` to `to` whose mean colour is over `threshold` from the
 * outgoing clip run on (expected(f)). null when no frame departs.
 */
export function cutFrame(means, expected, from, to, threshold) {
  for (let f = from; f <= to; f++) if (dist(means[f], expected(f)) > threshold) return f;
  return null;
}

const decode = (file, w, h, mask) => readFrames(file, { width: w, height: h }).frames.map((b) => frameStats(b, mask));

/** Every measure of the conform on the master. The stamp and the overlay boxes are left out of the picture measures:
 * they are on the master and not on the mezzanines. Under a full frame overlay (a title card field) nothing would be
 * left to measure, so the assembly hands in `clean`: the joined picture before any overlay, title or stamp, at the
 * analysis size (joinGraph `clean`). With it the picture measures read the whole frame of the picture under the
 * titles; the stamp is still measured on the master. A seam with no pixel left to read is `blind` and does not meet. */
export function measureMaster(master, plan, { mezz, stamp = null, overlays = [], clean = null }) {
  const { W, H } = plan;
  const { aw, ah } = analysisSize(W, H);
  const mask = clean ? new Uint8Array(aw * ah).fill(1) : analysisMask(aw, ah, W, H, [...(stamp ? [stamp] : []), ...overlays]);
  const kept = mask.reduce((a, b) => a + b, 0) / mask.length;
  const M = decode(clean || master, aw, ah, mask);
  const Z = mezz.map((f) => decode(f, aw, ah, mask));
  const means = M.map((s) => s.mean);
  const cuts = [];
  const seams = [];
  const steps = plan.clips.some((c) => c.cut === 'seam') ? M.map((m, f) => (f ? greyDiff(m.grey, M[f - 1].grey) : 0)) : [];
  plan.clips.forEach((c, i) => {
    if (i === 0) return;
    if (c.cut === 'seam') {
      if (c.T < M.length) seams.push(kept > 0 ? { to: i, ...seamStep(steps, c.T) } : { to: i, at: c.T, step: null, local: null, limit: SEAM_FLOOR, meets: false, blind: true });
      return;
    }
    const o = plan.clips[i - 1];
    const zo = Z[i - 1];
    const expected = (f) => zo[Math.min(zo.length - 1, Math.max(0, f - o.T))].mean;
    const target = c.cut === 'dip_black' ? [0, 0, 0] : c.cut === 'dip_white' || c.cut === 'flash' ? [255, 255, 255] : Z[i][0].mean;
    const w0 = departWeight(c.cut, c.n);
    const D = dist(expected(c.T), target);
    const threshold = Math.max(4, 0.4 * w0 * D);
    const from = Math.max(o.T + o.n, c.T - SEARCH), to = Math.min(M.length - 1, c.T + SEARCH);
    const at = cutFrame(means, expected, from, to, threshold);
    cuts.push({ to: i, type: c.cut, n: c.n, planned: c.T, measured: at, off: at === null ? null : at - c.T, measurable: w0 * D >= 10 && kept >= 0.2, contrast: Math.round(w0 * D * 10) / 10 });
  });
  let pairs = 0, exactChecked = 0, exact = 0;
  const repeats = [], offFrames = [];
  plan.clips.forEach((c, i) => {
    const z = Z[i];
    for (let f = c.T + c.n; f < c.T + c.L && f < M.length && f - c.T < z.length; f++) {
      const j = f - c.T;
      if (f > c.T + c.n) {
        const e = greyDiff(z[j].grey, z[j - 1].grey);
        if (e > MOVES) {
          pairs++;
          if (greyDiff(M[f].grey, M[f - 1].grey) < 0.25 * e) repeats.push(f);
        }
      }
      if (j > 0 && j + 1 < z.length && Math.min(greyDiff(z[j].grey, z[j - 1].grey), greyDiff(z[j].grey, z[j + 1].grey)) > MOVES) {
        exactChecked++;
        const d0 = greyDiff(M[f].grey, z[j].grey);
        if (d0 < greyDiff(M[f].grey, z[j - 1].grey) && d0 < greyDiff(M[f].grey, z[j + 1].grey)) exact++;
        else offFrames.push(f);
      }
    }
  });
  const probed = probe(master);
  const length = { frames: M.length, probed: probed.frames, duration_s: probed.duration_s, sum_of_clips: plan.length, off: M.length - plan.length };
  const measured = cuts.filter((c) => c.measurable);
  const result = {
    cuts, seams, cuts_on_frame: measured.filter((c) => c.off === 0).length, cuts_measured: measured.length,
    max_off: measured.reduce((m, c) => Math.max(m, c.off === null ? Infinity : Math.abs(c.off)), 0),
    repeats: { count: repeats.length, pairs, frames: repeats },
    exact: { frames: exact, checked: exactChecked, off: offFrames },
    length, analysed_share: Math.round(kept * 1000) / 1000, picture: clean ? 'clean' : 'master',
  };
  if (stamp) result.stamp = measureStamp(master, stamp, M.length);
  return result;
}

/** The stamp on 10 frames spread over the master: the mean difference of its box against the stamp picture. */
export function measureStamp(master, stamp, frames) {
  const picks = [...new Set(Array.from({ length: 10 }, (_, k) => Math.round((k * (frames - 1)) / 9)))];
  const sel = picks.map((n) => `eq(n,${n})`).join('+');
  const buf = run('ffmpeg', ['-v', 'error', '-nostdin', '-i', master, '-an', '-vf', `select='${sel}',crop=${stamp.w}:${stamp.h}:${stamp.x}:${stamp.y}`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const size = stamp.w * stamp.h * 3;
  const ref = stamp.raster.data;
  const diffs = [];
  for (let o = 0; o + size <= buf.length; o += size) {
    let s = 0;
    for (let i = 0; i < size; i++) s += Math.abs(buf[o + i] - ref[i]);
    diffs.push(Math.round((s / size) * 10) / 10);
  }
  return { sampled: picks.length, carried: diffs.filter((d) => d < 20).length, frames: picks, mean_diff: diffs };
}

const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9 .:,_\-/()%+=#<>|?!']/g, '?');

/** The frame strip: { png, w, h, thumbs }. */
export function stripSheet(master, plan, { title = '' } = {}) {
  const { W, H, fps } = plan;
  const tw = W >= H ? 120 : 64;
  const th = 2 * Math.round((tw * H) / W / 2);
  const frames = readFrames(master, { width: tw, height: th }).frames;
  const LW = 176, CW = tw + 4, CH = th + 14, HEAD = 46;
  const per = Math.floor((SHEET_W - LW - 8) / CW);
  const rows = stripFrames(plan);
  const heights = rows.map((r) => Math.ceil(r.frames.length / per) * CH + 10);
  const h = HEAD + heights.reduce((a, b) => a + b, 0) + 6;
  const R = new Raster(SHEET_W, h, [22, 22, 26]);
  R.text(8, 8, clean(`${title}  ${W}X${H} ${fps} FPS`), 2, [235, 235, 235]);
  R.text(8, 28, clean(`A FRAME EVERY ${Math.max(1, Math.round(fps / 10))} F PER CLIP. RED: THE FIRST FRAME AFTER A CUT. YELLOW: THE LAST BEFORE IT. NUMBERS ARE TIMELINE FRAMES.`), 1, [170, 170, 180]);
  let y = HEAD;
  let thumbs = 0;
  rows.forEach((r, ri) => {
    const c = plan.clips[r.clip];
    R.rect(0, y - 4, SHEET_W, 1, [70, 70, 80]);
    const lines = [`C${c.index} ${c.label}`.slice(0, 28), `${c.cut}${c.n ? ` ${c.n} F` : ''}`, `T ${c.T}  ${c.L} F`, c.kind === 'image' ? 'STILL, MOVE' : `${c.in}..${c.out}  ${c.speed}X`];
    lines.forEach((l, k) => R.text(6, y + 2 + k * 12, clean(l), 1, k === 1 ? [255, 190, 90] : [210, 210, 215]));
    r.frames.forEach((f, k) => {
      const x = LW + (k % per) * CW, yy = y + Math.floor(k / per) * CH;
      const first = f === c.T && ri > 0, last = f === c.T + c.L - 1 && ri < rows.length - 1;
      if (first || last) R.rect(x - 2, yy - 2, tw + 4, th + 4, first ? [235, 50, 50] : [240, 210, 40]);
      if (frames[f]) R.blit(frames[f], tw, th, x, yy);
      R.text(x, yy + th + 4, String(f), 1, first ? [255, 120, 120] : last ? [250, 225, 90] : [150, 150, 160]);
      thumbs++;
    });
    y += heights[ri];
  });
  return { png: encodePng(R.w, R.h, R.data), w: R.w, h: R.h, thumbs };
}
