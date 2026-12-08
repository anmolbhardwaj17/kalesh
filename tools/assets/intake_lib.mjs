// Asset intake gate (P2-150, system audit S1): the pure judgement of one model against its kind's spec in the asset
// library (harness/data/asset_library.json, P2-148). tools/assets/intake.mjs measures the model through Godot
// (tools/assets/intake.gd) and calls `judgeIntake` with what it measured; nothing here reads or writes files.
//
// The checks, one row each in the report: licence (and the source the class allows), triangles per LOD, LODs present,
// texel density, material slots mapped to library materials, collision, real-world size against the kind's range
// (harness/data/asset_sizes.json), pivot (base centre on the ground) and axes (+Y up, no mirroring, front -Z when a
// `front` marker is present). Vehicle kinds get the parts spec of P2-115 when it lands (`VEHICLE_RULES`).
// P2-949: the licence row also judges the maker class (sourced_model, blender_model, blender_bake; code_model only as
// a blockout) and asks a CC-BY model for its game/data/credits.json line.
// P2-827: the base_colour row judges each slot's drawn base colour against 30 to 240 sRGB (tools/assets/base_colour_lib.mjs):
// a new asset outside it is refused unless harness/data/base_colour_exceptions.json lists it with a reason; an existing
// asset or a code blockout is reported only.
import { measureRanges, judgeBaseColour, colourMode, OWN_MAKERS } from './base_colour_lib.mjs';
import { CLASSES, COLLISIONS, SOURCES, SOURCED_LICENCES, MADE_LICENCE, MAKER_CLASSES, specCheck, withState } from '../../harness/bin/asset_library_lib.mjs';

/** (P2-747) the pivot of a facade piece that hangs on a kit bay (asset_library spec.pivot): the bay's foot centre on the wall face. */
export const WALL_BAY_PIVOT = 'bay foot centre, on the wall face';
/** (P2-1011) the pivot of a fitting under a ceiling (a colonnade lamp): the mount's centre on the ceiling face, the body below it. */
export const CEILING_PIVOT = 'mount centre, under the ceiling';
/** (P2-1041) the pivot of a piece the placement fits to its data (a cable bay's floor, a clamp band on a pole, a coil
 * at a pole's foot: kit_cables and the wire mass pieces of tools/bake/areas/wire_mass.ts): no ground rule, the origin
 * centred on the piece across the ground (x and z within the tolerance), never below or above it by more than its height. */
export const FITTED_PIVOT = 'fitted to its data (no free pivot)';

/** Collision mesh name hints: Godot's import hints (-col, -colonly, -convcol, -convcolonly) and the common UCX_/COL_
 * prefixes. Returns the collision type, or null for a visible mesh. */
export function collisionOfName(name) {
  const s = String(name || '');
  if (/-convcol(only)?$/i.test(s) || /^UCX_/i.test(s)) return 'convex';
  if (/-col(only)?$/i.test(s) || /^COL_/i.test(s) || /_(col|collision)$/i.test(s)) return 'trimesh';
  return null;
}

/** Godot collision shape class to a library collision type. */
export const SHAPE_TYPES = { BoxShape3D: 'box', CapsuleShape3D: 'capsule', CylinderShape3D: 'capsule', SphereShape3D: 'convex', ConvexPolygonShape3D: 'convex', ConcavePolygonShape3D: 'trimesh' };

/** The LOD level of a visible mesh node: <part>_LOD<n> gives n, `far` or <x>_far the level after the last numbered
 * one (resolved in summarize), anything else null (an unleveled mesh, counted as level 0). */
export function lodOfName(name) {
  const s = String(name || '');
  if (/^far$|_far$/i.test(s)) return 'far';
  const m = /_lod(\d+)$/i.exec(s);
  return m ? Number(m[1]) : null;
}

/**
 * What the Godot measurement says, summed: triangles per LOD (visible meshes only), the LOD level names, collision
 * types, the material names of level 0, the size and centre of level 0, texel density over level 0's textured
 * surfaces, mirrored nodes and the front marker.
 */
export function summarize(m) {
  const visible = [];
  const collision = [];
  for (const mesh of m.meshes || []) {
    const c = collisionOfName(mesh.name);
    if (c) collision.push({ name: mesh.name, type: c });
    else visible.push({ ...mesh, lod: lodOfName(mesh.name) });
  }
  for (const s of m.shapes || []) collision.push({ name: s.name, type: SHAPE_TYPES[s.shape] || 'convex' });
  const numbered = visible.filter((v) => typeof v.lod === 'number').map((v) => v.lod);
  const farLevel = (numbered.length ? Math.max(...numbered) : 0) + 1;
  const levelOf = (v) => (v.lod === 'far' ? farLevel : v.lod ?? 0);
  const top = visible.length ? Math.max(...visible.map(levelOf)) : -1;
  const tris = Array.from({ length: top + 1 }, () => 0);
  const present = Array.from({ length: top + 1 }, () => false);
  for (const v of visible) { tris[levelOf(v)] += v.tris; present[levelOf(v)] = true; }
  const lod0 = visible.filter((v) => levelOf(v) === 0);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const v of lod0) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v.min[k]); hi[k] = Math.max(hi[k], v.max[k]); }
  const has = lod0.length > 0;
  const size = has ? hi.map((h, k) => +(h - lo[k]).toFixed(4)) : [0, 0, 0];
  const surfaces = lod0.flatMap((v) => v.surfaces || []);
  const materials = [...new Set(visible.flatMap((v) => (v.surfaces || []).map((s) => s.material)))];
  // (P2-1055) surface classes: a slot the glb names as tiling (m.tiling, from tilingOfGlb) draws a library surface set
  // by its tile UV (UV2) and is judged on its own; every other textured surface is the unique atlas
  const tiling = m.tiling || {};
  const textured = surfaces.filter((s) => !tiling[s.material] && Array.isArray(s.tex) && s.tex.length === 2 && s.worldArea > 0);
  let texel = 'procedural';
  let texelMin = null;
  if (textured.length) {
    const px = textured.reduce((a, s) => a + s.uvArea * s.tex[0] * s.tex[1], 0);
    const area = textured.reduce((a, s) => a + s.worldArea, 0);
    texel = Math.round(Math.sqrt(px / area));
    texelMin = Math.round(Math.min(...textured.map((s) => Math.sqrt((s.uvArea * s.tex[0] * s.tex[1]) / s.worldArea))));
  }
  const front = (m.markers || []).find((k) => /^front$|_front$/i.test(k.name)) || null;
  const tiled = [];
  for (const [slot, t] of Object.entries(tiling)) {
    const sf = surfaces.filter((x) => x.material === slot && x.worldArea > 0);
    const area = sf.reduce((a, x) => a + x.worldArea, 0);
    const uv2 = sf.reduce((a, x) => a + (x.uv2Area || 0), 0);
    // repeats of the tile a metre, from the tile UV over the surface (0 when it has none)
    const perM = area > 0 ? Math.sqrt(uv2 / area) : 0;
    tiled.push({ slot, set: t.set || null, tileM: t.tile_m ?? null, area: +area.toFixed(4), repeatsPerM: +perM.toFixed(4) });
  }
  const uniqueArea = textured.reduce((a, x) => a + x.worldArea, 0);
  return {
    tris, present, lodNames: visible.map((v) => v.name), collision, materials,
    size: { x: size[0], y: size[1], z: size[2], height: size[1], footprint: Math.max(size[0], size[2]) },
    bounds: has ? { min: lo, max: hi } : null,
    texelDensity: texel, texelMin, noUv: surfaces.filter((s) => s.hasUv === false).length,
    classes: { unique: { texel, area: +uniqueArea.toFixed(4) }, tiling: tiled },
    mirrored: (m.meshes || []).filter((v) => v.det < 0).map((v) => v.name),
    front: front ? front.pos : null,
  };
}

/** The real-world size range of a kind: the first sizes row whose match hits its id, else its class row (loose). */
export function sizeRangeFor(kind, sizes) {
  for (const r of sizes?.rows || []) if (new RegExp(r.match).test(kind.id)) return { height: r.height, footprint: r.footprint || null, row: r.match, loose: false };
  const c = sizes?.classes?.[kind.class];
  return c ? { height: c.height, footprint: c.footprint || null, row: `class ${kind.class}`, loose: true } : null;
}

/** Parses --map "a=b,c=d" into {a: 'b', c: 'd'}. Throws on a malformed pair. */
export function parseMap(text) {
  const out = {};
  if (!text) return out;
  for (const pair of String(text).split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^([^=]+)=([a-z0-9_]+)$/.exec(pair);
    if (!m) throw new Error(`--map needs slot=library_id pairs, got "${pair}"`);
    out[m[1].trim()] = m[2];
  }
  return out;
}

/**
 * (P2-1055) The tiling slots a .glb names: material extras `kalesh_tiling` {set, tile_m} written by
 * tools/assets/blender_bake.mjs on the slots that draw a library surface set by their tile UV (TEXCOORD_1) beside the
 * unique atlas. Returns {slot name: {set, tile_m}} ({} when none or not a glb). Reads only the JSON chunk. Pure.
 */
export function tilingOfGlb(buf) {
  try {
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    if (b.length < 20 || b.toString('ascii', 0, 4) !== 'glTF' || b.toString('ascii', 16, 20) !== 'JSON') return {};
    const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const out = {};
    for (const mt of json.materials || []) {
      const t = mt?.extras?.kalesh_tiling;
      if (t && typeof t.set === 'string' && mt.name) out[mt.name] = { set: t.set, tile_m: Number(t.tile_m) || null };
    }
    return out;
  } catch { return {}; }
}

/** Texel tolerance of a tiling slot against its library set (P2-1055): the set drawn within 10 percent of its own px
 * a metre, either way (under it the scan is stretched, over it the tile repeats small: bricks and slats shrink). */
export const TILE_TOL = 0.1;

/**
 * (P2-1055) The texel judgement per surface class. `s` summarize's output, `spec` the kind's spec, `sets` {set id:
 * {px_per_m, tile_m}} (the library's surface sets, game/assets/surfaces/<id>/set.json). Returns {unique: [why],
 * tiling: [{slot, set, texel, library, ok, why}]}. Unique surfaces against the kind's spec (90 percent), each tiling
 * slot against its set's own texel (TILE_TOL) and the set against the spec. Pure.
 */
export function texelClasses(s, spec, sets = {}) {
  const unique = [];
  if (typeof s.texelDensity === 'number' && spec.texelDensity && s.texelDensity < spec.texelDensity * 0.9) {
    unique.push(`texel density ${s.texelDensity} px/m over level 0${s.classes?.tiling?.length ? ' (unique class)' : ''}, the spec wants ${spec.texelDensity} (at least ${Math.round(spec.texelDensity * 0.9)})`);
  }
  const tiling = (s.classes?.tiling || []).map((t) => {
    const why = [];
    const set = sets?.[t.set];
    const ppm = set ? (Array.isArray(set.px_per_m) ? Math.min(...set.px_per_m) : Number(set.px_per_m)) : null;
    const tileM = set ? Number(set.tile_m) : null;
    let texel = null;
    if (!set || !ppm || !tileM) why.push(`${t.slot}: the surface set "${t.set}" is not in the library (game/assets/surfaces/<id>/set.json with px_per_m and tile_m)`);
    else {
      if (!t.repeatsPerM) why.push(`${t.slot}: no tile UV (UV2) on the slot: the set has nothing to draw by`);
      else {
        // the set's px over one tile, times the tiles a metre the surface carries
        texel = Math.round(ppm * tileM * t.repeatsPerM);
        if (texel < ppm * (1 - TILE_TOL)) why.push(`${t.slot}: ${t.set} drawn at ${texel} px/m, under its own ${ppm} px/m (the tile UV stretches it: ${fmt(1 / t.repeatsPerM)} m a repeat, the set is ${fmt(tileM)} m)`);
        if (texel > ppm * (1 + TILE_TOL)) why.push(`${t.slot}: ${t.set} drawn at ${texel} px/m, over its own ${ppm} px/m (the tile repeats small: ${fmt(1 / t.repeatsPerM)} m a repeat, the set is ${fmt(tileM)} m)`);
      }
      if (spec.texelDensity && ppm < spec.texelDensity * 0.9) why.push(`${t.slot}: the set ${t.set} holds ${ppm} px/m, the spec wants ${spec.texelDensity}`);
    }
    return { slot: t.slot, set: t.set, area: t.area, texel, library: ppm, ok: why.length === 0, why };
  });
  return { unique, tiling };
}

/** One line per surface class (P2-1055): what the intake and the bake print. */
export function classLines(s, tl = null) {
  const c = s?.classes;
  if (!c) return [];
  const lines = [`class unique  ${c.unique.texel} px/m over ${fmt(c.unique.area)} m2 (the atlas, against the kind's spec)`];
  for (const t of tl?.tiling || c.tiling.map((x) => ({ ...x, texel: null, library: null, ok: null }))) {
    lines.push(`class tiling  ${t.slot}: ${t.set}, ${t.texel ?? '?'} px/m against the set's ${t.library ?? '?'} over ${fmt(t.area)} m2${t.ok === false ? ' FAIL' : ''}`);
  }
  return lines;
}

/** The parts spec of vehicle kinds (P2-115). Empty until it lands; the intake then names it as not checked. */
export const VEHICLE_RULES = null;

const within = (v, [a, b]) => v >= a && v <= b;
const fmt = (n) => (Math.round(n * 1000) / 1000).toString();

/** Is a licence CC-BY (attribution needed)? CC-BY-SA, -NC and -ND are not taken (owner 2026-12-03: CC0 and CC-BY). */
export const isCcBy = (lic) => /^CC[- ]?BY[- ]?4\.0$/i.test(String(lic || '').trim());

const normUrl = (u) => String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();

/** The credits line (game/data/credits.json `lines`) that names this source page in its `source` (one or more pages,
 * comma separated), or null. Pure. */
export function creditFor(url, credits) {
  const want = normUrl(url);
  if (!want) return null;
  for (const line of credits?.lines || []) {
    const pages = String(line.source || '').split(/[,\s]+/).map(normUrl).filter(Boolean);
    if (pages.includes(want)) return line;
  }
  return null;
}

/** The maker class a .glb says it was made by: `asset.extras.kalesh_maker`, stamped by tools/assets/blender_bake.mjs
 * (and by the Blender build scripts), or null. Reads only the JSON chunk. Pure. */
export function glbMakerStamp(buf) {
  try {
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    if (b.length < 20 || b.toString('ascii', 0, 4) !== 'glTF' || b.toString('ascii', 16, 20) !== 'JSON') return null;
    const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const m = json?.asset?.extras?.kalesh_maker;
    return SOURCES.includes(m) ? m : null;
  } catch { return null; }
}

/**
 * Licence and source rules. `meta` {licence, source, url, author, blockout}; `credits` game/data/credits.json (its
 * `lines`), needed for a CC-BY licence. Returns {source, problems, credit} (credit: the id of the CC-BY line).
 * Without --source: CC0-1.0 means cc0_library (as before P2-949), CC-BY-4.0 means sourced_model.
 */
export function licenceCheck(kind, { licence, source, url, blockout = false }, { credits = null } = {}) {
  const p = [];
  const lic = licence ? String(licence).trim() : '';
  const src = source || (lic === 'CC0-1.0' ? 'cc0_library' : isCcBy(lic) ? 'sourced_model' : null);
  const makers = CLASSES[kind.class]?.makers || [];
  const hasUrl = /^https?:\/\//.test(String(url || ''));
  if (!lic) p.push('no licence recorded: pass --licence (CC0-1.0, CC-BY-4.0, "owner, <tool> commercial use", ...)');
  if (!src) p.push(`no source: pass --source (${makers.join(', ')})`);
  else if (!SOURCES.includes(src)) p.push(`unknown source ${src} (${SOURCES.filter((x) => x !== 'none').join(', ')})`);
  else if (!makers.includes(src)) p.push(`source ${src} is not allowed for class ${kind.class} (allowed: ${makers.join(', ')})`);
  if (src === 'cc0_library') {
    if (lic && lic !== 'CC0-1.0') p.push(`a CC0 library mesh needs licence CC0-1.0, got "${lic}"`);
    if (!hasUrl) p.push('a CC0 library mesh needs its source page: pass --url https://...');
  }
  if (src === 'sourced_model') {
    if (lic && !SOURCED_LICENCES.includes(lic)) p.push(`a sourced model needs licence ${SOURCED_LICENCES.join(' or ')} (owner 2026-12-03: CC0 and CC-BY only), got "${lic}"`);
    if (!hasUrl) p.push('a sourced model needs its source page: pass --url https://...');
  }
  if ((src === 'blender_model' || src === 'blender_bake') && lic && lic !== MADE_LICENCE && !SOURCED_LICENCES.includes(lic)) {
    p.push(`a ${src} carries "${MADE_LICENCE}" (made by the project) or the licence of its sourced part (${SOURCED_LICENCES.join(' or ')}), got "${lic}"`);
  }
  if ((src === 'blender_model' || src === 'blender_bake') && SOURCED_LICENCES.includes(lic) && !hasUrl) p.push(`a ${src} from a sourced part needs the part's page: pass --url https://...`);
  // (P2-949) code is blockout only: it comes in only when the caller says so, and never becomes approved
  if (src === 'code_model' && !blockout) p.push(`code_model is blockout only (owner 2026-12-03): pass --blockout to take it in as a blockout, or bring a ${MAKER_CLASSES.join(', ')}`);
  if (blockout && src && src !== 'code_model' && src !== 'code_parametric') p.push(`--blockout is for code models only, the source is ${src}`);
  let credit = null;
  if (isCcBy(lic)) {
    if (!hasUrl) p.push('a CC-BY model needs its source page: pass --url https://...');
    else {
      const line = creditFor(url, credits);
      if (!line) p.push(`a CC-BY model needs its credits line: add a line to game/data/credits.json whose source names ${url}`);
      else credit = line.id || null;
    }
  }
  if (src === 'ai_3d' && !url) p.push('an AI 3D mesh needs the approved picture or the tool page: pass --url');
  return { source: src, problems: p, credit };
}

/**
 * Judges a measured model against a library kind. `measure` is the Godot measurement (intake.gd), `meta` {licence,
 * source, url, author}, `map` {slot name: library id}, `materialIds` a Set of game/data/materials.json ids, `sizes`
 * harness/data/asset_sizes.json. Returns {ok, reasons, warnings, checks: [{check, ok, value, limit, why}], measured,
 * summary, source}. A reason starts with its check name.
 */
export function judgeIntake(kind, measure, { meta = {}, map = {}, materialIds = null, sizes = null, credits = null, materials = null, exceptions = [], wearRanges = [], surfaceSets = {} } = {}) {
  const checks = [];
  const warnings = [];
  const row = (check, ok, value, limit, why = []) => checks.push({ check, ok, value, limit, why });
  const spec = kind.spec || {};
  // a parametric kind is built from its data in code (a bed outline, a plot edge); only its repeating module, one bay
  // of `spec.bay.lengthM`, may come in as a model, and is judged like a prop with the bay's budget (P2-155)
  if (kind.class === 'parametric' && !(spec.bay && Array.isArray(spec.tris))) {
    row('class', false, kind.class, 'not parametric', ['a parametric kind is built from the map data in code (asset_library.mjs table), never imported; only its bay module (spec.bay with its triangle budget) may be']);
    return finish(kind, checks, warnings, null, null, null);
  }
  if (kind.class === 'parametric') warnings.push(`parametric: judged as its bay module of ${spec.bay.lengthM} m; the game lays the bays along the kind's data`);
  const s = summarize(measure);
  const lic = licenceCheck(kind, meta, { credits });
  row('licence', lic.problems.length === 0, { licence: meta.licence || null, source: lic.source, url: meta.url || null, ...(lic.credit ? { credit: lic.credit } : {}), ...(meta.blockout ? { blockout: true } : {}) }, 'licence recorded; source allowed for the class; CC-BY with its credits line; code only as blockout', lic.problems);

  // triangles and LODs
  const want = Array.isArray(spec.tris) ? spec.tris : [];
  const lodWhy = [];
  if (!s.tris.length) lodWhy.push('no visible mesh');
  if (s.tris.length < want.length) lodWhy.push(`${s.tris.length} LOD level${s.tris.length === 1 ? '' : 's'}, the spec wants ${want.length}: name the meshes <part>_LOD0 to <part>_LOD${want.length - 1}${want.length > 1 ? ' (the last may be `far`)' : ''}`);
  s.present.forEach((p, i) => { if (!p) lodWhy.push(`level ${i} is missing between named levels`); });
  for (let i = 1; i < s.tris.length; i++) if (s.tris[i] > s.tris[i - 1]) lodWhy.push(`LOD${i} (${s.tris[i]} triangles) is heavier than LOD${i - 1} (${s.tris[i - 1]})`);
  row('lods', lodWhy.length === 0, s.tris.length, want.length, lodWhy);
  const triWhy = [];
  want.forEach((max, i) => { if (s.tris[i] != null && s.tris[i] > max) triWhy.push(`LOD${i} has ${s.tris[i]} triangles, the ${spec.budget} budget is ${max}`); });
  if (s.tris.length > want.length && want.length) warnings.push(`triangles: ${s.tris.length - want.length} level(s) past the spec's ${want.length} (not budgeted)`);
  row('triangles', triWhy.length === 0, s.tris, want, triWhy);

  // texel density
  // (P2-1055) per surface class: the unique atlas against the spec, each tiling slot against its library set
  const tc = texelClasses(s, spec, surfaceSets);
  const tWhy = tc.unique;
  if (s.texelDensity === 'procedural') warnings.push('texel: no embedded texture; the library materials the slots map to decide the detail');
  if (s.noUv) warnings.push(`texel: ${s.noUv} surface(s) of level 0 have no UVs (only world-projected library materials work on them)`);
  row('texel', tWhy.length === 0, s.texelDensity, spec.texelDensity, tWhy);
  if (tc.tiling.length) {
    row('texel_tiling', tc.tiling.every((t) => t.ok), tc.tiling.map(({ slot, set, texel, library }) => ({ slot, set, texel, library })), `each tiling slot within ${TILE_TOL * 100} percent of its set's own px a metre`, tc.tiling.flatMap((t) => t.why));
  }
  s.texelClasses = tc;

  // material slots
  const mWhy = [];
  const mapped = [];
  for (const name of s.materials) {
    const id = map[name] || name;
    if (!name) mWhy.push('a surface has no material: give every slot a material named after a library material');
    else if (materialIds && !materialIds.has(id)) mWhy.push(`material slot "${name}" maps to no library material${map[name] ? ` (--map gave ${id}, not in game/data/materials.json)` : ': rename it to a game/data/materials.json id or pass --map'}`);
    else mapped.push(id);
  }
  const ids = [...new Set(mapped)];
  if (Array.isArray(spec.materialSlots) && ids.length > spec.materialSlots.length) mWhy.push(`${ids.length} library materials, the spec allows ${spec.materialSlots.length}`);
  for (const id of ids) if (Array.isArray(spec.materialSlots) && !spec.materialSlots.includes(id)) warnings.push(`materials: ${id} is not one of the kind's usual slots (${spec.materialSlots.join(', ')})`);
  row('materials', mWhy.length === 0, s.materials.map((n) => (map[n] ? `${n}=${map[n]}` : n)), spec.materialSlots, mWhy);

  // collision
  const types = [...new Set(s.collision.map((c) => c.type))];
  const col = types.length === 0 ? 'none' : types.length > 1 || s.collision.length > 1 ? 'compound' : types[0];
  const cWhy = [];
  // a lead's collision is the character body's capsule in the game, never a mesh in the file
  const bodyCollision = kind.class === 'hero_character';
  if (bodyCollision) warnings.push('collision: a lead collides through its character body capsule (game code), not a shape in the file');
  else if (spec.collision && spec.collision !== 'none' && col === 'none') cWhy.push(`no collision shape, the spec wants ${spec.collision}: add a mesh named <name>-colonly (or -convcolonly) or a collision shape`);
  if (!bodyCollision && spec.collision && spec.collision !== 'none' && col !== 'none' && col !== spec.collision) warnings.push(`collision: ${col}, the spec names ${spec.collision}`);
  row('collision', cWhy.length === 0, col, spec.collision, cWhy);

  // real-world size
  const range = sizeRangeFor(kind, sizes);
  const zWhy = [];
  if (!range) zWhy.push(`no real-world size range for ${kind.id}: add a row to harness/data/asset_sizes.json`);
  else {
    if (range.loose) warnings.push(`size: no row for ${kind.id} in harness/data/asset_sizes.json, checked against the loose ${range.row} range`);
    const h = s.size.height;
    if (!within(h, range.height)) {
      let hint = '';
      if (within(h / 100, range.height)) hint = ': it looks authored in centimetres (100 times too big)';
      else if (within(h * 100, range.height)) hint = ': it looks 100 times too small';
      else if (within(s.size.z, range.height)) hint = ': its depth fits the height range, it looks +Z up (export with +Y up)';
      zWhy.push(`height ${fmt(h)} m is outside ${range.height.join(' to ')} m${hint}`);
    }
    if (range.footprint && !within(s.size.footprint, range.footprint)) zWhy.push(`footprint ${fmt(s.size.footprint)} m is outside ${range.footprint.join(' to ')} m`);
  }
  row('scale', zWhy.length === 0, s.size, range, zWhy);

  // pivot: base centre on the ground
  const pWhy = [];
  if (s.bounds) {
    const h = s.size.height;
    const tolY = Math.max(0.02, 0.02 * h);
    const tolXZ = Math.max(0.05, 0.1 * s.size.footprint);
    const cx = (s.bounds.min[0] + s.bounds.max[0]) / 2;
    const cz = (s.bounds.min[2] + s.bounds.max[2]) / 2;
    if (spec.pivot === WALL_BAY_PIVOT) {
      // (P2-747) a facade piece hangs on a kit bay: its pivot is the bay's foot centre on the wall face (z 0), its back
      // on the wall (0 to 0.35 m behind the face for a parapet carried over the roof), parts may hang below the foot
      if (Math.abs(cx) > tolXZ) pWhy.push(`the centre is at x ${fmt(cx)} m, a wall bay's pivot is its foot centre (within ${fmt(tolXZ)} m)`);
      if (s.bounds.max[2] < -0.06 || s.bounds.max[2] > 0.35) pWhy.push(`the back is at z ${fmt(s.bounds.max[2])} m, a wall bay's back must sit on the wall (z -0.06 to 0.35)`);
      if (s.bounds.min[1] < -0.6) pWhy.push(`the foot is at y ${fmt(s.bounds.min[1])} m, a wall bay hangs at most 0.6 m below its pivot`);
    } else if (spec.pivot === CEILING_PIVOT) {
      // (P2-1011) a ceiling fitting: its top on the ceiling face (y 0), centred under its mount, nothing above it
      if (Math.abs(s.bounds.max[1]) > tolY) pWhy.push(`the top is at y ${fmt(s.bounds.max[1])} m, a ceiling fitting's pivot is its mount on the ceiling face (within ${fmt(tolY)} m)`);
      if (Math.abs(cx) > tolXZ || Math.abs(cz) > tolXZ) pWhy.push(`the centre is at x ${fmt(cx)}, z ${fmt(cz)} m, the pivot must be the mount's centre (within ${fmt(tolXZ)} m)`);
    } else if (spec.pivot === FITTED_PIVOT) {
      // (P2-1041) a piece fitted by its placement: centred across the ground, its origin within its own height of it
      if (Math.abs(cx) > tolXZ || Math.abs(cz) > tolXZ) pWhy.push(`the centre is at x ${fmt(cx)}, z ${fmt(cz)} m, a fitted piece is centred on its origin (within ${fmt(tolXZ)} m)`);
      if (s.bounds.min[1] > 2 * h + 0.5 || s.bounds.max[1] < -(h + 0.5)) pWhy.push(`the body (y ${fmt(s.bounds.min[1])} to ${fmt(s.bounds.max[1])} m) is far from its origin`);
    } else {
      if (Math.abs(s.bounds.min[1]) > tolY) pWhy.push(`the base is at y ${fmt(s.bounds.min[1])} m, the pivot must sit on the ground (within ${fmt(tolY)} m)`);
      if (Math.abs(cx) > tolXZ || Math.abs(cz) > tolXZ) pWhy.push(`the centre is at x ${fmt(cx)}, z ${fmt(cz)} m, the pivot must be the base centre (within ${fmt(tolXZ)} m)`);
    }
  }
  row('pivot', pWhy.length === 0, s.bounds, spec.pivot, pWhy);

  // axes
  const aWhy = [];
  if (s.mirrored.length) aWhy.push(`mirrored (negative scale) on ${s.mirrored.join(', ')}: no mirroring anywhere`);
  if (s.front && !(s.front[2] < 0)) aWhy.push(`the front marker is at z ${fmt(s.front[2])}: the model's front faces -Z`);
  if (!s.front) warnings.push('axes: no `front` marker node, so front -Z is not checked (add an empty named front)');
  row('axes', aWhy.length === 0, { mirrored: s.mirrored, front: s.front }, spec.axes, aWhy);

  // (P2-827) base colour per slot, as the game draws it; `materials` is game/data/materials.json `materials`
  // (P2-1004) a Blender-made model draws its own baked maps: its slots and its wear states (`wearRanges`, measured from
  // the maps beside the model by intake.mjs) are judged on the baked textures
  const own = OWN_MAKERS.includes(lic.source);
  const ranges = [...measureRanges(measure, { map, materials: materials || {}, own, tiling: measure?.tiling || {} }), ...(own ? wearRanges || [] : [])];
  const mode = colourMode(kind, { source: lic.source, blockout: !!meta.blockout });
  const bc = judgeBaseColour(kind.id, ranges, { exceptions, mode });
  if (!ranges.length) warnings.push('base colour: not measured (the measurement has no colour per surface)');
  for (const n of bc.notes) warnings.push(`base colour: ${n}`);
  row('base_colour', bc.ok, ranges, '30 to 240 sRGB (metal: 30 and up); exceptions in harness/data/base_colour_exceptions.json', bc.problems);

  if (kind.class === 'vehicle') {
    if (VEHICLE_RULES) row('vehicle_parts', true, null, 'P2-115', []);
    else warnings.push('vehicle: the parts spec (P2-115) has not landed, so wheels, doors and pivots are not checked');
  }
  if (kind.class === 'hero_character') warnings.push('character: the skeleton and skin are not checked by the intake');

  const measured = { tris: s.tris, texelDensity: s.texelDensity, materials: ids, collision: bodyCollision ? spec.collision : col, scale: 1 };
  const baseColour = ranges.filter((r) => r.from !== 'exempt').map((r) => ({ slot: r.slot, min: r.min, max: r.max, low: r.low, high: r.high }));
  // the library's own spec rule must agree (the same numbers move the kind's state later)
  const lib = specCheck({ spec, measured }, materialIds);
  if (checks.every((c) => c.ok) && !lib.ok) row('library_spec', false, lib.problems, 'asset_library_lib specCheck', lib.problems);
  if (lic.source === 'code_model' && meta.blockout) warnings.push('blockout: a code model stands in until its sourced, Blender-built or Blender-baked model passes (P2-949); it is never approved');
  return { ...finish(kind, checks, warnings, measured, s, lic.source, { blockout: lic.source === 'code_model' && !!meta.blockout, credit: lic.credit }), baseColour };
}

function finish(kind, checks, warnings, measured, summary, source, extra = {}) {
  const reasons = checks.filter((c) => !c.ok).flatMap((c) => c.why.map((w) => `${c.check}: ${w}`));
  return { kind: kind.id, class: kind.class, ok: reasons.length === 0, reasons, warnings, checks, measured, summary, source, blockout: !!extra.blockout, credit: extra.credit || null };
}

/** The intake record kept on the kind in the asset library after a pass (state candidate until judged in place). */
export function intakeRecord({ verdict, meta, files, sha256, date, report }) {
  return {
    state: 'candidate',
    stateReason: verdict.blockout
      ? 'code_model blockout (P2-949): stands in until a sourced, Blender-built or Blender-baked model passes; never approved'
      : 'passed the intake; an asset is approved only after a critic or the judge scores it in place',
    source: verdict.source, licence: meta.licence, sourceUrl: meta.url || null, ...(meta.author ? { author: meta.author } : {}),
    ...(verdict.blockout ? { blockout: true } : {}), ...(verdict.credit ? { credit: verdict.credit } : {}),
    files, sha256, measured: verdict.measured, date, report,
  };
}

/** Puts the intake record on the kind (refuses an unknown kind) and derives its state again from the evidence
 * (P2-949: a code_model blockout record takes an approved kind back to candidate at once, not at the next sync).
 * Pure: returns the changed kind. */
export function recordIntake(lib, id, rec, { materialIds = null } = {}) {
  const i = (lib.kinds || []).findIndex((k) => k.id === id);
  if (i < 0) throw new Error(`${id} is not in the asset library`);
  lib.kinds[i] = withState({ ...lib.kinds[i], intake: rec }, materialIds);
  return lib.kinds[i];
}

export { COLLISIONS };
export { makerCounts, makerOf, isBlockout } from '../../harness/bin/asset_library_lib.mjs';
