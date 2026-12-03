// P2-831: the pure parts of the light calibration tool (tools/look/light_cal.mjs): where the look-dev stage puts its
// grey ball, chart and floor sample, the camera projection that finds them in a shot, the sRGB maths, the chart
// patches to read and the readings beside their targets. No game, no files written; unit tested in light_cal.test.mjs.

export const USAGE = `node tools/look/light_cal.mjs [options]

Reads the light on the look-dev stage (scene lookdev, game/scenes/lookdev/) at 12:00 in the sun and in open shade,
with the light calibration (game/render/light_cal.gd, game arg --light-cal=on, data game/data/light_cal.json) off and
on, in one game run (shoot.mjs, the heavy lock): the grey ball's sunlit and shade sides, the grey floor in sun and in
open shade, and the 24 patch chart. Prints each reading beside its target, the sun to shade ratio beside the dated
Delhi photos' ratio (the photo boxes in game/data/light_cal.json), and the chart's neutral and skin patches beside
their published values with the offset the tonemap adds. Shots: harness/reports/shots/lightcal_<set>_<light>_<view>.png.

  --sweep <json>   extra gain sets to read in the same run (at most 2), as [{"label":"a","sun":0.8,"fill":1.2,
                   "exposure":0.7,"sun_white":0.5,"fill_neutral":0.5}, ...]; keys left out keep the data's
  --read-only      no game run: read the shots already taken (the last run's poses in harness/reports/lightcal/poses.json)
  --help           this text`;

/** The air mixes (P2-833, light_cal.gd AIR_MIXES) a --sweep set may carry beside the gains. */
export const AIR_MIX_KEYS = ['sky_share', 'bounce', 'sky_haze', 'fog_cool', 'haze_floor'];
/** Every key a --sweep set may carry (light_cal.gd KEYS, MIXES, AIR_MIXES, AIR_GAINS). */
export const SWEEP_KEYS = ['sun', 'fill', 'exposure', 'sky', 'sun_white', 'fill_neutral', ...AIR_MIX_KEYS, 'fog_energy', 'haze_scale_m'];

// argv (after the script) -> {ok, sweep, readOnly, help} or {ok: false, error}
export function parseLightCalArgs(argv) {
  const o = { ok: true, sweep: [], readOnly: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help') o.help = true;
    else if (a === '--read-only') o.readOnly = true;
    else if (a === '--sweep' || a.startsWith('--sweep=')) {
      const v = a.startsWith('--sweep=') ? a.slice(8) : argv[++i];
      if (!v) return { ok: false, error: '--sweep needs a JSON list' };
      let s;
      try { s = JSON.parse(v); } catch { return { ok: false, error: '--sweep is not JSON' }; }
      const badGain = (g) => ['sun', 'fill', 'exposure', 'sky', 'fog_energy', 'haze_scale_m'].some((k) => g[k] !== undefined && !(Number(g[k]) > 0));
      const badMix = (g) => ['sun_white', 'fill_neutral', ...AIR_MIX_KEYS].some((k) => g[k] !== undefined && !(Number(g[k]) >= 0 && Number(g[k]) <= 1));
      if (!Array.isArray(s) || s.some((g) => !g || typeof g.label !== 'string' || !/^[a-z0-9_]+$/.test(g.label) || badGain(g) || badMix(g))) {
        return { ok: false, error: '--sweep: each set is {label (a to z, 0 to 9, _), sun, fill, exposure, sky (numbers above 0), sun_white, fill_neutral (0 to 1), and the P2-833 air keys}' };
      }
      o.sweep = s;
    } else return { ok: false, error: `unknown flag ${a}` };
  }
  return o;
}

// sRGB 0..255 to linear 0..1 and back.
export const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const toSrgb = (l) => { const v = Math.max(0, Math.min(1, l)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
// Relative luminance (linear) of an sRGB triple.
export const lumaLinear = ([r, g, b]) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

// Where the stage (game/scenes/lookdev/lookdev_stage.gd _stage) puts the references of its first stage for an asset
// whose box starts at `boxMinX` (x, m): the grey ball's centre, the chart's centre (its front face, facing south +Z)
// and a floor sample on the bare grey south of the kerb. Mirrors the stage's sums; light_cal.test.mjs checks them.
export const REF_MIN_X = 1.35;
export function refsOf(stage, boxMinX = 0) {
  const top = Number(stage.strip.top);
  const west = Math.min(boxMinX, -REF_MIN_X) - Number(stage.refGap);
  const rz = Number(stage.refZ);
  const y = top + Number(stage.ballY);
  const ballX = west - 0.2 - 0.5 * (Number(stage.ballD) + 0.08);
  return {
    ball: [ballX, y, rz],
    ballR: Number(stage.ballD) / 2,
    chart: [west - 0.8, y, rz + 0.0065],
    floor: [ballX, 0, Number(stage.strip.kerbZ[1]) + 1.6],
  };
}

// The chart's patch centres (world), as lookdev_refs.gd lays them: 4 rows of 6, patch 0.1 m, gap 0.012 m.
export const PATCH_M = 0.1;
export const GAP_M = 0.012;
export function patchCentres(chart) {
  const w = 6 * PATCH_M + 7 * GAP_M;
  const h = 4 * PATCH_M + 5 * GAP_M;
  const out = [];
  for (let i = 0; i < 24; i++) {
    const row = Math.floor(i / 6);
    const col = i % 6;
    out.push([chart[0] - w / 2 + GAP_M + PATCH_M / 2 + col * (PATCH_M + GAP_M), chart[1] + h / 2 - GAP_M - PATCH_M / 2 - row * (PATCH_M + GAP_M), chart[2]]);
  }
  return out;
}

// The published sRGB values of the patches the readout names (lookdev_refs.gd CHART, X-Rite 2014).
export const PATCHES = { dark_skin: [0, [115, 82, 68]], light_skin: [1, [194, 150, 130]], white: [18, [243, 243, 242]], neutral_8: [19, [200, 200, 200]], neutral_65: [20, [160, 160, 160]], neutral_5: [21, [122, 122, 121]], neutral_35: [22, [85, 85, 85]], black: [23, [52, 52, 52]] };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

// A world point in a shot of `w` by `h` pixels taken from pose {pos, target, fov} (Godot Camera3D: vertical fov,
// up +Y): {x, y} pixels from the top left, or null behind the camera.
export function project(p, pose, w, h) {
  const f = norm(sub(pose.target, pose.pos));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const d = sub(p, pose.pos);
  const z = dot(d, f);
  if (z <= 1e-6) return null;
  const k = (h / 2) / Math.tan((pose.fov * Math.PI) / 360);
  return { x: w / 2 + (dot(d, r) / z) * k, y: h / 2 - (dot(d, u) / z) * k, scale: k / z };
}

// The sun as a unit vector toward it from compass azimuth and elevation (stylised.gd sun_vector: east +X, north -Z).
export function sunVector(azDeg, elDeg) {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

// The ratio of two linear readings and its size in stops.
export const ratioOf = (a, b) => ({ ratio: b > 0 ? a / b : null, stops: b > 0 && a > 0 ? Math.log2(a / b) : null });

// The photos' sun to shade ratio: per photo the linear luminance of its sun box over its shade box, then the
// geometric mean of all of them (ratios multiply, so the mean is taken in stops).
export function photoRatio(readings) {
  const rs = readings.filter((x) => x.sun > 0 && x.shade > 0).map((x) => x.sun / x.shade);
  if (!rs.length) return null;
  const stops = rs.reduce((s, r) => s + Math.log2(r), 0) / rs.length;
  return { each: rs, ratio: 2 ** stops, stops, min: Math.min(...rs), max: Math.max(...rs) };
}

// A chart patch read beside its published value: the sRGB offset per channel, the mean offset and the linear scale
// (the tonemap and exposure's net gain on that patch, 1 = shown as published).
export function patchLine(name, published, measured) {
  const off = measured.map((v, k) => v - published[k]);
  const scale = lumaLinear(measured) / lumaLinear(published);
  return { name, published, measured: measured.map((v) => Math.round(v)), offset: off.map((v) => Math.round(v)), meanOffset: Math.round((off[0] + off[1] + off[2]) / 3), scale };
}

// Whether a reading is in a [lo, hi] band.
export const inBand = (v, band) => v >= band[0] && v <= band[1];
