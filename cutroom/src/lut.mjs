// The grade maths of the finish (pure: no node imports, so a browser bundle may take it too).
//   gradeColor(rgb, grade)          one colour through a look's grade: the reference the baked LUT and the tests use
//   withTrim(grade, trim)           a clip's grade: the look's grade with its per-clip trim on top
//   parseCube(text) / sampleCube    a 3D .cube file and its trilinear sample
//   cubeText(fn, size, title)       any colour function as .cube text (red fastest, the .cube order)
//   bakeLut(grade, { lut, size })   the grade and the look's own LUT after it, as one .cube for ffmpeg's lut3d
//   letterboxBars(W, H, ratio)      the bar height of a letterbox, or the reason it cannot be drawn
//   grainStrength / vignetteAngle   a look's grain amount and vignette (0..1) as ffmpeg's numbers
// Order of the grade on a colour in 0..1 (sRGB coded): exposure and white balance in linear light (exposure in
// stops; temperature +1 is red up and blue down half a stop each; tint +1 is green down half a stop, toward
// magenta), back to sRGB code, then lift, gain and gamma per channel (v = gain * (v + lift * (1 - v)), then
// v^(1/gamma)), contrast about mid grey (the code of 18 percent grey), saturation against Rec.709 luma, clamp to
// 0..1, and last the look's own LUT. A trim adds its exposure, temperature and tint and multiplies its contrast
// and saturation.

/** The keys of a grade and the neutral grade (it changes nothing). */
export const NEUTRAL = Object.freeze({ exposure: 0, contrast: 1, saturation: 1, temperature: 0, tint: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] });
export const GRADE_KEYS = Object.keys(NEUTRAL);
/** The keys a per-clip trim may set. */
export const TRIM_KEYS = ['exposure', 'contrast', 'saturation', 'temperature', 'tint'];
/** The contrast pivot: the sRGB code of 18 percent grey. */
export const PIVOT = 0.4613561;
/** Stops of red and blue (temperature) or green (tint) at +-1. */
export const WB_STOPS = 0.5;
/** The size of a baked LUT: 65 points a side (tetrahedral in ffmpeg); 33 is off by up to 2 of 255 near a clip. */
export const BAKE_SIZE = 65;
const LUMA = [0.2126, 0.7152, 0.0722];

export const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linearToSrgb = (l) => (l <= 0.0031308 ? 12.92 * Math.max(0, l) : 1.055 * l ** (1 / 2.4) - 0.055);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A full grade from a partial one: missing keys are neutral. */
export const fullGrade = (g = {}) => ({ ...NEUTRAL, ...g, lift: g.lift || NEUTRAL.lift, gamma: g.gamma || NEUTRAL.gamma, gain: g.gain || NEUTRAL.gain });

/** A clip's grade: the look's grade with a trim on top (exposure, temperature, tint add; contrast, saturation multiply). */
export function withTrim(grade, trim = null) {
  const g = fullGrade(grade);
  if (!trim) return g;
  return {
    ...g,
    exposure: g.exposure + (trim.exposure ?? 0),
    temperature: g.temperature + (trim.temperature ?? 0),
    tint: g.tint + (trim.tint ?? 0),
    contrast: g.contrast * (trim.contrast ?? 1),
    saturation: g.saturation * (trim.saturation ?? 1),
  };
}

/** One colour [r, g, b] in 0..1 through a grade (no LUT): [r, g, b] in 0..1. */
export function gradeColor(rgb, grade) {
  const g = fullGrade(grade);
  const ev = 2 ** g.exposure;
  const wb = [2 ** (WB_STOPS * g.temperature), 2 ** (-WB_STOPS * g.tint), 2 ** (-WB_STOPS * g.temperature)];
  const v = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    let x = linearToSrgb(srgbToLinear(rgb[c]) * ev * wb[c]);
    x = g.gain[c] * (x + g.lift[c] * (1 - x));
    x = Math.max(0, x) ** (1 / g.gamma[c]);
    v[c] = (x - PIVOT) * g.contrast + PIVOT;
  }
  const L = LUMA[0] * v[0] + LUMA[1] * v[1] + LUMA[2] * v[2];
  return v.map((x) => clamp01(L + (x - L) * g.saturation));
}

/**
 * A .cube file's text as { size, title, min, max, data } (data: Float32Array, red fastest). Throws with the line on
 * anything it cannot read: a 1D LUT, a count that is not size^3, a row that is not three numbers.
 */
export function parseCube(text) {
  let size = 0, title = '';
  let min = [0, 0, 0], max = [1, 1, 1];
  const rows = [];
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.startsWith('#')) continue;
    const [key, ...rest] = l.split(/\s+/);
    if (key === 'TITLE') { title = l.slice(5).trim().replace(/^"|"$/g, ''); continue; }
    if (key === 'LUT_3D_SIZE') { size = Number(rest[0]); continue; }
    if (key === 'LUT_1D_SIZE') throw new Error(`cube: line ${i + 1} is a 1D LUT; a look takes a 3D LUT`);
    if (key === 'DOMAIN_MIN' || key === 'DOMAIN_MAX') { const d = rest.map(Number); if (key === 'DOMAIN_MIN') min = d; else max = d; continue; }
    const n = l.split(/\s+/).map(Number);
    if (n.length !== 3 || n.some((x) => !Number.isFinite(x))) throw new Error(`cube: line ${i + 1} is not three numbers: ${l.slice(0, 40)}`);
    rows.push(n);
  }
  if (!(size >= 2 && size <= 256 && Number.isInteger(size))) throw new Error(`cube: LUT_3D_SIZE must be 2 to 256, got ${size || 'none'}`);
  if (rows.length !== size ** 3) throw new Error(`cube: ${rows.length} rows, LUT_3D_SIZE ${size} needs ${size ** 3}`);
  const data = new Float32Array(rows.length * 3);
  rows.forEach((r, k) => { data[k * 3] = r[0]; data[k * 3 + 1] = r[1]; data[k * 3 + 2] = r[2]; });
  return { size, title, min, max, data };
}

/** A colour through a parsed cube, trilinear. */
export function sampleCube(cube, rgb) {
  const { size: n, data, min, max } = cube;
  const p = [0, 1, 2].map((c) => clamp01((rgb[c] - min[c]) / (max[c] - min[c])) * (n - 1));
  const i0 = p.map((x) => Math.min(n - 2, Math.floor(x)));
  const f = p.map((x, c) => x - i0[c]);
  const out = [0, 0, 0];
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const w = (dx ? f[0] : 1 - f[0]) * (dy ? f[1] : 1 - f[1]) * (dz ? f[2] : 1 - f[2]);
    if (!w) continue;
    const o = (((i0[2] + dz) * n + (i0[1] + dy)) * n + (i0[0] + dx)) * 3;
    out[0] += w * data[o]; out[1] += w * data[o + 1]; out[2] += w * data[o + 2];
  }
  return out;
}

/** Any colour function fn([r, g, b]) -> [r, g, b] (0..1) as .cube text of size points a side. */
export function cubeText(fn, size = BAKE_SIZE, title = 'cutroom') {
  const lines = [`TITLE "${title}"`, `LUT_3D_SIZE ${size}`];
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    const o = fn([r / (size - 1), g / (size - 1), b / (size - 1)]);
    lines.push(o.map((x) => clamp01(x).toFixed(5)).join(' '));
  }
  return `${lines.join('\n')}\n`;
}

/** A grade, then the look's own LUT (a parsed cube, or null), as one .cube text. */
export function bakeLut(grade, { lut = null, size = BAKE_SIZE, title = 'cutroom grade' } = {}) {
  const g = fullGrade(grade);
  return cubeText((rgb) => { const v = gradeColor(rgb, g); return lut ? sampleCube(lut, v) : v; }, size, title);
}

/**
 * The bars of a letterbox `ratio` (width over height) inside a W x H frame: { bar, active } in pixels, each bar
 * rounded to the nearest pixel. { error } when the ratio is not wider than the frame (that would be a pillarbox).
 */
export function letterboxBars(W, H, ratio) {
  if (!(ratio > 0)) return { error: `letterbox must be a ratio over 0, got ${ratio}` };
  if (ratio <= W / H + 1e-9) return { error: `letterbox ${ratio} is not wider than the ${W}x${H} frame (${Math.round((W / H) * 1000) / 1000}): nothing to draw` };
  const bar = Math.round((H - W / ratio) / 2);
  return { bar, active: H - 2 * bar };
}

/** ffmpeg noise strength (0..100) of a grain amount 0..1; 0 means no grain filter at all. */
export const grainStrength = (amount) => Math.max(0, Math.min(100, Math.round((amount || 0) * 40)));
/** ffmpeg vignette angle (radians) of a vignette amount 0..1 (1 is a quarter turn, the strongest). */
export const vignetteAngle = (amount) => Math.round((amount || 0) * (Math.PI / 4) * 10000) / 10000;
