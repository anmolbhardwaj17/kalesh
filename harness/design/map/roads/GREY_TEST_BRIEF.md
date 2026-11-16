# Brief: the grey drivable test on the final road map

For the builder of the grey test (STAGE4_GREY_TEST.md, tasks 1 to 4). Written 2026-11-16 by the stitch of the road map (P2-186 step 3). It says what to read, in what coordinates, and what each check of Stage 4 needs from the data. It does not change Stage 4: where Stage 4 says "the roads of design_geo.mjs and world.mjs", read "the roads of roads/final_network.json".

**Before task 1.** Nothing. The second stitch pass closed every item of the first: the Ring Road, the Barapullah and the Nizamuddin bridge head run through, and every row of the check table of `FINAL_MAP.md` passes. Read its section 8 for what is by design.

## 1. What to read

| File | What it gives |
| --- | --- |
| `harness/design/map/roads/final_network.json` | The roads. `nodes[n]` is a junction [x, y] in km. `pieces[]`: `a`, `b` node numbers; `pts` the centre line in km; `oneway` (travel runs a to b); `level` (0, 1, 2, -1); `structure` (kind, heightM: a design height until the solve); `widthM` wall to wall; `cls`; `pattern`; `kind` (speed class); `status` (open, drive, backdrop, set, closed); `access` (car, auto, scooter, foot); `src`; `d` district. 14505 pieces |
| same file, `exits`, `closedArms`, `closures`, `gates`, `uturnGaps`, `levelCrossings` | Every closure object: 4 exits (with the U-turn line where there is one), 13 closed arms (junction, a mouth of 30 m, the reason to print), 2098 side closures (at, kind, what it leads into; the ones the stitch added carry `by`), 95 gates, 2 level crossings |
| same file, `addPatches`, `footLayers`, `repairs` | What is not in any bake: drawn streets and ramps, added lanes, U-turn gaps, foot layers. `repairs.medianCrossingsMade` lists the 33 crossings of a median |
| `roads/edge.json` | The edge polygon, the stretches with what forms each, the airport (wall, runways, apron, landside), the backdrop ring |
| `roads/metro.json` | One chain per line with the level of each stretch, portals, stations (gate, built). Viaducts as decks on pillars; underground stretches are not built, only their gates |
| `roads/main_network.json` `rail`, `centreLines` | Rail outside the pilot. The centre line of each divided road in squeezed ground, with its half spacing, for the lane model |
| `roads/frame_layers.json` | Water, green and closed land outside the pilot |
| `roads/warp.json` | Where a real point lands. The ground of the frame must be made through it (one ground model, `tools/bake/heights.ts oneGround`) |
| `block_sheet.json`, `roads/districts/<ID>.json` `zones`, `belts`, `places` | Blocks as slabs by tier. Building zones and blend belts for the boxes. Named places for the floating text |
| `roads/drive_times.json` | The legs, trips and loops with the numbers the design expects: the drives menu and the travel budget check compare against it |
| `roads/grey_fly_places.json` | 206 places for fly mode, x and z in metres |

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
| Reach: every walkable block from every other; no drive-through road ends in a stub | `access` and `oneway` of the pieces. A scripted car, auto and two-wheeler | One part for each vehicle. 0 loose road ends. 0 km that a car cannot reach or leave, apart from 6.192 km by design at the exits and closed arms (FINAL_MAP.md section 8, item 1) |
| Map edge: every road that reaches the edge ends at a closure object; nothing beyond can be reached | `exits`, `closedArms`, `edge.json` | 3 pieces pass the line: the ramps of exit X4 (fine, the booths stand on the line) |
| Travel budget: no auto leg over 5 min, no other over 6 | `drive_times.json` `missionLegs` | Over today: M01 leg 2 5.6 min; M21 leg 1 5.1 min |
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

## 5. Places for fly mode

`roads/grey_fly_places.json`, 206 places: the 41 landmarks, the 4 exits, the closed arms, 12 interchanges, the hand repairs of the second stitch pass (prefixed Repair), the edge stretches that moved, the 21 drive anchors and the 82 blocks. Copy it to `game/data/` under the name the grey world loads; the format is the one of `game/data/fly_places.json` (x, z in metres, headingDeg, heightM).
