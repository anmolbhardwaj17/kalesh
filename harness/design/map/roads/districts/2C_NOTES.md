# Road map, step 2, batch 2c: Raisina and Lutyens, the South spine, Jamna paar, the Ridge

Task P2-186. Done 2026-11-16. Design data and drawings only: no game code, no bake, no tile was changed.
Rules: `../ROAD_RULES.md` (section 20, points 18 to 28 are new; sections 0 and 15 changed). The run before: `2B_NOTES.md`.

**2026-11-16, later: batch 2d is done (`2D_NOTES.md`). All twelve districts have their streets.** The main network was built again in that batch (IFFCO Chowk, the Airport road at Terminal 3), so its R ids moved by one or two: the Loha Pul is now named by its map data ways. The check numbers of the four districts below are the same. Owner questions 1 to 7 of section 7 and the defaults of `harness/state/decisions.md` are carried into the brief for step 3 in `2D_NOTES.md` section 8.

This run did four things, in this order:

1. **The third source.** The district tool can now draw a district that lies mostly outside the pilot.
2. **Batch 2c.** The streets of four districts.
3. **The edge stretches of these districts**, measured against the map data.
4. **The four small sheet flaws of batch 2b**, fixed.

The main network, the warp, the edge and the Metro were not changed in this run. Every district joins the main network as it stands.

## 1. The check table, before and after

"Before" is the end of batch 2b (`2B_NOTES.md` section 1). "After" is the final build of this run.

| Check | Before | After |
|---|---|---|
| Layout warp folds | 0 of 740 triangles. 39 groups, 391 points. Least scale 0.15 | **The same.** The warp was not run |
| Pilot joins | 66, worst gap 4 m | **The same** |
| Loose road ends, main network | 0 | **0** |
| Road ends at the edge that are not an exit or a listed arm | 0 of 28 | **0 of 28** |
| Same-level crossings with no junction, main network | 0 | **0** |
| Same-level crossings with no junction, among what the districts add (new check) | not checked | **0 in all four** |
| Interchanges, all rules | 22 found, 21 pass, 1 fail (I1 1) | **22 found, 21 pass, 1 fail** (I1 1, I2 0, I3 0, I4 0, I6 0). The check was run again. Nizamuddin is as it was |
| Tight curves on re-drawn roads | 15 pieces | **15.** No main road was re-drawn |
| Places, main list | Landmarks 33 of 36. Blocks 75 of 82. Names 61 of 64. Metro gates 26 of 27 | **Landmarks 34 of 36. Blocks 79 of 82. Names 63 of 64. Metro gates 27 of 27.** Every miss left belongs to batch 2d: Hauz Khas, Lal Kot, Amrai Lane. A place now counts when the streets of its district reach it |
| Places, district files | PD 62, ST 31, CP 34, IT 35, KG 26: 0 not reached | The five as before. **RL 40, SS 47, JP 29, RG 26: 0 not reached in all nine** |
| Street ends in nothing | 0 in five | **0 in all nine** |
| One network | yes in five | **yes in all nine** |
| Walkable blocks with too few ways in | 0. One listed exception (Raj Ghat) | **0.** Four more listed exceptions (section 4) |
| New junctions inside an interchange footprint, on a main piece (new check) | not checked | **0** |
| Streets on a raised or sunk piece (new check) | not checked | **0.** One street mouth was cut back for it |
| New junctions closer than the spacing of section 7 (new check) | not checked | **0** |
| Metro M1 to M5 | pass | pass. The Metro was not run |
| The five earlier district files | | **Every check number is the same**, but for two numbers of Connaught Place that the stepwell fix changed (section 6) |

## 2. The third source: a district outside the pilot

Tool: `tools/roads_district.mjs <ID> <draft>`, with the new tables in `tools/roads_district_2c.mjs`. One tool, nine districts. The four new districts are mostly outside the built pilot, so the table says `net: true` and the tool reads three sources.

| Source | Where | What the tool does |
|---|---|---|
| The main network (`main_network.json`) | Everywhere outside the pilot | Takes each main road, street and ramp as it is. It never re-draws one. A piece is cut where a minor street meets it |
| The frame map data | True-scale ground only: the core, a block, an interchange footprint | Takes the minor streets. A street meets a main piece at the node they share in the map data |
| The table's drawn streets | Squeezed ground, and true-scale ground where step 1 left a street out | A real way through the warp and re-drawn, or a line of the design. Each has its reason, its joins and its pattern |

Inside the pilot the baked graph is still the base (India Gate and the hexagon, the west end of the Loha Pul).

What goes with it, all in the tool and in the rules:

- A street cut where it leaves true-scale ground is cut back to its last junction within 300 m, or it ends at a gate (84 stubs, 5.8 km in the four districts; 4 gates).
- A street that crosses a hand-drawn road of the main network meets it at a junction (21 junctions: the Bhogal road, Pushta Road).
- A drawn street on a divided road joins the near carriageway only. A crossroads through the median is made only where the table says so.
- No street may join a raised or sunk piece. A mouth on a slip road at ground level, as the map data has it in true-scale ground, stays and is counted (5).
- Ground zones follow street lines: a corner moves to the nearest junction, a side runs along the streets between two corners.
- A debug grid for placing things by eye (`DGRID`, `DVIEW`, `DENDS`). It is not in the saved sheets.

## 3. Batch 2c: the four districts

| | Raisina and Lutyens | South spine | Jamna paar | The Ridge |
|---|---|---|---|---|
| Pieces, km | 2,975, 225.9 | 1,786, 123.0 | 922, 82.5 | 766, 55.5 |
| From the main network, km | 86.0 | 60.4 | 38.8 | 30.4 |
| Minor streets from the map data, km | 88.4 | 63.0 | 32.6 | 22.6 |
| Drawn, km | 1.9 (real, 4 pieces) | 2.0 (0.5 re-drawn, 1.4 invented, 0.1 real; 6 pieces) | 5.7 (invented, 22 pieces) | 0.9 (invented, 3 pieces) |
| Open km | 15.2 | 17.9 | 23.4 | 3.4 |
| Drive-through km | 91.7 | 54.8 | 26.4 | 27.2 |
| Backdrop km, closed at mouths | 118.8 at 501 | 50.3 at 218 | 30.3 at 37 | 24.9 at 103 |
| Closed km | 0 | 0 | 2.3 (the Geeta Colony bridge) | 0 |
| Places listed, not reached | 40, 0 | 47, 0 | 29, 0 | 26, 0 |
| Street ends: at a door or gate, run on, in nothing | 19, 28, 0 | 19, 21, 0 | 44, 19, 0 | 1, 21, 0 |
| Fewest ways in to a walkable block, vehicle and foot | RL-02: 4 and 4 | SS-07: 3 and 3 | JP-05: 6 and 6 | RG-02: 4 and 4 |
| Listed exceptions to the ways-in rule | RL-04 | SS-05 | none | RG-01, RG-04 |
| Zone sides on a street line | 34 of 84 | 17 of 36 | 3 of 28 | 6 of 27 |
| Belts | 32 | 19 | 18 | 14 |
| Insets | 12, 605 px per km and up | 11, 605 and up | 14, 605 and up | 8, 605 and up |
| Edge stretches | none | 3 | 4 | 2 |
| Conflicts with the bake | 12 | 15 | 32 (22 are the drawn pieces) | 9 |

### Raisina and Lutyens

- **True-scale ground, almost all of it outside the pilot.** Only the hexagon and the lawns east of it are baked. The avenues and roundabouts are the main network. The bungalow lanes are the map data: 118.8 km of them are backdrop, closed at 501 mouths by a security post and a boom.
- **Kartavya Path was missing.** The map data shuts it to traffic, so step 1 did not take it. The design runs M61 down it. It is drawn now in four pieces from the forecourt gates to the pilot outline, 1.94 km, on the real line. Pattern: ceremonial avenue. On foot, convoys and police. A player who drives it draws the police.
- **The hexagon.** Baked. One lap is 2.20 km (design: about 2.1). Six arms.
- **Foot underpasses.** Four in the map data, all listed: two under Janpath, two under the hexagon road. The design named two.
- ***Nawab Market.*** The middle lane of the U carries the name, 119 m. 17 ways in.
- **The three sets.** The Gymkhana gate is on Safdarjung Road. The Golf Club gate is on Zakir Hussain Marg, 80 m from the set. *Amaltas Lane* is a real service lane off Janpath, 279 m, closed at its mouth by a guard hut.
- **Lodhi Garden corner** is on foot inside: a listed exception. A garden walk of 636 m joins its two gates.
- **The belt to Connaught Place** is 250 m at Janpath and at KG Marg, as the Connaught Place file has it.
- **Measured.** M61 down the axis 1.85 km (design 1.8). M19 to the Gymkhana 2.81 km (2.7). The Janpath belt to India Gate 1.48 km.

### South spine

- **Mixed ground.** Nizamuddin, the tomb and the station are core. AIIMS with INA and the Nalini Nagar block are true-scale pieces. The rest is squeezed.
- **Humayun's Tomb.** The service road of the map data round the north of the gardens is opened as the forecourt road, 2.7 km with the station forecourt. The gardens are on foot: a listed exception. A forecourt walk of 501 m runs to the west gate.
- **Nizamuddin.** *Gali Qawwal* runs from Lodhi Road to the shrine door, 336 m: 239 m on the lanes of the map data and the last 97 m drawn on the foot lanes. The station forecourt is open. The foot bridge over six platforms is a design line.
- ***Nalini Nagar Market.*** The block is true scale and the Ring Road beside it is re-drawn, so the block was an island. Two roads now join it to the Ring Road: the market turn (the real street, re-drawn, 497 m, past the Metro gate) and a colony road from its south-west corner (invented, 216 m). Both meet the Ring Road at junctions that are there.
- ***Rangrez Gali* and *Chhota Phatak*.** One mural street from Jor Bagh Road, 427 m, with a back lane (242 m). The level crossing stands where it crosses the ring railway. A lane on the south bank of the nallah (528 m) runs on to Bhishma Pitamah Marg, so the crossing is a through route.
- **AIIMS and INA.** True scale. *Fauji Market* and *Rajdhani Haat* are places on the market lanes. The foot subway is a design line, 210 m.
- **The South Extension junction.** Both closed arms are placed on the one stub the main network has.
- **The Bhogal road** is 1.61 km. Twelve lanes that crossed it now meet it at junctions.
- **Measured.** The market turn 0.50 km. The station to Gali Qawwal 1.94 km. Turn-back L7 2.96 km. M43: section 5, conflict 1.

### Jamna paar

- **Laxmi Nagar** is a true-scale block: 11.9 km of lanes. *Topper Gali* and *Gali Kabadi Wali* are named paths on real lanes.
- ***Kiran Mohalla* is invented.** Its rectangle stands where the real city has a train depot. Eight pieces by the Laxmi Nagar pattern: a mohalla road of 6 m, six galis of 4 m, a back lane. 1.75 km. They hang on the real lanes south of Vikas Marg. No new mouth on the main road.
- ***Bela basti* is invented**: two tracks down the bund, a ring lane, three crooked spokes to the peepal, a track to the boat landing. 1.5 km.
- **The *Khadar tracks*** run on the east bank between the channel and the bund: 2.1 km in four pieces, with a loop of 1.40 km for the jeep chase. Their first 250 m are inside the block rectangle. Section 7, question 1.
- **Akshardham** has its access road: 331 m from the NH-9 side road, at a junction that is there, to a gate that does not open.
- **The Loha Pul.** The lower deck is two one-way lines of the main network, named and given the bridge deck pattern: no bus, no truck. The upper deck is the railway.
- **The Ghazipur naka.** No U-turn gap is cut: no place before the booths is 80 m clear of a junction. The junction with Mother Dairy Road, 180 m before the booths, is the turn-back.
- **Pushta Road.** The hand-drawn bund road runs up to 90 m inside the west lanes of the block. Nine lanes meet it at junctions. 0.27 km of stubs on the river side are dropped.
- **Measured.** M11 0.49 km (design 0.3). M39 the run to the market 1.32 km (1.5). M50 leg 2 from the north end of the tracks 2.68 km (1.9). The east loop 4.14 km.

### The Ridge

- **The forest road** is 4.91 km from the statue to Dhaula Kuan (design 5.4). It keeps the two lines of the main network and takes the forest road pattern. Section 7, question 6.
- **The cross link** is 0.77 km. The theatre lane leaves the same junction on the far side, through a gap in the median.
- ***Purani Rangshala*.** A lane of 143 m to the stage.
- **The crest lookout.** A lay-by of 259 m on the west side.
- **Malcha Mahal.** Bistdari Road, and a new forest track of 500 m from the forest road. M44 needs the track.
- **Bhuli Bhatiyari ka Mahal** stands 17 m from the kerb. Its arched gate opens onto the road. No lane of its own.
- **Forest gates.** The tracks that leave the road end at a forest gate and a rock.
- **Measured.** M44 from the theatre to the Mahal 2.32 km (design 3.6 and 0.4).

### Access by pattern, new in this batch

| Pattern | Width | Who may use it |
|---|---|---|
| Ceremonial avenue | 12 to 14 m | On foot, convoys, police. Not ordinary traffic |
| Forest road | as the main network | All vehicles. No street lights |
| Forest track | 3.5 to 5 m | Auto, two-wheeler, a car at walking pace |
| Farm or bund track | 3 to 4 m of earth | Auto, two-wheeler, tractor, jeep. Under water in the monsoon state |
| Basti lane | 2 to 2.5 m | On foot, cycle, two-wheeler |
| Market lane | as the map data | On foot |
| Bridge deck | as the main network | Cars, autos, two-wheelers. No bus, no truck |
| Ramp | 5 m | All vehicles |

### The edge stretches in these districts

Tool: `tools/roads_edge_fit.mjs`. None of the six man-made stretches lies within 15 m of a real line. None was bent.

| Stretch | What the map data says | Result | Backdrop |
|---|---|---|---|
| South Extension walls | No colony walls in the data. 272 to 468 m beyond the Ring Road and Bhishma Pitamah Marg | Keeps rule 17.5 but for 68 m. Kept | Roofs, water tanks and hoardings over the walls; the woods of the old fort |
| The Barapullah nallah and the ring railway | 0 to 596 m from the railway, 1 to 437 m from the nallah. One fifth within 60 m | **Follows neither.** Question 2 | The rail embankment and the nallah wall; colony houses; the Lotus Temple and office towers on the skyline |
| The NH-9 embankment and the temple grounds | The embankment is the road. 7 to 438 m beyond it | Fits by rule 17.5. Kept | Fields at the foot of the embankment; flats; towers across the state line |
| The rail embankment behind Laxmi Nagar | The railway crosses it once. Elsewhere up to 1,168 m away. 40 to 493 m beyond the loop road | **Not a rail embankment.** Question 3 | Roofs, water tanks and masts over the wall; the landfill hill |
| The east bund | 339 to 746 m beyond Pushta Road | **Too far out in the north.** Question 4 | The roofs of east Delhi below the road; the cable-stayed bridge |
| Delhi Cantonment walls | 1 to 228 m from the outline of the army land, 60% within 60 m | It lies in district 10. Passed to batch 2d with this measure | Roofs, water tanks and masts over the white wall |

Natural stretches (the river south and north-east, the Ridge forest) have their backdrop named in the district files. Nothing to fit.

**A clash of two edge rules.** Section 17 point 3 asks for a man-made stretch within 15 m of its real line. Point 5 asks for the edge 150 to 400 m beyond the last road a player can use. Where the feature is the road itself (an embankment, a bund) both cannot hold. Such a stretch is judged by point 5 (`ROAD_RULES.md` section 20, point 28).

## 4. Decisions taken in this run

Taken on the owner's standing yes of 2026-11-16. None changes the story, a mission, a signed place or the map edge.

| # | Decision | Why |
|---|---|---|
| 1 | Kartavya Path is drawn and open as a ceremonial avenue | M61 runs down it. The map data shuts it, so step 1 missed it |
| 2 | Four listed exceptions to the ways-in rule: Lodhi Garden, Humayun's Tomb, Malcha Mahal, Bhuli Bhatiyari ka Mahal (with Raj Ghat from 2b, five in the map) | Gardens and monuments are on foot inside. The ruins stand in thick forest |
| 3 | Bhuli Bhatiyari ka Mahal gets no lane | It stands 17 m from the kerb. A stub there was 107 m from a junction, under the spacing |
| 4 | Kiran Mohalla hangs on the real lanes, not on a new mouth on Vikas Marg | No point of the main road there is 300 m clear of a junction |
| 5 | No U-turn gap at the Ghazipur naka. The junction is the turn-back | No place is 80 m clear of a junction |
| 6 | A street mouth on a raised piece is cut. A mouth on a slip road at ground level stays where the map data has it at true scale | AIIMS, INA and the Nizamuddin basti lie whole inside interchange footprints. Their own streets must join something |
| 7 | "No junction inside an interchange footprint" is read as: no new junction on a main piece there | Same reason. The count is 0 |
| 8 | Both closed arms of the South Extension junction stand on the one stub | The main network has one. Step 3 gives the junction two mouths |
| 9 | Lanes on the river side of Pushta Road are dropped | The bund road is the west limit of Laxmi Nagar |
| 10 | The main places check counts a place that its district reaches | A main road should not run into a tomb garden or a market lane |
| 11 | Avenues keep the names the map data gives them, in short form | Naming rule, point 1. The naming check before ship decides what shows on signs |
| 12 | The edge rule clash is settled by point 5 for a road embankment | Section 3, the edge stretches |

## 5. Conflicts with the bake

Nothing in the bake was changed. Each district file lists its own. The ones that matter:

1. **M43 cannot be 1 km.** The stadium ramp of the elevated road lands on Lala Lajpat Rai Path. By the one-way roads the way to Rangrez Gali is 5.27 km. From Bhishma Pitamah Marg under the deck it is 1.98 km. Question 5.
2. **The elevated road is at ground level for 580 m** in the main network, where it passes Bhishma Pitamah Marg (x -0.05 to 0.53). The map data's levels say so. Bhishma Pitamah Marg flies over it. Step 3 must look at it before the stitch.
3. **Add patches.** Raisina: none (Kartavya Path is the map data). South spine: Rangrez Gali, its back lane, the nallah lane, the colony road to the Ring Road, the last 97 m of Gali Qawwal, the crossing patch for Chhota Phatak, the foot subway, the nallah track. Jamna paar: 22 pieces (Kiran Mohalla 8, Bela basti 9, the Khadar tracks 4, the temple access road 1). The Ridge: the Mahal track, the lay-by, the theatre lane.
4. **Everything outside the pilot is outside the bake**: 216 km of main network pieces and 207 km of minor streets in these four districts. The frame bake takes them from these files. Widths are class defaults.
5. **Pushta Road** runs up to 90 m inside the Laxmi Nagar lanes. Step 3 should move the hand-drawn line onto the bund.
6. **The Upper Ridge Road** is two lines in the map data and one forest road in the design. Question 6.
7. **Lane names.** As before: only the signed names may show.
8. **Routes that do not agree with the design.** M43 (above). M44 2.32 km against 4.0. M50 leg 2 2.68 km against 1.9. M11 0.49 km against 0.3. The forest road 4.91 km against 5.4. These are for step 3.

## 6. The four sheet flaws of batch 2b

| Flaw | Fix |
|---|---|
| The title of one inset was cut (Kashmere Gate, panel 1) | A title now shrinks to fit its panel, on every inset sheet |
| The stepwell block's zone had an odd shape | The block keeps its tile rectangle (`noSnap` in the Connaught Place table). Connaught Place now has 15 of 28 zone sides on a street line (was 18) and 31 belts (was 30) |
| The riverbank track had no label | The label is forced and moved onto the sheet (ITO) |
| Blend belts were heavy on the Connaught Place sheet | All belts are drawn as one even tint. Belts that overlap no longer add up |

Also: the hotels and institutes zone no longer takes the hotel strip colour. All five earlier sheets and their insets were made again. Their check numbers are the same but for the two above.

## 7. For the owner to decide

Each of these touches a signed place, a mission or the map edge. None was done.

| # | Question | My recommendation |
|---|---|---|
| 1 | **The *Khadar tracks* block (JP-H2) stands on the water.** As the map data lands, the channel runs through the east side of its rectangle. Most of the rectangle is water or the west bank | Move the block one tile east (x 3.0 to 3.25). The tracks are already drawn there, between the channel and the bund, beside the basti |
| 2 | **The edge stretch "the Barapullah nallah and the ring railway" follows neither line** | West of Mathura Road, fit it to the ring railway embankment. The edge moves in by up to 430 m. Nothing a player can reach is lost. East of Mathura Road keep it, beyond exit X2 and the Bhogal road. The ring railway east of x 0.7 must be drawn in the main network first |
| 3 | **"The rail embankment behind Laxmi Nagar" is not one**, but for 300 m in its middle | Keep the line. Name it "Colony walls behind Mother Dairy Road" |
| 4 | **The east bund stretch is 550 to 746 m beyond the road in the north**, over the 400 m of the rule | Pull the north corner in to 350 m (the green line on the Jamna paar sheet). The edge moves by up to 330 m |
| 5 | **M43's last leg is 1 km in the design and cannot be** (conflict 1) | Let the chase leave the elevated road at Bhishma Pitamah Marg. The leg is then 1.98 km: under the deck, along the nallah lane, over Chhota Phatak, into Rangrez Gali. Step 3 retimes it |
| 6 | **The Upper Ridge Road: one road or two lines?** | One road of 7 m on the centre line the main network already has. The design asks for it, and it halves the road to build. It is a change to the main network, for step 3 |
| 7 | **Kartavya Path is open to a player's car, with the police on him** | Keep it. M61 needs the road, and the lawns need it empty |

Carried over, still open: decision 2 of `2B_NOTES.md` (the two north-west edge stretches). The twin pairing at the Mother Dairy junction is at its 70 m limit.

## 8. Not done, and limits

- **No edge stretch was fitted.** Each was measured and reported (section 3).
- **The main network was not changed.** So conflicts 2, 5 and 6, the tight South Extension junction and the Nizamuddin I1 failure stand.
- **The east loop has no side streets.** It runs in squeezed ground between walls. Its side closures are for step 3, with the beats.
- **Cross-district routes** are not measured. The tool sees one district at a time.
- **Foot routes** of M30, M47 and M48 are not measured. The station foot bridge, the foot subway and the nallah track are design lines.
- **The boat line of M52** (the basti to Kashti Ghat) is not drawn.
- **Zone snapping is partial**: 60 of 175 sides in the four districts. Forest, floodplain and wall lines stay straight by design.
- **Widths outside the pilot** are class defaults.
- **Dead ends.** 83 lanes end at a door or a gate. 44 are in Laxmi Nagar, as in the map data.
- **Draft numbers.** Raisina and the Ridge have no draft 3 or 4: the numbers were skipped, no draft was lost.
- The Stage 1 to 4 sheets were not run again.

## 9. The brief for batch 2d: Hauz Khas and Mehrauli, the airport road, Gurugram

**Read first.** `ROAD_RULES.md` section 20, all 28 points. This file. `2B_NOTES.md` section 2 (the Mehmaanpur turn). `STEP1_DONE.md` sections 2, 6 and 7. `STAGE2_DISTRICTS.md` sections 9, 10 and 11. `STAGE3_PLAY.md` sections 3, 5 and 6.

**Use the tool.** Add one table per district to a new `tools/roads_district_2d.mjs`, merged like `2c`. Set `net: true`. Do not copy the tool. Use `DGRID=1 DVIEW="x,y,half;..." DENDS=1` to place things, then run without them.

**First job.** Re-seat the six Gurugram blocks beside NH-48 (decision 2 of step 1). That changes `design_play.mjs`, `block_sheet.json` and the warp, so run the whole chain after it and check every number of section 1 again.

| District | Must do |
|---|---|
| Hauz Khas and Mehrauli | Hauz Khas village, the tank and the madrasa ruins. *Talaab Wali Gali*. The Deer Park wall. Lal Kot and the Sanjay Van edge. *Amrai Lane* and Khanna's farmhouse. The Qutub forecourt. The Archaeological Park and its stepwell. The Mehrauli closed arms. MG Road's farm lanes |
| Airport road | Dhaula Kuan (true scale). The Delhi Cantonment walls edge: the outline of the army land is the real line, 1 to 228 m from the present one. Udaan City's streets. Mehmaanpur under its flyover. The airport forecourt lanes and car park. The designed airport's gates. The Shiv Murti. The Border Naka |
| Gurugram | IFFCO Chowk (turn-back L2). The toll plaza (exit X1). Cyber City's service roads. *Mall Mile*. The Rapid Metro loop. The sector road closed arm |

**Edge stretches to check in 2d**, with `roads_edge_fit.mjs`: Delhi Cantonment walls, the airport wall, Rangpuri hill and the expressway wall, the Gurugram toll plaza, Aravalli scrub and farm walls, the golf course and colony gates.

**Ends with**, for each district: no place miss, 0 street ends in nothing, one network, 0 same-level crossings, 0 new junctions inside a footprint, 0 streets on a raised piece, the ways-in rule or a listed exception, a sheet and insets read at 1,600 px, drafts to the dashboard and history, conflicts listed. For the whole map: no place miss left in the main list.

**Carry over.** Owner questions 1 to 7 above. Decision 2 of `2B_NOTES.md`. The Mother Dairy twin pairing. Conflicts 2, 5 and 6 of section 5, for step 3.

## 10. Files of this run

All under `harness/design/map/`.

- Notes and rules: this file, `roads/ROAD_RULES.md`, `roads/districts/2B_NOTES.md` (a note at the top).
- Districts, new: `roads/districts/RL.json`, `SS.json`, `JP.json`, `RG.json`. Sheets `districts/roads_RL.png`, `roads_SS.png`, `roads_JP.png`, `roads_RG.png`, and `roads_<ID>_insets.png` for each.
- Districts, made again: `roads/districts/PD.json`, `ST.json`, `CP.json`, `IT.json`, `KG.json`, with their sheets and insets.
- Checks, made again: `roads/places_check.json`. `roads/interchange_check.json` and `roads/interchanges_after.png` were run and did not change.
- Tools: `tools/roads_district.mjs`, `tools/roads_district_2c.mjs` (new), `tools/roads_edge_fit.mjs` (new), `tools/roads_district_2b.mjs` (two table lines), `tools/roads_check_places.mjs`.
- Dashboard and history copies (1,600 px): `roads_RL_v1`, `v2`, `v5` to `v8`. `roads_SS_v1` to `v8`. `roads_JP_v1` to `v8`. `roads_RG_v1`, `v2`, `v5` to `v9`. The `_insets` of each. `roads_PD_v6`, `v7`. `roads_ST_v5`, `v6`. `roads_CP_v6`, `v7`. `roads_IT_v6` to `v8`. `roads_KG_v7`, `v8`. `roads_interchanges_after_v18`.
