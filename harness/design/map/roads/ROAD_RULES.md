# Kalesh road rules

Task P2-186, step 1. Written 2026-11-16. These rules bind the road map, the bake and every later run. Where a rule has a number, the number is the rule.

Owner, 2026-11-16: a detailed map with all the roads, not sketch lines. Real data is the reference, not the rule. Keep the main ones and merge them so the game feels proper. Some roads and streets are invented. Blend nicely. No landmark forgotten. Buildings by area type.

## 0. Files

| File | What it is |
|---|---|
| `roads/ROAD_RULES.md` | This file |
| `roads/warp.json` | The layout warp: where every real point lands in the game. Made by `tools/roads_warp.mjs` |
| `roads/main_network.json` | The main network outside the pilot, in game space. Made by `tools/roads_main.mjs` |
| `roads/frame_layers.json` | Water, green and closed land outside the pilot, in game space |
| `roads/places_check.json` | Every landmark and named place, and whether a road reaches it. Made by `tools/roads_check_places.mjs` |
| `roads/roads_main_overview.png`, `roads_closeup_*.png`, `roads_warp.png` | The drawings. Made by `tools/roads_draw.mjs` and `tools/roads_draw_warp.mjs` |
| `roads/edge.json` | The map edge, the four exits, the turn-backs, the closed arms, the designed airport and the backdrop ring. Made by `tools/roads_edge.mjs` from `tools/roads_edge_data.mjs` (the one place the edge is written down) |
| `roads/metro.json` | The Metro layer: one chain per line with levels, portals and stations. Made by `tools/roads_metro.mjs` |
| `roads/interchange_footprints.json`, `roads/interchange_check.json` | The true-scale footprint of each interchange, and the result of rules I1 to I6. `tools/roads_check_interchanges.mjs` |
| `roads/edge_plan.png`, `edge_today.png`, `edge_airport.png`, `metro_map.png`, `metro_map_centre.png`, `interchanges_before.png`, `interchanges_after.png` | The edge, Metro and interchange drawings |
| `roads/districts/<ID>.json`, `districts/roads_<ID>.png`, `districts/roads_<ID>_insets.png`, `roads/districts/<ID>_NOTES.md` | Step 2: the streets of one district, its sheet, its insets and its notes. Made by `tools/roads_district.mjs <ID> <n>` (section 20; the tables of batch 2b are in `tools/roads_district_2b.mjs`, those of batch 2c in `tools/roads_district_2c.mjs`, those of batch 2d in `tools/roads_district_2d.mjs`). Done, all twelve: PD, ST, CP, IT, KG, RL, SS, JP, RG, HM, AR, GG. Notes: `roads/districts/2B_NOTES.md`, `roads/districts/2C_NOTES.md`, `roads/districts/2D_NOTES.md` |
| `tools/roads_edge_fit.mjs` | Measures a man-made edge stretch against the real lines of the map data before it is fitted (section 17, point 3). It changes nothing |
| `roads/STEP1_NOTES.md`, `roads/EDGE_PLAN.md`, `roads/STEP1_DONE.md` | What step 1 did. The edge, interchange and Metro plan the owner approved. What was executed, every check result and the brief for step 2 |
| `roads/final_network.json`, `roads/FINAL_MAP.md`, `roads/drive_times.json`, `roads/GREY_TEST_BRIEF.md`, `roads/grey_fly_places.json` | Step 3, the stitch: THE FINAL ROAD MAP as one network (section 21), what it is and what is still open, the drive times measured on it, the brief for the grey drivable test and its fly mode places. Made by `tools/roads_stitch.mjs <n> [--build]`, `tools/roads_times.mjs <n>`, `tools/roads_final_draw.mjs <n>` and `tools/roads_final_doc.mjs`. `tools/roads_step3.mjs` holds what step 3 changes in the district tables |
| `roads/roads_final_overview.png`, `roads_final_nw.png`, `_ne`, `_sw`, `_se`, `roads/drive_times.png` | The final overview, its four quarters at twice the scale, and the drive times |
| `roads/ground.json`, `roads/reach_check.json`, `roads/reach_before.json`, `roads/road_ends.json`, `roads/reach_before.png`, `roads/reach_after.png`, `roads/reach_after_car.png`, `roads/reach_south.png`, `reach_southwest_lutyens.png`, `reach_east.png` | P2-215 (section 22): the ground between the roads, the reach check on a 25 m grid, every road end with what stands at it, and their drawings. Made by `tools/roads_ground.mjs` (the ground table: the one place the ground is written down) and `tools/roads_reach.mjs <n>` |
| `data/frame/osm/frame.osm.pbf` | OpenStreetMap for the whole frame (local only, pinned in `data/SOURCES.json` as `frame_osm`) |

To make everything again, from the repo root, in this order: `node harness/design/map/tools/roads_fetch_osm.mjs`, then `roads_warp.mjs`, `roads_main.mjs`, `roads_edge.mjs <n>`, `roads_metro.mjs <n>`, `roads_district.mjs <ID> <n>` for each district that has a table, `roads_check_places.mjs`, `roads_check_interchanges.mjs <n> --after`, `roads_draw_warp.mjs <n>`, `roads_draw.mjs <n>`. `<n>` is the draft number for the dashboard copies. Since step 3 the districts are built by `roads_stitch.mjs <n> --build`, which then stitches them; the full order is at the end of `roads/FINAL_MAP.md`.

Coordinates in every file: km from India Gate, x east, y north. Game metres are km times 1000, with z equal to minus y. Real positions use the bake's own projection (`tools/geo/projection.ts`).

## 1. Words

**Three kinds of ground.**

| Ground | Where | Scale |
|---|---|---|
| Core | The built pilot, and every real point within 3.0 km of India Gate. Also the Kashmere Gate strip up to the map edge and the few true-scale places just past the circle (Safdarjung's Tomb, Teen Murti, Talkatora, Nizamuddin station, Sarai Kale Khan) | True. No shift |
| Block | The footprint of a placed far block: AIIMS with INA, the Sarojini block, Hauz Khas, Mehrauli, Dhaula Kuan, the airport, Cyber City, Laxmi Nagar, the statue block | True inside. One shift for the whole block |
| Blended | Everything else inside the map edge | Squeezed. Mostly 0.3 to 0.75 of real length, 0.15 at the tightest |

**Three sources of a road.** Every road in the data carries one.

| Source | Meaning | On the maps |
|---|---|---|
| real | The OpenStreetMap line in core or block ground, moved by its block's shift and nothing else | Plain |
| blended | A real road in blended ground. Its line is re-drawn by the rules of section 7, or drawn by hand where no warped line fits. It keeps the real name | A violet glow under the line |
| invented | No real road stands behind the line | Magenta dashes, name in magenta italic |

**Status of a road.** open: in a walkable block, on foot and by vehicle. drive: drive-through. closed: it exists and you cannot use it (a set, a works barricade).

**Level.** 0 on the ground. 1 or 2 raised. Minus 1 below ground.

## 2. Data

- **Source.** OpenStreetMap, the Geofabrik extract of India's northern zone dated 2026-11-14, cut to the frame box 28.465 to 28.695 N, 77.055 to 77.305 E with osmium. Pins `frame_osm_zone` and `frame_osm` in `data/SOURCES.json`. Licence ODbL 1.0. Credit: © OpenStreetMap contributors.
- **Kept out of git.** Everything under `data/` except the pin list, as before.
- **The pilot's own pins do not change.** The pilot bake reads `pilot_osm` as before.
- **Fit at the pilot outline.** 63 frame roads meet the pilot outline. Each lands within 4 m of the baked road it continues. So the two data sets can be joined at the outline.
- OSM is the starting point, not the final word (`MAP_REPAIR.md`). Every drop, add and re-draw in this file is such an edit and is listed in the data.

## 3. The layout warp

One map carries every real point to its game point: roads, rail, Metro, water, land use, landmarks, and the ground. `roads/warp.json` holds it. Nothing else may place real data in the game.

**The rule.**

1. Core ground does not move.
2. Each placed group has a rigid footprint with one shift (game minus real). The footprint is the convex hull round the group's real anchor points plus a pad: 0.25 km for a block, 0.12 km for a single hand-placed point, 0.12 km for Laxmi Nagar (so Pushta Road stays on the river side of every Laxmi Nagar street). A pad shrinks where it would squeeze the ground beside it below 0.15.
3. The footprint corners, points every 200 m along the core edge and a ring of far points on the frame box are joined into one Delaunay triangle mesh in real space. Inside a triangle the map is affine. So each gap is squeezed evenly between the pieces it lies between.
4. A far ring point takes the mean shift of all groups weighted by 1 over distance cubed. The ground past the last block carries on with that block's shift. It is never drawn.
5. The mesh must not fold. `tools/roads_warp.mjs` fails if any triangle flips. Today: 39 groups, 391 points, 740 triangles, no flip, least scale 0.15, largest stretch 1.85.
6. **A piece may turn as well as shift (owner, 2026-11-16).** A true-scale piece can be turned about a pivot, a real point that still lands at pivot plus shift. Turning keeps the piece true scale. It is used where the real road through a piece points another way than the squeezed road on both sides. Today one piece turns: Mehmaanpur, 25 degrees, about the junction under its flyover. Three rules go with a turn. A turned piece draws its footprint squares along its own road, not along the map axes, so no side faces the squeeze square-on. A block beside it that would be swung onto a wall or another block keeps its shift and does not turn (Udaan City). The far ring leaves a turned piece out of its mean. Every check is run again after a turn. `warp.json` gives `rotDeg`, `pivot` and `gameFootprint` for such a group.

**Only a block footprint or the core makes a road rigid.** The small footprint of a single hand-placed point (the Ridge road points, the eleven statues, Malcha Mahal, the Mehmaanpur junction, the Shiv Murti) fixes where that place lands. Roads through it are still blended and still re-drawn.

**Where the shifts come from.** The anchors of `tools/world.mjs` (the signed layout). Seven hand-placed points take their real position from OpenStreetMap, not from the sketch: Malcha Mahal, the eleven statues, the statue block and four points along the Ridge road. Dropped from the sketch as controls: junction nodes that are not places (the bridge end, the IIT crossing, the Pushta crossing, the basti gate, the Bela basti, and others listed in the tool). The warp places those.

**Why not the ground model's warp.** `tools/extract_dem.mjs` uses inverse distance weighting. It folds in 390 of 48,289 cells and stretches up to 9.7 times. That is fine for a smoothed ground and cannot carry a road. A harmonic field was tried too: it piles the squeeze against small blocks and folds in 251 cells.

**What the bake must do.** Read `roads/warp.json`. Use it for every layer outside the pilot. Build the frame ground through the same warp (section 8).

## 4. Road classes

The class is the OSM class. The game kind, speed and least radius follow the connector table of `MAP_REPAIR.md`. Lane widths and the largest grade are the bake's class defaults (`tools/bake/roads/model.ts`).

| OSM class | Game kind | Lanes each way, default | Lane width, m | Design speed, km/h | Least curve radius, m | Largest grade | Footpath, m | Median |
|---|---|---|---|---|---|---|---|---|
| motorway | express | 3 | 3.5 | 80 | 230 | 5% | none | Always. Crash barrier |
| trunk | fast | 3 | 3.5 | 60 | 120 | 5% | none | Always |
| primary | fast | 3 one way, 2 two way | 3.5 | 50 | 80 | 5% | 2.0 | Always where OSM draws two lines |
| secondary | avenue | 2 | 3.3 | 40 | 50 | 6% | 2.0 | Where OSM draws two lines |
| tertiary | street | 1 | 3.3 | 30 | 25 | 7% | 1.8 | None |
| residential, unclassified | lane | 1 | 3.0 | 20 | 8 | 8% | none | None |
| living_street, service, pedestrian | gali | 1 | 3.5 to 4.0 | 10 | 3 | 8 to 10% | none | None |
| any `_link` | ramp | 1 | 3.5 | 30 | 18 | 8% | none | None |

- A `lanes` tag wins over the default when it is a whole number from 1 to 8.
- A divided road is two one-way lines, as OSM draws it. The data keeps both. The lane model pairs them.
- One cross section along a corridor: the rule of `MAP_REPAIR.md` stands.
- Hero roads keep their own spec files.

## 5. What is kept from real data

**In core and block ground** (true scale): the real line, moved by the block shift only.

- Step 1 keeps every motorway, trunk, primary, secondary and tertiary road and every ramp.
- Step 2 adds, block by block: named streets, the lanes a mission or an activity uses, landmark streets, famous lanes, and enough side lanes to make the block read as its type. A walkable block keeps every street that is 2.5 m wide or more. A lane under 2.5 m is kept only if it is named in the block sheet, is a shortcut of `STAGE3_PLAY.md` section 5, or joins two kept streets.
- Always kept, whatever the class: flyovers, underpasses, tunnels, bridges, level crossings, roundabouts, service lanes of a kept main road, and the forecourt roads of a station, a terminal or a landmark.

**In blended ground**: only corridors. A corridor is a real main road named in `main_network.json` `corridors`, with the OSM names it goes under and the real box its stretch lies in. Today there are 17: Aurobindo Marg (with its last bend past Qutub Minar), the Ring Road south arc, the Ring Road south of Sarai Kale Khan, the Barapullah, its Lodhi Colony ramp, NH-48, Sardar Patel Marg, the Upper Ridge Road, Mother Teresa Crescent, Panchkuian Road, Vikas Marg, the Nizamuddin bridge, the Geeta Colony bridge (closed), Mathura Road, the Outer Ring Road stub at the IIT flyover (closed), the Hauz Khas road.

- A corridor keeps both carriageways, its flyovers and its ramps.
- **Gap bridging.** A real road goes under many names (each flyover has its own). Where the named pieces leave a gap, the shortest way through other main roads between a loose end and any kept road is added, if it is no longer than 1.75 times the straight line plus 80 m and no longer than 2.6 km.
- **Ramps.** A chain of ramps is kept when it hangs on kept roads at two or more places. A ramp that leads to a dropped road is dropped with it.
- **Stitching.** A part that ends within 80 m of the main network is joined to it by a short straight piece (400 m inside one corridor). It is marked `stitch` in the data. Step 2 replaces each stitch with a proper junction.

**Rail and Metro.** Every main-line track (`railway=rail` without a service tag). The Metro lines of the design only: Yellow, Blue to Laxmi Nagar, Airport Express, Violet, the short underground stretch of the Pink Line, the Rapid Metro. Inside the pilot both come from the bake.

**Water and green.** Rivers, lakes, tanks, drains, forest, parks, army land and the airfield, carried through the warp (`frame_layers.json`).

## 6. What is dropped

| Dropped | Why | What stands there |
|---|---|---|
| Every road in blended ground that is not a corridor | The gaps are backdrop. The design gives each gap one beat, not a street grid | Backdrop shells. A side-road closure where a beat needs one (section 10) |
| Cross streets where a block's own street leaves the block | The block ends there | The stub is cut back to its last junction if that is within 300 m. Else it ends at a closure |
| Islands under 1.5 km that touch nothing | Left over by a cut | Nothing. A block's own streets are never dropped as an island |
| Real main roads the design has cut: the Ring Road east of AIIMS, the Outer Ring Road, Abdul Gaffar Khan Marg (the Mehrauli to airport link), Nelson Mandela Marg, Rao Tula Ram Marg, Africa Avenue, Shanti Path, Cariappa Marg, the Dwarka Expressway and its airport tunnel | Stage 1 sections 11 and 12 | Colony gates, walls, the closures of the list |
| The new elevated expressway on the east bank (Delhi to Dehradun) | It is not in the design and it sits on top of Pushta Road | Pushta Road as one plain bund road |
| The arm of the Barapullah across the river | The design ends it at Sarai Kale Khan | Its ramps down to the Ring Road |
| Roads to Terminals 1 and 2 | The airport block is Terminal 3 | Airfield |
| Civil Lines north-west of ISBT, the east bank north of the Loha Pul | Gaps G18 and G19 | Backdrop |
| Metro: Red, Magenta, Green, the long elevated Pink Line, the Noida branch of the Blue Line, the rapid rail | Stage 1 section 4 | Nothing. See the open issues for the Red Line viaduct at Kashmere Gate |

Every drop of a motorway, trunk or primary road in blended ground is listed in `main_network.json` `droppedMajor` with its length, so nothing important is lost without a line in a file.

## 7. Blending: roads in squeezed ground

The squeeze shortens a road and sharpens its bends. A bend squeezed to 0.3 along its length is about ten times sharper. So a warped line is never used as it lands.

**Re-drawing a corridor.**

1. Carry the real line through the warp.
2. Resample it every 20 m.
3. Smooth it. Each point moves toward the middle of its two neighbours. The step is 0.5 where the curve is tighter than 1.15 times the class radius. Elsewhere it is 0.5 where the ground scale is under 0.5, and 0.05 plus 0.6 times (1 minus scale) above that. 1,400 passes. A ramp uses 0.02, so its loop keeps its shape.
4. A junction node moves with the pair of roads that runs straight on through it (the two arms within 37 degrees of a straight line). Every other arm follows the node.
5. Nothing in core or block ground moves. Nothing at the pilot outline or the map edge moves.

**Handover (the 3 km circle, a block edge, the pilot outline).** Where a blended road runs on from a rigid road, its first points are pulled onto the straight-on line of the rigid road. So the road leaves true-scale ground with no kink and bends only after it. This is the whole rule for the 3 km and 8 km handovers: there is no line on the ground where the map changes scale, only a road that runs straight out of the true part and then takes a wider, calmer curve than the real one.

**Eased handover (2026-11-16, batch 2b).** The pull onto the straight-on line does not stop at the first point. On a main line it fades over 150 m of road, from full weight at the fixed end to nothing. So the road leaves the fixed piece straight and takes its turn as one long curve. A ramp keeps the old rule. This took the tight curves from 21 to 15.

**Curves.** After re-drawing, no curve may be tighter than 0.9 times the class radius of section 4. A piece split at a plain bridge is checked part by part. Today 15 pieces fail (`districts/2B_NOTES.md` section 3). A road that fails is listed (`radiusOk: false`) and fixed by hand in step 3. Today 13 pieces fail: short pieces of NH-48, Mathura Road, the Barapullah and Panchkuian Road, and four ramps of the closed Geeta Colony bridge.

**Junction spacing in blended ground.**

| Road | Least spacing between two junctions | Most side closures per km, each side |
|---|---|---|
| express | 600 m | 0 |
| fast | 300 m | 2 |
| avenue | 200 m | 3 |
| street | 100 m | 5 |

Where the squeeze brings two real junctions closer than this, the lesser road is dropped. Of two equal roads the one that does not join a block is dropped. Step 1 keeps only corridors and their ramps in blended ground, so this table binds step 2 (side closures) and step 3 (the stitch).

**No squeezed shapes.** A roundabout, a cloverleaf or a set of ramps is never drawn squeezed. It is either inside a block footprint (true scale: AIIMS, Dhaula Kuan, Cyber City, Terminal 3) or it is rebuilt at its least true size by the structure rule below.

**Structures in blended ground.** A flyover, bridge or underpass keeps its real length if the gap has room. Else it is rebuilt at its least length: span plus two ramps, each ramp as long as the height divided by the largest grade. Example: 7 m over a road at 6% needs 117 m each side. A structure is never shorter than that, whatever the warp says. Step 1 draws structures as the warp and the smoothing leave them. Step 3 checks each one against this rule.

**Two carriageways: one centre line (2026-11-16, the tool job of step 2).** In squeezed ground a divided road is re-drawn as one line, not two.

1. Each point of a one-way carriageway finds the carriageway of the same road that runs the other way, on the warped line, before any re-drawing. The pair must be mutual. No other line of the road may lie between the two: an outer service road, or the outer pair of a four-line road, is not a pair.
2. The mid points make one centre line per divided stretch. Only the centre line is re-drawn, by steps 2 to 5 above.
3. Both carriageways are set off the centre line by half the real spacing, and never by less than the class spacing: (lanes times lane width plus the median) divided by two. The median is 3 m on an expressway or a fast road and 1.5 m on an avenue or a street. Within 80 m of true-scale ground the spacing eases back to the real one. At a merge it eases to nothing.
4. Every other line of the same road beside the pair rides with it, pushed out by as much as the carriageway on its side: service roads, the outer pair, and a ramp while it runs within 30 m.
5. A junction on such a line rides with it. Side roads and ramps follow the junction.
6. Where one carriageway, or a ramp nose beside it, stands on fixed ground, the centre line is held there at the real spacing. Nothing in true-scale ground moves.
7. The centre lines are written to `main_network.json` `centreLines` for the lane model.

Check: no two pieces of the network cross at one level without a junction. 0 today, in the whole network.

**Drawn by hand.** Where no warped line fits, the road is drawn from the signed sketch (`tools/design_geo.mjs`), smoothed, and its ends snapped to the network within 350 m. Each carries its reason in the data. Today: MG Road, Pushta Road (two halves), the Airport road (all blended: a real road on our own line), and the Mandir Marg link, Bistdari Road and the airside Perimeter road (invented). Since batch 2d the Airport road ends at the fork of the Terminal 3 forecourt, where the real arrivals road takes it on, and MG Road ends on the hand-drawn NH-48 at IFFCO Chowk (`endOnHand`): a hand-drawn road may end on another hand-drawn road at a T junction.

## 8. Heights

- **The ground** is the one ground model of Stage 1 section 8: one source, bare earth, one 90 m smoothing, 25 m grid. Structures are not ground.
- **One warp.** The ground of the frame must be made through `roads/warp.json`, not through the old warp in `tools/extract_dem.mjs`. Then a road sits on the ground that really lies under it. Inside the pilot nothing changes. This is a change to the heights task and is listed in the open issues.
- **Every road** takes its height from the ground at its game position, then the elevation solve (EL1) smooths it along the road. A road in blended ground is solved as a connector: fixed heights at both ends, grade inside the class limit.
- **Level and structure** say which road is above. They never set a height. `structure.heightM` in the data is a design value until the solve: flyover +7 m, a second level +14 m, the Barapullah +10 m, a river bridge +9 m, an underpass -6 m. Stage 1 section 8 lists the named ones.
- **Limits** (Stage 1): grade up to 6% on main roads, 8% on ramps, 12% in lanes. Clear height 5.5 m over a road, 6.5 m over rail, 5 m inside a tunnel. No step over 0.15 m where a frame road meets a pilot road.
- **Bunds.** The Ring Road and Pushta Road ride river bunds. A bund is a road structure on the one ground, 3 to 5 m high, with the road on its crest.
- `groundM` in the data is the signed ground (`base/frame_dem.json`) at both ends of each road, for reading only.
- **Which kind a grade limit reads (P2-192).** A grade is judged segment by segment: a small road (residential, service, a lane) is a lane, 12%; a link, or a segment that stands on a structure (fill, deck, cut, tunnel: the ramp of a flyover or an underpass), is a ramp, 8%; every other segment is a main road at grade, 6%. `harness/reports/greytest/heights.json` lists every stretch over its limit.
- **Underpasses under railway bridges (P2-192).** A road under a railway bridge stays at grade and the rail stands on its embankment (P2-190), except at the underpasses the design keeps: `harness/data/designed_underpasses.json` (Minto Bridge, Tilak Bridge, SPM Marg). There the bridge is low and the road dips by the design depth in a cut with walls, with 5.5 m of headroom. An underpass is added to that list, never to the bake.
- **A junction where a tunnel begins is under the roof (P2-192).** A junction on a lowered level with an arm that is roofed where it meets the junction has a ceiling, walls on its free edges and a headwall across every arm that is open to the sky. The ground runs over it.
- **No road face under the ground (P2-192).** The count of road faces more than 5 cm under the ground with no roof over them is 0 in every tile of the frame and the pilot (gate `FRAME-18.road_under_ground`). Where a frame road starts on a pilot road end, the ground of each bake goes down under the road of the other; a road never moves for the ground.
- **A join never moves (P2-192).** A frame road that starts on a built pilot road end keeps that end's height; a clear height that cannot be met beside a join is given up and listed in `heights.json`, not bought with a step.
- **Rail in the solve (P2-192).** The railway lines of `main_network.json` are in the frame's elevation solve: 6.5 m and the deck over a line, the bridge level of `railBridgeLevel` over a road.
- **No gap in the ground inside the edge (P2-192).** Every point inside the map edge has a drawn face and a collider under it: the count of points of a 0.5 m grid with neither is 0 over the whole tile set, frame and pilot (gate `FRAME-19.ground_gaps`; a face within 5 cm counts). A tile square inside the edge with no tile counts too.
- **The frame outline is a simple ring (P2-192).** The ground is cut along the map edge grown by 150 m. That ring is a true offset of the edge and never crosses itself or comes within 10 m of itself (gate `FRAME-01.outline_simple`): where it doubled back, the ground had a crack.
- **Every lowered or raised road edge has its face (P2-192).** Where the ground stands at its own height beside a road that is not at grade (a dip, a ramp on fill), a wall or a fill face closes the step on every free edge: on the two outer borders of a strip, and also round a junction that lies inside the dip and on a strip side a neighbouring piece shares a vertex with (`tools/bake/mesh/freewalls.ts`). No step is left that shows the underside of the ground. An edge across the end of a strip or along the mouth of a junction's arm is never walled: the road goes on there. A dead end of the lane model is the exception: nothing goes on, so a dead end in a cut or on fill gets its end wall (P2-231, the basement ramps at Connaught Place). `node tools/bake/report/seams.mjs <x> <z>` counts the steps left at a place.
- **No see-through seam in the tile set (P2-231).** On a 0.25 m grid of the lowest surface of every tile, frame and pilot, two neighbouring points 0.3 m or more apart in height have a face between them (under a roof: up to the roof). The count is in `frame_bake.json` (`seams`, with the places and their classes) and gate `FRAME-20.seams` fails the frame bake when it passes the count recorded in `harness/data/seam_baseline.json`. The target is 0; every mend lowers the recorded count. `node tools/bake/report/seamscan.mjs` prints it for any tile folder.
- **A double-deck bridge keeps its two decks (P2-231).** Where the railway runs over the road on one bridge (Loha Pul), the rail stands on the upper deck with 7 m or more from the road deck to the rail top (`harness/data/designed_underpasses.json` `upperDecks`), every bridge line of the place at one level, and no rail bridge end wall stands in a road or where the line is cut at a stage outline.
- **No way off the world (P2-241).** Along the map edge line, every point where a car or a walker stands (the ground, a road, a kerb, a railbed on an embankment, on the line or, where the line has none, 1.5 m inside it) has a wall of the edge layer or the barrier of a crossing road across it, from under that surface to at least 1 m over it. The edge wall stands its full height over the highest such face that is not a road's, up to 3 m over the ground. The count of open points (2 m apart) is in `edge_reach.json` and `frame_bake.json` (`edgeLeaks`) and gate `FRAME-23.edge_leaks` fails the frame bake when it is over 0.

## 9. Tiers and roads

| Tier | Roads that exist | Roads that are open |
|---|---|---|
| Walkable block (A) | Every kept street of section 5, plus invented lanes by section 11 | All of them, on foot and by vehicle |
| Mission set (S) | The streets and paths its mission needs | None in free roam. A wall, a gate or a guard on every way in |
| Hero strip (H) | Its main road and service lanes | The main road. Side lanes closed |
| Drive-through (B) | Motorway to tertiary in true-scale ground. Corridors only in blended ground | All of them |
| Backdrop (C) | None | None. Lights may move on a road you cannot reach |

Tier is a floor. A block can be raised later in the block sheet. Its streets then follow the walkable row.

## 10. Closures

Nothing ends in a bare stub. Every road end is one of these.

**At the map edge: an exit, never a barricade.** Four main roads reach the edge, each at a manned state border (section 17): X1 the Gurugram toll plaza on NH-48, X2 the Badarpur border post on Mathura Road, X3 the Ghazipur naka on NH-9, X4 the GT Road naka on the Ring Road north. The 14 closures of Stage 1 section 11 are replaced by these four exits and the 11 closed side arms of `roads/edge.json`.

**A road may also end where it arrives.** A terminal forecourt (Terminal 3), or a walkable block whose own streets take the road on in step 2 (the Hauz Khas road at the village, Vikas Marg at the east end of Laxmi Nagar). `main_network.json` lists these ends as `destinations`.

**Everything else is cut back (rule I6, section 16).** A piece of road with a loose end is removed back to its last junction, again and again, until no loose end is left. `tools/roads_main.mjs` does this on every build and prints what it cut.

**Inside the map: a side road closed the Delhi way.** One of: colony gate with a guard hut, compound wall, parked tempo or water tanker, water board trench, police barricade, a temple or a transformer built in the road, a gate with a height bar. Pick by the zone it leads into:

| Leads into | Closure |
|---|---|
| Government flats, plotted colonies | Colony gate, shut at night, a guard by day |
| Lutyens bungalows, embassies | Security post and boom |
| Army land | White wall, sentry, "no entry" |
| Old city, urban village | The lane narrows past a handcart or a parked tempo. A gate at the mohalla mouth |
| Farm belt | High wall and locked gate |
| Forest | Forest gate and rock |
| Works | Barricade with its reason on a board |

A closure sits 15 to 40 m up the side road, so the main road keeps its junction mouth and the player reads a street that goes on.

## 11. Invented roads and streets

Every invented road is labelled `invented` in the data, drawn in magenta dashes, named in magenta italic, and has a line saying why. A real road on a new line is `blended`, not invented, and keeps its real name.

**When to invent.** Only where one of these holds:

1. A block needs lanes and the map data has none, or has them as a tangle (bastis, the Khadar tracks, the forest).
2. A real street was dropped by the squeeze and a block now has one way in. Every walkable block needs two ways in for a vehicle and three on foot.
3. A mission, a chase loop or a shortcut of Stage 3 needs a link that is not there.
4. The design moved a place and its real approach did not follow (the Mandir Marg link).

**How: Delhi patterns.** An invented street copies the pattern of its zone. Widths are wall to wall.

| Pattern | Width | Rules |
|---|---|---|
| Old city gali | 1.8 to 3 m | Never straight for more than 40 m. It jogs 1 to 2 m at each plot line. One in four ends dead at a haveli door or a well. Crossings are T shaped, staggered by 5 to 15 m. No footpath |
| Kucha and katra | 2.5 to 4 m lane into a court 12 to 25 m across | One gate. The court is the dead end |
| Bazaar street | 6 to 9 m | Bends gently (radius 60 m or more). Opens into a chowk every 150 to 250 m |
| Chowk | 18 to 35 m across | Three to five mouths, never square to each other. A tree, a well, a shrine or a transformer in the middle |
| Urban village lane | 2 to 3 m | A ring lane round the village and crooked spokes to a centre. Built up four floors |
| Colony street | 9 m (the "30 foot road"), 12 m and 18 m | A grid with T ends at the colony wall. A back lane of 3 to 4.5 m behind each row of plots |
| Mixed midrise lane (Laxmi Nagar) | 3 to 6 m | Straight, numbered, 40 to 60 m apart, off a market road of 12 to 18 m |
| Service lane | 5.5 to 7 m beside a main road, behind a verge of 1.5 to 3 m | Runs the length of a market or hospital front. Joins the main road only at gaps 150 m or more apart |
| U-turn gap | A break of 12 to 18 m in the median | Every 400 to 800 m on a divided main road, and before every closure. Never within 80 m of a junction |
| Lutyens avenue | 7 to 10.5 m each way, in 18 to 36 m between hedges | Straight between roundabouts 400 to 600 m apart. Roundabout islands 45 to 90 m across |
| Farm lane | 4 to 6 m between walls | Dead straight, then a right angle. Ends at a gate |
| Forest road | 7 m, no kerb | Follows the contour. Curves of 80 to 200 m |
| Bund track | 3 to 4 m of earth | On the crest or at the toe of the bund |

**Limits.** An invented street never crosses a real main road at a new junction within the spacing of section 7. It never takes a real name (naming rule, `MAP_DESIGN.md`). It never changes a hero road or a landmark street.

## 12. Rail and Metro

- A track in blended ground is re-drawn like a road: least curve 300 m for rail, 200 m for the Metro.
- No level crossing on the main line. The two crossings of the design (Chhota Phatak, Yard Phatak) are the only ones.
- A road crosses rail by a bridge or an underpass. Where the squeeze shortens one, the structure rule of section 7 holds.
- The Metro viaduct beside MG Road is drawn by hand beside the hand-drawn road, 30 to 100 m off it.
- Underground Metro needs no track. Its line is kept for the gates and the minimap.

## 13. Building zones

Each block of the block sheet names its building type. The zone map follows the roads, not the tile lines.

1. **A zone is bounded by roads.** Take the block's rectangle. Move each side to the nearest of: a kept road centreline, a wall line of a landmark, a water edge or the map edge, within 125 m. That shape is the zone. The tile ids in the block sheet do not change.
2. **Ground between blocks** takes the zone of its gap (Stage 1 section 11): backdrop city of the kind named there, forest, army land, compound, airfield, farm belt, river land.
3. **Frontage first.** Along a drive-through road the zone type is set per side for a depth of 40 m (one plot). Behind that depth is backdrop of the same type.
4. **Blend belts.** No hard line. Two zones meet across a belt:

| Between | Belt |
|---|---|
| Two zones on one street front | 100 m along the street |
| Two districts | 150 m |
| The pairs Stage 2 calls out (CP to Lutyens) | 250 m |
| Across a road 30 m wide or more, a rail line, water or a wall | 0 m. The road is the seam. Each side still blends along its own front |

5. **Inside a belt** the weights of height, plot width, palette and props run from one zone to the other in a straight line with distance. A building is drawn from one zone or the other by a seeded pick with that weight. It is never a mix of two kits.
6. **In squeezed ground** the belt is measured in game metres.
7. Step 2 draws the zones and belts on every district sheet.

## 14. Names

The naming rule of `MAP_DESIGN.md` stands. For roads: a real main road keeps its real name, also when it is re-drawn. Game names used on the maps for corridors: NH-48 (the Delhi to Gurugram expressway), Ring Road (Mahatma Gandhi Marg), Barapullah elevated road, Upper Ridge Road (Vande Mataram Marg), MG Road, Pushta Road, Nizamuddin bridge. Invented streets take invented Delhi names by the same rule.

## 15. Checks

The road map passes when all of these hold. Each is a number a script prints.

| Check | Rule | Tool |
|---|---|---|
| The warp does not fold | 0 flipped triangles. Least scale 0.15 or more | `roads_warp.mjs` |
| Anchors land | Every anchor within 1 m of its game position, forward and back | `roads_warp.mjs` |
| Pilot joins | Every frame road at the pilot outline within 15 m of a baked road | `roads_main.mjs` |
| One network | Every open road is joined to the pilot | `roads_check_places.mjs` |
| Curves | No piece tighter than 0.9 times its class radius, or it is listed | `roads_main.mjs` |
| Ends | Every road end is a junction, a pilot join or a closure | `roads_main.mjs` (`loose`) |
| Places | Every landmark, block, name, gate, station, crossing, structure and closure of the design is listed with its nearest road | `roads_check_places.mjs` |
| Drops | Every dropped motorway, trunk and primary road in blended ground is listed | `roads_main.mjs` (`droppedMajor`) |
| Labels | Every road has a source. Every invented road has a reason | `main_network.json` |
| No crossing at one level | No two pieces cross at one level without a junction, anywhere | `roads_main.mjs` (`stats.sameLevelCrossings`, `flatCrossings`: the whole network), `roads_check_interchanges.mjs` (I4, near interchanges) |
| District streets | Per district file: no place miss, no street end in nothing, one network, two ways in for a vehicle and three on foot for every walkable block (or a listed exception). Outside the pilot also: 0 crossings at one level with no junction among what the district adds, 0 new junctions inside an interchange footprint, 0 streets on a raised or sunk piece, 0 new junctions closer than the spacing of section 7 | `roads_district.mjs`, summed in `roads_check_places.mjs` |
| Places, with the districts | A place the main roads do not reach counts as reached when the streets of its district file reach it (`reachedBy` says so) | `roads_check_places.mjs` |

Limits a place must meet to count as reached: a block, 150 m from its rectangle (300 m for a set). A hero landmark, 350 m. Other landmarks, 450 m. A Metro gate or a station you can enter, 250 m. A skyline landmark must not be in reach.

---

# Rules of the edge round (2026-11-16)

Sections 16 to 19 were written with `EDGE_PLAN.md`, approved by the owner on 2026-11-16 and executed the same day. They are binding. What the checks say today is in `STEP1_DONE.md`.

## 16. Interchanges

An interchange is any place where ramps meet a raised or sunk road: a cloverleaf, a flyover with slip roads, a bridge head. A flat junction with slip lanes (nothing raised, nothing sunk) is not one: its slips are re-drawn with its roads, and it is tested on I2 to I6 only.

| Rule | In words | Test |
|---|---|---|
| I1 Whole, at true scale | Every interchange has its own footprint in the warp (`roads/interchange_footprints.json`): the hull of its ramps and flyovers in the map data plus 60 m, moved by one shift (its block's shift if it touches a block, no shift beside the core, else the warp's own value at its centre). No part of an interchange is re-drawn | 0 km of its ramps and flyovers re-drawn (ground within 3% of true scale) |
| I2 Every slip road joins at both ends | No ramp ends loose | 0 loose ramp ends |
| I3 No squashed loop | Inside a footprint the map data is used as it is: nothing is smoothed or re-drawn. A ramp outside one is never tighter than 16 m and is never a loop | 0 re-drawn loops. 0 re-drawn ramps under 16 m |
| I4 No crossing at one level where there is a flyover | Two roads that cross without a junction are on different levels. The two sides of a divided road never cross each other | 0 crossings of two roads at one level with no junction |
| I5 The drawing shows the levels | A raised road has a black edge and breaks the road under it. A sunk road is dashed. Ramps have their own colour with a dark edge. Each structure carries its height. A main line is coloured by its game kind (section 4), not by the map data's tag. Every district sheet has an inset of each of its interchanges at 600 px per km or more | Read on the sheet |
| I6 No arm ends as a stub (owner, 2026-11-16) | Every arm of an interchange either runs on as a road you can drive to a real junction, or it is removed with the ramps that serve only it. No ramp and no flyover ends in open ground. A closure stands at a junction, never mid-road | 0 loose ends on any piece in or beside an interchange. An end at the pilot, at an exit, at a destination (section 10) or where a hand-drawn road starts is not loose |

- **If it does not fit.** `tools/roads_warp.mjs` drops a footprint the warp cannot hold (a fold, or ground beside it under 0.15) and prints why. The owner then decides that one: shown first, case by case (owner, 2026-11-16). The choices are: move a block outward on its bearing, or cut the interchange to a plain flyover or a plain junction. A real flyover is never drawn smaller than it is.
- **How I6 was applied.** AIIMS: the Ring Road runs on east to the South Extension junction and turns north up Bhishma Pitamah Marg to Lodhi Road. Dhaula Kuan: the north-west Ring Road arm and its ramps are removed (four arms). The IIT crossing: the Outer Ring Road deck and its slips are removed (a plain stretch of Aurobindo Marg). The Barapullah: ends at its last ramp.
- **Slips in squeezed ground.** Service slips beside a main road in ground squeezed below half scale are not kept unless they belong to a footprint. An unnamed one-way stretch under 250 m counts as a slip only in ground at half scale or more.
- **Twin carriageways: done (2026-11-16).** One centre line per divided road, both carriageways set off it (section 7). I4 is 0.
- **Decided by the owner, 2026-11-16, for the three that did not fit.** The Aurobindo Marg flyover north of INA is a plain bridge over the ring railway, 250 m, +7 m, no slips. The Bhikaji Cama Place deck is removed: the Ring Road runs flat. The two south ramps of Dhaula Kuan are removed. Their footprints are in `interchange_footprints.json` `removed`.
- **The Mehmaanpur flyover: decided and done (owner, 2026-11-16).** A plain flyover, 400 m, +8 m, over the airport road junction, with its two slips. It has its own footprint and passes I1.
- **A true-scale piece may turn** (section 3, point 6). The Mehmaanpur piece is turned 25 degrees, and NH-48 no longer kinks there.
- **A shut bridge is drawn whole.** The ISBT bridge to Shastri Park is a closed corridor: its decks run to the map edge and its closure stands at its mouth. Its far end at the edge is listed with the closed arm.
- **The pilot.** Its interchanges are baked at true scale and are not in `main_network.json`.
- **Check.** `tools/roads_check_interchanges.mjs <n> --after` finds the interchanges, tests I1 to I4 and I6, writes `roads/interchange_check.json` and draws every failure with the real layout beside it. Run it after every network build.

## 17. The edge

1. **The edge follows something real.** Each stretch names the feature that forms it. The player meets that feature before the edge.
2. **Rounded is for natural edges only**: river banks, forest, scrub. The line follows the real bank or tree line, eased.
3. **A man-made edge is straight**: straight runs, real corners, gates. This covers the airport wall, cantonment and colony walls, rail yards, rail and road embankments, bunds, drains, toll plazas and works at an interchange. It is never smoothed. In step 2 each such stretch is fitted to its real line (15 m at most from it) when its district is drawn.
4. **The airport is designed, not copied (owner, 2026-11-16).** The real airport is the reference for the runway headings, the terminal and the approach road. The boundary is a simple clean shape: four long straight sides and one bend, 5 corners, 9.2 km round. A 3 m wall, a light every 50 m, a watch tower every 500 m. Four runways on the real headings (285, 285, 272 and 271 degrees), all pointing west, out of the city. A perimeter road 90 m inside the wall. The wall's city side stands 300 m west of NH-48. Data: `AIRPORT` in `tools/roads_edge_data.mjs`.
5. **How far out.** 150 to 400 m beyond the last road a player can use, on the far side of the feature. An enclosure (the airport) is the exception: its edge is its wall.
6. **No main road runs into a barricade.** A main road turns back before the edge (its own main line bends into another kept road: loops L1 to L7 of `roads/edge.json`), or it leaves through an exit.
7. **An exit** is a manned state border: traffic flows through, the player is turned back by a rule that fits his life (the border is the fail line of a chase), and a U-turn gap with a painted line stands 60 to 100 m before it. There are four.
8. **A closure** may stand only on a side arm at a junction (a ramp, a bridge mouth, a side road), 15 to 40 m up the arm. There are 11. Works are used on six arms at most, and no two within sight of each other.
9. **Checks.** Every block is inside the edge. Every road that reaches the edge is an exit or a listed closed arm (0 unlisted). No loose end anywhere. Data: `roads/edge.json`. Tools: `tools/roads_edge.mjs`, `tools/roads_main.mjs`.

## 18. Metro and rail lines

| Rule | In words | Test |
|---|---|---|
| M1 Unbroken | Each Metro and rail line is one chain inside the map, the pilot included. It does not end, break or jump | One chain per line. No step over 60 m that is not track in the map data |
| M2 It ends only at a real end | A line ends at its real terminus station or runs out through the edge. A gates-only line (the Pink Line) ends at its gates and has no track | Each end is one or the other |
| M3 Real levels | Underground, at grade or elevated on every stretch as the real line is, from the tunnel and bridge tags of the map data. A portal wherever the level changes. Heights are design values until the elevation solve | Level per stretch equals the map data |
| M4 Nothing above ground beyond the edge | Between its first and last point in the map a line may pass beyond the edge only underground | 0 km above ground beyond the edge |
| M5 Stations on the line | Every station of the design sits on its line, at the station of the map data where there is one, under its game name | Each within 60 m of its line |
| M6 Its colour | Each line is drawn in its real colour, end to end, on every map. Elevated: solid with a dark edge. At grade: solid with a white centre. Underground: dashed | Read on the map |
| M7 The edge is a real exit | A viaduct leaves over roofs into haze. A tunnel carries on. A railway leaves in a cutting, behind a wall or over a bridge | Each line end names the edge stretch it crosses |

- A line is taken from the map data for the whole frame, the pilot included, and carried through the warp. In blended ground it is re-drawn by section 12.
- **The Yellow Line south of Hauz Khas follows the signed sketch, not the map data (decided by the owner, 2026-11-16).** The real line runs on south to Saket and reaches its Qutub Minar station 1.3 km south of the minar. In the game that is the bottom edge of the map. So the real line is kept to Hauz Khas station. From there: a tunnel west, a portal, then the viaduct past the design's Qutub Minar station and beside MG Road to Mall Mile, IFFCO Chowk and out over Gurugram.
- The Metro is not in `main_network.json`. Check and data: `tools/roads_metro.mjs`, `roads/metro.json`.

## 19. The backdrop ring (owner, 2026-11-16)

The city has a boundary, and it must never look like one: not from the ground, not from a flyover, not from the air.

1. **What it is.** A band beyond the playable edge, all the way round, filled with low-detail city, skyline and lights, hills, the river and haze. Nobody walks or drives in it.
2. **How wide.** 3 km everywhere. 5 km where the view is open: along the river and the east bund, and beyond the Gurugram toll. 10 km in a wedge west of each runway (12 degrees either side of the runway heading): the climb-out corridor. Data: `RING` in `tools/roads_edge_data.mjs`, drawn on `edge_plan.png`.
3. **What fills it**, from the real map data of the frame and its warp, so it joins the playable city without a seam:
   - 0 to 600 m: the real blocks continue as merged low-detail shells, one mesh per 250 m tile, with lit windows at night. Roads are painted on the ground. No collision, no props, no people.
   - 600 m to 3 km: block massing as boxes by area type, drawn as impostor cards beyond 1.5 km. Road lights as sprites. One ground colour map (built up, green, water, sand).
   - The rim: a skyline ring of silhouettes on a cylinder at 3 to 5 km: towers of Gurugram and Noida, the power station chimneys, the Aravalli ridge, the river running on to the horizon. Haze, and the night glow of the city, close it.
4. **Cost.** One draw call per ring tile for shells, one for all impostors, one for the skyline, one for lights. It is streamed like the far tiles of the map. Budget: under 5% of the frame time of a city view. The numbers are set and measured in the tile and far-view work of the architecture (`TECH.md`), not here.
5. **What is seen from where.** On the ground a wall, an embankment or trees end the view 100 to 300 m out: only the first band and the skyline are seen. From a flyover or a bridge, 1 to 2 km: shells and massing. From a roof or a tower, 3 to 5 km: all of it. From the air: the whole ring, with the rim always in haze.
6. **Each edge stretch names its backdrop.** River: the far bank, sand bars and the next bridge. Forest and scrub: tree canopy, then roofs. Walls and rail: roofs, water tanks and masts over the wall. The east bund: the roofs of east Delhi below the road, to the Noida towers. A toll: the highway running on with moving light sprites. The airport: the far runway lights and the fields beyond.
7. **Flight.** Take-off is always westward, along a climb-out corridor, so an aircraft is over backdrop within seconds and never meets a wall. The air boundary is 1 km inside the outer rim of the ring (9 km out in the corridor). There the controller orders a turn back, then the autopilot turns the aircraft. It is never a wall. Over Lutyens Delhi the real no-fly zone applies. A helicopter keeps to the map and the first 2 km of the ring.
8. **Open technical point.** The far end of a climb-out is 19 km from India Gate. Positions that far need a floating origin. This goes to the architecture notes when a flight mission is planned.
9. **Check.** No view from a playable place, at eye height or from any flyover, shows the end of the world: every edge stretch has a far-view shot in the look proof set once its district is built.

## 20. District streets inside the built pilot (step 2, from batch 2a)

A district that lies inside the pilot takes its streets from the baked graph. The bake is not changed. `tools/roads_district.mjs` writes what the design makes of each baked piece, by the bake's edge ids, and the little it adds.

1. **Status.** A main road or a street (secondary, tertiary and up) is open in a walkable block and drive-through elsewhere. Every other piece is open inside a walkable block, a set inside a mission set, and backdrop elsewhere. A street the design names is open from end to end, whatever block it runs through.
2. **Backdrop lanes** exist and are closed at their mouths (section 10): a gate at the mohalla mouth for a lane of 3 m or more, a handcart and a water drum where a narrower one starts. The closure stands at the junction with an open street.
3. **One network.** A backdrop lane that joins two open streets is opened (section 5). An open piece that no such lane reaches goes back to backdrop.
4. **Pattern and access.** By class and width: main road, street, bazaar street, lane (3 m and more), gali (under 3 m, and living streets, pedestrian and service ways). The design's own streets carry their pattern in the district table. Access follows the pattern (`<ID>.json` `accessByPattern`): galis on foot and two-wheelers.
5. **Dead ends.** A dead end of the map data is the old city pattern and stays: it ends at a haveli door, a court gate, a well or a shrine. A dead-end piece under 12 m is a stub and is cut back. A main road or a street may never end dead.
6. **Names.** A baked street takes a game name only from the signed list (`MAP_DESIGN.md`) or because it is a real main road. Every other lane has no name in the game. Its real name stays in the data for reference.
7. **Added streets** are invented, labelled, carry a reason, and join at a new lane mouth on a lane or a bazaar street. Never on a main road mid-block, never inside an interchange footprint. Each is an add patch for the bake.
8. **The roof layer** is a line with its stairs and its gaps. It is not a road. Each gap names how it is crossed: a jump up to 2.6 m, a plank up to 4.6 m, an arch above that (an add patch).
9. **Conflicts with the bake are listed, never fixed here** (`<ID>.json` `conflictsWithTheBake`).
10. **A second source outside the pilot (batch 2b).** The part of a district outside the pilot outline, in true-scale ground, takes its streets from the frame map data through the warp. A frame street joins the baked graph where it crosses the outline, at the baked node it continues (within 15 m today). Widths are class defaults. Main roads there are also in `main_network.json`, which is the record for them. Squeezed ground is not covered by this source: it needs corridors and invented streets (batch 2c).
11. **Foot layers.** What is over and under the street is a line or a ring with its level, its ways up and down and what it crosses: foot bridges, colonnade walks, roof terraces, foot subways, underground markets and halls, bank tracks. They are not roads. A layer taken from the bake names the baked feature. A layer the bake does not have is an add patch.
12. **A named path.** A lane of the design that runs over unnamed pieces of the bake is given as a list of points. The shortest way through them on lanes takes the game name.
13. **A U-turn gap** cuts both carriageways and joins them by a short two-way piece. It stands 80 m or more from any junction. It is an add patch.
14. **Forecourts.** The service ways of a station forecourt or a stadium approach are forecourt roads: open, all vehicles at walking pace.
15. **Zones follow streets.** A side of a block's rectangle moves onto the nearest kept street within 125 m that runs within 30 degrees of it. The block's own spine never bounds it.
16. **A listed exception** to the ways-in rule is allowed for quiet ground that is on foot inside (a memorial). It is named in the district file with its reason.
17. **Edge stretches** of a district are checked against the map data before they are fitted. A stretch that follows no real line is reported, not bent (`districts/2B_NOTES.md` section 4).
18. **A district that lies mostly outside the pilot (batch 2c) has three sources.** The table says `net: true`. Main roads, streets and ramps are the pieces of `main_network.json`, as they are. The district never re-draws a main road. Minor streets are the frame map data, in true-scale ground only: the core, a block, an interchange footprint. Squeezed ground gets only what a block or a named place needs, drawn by the table (point 20). Inside the pilot the baked graph is still the base.
19. **A minor street meets a main piece at the node they share in the map data.** The main piece is cut there. Where the main road is re-drawn and the node no longer lies on it, the street joins the re-drawn line within 30 m at a new T junction. Where the main road is not in the game, the street ends at a gate. Where a street crosses a hand-drawn road of the main network at one level, the two meet at a junction.
20. **Drawn streets.** A drawn street is a real way of the map data carried through the warp and re-drawn (resampled every 20 m, smoothed, ends held: `blended`), a real way in true-scale ground that step 1 did not take (`real`), or a line of the design (`invented`). Each carries its reason, its pattern, its width and its joins. An end joins a junction that is there (within 14 m) or makes a new T junction on the nearest line. A side street on a divided road joins the near carriageway only. Only where the table says so does it cross both carriageways, and then each crossing is a junction: a gap in the median, a crossroads.
21. **A street cut where it leaves true-scale ground** is cut back to its last junction if that is within 300 m. Else it ends there at a gate (section 6).
22. **Junctions near structures.** No drawn street may make a junction with a main piece inside an interchange footprint. No street may join a raised or sunk piece: the piece of the street that touched it is cut back. A mouth on a slip road at ground level that the map data has in true-scale ground stays, and is counted (rule I3: inside a footprint the map data is used as it is). A walkable block that lies inside a footprint (AIIMS, INA, the Nizamuddin basti) keeps the street junctions of the map data. A new T junction on a re-drawn main road keeps the spacing of section 7. An invented street opens no new mouth on a real main road inside that spacing (section 11): it hangs on a street that is there.
23. **No crossing at one level.** Nothing the district takes from the frame or draws may cross another piece at one level without a junction. The tool counts it per district: 0.
24. **Ground zones follow street lines too.** A corner of a ground zone moves to the nearest street junction within 120 m. A side then runs along the streets between its two corners where that way is no longer than 1.4 times the straight side. Where no street runs (a forest, a floodplain, a wall line) the side stays straight and the table says `snap: false`.
25. **Reached.** A walkable block or a hero strip is reached when an open or drive-through piece runs through its rectangle. A mission set is reached when a street runs within 300 m of its rectangle (the rule of the main places check).
26. **A level crossing** is listed with the drawn street it stands on. The tool places it where that street crosses the railway of the main network and says if it does not.
27. **Listed exceptions to the ways-in rule** (`waysInExceptions`): a garden or a monument that is on foot inside, a ruin in thick forest. Each is named in the district file with its reason.
28. **Edge stretches, measured.** `tools/roads_edge_fit.mjs` measures a stretch against the railways, drains, main roads and closed land of the map data. A stretch whose feature is the road itself (an embankment, a bund) cannot lie within 15 m of it and also 150 to 400 m beyond the last road a player can use (section 17, points 3 and 5). Such a stretch is judged by point 5 and the district file says so. A stretch that follows no real line is reported, not bent.
29. **A real way the table takes (batch 2d).** A way of the map data in true-scale ground that the minor source does not read is taken as a street by its way id (`minorIds` in the table): a ramp or a road of a main class that step 1 did not take, or a street the map data tags private. It joins at the nodes it shares in the map data, like any minor street. Today: the departures ramp and the exit road of Terminal 3, and the avenue, the west street and the south street of the hotel district. `warpBoxes` lets it run on through ground a few percent off true scale beside its block.
30. **A drawn ramp.** A drawn piece of class link (`rampJoin`) may join a raised or sunk piece, or the node where a flyover begins: it is the way up or down, not a street. It is listed (`drawnRamps`), and it does not count under "streets on a raised or sunk piece". Today: the two slips at the Border Naka, the two turns where the Cyber City road meets MG Road, the fork at Terminal 3.
31. **Every one-way chain has a way in and a way out.** The routes of a district are measured with the one-way sense of the map data. A carriageway that nothing feeds, or that ends at a point with no way on, is a defect of the same rank as a loose end. The squeeze makes them: the slip that fed a service road is gone. The district draws the missing slip, at junctions that are there.
32. **Joins inside an interchange footprint.** The count of point 22 is of new T junctions on a main piece. A drawn street that joins at a junction that is there, at the end of an arm, is listed apart (`joinsAtAJunctionThatIsThereInsideAFootprint`): it carries the arm on, which rule I6 asks for.
33. **A U-turn line on one line.** Where the road before an exit is one hand-drawn line, the U-turn gap of section 17, point 7 is a point on it (`single`), with its distance before the exit and from the nearest junction. The lane model splits the line into two carriageways there.
34. **A designed enclosure is drawn as shapes.** The wall, the runways, the apron and the landside of the airport come from `tools/roads_edge_data.mjs` and are drawn under the roads (`shapes` in the table). They are not roads. The perimeter road and the apron road are airside roads: a mission set, closed in free roam.
35. **Layers and patterns added in batch 2d.** A foot layer may be a real way of the map data (`osm`). A Metro viaduct overhead is a layer in its line colour (`kind: viaduct`). Patterns: foot path (on foot: inside a monument, a park, a forest), village lane, farm lane, mall lane, sector road, dirt track, airside road. Access follows the pattern, as before.
36. **A piece of the main network is named by its map data way.** In `idNames` a main network piece is given as `w<way id>`, not by its R id: R ids move when the network is built again.


## 21. The stitch: one network of the whole map (step 3, 2026-11-16)

`tools/roads_stitch.mjs` merges the twelve district builds into `roads/final_network.json`. `roads/FINAL_MAP.md` says what it found. From here on a check of the road map is a check of that one network, with the one-way sense.

1. **One copy of each piece.** Every piece is cut wherever any district cut it (a cut of the same road may lie up to 3 m off another district's copy of its line). Copies are pieces between the same two junctions, of the same length within 3 m or 3%, on the same line within 4 m, with the same one-way sense. The copy of the district whose ground the piece lies in is kept. The two carriageways of one road between the same two junctions are not copies.
2. **A junction is a point to the metre.** Two pieces are joined when their ends are the same point. A level change at a junction is how a flyover begins: it is not a mismatch. Class and one-way sense must agree where a road runs straight on across a district line.
3. **The copy that can be used wins.** A district sees only its own ground. Where one district holds a piece as open or drive-through and another as backdrop or cut, the piece is usable. A piece that only districts that cut it hold stays cut.
4. **Every one-way road can be reached and left (rule 20.31, on the whole map).** A district shuts every lane and service way outside its walkable blocks. Where such a piece is the only way on for a one-way road (the slip beside a flyover, a tunnel mouth, a forecourt lane), it is opened: the shortest chain of shut pieces of 3 m and more, 1.5 km at most. Where no shut piece mends it, a median crossing is made at a node of one carriageway, straight across to the other carriageway of the same road (5 to 70 m, nothing between): at a junction it is the junction's box, elsewhere it is a U-turn gap of section 11. Only what mends a trap is opened or made. Each is listed (`repairs`), and each crossing is an add patch.
5. **A lane is two-way.** A piece of the lane speed kind (lane, gali, service lane, forecourt road, car park lane, colony road) is two-way at walking pace whatever its tag. The one-way sense is kept on streets, main roads, ramps and decks. The rule is one function (`tools/bake/roads/sense.mjs`, P2-218) that the stitch and the pilot's lane model both call, so the built lanes run the way this map says: the frame bake's gate `FRAME-22.built_sense` and `edge_reach.json` `direction` count the pieces whose built lanes differ (must be 0). A two-way walking street built as the two carriageways of a divided street counts as right: the carriageway beside it carries the other direction.
6. **One network for each vehicle.** A part of the car network that the main part cannot reach is joined through shut pieces within 500 m, or it stops being a road for cars. A part of the auto or two-wheeler network that only narrower lanes reach is not that vehicle's road. A two-wheeler may use the walking street at walking pace from one lane mouth to the next.
7. **A gap is a gap.** The end of a main road, a street or a ramp that no other piece touches is moved onto the node where its way on starts when that node is within 30 m, or within 45 m to the side on a road of the same name. The way on must carry the traffic on in the same direction: the other carriageway is not a way on. Between 30 and 100 m, on a road of the same name, a straight join piece is added (to 250 m for a one-way main carriageway that runs straight on). A stitch piece of step 1 that tied one carriageway onto the other is removed, not made a junction.
8. **A loose end is listed, not cut.** The stitch does not cut a road back. An end that still touches nothing is a join that is missing: it is in `checks.loose` with its place, and the map does not pass until the list is empty or each end has a closure of section 10.
9. **Stitch pieces of step 1 are junctions** (`roads_main.mjs`, section 4c): the two ends become one node. A ground road that was stitched onto a raised deck runs on at ground level beside the deck to the junction where the deck comes down.
10. **A divided road the design wants as one road** is drawn on the centre line of its two carriageways (`roads_main.mjs` `SINGLE`): every junction on either carriageway becomes one junction on the line, every road that met a carriageway is carried on to it, and crossover links go. Today: the Upper Ridge Road, one forest road of 7 m.
11. **Interchange rule I1 is tested by ground scale** (within 3% of true scale), as the rule says, not by the label of the piece. The deck of a corridor that is a viaduct in its own right (the Barapullah) is tested by the structure rule of section 7, not by I1.
12. **Places on a divided road are on both carriageways.** A drive time is measured from the nearest piece the vehicle may use and from every other such piece within 45 m of it, and the fastest is taken (`tools/roads_times.mjs`). Play anchors (`tools/world.mjs` `PLAY`) say where a place of a leg stands on the final map when a district batch seated it away from the sketch. The warp anchors are never moved for that.
13. **The stage sheets draw the final map.** `tools/layers.mjs` draws the roads of `final_network.json` outside the pilot and the Metro of `metro.json` once they exist.
14. **The main network and the baked graph are whole (stitch pass 2).** A district takes the roads of its own outline, and the outlines do not tile the map. A road of `main_network.json`, or a baked piece of the pilot graph, that no district build holds is added by the stitch as it is, with the status of its class. It is not added when four fifths of it lie within 3 m of a kept piece of the same level (the frame data of the Kashmere Gate strip holds the same roads). Its end at the pilot outline is put on the baked road end it continues. Each is listed (`repairs.mainNetworkMadeWhole`).
15. **The repair table.** What a rule cannot know is mended by hand in `tools/roads_stitch_fixes.mjs`: a slip the squeeze took away, a carriageway step 1 cut, a road shut at a junction, a level the map data does not carry. One entry per repair, with its place and its reason. An end of a drawn piece lands on a junction within 15 m, else it makes a new T junction on the nearest line within 30 m. An entry that finds nothing is printed, never skipped. Every entry is written to `final_network.json` (`repairs.byTheTable`), and every drawn piece is an add patch.
16. **No crossing at one level.** Where a line of the design (a hand-drawn road, a drawn street, an added lane, a join piece, a piece of the table) crosses another piece at ground level, the two meet at a junction there. Where the crossing lies within 25 m of the loose end of the design line, the line is cut back to the crossing: its mouth moves onto the junction. A short piece of an added lane that lies on the lane it starts on is removed. A crossing of two pieces of the map data is mended in the table: a junction, or the level the map data did not carry.
17. **A short dead end is two-way.** A one-way road that ends at a door, a closure or a block with no way on, or starts there with no way in, is two-way back to its last junction when that is 300 m or less. Not at an exit or a closed arm. A carriageway of a divided road is not mended this way: it gets its turn-back by point 4.
18. **What still cannot be reached or left is not a road.** After the joins, the table and the repairs of point 4, a piece a car cannot reach or cannot leave is the stub of a road the map does not have. A piece of the main network or the frame is taken out. A baked piece is shut at its mouth (backdrop): the bake is not changed. Not at an exit, a closed arm, a closed deck or a mission set: those are by design. Every piece is listed (`repairs.stubsRemoved`), and the list is read by a person on every run.
19. **The shut middle of a street is opened.** Where a street ends loose and the same street, by its real name, runs on as a chain of shut pieces to a piece that is open, the chain is opened. 800 m at most.
20. **A stub is cut back to its last junction (rule I6 on the whole map).** A street end that still touches nothing is cut back to its last junction when that is 150 m or less away, and a side closure of section 10 stands at the junction. A baked piece stays as backdrop. A piece of the frame or the main network is removed. A longer road with a loose end is not cut by rule: it is a join that is missing, and the table mends it. A closure counts for a main road end only when it stands on that end (5 m) or names that piece: a lane closure beside it is not its closure. This replaces point 8.
21. **A lane that ends at a district line ends at a gate.** A lane that ends where the next district holds no lane gets a closure of section 10: a gate at the mohalla mouth, or a handcart and a water drum where a gali narrows. A street that a district marked "runs on into the next district" passes the check when it meets its other half, or ends at an exit, an arm, a closure or a gate, or was joined, cut back or shut by a rule above.
22. **Smaller rules of pass 2.** Two nodes 12 m or less apart, where every road ends at one and the way on starts at the other, are one junction; from 12 to 60 m, where the way on lies ahead, a straight join piece is added (point 7 for one-way roads). A median crossing is not made at the booths of an exit or within 20 m of the edge line. Where a crossover piece already joins the two carriageways it is made two-way and no second piece is laid on it. A piece that starts and ends at one node and is shorter than 30 m is a knot and is removed. What a car may use, an auto and a two-wheeler may use. A street no car may use is two-way for the vehicles that may. The checks of the map run after every repair.
23. **A piece starts and ends at its own level (grey test core, P2-191).** A road piece never starts or ends at a junction of another level. A flyover, a bridge or an underpass begins at a joint of its own road: the piece before it is its ramp, at level 0, and the elevation solve raises it on fill. Where the map data puts the start of a raised piece on a ground junction, the table cuts its first metres off as the ramp (T28, the ISBT flyover at Kashmere Gate: 120 m). No slip and no median crossing is tied to the end of a bridge that is still in the air (T33). The stitch counts the junctions where levels still meet (`checks.levelJunctions`); the ones of today are listed with what they are (`tools/roads_stitch_fixes.mjs` `LEVEL_JUNCTIONS_KNOWN`): none of them builds a stacked surface in the frame bake, but they are not all clean (where one is not, the lane paths leave the junction surface: `frame_bake.json` `mesh.paths`), and each still needs its ramp piece. The Moti Bagh deck toward AIIMS got its ramp in P2-230 (T35: 97 m, with the slip moved out from under it). The two Mehmaanpur decks got theirs in P2-239 (T39: 140 to 142 m at each end, the north slips moved 60 m north, point 28), and so did the south foot of the NH-48 flyover over Shankar Chowk (T40: 145 m on each carriageway, the median crossing at the bottom of the ramps). A junction that is not in the list is new and fails the check (`checks.levelJunctionsNew` must be 0); the list may only shrink.
24. **No two road surfaces stack within 4.5 m.** Two road surfaces of different pieces never lie over each other closer than 4.5 m, unless one is a structure over the other with its clear height (section 8: 5.5 m over a road). So a ramp that climbs beside a road stands clear of it in plan until it is 4.5 m up: centre lines apart by half of each width and 1 m more (T29, T30, T32), and a slip leaves a carriageway that climbs at 20 degrees or more and runs clear of its approach (T31, T34: a slip drawn along the approach at a taper of 4 degrees makes one split zone of 150 m whose raised part builds no road surface, P2-230; T36). The frame bake proves it on the built surfaces: gate `MESH-07.stacked_roads` (`tools/bake/mesh/wallclear.ts` `checkStackedRoads`: road faces of two pieces 0.5 to 4 m over one point) stops every bake, the pilot's too. A pair it finds is a fault of this map and is mended in the repair table, not in the bake. Two ramps that leave one deck side by side are as wide as built, not the class default: two decks of four lanes out of one of four never come a nose gap apart, the split is built as a junction, and its surface leaves a slot between the two (T38, the ISBT stack: both ramps 7 m). A ramp piece is level 0, so nothing keeps it clear of another level 0 road: it never lies over one, and where a road passes under a deck closer to its end than the ramp is long, the slips move out first (Mehmaanpur, T39: they leave and join 60 m further north, a bend of point 28).
25. **The built lanes reach what the design reaches (grey test 3, P2-193).** The lane graph of the tiles is held against this network per vehicle: a piece of the design's main part has every one of its lanes in the main part of the lanes. A vehicle on the lanes may do what a driver does: follow the lane links, change lanes inside one strip, turn round onto the same strip's opposite lanes where its side of the road has no way on or nothing leads in, and drive a one-lane street back. It never turns across to another strip, except at an exit: the booth row turns it back onto the lanes that leave the row into the map (section 17: the player is turned back). The bake mends by rule what the lane graph gets wrong (`tools/bake/frame/lanelinks.ts`): a lane link names a lane that starts where the link stands; where a road goes on across the pilot outline every lane that ends names a lane that starts beside it, whatever the lane counts; where a road starts on a junction box of the pilot it gets a link path to every lane that leaves that junction; where a carriageway of a divided road reaches a junction with no way on for a car (every path leads into a road this map shuts), or leaves one with nothing open leading into it, a turn-back path joins it to the road's other carriageway through that junction (22.6), but never through a line of bollards. A design piece the frame bake cannot build because it lies on a baked road (a join piece) gives its status to the baked lanes under it (21.3). The design's access wins in the grey tile set (`tools/bake/frame/openroads.ts`): where this map leaves a road open to a vehicle and the baked tiles shut its lanes or a junction path to it, they are opened, and a line of bollards of the bake that shut such a path to cars is taken out (Janpath runs across Kartavya Path again); the auto is let in only where the car is, since a line of bollards stops both, and the other way round (a road this map shuts to a vehicle that the tiles let in) needs posts built and is listed. What no rule mends is listed by hand, one entry per site, in `roads/grey_repairs.json`: a join (a link path between two lane ends) or a road end with its reason and its owner. A link the wrong way stops the bake (`FRAME-15.lane_links`). Every group of lanes outside the main part is sorted (`edge_reach.json` `laneGraph` and `reach`, `outsideMainByCause`): by design (a one-way stretch at an exit or a closed arm, or beyond a booth row, a barricade or the edge), shut in the design behind its barrier, at a listed road end, or a fault with what stands at its lane ends (check `FRAME-16`, `FRAME-17`); the faults may only shrink.
26. **Road edges are one surface (owner, 2026-11-16).** The edge of a carriageway never moves sideways by more than 0.3 m faster than 1 in 10, two strips meet edge to edge within 0.3 m at their joint, and no lane keeps a width under 0.5 m for more than 3 m. Measured on the lane model in every frame bake (`tools/bake/roads/edgesteps.ts`, `frame_bake.json` `lanes.edgeSteps`): 0, or each case explained.
27. **Junction arms that end side by side share one height (P2-230).** Where a split or a merge cannot be a split zone the lane model builds a junction, and two of its arms leave it the same way, edge to edge: a ramp that joins a carriageway at a small angle, a slip that leaves one. The cut of such an arm stands within 0.1 m, plus 5 percent of the gap between the two edges, of the point beside it on the other arm, when the edges are 3 m or less apart and both are of one level. Without it each cut met the junction rule (5 percent to the centre) and the two still stood 2 to 3 m apart: the junction surface between them was a wall (the Nizamuddin bridge head, Lala Lajpat Rai Path at the Oberoi flyover, the AIIMS flyover start: three blocked drives of the grey test). The elevation solve holds it as a limit that yields to every clearance (`tools/bake/elevation/besidearms.ts`), the frame bake lists every cut still apart in `heights.json` (`besideArms.apart`, which keeps it red), and a pair the map cannot hold has a row of kind `beside` in `harness/data/height_exceptions.json` with what the map needs. On in the frame bake; the pilot takes it at its next rebake.
28. **Bends of the map are listed (owner, 2026-11-17).** Where a real layout fights the game (a slip that meets a deck at an awkward point, a raised road that ends at a level junction, a tight junction), the repair table moves or simplifies the design instead of fighting it in the bake (MAP_REPAIR.md "Bend the map"): a piece moves up to about 50 m, a short side road goes, a junction gets simpler. Every such move is declared on its entry of the table (`bend`: id, position, what) and has a row in `harness/design/map/BENT_MAP.md` with an eye level shot before and after. No bend stands inside a famous place (`harness/data/famous_places.json`: India Gate and its hexagon, the CP circles, ITO, Kashmere Gate, Chandni Chowk, the Red Fort, every landmark, every named flyover and river bridge) without the owner's words on it. A repair from T39 on that redraws a line says whether it bends the map (`bend`, or `notBend` with the reason). `node harness/bin/bentmap.mjs` checks all of it, and its test runs in `npm test`. The first bends: the Mehmaanpur slips and the median crossing at the far foot of the NH-48 flyover at Cyber City (T39, T40, P2-239).

## 22. The ground: everything inside the edge is reachable (P2-215, owner, 2026-11-16)

The owner: if it is an open world, people can go there even if there is nothing to do; it can be just a forest. No road ends without a visible reason. Nothing inside the edge is skyline only. Data: `roads/ground.json`. Table: `tools/roads_ground.mjs`. Check: `tools/roads_reach.mjs` writes `roads/reach_check.json` and `roads/road_ends.json`, and prints `REACH CHECK: PASS`. `roads/FINAL_MAP.md` section 11 says what was done.

1. **Four kinds of ground.** Every piece of ground inside the edge is one of: a road and its frontage; open ground; ground behind a wall or a fence; buildings. Water is water. There is no fifth kind: no ground is "not for the player".
2. **Open ground is open.** Forest, scrub, river land, fields and the landfill are open nature. A player walks, rides and drives over them off-road. Nothing invisible stops him anywhere inside the edge. Open ground has tracks, ruins and a few places here and there, so that there is something to find. A park, a garden or a monument is open on foot; what keeps a two-wheeler and a car out is a railing with gates or a ticket gate, and the ground table names it (`modeBarrier`).
3. **What stops a player is visible and named.** Only a wall, a fence, a building or water. Every piece of ground that is not reached lies behind one, and the ground table or the zone rule names it (`barrier`): the airport wall, a white army wall, embassy walls, sector walls with shut gates, the fort wall, a golf course wall, farm walls. Backdrop city is buildings behind gates (point 5).
4. **The reach check.** A grid of 25 m cells inside the edge. A road cell lies within half the road's width plus 20 m of a piece a player can use at ground level. An expressway and a raised deck are sealed: a wall runs along them, and nothing leaves them but at a junction. From the road cells the check spreads over open ground, cell to cell, once for a walker, once for a two-wheeler, once for an off-road car. It passes when no open cell is left unreached and every other cell has its barrier. Two allowances, both listed in the result: a pocket of green that no area names, under 10 ha, with walls, buildings or water all round, lies inside a block and is counted with the buildings; a piece of open ground under 0.4 ha (6 cells) at a wall line is a sliver of the grid.
5. **A closure spans its mouth.** A side closure of section 10 stops a walker too. It is a shut gate, a grille, a door, a wall or a barricade of sheets from wall to wall. A boom, a handcart, a drum, a tout or a guard alone is dressing: a boom stands with a wicket gate in a railing that runs to both walls, a handcart stands in front of a kucha gate. Every closure of `final_network.json` carries `barrier`, what spans the mouth (`tools/roads_ground.mjs` `closureBarrier`). The lanes behind stay backdrop. A closure shuts its own arm and nothing else: it follows the arm's line in from the junction (up to 44 m) to stand across the arm's own lanes, past the junction's box (no junction path under it) and clear of every lane of a road the design leaves open, whatever way that lane runs; its posts, its boom and its guard hut stand clear of open lanes too. Where the mouth is squeezed between open roads it stands at the arm's own width, and where its arm is itself an open lane that runs on into backdrop it stands past the arm's end A junction path that leads from a lane of an open road onto one is a turn of those roads and counts as an open lane: no closure stands on it. A closure that finds no such place on its arm is not built where the data lists it (a barrier there would shut a road this map leaves open); it is listed (`tools/bake/frame/edges.ts`, `edge_reach.json` `acrossARoad`, which must be 0: the arm is too short or squeezed between open roads, for the map data to mend), and where its arm has built lanes the mouth gate of point 6 shuts it. A mouth of a shut road with no barrier across it is listed too (`reach` `shutInTheDesign.openMouths`): a closure the data lacks, or a road shut to one vehicle with no posts built.
6. **Something stands at every road end.** A road end is a node where a road a player can use stops: a dead end; a shut piece at a junction (a backdrop lane, a mission set, a closed deck); a turn-back where the two carriageways of a divided road meet and the road stops. Each has one of: a closure, a gate, an exit, a closed arm, a door or a court or a forecourt of the district files, or a reason of the ground table (`endReasons`). A mouth of a shut piece that has no closure of its own after the stitch gets one from the stitch (`by: "rule 22.6"`). The grey bake applies the same rule on the built lanes: after the data's closures stand, every place where a vehicle still passes from a lane of a road that is not shut onto a lane of a shut one gets a plain shut gate 3 m inside the shut lane, across that strip's lanes (`tools/bake/frame/edgechecks.ts` `openMouths`, site kind `mouth`; counted apart from the data's closures). A road the design leaves open but shuts to one vehicle (a gali open to the auto and the two-wheeler, not the car) gets access posts at its mouth instead: a row of posts whose gap lets the vehicles the road allows through (1.6 m for an auto, 1.0 m for a two-wheeler only; a car is 1.9 m wide), found the same way on the lanes a car can drive where nothing is built (the auto's lanes too) (P2-218, site kind `mouth`, barrier `posts`, its `passes`). The stub of a shut lane in front of its own barrier counts as a way in: a vehicle that turns round there can leave through the junction into the next shut arm. Gate FRAME-21.shut_mouths stops the frame bake while any mouth onto a road shut to a vehicle has nothing across it. `roads/road_ends.json` lists every end. The count with none must be 0.
7. **Skyline is for what stands beyond the edge.** A landmark of kind `sky` inside the edge fails the check. Inside the edge a thing is a place: it has ground, a way to it, and its own wall if it is closed.
8. **The edge is seen too.** Open ground runs up to the edge. On every edge stretch something stands on the line that a walker meets (`ground.json` `edgeWalker`): the river, a wall, the boundary wall of the reserved forest, the sanctuary wall. The edge does not move for this.
9. **Roads through empty ground.** Where a district-sized piece of ground has no road, a real road of the city is brought back before anything is invented: as a hand-drawn road of the main network on the line the warp gives its map data ways (`tools/roads_main.mjs` `HAND`, source blended). It joins at junctions that are there. It makes no new junction on an expressway and none inside an interchange footprint. Today: the Outer Ring Road, Nelson Mandela Marg, Rao Tula Ram Marg, Shanti Path, Mustafa Kemal Ataturk Marg.
10. **Tracks.** A track of the ground table is a piece of the final network (`src: "ground track"`), drawn by the stitch like a piece of its repair table: an end lands on a junction that is there, else it makes a T junction on the line it is aimed at. Patterns: forest track and dirt track (all vehicles, slow), farm track (auto, two-wheeler, tractor, jeep), foot path, mall lane. A track that ends dead says what stands at its end (`ends`). Each is an add patch for the bake.
11. **Zones say what the ground is.** A ground zone of a district file is read by the words of its type (`zoneRules`: forest, scrub, river land and floodplain are open; a park is open on foot; "behind its wall", army land, rail land, an airfield, a golf course and a fort are walled; the rest is city). One zone can be set by hand (`zones`). An area of the ground table marked `under` lies under the zones; the others lie on top. When a district table changes a zone type, the reach check is run again.
12. **An exit stands on its road.** Where the listed point of an exit is more than 60 m from the nearest main junction, the exit stands on the nearest end of a main road within 400 m (exit X2, on Mathura Road).
