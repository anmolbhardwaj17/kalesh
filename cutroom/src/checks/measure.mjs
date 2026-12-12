// The picture measures a check reads from a cut: one pass over the frames, small and grey.
//   measureVideo(file, { width })   { file, fps, frames, duration_s, width, height, first: { luma, std },
//                                   diffs: [null, d1, d2, ...] }: the mean luma and its spread of frame 0 (0 to 255)
//                                   and each frame's mean absolute difference from the one before, on a grey copy
//                                   `width` px wide (default 96). A repeated frame is one whose diff is under the
//                                   house rule's limit; the limit lives in the rules data, not here.
//   frameStats(buf)                 { luma, std } of one grey frame, pure
//   frameDiff(a, b)                 the mean absolute difference of two grey frames, pure
import { probe, streamFrames } from '../media.mjs';

/** The mean and the standard deviation of one grey frame (0 to 255). */
export function frameStats(buf) {
  let s = 0, s2 = 0;
  for (let i = 0; i < buf.length; i++) { s += buf[i]; s2 += buf[i] * buf[i]; }
  const n = buf.length || 1;
  const luma = s / n;
  return { luma, std: Math.sqrt(Math.max(0, s2 / n - luma * luma)) };
}

/** The mean absolute difference of two grey frames of one size. */
export function frameDiff(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / (a.length || 1);
}

/** Measures a cut: frame 0 and the frame to frame differences, one decode at `width` px wide. */
export async function measureVideo(file, { width = 96 } = {}) {
  const p = probe(file);
  const w = width;
  const h = Math.max(2, Math.round((p.height / p.width) * w / 2) * 2);
  const diffs = [];
  let first = null;
  let prev = null;
  await streamFrames(file, { width: w, height: h, pix: 'gray' }, (buf, i) => {
    if (i === 0) first = frameStats(buf);
    diffs.push(prev ? frameDiff(prev, buf) : null);
    prev = Buffer.from(buf);
  });
  return { file, fps: p.fps, frames: diffs.length, duration_s: diffs.length / p.fps, width: p.width, height: p.height, first, diffs };
}
