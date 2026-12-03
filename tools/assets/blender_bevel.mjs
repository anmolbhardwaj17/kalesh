// The bevel and weld pass of the Blender bake (P2-830, harness/design/BLENDER_TASKS.md A3): the pure half. The Blender
// half is tools/assets/bevel_blender.py, which bake_blender.py runs on the game mesh after the high is built and
// before the bake UV is made, so the maps are baked onto the mesh that ships:
//   1. weld: merge by distance (0.1 mm) on every level, then mark every edge sharper than the angle as sharp;
//   2. bevel: on LOD0 a one segment chamfer of 2 to 6 mm on those hard edges (clamped where two meet), its normals
//      hardened, so an arris catches a thin line of light at 1.5 to 3 m instead of a razor edge;
//   3. weighted normals (face area, sharp edges kept) on every level, so a large flat face stays flat beside its chamfer.
// A chamfer costs triangles. LOD0 must stay inside the kind's budget (harness/data/asset_library.json spec.tris): the
// pass tries the angles in turn (30, then 45, then 60 degrees: fewer edges each time) and, when even the sharpest
// edges overrun the budget, keeps no geometric chamfer on LOD0 and lets the high's rounded arris carry the edge through
// the baked normal map (the usual way for a tight prop; the report says which it took).

export const BEVEL_MIN_MM = 2;
export const BEVEL_MAX_MM = 6;
export const BEVEL_DEFAULT_MM = 3;
/** Per kind chamfer widths (mm): sawn wood and welded iron 4, cast concrete 3, roto-moulded plastic 6 (big radii). */
export const BEVEL_KIND_MM = { handcart: 4, bollard_striped: 3, barricade_water_red: 6 };
export const BEVEL_ANGLES = [30, 45, 60];
export const WELD_M = 0.0001;

/**
 * The --bevel value: a width in mm (2 to 6), `off`, or nothing (the kind's width, else 3 mm). Returns the width in mm
 * or null for off. Throws a plain message on a bad value.
 */
export function parseBevel(v, kind = '') {
  if (v == null || v === true) return BEVEL_KIND_MM[kind] ?? BEVEL_DEFAULT_MM;
  if (v === false || String(v).toLowerCase() === 'off') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < BEVEL_MIN_MM || n > BEVEL_MAX_MM) {
    throw new Error(`--bevel takes a width from ${BEVEL_MIN_MM} to ${BEVEL_MAX_MM} mm, or off; got ${v}`);
  }
  return n;
}

/**
 * The bevel job for bake_blender.py, or null when the pass is off. `tris` is the kind's triangle budget per level
 * (spec.tris; null: no budget known, the first angle is kept).
 */
export function bevelJob({ mm, tris = null, py }) {
  if (mm == null) return null;
  return {
    py, width_m: mm / 1000, segments: 1, angles: [...BEVEL_ANGLES], weld_m: WELD_M,
    budget: Array.isArray(tris) ? tris.map(Number) : null, bevel_lods: [0],
  };
}

/**
 * Picks the chamfer of LOD0 from the triangle counts Blender measured per angle (`tried`: [{angle, tris}] in the
 * order tried) against the budget. Returns {angle, tris, chamfer} for the first that fits, or {angle: null, tris:
 * base, chamfer: false} when none does. Pure: bevel_blender.py does the same walk, this is its tested rule.
 */
export function pickChamfer(tried, budget, base) {
  for (const t of tried) if (budget == null || t.tris <= budget) return { angle: t.angle, tris: t.tris, chamfer: true };
  return { angle: null, tris: base, chamfer: false };
}

/** One line for the bake's printout from done.json's `bevel` block. */
export function bevelLine(b) {
  if (!b) return 'bevel off';
  const l0 = (b.lods || []).find((l) => l.lod === 0) || {};
  const none = l0.chamfer && l0.after === l0.before;
  const chamfer = none ? `no LOD0 edge over ${l0.angle} degrees (nothing to chamfer)`
    : l0.chamfer ? `${Math.round(b.width_m * 1000)} mm chamfer on edges over ${l0.angle} degrees` : 'no chamfer on LOD0 (budget), the rounded arris is in the normal map';
  const counts = (b.lods || []).map((l) => `LOD${l.lod} ${l.before} to ${l.after}`).join(', ');
  return `bevel ${chamfer}; weld ${b.weld_m * 1000} mm, weighted normals; triangles ${counts}${b.budget ? ` (budget ${b.budget.join(', ')})` : ''}`;
}
