# Blender tasks (in the backlog since RP-168, 2026-12-03)

> **Now running (RP-168).** Owner 2026-12-03: "also we have to start that blender list on parallel, because if we are doing anything th big game dont do then its a problem man, later on quality will not match". The Blender lane (`.worktrees/blender`, one builder at a time) runs these rows as tasks P2-823 (A1), P2-826 (A2), P2-830 (A3 and the proof sheet), then the B rows, C rows, E, G and D (ordered list in `harness/state/plan_RP168.json`). F rows stay in the people lane (P2-832 cloth settle). D4 stays parked until the golden sign-off. Two lines below changed: assets are judged on the look-dev stage under the light checks rule (sheet read by the orchestrator, the owner's look, the asset's own tests; no critic 7.5 gate), and sources are CC0 or CC-BY (owner 2026-12-03). New assets reach the golden street only after the owner's yes on the CP side by side (P2-861, P2-863). The intro paragraph below is the 2 Dec text.

> **Two lines on every Blender and kit task (E6, P2-948; OWNER_EYE.md "How assets are made").** Every open asset task of the blender lane carries both in its acceptance:
> - Search record: three libraries searched (for example Poly Haven, ambientCG, Sketchfab CC0 or CC-BY), what was found, used or why not, in the report.
> - The game mesh is rebuilt in Blender or sourced unless the kind is a lathe or a plain box; noise in a recipe only for relief under 5 mm; where wear sits comes from the baked curvature, occlusion and position maps.
>
> Check (seconds, no game run): `node harness/bin/sourceladder.mjs` prints the open blender lane tasks without both lines (0 to pass) and whether these two docs carry them. Tooling tasks and the exemptions with a reason in `harness/data/source_ladder.json` are not counted.

Owner 2026-12-02: "i dont want code where we are using code to make and build things as a compromise, because we have blender we can do some things ... save them, will create them when needed". Blender 5 runs headless on this Mac (/opt/homebrew/bin/blender) and the Blender MCP is connected. Each row below becomes a backlog task only when the owner asks (`task.mjs add`), so nothing here runs yet. Owner 2026-12-02: none of these are built as a code makeshift meanwhile; the code version stays as it is until its Blender row runs.

How every Blender task works (so the game stays data driven and checkable):
- A script in `tools/<area>/*_blender.py` builds or bakes the asset; a node wrapper runs it headless and is the one command (as `mh_dress.mjs --author`, `trim_bake.mjs`, `vehicles/convert.mjs` do today). The MCP is for looking and trying; the committed asset always comes from the script, so it can be rebuilt.
- Output goes through the existing intake: `tools/assets/props_build.mjs` for props (triangle levels, 512 px per metre, pivot on the ground, size row in `harness/data/asset_sizes.json`, asset library entry), the vehicle import for cars, `mh_dress.mjs` for garments.
- Every asset passes the critic at 7.5 (no line under 6) beside a dated Delhi photo before it lays on the street.
- Free sources only (Poly Haven, CC0 or CC-BY scans and models with a licence row). No paid assets.
- Replaces the code builder for that kind; the old code kind stays as the fallback until the Blender one passes.

Why code is the compromise today: our props, fronts and landmarks are built from boxes, prisms and lathes in GDScript. They get the shape right but have no baked surface detail, soft bevels or real wear, so up close they read as clean blocks. Blender's real gains are (1) baking a detailed mesh into normal, AO and curvature maps on a light game mesh, (2) bevels, booleans and modifiers that code does badly, (3) cloth simulation run once and frozen, (4) clean UV unwraps. It does not give an artist's eye: shapes still come from photos and measurements.

## A. Bake pipeline (do first; every later row uses it)

| # | Task | What Blender does | Done when |
|---|---|---|---|
| A1 | High to low bake tool | Script: take a detailed mesh (built in Blender from modifiers, or a CC0 scan) and the game mesh, unwrap the game mesh, bake normal, AO, curvature and albedo to 512 px per metre maps; write a glb the props intake reads | One command bakes a test prop; intake passes; a 1.5 m shot shows depth the code mesh lacked |
| A2 | Wear from curvature | Use the baked curvature and AO to place edge wear, dirt in creases and rust at feet, by area (heavy in the old city) | Wear sits where it has a cause, never as blocky patches (OWNER_EYE) |
| A3 | Bevel and weld pass | Bevel modifier on hard edges (2 to 6 mm), weighted normals, merge by distance, before export | No razor edges at 1.5 m on any kind it touches |

## B. Street props now built in code (golden street first)

Priority by how close and how often the player sees them.

| # | Kind (today in game/world/props/kinds/) | Why the code version is a compromise | Blender version |
|---|---|---|---|
| B1 | stall_tarp and its 11 variants (+ _shut) | Tarp is a flat sheet with painted folds; shut sheets read stiff | Cloth sim of the tarp over the frame and goods once, frozen; ropes as curves; baked folds and sag |
| B2 | handcart, tea_stall | Box planks, no wood grain depth or worn handles | Modelled planks and wheels with bevels, baked grain, worn grips |
| B3 | goods_showcase, goods_books (off the street, under the bar) | Bangles read as toy discs, books as plain slabs | Real bangle rings and stacks; books with printed covers, bent spines, tied bundles |
| B4 | subway_entry, auto_stand_board, stand_lamp, sign_post, road_sign, lal_qila_road_sign | Flat sheets on posts, clean poles | Folded sheet edges, rivets, bracket clamps, baked rust and dust |
| B5 | electric_pole, kit_cables, electric_box | Straight cylinders, cables as tubes | Tapered poles with crossarms, insulators and transformer; cable bundles that sag as curves with ties and junction boxes |
| B6 | barricade_water_red, plot_barricade, traffic_cone, bollard_striped, road_bollard, cc_bollard_octagonal | Clean moulded shapes | Scuffed, dented, faded plastic and stone with baked wear |
| B7 | bus_stop, police_booth, cc_kiosk_sandstone, dustbin_street | Boxes with painted panels | Real panel seams, glass, posters, grime at the base |
| B8 | parked_moto, wall_railing, cc_median_fence, cc_jaali_screen, cc_planter_terracotta, cc_lamp_heritage, lamp_street_pole, traffic_signal, billboard_scaffold, plot_bench | Code lathes and grids; jaali has no carved depth | Carved jaali baked to normal; cast iron detail on heritage lamps; scaffold tied with real clamps |
| B9 | veg_median_shrub, veg_planter_sapling | Card plants from code | Plant meshes from CC0 scans or Blender's own geometry nodes, with card levels baked for distance |

## C. Building fronts (facade pieces and kit modules)

| # | Today | Compromise | Blender version |
|---|---|---|---|
| C1 | facade_window_bay, facade_balcony_bay, facade_parapet, facade_sign_frame (P2-747 tracer pieces) | Code frames and bars, flat plaster | A library of old Delhi front pieces (window with chhajja, iron grille, balcony with cast railing, parapet with water stains, shutter box) modelled once and baked; kit recipe places them |
| C2 | kit_modules.gd / kit_shopfront.gd shop fronts, shutters, awnings | Shutter slats, awnings and boards as code boxes; reads clean at 3 m | Shutter with dents and paint layers, cloth and tin awnings with sag, board frames with rust; baked |
| C3 | Plaster over brick, peeling patches (P2-756 round 2 does this by tint) | Tint cannot give depth at a broken edge | Baked plaster edge and brick relief tiles for the trim sheet (extends trim_bake.mjs) |

## D. Landmarks (game/world/landmarks/recipes/)

| # | Recipe | Compromise | Blender version |
|---|---|---|---|
| D1 | jain_temple (Lal Mandir spires, roof fittings) | Spires are stacked code tiers; carving is paint | Spire tiers with carved bands and kalash modelled from photos, baked; string light points exported as an empty list the game reads |
| D2 | red_fort (gate, block, barbican, facade, fittings, moat) | Arches and merlons from code; jharokha and lattice flat | Gate and jharokha kit pieces modelled and baked; merlons with weathering |
| D3 | fort_naubat_khana, fort_chhatta_chowk, fort_diwan_i_aam, fort_marble_palace | Code arcades, painted inlay | Arch and column kit with carved capitals; inlay baked to albedo and normal |
| D4 | jama_masjid, sunehri_masjid, gurudwara, india_gate, war_memorial, cp_circle, princely_house | Same compromises outside the golden street | Same kit approach, after the golden street (parked with their zones) |

## E. Vehicles

| # | Today | Compromise | Blender version |
|---|---|---|---|
| E1 | proc_veh_erickshaw, proc_veh_dtc_bus, proc_veh_truck, proc_veh_loader (code built) | Code boxes; read as toys at 3 m | Model each from dated photos in Blender, or a CC0 base, then the same import path as the packs (convert.mjs) |
| E2 | Two-wheeler riders in traffic (stand-in kit bodies, punch row) | Blocky stand-ins | MakeHuman crowd bodies seated on the bike in Blender, posed and exported as a rider set |
| E3 | Imported car packs: Dzire rear bumper shards, Bichhoo wavy tailgate, night headlamp blobs | Faults come from our import and simplify step, not the models | Fix in convert_blender.py: weld before decimate, protect thin parts, bake lamp glass; not a remodel |
| E4 | model_veh_auto_rickshaw, model_veh_ola_scooter, model_veh_royal_enfield_b (P2-769: every vertex one class, no lamp pieces) | At night the autos and two-wheelers drive with no head or tail lamp; code lamp geometry would be the compromise | Split each file's head lamp, tail lamp and indicators into their own materials in Blender (from the texture's lamp cells), re-export through the vehicle build so they get classes 5, 6 and 7; then take them off NO_LAMP_FILES in game/tests/test_vehicle_models.gd |

## F. People (MakeHuman path already runs in Blender)

| # | Today | Compromise | Blender version |
|---|---|---|---|
| F1 | Dupatta drape (P2-715) | Even, stiff pleats; points dip into the arm | Cloth sim once over the body in an A pose and a walk key, frozen to the garment shape |
| F2 | Kurta skirt and slits, kameez | Hip crease, regular folds | Same cloth settle, then baked fold normals |
| F3 | Kurti over leggings or jeans, churidar, palazzo, sari (parked), Nehru jacket, short kurta | Not built (P2-714, P2-716) | Authored with mh_author_blender.py, plus cloth settle |
| F4 | Hair: chunky glossy crop, no bald or receding style for older men | Pack cards | Hair cards authored in Blender (particle hair to cards), a receding and bald set for older men |
| F5 | Leads (Bittu, SI Meera Rana, Danny; parked under the freeze) | Not started | Their own pieces (gamchha, holster, maroon jacket, gold chain) with the authoring path |

## G. Trees and plants

| # | Today | Compromise | Blender version |
|---|---|---|---|
| G1 | Corridor neem and arjun (P2-479 uses the owner's bark and leaf images) | Code trees with card levels | Trees grown in Blender (geometry nodes or a CC0 tree kit) with the owner's bark and leaves, card levels baked for distance |

## Order when the owner asks

1. A1 to A3 (the bake tool), then B1, B3, B5 and C1 to C2 on the golden street, since the player stands next to them.
2. F1 and F2 (cloth settle), E2 (riders), E3 (import fixes).
3. D1 and D2 (the two landmarks the golden street shows).
4. The rest with their zones after the golden street sign-off.

Each row is one task of about one builder run (90 minutes), split further if a run would exceed it.
