// Baked wear states (P2-826, harness/design/BLENDER_TASKS.md A2; OWNER_EYE.md "How assets are made"): the Node side of
// blender_bake.mjs --wear. Holds the three states (new, used, old), the area class rule that picks one (the area
// profile's own wear number: heavy in the old city, light in CP), the per material bare colours of the kinds proven
// on, the CC0 scans that break the masks up (fetched once from ambientCG into the gitignored data/wear/ and pinned
// in data/SOURCES.json with licence and URL), and the tripwire that keeps procedural noise out of the wear scripts.
// The Blender half is tools/assets/wear_blender.py.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { unsafeEntries } from './surface_sets_lib.mjs';
import { gainTo, hexToLin } from './wear_photo.mjs';
import { WEAR_K4, WEAR_K4_HUNG, WEAR_K4_CURV_M } from './wear_k4.mjs';

export const WEAR_ORDER = ['new', 'used', 'old'];

/**
 * The states. edge, dirt and foot: how far each mask reaches (0 none, 1 everywhere its shape allows); foot_m: the
 * height of the dust band in metres; fade: sun fade of the paint; breakup and contrast: how strongly the scan cuts
 * the mask's outline; chip: the edge scan value above which paint is gone (SurfaceImperfections015 p90 0.53, p70
 * 0.37, p40 0.23: about a tenth, a third and most of an arris chips). Numbers from the dated street photos of BLENDER_TASKS.md A2 (CP props kept clean, old city props
 * chipped to the substrate on every arris and dusty to the knee).
 */
export const WEAR_STATES = {
  new: { edge: 0.25, chip: 0.53, dirt: 0.35, foot: 0.7, foot_m: 0.1, fade: 0.0, curv_gain: 10, breakup: 0.9, contrast: 4.0, grime: 0.5, dirt_strength: 0.5, foot_strength: 0.35 },
  used: { edge: 0.5, chip: 0.37, dirt: 0.6, foot: 0.8, foot_m: 0.25, fade: 0.12, curv_gain: 10, breakup: 0.9, contrast: 4.0, grime: 0.45, dirt_strength: 0.75, foot_strength: 0.6 },
  old: { edge: 0.75, chip: 0.23, dirt: 0.85, foot: 0.9, foot_m: 0.45, fade: 0.28, curv_gain: 10, breakup: 1.0, contrast: 3.5, grime: 0.4, dirt_strength: 0.9, foot_strength: 0.85 },
};

/**
 * The photo samples (P2-1000): where in each kind's dated photo the clean paint, the dusty foot band and the ground
 * dust beside it are (boxes as fractions of the reality_refs.json crop, with the pixel filter of wear_photo.mjs), and
 * what node tools/assets/wear_photo.mjs --root <main checkout> measured there on 2026-12-03 (sRGB hex of the mean
 * linear colour). The owner photos are local only (gitignored, in the main checkout).
 */
const SV03 = 'harness/design/reference/owner/netaji_subhash_marg/03_streetview_2025-10_162.jpg';
const SV05 = 'harness/design/reference/owner/netaji_subhash_marg/05_streetview_2025-10_164.jpg';
export const WEAR_PHOTO_SAMPLES = [
  { id: 'barricade_left_sv03', kind: 'barricade_water_red', photo: SV03, date: '2025-10', crop: [0.4, 0.5, 0.75, 0.78], kit: '#c4372a', tape: '#e8e4da',
    span: [0.27, 0.71, 1.15],
    boxes: { paint: [[0.23, 0.55, 0.42, 0.64], 'red'], foot: [[0.225, 0.66, 0.43, 0.715], 'redish'], dust: [[0.05, 0.5, 0.2, 0.6], 'any'],
      body: [[0.23, 0.4, 0.42, 0.5], 'red'], base: [[0.23, 0.55, 0.42, 0.64], 'red'], rubber: [[0.225, 0.54, 0.43, 0.7], 'rubber'], tape: [[0.255, 0.355, 0.42, 0.385], 'light'] },
    measured: { paint: '#c35a4d', foot: '#ad5c4c', dust: '#9d8874' } },
  { id: 'barricade_right_sv03', kind: 'barricade_water_red', photo: SV03, date: '2025-10', crop: [0.4, 0.5, 0.75, 0.78], kit: '#c4372a',
    boxes: { paint: [[0.82, 0.36, 0.92, 0.42], 'red'], foot: [[0.815, 0.45, 0.925, 0.5], 'redish'], dust: [[0.05, 0.5, 0.2, 0.6], 'any'] },
    measured: { paint: '#cf5e50', foot: '#cc6756', dust: '#9d8874' } },
  { id: 'bollard_a_sv03', kind: 'bollard_striped', photo: SV03, date: '2025-10', crop: [0, 0.5, 0.35, 0.75], kit: '#a3322a',
    span: [0.408, 0.66, 0.75],
    boxes: { cap: [[0.29, 0.42, 0.335, 0.455], 'red'], paint: [[0.295, 0.53, 0.33, 0.6], 'light'], foot: [[0.295, 0.62, 0.33, 0.665], 'any'], dust: [[0.05, 0.72, 0.35, 0.78], 'any'],
      clean: [[0.295, 0.527, 0.33, 0.545], 'light'], grime: [[0.295, 0.598, 0.33, 0.614], 'any'] },
    measured: { cap: '#89524b', paint: '#b9b0a8', foot: '#8b7c6a', dust: '#755e48' } },
  { id: 'bollard_b_sv03', kind: 'bollard_striped', photo: SV03, date: '2025-10', crop: [0, 0.5, 0.35, 0.75], kit: '#a3322a',
    span: [0.389, 0.62, 0.75],
    boxes: { cap: [[0.48, 0.395, 0.51, 0.43], 'red'], paint: [[0.48, 0.5, 0.505, 0.58], 'light'], foot: [[0.48, 0.595, 0.505, 0.62], 'any'], dust: [[0.05, 0.72, 0.35, 0.78], 'any'],
      clean: [[0.48, 0.497, 0.505, 0.515], 'light'], grime: [[0.48, 0.563, 0.505, 0.579], 'any'] },
    measured: { cap: '#965852', paint: '#b9b1a8', foot: '#8d7f6d', dust: '#755e48' } },
  { id: 'bollard_c_sv03', kind: 'bollard_striped', photo: SV03, date: '2025-10', crop: [0, 0.5, 0.35, 0.75],
    span: [0.456, 0.715, 0.75],
    boxes: { paint: [[0.065, 0.58, 0.095, 0.66], 'light'], foot: [[0.065, 0.685, 0.095, 0.715], 'any'], dust: [[0.05, 0.72, 0.35, 0.78], 'any'],
      clean: [[0.065, 0.578, 0.095, 0.596], 'light'], grime: [[0.065, 0.652, 0.095, 0.668], 'any'] },
    measured: { paint: '#b4aaa3', foot: '#90826e', dust: '#755e48' } },
  { id: 'bollard_d_sv05', kind: 'bollard_striped', photo: SV05, date: '2025-10', crop: [0.45, 0.55, 0.85, 0.78],
    boxes: { paint: [[0.358, 0.53, 0.38, 0.62], 'light'], foot: [[0.358, 0.62, 0.38, 0.66], 'any'], dust: [[0.1, 0.55, 0.6, 0.7], 'any'] },
    measured: { paint: '#9e948b', foot: '#9a9089', dust: '#a1988e' } },
  // (P2-1001) the green thelas parked in Old Delhi Bazaar 22: the beams' dark green paint, chipped and dusty
  { id: 'handcart_green_add02', kind: 'handcart', photo: 'harness/design/reference/reality/handcart/add_02.jpg', date: '2026-02-07', crop: [0, 0, 1, 1], kit: '#2f6040',
    boxes: { paint: [[0.35, 0.7, 0.69, 0.86], 'green'] } },
  { id: 'handcart_wheel_add00', kind: 'handcart', photo: 'harness/design/reference/reality/handcart/add_00.jpg', date: '2026-02-07', crop: [0, 0, 1, 1],
    boxes: { paint: [[0.22, 0.43, 0.38, 0.47], 'dark'], foot: [[0.25, 0.62, 0.36, 0.7], 'any'], dust: [[0.05, 0.75, 0.45, 0.9], 'any'], rim: [[0.7, 0.7, 0.82, 0.86], 'dark'] },
    measured: { paint: '#413834', foot: '#48403c', dust: '#9f9c99', rim: '#282627' } },
  // (P2-1011) the road lamp's galvanised mast on the median of Netaji Subhash Marg in Street View 06 (Oct 2025, 1600 px,
  // about 1 cm a pixel at the mast): the dull galvanised face at about 1.3 to 2 m (box paint), the soot and rust brown
  // band above it at 2 to 2.7 m (box band), the dusty foot in the median's earth at 0 to 0.5 m (box foot) and that earth
  // beside it (box dust)
  { id: 'pole_median_sv06', kind: 'lamp_street_pole', photo: 'harness/design/reference/owner/netaji_subhash_marg/06_streetview_2025-10_165.jpg', date: '2025-10', crop: [0, 0, 1, 1],
    boxes: { paint: [[0.289, 0.4766, 0.299, 0.556], 'any'], band: [[0.289, 0.405, 0.299, 0.4726], 'any'], foot: [[0.2885, 0.5957, 0.3, 0.6513], 'any'],
      dust: [[0.306, 0.659, 0.341, 0.683], 'any'] },
    measured: { paint: '#7d7562', band: '#5e5445', foot: '#867d6c', dust: '#987a63' } },
  // (P2-1011) the Chowk's heritage post at the left edge of owner photo 06 (2026-11-18, 1600 px): the charcoal shaft at
  // about 1.2 m (box paint), the fluted base at 0.1 to 0.4 m (box neck) and the moulded bell on the plinth at 0 to
  // 0.09 m (box foot), the grey-pink sandstone walk beside it (box dust) and the square pad under it (box pad)
  { id: 'heritage_foot_cc06', kind: 'cc_lamp_heritage', photo: 'harness/design/reference/owner/chandni_chowk_main/06_2026-11-18_156.jpg', date: '2026-11-18', crop: [0, 0, 1, 1], kit: '#2e3032',
    boxes: { paint: [[0.0003, 0.6244, 0.0047, 0.6611], 'any'], neck: [[0.004, 0.69, 0.02, 0.735], 'any'], foot: [[0.0063, 0.7444, 0.0231, 0.7689], 'any'],
      dust: [[0.031, 0.689, 0.0625, 0.728], 'any'], pad: [[0, 0.775, 0.04, 0.79], 'any'] },
    measured: { paint: '#433a3b', neck: '#544c4c', foot: '#56504d', dust: '#826d68', pad: '#7b6f6a' } },  // (P2-1050) the median blinker of Barakhamba Road (Wikimedia Commons, Pinakpani, 2022-08-30, 760 px): its orange
  // pole's shaded face at about 1.5 to 3 m (box paint), the foot over its base plate at 0 to 0.4 m (box foot) and the
  // median's dusty concrete top beside it (box dust)
  { id: 'signal_median_add00', kind: 'traffic_signal', photo: 'harness/design/reference/reality/traffic_signal/add_00.jpg', date: '2022-08-30', crop: [0, 0, 1, 1], kit: '#d8862a',
    boxes: { paint: [[0.4987, 0.47, 0.5066, 0.7], 'any'], foot: [[0.4974, 0.885, 0.5079, 0.935], 'any'], dust: [[0.49, 0.965, 0.52, 1.0], 'any'] },
    measured: { paint: '#c1732b', foot: '#a55b2c', dust: '#5d4f51' } },
];

/**
 * The old state of each proven kind, solved from its photo samples by wear_photo.mjs (P2-1000; the owner's "old city"
 * photos are the old state): foot_strength, the share of the ground dust over the paint in the foot band
 * (coverFrom(paint, foot, dust) of the dustiest sample); dust, that ground's colour (it replaces the tan of the
 * Ground054 scan, which baked a pale orange blotch on red); fade, the paint's sun fade (fadeFrom(kit, cap or paint));
 * foot_m, the dust band's height over 0.75 (the mask is full to 0.61 and gone at 0.9 of foot_m), measured in the photo
 * against the prop's own height. new and used keep the same fractions of old as before (WEAR_LADDER).
 */
export const WEAR_CALIBRATION = {
  // Street View 03, the left barrier: foot cover 0.37 (the right one 0.09); the dust band 0.14 m of 1.15 m. Fade: the
  // tank's saturation is 0.61 against the kit's 0.79 (fadeFrom 0.38), but the chips and grime desaturate too: the
  // baked albedo (wear_photo.mjs --albedo, red pixels) read new 0.76 at fade 0, used 0.57 at 0.144, old 0.45 at 0.32.
  // (P2-1001) The fade is read on the upper bars (box body, saturation 0.66: fade 0.08 on that line), and the base's
  // lower saturation (0.61) is the dust veil: base cover 0.19 at 0.30 m, body 0.00 at 0.68 m (veilLine: 0.34 at the
  // ground, -0.50 a metre). The tape (box tape, #d1c0bb) is the kit's #e8e4da under an even veil of 0.41, no chips, no
  // fade. Tyre rubber (box rubber, v under 90 and not red) is 0.002 of the base from 0.03 to 0.44 m, #4f3c35: Street
  // View shows almost none at this distance, so the scuff layer stays as measured.
  barricade_water_red: { photo: 'barricade_left_sv03', foot_strength: 0.37, dust: '#9d8874', fade: 0.08, foot_m: 0.19, sat: 0.66,
    veil0: 0.341, veil_k: -0.501, tape: { veil: 0.41 }, scuff: { share: 0.002, lo: 0.03, hi: 0.44, col: '#4f3c35' } },
  // Street View 03, bollards a, b, c: foot cover 0.74, 0.71, 0.65 (median 0.71; Street View 05's d is 0.08, a newer
  // pair); the grey band 0.12 m of 0.75 m. (P2-1001) No more fade toward light (it read pink): the old paint is the
  // photo's own colour (gains, wear_photo.mjs gainTo `abs`): the red cap #89524b over the bake's base red #a12d25 and the
  // white body's cleanest point (box clean at 0.37 m: #bfb8b0, #bbb2ab, #bbb1ab, median #bbb2ab) over the base white
  // #dcdad3. Below that the grime veil (box grime at 0.16 m: 0.45, 0.35, 0.32, median 0.35; 0 at 0.37 m): veilLine
  // 0.62 at the ground, -1.67 a metre, the lower body greying down into the foot band.
  bollard_striped: { photo: 'bollard_a_sv03', foot_strength: 0.71, dust: '#755e48', fade: 0, foot_m: 0.16, sat: 0.45,
    veil0: 0.617, veil_k: -1.667,
    paint: { red: { base: '#a12d25', photo: '#89524b', mode: 'abs' }, light: { base: '#dcdad3', photo: '#bbb2ab', mode: 'abs' } } },
  // Old Delhi Bazaar 03 (2026-02-07), the big wheel: its foot is as dark as its top (cover 0.04): heavy dark iron rims,
  // the dust only a veil; the bare iron under the paint is the rim's own rust brown (P2-997). (P2-1001) The green paint
  // from the thelas parked in Old Delhi Bazaar 22 (2026-02-07, box paint, green pixels): #3a544c, saturation 0.31
  // against the kit's 0.51; a sunlit photo, so only its hue and saturation go on the base green #2a5e3c (gainTo `hue`)
  // (P2-1011) Owner photo 06 (2026-11-18), the Chowk post: foot cover 0.27 on the bell, 0.24 on the fluted base up to
  // 0.4 m: a light even film of the walk's grey-pink sandstone dust (#826d68), not the default's tan ring of 0.85 that
  // read as one terracotta band at 3 m (P2-842 reader). The band covers the base (foot_m 0.5: full to 0.3 m). No fade
  // or paint gain: charcoal has no hue to fade (the default ladder's fade stays, unseen on it).
  // (P2-1011) Street View 06 (Oct 2025), the median mast: foot cover 0.35 of the median's brown earth (#987a63) up to
  // about 0.5 m, over a galvanised face already dulled to a warm grey (#7d7562). No fade: galvanising has no paint hue.
  // (P2-1034) The band of soot and rust above it (box band, #5e5445 at 2 to 2.7 m: the height where hands, posters'
  // paste and the smoke of the median's fires reach): a soft edged band of that colour at cover 0.85, broken by the
  // streak scan (band, the dark band layer of wear_blender.py).
  lamp_street_pole: { photo: 'pole_median_sv06', foot_strength: 0.35, dust: '#987a63', foot_m: 0.5,
    band: { lo: 2.0, hi: 2.7, soft: 0.15, col: '#5e5445', cover: 0.85 } },
  cc_lamp_heritage: { photo: 'heritage_foot_cc06', foot_strength: 0.27, dust: '#826d68', foot_m: 0.5 },
  // (P2-1050) The Barakhamba Road median blinker (2022-08-30): foot cover 0.38 of the median's dark dusty concrete
  // (#5d4f51) over the orange paint up to its base plate and a little above (foot_m 0.5: full to 0.3 m); the paint's
  // saturation 0.78 against the kit's 0.81 (fade 0.05: a pole repainted every few years, dull but not chalky).
  traffic_signal: { photo: 'signal_median_add00', foot_strength: 0.38, dust: '#5d4f51', fade: 0.05, sat: 0.78, foot_m: 0.5 },
  handcart: { photo: 'handcart_wheel_add00', foot_strength: 0.04, dust: '#9f9c99', foot_m: 0.45,
    paint: { green: { base: '#2a5e3c', photo: '#3a544c', mode: 'hue', sample: 'handcart_green_add02' } } },
};
/**
 * (P2-1034) Kinds that hang under a ceiling (the asset library's ceiling pivot): no foot in the dust (the lowest point
 * is the fitting's dome, 4.6 m over the walk), and the slab it hangs from is not a cavity. The bake's occlusion under
 * the ceiling put the cavity dirt on the whole ring and cage (a dark brown fitting on the look-dev stage, where
 * cp_kit_25 shows a silver one with only the canopy sooty against the ceiling): the cavity gain is cut to ao_gain so
 * the soot stays where the ceiling is close. Not a photo calibration: it changes where the wear can go, every state.
 */
// (P2-840) The overhead cable bay hangs too (no foot: its lowest point is the slack loop, 6 m over the road), and the
// grooves between its laid strands are cavities all along every bundle: at the full cavity gain the dirt mask covered the
// whole cable in the tan dust scan (rope, not black PVC, on the look-dev stage at 2.5 m), so its gain is cut the same way;
// no sun fade (the ladder's fade lifts a paint toward its light tone, and carbon black PVC has none to lift to), no chips
// (a sheath has no paint over a bare substrate: every strand is a convex arris to the curvature map, so the chip layer
// bared the whole bundle) and a third of the curvature gain (the strands' lay is concave all along): the old state read
// pale grey brown, where the bundles in "Old delhi" (Commons, 2017-06-19) are dusty black.
export const WEAR_HUNG = { cp_colonnade_lamp: { ao_gain: 0.5 }, kit_cables: { ao_gain: 0.5, fade: 0, edge: 0, curv_gain: 3 },
  // (P2-1039) the wire mass pieces are the same black PVC sheath (wire_clamps' bands and wire_coil's straps take the
  // cavity dust like the bay's clamps did)
  wire_bundle: { ao_gain: 0.5, fade: 0, edge: 0, curv_gain: 3 }, wire_clamps: { ao_gain: 0.5, fade: 0, edge: 0, curv_gain: 3 },
  wire_coil: { ao_gain: 0.5, fade: 0, edge: 0, curv_gain: 3 },
  // (P2-966) a facade bay hangs on a building, its foot the floor line of an upper storey (4 m and more over the
  // footpath): no ground dust. Its dirt is the rain's and the street's, placed by cause in WEAR_KINDS.k2_window_bay
  // (P2-1047: run-off under the sill's and the chhajja's ends, soot under the chhajja, splash over it, run-off from the
  // slab edge above, damp over the slab band), not one band under the sill (its reader: a drip band repeating in rhythm
  // low down); the cavity gain cut so the grille's occlusion on the wall 12 cm behind it does not draw the bars.
  k2_window_bay: { ao_gain: 1.0 }, k2_window_bay_ac: { ao_gain: 1.0 },
  // (P2-967) the K3 office bay hangs the same way (an upper storey of a slab 4.5 m and more over the plot): no ground dust
  k3_window_band: { ao_gain: 1.0 },
  // (P2-862) the old city bay and the shutter box hang the same way (the box over a shop opening 2.5 m up): their dirt is
  // placed by cause in WEAR_KINDS
  facade_window_bay: { ao_gain: 1.0 }, facade_shutter_box: { ao_gain: 1.0 },
  // (P2-968) the K4 government flat bays hang the same way (tools/assets/wear_k4.mjs)
  ...WEAR_K4_HUNG };
/**
 * (P2-852) Kinds whose face is printed from a photo of the real sheeting (road_sign, sign_post: the code kinds' face
 * images, prop_faces.mjs, already carry the sun's fade and the road's film): no fade on the ladder, which lifts a paint
 * toward its light tone and pushed the faces' white lettering over the base colour ceiling (241.9 sRGB at used). Not a
 * photo calibration: it turns off a step the print already holds, every state.
 */
// (P2-846) the shelter's faces are the code kind's printed atlas too (white lettering at 240): the ladder's fade pushed
// the old state's 99th percentile to 240.5; the green paint's sun chalking is its own patch layer (WEAR_KINDS.bus_stop)
/**
 * (P2-850) Kinds whose whole body is cavities: a bike's engine, frame, forks and tyre tread are occluded nearly
 * everywhere, and at the full cavity gain the dirt mask laid the tan grime over the black tank, the fork top and the
 * tyres (a brown bike, tan tyres, in the new state too). The cavity gain is cut (as for the PVC cables) and the grime
 * is the dust darkened to a quarter, the oily road grime of a machine, not a pale coat. Every state; the foot dust
 * band stays.
 */
export const WEAR_CAVITY = { parked_moto: { ao_gain: 0.6, grime: 0.25 }, parked_scooter: { ao_gain: 0.6, grime: 0.25 } };
export const WEAR_PRINTED = { road_sign: { fade: 0 }, sign_post: { fade: 0 }, bus_stop: { fade: 0 } };
/**
 * (P2-846) Kinds whose foot band is cut by cause, not by a photo sample: the shelter's platform is where people stand,
 * kept swept by their feet (the 2014 National Stadium photo: a grey platform, dark only at its kerb face), so the
 * default band (old: 0.85 of tan over everything under 0.45 m) painted the whole floor one even tan at 3 m. A light
 * band on the posts' and legs' feet stays; the floor's dust is the patchwork of WEAR_KINDS.bus_stop.concrete_precast.
 * Values are the old state's, opened on the ladder (WEAR_LADDER) like a calibration.
 */
export const WEAR_FOOT = { bus_stop: { foot_strength: 0.3, foot_m: 0.3 } };
/** The ground dust of a kind without a photo sample: the road beside the Street View 03 barrier. */
export const DEFAULT_DUST = '#9d8874';
/** new and used as fractions of a kind's calibrated old (the ratios of the P2-826 table: 0.35, 0.6 of 0.85 and so on). */
export const WEAR_LADDER = {
  foot_strength: { new: 0.4, used: 0.7 },
  fade: { new: 0, used: 0.45 },
  foot_m: { new: 0.25, used: 0.55 },
  // (P2-1001) the photo paint (tint 1 lands on the photo colour) and the veil open like the foot dust
  tint: { new: 0, used: 0.45 },
  veil0: { new: 0.4, used: 0.7 },
  veil_k: { new: 0.4, used: 0.7 },
  // (P2-1047) the covers of a material's own layers (WEAR_KINDS patches and regions): a front a few years from its
  // last coat (used) already shows most of its patches and run-off (k2_kit_04, k2_kit_01)
  layer_k: { new: 0.35, used: 0.8 },
};
/** (P2-1047) Whether a kind's material table carries its own layers (patches or regions). Pure. */
export const hasLayers = (kind) => Object.values(WEAR_KINDS[kind] || {}).some((m) => m.patches?.length || m.regions?.length);

/** The per channel gains of a kind's photo paint ({red|green|light: [r, g, b]}, wear_photo.mjs gainTo). Pure. */
export function paintGains(cal) {
  return Object.fromEntries(Object.entries(cal?.paint || {}).map(([cls, p]) => [cls, gainTo(hexToLin(p.base), hexToLin(p.photo), p.mode)]));
}

/** The three states of a kind: WEAR_STATES with the kind's photo calibration on old and the ladder below it. Pure. */
export function kindStates(kind) {
  const cal = WEAR_CALIBRATION[kind] || {};
  const gains = paintGains(cal);
  const out = {};
  for (const st of WEAR_ORDER) {
    const s = { ...WEAR_STATES[st], dust: cal.dust || DEFAULT_DUST };
    const lad = (v, k = 'foot_strength') => (st === 'old' ? v : Math.round(v * WEAR_LADDER[k][st] * 1000) / 1000);
    if (Object.keys(gains).length) { s.gains = gains; s.tint = lad(1, 'tint'); }
    for (const k of Object.keys(WEAR_LADDER)) if (k !== 'tint' && typeof cal[k] === 'number') s[k] = lad(cal[k], k);
    // (P2-1047) a kind with its own layers: their cover on the ladder, and the state's name (a region may be in some states only)
    if (hasLayers(kind)) Object.assign(s, { layer_k: lad(1, 'layer_k'), state: st });
    if (cal.tape) s.tape = { veil: lad(cal.tape.veil) };
    if (cal.scuff) s.scuff = { ...cal.scuff, share: lad(cal.scuff.share) };
    if (cal.band) s.band = { ...cal.band, cover: lad(cal.band.cover) };
    if (WEAR_FOOT[kind]) for (const [k, v] of Object.entries(WEAR_FOOT[kind])) s[k] = lad(v, k);
    if (WEAR_HUNG[kind]) Object.assign(s, { foot: 0, foot_strength: 0 }, WEAR_HUNG[kind]);
    if (WEAR_PRINTED[kind]) Object.assign(s, WEAR_PRINTED[kind]);
    if (WEAR_CAVITY[kind]) Object.assign(s, WEAR_CAVITY[kind]);
    // (P2-966) a hung kind's own band opens on the ladder too (old the full cover)
    if (WEAR_HUNG[kind]?.band) s.band = { ...WEAR_HUNG[kind].band, cover: lad(WEAR_HUNG[kind].band.cover) };
    out[st] = s;
  }
  return out;
}

/** The state an area wear number (0 to 1, harness/data/areas/profiles/<id>.json `wear`) picks. */
export function wearStateFor(wear) {
  const w = Number(wear);
  if (!Number.isFinite(w) || w < 0 || w > 1) throw new Error(`area wear must be a number from 0 to 1, got ${wear}`);
  return w < 0.3 ? 'new' : w < 0.6 ? 'used' : 'old';
}

/** The state of an area profile (its `wear` number). Throws on an unknown profile or one without a number. */
export function areaWearState(profileId, root) {
  const f = path.join(root, 'harness', 'data', 'areas', 'profiles', `${profileId}.json`);
  if (!/^[a-z0-9_]+$/.test(String(profileId)) || !fs.existsSync(f)) throw new Error(`no area profile ${profileId}`);
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (typeof p.wear !== 'number') throw new Error(`area profile ${profileId} has no wear number`);
  return wearStateFor(p.wear);
}

/** The --wear value: bare (true) or "all" is every state, else a comma list of states. Returns the ordered list. */
export function parseWear(v) {
  if (v == null || v === false) return [];
  if (v === true || v === 'all') return [...WEAR_ORDER];
  const asked = String(v).split(',').map((s) => s.trim()).filter(Boolean);
  const bad = asked.filter((s) => !WEAR_ORDER.includes(s));
  if (!asked.length || bad.length) throw new Error(`--wear takes ${WEAR_ORDER.join(', ')}, a comma list of them or all; got ${v}`);
  return WEAR_ORDER.filter((s) => asked.includes(s));
}

/**
 * Per kind and library material: bare, the colour a chipped edge shows (what is under the paint, sRGB hex); rough,
 * the material's roughness; bare_rough, the chipped edge's. A kind missing here gets DEFAULT_MATERIAL for every slot.
 */
export const DEFAULT_MATERIAL = { bare: '#9a958c', rough: 0.8, bare_rough: 0.85 };
export const WEAR_KINDS = {
  bollard_striped: {
    kit_paint: { bare: '#a8a296', rough: 0.55, bare_rough: 0.9 },
    concrete_precast: { bare: '#bdb7aa', rough: 0.9, bare_rough: 0.92 },
  },
  handcart: {
    metal_painted: { bare: '#7d6a52', rough: 0.6, bare_rough: 0.85 },
    wood_plank: { bare: '#a1978a', rough: 0.85, bare_rough: 0.9 },
    // (P2-1000, P2-997) worn iron goes to rust, not to bright steel: the rim of the Old Delhi Bazaar 03 wheel, #413834
    metal_painted_dark: { bare: '#413834', rough: 0.7, bare_rough: 0.85 },
    plastic_moulded: { bare: '#b9b4aa', rough: 0.6, bare_rough: 0.75 },
  },
  // (P2-830) roto-moulded plastic does not chip to another colour: a scuff is the same red, sun-faded and dulled
  // (P2-836) whitewash knocked through to the older grey lime coats under it (cp_kit_29: the plinth corners and the
  // torus belly), dull and chalky either way
  cp_column: {
    kit_limewash: { bare: '#a39d93', rough: 0.9, bare_rough: 0.95 },
  },
  cp_colonnade_bay: {
    kit_limewash: { bare: '#a39d93', rough: 0.9, bare_rough: 0.95 },
  },
  // (P2-1011) the colonnade lamp's grey paint chips to the cast aluminium under it, paler and a little shinier
  // (P2-1034) its silver spray is a satin finish (cp_kit_25: the ring catches the walk's light), a pale silver grey where
  // its paint chips; kept non-metal (a metal face under the walk's ceiling has nothing bright to mirror and drew black)
  cp_colonnade_lamp: {
    metal_painted_grey: { bare: '#c9c9c4', rough: 0.32, bare_rough: 0.28 },
  },
  // (P2-836) a chipped flag shows the paler broken stone; a polished band dulls where it wears
  cp_walk_strip: {
    kit_stone: { bare: '#a8a291', rough: 0.72, bare_rough: 0.88 },
  },
  // (P2-850) the parked two-wheelers: enamel on the tank and panels chips at its arrises (the tank's knee edges, the
  // panel corners, the mudguards' rims) to the grey primer and steel under it, a glossy coat that dulls in the dust;
  // the black frame and engine paint wears to dark steel; chrome and alloy dull and spot with rust brown at the
  // knocked edges (the exhaust's and the rims' undersides); moulded plastic and rubber (tyres, seat, grips, lenses,
  // the helmets) take scuffs of their own colour only, a third of the chip strength; the plate's white goes grey at
  // its edges where it is knocked
  parked_moto: {
    metal_painted: { bare: '#6b6862', rough: 0.35, bare_rough: 0.62 },
    metal_painted_dark: { bare: '#57534d', rough: 0.5, bare_rough: 0.66 },
    metal_galvanised: { bare: '#6b5848', rough: 0.4, bare_rough: 0.75 },
    plastic_moulded: { bare: '#4a4744', rough: 0.72, bare_rough: 0.8, edge_k: 0.35 },
    print_sign: { bare: '#9e9a92', rough: 0.55, bare_rough: 0.8, edge_k: 0.5 },
  },
  parked_scooter: {
    metal_painted: { bare: '#8c8985', rough: 0.35, bare_rough: 0.62 },
    metal_painted_dark: { bare: '#57534d', rough: 0.5, bare_rough: 0.66 },
    metal_galvanised: { bare: '#6b5848', rough: 0.4, bare_rough: 0.75 },
    plastic_moulded: { bare: '#4a4744', rough: 0.72, bare_rough: 0.8, edge_k: 0.35 },
    print_sign: { bare: '#9e9a92', rough: 0.55, bare_rough: 0.8, edge_k: 0.5 },
  },
  barricade_water_red: {
    // (P2-1000) a scuff on through-coloured plastic is the photo's own sun-dulled red (Street View 03 tank, #c35a4d), not pink
    plastic_moulded: { bare: '#c35a4d', rough: 0.6, bare_rough: 0.78 },
    print_sign: { bare: '#d8d2c6', rough: 0.5, bare_rough: 0.8 },
  },
  // (P2-842) hot dip galvanised steel does not chip to primer: its worn arris and knocked foot go to dull zinc spotted
  // with rust brown (the shroud foot and the plate's nuts of an old mast), and the zinc itself is a satin grey
  lamp_street_pole: {
    metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8 },
  },
  // (P2-842) the charcoal enamel on cast iron wears through to the iron's rust brown where hands, carts and shoes rub
  cc_lamp_heritage: {
    metal_painted_dark: { bare: '#57402f', rough: 0.55, bare_rough: 0.82 },
  },
  // (P2-966) the K2 window bay: distemper on cement plaster chips back to the grey cement render under it; the
  // cement sill and the RCC chhajja to a paler broken concrete; the grille's grey enamel to rust; anodised aluminium
  // scuffs dull, never to another colour; the glass dulls with dust where it is not cleaned
  // (P2-1047) Its reader (k2_window_bay__bake_used) blocked at 10 m on one flat even cream where k2_kit_04 (2024-10-07)
  // and k2_kit_01 show fronts patchy and mixed in tone. Its own layers, every one with a cause:
  //   patches (SurfaceImperfections015 read at a bay's size, 3.0 by 3.2 m, so the next bay and the storey above join
  //     it without a seam): tone drift of a distemper coat a few monsoons old, and darker damp mottling;
  //   regions: a grey cement repair (the plaster made good round a pipe or an AC line, never painted: used and old), a
  //     paler touched-up strip beside the window (used and old: a second colour), run-off under the sill's ends and the
  //     chhajja's ends, soot and dust in the shelter under the chhajja, splash over its top, run-off from the slab edge
  //     above down the top of the wall and damp over the slab band. A region keeps 8 cm off the bay's ends or runs past
  //     both (the next bay is the same wall: no stripe at every 3 m).
  // The grille's grey enamel chips on a share of its bars only (every 12 mm bar is an arris), blooms rust in spots and
  // along its foot rail where the water sits; the chhajja's nose and soffit stain dark; dust on the sill and the glass.
  k2_window_bay: {
    kit_masonry: { bare: '#9a948a', rough: 0.9, bare_rough: 0.94,
      patches: [
        { scan: 'edge', tile: [3.0, 3.2], lo: 0.16, hi: 0.3, col: '#a8977a', cover: 0.85 },
        { scan: 'edge', tile: [1.5, 1.6], lo: 0.07, hi: 0.15, col: '#8e8472', cover: 0.7, rough: 0.95 },
      ],
      regions: [
        { x: [-1.4, -1.04], z: [0.32, 0.98], soft: 0.05, col: '#a8a194', cover: 0.75, rough: 0.96, states: ['used', 'old'] },
        { x: [0.98, 1.4], z: [1.08, 2.3], soft: 0.03, col: '#d8cdb4', cover: 0.85, rough: 0.82, states: ['used', 'old'] },
        { x: [0.84, 1.06], z: [0.15, 0.86], soft: 0.06, col: '#776d60', cover: 0.8, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        { x: [1.1, 1.3], z: [1.2, 2.42], soft: 0.06, col: '#7a7064', cover: 0.65, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        { x: [-1.25, 1.25], z: [2.25, 2.42], soft: 0.08, col: '#8a7f6e', cover: 0.55 },
        { x: [-1.3, 1.3], z: [2.5, 2.82], soft: 0.06, col: '#857a69', cover: 0.55, fall: 'up', zs: 2 },
        { x: [-1.8, 1.8], z: [2.7, 3.25], soft: 0.06, col: '#8a7f6d', cover: 0.5, fall: 'down', zs: 3, xs: 1.4 },
        { x: [-1.8, 1.8], z: [0.15, 0.48], soft: 0.05, col: '#8a8575', cover: 0.45, fall: 'up', zs: 2 },
      ] },
    kit_structure: { bare: '#a39e95', rough: 0.88, bare_rough: 0.93,
      patches: [{ scan: 'edge', tile: [1.5, 1.6], lo: 0.16, hi: 0.3, col: '#9c9384', cover: 0.6 }],
      regions: [
        { x: [-1.8, 1.8], z: [2.34, 2.6], soft: 0.03, col: '#6c665c', cover: 0.65, zs: 1.5, xs: 0.8, rough: 0.94 },
        { x: [-1.8, 1.8], z: [0.84, 0.95], soft: 0.02, col: '#8a8070', cover: 0.55, rough: 0.95 },
      ] },
    kit_paint: { bare: '#5a3f2e', rough: 0.55, bare_rough: 0.85, edge_k: 0.4,
      patches: [{ scan: 'edge', tile: [0.35, 0.35], lo: 0.1, hi: 0.16, col: '#6b4630', cover: 0.8, rough: 0.85 }],
      regions: [{ x: [-1.8, 1.8], z: [0.9, 1.02], soft: 0.03, col: '#6e4a33', cover: 0.75, zs: 0.5, rough: 0.85 }] },
    kit_metal: { bare: '#9c9d98', rough: 0.4, bare_rough: 0.6,
      regions: [{ x: [-1.8, 1.8], z: [0.9, 1.0], soft: 0.02, col: '#8a8478', cover: 0.5, rough: 0.8 }] },
    kit_glass: { bare: '#5d5a52', rough: 0.08, bare_rough: 0.5,
      patches: [{ scan: 'edge', tile: [0.8, 0.8], lo: 0.2, hi: 0.45, col: '#7d786d', cover: 0.35, rough: 0.5 }],
      regions: [{ x: [-1.0, 1.0], z: [0.95, 1.3], soft: 0.04, col: '#858073', cover: 0.4, fall: 'up', rough: 0.6 }] },
  },
  // (P2-967) The K3 office bay (K3.md, k3_kit_01 Shakti Sadan 2026-05, k3_kit_08 Shastri Bhawan 2022-08): off-white
  // distemper on the plaster and the piers chips back to grey cement; the band's blue paint to a paler concrete;
  // aluminium dulls; the glass greys with dust. Its own layers, every one with a cause:
  //   patches (SurfaceImperfections015 at the bay's size, 3.6 by 3.6 m, and half of it, so the next bay and the
  //     storey above join without a seam): tone drift of a coat a few monsoons old, darker damp mottling; on the band,
  //     the blue chalked pale by the sun and greyed by dust (round 2: its reader saw a saturated clean slab);
  //   regions: grime in the shelter under the band (a soft gradient, no streak scan: a streak region the width of the
  //     bay also draws on the piers' sides, where its scan reads as a stretched smear, round 1's reader), splash over
  //     the band below, run-off under each sill end, the unit's drain and the pipe hole's dark runs, a grey cement
  //     repair and a paler repainted patch on the blank cell (used and old); soot on the band's soffit and nose, dust
  //     on its top and on the sills; dust on the unit's top, rust on its foot and brackets. A region keeps off the
  //     piers' sides, and keeps 5 cm inside the bay ends or runs past both (no stripe at every 3.6 m).
  k3_window_band: {
    kit_masonry: { bare: '#9a948a', rough: 0.9, bare_rough: 0.94,
      patches: [
        { scan: 'edge', tile: [3.6, 3.6], lo: 0.16, hi: 0.3, col: '#b0a693', cover: 0.9 },
        { scan: 'edge', tile: [1.8, 1.8], lo: 0.07, hi: 0.16, col: '#8b8476', cover: 0.75, rough: 0.95 },
      ],
      regions: [
        { x: [-1.9, 1.9], z: [2.7, 3.24], soft: 0.08, col: '#7f786b', cover: 0.6, fall: 'down' },
        { x: [-1.9, 1.9], z: [0.0, 0.3], soft: 0.06, col: '#8c8476', cover: 0.5, fall: 'up' },
        { x: [-1.12, -1.06], z: [0.05, 0.85], soft: 0.03, col: '#7d766a', cover: 0.7, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        { x: [-0.12, -0.08], z: [0.05, 0.85], soft: 0.03, col: '#7f786b', cover: 0.6, fall: 'down', zs: 3, xs: 1.4, mirror: true },
        { x: [0.44, 0.6], z: [0.0, 0.24], soft: 0.04, col: '#6f685d', cover: 0.65, fall: 'down', zs: 1.5, xs: 1.4 },
        { x: [0.12, 0.2], z: [0.42, 0.66], soft: 0.03, col: '#766f63', cover: 0.55, fall: 'down', zs: 1.5, xs: 1.4 },
        { x: [-1.7, -1.33], z: [2.0, 2.7], soft: 0.07, col: '#a8a194', cover: 0.75, rough: 0.96, states: ['used', 'old'] },
        { x: [1.36, 1.7], z: [0.4, 2.0], soft: 0.08, col: '#d6cdba', cover: 0.6, rough: 0.82, states: ['used', 'old'] },
      ] },
    kit_structure: { bare: '#a39e95', rough: 0.88, bare_rough: 0.93,
      patches: [
        { scan: 'edge', tile: [3.6, 3.6], lo: 0.18, hi: 0.34, col: '#9eadb6', cover: 0.75, rough: 0.92 },
        { scan: 'edge', tile: [1.8, 1.8], lo: 0.12, hi: 0.24, col: '#878a88', cover: 0.6 },
      ],
      regions: [
        { x: [-1.9, 1.9], z: [3.18, 3.27], soft: 0.03, col: '#545856', cover: 0.65, rough: 0.94 },
        { x: [-1.9, 1.9], z: [3.56, 3.62], soft: 0.02, col: '#857d6f', cover: 0.6, rough: 0.95 },
        { x: [-1.9, 1.9], z: [0.84, 0.92], soft: 0.02, col: '#8a8070', cover: 0.55, rough: 0.95 },
      ] },
    kit_metal: { bare: '#9c9d98', rough: 0.4, bare_rough: 0.6,
      regions: [{ x: [-1.9, 1.9], z: [0.9, 1.0], soft: 0.02, col: '#8a8478', cover: 0.5, rough: 0.8 }] },
    kit_glass: { bare: '#5d5a52', rough: 0.08, bare_rough: 0.5,
      patches: [{ scan: 'edge', tile: [0.9, 0.9], lo: 0.2, hi: 0.45, col: '#7d786d', cover: 0.35, rough: 0.5 }],
      regions: [{ x: [-1.1, 1.1], z: [0.95, 1.3], soft: 0.04, col: '#858073', cover: 0.4, fall: 'up', rough: 0.6 }] },
    metal_painted: { bare: '#8c8a83', rough: 0.45, bare_rough: 0.7, edge_k: 0.5,
      patches: [{ scan: 'edge', tile: [0.8, 0.6], lo: 0.16, hi: 0.3, col: '#b5ae9e', cover: 0.5, rough: 0.8 }],
      regions: [
        { x: [0.2, 1.1], z: [0.76, 0.81], soft: 0.03, col: '#a99f8b', cover: 0.65, rough: 0.92 },
        { x: [0.2, 1.1], z: [0.19, 0.34], soft: 0.03, col: '#8d7b66', cover: 0.55, fall: 'up', zs: 0.5, rough: 0.85 },
      ] },
    // the conduit's grey PVC and the black cable and drain hose dull and dust, never chip to another colour (a tube is
    // convex all round to the curvature map, so a full chip gain bares it end to end)
    plastic_moulded: { bare: '#6e6b64', rough: 0.7, bare_rough: 0.85, edge_k: 0.1,
      patches: [{ scan: 'edge', tile: [0.6, 0.6], lo: 0.16, hi: 0.3, col: '#8f897c', cover: 0.4, rough: 0.9 }] },
  },
  // (P2-1042) the feeder pillar's sheet steel rusts where its paint is knocked off (door edges, the cap's lip, the
  // foot), dull and rough; its cast plinth chips to a paler, rougher concrete (reader P2-840: a fresh painted cabinet)
  electric_box: {
    metal_painted_grey: { bare: '#5c3e2c', rough: 0.6, bare_rough: 0.9 },
    concrete_precast: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95 },
    // a cable's PVC sheath scuffs to a duller black, never to a pale rope (the default bare)
    plastic_moulded: { bare: '#383735', rough: 0.7, bare_rough: 0.85 },
  },
  // (P2-848) The twin bin: through-coloured FRP scuffs to its own dulled, sun-paled colour (the glass fibre greys it),
  // never to another paint; the black post, bars and straps chip to rust; the cast pad to paler concrete
  dustbin_street: {
    plastic_moulded: { bare: '#7f8a80', rough: 0.6, bare_rough: 0.8 },
    metal_painted: { bare: '#5c3e2c', rough: 0.6, bare_rough: 0.9 },
    concrete_precast: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95 },
  },
  police_booth: {
    metal_painted: { bare: '#5c3e2c', rough: 0.6, bare_rough: 0.9 },
    // glass has no paint to chip: its 'bare' is its own dark tone, so only the dust film greys it (a pale bare read as a
    // grey camouflage mottle over the window, P2-848 round 3)
    kit_glass: { bare: '#3e4746', rough: 0.1, bare_rough: 0.3 },
    concrete_precast: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95 },
  },
  // (P2-835) The steel road bollard: its hot dip zinc dulls and spots with rust where knocks bare it (as the road
  // lamp's mast), rust blooms round the anchor nuts and the weld bead at the plate where water stands (used and old);
  // the reflective tape chips and tears back to the zinc under it at its edges.
  road_bollard: {
    metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8,
      regions: [{ x: [-0.13, 0.13], z: [0.0, 0.035], soft: 0.02, col: '#6b4b37', cover: 0.5, states: ['used', 'old'] }] },
    kit_paint: { bare: '#7c7d79', rough: 0.35, bare_rough: 0.55 },
  },
  // (P2-835) The traffic cone: through-coloured PVC scuffs to its own dull, sun-paled orange (never another paint), and
  // the white film tears back to that orange; a tyre's black rub on its east side at wheel height where it was run over
  // (used and old).
  traffic_cone: {
    plastic_moulded: { bare: '#a3603f', rough: 0.6, bare_rough: 0.85, edge_k: 0.4,
      regions: [{ x: [0.02, 0.17], z: [0.16, 0.34], soft: 0.05, col: '#4d4642', cover: 0.4, states: ['used', 'old'] }] },
  },
  // (P2-835) The Delhi Police barricade: the yellow enamel chips to rust on the tube arrises, the welds and the feet;
  // rust runs down from the welds of the middle rail (used and old); the castors' grey paint to rust; the printed sheet's
  // paint chips at its pressed border to the grey primer, and the road's dust settles over its lower half.
  plot_barricade: {
    metal_painted: { bare: '#5c3e2c', rough: 0.5, bare_rough: 0.85, edge_k: 0.6,
      regions: [
        ...[-0.96, 0.96].map((x) => ({ x: [x - 0.03, x + 0.03], z: [0.2, 0.58], soft: 0.02, col: '#7a4a30', cover: 0.45, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] })),
      ] },
    print_sign: { bare: '#8a8478', rough: 0.45, bare_rough: 0.8,
      regions: [{ x: [-0.96, 0.96], z: [0.62, 0.78], soft: 0.06, col: '#9d8874', cover: 0.3, fall: 'up', zs: 2, xs: 1.4, states: ['used', 'old'] }] },
  },
  // (P2-867) The kerb guard railing: SS 304 pipe dulled by the road (the Mathura Road photo of 2014 and the Welcome
  // photo of 2024: a mid grey dull steel, tea brown where the welds were ground and at the feet); the arrises of the
  // base cups and domes rub to a brighter steel, and shoes, bags and handcart wheels scuff the rails to a paler grey in
  // a patchwork; the road's black splash and dust climb the post's foot and the bars' feet and settle on the bottom
  // rail (used and old); rust blooms on the post's foot cup where the mop water and the rain stand (used and old) and
  // tea brown round the welds of the bars on the bottom rail (old). The kerb plinth under it (reader round 2): cast
  // concrete greyed by the road, its arrises chipped paler, the road's black splash and soil climbing its foot on both
  // faces, dust lying on its top against the rail's feet and rust run down its faces from the post's cup (used and
  // old). The steel's tone comes down again (wall_railing.gd OPTS) and its sheen dulls (rough 0.55).
  wall_railing: {
    metal_galvanised: { bare: '#bdbcb6', rough: 0.55, bare_rough: 0.4, edge_k: 0.3,
      patches: [{ scan: 'edge', tile: [0.6, 0.6], lo: 0.18, hi: 0.32, col: '#d2cfc8', cover: 0.3, rough: 0.45 }],
      regions: [
        { x: [-1.27, -1.13], z: [0.35, 0.57], soft: 0.03, col: '#463f37', cover: 0.75, fall: 'up', zs: 2, xs: 1.2, states: ['used', 'old'] },
        { x: [-1.27, -1.13], z: [0.35, 0.4], soft: 0.015, col: '#6b4b37', cover: 0.7, states: ['used', 'old'] },
        { x: [-1.2, 1.2], z: [0.47, 0.53], soft: 0.015, col: '#625a50', cover: 0.65, states: ['used', 'old'] },
        { x: [-1.2, 1.2], z: [0.46, 0.54], soft: 0.02, col: '#7a6450', cover: 0.45, states: ['old'] },
        { x: [-1.2, 1.2], z: [0.5, 0.8], soft: 0.05, col: '#57514a', cover: 0.45, fall: 'up', zs: 3, xs: 1.2, states: ['used', 'old'] },
      ] },
    concrete_precast: { bare: '#b3ada2', rough: 0.9, bare_rough: 0.95, edge_k: 0.5,
      patches: [{ scan: 'edge', tile: [1.2, 0.6], lo: 0.16, hi: 0.3, col: '#8c867b', cover: 0.5, rough: 0.95 }],
      regions: [
        { x: [-1.2, 1.2], z: [0.0, 0.16], soft: 0.05, col: '#4d463d', cover: 0.7, fall: 'up', zs: 3, xs: 1.3, states: ['used', 'old'] },
        { x: [-1.2, 1.2], z: [0.33, 0.35], soft: 0.02, col: '#7b7366', cover: 0.55, states: ['used', 'old'] },
        { x: [-1.26, -1.14], z: [0.05, 0.35], soft: 0.02, col: '#7a5a42', cover: 0.45, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
      ] },
  },
  // (P2-867) The median fence: the green paint of the pipe post chips to rust on the cap and the foot's flare; rust and
  // the bed's wet soil climb the post's foot (used and old) and run down from under the cap's weld; the tension wires
  // and ties rust where the paint cracks at each twist. The net keeps the library's cut-out shader (KEEP_SLOTS): its
  // row only fills the wear bake's table.
  cc_median_fence: {
    metal_painted: { bare: '#5a3c2a', rough: 0.55, bare_rough: 0.85, edge_k: 0.6,
      regions: [
        { x: [-0.8, -0.7], z: [0.0, 0.1], soft: 0.03, col: '#4a3527', cover: 0.6, fall: 'up', zs: 2, xs: 1.2, states: ['used', 'old'] },
        { x: [-0.78, -0.72], z: [0.9, 0.99], soft: 0.02, col: '#6e4630', cover: 0.4, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
        // (reader round 2) the middle post's foot and the foot rail: the bed's wet soil and leaf mould on the rail
        // where it lies on the ground, rust at the post's foot and run from its cap
        { x: [-0.05, 0.05], z: [0.0, 0.12], soft: 0.03, col: '#4a3527', cover: 0.6, fall: 'up', zs: 2, xs: 1.2, states: ['used', 'old'] },
        { x: [-0.03, 0.03], z: [0.9, 0.99], soft: 0.02, col: '#6e4630', cover: 0.35, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
        { x: [-0.75, 0.75], z: [0.0, 0.03], soft: 0.01, col: '#4d3b2b', cover: 0.65, states: ['used', 'old'] },
      ] },
    plot_fence: { bare: '#5a3c2a', rough: 0.6, bare_rough: 0.85 },
  },
  // (P2-852) The signs: hot dip galvanised posts and channels wear to dull zinc spotted with rust (as the road lamp), and
  // rust runs down each post from under its lower clamp, where the U bolt's cut threads and the plate hold water (used
  // and old); the retroreflective sheeting chips at the rim and the rivet heads to the bare aluminium sheet, and a film
  // of the road's dust runs down the face from the top rim after rain (used and old).
  road_sign: {
    metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8,
      regions: [
        { x: [0.31, 0.39], z: [1.45, 1.98], soft: 0.02, col: '#6b4b37', cover: 0.55, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
        { x: [-0.59, -0.51], z: [1.55, 1.98], soft: 0.02, col: '#6b4b37', cover: 0.5, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
      ] },
    print_sign: { bare: '#a9aaa6', rough: 0.45, bare_rough: 0.7,
      regions: [{ x: [-0.86, 0.86], z: [2.45, 2.86], soft: 0.06, col: '#77736a', cover: 0.3, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] }] },
  },
  sign_post: {
    metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8,
      regions: [{ x: [-0.04, 0.04], z: [1.5, 1.98], soft: 0.02, col: '#6b4b37', cover: 0.55, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] }] },
    print_sign: { bare: '#a9aaa6', rough: 0.45, bare_rough: 0.7,
      regions: [{ x: [-0.28, 0.28], z: [2.5, 2.88], soft: 0.05, col: '#77736a', cover: 0.3, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] }] },
  },
  // (P2-852, P2-1050) The signal: the orange enamel of the pole (and the black of its bands and head) chips to the zinc
  // under it at the arrises and where shoes and kicks reach; a film of the road's grey-brown dust in a soft patchwork
  // over every painted face (a neutral dust, so the black head greys and the orange dulls, never an orange blotch on
  // black); rust runs down the pole from the countdown's clamp and cable gland at 2.6 m (used and old; higher up the
  // head covers the pole from the front, and a region is a box in x and z only, so no run is drawn there); the
  // galvanised brackets, base plate and anchor bolts dull to warm zinc, rust blooming round the anchor nuts and down
  // the bracket clamps; the cast pedestal chips to paler concrete.
  traffic_signal: {
    metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8,
      regions: [
        { x: [-0.18, 0.18], z: [0.17, 0.25], soft: 0.03, col: '#6b4b37', cover: 0.6, states: ['used', 'old'] },
        { x: [-0.06, 0.06], z: [3.2, 3.92], soft: 0.02, col: '#6b4b37', cover: 0.45, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
      ] },
    metal_painted: { bare: '#8d8f8c', rough: 0.5, bare_rough: 0.8,
      patches: [{ scan: 'edge', tile: [0.6, 1.8], lo: 0.18, hi: 0.32, col: '#9a8a76', cover: 0.35, rough: 0.75 }],
      regions: [{ x: [-0.07, 0.07], z: [2.0, 2.62], soft: 0.03, col: '#7a4a30', cover: 0.5, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] }] },
    concrete_precast: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95 },
  },
};

/**
 * (P2-862) The old city upper window bay (K1.md, K1-01 and K1-07, 2026-02): red distemper on a century old lime plaster
 * over brick, buff sandstone dressings, a stone chhajja on corbels, green timber leaves, a black wrought iron grille.
 * Heavy wear (the old city), every layer with a cause:
 *   lime: the distemper washes thin to the grey lime under it in a patchwork (two scans read at the bay's size and half
 *     of it, so bays and storeys join), damp mottles it darker; rising damp over the string course (a brick wall with no
 *     damp course, the old city's tide mark); a grey made-good patch never repainted (used and old); run-off from the
 *     sill's and the chhajja's ends; soot and the street's dust in the shelter under the chhajja and its corbels; splash
 *     over the slab; the parapet's or the slab edge's run-off down the top of the wall.
 *   stone: a black crust where rain never washes it (under the lintel, the corbels' undersides) and a soft grime over
 *     the string course's top where dust settles; rust bleeding onto the sill from the grille's feet.
 *   slab: the chhajja's nose and soffit dark with soot and algae, dust on its top.
 *   paint: the green enamel chalks pale in the sun and peels to grey weathered timber at the arrises and the bottom
 *     rail (where the rain from the grille wets it); the frame's brown wears the same way.
 *   iron: black enamel chips to rust on a share of the bars and blooms where the bars sit in the sill.
 */
WEAR_KINDS.facade_window_bay = {
  kit_limewash: { bare: '#a1978a', rough: 0.92, bare_rough: 0.95,
    patches: [
      { scan: 'edge', tile: [3.0, 3.2], lo: 0.14, hi: 0.3, col: '#b49a86', cover: 0.85 },
      { scan: 'edge', tile: [1.5, 1.6], lo: 0.08, hi: 0.17, col: '#8c6c5b', cover: 0.7, rough: 0.96 },
    ],
    regions: [
      { x: [-1.8, 1.8], z: [0.18, 0.62], soft: 0.06, col: '#8e7a68', cover: 0.6, fall: 'up', zs: 2, xs: 1.4 },
      { x: [-1.22, -0.88], z: [1.26, 1.84], soft: 0.1, col: '#a69a8c', cover: 0.7, rough: 0.96, states: ['used', 'old'] },
      { x: [0.66, 0.86], z: [0.2, 0.66], soft: 0.05, col: '#7d6556', cover: 0.7, fall: 'down', zs: 3, xs: 1.4, mirror: true },
      { x: [0.9, 1.1], z: [0.9, 2.62], soft: 0.05, col: '#7a6253', cover: 0.65, fall: 'down', zs: 3, xs: 1.4, mirror: true },
      { x: [-1.1, 1.1], z: [2.42, 2.62], soft: 0.06, col: '#6f5e52', cover: 0.6 },
      { x: [-1.1, 1.1], z: [2.72, 3.0], soft: 0.06, col: '#7f6c5d', cover: 0.55, fall: 'up', zs: 2, xs: 1.4 },
      { x: [-1.8, 1.8], z: [2.85, 3.25], soft: 0.06, col: '#857262', cover: 0.5, fall: 'down', zs: 3, xs: 1.4 },
    ] },
  kit_stone: { bare: '#a8987c', rough: 0.88, bare_rough: 0.93,
    patches: [{ scan: 'edge', tile: [1.5, 1.6], lo: 0.12, hi: 0.26, col: '#857a66', cover: 0.65, rough: 0.92 }],
    regions: [
      { x: [-0.8, 0.8], z: [2.33, 2.42], soft: 0.03, col: '#4f4840', cover: 0.7, rough: 0.95 },
      { x: [0.8, 0.96], z: [2.3, 2.62], soft: 0.03, col: '#58503f', cover: 0.65, mirror: true, rough: 0.95 },
      { x: [-1.8, 1.8], z: [0.12, 0.2], soft: 0.03, col: '#7a705f', cover: 0.55, rough: 0.95 },
      { x: [-0.6, 0.6], z: [0.62, 0.76], soft: 0.03, col: '#7a5640', cover: 0.45, fall: 'down', zs: 1.5, xs: 1.4, states: ['used', 'old'] },
    ] },
  kit_structure: { bare: '#a39e95', rough: 0.88, bare_rough: 0.93,
    patches: [{ scan: 'edge', tile: [1.0, 1.0], lo: 0.14, hi: 0.3, col: '#8b8577', cover: 0.6 }],
    regions: [
      { x: [-1.8, 1.8], z: [2.56, 2.66], soft: 0.03, col: '#4f4a40', cover: 0.7, zs: 1.5, xs: 0.8, rough: 0.95 },
      { x: [-1.8, 1.8], z: [2.68, 2.74], soft: 0.03, col: '#9a8f7b', cover: 0.55, rough: 0.95 },
    ] },
  kit_paint: { bare: '#7d7466', rough: 0.6, bare_rough: 0.9, edge_k: 0.6,
    patches: [{ scan: 'edge', tile: [0.5, 0.5], lo: 0.12, hi: 0.24, col: '#6f8277', cover: 0.7, rough: 0.8 }],
    regions: [{ x: [-0.6, 0.6], z: [0.75, 0.98], soft: 0.04, col: '#5a5246', cover: 0.6, fall: 'up', zs: 1, rough: 0.92 }] },
  kit_metal: { bare: '#5e3f2c', rough: 0.55, bare_rough: 0.85, edge_k: 0.45,
    patches: [{ scan: 'edge', tile: [0.35, 0.35], lo: 0.1, hi: 0.17, col: '#6b4630', cover: 0.75, rough: 0.85 }],
    regions: [{ x: [-0.7, 0.7], z: [0.7, 0.86], soft: 0.03, col: '#6e4a33', cover: 0.75, zs: 0.5, rough: 0.85 }] },
};

/**
 * (P2-862) The old city shop shutter rolled up (K1-01, K1-08, 2026-02): the box's grey enamel chips to rust at its
 * folded lip and its ends where poles and ladders knock it, and the street's dust and soot settle on its top; the
 * galvanised guides and laths dull to a patchy grey with white zinc bloom, rust runs down the guides from the screws and
 * blooms at their feet where the wash water and the footpath's splash sit; the bottom rail and handles darken with
 * hands' grime and rust at the hasps.
 */
WEAR_KINDS.facade_shutter_box = {
  kit_paint: { bare: '#5e4232', rough: 0.5, bare_rough: 0.85, edge_k: 0.5,
    patches: [{ scan: 'edge', tile: [1.33, 0.5], lo: 0.12, hi: 0.26, col: '#7d7a70', cover: 0.6, rough: 0.8 }],
    regions: [
      { x: [-1.4, 1.4], z: [2.52, 2.6], soft: 0.03, col: '#837765', cover: 0.7, rough: 0.92 },
      { x: [-1.4, 1.4], z: [2.29, 2.36], soft: 0.02, col: '#6a4a34', cover: 0.55, rough: 0.85, states: ['used', 'old'] },
    ] },
  kit_metal: { bare: '#6a5243', rough: 0.45, bare_rough: 0.8, edge_k: 0.35,
    patches: [
      { scan: 'edge', tile: [1.33, 0.55], lo: 0.16, hi: 0.3, col: '#a3a49c', cover: 0.5, rough: 0.7 },
      { scan: 'edge', tile: [0.66, 0.55], lo: 0.08, hi: 0.16, col: '#73685b', cover: 0.45, rough: 0.75 },
    ],
    regions: [
      { x: [1.26, 1.34], z: [0.0, 2.3], soft: 0.02, col: '#6e4f3a', cover: 0.45, fall: 'down', zs: 3, xs: 1.4, mirror: true, states: ['used', 'old'] },
      { x: [1.24, 1.36], z: [0.0, 0.4], soft: 0.04, col: '#5f4a3a', cover: 0.7, fall: 'up', zs: 1.5, xs: 1.4, mirror: true },
      { x: [-1.3, 1.3], z: [1.68, 1.8], soft: 0.03, col: '#4f4b45', cover: 0.6, rough: 0.6 },
      { x: [1.08, 1.22], z: [1.66, 1.8], soft: 0.03, col: '#6b4a35', cover: 0.6, mirror: true, rough: 0.85 },
    ] },
};

/**
 * (P2-846) The DTC bus shelter (bus_stop.gd's wear recipe; the National Stadium shelter, Commons 2014-05-13, and the
 * 2020 Kalindi Kunj and Shaheen Bagh shelters for where the dirt sits). Every layer with a cause:
 *   paint (the grey steel posts, ribs, gutter, rails and lightbox cases, the grey roof, the green name board frame): the
 *     enamel chalks paler in the sun in a patchwork and chips to rust primer at the arrises; kicked and scuffed at the
 *     posts', legs' and frames' feet (kick band to 0.4 m, the footpath's dust splashed up them); rubbed dark with hands'
 *     grime where people lean and hold the posts (1.0 to 1.3 m); rust runs down the gutter's face from its lip and the
 *     rib joints, and soot from the road's exhaust settles on the gutter and the board's frame (used and old).
 *   galvanised bench: the seat's top rubbed to a brighter, smoother zinc where people sit; dust and grime on the frames
 *     under it.
 *   concrete platform (round 2: the 2014 photo's platform is grey concrete, dark at its kerb face, not a tan dust
 *     floor): feet keep the standing area swept, so the dust is a drift in a patchwork (the dust scan's tan, where shoes
 *     do not reach), darker trodden grime in patches over it, and splash and grime along the kerb face and its foot.
 *   print (the posters behind glass, the boards): the glass reads smooth; a film of road dust over the lower half of the
 *     lightboxes from the splash, and a soot film down the name board from the gutter (used and old).
 */
WEAR_KINDS.bus_stop = {
  metal_painted: { bare: '#5c4636', rough: 0.5, bare_rough: 0.85, edge_k: 0.6,
    patches: [{ scan: 'edge', tile: [1.55, 1.2], lo: 0.14, hi: 0.28, col: '#a2a49e', cover: 0.5, rough: 0.75 }],
    regions: [
      { x: [-3.2, 3.2], z: [0.15, 0.42], soft: 0.04, col: '#6f604c', cover: 0.65, fall: 'up', zs: 1.5, xs: 1.4 },
      { x: [-2.86, -2.74], z: [1.0, 1.32], soft: 0.03, col: '#5d5d58', cover: 0.55, mirror: true, rough: 0.4 },
      { x: [-1.01, -0.89], z: [1.0, 1.32], soft: 0.03, col: '#5d5d58', cover: 0.5, mirror: true, rough: 0.4 },
      { x: [-3.1, 3.1], z: [2.2, 2.58], soft: 0.04, col: '#6a4a36', cover: 0.45, fall: 'down', zs: 3, xs: 1.4, states: ['used', 'old'] },
      { x: [-3.1, 3.1], z: [2.56, 2.66], soft: 0.03, col: '#4d4a43', cover: 0.5, rough: 0.9, states: ['used', 'old'] },
    ] },
  metal_galvanised: { bare: '#6f5d4d', rough: 0.5, bare_rough: 0.8,
    regions: [
      { x: [-2.0, 2.0], z: [0.445, 0.47], soft: 0.01, col: '#878882', cover: 0.35, rough: 0.35 },
      { x: [-2.0, 2.0], z: [0.6, 0.75], soft: 0.03, col: '#5d5b55', cover: 0.35, rough: 0.7 },
    ] },
  concrete_precast: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95,
    patches: [
      { scan: 'edge', tile: [2.1, 1.15], lo: 0.16, hi: 0.32, col: '#9d8874', cover: 0.35, rough: 0.95 },
      { scan: 'edge', tile: [1.6, 0.9], lo: 0.08, hi: 0.16, col: '#5f5953', cover: 0.4, rough: 0.85 },
    ],
    regions: [{ x: [-3.2, 3.2], z: [0.0, 0.15], soft: 0.04, col: '#56504a', cover: 0.6, fall: 'up', zs: 1, xs: 1.4 }] },
  // (P2-1056) the platform's paved top and the roof sheet have slots of their own (tiling sets with the bake's wear at
  // TILE_DENSITY): the floor's drift of dust and trodden grime, the roof paint's sun chalking
  paving_footpath: { bare: '#a49e94', rough: 0.9, bare_rough: 0.95,
    patches: [
      { scan: 'edge', tile: [2.1, 1.15], lo: 0.16, hi: 0.32, col: '#9d8874', cover: 0.35, rough: 0.95 },
      { scan: 'edge', tile: [1.6, 0.9], lo: 0.08, hi: 0.16, col: '#5f5953', cover: 0.4, rough: 0.85 },
    ] },
  kit_metal: { bare: '#5c4636', rough: 0.5, bare_rough: 0.85, edge_k: 0.6,
    patches: [{ scan: 'edge', tile: [1.55, 1.2], lo: 0.14, hi: 0.28, col: '#a2a49e', cover: 0.5, rough: 0.75 }] },
  print_sign: { bare: '#a9aaa6', rough: 0.18, bare_rough: 0.6,
    regions: [
      { x: [-3.1, 3.1], z: [0.6, 1.1], soft: 0.06, col: '#8a8172', cover: 0.3, fall: 'up', zs: 2, xs: 1.4, rough: 0.35 },
      { x: [-1.1, 1.1], z: [2.6, 2.94], soft: 0.04, col: '#5f5a52', cover: 0.25, fall: 'down', zs: 2, xs: 1.4, states: ['used', 'old'] },
    ] },
};

/**
 * (P2-1047) The AC box variant of the K2 window bay (the same frame, an outdoor unit on the chhajja): the bay's own
 * tables, plus the unit's powder coat (dust settling on its top, a film over its front, grime and rust at its foot,
 * chips on a share of its pressed edges to the grey primer), the insulation tape and cable (dust in the wraps), the
 * damp under the unit where its drain drips on the slab edge (k2_kit_10) and the dark run down from the pipe hole.
 */
const K2 = WEAR_KINDS.k2_window_bay;
WEAR_KINDS.k2_window_bay_ac = {
  ...K2,
  kit_masonry: { ...K2.kit_masonry, regions: [...K2.kit_masonry.regions,
    { x: [0.98, 1.14], z: [0.15, 0.64], soft: 0.04, col: '#6f6659', cover: 0.6, fall: 'down', zs: 1.5, xs: 1.4 },
    { x: [0.18, 0.46], z: [0.0, 0.24], soft: 0.05, col: '#6c665c', cover: 0.6, fall: 'down', zs: 1.0, xs: 1.4 }] },
  metal_painted: { bare: '#8c8a83', rough: 0.45, bare_rough: 0.7, edge_k: 0.5,
    patches: [{ scan: 'edge', tile: [0.8, 0.6], lo: 0.16, hi: 0.3, col: '#b5ae9e', cover: 0.5, rough: 0.8 }],
    regions: [
      { x: [0.08, 0.98], z: [0.76, 0.84], soft: 0.03, col: '#a99f8b', cover: 0.65, rough: 0.92 },
      { x: [0.08, 0.98], z: [0.23, 0.34], soft: 0.03, col: '#8d7b66', cover: 0.55, fall: 'up', zs: 0.5, rough: 0.85 },
    ] },
  plastic_moulded: { bare: '#9a958c', rough: 0.7, bare_rough: 0.85,
    patches: [{ scan: 'edge', tile: [0.3, 0.3], lo: 0.16, hi: 0.3, col: '#a39c8c', cover: 0.5, rough: 0.9 }] },
};

// (P2-968) the K4 family pieces' tables live in tools/assets/wear_k4.mjs
Object.assign(WEAR_KINDS, WEAR_K4);

/**
 * How far the curvature bake looks (metres, bake_blender.py curv_m; default 0.004) per kind. The edge mask reaches as
 * far as the curvature does: a 4 mm reach on a handcart's 4 mm arris is a 1 px line at 3 m, while a thela's green
 * paint is chipped back a centimetre or two along every arris (Street View 04 of Netaji Subhash Marg, 2025-10).
 */
export const WEAR_CURV_M = { wall_railing: 0.005, cc_median_fence: 0.005, road_bollard: 0.006, traffic_cone: 0.008, plot_barricade: 0.006, dustbin_street: 0.01, police_booth: 0.012, road_sign: 0.008, sign_post: 0.008, traffic_signal: 0.006, electric_box: 0.02, electric_pole: 0.01, handcart: 0.015, barricade_water_red: 0.012, lamp_street_pole: 0.01, cc_lamp_heritage: 0.008, cp_column: 0.012, cp_colonnade_bay: 0.012, cp_walk_strip: 0.006, cp_colonnade_lamp: 0.004, k2_window_bay: 0.01, k2_window_bay_ac: 0.01, k3_window_band: 0.01, facade_window_bay: 0.01, facade_shutter_box: 0.008, bus_stop: 0.01, parked_moto: 0.006, parked_scooter: 0.008, ...WEAR_K4_CURV_M };

/** The material table of a kind for the Blender job: every material of the glb gets an entry. */
export function wearMaterials(kind, materialNames) {
  const k = WEAR_KINDS[kind] || {};
  return Object.fromEntries(materialNames.map((m) => [m, { ...DEFAULT_MATERIAL, ...(k[m] || {}) }]));
}

/**
 * (P2-1004) The tone the game draws a slot with when the kind's OPTS names none: the materials.json surface tone of a
 * slot that is not tinted by the vertex colour (use_color 0: the game draws the tone, so the bake must too; a bollard's
 * bare concrete foot baked white without it). Tinted slots (use_color) carry their colour in the vertex colours.
 * `materials` materials.json `materials`; `names` the glb's slot names. sRGB 0..1.
 */
export function libraryTones(materials, names) {
  const out = {};
  for (const n of names || []) {
    const s = materials?.[n]?.surface;
    if (!s?.tone || Number(s.use_color || 0) > 0) continue;
    const h = String(s.tone).replace('#', '');
    out[n] = [0, 2, 4].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 1e4) / 1e4);
  }
  return out;
}

/** The library surface tones of a kind's game script (OPTS "<material>": {"tone": Color("#rrggbb")}), sRGB 0..1. */
export function materialTones(gd) {
  const out = {};
  const re = /"([a-z0-9_]+)"\s*:\s*\{[^\n]*?"tone"\s*:\s*Color\("#([0-9a-fA-F]{6})"\)/g;
  for (const m of String(gd).matchAll(re)) out[m[1]] = [0, 2, 4].map((i) => Math.round((parseInt(m[2].slice(i, i + 2), 16) / 255) * 1e4) / 1e4);
  return out;
}

/**
 * The scans, all CC0 from ambientCG (licence row ambientcg_cc0 in harness/data/licence_records.json). role: what the
 * scan does in the masks; map: the file of the 2K-PNG archive used; tile_m: one tile every so many metres on the prop.
 */
export const WEAR_SCANS = {
  edge: { asset: 'SurfaceImperfections015', map: 'Opacity', tile_m: 0.5, why: 'blotchy grunge: the outline of chips along an arris' },
  streak: { asset: 'SurfaceImperfections003', map: 'Opacity', tile_m: 0.7, why: 'vertical streaky grime: dirt in grooves and dust rising from the foot' },
  dust: { asset: 'Ground054', map: 'Color', tile_m: 0.45, why: 'dry tan ground: the colour of Delhi footpath dust and grime' },
};
export const scanUrl = (asset) => `https://ambientcg.com/get?file=${asset}_2K-PNG.zip`;
export const scanPage = (asset) => `https://ambientcg.com/a/${asset}`;
export const scanPinKey = (asset) => `wear_${asset}`;

/**
 * The words of a procedural texture: a wear mask must come from the baked maps and the scans only. Returns the
 * matching lines of a script's text (comments included: the tripwire is deliberately blunt).
 */
const NOISE_RE = /noise|musgrave|voronoi|wave_?texture|texwave|white_?noise|perlin|simplex|fbm|hash3|random|gradient_?texture|texgradient/i;
export function noiseHits(text) {
  return String(text).split('\n').map((l, i) => ({ line: i + 1, text: l })).filter((l) => NOISE_RE.test(l.text));
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/**
 * Fetches (or offline, checks) the scans: data/wear/ambientcg/<asset>/<asset>_2K-PNG.zip, pinned in data/SOURCES.json
 * under wear_<asset>, unpacked into a fresh folder after checking every entry name. Returns {role: {file, tile_m,
 * asset, url, page, licence}}. ctx: {root, offline, fetch}.
 */
export async function ensureScans(ctx) {
  const pinsFile = path.join(ctx.root, 'data', 'SOURCES.json');
  const pins = JSON.parse(fs.readFileSync(pinsFile, 'utf8'));
  let changed = false;
  const out = {};
  for (const [role, s] of Object.entries(WEAR_SCANS)) {
    const dir = path.join(ctx.root, 'data', 'wear', 'ambientcg', s.asset);
    const zip = path.join(dir, `${s.asset}_2K-PNG.zip`);
    const key = scanPinKey(s.asset);
    const url = scanUrl(s.asset);
    const pin = pins.files[key];
    const okOnDisk = pin && fs.existsSync(zip) && sha(fs.readFileSync(zip)) === pin.sha256;
    if (!okOnDisk) {
      if (ctx.offline) throw new Error(`${path.relative(ctx.root, zip)} is missing or changed (pinned as ${key}): run once online`);
      fs.mkdirSync(dir, { recursive: true });
      const r = await (ctx.fetch || fetch)(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (pin && pin.sha256 !== sha(buf)) throw new Error(`${s.asset}: the download differs from its pin (sha256 ${sha(buf).slice(0, 12)})`);
      fs.writeFileSync(zip, buf);
      pins.files[key] = {
        file: path.relative(ctx.root, zip), bytes: buf.length, sha256: sha(buf), date: new Date().toISOString().slice(0, 10), url,
        licence: 'CC0 1.0', licenceUrl: 'https://docs.ambientcg.com/license/',
        credit: `Created using ${s.asset} from ambientCG.com, licensed under the Creative Commons CC0 1.0 Universal License`,
        note: `P2-826 baked wear: the ${s.map} map of ${s.asset} (${scanPage(s.asset)}), ${s.why}; tools/assets/blender_wear.mjs`,
      };
      changed = true;
    }
    const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').map((n) => n.trim()).filter(Boolean);
    const bad = unsafeEntries(names);
    if (bad.length) throw new Error(`${path.basename(zip)} has unsafe entries: ${bad.join(', ')}`);
    const want = names.find((n) => n.endsWith(`_${s.map}.png`));
    if (!want) throw new Error(`${path.basename(zip)} has no ${s.map} map`);
    const un = path.join(dir, 'unpacked');
    const file = path.join(un, want);
    if (!fs.existsSync(file)) {
      fs.rmSync(un, { recursive: true, force: true });
      fs.mkdirSync(un);
      execFileSync('unzip', ['-q', zip, want, '-d', un]);
    }
    out[role] = { file, tile_m: s.tile_m, asset: s.asset, map: s.map, url, page: scanPage(s.asset), licence: 'CC0-1.0' };
  }
  if (changed) fs.writeFileSync(pinsFile, `${JSON.stringify(pins, null, 2)}\n`);
  return out;
}

/** The mean linear colour of a scan image (the dust scan's, so its tint can be divided out). */
export async function scanMeanLin(file) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(file).removeAlpha().resize({ width: 256 }).raw().toBuffer({ resolveWithObject: true });
  const s = [0, 0, 0];
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (let i = 0; i < data.length; i += info.channels) for (let c = 0; c < 3; c++) s[c] += lin(data[i + c] / 255);
  const n = data.length / info.channels;
  return s.map((v) => v / n);
}

/** The gain that takes the dust scan's mean colour to the photo's dust (linear, per channel). Pure. */
export function dustTint(dustHex, scanMean) {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const d = [0, 2, 4].map((i) => lin(parseInt(dustHex.slice(1 + i, 3 + i), 16) / 255));
  return d.map((v, i) => Math.round((v / Math.max(1e-4, scanMean[i])) * 1e4) / 1e4);
}

/**
 * (P2-1001) The raw grey levels of a mask scan (an Opacity map, read as data): its mean and the level above which a
 * given share of its pixels lies (the cut that leaves a measured share of tyre scuffs).
 */
export async function scanStats(file) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(file).removeAlpha().resize({ width: 1024 }).raw().toBuffer({ resolveWithObject: true });
  const v = [];
  for (let i = 0; i < data.length; i += info.channels) v.push(data[i] / 255);
  return statsOf(v);
}
/** Mean and upper quantile of a list of levels. Pure. */
export function statsOf(levels) {
  const v = [...levels].sort((a, b) => a - b);
  const mean = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  return { mean: Math.round(mean * 1e4) / 1e4, above: (share) => v[Math.min(v.length - 1, Math.max(0, Math.floor((1 - share) * v.length)))] };
}

/**
 * The wear part of a Blender job: the kind's states (kindStates), each with its dust tint when the scan mean is known,
 * the streak scan's mean (the veil's breakup keeps its measured mean) and the scuff cut from the chip scan.
 */
export function wearJob({ kind, states, scans, materials, py, dustMean = null, streak = null, edge = null }) {
  const ks = kindStates(kind);
  const one = (s) => {
    const o = { ...ks[s] };
    if (dustMean) o.dust_tint = dustTint(o.dust, dustMean);
    if (streak) o.streak_mean = streak.mean;
    if (o.scuff) o.scuff = { ...o.scuff, thr: edge ? Math.round(edge.above(o.scuff.share) * 1e4) / 1e4 : 1 };
    return o;
  };
  return {
    py, order: states, samples: 4,
    states: Object.fromEntries(states.map((s) => [s, one(s)])),
    scans: Object.fromEntries(Object.entries(scans).map(([r, s]) => [r, { file: s.file, tile_m: s.tile_m }])),
    materials: wearMaterials(kind, materials),
  };
}
