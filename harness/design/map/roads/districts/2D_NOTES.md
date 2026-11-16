# Road map, step 2, batch 2d: Hauz Khas and Mehrauli, the Airport road, Gurugram

Task P2-186. Done 2026-11-16. Design data and drawings only: no game code, no bake, no tile was changed.
Rules: `../ROAD_RULES.md` (section 20, points 29 to 36 are new; sections 0 and 7 changed). The run before: `2C_NOTES.md`.

This is the last district batch. All twelve districts have their streets now.

**2026-11-16, later: step 3, the stitch, is done (`../FINAL_MAP.md`).** The parked defaults of section 8 B are applied (one of them in part), the items of section 8 C are done or recorded, and every leg is measured on one network with the one-way sense. The stitch found defects these checks could not see: read `../FINAL_MAP.md` sections 2 and 8 before building from any district file.

This run did five things, in this order:

1. **The six Gurugram blocks were re-seated beside NH-48** (decision 2 of step 1).
2. **Two joins of the main network were mended**: IFFCO Chowk, and the Airport road at Terminal 3.
3. **Batch 2d.** The streets of three districts.
4. **The edge stretches of these districts**, measured against the map data.
5. **The whole chain was run again** and every number of the check table was read.

The warp, the edge and the Metro were not changed. The main network was built again: three pieces differ (section 3).

## 1. The check table, before and after

"Before" is the end of batch 2c (`2C_NOTES.md` section 1). "After" is the final build of this run.

| Check | Before | After |
|---|---|---|
| Layout warp folds | 0 of 740 triangles. 39 groups, 391 points. Least scale 0.15 | **The same.** The warp was not run: the re-seat needed no change to it (section 2) |
| Pilot joins | 66, worst gap 4 m | **66, worst 4 m** |
| Loose road ends, main network | 0 | **0** |
| Road ends at the edge that are not an exit or a listed arm | 0 of 28 | **0 of 28** |
| Same-level crossings with no junction, main network | 0 | **0** |
| Same-level crossings with no junction, among what the districts add | 0 in nine | **0 in all twelve** |
| Interchanges, all rules | 22 found, 21 pass, 1 fail (I1 1) | **22 found, 21 pass, 1 fail** (I1 1, I2 0, I3 0, I4 0, I6 0). Run again. Nizamuddin is as it was |
| Tight curves on re-drawn roads | 15 pieces | **15** |
| Places, main list | Landmarks 34 of 36. Blocks 79 of 82. Names 63 of 64. Metro gates 27 of 27 | **Landmarks 36 of 36. Blocks 82 of 82. Names 64 of 64. Metro gates 27 of 27.** No miss is left in the map. Rail stations 3 of 3, level crossings 2 of 2, structures 11 of 11, exits 4 of 4, closed arms 11 of 11 |
| Places, district files | nine files, 0 not reached | **HM 41, AR 31, GG 30: 0 not reached. Twelve files, 0 not reached in all** |
| Street ends in nothing | 0 in nine | **0 in all twelve** |
| One network | yes in nine | **yes in all twelve** |
| Walkable blocks with too few ways in | 0. Five listed exceptions | **0.** Six more listed exceptions (section 5) |
| New junctions inside an interchange footprint, on a main piece | 0 | **0.** One drawn street joins at a junction that is there inside a footprint, and is listed (the way into the hotel district) |
| Streets on a raised or sunk piece | 0 | **0.** Five drawn ramps are listed apart (rule 20.30) |
| New junctions closer than the spacing of section 7 | 0 | **0** |
| Every route of a district found with the one-way sense of the map data (new check, rule 20.31) | not checked | **21 of 21 found** in the three districts. Four one-way traps of the main network were mended first (section 3) |
| Metro M1 to M5 | pass | pass. The Metro was not run |
| The nine earlier district files | | **Every check number is the same.** They were made again because the R ids of the main network moved |
| The network | 2,101 pieces, 289.1 km | 2,101 pieces, 288.9 km. 197.3 km as in the map data, 80.0 km re-drawn, 11.7 km invented |

## 2. The six Gurugram blocks, re-seated

The sketch had NH-48 east of the towers, running south. The map data has it north-west of them, running north-east to south-west. So the highway cut the towers block corner to corner. Now it runs beside the towers.

| Block | Was (tiles) | Is (tiles) | Why |
|---|---|---|---|
| GG-01 *Cyber Adda* | -28_25, -27_25 | **the same** | It already stood on the real food court, south-east of the highway |
| GG-02 Cyber City towers and Tower 9 | -28_24, -28_23, -27_24, -27_23 | -27_24, -26_24, -26_25, -26_23 | The junction tile with the Metro gate, the two tiles down the Cyber City road, and the tile north of it. All inside the Rapid Metro loop, where the real towers stand |
| GG-03 *Jhatpat Gali* | -26_24 | -25_24 | One tile east: behind the towers, on a real pair of service lanes |
| GG-04 *Mall Mile* | -26_26, -25_26 | **the same** | On MG Road, with its station |
| GG-H1 *Sector 99A* | -30_27, -30_26, -29_27, -29_26 | -29_28, -29_27, -28_28, -28_27 | Inside the loop that NH-48 and MG Road make at IFFCO Chowk. MG Road is its main road. The highway passes 90 m from its corner |
| GG-H2 *Border Naka* | -25_21 | -25_20 | One tile north. NH-48 is a flyover for 1 km from there to the Cyber City junction, so a gantry and a police post can only stand north of it, where the road is on the ground |

- Changed: `tools/design_play.mjs` and `block_sheet.json` (four blocks; nothing else in the sheet moved).
- **The warp did not need to change.** The true-scale Cyber City piece already covers every new seat but Sector 99A, which is invented and lies mostly in squeezed ground, and the Naka, which is 250 m of straight road.
- What is left over: the corner of GG-01's west tile (about a fifth of it) and the north-west corner of GG-02 lie across the service road of the expressway. The grid is square and the road is diagonal. The zones stop at the service road.
- The Naka tile lies north of the line of the Gurugram district, in ground of the Airport road. The district file reaches it. Step 3 moves the district line 250 m north.
- Before and after: `roads_closeup_cyber_city_v17.jpg` and `_v18.jpg` in the history folder.

## 3. The main network: two joins mended, and the one-way traps

Built again with `tools/roads_main.mjs`. Three pieces differ from the build of batch 2c. Nothing else moved.

| Place | What was wrong | What was done |
|---|---|---|
| **IFFCO Chowk** | MG Road crossed the hand-drawn NH-48 and ended on the cut end of a service road 107 m away | MG Road ends on NH-48 at a T junction (`endOnHand`). The 319 m of service road that led nowhere is cut back by rule I6. NH-48 runs on 460 m to exit X1 |
| **The Airport road at Terminal 3** | The hand-drawn road ran 600 m through the car park to a point under the departures deck. The deck and the exit roads hung in the air | The road ends at the fork of the forecourt. The builder then keeps the real arrivals road (0.78 km), which takes it on to the kerb |

The R ids of the main network moved by one or two after that. So the nine earlier district files were made again, and a main network piece is now named by its map data way, not by its R id (rule 20.36).

**One-way traps.** The districts measure their routes with the one-way sense of the map data. Four carriageways had nothing feeding them, or ended with no way on, because the squeeze took the slip away. Each is mended by a short drawn ramp at junctions that are there:

| Where | The trap | The cure |
|---|---|---|
| The Border Naka | No way down from NH-48 to the Cyber City junction: the service road began inside the true-scale piece. Delhi to the towers was 5.7 km, round by IFFCO Chowk | A slip off NH-48 where the flyover begins, 333 m. And a slip back on, northbound, 205 m |
| The Cyber City road at MG Road | MG Road met neither carriageway of the Cyber City road. The towers could not be reached from Mehrauli | Two turns, 55 m and 40 m |
| The hotel district | A link out to the junction under the Mehmaanpur flyover, and no way in | The way in beside it, 207 m, through the same junction |
| Terminal 3 | Section above | The fork (70 m), and the ramp and exit road of the map data |

## 4. Batch 2d: the three districts

Tool: `tools/roads_district.mjs <ID> <draft>` with the tables in the new `tools/roads_district_2d.mjs`. One tool, twelve districts.

| | Hauz Khas and Mehrauli | Airport road | Gurugram |
|---|---|---|---|
| Pieces, km | 459, 36.1 | 477, 48.8 | 328, 34.6 |
| From the main network, km | 11.1 | 32.5 | 21.8 |
| Minor streets from the map data, km | 22.5 | 16.5 (1.5 km of it taken by way id, 2.0 km through the warp) | 11.3 |
| Drawn, km | 4.1 in 14 pieces (0.9 real, 3.2 invented) | 2.6 in 6 pieces (0.45 re-drawn, 2.1 invented) | 2.4 in 9 pieces (invented) |
| Open km | 10.0 | 13.5 | 8.6 |
| Drive-through km | 8.9 | 18.7 | 17.6 |
| Backdrop km, closed at mouths | 17.2 at 19 | 2.3 at 25 | 8.5 at 22 |
| Mission set km | 0 | 14.2 (the perimeter road, the apron) | 0 |
| Places listed, not reached | 41, 0 | 31, 0 | 30, 0 |
| Street ends: at a door or gate, run on, in nothing | 13, 5, 0 | 9, 14, 0 | 8, 6, 0 |
| Listed exceptions to the ways-in rule | HM-01, HM-02, HM-05, HM-06, HM-07 | AR-02 | none |
| Zone sides on a street line | 5 of 32 | 8 of 20 | 7 of 36 |
| Belts | 19 | 10 | 19 |
| Insets | 16, 867 px per km and up | 12, 605 and up | 12, 867 and up |
| Edge stretches | 2 | 3 | 3 |
| Conflicts with the bake | 27 | 18 | 22 |

### Hauz Khas and Mehrauli

- **Hauz Khas village.** The map data tags the village road private and the lanes as footways, so no source read them. Five pieces are drawn on the real lines, at true scale: the road past the Deer Park gate to the chowk, *Talaab Wali Gali* (180 m, 2 m wide, to the gate of the ruins), a back gali. One road in for a vehicle, as in the city: a listed exception.
- **The tank and the madrasa.** On foot. A foot path runs from the gate along the terraces to the tomb at the corner (the meeting of M26). The tank walk is the real path, 1.04 km round the water.
- **Hauz Khas Metro gate.** It stands at the real station, 360 m east of Aurobindo Marg, with no road. A station road of 0.5 km is drawn. Section 7, question 3.
- **Qutub.** The ring street north of the complex is the forecourt road. The road up the east side to the ticket office is taken from the map data. A foot path runs in to the minar and the iron pillar.
- ***Phoolwalon ki Gali*** is the real street from the corner of the complex past the bus stand to the tomb on its mound, 236 m, as a bazaar street.
- **The ruins park.** One track from the end of Aurobindo Marg to the mosque forecourt (273 m). The *Ruins run* is a foot path of 576 m: the mosque, the stepwell, the folly, the wall of the complex. A second path runs to the lanes behind the bazaar street.
- ***Amrai Lane*** is a real lane: from MG Road through the village, past the old Eidgah, to a dargah in the forest (0.9 km). Khanna's gate is on it. It stays open through the set, as a named street of the design.
- **Sanjay Van.** Two forest tracks: from the forest gate west along the old wall to the pond (472 m), and back down to the Eidgah bend (549 m). A loop of 1.27 km in the dark. The Lal Kot wall walk is a foot layer of 886 m.
- ***Shehnai Farms.*** A drive of 182 m from a lit gate on MG Road.
- **Mehrauli lanes.** The village is true scale. MG Road, hand-drawn, crosses it: nine lanes meet it at junctions, each closed the village way.
- **Measured.** M27 in by the lane 1.49 km from the venue (design 1.3). M32 on MG Road 1.60 km (1.6). M33 0.85 km (0.5). M26, the part in this district, 0.69 km.

### Airport road

- **Dhaula Kuan** is true scale. The map data is used as it is. One street mouth on a slip road at ground level stays and is counted.
- **The designed airport** is drawn from `roads_edge_data.mjs`: the wall with five corners, four runways all pointing west, the apron, the landside. The perimeter road (10.6 km) and a new apron road (1.42 km) are airside roads: a mission set, closed in free roam. Three crash gates and the Airport road gate are listed.
- **Terminal 3.** A one-way loop, on the real roads at true scale: in at the fork, up the departures ramp (the map data) to the deck, or along the arrivals road to the kerb and the prepaid rank, out by the exit road past the car park (the map data, then 450 m drawn) and back onto the Airport road 440 m east of the fork. The forecourt lanes and the car park lanes are open as forecourt roads.
- ***Udaan City.*** The avenue, the west street and the south street of the real hotel district are taken from the map data. The Metro gate stands on the south street. Hotel drives are private in the map data and stay backdrop.
- ***Mehmaanpur.*** The hotel strip runs on from the east arm of the junction under the flyover, which ended as a stub: 340 m down beside the expressway. A lane of 63 m leads to the dhaba.
- **The cantonment gate** is a place on the wall beside NH-48. No road leads in.
- **Measured.** NH-48 from Dhaula Kuan to the flyover 2.12 km. The Airport road to the kerb 2.07 km. The forecourt loop 1.88 km. Up the ramp and round the deck 1.29 km. M37 through the loops 1.67 km (design 1.5).

### Gurugram

- **The Border Naka.** On NH-48 at ground level. The gantry spans both carriageways. The two slips of section 3 leave and join here, so a barricade at the Naka shuts both the highway and the way down to the towers.
- **Cyber City.** True scale. The junction, the underpass and the service roads are the map data. *Cyber Adda* is a named lane of 75 m by the real food court. Tower 9 has its basement ramp on the Cyber City road. The real name of that road is a number, so it is called the Cyber City road.
- ***Jhatpat Gali*** runs from the bend of the Cyber City road behind the towers (315 m drawn) onto a real pair of service lanes that comes out at the end of Moulsari Road. 545 m in all. It is shortcut 10.
- ***Mall Mile.*** A ladder of colony lanes stands here in the map data and is not taken. A service lane runs along the mall fronts north of MG Road (343 m, both mouths more than 300 m from any junction). A lane behind the malls runs north to *Jhatpat Gali* (450 m).
- ***Sector 99A.*** A half-built sector road from the end of Jacaranda Marg down to MG Road (318 m) and a dirt loop round the tanker yard (380 m).
- **IFFCO Chowk** is a flat T junction. NH-48 turns onto MG Road there (turn-back L2). The toll plaza, exit X1, is 457 m on. The U-turn line stands 88 m before the booths and 369 m from the chowk.
- **The Rapid Metro loop and the Yellow Line viaduct** are drawn on the sheet from `metro.json`. The Cyber City road, the service roads, *Jhatpat Gali* and MG Road pass under the loop.
- **Measured.** M12, the courier pursuit, 1.26 km (design 1.1). M23 to the yard 1.36 km (0.8). M23, the chase, 2.12 km (1.2). Turn-back L2 2.25 km. Section 7, question 4.

### Access by pattern, new in this batch

| Pattern | Width | Who may use it |
|---|---|---|
| Foot path | 2 to 4 m | On foot. Inside a monument, a park or a forest |
| Village lane | 5 m | Auto, e-rickshaw, two-wheeler. No car past the village gate |
| Farm lane | as the map data | All vehicles. One lane of tar between high walls |
| Mall lane | 5 to 6.5 m | All vehicles at walking pace |
| Sector road | 12 m | All vehicles. Half built: one side tar, one side dirt |
| Dirt track | 5 m | Auto, two-wheeler, jeep, tanker |
| Airside road | 7 m | None in free roam. It opens in M38 |

### The edge stretches in these districts

Tool: `tools/roads_edge_fit.mjs`. No stretch was bent.

| Stretch | What the map data says | Result | Backdrop |
|---|---|---|---|
| Delhi Cantonment walls | 1 to 228 m from the outline of the army land (mean 69 m). 15% within 15 m, 60% within 60 m | **Kept.** The outline lands as a ragged line: the ground is squeezed to a quarter there. Two straight runs cannot lie nearer to it | Roofs, water tanks and masts over the white wall; the trees of the Ridge |
| The airport wall | Designed, not copied (owner, 2026-11-16) | **Nothing to fit.** An enclosure: its edge is its wall | The far runway lights, hangars as low shells, 10 km of ring under each climb-out |
| Rangpuri hill and the expressway wall | Natural. 266 to 555 m beyond NH-48 | Nothing to fit | Scrub on the low hill, sheds and office blocks, aircraft low over the road |
| The Gurugram toll plaza | No real line: the plaza is the design's. 259 to 425 m beyond the end of NH-48 | **Kept.** It keeps rule 17.5 but for 25 m | The highway running on with moving lights; the towers of Gurugram |
| Aravalli scrub and farm walls | Natural. 362 m and more beyond MG Road | Nothing to fit | Scrub, farm walls, temple spires and towers as skyline |
| Golf course, Siri forest and colony gates | No colony walls in the data. 468 to 1,239 m from the nearest main road | **Right in the north, too far out in the south.** Question 2 | Roofs, water tanks and the trees of the golf course over the walls |

## 5. Decisions taken in this run

Taken on the owner's standing yes of 2026-11-16. None changes the story, a mission, a signed place or the map edge.

| # | Decision | Why |
|---|---|---|
| 1 | The six blocks sit as in section 2. Two keep their tiles, four move | Decision 2 of step 1. The highway runs beside the towers |
| 2 | The warp is not changed for the re-seat | The true-scale piece covers the new seats. A change would move every road of the south-west again |
| 3 | IFFCO Chowk is a flat T junction on the hand-drawn NH-48 | No interchange to squeeze. Step 3 gives it slips and signals |
| 4 | The Airport road ends at the fork of the forecourt. The forecourt is a one-way loop on the real roads | True-scale ground: the map data is used as it is. The old line ran through the car park |
| 5 | Four one-way traps are mended by short ramps at junctions that are there (section 3) | A route that cannot be driven is a defect, like a loose end. New rule 20.31 |
| 6 | The way into the hotel district goes through the junction under the flyover | The real way in leaves the Airport road 120 m west of that junction: under the 300 m spacing |
| 7 | The colony lanes at Mall Mile are not taken | Ten lane mouths in 400 m of MG Road. The block is malls |
| 8 | Hauz Khas village is drawn on its real lines, though the map data tags them private or as footways | True-scale ground. The village is a walkable block |
| 9 | Six listed exceptions to the ways-in rule: Hauz Khas village (one road in), the tank and madrasa, the ruins park, Sanjay Van, Shehnai Farms (one gate), the hotel district (two roads and the Metro gate) | Each is a real place with few ways in. With the five of the earlier batches, eleven in the map |
| 10 | The Cantonment wall stretch is kept as it is | Section 4, the edge stretches |
| 11 | The forecourt street at Qutub and the terminal roads take plain names | The naming line of `MAP_DESIGN.md`: no names of modern politicians |
| 12 | Nine lanes of Mehrauli meet MG Road at junctions, each closed | True-scale ground. The spacing table of section 7 is for squeezed ground |
| 13 | The count "junctions inside an interchange footprint" is of new T junctions. A join at the end of an arm is listed apart | It carries the arm on, which rule I6 asks for. New rule 20.32 |

## 6. Conflicts with the bake

Nothing in the bake was changed. Each district file lists its own. The ones that matter:

1. **The Yellow Line viaduct crosses the Qutub complex**, 60 m north of the minar. It is in `metro.json` from step 1. Question 1.
2. **Add patches.** Hauz Khas and Mehrauli: the station road, the park track, two forest tracks, the west rampart of the old wall, the venue drive, four foot paths. Airport road: the fork, 450 m of exit road, the way into the hotel district, the apron road, the hotel strip, the dhaba lane. Gurugram: the two Naka slips, the two turns at MG Road, *Jhatpat Gali* (315 m), the two mall lanes, the sector road, the yard loop, the Naka plaza, the toll plaza.
3. **The designed airport is not the map data.** The frame bake builds the airfield from `roads/edge.json`. The landside line should move 60 m north at the terminal: the loop of the deck reaches past it.
4. **The perimeter road crosses the Airport road** at one level, 80 m inside the gate. Two crash gates stand there. Step 3 makes it a junction of the main network.
5. **The Udaan City road ends 10 m short of the Airport road** (136 m of southbound street to a point with no join). Joining it there is under the junction spacing. Step 3 cuts it back to the mouth of the hotel district, or joins it.
6. **The departures deck** is +7 m by class default. The design says +9 m.
7. **The Rapid Metro loop** is three pieces whose ends meet within 15 m. Step 3 joins them when the Metro layer is run again.
8. **Mall Mile.** MG Road runs along the south side of the block, 20 to 70 m inside it. The malls stand on its north side.
9. **Shehnai Farms.** MG Road runs 15 to 50 m south of the block rectangle. The zone is moved onto it.
10. **Lal Kot.** The map data has the wall 700 m east of the block. West of x -3.3 it has no wall: that rampart is the design's.
11. **Everything outside the pilot is outside the bake**: 65 km of main network pieces and 50 km of minor streets in these three districts. Widths are class defaults.
12. **Routes that do not agree with the design.** M23 the chase 2.12 km against 1.2. M23 to the yard 1.36 against 0.8. M12 1.26 against 1.1. M27 1.49 against 1.3. M33 0.85 against 0.5. M37 1.67 against 1.5.

## 7. For the owner to decide

Each of these touches a signed place, a mission, the Metro layer he decided, or the map edge. None was done.

| # | Question | My recommendation |
|---|---|---|
| 1 | **The Yellow Line viaduct runs across the Qutub complex**, between the ticket gate and the minar, on its way to MG Road (inset 5 of the Hauz Khas and Mehrauli sheet). The signed sketch drew it so. A viaduct stands in front of the hero landmark | Keep the line in its tunnel past the complex. The portal moves 900 m west, to where the viaduct meets MG Road (the green line on the sheet). Qutub Minar becomes an underground gate. No built station is touched. A change to `metro.json`, at step 3 |
| 2 | **The edge stretch "Golf course, Siri forest and colony gates" is up to 1,239 m beyond Aurobindo Marg in its south half.** The rule asks for 150 to 400 m. Nothing a player can reach lies there | Pull the south half in to 350 m (the green line). The edge moves by up to 850 m and the map loses 0.56 km2 of backdrop, of 110. The north half stays: the Hauz Khas Metro gate needs it |
| 3 | **The Hauz Khas Metro gate stands 360 m east of Aurobindo Marg**, at the real station, in ground with no road. It needs a station road of 0.5 km through backdrop | Keep it, with the station road as drawn. You chose to keep the station at its real place in step 1. The other way is to move the gate to the crossing on Aurobindo Marg, where the sketch had it: then the road goes, and the whole edge stretch of question 2 can come in |
| 4 | **Three mission legs in Gurugram are longer than designed**, because the service roads of the expressway are one-way: M23 the chase 2.12 km (1.2), M23 to the yard 1.36 km (0.8), M12 the courier pursuit 1.26 km (1.1) | Keep the places and retime at step 3. The chase has to round the Cyber City junction, which makes it a better chase |

Carried over, still open (defaults in `harness/state/decisions.md`): questions 1 to 5 of `2C_NOTES.md` section 7, and decision 2 of `2B_NOTES.md`.

## 8. The brief for step 3: the stitch

**Goal.** One road map of the whole frame: the main network and the twelve district files merged, the parked defaults applied, every mission leg and drive time measured across districts, every structure checked, and one sheet the owner can sign.

**Read first.** `ROAD_RULES.md`, all of it. `STEP1_DONE.md` sections 4, 5 and 7. `STEP1_NOTES.md` (the plan for step 3). This file. `2C_NOTES.md` sections 5, 7 and 8. `2B_NOTES.md` sections 5 to 7. `PD_NOTES.md` sections 5 and 6. `harness/state/decisions.md`, the entries of 2026-11-16.

**Before it.** The ground model must be made through `roads/warp.json` (decision 1 of step 1, the heights task). A road must sit on the ground that is under it.

### A. Merge

1. One file of every road, street, lane, path and layer of the map: `main_network.json` plus the twelve `districts/<ID>.json`. A main network piece is in every district it passes through: merge by its map data way (`w<id>`) or its R id of the same build. MG Road is in two files, NH-48 in two, Aurobindo Marg in two.
2. Where two districts meet, each street that "runs on into the next district" must find its other half. List any that does not.
3. One-way sense across district lines: run rule 20.31 on the whole map. Every one-way chain needs a way in and a way out.
4. One list of add patches for the frame bake, from the `drawn`, `added`, `uturnGaps`, `arches` and `footLayers` of the twelve files.
5. One list of closures, exits, closed arms, gates and listed exceptions (eleven exceptions to the ways-in rule today).

### B. Apply: the parked defaults

These apply at the stitch unless the owner says otherwise.

| From | Default |
|---|---|
| 2b | The two north-west edge stretches are fitted to real lines: Civil Lines to the railway toward Subzi Mandi, the west stretch to Rani Jhansi Road and the Idgah wall. The edge moves, backdrop only |
| 2c | The *Khadar tracks* block (JP-H2) moves one tile east |
| 2c | The Barapullah edge is fitted to the ring railway west of Mathura Road. The ring railway east of x 0.7 must be drawn in the main network first |
| 2c | The Laxmi Nagar stretch is renamed "Colony walls behind Mother Dairy Road" |
| 2c | The north corner of the east bund stretch is pulled in to 350 m |
| 2c | M43's last leg leaves the elevated road at Bhishma Pitamah Marg (1.98 km) |
| 2c, taken | The Upper Ridge Road becomes one forest road of 7 m on the centre line the main network has |
| 2d | Questions 1 to 4 of section 7 above, as recommended, once the owner has seen them |

### C. Apply: changes to the main network that the batches left

1. IFFCO Chowk: slips and signals. The U-turn line before exit X1.
2. The South Extension junction: two arm mouths, 15 to 40 m, for its two closed arms. It is drawn tight.
3. Pushta Road: move the hand-drawn line onto the bund, about 90 m west at Laxmi Nagar.
4. The elevated road is at ground level for 580 m where it passes Bhishma Pitamah Marg. Look at its levels.
5. The perimeter road at the airport gate: a junction, shut on both arms.
6. The Udaan City road: its last 136 m.
7. The Nizamuddin interchange: the one I1 failure of the map.
8. The Mother Dairy junction: the twin pairing is at its 70 m limit.
9. The line of MG Road through Mehrauli, against the village lanes.
10. Every stitch piece of step 1 (`stitch` in the data) becomes a proper junction.
11. The Metro layer, run again: the Rapid Metro loop as one ring, and question 1 if taken.
12. The district line of Gurugram: 250 m north, to take the Naka tile.
13. `tools/world.mjs`: the anchors `border`, `tower9`, `sector99` and `mallmile` are at the old seats. They place the Stage 3 legs, and the Cyber City piece of the warp. Moving them changes the warp, so do it with the whole chain, or leave the warp anchors and add play anchors.

### D. Measure

1. Every mission leg of `STAGE3_PLAY.md` section 3 on the merged map, with one-way sense, by vehicle. The districts measured only the parts inside them. List every leg that differs from the design by more than a fifth.
2. The drive times of Stage 3 section 1 (end to end, Laxmi Nagar to Cyber City, CP to the airport), the chase loops and shortcuts of section 5, the far loop of 19 or 24 km, the airport loop of about 8 km.
3. Foot routes: M30, M47, M48, the roof route, the wall walk, the ruins run. The boat line of M52 is not drawn yet.
4. Every structure against the structure rule of section 7 (span plus two ramps). Tight curves: 15 pieces to fix by hand.
5. Junction spacing and side closures on the whole map (section 7). The east loop has no side streets yet: its closures come with its beats.
6. Each edge stretch once more after the defaults, and the backdrop named for each.
7. Widths: everything outside the pilot is a class default. Patches from street photos where a named lane needs one.

### E. Draw and close

1. One sheet of the whole map at 3,400 px and up, and the twelve district sheets beside it.
2. The Stage 1 to 4 sheets, run again from the changed design files. They still show the old edge and old block seats.
3. `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` brought in line: block seats, leg lengths, the new places.
4. The check table of section 1, once more, for the merged map. Then the owner reads the whole map.

## 9. Not done, and limits

- **No edge stretch was fitted.** Each was measured and reported (section 4).
- **The Metro was not run.** So the viaduct at Qutub and the three pieces of the loop stand.
- **`tools/world.mjs` was not changed** (section 8, C13). The Stage 1 to 4 sheets were not run again.
- **Cross-district routes** are not measured. The tool sees one district at a time.
- **Zone snapping is partial**: 20 of 88 sides in the three districts. Forest, wall and airfield lines stay straight by design.
- **The real airfield of the map data shows faintly under the designed airport** on the Airport road sheet (its outline and its drains). It is reference only.
- **Three drawn ramps are marked "invented"** in the data though a real slip stood there before the squeeze. The reason says so.
- **Widths outside the pilot** are class defaults. The lanes of Hauz Khas village carry the design's widths.
- **Dead ends.** 30 lanes end at a door or a gate in the three districts.
- **Draft numbers.** The first stub renders with a grid (draft 0) were deleted. Drafts 1 to 4 are kept.
- **Read at 1,600 px after the last run:** the three district sheets, their three inset sheets, and the Cyber City close-up. The other close-ups and the overview were made again and not read: only the airport and Cyber City close-ups and the overview changed.

## 10. Files of this run

All under `harness/design/map/`.

- Notes and rules: this file, `roads/ROAD_RULES.md`, `roads/districts/2C_NOTES.md` and `roads/STEP1_DONE.md` (a note at the top of each).
- Districts, new: `roads/districts/HM.json`, `AR.json`, `GG.json`. Sheets `districts/roads_HM.png`, `roads_AR.png`, `roads_GG.png`, and `roads_<ID>_insets.png` for each.
- Districts, made again with the same check numbers: `roads/districts/PD.json`, `ST.json`, `CP.json`, `IT.json`, `KG.json`, `RL.json`, `SS.json`, `JP.json`, `RG.json`, with their sheets and insets.
- Main network and checks: `roads/main_network.json`, `roads/places_check.json`, `block_sheet.json`. `roads/interchange_check.json` and `roads/interchanges_after.png` were run and did not change. `roads/roads_main_overview.png`, `roads_closeup_airport.png` and `roads_closeup_cyber_city.png` changed; the other close-ups were made again and are the same.
- Tools: `tools/roads_district_2d.mjs` (new), `tools/roads_district.mjs`, `tools/roads_district_2c.mjs` (one line), `tools/roads_main.mjs` (`endOnHand`), `tools/design_play.mjs` (four blocks), `tools/design_geo.mjs` (the Airport road sketch).
- Dashboard and history copies (1,600 px): `roads_HM_v1` to `v4`, `roads_AR_v1` to `v3`, `roads_GG_v1` to `v4`, the `_insets` of each. `roads_PD_v8`, `roads_ST_v7`, `roads_CP_v8`, `roads_IT_v9`, `roads_KG_v9`, `roads_RL_v9`, `roads_SS_v9`, `roads_JP_v9`, `roads_RG_v10`, with insets. `roads_main_overview_v18`, `roads_closeup_*_v18`, `roads_interchanges_after_v19`.
