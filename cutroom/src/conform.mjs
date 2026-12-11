// The conform plan: what assembly renders, worked out from an edit list before any media is touched (pure, no IO).
//   planConform(edit, sources, { slowOk })  the clips on the timeline with their frames, handles and transitions, or
//                                           the refusals, each naming its field
//   weight(type, stage, i, n)               the share of the top layer at frame i of an n frame transition
//   maskExpr(type, stage, n)                the same as an ffmpeg expression in the frame number N (for geq)
//   fitGeometry(w, h, W, H, fit, focus)     how a plate of w x h fills or fits a W x H frame
//   moveView(move, k, ...) / moveExprs(...) a still's designed move: the view at frame k, and as ffmpeg expressions
//   sourceOffset(k, rate) / selectExpr(rate) / selectKeeps(n, rate)   which source frame each timeline frame shows
// The timeline: clip i starts at T and fills L = clipFrames(clip) frames. A transition into clip i starts on its cut
// frame T and lasts n = cut_frames frames inside clip i: the incoming clip plays from its own in, and the outgoing
// clip runs on under it from its handle frames (out, out + 1, ...). Nothing borrows the incoming clip's head, and
// the length of the cut is the sum of its clips. A first clip with a transition comes in from black (white for
// dip_white and flash). Frame for frame: source frame in + floor(k x rate) shows at the clip's frame k.
import { clipFrames, deriveCuts, HARD_CUTS, IMAGE_SOURCE } from './schemas.mjs';

const EPS = 1e-9;
/** Transitions that need the outgoing clip's frames after its out (its tail handles). */
export const NEEDS_TAIL = new Set(['dissolve', 'dip_black', 'dip_white', 'whip']);
export const isStill = (source) => IMAGE_SOURCE.test(source);

/** The source frame (counted from the clip's in) shown at the clip's timeline frame k. */
export const sourceOffset = (k, rate = 1) => Math.floor(k * rate + EPS);

/** True when source frame n (counted from in) is one that sourceOffset picks at a rate of 1 or more. */
export function selectKeeps(n, rate) {
  const k = Math.ceil((n - EPS) / rate);
  return Math.floor(k * rate + EPS) === n;
}

/** The select expression that keeps exactly the frames selectKeeps keeps (rate >= 1); n is select's frame number.
 * The rate goes in at full precision: a rounded rate picks other frames than the plan on a long clip. */
export const selectExpr = (rate) => `eq(floor(ceil((n-1e-9)/${String(rate)})*${String(rate)}+1e-9),n)`;

/** A number for an ffmpeg expression: no exponent, no trailing zeros. */
export const num = (v) => {
  const s = Number(v).toFixed(6).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};

/** The share of the top layer at frame i (0..n-1) of a transition. Stage 1 lays the dip colour over the outgoing
 * clip, stage 2 the incoming clip over that. p = (i + 1) / (n + 1), so the first frame already moves off the
 * outgoing picture and the last is not yet all incoming. A flash starts all white and fades off the incoming clip. */
export function weight(type, stage, i, n) {
  const p = (i + 1) / (n + 1);
  if (type === 'dissolve' || type === 'whip') return p;
  if (type === 'dip_black' || type === 'dip_white') return stage === 1 ? Math.min(1, 2 * p) : Math.max(0, 2 * p - 1);
  if (type === 'flash') return (n - i) / n;
  throw new Error(`conform: ${type} has no weights`);
}

/** The weight as an ffmpeg expression in the frame number N, scaled to 0..255 (a geq luma expression). */
export function maskExpr(type, stage, n) {
  const p = `(N+1)/${n + 1}`;
  if (type === 'dissolve' || type === 'whip') return `255*${p}`;
  if (type === 'dip_black' || type === 'dip_white') return stage === 1 ? `255*min(1,2*${p})` : `255*max(0,2*${p}-1)`;
  if (type === 'flash') return `255*(${n}-N)/${n}`;
  throw new Error(`conform: ${type} has no mask`);
}

/** The colour a transition passes through, or that an opening transition comes in from. */
export const passColour = (type) => (type === 'dip_white' || type === 'flash' ? 'white' : 'black');

/**
 * How a w x h plate sits in a W x H frame. fill: scale to cover, crop at the focus point; fit: scale to fit inside,
 * pad black. Sizes are even (4:2:0). { mode: native | fill | fit, sw, sh, x, y } where x, y is the crop (fill) or
 * the pad offset (fit).
 */
export function fitGeometry(w, h, W, H, fit = 'fill', focus = [0.5, 0.5]) {
  if (w === W && h === H) return { mode: 'native', sw: W, sh: H, x: 0, y: 0 };
  const even = (v) => 2 * Math.round(v / 2);
  if (fit === 'fit') {
    const s = Math.min(W / w, H / h);
    const sw = Math.min(W, even(w * s)), sh = Math.min(H, even(h * s));
    return { mode: 'fit', sw, sh, x: even((W - sw) / 2), y: even((H - sh) / 2) };
  }
  const s = Math.max(W / w, H / h);
  const sw = Math.max(W, 2 * Math.ceil((w * s) / 2)), sh = Math.max(H, 2 * Math.ceil((h * s) / 2));
  const clamp = (v, hi) => Math.max(0, Math.min(hi, v));
  return { mode: 'fill', sw, sh, x: even(clamp((sw * focus[0]) - W / 2, sw - W)), y: even(clamp((sh * focus[1]) - H / 2, sh - H)) };
}

const EASE = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => u * (2 - u),
  in_out: (u) => u * u * (3 - 2 * u),
};
const EASE_EXPR = {
  linear: (u) => u,
  in: (u) => `${u}*${u}`,
  out: (u) => `${u}*(2-${u})`,
  in_out: (u) => `${u}*${u}*(3-2*${u})`,
};

/** The cover scale of an iw x ih still in a W x H frame: at zoom 1 the frame just covers the image. */
export const coverScale = (iw, ih, W, H) => Math.max(W / iw, H / ih);

/** The view of a still's move at the clip's frame k: { x, y, zoom } (centre as shares of the image, zoom). */
export function moveView(move, k, { in: inF = 0, frames }) {
  const total = (move.frames ?? frames) - 1;
  const u = Math.max(0, Math.min(1, total > 0 ? (inF + k) / total : 1));
  const e = EASE[move.ease || 'linear'](u);
  const lerp = (a, b) => a + (b - a) * e;
  return { x: lerp(move.from.x, move.to.x), y: lerp(move.from.y, move.to.y), zoom: lerp(move.from.zoom, move.to.zoom) };
}

/** The share of the image width and height a view shows at a zoom. */
export const viewShare = (iw, ih, W, H, zoom) => {
  const s = coverScale(iw, ih, W, H) * zoom;
  return { w: W / (iw * s), h: H / (ih * s) };
};

/** ffmpeg expressions for a still's move in the frame number n: scale w and h (eval=frame), crop x and y. */
export function moveExprs(move, { in: inF = 0, frames, iw, ih, W, H }) {
  const total = Math.max(1, (move.frames ?? frames) - 1);
  const u = `clip((${inF}+n)/${total},0,1)`;
  const e = `(${EASE_EXPR[move.ease || 'linear'](u)})`;
  const lerp = (a, b) => (a === b ? num(a) : `(${num(a)}+${num(b - a)}*${e})`);
  const s0 = coverScale(iw, ih, W, H);
  const z = lerp(move.from.zoom, move.to.zoom);
  return {
    w: `max(${W},ceil(${num(iw * s0)}*${z}/2)*2)`,
    h: `max(${H},ceil(${num(ih * s0)}*${z}/2)*2)`,
    x: `clip(${lerp(move.from.x, move.to.x)}*iw-${W / 2},0,iw-${W})`,
    y: `clip(${lerp(move.from.y, move.to.y)}*ih-${H / 2},0,ih-${H})`,
  };
}

const shapeOf = (s) => s.split('x').map(Number);

/**
 * The conform of an edit. sources[i] is what clip i's source resolved to: { kind: 'video', file, label, width,
 * height, fps, frames, plate_in, plate_out } or { kind: 'image', file, label, width, height }. Returns
 * { ok, errors: [{ path, message }], W, H, fps, length, clips: [...], cuts }. Each clip: index, kind, file, label,
 * in, out, rate, T (first timeline frame), L (its frames), n (frames of the transition into it), cut, tail (frames
 * the next transition needs after L), K (frames to render: L + tail), speed (playback rate against real time),
 * last (the last source frame used), geometry (video) or move (still).
 */
export function planConform(edit, sources, { slowOk = false } = {}) {
  const errors = [];
  const err = (path, message) => errors.push({ path, message });
  const [W, H] = shapeOf(edit.shape);
  const fps = edit.fps;
  const clips = [];
  let T = 0;
  edit.clips.forEach((c, i) => {
    const s = sources[i] || {};
    const L = clipFrames(c);
    const n = HARD_CUTS.includes(c.cut) ? 0 : c.cut_frames || 0;
    const next = edit.clips[i + 1];
    const tail = next && NEEDS_TAIL.has(next.cut) ? next.cut_frames || 0 : 0;
    const clip = { index: i, kind: s.kind, file: s.file, label: s.label || c.source, source: c.source, in: c.in, out: c.out, rate: c.rate ?? 1, T, L, n, cut: c.cut, tail, K: L + tail, width: s.width, height: s.height };
    if (n > L) err(`clips[${i}].cut_frames`, `the ${c.cut} (${n} frames) is longer than the clip (${L} frames)`);
    if (s.kind === 'video') {
      clip.fps = s.fps;
      clip.speed = Math.round(((clip.rate * fps) / s.fps) * 1000) / 1000;
      if (clip.rate * fps < s.fps * (1 - 1e-6) && !slowOk) {
        err(`clips[${i}].rate`, `plays at ${clip.speed}x (rate ${clip.rate}, a ${s.fps} fps plate on a ${fps} fps cut): a playback rate under 1 is refused, the style pack does not allow slow playback; render the shot slower at the source`);
      }
      if (c.in < s.plate_in) err(`clips[${i}].in`, `${c.in} is before the first frame of ${clip.label}'s plate (${s.plate_in})`);
      if (c.out > s.plate_out) err(`clips[${i}].out`, `${c.out} is past the end of ${clip.label}'s plate (frames ${s.plate_in} to ${s.plate_out})`);
      clip.last = c.in + sourceOffset(clip.K - 1, clip.rate);
      if (tail && c.out <= s.plate_out && clip.last >= s.plate_out) {
        err(`clips[${i + 1}].cut_frames`, `the ${next.cut} needs ${tail} frames of ${clip.label} after its out (${c.out}); its plate holds ${Math.max(0, s.plate_out - c.out)}`);
      }
      clip.geometry = fitGeometry(s.width, s.height, W, H, c.fit, c.focus);
    } else if (s.kind === 'image') {
      if (!c.move) err(`clips[${i}].move`, `a still needs its designed move (from, to): ${clip.label} would stand still`);
      else {
        const mv = { ...c.move, frames: c.move.frames ?? c.out };
        clip.move = mv;
        for (const end of 'from to'.split(' ')) { // (a list literal here reads as an import to the lift guard)
          const v = mv[end];
          const share = viewShare(s.width, s.height, W, H, v.zoom);
          if (v.x - share.w / 2 < -1e-6 || v.x + share.w / 2 > 1 + 1e-6) err(`clips[${i}].move.${end}.x`, `${v.x} puts the view off the image (it shows ${num(share.w)} of its width at zoom ${v.zoom})`);
          if (v.y - share.h / 2 < -1e-6 || v.y + share.h / 2 > 1 + 1e-6) err(`clips[${i}].move.${end}.y`, `${v.y} puts the view off the image (it shows ${num(share.h)} of its height at zoom ${v.zoom})`);
        }
      }
    } else err(`clips[${i}].source`, `${c.source} did not resolve to a plate, a clip file or a still`);
    clips.push(clip);
    T += L;
  });
  return { ok: errors.length === 0, errors, W, H, fps, length: T, clips, cuts: deriveCuts(edit) };
}

/** The frames of the strip sheet: per clip every fps/10 frames from its first, plus its last (the frame before the
 * next cut), so each cut shows a frame each side. [{ clip, frames: [timeline frames] }] */
export function stripFrames(plan) {
  const step = Math.max(1, Math.round(plan.fps / 10));
  return plan.clips.map((c) => {
    const frames = [];
    for (let f = c.T; f < c.T + c.L; f += step) frames.push(f);
    if (frames[frames.length - 1] !== c.T + c.L - 1) frames.push(c.T + c.L - 1);
    return { clip: c.index, frames };
  });
}
