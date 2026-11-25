# rendering-and-look

One line per gotcha. Detail and older lines: `harness/state/knowledge_archive/rendering-and-look.md`.

## Shaders and materials
- GDScript warnings are errors here: a property read through a `Resource`-typed var (`light.night`) is Variant, so `var x := light.night > 0.2` fails to parse; type it (`var x: bool = ...`).
- Custom spatial shaders get raw vertex COLOR and INSTANCE_CUSTOM: convert sRGB to linear yourself. Tiling textures marked `source_color` sample linear (0.5 sRGB grey reads 0.21). (P2-096)
- Shader uniforms and locals share one namespace ("Redefinition"). `get_shader_parameter` returns null for a uniform never set, not its default.
- `instance uniform` has room for about 4096 instances (buffer 65536); MultiMesh kit materials use `kit_b.gdshader` (`#define KIT`, no instance uniform). Change the look in `surface_b.gdshaderinc`, keep KIT code inside `#ifdef KIT`. (P0-016, P2-010)
- In KIT code never call layer() or read `tiles`: the sampler is unset on kit materials and draws white. (P2-103)
- Kit quad COLOR and vertex alpha are data on BOARD, ROOM and SURF quads; alpha carries baked contact grime on codes 0 to 9. Part roughness rides in the UV2 fraction: change module_mesh.gd and the shader tables together, read codes with roundi, never ==. (P2-048, P2-104)
- The kit contact grime is kit-wide (anywhere module_mesh.gd baked alpha under 1): after a change, reshoot a gali and a door close up, not only the target. (P2-083)
- With SSAO on, the depth prepass runs whatever the shader needs for NORMAL and ROUGHNESS: keep ROUGHNESS a flat varying from vertex() and NORMAL writes small, or the kit shader pays twice. (P2-103)
- Shader hashes at world scale: `fract(p * vec2(123.34, ...))` loses low bits at world cell ids and draws rows of dots; use an integer hash (`road_b.gdshader h2`). The tunnel `t_h2` grit still has the pattern. (P2-035)
- Never place a stripe by `dot(world_xz, dir)` with `dir` from screen derivatives (metres of error per pixel); give the direction per triangle from the mesh as a `flat` varying. (P2-035)
- A quad's size in metres comes free as the ratio of screen derivatives of world position to UV. (P2-035, P2-056)
- Small high-frequency detail (grit, chips, per-piece tone) must fade to its mean below about two pixels (fwidth footprint, lib_piece_fade), or it reads as TV static in motion (owner, 2026-11-15). (P2-035, P2-083)
- A bump from screen derivatives needs its height read two mips coarser than the albedo, or it is per-pixel speckle. (road_b n2h)
- Grazing ground and walls go flat in the 4x4 material audit because noise_tex is mip-blurred by the long footprint: draw near grain as hash value noise octaves faded per pixel footprint (lawn.gdshader `oct`). (P2-083, P2-314)
- Kit noise is 8-bit: grime thresholds narrower than about 0.02 show texel steps; smoothstep over 0.02 to 0.1. (P2-010)
- The kit grime uses world height and is skipped above 2.3 m; wall foot dirt comes from vertex alpha. (P2-104)
- Never blend a rotated copy of a structured image (brick drew a stack bond grid): shift rows by a per-row draw and sample with `textureGrad` from continuous UVs. (P2-095)
- Two faces in one plane z-fight into diagonal wedges that read as skewed geometry: inset one face a few mm. (P2-095, P2-076)
- Godot import fix_alpha_border smears mask textures: off for masks, on only for real transparency. (P0-034)
- A monument's coursing is drawn once by the library shader (lib_surface `courses`); a recipe never also lays joint strips (double grid). (P2-083)
- The kit stone frame on a curved face far from the mesh origin draws fine vertical stripes: build such drums faceted with flat normals. (P2-316)
- `kit_shut` (shop_hours) is 0 by day, up to 1 at night and over 1 in the morning: new readers must handle values over 1. (P2-313)

## Lighting and grade
- Filmic plus a code-built 33^3 LUT gives the warm look; AgX went grey and ACES crushed shaded asphalt to black. (P0)
- Golden hour warmth comes only from the sun colour, the sky halo and the fog sun scatter; an orange fog or a grade push tints the whole frame (owner 2026-11-15, P2-105).
- Shade colour comes from the ambient fill: stylised_b uses the preset ambient_color with ambient_sky_share 0.12 to 0.35, checked by harness/bin/shadecheck.mjs. (P2-052)
- Night colour (owner "too yellow"): warmth at night comes from the sources; night and dusk shade is a cool grey (test_style.gd allows it after sunset only). (P2-075)
- Night readability at the play camera comes from the lamp rig (StreetGlow spot over the camera), not the ambient. (P2-052)
- Night road: dry asphalt keeps its day roughness (the P2-075 sheen read as a wet mirror); SPOT_SPEC 0.9 keeps the CP night view at 0.152 mean luma (floor 0.15). (P2-105)
- A SpotLight3D `light_projector` from a generated ImageTexture turned black on Metal: shape pools with tilt and spot_angle_attenuation. (P2-075)
- Lit window emission peaks near 0.45 (night exposure 1.45 under filmic); a door bulb needs about a sixth of a sign's wall gain. (P2-052, P2-103)
- Afternoon sun clips walls above about sRGB 190, and STONE parts in own colour from about 0.5, to flat white, which hides dirt: keep albedo under the wall_samples.json cap and scale a kit's colours together. Wall colours come from board rectangles (sample_walls.mjs), never hand-edited hex. (P2-010, P2-083)
- Shadow dots: soft filter Low with blur 1.6 draws halftone dots; lower the blur (1.0), higher filters cost 1.3 to 3.7 ms. (P2-105)
- Never call a RenderingServer quality or project-wide render setting on a per-relight or per-frame path: Godot rebuilds every pipeline even when the value is unchanged. (P2-267)
- Live relight (P1-028): anything a style derives from `light` must be set again in `light_environment()` / `_relight_materials()`; a sky shader with fbm clouds must keep its cubemap pass cheap and set only moved uniforms; DayCycle preloads every key preset on its first call. Work set_night triggers runs on the next frame. (P2-052, P2-075)
- Default look: with no `--style` GameArgs makes a stylised_b runner at boot (also under `godot -s`): a test that makes a runner must `stop()` it. Look proof sets of the default look need `--query "time=<h>"`. (P1-002)
- Additive quads (coronas, pools, glows): use a real scene-depth test plus the surface normal from reconstructed position, fog_disabled with a manual far loss; a plane-only test shows through walls or lights risers. (P2-048, P2-075)
- A zone's own lamps (game/data/street_lamps_fixed.json, P2-164): inside its box the rig skips lattice poles on car roads; tune and measure pools with `harness/verify/scripts/golden_pd01_pools.js` + `tools/look/pool_contrast.mjs` (stream('lamps', {tune, seen}) in one session; median shrubs have no collider, so `seen` also checks the drawn ground). (P2-164)
- A landmark part's level 0 material is a tagged stand-in until the look swaps it (stylised_b material_for, Lib.surface(id, opts)): change its shader look through a library option in the tag (`flood`), never by setting uniforms on the stand-in. (P2-164)
- Landmark haze: depth fog hides anything past about 1 km; P2-312 has two passes (street keeps its own capped fog, engine fog blends in from the air). (P2-007, P2-312)

## Props, dressing and asset library
- A new library kind stays off the street until a counting score passes it; a kind whose latest counting score fails leaves every recipe at the next plot pass: rerun `npm run plots` and `tools/plots/golden_report.mjs` after the critic passes it. Readers of "the score" must check `history` too (`reality.mjs score` moves the critic record there). (P2-160, P2-310)
- A kind that gains a material must name the slot first (`asset_library.mjs set <id> --slots`); a medium prop's level 0 is capped at 2,000 triangles. (P2-160)
- GLTFDocument export names materials by object: share one material per slot across levels (props_export.gd). StaticBody3D collision travels inside the glTF (OMI). (P2-155)
- Library wear masks are wall sized: small props set `age`, `marks` and `carve` in OPTS for cause-specific wear without triangles. (P2-155)
- Prop flicker: lift a print or band by prop_finish.gd LIFT (4.5 mm) and check `Finish.faults`; thin closed tubes in a two-sided slot become two crossed ribbons; the landmark kit finishes within a part only, so keep touching pieces in one part. (P2-301)
- Baked props (P2-264): high-build grain under 0.1 mm at 1 cm period; a carved line needs 6 texels or more; a two-sided slot cannot use LIB_BAKE; in a PM build every `use()` before a primitive matters. (P2-156)
- Every new prop shader is listed in materials.json "shaders" (audit test); kit_satin and untinted tone2 fail the flat audit on big sheets. (P2-156)
- Scanned foliage: meshoptimizer turns leaves into blobs; keep leaves whole (thinLeaves) or build from photographed leaf cards. `Permissive` collapses across uv seams. (P2-054, P2-155)
- MultiMesh culling and visibility range use the whole box (unused zero rows too): keep cells small (about 25 m for props), pick levels per 8 m cell (dressing.gd), set custom_aabb for partial draws, and only hold hysteresis between neighbouring levels. Check `state().world.dressing.nearNoShadow` is 0 within 30 m. (P2-013, P2-155, P2-160, P2-296)
- The clone and pattern check flags dense lines of one kind: round kinds any turn and scale 0.86 to 1.14, fronted kinds 14 to 24 degrees, spacing spread 0.55 or more, groups so no run reaches 8; `detwin` assigns slots where 100+ of a kind are in view. Formal items (dress d[6] = 1) are out by design. (P2-135, P2-160, P2-310)
- dressing.json ring `per100_add` sets the whole target, not an increment; few-item entries are laid by probing candidates (PICK_MAX 24); held placements must enter every fresh layPlans fit (`freshHeld`). (P2-013, P2-160)
- Places near a footpath or Chowk edge test the exact walk triangles (dress_input.mjs SetIndex), not the 1 m raster; street props sit on collision layer 1, so ground probes skip dressing bodies. (P2-013)
- The `open` set and the foot set (it holds the kerb stones) both let a footprint reach the kerb face: a kind that must stand back sets `kerb_m` in dressing.json (exact kerb and carriageway triangles, `onKerbway`); `--near x,z,r --dry` buildPlots returns overhangs and screenRings for a 15 s check. (P2-321)
- The NSM wall median top is the tiles' `planter` between two 0.5 m `median` kerb strips, 0.45 to 0.6 m up; its reference photo is owner/netaji_subhash_marg/06_streetview_2025-10_165.jpg (the 02_ file is a game frame). (P2-310)
- Never read GPU resources back while the city boots; build from CPU data (ImporterMesh). Load owner room images only in the streamed city. (P2-054, P2-056)
- Per-bay random picks hash place and floor index, never world height (a rebake reshuffles them). (P2-190)

## Landmarks and close views
- Kit landmark meshes are named `LM_<id>_<part>_l<n>` (edge_debt row `LM_`). (P2-275)
- A fort's barbican runs are separate from the 33 m city wall; place gates by footprint, not nearest wall point. (P2-311)
- Tune a landmark's stone by patch checks at 2, 10 and 30 m against dated photos (hue, saturation, value), never a far read; weather a dark stone with its own shades. (P2-316)
- Close views (70 degree FOV, pitched down) make deep piers and frames read as skewed wedges: keep them shallow; kit planar UV follows the wall direction. (P2-100)
- Glass fronts: frame and door bars are boxes with light sides; black front quads read as bars across a lit room (owner saw it). (P2-056)

## Shots, critic and perf
- Never judge grime or contact by eye on a downscaled shot: read pixels at named points. (P2-083)
- lookproof --compare against `approved/` only means something in golden light (the approved set's light). (P2-083)
- Judge perf on a second run after a shader change (pipeline compile), A/B inside one session (sessions drift 0.1 to 0.2 ms), and check `ps` for another project's verify sharing the GPU. (P2-010, P2-104)
- Under the 120 fps window cap, scenes cheaper than about 7 ms read 6 to 7 ms: use the ballast cost (P1-026).
- Cost levers measured: shadow passes for small dressing (put wires on no-shadow meshes), module LOD distances, kit shading not geometry, road noise from a texture not hashes. (P0, P2-035, P2-100, P2-104)
- `verify.mjs --only` runs checks first; use `--no-checks` for look iterations. (P2-010)
- A kit change (kit_goods.gd etc.) changes the module library hash: rerun `shimmer.mjs layers` and `layers --set test` (about 51 min under load) or test_placement_layers fails; never wrap it in a short `timeout`, a killed pass leaves index.json deleted and half the tiles gone. cc_kiosk_sandstone LOD0 sits at 1980 of 2000 tris; module cloth normals are smoothed inside one piece only, keyed by position and side (P2-348).
- Screen derivatives of world positions 4 km out step by half a millimetre (a third of a pixel at 1.5 m): take sizes and rays from the camera-relative `mat3(INV_VIEW_MATRIX) * VERTEX`, never `wpos` (shop rooms stepped in 2x2 blocks until P2-320). Shop room photos: one pinhole (room_uv), props per room in interior_rooms.gd PROPS, `--room-force=<room>` to check one room in every opening.
- module_mesh `bar()` with a sloped segment is a square tube along it (P2-320); before, it was the box round both ends (awning arms stood as 0.45 m plates through the cloth).
- "Passes" for the street means the 7.5 prop bar or the one round rule (critic 7.0, no line under 6, dated 2026-11-24 or later): use `streetStanding` (tools/reality/scores.mjs), never a record's stored `pass`, which keeps the prop bar. (P2-351)
- A real recess needs the shell cut: the tile shell is one closed mesh behind every module (module z 0), so geometry behind a facade is hidden until shell_cut.gd takes the opening out; a kit change that moves an opening must move its hole (folded_rooms.gd reads kit_modules.gd _shop sizes). New room-code flags ride on the code (FOLD 32): every reader strips them (interior_rooms decode, shop_hours shop_room, the kit fragment). (P2-350)
- A cable bay is stretched pole to pole by the record's span (a shear: chord over the bay, sag scaled): nothing in kit_cables.gd may change its look when stretched along x (no kite; the coil hangs across the bay), and `bayDepth` in dressing_wires.ts must follow its sags; the plot pass has no ground under carriageways (fill it along the chord, `groundAlong`) and no height for kit buildings (`roofY` is NaN on `plot` cells). (P2-353)
- The afternoon full-screen heat shimmer (render/shaders/shimmer.gdshader) redraws the opaque screen copy over vehicle glass wherever ground 18 to 220 m away shows through it, so glass vanishes on the sunny side; a scene's WorldEnvironment meta no_heat_shimmer turns it off (the car bay, P2-329); fixed in P2-356 (the line on the draw order below).
- Image work started at boot competes with the tile builds for the worker pool even when it runs "in parallel": the folded room nets (2.4 s of one thread) added about 1 s to every boot. Start look-only loads after ready (buildings.gd start_nets), cap their threads, and give the shader a stand-in from what is already loaded. (P2-355)
- A building's shell and its facade modules are in one tile, the shell's (tile/cutter.ts shellTile; P2-355 found modules tiled by where they stand, 467 shops unfolded at seams): per-tile work on shell and modules together (the fold cut, the placement layers) relies on it, and a module may stand up to a building's width past its tile's square. Count the folds offline with game/world/kits/tools/fold_census.gd. (P2-359)
- The full-screen heat shimmer repaints the whole screen from the opaque copy, so it must draw first in the transparent pass (render_priority MIN, sorting_offset -1e6, stylised_b.gd make_shimmer); its ground mask reads the normal buffer and the eye height, never world y (the city stands about 216 m up; the old 0.3 to 2.2 m band moved nothing there). Glass and mask check: city('heat'), scenarios shimmer_glass* (P2-356).
- Landmark LOD ranges take one reach per landmark across all levels (systems/landmarks.gd set_ranges): a reach per level left a 17 m band round 950 m where each Red Fort part drew no level (level 0 reach 589 m, level 1 606 m). (P2-358)
- A kit face built in bands (foot band, then the face over it) must still be drawn whole on the levels that drop the band: Red Fort levels 2 and 3 drew only the 0.6 m sunk strip of the outer wall (test_red_fort_front outer against inner area). (P2-360)
- A shop's sign cell is picked in the kit shader by the room code in the custom data (P2-362: `sign_trade` table from board_trades.gd); a new sign atlas or names change needs `node tools/kits/make_textures.mjs --signs-only` (writes board_trades.json too), and a loop in surface_b.gdshaderinc can push the first Metal compile past the 10 s boot watchdog: keep shader tables packed and loop free.
- A crossing's lamp is a blueprint mast with arms_deg (street_lamps_fixed.json: stands at its point off the carriageways, arms along that bearing; tip, gain, reach_m per mast): a median mast's pools fall on its own carriageways, never on the junction pad (P2-164 round 2).
- An arch with a room behind it (red_fort_fittings.gd `room`) cuts its reveal only as deep as its wall and passes a clear `back` to facade.gd `panel`; the end bays of an arcade that turns a corner stay shallow, or two sides' rooms cross inside the corner. A recipe's `flood` may give a strength per surface ({matte, marble, plaster, far}): white surfaces need about a third of the sandstone's wash. (P2-364)
- In a landmark face frame y is up, but Godot's Vector2.UP is (0, -1): a scan "up" an outline must use Vector2(0, 1) (P2-364: every jali screen came out empty). Past level 0 a landmark part is one surface (kit_build.gd `one_surface`, all keys draw in the haze material there), and a landmark split into parts by place (the fort's inside) sets meta `own` so each part switches with its own width, not the widest part's (landmarks.gd set_ranges). (P2-364)
- A landmark far level in the haze material (landmark_haze) hazes far less than the look's engine fog on level 0 from 80 m up: next to the fogged wall the fort's inside stood crisp red (fi_wide, P2-364 round 2). Parts that sit inside a level 0 landmark keep the look's materials to level 2 (landmarks.gd `lib_far`, kit `groups`).
- Judge a landmark's stone colour in the shade as well as in the sun. The Red Fort's albedo was tuned dark mauve (blue over green) against a 15:00 patch check, and in the morning shade on the plaza's west faces it read maroon purple (owner 2026-11-25). Now: warm red-brown #644846, lifted 1.45, with the night floods and gate lamps divided by red_fort_gate.gd LIFT so the night value holds. (P2-364)
- P2-340 car loft: a raked nose or tail leaves a short vertical end face; every side line (swage, shoulder, belt) must still land on it with 5 cm or more between rows, or the end ring gets 3 mm edges and the panel cap slivers. Raise the face (trace.json loft nose_face_y, tail_face_y) and spread nose_lines_y, never the spans. A small end corner radius (under 0.05 m) or a sloped bottom line into it makes a 25 to 30 degree face kink at the bottom corners.
- A landmark's stone at 90 m and more is the haze's colour as much as the albedo's: the Red Fort's west faces at 11:00 moved only 1 degree of hue and 0.01 of value for an albedo change that moved 3 m views by 4 degrees; their shade is lifted by the sunlit ground's bounce (lib_surface `bounce`, upright faces only: on soffits it drew a flat olive band), and its saturation at walking range comes from the light and grade (sat 0.58 to 0.66 against the photos' 0.30 to 0.49 whatever the albedo). Every fort part takes red_fort_gate.gd RED. (P2-422)
