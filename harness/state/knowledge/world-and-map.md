# world-and-map

One line per gotcha. Detail behind a short line: `harness/state/knowledge_archive/world-and-map.md` (grep the task id).

## Frame and coordinates
- src/geo/projection.ts: z is metres SOUTH of the origin (north is -Z), so `geoToWorld` returns negative z for anything north of India Gate; landmarks: Connaught Place park about (-1246, -2062), Red Fort about (+1130, -4800).
- Godot vectors are 32 bit floats: do geo maths in floats, make a Vector3 only to place a node. `Projection` is a builtin: the port is `Geo`. [P0]
- Godot front faces are clockwise and a closed outward solid has negative signed volume: prims.gd tri() winds from the normal, so pass the outward normal, never hand-order vertices.
- A Kit.at(p, yaw) frame faces -Z at yaw 0; to face +X use yaw -PI/2, to face -X use +PI/2 (rotating -Z by yaw gives (-sin, 0, -cos)).
- Lane model and block coordinates are world minus the pilot offset (621.6 in x, 467.2 in z); issues.json x, z are world metres. [P1-011, P2-292]

## Bake commands and traps
- One bake of the whole map is `npm run bake -- frame` (P2-243). The pilot stage (`npm run bake -- pilot`) stays the test fixture and the default tile folder until P2-213; the frame bake stops at FRAME-01 when the pilot stage files are not the bake that final_network.json `pilotBake` names.
- Neither bake takes the heavy lock itself: run it under `node harness/bin/heavylock.mjs --` when another lane runs checks. [P2-191]
- Bake `.ts` files import with the `.ts` ending, use no enums and no Node types; file and network work stays in `.mjs` drivers. `purity.test.ts` enforces it (no node:fs, fetch or Math.random outside main.ts and sources/; a test that reads files is a `.test.mjs`). [P0-018, P1-007]
- vitest resolves `./roadlock` to `roadlock.mjs` when a script sits beside a `.ts` of the same name, and runs it: import the pure module with `.ts`. [P2-121]
- `tools/module_size.test.ts` fails a TypeScript file over 800 lines: split a growing pass into steps that share a context object early [P2-193]
- No new npm packages: the permission system refused `npm install` of a new dependency. Do not work around it: ask the owner, or write the piece. [P0-019]
- `data/` is gitignored except `data/SOURCES.json`: a file only one checkout fetched (osm_turns.json) needs `--stage sources` or a copy before an offline bake. [P1-032]
- A new tile material goes in terrain/build.ts GROUND_MATERIALS, tile/cutter.ts MATERIAL_ORDER, tile/colliders.ts COLLIDER_MATERIALS, tile_mesh.gd COLORS, plots and vegetation CLASS_OF, the frame edgewall and frameedges lists and a registry entry with `tile` or `tile_cover` (MAT-01), or it silently vanishes. Magenta in a render is an unmapped material. [P2-159]
- Strip and zone ids renumber on any map change anywhere: never pin one in a fixture or a gate explanation; match by place. [P1-045]

## Test bake and stage files
- Pilot tests share one bake per code and data state in `node_modules/.cache/kalesh-bake/<key>/full`. Tests read `sb.file(rel)`, never `data/pilot_centre/`; a test that awaits a bake gets a 30 min timeout. [P1-038]
- Never change a file under harness/data or tools/bake while `npm test` runs, and never stop it while its bake runs: a special bake's graph_repaired.json stays behind (sign: `node tools/bake/frame/roadlock.mjs` says it differs, the frame bake stops at FRAME-01.pilot_files_agree). Mend: delete `node_modules/.cache/kalesh-bake` and rerun the tests alone. [P2-121, P2-191, P2-192]
- A worktree that shares `node_modules` through one symlink shares the bake cache, and each side deletes the other's: make it a real folder with one link per package. Make `data/frame` a real folder before a frame bake there. [P1-038, P2-239]
- `vitest run <folder>` pulls in the pilot bake (4 min outside the lock): name the test files. `verify --only` runs npm test first: after a separate npm test use `--no-checks`. [P2-231, P2-239]
- The warm start lane_conflicts.json is keyed on the bake inputs: a new repair or lane model input goes into the key (sources/warmstart.ts). [P1-050]
- harness/reports is gitignored: a fresh clone or snapshot has no map reports, so a test that needs one bakes into a temp folder or skips with a reason. lanes.json and health.json must come from the same pilot bake; a partial bake (`--tiles x_z`) overwrites health.json with a partial report. [P1-017, P2-239]
- The repo commits `tiles.hash` and `tiles_frame.hash`; snapshot.mjs and playcopy.mjs copy `game/world/tiles` only when its bakeHash matches. After a bake that changes tile bytes, commit the hash and rebake the test block (TECH.md). [P1-018]

## After a rebake
- Before a bake that changes heights, copy `game/world/tiles` aside (`cp -Rc`): `lanediff.mjs` and `shift_heights.mjs --before` need the old tiles. [P2-188, P2-192]
- After a pilot rebake: `pilotBake` in final_network.json and roads_stitch.mjs, `npm run plots` then `npm run vegetation`, the four route fixtures, the test block, `reality.mjs catalog` and `jobs`, shift_heights.mjs (dry first), then the frame bake, gen_grey_routes.mjs and gen_grey_structures.mjs. [P2-192, P2-121]
- After a frame rebake run gen_grey_routes.mjs before any grey drive (the fixture names the bake hash). A frame bake stopped at a gate leaves data/frame one step ahead of the tiles: bake again before making fixtures. [P2-193, P2-230]
- After a repair table change: roads_stitch, roads_reach, roads_times, roads_check_places, roads_check_interchanges --after, roads_final_draw, roads_final_doc, build_docs, stage_times_check, then the frame bake and gen_grey_routes. An entry that moves a lane end moves its district closure with `replaces`. [P2-191, P2-239]
- Road lock: a rebake that changes only buildings or the mesh keeps graph_repaired, lanes, elevation and access.json byte for byte; `node tools/bake/frame/roadlock.mjs` prints the comparison. [P2-121]
- After a terrain, massing or mesh-only change compare each tile's placement bytes with the old set and rerun `shimmer.mjs layers --tiles` only on tiles that differ; rewrite bakeHash in the rest. Kit-only changes (landmarks.json) keep the bakeHash. [P2-159, P2-275]
- A profile's `buildings.ground_floor` text is read by regex (areas/views.ts): rewording it can drop whole buildings. Compare the `[areas] parcels` line after any edit. [P2-313]
- Zone map: after a district file, block sheet, bible or archetype mix change run `node tools/bake/areas/zonemap.mjs --write`, then `node harness/bin/zones.mjs sync`. Never edit zone_map.json by hand: a wrong zone is a `bible.zone_overrides` row. The access model reads rule_cells.json only. [P2-121]

## Roads, lanes and grey drives
- Road checks run on `harness/design/map/roads/final_network.json`, never on district outlines; its piece ids are not unique (key by index). [P2-204]
- Class tapers follow the owner's 1:20 to 1:30 (`ClassDefaults.taper`: motorway and trunk 30, primary 25, secondary and tertiary 20); slip roads keep `ClassDefaults.slip`. [P1-046]
- Never add a median reference to medians.json to change how a divider looks (the lane model refits, the road lock breaks): use median_walls.json, street_surfaces.json or street_bays.json, mesh-step surfaces that leave every road value byte for byte. [P2-159, P2-292]
- Long grey drives run once per task, at the end on the final bake; iterate with bake gates and short spot drives (owner 2026-11-17, in the brief digest).
- Timed drive car speeds live in `drive_times.json` `speedsKmh` and `world.mjs` SPEED: change both or neither. [P2-246]
- `greytest.mjs --checks` reads reports only: run greydrives.mjs and grey_structures after a frame bake first. A fault left for a fix task gets a row in greytest_page.json `known`. [P2-204, P2-232]

## Seeing a fault
- `node tools/bake/report/eyeview.mjs <x y z tx ty tz> <out.png> [--tiles <folder>]` renders tiles with no game and no lock (keep the old tiles for a before and after); `section.mjs` draws a cross-section. [P2-231, P2-243]
- Map inspector: `node tools/inspector/serve.mjs` (port 4490); it reads harness/reports/map/, so run the repair stage first. [P1-001]
- `shoot.mjs` stops a page script after 180 s (`--scriptTimeout`). After `teleport` wait until the player is grounded before reading y; `teleport` with y 0 takes the top surface (a roof). [P2-038, P2-078]

## Landmarks
- `harness/data/landmarks/` is generated by `npm run landmarks`: hand facts go in landmarks.overrides.json with `why`; the owner's tiers are landmark_list.json rows claimed by Wikidata and OSM id, never by name. [P2-005]
- A kit recipe (`kit.ts KIT_RECIPES`, by registry id): level 0 up to 12,000 triangles, past 180 m 1,500, level 3 under 2,000 (drop bastions and chhatris). The registry snaps yaw to the footprint; the true front is `kit.house.frontDeg`. [P2-007, P2-121]
- A fort's moat (landmarks/moat.ts): the terrain lowers a vertex only when every triangle round it is moat, so anything forced into the band holds the ground up. Check a cut with a height profile of the baked tile. [P2-311]
- A moat's slope comes from the distance to its bank edges (`bank` on the ground piece, surface.ts `bankShare`), not from nested rings of their own depth (a vertex on a shared ring edge took either); contour rings only steady the triangles. A drain in the band is kept shallow (MOAT_DRAIN_*): a sloped water fit over banks in and out of a moat cut a 6 m trench. Compare before and after with `section.mjs --tiles <old>,game/world/tiles`. [P2-440]
- A fort's inside (P2-364, `fortinterior.ts fortInside`): the outer wall per bearing bin, barbicans left out only when over 10 m out past their gate (the wall beside a gate stands a few metres out: a 2 m cut dropped it and the inner walls set the outline); `building=wall` is the rampart's strip, `historic=citywalls` on `building=yes` is a barbican (a block). Markers on the wall (Shahi Burj) need a margin out over the line.
- Respect rule in the data: no worship building type (worship places come from OSM or the registry) and `STEREOTYPE_WORDS` fails label words; the profiles test enforces both. [P2-004]

## Golden street (corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km)
- PD-01's market side lies in no drawn area: zone-fit facts cannot be armed there and road_style gives the default, but restyle rings act. The satellite road runs about 10 m west of the signed network: place by `golden.lines`, never by the satellite. [P2-158, P2-159]
- A restyle or block type must map to a kit the zone's building set allows (PD-01 heritage_fort_precinct: office, hardware and market only), or ZONE-01.kit_fit stops every pilot bake test. [P2-158]
- North of game y 4.842 the two median kerbs touch: medianfaces.ts raises touching kerbs inside a wall, and median_walls.json names the wall ends on the map. [P2-159]
- Median shrubs: only bare stretches that skip whole 7 m cells break the planting rhythm. A moved stand pin can land its rank on a fixed view's camera: check golden_pd01_views.js. [P2-159]
- Parking rows need about 0.5 m slack from a footpath or kerb (1 m raster) and 3.2 m from tree trunks. `git diff game/data/vegetation` after plots and vegetation should be empty. A row in a bay needs `on: bay`. [P2-161, P2-292]
- Plot rule rings are axis-aligned km boxes: north of the Red Fort crossing the road bends east, so keep a ring's edge east of the median at its widest y. A railing the compound pass cannot fit is a pinned line in plot_edges.json `walls`. [P2-275]
- A restyle ring's colour word that the profile's colours lack used to give a random profile colour (Old Lajpat Rai Market was built grey concrete); views.ts `swatches` builds it now: check `rgb` in golden_buildings rows. A ring styles the generator's lots only with `lots: true`; a restyled footprint skips the odd-shape pass, so a ring over a squared footprint brings back its raw outline (`golden_buildings.mjs diff` shows it as moved). [P2-433]
- Before and after of a building change without a bake: `KALESH_AREAS_DUMP=<f> npm run bake -- pilot --stage terrain --offline` once (4 min, heavy lock), then `node tools/bake/areas/golden_buildings.mjs dump <f> --out rows.json` and `views`/`diff` in seconds; `tools/bake/areas/try.mjs <f>` prints ZONE-01 and AREA-05. [P2-433]
- A fixed view along a footpath counts the far carriageway through the kerb line: a tall prop anywhere on that line hides it, and `view_m` (dressing.json, P2-307: tea_stall 12, electric_box 6) only moves it along the line; pd01_market_fp_n's 30 s traffic window was ruled by the signal phase, so golden_pd01_life now counts it over a whole 72 s cycle (median 10 by day); measure a cycle before tuning props. [P2-307]

## GDScript traps in kits
- `pass` is a keyword (`var pass` breaks every file that preloads it); `"x%d" % a % b` formats twice; a same-named `var` in an inner block shows only as "Could not preload resource script": run `node harness/bin/godot.mjs parse`. [P2-007, P2-032]
- Packed arrays inside an Array or Dictionary are copies: take one out, null the slot, append, put it back. `Transform3D * PackedVector3Array` transforms a whole array natively. [P2-013]

## Tunnels (owner rules)
- Fittings turn to their own segment, never the run's direction (owner 2026-11-14), and hang flush, undersides 1.1 to 1.4 m under the soffit (the camera rides about 2 m under it; owner). Wear is directional, road detail is of the decal kind, specular low and rough (owner); worn paint has ragged edges (owner). Pragati Maidan garlands only in TUN-T1 near its mouths, full to 22 m, none past 50 m (owner 2026-11-15). [P2-032, P2-074]
- An area kit repaints every painted palette word with its own area's photo colours (kits.json walls.map: market kit reds come out as Janpath's mauve, hardware kit's as GB Road's olive grey); a restyle that must show a place's own colour uses a place word (palette.json `market_red`, kept by every kit, sample_walls.mjs PLACE_WORDS). [P2-433]
- Zone views stand the player 14 m behind the camera: where that spot is a roof (pd02_hcsen_mouth) the camera took the roof's height; zone_views.js now takes the ground under the view point when the two differ by over 1 m. golden_buildings.mjs dump `--city` rows cover any zone (filter by box): the before and after of a restyle without a bake. [P2-370]
- A restyle ring with `profile` tags gen:profile on its footprints and lots; without it a front in the blend belt can follow the neighbouring rule (old_city_bazaar has no "a shop in every street bay"). A landmark whose OSM way is its whole plot stands a blank massing box on the street front: an overrides `footprint` ring (lat, lon) plus a blueprint clear ring for its forecourt. [P2-370]
- A restyle type picks the kit (game/world/kits/kits.json types): haveli is the gali kit (half-down and painted shutters, no folded rooms), trade_row the hardware kit; a Chowk front ring keeps shop_house and bazaar_block (bazaar kit, open shops by day) or its fronts read shut. [P2-370]
- Pilot and frame lane ids collide (1,835 shared ids such as s1675.2:0, each bake numbers strips from 1): in the composite every frame lane id and link is `f:<id>`; a frame tile's lanes take the prefix on read, rim tiles are written with it (P2-552). The frame tile of a pilot square holds the frame's copy of the pilot (roads, buildings, placements, pins); only its roads and ground outside the pilot ground are ever used, and its road strips hang up to 120 m over neighbour squares, so a rim tile also takes the frame faces of full pilot neighbours that hang over it. [P2-552]
- An owner surface image (tex_marble_white_gurudwara and the like) goes on any library surface by the `image` option of Lib.surface ([asset id, metres a repeat, strength]); a recipe's extra surface key (the gurudwara's `sandstone`) goes in material_library.gd LANDMARK_EXTRA, added to every set by FloodLight.materials before the wash pass. A new landmark recipe enters the Props page only after `reality.mjs catalog` is rerun. [P2-371]
- Zone sheets (P2-594): final_network.json repeats some piece ids where an added lane split a way (w44923693.4 at the Katra Girdhari gate, w726131920.1 at the godown court), so a length or tile lookup by id must take every match, not find(); and a blueprint whose area is not drawn in areas.geojson throws in the bake (checkBlueprint), so a zone with no drawn area (PD-04 Meethi Baoli) keeps its place in a neighbour's blueprint until its fronts task adds the area.
- Zone sheets (P2-595): a real lat/lon reaches final_network.json game km through tools/geo/projection.ts geoToWorld as km x = x / 1000, km y = -z / 1000 (no 621.6 or 467.2 offset: that tile offset is only for the runtime world metres of zone_views.json); the frame pieces (f..., R...) sit on the same projection, so an edge landmark outside the pilot (Bangla Sahib, about km -2.0, 1.475) is placed the same way, and a distance table in ZONE_BATCHES.md can be off (it says 240 m west of CP-06, the projected site is 500 m).
- Zone sheets (P2-596): a famous place can have a namesake in the same district (two Sunehri Masjids: Q16900897 on the Chowk beside Sis Ganj, Q16900896 by the Red Fort on Nishadraj Marg, 1 km apart), so pin an edge item by its OSM and Wikidata ids, never by name; and a signed PD.json place pin can sit off every road (the Jama Masjid Metro gate [0.802, 4.112] is 71 m from a road while OSM puts the gates on the Meena Bazaar walk): check each anchor against OSM before a view or plot leans on it.
