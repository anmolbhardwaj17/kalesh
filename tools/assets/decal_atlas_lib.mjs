// Decal atlases (P2-753): the pure logic of tools/assets/decal_atlas.mjs. The source table, the entry table (30 wall
// wear and 25 ground decals, each with its class, real size in metres and where it comes from), the shelf packer, the
// soft cell window, the measures the contact sheets print (box edge alpha, straight silhouette runs) and the refusals.
// No file or network access here.

/** Every atlas is 2048 px square, aiming at 512 px per metre (acceptance: within 20 percent). */
export const ATLAS_PX = 2048;
export const PX_PER_M = 512;
export const LIMITS = { scale: 0.20, boxEdge: 2 / 255, straight: 0.5 };
/** Transparent gutter round every cell in the atlas (mip bleed). */
export const PAD = 8;

export const LICENCES = {
  ambientcg: (asset) => ({ licence: 'CC0-1.0', licenceUrl: 'https://docs.ambientcg.com/license/', credit: `Created using ${asset} from ambientCG.com, licensed under the Creative Commons CC0 1.0 Universal License`, record: 'ambientcg_cc0' }),
  owner: (request) => ({ licence: "owner's own image, made for this game (AI image by the owner, delivered through the dashboard card)", licenceUrl: 'harness/requests/assets.json', credit: `Kalesh owner delivery (request ${request})` }),
  code: () => ({ licence: 'made by code in this repo (tools/assets/decal_atlas.mjs), no third-party source', credit: 'Kalesh (procedural)' }),
};

/** The sources: ambientCG decals and atlases (CC0, 2K-PNG archives) and the owner's delivered decal sheets. */
export const SOURCES = {
  acg_leak12a: { kind: 'acg', asset: 'Leaking012A' },
  acg_leak15a: { kind: 'acg', asset: 'Leaking015A' },
  acg_leak17a: { kind: 'acg', asset: 'Leaking017A' },
  acg_leak19a: { kind: 'acg', asset: 'Leaking019A' },
  acg_leak06: { kind: 'acg', asset: 'Leaking006' },
  acg_asphalt_damage: { kind: 'acg', asset: 'AsphaltDamageSet001' },
  acg_tyre_tracks: { kind: 'acg', asset: 'TireTracks001' },
  acg_cardboard: { kind: 'acg', asset: 'CardboardSet001' },
  acg_leaves_dry: { kind: 'acg', asset: 'LeafSet030' },
  owner_grime: { kind: 'owner', file: 'public/assets/decals/decal_wall_grime_sheet.webp', request: 'decal_wall_grime_sheet' },
  owner_peel: { kind: 'owner', file: 'public/assets/decals/decal_wall_peeling_plaster.webp', request: 'decal_wall_peeling_plaster' },
  owner_notices: { kind: 'owner', file: 'public/assets/decals/decal_poster_paper_notices.webp', request: 'decal_poster_paper_notices' },
  owner_poster01: { kind: 'owner', file: 'public/assets/decals/decal_poster_01.webp', request: 'decal_poster_01' },
};

/** Where an entry's colour may not go: real brands (the painted text of code entries is checked against these). */
export const BRANDS = ['coca', 'pepsi', 'lays', "lay's", 'amul', 'haldiram', 'parle', 'airtel', 'jio', 'vodafone', 'tata', 'maggi', 'kurkure', 'bisleri', 'thums up', 'frooti', 'dettol', 'colgate', 'nestle', 'cadbury', 'britannia', 'vimal', 'rajnigandha', 'kamla pasand', 'tide', 'surf excel', 'samsung', 'nokia', 'swiggy', 'zomato', 'zepto', 'blinkit', 'ola', 'uber', 'paytm', 'phonepe', 'hero', 'honda', 'bajaj', 'castrol', 'asian paints', 'fevicol', 'dabur', 'patanjali', 'mdh', 'everest', 'catch', 'kingfisher', 'mcdonald', 'kfc', 'domino', 'cafe coffee', 'starbucks', 'apple', 'google', 'reliance', 'adani', 'indian oil', 'bharat petroleum', 'hp gas', 'sbi', 'hdfc', 'icici', 'lic'];

/** Text of an entry that a player can read (code-painted notices). Lower case, joined. */
export const readableText = (e) => (e.recipe?.text || []).map((t) => t.s).join(' ').toLowerCase();
export const brandHits = (text) => BRANDS.filter((b) => new RegExp(`(^|[^a-z])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(text));

// --- the entries -------------------------------------------------------------------------------------------------
// size: real size in metres [w, h] of the cell (h: up the wall for wall decals, along the travel for ground strips).
// src: a SOURCES id with rect [x, y, w, h] in source px, or 'code' with a recipe. mask: where alpha comes from for a
// source without an alpha of its own (rough_inv: the wet runs of an ambientCG Leaking roughness map; disp_inv: the
// grooves of a displacement map). tint: the colour of a mask decal, or a mix toward it. fade: the cell window per
// side [top, bottom, left, right] as a share of the side (default 0.08). rough: roughness where the source has none.
// relief: derived height (m-free, 0..1) for the normal when the source has none; sign -1 sinks (cracks, holes).
const W = (id, cls, size, src, o = {}) => ({ id, atlas: 'wall', cls, size, src, ...o });
const G = (id, cls, size, src, o = {}) => ({ id, atlas: 'ground', cls, size, src, ...o });

export const ENTRIES = [
  // wall wear (30)
  W('w_leak_sill_01', 'leak_sill', [0.62, 1.3], { id: 'owner_grime', rect: [104, 150, 376, 794], key: 'bg' }, { rough: 0.7, relief: 0.15, anchor: 'top', fade: [0.16, 0.08, 0.08, 0.08] }),
  W('w_leak_sill_02', 'leak_sill', [0.56, 1.22], { id: 'owner_grime', rect: [648, 158, 336, 738], key: 'bg' }, { rough: 0.7, relief: 0.15, anchor: 'top', fade: [0.16, 0.08, 0.08, 0.08] }),
  W('w_leak_sill_03', 'leak_sill', [0.36, 1.26], { id: 'owner_grime', rect: [1160, 150, 216, 762], key: 'bg' }, { rough: 0.7, relief: 0.15, anchor: 'top', fade: [0.16, 0.08, 0.08, 0.08] }),
  W('w_leak_pipe_01', 'leak_sill', [0.3, 1.5], { id: 'acg_leak06', rect: [56, 8, 392, 2008] }, { anchor: 'top', fade: [0.03, 0.08, 0.1, 0.1] }),
  W('w_leak_ac_01', 'leak_ac', [0.5, 0.95], { id: 'owner_grime', rect: [1640, 372, 312, 572], key: 'bg' }, { margin: 0.1, rough: 0.65, relief: 0.1, anchor: 'top', fade: [0.18, 0.08, 0.1, 0.1] }),
  W('w_rain_streak_01', 'rain_streak', [0.5, 1.5], { id: 'acg_leak12a', rect: [200, 0, 640, 1920], mask: 'rough_inv', levels: [0.45, 0.95] }, { tint: '#3b3329', alpha: 0.75, rough: 0.8, relief: 0.05, anchor: 'top', fade: [0.04, 0.35, 0.18, 0.18] }),
  W('w_rain_streak_02', 'rain_streak', [0.6, 1.2], { id: 'acg_leak19a', rect: [900, 100, 960, 1920], mask: 'rough_inv', levels: [0.4, 0.95] }, { tint: '#4a4034', alpha: 0.7, rough: 0.8, relief: 0.05, anchor: 'top', fade: [0.04, 0.4, 0.2, 0.2] }),
  W('w_rain_streak_03', 'rain_streak', [0.4, 1.6], { id: 'acg_leak15a', rect: [1100, 0, 520, 2048], mask: 'rough_inv', levels: [0.5, 0.98] }, { tint: '#2f2a24', alpha: 0.8, rough: 0.8, relief: 0.05, anchor: 'top', fade: [0.04, 0.35, 0.2, 0.2] }),
  W('w_rust_run_01', 'rust_streak', [0.5, 1.02], { id: 'owner_grime', rect: [1224, 984, 256, 520], key: 'bg' }, { rough: 0.8, relief: 0.15, anchor: 'top' }),
  W('w_rust_run_02', 'rust_streak', [0.31, 0.94], { id: 'owner_grime', rect: [1776, 992, 160, 480], key: 'bg' }, { rough: 0.8, relief: 0.15, anchor: 'top' }),
  W('w_damp_base_01', 'damp_base', [1.06, 0.56], { id: 'owner_grime', rect: [16, 1648, 544, 288], key: 'bg' }, { rough: 0.85, relief: 0.25, anchor: 'bottom' }),
  W('w_damp_base_02', 'damp_base', [1.08, 0.52], { id: 'owner_grime', rect: [600, 1656, 552, 264], key: 'bg' }, { rough: 0.85, relief: 0.25, anchor: 'bottom' }),
  W('w_damp_patch_01', 'damp_patch', [0.75, 0.8], { id: 'owner_grime', rect: [48, 968, 480, 512], key: 'bg' }, { rough: 0.85, relief: 0.1 }),
  W('w_damp_patch_02', 'damp_patch', [0.62, 0.73], { id: 'owner_grime', rect: [656, 992, 408, 480], key: 'bg' }, { rough: 0.85, relief: 0.1 }),
  W('w_soot_shutter_01', 'soot', [1.3, 0.62], 'code', { recipe: { kind: 'soot', seed: 11 }, rough: 0.95, anchor: 'bottom' }),
  W('w_soot_shutter_02', 'soot', [0.85, 0.5], 'code', { recipe: { kind: 'soot', seed: 23, spread: 0.7 }, rough: 0.95, anchor: 'bottom' }),
  W('w_peel_brick_01', 'peeled_plaster', [0.68, 0.8], { id: 'owner_peel', rect: [680, 8, 320, 376] }, { rough: 0.9, relief: 0.6 }),
  W('w_peel_brick_02', 'peeled_plaster', [1.1, 0.56], { id: 'owner_peel', rect: [16, 408, 520, 264] }, { rough: 0.9, relief: 0.6 }),
  W('w_peel_brick_03', 'peeled_plaster', [0.73, 0.77], { id: 'owner_peel', rect: [704, 704, 288, 304] }, { rough: 0.9, relief: 0.6 }),
  W('w_peel_brick_04', 'peeled_plaster', [1.04, 0.75], { id: 'owner_peel', rect: [600, 408, 408, 296] }, { rough: 0.9, relief: 0.6 }),
  W('w_paan_01', 'paan', [0.42, 0.55], 'code', { recipe: { kind: 'paan', seed: 5 }, rough: 0.75, anchor: 'bottom' }),
  W('w_paan_02', 'paan', [0.36, 0.42], 'code', { recipe: { kind: 'paan', seed: 9, drips: 2 }, rough: 0.75, anchor: 'bottom' }),
  W('w_crack_01', 'crack', [0.5, 0.9], 'code', { recipe: { kind: 'crack', seed: 3 }, rough: 0.9, relief: 0.5, sign: -1 }),
  W('w_crack_02', 'crack', [0.7, 0.55], 'code', { recipe: { kind: 'crack', seed: 17, across: true }, rough: 0.9, relief: 0.5, sign: -1 }),
  W('w_handbill_01', 'handbill', [0.38, 0.54], { id: 'owner_notices', rect: [40, 56, 512, 768] }, { margin: 0.12, rotate: -3, rough: 0.85, relief: 0.3 }),
  W('w_handbill_02', 'handbill', [0.36, 0.54], { id: 'owner_notices', rect: [1040, 64, 456, 760] }, { margin: 0.12, rotate: 2.5, rough: 0.85, relief: 0.3 }),
  W('w_handbill_03', 'handbill', [0.44, 0.4], { id: 'owner_notices', rect: [88, 864, 600, 512] }, { margin: 0.12, rotate: -2, rough: 0.85, relief: 0.3 }),
  W('w_handbill_04', 'handbill', [0.72, 0.52], { id: 'owner_poster01', rect: [40, 200, 944, 632] }, { margin: 0.12, rotate: 1.5, rough: 0.85, relief: 0.3 }),
  W('w_notice_painted_01', 'painted_notice', [1.25, 0.34], 'code', { recipe: { kind: 'notice', seed: 31, text: [{ s: 'यहाँ पेशाब करना मना है', fill: '#9a1a14', size: 0.62 }] }, rough: 0.7 }),
  W('w_notice_painted_02', 'painted_notice', [0.95, 0.5], 'code', { recipe: { kind: 'notice', seed: 37, band: '#e9e3cf', text: [{ s: 'STICK NO BILLS', fill: '#1d1b19', size: 0.42 }, { s: 'यहाँ पोस्टर लगाना मना है', fill: '#1d1b19', size: 0.3 }] }, rough: 0.7 }),
  // ground (25)
  G('g_crack_01', 'crack', [1.67, 0.78], { id: 'acg_asphalt_damage', rect: [520, 584, 856, 400] }, { sign: -1 }),
  G('g_crack_02', 'crack', [1.25, 0.87], { id: 'acg_asphalt_damage', rect: [1400, 536, 640, 448] }, { sign: -1 }),
  G('g_crack_03', 'crack', [1.17, 0.98], { id: 'acg_asphalt_damage', rect: [16, 1544, 600, 504] }, { sign: -1 }),
  G('g_pothole_01', 'pothole', [0.36, 0.38], { id: 'acg_asphalt_damage', rect: [312, 784, 184, 192] }, { sign: -1 }),
  G('g_pothole_02', 'pothole', [0.66, 0.31], { id: 'acg_asphalt_damage', rect: [840, 1312, 336, 160] }, { sign: -1 }),
  G('g_pothole_03', 'pothole', [1.17, 0.92], { id: 'acg_asphalt_damage', rect: [1048, 1552, 600, 472] }, { sign: -1 }),
  G('g_patch_asphalt_01', 'patch', [1.2, 0.8], 'code', { recipe: { kind: 'patch', seed: 41, surface: 'asphalt_worn', shade: 0.86, dust: 0.35 }, relief: 0.4 }),
  G('g_patch_asphalt_02', 'patch', [0.9, 0.7], 'code', { recipe: { kind: 'patch', seed: 43, surface: 'asphalt_worn', shade: 0.95, dust: 0.3 }, relief: 0.35 }),
  G('g_patch_cement_01', 'patch', [0.8, 0.6], 'code', { recipe: { kind: 'patch', seed: 47, surface: 'cement_patch_render', shade: 0.8, dust: 0.45 }, relief: 0.3 }),
  G('g_oil_01', 'oil', [0.7, 0.5], 'code', { recipe: { kind: 'oil', seed: 51 }, rough: 0.22 }),
  G('g_oil_02', 'oil', [0.5, 0.4], 'code', { recipe: { kind: 'oil', seed: 53, faded: true }, rough: 0.4 }),
  G('g_oil_trail_01', 'oil', [0.45, 1.1], 'code', { recipe: { kind: 'oil', seed: 57, trail: true }, rough: 0.25 }),
  G('g_tyre_tread_01', 'tyre_mark', [0.2, 1.6], { id: 'acg_tyre_tracks', rect: [0, 140, 2048, 232], mask: 'disp_inv', levels: [0.35, 0.8], rotate90: true }, { tint: '#24211d', alpha: 0.6, rough: 0.6, relief: 0.1, fade: [0.25, 0.25, 0.12, 0.12] }),
  G('g_tyre_skid_01', 'tyre_mark', [0.3, 1.6], 'code', { recipe: { kind: 'skid', seed: 61 }, rough: 0.55 }),
  G('g_wet_gutter_01', 'wet_gutter', [0.42, 1.8], 'code', { recipe: { kind: 'gutter', seed: 71 }, rough: 0.12 }),
  G('g_wet_gutter_02', 'wet_gutter', [0.34, 1.4], 'code', { recipe: { kind: 'gutter', seed: 73, puddles: 3 }, rough: 0.12 }),
  G('g_dust_drift_01', 'dust_drift', [1.2, 0.5], 'code', { recipe: { kind: 'dust', seed: 81 }, rough: 0.95, relief: 0.2 }),
  G('g_dust_drift_02', 'dust_drift', [0.9, 0.45], 'code', { recipe: { kind: 'dust', seed: 83 }, rough: 0.95, relief: 0.2 }),
  G('g_dust_corner_01', 'dust_drift', [0.7, 0.7], 'code', { recipe: { kind: 'dust', seed: 87, corner: true }, rough: 0.95, relief: 0.2 }),
  G('g_paint_spill_01', 'paint_spill', [0.6, 0.5], 'code', { recipe: { kind: 'paint', seed: 91, colour: '#e6e1d3' }, rough: 0.45, relief: 0.15 }),
  G('g_paint_spill_02', 'paint_spill', [0.42, 0.36], 'code', { recipe: { kind: 'paint', seed: 97, colour: '#d6ad37' }, rough: 0.45, relief: 0.15 }),
  G('g_litter_card_01', 'litter', [0.33, 0.36], { id: 'acg_cardboard', rect: [1560, 8, 448, 496] }, {}),
  G('g_litter_card_02', 'litter', [0.32, 0.32], { id: 'acg_cardboard', rect: [40, 560, 440, 432] }, {}),
  G('g_litter_card_03', 'litter', [0.35, 0.28], { id: 'acg_cardboard', rect: [528, 584, 480, 376] }, {}),
  G('g_litter_leaves_01', 'litter', [0.6, 0.45], 'code', { recipe: { kind: 'scatter', seed: 101, from: 'acg_leaves_dry', count: 9, leaf_m: 0.16 } }),
];

export const CLASSES = {
  wall: ['leak_sill', 'leak_ac', 'rain_streak', 'rust_streak', 'damp_base', 'damp_patch', 'soot', 'peeled_plaster', 'paan', 'crack', 'handbill', 'painted_notice'],
  ground: ['crack', 'pothole', 'patch', 'oil', 'tyre_mark', 'wet_gutter', 'dust_drift', 'paint_spill', 'litter'],
};
export const COUNTS = { wall: 30, ground: 25 };

/** Problems of the entry table (refused before any work). */
export function entryProblems(entries = ENTRIES, sources = SOURCES) {
  const p = []; const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.id)) p.push(`${e.id}: duplicate id`);
    seen.add(e.id);
    if (!CLASSES[e.atlas]) { p.push(`${e.id}: unknown atlas ${e.atlas}`); continue; }
    if (!CLASSES[e.atlas].includes(e.cls)) p.push(`${e.id}: class ${e.cls} is not a ${e.atlas} class`);
    if (!Array.isArray(e.size) || e.size.length !== 2 || !e.size.every((v) => v > 0.05 && v < 4)) p.push(`${e.id}: size must be [w, h] metres, 0.05 to 4`);
    if (e.src === 'code') { if (!e.recipe?.kind) p.push(`${e.id}: a code entry needs a recipe`); } else if (!sources[e.src?.id]) p.push(`${e.id}: unknown source ${e.src?.id}`);
    else if (!(Array.isArray(e.src.rect) && e.src.rect.length === 4)) p.push(`${e.id}: source rect must be [x, y, w, h]`);
    const hits = brandHits(readableText(e));
    if (hits.length) p.push(`${e.id}: real brand name in its text: ${hits.join(', ')}`);
  }
  for (const a of Object.keys(COUNTS)) {
    const n = entries.filter((e) => e.atlas === a).length;
    if (n !== COUNTS[a]) p.push(`atlas ${a}: ${n} entries, the task asks for ${COUNTS[a]}`);
  }
  return p;
}

// --- noise ---------------------------------------------------------------------------------------------------------
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t);
/** Value noise in 0..1 on a unit lattice. */
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x); const yi = Math.floor(y); const xf = smooth(x - xi); const yf = smooth(y - yi);
  const a = hash(xi, yi, seed); const b = hash(xi + 1, yi, seed); const c = hash(xi, yi + 1, seed); const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
/** Fractal value noise in about 0..1. */
export function fbm(x, y, seed = 0, oct = 5) {
  let s = 0; let amp = 0.5; let f = 1; let norm = 0;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, y * f, seed + i * 131); norm += amp; amp *= 0.5; f *= 2.03; }
  return s / norm;
}
/** A seeded random stream. */
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// --- cell window, measures, packing ----------------------------------------------------------------------------------
/** The soft cell window: 0 on the outer 2 px of the cell, ramping to 1 over `fade` [top, bottom, left, right] shares
 * (each at least 4 px), with the ramp length varied along each side by noise (0.5 to 1.5 times), so no decal can show
 * the square edge of its box, not even as a straight fade line. */
export function cellWindow(w, h, fade = [0.08, 0.08, 0.08, 0.08], seed = 1) {
  const [t, b, l, r] = fade.map((f, i) => Math.max(4, f * (i < 2 ? h : w)));
  const ragged = (len, pos, k) => len * (0.5 + fbm(pos / 23, k * 7.3, seed + k, 3));
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const lr = ragged(l, y, 3); const rr = ragged(r, y, 4);
    for (let x = 0; x < w; x++) {
      const tt = ragged(t, x, 1); const bb = ragged(b, x, 2);
      const d = Math.min((y - 1.5) / tt, (h - y - 2.5) / bb, (x - 1.5) / lr, (w - x - 2.5) / rr);
      out[y * w + x] = d <= 0 ? 0 : smoothstep(0, 1, d);
    }
  }
  return out;
}

/** Box edge: the highest alpha (0..1) on the outer 2 px ring of a cell. */
export function boxEdge(alpha, w, h) {
  let m = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
    m = Math.max(m, alpha[y * w + x]);
  }
  return m / 255;
}

/** Straight box runs: for each side of the cell, the share of the side along which the silhouette (alpha at or over
 * half) starts on one axis-aligned line (within 1 px) inside the box band, the outer 12 percent of the cell (at least
 * 6 px). That is where a decal cut off by its box shows the box: a cut-out rectangle scores near 1 on every side. A
 * straight edge of the thing itself further in (a paper's edge) is not the box and does not count. */
export function straightRuns(alpha, w, h) {
  const side = (n, m, at) => {
    const band = Math.max(6, Math.ceil(0.12 * m));
    const count = new Map();
    for (let i = 0; i < n; i++) { let j = 0; while (j < m && at(i, j) < 128) j++; if (j <= band) count.set(j, (count.get(j) || 0) + 1); }
    let best = 0;
    for (const v of count.keys()) best = Math.max(best, (count.get(v - 1) || 0) + count.get(v) + (count.get(v + 1) || 0));
    return best / n;
  };
  return {
    top: side(w, h, (i, j) => alpha[j * w + i]), bottom: side(w, h, (i, j) => alpha[(h - 1 - j) * w + i]),
    left: side(h, w, (i, j) => alpha[i * w + j]), right: side(h, w, (i, j) => alpha[i * w + (w - 1 - j)]),
  };
}

/** Hard square edge verdict of one cell. */
export function squareEdge(alpha, w, h) {
  const edge = boxEdge(alpha, w, h);
  const runs = straightRuns(alpha, w, h);
  const straight = Math.max(...Object.values(runs));
  return { edge, straight, runs, hard: edge > LIMITS.boxEdge || straight >= LIMITS.straight };
}

/** Shelf packing of cells [w, h] (px) into a size x size square with `pad` px round each; tallest first. Returns
 * [x, y] per cell in input order, or null when they do not fit. */
export function pack(cells, size = ATLAS_PX, pad = PAD) {
  const order = cells.map((c, i) => i).sort((a, b) => cells[b][1] - cells[a][1] || cells[b][0] - cells[a][0]);
  const out = new Array(cells.length);
  let x = 0; let y = 0; let shelf = 0;
  for (const i of order) {
    const [w, h] = cells[i]; const W2 = w + 2 * pad; const H2 = h + 2 * pad;
    if (W2 > size) return null;
    if (x + W2 > size) { y += shelf; x = 0; shelf = 0; }
    if (y + H2 > size) return null;
    out[i] = [x + pad, y + pad];
    x += W2; shelf = Math.max(shelf, H2);
  }
  return out;
}

/** The highest px per metre (512 down to 20 percent under it, 1 percent steps) at which every entry fits one atlas.
 * Returns { ppm, cells, at } or null. */
export function fitAtlas(entries, size = ATLAS_PX) {
  for (let ppm = PX_PER_M; ppm >= PX_PER_M * (1 - LIMITS.scale); ppm -= PX_PER_M * 0.01) {
    const cells = entries.map((e) => [Math.round(e.size[0] * ppm), Math.round(e.size[1] * ppm)]);
    const at = pack(cells, size);
    if (at) return { ppm, cells, at };
  }
  return null;
}
