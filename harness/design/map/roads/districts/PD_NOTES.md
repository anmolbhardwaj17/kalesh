# Road map, step 2, batch 2a: Purani Dilli. With the tool job and the owner's last step 1 decisions

Task P2-186. Done 2026-11-16. Design data and drawings only: no game code, no bake, no tile was changed.
Rules: `../ROAD_RULES.md` (sections 7, 16, 18 and the new section 20). What step 1 left: `../STEP1_DONE.md`.

**2026-11-16, later the same day: batch 2b is done (`2B_NOTES.md`).** The owner's answers to section 5 are applied: questions 1, 2, 5 and 6 as recommended, 3 and 4 kept. The Mehmaanpur flyover is a plain 400 m flyover and passes. The Mehmaanpur piece turns 25 degrees. The U-turn gap and the two arches are in `PD.json` (`uturnGaps`, `arches`). M01 by the main road is 3.72 km now. Tight curves are 15. `PD.json` and its sheet were made again with the same tool: zones now follow street lines where a street runs along a side. The numbers below describe the end of batch 2a.

This run did three things, in this order:

1. **The tool job.** Twin carriageways are re-drawn from one centre line.
2. **The owner's decisions of 2026-11-16** on the three flyovers that did not fit, the NH-48 bend and the Yellow Line.
3. **Batch 2a.** The streets of Purani Dilli.

## 1. The check table, before and after

"Before" is the end of step 1 (`STEP1_DONE.md` section 3). "After" is this run, final build.

| Check | Before | After |
|---|---|---|
| Layout warp folds | 0 of 718 triangles. Least scale 0.15 | **0 of 718.** 37 groups, 380 points. Least scale 0.15. Anchors within 0.05 m |
| Pilot joins | 66, worst gap 4 m | **66, worst 4 m** |
| Loose road ends, main network | 0 | **0** |
| Road ends at the edge that are not an exit or a listed arm | 0 of 28 | **0 of 28** |
| Exits reached, closed arms at a junction, blocks inside the edge | 4 of 4, 11 of 11, all 82 | **4 of 4, 11 of 11, all 82** |
| Interchange rule I4 (crossing at one level) | 2 fail (Nizamuddin, the Aurobindo Marg flyover) | **0** |
| Same-level crossings with no junction, whole network (new check, see below) | 8 | **0** |
| Interchanges, all rules | 24 found, 20 pass, 4 fail (I1 4, I4 2) | 22 found, **20 pass, 2 fail** (I1 2, I2 0, I3 0, I4 0, I6 0) |
| Places, main list | Landmarks 33 of 36. Blocks 74 of 82. Names 60 of 64. Metro gates 25 of 27 | Landmarks 33 of 36. **Blocks 75 of 82. Names 61 of 64. Metro gates 26 of 27** (Udaan City is reached now). Rail stations 3 of 3, crossings 2 of 2, structures 11 of 11 |
| Places, Purani Dilli district file | not checked street by street | **62 listed, 0 not reached** |
| Street ends in nothing, Purani Dilli | not checked | **0** |
| Purani Dilli is one network | not checked | **yes** |
| Metro M1 to M5 | pass | pass. Every station is on its line |
| Tight curves on re-drawn roads | 16 pieces | **24 pieces. Worse.** See section 2, "What did not get better" |
| The network | 2,087 pieces, 287.5 km | 2,089 pieces, 286.7 km. 195.2 km as in the map data, 79.9 km re-drawn, 11.7 km invented |

The two interchanges that still fail I1 ("whole at true scale"):

- **Nizamuddin** (Mathura Road and the Lodhi Road flyover). Unchanged from step 1: the interchange is whole, one tenth of its length is the Barapullah deck running on west into squeezed ground. Its carriageways no longer cross.
- **The Mehmaanpur flyover. Newly seen, not newly made.** In step 1 the check did not count it, because its two slip roads had been dropped and the deck alone is not an interchange. With Mehmaanpur moved out there is room for a true-scale junction under the flyover, so the two real slips are back and the check now sees it. The deck is 1.65 km long in real life and about 0.8 km here, the same squeeze it had in step 1. It needs the owner's call (section 5).

## 2. The tool job: one centre line per divided road

**What was wrong.** In squeezed ground the two carriageways of a divided road were re-drawn one by one. The squeeze pulled them together and in places across each other.

**What the tool does now** (`tools/roads_main.mjs`, section 3a; rule in `ROAD_RULES.md` section 7):

1. Every point of a one-way carriageway finds the carriageway of the same road that runs the other way, on the warped line, before any re-drawing. The pair must be mutual, and no other line of the road may lie between the two (an outer service road is not a pair).
2. The mid points make one centre line per divided stretch. 22 centre lines, 27.9 km.
3. Only the centre line is re-drawn, by the same smoothing as any road.
4. Both carriageways are set off the centre line: half the real spacing, never less than the class spacing (lanes times lane width plus the median). The spacing eases back to the real one where the stretch meets true-scale ground, and to nothing where the two carriageways merge.
5. Every other line of the same road that runs beside the pair rides with it: service roads, the outer pair of a four-line road, a ramp while it runs within 30 m.
6. A junction on a carriageway rides with it. Side roads and ramps follow the junction.
7. Where one carriageway stands on fixed ground, the centre line is held there. Nothing in true-scale ground moves.

Numbers: 1,525 points on the master side, 1,675 on the other side, 368 on lines beside, 361 junctions that ride.

**Results.**

- Rule I4 is 0, Nizamuddin included. The Barapullah carriageways had been swapped for a long stretch west of Nizamuddin (the north one drawn south of the south one). They are on their right sides now.
- **A new check: same-level crossings in the whole network**, not only round interchanges. It is in the builder now (`main_network.json` `stats.sameLevelCrossings` and `flatCrossings`). The interchange check looks only near ramps, so it had seen 2 of 8. All 8 are gone.
- **One crossing was in the map data itself.** On the Nizamuddin bridge a two-lane connector (way 1283524751) is drawn across the NH-9 carriageway at one level with no junction. It doubles the expressway carriageway beside it. Dropped, with the reason in the data.

**What did not get better: tight curves, 16 to 24.**

| Road | Before | After | Why |
|---|---|---|---|
| NH-48 | 5 pieces, 30 to 66 m | 8 pieces, 30 to 149 m | See below |
| Nizamuddin bridge and NH-9 | 3, 92 to 149 m | 8, 17 to 168 m | Four parallel lines now move as one ribbon. Where a service road is pinned by a true-scale junction the whole ribbon is held, so all four lines show the same bend. Before, only one line showed it |
| Aurobindo Marg | 4 | 5 | The handover at the 3 km circle and the new rail bridge |
| Barapullah | 3 | 3 | Same places |
| Panchkuian Road | 1 | 0 | |

A motorway wants 230 m, so a 150 m bend is flagged. None of these is a hairpin. The worst on NH-48 is 30 m, at the Mehmaanpur flyover.

**Why NH-48 still kinks at Mehmaanpur.** The move evened the squeeze (section 3). The kink has another cause. The Mehmaanpur piece is true scale, so its flyover points the way the real road does there: about 45 degrees west of south. The squeezed road on both sides runs about 20 degrees west of south. The road has to turn about 25 degrees going in and again coming out. The warp can shift a true-scale piece. It cannot turn one.

Two cures, both for step 3 or an owner decision:

- **Let a true-scale piece turn as well as shift** (a rule change in the warp). The piece would be turned to line up with the squeezed road. This is the real cure.
- **Fairing.** I built a fairing step and tried it. It turns each corner into a longer bend that still fails the class radius (32 pieces flagged against 24). It is in the tool as a switch, off (`ROADS_FAIR=0.05`).

## 3. The owner's decisions of 2026-11-16, applied

| Decision | What was done | Where |
|---|---|---|
| The Aurobindo Marg flyover north of INA becomes a plain rail bridge | The flyover ways lose their bridge tags. The slips and the service pieces beside it are dropped. Both carriageways are raised for 250 m, centred where the road crosses the ring railway: "Aurobindo Marg rail bridge", +7 m. No slips | `roads_main.mjs` `RETAG`, `EXCLUDE`, `PLAIN_BRIDGES` |
| The Bhikaji Cama Place deck becomes a flat road | The deck ways run at ground level. The service roads, slips and the stub of Africa Avenue under it are dropped | `RETAG`, `EXCLUDE` |
| The two south ramps of Dhaula Kuan are removed | Dropped by way id. The cloverleaf is whole | `EXCLUDE` |
| The three footprints | Moved to `removed` in `interchange_footprints.json`, each with its reason | |
| Mehmaanpur and the airport road move about 400 m out | See below | |
| The Yellow Line south of Hauz Khas follows the signed sketch | It already did. Now recorded as decided (`ROAD_RULES.md` section 18). One chain, 19.7 km, every station on the line | |

**The Mehmaanpur move, in detail.**

- The Mehmaanpur junction moved 403 m out along NH-48: from x -5.31, y -3.39 to x -5.44, y -3.77.
- **Two blocks moved, not three.** AR-03 Mehmaanpur moved two tiles south (tiles -22_15, -22_14). AR-02 Udaan City, which is one true-scale piece with it, moved one tile south (tile -23_12). `block_sheet.json`, `design_play.mjs` and `world.mjs` are updated.
- **The third thing that moved is a landmark, not a block.** The Shiv Murti moved 150 m out (to x -5.62, y -4.29). Without that the ground between it and Mehmaanpur fell under the squeeze limit (0.14 against 0.15).
- **Terminal 3 and the designed airport did not move.** They are not on NH-48, and moving them would move the airport wall and the map edge the owner approved the same day. Only the airport gate moved 200 m south along the wall, so the airport road now runs from the flyover to Terminal 3 on the real bearing of the approach road (about 12 degrees north of west). The wall, the runways and the edge are as they were.
- The Udaan City Metro station sits at the real station, on the line, 170 m from its block.
- **Effect.** NH-48 is squeezed evenly now: 0.35 from Dhaula Kuan to Mehmaanpur (was 0.28, 0.15 at the worst), 0.47 on to the Shiv Murti, 0.30 on to the Border Naka. The road is one long line from Dhaula Kuan to the flyover. The kink at the flyover itself is still there (section 2).
- **A side effect.** With the room gained, the south ramps of Dhaula Kuan would now fit at true scale. The decision to remove them stands. Say so if you want them back.

## 4. Batch 2a: Purani Dilli

Data: `PD.json`. Sheet: `../../districts/roads_PD.png`. Insets: `../../districts/roads_PD_insets.png`. Tool: `tools/roads_district.mjs PD <draft>`.

**The whole district lies inside the built pilot.** So the baked graph (`data/pilot_centre/graph_repaired.json`) is the base and was not changed. `PD.json` says, street by street, what the design makes of each baked piece (by the bake's own edge ids), and lists the little that is added on top. No street of this district is outside the pilot, and no map edge stretch touches it (the nearest are the rail yards in the west and the river in the east, both in other districts).

### What is there

| | km | What it is |
|---|---|---|
| Baked pieces in the district | 107.6 (1,524 pieces) | |
| Open | 38.8 | Every street of the 11 walkable blocks, and every street the design names, end to end |
| Drive-through | 20.3 | Main roads and streets outside the blocks: Netaji Subhash Marg, Asaf Ali Road, JLN Marg, SPM Marg, the Ring Road, Ansari Road, Nishadraj Marg, and the Kagazi Bazaar road to Ajmeri Gate |
| Backdrop | 47.5 | The lanes south of Kagazi Bazaar and west of Daryaganj, and the wholesale lanes in the north-west. They exist and are closed at their mouths |
| Mission set | 1.1 | Inside the Red Fort (PD-S1) |
| Invented | 0.1 | Three short lanes with courts |

By pattern, open and drive-through: main road 20.5 km, street 6.3, the Chowk 2.7 (two lines), bazaar street 3.2, lane 10.6, gali 14.0, bazaar lane and katra 1.0, kucha 0.3, stall walk 0.35.

### Access by class

| Pattern | Width | Who may use it |
|---|---|---|
| Main road, street | 6.6 m a carriageway and up | All vehicles |
| Chandni Chowk | two lines of 6.6 m | On foot and cycle rickshaw from 9 am to 9 pm. Any vehicle before 9 am (M67) |
| Bazaar street (Kagazi Bazaar, Kitab Sadak, Meethi Baoli, Bazaar Dastarkhwan) | 5 to 9 m | Auto, e-rickshaw, cycle rickshaw, two-wheeler, handcart. Cars and vans only from 9 pm to 9 am |
| Lane | 3 to 6 m | Auto, rickshaw, two-wheeler. No car |
| Gali, kucha | under 3 m | On foot and two-wheeler |
| Bazaar lane (Jhalar Bazaar, Kucha Zargaran, Gali Tawe Wali), katra lane, stall walk | 1.8 to 4 m | On foot. A two-wheeler at walking pace in a bazaar lane |

One-way: as baked. 28.0 km of the open and drive-through streets are one-way, almost all of it the divided main roads and the Chowk.

### Names: real against invented

**Real, kept (main roads, the Chowk, landmarks, gates):** Chandni Chowk, Netaji Subhash Marg, Asaf Ali Road, JLN Marg, SPM Marg, the Ring Road, Ansari Road, Jama Masjid Road, Nishadraj Marg, Church Mission Road, H.C. Sen Marg, Esplanade Road, Rai Kedarnath Marg, Shanti Desai Marg, GB Road, Bahadur Shah Zafar Marg. Red Fort, Lahori Gate, Jama Masjid and its three gates, Fatehpuri Masjid, Town Hall, Delhi Gate, Ajmeri Gate, Turkman Gate.

**Invented, all from the signed list, each on the baked street that inspired it:**

| Game name | Sits on the baked street | Block | Pattern |
|---|---|---|---|
| *Meethi Baoli* | Khari Baoli Road | PD-04 | bazaar street |
| *Katra Resham* | Katra Neel | PD-03 | katra lane |
| *Jhalar Bazaar* | Kinari Bazar | PD-05 | bazaar lane |
| *Kucha Zargaran* | Dariba Kalan | PD-05 | bazaar lane |
| *Gali Tawe Wali* | Paranthe Wali Gali | PD-05 | bazaar lane |
| *Kucha Shayar* | Ballimaran | PD-06 | lane |
| *Kucha Gulab Rai* | Kucha Rehman | PD-06 | kucha |
| *Kagazi Bazaar* | Chawri Bazar, and its run on to Ajmeri Gate | PD-07 | bazaar street |
| *Kitab Sadak* | Nai Sarak | PD-07 | bazaar street |
| *Bazaar Dastarkhwan* | Matia Mahal and Urdu Bazaar Road | PD-09 | bazaar street |
| *Sitara Bazaar* | Meena Bazaar | PD-10 | stall walk |

Places with invented names, each placed on a street: *Radio Market*, *Roshni Mahal*, *Itwar Bazaar* ground, *Itwari Kitab Bazaar*, *Dilruba Talkies*, and the story places (the fire building, the poet's haveli, Danny's cellar, Sethi's party office, the dhaba, the witness's shop).

**No new name was made.** Every other lane keeps its real name in the data for reference and carries no name in the game (the naming rule). 23.5 km of open lanes are like that.

### Added on top of the bake (invented, labelled)

| Id | Name | What | Why | Joins |
|---|---|---|---|---|
| PD-A1 | *Katra Girdhari* | A 3 m lane, 40 m, into a court 24 by 20 m | The courtyard market of PD-04 and the start of the roof route. The map data has the building and no lane into it | A new lane mouth on Meethi Baoli |
| PD-A2 | *Guru Mangal Akhada* | A 2.5 m lane, 36 m, into a walled yard 26 by 22 m | The wrestling yard of chain 10 | A new lane mouth on Kagazi Bazaar |
| PD-A3 | Godown court | A 2.5 m lane, 31 m, into a court 18 m across | The fire building and its godown (M42, M64). The roof route ends here | A new lane mouth on Kucha Gulab Rai |

Each ends in its court, as a katra and a kucha do. None joins a main road. No interchange footprint lies in this district.

### The three layers

**Street.** Above.

**Courtyard.** The three courts above. 68 lanes of the open network end dead in the map data. Each is a real dead end of the old city and gets an end: a haveli door, a court gate, or a well or shrine (listed in `PD.json` `streetEnds`). Six dead-end pieces under 12 m were cut back as stubs.

**Roof.** One route, as the design asks: from the roof of Katra Girdhari east along the roofs south of the Chowk to the fire building. **692 m** (design: 700 m), 12 to 18 m up. Three stairs: the katra court, a shop stair on the Chowk half way, the fire building. Five gaps:

| Gap | Width | How it is crossed |
|---|---|---|
| The street at the Fatehpuri corner | 6.6 m | An arch over the street: a gateway whose top is a walk (invented, an add patch) |
| A gali, twice | 1.8 and 3.2 m | A jump. A plank |
| The mouth of *Kucha Shayar* | 5.5 m | The gateway at the kucha mouth (invented, an add patch) |
| *Kucha Gulab Rai* | 2.3 m | A jump |

### Routes of the design, measured on these streets

| Route | Measured | Design |
|---|---|---|
| Foot circuit 1: the Chowk, *Jhalar Bazaar*, *Kucha Zargaran*, the mosque's north steps | 733 m | 650 m |
| Foot circuit 2: Gate 1, *Bazaar Dastarkhwan*, *Sitara Bazaar*, the east steps | 1,852 m | no length given |
| M01 by the gali: the Sitara Bazaar stand to the district line at Ajmeri Gate, through *Kagazi Bazaar* | 2.03 km, autos allowed all the way | 2.3 km, hail to station. Agrees: the station is 250 m past the district line |
| M01 by the main road | 4.48 km | 3.2 km. **Does not agree.** See the conflicts |
| M67: the empty Chowk, the Red Fort to the mosque at its end | 1.32 km | 1.35 km |

### Closures, ways in, one network

- **214 side closures**, each at the mouth of a backdrop lane, at a junction: 150 mohalla gates (a chain and a parked tempo, lanes of 3 m and more), 64 where the lane narrows past a handcart and a water drum.
- **Ways in.** Every walkable block has at least two ways in for a vehicle and three on foot. The fewest: PD-04 and PD-09, 2 and 5.
- **One network.** Ten short backdrop lanes were opened because they join two open streets. One part (0.6 km) that no open lane reaches was left as backdrop.
- **No street ends in nothing.** 19 ends run on into the next district (16) or stop at the district line (3). Batch 2b picks those up.

### Zones and blend belts

12 block zones and 10 ground zones: heritage precinct (Red Fort, Jama Masjid), old city bazaar, old city lanes, mixed mid-rise with presses and colonial fronts (Daryaganj, the Asaf Ali Road front), institutional (Town Hall and the bank row), the station edge (SPM Marg and the Old Delhi station wall), riverside and memorial lawns (the Ring Road bund).

46 belts: 33 of 100 m between two zone types, 10 seams with no belt (the fort wall, the station wall, the Ring Road bund, and pairs of one type), 3 district belts of 150 m (to the Station at Ajmeri Gate, to ITO at Delhi Gate, to Kashmere Gate at Lothian Road).

**Limit.** The zones are the block rectangles and hand-drawn areas. They are not yet moved to the nearest road line (`ROAD_RULES.md` section 13, point 1). That is a small tool step, not done.

### Insets (rule I5)

Eight, at 790 to 1,530 px per km: the Red Fort crossing, the Fatehpuri chowk, the Kagazi Chowk with its Metro, Jama Masjid, Delhi Gate, Ajmeri Gate, *Jhalar Bazaar* with *Kucha Zargaran*, the roof route.

### Conflicts with the bake (16, listed in `PD.json`, nothing in the bake was changed)

1. **Chandni Chowk** is baked as an open street for all traffic. The design wants a walking street from 9 am to 9 pm. Needs a timed access rule. No geometry.
2. **Lane widths are class defaults.** *Kucha Zargaran* is 2.3 m, *Gali Tawe Wali* and *Katra Resham* 1.8 m, *Jhalar Bazaar* 2.8 m in the bake, because the map data has no widths. A katra also needs its court. Needs width patches from street photos.
3. **Lane names.** The bake holds the real name of every lane. Only the signed names may show in the game.
4. **The M01 main road route is 4.5 km, not 3.2.** From the Sitara Bazaar stand the first way across the median of Netaji Subhash Marg is at the Chowk crossing, so the auto first drives north. A U-turn gap at the Jama Masjid Road mouth would make it about 3.3 km. Step 3 measures drive times and should decide.
5. **Three add patches** for the invented lanes and courts, and **two arches** for the roof route.
6. One-way lanes and service ways: kept as baked.

## 5. For the owner to decide

| # | Question | My recommendation |
|---|---|---|
| 1 | **The Mehmaanpur flyover** fails "whole at true scale". Its deck is 1.65 km in real life and 0.8 km here | Cut it to a plain flyover, 400 m, over the airport road junction, with its two slips. Same cut as the other three. 8 m over a road at 5% needs 160 m of ramp each side |
| 2 | **NH-48 still kinks at Mehmaanpur** (30 m radius on a motorway), because a true-scale piece cannot turn | Allow a true-scale piece to turn as well as shift, and turn this one about 25 degrees. It is a rule change in the warp. Decision 1 makes the kink much shorter on its own |
| 3 | **Two blocks moved, not three.** Terminal 3 stayed where it was | Keep it. Moving it moves the airport wall and the edge you approved |
| 4 | **The south ramps of Dhaula Kuan would now fit** | Keep them removed, as decided |
| 5 | **A U-turn gap on Netaji Subhash Marg at Sitara Bazaar** (conflict 4) | Yes. It is what the road rules ask for, and M01's two routes then compare as designed |
| 6 | **Two gateway arches** carry the roof route over the two wide lane mouths | Yes. A gate at a mohalla mouth is a Delhi thing, and M63 needs the route unbroken |

## 6. Not done, and limits

- Zones are not snapped to road lines (above).
- The roof layer is one route. PD-02's kite roofs and the roof studio (M57) have no route yet: they are stairs up, not a path.
- The sheet's small place labels and the key are small at 1,600 px. Street names, landmarks, gates and block ids read well.
- The Stage 1 to 4 sheets still show the old place of the two moved blocks (`design_geo.mjs` and `design_play.mjs` are changed; the stage tools were not run).
- Tight curves: section 2.
- `TWIN_DEBUG`, `ROADS_ITERS`, `ROADS_OUT`, `ROADS_TWIN` and `ROADS_FAIR` in `roads_main.mjs` are debug switches. Without them the tool builds the network as saved.

## 7. The brief for batch 2b: the Station, Connaught Place, ITO and the riverfront, Kashmere Gate

**Read first.** `ROAD_RULES.md` (section 20 is the rule for a district inside the pilot). This file. `STEP1_DONE.md` section 7. `STAGE2_DISTRICTS.md` sections 2, 3, 4 and 6. `STAGE3_PLAY.md` sections 3, 5 and 6.

**Use the tool.** `tools/roads_district.mjs` is driven by one table per district (`TABLES`). Add a table for ST, CP, IT and KG: the name map, the added lanes, the roof or foot layers, the routes to measure, the ground zones, the seams, the gates, the places, the insets. Do not copy the tool.

**Inside the pilot** (all of ST, CP, IT; most of KG): the baked graph is the base. Do not redraw it. List conflicts.

**Outside the pilot** (the north strip of Kashmere Gate up to the map edge): take the streets from `data/frame`, through `warp.json`. That ground is true scale. This needs a second source in the tool: frame streets for the part of a district outside the pilot outline. Join them to `main_network.json` at junctions only.

**Must do.**

| District | Must do |
|---|---|
| Station | The Ajmeri Gate forecourt and the 16 Purani Dilli streets that run on into it (`PD.json` `streetEnds.onward`). GB Road. *Musafir Bazaar*, *Sarai Road*, *Gali Imli Wali*, *Patri Wali Basti*. The concourse foot bridge (1.8 km). The station flyover as an inset. The Rani Jhansi ramp arm, closed at its junction |
| Connaught Place | The two circles and eight radials, the colonnade ring on foot (800 m), the foot subways, *Patal Bazaar* below, the terrace ring on the roofs (M62), the Hailey lanes shortcut. The 250 m belt to Lutyens |
| ITO and the riverfront | The ITO stack and the tunnel as insets. Press row. The Kotla ruins. The nallah route to the river. Raj Ghat. The Ring Road along the river |
| Kashmere Gate | The ISBT bridge deck, drawn and closed at its mouth (its ways have no name in the map data). The GT Road naka (exit X4). The Red Line as skyline. *Kashti Ghat*. *Purana Yard* and the Yard Phatak. The rail yards edge fitted to the real yard wall, 15 m at most from it (`ROAD_RULES.md` section 17, point 3), and its backdrop named (section 19, point 6). The Civil Lines walls edge the same way |

**Ends with**, for each of the four: no place miss in the district file, no new interchange failure, 0 street ends in nothing, one network, every walkable block with two ways in for a vehicle and three on foot, a sheet and insets read at 1,600 px, drafts to the dashboard and history, the conflicts with the bake listed.

**Carry over from this run.** The Mehmaanpur flyover decision and the "a true-scale piece may turn" rule, if the owner says yes, are tool work on `roads_warp.mjs` and `roads_main.mjs`: do them before batch 2d (the airport road), not in 2b.

## 8. Files of this run

All under `harness/design/map/`.

- Notes and rules: this file, `roads/ROAD_RULES.md` (sections 0, 7, 15, 16, 18 changed; section 20 new), `roads/STEP1_DONE.md` (a note at the top).
- District: `roads/districts/PD.json`, `districts/roads_PD.png`, `districts/roads_PD_insets.png`.
- Main network, re-made: `roads/warp.json`, `roads/main_network.json` (now with `centreLines`), `roads/interchange_footprints.json`, `roads/interchange_check.json`, `roads/places_check.json` (now with `districts`), `roads/edge.json`, `roads/metro.json`, `roads/frame_layers.json`, `block_sheet.json`, and every drawing in `roads/`.
- Tools: `tools/roads_district.mjs` (new), `tools/roads_main.mjs`, `tools/roads_warp.mjs`, `tools/roads_check_places.mjs`, `tools/roads_edge_data.mjs`, `tools/roads_edge.mjs`, `tools/design_geo.mjs`, `tools/design_play.mjs`, `tools/world.mjs`, `tools/make_stage1.mjs`.
- Dashboard and history copies (1,600 px): `roads_PD_v1` to `v4`, `roads_PD_insets_v1` to `v4`, `roads_main_overview_v16`, `roads_closeup_*_v16`, `roads_edge_plan_v14`, `roads_edge_today_v14`, `roads_edge_airport_v14`, `roads_metro_map_v10`, `roads_metro_map_centre_v10`, `roads_interchanges_after_v15`, `roads_warp_v7`.
