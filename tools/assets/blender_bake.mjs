#!/usr/bin/env node
// High to low bake tool (P2-823, harness/design/BLENDER_TASKS.md A1; docs/ARCHITECTURE.md "Library props").
// Bakes a detailed source of a prop onto its game mesh in headless Blender (tools/assets/bake_blender.py):
//   the game mesh   the intake's model, game/assets/library/<kind>/<kind>.glb (or --low): <kind>_LOD0.. meshes, the
//                   collision body and the front marker
//   the high source --high <scan or sculpt> (CC0 or CC-BY only: --licence and --url go into the report) or the kind's
//                   recipe, tools/assets/bake_recipes/<kind>.py (the high built in Blender from the kind's profile)
// and writes into --out (default harness/reports/blender_bake/<kind>/):
//   <kind>.glb             the game mesh with a new first UV map `bake` (the old one kept as `source_uv`), its
//                          materials keep their library names and carry the baked albedo, normal and occlusion
//   <kind>_normal.png      tangent space, OpenGL (+Y), Godot's and glTF's convention
//   <kind>_occlusion.png   ambient occlusion of the high and the ground it stands on
//   <kind>_curvature.png   0.5 flat, over 0.5 convex, under 0.5 concave
//   <kind>_position.png    16 bit, the surface's place in the model's bounds (glTF x, -z, y in r, g, b)
//   <kind>_albedo.png      the colour (the scan's material, or the game mesh's own paint for a recipe)
//   bake.json              the numbers: atlas size, texel density, triangles, bounds, the intake verdict
// and with --wear (P2-826, tools/assets/blender_wear.mjs and wear_blender.py) per wear state new, used or old:
//   <kind>_albedo_<state>.png and <kind>_roughness_<state>.png, edge wear, dirt in grooves and a foot band from the
//   baked curvature, occlusion and position maps broken up by CC0 scans, and with --preview wear_3m.png, the states
//   side by side at 3 m.
// at 512 px a metre on LOD0 (--ppm), then judges the glb with the asset intake (tools/assets/intake.mjs measureModel
// and judgeIntake, never copied into the library: a baked model goes in only through the intake command).
// The committed asset always comes from this script; the Blender MCP is only for looking.
// The maker class (P2-949): Blender detail on a code mesh is blender_bake, a bake onto a mesh built in Blender (its glb
// stamped blender_model, or exported by Blender with no stamp) is blender_model; bake.json `source` and `maker` carry it
// and the baked glb is stamped asset.extras.kalesh_maker, so the intake takes it in under that class.
const USAGE = `usage: node tools/assets/blender_bake.mjs <kind> [--low <game.glb>] [--high <mesh> --licence <CC0-1.0|CC-BY-4.0> --url <page> [--author "..."]]
         [--recipe <file.py>] [--out <dir>] [--ppm 512] [--samples 32] [--wear [new,used,old|all]] [--bevel <mm>|off]
         [--preview] [--no-intake] [--json] [--lookdev <new|used|old> [--light-cal] [--photo <file>]] [--tiling <slot>=<set>,...]
  <kind>       an asset library kind with a model (game/assets/library/<kind>/<kind>.glb)
  --low        the game mesh to bake onto (default the kind's library model)
  --high       a detailed mesh (.glb .gltf .obj .fbx .ply .stl); without it the kind's recipe builds one
  --recipe     a recipe file (default tools/assets/bake_recipes/<kind>.py)
  --licence    the high source's licence: CC0-1.0 or CC-BY-4.0 (a CC-BY source also needs its game/data/credits.json line)
  --out        output folder (default harness/reports/blender_bake/<kind>/)
  --ppm        texel density of LOD0 in px a metre (default 512)
  --samples    Cycles samples per bake (default 32; fixed seed, the same job bakes the same maps)
  --wear       also bake the wear states (all three when bare): <kind>_albedo_<state>.png, <kind>_roughness_<state>.png;
               the scans (CC0, ambientCG) download once into data/wear/ and are pinned in data/SOURCES.json
  --bevel      the bevel and weld pass on the game mesh before the bake (P2-830, blender_bevel.mjs): merge by distance,
               a one segment chamfer of 2 to 6 mm on LOD0's hard edges inside the kind's triangle budget, weighted
               normals on every level; default on at the kind's width (handcart 4, barricade_water_red 6, else 3 mm)
  --preview    also render the baked model beside the game mesh at 3 m and 1.5 m (preview_3m.png, preview_1m5.png),
               and with --wear each state at 3 m side by side (wear_3m.png)
  --lookdev    after a green bake, the look-dev sheet old beside new in that wear state (tools/look/lookdev.mjs
               <kind>__bake_<state> --compare <kind>; --light-cal and --photo pass through), and the asset's time:
               the whole path in one command (P2-830)
  --tiling     (P2-1055) slots that keep a library surface set (game/assets/surfaces/<set>/) instead of the unique
               atlas, over the kind's TILING row: their faces get a tile UV (TEXCOORD_1, box projected in metres over
               the set's tile) and only a small share of the atlas (TILE_DENSITY of the ppm) for their baked occlusion
               and normal; the atlas size and texel are worked out over the unique faces alone; the glb names each such
               slot in material extras kalesh_tiling {set, tile_m}, its base colour the set's mean, no albedo texture
  --no-intake  skip the intake judgement
  env BLENDER  the Blender binary (default /opt/homebrew/bin/blender)
  exit 0 baked (and intake green), 1 refused or failed (the reason printed), 2 usage`;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import { parseWear, materialTones, libraryTones, ensureScans, wearJob, scanMeanLin, scanStats, WEAR_CURV_M } from './blender_wear.mjs';
import { MADE_LICENCE } from '../../harness/bin/asset_library_lib.mjs';
import { parseBevel, bevelJob, bevelLine } from './blender_bevel.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PY = path.join(HERE, 'bake_blender.py');
const PREVIEW_PY = path.join(HERE, 'bake_preview_blender.py');
const WEAR_PY = path.join(HERE, 'wear_blender.py');
const WEAR_PREVIEW_PY = path.join(HERE, 'wear_preview_blender.py');
const FLAGS = ['low', 'high', 'recipe', 'licence', 'url', 'author', 'out', 'ppm', 'samples', 'wear', 'bevel', 'lookdev', 'light-cal', 'photo', 'preview', 'intake', 'json', 'tiling'];
const BEVEL_PY = path.join(HERE, 'bevel_blender.py');
/** (P2-842) The longest UV island a kind may keep, in metres on the model (bake_blender.py split_long): a tall mast's
 * strips are cut into rows, or their length alone sets the atlas scale. */
export const ISLAND_MAX_M = { wall_railing: 0.7, plot_barricade: 0.6, bus_stop: 1.1, road_sign: 0.7, sign_post: 0.7, traffic_signal: 0.8, lamp_street_pole: 1.5, electric_pole: 0.8, kit_cables: 0.8, wire_bundle: 0.8, wire_clamps: 0.8, wire_coil: 0.8 };
/**
 * (P2-840) A kind's island gap and bake margin in px at the shipped side (bake_blender.py, default 6 and 4): the
 * electric pole's head tangle is some hundred line strips 10 to 20 px wide, where a 6 px gap on every side left LOD0 at
 * 441 px a metre; 4 px apart with a 2 px margin from each side still fills the gap, keeps bilinear reads and the first
 * mip on the island (the lines are one dark cable colour, so a mip past that blends like with like).
 */
export const GAP_PX = { bus_stop: [4, 2], police_booth: [4, 2], road_sign: [4, 2], sign_post: [4, 2], electric_pole: [4, 2], kit_cables: [4, 2], wire_bundle: [4, 2], wire_clamps: [4, 2], wire_coil: [4, 2],
  // (P2-850) a bike's hundreds of small islands (levers, bolts on the low, cable runs): at 6 px the scooter packed to 457
  parked_moto: [4, 2], parked_scooter: [4, 2] };
/**
 * (P2-1034) A kind's bake cage and ray reach in metres (bake_blender.py, default 0.02 and 0.04): the colonnade lamp's
 * cage bars stand 14 mm off its glass dome, and a 20 mm cage cast the bars' inner faces from inside the dome, so they
 * baked the glass's normal (sideways, a black bar on the look-dev stage).
 */
export const CAGE_M = { cp_colonnade_lamp: [0.008, 0.016],
  // (P2-867) the railing's 16 mm bars stand 12 cm apart on 38 mm rails, and the fence's 3 mm wires and ties lie on its
  // 21 mm post: a 20 mm cage on a bar or a wire starts inside its neighbour
  wall_railing: [0.008, 0.016], cc_median_fence: [0.006, 0.012],
  // (P2-835) the barricade's printed sheet is 6 mm thick between rails 40 mm round: a 20 mm cage on one face starts
  // behind the other
  plot_barricade: [0.01, 0.02],
  // (P2-850) the parked two-wheelers: 2 mm spokes a few centimetres apart at the hub, the 6 mm plates on their frames,
  // the levers by the grips; the low is the high cut by meshoptimizer, within 2 to 3 cm of it at LOD0
  // (P2-850) the moto's LOD0 is cut at 1.2 percent of its 2.15 m (2.6 cm): an 8 mm cage started inside the tank's
  // curve where the flat low sinks under it, and those rays missed it (black blots on the tank and mudguards)
  parked_moto: [0.022, 0.05], parked_scooter: [0.008, 0.03] };
/**
 * (P2-1011) Printed plates baked into a kind's albedo (bake_blender.py add_print): the slot's faces turned to `normal`
 * on the plate's plane draw the image, its top left at `origin`, `u` across and `v` down (metres, Blender space of the
 * low, +Z up). The road lamp's feeder box door: the code kind's print_sign slot (lamp_street_pole.gd, IMAGES), whose
 * picture the Blender model had no slot for (decisions.md 2026-12-04 P2-842).
 */
export const PRINTS = {
  lamp_street_pole: [{ slot: 'metal_galvanised', image: 'game/assets/library/lamp_street_pole/lamp_street_pole_print_sign_albedo.png',
    origin: [-0.072, -0.17, 1.21], u: [0.144, 0, 0], v: [0, 0, -0.4], normal: [0, -1, 0] }],
  // (P2-837) the LT pole's posters, wrapped round its foot section (radius 0.085 m) from the code kind's atlas
  // (electric_pole.gd POSTERS: bottom, height, centre angle from the road face, arc), and the plumber's tin board
  // tied on its west side (poles_blender.py BOARD: its face at x -0.101, 0.34 by 0.5 m, read from the west)
  electric_pole: [
    ...[[1.25, 0.36, 0.25, 2.8, 0], [1.7, 0.33, -2.3, 2.55, 1], [2.12, 0.34, 0.9, 2.6, 3], [0.55, 0.3, -0.7, 2.4, 4]].map(([z0, h, mid, arc, cell]) => ({
      slot: 'metal_painted', image: 'game/assets/library/electric_pole/electric_pole_print_sign_albedo.png', crop: [cell * 0.2, 0, cell * 0.2 + 0.2, 1],
      wrap: { r: 0.085, a0: mid - arc / 2, arc, z0, h } })),
    { slot: 'metal_painted', image: 'game/assets/library/electric_pole/electric_pole_print_sign_albedo.png', crop: [0.4, 0, 0.6, 1],
      origin: [-0.101, 0.17, 4.05], u: [0, -0.34, 0], v: [0, 0, -0.5], normal: [-1, 0, 0] },
  ],
  // (P2-840) the feeder pillar's plates from the code kind's atlas (electric_box.gd: three square cells): the danger plate
  // on the left door and the stencilled number on the right (the doors' face at y 0.206, read from the street, +y), the
  // electrician's sticker on the east end (x 0.4, read from the east)
  electric_box: [
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_box/electric_box_print_sign_albedo.png', crop: [0, 0, 1 / 3, 1],
      origin: [-0.08, 0.206, 1.17], u: [-0.15, 0, 0], v: [0, 0, -0.15], normal: [0, 1, 0] },
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_box/electric_box_print_sign_albedo.png', crop: [1 / 3, 0, 2 / 3, 1],
      origin: [0.28, 0.206, 1.18], u: [-0.2, 0, 0], v: [0, 0, -0.2], normal: [0, 1, 0] },
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_box/electric_box_print_sign_albedo.png', crop: [2 / 3, 0, 1, 1],
      origin: [0.4, -0.09, 0.68], u: [0, 0.18, 0], v: [0, 0, -0.18], normal: [1, 0, 0] },
    // (P2-1042) handbills pasted over the doors and the west end (reader P2-840: no posters on a Delhi pillar), from the
    // pole's poster atlas (electric_pole.gd POSTERS: tuition, room to let, plumber)
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_pole/electric_pole_print_sign_albedo.png', crop: [0, 0, 0.2, 1],
      origin: [0.34, 0.206, 0.8], u: [-0.22, 0, 0], v: [0, 0, -0.33], normal: [0, 1, 0] },
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_pole/electric_pole_print_sign_albedo.png', crop: [0.4, 0, 0.6, 1],
      origin: [-0.07, 0.206, 0.72], u: [-0.2, 0, 0], v: [0, 0, -0.3], normal: [0, 1, 0] },
    { slot: 'metal_painted_grey', image: 'game/assets/library/electric_pole/electric_pole_print_sign_albedo.png', crop: [0.2, 0, 0.4, 1],
      origin: [-0.4, 0.13, 0.98], u: [0, -0.22, 0], v: [0, 0, -0.33], normal: [-1, 0, 0] },
  ],
  // (P2-852) the signs' faces: the code kind's whole face over the tray's front (signs_blender.py: the face at y 0, read
  // from +y, the reader's right Blender -x), the image's top left at the board's top left as the reader sees it
  road_sign: [{ slot: 'print_sign', image: 'game/assets/library/road_sign/road_sign_print_sign_albedo.png',
    origin: [0.9, 0, 2.9], u: [-1.8, 0, 0], v: [0, 0, -0.9], normal: [0, 1, 0] }],
  sign_post: [{ slot: 'print_sign', image: 'game/assets/library/sign_post/sign_post_print_sign_albedo.png',
    origin: [0.3, 0, 2.9], u: [-0.6, 0, 0], v: [0, 0, -0.9], normal: [0, 1, 0] }],
  // (P2-835) the barricade's sheet from the code kind's panel (plot_barricade.gd IMAGES, plot_barricade_panel.png 1024 by
  // 240): only its middle cell (x 0.16 to 0.84: the Hindi and English lines, no hazard stripes; the dated photos, owner
  // photo 05 of 2026-11-14 and Commons 2017 and 2020, show a plain yellow sheet with the force's name, reader P2-835) at
  // its own aspect in the middle of both broad faces (barriers_blender.py SHEET: z 0.62 to 1.06, the faces at y +-0.003;
  // the ends keep the sheet's paint, PANEL); read from +y the reader's right is Blender -x, from -y it is +x; gain 0.85,
  // a painted sheet's yellow, and `lift` for an enamel black
  plot_barricade: [[1, 0.003], [-1, -0.003]].map(([s, y]) => ({ slot: 'print_sign', image: 'game/assets/library/plot_barricade/plot_barricade_print_sign_albedo.png',
    crop: [0.16, 0, 0.84, 1], gain: 0.85, lift: 0.022, origin: [s * 0.638, y, 1.06], u: [-s * 1.276, 0, 0], v: [0, 0, -0.44], normal: [0, s, 0] })),
  // (P2-848) the bins' printed panels from the code kind's atlas (dustbin_street.gd _panel: 0.3 by 0.3 m, 0.42 to 0.72 m
  // up; the green bin's cell the top half, the blue's the bottom) on each bin's front, which leans out 4 cm over its
  // height (booths_blender.py BFOOT to BTOP: the plane y 0.2893 at z 0.42 to 0.3126 at 0.72, read from +y, the reader's
  // right Blender -x); gain 0.85, a printed vinyl's white
  dustbin_street: [[-0.23, [0, 0, 1, 0.5]], [0.23, [0, 0.5, 1, 1]]].map(([cx, crop]) => ({ slot: 'plastic_moulded',
    image: 'game/assets/library/dustbin_street/dustbin_street_print_sign_albedo.png', crop, gain: 0.85,
    origin: [cx + 0.15, 0.3126, 0.72], u: [-0.3, 0, 0], v: [0, -0.0233, -0.3], normal: [0, 0.997, -0.0775] })),
  // (P2-848) the booth's faces from the code kind's atlas (police_booth.gd IMAGES, police_booth_face.png 1024 px: the
  // board the top 0.1875, three posters under it, the 112 sticker): the board's face (y 0.695, read from +y, the reader's
  // right Blender -x), the posters on their cards a layer step off the west end (x -0.804, read from the west: the
  // reader's left +y), the sticker on the blue left of the door (booths_blender.py BOARD, POSTERS, STICKER); gain 0.85
  police_booth: [
    { slot: 'print_sign', image: 'game/assets/library/police_booth/police_booth_print_sign_albedo.png', crop: [0, 0, 1, 0.1875], gain: 0.85,
      origin: [0.6665, 0.695, 2.195], u: [-1.333, 0, 0], v: [0, 0, -0.25], normal: [0, 1, 0] },
    ...[[0.45, 0.45, 0], [0.05, 0.52, 1], [-0.32, 0.6, 2]].map(([y, z, k]) => ({ slot: 'print_sign', image: 'game/assets/library/police_booth/police_booth_print_sign_albedo.png',
      crop: [k / 3, 0.1875, (k + 1) / 3, 0.5625], gain: 0.85, origin: [-0.804, y, z + 0.36], u: [0, -0.32, 0], v: [0, 0, -0.36], normal: [-1, 0, 0] })),
    { slot: 'print_sign', image: 'game/assets/library/police_booth/police_booth_print_sign_albedo.png', crop: [0.5, 0.5625, 0.75, 0.8125], gain: 0.85,
      origin: [-0.15, 0.654, 0.9], u: [-0.3, 0, 0], v: [0, 0, -0.3], normal: [0, 1, 0] },
  ],
  // (P2-846) the DTC shelter's faces from the code kind's atlas (bus_stop.gd IMAGES and its Rect2 cells; 2048 by 1024):
  // the name board on the gutter (read from the road, +y: the reader's right is -x), the coaching ad on the west
  // lightbox and the sale on the east one, each on both broad faces (12 mm back behind the glass: the plane at the
  // poster), and the route list on the middle post's front (shelters_blender.py BOARD, ADS, ROUTE)
  // (P2-1056) `gain` 0.8: the faces' whites are the image's pure white; a printed flex's white is about 0.8 (and the base
  // colour check wants 240 sRGB at most)
  bus_stop: [
    // (P2-1056) each face twice: in its reveal on LOD0 and flush with its frame on LOD1 and LOD2 (no reveal there), or
    // the far levels' posters stayed the slot's bare white
    ...[1.094, 1.1].map((y) => ({ slot: 'print_sign', image: 'game/assets/library/bus_stop/bus_stop_print_sign_albedo.png', crop: [0, 0, 1, 300 / 1024], gain: 0.8,
      origin: [1.1, y, 2.922], u: [-2.2, 0, 0], v: [0, 0, -0.322], normal: [0, 1, 0] })),
    ...[[-3.02, -1, 1.4, 1.07, 0.75, [1100 / 2048, 300 / 1024, 1, 1]], [3.02, 1, 1.0, 1.256, 0.6, [0, 300 / 1024, 576 / 2048, 1]]].flatMap(([x, sx, w, h, y0, crop]) => [1, -1].flatMap((side) => [0.012, 0].map((g) => {
      // side 1 the outside face (normal sx), -1 the inside one; the reader's right is -y looking +x and +y looking -x
      const n = sx * side;
      const xp = x + n * (0.07 - g);
      const right = n > 0 ? 1 : -1;
      return { slot: 'print_sign', image: 'game/assets/library/bus_stop/bus_stop_print_sign_albedo.png', crop, gain: 0.8,
        origin: [xp, -0.05 - right * w / 2, y0 + 0.05 + h], u: [0, right * w, 0], v: [0, 0, -h], normal: [n, 0, 0] };
    }))),
    { slot: 'print_sign', image: 'game/assets/library/bus_stop/bus_stop_print_sign_albedo.png', crop: [576 / 2048, 300 / 1024, 1100 / 2048, 1], gain: 0.8,
      origin: [-0.65, -0.775, 1.92], u: [-0.6, 0, 0], v: [0, 0, -0.83], normal: [0, 1, 0] },
  ],
};
/**
 * (P2-867) Slots the game draws with the library's own shader on a Blender-made kind, never the baked atlas: the median
 * fence's net is the cut-out fence shader (plot_fence kind 3: real holes, light through), which no opaque bake can
 * draw. bake_blender.py keeps their faces' source UV (the code kind's metres along and 0 to 1 up the panel) in the
 * first UV map, gives them only a speck of the atlas (KEEP_DENSITY), exports them with no texture and their paint as
 * COLOR_0 (glowColoursOnly keeps it), and the texel judgement counts only the other faces; prop_library.gd _dress_own and
 * lookdev_baked.gd draw a slot with no baked albedo by the library's material with the kind's OPTS.
 */
export const KEEP_SLOTS = { cc_median_fence: ['plot_fence'] };
export const KEEP_DENSITY = 0.02;
/**
 * (P2-1055, decisions.md 2026-12-08 "Big props on the Blender path") The slots of a kind that keep a library tiling
 * material beside the unique atlas: {slot: surface set id}. A big face (a shelter's platform and roof, a big board)
 * cannot hold 512 px a metre in one atlas (a 2048 atlas holds it over about 5 to 7 m2 at a real fill), so it draws a
 * scanned CC0 set by its tile UV with the bake's own occlusion and normal on the atlas at TILE_DENSITY; the unique
 * wear bake keeps the small walk-up parts. bus_stop takes its row in P2-1056.
 */
export const TILING = {
  // (P2-848) the police booth: its 0.15 m plinth (3.6 m2 of LOD0), the gabled tin roof (7.0 m2 top and underside) and
  // the painted sheet (19.9 m2: walls, gables, frames, door, trim, barge boards; on the atlas alone they held 341 px/m)
  // keep sets, the sheet at TILE_DENSITY_KIND; the glass, the board, posters and sticker and the tube keep the atlas
  police_booth: { concrete_precast: 'footpath_slab_concrete', metal_galvanised: 'sheet_corrugated', metal_painted: 'metal_painted_sheet' },
  // (P2-1056) the DTC shelter: the paved platform top (14.7 m2), its kerb faces and the roof sheet (27 m2 top and
  // underside); the posts, ribs, purlins, gutter, rails, bench, lightboxes, boards and prints keep the unique atlas
  bus_stop: { paving_footpath: 'footpath_slab_concrete', concrete_precast: 'cement_patch_render', kit_metal: 'sheet_corrugated' },
};
/** The atlas density of a tiling slot's baked occlusion and normal against the ppm (64 px a metre at 512): they carry
 * the shape's shading (a bevel, the AO under a roof), the set carries the grain. */
export const TILE_DENSITY = 0.125;
/**
 * (P2-848) A kind whose walk-up faces are a tiling slot keeps more of the atlas for their occlusion, normal and paint:
 * the police booth's painted sheet (walls, frames, door, barge boards on metal_painted_sheet) carries its cover strips,
 * rivets, dents and the red, blue and white paint at 0.35 of the ppm (about 180 px a metre), where 0.125 (64) blurred a
 * 40 mm strip to two pixels.
 */
export const TILE_DENSITY_KIND = { police_booth: 0.35 };

/** Parses --tiling "slot=set,slot=set" over the kind's TILING row: {slot: set}. Throws on a malformed pair. */
export function parseTiling(text, kind, table = TILING) {
  const out = { ...(table[kind] || {}) };
  if (text == null || text === '') return out;
  for (const pair of String(text).split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^([A-Za-z0-9_.-]+)=([a-z0-9_]+)$/.exec(pair);
    if (!m) throw new Error(`--tiling needs slot=surface_set pairs, got "${pair}"`);
    out[m[1]] = m[2];
  }
  return out;
}

const hexLin = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  return [0, 2, 4].map((i) => { const c = parseInt(m[1].slice(i, i + 2), 16) / 255; return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(5); });
};

/**
 * The tiling slots of a bake (P2-1055), checked against the game mesh's slots and the library's surface sets
 * (`sets`: {id: set.json}). Returns [{slot, set, tile_m, px_per_m, mean_lin}]; throws with a plain reason on a slot the
 * mesh has not, a set the library has not, or every slot tiling (nothing left for the atlas). Pure.
 */
export function tilingJob(map, materials, sets) {
  const rows = [];
  const have = new Set(materials || []);
  for (const [slot, set] of Object.entries(map || {})) {
    if (!have.has(slot)) throw new Error(`--tiling ${slot}=${set}: the game mesh has no slot ${slot} (it has ${[...have].join(', ') || 'none'})`);
    const j = sets?.[set];
    const ppm = j ? (Array.isArray(j.px_per_m) ? Math.min(...j.px_per_m) : Number(j.px_per_m)) : null;
    if (!j || !ppm || !Number(j.tile_m)) throw new Error(`--tiling ${slot}=${set}: no surface set ${set} in the library (game/assets/surfaces/<id>/set.json; tools/assets/surface_sets.mjs makes them)`);
    rows.push({ slot, set, tile_m: Number(j.tile_m), px_per_m: ppm, mean_lin: hexLin(j.mean_albedo || j.tone?.hex) || [0.18, 0.18, 0.18] });
  }
  if (rows.length && rows.length >= have.size) throw new Error('every slot is tiling: nothing is left for the unique atlas (draw the kind with its library materials alone)');
  return rows;
}

/**
 * Names the tiling slots in the baked glb's JSON (P2-1055): material extras kalesh_tiling {set, tile_m, px_per_m}, the
 * set's mean albedo as the base colour factor (what a plain glTF viewer and the intake's colour row read) and no base
 * colour texture (the game binds the set by the extras). Pure on the JSON; returns the slots stamped.
 */
export function stampTiling(json, rows) {
  const by = new Map((rows || []).map((r) => [r.slot, r]));
  const done = [];
  for (const m of json.materials || []) {
    const r = by.get(m.name);
    if (!r) continue;
    m.extras = { ...(m.extras || {}), kalesh_tiling: { set: r.set, tile_m: r.tile_m, px_per_m: r.px_per_m, uv: 1 } };
    m.pbrMetallicRoughness = { ...(m.pbrMetallicRoughness || {}), baseColorFactor: [...r.mean_lin, 1] };
    delete m.pbrMetallicRoughness.baseColorTexture;
    done.push(m.name);
  }
  return done;
}

/** Licences a high source may carry (owner 2026-12-03: "CC0 and CC-BY"). */
export const HIGH_LICENCES = ['CC0-1.0', 'CC-BY-4.0'];
export const HIGH_EXTS = ['.glb', '.gltf', '.obj', '.fbx', '.ply', '.stl'];
export const blenderPath = (env = process.env) => env.BLENDER || '/opt/homebrew/bin/blender';
const rel = (f) => (path.resolve(f).startsWith(ROOT + path.sep) ? path.relative(ROOT, path.resolve(f)) : path.resolve(f));

/** Reads a binary glTF: {json, bin}. Throws a plain message on a file that is not one. */
export function readGlb(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.length < 20 || b.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a binary glTF (no glTF magic)');
  if (b.readUInt32LE(4) !== 2) throw new Error(`glTF version ${b.readUInt32LE(4)}, the bake reads version 2`);
  const len = b.readUInt32LE(12);
  if (b.toString('ascii', 16, 20) !== 'JSON' || 20 + len > b.length) throw new Error('the glb has no readable JSON chunk');
  let json;
  try { json = JSON.parse(b.toString('utf8', 20, 20 + len)); } catch { throw new Error('the glb JSON chunk does not parse'); }
  let o = 20 + len;
  let bin = null;
  if (o + 8 <= b.length && b.toString('ascii', o + 4, o + 8) === 'BIN\0') bin = b.subarray(o + 8, o + 8 + b.readUInt32LE(o));
  return { json, bin };
}

/** Writes a binary glTF from its JSON and BIN chunk. */
export function writeGlb(json, bin) {
  let j = Buffer.from(JSON.stringify(json), 'utf8');
  if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  const parts = [Buffer.alloc(12), Buffer.alloc(8), j];
  if (bin) {
    let bb = Buffer.from(bin);
    if (bb.length % 4) bb = Buffer.concat([bb, Buffer.alloc(4 - (bb.length % 4))]);
    const h = Buffer.alloc(8); h.writeUInt32LE(bb.length, 0); h.write('BIN\0', 4, 'ascii');
    parts.push(h, bb);
  }
  parts[1].writeUInt32LE(j.length, 0); parts[1].write('JSON', 4, 'ascii');
  const total = parts.reduce((a, p) => a + p.length, 0);
  parts[0].write('glTF', 0, 'ascii'); parts[0].writeUInt32LE(2, 4); parts[0].writeUInt32LE(total, 8);
  return Buffer.concat(parts);
}

/** The LOD level of a node name (<part>_LOD<n>), or null. */
const lodOf = (name) => { const m = /_lod(\d+)$/i.exec(String(name || '')); return m ? Number(m[1]) : null; };

/**
 * Checks a game mesh before Blender opens it: a binary glTF with at least one visible mesh node, every mesh with
 * triangles and positions. Returns {ok, reasons, lods: [{name, lod, tris}], materials: [names]}. Pure.
 */
export function inspectLow(buf) {
  let g;
  try { g = readGlb(buf); } catch (e) { return { ok: false, reasons: [e.message], lods: [] }; }
  const { json } = g;
  const reasons = [];
  const lods = [];
  for (const n of json.nodes || []) {
    if (n.mesh == null) continue;
    if (/-(conv)?colonly$/i.test(n.name || '')) continue;
    const mesh = (json.meshes || [])[n.mesh];
    if (!mesh) { reasons.push(`node ${n.name || '?'} names mesh ${n.mesh}, which is not in the file`); continue; }
    let tris = 0;
    for (const p of mesh.primitives || []) {
      if (p.mode != null && p.mode !== 4) { reasons.push(`${n.name}: a primitive is not triangles (mode ${p.mode})`); continue; }
      if (p.attributes?.POSITION == null) { reasons.push(`${n.name}: a primitive has no positions`); continue; }
      const acc = (json.accessors || [])[p.indices ?? p.attributes.POSITION];
      tris += Math.floor((acc?.count || 0) / 3);
    }
    if (!tris) reasons.push(`${n.name || 'a mesh'} has no triangles`);
    lods.push({ name: n.name || '', lod: lodOf(n.name), tris });
  }
  if (!lods.length) reasons.push('no visible mesh to bake onto');
  else if (lods.some((l) => l.lod != null) && !lods.some((l) => l.lod === 0)) reasons.push('LOD meshes but no <name>_LOD0');
  return { ok: reasons.length === 0, reasons, lods, materials: (json.materials || []).map((m) => m.name || '') };
}

/** Copies the OMI physics extensions (collision bodies and shapes) of the source glb onto the nodes of the same name
 * in the baked one: Blender's glTF round trip drops them. Pure on the two JSON objects; returns the count copied. */
export function carryPhysics(src, dst) {
  const byName = new Map((dst.nodes || []).map((n) => [n.name, n]));
  let copied = 0;
  for (const n of src.nodes || []) {
    const ext = n.extensions || {};
    const keep = Object.fromEntries(Object.entries(ext).filter(([k]) => k.startsWith('OMI_physics')));
    if (!Object.keys(keep).length) continue;
    const d = byName.get(n.name);
    if (!d) continue;
    d.extensions = { ...(d.extensions || {}), ...keep };
    copied++;
  }
  if (copied) {
    const top = Object.fromEntries(Object.entries(src.extensions || {}).filter(([k]) => k.startsWith('OMI_physics')));
    if (Object.keys(top).length) dst.extensions = { ...(dst.extensions || {}), ...top };
    const used = (src.extensionsUsed || []).filter((k) => k.startsWith('OMI_physics'));
    dst.extensionsUsed = [...new Set([...(dst.extensionsUsed || []), ...used])];
  }
  return copied;
}

/**
 * (P2-852) A kind with an emit_glow slot leaves Blender with its paint as COLOR_0 on every primitive (bake_blender.py),
 * and glTF multiplies a base colour by COLOR_0: keep it only on the emit_ primitives (prop_glow.gdshader draws them by
 * it), so the baked slots read their albedo alone. Pure on the glTF JSON; returns the primitives stripped.
 */
export function glowColoursOnly(json, keep = []) {
  let n = 0;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      if (!p.attributes || p.attributes.COLOR_0 == null) continue;
      const name = String(json.materials?.[p.material]?.name || '');
      // (P2-867) a kept library slot draws its paint from COLOR_0 too (fence.gdshader)
      if (name.startsWith('emit_') || keep.includes(name)) continue;
      delete p.attributes.COLOR_0;
      n++;
    }
  }
  return n;
}

/**
 * The maker class and licence of a bake (P2-949). `lowJson` is the game mesh's glTF JSON (null when unread): a mesh
 * stamped blender_model, or exported by Blender with no stamp, makes a blender_model; anything else (the Godot export
 * of a code kind, or a glb stamped blender_bake) a blender_bake. A recipe is the project's own work; a scan or sculpt
 * keeps its licence and page. Pure.
 */
export function bakeSource({ high = null, licence = null, url = null, author = null, lowJson = null } = {}) {
  const stamp = lowJson?.asset?.extras?.kalesh_maker || null;
  const blenderMesh = stamp === 'blender_model' || (!stamp && /blender/i.test(String(lowJson?.asset?.generator || '')));
  const source = blenderMesh ? 'blender_model' : 'blender_bake';
  const base = blenderMesh ? 'mesh built in Blender' : 'code mesh';
  return high
    ? { source, licence, url, author: author || null, base, detail: 'scan or sculpt' }
    : { source, licence: MADE_LICENCE, url: null, author: null, base, detail: 'recipe' };
}

/** Stamps the maker class into a glTF JSON (asset.extras.kalesh_maker), so the intake reads how it was made. */
export function stampMaker(json, source) {
  json.asset = { ...(json.asset || {}), extras: { ...(json.asset?.extras || {}), kalesh_maker: source } };
  return json;
}

/**
 * The argument check of a run, before anything is read or baked. Returns {exit, text} to stop, or {job} with the
 * resolved paths. `exists` and `env` are injectable for the tests.
 */
const readLowJson = (f) => { try { return readGlb(fs.readFileSync(f)).json; } catch { return null; } };

export function planRun(argv, { exists = fs.existsSync, env = process.env, readLow = readLowJson } = {}) {
  const args = parseArgs(argv, { booleans: ['preview', 'json', 'no-intake', 'light-cal'] });
  const noIntake = !!args['no-intake'];
  delete args['no-intake'];
  const kind = args._[0];
  const chk = checkCliArgs({ ...args, _: args._.slice(1) }, FLAGS, USAGE);
  if (chk.exit !== null) return { exit: chk.exit, text: chk.text };
  if (!kind || !/^[a-z0-9_]+$/.test(kind)) return { exit: 2, text: `${kind ? `bad kind id "${kind}"` : 'no kind'}\n\n${USAGE}` };
  for (const k of ['low', 'high', 'recipe', 'licence', 'url', 'author', 'out', 'ppm', 'samples', 'bevel', 'lookdev', 'photo', 'tiling']) {
    if (args[k] === true) return { exit: 2, text: `--${k} needs a value\n\n${USAGE}` };
  }
  const num = (v, d, lo, hi, name) => {
    if (v == null) return d;
    const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`--${name} must be a number from ${lo} to ${hi}, got ${v}`);
    return n;
  };
  let ppm; let samples; let wear; let bevel; let tiling;
  try {
    tiling = parseTiling(args.tiling, kind);
    ppm = num(args.ppm, 512, 64, 4096, 'ppm'); samples = Math.round(num(args.samples, 32, 1, 4096, 'samples'));
    wear = parseWear(args.wear);
    bevel = parseBevel(args.bevel, kind);
    if (args.lookdev != null && !['new', 'used', 'old'].includes(args.lookdev)) throw new Error(`--lookdev takes new, used or old, got ${args.lookdev}`);
    if (args.lookdev != null && !wear.includes(args.lookdev)) wear = parseWear([...wear, args.lookdev].join(','));
  } catch (e) { return { exit: 2, text: `${e.message}\n\n${USAGE}` }; }
  const blender = blenderPath(env);
  if (!exists(blender)) return { exit: 1, text: `no Blender at ${blender}: install Blender 4.2 or newer, or set BLENDER to its binary` };
  const low = path.resolve(args.low || path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`));
  if (!exists(low)) return { exit: 1, text: `no game mesh at ${rel(low)}: run the intake for ${kind} first, or pass --low` };
  let high = null; let recipe = null;
  if (args.high) {
    high = path.resolve(args.high);
    if (!exists(high)) return { exit: 1, text: `no high mesh at ${args.high}` };
    if (!HIGH_EXTS.includes(path.extname(high).toLowerCase())) return { exit: 1, text: `${path.basename(high)}: the high mesh must be ${HIGH_EXTS.join(' ')}` };
    if (!HIGH_LICENCES.includes(args.licence)) return { exit: 1, text: `a high source needs --licence ${HIGH_LICENCES.join(' or ')} (owner 2026-12-03: CC0 and CC-BY only), got ${args.licence || 'none'}` };
    if (!/^https?:\/\//.test(String(args.url || ''))) return { exit: 1, text: 'a high source needs its page: --url https://...' };
  } else {
    recipe = path.resolve(args.recipe || path.join(HERE, 'bake_recipes', `${kind}.py`));
    if (!exists(recipe)) return { exit: 1, text: `no high source for ${kind}: pass --high <scan or sculpt> or add ${rel(recipe)}` };
  }
  const out = path.resolve(args.out || path.join(ROOT, 'harness', 'reports', 'blender_bake', kind));
  return {
    job: {
      kind, low, high, recipe, out, ppm, samples, blender, wear, bevel, tiling, lookdev: args.lookdev || null, lightCal: !!args['light-cal'], photo: args.photo || null, preview: !!args.preview, intake: !noIntake, json: !!args.json,
      source: bakeSource({ high, licence: args.licence, url: args.url, author: args.author, lowJson: readLow(low) }),
    },
  };
}

/** Writes the two names over the left and right halves of a preview. */
async function label(file, [left, right]) {
  const { default: sharp } = await import('sharp');
  const img = sharp(fs.readFileSync(file));
  const { width, height } = await img.metadata();
  const esc = (t) => t.replace(/[<>&]/g, '');
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><style>text{font:600 30px sans-serif;fill:#fff;stroke:#000;stroke-width:1px}</style>`
    + `<text x="${width * 0.25}" y="${height - 30}" text-anchor="middle">${esc(left)}</text><text x="${width * 0.75}" y="${height - 30}" text-anchor="middle">${esc(right)}</text></svg>`;
  fs.writeFileSync(file, await img.composite([{ input: Buffer.from(svg) }]).png().toBuffer());
}

/** Puts the state renders side by side, each named under it, into one sheet. */
async function wearSheet(files, names, out) {
  const { default: sharp } = await import('sharp');
  const tiles = [];
  for (const [i, f] of files.entries()) {
    const img = sharp(fs.readFileSync(f)).resize({ width: 800 });
    const buf = await img.png().toBuffer();
    const { width, height } = await sharp(buf).metadata();
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><style>text{font:600 26px sans-serif;fill:#fff;stroke:#000;stroke-width:1px}</style><text x="${width / 2}" y="${height - 22}" text-anchor="middle">${names[i].replace(/[<>&]/g, '')}</text></svg>`;
    tiles.push({ buf: await sharp(buf).composite([{ input: Buffer.from(svg) }]).png().toBuffer(), width, height });
  }
  const w = tiles.reduce((a, t) => a + t.width + 8, -8);
  const h = Math.max(...tiles.map((t) => t.height));
  let x = 0;
  const comp = tiles.map((t) => { const c = { input: t.buf, left: x, top: 0 }; x += t.width + 8; return c; });
  await sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite(comp).png().toFile(out);
}

/** The look-dev command of a bake (P2-830): the bake in its wear state beside the kind's library model. */
export function lookdevArgs(job) {
  const a = ['tools/look/lookdev.mjs', `${job.kind}__bake_${job.lookdev}`, '--compare', job.kind];
  if (job.lightCal) a.push('--light-cal');
  if (job.photo) a.push('--photo', path.resolve(job.photo));
  return a;
}

/** The kind's triangle budget per level (harness/data/asset_library.json spec.tris), or null. */
export function kindTris(kind, file = path.join(ROOT, 'harness', 'data', 'asset_library.json')) {
  try {
    const k = JSON.parse(fs.readFileSync(file, 'utf8')).kinds.find((x) => x.id === kind);
    return Array.isArray(k?.spec?.tris) ? k.spec.tris : null;
  } catch { return null; }
}

function runBlender(blender, script, jobFile, timeout = 2400000) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '-P', script, '--', jobFile], { encoding: 'utf8', maxBuffer: 64 << 20, timeout });
  return { status: r.status, log: `${r.stdout || ''}${r.stderr || ''}`, timedOut: r.error?.code === 'ETIMEDOUT' };
}

/** Bakes one job (planRun's). Returns {ok, text, result}. */
export async function bake(job) {
  const say = [];
  const check = inspectLow(fs.readFileSync(job.low));
  if (!check.ok) return { ok: false, text: `refused: ${rel(job.low)} is not a game mesh the bake can use:\n  ${check.reasons.join('\n  ')}` };
  fs.mkdirSync(job.out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-bake-'));
  const jobFile = path.join(tmp, 'job.json');
  const t0 = Date.now();
  try {
    for (const f of fs.readdirSync(job.out)) if (/\.(png|glb)$|^done\.json$/.test(f)) fs.rmSync(path.join(job.out, f));
    const gd = path.join(ROOT, 'game', 'world', 'props', 'kinds', `${job.kind}.gd`);
    // (P2-1004) the kind's OPTS tones over the library tones of its untinted slots (what the game draws)
    const libMats = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'materials.json'), 'utf8')).materials || {};
    const tints = { ...libraryTones(libMats, check.materials || []), ...(fs.existsSync(gd) ? materialTones(fs.readFileSync(gd, 'utf8')) : {}) };
    let wear = null; let scans = null;
    if (job.wear?.length) {
      scans = await ensureScans({ root: ROOT, offline: false });
      const mats = (check.materials || []);
      wear = wearJob({ kind: job.kind, states: job.wear, scans, materials: mats, py: WEAR_PY, dustMean: await scanMeanLin(scans.dust.file), streak: await scanStats(scans.streak.file), edge: await scanStats(scans.edge.file) });
    }
    const bevel = bevelJob({ mm: job.bevel ?? null, tris: kindTris(job.kind), py: BEVEL_PY });
    // (P2-1055) the slots that keep a library surface set beside the unique atlas
    let tiling = [];
    if (job.tiling && Object.keys(job.tiling).length) {
      const { surfaceSets } = await import('./intake.mjs');
      try { tiling = tilingJob(job.tiling, check.materials, job.sets || surfaceSets()); } catch (e) { return { ok: false, text: `refused: ${e.message}` }; }
    }
    fs.writeFileSync(jobFile, JSON.stringify({ kind: job.kind, low: job.low, high: job.high, recipe: job.recipe, out: job.out, ppm: job.ppm, samples: job.samples, tints, wear, bevel, ...(WEAR_CURV_M[job.kind] ? { curv_m: WEAR_CURV_M[job.kind] } : {}), ...(ISLAND_MAX_M[job.kind] ? { island_max_m: ISLAND_MAX_M[job.kind] } : {}), ...(GAP_PX[job.kind] ? { gap_px: GAP_PX[job.kind][0], margin_px: GAP_PX[job.kind][1] } : {}), ...(CAGE_M[job.kind] ? { cage_m: CAGE_M[job.kind][0], ray_m: CAGE_M[job.kind][1] } : {}), ...(tiling.length ? { tiling, tile_density: TILE_DENSITY_KIND[job.kind] ?? TILE_DENSITY } : {}), ...(KEEP_SLOTS[job.kind] ? { keep: KEEP_SLOTS[job.kind], keep_density: KEEP_DENSITY } : {}), ...(PRINTS[job.kind] ? { prints: PRINTS[job.kind].map((p) => ({ ...p, image: path.join(ROOT, p.image) })) } : {}) }));
    const r = runBlender(job.blender, PY, jobFile);
    const doneFile = path.join(job.out, 'done.json');
    if (!fs.existsSync(doneFile)) return { ok: false, text: `Blender failed (exit ${r.status}${r.timedOut ? ', timed out' : ''}):\n${r.log.slice(-2500)}` };
    const done = JSON.parse(fs.readFileSync(doneFile, 'utf8'));
    fs.rmSync(doneFile);
    if (done.error) return { ok: false, text: `refused: ${done.error}` };
    // the collision shapes back from the source (Blender drops OMI_physics)
    const src = readGlb(fs.readFileSync(job.low));
    const out = readGlb(fs.readFileSync(done.glb));
    const copied = carryPhysics(src.json, out.json);
    glowColoursOnly(out.json, KEEP_SLOTS[job.kind] || []);
    const tiled = stampTiling(out.json, tiling);
    if (tiling.length && tiled.length !== tiling.length) return { ok: false, text: `refused: the baked glb lost tiling slot(s) ${tiling.map((t) => t.slot).filter((x) => !tiled.includes(x)).join(', ')}` };
    stampMaker(out.json, job.source.source);
    fs.writeFileSync(done.glb, writeGlb(out.json, out.bin));
    const result = {
      _doc: 'High to low bake (P2-823, tools/assets/blender_bake.mjs). size: atlas px; texel: px a metre over LOD0; uvFraction: LOD0 share of the atlas.',
      kind: job.kind, date: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000),
      maker: job.source.source,
      low: rel(job.low), high: job.high ? rel(job.high) : null, recipe: job.recipe ? rel(job.recipe) : null, source: job.source,
      glb: rel(done.glb), maps: Object.fromEntries(Object.entries(done.maps).map(([k, v]) => [k, rel(v)])),
      size: done.size, texel: done.texel, ppm: done.ppm, worldArea: done.worldArea, uvFraction: done.uvFraction,
      highTris: done.highTris, lowTris: done.lowTris, lods: done.lods, albedoFrom: done.albedoFrom, bounds: done.bounds,
      physicsNodes: copied, blender: done.blender, samples: done.samples, bevel: done.bevel || null, intake: null, preview: null,
      classes: done.classes || null,
      wear: done.wear ? {
        states: Object.fromEntries(Object.entries(done.wear).map(([st, f]) => [st, { albedo: rel(f.albedo), roughness: rel(f.roughness) }])),
        sources: Object.values(scans).map((s) => ({ asset: s.asset, map: s.map, licence: s.licence, page: s.page, url: s.url })),
        preview: null,
      } : null,
    };
    say.push(`maker ${job.source.source} (${job.source.detail} on a ${job.source.base}; licence ${job.source.licence})`);
    say.push(`baked ${job.kind}: ${done.size} px atlas, ${done.texel} px/m on LOD0, high ${done.highTris} triangles onto ${done.lowTris}, ${result.seconds} s`);
    say.push(`  ${bevelLine(done.bevel)}`);
    if (done.classes?.tiling?.length) {
      say.push(`  class unique  ${done.classes.unique.texel} px/m over ${done.classes.unique.area} m2 of LOD0 (the atlas: the walk-up parts)`);
      for (const t of done.classes.tiling) say.push(`  class tiling  ${t.slot}: ${t.set} by its tile UV (${t.tile_m} m a repeat, the set's ${t.px_per_m} px/m) over ${t.area} m2; its occlusion and normal ${t.texel} px/m on the atlas`);
    }
    for (const [k, v] of Object.entries(result.maps)) say.push(`  ${k.padEnd(10)} ${v}`);
    say.push(`  glb        ${result.glb} (collision nodes carried: ${copied})`);
    if (result.wear) for (const [st, f] of Object.entries(result.wear.states)) say.push(`  wear ${st.padEnd(5)} ${f.albedo}, ${f.roughness}`);
    if (job.wear?.length && !result.wear) return { ok: false, text: `${say.join('\n')}\nrefused: the wear states were asked for and Blender wrote none` };
    let ok = true;
    if (job.intake) {
      const { intakeVerdict } = await import('./blender_bake_intake.mjs');
      const v = await intakeVerdict(job.kind, done.glb, job.source);
      result.intake = v;
      for (const c of v.checks || []) say.push(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.check.padEnd(10)} ${JSON.stringify(c.value)}${c.why.length ? ` (${c.why.join('; ')})` : ''}`);
      for (const l of v.classes || []) say.push(`  ${l}`);
      for (const w of v.warnings || []) say.push(`  note ${w}`);
      say.push(v.ok ? `intake PASS ${job.kind} (judged only: nothing copied into the library)` : `intake REFUSED ${job.kind}: ${v.reasons.join('; ')}`);
      ok = v.ok;
    }
    if (job.preview) {
      fs.writeFileSync(jobFile, JSON.stringify({ kind: job.kind, code: job.low, baked: done.glb, out: job.out }));
      const p = runBlender(job.blender, PREVIEW_PY, jobFile);
      const shots = ['preview_3m.png', 'preview_1m5.png'].map((f) => path.join(job.out, f)).filter((f) => fs.existsSync(f));
      for (const f of shots) await label(f, ['game mesh (code, no maps)', `baked (${job.kind}, ${done.size} px atlas)`]);
      result.preview = shots.map(rel);
      say.push(shots.length ? `preview ${shots.map(rel).join(', ')}` : `preview failed (exit ${p.status}):\n${p.log.slice(-1500)}`);
      if (!shots.length) ok = false;
      if (result.wear) {
        fs.writeFileSync(jobFile, JSON.stringify({ kind: job.kind, baked: done.glb, out: job.out, states: done.wear, normal: done.maps.normal }));
        const w = runBlender(job.blender, WEAR_PREVIEW_PY, jobFile);
        const parts = Object.keys(done.wear).map((st) => path.join(job.out, `wear_${st}_3m.png`));
        if (parts.every((f) => fs.existsSync(f))) {
          const sheet = path.join(job.out, 'wear_3m.png');
          await wearSheet(parts, Object.keys(done.wear).map((st) => `${job.kind}: ${st} (3 m)`), sheet);
          for (const f of parts) fs.rmSync(f);
          result.wear.preview = rel(sheet);
          say.push(`wear preview ${rel(sheet)}`);
        } else { say.push(`wear preview failed (exit ${w.status}):\n${w.log.slice(-1500)}`); ok = false; }
      }
    }
    fs.writeFileSync(path.join(job.out, 'bake.json'), `${JSON.stringify(result, null, 2)}\n`);
    say.push(`report ${rel(path.join(job.out, 'bake.json'))}`);
    return { ok, text: say.join('\n'), result };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function main(argv) {
  const plan = planRun(argv);
  if (plan.exit != null) { console.log(plan.text); return plan.exit; }
  const t0 = Date.now();
  const r = await bake(plan.job);
  console.log(plan.job.json && r.result ? JSON.stringify(r.result, null, 2) : r.text);
  if (!r.ok || !plan.job.lookdev) return r.ok ? 0 : 1;
  const tl = Date.now();
  const la = lookdevArgs(plan.job);
  console.log(`look-dev: node ${la.join(' ')}`);
  const l = spawnSync(process.execPath, la, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 900000 });
  console.log(`${l.stdout || ''}${l.stderr || ''}`.trim().split('\n').filter((x) => /^(lookdev|console errors|  )/.test(x)).join('\n'));
  const bs = Math.round((tl - t0) / 1000); const ls = Math.round((Date.now() - tl) / 1000);
  console.log(`asset path ${plan.job.kind}: bake ${bs} s + look-dev ${ls} s = ${((bs + ls) / 60).toFixed(1)} min machine time`);
  return l.status === 0 ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
