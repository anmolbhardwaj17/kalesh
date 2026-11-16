# Step 1 done: what was executed, what the checks say, and the brief for step 2

**2026-11-16, step 2 has started.** The tool job (one centre line for twin carriageways), the owner's last decisions (the three flyovers, the Mehmaanpur move, the Yellow Line) and batch 2a (Purani Dilli) are done. What changed, the check table before and after, and the brief for batch 2b are in `districts/PD_NOTES.md`. Problems 1, 2 and 5 of section 4 below are closed. Problem 3 (tight curves) is not: 24 pieces now. The numbers below describe the end of step 1.

**2026-11-16, step 2 is done.** Batches 2b, 2c and 2d followed (`districts/2B_NOTES.md`, `2C_NOTES.md`, `2D_NOTES.md`). All twelve districts have their streets, and no place of section 6 is left unreached. Decision 2 of section 2 (the six Gurugram blocks beside NH-48) is done. The brief for step 3, the stitch, is `districts/2D_NOTES.md` section 8.

Task P2-186. Executed 2026-11-16, in one pass, after the owner's reviews of the same day. Rules: `ROAD_RULES.md` (sections 16 to 19 are new and binding). The plan he read: `EDGE_PLAN.md`. The first round of step 1: `STEP1_NOTES.md`.

Nothing here is game code or baked tiles. It is the road plan of the whole map outside the built pilot, as data and drawings.

## 1. What was executed

| Subject | What changed | Where |
|---|---|---|
| The seven step 1 decisions | See section 2. Five are done, two are left for step 2 with the reason | |
| The edge | The map edge is the approved one: 18 stretches, each formed by something real. Natural stretches (river, forest, scrub) are eased. Man-made ones are straight. 52.2 km round, 110.0 km2 (was 52.3 km and 120.6 km2). Every block is inside it | `edge.json`, `edge_plan.png`, `tools/roads_edge_data.mjs` |
| Exits | Four manned borders: X1 Gurugram toll plaza (NH-48), X2 Badarpur post (Mathura Road), X3 Ghazipur naka (NH-9), X4 GT Road naka (Ring Road north). Every road that reaches the edge ends at one of them | `main_network.json` `closures` |
| Turn-backs | Seven main roads turn back inside the map instead of ending: L1 the east loop, L2 IFFCO Chowk, L3 the Bhogal road, L4 ISBT, L5 the statue, L6 Mehrauli, L7 South Extension (new) | `edge.json` `loops` |
| Closed side arms | Eleven, each at a junction, each with its Delhi reason | `edge.json` `closedArms` |
| The airport | A designed airport, not a copy: 5 corners, 9.2 km of 3 m wall with lights and towers, four runways on the real headings all pointing west, a perimeter road inside the wall, Terminal 3 and the airport road as they were. The wall's city side is 300 m west of NH-48 | `edge_airport.png`, `closeup_airport` |
| The backdrop ring | New rule for the whole map: 3 km of city beyond the edge, 5 km where the view is open, 10 km under each climb-out. How it is built, what is seen from where, how a flight uses it | `ROAD_RULES.md` section 19, the pale band on `edge_plan.png` |
| AIIMS and the interchanges | Each interchange has a true-scale footprint in the layout warp. AIIMS and INA are one true-scale piece with every loop as in the map data. Rule I6: no arm ends as a stub | `roads_closeup_aiims.png`, `interchanges_after.png` |
| The AIIMS east arm | The Ring Road runs on east 1.45 km to the South Extension junction and turns north up Bhishma Pitamah Marg to Lodhi Road. The two arms beyond the junction are closed at the junction | `EDGE_PLAN.md` top, point 3 |
| Stubs removed | The north-west Ring Road arm at Dhaula Kuan with its ramps, the Outer Ring Road deck at the IIT crossing with its slips, the U-turn underpass east of AIIMS, the service slips between AIIMS and IIT, the river arm of the Barapullah. Then every loose end is cut back to its last junction on every build: 33 pieces, 11.3 km in the final build | `tools/roads_main.mjs` |
| The east loop | NH-9 and its side road now run from the Nizamuddin bridge to the Ghazipur exit. Mother Dairy Road reaches NH-9 by Patparganj Road, as it does in the city | `closeup_laxmi_nagar` |
| The Metro | Its own layer: 7 lines (the Red Line as skyline), each one unbroken chain in its real colour with its real level per stretch, portals, and the 31 stations of the design. It is no longer in the road network file | `metro.json`, `metro_map.png`, `metro_map_centre.png` |
| The five choices | Udaan City moved to the real hotel site by the Mehmaanpur junction, with its station. The far side of the airport is cut (the wall). The edge moved out at the golf course for the Yellow Line. The Pink Line is two gates and no track. The hero strip at Dhaula Kuan sits on the real cloverleaf. Interchanges that do not fit are shown, not forced (section 4) | `design_play.mjs`, `block_sheet.json`, `design_geo.mjs` |
| Smaller | Akshardham is a near landmark at its real place (was skyline). The line to Rewari past the airport is dropped. Roads in ground that is not squeezed keep their real shape (no re-drawing). A road may end at a walkable block or at the Terminal 3 forecourt | |

Three blocks moved in the design files (their 250 m tiles in `block_sheet.json` are remade):

| Block | Was | Is | Note |
|---|---|---|---|
| AR-02 Udaan City | x -6.5, y -3.5 | x -5.75, y -3.0 | The real hotel district, true scale with Mehmaanpur |
| AR-S1 The apron | x -8.25, y -3.0 | x -8.0, y -3.25 | On the apron of the designed airport |
| AR-H1 Dhaula Kuan hero strip | 0.5 by 0.25 km at x -5.0, y -1.75 | 0.5 by 0.5 km at x -4.5, y -1.5 | On the real cloverleaf. **It is twice the area (0.25 km2).** If the hero budget is tight, cut it back to the cloverleaf's north half |

## 2. The seven step 1 decisions

| # | Decision (owner accepted all) | Status |
|---|---|---|
| 1 | One warp for roads and ground | **Roads, rail, Metro, water, green and the edge: done.** The ground height model is not yet re-made through this warp. It belongs to the heights work (`tools/extract_dem.mjs`), which must read `roads/warp.json` instead of its own blend. See section 5 |
| 2 | Move the six Gurugram blocks beside NH-48 | **Not done.** The blocks need their streets to be seated properly. It is the first job of batch 2d |
| 3 | Udaan City | Superseded by choice 8: moved to the real hotel site. Done |
| 4 | The ISBT to Shastri Park bridge is shown but closed | The closure stands at its mouth. **The deck itself is not drawn**: its ways have no name in the map data and the builder did not pick them up. Batch 2b draws it |
| 5 | The Red Line viaduct at Kashmere Gate is skyline | Done: in `metro.json` as a skyline line, 4.2 km, no stations |
| 6 | The east bank elevated expressway is skyline, later | It is part of the backdrop ring now (section 19). Not drawn |
| 7 | The closure list changes | Done, and replaced: four exits and eleven closed arms instead of the fourteen closures of Stage 1 |

## 3. Check results (final build)

| Check | Result | Before this pass |
|---|---|---|
| Layout warp folds | **0** flipped triangles of 718. 37 rigid groups, 380 control points. Least scale 0.15 (the limit). Largest stretch 1.85. Anchors land within 0.05 m | 0 of 598, 29 groups |
| Pilot joins | **66**, worst gap 4 m | 63, worst 4 m |
| Loose road ends | **0** | 15 |
| Road ends at the edge that are not an exit or a listed arm | **0** of 28 | 4 closures not reached |
| Exits reached by a road | **4 of 4** | |
| Closed arms at a junction | **11 of 11** | |
| Blocks inside the edge | **All 82** | |
| Places (262 listed) | Landmarks 33 of 36 reached. Blocks 74 of 82. Names 60 of 64. Metro gates 25 of 27. Rail stations 3 of 3. Level crossings 2 of 2. Structures 11 of 11. The misses are listed in section 6 with the batch that reaches each | Landmarks 33 of 36, blocks 75 of 82 |
| Interchanges (rules I1 to I6) | 24 found. **20 pass, 4 fail.** I2 loose slips 0. I3 squashed loops 0. I6 stub arms 0. I1 not whole at true scale: 4. I4 crossing at one level: 2 | 23 found, 12 pass, 11 fail |
| Metro M1 unbroken | Six lines are one chain each. The Rapid Metro loop is drawn in three pieces whose ends meet within 15 m | Scattered pieces |
| Metro M2 ends | Every end is a real terminus, an edge crossing or a Pink Line gate | |
| Metro M3 levels | 61.2 km of track on six lines: 38.7 km underground, 0.9 km at grade, 21.7 km elevated. 8 portals. The Pink Line is two gates with no track | All drawn as above ground |
| Metro M4 above ground beyond the edge | **0 km.** Underground beyond the edge: 0 km on the lines with track (the Pink Line has none) | |
| Metro M5 stations on their line | All 31. Six sit more than 250 m from the design mark, because they are placed at the real station: Hauz Khas (607 m), Shivaji Stadium (394 m), Central Secretariat (341 m), Terminal 3 (317 m), Nawab Market (315 m), Nizamuddin (284 m) | |
| Railways | 52.0 km. **0** loose ends inside the map | |
| Tight curves on re-drawn roads | 16 pieces (section 4, problem 3) | 13 |

The network now: 2,087 pieces, 287.5 km. 193.4 km as in the map data, 82.4 km re-drawn in squeezed ground, 11.7 km invented (10.6 km of that is the airport perimeter road, which is closed). 36.7 km raised, 2.4 km below ground.

## 4. Problems. Nothing here was forced through

**1. Four interchanges are not whole at true scale. They need your call, one by one** (`interchanges_after.png` shows each beside its real layout).

| Interchange | Why it does not fit | What I recommend |
|---|---|---|
| The Aurobindo Marg flyover over the railway, north of INA | It lies between the 3 km circle and the AIIMS and INA piece, where 1.6 km of city is 0.5 km in the game. The flyover alone is 0.7 km long. Its slips cross the main line at one level | Keep it as a plain bridge over the railway, 250 m long, with no slips |
| The Bhikaji Cama Place flyover on the Ring Road | Squeezed to 0.31 between Dhaula Kuan and Hauz Khas. The road it crosses is not in the map | Remove the deck. The Ring Road runs at ground level there |
| The south ramps of Dhaula Kuan on NH-48 | They reach into the hardest squeeze of the map (0.15, between Dhaula Kuan and Mehmaanpur) | Remove the two ramps. The cloverleaf itself is whole |
| Nizamuddin: Mathura Road and the Lodhi Road flyover | The interchange is whole. One tenth of its length is the Barapullah deck running on west into squeezed ground, where its two carriageways cross once | Nothing to decide. It is problem 2 |

**2. Twin carriageways in squeezed ground.** The two sides of a divided road are still re-drawn one by one, so squeezing pulls them together. They cross in two places (both in the table above). I tried setting each carriageway to the left of its direction of travel at the class spacing. It made things worse (tight curves went from 16 to 24, more crossings on the Barapullah decks), so I took it out. The right fix is to re-draw one centre line per road in squeezed ground and set both carriageways off it. It belongs with the lane-level road model, or as the first tool job of step 2.

**3. Tight curves: 16 pieces.** The worst is NH-48 just south of Dhaula Kuan: a bend of 59 m radius where the ground is squeezed to 0.15. Four more are on NH-48 between Mehmaanpur and Rangpuri (30 to 66 m), three on the Barapullah deck (44 to 107 m), three on the NH-9 bridge approach (92 to 149 m), four short pieces of Aurobindo Marg (27 to 92 m) and one of Panchkuian Road (33 m). A motorway wants 250 m. Curing the NH-48 ones means moving the Mehmaanpur and airport pieces about 400 m further out along the expressway, which moves three blocks. I did not do that without asking.

**4. The South Extension junction is not true scale.** Its footprint did not fit beside AIIMS. It is a flat junction, re-drawn at 0.33 to 0.66 scale, and it passes every rule that applies to a flat junction. It will look a little tight until its district is drawn (batch 2c).

**5. The Yellow Line no longer follows the map data south of Hauz Khas.** The real line reaches its Qutub Minar station 1.3 km south of the minar, which in the game is the bottom edge of the map, and then it had to double back. It now follows the signed sketch: a tunnel west from Hauz Khas, a portal, and the viaduct beside MG Road. Say so if you want the real course instead.

**6. The man-made edge stretches are straight but not yet fitted to their real lines.** Ten stretches (walls, rail, bunds, the drain) are drawn as straight runs from the plan sketch. Each is fitted to its real line when its district is drawn in step 2.

**7. The Stage 1 to 4 sheets still show the old edge and the old place of three blocks.** `design_geo.mjs` and `design_play.mjs` are changed, so one run of the stage tools redraws them. I did not run them in this pass and have not checked that they run clean.

**8. Small.** The east end of Vikas Marg closes at the end of the Laxmi Nagar blocks, not at the Mother Dairy junction as planned. The hero strip at Dhaula Kuan doubled in area (section 1).

## 5. Not done, and why

| Item | Why | Goes to |
|---|---|---|
| Ground heights through the new warp | It is the heights tool's job, and no road height was changed in this pass | Heights work, before step 3 |
| The six Gurugram blocks beside NH-48 | Needs the district's streets | Batch 2d |
| The ISBT to Shastri Park bridge deck | Unnamed ways in the map data | Batch 2b |
| Akshardham's access road | Not a main road. The landmark is 1 km from NH-9 with no road | Batch 2c |
| Udaan City's streets | The block is on its real site, 200 m from NH-48 with no road yet | Batch 2d |
| Fitting ten edge stretches to their real lines | Each belongs to a district | Batches 2a to 2d |
| One centre line for twin carriageways | Problem 2 | First tool job of step 2, or the lane model |
| The three interchange decisions | Yours | Before batch 2c |

## 6. Places not reached yet, and which batch reaches them

| Place | Batch |
|---|---|
| Humayun's Tomb and its forecourt, Nizamuddin station block | 2c |
| Khadar tracks (the floodplain) | 2c |
| Nalini Nagar Market and the Nalini Nagar gate | 2c |
| Hauz Khas madrasa, lake and tank ruins | 2d |
| Lal Kot walls and the Sanjay Van edge | 2d |
| Khanna's farmhouse, Amrai Lane | 2d |
| Udaan City: block, name and station | 2d |

All are places a main road should not reach. Their own streets do.

## 7. The brief for step 2: district streets

**Goal.** Every district gets its streets and lanes, so every block, landmark, gate and named place is reached, and no street ends in nothing. Same rules as step 1 (`ROAD_RULES.md` sections 5 to 14), plus:

- A street joins the main network of `main_network.json` at a junction, never mid-curve and never inside an interchange footprint.
- True-scale ground (a block, the core, a footprint) takes its streets from the map data by class. Squeezed ground takes only the streets a block or a named place needs, re-drawn. Invented streets fill what is left, by area type (section 13).
- Rule I6 holds for streets: a street ends at a junction, a block, a gate or a closure of section 10. Run the builder's stub cut and the place check after every batch.
- Each man-made edge stretch of the district is fitted to its real line (section 17, point 3), and its backdrop is named (section 19, point 6).
- Each interchange of the district gets an inset at 600 px per km (rule I5).
- Every batch ends with: `places_check` with no miss left in that district, the interchange check with no new failure, 0 loose ends, a district sheet and close-ups, drafts to the dashboard and history.

**Before the batches: one tool job.** Re-draw twin carriageways from one centre line in squeezed ground (problem 2), and re-run the interchange check. Expected: I4 goes to 0.

| Batch | Districts | Must do |
|---|---|---|
| 2a | Purani Dilli | The old city lanes outside the built pilot. Jama Masjid, Chandni Chowk and Kagazi Bazaar gates. The Ring Road's edge along the river |
| 2b | The station, Connaught Place, ITO, Kashmere Gate | The ISBT bridge deck, drawn and closed. The Rani Jhansi ramp arm. The Red Line skyline over Kashmere Gate. The rail yards edge fitted to the real yard |
| 2c | Raisina and Lutyens, the south spine, Jamna paar, the Ridge | Humayun's Tomb, the Nizamuddin station block, Nalini Nagar, the Khadar tracks, Akshardham's access road from NH-9. The South Extension junction with its two closed arms. The Bhogal road. The east loop's side streets and the Ghazipur naka plaza. The three interchange decisions applied |
| 2d | Hauz Khas and Mehrauli, the airport road, Gurugram | Re-seat the six Gurugram blocks beside NH-48 first. Udaan City's streets. Hauz Khas village and tank, Lal Kot, Amrai Lane. IFFCO Chowk and the toll plaza. The airport forecourt lanes and car park, which close the two forecourt ends. The designed airport's gates |

**Inputs for step 2.** `main_network.json` (roads, joins, closures, destinations), `edge.json`, `metro.json`, `warp.json` with `interchange_footprints.json`, `places_check.json` (the misses), `block_sheet.json`, and the area types of `ROAD_RULES.md` section 13.

**Step 3 after that**, as planned in `STEP1_NOTES.md`: the stitch, the missions and the drive times. The ground model through the warp must be done before it.

## 8. Files of this pass

All under `harness/design/map/`.

- Rules and notes: `roads/ROAD_RULES.md`, `roads/EDGE_PLAN.md`, `roads/STEP1_NOTES.md`, this file.
- Data: `roads/warp.json`, `roads/main_network.json`, `roads/edge.json`, `roads/metro.json`, `roads/interchange_footprints.json`, `roads/interchange_check.json`, `roads/places_check.json`, `roads/frame_layers.json`, `roads/edge_inventory.json`, `roads/edge_airport.json`, `block_sheet.json`. Kept as the record of the plan: `roads/edge_proposed.json`, `roads/metro_plan.json`.
- Drawings: `roads/roads_main_overview.png`, ten `roads/roads_closeup_*.png` (new: `aiims`), `roads/edge_plan.png`, `roads/edge_today.png`, `roads/edge_airport.png`, `roads/metro_map.png`, `roads/metro_map_centre.png`, `roads/interchanges_after.png`, `roads/interchanges_before.png`, `roads/interchange_aiims_before.png`, `roads/roads_warp.png`.
- Tools: `tools/roads_edge_data.mjs` (new: the edge, exits, loops, arms, airport and ring in one place), `tools/roads_warp.mjs`, `tools/roads_main.mjs`, `tools/roads_edge.mjs`, `tools/roads_metro.mjs`, `tools/roads_check_interchanges.mjs`, `tools/roads_check_places.mjs`, `tools/roads_draw.mjs`, `tools/design_geo.mjs`, `tools/design_play.mjs`.
- Dashboard and history copies (1600 px): `roads_main_overview_v15`, `roads_closeup_*_v15`, `roads_edge_plan_v13`, `roads_edge_today_v13`, `roads_edge_airport_v13`, `roads_metro_map_v9`, `roads_metro_map_centre_v9`, `roads_interchanges_after_v14`, `roads_warp_v6`.
