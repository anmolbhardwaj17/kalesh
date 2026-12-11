// Motion energy: how much the picture changes, per second. The mean absolute difference of each frame against the
// one before, on small grey frames, as a share of full range (0 = still, 1 = every pixel flips black to white).
// Frame i's difference counts in second floor(i / fps); the first frame has no difference.
import { streamFrames } from './media.mjs';

export const MOTION_W = 64;

/** Mean absolute difference of two equal grey buffers, 0..1. */
export function frameDiff(a, b) {
  if (a.length !== b.length || !a.length) throw new Error(`motion: frames differ in size (${a.length} vs ${b.length})`);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / (a.length * 255);
}

/** Per second means of per frame differences: diffs[i] is frame i against frame i - 1 (diffs[0] is unused). */
export function motionPerSecond(diffs, fps, frames = diffs.length) {
  const secs = Math.max(1, Math.ceil(frames / fps - 1e-9));
  const sum = new Array(secs).fill(0);
  const n = new Array(secs).fill(0);
  for (let i = 1; i < diffs.length; i++) {
    const s = Math.min(secs - 1, Math.floor(i / fps + 1e-9));
    sum[s] += diffs[i];
    n[s]++;
  }
  return sum.map((v, i) => round4(n[i] ? v / n[i] : 0));
}

export const round4 = (v) => Math.round(v * 10000) / 10000;

/** Mean of a per second list, 0 when empty. */
export const mean = (xs) => (xs.length ? round4(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** Motion energy of a clip: { per_second, mean, peak }. Decodes once at MOTION_W wide, grey, frame by frame. */
export async function clipMotion(file, { width, height, fps, frames }) {
  const w = MOTION_W;
  const h = Math.max(2, Math.round((MOTION_W * height) / width / 2) * 2);
  const diffs = [0];
  let prev = null;
  const n = await streamFrames(file, { width: w, height: h, pix: 'gray' }, (buf, i) => {
    if (prev) diffs[i] = frameDiff(prev, buf);
    prev = Buffer.from(buf);
  });
  const per = motionPerSecond(diffs, fps, Math.max(n, frames || 0));
  return { per_second: per, mean: mean(per), peak: per.length ? Math.max(...per) : 0 };
}
