// Baked wear tables of the K4 family pieces (P2-968, harness/design/families/K4.md): per material its bare colour (what
// a chip shows), and its own layers on the new, used and old ladder (tools/assets/wear_blender.py layer_masks). Kept out
// of blender_wear.mjs so that file stays one job (the states and the machinery); it merges these into WEAR_KINDS.
// Coordinates are the model's (tools/assets/blender_models/k4_window_bay.py): x along the face, -1.5 to 1.5 m, z up
// from the bay's foot, 0 to 3.2 m. Every layer has a cause, read off the Lodhi Colony blocks of 2023-11-30 (k4_kit_04,
// k4_kit_07: faded cream distemper, darker damp, rain run-off below every ledge, grey cement repairs) and the balconies
// of k4_kit_03 and k4_kit_11:
//   patches (SurfaceImperfections015 at the bay's size, 3.0 by 3.2 m, and half of it, so the next bay and the storey
//     above join without a seam): tone drift of a distemper coat a few monsoons old, darker damp mottling;
//   regions: rain run-off under the sill's and the chhajja's ends, soot and dust in the shelter under the chhajja,
//     splash over its top, run-off from the floor above down the top of the wall, a grey cement repair and a paler
//     touched-up patch (used and old: a second colour), damp at the floor line. A region keeps 5 cm inside the bay
//     ends or runs past both (no stripe every 3 m; blender_wear.test.mjs).
// The timber's brown enamel flakes to grey weathered wood on its arrises and bleaches on the sill rail where the rain
// sits; the bars' enamel blooms rust at their feet; the glass greys with dust low down; the balcony railing rusts at its
// foot rail where the mopping water stands.

const WALL = { bare: '#9a948a', rough: 0.9, bare_rough: 0.94 };
const WALL_PATCHES = [
  { scan: 'edge', tile: [3.0, 3.2], lo: 0.16, hi: 0.3, col: '#b4a687', cover: 0.85 },
  { scan: 'edge', tile: [1.5, 1.6], lo: 0.07, hi: 0.15, col: '#8f8573', cover: 0.7, rough: 0.95 },
];
const TIMBER = { bare: '#8a7d6a', rough: 0.5, bare_rough: 0.86, edge_k: 0.5,
  patches: [{ scan: 'edge', tile: [0.5, 0.5], lo: 0.12, hi: 0.24, col: '#735f4b', cover: 0.6, rough: 0.7 }] };
const BARS = { bare: '#5a3f2e', rough: 0.55, bare_rough: 0.85, edge_k: 0.4,
  patches: [{ scan: 'edge', tile: [0.35, 0.35], lo: 0.1, hi: 0.16, col: '#6b4630', cover: 0.7, rough: 0.85 }] };
const GLASS = { bare: '#5d5a52', rough: 0.08, bare_rough: 0.5,
  patches: [{ scan: 'edge', tile: [0.75, 0.8], lo: 0.2, hi: 0.45, col: '#7d786d', cover: 0.35, rough: 0.5 }] };
const CONCRETE = { bare: '#a39e95', rough: 0.88, bare_rough: 0.93,
  patches: [{ scan: 'edge', tile: [1.5, 1.6], lo: 0.16, hi: 0.3, col: '#9a9182', cover: 0.6 }] };

export const WEAR_K4 = {
  k4_window_bay: {
    kit_masonry: { ...WALL, patches: WALL_PATCHES,
      regions: [
        // run-off under the sill's two ends, down to the floor line
        { x: [0.52, 0.66], z: [0.12, 0.92], soft: 0.05, col: '#776d5d', cover: 0.75, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        // run-off under the chhajja's two ends
        { x: [1.14, 1.3], z: [1.05, 2.25], soft: 0.05, col: '#7a7061', cover: 0.6, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        // soot and dust in the shelter under the chhajja, darkest at its soffit (the line reads in shade and under a
        // high sun, not only by the sun's shadow band)
        { x: [-1.3, 1.3], z: [1.85, 2.25], soft: 0.06, col: '#776c59', cover: 0.75, fall: 'down' },
        // splash over the chhajja's top
        { x: [-1.32, 1.32], z: [2.4, 2.7], soft: 0.06, col: '#867b6a', cover: 0.5, fall: 'up', zs: 2 },
        // run-off from the floor above down the top of the wall
        { x: [-1.8, 1.8], z: [2.75, 3.25], soft: 0.06, col: '#8b806d', cover: 0.45, fall: 'down', zs: 3, xs: 1.4 },
        // damp along the floor line
        { x: [-1.8, 1.8], z: [0.0, 0.3], soft: 0.05, col: '#8a8575', cover: 0.4, fall: 'up', zs: 2 },
        // a grey cement repair round an old pipe hole, never painted
        { x: [-1.3, -1.06], z: [0.32, 0.84], soft: 0.08, col: '#a8a194', cover: 0.7, rough: 0.96, states: ['used', 'old'] },
        // a paler touched-up patch beside the window (a second colour)
        { x: [-0.98, -0.74], z: [1.12, 1.98], soft: 0.08, col: '#d9cdb0', cover: 0.75, rough: 0.82, states: ['used', 'old'] },
      ] },
    kit_structure: { ...CONCRETE,
      regions: [
        // the drip line along the foot of the chhajja's lip (only there: a pale nose over a dark soffit is the line
        // the board asks for, so the soot is the soffit's paint, k4_window_bay.py SOFFIT, never a dark nose)
        { x: [-1.8, 1.8], z: [2.17, 2.22], soft: 0.02, col: '#6a645a', cover: 0.6, zs: 1.5, xs: 0.8, rough: 0.94 },
        // dust on the sill
        { x: [-1.8, 1.8], z: [0.88, 0.98], soft: 0.02, col: '#8a8070', cover: 0.55, rough: 0.95 },
      ] },
    kit_satin: { ...TIMBER,
      regions: [{ x: [-1.8, 1.8], z: [0.95, 1.12], soft: 0.03, col: '#6b5d4e', cover: 0.6, rough: 0.85 }] },
    kit_paint: { ...BARS,
      regions: [{ x: [-1.8, 1.8], z: [0.98, 1.14], soft: 0.03, col: '#6e4a33', cover: 0.7, zs: 0.5, rough: 0.85 }] },
    kit_glass: { ...GLASS,
      regions: [{ x: [-1.8, 1.8], z: [1.0, 1.35], soft: 0.04, col: '#858073', cover: 0.4, fall: 'up', rough: 0.6 }] },
  },
  k4_balcony_bay: {
    kit_masonry: { ...WALL, patches: WALL_PATCHES,
      regions: [
        // run-off under the window sill's two ends
        { x: [0.12, 0.24], z: [0.12, 0.92], soft: 0.04, col: '#776d5d', cover: 0.7, fall: 'down', zs: 3, xs: 1.4 },
        { x: [1.24, 1.36], z: [0.12, 0.92], soft: 0.04, col: '#776d5d', cover: 0.7, fall: 'down', zs: 3, xs: 1.4 },
        // soot and dust in the shelter under the slab above
        { x: [-1.8, 1.8], z: [2.5, 3.02], soft: 0.06, col: '#776c59', cover: 0.75, fall: 'down' },
        // splash and mop marks along the balcony floor
        { x: [-1.8, 1.8], z: [0.12, 0.45], soft: 0.05, col: '#867b6a', cover: 0.55, fall: 'up', zs: 2 },
        // hands and shoulders beside the door
        { x: [-0.28, -0.12], z: [0.85, 1.45], soft: 0.04, col: '#9a8e78', cover: 0.5, states: ['used', 'old'] },
        // a paler touched-up patch and a grey cement repair round a cable hole
        { x: [-1.4, -1.22], z: [1.3, 2.4], soft: 0.03, col: '#d9cdb0', cover: 0.8, rough: 0.82, states: ['used', 'old'] },
        { x: [0.42, 0.8], z: [2.42, 2.78], soft: 0.04, col: '#a8a194', cover: 0.75, rough: 0.96, states: ['used', 'old'] },
      ] },
    kit_structure: { ...CONCRETE,
      regions: [
        // the drip lines along the foot of the slab's and the canopy's lips (the noses stay pale and the soffits are
        // painted darker, k4_balcony_bay.py: no soot band over a nose, the line the board asks for)
        { x: [-1.8, 1.8], z: [-0.08, -0.03], soft: 0.02, col: '#7a7468', cover: 0.55, rough: 0.94 },
        { x: [-1.8, 1.8], z: [2.93, 2.98], soft: 0.02, col: '#777064', cover: 0.55, rough: 0.94 },
        // dust on the window sill
        { x: [-1.8, 1.8], z: [0.88, 0.98], soft: 0.02, col: '#8a8070', cover: 0.55, rough: 0.95 },
      ] },
    kit_satin: { ...TIMBER,
      regions: [
        // the door's foot rail scuffed by feet and mops, the window's sill rail by rain
        { x: [-1.8, 1.8], z: [0.12, 0.34], soft: 0.03, col: '#6b5d4e', cover: 0.65, rough: 0.85 },
        { x: [-1.8, 1.8], z: [0.95, 1.12], soft: 0.03, col: '#6b5d4e', cover: 0.6, rough: 0.85 },
      ] },
    kit_paint: { ...BARS,
      regions: [{ x: [-1.8, 1.8], z: [0.98, 1.14], soft: 0.03, col: '#6e4a33', cover: 0.7, zs: 0.5, rough: 0.85 }] },
    kit_glass: { ...GLASS,
      regions: [{ x: [-1.8, 1.8], z: [1.0, 1.4], soft: 0.04, col: '#858073', cover: 0.4, fall: 'up', rough: 0.6 }] },
    // the railing's enamel chips to rust on a share of its bars and blooms rust along the foot rail where water stands
    metal_painted: { bare: '#5a3f2e', rough: 0.5, bare_rough: 0.85, edge_k: 0.35,
      patches: [{ scan: 'edge', tile: [0.4, 0.4], lo: 0.1, hi: 0.16, col: '#5f4634', cover: 0.55, rough: 0.85 }],
      regions: [{ x: [-1.8, 1.8], z: [0.1, 0.32], soft: 0.04, col: '#664632', cover: 0.7, fall: 'up', zs: 0.5, rough: 0.88 }] },
  },
};

/** Hung kinds (no ground dust: the foot of an upper storey bay is a floor line 3 m and more up). */
export const WEAR_K4_HUNG = { k4_window_bay: { ao_gain: 1.0 }, k4_balcony_bay: { ao_gain: 1.0 } };
/** The curvature bake's reach (metres) per K4 kind. */
export const WEAR_K4_CURV_M = { k4_window_bay: 0.01, k4_balcony_bay: 0.008 };
