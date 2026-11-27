// Pure logic of the reel motion engine (P2-119; harness/bin/motion.mjs is the CLI, harness/cine/compose.mjs renders,
// harness/motion/ is the Remotion composition, .claude/agents/editor.md writes the edit.json it reads). No node or
// browser imports: the composition bundles this file too (and harness/cine/grade.mjs, pure). Tested in motion_lib.test.mjs.
//
// edit.json (one per reel, harness/reports/reels/<date>/edit.json):
// { date, duration_s, fps (60), bpm, offset_s (0: the time of beat 0), preset: "simple" | "dark_collage",
//   grade: { lut: "clean" | "crime" | null, vignette (0..1) } (over the preset's), music: null | path,
//   bed_rise, bed_hit (times of the placeholder bed's riser and impact),
//   plates: { <id>: { shot: <plate shot id>, build: null | <sha> } },
//   cutouts: { <id>: { plate: <plate id>, matte: <matte id>, at_s, choke_px (1), min_share (0.03) } },
//   layers: [ { id, type, from, to, z, ...type fields, keys: [ { t, x, y, size, scale, rot, opacity, reveal, ease } ],
//               step_fps, boil, depth, land: { ...overrides for the 16:9 cut } } ],
//   cuts: [ { at, type, why } ] }
// The engine has no default format or mood (REELS.md "Variety rule", "Mood variety"): a reel is whatever layers its
// edit lists. Presets only set the grade: "simple" (bright progress reels: a clean gentle contrast, no vignette) and
// "dark_collage" (key art and story reels: the crime LUT, deeper vignette); the graphics are the edit's own layers.
// Times (from, to, key t, cut at) are seconds (a number) or beats ("b6", "b6.5"). Positions x, y are fractions of the
// frame (layer centre); size is a fraction of the frame's short side (1080 px in both cuts).
// Layer types: plate (live footage at 1x, cover fit; `start_s`, `tint`, `halftone`, `look` {contrast, saturate,
// brightness}, `tear` {dir, seed, tilt} with the `reveal` key; no playback rate and no scale keys: REELS.md "No
// playback under 1x and no digital zoom creep", a slower or closer shot is rendered so in the game), cutout (a game
// render cut out by its matte: clean edge, no outline, border or shadow), art (an image: the owner's art or a marked
// placeholder, keyed, no outline, border or shadow), paper (a torn paper piece: colour, halftone, optional
// image inside), tear (the next plate revealed behind a torn paper edge that travels across the frame), flash (an
// impact frame), texture (grain, halftone, cracks over everything), location (the owner's location title),
// subtitle (one line of at most SUBTITLE_MAX characters in a translucent black box), title (a text title layer).
// Stop motion is opt-in: a layer steps only with its own `step_fps` and boils only with its own `boil`.
import { LUT_NAMES } from '../cine/grade.mjs';

export const TYPES = ['plate', 'cutout', 'art', 'paper', 'tear', 'flash', 'texture', 'location', 'subtitle', 'title'];
export const EASES = ['linear', 'in', 'out', 'inout', 'back', 'snap', 'hold'];
/** The longest subtitle line (REELS.md "Text rules": at most one short line on screen, at most 42 characters). */
export const SUBTITLE_MAX = 42;

/** Seconds of a time value: a number of seconds or a beat "b<n>" on the edit's grid. */
export function toSec(edit, v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const m = v.trim().match(/^b(-?\d+(?:\.\d+)?)$/);
    if (m) return beatTime(edit, Number(m[1]));
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  throw new Error(`not a time: ${JSON.stringify(v)} (seconds or "b<beat>")`);
}

export function beatLen(edit) { return 60 / Number(edit.bpm || 120); }
export function beatTime(edit, b) { return Number(edit.offset_s || 0) + b * beatLen(edit); }

/** Every beat time within the reel (the beat markers of the timeline). */
export function beatGrid(edit) {
  const out = [];
  const d = Number(edit.duration_s);
  for (let b = 0; beatTime(edit, b) <= d + 1e-9; b++) out.push(Math.round(beatTime(edit, b) * 1e6) / 1e6);
  return out;
}

/** Easing of u (0..1). back overshoots and settles (a piece landing), snap and hold jump at the end. */
export function ease(name, u) {
  const x = Math.min(1, Math.max(0, u));
  switch (name || 'linear') {
    case 'in': return x * x * x;
    case 'out': return 1 - (1 - x) ** 3;
    case 'inout': return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
    case 'back': { const c1 = 1.9; const c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; }
    case 'snap': return x < 1 ? 0 : 1;
    case 'hold': return x < 1 ? 0 : 1;
    default: return x;
  }
}

export const KEY_DEFAULTS = { x: 0.5, y: 0.5, size: 1, scale: 1, rot: 0, opacity: 1, reveal: 0, blur: 0, dim: 0 };

/**
 * The layer's animated properties at time t (s). keys: [{t, ...props, ease}] sorted by t (seconds already resolved);
 * a property not in a key keeps the last value set. The ease of a key shapes the move into it. step_fps (stop motion)
 * samples the motion on its own coarse clock (8 to 12 fps) so graphics step against 60 fps footage.
 */
export function sampleKeys(keys, t, { stepFps = 0 } = {}) {
  const tt = stepFps > 0 ? Math.floor(t * stepFps + 1e-6) / stepFps : t;
  const ks = keys || [];
  const out = { ...KEY_DEFAULTS };
  if (!ks.length) return out;
  // fill each key with the values carried from earlier keys
  const filled = [];
  let carry = { ...KEY_DEFAULTS };
  for (const k of ks) { carry = { ...carry, ...stripMeta(k) }; filled.push({ t: k.t, ease: k.ease, v: carry }); }
  if (tt <= filled[0].t) return { ...filled[0].v };
  for (let i = 1; i < filled.length; i++) {
    const a = filled[i - 1]; const b = filled[i];
    if (tt <= b.t) {
      const u = b.t > a.t ? (tt - a.t) / (b.t - a.t) : 1;
      const e = ease(b.ease, u);
      const v = {};
      for (const p of Object.keys(b.v)) {
        const x0 = Number(a.v[p]); const x1 = Number(b.v[p]);
        v[p] = Number.isFinite(x0) && Number.isFinite(x1) ? x0 + (x1 - x0) * e : b.v[p];
      }
      return v;
    }
  }
  return { ...filled.at(-1).v };
}

function stripMeta(k) { const { t: _t, ease: _e, ...rest } = k; return rest; }

/** A small deterministic random in [0, 1) from integers (stop-motion boil, torn edges, grain seeds). */
export function hash01(...n) {
  let h = 2166136261;
  for (const x of n) { h ^= Math.floor(x) + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  return ((h >>> 0) % 100000) / 100000;
}

/** The stop-motion boil of a layer: a small offset and turn that changes on each step of its coarse clock. */
export function boil(id, t, stepFps, amount) {
  if (!amount || !stepFps) return { dx: 0, dy: 0, drot: 0 };
  const step = Math.floor(t * stepFps + 1e-6);
  const s = strSeed(id);
  return { dx: (hash01(s, step, 1) - 0.5) * 2 * amount, dy: (hash01(s, step, 2) - 0.5) * 2 * amount, drot: (hash01(s, step, 3) - 0.5) * 2 * amount * 60 };
}

export function strSeed(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/**
 * A torn edge: points along a line across a w x h frame at position p (0..1 of the travel), with jags. dir "right"
 * travels left to right (a vertical edge), "down" top to bottom; tilt (fraction of the frame) slants it. Returns
 * the polygon of the revealed side (the area the edge has passed) in pixels.
 */
export function tornReveal(w, h, p, { dir = 'right', seed = 1, jag = 0.025, tilt = 0.12, steps = 40 } = {}) {
  const vertical = dir === 'right' || dir === 'left';
  const span = vertical ? w : h;
  const len = vertical ? h : w;
  const margin = (jag + Math.abs(tilt)) * span;
  const c = -margin + p * (span + 2 * margin);
  const edge = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const j = (hash01(seed, i) - 0.5) * 2 * jag * span + (hash01(seed, i, 7) - 0.5) * jag * span * 0.6;
    const off = c + (u - 0.5) * tilt * span + j;
    edge.push(vertical ? [off, u * len] : [u * len, off]);
  }
  if (dir === 'right') return [[-10, -10], ...edge.map(([x, y], i) => [x, i === 0 ? -10 : i === steps ? h + 10 : y]), [-10, h + 10]];
  if (dir === 'left') return [[w + 10, -10], ...edge.map(([x, y], i) => [w - x, i === 0 ? -10 : i === steps ? h + 10 : y]), [w + 10, h + 10]];
  if (dir === 'down') return [[-10, -10], ...edge.map(([x, y], i) => [i === 0 ? -10 : i === steps ? w + 10 : x, y]), [w + 10, -10]];
  return [[-10, h + 10], ...edge.map(([x, y], i) => [i === 0 ? -10 : i === steps ? w + 10 : x, h - y]), [w + 10, h + 10]];
}

/** The outline of a torn paper piece of pw x ph px centred on 0, 0, as an SVG path (jagged on every side). */
export function tornRect(pw, ph, seed = 1, jag = 6) {
  const pts = [];
  const side = (x0, y0, x1, y1, n, k) => {
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const nx = -(y1 - y0); const ny = x1 - x0; const nl = Math.hypot(nx, ny) || 1;
      const j = (hash01(seed, k, i) - 0.5) * 2 * jag;
      pts.push([x0 + (x1 - x0) * u + (nx / nl) * j, y0 + (y1 - y0) * u + (ny / nl) * j]);
    }
  };
  const hw = pw / 2; const hh = ph / 2;
  const nH = Math.max(6, Math.round(pw / 18)); const nV = Math.max(6, Math.round(ph / 18));
  side(-hw, -hh, hw, -hh, nH, 1); side(hw, -hh, hw, hh, nV, 2); side(hw, hh, -hw, hh, nH, 3); side(-hw, hh, -hw, -hh, nV, 4);
  return `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;
}

/**
 * The owner's locked text system (CINEMATOGRAPHY.md "Text style", "Sizes", "Placement") for a w x h frame. Vertical
 * 1080x1920 uses the owner's numbers exactly; the 16:9 cut (no app UI over it) keeps the sizes and margins.
 */
export function textSystem(w, h) {
  const vertical = h > w;
  return {
    colour: '#F2EFE9',
    location: {
      right: vertical ? 990 : w - 110, top: vertical ? 270 : 96,
      lines: [{ font: 'Geist', weight: 600, size: 30 }, { font: 'Geist', weight: 500, size: 20 }, { font: 'Geist Mono', weight: 400, size: 18 }],
      gap: [10, 8], vignette: 0.35, vignetteH: h / 3, fadeFrames: 5, holdS: [2, 3],
    },
    subtitle: { font: 'Geist', weight: 500, size: 34, boxTop: vertical ? 1385 : h - 190, padX: 22, padY: 12, box: 'rgba(0,0,0,0.55)' },
    title: { font: 'Geist', weight: 300, size: 46, spacing: 0.62, dim: 0.55 },
  };
}

/**
 * Problems with an edit.json: { errors, warnings }. plateIds: the plates that exist (null skips the check);
 * plateSeconds: { <plate id>: length in s } (optional): a plate layer that plays past the end of its plate is an error
 * (at 1x there is nothing to stretch it with: render the shot longer).
 */
export function validateEdit(edit, plateIds = null, plateSeconds = null) {
  const errors = []; const warnings = [];
  if (!edit || typeof edit !== 'object') return { errors: ['edit.json must be an object'], warnings };
  if (!(Number(edit.duration_s) > 0)) errors.push('duration_s must be above 0');
  if (!(Number(edit.bpm) > 0)) errors.push('bpm must be above 0 (cuts and moves land on its beat grid)');
  if (!Array.isArray(edit.layers) || !edit.layers.length) errors.push('layers must be a list');
  if (edit.preset !== undefined && !PRESETS[edit.preset]) errors.push(`unknown preset ${edit.preset} (${Object.keys(PRESETS).join(', ')})`);
  if (edit.grade?.lut && !LUT_NAMES.includes(edit.grade.lut)) errors.push(`unknown grade lut ${edit.grade.lut} (${LUT_NAMES.join(', ')})`);
  const ids = new Set();
  for (const [i, L] of (edit.layers || []).entries()) {
    const id = L?.id || `#${i}`;
    if (ids.has(id)) errors.push(`layer ${id}: duplicate id`);
    ids.add(id);
    if (!TYPES.includes(L?.type)) { errors.push(`layer ${id}: unknown type ${L?.type} (${TYPES.join(', ')})`); continue; }
    let from; let to;
    try { from = toSec(edit, L.from ?? 0); to = toSec(edit, L.to ?? edit.duration_s); } catch (e) { errors.push(`layer ${id}: ${e.message}`); continue; }
    if (!(to > from)) errors.push(`layer ${id}: to must be after from`);
    let last = -Infinity;
    for (const k of L.keys || []) {
      let t;
      try { t = toSec(edit, k.t); } catch (e) { errors.push(`layer ${id}: key ${e.message}`); continue; }
      if (t < last) errors.push(`layer ${id}: keys must be in time order`);
      last = t;
      if (k.ease && !EASES.includes(k.ease)) errors.push(`layer ${id}: unknown ease ${k.ease}`);
    }
    if ((L.type === 'plate' || L.type === 'tear') && plateIds && !plateIds.includes(L.plate)) errors.push(`layer ${id}: no plate ${L.plate}`);
    const plateS = (L.type === 'plate' || L.type === 'tear') && plateSeconds ? plateSeconds[L.plate] : undefined;
    if (plateS !== undefined && Number(L.start_s || 0) + (to - from) > plateS + 1 / 60 + 1e-9) {
      errors.push(`layer ${id}: plays ${(Number(L.start_s || 0) + to - from).toFixed(2)} s of plate ${L.plate}, which is ${plateS.toFixed(2)} s long (render the shot longer)`);
    }
    if (L.type === 'cutout' && !(edit.cutouts || {})[L.cutout]) errors.push(`layer ${id}: no cutout ${L.cutout} in cutouts`);
    if (L.type === 'location' && (!Array.isArray(L.lines) || !L.lines.length)) errors.push(`layer ${id}: a location title needs lines`);
    if (L.type === 'location' && to - from > 3.05) warnings.push(`layer ${id}: a location title holds 2 to 3 s (owner)`);
    if (L.type === 'subtitle') {
      const text = String(L.text || '');
      if (/[\r\n]/.test(text)) errors.push(`layer ${id}: a subtitle is one line (owner)`);
      if ([...text].length > SUBTITLE_MAX) errors.push(`layer ${id}: a subtitle is at most ${SUBTITLE_MAX} characters, this one is ${[...text].length}`);
    }
    if ((L.type === 'plate' || L.type === 'tear') && L.rate !== undefined && Number(L.rate) !== 1) {
      errors.push(`layer ${id}: plates play at 1x (no slow playback: a slower shot is rendered slower in the game)`);
    }
    if ((L.type === 'plate' || L.type === 'tear') && [...(L.keys || []), ...(L.land?.keys || [])].some((k) => k.scale !== undefined && Number(k.scale) !== 1)) {
      errors.push(`layer ${id}: no scale keys on a plate (no digital zoom creep: a closer shot is rendered closer in the game)`);
    }
    if (L.type === 'title' && /^\s*kalesh\s*$/i.test(String(L.text || ''))) warnings.push(`layer ${id}: KALESH is never typed: the end card is the owner's wordmark as an art layer (REELS.md)`);
    if (['location', 'subtitle', 'title'].includes(L.type) && L.step_fps) errors.push(`layer ${id}: text never steps (titles appear whole)`);
  }
  if (Number.isFinite(Number(edit.duration_s)) && Number(edit.bpm) > 0) {
    for (const c of edit.cuts || []) {
      let t;
      try { t = toSec(edit, c.at); } catch (e) { errors.push(`cut: ${e.message}`); continue; }
      const b = (t - Number(edit.offset_s || 0)) / beatLen(edit);
      if (Math.abs(b - Math.round(b * 2) / 2) > 0.02) warnings.push(`cut at ${t.toFixed(3)} s is off the half-beat grid`);
    }
  }
  return { errors, warnings };
}

export const PRESETS = {
  simple: { grade: { lut: 'clean', vignette: 0 } },
  dark_collage: { grade: { lut: 'crime', vignette: 0.45 } },
};

/** Resolves every time in the edit to seconds (layers' from, to and key t; cuts' at). */
export function resolveEdit(edit) {
  const pre = PRESETS[edit.preset] || PRESETS.simple;
  const r = { ...edit, fps: Number(edit.fps || 60), offset_s: Number(edit.offset_s || 0), grade: { ...pre.grade, ...(edit.grade || {}) } };
  r.layers = (edit.layers || []).map((L, i) => ({
    z: i, ...L,
    from: toSec(edit, L.from ?? 0), to: toSec(edit, L.to ?? edit.duration_s),
    keys: (L.keys || []).map((k) => ({ ...k, t: toSec(edit, k.t) })),
    land: L.land ? { ...L.land, keys: L.land.keys ? L.land.keys.map((k) => ({ ...k, t: toSec(edit, k.t) })) : undefined } : undefined,
  }));
  r.cuts = (edit.cuts || []).map((c) => ({ ...c, at: toSec(edit, c.at) }));
  r.beats = beatGrid(edit);
  return r;
}

/** The layer as seen by one cut: the 16:9 cut merges the layer's `land` overrides. */
export function forOrientation(L, landscape) {
  if (!landscape || !L.land) return L;
  return { ...L, ...L.land, keys: L.land.keys || L.keys };
}

/** Times of the contact sheet: every `every` s plus every cut. */
export function sheetTimes(duration, cuts = [], every = 0.25, fps = 60) {
  const set = new Map();
  for (let t = 0; t < duration - 1e-9; t += every) set.set(Math.round(t * fps), 'grid');
  for (const c of cuts) { const f = Math.min(Math.round(duration * fps) - 1, Math.round(c.at * fps)); set.set(f, `cut ${c.type || ''}`.trim()); }
  return [...set.entries()].sort((a, b) => a[0] - b[0]).map(([frame, label]) => ({ frame, t: frame / fps, label }));
}

/**
 * The placeholder music bed (until the owner's Indian tracks arrive, REELS.md "Music palette"): a dark half-time pulse
 * on the edit's grid. A sub kick on beats 1 and 3 of each bar, a dry clap on 3, ticking hats, a low drone on D with a
 * flat-second (E flat) rub, a dhol-like low hit on the off-beats of every second bar, a riser into `riseTo` and an
 * impact with a long tail at `hitAt` (both seconds, optional). Returns mono Float32 samples at `rate`.
 */
export function placeholderBed({ duration_s, bpm, offset_s = 0, rate = 48000, hitAt = null, riseFrom = null, quietUntil = 0 }) {
  const n = Math.round(duration_s * rate);
  const out = new Float32Array(n);
  const beat = 60 / bpm;
  const add = (t0, len, fn, gain) => {
    const a = Math.max(0, Math.round(t0 * rate)); const b = Math.min(n, Math.round((t0 + len) * rate));
    for (let i = a; i < b; i++) out[i] += gain * fn((i - a) / rate);
  };
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  const kick = (t) => Math.sin(2 * Math.PI * (45 * t + 90 * (1 - Math.exp(-t * 28)) / 28)) * Math.exp(-t * 7);
  const clap = (t) => rnd() * Math.exp(-t * 30) * (t < 0.012 ? 0.6 : 1);
  const hat = (t) => rnd() * Math.exp(-t * 90);
  const dhol = (t) => Math.sin(2 * Math.PI * (95 * t + 60 * (1 - Math.exp(-t * 20)) / 20)) * Math.exp(-t * 11) + 0.25 * rnd() * Math.exp(-t * 60);
  const end = hitAt ?? duration_s;
  for (let b = 0; offset_s + b * beat < duration_s; b++) {
    const t = offset_s + b * beat;
    if (t < quietUntil || t >= end - 1e-6) continue;
    const inBar = b % 4;
    if (inBar === 0 || inBar === 2) add(t, 0.6, kick, 0.9);
    if (inBar === 2) add(t, 0.25, clap, 0.25);
    for (let k = 0; k < 2; k++) add(t + k * beat / 2, 0.05, hat, k ? 0.05 : 0.035);
    if (Math.floor(b / 4) % 2 === 1 && (inBar === 1 || inBar === 3)) add(t + beat / 2, 0.4, dhol, 0.45);
  }
  // drone: D1 + D2 with a slow E flat rub, swelling in
  const f = 36.71;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    if (hitAt !== null && t >= hitAt) break;
    const sw = Math.min(1, t / 1.5);
    const rub = 0.5 + 0.5 * Math.sin(2 * Math.PI * t / (beat * 8));
    out[i] += sw * (0.16 * Math.sin(2 * Math.PI * f * t) + 0.1 * Math.sin(2 * Math.PI * 2 * f * t + 0.3) + 0.05 * rub * Math.sin(2 * Math.PI * f * 2 * 1.0595 * t));
  }
  if (riseFrom !== null && hitAt !== null && hitAt > riseFrom) {
    add(riseFrom, hitAt - riseFrom, (t) => { const u = t / (hitAt - riseFrom); return rnd() * u * u * 0.6 + Math.sin(2 * Math.PI * (200 + 900 * u * u) * t) * u * 0.15; }, 0.5);
  }
  if (hitAt !== null) {
    add(hitAt, 3.5, (t) => Math.sin(2 * Math.PI * (38 * t + 70 * (1 - Math.exp(-t * 9)) / 9)) * Math.exp(-t * 1.3) + rnd() * Math.exp(-t * 14) * 0.5, 1.0);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = peak > 0 ? 0.7 / peak : 1;
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g * 1.2) * 0.85;
  return out;
}

/** 16-bit PCM WAV bytes of mono samples, written as stereo. */
export function wavBytes(samples, rate = 48000) {
  const n = samples.length;
  const buf = new Uint8Array(44 + n * 4);
  const dv = new DataView(buf.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i])) * 32767 | 0;
    dv.setInt16(44 + i * 4, v, true); dv.setInt16(46 + i * 4, v, true);
  }
  return buf;
}

/**
 * How still the reel is: the share of frames where nothing in the picture moves by more than `thresh` (mean absolute
 * difference to the previous frame, 0..255 on a small grey thumbnail). diffs: per-frame differences. Also the longest
 * still run in frames. A slideshow has long still runs; motion design has none over a few frames.
 */
export function stillness(diffs, thresh = 0.6) {
  let still = 0; let run = 0; let longest = 0;
  for (const d of diffs) {
    if (d < thresh) { still++; run++; longest = Math.max(longest, run); } else run = 0;
  }
  return { stillShare: diffs.length ? still / diffs.length : 0, longestStillFrames: longest };
}
