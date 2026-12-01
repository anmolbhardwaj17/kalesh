# Content production audit: why one street has not finished (2026-12-01, P2-740)

Read-only on the game. No game was run: every shot named here was already on disk (taken 27 Nov to 1 Dec) and was read for this report. Numbers come from `harness/data/asset_library.json`, `reality_scores.json`, `reality_catalog.json`, `harness/data/critic/`, `harness/data/judge/PD-01/2026-11-25.json`, `harness/state/backlog.json`, `harness/design/ZONE_BATCHES.md`, the shaders and tools in `game/` and `tools/`, and two public library indexes read today. It builds on the scaling review (2026-11-27, engine and perf) and the process review (2026-11-27, speed) and repeats neither. Side by side sheets: `harness/reports/audit_content/pair_01` to `pair_08` (local, not committed: they hold the owner's game frames).

## 0. Summary for the owner

1. Yes, we are doing something wrong. It is the way the look is made, not the engine and not the map.
2. The walls, shop fronts and ground are drawn by code at run time on noise patterns. There is no scanned texture, no normal map and almost no decal on them. The reference frames show all three on every wall and pavement.
3. Those pieces are 95 percent of everything placed in the city. Their score, weighted by use, is 5.7. Fix rounds do not lift them: the median gain of a re-score is 0.06.
4. Our small props are different. They are built offline, baked to files, and 21 of 32 reach your 7.5 bar. That method works. It was never used for the big surfaces.
5. Do we still check Watch Dogs 2? On paper yes. In daily work no. 0 of 57 critic reports mention it. Objects are scored alone on a test pad beside a Delhi photo. The last frame check against your frames was 25 Nov: 0 of 39 views passed.
6. We chase quality view by view on one street. A fault fixed in a view is not fixed for the next street.
7. Can the game scale? The engine and streaming: yes. Laying out a zone: yes, PD-02 took 10 builder hours. The look: not this way.
8. The fix: build a library once. Real scanned surfaces (free, CC0), trim sheets, modular wall and shop pieces baked to files, decal sheets for leaks, cracks, posters and litter. Then streets are assembled from it by data, as they already are.
9. It needs no money and no Blender work from you. Agents run Blender. Paid kits exist (one is a New Delhi kit) and are listed for later.
10. It touches two signed style lines: "normal maps are not used" and "no photoreal textures". Nothing is changed. The pilot runs behind a switch so you can compare.
11. Pilot: one block of the golden street, 16 small tasks, about 24 builder hours. A blind A/B by the look-judge beside your frames decides.
12. Honest cost: the library adds about 170 to 520 builder hours before the map. It does not make the map cheaper. It makes the bar reachable.
13. Honest ceiling: closer to Watch Dogs 2 on walls, ground and wear. Not equal. People, light bounce and edge quality stay behind.

## 1. The hypothesis, tested part by part

The working hypothesis: "the look is mostly generated in code on generic tiling CC0 textures, so it plateaus near 6.8, and quality is chased per place instead of per reusable asset."

| Part | Verdict | Evidence |
|---|---|---|
| Mostly generated in code | True | 222 of 266 kinds are made by code (code_model 106, code_parametric 116). 19 are owner uploads (vehicles, leads). 2 come from a CC0 library. 23 have no source. `harness/data/asset_library.json` |
| On generic tiling CC0 textures | False, and the truth is worse | There are almost no scanned textures at all. The wall layers of every kit are 512 px masks of joint lines and cloud patches made by a noise script (`tools/kits/make_textures.mjs`, sheet `harness/reports/audit_content/kit_tiles_bazaar.jpg`). All 75 entries of `game/data/materials.json` are procedural. No world shader samples a normal map (0 hits for a normal map sampler in `surface_b`, `lib_surface`, `road_b`; depth is a bump from screen derivatives). The kit "trim and decal atlas" is flat vector art at 256 px a cell (`game/world/kits/textures/bazaar_atlas.png`). Only 3 Poly Haven assets were ever downloaded (`data/polyhaven`). The owner's 118 texture images and 38 decal images are colour only |
| So it plateaus near 6.8 | True for the big surfaces, false for props | By how it is made, independent scores only: 32 kinds baked to files through the intake have median 7.56, and 21 are at 7.5 or more. 42 kinds built at run time have median 6.56, and 3 are at 7.5 or more. Facade and wall kinds 6.44, landmarks 6.63. Re-scoring does not help: 85 independent re-scores, median step +0.06, 42 flat or down. 47 kinds scored twice or more: median total gain 0.00 |
| Chased per place, not per asset | True | Since 15 Nov the golden street has 95 done tasks and still no pass. FAST BUILD passes an owner fix "at the owner's view". The kit is shared in code, but its faults are found and patched through views of one street, and the same classes come back (wear lowest in 55 of 74 scored kinds) |

Three things the hypothesis did not say, and the numbers do:

- **The frame is made of the weakest pieces.** Of 2,663,542 placed instances in the pilot, 94.6 percent are kit pieces (facade modules and their parts). The 20 scored kit kinds average 5.73 weighted by use: window bay 5.5 (369,424 uses), blade sign 4.81 (183,550), stacked boards 5.44 (185,541), AC unit 5.69 (100,877). The props that pass are under 1 percent of what is placed.
- **Code is good at shape and bad at surface.** Mean lines over 74 independent scores: size 7.35, shape 7.20, mounting 7.08, game 7.02, material 6.71, detail 6.70, light 6.58, wear 6.25. Shape and size come from code and data. Material, wear, detail and the light on them come from texture sets, decals and baked maps, which we do not have.
- **The signed style and the signed bar disagree.** STYLE_BIBLE.md says "Normal maps are not used in stylised_b". FIDELITY_BAR.md says "No photoreal textures" and "No hand modelling of ordinary buildings: kits, data and shaders first". The bar is a Watch Dogs 2 frame, and FIDELITY_BAR row 7 itself notes that in GTA V "every surface has a normal map and a specular map, most a detail map". The method rules out several things the target frames show on every surface.

So the hypothesis is mostly right, with one correction that matters: code is not the problem. Building the big surfaces at run time, with no real surface data and no baked detail, is. The offline prop pipeline (`tools/assets/props_build.mjs`, `prop_bake.mjs`: a high-detail build baked to normal, AO and curvature maps, then the intake) already reaches the bar.

## 2. Do we still check the Watch Dogs 2 frames?

- The frames are on disk (37 of 39 shots) and the owner signed target frames for PD-01 (18 Nov) and PD-02 (27 Nov). `node harness/bin/targetboard.mjs list`.
- The look-judge reads them. It ran once on the street, 25 Nov: not final, 0 of 39 views at the bar, 151 findings. It has not run since.
- The per-task critic does not. 57 critic record files, 39 of them since 25 Nov: 0 mention Watch Dogs 2 or GTA. The critic scores one object, on a bare test pad, beside one Delhi photo (example sheet `harness/reports/reality/tea_stall.jpg`: the reference is a photo of a man making tea, the stall stands on an empty plane).
- So the number we look at every day (object median 6.81, prop passes at 7.5) is not the thing the owner sees. He sees frames. A street of 7.5 props in front of 5.7 walls on bare ground reads as 5.7.

## 3. Element by element: our frames beside the reference frames

Our shots are in `harness/reports/shots/` (1280 x 720). Reference frames are in `harness/design/reference/games/` (1920 x 1080). The size gap is noted and not counted as a fault. "Code" below means run-time code and procedural shaders, the way the city is drawn now. "Offline" means scripted modelling baked to files, as the props are.

| # | Element | Our shot | Reference frame | The gap, in what is seen | What closes it | Can code reach it? |
|---|---|---|---|---|---|---|
| 1 | Walls | mv_close_wall_base.png, people_close_fronts_day.png (1 Dec) | 05_tenderloin-footpath_wd2.jpg, 20_tenderloin-fronts_wd2.jpg | Ours: a flat plane in one cloudy tone, brick as a line grid with no relief, the wall ends bare on the ground. Theirs: boards and plaster with peeled paint and a layer under it, a plinth, mouldings, shade where parts meet | Texture set, trim sheet, authored piece | Code: no, there is no surface data to draw. Offline: yes for the plinth and mouldings. The surface needs scans |
| 2 | Shop fronts | mv_doors_gali_close.png, people_close_fronts_day.png | 21_shop-door-front_wd2.jpg | Ours: a hole in a flat wall with a room picture behind. The owner's shutter and room images read well. No frame depth, no shutter box, thin awning posts, no glass. Theirs: frame, glass, cornice above, lit shelves, awning, a board on the footpath | Authored modular pieces with baked maps. The room images stay | Code: has not in 5 scores (shop bay 7.00, 7.44, 5.69, 6.63, 6.81). Offline: yes |
| 3 | Signs | people_close_fronts_day.png | 01_chinatown-lantern-street_wd2.jpg, 16c_simmet-alley-stalls_gta.jpg | Our closest element: readable, varied, Hindi and English. But flat cards with no frame, bracket or back, no fade, no older sign under a newer one. Upper signs score 4.8 to 5.4 | Authored sign frames, a print wear decal set | Text and layout: yes, already. Frames: offline |
| 4 | Ground | mv_close_kerb.png, pd01_crossing_chowk_life_day.png (28 Nov) | 05_footpath-kerb-road_gta.jpg, 31_union-square-junction_wd2.jpg | Ours: one even grain of asphalt across the whole crossing, a flat paver grid, no cracks or stains. A cover shows in one gali view (ledger_lamps_chandni_night_d15.png, 1 Dec), none at the crossing. Theirs: patch seams, tar lines, tyre polish, a manhole, oil, slab joints with dirt, worn paint | Scanned texture set with a normal map, decal set, the macro layer road_b already has | Code: partly. The patches and tyre lanes exist. The grain, relief, covers and cracks need scans and decals |
| 5 | Kerbs | mv_close_kerb.png | 05_tenderloin-footpath_wd2.jpg, 05_footpath-kerb-road_gta.jpg | Ours: a box with painted bands and a few chips, sharp edges, no gutter. Theirs: a worn rounded edge, a wet gutter line, chipped red paint | Authored kerb pieces with a baked normal, a gutter decal | Offline: yes, a small job |
| 6 | Wires | pd01_market_fp_n_life_day.png (28 Nov) | 01_chinatown-lantern-street_wd2.jpg, 20_tenderloin-fronts_wd2.jpg | Small. Our bundles sag pole to pole and read right (owner accepted 7.38). Missing: wall brackets, junction boxes, loops down the fronts | A few mesh add-ons | Yes |
| 7 | Props | pd01_market_fp_n_life_day.png, harness/reports/reality/tea_stall.jpg | 06_parking-meter-sign-pole_wd2.jpg, 36_ferry-flea-market_wd2.jpg | Shapes are right. Surfaces look painted, wear is soft noise, sacks are smooth. Theirs carry stickers, scuffs and dirt at the foot | The same offline pipeline plus texture sets and sticker decals. Scans or AI 3D for sacks, cloth and produce | Mostly yes. This is our best class: 21 of 32 at the bar |
| 8 | Wear | mv_close_wall_base.png, mv_doors_gali_close.png | 20_tenderloin-fronts_wd2.jpg, 05_tenderloin-footpath_wd2.jpg | Ours: soft darkening from shader masks, the same everywhere. Theirs: a leak under each sill, paint peeled on one board, tags, a stain line at the base. Wear is our lowest line (mean 6.25) | Decal set placed by rule, worn variants of the texture sets, a vertex mask | Code: no for the shapes, noise never looks like a leak. Yes for the placing |
| 9 | Decals | mv_doors_gali_close.png (two posters on a pillar) | 05_tenderloin-footpath_wd2.jpg, 16c_simmet-alley-stalls_gta.jpg | Ours: two posters, some painted wall writing in the gali views, bare ground. Theirs: dozens a frame: litter, covers, tags, a poster wall, stains. 42 decal images from the owner exist and few reach the street | Decal atlases and a placement recipe | Placing: yes. Content: images and scans |
| 10 | Light | pd01_crossing_chowk_life_day.png; night: ledger_lamps_chandni_night_d15.png and ledger_signs_bazaar_night_d15.png (1 Dec), pd01_crossing_chowk_night.png (27 Nov, before the night rounds of 28 Nov) | 31_union-square-junction_wd2.jpg, 03_castro-street-night_wd2.jpg | Day: ours is lit evenly, with little shade under eaves or at wall feet, and no relief for the sun to catch. Night got better on 28 Nov: lamp pools on the road, lit shop rooms, readable boards. What is left at night is the surfaces: flat walls, a stretched shutter, no sheen on the road. Theirs: deep shade under cornices, a sheen on asphalt, many small lit signs and windows with pools | Normal and roughness maps so light has something to catch, AO baked into pieces, lit sign pieces, probes | Partly. Lamps and grade are code and were improved. Surface response needs the maps |
| 11 | Building depth | pd01_crossing_chowk_life_day.png | 31_union-square-junction_wd2.jpg, 20_tenderloin-fronts_wd2.jpg | Ours: boxes with windows as texture, a flat roof line. Theirs: bay windows, recessed doors, cornices that cast shade, fire escapes | Modular pieces with real depth | Offline: yes |
| 12 | Trees | pd01_market_fp_n_life_day.png | 01_chinatown-lantern-street_wd2.jpg, 06_parking-meter-sign-pole_wd2.jpg | Ours: crowns of large flat cards, stepped leaf shadows. Theirs: small dense leaves on real branches | Scanned leaf atlas, authored tree meshes | Partly. Not in the pilot |
| 13 | People | people_close_fronts_day.png (bodies in work in the MakeHuman lane, not judged here) | 08_footpath-people_wd2.jpg | Covered by today's answer to the owner: hair, clothing and face detail | Authored clothes, hair, faces | No. Not in the pilot |

Count: run-time code alone closes one row (wires) and part of two more (sign text, road patches). Offline scripted pieces can close the mesh rows (2, 3, 5, 7, 11). Surface data (rows 1, 4, 8, 9, 10) has to come from outside code: scans or images. Rows 12 and 13 are outside the pilot.

One fair point for the current build: where the owner's images sit on a surface (the haveli door, the rolling shutter, the dry fruit shop), the close view already reads well. The gap is everything around them.

## 4. Source survey

Read 2026-12-01. "Checked" means read from the vendor's own page or API today. "Not checked" means a third party said it, or the page did not load. Prices are as the page showed them. Owner rule in force: no paid assets for now (2026-11-15, "this is for later, because i cant buy"). The pilot uses only the free rows.

**Free, usable now**

| Source | What fits | Licence | Price | Godot fit | Risk |
|---|---|---|---|---|---|
| Poly Haven | 873 texture sets (API count today): plaster 33, brick 108, concrete 80, asphalt 20, cobblestone 38, sandstone 11 with red_sandstone_pavement and red_sandstone_tiles, roofing 23. 522 models (props 176, plants 57, trees 20) | CC0. Record already in `licence_records.json` | Free | PBR maps as PNG or JPG, glTF models. Already used by `tools/assets/polyhaven_plants.mjs` | Surfaces are from Europe and South Africa. Delhi colour comes from tone matching to our palette |
| ambientCG | 2,047 materials, 127 decals, 61 atlases (API counts today) | CC0 1.0. "You can include the raw files in your project, for example a video game" (their licence page, per the survey) | Free | PBR maps, PNG or JPG | Needs a licence record before first use. Same regional note |
| The owner's AI images | 118 textures, 38 decals delivered. Best for Delhi-only things: doors, shutters, posters, sign print, shop rooms | His own | Free | Colour only. Normal and roughness must be derived or baked | Baked light in the colour. Use for unique faces, not for tiling walls |
| Headless Blender on this machine | `/opt/homebrew/bin/blender`, already driven by the MakeHuman lane. Scripted modelling, high to low bakes, trim sheets | GPL tool, output is ours | Free | glTF out, Godot imports it | Ornate shapes (carved jharokha) are slow to script |
| Material Maker | Procedural material graphs with a command line export | MIT (not checked) | Free | PNG maps | Still procedural. Useful for masks, not for the base |
| TRELLIS.2 | Image to 3D | MIT (model card, per the survey) | Free | glTF | Needs an NVIDIA card with 24 GB. Does not run on this Mac |

**Reported free, confirm before use**

| Source | Note |
|---|---|
| Quixel Megascans on Fab | Digital Production (13 Nov 2026) and CG Channel report the library is free again under the Fab Standard License, which allows use "with any compatible tools (usage is not limited to Unreal Engine)". Not confirmed on Quixel's own page. If true it is the best scan library there is. Check the licence shown on each listing: "UE-Only" content cannot go into Godot |
| Meshy free tier | 100 credits a month, output under CC BY 4.0 (credit required). The owner already uses Meshy. Paid plans from INR 850 a month give ownership (pricing page, checked by the survey) |
| Hunyuan3D 2.1 | Open weights. Licence excludes the EU, UK and South Korea and has other limits. Needs a GPU we do not have |

**Paid, parked by the owner's rule (for later)**

| Source | What fits | Licence | Price | Godot fit | Risk |
|---|---|---|---|---|---|
| KitBash3D "New Delhi" kit | 84 models, 127 PBR materials: spice market, food carts, street wires, hanging lights, weathered plaster, door and window sets on trims, plaster decals (their blog and Digital Production, Jan 2026) | No resale of standalone assets, no AI training. Godot is not on their engine list and no ban was found: ask in writing | Kit price not checked. Subscription reported at USD 995 a year for one freelancer | FBX and USD. Film weight meshes: need a cut to our triangle budgets | The closest match on the market. Licence for a shipped Godot build is unclear |
| Unity Asset Store: "India City Kit" and "Indian Street, modular city" (Mixall) | Modular Indian street sets | Unity's support page: assets "are not restricted to Unity projects" | USD 79.99 and USD 29.99 | FBX and textures can be taken out. Unity shaders and prefabs do not convert | Contents and triangle counts not shown on the pages |
| Fab India prop packs | Tea stalls (3), gola cart (31 meshes), building clutter (12) | Titles say "Unreal Engine Only": assume not usable in Godot | INR 1,383 to 4,152 | Unreal packages | Probably blocked by licence |
| CGTrader "Indian Street" | 70 or more assets | Royalty free, per third parties (not checked) | USD 38.99 | Unreal packaging, raw FBX unclear | Unknown quality |
| Poliigon, Textures.com, Substance 3D | Texture libraries and image to material | Commercial tiers | Poliigon USD 59 a month business (not checked), Substance USD 59.99 a month | PNG maps | Not needed while CC0 covers the base |
| Commissioned art | A modular kit of 30 to 60 pieces with trims | Work for hire | Rough estimate USD 8,000 to 30,000 at studio rates. 20 props USD 4,000 to 12,000. No sourced price found | Any | The largest cost. Only for hero places |

**Never use for textures:** Google Street View frames, Mapillary and KartaView (CC BY-SA, share-alike), Wikimedia files under CC BY-SA. They stay references only, as REFERENCE_RULE.md already says.

**How shipped games did it, as far as sources say.** Watch Dogs 2 (Lincoln Hughes, senior environment artist, 80.lv, 2017): kits were made for the most common San Francisco building types, the pieces went into a building tool, a building's outline spawned kit recipes along each edge, roads were splines with recipes, props and decals were spawned by rule. That is our placement method. The difference is what is placed: authored kit pieces against run-time code. Cyberpunk 2077 (80.lv): hand built, with heavy decal use to hold texel density. No source was found for kit counts or team sizes, so none is claimed here.

## 5. The method: a library built once, streets assembled from it

Nothing here changes how streets are laid out. The bake, the facade recipes, MultiMesh per cell and dressing by recipe stay. What changes is what the recipes place, and where quality is judged.

**The library**

| Layer | What | Count for the city | In the pilot | Source |
|---|---|---|---|---|
| 1. Surface sets | Tiling PBR sets: colour, normal, packed occlusion, roughness and metal. 1024 px over 2 m (512 px a metre, the FIDELITY_BAR number). Colour tone matched to the kit palette, so detail is scanned and colour stays ours | 36: plaster 6, brick 4, sandstone 4, concrete 4, metal sheet and shutter 4, wood 3, asphalt 4, paving 5, earth 2 | 12 | Poly Haven, ambientCG |
| 2. Trim sheets | One 2048 px sheet per building family, 10 rows: cornice, string course, sill, lintel, plinth, door frame, window frame, shutter box, coping, pipe. Baked from a high-detail strip | 6 | 1 | Headless Blender |
| 3. Facade pieces | 3 m modules and add-ons as baked meshes with 3 levels. Ground floor 9, upper floor 9, roof line 8, add-ons 19 (awnings, sign frames, steps, pipes, meters, AC, grilles) | About 195: 45 for the first family, about 30 for each of 5 more (old city bazaar, gali and housing, colonial, Lutyens and government, modern office, mixed midrise) | 21 | The prop pipeline or Blender, through the intake |
| 4. Ground kit | Kerbs, drops, drain channels and slabs, covers, grates, tree pits, steps | 24 | 10 | Same |
| 5. Decal atlases | Wall wear 30, paper and paint 30, ground 25, road furniture 15, litter 20 | 5 atlases, about 120 decals | 2 atlases, 55 decals | ambientCG decals and atlases, the owner's images |
| 6. Props | 33 exist | About 100 | 0 new | Existing pipeline |
| 7. Trees | Species meshes with a scanned leaf atlas | 8 species | 0 | Later |

**Placement by data**

- Facades: as now. The plot edge takes a family and its shares from `kits.json` and the blueprint. The module is a library piece, not a mesh built by `kit_modules.gd` at boot.
- Decals: a new recipe table, one row per rule: a leak under a sill 0.6, soot over a shutter 0.4, a damp band at every wall foot, 2 to 6 handbills per 10 m of blank bay, a crack per 10 m2 of footpath, a patch per 15 m of road, a cover per 25 m, litter at kerb feet. Seeded by plot id. Baked by the layers pass as instanced quads on the layer table, faded out by 55 m.
- Ground: kerb and cover pieces along the kerb lines the bake already has.
- Everything is baked to files and loaded. That is also change 3 of the scaling review (boot 7.6 to 9.0 s today because libraries are built in script at every boot).

**How a street is assembled**

1. The zone sheet names the families per plot edge (the prep lane already writes these).
2. The placement pass writes facade, ground, decal and prop instances. No look work.
3. Hand work only for the anchor (a landmark front) and the zone's own shop names.
4. Life and lights by data, as PD-02 did.
5. One frame check of the fixed views beside the signed target frames.

**Process changes (proposals, none applied by this report)**

1. **Piece gate, once.** Every library piece gets a piece sheet: 2 m and 15 m, day and night, standing on the street ground, beside its Delhi photo and the game frame of its row in section 3. An independent critic scores it once. The owner's bar stays: 7.5 with no line under 6. A passed piece is locked and is not scored again in every place.
2. **Frame gate for streets.** A street is judged as frames, by the look-judge, as blind pairs beside the signed target frames: closer than the last accepted build or not. It runs right after assembly, not after 200 tasks.
3. **Faults are routed, not patched.** A fault seen in a view goes to the piece or surface set (fixed once, for every street), to the recipe (placement), or to the place (only anchors). Working name: fix it in the library.
4. **No critic number on place tasks.** They pass on counts and the fault list. The process review already showed the number is inside its own noise.
5. **A zone starts when its families are approved.** Coverage is pieces approved over pieces the zone needs.
6. **Memory per family is measured and loaded by district.** The P0 bench measured 24 MB of video memory for a kit's colour and normal arrays. Video memory is 752 MB against a 1,200 MB warn line.

## 6. Numbers

**Now, measured**

| What | Number | Source |
|---|---|---|
| Golden corridor | 80 m by 180 m, 1.44 hectares | The corridor rule |
| Builder time on it to 27 Nov | 36 builder tasks, 75 h counting last runs, 166 h counting every run | ZONE_BATCHES.md "Measured times" |
| Tasks that name it since 15 Nov | 95 done in 108 rounds (162 h of last-run time), about 89 open, 35 skipped. The open count is an upper bound: it includes later tasks that only wait on the gate | backlog.json, filter: zone PD-01 or the words golden, PD-01, pd01 |
| Its gate P2-165 | Open since 15 Nov, 16 days. Judge 25 Nov: 0 of 39 views at the bar | backlog, judge report |
| PD-02, assembled from the same kit | 5 tasks, 10.0 h (2.8, 3.3, 2.1, 0.8, 1.0). Gate not run | P2-370 to P2-374 |
| Signed estimate, 82 zones | 721 to 1,179 builder hours, 48 to 79 days with one lane at 15 h a day | ZONE_BATCHES.md |
| Level the kit gives | 5.73 weighted by use | section 1 |
| Money spent on content | 0 | |

Reading: laying out a zone is cheap (about 10 h) and the signed estimate for it is sound. What has no measured end is lifting the look place by place: 166 hours on 1.44 hectares without a pass. At that rate 82 zones are over 13,000 hours, and nothing shows it would end.

**With the method, estimated**

Basis: the measured prop rates. P2-156 built 15 kinds in 4.7 h (0.31 h a kind). P2-264 took 4.7 h for 4 walk-up kinds at the bar (1.2 h a kind). So 0.3 to 1.2 h a piece.

| What | Hours | How |
|---|---|---|
| Pilot (one block) | About 24, plus checkpoints | 16 tasks of 90 minutes |
| Surface sets and both shader paths | 8 to 12 | 3 batches of 12 sets, 2 shader tasks |
| Trim sheets | 9 to 18 | 6 sheets |
| Facade pieces | 59 to 234 | 195 pieces |
| Ground kit | 7 to 29 | 24 pieces |
| Decal atlases and placement | 10 to 14 | 5 atlases, 2 system tasks |
| More props | 21 to 84 | 70 kinds |
| Trees | About 16 | 8 species |
| Library total, with 30 percent for rework | About 170 to 520 | 11 to 35 days with one lane at 15 h a day |
| Assembly of 82 zones | 721 to 1,179 | The signed estimate, unchanged. No saving is claimed until it is measured |
| Whole map | About 890 to 1,700 | 59 to 113 days with one lane |
| Money | 0 | Free sources only |

**The two ways, side by side**

| | As now | Library first |
|---|---|---|
| One block to the bar | Not reached in 16 days and 166 h | Pilot: about 24 h to an A/B answer |
| Whole map, hours | 721 to 1,179 for a city at about 5.7. No measured end for a city at the bar | 890 to 1,700 |
| Where a fault is fixed | In the view | In the piece, once |
| Boot time and memory | Grow with code libraries built at boot | Files loaded by district |
| Money | 0 | 0. Paid kits optional later |

These are estimates. The pilot replaces them with measured numbers.

**Honest ceiling.** With free scans, scripted pieces and decals, walls, ground and wear should move clearly toward the reference frames, and piece scores of 7.5 to 8 are a fair aim because props already get there. The frames will not equal Watch Dogs 2. People, light bounce (no real-time GI on the M2 budget), anti-aliasing and the hand finish of a large art team stay behind. The honest ceiling of 2026-11-10 stands: "close to Watch Dogs 2 in the best areas at the best time of day, and less polish in the average street". This method is how the best areas get there. Today nothing does.

**Risks**

- Frame cost. The street is at 8.2 to 9.3 ms p95 of 10 by day and CPU bound (scaling review). Normal and packed maps add two texture reads on walls and ground. The pilot measures it against the signed lines before anything else is built.
- Video memory. Sets and atlases add up. Loading by district (scaling review change 3) becomes necessary, not optional.
- Scans are not Delhi. Tone matching and Delhi decals carry the place. If the A/B reads as Europe, the surface list changes, not the method.
- Scripted modelling has a ceiling on ornament. Hero carving stays with landmark tasks or AI image to 3D.
- The style call is the owner's. See section 8.

## 7. The pilot: one block, 16 tasks

- **Block:** the market front plots M1 to M3 of blueprint `chandni_chowk_main`, about 60 m of frontage with its footpath, kerb and near carriageway. Inside the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km).
- **Views:** fixed views `pd01_market_fp_n` and `pd01_market_fp_s`, close views `mv_close_wall_base` and `mv_close_kerb`.
- **Switch:** everything sits behind `--surfaces=sets`, default off. The street as it is stays the default. This is the A/B that rule `rm_image_vs_procedural` already asks for.
- **Go needs all five:** the look-judge says closer in 6 of 8 blind pairs with none worse; median piece critic 7.5 or more; 1.2 builder hours or less per piece; frame p95 up by 0.5 ms or less with every system line inside its budget; video memory up by 80 MB or less.
- **No-go:** the verdict task names the cause (surface, pieces, cost) and the next approach. Nothing is lost: the switch stays off.
- **Never waits:** the 8 pairs go to the owner as a Ready for your eye card and work goes on.
- **Order:** 1 sets, 2 and 3 shader paths, 4 trim sheet, 5 to 8 facade pieces, 9 and 10 ground kit, 11 decal atlases, 12 and 13 decal placement, 14 assembly, 15 judge packet, 16 verdict. Tasks 1 and 11 need no game run.
- **Rows for DEFERRED.md when the tasks are added:** library families 2 to 6 (behind the pilot verdict); paid sources of section 4 (owner 2026-11-15); trees and people in the library (after the pilot).

Tasks, ready for `node harness/bin/task.mjs add-json` (a copy is at `harness/reports/audit_content/plan_content_pilot.json`):

```json
[
 {
  "phase": "P2",
  "title": "Surface sets: fetch and conform 12 CC0 texture sets for the old city family",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Build tools/assets/surface_sets.mjs. It downloads 12 scanned sets from Poly Haven (API, licence record polyhaven_cc0) and ambientCG (CC0 1.0: add a licence record with the saved licence page to harness/data/licence_records.json), pins every file in data/SOURCES.json, and writes game/assets/surfaces/<id>/ with albedo, normal (Godot convention) and one packed occlusion, roughness, metal map, 1024 px for a 2 m tile (512 px per metre), tiling kept. Albedo is tone matched to the kit palette tone of the kind it will replace, so detail comes from the scan and colour from the signed palette. The 12: weathered painted plaster, plaster peeling over brick, lime wash, old exposed brick, cement patch render, red sandstone ashlar, ribbed steel shutter, painted wood plank, corrugated sheet, worn asphalt, concrete footpath slab, red sandstone paving. No game run.",
  "accept": [
   "12 sets on disk, each with albedo, normal and packed maps at 1024 px; seam error under 2 percent per set (table printed by the tool)",
   "Every source file pinned in data/SOURCES.json (url, sha256, date, licence); node harness/bin/asset_library.mjs check green with the new ambientCG licence record",
   "Mean albedo of each set within 5 percent of its kit palette tone (table printed)",
   "One contact sheet per set under harness/reports/surfaces/, all 12 read by the builder"
  ],
  "deps": [],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "tooling",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Wall shader path for surface sets behind --surfaces=sets",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Walls only (surface_b.gdshaderinc and lib_surface.gdshader): the wall kinds that have a set read albedo, normal and packed maps from Texture2DArrays; normal mapping fades out by 45 m (the range of today's bump); the macro variation stays so no repeat shows at 15 and 60 m; the wear masks keep working on top. Switch off: nothing changes. Scenario material_audit holds the views.",
  "accept": [
   "View mv_close_wall_base shot with the switch off and on, same pose, both read: with on the wall shows relief under the sun and at pd01_market_fp_n no repeat is visible",
   "Switch off: lookproof compare against the approved set shows 0 views over the compare limit",
   "city_buildings_busiest 2.0 ms or less with the switch on in a quiet window; the delta against off printed",
   "Video memory rises by 40 MB or less with the switch on (perf probe, printed)"
  ],
  "deps": [
   "#1"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "system",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Ground shader path for surface sets behind --surfaces=sets",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Roads and footpaths only (road_b.gdshader and the ground kinds of lib_surface): worn asphalt, footpath slab and red sandstone paving read their sets; the tyre lanes, patches and markings of road_b stay on top; normal mapping fades out by 45 m. Switch off: nothing changes.",
  "accept": [
   "View mv_close_kerb shot with the switch off and on, same pose, both read: the asphalt grain and the paving joints show relief; no repeat visible at pd01_crossing_chowk",
   "Switch off: lookproof compare shows 0 views over the compare limit",
   "city_ground_cost 1.0 ms or less with the switch on in a quiet window; the delta against off printed",
   "Video memory rises by 20 MB or less with the switch on (printed)"
  ],
  "deps": [
   "#1"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "system",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Old city trim sheet baked in headless Blender",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Build tools/assets/trim_bake.mjs with its Blender script. A high-detail strip of 10 rows (cornice with brackets, string course, sill, lintel, plinth, door frame, window frame, shutter box, parapet coping, drain pipe) is baked to a 2048 px sheet: albedo from the surface sets, normal, and packed occlusion, roughness and curvature. rows.json gives each row's v range and real height for the piece builders. Deterministic.",
  "accept": [
   "Sheet files and rows.json with 10 rows; texel density 512 px per metre plus or minus 10 percent on every row (printed)",
   "A 3 m test bay using the cornice, sill and plinth rows, shot at 2 m by day beside 20_tenderloin-fronts_wd2.jpg and a dated Delhi photo, read by the builder; the builder's 8 line pre-score written",
   "Two bakes give the same sha256 (test)"
  ],
  "deps": [
   "#1"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Old city facade pieces 1a: five shop pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces (3 m module): shop bay open with frame and shutter box, shop bay shuttered, shop bay half shutter (the shop room image stays the owner's), fascia sign frame with brackets and a back, tin awning on brackets. Game frame for the sheets: 21_shop-door-front_wd2.jpg.",
  "accept": [
   "5 pieces pass intake as candidates: 900 triangles or less at level 0, 3 levels, 512 px per metre, collision (reports pasted)",
   "5 piece sheets made and read by the builder; pre-scores written",
   "No bare right angle on an edge longer than 0.3 m (the material audit hard_edge check: 0 fails on these pieces)",
   "Builder hours per piece written in the report, from the journal start and done lines"
  ],
  "deps": [
   "#2",
   "#4"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Old city facade pieces 1b: five entry and wall pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces: door bay (the owner's haveli door image in a real frame with a stone step), gate bay with a folding grille, blank bay with a plinth, corner pier, step with an otla platform. Game frame for the sheets: 05_tenderloin-footpath_wd2.jpg.",
  "accept": [
   "5 pieces pass intake as candidates: 600 triangles or less at level 0, 3 levels, 512 px per metre, collision (reports pasted)",
   "5 piece sheets made and read by the builder; pre-scores written",
   "Each piece meets the ground with a plinth or step: no wall plane ends bare on the footpath in the sheets",
   "Builder hours per piece written in the report"
  ],
  "deps": [
   "#2",
   "#4"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Old city facade pieces 2a: five upper floor pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces: window bay with wood shutters, window bay with a grille, window bay with an AC cut-out and its pipe and drip line, blank upper bay with a drain pipe, wall AC unit on brackets. Real depth: a window sits 0.12 m or more behind the wall face. Game frame for the sheets: 20_tenderloin-fronts_wd2.jpg.",
  "accept": [
   "5 pieces pass intake as candidates: 600 triangles or less at level 0, 3 levels, 512 px per metre (reports pasted)",
   "5 piece sheets made and read by the builder; pre-scores written",
   "Every window reveal is 0.12 m deep or more (test on the meshes)",
   "Builder hours per piece written in the report"
  ],
  "deps": [
   "#2",
   "#4"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Old city facade pieces 2b: six balcony and roof line pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces: balcony bay with an iron rail, simple jharokha bay, enclosed tin balcony, parapet with coping, parapet with a pipe rail, tank stand with a tank and its pipes. Game frame for the sheets: 20_little-bighorn-fronts_gta.jpg.",
  "accept": [
   "6 pieces pass intake as candidates: 600 triangles or less at level 0 (tank stand 2,000), 3 levels, 512 px per metre (reports pasted)",
   "6 piece sheets made and read by the builder; pre-scores written",
   "Every balcony stands on visible brackets or a slab: 0 floating parts in the sheets",
   "Builder hours per piece written in the report"
  ],
  "deps": [
   "#2",
   "#4"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Ground kit 1: five kerb and drain pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces: kerb straight in black and yellow with a worn rounded top edge, kerb corner, kerb drop, drain channel with slab covers, a broken slab variant. Game frames for the sheets: 05_tenderloin-footpath_wd2.jpg and 05_footpath-kerb-road_gta.jpg.",
  "accept": [
   "5 pieces pass intake as candidates: 400 triangles or less at level 0, 512 px per metre (reports pasted)",
   "5 piece sheets made and read by the builder; pre-scores written",
   "Pieces join end to end with no gap or step over 2 mm (test on the meshes)",
   "Builder hours per piece written in the report"
  ],
  "deps": [
   "#3"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Ground kit 2: five cover and pit pieces as baked library meshes",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Each piece is built offline (the prop pipeline of tools/assets/props_build.mjs or headless Blender, /opt/homebrew/bin/blender -b -P), with a high-detail build baked to normal, AO and curvature maps, surfaces from the sets of game/assets/surfaces/ and the old city trim sheet, 3 levels, collision, and goes through tools/assets/intake.mjs into game/assets/library/<kind>/ as a candidate. A piece sheet per piece: 2 m and 15 m, day and night, standing on the street ground, beside its dated Delhi photo and the named game frame (harness/design/reference/games, local). The builder writes its own 8 line pre-score (never a pass); the checkpoint verifier records the critic score; a piece under 7.5 stays a candidate and is listed. Pieces: round manhole cover in its frame, square utility cover, drain grate, tree pit surround, footpath edge step. Covers sit flush in the ground (a cut or a decal layer from the layer table of game/world/kits/layers.gd, never coplanar). Game frame for the sheets: 05_footpath-kerb-road_gta.jpg.",
  "accept": [
   "5 pieces pass intake as candidates: 400 triangles or less at level 0, 512 px per metre (reports pasted)",
   "5 piece sheets made and read by the builder; pre-scores written",
   "Shimmer check: 0 flicker flags on the cover close views",
   "Builder hours per piece written in the report"
  ],
  "deps": [
   "#3"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "prop",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Decal atlases: wall wear (30) and ground (25)",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Build tools/assets/decal_atlas.mjs. Two 2048 px atlases with albedo and alpha, normal and packed maps, and an index (rect, real size in metres, class). Wall wear: leaks under sills, rain streaks, damp base, soot over shutters, peeled plaster showing brick, paan stains, cracks, handbills and painted notices. Ground: cracks, patches, potholes, oil, tyre marks, wet gutter, dust drift, paint spill, litter cards. Sources: ambientCG decals and atlases (CC0), Poly Haven, the owner's delivered images in public/assets/decals. Shop and brand names are parodies, never real ones. No game run.",
  "accept": [
   "Two atlases and an index with 30 and 25 entries, each with a real size; texel density 512 px per metre plus or minus 20 percent (printed)",
   "Every source pinned in data/SOURCES.json with its licence; asset_library.mjs check green",
   "Two contact sheets under harness/reports/surfaces/, read by the builder: 0 real brand names, 0 entries with a hard square edge"
  ],
  "deps": [],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "tooling",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Wall decals placed by recipe in the placement layers pass",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. A decal recipe table in game/data (one row per rule): a leak under a sill 0.6, soot over a shutter 0.4, a damp band at every wall base, 2 to 6 handbills per 10 m of blank bay, a crack per 20 m2 of wall. Seeded by plot id, baked by the layers pass as instanced quads (MultiMesh per 125 m cell, on the layer table so nothing is coplanar), faded out by 55 m. Only the pilot block, behind the switch.",
  "accept": [
   "Counts in the block within 15 percent of the recipe (test prints the table)",
   "Views pd01_market_fp_n and mv_close_wall_base, switch off and on, read: leaks sit under sills, soot over shutters, nothing floats or crosses a door or a sign",
   "Shimmer check: 0 flicker flags at the two views",
   "Decal cost 0.5 ms or less in a quiet window (printed); 12 draw calls or fewer added per cell"
  ],
  "deps": [
   "#2",
   "#11"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "system",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Ground decals placed by recipe in the placement layers pass",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. The ground rows of the decal recipe table, on the system of the wall decals task: a crack per 10 m2 of footpath, a patch per 15 m of carriageway, a cover per 25 m of footpath, a wet gutter line along the kerb foot, 3 to 8 litter cards per 10 m of kerb foot, dust drift at wall feet. Never on a zebra, a lane line or a doorway. Only the pilot block, behind the switch.",
  "accept": [
   "Counts in the block within 15 percent of the recipe (test prints the table); 0 decals on a zebra, lane line or doorway (test)",
   "Views mv_close_kerb and pd01_market_fp_n, switch off and on, read",
   "Shimmer check: 0 flicker flags at the two views",
   "city_ground_cost stays 1.0 ms or less with the switch on in a quiet window (printed)"
  ],
  "deps": [
   "#3",
   "#12"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "system",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Pilot block assembled from the library by data, behind the switch",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. The plot edges of the pilot block take the old city library family through the facade recipe (game/world/kits/kits.json shares and the blueprint): no piece placed by hand. Kerbs, drains and covers from the ground kit by the same pass. Rebuild the street layers once, at the end. Fixed views: pd01_market_fp_n and pd01_market_fp_s (GOLDEN_STREET.md section 7), close views mv_close_wall_base and mv_close_kerb.",
  "accept": [
   "Placement report with the switch on: 100 percent of the block's facade, kerb and cover instances are library pieces (0 old kit modules), all from recipes",
   "The two fixed views in day, dusk and night and the two close views by day, switch off and on, shot and read (16 pairs listed in the report)",
   "Frame p95 at the two fixed views 10.0 ms or less with the switch on in a quiet window; the delta against off printed",
   "Boot time and video memory with the switch on printed beside off (aim: boot no slower, memory up by 80 MB or less)",
   "Scenario golden_pd01_audit green with 0 console errors"
  ],
  "deps": [
   "#5",
   "#6",
   "#7",
   "#8",
   "#9",
   "#10",
   "#13"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "area",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Pilot A/B packet for the look-judge: eight blind pairs beside the signed target frames",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8). Golden corridor only (x 0.660 to 0.740 km, y 4.620 to 4.800 km), pilot block: the market front plots M1 to M3 of blueprint chandni_chowk_main, about 60 m of frontage with its footpath, kerb and near carriageway. Everything new sits behind the switch --surfaces=sets (default off), so the street as it is stays the default until the owner has seen the A/B (rule rm_image_vs_procedural). Free sources only (owner 2026-11-15: \"this is for later, because i cant buy\"); agents run Blender headless, the owner is never asked for Blender work. A look fault is fixed in the piece or the surface set, never in the view. Build a blind pair packet from the pilot block's views with the blind compare pair code of harness/bin/judge.mjs, fed the two switch states in place of two builds: switch on and switch off as a and b at random, the key sealed, 1600 px JPEG copies with neutral names. Eight pairs: pd01_market_fp_n and pd01_market_fp_s by day and night, mv_close_wall_base, mv_close_kerb and two more close views by day. Beside them the signed PD-01 target frames (harness/data/target_board.json pd01_market_front) and the dated Delhi photos. No builder shot name, score or summary in the packet. The orchestrator gives it to the look-judge, which answers closer a, b or same per pair with the weakest thing in each.",
  "accept": [
   "Packet under harness/reports/judge/PD-01/ with 8 pairs, the sealed key and the target frames",
   "The judge packet test passes: no builder shot, score, task name or build sha in the packet",
   "A dry answer file passes the compare.json schema check"
  ],
  "deps": [
   "#14"
  ],
  "agent": "builder",
  "priority": 2,
  "kind": "feature",
  "type": "tooling",
  "model": "opus"
 },
 {
  "phase": "P2",
  "title": "Content pilot verdict: measured cost per piece, the judge's A/B, go or no-go",
  "desc": "Content pilot (harness/design/audits/2026-12-01_CONTENT_AUDIT.md sections 7 and 8). Read the look-judge's answers on the pilot packet, the critic records of the 31 pilot pieces and the trim sheet, the builder hours per piece from the journal, and the cost numbers of the assembly task. Go needs all five: closer in 6 of 8 pairs with none worse; median piece critic 7.5 or more; 1.2 builder hours or less per piece; frame p95 up by 0.5 ms or less with every system line inside its budget; video memory up by 80 MB or less. Never wait for the owner: post the 8 pairs as a Ready for your eye card and go on. A go is a proposal to the owner where it touches the signed style (STYLE_BIBLE.md 'Normal maps are not used', FIDELITY_BAR.md 'No photoreal textures'): list those lines for his decision and change nothing signed without his words.",
  "accept": [
   "Verdict table with the five numbers, each beside its go line, and the one line verdict",
   "decisions.md entry with the numbers; the whole-map estimate of audit section 7 redone from the measured hours per piece",
   "On go: tasks for library families 2 to 6 and the zone assembly order written for add-json, each behind this verdict, with DEFERRED.md rows; on no-go: the named cause and the next approach",
   "A Ready for your eye card with the 8 pairs posted; the signed style lines a go would change are listed for the owner, none changed"
  ],
  "deps": [
   "#15"
  ],
  "agent": "planner",
  "priority": 2,
  "kind": "feature",
  "type": "planner",
  "model": "opus"
 }
]
```

## 8. Signed rules and decisions: none changed

This report changes no rule, no design file and no data file. It removes, merges and moves nothing. The method would touch the lines below. Each stays as it is until the owner decides, in his words.

| Rule or decision | Where it lives | What the method asks | Status |
|---|---|---|---|
| "Normal maps are not used in stylised_b" | STYLE_BIBLE.md "Materials and shading"; rules.json | Normal maps on walls, ground and pieces. FIDELITY_BAR row 3 already planned this amendment ("Amends STYLE_BIBLE 'Normal maps are not used'"); P2-082 and P2-083 chose a shader bump in its place | Unchanged. Pilot behind a switch |
| "No photoreal textures: detail comes in the stylised B palette and finish" | FIDELITY_BAR.md "What we do not do"; rules.json `fb_no_photoreal` | Scanned detail, tone matched to the stylised B palette | Unchanged. The owner decides after the A/B |
| "No hand modelling of ordinary buildings: kits, data and shaders first" | FIDELITY_BAR.md; rules.json `fb_no_hand_modelling` | Kits and data stay. Pieces are scripted by agents and baked, not hand modelled. "Shaders first" would become "pieces and surface sets first" | Unchanged |
| "An owner image texture replaces a procedural one only when it wins an A/B" | rules.json `rm_image_vs_procedural` | Kept. The pilot is that A/B | Kept |
| Asset sources follow the quality bar, not the method (2026-11-17) | decisions_archive.md | Kept. Its clause "CC0 ... when code cannot reach the bar" is applied to walls and ground, which it did not name | Kept |
| No paid assets for now (2026-11-15, "this is for later, because i cant buy") | decisions.md standing rules | Kept. Free sources only. Paid rows are a list for later | Kept |
| Never ask the owner for Blender work (2026-11-13) | decisions.md, knowledge.md | Kept. Agents run Blender headless | Kept |
| Prop bar 7.5, no line under 6 (2026-11-19) | decisions.md | Kept, applied at the piece gate | Kept |
| Makers never score their own work | rules.json, verifier.md | Kept. Builders pre-score, the critic records | Kept |
| Golden-only scope until the golden sign-off | planner rules, process review C | Kept. The pilot block is in the corridor | Kept |
| Modes (FAST BUILD, ONE BUILDER AT A TIME) | project rules "Modes" | Not changed. The piece gate and frame gate of section 5 are proposals for after the pilot. A mode switch is the owner's | Unchanged |

Owner words the method follows: 2026-11-14, "our game should look that level. Do whatever is needed to achieve that, keeping in mind the game should run as well."; 2026-11-15, ask for owner images "wherever they beat code"; 2026-12-01, "there can be something we can do".

**Rules written by this report: 0.** The doc, `harness/data/rules.json` and the brief digest are untouched (`git status --short harness/data/rules.json harness/data/brief_digest.json`: no change). The working names used here have no earlier copy that could go stale. Grep over harness/design, rules.json, brief_digest.json, decisions.md, the knowledge files, the agent files, the project rules and docs, this file left out: "fix it in the library" 0 files, "library first" 0, "surface set" 0, "frame gate" 0, "ambientcg" 0, "piece sheet" 0. If the owner accepts the method, the rule rows are written by the verdict task (pilot task 16), in one place each.

## 9. What this audit did not do

- It ran no game. The street frames are from 28 Nov, the close views and the night frames of row 10 from 1 Dec. One night frame is from 27 Nov, before the night rounds of 28 Nov (P2-664, P2-669), and is named as such. Since the 28 Nov day frames, merges touched lamps, studs, flyovers, tunnels and the crowd, not the walls, the ground surfaces or the facade kit (`git log` on game/world/kits and the render shaders).
- It did not rerun the look-judge. Its report is from 25 Nov, and fixes since then (red market blocks, lamp masts, grade, life) answer many of its findings. The material and ground gap in section 3 is read from frames taken after those fixes.
- Critic scores carry about half a point of noise (process review). The medians here are over 32 to 74 kinds, not single scores.
- Survey facts marked "not checked" were not read on the vendor's page. The Megascans report and every paid price need a second look before anyone acts on them.
- The hours in section 6 are estimates from two measured prop tasks. The pilot is there to replace them.

## 10. Acceptance, line by line

1. Gap table: section 3, 13 rows, each with our shot, the reference frame, the fix type and whether code reaches it. Every shot named was read.
2. Source survey: section 4, with licence, price and Godot fit per source, and what was checked.
3. Method: section 5, the library list with counts, decals, placement by data, assembly and the process changes.
4. Numbers: section 6, measured time per block now, the estimate with the method, the whole map each way.
5. Pilot: section 7, 16 tasks as JSON for add-json. Owner summary: section 0, 13 lines, no em dashes.
6. Rules: section 8. None lost or changed. Every signed line the method touches is listed with where it lives.
7. One place per rule: section 8, last paragraph. 0 rules written, grep counts given.
