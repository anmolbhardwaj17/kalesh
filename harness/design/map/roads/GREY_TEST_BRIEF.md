# Brief: the grey drivable test on the final road map

For the builder of the grey test (STAGE4_GREY_TEST.md, tasks 1 to 4). Written 2026-11-16 by the stitch of the road map (P2-186 step 3). It says what to read, in what coordinates, and what each check of Stage 4 needs from the data. It does not change Stage 4: where Stage 4 says "the roads of design_geo.mjs and world.mjs", read "the roads of roads/final_network.json".

**Before task 1.** Nothing. The second stitch pass closed every item of the first: the Ring Road, the Barapullah and the Nizamuddin bridge head run through, and every row of the check table of `FINAL_MAP.md` passes. Read its section 8 for what is by design.

**P2-215 changed the map after the grey core was started (draft 23; this file is draft 24).** Read `FINAL_MAP.md` section 11. In short: (1) five more main roads, ids H011 to H015 (`src: "main network"`, `hand: true`): build them like MG Road, from `pts`, one two-way line each. (2) 7 pieces with `src: "ground track"` (ids GT01 to GT08): dirt and forest tracks, a mall lane, a median gap. (3) The ground: `roads/ground.json`. The grey world has open ground now, not only roads and boxes: section 6 below says how. (4) Every closure has `barrier` and stands from wall to wall. 103 more closures (`by: "rule 22.6"`). (5) Ids that moved: the join pieces JN004 to JN007 were JN004 to JN006 (a new JN004 of 58 m at Safdarjung Road); one median crossing fewer was needed (34), so MX numbers moved. Nothing else was renamed: every R, SX, U, f and w id of draft 21 is the same piece. (6) Two landmarks changed name and kind: "Vasant Kunj malls" and "Ghazipur landfill" are places, not skyline. (7) The far loop and the car trips to Hauz Khas are measured to `hk_gate`, the village gate. (8) The three faults your frame bake found are mended (repairs T25, T26, T27; `FINAL_MAP.md` section 11.9): R0104 is the Ring Road for its first 29 m, so R0262 has its road; the six pieces of the Jangpura flyover (R0348, R1011, R1283 to R1286) are at level 0 with no structure; R0566 and H006 share a node at (2.309, -3.32). Exit X2 stands at (2.213, -3.553), the end of Mathura Road. (9) Draft 24 (grey test core, attempt 3): six repairs, T28 to T33, of road surfaces the frame bake found stacked 0.5 to 4 m over each other (`FINAL_MAP.md` section 11.9b; rules 21.23 and 21.24). The ISBT flyover at Kashmere Gate has a ramp piece of 120 m at level 0 on each carriageway (`rampOf`): build it like any level 0 piece, the elevation solve raises it on fill. SX20 is gone. The frame bake stops on any stacked pair (gate MESH-07.stacked_roads).

## 1. What to read

| File | What it gives |
| --- | --- |
| `harness/design/map/roads/final_network.json` | The roads. `nodes[n]` is a junction [x, y] in km. `pieces[]`: `a`, `b` node numbers; `pts` the centre line in km; `oneway` (travel runs a to b); `level` (0, 1, 2, -1); `structure` (kind, heightM: a design height until the solve); `widthM` wall to wall; `cls`; `pattern`; `kind` (speed class); `status` (open, drive, backdrop, set, closed); `access` (car, auto, scooter, foot); `src`; `d` district. 14535 pieces |
| same file, `exits`, `closedArms`, `closures`, `gates`, `uturnGaps`, `levelCrossings` | Every closure object: 4 exits (with the U-turn line where there is one), 13 closed arms (junction, a mouth of 30 m, the reason to print), 2201 side closures (at, kind, what it leads into; the ones the stitch added carry `by`), 96 gates, 2 level crossings |
| same file, `addPatches`, `footLayers`, `repairs` | What is not in any bake: drawn streets and ramps, added lanes, U-turn gaps, foot layers. `repairs.medianCrossingsMade` lists the 34 crossings of a median |
| `roads/ground.json` (P2-215) | The ground between the roads. `areas`: 25 named pieces with `kind` (open, walled, city), `rings`, `modes` (who may enter open ground), `barrier` or `modeBarrier` (what stops the others), `under` (laid under the district zones). `zoneRules`, `zones`: what each ground zone of a district file is. `tracks`, `places`, `endReasons`, `edgeWalker` (what a walker meets at each of the 18 edge stretches) |
| `roads/reach_check.json`, `roads/road_ends.json` (P2-215) | The reach check on a 25 m grid (per mode: reached, exceptions with their barrier, failures: none) and every road end with what stands at it (2343). The grey test repeats both in the built world |
| `roads/edge.json` | The edge polygon, the stretches with what forms each, the airport (wall, runways, apron, landside), the backdrop ring |
| `roads/metro.json` | One chain per line with the level of each stretch, portals, stations (gate, built). Viaducts as decks on pillars; underground stretches are not built, only their gates |
| `roads/main_network.json` `rail`, `centreLines` | Rail outside the pilot. The centre line of each divided road in squeezed ground, with its half spacing, for the lane model |
| `roads/frame_layers.json` | Water, green and closed land outside the pilot |
| `roads/warp.json` | Where a real point lands. The ground of the frame must be made through it (one ground model, `tools/bake/heights.ts oneGround`) |
| `block_sheet.json`, `roads/districts/<ID>.json` `zones`, `belts`, `places` | Blocks as slabs by tier. Building zones and blend belts for the boxes. Named places for the floating text |
| `roads/drive_times.json` | The legs, trips and loops with the numbers the design expects: the drives menu and the travel budget check compare against it |
| `roads/grey_fly_places.json` | 256 places for fly mode, x and z in metres |

## 2. Coordinates and levels

- Every file: km from India Gate, x east, y north. Game metres: X = x times 1000, Z = minus y times 1000, Y up. No mirroring, no flips.
- Inside the pilot the baked lane model is the road. `final_network.json` holds the same pieces (`src: "baked pilot"`, ids are the bake's edge ids) with the design's status and access on top. Do not rebuild them. Bake hash this was checked against: 05c52eb0ac566f.
- Outside the pilot build the lane model from `pts`. A divided road is two one-way pieces; pair them with `centreLines`. Width: `widthM` (class defaults outside the pilot: expressway 14 m a carriageway, fast 10.5, avenue and main road 7, street 7, lane 3.5 to 6).
- **Heights are not in the data.** Every road takes its height from the one ground model at its game position, then the elevation solve. `level` says which road is above. `structure.heightM` is a design value: flyover +7, second level +14, the Barapullah +10, a river bridge +9, an underpass -6, the Terminal 3 departures deck +9 (the data says +7 by class default: use 9).
- Limits (Stage 1): grade 6% on main roads, 8% on ramps, 12% in lanes. Clear height 5.5 m over a road, 6.5 over rail, 5 in a tunnel. No step over 0.15 m where a frame road meets a pilot road.
- The Barapullah is at ground level for 580 m by the stadium, under the flyover of Bhishma Pitamah Marg. That is right.
- The Upper Ridge Road is one two-way road of 7 m (pieces U001 to U011). No kerb, no lights.

## 3. What each check of Stage 4 needs

| Stage 4 check | From the data | Known today |
| --- | --- | --- |
| Reach: every walkable block from every other; no drive-through road ends in a stub | `access` and `oneway` of the pieces. A scripted car, auto and two-wheeler | One part for each vehicle. 0 loose road ends. 0 km that a car cannot reach or leave, apart from 6.071 km by design at the exits and closed arms (FINAL_MAP.md section 8, item 1) |
| Map edge: every road that reaches the edge ends at a closure object; nothing beyond can be reached | `exits`, `closedArms`, `edge.json` | 3 pieces pass the line: the ramps of exit X4 (fine, the booths stand on the line) |
| Travel budget: no auto leg over 5 min, no other over 6 | `drive_times.json` `missionLegs` | Over today: M01 leg 2 5.6 min |
| Timed drives | `drive_times.json` `trips`, `loops`, `m01`. Start and end points: `tools/world.mjs` `playPos(id)` | End to end 15.9 min by the script |
| Flyover and tunnel routes, both ways, with the at-grade route beside | Pieces with `level` not 0 and their `structure.name` | The Raj Nagar flyover has its at-grade service road (piece G005). 22 of 22 interchanges pass I1 to I6 |
| Level crossings | `levelCrossings`: Chhota Phatak on Rangrez Gali, the Yard Phatak on the yard lane | Both on the railway |
| Road slope, auto on ramps, clear height, no step at a join | The elevation solve on the one ground | Not checked by the design: no heights here |
| Dead stretches | Usable pieces of kind city and above, and the beats of `tools/design_geo.mjs` `BEATS` | Pushta Road is the weakest (Stage 3) |
| Compass landmarks, sightlines, placement | `tools/design_geo.mjs` `LANDMARKS`, `SIGHTLINES`; `places_check.json` | Every landmark lands within its limit |
| Block sheet | `block_sheet.json` | 82 blocks. JP-H2 is one tile east. The six Gurugram blocks sit beside NH-48 |

## 4. Free roam rules the grey test must show

- `status: backdrop`: the piece exists as a grey lane and its mouth is shut by the closure object of `closures` (kind says which). `set`: shut by a wall or a gate; a mission opens it. `closed`: a deck seen and never driven.
- `access`: a car may not use a lane (pattern lane, bazaar street, village lane, gali). An auto may. A two-wheeler may use galis too. `carAllowed` marks the few lanes a car may use because nothing else leads to a street.
- A piece with `opened` was a shut slip or tunnel mouth: build it as a ramp or a service lane, open.
- A piece with pattern `u-turn gap` and `madeBy` is a median crossing made by the stitch: a gap of 12 to 18 m in the median, or the signalled box of a junction (`atAJunction`).
- A piece with `drawnByTheStitch` is a slip, a deck or a carriageway drawn in the second stitch pass (`src: "drawn by the stitch"`, ids SX01 to SX21): build it from `pts` like any frame road. `addedByTheStitch` marks a road of the main network or a baked piece that no district file held. `shutBy` and `cutBack` mark a piece that is backdrop now: a closure stands at its mouth. `joinPiece` is a straight join where a road ended short of its way on.
- The east end of the Barapullah (SX02 to SX07) is two decks of 1.14 and 1.26 km at +10 m over Mathura Road and the Nizamuddin yard, each with a ramp of 235 m down to the Sarai Kale Khan junction. The barrage road (IP flyover) is a closed deck at level 2, over the Velodrome Road bridge.
- An exit is a manned border: traffic flows through, the player is turned back. X1 has its U-turn line 88 m before the booths. At X3 the turn-back is the Mother Dairy Road junction 180 m before the booths.

- **A closure spans its mouth (P2-215, rule 22.5).** Build each closure from `barrier`: a shut gate, a grille, a wicket gate in a railing beside the boom, a barricade of sheets, from wall to wall, with collision for a walker. `kind` is the dressing in front of it. A closure with `by: "rule 22.6"` stands at a mouth that had none.

## 5. Open ground and off-road tracks (P2-215)

The owner, 2026-11-16: everything inside the edge is reachable; no invisible walls; only walls, buildings, fences and water stop a player, and each is visible. The grey world shows it like this:

- **Ground.** The one ground model covers everything inside the edge, with collision everywhere. There is no kill plane, no invisible collider and no "out of bounds" volume inside the edge.
- **Open ground** (`ground.json` areas of `kind: "open"`, the green of `frame_layers.json` and of the bake that no area names): a flat tint on the ground. Forest and scrub a dark grey-green, river land a pale green, the landfill a brown-grey, parks a light green. No boxes on it. A walker, a two-wheeler and an off-road car move over it freely at their off-road speeds (a car at 25 km/h, a two-wheeler at 30, a walker as on a street). `modes` says who may enter: a park or a monument (`modes.car: false`) has a grey railing of 1.2 m round it with gaps of 1.5 m at its gates.
- **Tracks** are pieces of `final_network.json` like any lane (`src: "ground track"`, patterns `forest track`, `dirt track`, `farm track`, `mall lane`): a strip of their `widthM` on the ground, a lighter tint, no kerb, no lights. Speed kind `lane`. They are in the drives menu as places to start from.
- **Walled ground** (`kind: "walled"`, and the closed land of `frame_layers.json`): a grey wall of 3 m along the outline, with collision, and its name on a floating label. Nothing is built inside but the ground. The airport keeps its own wall data (`edge.json`).
- **City with no streets of its own** (`kind: "city"`: backdrop between the districts): boxes by area type, as Stage 4 says, set back 20 m from the road, with a continuous wall or front along the road line so that no gap opens into it.
- **Water**: a flat blue plane at its level, with collision off and a "water" trigger: the grey test turns a walker or a vehicle back at 1 m depth. Boats come later.
- **The edge**: on every stretch something stands that a walker meets (`ground.json` `edgeWalker`): a wall of 2 m along the forest and scrub stretches, the river, the airport wall, colony walls. Build it as a grey wall on the edge line where the stretch is not water.
- **Places**: `ground.json` `places` are floating labels and fly mode places (prefixed `place_`): a rock, a ruin, a pond, a gate. A grey marker box of 3 m is enough.
- **The landfill** is the one piece of open ground with height of its own: a cone of 65 m on the outline of area `LANDFILL`, with the haul road GT07 cut into it as a ramp. Until the heights are in, a flat brown-grey slab with the track on it is enough.
- **Checks to add to Stage 4** (they mirror `tools/roads_reach.mjs`): (1) drop a walker at the centre of 200 random open cells: each is reached from the nearest road by a scripted walk with no jump; (2) drive the off-road car along every ground track end to end, and across the Southern Ridge from the ridge track to the rocks track off the track; (3) walk into every closure of a sample of 100: none lets a walker through; (4) at each road end of `road_ends.json` with `type: "dead end"` something stands within 15 m.

## 6. Places for fly mode

`roads/grey_fly_places.json`, 256 places: the 41 landmarks, the 4 exits, the closed arms, 12 interchanges, the hand repairs of the second stitch pass (prefixed Repair), the edge stretches that moved, the 21 drive anchors, the 82 blocks, and since P2-215 the places, the track groups and the named areas of the ground table (prefixed place, Ground, Open ground, Behind a wall, Backdrop). Copy it to `game/data/` under the name the grey world loads; the format is the one of `game/data/fly_places.json` (x, z in metres, headingDeg, heightM).
