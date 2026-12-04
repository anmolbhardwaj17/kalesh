// Asset library (P2-148, system audit S1 and S17, target system 4): one entry per visible object kind with its class,
// source, licence, files, spec, score and state. harness/data/asset_library.json is written by harness/bin/asset_library.mjs
// (sync from the reality catalog, add, set, measure); this file is the pure logic: the source table by class, the spec
// budgets (harness/design/FIDELITY_BAR.md "Budgets" row 2), the state rule and the validator. No file access.
//
// The state rule (owner 2026-11-17: "the source follows the quality bar, not the method"):
//   placeholder  below its spec (not measured yet, or a measured number over budget) or below the judge (a failing
//                score), or no source yet. Never "because it is made in code".
//   candidate    passes its spec; no passing score from the independent judge yet.
//   approved     passes its spec and holds a passing score that is verified (independent judge, P2-137), and (P2-950)
//                carries a look-dev record whose reader check holds, or is one of the 24 kinds approved before look-dev
//                with the same model (tools/assets/lookdev_lock_lib.mjs).
import { countedPass, meetsBar, scorerOf, counts, VIEW_CLASSES, barOf } from '../../tools/reality/scores.mjs';
import { lookdevHolds, lookdevProblems, lockApproves, BEFORE_LOOKDEV_TEXT, BY_LOCK, LOCK_MAKERS } from '../../tools/assets/lookdev_lock_lib.mjs';

// (P2-949, enforcement E2, owner 2026-12-03 "real model or scan first, a script only when none fits; code only places")
// three maker classes say how a model was made: sourced_model (a CC0 or CC-BY model with its page, a CC-BY one with
// its game/data/credits.json line), blender_model (the mesh built in Blender) and blender_bake (Blender detail baked
// onto a code mesh). code_model is blockout only from now on: a new code_model intake needs --blockout and a blockout
// kind never derives approved. cc0_library stays for the CC0 meshes taken in before P2-949.
export const MAKER_CLASSES = ['sourced_model', 'blender_model', 'blender_bake'];
export const SOURCES = ['code_parametric', 'code_model', 'cc0_library', 'ai_3d', 'owner_upload', ...MAKER_CLASSES, 'none'];
/** The licence of a model the project made itself in Blender (a recipe or a hand-built mesh). */
export const MADE_LICENCE = 'own work (project)';
/** Licences a sourced model may carry (owner 2026-12-03: "CC0 and CC-BY"); CC-BY needs its credits line. */
export const SOURCED_LICENCES = ['CC0-1.0', 'CC-BY-4.0'];
export const SOURCE_TEXT = {
  code_parametric: 'agent code, parametric from data (roads, kerbs, walls, shells)',
  code_model: 'agent code, scripted modelling: blockout only since 2026-12-03 (P2-949), never approved',
  sourced_model: 'a CC0 or CC-BY model with its page (CC-BY with its game/data/credits.json line)',
  blender_model: 'a mesh built in Blender (project recipe or a sourced part)',
  blender_bake: 'Blender detail (recipe or scan) baked onto a code mesh',
  cc0_library: 'CC0 mesh library',
  ai_3d: 'AI image-to-3D from an approved picture',
  owner_upload: 'owner upload',
  none: 'no source yet',
};
export const STATES = ['placeholder', 'candidate', 'approved'];
export const COLLISIONS = ['none', 'box', 'convex', 'capsule', 'trimesh', 'compound'];
export const CODE_LICENCE = 'own code (project)';
export const AXES = '+X east, +Y up, -Z north (model front -Z), 1 unit = 1 m, no mirroring';

/** The source table: who makes each class, in order of preference. `makers` is also the allowed set. */
export const CLASSES = {
  parametric: {
    label: 'Parametric shapes',
    examples: 'roads, kerbs, medians, markings, walls and fences, building shells and facade modules, bridges, flyovers, tunnels, tracks, ground cuts',
    who: 'Agent code from the data (parametric).',
    makers: ['code_parametric', 'code_model', 'blender_model', 'blender_bake'],
  },
  hard_surface: {
    label: 'Simple hard-surface props',
    examples: 'lamps, lanterns, pillars, railings, bollards, signs, stalls, carts, barriers, bins, huts, goods, AC units',
    who: 'A sourced model (CC0 or CC-BY) first, else a mesh built or detail baked in Blender; agent code only as blockout (P2-949).',
    makers: ['sourced_model', 'blender_model', 'blender_bake', 'cc0_library', 'ai_3d', 'code_model'],
  },
  organic: {
    label: 'Organic and complex',
    examples: 'trees, shrubs, people in crowds, animals',
    who: 'CC0 library or AI image-to-3D from an approved picture; agent code only when its spec and the judge pass it. The owner\'s MakeHuman bodies and packs for the crowd (decisions.md 2026-11-28, P2-700) are owner uploads, each with its licence.',
    makers: ['sourced_model', 'cc0_library', 'ai_3d', 'blender_model', 'blender_bake', 'code_model', 'owner_upload'],
  },
  landmark: {
    label: 'Landmarks',
    examples: 'India Gate, Red Fort, Jama Masjid, CP circle',
    who: 'Built in Blender from dated reference photos (or Blender detail on a code mesh); AI image-to-3D for ornament from an approved picture; agent code only as blockout (P2-949).',
    makers: ['blender_model', 'blender_bake', 'sourced_model', 'ai_3d', 'cc0_library', 'code_model'],
  },
  vehicle: {
    label: 'Vehicles',
    examples: 'cars, autos, scooters, buses, trucks',
    who: 'Owner uploads (agents cannot make them well); a CC0 mesh if one passes; code stand-ins until then.',
    makers: ['owner_upload', 'sourced_model', 'blender_model', 'blender_bake', 'cc0_library', 'ai_3d', 'code_model'],
  },
  hero_character: {
    label: 'Player and hero characters',
    examples: 'the three leads',
    who: 'Owner (AI 3D plus an auto rig, no-skill steps).',
    makers: ['owner_upload', 'ai_3d'],
  },
};

/** Triangle budgets per LOD by asset class. [S/E/M] rows are FIDELITY_BAR.md "Budgets" row 2; `est` rows are not in
 * that table yet (our estimate, to be measured). tris null: a parametric kind is charged to the frame budget of its
 * system (perf scenario), not per piece. */
export const BUDGETS = {
  small_prop: { tris: [400, 160, 40], texel: 512, ref: 'FIDELITY_BAR row 2: small prop 400' },
  medium_prop: { tris: [2000, 800, 200], texel: 512, ref: 'FIDELITY_BAR row 2: medium prop 2,000' },
  hero_prop: { tris: [6000, 2400, 600], texel: 512, ref: 'FIDELITY_BAR row 2: hero prop 6,000' },
  street_lamp: { tris: [300, 120, 30], texel: 512, ref: 'FIDELITY_BAR row 2: street lamp 300' },
  facade_bay: { tris: [600, 150], texel: 512, ref: 'FIDELITY_BAR row 2: facade bay 600 / 150, shell past 125 m' },
  shop_front: { tris: [900, 225], texel: 512, ref: 'FIDELITY_BAR row 2: shop front bay 900' },
  parked_vehicle: { tris: [8000, 3200, 800], texel: 512, ref: 'FIDELITY_BAR row 2: parked vehicle 8,000' },
  player_vehicle: { tris: [40000, 8000, 3200, 800], texel: 512, ref: 'FIDELITY_BAR row 2: player vehicle 40,000 (any traffic vehicle can be taken)' },
  lead_character: { tris: [30000], texel: 512, ref: 'FIDELITY_BAR row 2: lead character 30,000' },
  crowd_member: { tris: [6000, 2000, 400], texel: 512, ref: 'FIDELITY_BAR row 2: crowd member 6,000' },
  crowd_hair: { tris: [3600, 1200], texel: 512, ref: 'est: one hair style of a crowd member (game/data/people/hair.json tris; near whole, mid a lighter shell, far none)' },
  hero_landmark: { tris: [150000, 40000], texel: 512, ref: 'FIDELITY_BAR row 2: hero landmark 150,000; level 1 from 350 m' },
  tree: { tris: [6000, 2000, 12], texel: 512, ref: 'est: hero prop row, card past 150 m (FIDELITY_BAR row 5)' },
  shrub: { tris: [1500, 500, 12], texel: 512, ref: 'est: between medium and small prop, card far' },
  parametric: { tris: null, texel: 512, ref: 'frame budget of its system (perf scenario); 512 px per metre within 3 m (FIDELITY_BAR row 1)' },
};

/** Break plans (for P3 destruction) by family: named parts with collision, mass (kg) and strength (the impulse in N s
 * that breaks the part loose: a 1,000 kg car at 30 km/h carries about 8,300). Drafts until P3 tunes them. */
export const BREAK_FAMILIES = {
  pole: [['pole', 'capsule', 60, 1500], ['head', 'box', 8, 300], ['base', 'box', 40, 4000]],
  barrier: [['frame', 'convex', 25, 900], ['panel', 'box', 6, 250], ['feet', 'box', 4, 400]],
  cart: [['body', 'box', 60, 1200], ['wheel', 'convex', 5, 300], ['canopy', 'box', 6, 150], ['goods', 'box', 10, 80]],
  hut: [['walls', 'box', 300, 6000], ['roof', 'box', 80, 2500], ['door', 'box', 25, 900], ['glass', 'box', 6, 60]],
  bin: [['body', 'convex', 8, 400], ['lid', 'box', 1.5, 80]],
  bench: [['seat', 'box', 20, 800], ['legs', 'box', 15, 1500]],
  stack: [['unit', 'box', 4, 120]],
  machine: [['body', 'box', 150, 3000], ['panel', 'box', 4, 200], ['fan', 'convex', 3, 150]],
};
export function breakPlan(family) {
  const parts = BREAK_FAMILIES[family];
  if (!parts) return null;
  return { family, status: 'draft', for: 'P3', parts: parts.map(([name, collision, massKg, strength]) => ({ name, collision, massKg, strength })) };
}

const ID_RE = /^[a-z0-9_]+$/;
const has = (re) => (e) => re.test(e.id);

/** Class, budget, materials, collision, scale and break family of a catalog entry (first matching row wins). */
const RULES = [
  // the crowd's bodies and the street animals (P2-162): organic, not the leads' class (the source table: people in crowds, animals)
  [(e) => e.kind === 'character' && /^(crowd|animal)_/.test(e.id), { cls: 'organic', budget: 'crowd_member', mats: ['character_lead'], col: 'capsule', scale: [0.82, 1.02] }],
  // the MakeHuman crowd's hair styles and colours (P2-706, P2-771): organic, worn by a crowd member, no collision of their own
  [(e) => e.kind === 'crowd_hair', { cls: 'organic', budget: 'crowd_hair', mats: ['character_lead'], col: 'none', scale: [0.82, 1.02] }],
  [(e) => e.kind === 'character', { cls: 'hero_character', budget: 'lead_character', mats: ['character_lead'], col: 'capsule', scale: [1, 1] }],
  [(e) => e.kind === 'vehicle' && /^traffic_/.test(e.id), { cls: 'vehicle', budget: 'player_vehicle', mats: ['vehicle_body', 'vehicle_glass'], col: 'convex', scale: [1, 1] }],
  [(e) => e.kind === 'vehicle', { cls: 'vehicle', budget: 'parked_vehicle', mats: ['vehicle_body', 'vehicle_glass'], col: 'convex', scale: [1, 1] }],
  [(e) => e.kind === 'landmark', { cls: 'landmark', budget: 'hero_landmark', mats: ['stone_sandstone_red', 'stone_sandstone_buff', 'landmark_far'], col: 'trimesh', scale: [1, 1] }],
  [(e) => e.kind === 'vegetation' && /^veg_tree_/.test(e.id), { cls: 'organic', budget: 'tree', mats: ['foliage'], col: 'capsule', scale: [0.8, 1.25] }],
  [(e) => e.kind === 'vegetation' && /hedge/.test(e.id), { cls: 'organic', budget: 'shrub', mats: ['foliage'], col: 'box', scale: [0.9, 1.1] }],
  [(e) => e.kind === 'vegetation', { cls: 'organic', budget: 'shrub', mats: ['foliage'], col: 'none', scale: [0.8, 1.2] }],
  [(e) => e.kind === 'infra' && /_(tceils|twalls|theads|tdrains)$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['tunnel_wall', 'tunnel_soffit', 'tunnel_paint', 'concrete_cast'], col: 'trimesh' }],
  [(e) => e.kind === 'infra' && /_tlines$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['tunnel_fitting', 'emit_tunnel'], col: 'none' }],
  [(e) => e.kind === 'infra' && /_(tracks|platforms)$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['ballast_rail', 'metal_galvanised', 'concrete_precast'], col: 'trimesh' }],
  [(e) => e.kind === 'infra' && /_masts$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['metal_galvanised'], col: 'convex' }],
  [(e) => e.kind === 'infra', { cls: 'parametric', budget: 'parametric', mats: ['concrete_cast', 'concrete_precast', 'metal_painted_grey'], col: 'trimesh' }],
  [(e) => e.kind === 'plot_edge' && /sandstone/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['stone_sandstone_red', 'plot_fence'], col: 'box' }],
  [(e) => e.kind === 'plot_edge' && /railing|chain|mesh/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['metal_painted_dark', 'plot_fence'], col: 'box' }],
  [(e) => e.kind === 'plot_edge' && /hedge/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['foliage', 'plot_fence'], col: 'box' }],
  [(e) => e.kind === 'plot_edge' && /strip|band_kerb/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['road_kerb', 'ground_footway'], col: 'box' }],
  [(e) => e.kind === 'plot_edge', { cls: 'parametric', budget: 'parametric', mats: ['plot_fence', 'plot_paint', 'kit_masonry'], col: 'box' }],
  [(e) => e.kind === 'kit_module', { cls: 'parametric', mats: ['facade_module', 'facade_close', 'facade_shell'], col: 'box', budgetOf: (e) => (/shop|door/.test(e.id) ? 'shop_front' : 'facade_bay') }],
  [(e) => e.kind === 'kit_piece' && /^kit_(rail|wall|cables|gate_pier)$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['kit_masonry', 'kit_metal'], col: 'box' }],
  [(e) => e.kind === 'kit_piece' && /^(kit_stair|entrance_steps)$/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['kit_masonry', 'paving_stone_flags'], col: 'box' }],
  [(e) => e.kind === 'kit_piece', { cls: 'hard_surface', budget: 'small_prop', mats: ['kit_metal', 'kit_paint', 'kit_satin'], col: 'none', scale: [0.95, 1.05] }],
  [(e) => e.kind === 'goods', { cls: 'hard_surface', budget: 'small_prop', mats: ['kit_satin', 'wood_plank', 'plastic_moulded'], col: 'box', scale: [0.9, 1.1] }],
  [(e) => e.kind === 'sign' && /road_sign/.test(e.id), { cls: 'hard_surface', budget: 'small_prop', mats: ['metal_painted', 'metal_galvanised'], col: 'convex', scale: [1, 1] }],
  [(e) => e.kind === 'sign' && /glow|board_lamp/.test(e.id), { cls: 'hard_surface', budget: 'small_prop', mats: ['kit_paint', 'kit_metal', 'emit_glow'], col: 'none', scale: [0.9, 1.1] }],
  [(e) => e.kind === 'sign', { cls: 'hard_surface', budget: 'small_prop', mats: ['kit_paint', 'kit_metal'], col: 'none', scale: [0.9, 1.1] }],
  [(e) => e.kind === 'street_light', { cls: 'hard_surface', budget: 'street_lamp', mats: ['metal_painted_dark', 'emit_lamp_head', 'emit_lamp_halo'], col: 'capsule', scale: [1, 1] }],
  [(e) => e.kind === 'road_furniture' && /bollard/.test(e.id), { cls: 'hard_surface', budget: 'small_prop', mats: ['concrete_precast', 'road_kerb'], col: 'capsule', scale: [1, 1] }],
  [(e) => e.kind === 'road_furniture' && /kerb/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['road_kerb'], col: 'box' }],
  [(e) => e.kind === 'road_furniture' && /median/.test(e.id), { cls: 'parametric', budget: 'parametric', mats: ['road_median_top', 'road_kerb'], col: 'box' }],
  [(e) => e.kind === 'road_furniture', { cls: 'parametric', budget: 'parametric', mats: ['road_marking'], col: 'none' }],
  [has(/^plot_(earth_heap|sand_heap|trench|pit|island)$/), { cls: 'parametric', budget: 'parametric', mats: ['ground_earth', 'concrete_cast'], col: 'trimesh' }],
  [has(/lamp|light/), { cls: 'hard_surface', budget: 'street_lamp', mats: ['metal_painted_dark', 'emit_lamp_head'], col: 'capsule', scale: [1, 1] }],
  [has(/electric_pole|traffic_signal/), { cls: 'hard_surface', budget: 'medium_prop', mats: ['metal_galvanised', 'concrete_precast', 'emit_glow'], col: 'capsule', scale: [1, 1] }],
  [has(/fuel_canopy/), { cls: 'hard_surface', budget: 'hero_prop', mats: ['metal_painted', 'concrete_cast', 'emit_lamp_head'], col: 'box', scale: [1, 1] }],
  [has(/guard_hut|booth|site_hut|fuel_kiosk|bus_stop|cart|balloon_seller|tea_stall|barricade|gate|generator|mixer|bench/), { cls: 'hard_surface', budget: 'medium_prop', mats: ['metal_painted', 'wood_plank', 'plastic_moulded', 'concrete_precast'], col: 'box', scale: [0.95, 1.05] }],
  [(e) => e.kind === 'street_prop', { cls: 'hard_surface', budget: 'small_prop', mats: ['metal_painted', 'plastic_moulded', 'concrete_precast'], col: 'box', scale: [0.9, 1.1] }],
];

/** The break family of a kind (null: not breakable). Facade signs, kit pieces on walls, heaps and parametric kinds are
 * not breakable; vehicles get theirs from the vehicle spec (P2-115). */
export function breakFamily(e, cls) {
  if (cls !== 'hard_surface') return null;
  if (e.kind === 'kit_piece') return /^kit_ac$/.test(e.id) ? 'machine' : null;
  if (e.kind === 'sign') return /road_sign/.test(e.id) ? 'pole' : null;
  if (e.kind === 'goods') return 'stack';
  const id = e.id;
  if (/fuel_canopy/.test(id)) return null;
  if (/lamp|light|bollard|electric_pole|traffic_signal|stand_sign|work_sign|sign_green/.test(id)) return 'pole';
  if (/barricade|gate/.test(id)) return 'barrier';
  if (/cart|balloon_seller|tea_stall/.test(id)) return 'cart';
  if (/guard_hut|booth|site_hut|fuel_kiosk|bus_stop/.test(id)) return 'hut';
  if (/bins|dustbin/.test(id)) return 'bin';
  if (/bench/.test(id)) return 'bench';
  if (/bricks|cement_bags|pipes|rebar/.test(id)) return 'stack';
  if (/generator|mixer/.test(id)) return 'machine';
  return null;
}

/** Spec defaults of a new kind by class (asset_library.mjs add without --catalog-kind). */
export const CLASS_DEFAULTS = {
  parametric: { budget: 'parametric', mats: ['concrete_cast'], col: 'box', scale: null },
  hard_surface: { budget: 'medium_prop', mats: ['metal_painted'], col: 'box', scale: [0.95, 1.05] },
  organic: { budget: 'tree', mats: ['foliage'], col: 'capsule', scale: [0.8, 1.25] },
  landmark: { budget: 'hero_landmark', mats: ['stone_sandstone_red', 'landmark_far'], col: 'trimesh', scale: [1, 1] },
  vehicle: { budget: 'parked_vehicle', mats: ['vehicle_body', 'vehicle_glass'], col: 'convex', scale: [1, 1] },
  hero_character: { budget: 'lead_character', mats: ['character_lead'], col: 'capsule', scale: [1, 1] },
};

/** A spec from a budget tier and the class rule. */
export function makeSpec({ budget, mats, col, scale = null }) {
  const b = BUDGETS[budget];
  if (!b) throw new Error(`unknown budget tier ${budget}`);
  return {
    budget,
    budgetRef: b.ref,
    tris: b.tris ? [...b.tris] : null,
    lods: b.tris ? b.tris.length : null,
    texelDensity: b.texel,
    materialSlots: [...mats],
    collision: col,
    scaleRange: scale ? [...scale] : null,
    pivot: scale ? 'base centre, on the ground' : 'fitted to its data (no free pivot)',
    axes: AXES,
  };
}

/** Class, spec and break plan of a catalog entry. */
export function classify(e) {
  const row = RULES.find(([test]) => test(e));
  const r = row ? row[1] : { cls: 'hard_surface', budget: 'small_prop', mats: ['metal_painted'], col: 'box', scale: [0.95, 1.05] };
  const budget = r.budgetOf ? r.budgetOf(e) : r.budget;
  const fam = breakFamily(e, r.cls);
  return { class: r.cls, spec: makeSpec({ budget, mats: r.mats, col: r.col, scale: r.scale }), breakable: !!fam, breakPlan: fam ? breakPlan(fam) : null };
}

/** P2-771: the MakeHuman crowd (P2-700 on). The owner delivered the bodies (made with MPFB) and the asset packs; the
 * garments and hair styles are pack items fitted by tools/characters/mh_dress.mjs, each with its own licence (CC0 or
 * CC-BY, the CC-BY authors credited). A hair colour is a tint in looks.json (agent code): null, the code source. */
export const MH_URL = 'http://www.makehumancommunity.org/';
export const MH_BODY_LICENCE = 'CC0-1.0 MakeHuman base mesh, skins and face units; garments CC0 or CC-BY per item (game/data/people/wardrobe.json, from mh_licences.json; CC-BY authors in game/data/credits.json)';
export const MH_HAIR_LICENCE = 'CC0 or CC-BY per style (game/data/people/hair.json licence and author, from mh_licences.json; CC-BY authors in game/data/credits.json)';
export function mhSource(e, defFiles = []) {
  if (e.kind === 'character' && /^crowd_mh_/.test(e.id)) {
    return { source: 'owner_upload', licence: MH_BODY_LICENCE, sourceUrl: MH_URL, files: [...new Set([...defFiles, 'game/data/people/mh_bodies.json', 'game/data/people/wardrobe.json'])] };
  }
  if (e.kind === 'crowd_hair' && /^hair_/.test(e.id) && !/^hair_colour_/.test(e.id)) {
    return { source: 'owner_upload', licence: MH_HAIR_LICENCE, sourceUrl: MH_URL, files: [...new Set([...defFiles, 'game/characters/crowd/skin/hair_array.png'])] };
  }
  return null;
}

/** The current source of a catalog entry: owner models from the manifest (vehicles by vehicle_set.json, the leads by
 * id), else the code that defines it, else none. */
export function currentSource(e, cls, { vehicleSet = null, manifest = null } = {}) {
  const models = manifest?.models || {};
  const defFiles = [...new Set((e.defs || []).map((d) => d.file).filter(Boolean))];
  const owner = (ids) => {
    const files = ids.filter((id) => models[id]?.path).map((id) => `public/${models[id].path}`);
    return files.length ? { source: 'owner_upload', licence: null, sourceUrl: null, files, models: ids.filter((id) => models[id]?.path) } : null;
  };
  if (e.status === 'missing') return { source: 'none', licence: null, sourceUrl: null, files: [] };
  const mh = mhSource(e, defFiles);
  if (mh) return mh;
  if (cls === 'hero_character') {
    const hit = owner([`model_${e.id.replace(/^char_/, 'lead_')}`]);
    if (hit) return hit;
  }
  if (cls === 'vehicle' && vehicleSet) {
    const m = /^(traffic|parked)_(.+)$/.exec(e.id);
    let ids = [];
    if (m && m[1] === 'traffic') ids = Object.entries(vehicleSet.models || {}).filter(([, v]) => v.kind === m[2]).map(([k]) => k);
    if (m && m[1] === 'parked') ids = Object.keys(vehicleSet.parked?.[m[2]]?.default || {}).filter((k) => !k.startsWith('_'));
    const hit = owner(ids.filter((k) => k.startsWith('model_')));
    if (hit) return hit;
    // (P2-789) a delivered model taken out of the set (P2-454: the ambulance) is still the owner's file, not code: its
    // catalog variants name it while the manifest keeps it
    const kept = owner((e.variants || []).filter((k) => typeof k === 'string' && k.startsWith('model_')));
    if (kept) return kept;
  }
  const code = cls === 'parametric' ? 'code_parametric' : 'code_model';
  return { source: defFiles.length ? code : 'none', licence: defFiles.length ? CODE_LICENCE : null, sourceUrl: null, files: defFiles };
}

/** The score of a kind from harness/data/reality_scores.json (P2-137): verified only when its scorer is independent
 * (critic, judge, owner); pass is the counted pass, so a builder self score that meets the bar is never a pass. The
 * bar is the one of the kind's view class (`view`: road 7.5, walk-up 8; owner 2026-11-19). */
export function scoreOf(rec, view = null) {
  if (!rec || rec.average == null) return null;
  return { average: rec.average, bar: barOf(view).average, pass: countedPass(rec, view), meets: meetsBar(rec, view), scorer: scorerOf(rec), by: rec.by || null, date: rec.date || null, task: rec.task || null, verified: counts(rec), from: 'harness/data/reality_scores.json' };
}

/** Does a kind's measured mesh meet its spec? { ok, problems }. Unmeasured is not ok. */
export function specCheck(kind, materialIds = null) {
  const s = kind.spec || {};
  const m = kind.measured;
  if (!m) return { ok: false, problems: ['not measured against its spec yet'] };
  const p = [];
  if (Array.isArray(s.tris)) {
    const mt = Array.isArray(m.tris) ? m.tris : [];
    if (mt.length < s.tris.length) p.push(`${mt.length} LOD levels, spec wants ${s.tris.length}`);
    s.tris.forEach((max, i) => { if (mt[i] != null && mt[i] > max) p.push(`LOD${i} ${mt[i]} triangles over ${max}`); });
  }
  if (s.texelDensity != null && m.texelDensity !== 'procedural') {
    if (typeof m.texelDensity !== 'number') p.push('texel density not measured');
    else if (m.texelDensity < s.texelDensity * 0.9) p.push(`texel density ${m.texelDensity} px/m under ${s.texelDensity}`);
  }
  const mm = Array.isArray(m.materials) ? m.materials : [];
  if (!mm.length) p.push('no material measured');
  if (materialIds) for (const id of mm) if (!materialIds.has(id)) p.push(`material ${id} is not in the material library`);
  if (Array.isArray(s.materialSlots) && mm.length > s.materialSlots.length) p.push(`${mm.length} materials, spec allows ${s.materialSlots.length}`);
  if (s.collision && s.collision !== 'none' && (!m.collision || m.collision === 'none')) p.push(`no collision, spec wants ${s.collision}`);
  if (Array.isArray(s.scaleRange) && typeof m.scale === 'number' && (m.scale < s.scaleRange[0] || m.scale > s.scaleRange[1])) p.push(`scale ${m.scale} outside ${s.scaleRange.join(' to ')}`);
  return { ok: p.length === 0, problems: p };
}

/** The maker class of a kind: the source of its last passing intake when it has one, else the kind's source. */
export function makerOf(kind) {
  return kind?.intake?.source || kind?.source || 'none';
}

/** A code_model blockout (P2-949): an intake record marked blockout, or an intake made in code_model after the rule
 * (the record carries blockout: true). The code kinds taken in before 2026-12-03 have no flag and keep their state
 * until their next intake (decisions.md 2026-12-03). */
export function isBlockout(kind) {
  return !!kind?.intake?.blockout && kind.intake.source === 'code_model';
}

/** Counts of the kinds by maker class (makerOf), with the blockout count: the number the world status sheet reads. */
export function makerCounts(lib) {
  const by = Object.fromEntries(SOURCES.map((s) => [s, 0]));
  let blockout = 0;
  for (const k of lib?.kinds || []) {
    const m = makerOf(k);
    by[m] = (by[m] || 0) + 1;
    if (isBlockout(k)) blockout++;
  }
  return { total: (lib?.kinds || []).length, byMaker: by, blockout, new: MAKER_CLASSES.reduce((a, m) => a + (by[m] || 0), 0) };
}

/** The state the evidence allows, with its reasons. The source never decides it on its own. */
export function deriveState(kind0, materialIds = null) {
  const why = [];
  // (P2-160) the model the intake passed is the one the game draws: its source and measurement stand for the kind's
  // when the catalog entry has none of its own (every kind built through the intake read "no source yet" before)
  const kind = kind0.intake && (kind0.source === 'none' || !kind0.measured) ? { ...kind0, source: kind0.source === 'none' ? kind0.intake.source : kind0.source, measured: kind0.measured || kind0.intake.measured } : kind0;
  if (kind.source === 'none') why.push(kind.inGame === false ? 'not in the game yet' : 'no source yet');
  const sc = specCheck(kind, materialIds);
  if (!sc.ok) why.push(`below its spec: ${sc.problems.join('; ')}`);
  const s = kind.score;
  // (P2-1012) a Blender-made kind whose look-dev lock holds at its bar: the lock stands in for the judge pass, so an
  // unverified (self) score under the bar is a note, not a hold; an independent score under the bar still holds it
  const lock = lockApproves(kind0);
  const below = s && (typeof s.meets === 'boolean' ? !s.meets : s.pass === false);
  // a score below the bar of any scorer holds a kind back; a self score that meets it does not lift it (P2-137)
  if (below && !(lock.ok && !s.verified)) why.push(`below the judge: ${s.average} by ${s.scorer}${s.verified ? '' : ' (unverified)'}`);
  if (why.length) return { state: 'placeholder', reasons: why };
  // (P2-949) a code_model blockout never reaches approved, whatever its score: approval needs a sourced_model, a
  // blender_model or a blender_bake through the intake
  if (isBlockout(kind0)) return { state: 'candidate', reasons: ['code_model blockout (P2-949): never approved; approval needs a sourced_model, blender_model or blender_bake through the intake'] };
  if (s && s.pass && s.verified) {
    // (P2-950) approved needs the look-dev record whose reader check holds; the kinds approved before the lock keep it
    // while their model is the same (tools/assets/lookdev_lock_lib.mjs)
    const judged = `passes its spec and the judge (${s.average} by ${s.scorer})`;
    const ld = lookdevHolds(kind0);
    if (ld.ok) return { state: 'approved', reasons: [judged, `look-dev ${kind0.lookdev.date}, reader lock ok (bar ${kind0.lookdev.lock.bar})`] };
    if (ld.legacy) return { state: 'approved', reasons: [judged, `${BEFORE_LOOKDEV_TEXT} (P2-950): record a sheet when the model changes`] };
    return { state: 'candidate', reasons: [`${judged}, but ${kind0.lookdev ? 'its look-dev record: ' : ''}${ld.reasons.join('; ')} (P2-950: node tools/assets/intake.mjs lookdev ${kind0.id} --sheet <file> --lights <rig>)`] };
  }
  if (lock.ok) {
    const L = kind0.lookdev;
    return { state: 'approved', by: BY_LOCK, reasons: [`passes its spec; ${lock.maker} with look-dev ${L.date}, reader lock ok at the ${L.lock.bar} bar (kind bar ${lock.bar}): the lock stands in for the judge (P2-1012)${s ? `; ${s.average} by ${s.scorer}${s.verified ? '' : ' (unverified)'} is a note` : ''}`] };
  }
  const base = s ? `passes its spec; its passing score is not verified yet (independent judge, P2-137)` : 'passes its spec; not judged yet';
  // a Blender-made kind with a record whose lock does not stand in says why (P2-1012)
  if (kind0.lookdev && LOCK_MAKERS.includes(lock.maker)) return { state: 'candidate', reasons: [base, `the look-dev lock does not stand in for the judge: ${lock.reasons.join('; ')}`] };
  return { state: 'candidate', reasons: [base] };
}

/** A kind with its state and reasons set from the evidence; approvedBy names the route when the look-dev lock stood in
 * for the judge (P2-1012), and is dropped on every other state. */
export function withState(kind, materialIds = null) {
  const d = deriveState(kind, materialIds);
  const { approvedBy: _old, ...rest } = kind;
  return { ...rest, state: d.state, stateReason: d.reasons, ...(d.by ? { approvedBy: d.by } : {}) };
}

/** One library entry from a catalog entry (and the previous entry: hand-set fields of a `manual` entry and any
 * measurement are kept). */
export function entryFromCatalog(e, { scores = new Map(), vehicleSet = null, manifest = null, prev = null, materialIds = null } = {}) {
  const c = classify(e);
  const src = currentSource(e, c.class, { vehicleSet, manifest });
  let k = {
    id: e.id,
    name: e.name || e.id,
    class: c.class,
    catalogKind: e.kind,
    origin: 'catalog',
    inGame: e.status !== 'missing',
    source: src.source,
    licence: src.licence,
    sourceUrl: src.sourceUrl,
    files: src.files,
    ...(src.models ? { models: src.models } : {}),
    spec: c.spec,
    measured: null,
    breakable: c.breakable,
    breakPlan: c.breakPlan,
    score: scoreOf(scores.get(e.id), prev?.view),
  };
  if (prev) {
    if (prev.view) k.view = prev.view; // the view class (road or walkup) is set by hand and survives a sync
    k.measured = prev.measured ?? null;
    if (prev.lookdev) k.lookdev = prev.lookdev; // P2-950: the look-dev record (intake.mjs lookdev) survives a sync
    if (prev.intake) k.intake = prev.intake; // P2-150: the last passing intake (tools/assets/intake.mjs) survives a sync
    if (prev.plan) k.plan = prev.plan; // P2-154: the planned source of a set kind (asset_plan_lib.mjs) survives a sync
    if (prev.variantOf) k.variantOf = prev.variantOf; // P2-310: a print variant of a passed board (dress_input.mjs placeable) survives a sync
    if (prev.manual) {
      for (const f of ['class', 'source', 'licence', 'sourceUrl', 'files', 'models', 'spec', 'breakable', 'breakPlan', 'note', 'manual']) if (prev[f] !== undefined) k[f] = prev[f];
    } else if (prev.note) k.note = prev.note;
  }
  return withState(k, materialIds);
}

/** The whole library from the catalog, keeping kinds added by hand and kinds that left the catalog. */
export function buildLibrary(catalog, { scores = { objects: [] }, vehicleSet = null, manifest = null, previous = null, materialIds = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const sc = new Map((scores.objects || []).map((o) => [o.id, o]));
  const prevById = new Map((previous?.kinds || []).map((k) => [k.id, k]));
  const kinds = (catalog.entries || []).map((e) => entryFromCatalog(e, { scores: sc, vehicleSet, manifest, prev: prevById.get(e.id), materialIds }));
  const ids = new Set(kinds.map((k) => k.id));
  for (const p of previous?.kinds || []) {
    if (ids.has(p.id)) continue;
    const kept = { ...p, ...(p.origin === 'catalog' ? { inCatalog: false } : {}), score: p.origin === 'added' ? (scoreOf(sc.get(p.id), p.view) || p.score || null) : p.score };
    kinds.push(withState(kept, materialIds));
  }
  return {
    _doc: 'Asset library (P2-148; harness/bin/asset_library.mjs, logic in asset_library_lib.mjs; do not edit by hand). One entry per visible object kind: class (the source table in `classes` says who makes it), source (where the mesh in the game comes from now), licence, sourceUrl, files, spec (triangles per LOD, texel density in px per metre, material slots from game/data/materials.json, LODs, collision, scale range, pivot, axes; budgets from FIDELITY_BAR.md "Budgets"), measured (filled by `measure`: the mesh the game draws now), intake (the last model that passed tools/assets/intake.mjs, P2-150: its files under game/assets/library/<kind>/, licence, measurement and report; candidate until a critic or the judge scores it in place), breakPlan for breakable kinds (draft for P3), plan (P2-154: the planned source of a kind in a set: source, task, licence and its record in licence_records.json, the recipe for code, the dated photos; asset_plan_lib.mjs), score (from reality_scores.json, unverified until the independent judge P2-137) and state: placeholder (below its spec or the judge, or no source), candidate (passes its spec, not approved by the judge), approved (spec and a verified passing score). The source never decides the state on its own. sets: named lists of kinds (PD-01: the 30 prop kinds of the golden street, GOLDEN_STREET.md section 8).',
    version: 1,
    generated: today,
    catalog: { generated: catalog.generated || null, bakeHash: catalog.bakeHash || null, count: (catalog.entries || []).length },
    count: kinds.length,
    classes: CLASSES,
    sources: SOURCE_TEXT,
    ...(previous?.sets ? { sets: previous.sets } : {}),
    kinds,
  };
}

/** Problems of one kind (refusals). */
export function kindProblems(k, { materialIds = null } = {}) {
  const p = [];
  const at = (s) => p.push(`${k.id || '(no id)'}: ${s}`);
  if (!ID_RE.test(String(k.id || ''))) at('id must be lower case letters, digits and _');
  const cls = CLASSES[k.class];
  if (!cls) at(`unknown class ${k.class} (${Object.keys(CLASSES).join(', ')})`);
  if (!SOURCES.includes(k.source)) at(`unknown source ${k.source} (${SOURCES.join(', ')})`);
  else if (cls && k.source !== 'none' && !cls.makers.includes(k.source)) at(`source ${k.source} is not allowed for class ${k.class} (allowed: ${cls.makers.join(', ')})`);
  if (!STATES.includes(k.state)) at(`unknown state ${k.state}`);
  if (k.source === 'cc0_library') {
    if (k.licence !== 'CC0-1.0') at('a CC0 library mesh needs licence CC0-1.0');
    if (!/^https?:\/\//.test(String(k.sourceUrl || ''))) at('a CC0 library mesh needs its source URL');
  }
  if (k.source === 'sourced_model') {
    if (!SOURCED_LICENCES.includes(k.licence)) at(`a sourced model needs licence ${SOURCED_LICENCES.join(' or ')}, got ${k.licence || 'none'}`);
    if (!/^https?:\/\//.test(String(k.sourceUrl || ''))) at('a sourced model needs its source page as sourceUrl');
  }
  if ((k.source === 'blender_model' || k.source === 'blender_bake') && !k.licence) at(`a ${k.source} needs its licence ("${MADE_LICENCE}", or the sourced part's)`);
  if (k.source === 'ai_3d') {
    if (!k.licence) at('an AI 3D mesh needs the licence of the tool output');
    if (!k.sourceUrl) at('an AI 3D mesh needs the approved picture or the tool page as sourceUrl');
  }
  // P2-771: an owner upload of an organic kind (the MakeHuman crowd) carries its licence: the packs mix CC0 and CC-BY
  if (k.source === 'owner_upload' && k.class === 'organic' && !k.licence) at('an owner upload of an organic kind needs its licence (the packs mix CC0 and CC-BY)');
  if (['code_parametric', 'code_model', 'owner_upload', 'cc0_library', 'ai_3d', ...MAKER_CLASSES].includes(k.source) && !(k.files || []).length) at(`source ${k.source} needs its files`);
  if ((k.source === 'code_parametric' || k.source === 'code_model') && k.licence !== CODE_LICENCE) at(`code needs licence "${CODE_LICENCE}"`);
  const s = k.spec;
  if (!s || typeof s !== 'object') at('no spec');
  else {
    if (!BUDGETS[s.budget]) at(`unknown budget tier ${s.budget}`);
    if (s.tris !== null && !(Array.isArray(s.tris) && s.tris.length && s.tris.every((n) => Number.isInteger(n) && n > 0))) at('spec tris must be a list of whole numbers per LOD, or null for a parametric kind');
    if (s.tris === null && k.class !== 'parametric') at('only a parametric kind may leave its triangle budget to the frame budget');
    if (Array.isArray(s.tris) && s.lods !== s.tris.length) at('spec lods must equal the number of triangle budgets');
    if (!(typeof s.texelDensity === 'number' && s.texelDensity > 0)) at('spec texelDensity must be px per metre');
    if (!Array.isArray(s.materialSlots) || !s.materialSlots.length) at('spec needs material slots');
    else if (materialIds) for (const m of s.materialSlots) if (!materialIds.has(m)) at(`material slot ${m} is not in the material library`);
    if (!COLLISIONS.includes(s.collision)) at(`spec collision ${s.collision} (${COLLISIONS.join(', ')})`);
    if (s.scaleRange !== null && !(Array.isArray(s.scaleRange) && s.scaleRange.length === 2 && s.scaleRange[0] > 0 && s.scaleRange[0] <= s.scaleRange[1])) at('spec scaleRange must be [min, max] or null');
    if (s.scaleRange === null && k.class !== 'parametric') at('only a parametric kind may leave its scale range to the data');
    if (!s.pivot) at('spec needs a pivot');
    if (s.axes !== AXES) at('spec axes must be the one coordinate system');
  }
  if (k.breakable) {
    const parts = k.breakPlan?.parts;
    if (!Array.isArray(parts) || !parts.length) at('breakable without a break plan');
    else for (const q of parts) if (!q.name || !COLLISIONS.includes(q.collision) || q.collision === 'none' || !(q.massKg > 0) || !(q.strength > 0)) at(`break part ${q.name || '?'} needs a name, a collision shape, mass and strength`);
  }
  if (k.view !== undefined && !VIEW_CLASSES.includes(k.view)) at(`view class ${k.view}: one of ${VIEW_CLASSES.join(', ')} (how close the player gets; decisions.md 2026-11-19)`);
  if (k.score) {
    if (typeof k.score.average !== 'number' || typeof k.score.pass !== 'boolean' || !k.score.scorer) at('score needs average, pass and scorer');
    if (k.score.verified && (/self/i.test(k.score.scorer) || k.score.scorer === 'builder')) at('a self score cannot be verified');
    if (k.score.pass && !k.score.verified) at('an unverified score cannot pass');
  }
  if (k.intake) {
    // P2-150: an intake record is a candidate (or approved once judged in place), with its licence and files
    if (!['candidate', 'approved'].includes(k.intake.state)) at(`intake state ${k.intake.state}: an intake record is candidate or approved`);
    if (!k.intake.licence) at('intake record with no licence');
    if (!(k.intake.files || []).length) at('intake record with no files');
    // P2-949: the intake's maker class is a known source the class allows; a code model is blockout, never approved
    if (k.intake.source && !SOURCES.includes(k.intake.source)) at(`intake source ${k.intake.source} (${SOURCES.join(', ')})`);
    else if (k.intake.source && cls && !cls.makers.includes(k.intake.source)) at(`intake source ${k.intake.source} is not allowed for class ${k.class}`);
    if (k.intake.source === 'code_model' && k.intake.state === 'approved') at('intake source code_model is blockout only and can never be approved (P2-949)');
    if (k.intake.blockout && k.intake.source !== 'code_model' && k.intake.source !== 'code_parametric') at(`a blockout intake record must be code, got ${k.intake.source}`);
  }
  // P2-950: a look-dev record is whole, its sheet is the kind's and its reader lock holds (written by intake.mjs lookdev)
  if (k.lookdev !== undefined) for (const why of lookdevProblems(k.lookdev, k.id)) at(`look-dev record: ${why}`);
  if (STATES.includes(k.state)) {
    const d = deriveState(k, materialIds);
    if (d.state !== k.state) at(`state ${k.state} but the evidence gives ${d.state} (${d.reasons.join('; ')})`);
    else if ((k.approvedBy ?? null) !== (d.by ?? null)) at(`approvedBy ${k.approvedBy ?? '(none)'} but the evidence gives ${d.by ?? '(none)'} (P2-1012: only the look-dev lock route writes it)`);
  }
  return p;
}

/** Warnings: not refusals, things to settle at intake. */
export function kindWarnings(k) {
  const w = [];
  if (k.source === 'owner_upload' && !k.licence) w.push(`${k.id}: owner upload with no licence recorded (settle at intake, P2-150)`);
  return w;
}

/** Problems of the whole library, with the catalog when given (every catalog kind covered). */
export function validateLibrary(lib, { catalog = null, materialIds = null } = {}) {
  const p = [];
  const seen = new Set();
  for (const k of lib.kinds || []) {
    if (seen.has(k.id)) p.push(`${k.id}: duplicate id`);
    seen.add(k.id);
    p.push(...kindProblems(k, { materialIds }));
  }
  if (catalog) for (const e of catalog.entries || []) if (!seen.has(e.id)) p.push(`${e.id}: catalog kind missing from the library`);
  if (lib.count !== (lib.kinds || []).length) p.push(`count ${lib.count} but ${(lib.kinds || []).length} kinds`);
  return p;
}

/** A new kind (asset_library.mjs add). Refuses a duplicate id, an unknown class, budget, material or break family and a
 * source the class does not allow. */
export function addKind(lib, o, { materialIds = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const id = String(o.id || '');
  if (!ID_RE.test(id)) throw new Error(`bad id "${id}": lower case letters, digits and _`);
  if ((lib.kinds || []).some((k) => k.id === id)) throw new Error(`${id} is already in the library`);
  const cls = o.class;
  if (!CLASSES[cls]) throw new Error(`unknown class ${cls} (${Object.keys(CLASSES).join(', ')})`);
  const base = o.catalogKind ? classify({ id, kind: o.catalogKind, name: o.name }) : null;
  const defaults = base && base.class === cls ? base : { spec: makeSpec(CLASS_DEFAULTS[cls]) };
  const budget = o.budget || (defaults.spec.budget);
  if (!BUDGETS[budget]) throw new Error(`unknown budget tier ${budget} (${Object.keys(BUDGETS).join(', ')})`);
  const mats = o.materials?.length ? o.materials : defaults.spec.materialSlots;
  if (materialIds) for (const m of mats) if (!materialIds.has(m)) throw new Error(`material ${m} is not in the material library (game/data/materials.json)`);
  const col = o.collision || defaults.spec.collision;
  if (!COLLISIONS.includes(col)) throw new Error(`unknown collision ${col} (${COLLISIONS.join(', ')})`);
  const scale = cls === 'parametric' ? null : o.scale || defaults.spec.scaleRange || [0.95, 1.05];
  const source = o.source || 'none';
  if (!SOURCES.includes(source)) throw new Error(`unknown source ${source} (${SOURCES.join(', ')})`);
  if (source !== 'none' && !CLASSES[cls].makers.includes(source)) throw new Error(`source ${source} is not allowed for class ${cls} (allowed: ${CLASSES[cls].makers.join(', ')})`);
  let fam = null;
  if (o.breakable) {
    fam = o.breakable === true ? breakFamily({ id, kind: 'street_prop' }, 'hard_surface') || 'barrier' : o.breakable;
    if (!BREAK_FAMILIES[fam]) throw new Error(`unknown break family ${fam} (${Object.keys(BREAK_FAMILIES).join(', ')})`);
  }
  const spec = makeSpec({ budget, mats, col, scale });
  const k = withState({
    id, name: o.name || id.replace(/_/g, ' '), class: cls, catalogKind: o.catalogKind || null, origin: 'added', inGame: !!o.inGame,
    source, licence: o.licence ?? (source.startsWith('code_') ? CODE_LICENCE : null), sourceUrl: o.url || null, files: o.files || [],
    spec, measured: null, breakable: !!fam, breakPlan: fam ? breakPlan(fam) : null, score: null, manual: true,
    added: { date: today, ...(o.task ? { task: o.task } : {}), ...(o.by ? { by: o.by } : {}) },
    ...(o.note ? { note: o.note } : {}),
  }, materialIds);
  const probs = kindProblems(k, { materialIds });
  if (probs.length) throw new Error(probs.join('\n'));
  lib.kinds.push(k);
  lib.count = lib.kinds.length;
  return k;
}

/** Changes the source fields of a kind by hand (it becomes `manual`, so sync keeps them). Refuses what kindProblems refuses. */
export function setKind(lib, id, o, { materialIds = null } = {}) {
  const i = (lib.kinds || []).findIndex((k) => k.id === id);
  if (i < 0) throw new Error(`${id} is not in the library`);
  const k = { ...lib.kinds[i], manual: true };
  for (const [f, v] of Object.entries({ class: o.class, source: o.source, licence: o.licence, sourceUrl: o.url, files: o.files, note: o.note, view: o.view })) if (v !== undefined) k[f] = v;
  // the score is read again under the class's bar (scores: the reality scores data, when the caller has it)
  if (o.view !== undefined && o.scores) k.score = scoreOf((o.scores.objects || []).find((r) => r.id === id), k.view) || k.score;
  // (P2-160) the spec's material slots: a kind that gains a fitting (a lamp lens) names its slot here before its intake
  if (o.slots !== undefined && o.slots !== null) {
    if (!Array.isArray(o.slots) || !o.slots.length) throw new Error('--slots needs the library material ids, e.g. metal_painted,emit_lamp_head');
    if (materialIds) for (const m of o.slots) if (!materialIds.has(m)) throw new Error(`material ${m} is not in the material library (game/data/materials.json)`);
    k.spec = { ...k.spec, materialSlots: [...o.slots] };
  }
  if (o.class && k.spec && o.class !== 'parametric' && k.spec.scaleRange === null) k.spec = { ...k.spec, scaleRange: [0.95, 1.05], pivot: 'base centre, on the ground' };
  const next = withState(k, materialIds);
  const probs = kindProblems(next, { materialIds });
  if (probs.length) throw new Error(probs.join('\n'));
  lib.kinds[i] = next;
  return next;
}

/** Records what the mesh measures (triangles per LOD, texel density or 'procedural', materials, collision, scale) and
 * sets the state from it. */
export function measureKind(lib, id, m, { materialIds = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const i = (lib.kinds || []).findIndex((k) => k.id === id);
  if (i < 0) throw new Error(`${id} is not in the library`);
  if (!Array.isArray(m.tris) || !m.tris.length || !m.tris.every((n) => Number.isInteger(n) && n >= 0)) throw new Error('--tris needs whole numbers per LOD, e.g. 380,150,40');
  if (!(m.texelDensity === 'procedural' || (typeof m.texelDensity === 'number' && m.texelDensity > 0))) throw new Error('--texel needs px per metre or "procedural"');
  if (!Array.isArray(m.materials) || !m.materials.length) throw new Error('--materials needs the material ids the mesh uses');
  if (m.collision && !COLLISIONS.includes(m.collision)) throw new Error(`unknown collision ${m.collision}`);
  const k = withState({ ...lib.kinds[i], measured: { tris: m.tris, texelDensity: m.texelDensity, materials: m.materials, collision: m.collision || 'none', ...(m.scale != null ? { scale: m.scale } : {}), date: today, ...(m.by ? { by: m.by } : {}) } }, materialIds);
  lib.kinds[i] = k;
  return k;
}

/** Counts by state, class and source. */
export function summary(lib) {
  const by = (f) => (lib.kinds || []).reduce((a, k) => ((a[k[f]] = (a[k[f]] || 0) + 1), a), {});
  return { total: (lib.kinds || []).length, catalog: lib.catalog?.count ?? null, state: by('state'), class: by('class'), source: by('source') };
}

/** The source table as text lines. */
export function sourceTable() {
  return Object.entries(CLASSES).map(([id, c]) => `${id.padEnd(15)} ${c.who}\n${' '.repeat(16)}order: ${c.makers.join(' > ')}\n${' '.repeat(16)}e.g. ${c.examples}`);
}

/** The library as JSON text: one kind per line so diffs stay readable. */
export function formatLibrary(lib) {
  const { kinds, ...head } = lib;
  const top = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  return `${top},\n  "kinds": [\n${(kinds || []).map((k) => `    ${JSON.stringify(k)}`).join(',\n')}\n  ]\n}\n`;
}
