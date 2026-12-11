// Base colour range check (P2-827, rule: base colours come from measurement or scans, never tuned to fix a lit pixel;
// OWNER_EYE.md "How assets are made": base colour within 30 to 240 sRGB). Pure: tools/assets/intake.gd measures each
// surface's colour as Godot imported it, tools/assets/intake.mjs reads the files and calls these.
//
// What is judged is the base colour the game draws for each material slot (game/world/props/prop_library.gd):
//   a library surface slot (game/data/materials.json entry with `surface`): its tone times the vertex colour when the
//     entry draws with use_color, and its tone2 (times the vertex colour only on the kinds where tone2 is more of the
//     same stuff, lib_surface.gdshader `same`; on paint and metal tone2 is the primer or rust as it is); the model's
//     own texture is not drawn on those slots;
//   any other slot (print_sign, the scan slots, a model's own material): albedo colour x albedo texture x vertex
//     colour (when the material takes the vertex colour as albedo);
//   emitters and the STYLE_BIBLE exceptions (materials.json `exempt`, ids emit_*) and glass (class glass: its colour
//     is what it lets through) are not judged.
// Per sample the value is the luminance (Rec. 709, in linear light) written back as an sRGB level 0 to 255: a grey of
// the same brightness. Flat colours (tones, vertex colours, factors) are judged on their min and max; a texture on its
// 1st and 99th percentile over opaque pixels, so a few seam or shadow pixels of a scan do not decide it. Metals (bare
// metal library kind 5, metallic 0.5 or more) are judged on the low end only: a metal's base colour is its reflectance.
// A slot outside the range refuses a new asset unless harness/data/base_colour_exceptions.json lists the kind and the
// slot with a reason; an existing asset (the same maker class taken in again, first taken in before the check began)
// and a code blockout are reported, never refused.

export const RANGE = [30, 240];
/** (P2-1004) Maker classes whose model draws its own baked material in the game (prop_library.gd `own`), so a slot is
 * judged on its baked albedo texture, never on the library tone. */
export const OWN_MAKERS = ['blender_bake', 'blender_model'];
/** Intake records dated before this are existing assets: taken in again with the same source they are reported only. */
export const CHECK_FROM = '2026-12-03T00:00:00.000Z';
const BARE_METAL = 5;

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const enc = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** sRGB 0..1 triple to linear. */
export const toLinear = (rgb) => rgb.map(lin);
/** The sRGB level (0 to 255) of a grey as bright as the linear colour `l` (Rec. 709 luminance). */
export function lumaLevel(l) {
  const y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  return Math.round(Math.max(0, Math.min(1, enc(y))) * 2550) / 10;
}
/** '#rrggbb' or 0xrrggbb to an sRGB 0..1 triple. */
export function hexRgb(h) {
  const n = typeof h === 'number' ? h : parseInt(String(h).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const r1 = (v) => Math.round(v * 10) / 10;

/** Texture pixels (rrggbbaa hex, sRGB) to linear triples, cut-out pixels (alpha under half) left out. */
export function texturePixels(hex) {
  const out = [];
  const s = String(hex || '');
  const step = s.length % 8 === 0 ? 8 : 6;
  for (let i = 0; i + step <= s.length; i += step) {
    if (step === 8 && parseInt(s.slice(i + 6, i + 8), 16) < 128) continue;
    out.push(toLinear([0, 2, 4].map((k) => parseInt(s.slice(i + k, i + k + 2), 16) / 255)));
  }
  return out;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
  return sorted[i];
}

/** (P2-867) Library families whose shader takes its paint from the vertex colour (game/world/plots/fence.gdshader). */
export const VERTEX_PAINT_FAMILIES = new Set(['fence']);

/**
 * The drawn base colour of one material slot, from the surfaces that carry it. `surfaces` [{colour}] as intake.gd
 * prints them; `id` the library id the slot maps to; `entry` its game/data/materials.json entry (or null).
 * Returns {slot, id, from: 'tone'|'file'|'exempt', min, max, low, high, metal, texture, samples} (levels 0 to 255;
 * low and high are what is judged), or null when nothing was measured.
 */
export function slotRange(slot, id, surfaces, entry = null) {
  const cols = surfaces.map((s) => s.colour).filter(Boolean);
  if (!cols.length) return null;
  if (entry?.exempt || /^emit_/.test(id)) return { slot, id, from: 'exempt', why: entry?.exempt || 'an emitter' };
  if (entry?.class === 'glass') return { slot, id, from: 'exempt', why: 'glass: its colour is what it lets through' };
  // vertex colours over every surface of the slot (all levels), with their counts
  const vcMap = new Map();
  let vcAlbedo = false;
  for (const c of cols) {
    if (c.vcAlbedo) vcAlbedo = true;
    for (const [k, n] of c.vc || []) vcMap.set(k, (vcMap.get(k) || 0) + n);
  }
  const surf = entry?.surface || null;
  // (P2-867) a library family whose shader paints by the vertex colour (fence.gdshader: the plot fence's bars and the
  // median fence's net, kept on a Blender-made kind by blender_bake.mjs KEEP_SLOTS) draws it, whatever the import flag
  const useColor = surf ? Number(surf.use_color || 0) > 0 : (vcAlbedo || VERTEX_PAINT_FAMILIES.has(String(entry?.family || '')));
  const vcs = useColor && vcMap.size ? [...vcMap.keys()].map((k) => toLinear(hexRgb(k))) : [[1, 1, 1]];
  const metal = surf ? Number(surf.kind) === BARE_METAL : cols.some((c) => Number(c.metallic) >= 0.5);
  const flat = [];
  let texLow = Infinity;
  let texHigh = -Infinity;
  let texMin = Infinity;
  let texMax = -Infinity;
  let texture = false;
  if (surf) {
    const k = Number(surf.kind);
    const same = k <= 3 || k === 6 || k === 8;
    if (surf.tone) for (const v of vcs) flat.push(lumaLevel(mul(toLinear(hexRgb(surf.tone)), v)));
    if (surf.tone2) for (const v of same ? vcs : [[1, 1, 1]]) flat.push(lumaLevel(mul(toLinear(hexRgb(surf.tone2)), v)));
  } else {
    for (const c of cols) {
      const albedo = toLinear(c.albedo || [1, 1, 1]);
      const px = texturePixels(c.tex);
      if (!px.length) { for (const v of vcs) flat.push(lumaLevel(mul(albedo, v))); continue; }
      texture = true;
      for (const v of vcs) {
        const tint = mul(albedo, v);
        const lv = px.map((p) => lumaLevel(mul(tint, p))).sort((a, b) => a - b);
        texLow = Math.min(texLow, percentile(lv, 1));
        texHigh = Math.max(texHigh, percentile(lv, 99));
        texMin = Math.min(texMin, lv[0]);
        texMax = Math.max(texMax, lv[lv.length - 1]);
      }
    }
  }
  const fMin = flat.length ? Math.min(...flat) : Infinity;
  const fMax = flat.length ? Math.max(...flat) : -Infinity;
  return {
    slot, id, from: surf ? 'tone' : 'file',
    min: r1(Math.min(fMin, texMin)), max: r1(Math.max(fMax, texMax)),
    low: r1(Math.min(fMin, texLow)), high: r1(Math.max(fMax, texHigh)),
    metal, texture, samples: flat.length + (texture ? vcs.length : 0),
  };
}

/** Every slot's range from an intake.gd measurement. `map` {slot: library id}; `materials` materials.json `materials`;
 * `own` (P2-1004): the model draws its own material (OWN_MAKERS), so a slot carrying an albedo texture is judged on that
 * texture (`from: 'baked'`; emitters and glass stay exempt). */
export function measureRanges(measure, { map = {}, materials = {}, own = false, tiling = {} } = {}) {
  const bySlot = new Map();
  for (const mesh of measure?.meshes || []) {
    if (/-(conv)?col(only)?$|^UCX_|^COL_|_(col|collision)$/i.test(mesh.name)) continue;
    for (const s of mesh.surfaces || []) {
      if (!bySlot.has(s.material)) bySlot.set(s.material, []);
      bySlot.get(s.material).push(s);
    }
  }
  const out = [];
  for (const [slot, surfs] of bySlot) {
    const id = map[slot] || slot;
    const entry = materials?.[id] || null;
    const baked = own && surfs.some((x) => x.colour?.tex) && !entry?.exempt && entry?.class !== 'glass' && !/^emit_/.test(id);
    // (P2-1056) a tiling slot of a Blender-made model draws its surface set's colour (the glb's base colour factor is
    // the set's mean; its paint and wear are the atlas, judged in the wear rows), not the library tone
    const tiled = own && !!tiling[slot] && !baked;
    const r = slotRange(slot, id, surfs, baked || tiled ? null : entry);
    if (r && baked) r.from = 'baked';
    if (r && tiled) r.from = 'tiling';
    if (r) out.push(r);
  }
  return out;
}

/**
 * (P2-1004) The range of one baked texture as the game draws it (a wear state's albedo): `rgba` raw sRGB bytes (4 a
 * pixel), `mask` the alpha bytes of the same size that say which pixels lie on the model (the bake's own albedo: the
 * atlas space no island covers is transparent there), or null to keep every opaque pixel. Cut-out pixels (alpha under
 * half in the mask or the texture) are skipped. Returns a range row like slotRange's (`from: 'baked'`, texture), or null.
 */
export function textureRange(slot, rgba, mask = null) {
  const lv = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((mask ? mask[i + 3] : rgba[i + 3]) < 128) continue;
    lv.push(lumaLevel(toLinear([rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255])));
  }
  if (!lv.length) return null;
  lv.sort((a, b) => a - b);
  return { slot, id: slot, from: 'baked', min: r1(lv[0]), max: r1(lv[lv.length - 1]), low: r1(percentile(lv, 1)), high: r1(percentile(lv, 99)), metal: false, texture: true, samples: lv.length };
}

/** What is wrong with a range, as plain lines (empty when inside). */
export function rangeProblems(r, [lo, hi] = RANGE) {
  if (!r || r.from === 'exempt') return [];
  const p = [];
  const what = r.texture ? '1st percentile' : 'darkest';
  if (r.low < lo) p.push(`slot ${r.slot}: base colour ${what} ${r.low} sRGB is under ${lo}`);
  if (!r.metal && r.high > hi) p.push(`slot ${r.slot}: base colour ${r.texture ? '99th percentile' : 'brightest'} ${r.high} sRGB is over ${hi}`);
  return p;
}

/** The exception that covers a kind's slot (needs a reason), or null. `exceptions` the file's `exceptions` array. */
export function exceptionFor(kindId, r, exceptions = []) {
  for (const e of exceptions || []) {
    if (!e || e.kind !== kindId || !String(e.reason || '').trim()) continue;
    if (e.slot === '*' || e.slot === r.slot || e.slot === r.id) return e;
  }
  return null;
}

/** Problems of the exceptions file itself (an entry needs kind, slot and a reason). */
export function exceptionsProblems(file) {
  const p = [];
  if (file == null) return p;
  if (!Array.isArray(file.exceptions)) return ['base_colour_exceptions.json needs an `exceptions` array'];
  file.exceptions.forEach((e, i) => {
    if (!e?.kind) p.push(`exception ${i}: no kind`);
    if (!e?.slot) p.push(`exception ${i}: no slot (a material slot, a library id or *)`);
    if (!String(e?.reason || '').trim()) p.push(`exception ${i} (${e?.kind || '?'}): no reason, so it is not honoured`);
  });
  return p;
}

/**
 * Is this intake a new asset (refused when out of range) or an existing one (reported)? Existing: a code blockout, or
 * the kind already holds an intake record of the same source dated before CHECK_FROM.
 */
export function colourMode(kind, { source = null, blockout = false } = {}) {
  if (blockout || source === 'code_model' || source === 'code_parametric') return { refuse: false, why: 'a code blockout: reported, never refused (blockout is never approved)' };
  const prev = kind?.intake;
  if (prev && prev.source === source && String(prev.date || '') < CHECK_FROM) return { refuse: false, why: `an existing asset (taken in as ${source} on ${String(prev.date).slice(0, 10)}, before the check began): reported, not refused` };
  return { refuse: true, why: 'a new asset' };
}

/**
 * The base colour judgement of one model: {ok, ranges, problems (refusing), notes (reported only), excepted}.
 * `exceptions` the file's array; `mode` from colourMode.
 */
export function judgeBaseColour(kindId, ranges, { exceptions = [], mode = { refuse: true } } = {}) {
  const problems = [];
  const notes = [];
  const excepted = [];
  for (const r of ranges) {
    const p = rangeProblems(r);
    if (!p.length) continue;
    const e = exceptionFor(kindId, r, exceptions);
    if (e) { excepted.push({ slot: r.slot, reason: e.reason }); notes.push(...p.map((x) => `${x} (excepted: ${e.reason})`)); continue; }
    if (mode.refuse) problems.push(...p.map((x) => `${x}; base colours come from measurement or scans, never tuned to a lit pixel (or list it in harness/data/base_colour_exceptions.json with a reason)`));
    else notes.push(...p.map((x) => `${x} (${mode.why})`));
  }
  return { ok: problems.length === 0, ranges, problems, notes, excepted };
}

/** One printed line per slot: "<slot> <min> to <max> sRGB (judged <low> to <high>)". */
export function rangeLine(r) {
  if (r.from === 'exempt') return `${r.slot.padEnd(20)} not judged (${r.why})`;
  const judged = r.low !== r.min || r.high !== r.max ? ` (judged ${r.low} to ${r.high}${r.texture ? ', 1st to 99th percentile' : ''})` : '';
  return `${r.slot.padEnd(20)} ${r.min} to ${r.max} sRGB${judged}${r.from === 'tone' ? ' from the library tone' : ''}${r.from === 'baked' ? ' from the baked texture' : ''}${r.metal ? ', metal: low end only' : ''}`;
}

/**
 * The library materials' own tones (materials.json `surface` tone and tone2): a tone drawn as it is (no use_color, or
 * not white) outside the range. Returns [{id, tone, level, problems}] for every judged tone.
 */
export function materialToneRows(materials = {}) {
  const rows = [];
  for (const [id, e] of Object.entries(materials || {})) {
    const s = e?.surface;
    if (!s || e.exempt || e.class === 'glass') continue;
    for (const key of ['tone', 'tone2']) {
      if (!s[key]) continue;
      // a white tone on a use_color entry only passes the vertex colour through: the kinds' colours are judged instead
      if (Number(s.use_color || 0) > 0 && String(s[key]).toLowerCase() === '#ffffff') continue;
      const level = lumaLevel(toLinear(hexRgb(s[key])));
      const metal = Number(s.kind) === BARE_METAL;
      const problems = [];
      if (level < RANGE[0]) problems.push(`${key} ${s[key]} is ${level} sRGB, under ${RANGE[0]}`);
      if (!metal && level > RANGE[1]) problems.push(`${key} ${s[key]} is ${level} sRGB, over ${RANGE[1]}`);
      rows.push({ id, key, tone: s[key], level, metal, problems });
    }
  }
  return rows;
}
