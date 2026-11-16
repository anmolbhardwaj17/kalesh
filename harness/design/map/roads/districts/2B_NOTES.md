# Road map, step 2, batch 2b: the Station, Connaught Place, ITO and the riverfront, Kashmere Gate

Task P2-186. Done 2026-11-16. Design data and drawings only: no game code, no bake, no tile was changed.
Rules: `../ROAD_RULES.md` (sections 3, 7, 16 and 20 changed in this run). The run before: `PD_NOTES.md`.

**2026-11-16, later: batch 2c is done (`2C_NOTES.md`).** The recommendations of section 6 are taken as decided, but for decision 2, which touches the map edge and waits for the owner. The four small sheet flaws of section 7 are fixed: the inset titles fit their panels, the stepwell block keeps its tile rectangle, the riverbank track has its label, and blend belts are one even tint. The Connaught Place numbers changed by that: 15 of 28 zone sides on a street line (was 18), 31 belts (was 30). Nothing else changed in the five district files.

This run did three things, in this order:

1. **The owner's four decisions of 2026-11-16** ("do what's best").
2. **Tight curves** brought down from 24 to 15.
3. **Batch 2b.** The streets of four districts.

## 1. The check table, before and after

"Before" is the end of batch 2a (`PD_NOTES.md` section 1). "After" is the final build of this run.

| Check | Before | After |
|---|---|---|
| Layout warp folds | 0 of 718 triangles. Least scale 0.15 | **0 of 740.** 39 groups, 391 points. Least scale 0.15. Largest stretch 1.85 (same). Anchors within 0.07 m. One piece is turned |
| Pilot joins | 66, worst gap 4 m | **66, worst 4 m** |
| Loose road ends, main network | 0 | **0** |
| Road ends at the edge that are not an exit or a listed arm | 0 of 28 | **0 of 28** |
| Exits, closed arms, blocks inside the edge | 4 of 4, 11 of 11, all 82 | **4 of 4, 11 of 11, all 82** |
| Same-level crossings with no junction, whole network | 0 | **0** |
| Interchanges, all rules | 22 found, 20 pass, 2 fail (I1 2) | 22 found, **21 pass, 1 fail** (I1 1, I2 0, I3 0, I4 0, I6 0). The Mehmaanpur flyover passes. Nizamuddin is as it was |
| Tight curves on re-drawn roads | 24 pieces, worst 17 m | **15 pieces.** Worst: a side road of the Nizamuddin bridge at 22 m (its class wants 25) and one piece of Aurobindo Marg at 30 m (wants 120) |
| Places, main list | Landmarks 33 of 36. Blocks 75 of 82. Names 61 of 64. Metro gates 26 of 27 | **The same.** Every miss belongs to batch 2c or 2d (`STEP1_DONE.md` section 6) |
| Places, district files | PD: 62 listed, 0 not reached | PD 62, **ST 31, CP 34, IT 35, KG 26: 0 not reached in all five** |
| Street ends in nothing | PD 0 | **0 in all five** |
| One network | PD yes | **yes in all five** |
| Walkable blocks with too few ways in | PD 0 | **0.** One listed exception: Raj Ghat is on foot inside (section 4) |
| Metro M1 to M5 | pass | pass |
| The network | 2,089 pieces, 286.7 km | 2,101 pieces, 289.1 km. 196.8 km as in the map data, 80.6 km re-drawn, 11.7 km invented. The ISBT bridge and the Udaan City road are new |

## 2. The owner's four decisions, applied

| Decision | What was done | Where |
|---|---|---|
| The Mehmaanpur flyover is a plain 400 m flyover over the airport road junction, with its two slips | The 1.65 km deck runs at ground level. The road is raised for 400 m, centred on the junction, +8 m. The two slips and the junction under it are kept. The whole of it stands in true-scale ground, so rule I1 passes | `roads_main.mjs` `RETAG`, `PLAIN_BRIDGES`, `DENSIFY`. `interchange_footprints.json` (new footprint) |
| True-scale pieces may turn as well as shift. The Mehmaanpur piece turns about 25 degrees | The warp can turn a piece about a pivot. The Mehmaanpur piece is turned 25 degrees about the junction under the flyover. No fold. Every check was run again | `roads_warp.mjs` `TURN`, `place()`. `warp.json` groups carry `rotDeg`, `pivot`, `gameFootprint` |
| A U-turn gap on Netaji Subhash Marg at Sitara Bazaar | A 15 m gap, 230 m up the road from the stand. That is the first place 80 m clear of every lane mouth (79 m measured). M01 by the main road is now 3.72 km, was 4.48 km. The gali is 2.03 km | `PD.json` `uturnGaps`. An add patch |
| Two gateway arches carry the roof route over the two widest lane mouths | Recorded as decided: one over the street at the Fatehpuri corner (6.6 m), one at the mouth of *Kucha Shayar* (5.5 m). Each is an add patch | `PD.json` `arches` |

**What the turn needed, beyond the turn itself.** Four things, all in the tools and all written down in the code:

- **Udaan City does not turn.** Turned with the junction, the hotel district would stand on the airport wall. So it is its own true-scale piece with the same shift. The 150 m of street between the two is squeezed ground now, so that street is kept as a corridor ("Udaan City road").
- **The piece draws its squares along its own road.** A side that faces the squeeze square-on is pinched when the piece turns: one triangle fell to 0.09, under the limit of 0.15. With the squares set at 30 degrees nothing is under 0.15 and no other block shrinks.
- **The far ring leaves the Mehmaanpur piece out of its mean.** With it in, the east ring moved 10 m and two service roads at the Mother Dairy junction, 70 m apart, flipped into a twin pair and crossed a carriageway. That pairing is at its limit. It is listed for step 3.
- **The airport road starts at the west arm of the junction under the flyover**, not on the deck.

**Effect.** NH-48 runs straight through Mehmaanpur. One long curve is left north of the flyover, 103 to 137 m radius (a motorway wants 230). The 30 m kink is gone.

## 3. Tight curves: 24 to 15

| What | Effect |
|---|---|
| The turn and the plain flyover at Mehmaanpur | The four worst pieces on NH-48 go |
| **An eased handover** (`ROAD_RULES.md` section 7). The pull onto the straight-on line of a fixed road used to act on the first point only. It now fades over 150 m of road. So a road leaves a true-scale piece straight and takes its turn as one long curve | 21 to 15. Tried at 0, 100, 150, 200 and 300 m: 21, 15, 15, 17, 17 pieces. 150 m gives the mildest curves |
| A piece split at a plain bridge is checked part by part | Removes three false flags |
| A flyover way is cut where it enters a true-scale piece, not at its next point (the Mehmaanpur deck only) | The flyover is whole |

The old fairing switch (`ROADS_FAIR`) was tried again with the turn in place. It is still worse (30 pieces). It stays off.

**The 15 that are left.**

| Road | Pieces | Radius, m | Class wants |
|---|---|---|---|
| Nizamuddin bridge and NH-9 | 8 | 22 (a side road), 67, 71, 106, 146, 152, 194, 199 | 230 expressway, 120 fast, 25 street |
| NH-48 | 3 | 103, 120, 137 | 230 |
| Aurobindo Marg | 2 | 30, 104 | 120 |
| Barapullah | 2 | 85, 97 | 120 |

None is a hairpin. The worst left are the Aurobindo Marg piece at 30 m, by the rail bridge at the 3 km circle, and the bridge side road at 22 m.

## 4. Batch 2b: the four districts

Tool: `tools/roads_district.mjs <ID> <draft>`, with the tables in `tools/roads_district_2b.mjs`. One tool, five districts. New in the tool, each optional per table: a second source (frame streets outside the pilot), names by piece id, named paths over unnamed lanes, U-turn gaps, foot layers, zones moved onto street lines, edge stretches, forecourt patterns.

| | Station | Connaught Place | ITO and the riverfront | Kashmere Gate |
|---|---|---|---|---|
| Pieces, km | 1,245, 79.3 | 1,707, 93.0 | 1,721, 142.9 | 652, 59.4 (33.4 km from the frame data, outside the pilot) |
| Open km | 28.7 | 28.6 | 15.0 | 9.9 |
| Drive-through km | 15.6 | 16.5 | 54.1 | 30.2 |
| Backdrop km, closed at mouths | 35.0 at 191 | 47.9 at 350 | 72.9 at 284 | 17.7 at 106 |
| Mission set km | 0 | 0 | 0.85 | 0.48 |
| Invented | 2 lanes with courts | none | none | 1 ghat road with its platform |
| Places listed, not reached | 31, 0 | 34, 0 | 35, 0 | 26, 0 |
| Street ends: at a door or court, run on, in nothing | 47, 35, 0 | 45, 25, 0 | 22, 23, 0 | 13, 34, 0 |
| Fewest ways in, vehicle and foot | ST-06: 3 and 5 | CP-07: 7 and 12 | IT-04: 6 and 6 | KG-04: 3 and 3 |
| Zone sides on a street line | 10 of 28 | 18 of 28 | 7 of 24 | 10 of 20 |
| Belts | 27 | 30 | 22 | 20 |
| Insets | 8, 1,182 px per km and up | 10, 703 and up | 12, 619 and up | 10, 650 and up |
| Conflicts with the bake | 9 | 8 | 8 | 8 |

### Station

- **Forecourts.** Both sides of New Delhi station: the Ajmeri Gate side (ST-01: ranks, drop lanes, the clock, the Metro gate) and the Paharganj side (State Entry Road and the end of Chelmsford Road). 3.2 km of forecourt road, all vehicles at walking pace.
- **Named streets.** *Musafir Bazaar* sits on the main bazaar street. *Sarai Road* on the hotel street. GB Road is real. *Gali Imli Wali* is a named path over nine unnamed lanes, 526 m: from the bazaar by a dog-leg past the tamarind tree to its mouth on the station road at the foot of the flyover.
- **Added.** *Patri Wali Basti*: a 2.5 m lane into a court with the hand pump, against the yard wall. The fight yard behind Sarai Road.
- **Foot layers.** The concourse foot bridge: 1,833 m, 11.2 m up (design: 1.8 km). It is 44 spans in the bake, a net of bridges, not one. A north foot bridge, 576 m. The Metro and Airport Express hall.
- **The station flyover** is baked at true scale, 873 m. Both ends join at junctions. Two insets.
- **The Rani Jhansi ramp arm** is closed at its junction. It lies in the Kashmere Gate sheet (inset 9).
- **Measured.** Bazaar to hotels on foot 0.83 km. M07 over the flyover 1.09 km to DBG Road (design 1.6 km to the end of the escape). M51 1.67 km (1.4). The last stretch of M01, Ajmeri Gate to the forecourt, is 1.08 km by a one-way loop (design: 250 m).

### Connaught Place

- **The circles.** Inner Circle 0.79 km a lap (design 0.8). Outer Circle 1.92 km (2.0). Middle Circle is the back: a service lane. Seven radials inside, eight roads out.
- **Colonnade walks.** Round the Inner Circle: 899 m, 788 m of it under cover (design 800 m). Facing the Outer Circle: 1,859 m. They break only at the radial mouths.
- **Under the street.** *Patal Bazaar* on the baked footprint of the underground market, with three stair mouths. Its car park on two levels with one ramp. The Metro hall. Eight foot subways under the Outer Circle, one at each radial mouth.
- **The roof.** A terrace route on two blocks on the east side, 264 m, 12 m up. One gap: a radial 11 m wide, crossed by a service gantry (an add patch).
- **Named.** *Shanti Market* on its lanes. *Mishti Market* on its lane at the edge. *Pahadi Market*, *Rajmahal Cinema* and the driver's stand as places. The Hailey lanes keep their real names, as the block sheet has them.
- **Shortcut 4** through the Hailey lanes: 0.47 km. M02 to the stepwell: 1.34 km (design 1 km).
- **The belt to Lutyens** is 250 m at Janpath and at KG Marg.

### ITO and the riverfront

- **Junctions.** The crossing, the ITO flyover on the Ring Road, the IP flyover, the tunnel with its mouths, W-point, the Vikas Marg bridge approach: all baked at true scale, each with an inset.
- **Press row.** Bahadur Shah Zafar Marg, open in IT-02, with Khooni Darwaza in the median.
- **The ruins.** The Kotla lanes are open in IT-03. The stadium approach is opened as a forecourt road.
- **The nallah route.** A track on the bank of the ITO drain, 1.54 km, from the crossing under the Ring Road to the river.
- **The riverfront.** A foot track 2.3 km long, 20 m back from the bank, with three sets of ghat steps. It is a design line.
- **Raj Ghat** is on foot inside. Vehicles stop at its two gates. This is the one exception to "two ways in for a vehicle", and it is listed in `IT.json`.
- **Measured.** The tunnel is 1.18 km against 5.5 km round by the crossing. M53 1.95 km (design 2). M45 1.42 km (1.1).

### Kashmere Gate

- **Outside the pilot.** The bus terminal, the gate and *Purza Bazaar* lie north of the pilot outline. Their streets come from the frame map data at true scale: 33.4 km. They meet the baked graph at 20 nodes, the worst 15 m off.
- **The ISBT bridge deck is drawn and closed.** Two approach decks of 0.55 km and one river span of 0.69 km, to the map edge. Closed at its mouth on the flyover by repair works. It is in `main_network.json` (a closed corridor and a hand-drawn span).
- **The GT Road naka** (exit X4) is reached.
- **Old Delhi station.** Its forecourt road is open: 1.2 km. Two platform foot bridges.
- **The Red Line** crosses as skyline, 12 m up, no station.
- ***Kashti Ghat.*** A 4 m ghat road down to a stone platform with the boats.
- ***Purana Yard*** is a set. The yard lane is closed. The *Yard Phatak* is placed on it.
- **Measured.** M18 from the bus terminal to the ghat: 1.75 km (design 1.5).

### Zones

Block zones are no longer rectangles where a street runs along a side. Each side is moved, 25 m at a time, onto the nearest kept street within 125 m, if that street runs within 30 degrees of the side. A block's own spine (the street the design names for it) never bounds it. 58 of 152 sides now sit on a street line across the five districts. The others stay on the tile line, because no street runs along them.

### The edge stretches in these districts

| Stretch | Result | Backdrop |
|---|---|---|
| ISBT stack and the GT Road naka (works) | **Fits.** 3 m from the ramp nose at the naka | The highway running on north with moving lights; roofs and water tanks of Civil Lines; the river and the Metro depot sheds |
| Civil Lines walls and the rail cutting (wall) | **Does not fit, and was not forced.** The line is 350 to 1,100 m from the nearest track and cuts through house plots. The map data has no compound walls | Roofs, water tanks and trees over the walls; the ridge trees behind |
| The rail yards and Idgah hill (rail) | **Does not fit, and was not forced.** The line is 250 m to 1.7 km from any track. It is not beside the New Delhi yards: it runs 0.5 to 0.9 km west of the Station district, along the line of Rani Jhansi Road | Roofs, water tanks and masts over the wall; the Idgah on its hill |

The two that do not fit need the owner (section 6, decision 2).

## 5. Conflicts with the bake

Nothing in the bake was changed. Each district file lists its own. The ones that matter:

1. **Lane names.** The bake holds real lane names. Only the signed names may show.
2. **Add patches.** Station: 2 lanes with courts. Connaught Place: 8 foot subways, 3 stairs and a ramp for *Patal Bazaar*, 1 gantry. ITO: the nallah track, the riverbank track. Kashmere Gate: the ghat road, a crossing patch for the *Yard Phatak*. Purani Dilli: the U-turn gap and 2 arches (new), 3 lanes with courts (as before).
3. **The strip north of the pilot outline** (33.4 km of streets) is not in the bake.
4. **One name.** The road beside New Delhi station carries a modern politician's name in the map data. The game calls it Chelmsford Road.
5. **Routes that do not agree with the design.** M01's last stretch to the forecourt (1.08 km against 250 m). M07 and M51 by about 0.3 km. These are for step 3.
6. **The concourse foot bridge** is a net of 44 spans, not one bridge.

## 6. For the owner to decide

| # | Question | My recommendation |
|---|---|---|
| 1 | **The U-turn gap is 230 m up the road from the Sitara Bazaar stand**, not at it. The lane mouths are too close together nearer the stand | Keep it there. It keeps the rule (80 m from a junction). M01 by the main road is 3.72 km against 2.03 km by the gali |
| 2 | **Two edge stretches follow no real line**: Civil Lines, and "the rail yards and Idgah hill" | Fit both to real lines and accept that the edge moves. Civil Lines: the railway from Old Delhi station to Subzi Mandi (a real cutting, 400 to 900 m inside the present edge). The west stretch: Rani Jhansi Road and the Idgah wall, and rename it "Rani Jhansi Road and Idgah hill". It moves the edge of backdrop only. No block moves |
| 3 | **Udaan City does not turn with the Mehmaanpur piece** | Keep it. Turned, it stands on the airport wall |
| 4 | **Raj Ghat has no way in for a vehicle** | Keep it. It is a memorial |
| 5 | **The forecourt at Ajmeri Gate is reached by a 1.08 km one-way loop** | Add a right turn into the forecourt at the Ajmeri Gate junction. M01 ends there |
| 6 | **Gali Imli Wali ends on the station road**, and another lane runs on to the hotels | Accept it. No lane of the real city crosses DBG Road there |

## 7. Not done, and limits

- **Two man-made edge stretches are not fitted** (section 4).
- **Cross-district routes** (M17, M09, M12's long legs, the station loop of 3.5 km, the ITO figure of eight) are not measured. The tool sees one district at a time. Step 3.
- **Zone snapping is partial**: 58 of 152 sides.
- **The riverbank track** is a design line, faint on the sheet, and has no label there.
- **Widths outside the pilot** are class defaults.
- **Small flaws seen on the sheets.** The title of one inset is cut (Kashmere Gate, panel 1). The stepwell block's zone has an odd shape. The hotels and institutes zone uses the "hotel strip" colour. Blend belts are heavy on the Connaught Place sheet.
- **Not read at 1,600 px after the last run:** the inset sheets of Connaught Place and ITO, and the main overview and close-ups other than the airport. The five district sheets, the Station and Kashmere Gate insets and the airport close-up were read.
- **The twin pairing at the Mother Dairy junction** is at its 70 m limit (section 2).
- The Stage 1 to 4 sheets were not run again.
- `WARP_*` and `ROADS_*` variables in the tools are debug switches. Without them the tools build what is saved.

## 8. The brief for batch 2c: Raisina and Lutyens, the south spine, Jamna paar, the Ridge

**Read first.** `ROAD_RULES.md` (section 20). This file. `PD_NOTES.md` section 7. `STEP1_DONE.md` sections 6 and 7. `STAGE2_DISTRICTS.md` sections 5, 7, 8 and 12. `STAGE3_PLAY.md` sections 3, 5 and 6.

**Use the tool.** Add one table per district to `tools/roads_district_2b.mjs` (or a new `roads_district_2c.mjs` merged the same way). Do not copy the tool.

**What is new for 2c.** These districts are mostly outside the pilot, and much of their ground is squeezed.

- The frame source of the tool works for true-scale ground only (it was used for the Kashmere Gate strip). **Squeezed ground needs a third source**: only the streets a block or a named place needs, taken through the warp and re-drawn by section 7, or invented by section 11. Build that first.
- Blocks that are true-scale pieces (AIIMS and INA, Nalini Nagar, Laxmi Nagar, Nizamuddin, Sarai Kale Khan) take their streets from the frame data by class.

| District | Must do |
|---|---|
| Raisina and Lutyens | Inside the pilot. The hexagon and its six roads. Kartavya Path. The avenues and roundabouts. *Nawab Market*. The three sets. The 250 m belt from Connaught Place |
| South spine | Humayun's Tomb and its forecourt. The Nizamuddin station block. *Nalini Nagar Market* and its gate. *Fauji Market*, *Rajdhani Haat*. *Rangrez Gali* and *Chhota Phatak*. The South Extension junction with its two closed arms. The Bhogal road. The Nizamuddin interchange (the one I1 failure left) |
| Jamna paar | The Laxmi Nagar lanes. The Khadar tracks. *Bela basti*. Akshardham's access road from NH-9. The east loop's side streets and the Ghazipur naka plaza. The Loha Pul and its two decks |
| The Ridge | The forest road, the cross link, *Purani Rangshala*, Malcha Mahal and its track. Forest gates as closures |

**Edge stretches to fit in 2c:** Delhi Cantonment walls, South Extension walls, the Barapullah nallah and the ring railway, the NH-9 embankment, the rail embankment behind Laxmi Nagar, the east bund. Check each against the map data first, as section 4 does here: two of three did not sit on a real line.

**Ends with**, for each district: no place miss, no new interchange failure, 0 street ends in nothing, one network, two ways in for a vehicle and three on foot for every walkable block (or a listed exception), a sheet and insets read at 1,600 px, drafts to the dashboard and history, conflicts listed.

**Carry over.** Owner decisions 2 and 5 above. The Mother Dairy twin pairing.

## 9. Files of this run

All under `harness/design/map/`.

- Notes and rules: this file, `roads/ROAD_RULES.md`, `roads/districts/PD_NOTES.md` (a note at the top).
- Districts: `roads/districts/ST.json`, `CP.json`, `IT.json`, `KG.json`, `PD.json` (re-made). Sheets `districts/roads_ST.png`, `roads_CP.png`, `roads_IT.png`, `roads_KG.png`, `roads_PD.png`, and `roads_<ID>_insets.png` for each.
- Main network, re-made: `roads/warp.json`, `roads/main_network.json`, `roads/interchange_footprints.json`, `roads/interchange_check.json`, `roads/places_check.json`, `roads/edge.json`, `roads/edge_inventory.json`, `roads/metro.json`, `roads/frame_layers.json`, and every drawing in `roads/`.
- Tools: `tools/roads_district.mjs`, `tools/roads_district_2b.mjs` (new), `tools/roads_warp.mjs`, `tools/roads_main.mjs`, `tools/roads_edge_data.mjs` (the ISBT bridge arm is at its mouth), `tools/design_geo.mjs` (the airport road's start).
- Dashboard and history copies (1,600 px): `roads_ST_v1` to `v4`, `roads_CP_v1` to `v5`, `roads_IT_v1` to `v5`, `roads_KG_v1` to `v6`, `roads_PD_v5`, the `_insets` of each, `roads_main_overview_v17`, `roads_closeup_*_v17`, `roads_edge_*_v15`, `roads_metro_map_v11`, `roads_metro_map_centre_v11`, `roads_interchanges_after_v16`, `roads_warp_v8`.
