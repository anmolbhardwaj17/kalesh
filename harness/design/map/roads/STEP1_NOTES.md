# Road map, step 1: notes

**2026-11-16, later the same day:** the seven decisions below, the edge plan, the interchange fixes and the Metro layer were executed. What changed, every check result and the brief for step 2 are in `STEP1_DONE.md`. The step 2 brief at the end of this file is replaced by the one there. Numbers in this file describe the network before that pass.

Task P2-186, step 1 of 3. Done 2026-11-16. Step 1 is the data, the road rules and the main network. Step 2 is the districts. Step 3 is the stitch, the missions and the drive times.

Read `ROAD_RULES.md` first. This file says what was done, what is still open, and what step 2 must do.

Nothing was built: no game code, no bake, no tiles. No signed file was changed (`world.mjs`, `design_geo.mjs`, `design_play.mjs`, `block_sheet.json`, the stage files and `base/` are as they were). The only file changed outside `harness/design/map/` and `harness/reports/` is `data/SOURCES.json` (two new pins).

## What was done

1. **Data.** OpenStreetMap for the whole frame. Geofabrik's northern zone extract of 2026-11-14 (225 MB), cut with osmium to 28.465 to 28.695 N, 77.055 to 77.305 E: 1.65 million nodes, 318,251 ways, 4,174 relations, 15.8 MB. Pinned as `frame_osm_zone` and `frame_osm` with the ODbL licence and the credit line. `tools/bake/pins.test.ts` passes. Overpass was tried first and was at capacity on both servers, so the extract was used. Tool: `tools/roads_fetch_osm.mjs`. Reader: `tools/roads_osm.mjs` (it also has three look-up commands: `find`, `ways`, `box`).
2. **The layout warp.** `roads/warp.json`, a triangle mesh. Tool `tools/roads_warp.mjs`. Picture `roads_warp.png`. 29 placed groups, 598 triangles, no fold, least scale 0.15. Of the blended ground, half is squeezed to 0.75 or more, over a third lies between 0.3 and 0.75, and 14% is under 0.3.
3. **The rules.** `roads/ROAD_RULES.md`.
4. **The main network.** `roads/main_network.json`. Tool `tools/roads_main.mjs`.

| | |
|---|---|
| Road pieces (one carriageway between two junctions) | 2,053 |
| Carriageway km outside the pilot | 259.9 |
| Real, in true-scale ground | 166.6 km |
| Real road re-drawn in squeezed ground | 88.5 km |
| Invented | 4.8 km |
| Drive-through | 234.4 km |
| Open (in a walkable block) | 19.8 km |
| Closed | 5.6 km |
| Raised (flyover, bridge, viaduct) | 35.1 km |
| Below ground | 2.4 km |
| Named structures | 18 |
| Joins to the baked pilot | 63, worst gap 4 m |
| Rail track | 61.9 km |
| Metro | 82.3 km on six lines |

Centreline lengths against the Stage 1 table (carriageway km halved for a divided road): Barapullah 4.6 against 4.6. Upper Ridge Road 5.3 against 5.3. Mother Teresa Crescent 2.2 against 2.2. Vikas Marg 1.9 against 2.0. Pushta Road 7.8 against 8.1. MG Road 4.0 against 4.4. Airport road 2.0 against 2.3. NH-48 about 6.7 with its ramps against 6.3. So the drive times of Stage 3 should hold. Step 3 measures them.

5. **The drawings.** `roads_main_overview.png` (3,440 px, north up, scale bar) and eight close-ups: the 3 km handover in the south, Dhaula Kuan, Sarai Kale Khan with the Barapullah, the airport, the Cyber City join, the 8 km handover at Qutub, the Ridge, Laxmi Nagar. Dashboard copies `harness/reports/mapdesign/roads_*_v9.jpg (the warp picture is roads_warp_v5.jpg)`. Tool `tools/roads_draw.mjs`.
6. **The place check.** `tools/roads_check_places.mjs`, result in `roads/places_check.json`. Below.

## The place check

261 places are listed: 41 landmarks, 82 blocks, 67 invented names, 31 Metro stations, 10 rail stations, 2 level crossings, 14 structures, 14 closures. Every one is in the file with its nearest road. None is missing from the list.

| Kind | Must be reached | Reached by the main network | Waiting for step 2 |
|---|---|---|---|
| Landmarks | 35 (6 are skyline only) | 32 | Humayun's Tomb (582 m from Mathura Road). Hauz Khas madrasa and lake (488 m). Lal Kot walls (901 m from MG Road) |
| Blocks | 82 | 75 | Khadar tracks. Nalini Nagar Market (325 m from the Ring Road). Humayun's Tomb forecourt. Nizamuddin station. Hauz Khas tank. Sanjay Van edge. Khanna's farmhouse |
| Invented names | 64 (3 have no block yet) | 61 | Khadar tracks. Nalini Nagar Market. Amrai Lane |
| Metro gates | 27 | 25 | Nalini Nagar and Nizamuddin, the two Pink Line gates |
| Stations you can enter | 3 | 2 | Nizamuddin station |
| Level crossings | 2 | 2 | |
| Structures | 11 | 11 | |
| Closures | 14 | 10 | See "Closures" below |

Every "waiting" place needs its own approach street (a station road, a tomb forecourt road, a farm lane, a dirt track). Those are not main roads. Step 2 draws them, and the check must then show all of them reached.

**Against the map data.** 28 places were compared with OpenStreetMap.

- 21 are within 110 m.
- **Malcha Mahal was 530 m off in the sketch** (the question Stage 1 left open). The real place is at x -4.72, y -0.37 km. Its game position did not change. The warp now carries the right real ground to it.
- Hauz Khas complex 155 m and the Cyber City marker 231 m: the design points sit on a different corner of a large place. Fine.
- Purani Rangshala is 2.5 km from the real Rabindra Rangshala, on purpose: the design puts the ruined theatre and the cross link at the middle of the Ridge. Both are labelled as placed by design.
- The Lotus Temple skyline marker is 2.4 km from where the real temple lands. Akshardham is 327 m off. Both are skyline only. Step 3 should move the two markers to the warped positions so they sit on the right bearing.

## The hardest blends

1. **Small true-scale blocks in hard-squeezed ground.** A smooth field (harmonic) piles the whole squeeze against a small block and folds there. Solved with the triangle mesh: each gap is squeezed evenly between the pieces round it, and a flip is a build failure.
2. **Bends that sharpen.** NH-48 from Dhaula Kuan to Mehmaanpur is 6.4 km in real life and 1.8 km in the game (scale 0.28). Its gentle bends became hairpins. Solved by re-drawing: strong smoothing where the ground scale is under 0.5, with the class radius as the floor. NH-48 is now one sweep. 13 short pieces still fail the radius rule and are listed.
3. **The handover at the 3 km circle and at block edges.** The scale jumps there, so a straight road would kink. Solved by pulling the first points of the blended road onto the straight-on line of the true-scale road. See the close-up of Safdarjung's Tomb to INA.
4. **One road, many names.** The Ring Road south arc is "Mahatma Gandhi Marg" plus five named flyovers plus unnamed pieces. Name matching left holes. Solved by gap bridging on the real graph (72 stretches added) and by stitching ends within 80 m (8 short stitches, each marked).
5. **Dhaula Kuan, AIIMS, Terminal 3, Cyber City.** Kept as true-scale blocks so loops and ramps are not squeezed. The Terminal 3 forecourt was outside the airport footprint and was added to it.
6. **MG Road.** The real road runs by Andheria Mor, 2 km south of Mehrauli. With Mehrauli placed, that line falls outside the map edge. Drawn by hand from the signed sketch, west out of Mehrauli to Mall Mile, with the Metro viaduct beside it. It is a real road on our own line (blended, real name).
7. **The airport road.** The real approach is a knot of unnamed slip roads past three terminals. Drawn by hand as one road from the Mehmaanpur flyover past Udaan City to the true-scale Terminal 3 loop.
8. **Pushta Road.** The old bund road is cut up in the map data by a new elevated expressway. Drawn by hand as one plain bund road. The expressway is left out.
9. **Laxmi Nagar.** The sketch pinned three points on the floodplain so close to Laxmi Nagar that the block could not stay rigid, and Vikas Marg turned 30 degrees inside it. Solved by dropping those three junction pins and giving Laxmi Nagar a 120 m pad. Vikas Marg now runs true through the market blocks.
10. **The Ridge.** The real cross link (Shankar Road) meets the Ridge road 1.4 km north of where the design wants it. The Ridge road itself is the real road, re-drawn. The cross link is invented (Mandir Marg link), and so is the lane to Malcha Mahal (Bistdari Road: the forest track is not in the map data).

## Owner review, 2026-11-16

The owner accepted all seven decisions of step 1 with their defaults. They are recorded here. **None is executed yet.** They are carried out after the edge pass (`EDGE_PLAN.md`), because the edge pass may change some of them.

| # | Decision | Accepted | When it is carried out |
|---|---|---|---|
| 1 | One warp for roads and ground | Yes. The ground outside the pilot is made again through `roads/warp.json` | With the heights task |
| 2 | Cyber City blocks | The six Gurugram blocks move beside NH-48, on the real layout | Run 2d. The block sheet changes then |
| 3 | Udaan City | Kept as designed, 1 km west of NH-48, as an inset | Run 2d |
| 4 | The ISBT bridge to Shastri Park | Shown, and closed | After the edge pass (it is one of the closed arms there) |
| 5 | The Red Line viaduct at Kashmere Gate | In, as skyline | Run 2b |
| 6 | The east bank elevated expressway | Later, as skyline | After the first release, with the other skyline pieces. To be added to `DEFERRED.md` by the orchestrator |
| 7 | The closure list changes | Accepted | Superseded in part by the edge pass: `EDGE_PLAN.md` section 3 is the new list once the owner approves it |

**New before step 2: the edge pass.** The owner asked how many roads and bridges leave the map and whether the map can have a rounded edge on natural borders with only a handful of believable exits. The plan is `roads/EDGE_PLAN.md` with `edge_today.png` and `edge_plan.png`. It is a plan only. Nothing in `main_network.json`, `warp.json`, the block sheet or the design files was changed by it.

## Open issues

**For the owner to decide.**

1. **One warp for roads and ground.** The signed ground model was made with an older warp that folds. Roads now use `roads/warp.json`. The ground outside the pilot should be made again through the same warp, so a road sits on the ground that is really under it. The treatment (bare earth, 90 m smoothing, 25 m grid) does not change, and the pilot does not change. It changes the picture and the spot heights of Stage 1 section 8 outside the pilot by a few metres. Recommended: yes, as part of the heights task.
2. **Udaan City.** The block sheet has it 1 km west of NH-48, half way to Terminal 3. The real hotel district sits right at the junction, beside Mehmaanpur. Kept as designed, as an inset with its own streets, because it gives the airport road a beat. The other choice is to move it three tiles east to the junction.
3. **A fourth bridge.** The ISBT bridge to Shastri Park is real and inside the map edge. The design does not mention it. Its two approach roads now end loose at x 0.91, y 6.61. Recommended: one more closure, at the west end ("bridge closed for repair, use the Loha Pul").
4. **The Red Line viaduct** crosses the Kashmere Gate strip in real life, above ISBT. The design keeps six lines and not this one, so it is dropped. It would be a strong skyline piece for almost no cost. Yes or no.
5. **The elevated expressway on the east bank** is left out. Yes or no to a skyline viaduct there later.

6. **Cyber City blocks sit across the real road.** The block sheet drew the Gurugram blocks from the sketch, where NH-48 passes east of the towers and runs south. In the map data NH-48 passes north-west of Cyber City and runs south-west, so it now cuts the towers block (GG-02) corner to corner, ends at the Sector 99A block, and MG Road meets Mall Mile at a sector road and not at the towers. See `roads_closeup_cyber_city.png`. Nothing is mirrored and nothing is wrong in the data: the six Gurugram blocks need to be re-seated on the real layout (towers and Cyber Adda south-east of NH-48, the Naka on it, Mall Mile on MG Road). That moves their tile ids in the block sheet. Recommended: re-seat them in run 2d and show the owner the before and after.

**Closures: changes to the list of Stage 1 section 11.**

| Closure | Change |
|---|---|
| NH-48 south (toll plaza) | The real road leaves the Cyber City block to the south-west, not the south-east. The closure moves to about x -7.4, y -6.8. The sketch position (x -6.45, y -7.3) now closes the Gurugram sector road (Metro works), which gap G15 already asks for |
| Mathura Road south | The road reaches the edge at x 2.68, y -3.86, 700 m from the sketch mark. Move the mark |
| Loha Pul east landing | The mark is 900 m east of the landing. Move it to the landing at about x 2.5, y 5.62 |
| Blue Line and Pusa Road | No road reaches the mark yet. Step 2 (the Ridge) draws the Pusa Road stub from the statue |
| Cantonment gates | A side closure on the south arc. Step 2 (Airport road) |
| Airport perimeter | Inside the closed set. Fine |
| New: Ring Road east of the Seva hospital | The south arc is cut where the design ends it. It needs a closure (flyover works) |
| New: the ISBT bridge | Item 3 above |
| New: Aurobindo Marg south of the Mehrauli turn | A 400 m stub runs on toward Andheria Mor. Close it at the turn or cut it |

**For step 2 and step 3.**

- 15 loose ends are listed in `main_network.json` `loose`. Besides the ones above: the Hauz Khas road stops 150 m short of the village gate, two forecourt roads at Terminal 3, and nine block streets that end at a block edge and need a side closure.
- Three small parts are not yet joined to the network: 1.1 km of Sarojini block streets, a piece of Kartavya Path by Rashtrapati Bhavan, and the Terminal 3 loop (joined only by the hand-drawn airport road). The rule "one network" must hold after step 2.
- 13 pieces are tighter than their class radius (`radiusOk: false`).
- The 8 stitches (`stitch: true`) are straight joins of 13 to 35 m. Each becomes a proper junction in step 2.
- Structure heights are design values. The elevation solve sets them.
- Flyovers and bridges in squeezed ground are not yet checked against their least length.
- Two carriageways of one road can touch after smoothing. The lane model's pairing must hold them apart.
- The Lutyens zone keeps every secondary and tertiary avenue (the real web). Stage 1 lists 12 avenues, 19 km. Step 2 (Raisina and Lutyens) decides which of the rest stay open and which get a security post.
- Dropped main roads are listed in `droppedMajor`. The largest: the Dwarka Expressway (16.7 km), the Mehrauli to airport road (9.5 km), the east bank expressway (11.9 km), the Ring Road east of AIIMS and north-west of Dhaula Kuan (6.4 km).
- Edits this design still needs outside this folder (not made): `TECH.md` "World layout" and `MAP_REPAIR.md` "District frames" still describe the older placement (factor 0.5, one frame per far block, hand connector files). They should point to `roads/warp.json` and this folder.

## The brief for step 2

**Goal.** For every district: every street of every block, the side closures, the invented lanes, the zones with their blend belts, on one sheet per district. Then the place check must show every place reached.

**Read first.** `roads/ROAD_RULES.md`. This file. `MAP_DESIGN.md`. `STAGE2_DISTRICTS.md` (the district's section). `block_sheet.json`. `STAGE3_PLAY.md` sections 3, 5 and 6 (missions, chase loops, shortcuts, galis and roofs). `tools/design_play.mjs` (block rectangles) and `tools/design_geo.mjs`.

**Use, do not rewrite.** `roads/warp.json` through `tools/roads_warp.mjs` (`realToGame`, `gameToReal`, `groundKind`). The frame OSM through `tools/roads_osm.mjs`. `roads/main_network.json` is the frame the district streets hang on: do not move a main road. If a main road must change, change the rule or the corridor table in `tools/roads_main.mjs`, run it again, and say so in the notes.

**Batches.** Old Delhi alone, then three runs.

| Run | Districts | Why together |
|---|---|---|
| 2a | Purani Dilli | The densest. 12 blocks, the galis, the roof route, the famous lanes. All inside the pilot |
| 2b | Station, Connaught Place, ITO and the riverfront, Kashmere Gate | The rest of the built centre. Kashmere Gate adds the north strip and the fourth bridge |
| 2c | Raisina and Lutyens, South spine, Jamna paar, The Ridge | The true-scale core outside the pilot and the first blended ring: the 3 km handovers |
| 2d | Hauz Khas and Mehrauli, Airport road, Gurugram | The far blocks and the 8 km handover. Gurugram starts by re-seating its six blocks on the real layout (open issue 6). Mehrauli starts by fixing where Aurobindo Marg turns into MG Road (the Kalka Das Marg turn north of the Qutub complex) |

**Inside the pilot** (2a, 2b, parts of 2c): the baked roads stay exactly. Step 2 does not redraw them. It writes, per block: which baked streets are open, which are closed and how, which names sit on which street, and any invented lane the block needs (as an add patch for the bake, `MAP_REPAIR.md` "Add patches"). Read the baked graph from `data/pilot_centre/graph_repaired.json` or `base/pilot_base.json`.

**Outside the pilot.** Per block: take the real streets inside the block's real footprint (the game rectangle carried back with `gameToReal`), keep and drop by `ROAD_RULES.md` section 5, add invented lanes by section 11, close side roads by section 10. A block that the warp does not hold rigid (Udaan City, Mehmaanpur, the Ridge blocks, Bela basti, Khadar tracks) is an inset: its streets are drawn in game space from the real pattern or invented, and joined to the main network by hand.

**Outputs, per district `<ID>`.**

1. `roads/districts/<ID>.json`: the streets (same fields as `main_network.json` `roads`, plus `block`), the side closures (`at`, `kind`, `leadsInto`), the zones (`block`, `type`, polygon in game km) and the blend belts (the two zones, the belt line, the width).
2. `roads/district_<nn>_<ID>.png`: the sheet. Roads by class with flyovers, tunnels, underpasses and side lanes, rail, Metro, water, every landmark and named place, real against invented styles, the zones as flat colour with the belts as gradients, a scale bar. A dashboard copy `harness/reports/mapdesign/roads_district_<ID>_vN.jpg`.
3. `roads/STEP2_NOTES_<run>.md`: what was done, what was dropped and invented with counts, open issues, anything the owner must decide.
4. `tools/roads_district.mjs` (one tool for all districts, driven by a small table per district) and an update of `tools/roads_check_places.mjs` so it reads the district files.

**Done when.** For each district of the run: every block of the sheet has two ways in for a vehicle and three on foot (or its closure is listed). Every invented name of the block sits on a street or a place. The place check lists no place of that district as not reached. Every road end is a junction or a closure. Every zone has a belt to each neighbour. The sheet has been read at 1,600 px by the agent that made it.

**Step 3, after all four runs.** Stitch the districts and the main network into one file. Replace the stitches with junctions. Fix the 13 tight curves and check every structure against its least length. Route every mission leg and chase loop of Stage 3 on these roads and recompute the drive times (`tools/route.mjs` reads the sketch today and must read these files). Move the closure marks. One overview and one sheet per district for the owner's review.
