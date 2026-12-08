// Surface sets (P2-743, content pilot of harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 7, task 1): the pure
// logic of tools/assets/surface_sets.mjs. The 12 scanned CC0 sets of the old city family, where each one's tone comes
// from (the kit palette, a material's surface tone, a kit accent or a shader uniform), the tile plan (2 m in 1024 px,
// whole repeats of the scan so the tiling is kept), the tone match, the seam measure and the refusals. No file or network
// access here except reading the tone sources the caller hands in.
import path from 'node:path';

/** The tile every set is written as: 2 m in 1024 px (512 px per metre). */
export const TILE_M = 2;
export const TILE_PX = 1024;
export const PX_PER_M = TILE_PX / TILE_M;
/** Limits of the acceptance (P2-743): seam error under 2 percent, mean albedo within 5 percent of the tone, and the
 * scan's own scale kept within 10 percent of 512 px per metre (a brick may not grow by more than a tenth). */
export const LIMITS = { seam: 0.02, tone: 0.05, scale: 0.10 };
export const LICENCE = 'CC0-1.0';
/** The libraries a set may come from, each with its licence record in harness/data/licence_records.json. */
export const LIBRARIES = {
  polyhaven: { record: 'polyhaven_cc0', licenceUrl: 'https://polyhaven.com/license', page: (a) => `https://polyhaven.com/a/${a}`, credit: (a, by) => `${a} by ${by || 'Poly Haven'}, Poly Haven (polyhaven.com), CC0` },
  ambientcg: { record: 'ambientcg_cc0', licenceUrl: 'https://docs.ambientcg.com/license/', page: (a) => `https://ambientcg.com/a/${a}`, credit: (a) => `Created using ${a} from ambientCG.com, licensed under the Creative Commons CC0 1.0 Universal License` },
};

/** The 13 sets (12 of the old city family, P2-743, and P2-848's painted sheet steel). `metres`: the real size of the scan (x, y) as its library states it (Poly Haven info `dimensions` in mm,
 * ambientCG `dimensionX/Y` in cm; the download checks the API still says so). `tone`: where the colour comes from, the
 * tone of the kind the set will replace on the pilot block (blueprint chandni_chowk_main plots M1 to M3: market_red and
 * its faded form on the walls, the bazaar kit's grey shutter, the materials of the ground and plinth). */
export const SETS = {
  plaster_painted_weathered: {
    name: 'weathered painted plaster', library: 'polyhaven', asset: 'red_plaster_weathered', metres: [2, 2],
    tone: { from: 'palette', key: 'market_red' }, replaces: 'painted wall of the market fronts (M2, M3: market_red)',
  },
  plaster_peeling_brick: {
    name: 'plaster peeling over brick', library: 'polyhaven', asset: 'damaged_plaster', metres: [1.85, 1.85],
    tone: { from: 'palette', key: 'market_red_faded' }, replaces: 'the sun-faded, peeling market red (market_red_faded)',
  },
  lime_wash: {
    name: 'lime wash', library: 'polyhaven', asset: 'yellow_plaster', metres: [2, 2],
    tone: { from: 'palette', key: 'lime_plaster' }, replaces: 'lime plaster walls of the bazaar kit (lime_plaster)',
  },
  brick_old_exposed: {
    name: 'old exposed brick', library: 'polyhaven', asset: 'medieval_red_brick', metres: [2, 2],
    tone: { from: 'palette', key: 'brick_red' }, replaces: 'bare brick of the kit (brick_red; thin lakhori-like courses)',
  },
  cement_patch_render: {
    name: 'cement patch render', library: 'polyhaven', asset: 'plastered_wall_05', metres: [2, 2],
    tone: { from: 'palette', key: 'grey_concrete' }, replaces: 'cement render patches and bare render (grey_concrete)',
  },
  sandstone_red_ashlar: {
    name: 'red sandstone ashlar', library: 'polyhaven', asset: 'red_sandstone_wall', metres: [2, 2],
    tone: { from: 'material', key: 'stone_sandstone_red' }, replaces: 'the red sandstone plinth and wall base (stone_sandstone_red)',
  },
  shutter_ribbed_steel: {
    name: 'ribbed steel shutter', library: 'polyhaven', asset: 'painted_metal_shutter', metres: [2, 2],
    tone: { from: 'kit_accent', kit: 'bazaar', index: 0 }, replaces: 'the grey rolling shutters of the bazaar kit (accent 0)',
  },
  wood_plank_painted: {
    name: 'painted wood plank', library: 'polyhaven', asset: 'blue_painted_planks', metres: [1, 1],
    tone: { from: 'palette', key: 'green_timber' }, replaces: 'painted plank doors and stall boards (green_timber)',
  },
  // (P2-848) the painted sheet steel of a police booth's walls and frames (a big Blender prop's tiling slot): Poly
  // Haven's flat painted steel with fine scratches and rust specks, toned to the neutral grey paint so the bake's
  // atlas colour (blue, red, white) scales it (prop_baked_tiling.gdshader)
  metal_painted_sheet: {
    name: 'painted sheet steel', library: 'polyhaven', asset: 'green_metal_rust', metres: [1, 1],
    tone: { from: 'material', key: 'metal_painted_grey' }, replaces: 'the painted sheet walls of booths and cabins (a Blender prop tiling slot)',
  },
  sheet_corrugated: {
    name: 'corrugated sheet', library: 'polyhaven', asset: 'corrugated_iron_03', metres: [2, 2],
    tone: { from: 'material', key: 'metal_galvanised' }, replaces: 'galvanised sheet of sheds and awnings (metal_galvanised)',
  },
  asphalt_worn: {
    name: 'worn asphalt', library: 'ambientcg', asset: 'Asphalt020S', metres: [1.85, 1.85],
    tone: { from: 'shader', file: 'game/render/shaders/road_b.gdshader', uniform: 'tone' }, replaces: 'the carriageway asphalt of road_b (its tone uniform)',
  },
  footpath_slab_concrete: {
    name: 'concrete footpath slab', library: 'ambientcg', asset: 'PavingStones099', metres: [2, 2],
    tone: { from: 'material', key: 'paving_footpath' }, replaces: 'the grey footpath pavers (paving_footpath)',
  },
  paving_sandstone_red: {
    name: 'red sandstone paving', library: 'polyhaven', asset: 'red_sandstone_pavement', metres: [2.15, 2.15],
    tone: { from: 'material', key: 'paving_sandstone_red' }, replaces: 'the red sandstone paving of the chowk and crossings (paving_sandstone_red)',
  },
};

// ---- colour ----
export const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const LUT = Float64Array.from({ length: 256 }, (_, i) => srgbToLin(i / 255));
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) throw new Error(`not a colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}
export const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

/** The tone a set is matched to: { hex (sRGB), linear [r,g,b], ref (where it was read) }. `src`: { palette (kits.json
 * palette), materials (materials.json materials), kits (kits.json kits), shader(file) -> text }. Throws on a missing key. */
export function resolveTone(spec, src) {
  const out = (hex, ref) => ({ hex: hex.toLowerCase(), linear: hexToRgb(hex).map(srgbToLin), ref });
  if (spec.from === 'palette') {
    const hex = src.palette?.[spec.key];
    if (!hex) throw new Error(`palette has no ${spec.key}`);
    return out(hex, `game/world/kits/kits.json palette.${spec.key}`);
  }
  if (spec.from === 'material') {
    const hex = src.materials?.[spec.key]?.surface?.tone;
    if (!hex) throw new Error(`materials.json has no surface tone for ${spec.key}`);
    return out(hex, `game/data/materials.json ${spec.key}.surface.tone`);
  }
  if (spec.from === 'kit_accent') {
    const hex = src.kits?.[spec.kit]?.accent?.[spec.index];
    if (!hex) throw new Error(`kit ${spec.kit} has no accent ${spec.index}`);
    return out(hex, `game/world/kits/kits.json kits.${spec.kit}.accent[${spec.index}]`);
  }
  if (spec.from === 'shader') {
    const text = src.shader?.(spec.file) || '';
    const m = new RegExp(`uniform\\s+vec3\\s+${spec.uniform}\\s*=\\s*vec3\\(\\s*([0-9.]+)\\s*,\\s*([0-9.]+)\\s*,\\s*([0-9.]+)\\s*\\)`).exec(text);
    if (!m) throw new Error(`${spec.file} has no vec3 uniform ${spec.uniform} with a default`);
    // a plain vec3 uniform (no source_color) is linear in the shader
    const lin = [m[1], m[2], m[3]].map(Number);
    return { hex: rgbToHex(lin.map(linToSrgb)), linear: lin, ref: `${spec.file} uniform ${spec.uniform} (linear)` };
  }
  throw new Error(`unknown tone source ${spec.from}`);
}

/** Mean colour of an 8 bit RGB(A) buffer, in linear light. */
export function meanLinear(data, channels = 3) {
  const s = [0, 0, 0];
  const n = data.length / channels;
  for (let i = 0; i < data.length; i += channels) { s[0] += LUT[data[i]]; s[1] += LUT[data[i + 1]]; s[2] += LUT[data[i + 2]]; }
  return s.map((v) => v / n);
}
/** Tone error: the largest per channel relative difference of the linear means, 0..1. */
export const toneError = (mean, target) => Math.max(...mean.map((m, k) => Math.abs(m - target[k]) / Math.max(target[k], 1e-4)));

/** Moves an sRGB buffer's mean colour onto `target` (linear) by a gain per channel in linear light, so the scan keeps
 * its own relief, stains and grain and takes its colour from the palette. A few passes undo what clipping took.
 * Returns { data (new Uint8Array), gain, mean, error }. */
export function toneMatch(data, target, { channels = 3, passes = 6 } = {}) {
  const src = meanLinear(data, channels);
  const gain = target.map((t, k) => t / Math.max(src[k], 1e-5));
  const out = new Uint8Array(data.length);
  const enc = (v) => Math.round(linToSrgb(Math.min(1, Math.max(0, v))) * 255);
  let mean = src;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < data.length; i += channels) for (let k = 0; k < 3; k++) out[i + k] = enc(LUT[data[i + k]] * gain[k]);
    if (channels === 4) for (let i = 3; i < data.length; i += 4) out[i] = data[i];
    mean = meanLinear(out, channels);
    if (toneError(mean, target) < 0.002) break;
    for (let k = 0; k < 3; k++) gain[k] *= target[k] / Math.max(mean[k], 1e-5);
  }
  return { data: out, gain, mean, error: toneError(mean, target) };
}

// ---- tiling ----
/** The tile plan of a scan of `metres` [x, y]: whole repeats per axis (1, 2, 4 or 8, so the repeat divides 1024 px)
 * that bring it nearest 2 m, the pixels of one repeat, and the real pixels per metre that leaves. `ok` is false (with
 * why) when the scale would move by more than LIMITS.scale. */
export function tilePlan(metres) {
  const axes = metres.map((m) => {
    if (!(m > 0)) return { n: 0, px: 0, pxPerM: 0 };
    let best = 1;
    for (const n of [1, 2, 4, 8]) if (Math.abs(n * m - TILE_M) < Math.abs(best * m - TILE_M)) best = n;
    return { n: best, px: TILE_PX / best, pxPerM: TILE_PX / (best * m) };
  });
  const worst = Math.max(...axes.map((a) => (a.pxPerM ? Math.abs(a.pxPerM / PX_PER_M - 1) : Infinity)));
  const ok = worst <= LIMITS.scale;
  return { repeats: axes.map((a) => a.n), repeatPx: axes.map((a) => a.px), pxPerM: axes.map((a) => a.pxPerM), scaleError: worst, ok, why: ok ? '' : `a ${metres.join(' x ')} m scan cannot make a 2 m tile within ${LIMITS.scale * 100} percent of ${PX_PER_M} px per metre (off by ${(worst * 100).toFixed(1)} percent)` };
}

/** Seam error of a tiling image (8 bit, `channels` per pixel, the first `use` channels measured): for each axis, the
 * mean step across the wrap edge (last column to first, last row to first) less the 99th percentile of the mean steps
 * between neighbouring columns (rows) inside, in parts of full scale (0.02 = 2 percent). An edge that falls on a joint
 * line (brick courses, paver joints) steps like the joint lines inside and scores 0; a cut that does not wrap steps
 * beyond every line inside and scores the excess. Returns { x, y, max, seamX, seamY, p99X, p99Y }. */
export function seamError(data, w, h, channels = 3, use = 3) {
  const at = (x, y, k) => data[(y * w + x) * channels + k];
  const col = (x0, x1) => { let s = 0; for (let y = 0; y < h; y++) for (let k = 0; k < use; k++) s += Math.abs(at(x1, y, k) - at(x0, y, k)); return s / (h * use * 255); };
  const row = (y0, y1) => { let s = 0; for (let x = 0; x < w; x++) for (let k = 0; k < use; k++) s += Math.abs(at(x, y1, k) - at(x, y0, k)); return s / (w * use * 255); };
  const p99 = (a) => a.sort((u, v) => u - v)[Math.floor(0.99 * (a.length - 1))];
  const cols = []; for (let x = 0; x < w - 1; x++) cols.push(col(x, x + 1));
  const rows = []; for (let y = 0; y < h - 1; y++) rows.push(row(y, y + 1));
  const seamX = col(w - 1, 0); const seamY = row(h - 1, 0);
  const p99X = p99(cols); const p99Y = p99(rows);
  const x = Math.max(0, seamX - p99X); const y = Math.max(0, seamY - p99Y);
  return { x, y, max: Math.max(x, y), seamX, seamY, p99X, p99Y };
}

/** Repeats a w x h tile nx by ny times (8 bit, `channels` per pixel). */
export function tileRepeat(data, w, h, nx, ny, channels = 3) {
  if (nx === 1 && ny === 1) return { data, w, h };
  const W = w * nx; const H = h * ny;
  const out = new Uint8Array(W * H * channels);
  for (let y = 0; y < H; y++) {
    const row = data.subarray(((y % h) * w) * channels, ((y % h) * w + w) * channels);
    for (let i = 0; i < nx; i++) out.set(row, (y * W + i * w) * channels);
  }
  return { data: out, w: W, h: H };
}

/** Normalises a normal map's vectors in place (after a resize averages them) and keeps z up. OpenGL convention (+Y
 * green up), which is Godot's. */
export function renormalise(data, channels = 3) {
  for (let i = 0; i < data.length; i += channels) {
    let x = data[i] / 127.5 - 1; let y = data[i + 1] / 127.5 - 1; let z = Math.max(0.02, data[i + 2] / 127.5 - 1);
    const l = Math.hypot(x, y, z);
    x /= l; y /= l; z /= l;
    data[i] = Math.round((x + 1) * 127.5); data[i + 1] = Math.round((y + 1) * 127.5); data[i + 2] = Math.round((z + 1) * 127.5);
  }
  return data;
}

/** Packs occlusion, roughness and metal (single channel buffers of one size, or null for a missing map: occlusion 1,
 * metal 0) into one RGB buffer: R occlusion, G roughness, B metal (Godot's ORM layout). */
export function packOrm(ao, rough, metal, n) {
  if (!rough) throw new Error('a set needs a roughness map');
  const out = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) { out[i * 3] = ao ? ao[i] : 255; out[i * 3 + 1] = rough[i]; out[i * 3 + 2] = metal ? metal[i] : 0; }
  return out;
}

/** Lambert relief preview: albedo lit by a low sun from the top left through the normal map (tangent x right, y up),
 * times occlusion, the tilt boosted. Shows that the normal is in the GL convention: raised parts are lit on their upper left. */
export function reliefPreview(albedo, normal, orm, n, boost = 3) {
  const L = [-0.62, 0.62, 0.48];
  const ll = Math.hypot(...L);
  const out = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    // the tilt boosted (x3 by default) so the sheet shows the relief a grazing sun would
    const nx = (normal[i * 3] / 127.5 - 1) * boost; const ny = (normal[i * 3 + 1] / 127.5 - 1) * boost; const nz = normal[i * 3 + 2] / 127.5 - 1;
    const d = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / (ll * Math.hypot(nx, ny, nz)));
    const s = (0.18 + 1.1 * d) * (orm ? orm[i * 3] / 255 : 1);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round(linToSrgb(Math.min(1, LUT[albedo[i * 3 + k]] * s)) * 255);
  }
  return out;
}

// ---- checks ----
/** Problems of the set table itself (ids, libraries, metres, tone sources). */
export function setProblems(sets = SETS) {
  const p = [];
  for (const [id, s] of Object.entries(sets)) {
    if (!/^[a-z0-9_]+$/.test(id)) p.push(`${id}: id must be lower case letters, digits and _`);
    if (!LIBRARIES[s.library]) p.push(`${id}: unknown library ${s.library}`);
    if (!s.asset || !/^[A-Za-z0-9_]+$/.test(s.asset)) p.push(`${id}: asset must be the library's id`);
    if (!Array.isArray(s.metres) || s.metres.length !== 2) p.push(`${id}: metres must be [x, y]`);
    else if (!tilePlan(s.metres).ok) p.push(`${id}: ${tilePlan(s.metres).why}`);
    if (!['palette', 'material', 'kit_accent', 'shader'].includes(s.tone?.from)) p.push(`${id}: tone.from must be palette, material, kit_accent or shader`);
  }
  return p;
}

/** The checks of a written set: { ok, why[] }. `m`: { seam, toneError, plan, size, maps }. */
export function judgeSet(m) {
  const why = [];
  if (!m.plan?.ok) why.push(m.plan?.why || 'no tile plan');
  for (const k of ['albedo', 'normal', 'orm']) if (!m.maps?.[k]) why.push(`no ${k} map`);
  if (m.size && (m.size[0] !== TILE_PX || m.size[1] !== TILE_PX)) why.push(`size ${m.size.join(' x ')}, want ${TILE_PX} x ${TILE_PX}`);
  if (!(m.seam < LIMITS.seam)) why.push(`seam error ${(m.seam * 100).toFixed(2)} percent (limit ${LIMITS.seam * 100})`);
  if (!(m.toneError < LIMITS.tone)) why.push(`tone error ${(m.toneError * 100).toFixed(2)} percent (limit ${LIMITS.tone * 100})`);
  return { ok: why.length === 0, why };
}

/** Entries of an untrusted archive that may be unpacked: plain relative names only (no absolute path, no .., no
 * backslash, no drive letter). Returns the bad names. */
export function unsafeEntries(names) {
  return names.filter((n) => !n || path.isAbsolute(n) || /^[a-zA-Z]:/.test(n) || n.includes('\\') || n.split('/').some((s) => s === '..'));
}

/** Picks an ambientCG map file from an unpacked set's names: Color, NormalGL, Roughness, AmbientOcclusion, Metalness. */
export function pickAcgMap(names, map) {
  const re = { albedo: /_Color\.(png|jpg)$/i, normal: /_NormalGL\.(png|jpg)$/i, rough: /_Roughness\.(png|jpg)$/i, ao: /_AmbientOcclusion\.(png|jpg)$/i, metal: /_Metalness\.(png|jpg)$/i }[map];
  return names.find((n) => re.test(n)) || null;
}

/** One table row (fixed width) of the tool's report. */
export function tableRow(r) {
  const pct = (v) => (v == null ? '   -  ' : `${(v * 100).toFixed(2).padStart(5)}%`);
  return `${r.id.padEnd(26)} ${String(r.asset).padEnd(24)} ${r.repeats.join('x').padEnd(4)} ${String(Math.round(r.pxPerM)).padStart(4)} ${pct(r.seam)} ${r.tone.padEnd(8)} ${r.mean.padEnd(8)} ${pct(r.toneError)} ${r.ok ? 'ok' : `REFUSED: ${r.why.join('; ')}`}`;
}
export const TABLE_HEAD = `${'set'.padEnd(26)} ${'source'.padEnd(24)} rep  px/m   seam tone     mean     tone err`;
