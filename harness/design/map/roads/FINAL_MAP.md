# Kalesh: the final road map

Task P2-186, step 3 (the stitch). Made 2026-11-16, draft 20. Design data and drawings only: no game code, no bake, no tile was changed. The pilot bake this was checked against: 05c52eb0ac566f (one ground model; its 2D graph is the base inside the pilot).

Rules: `ROAD_RULES.md` (section 21 is new). The runs before: `STEP1_DONE.md`, `districts/PD_NOTES.md`, `2B_NOTES.md`, `2C_NOTES.md`, `2D_NOTES.md`. The brief this run followed: `districts/2D_NOTES.md` section 8.

**Read this first.** The stitch did what no step before it did: it put the pilot, the main network and the twelve districts into ONE network and drove it with the one-way sense of the map data. That showed defects the earlier checks could not see. Most are mended here by rule (section 4). Some are not, and they are listed, not hidden (section 8): 35 main road ends that still touch nothing, 18.641 km of one-way road that cannot be reached or left, and 17 crossings at one level. Two of the three drive-time targets are missed by a little (section 6). The map is ready for the owner to read. It is not ready to build from until section 8 is closed.

## 1. What the map is

|  | Number |
| --- | --- |
| The edge | 52.6 km round, 108.6 km2, 18 stretches, each formed by something real. 4 exits, 11 closed arms, 7 turn-backs |
| Pieces of road | 14403 between 11047 junctions, 1015.385 km. Read from the twelve district builds: 14546 pieces, 1085.328 km; 959 copies of a piece held by two districts were dropped |
| By status | open in a walkable block 210.662 km, drive-through 351.155 km, backdrop lanes shut at their mouths 433.482 km, mission sets 16.65 km, closed decks 3.436 km |
| By source | baked pilot 464.159 km, main network 254.707 km, minor streets of the frame data 274.973 km, drawn by the district tables 19.634 km, added lanes 0.227 km, U-turn gaps and median crossings 1.686 km |
| A player can use, by speed kind | express 18.539 km, fast 93.443 km, avenue 12.079 km, city 186.521 km, street 92.808 km, lane 158.427 km |
| A player can use, by district | PD 56.494, ST 42.194, CP 42.135, IT 67.043, KG 37.025, RL 103.26, SS 67.243, JP 51.038, RG 25.732, HM 16.255, AR 28.502, GG 24.896 km |
| Levels | 49.596 km raised, 12.362 km below ground. One-way: 363.815 km of what a player can use |
| Networks | car 446.161 km, auto 495.119 km, two-wheeler 557.304 km, on foot 547.756 km |
| Metro | 7 lines, 31 stations of the design. Yellow Line 14.437 km underground and 5.251 km on its viaduct |
| Rail | 55.45 km outside the pilot |
| For the frame bake | 97 add patches (added lane and court 6, U-turn gap 2, gateway arch 2, foot layer 23, drawn street 59, drawn ramp 5), 2068 side closures at lane mouths, 95 gates, 40 foot layers, 2 level crossings, 10 listed exceptions to the ways-in rule |

The final map is these files together:

- `roads/final_network.json`: every piece of road with its line, class, level, status, access, speed kind and nodes; the exits, closed arms with their mouths, side closures, gates, U-turn gaps, level crossings, add patches, foot layers; the checks and the repairs.
- `roads/edge.json` (the edge, the airport, the backdrop ring), `roads/metro.json` (the Metro layer), `roads/main_network.json` (`rail`, `centreLines`), `roads/frame_layers.json` (water, green, closed land), `roads/warp.json` (where every real point lands), `block_sheet.json` (the blocks).
- `roads/districts/<ID>.json`: zones, belts, places, routes and conflicts of each district. For roads, `final_network.json` is the record.
- `roads/drive_times.json`: every leg and trip measured on the final map. `roads/drive_lines.json`: the line of each mission leg.

## 2. The check table

| Check | Asked | Result | Pass |
| --- | --- | --- | --- |
| Layout warp folds | 0 | 0 of 740 triangles. The warp was not run: no anchor moved (play anchors were added beside the warp anchors) | yes |
| The pilot joins | within 4 m | Frame road onto baked road: 66 joins, worst gap 4 m (as before). In one network a gap is a gap: 6 ends were moved onto their way on (worst gap closed 29 m) and 9 straight join pieces were added. Baked road onto frame road was never checked before: 21 baked or core ends at the pilot outline still have no road beyond (section 8, item 1) | no |
| Loose road ends, main network alone | 0 | 0 | yes |
| Loose road ends, the whole map | 0 | **35** main road, street or ramp ends that touch nothing. 27 more ends have a reason (a door or a gate 2, a side closure 4, an exit 16, a walkable block 2, a closed arm 3). Lanes: 307 end at a listed door, gate or closure, 12 end at a district line with no gate listed | no |
| Every edge end is an exit or a listed arm | 0 others | Main network: 0 of 28 unlisted. Whole map: 6 pieces pass the edge line: 3 are the ramps of exit X4 at the naka (13 to 31 m), 3 are two streets of the Kashmere Gate strip that run out through the Civil Lines wall (Gujrati Samaj Marg 60 m, Sham Nath Marg 21 m) | no |
| Same-level crossings with no junction | 0 | Main network 0. In each district 0. Whole map **17** (15 between pieces a player can use): section 8, item 4 | no |
| Interchange failures | 0, or recorded | 22 found, 22 pass, 0 fail. Nizamuddin passed after the test was corrected, not the road: section 5, C7 | yes |
| Folds | 0 | 0 | yes |
| Tight curves | 15 or fewer | 15. The single Upper Ridge Road added none (least radius 127 m) | yes |
| Every place reached | all | Landmarks 36 of 36, blocks 82 of 82, names 64 of 64, Metro gates 27 of 27, rail stations 3 of 3, level crossings 2 of 2, structures 11 of 11, exits 4 of 4, closed arms 11 of 11. District files: 432 places listed, 0 not reached | yes |
| One network for each vehicle | 1 part each | Car 1 part, auto 1, two-wheeler 1. On foot 10 parts: the airport road ground (17.323 km) is reached only by the expressway, the Metro or a vehicle, by design; the rest is 1407 m of galis and crossings | yes |
| One-way sense: every road can be reached and left (rule 20.31 on the whole map) | 0 km | Car **18.641 km in 36 places** open, 4.922 km by design (the carriageways that run to and from the four exits and the closed arms). Auto 19.835 km, two-wheeler 19.044 km. Before the repairs of section 4 it was 103 km | no |
| District lines: class, level, one-way | 0 mismatches | 271 junctions where two districts meet, 0 mismatches | yes |
| District lines: no double road | 0 | 5 overlaps, 285 m: MG Road at Mehrauli is held by two districts with different cuts (239 m), and three stubs of 14 to 19 m | no |
| District lines: no gap | 0 | 213 streets were marked "runs on into the next district". 56 find no other half (PD 3, ST 11, CP 3, IT 10, KG 13): they end at the pilot outline or at a district line where the next ground is squeezed and holds only corridors | no |
| Metro M1 to M5 | pass | Pass. The Rapid Metro is one chain (was three). Yellow Line portal at -2.935, -5.953 | yes |

Seven of sixteen rows do not pass. Each is in section 8 with its place, its reason and a fix.

## 3. The stitch at the district lines

- **One copy of each piece.** A piece near a district line is held by two districts, often cut at different junctions. Every piece was cut wherever any district cut it (156 cuts), then the copy of the district that owns the ground was kept.
- **Where the copies disagree, the copy that can be used wins.** A district sees only its own ground. A piece near its line that hangs on the next district's roads looks like an island to it, and it shuts the piece. 112 copies disagreed on status; for 35 pieces (2.93 km) the usable copy won. 212 pieces that the owning district had cut stay cut.
- **17 pieces (3.109 km) lie in one district's ground and are held only by its neighbour.** They are kept, marked `groundOf` in the data.
- **The Gurugram line moved 250 m north**, so the Border Naka tile lies in Gurugram (`tools/design_geo.mjs`).
- **Bake change seen.** The pilot graph of bake 05c52eb0ac566f holds a few pieces the batches did not see (Bhagwan Das Road, Ashoka Road in two halves). The Connaught Place, ITO and Raisina files were made again. Their check numbers are the same.

## 4. What the stitch mended, by rule

All of it is in `final_network.json` `repairs`, piece by piece. The rules are `ROAD_RULES.md` section 21.

| Repair | Count | Why |
| --- | --- | --- |
| Lanes made two-way | 807 pieces, 49.475 km | A lane, a gali, a forecourt or a car park lane is two-way at walking pace, whatever its tag says. The one-way sense is kept on streets, main roads, ramps and decks |
| Shut pieces opened | 93 pieces, 5.454 km | The slip beside a flyover, a tunnel mouth, a forecourt lane: a district shut them with every other service way outside its blocks, and they were the only way on for a one-way road. Largest: Sardar Patel Marg 0.854 km (RG), Ring Road 0.567 km (JP), (unnamed lane) 0.563 km (KG), (unnamed lane) 0.483 km (PD), Hospital Road 0.455 km (SS), (unnamed colony road) 0.41 km (SS) |
| Lanes a car may use | 9 pieces, 0.457 km | Lanes of 3 m and more that are the only way to a street cars use |
| Streets no car can reach | 10 pieces, 0.331 km | Small parts with no way in within 500 m of shut road: they stay for autos, two-wheelers and people |
| Lanes no auto, no two-wheeler can reach | 4.637 km, 0.313 km | Lanes of 3 m and more that only narrower galis reach: on foot |
| Median crossings made | 107, of them 59 at a junction that is there | The squeeze took cross streets away, and with them the way from one carriageway to the other. A crossing is made only where it mends a one-way trap (section 11 of the rules: a U-turn gap every 400 to 800 m and before every closure). Each is an add patch |
| Ends moved onto their way on, join pieces | 6 and 9 | Ansari Road 135 m, Bangla Sahib Road 116 m, Janpath Lane 80 m, Vikas Marg 197 m, SPM Marg 43 m, Ashoka Road 78 m, Ashoka Road 79 m, Ring Road 43 m, Vikas Marg 247 m. The eastbound carriageway of Vikas Marg was missing for 197 m between the pilot outline and the east landing of the bridge |
| Two-wheelers on the walking street |  | A two-wheeler may use Chandni Chowk at walking pace from one lane mouth to the next. Without it 3 km of galis north of the Chowk are cut off for the fixer's scooter |

## 5. The defaults applied, and what the batches left

### Parked owner defaults (decisions of 2026-11-16; the owner has not answered; each notice said the default applies at stitching)

| Default | Applied | What moved | How to reverse |
| --- | --- | --- | --- |
| 2b: Civil Lines stretch fitted to the railway toward Subzi Mandi | **In part** | The last two runs follow the north side of the rail cutting to the Rani Jhansi Road bridge. The first three runs stay: the railway 400 to 900 m inside the old line is the yard between Old Delhi station and Sadar Bazar, and drive-through streets run up to 600 m north of it (Nityanand Marg, Boulevard Road, GT Road). An edge on that railway would put them outside the map. Renamed "Civil Lines walls and the Subzi Mandi rail cutting" | `tools/roads_edge_data.mjs`: the old points are in the comment above the stretch |
| 2b: the west stretch fitted to Rani Jhansi Road and the Idgah wall, renamed | Yes | "Rani Jhansi Road and Idgah hill": the west side of Rani Jhansi Road to the Idgah Road junction, then Faiz Road below the hill, then 350 m beyond the statue junction. In by up to 200 m, out by up to 300 m at the rail bridge. Backdrop only | Same file, same way |
| 2c: the Khadar tracks block one tile east | Yes | JP-H2 is x 3.0 to 3.25 (tiles 12_-12 to 12_-14), on the east bank between the channel and the bund | `tools/design_play.mjs`, the line of JP-H2; then `make_stage3.mjs` for `block_sheet.json` |
| 2c: the Barapullah edge fitted to the ring railway west of Mathura Road | Yes | The stretch lies 15 m beyond the south side of the embankment from x 0.45 to 1.9, then meets Mathura Road at its closure. In by up to 413 m, out by up to 120 m. The ring railway is now drawn as far as Mathura Road (it was cut at x 1.42 by the old edge). The South Extension walls gained one run north to the embankment. Renamed "The ring railway embankment and the Barapullah nallah" | `tools/roads_edge_data.mjs` |
| 2c: the Laxmi Nagar stretch renamed | Yes | "Colony walls behind Mother Dairy Road". The line is the same | Same file |
| 2c: the east bund corner pulled in to 350 m | Yes | The green line of the Jamna paar sheet. In by up to 330 m | Same file |
| 2c: M43's last leg from Bhishma Pitamah Marg | Yes | The play anchor `jln` is on Bhishma Pitamah Marg under the deck. Leg 3 is 1.93 km, 4.0 min by auto. Leg 2 is 3.44 km, 5.5 min until the slip of section 6 is drawn | `tools/world.mjs` `PLAY.jln`; `tools/roads_step3.mjs` |
| 2d: the Yellow Line in its tunnel past Qutub | Yes | Portal 900 m west, at -2.935, -5.953. Qutub Minar is an underground gate. 0.96 km more tunnel | `tools/roads_metro.mjs` `PORTAL_X` (was -1.95) |
| 2d: the edge south of Hauz Khas pulled in to 350 m | Yes | The green line of the Hauz Khas sheet. In by up to 850 m. The Aravalli stretch ends at the new corner | `tools/roads_edge_data.mjs` |
| 2d: the three Gurugram legs retimed | Yes | M12 courier pursuit 1.25 km, 1.4 min (design 1.1, 0.9). M23 to the yard 2.48 km, 2.8 min (0.8, 0.6). M23 the chase 2.67 km, 2.6 min (1.2, 1.0). All under their limits. The places are kept | Nothing to reverse: the numbers are measured |
| 2c, taken: the Upper Ridge Road as one 7 m forest road | Yes | One road on the centre line: 9.645 km of carriageway became 4.841 km in 11 pieces with 12 junctions. Three crossover links went. It forks back into two carriageways 70 m before Sardar Patel Marg | `tools/roads_main.mjs`: empty `SINGLE` |

The edge after the defaults: 52.6 km round, 108.6 km2 (it was 52.2 km and 110.0 km2). Every block is inside it.

### What the batches left for step 3 (`2D_NOTES.md` section 8, C)

| # | Item | Done | Note |
| --- | --- | --- | --- |
| C1 | IFFCO Chowk: slips and signals, the U-turn line | Recorded | A flat signalled T junction. The U-turn line GG-U1 is in the data, 88 m before the booths. Slip lanes are a job of the lane model: nothing to draw at this scale |
| C2 | South Extension junction: two arm mouths | Yes | Every closed arm now has a mouth of 30 m in `closedArms` (junction, direction, where the closure stands) |
| C3 | Pushta Road onto the bund | Yes | The line is west of every Laxmi Nagar lane, up to 90 m west of the old one |
| C4 | The elevated road at ground level by Bhishma Pitamah Marg | Recorded: it stays | It is the real road: the Barapullah comes down to the ground for 580 m by the stadium and passes under the flyover of Bhishma Pitamah Marg. Its two touch-downs need ramps of 200 m each (10 m at 5%). The elevation solve sets them |
| C5 | The perimeter road at the airport gate | Listed | It crosses the Airport road at one level 80 m inside the gate (section 8, item 4). Two crash gates stand there |
| C6 | The Udaan City road, its last 136 m | Listed | Still loose (section 8, item 2) |
| C7 | The Nizamuddin interchange | Yes, by the test | The failure was two things, neither a squashed ramp. 0.46 km of the Barapullah deck runs through the interchange into squeezed ground: a corridor viaduct in its own right, now tested by the structure rule, not by I1. And 37 m of one ramp nose stand in ground at true scale (scale 1.00) that the tool counted by its label. The test now uses the rule's own words: ground within 3% of true scale. 22 of 22 pass |
| C8 | The Mother Dairy twin pairing | Recorded: it stays | The pairing held through every build of this run (same 23 centre lines). It is still at its 70 m limit |
| C9 | MG Road through Mehrauli | Open | The 239 m of double road is here (section 8, item 5) |
| C10 | Every stitch piece becomes a junction | Yes | (unnamed) 7 m. Panchkuian Road 26 m. (unnamed) 14 m. Udaan City road 20 m. Ring Road 5 m: an at-grade service road of 234 m beside Raj Nagar Flyover. Vikas Marg 22 m: nothing: it tied one carriageway onto the other. The end is joined to its way on by the stitch of step 3 |
| C11 | The Metro layer run again | Yes | The Rapid Metro is one chain. The Qutub change is in |
| C12 | The district line of Gurugram | Yes | 250 m north |
| C13 | The world anchors of the Gurugram places | Yes, as play anchors | `tools/world.mjs` `PLAY`: 20 places (border, tower9, hub, sector99, mallmile, t3, apron, MAH, WED, farmhouse, seva, hkv, home, market_w, bela, jln, gymkhana, bungalow, malcha, ridge_mid). The warp anchors are not moved |
| D5 | The east loop side closures | Not done | The east loop has no side streets in the data. Its closures come with its beats |

## 6. Drive times

Measured on `final_network.json` with the one-way sense, by `tools/roads_times.mjs`. Average speeds in traffic by road kind (`STAGE3_PLAY.md`). "Design" is the number of `STAGE3_PLAY.md`, which ignored one-way rules. Picture: `drive_times.png`.

| Target | Design | Final map | Met |
| --- | --- | --- | --- |
| End to end by car, 12 to 15 min | 14.6 min, 18.8 km | **15.9 min, 19.49 km** (Kashmere Gate to Cyber City). The way back 14.5 min. Laxmi Nagar to Cyber City 14.4 min | no, by 0.9 min one way |
| Every auto mission leg 5 min or less | longest 4.8 | 28 legs. Over: M01 leg 2 5.6 min; M26 leg 1 6 min; M34 leg 1 7.6 min; M43 leg 2 5.5 min; M44 leg 1 5.2 min | no: 5 of 28 |
| Bittu, home to the ITO stand by auto, under 5 min | 3.9 min | 4.9 min, 3.06 km. Back home 5.1 min | yes |

### The timed trips

| Trip | km | Car | Design car | Scooter | Auto | Design auto | If it misses, why and the fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| End to end: Kashmere Gate to Cyber City | 19.49 | 15.9 | 14.6 | 20.8 | 28.6 | 26.5 | Over by 0.9 min. 0.7 km longer than the design and slower: the design ran the Ring Road and NH-48 with no ramps. The way back is 14.5 min. The Ring Road route is broken south of Pragati Maidan (open item 1), so the car runs through the centre. Fix: open item 1. If the grey test still drives over 15 min, tighten the far factor from 0.35 toward 0.25 (STAGE4_GREY_TEST.md, decision points) |
| End to end: Laxmi Nagar to Cyber City | 17.75 | 14.4 | 13.1 | 19.8 | 26.5 | 22.8 |  |
| Bittu: home to the ITO stand | 2.28 | 1.7 | 2.6 | 3.6 | 4.9 | 3.9 |  |
| Bittu: home to the CP stand | 4.94 | 4 | 4.9 | 6.8 | 9.4 | 8.4 |  |
| CP to New Delhi station | 2.67 | 2.3 | 1.8 | 3.2 | 4.6 | 3.4 | The one-way loop of the station forecourt (see M01 leg 2) |
| CP to ITO | 2.87 | 2.5 | 2.3 | 3.4 | 4.9 | 4.6 |  |
| CP to India Gate | 2.93 | 2.7 | 2.1 | 4 | 5.2 | 4 | The end is 174 m from a road a car may use: the lawns. One-way avenues add 0.5 km |
| CP to the Red Fort | 5.32 | 4.3 | 4.2 | 5.9 | 8.3 | 8 |  |
| Red Fort to New Delhi station | 3.78 | 3.3 | 3.2 | 4.6 | 6.5 | 6.4 |  |
| Kashmere Gate to Nizamuddin by the Ring Road | 13.17 | 11.7 | 7.6 | 15.6 | 21.6 | 12.9 | The Ring Road southbound does not run through south of Pragati Maidan (open item 1). Fix: the tool job "pilot joins both ways" |
| CP to AIIMS | 6.1 | 5.1 | 5.4 | 7 | 9.9 | 10 |  |
| Khan Market to Hauz Khas | 4.27 | 4 | 4.5 | 9.1 | 12.4 | 8.7 |  |
| AIIMS to Dhaula Kuan | 5.12 | 4.8 | 3.1 | 5.3 | 7 | 4.8 | The start is 208 m from the Ring Road (the anchor is inside the hospital block), and the car leaves by the AIIMS loops. 0.7 km and 1.7 min over the design, which ran a straight line |
| Dhaula Kuan to T3 | 4.23 | 3.4 | 2.7 | 3.9 | 5.3 | 4.5 | The Airport road is a main road with a signal at the gate, not an expressway as the design timed it |
| T3 to Cyber City | 6.72 | 8.7 | 3.7 | 9 | 12.3 | 6.6 | There is no slip from the Airport road onto NH-48 southbound under the Mehmaanpur flyover: the car uses the service road to the Naka. Fix: one drawn slip of about 200 m at the Mehmaanpur junction (open item 2) |
| Qutub to Cyber City by MG Road | 4.82 | 4 | 4 | 4.8 | 6.2 | 8 |  |
| Hauz Khas to Qutub | 2.13 | 3.1 | 2.3 | 8.6 | 11.5 | 4.7 |  |
| CP to T3 | 10.4 | 8.3 | 8.1 | 10.5 | 14.3 | 14.2 |  |
| CP to Cyber City | 13 | 10.6 | 9.2 | 13.4 | 18.3 | 16.4 |  |
| Nizamuddin to INA by the Barapullah | 8.38 | 7.8 | 2.7 | 9.9 | 13.7 | 4.5 | The westbound deck of the elevated road cannot be reached from Sarai Kale Khan: its feeding ramp starts at a loose end (open items 1 and 2). Fix: join the ramp at Sarai Kale Khan |
| Dhaula Kuan to CP by the Ridge | 6.73 | 5.4 | 5.4 | 7.3 | 10 | 9.7 |  |
| Paharganj to Dhaula Kuan | 7.48 | 6.3 | 6 | 8.4 | 11.6 | 11 |  |
| The Upper Ridge Road, statue to Sardar Patel Marg | 5.18 | 3.9 | 4 | 5.2 | 7 | 7.1 |  |

### The loops

| Loop | By | km | min | Design | Note |
| --- | --- | --- | --- | --- | --- |
| CP Inner Circle, one lap | car | 0.72 | 0.9 | 0.8 km |  |
| CP Outer Circle, one lap | car | 1.85 | 1.6 | 2.0 km |  |
| India Gate hexagon, one lap | car | 2.42 | 2.1 | about 2.1 km |  |
| Station over and under | car | 5.06 | 4.2 | about 3.5 km | The one-way forecourt loop adds 1.5 km |
| ITO figure of eight | car | 7.72 | 6.1 | about 5 km | The bridge approach is one-way: 2.7 km longer |
| Old city wall | car | 11.24 | 11.4 | about 7.4 km | One-way pairs round the walled city: 3.8 km longer than drawn |
| River loop, north | car | not found | not found | about 10 km | One leg has no way by the one-way roads: section 8, item 1 |
| Airport loop | car | 23.16 | 20.5 | about 8 km | The dhaba and Terminal 3 lie on opposite sides of NH-48 and the slips at Mehmaanpur are missing (item 2) |
| The spine | car | 32.96 | 28.3 | about 23 km | The Ring Road and the Barapullah do not run through (item 1) |
| The far loop | car | 22.53 | 20 | 19 km |  |
| The far loop with the airport | car | 26.66 | 26.4 | 24 km |  |
| The Ridge run, one way | car | 5.18 | 3.9 | 5.4 km |  |
| The Ridge run as a loop | car | 12.07 | 10.1 | about 11 km |  |
| East loop L1 | car | not found | not found | 4 km of new road | One leg has no way by the one-way roads: section 8, item 1 |
| Bittu's day by auto: home, ITO, CP, the station, the Red Fort stand, India Gate, home | auto | 23.58 | 40.3 | about 20 km | The bridge approach is one-way: 2.7 km longer |

The M01 pair: by the gali 3.26 km, 5.6 min; held to the main roads 3.26 km, 5.6 min. Both run to the forecourt by the one-way loop. The district measure, hail to Ajmeri Gate, stands: 2.03 km by the gali against 3.72 km by the main road.

### Every mission leg

73 legs of the 67 missions (the other missions are on foot or inside a set). A mission may use its own set. 35 legs differ from the design length by more than a fifth: the design measured straight lines times a factor on the sketch, with no one-way rules. Over the limit (auto 5 min, others 6): 6. Not found: 0.

| Leg | By | What | Design km | Design min | km | min | Start and end off the road, m | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 leg 1 | auto | to the hail | 0.3 | 0.6 | 0.31 | 0.5 | 23 / 126 |  |
| **M01 leg 2** | auto | the family to the station by the gali | 2.3 | 4.8 | 3.26 | 5.6 | 125 / 24 | OVER. The leg ends at the station forecourt. The forecourt is reached by a one-way loop of 1.08 km (batch 2b). The right turn into the forecourt at the Ajmeri Gate junction, decided in batch 2b, is not in the data yet. Fix: Add the right turn (a median crossing at the Ajmeri Gate junction) to the Station table. The leg is then about 2.2 km and 4.6 min |
| M01 leg 3 | auto | the second passenger toward CP | 1.8 | 3.4 | 2.02 | 3.6 | 16 / 16 |  |
| M02 leg 1 | auto | laps of the circles | 0.5 | 0.9 | 0.56 | 1.1 | 119 / 35 |  |
| M02 leg 2 | auto | Barakhamba Road, then the Hailey lanes | 1 | 2.1 | 1.11 | 2.2 | 55 / 17 |  |
| M03 leg 1 | car | catch up | 1.2 | 1 | 1.22 | 1 | 125 / 45 |  |
| M03 leg 2 | car | pursuit over the flyovers | 1.6 | 1.4 | 1.64 | 1.4 | 44 / 1 |  |
| M03 leg 3 | car | barricade, then on foot into the ruins | 1.7 | 2.4 | 0.81 | 0.6 | 5 / 220 |  |
| M04 leg 1 | scooter | getaway through the lanes | 0.7 | 1.2 | 0.63 | 1.5 | 14 / 31 |  |
| M04 leg 2 | scooter | lose wanted 1 | 1 | 1.6 | 0.97 | 2.1 | 51 / 29 |  |
| M05 leg 1 | scooter | patrol bike to the bazaar edge | 2.8 | 3.4 | 3.64 | 4.3 | 48 / 103 |  |
| M07 leg 1 | scooter | slip away over the station flyover | 1.6 | 1.7 | 1.91 | 3 | 24 / 13 |  |
| M08 leg 1 | auto | the elder out through the galis | 1.2 | 2.4 | 1.83 | 4.4 | 16 / 61 |  |
| M08 leg 2 | auto | to the food lanes | 1.1 | 2.4 | 1.51 | 4.4 | 31 / 123 |  |
| M09 leg 1 | car | night tail, lights off | 2.6 | 3 | 2.29 | 2 | 12 / 176 |  |
| M10 leg 1 | auto | Bittu runs with the bag | 1.5 | 2.6 | 1.7 | 2.9 | 49 / 176 |  |
| M10 leg 2 | car | Meera closes the chase | 1.3 | 1.2 | 2.23 | 1.9 | 188 / 39 |  |
| M10 leg 3 | car | back to the fort | 0.8 | 0.8 | 0.81 | 0.7 | 47 / 35 |  |
| M11 leg 1 | scooter | lanes to Vikas Marg | 0.3 | 0.7 | 0.44 | 1.1 | 18 / 18 |  |
| M11 leg 2 | scooter | under the viaduct to the bridgehead | 0.4 | 0.3 | 0.66 | 0.6 | 0 / 85 |  |
| M12 leg 1 | car | to Patal Bazaar | 0.7 | 0.7 | 1 | 0.9 | 37 / 58 |  |
| M12 leg 2 | car | to Ira Bose | 3.1 | 2.7 | 3 | 2.9 | 58 / 32 |  |
| M12 leg 3 | car | the first night drive to Gurugram (Act 2 journey) | 8.9 | 5.9 | 12.52 | 9.3 | 148 / 11 | The act's one long journey (limit 10 min) |
| M12 leg 4 | car | the courier pursuit | 1.1 | 0.9 | 1.25 | 1.4 | 13 / 14 |  |
| M14 leg 1 | auto | chase round the book stalls | 0.2 | 0.4 | 0.16 | 0.3 | 49 / 27 |  |
| M15 leg 1 | car | to the raid | 3.8 | 3.6 | 3.82 | 3.4 | 125 / 33 |  |
| M17 leg 1 | auto | Rani to the bus terminal | 2.5 | 4.4 | 2.32 | 4 | 50 / 56 |  |
| M18 leg 1 | scooter | escape by the ghat road | 1.5 | 1.5 | 1.97 | 2.7 | 22 / 50 |  |
| M19 leg 1 | car | arrive as Kabir's guest | 2.7 | 2.1 | 3.03 | 3.2 | 27 / 1 |  |
| M20 leg 1 | car | chase the fake ambulance on the arc | 4.7 | 3.4 | 4.67 | 3.5 | 48 / 46 |  |
| M20 leg 2 | car | NH-48 to the Border Naka | 4.2 | 2.5 | 3.98 | 2.4 | 46 / 11 |  |
| M21 leg 1 | auto | Sonu's 2 am run from the Mehmaanpur dhaba | 3 | 3.8 | 3.28 | 4.9 | 3 / 14 |  |
| M23 leg 1 | car | steal the tanker | 0.8 | 0.6 | 2.48 | 2.8 | 21 / 16 |  |
| M23 leg 2 | car | chase through the unfinished sector | 1.2 | 1 | 2.67 | 2.6 | 16 / 9 |  |
| M24 leg 1 | car | Bittu drives the tanker in | 1.1 | 0.9 | 1.25 | 1.4 | 13 / 14 |  |
| M25 leg 1 | auto | Khanna in the back seat | 2.7 | 4.6 | 2.87 | 4.9 | 9 / 15 |  |
| **M26 leg 1** | auto | the tail, from the AIIMS flyover | 1.9 | 3.3 | 3.99 | 6 | 204 / 10 | OVER. The tail runs down Aurobindo Marg and turns into the Hauz Khas road. The two carriageways of Aurobindo Marg have no crossing at the Hauz Khas road, so the auto runs on to the next crossing and comes back. Fix: A median crossing at the Hauz Khas road junction (rule 21.4 did not make one: the trap is not a trap, only a detour). Or start the tail at the rail bridge north of INA |
| M27 leg 1 | scooter | in by the farmhouse lane | 1.3 | 1.6 | 1.58 | 2.3 | 4 / 22 |  |
| M28 leg 1 | auto | after the police van | 0.7 | 1.5 | 1.13 | 2.4 | 18 / 85 |  |
| M28 leg 2 | auto | on the bridge: he stops | 1.2 | 1.5 | 0.79 | 0.9 | 74 / 12 |  |
| M29 leg 1 | scooter | out by the newspaper lots and the Ring Road | 3.1 | 3.5 | 2.76 | 2.8 | 28 / 150 |  |
| **M29 leg 2** | scooter | over the Nizamuddin flyovers | 3.2 | 2.8 | 8.02 | 8.9 | 124 / 44 | OVER. The Ring Road southbound does not run through from Pragati Maidan to Sarai Kale Khan in the data: three baked ends of the Ring Road at the south-east pilot outline (2.05, 0.18) have no frame road that carries them on, and the Nizamuddin Road flyover ends loose at (2.623, -1.906). The scooter goes round by Mathura Road. Fix: The tool job "pilot joins both ways" (open item 1). With the Ring Road joined the leg is about 3.3 km and 2.9 min |
| M30 leg 1 | car | to the station | 1.9 | 1.6 | 1.87 | 2.7 | 25 / 28 |  |
| M31 leg 1 | car | alone, in fog | 1 | 1.7 | 2.36 | 3 | 50 / 0 |  |
| M32 leg 1 | car | in Rawat's convoy | 1.6 | 1.4 | 1.6 | 1.1 | 122 / 4 |  |
| M33 leg 1 | car | hunted through Mehrauli (refuse path) | 0.5 | 1.4 | 0.31 | 0.2 | 122 / 53 |  |
| **M34 leg 1** | auto | Amma and Rani out to the basti | 1.8 | 4 | 5.09 | 7.6 | 18 / 0 | OVER. Bittu lives south of Vikas Marg, the basti lies north of it on the river side of Pushta Road. Vikas Marg is divided and has no crossing between the lanes of Kiran Mohalla and the bridgehead. Fix: A way under the bridge approach at the Pushta crossing (the design says "under the viaduct to the bridgehead"): one drawn track of about 150 m. The leg is then about 2 km and 4.2 min |
| M35 leg 1 | car | Kabir in the back | 4 | 2.9 | 7.28 | 6 | 1 / 46 |  |
| M35 leg 2 | car | NH-48 with the crew behind (Act 3 journey) | 4.5 | 2.7 | 4.23 | 3.4 | 46 / 37 |  |
| M37 leg 1 | car | Ramphal drives, then the barricade | 1.5 | 1.1 | 2.07 | 1.9 | 161 / 46 |  |
| M38 leg 1 | car | tug and perimeter road | 0.9 | 0.8 | 1.33 | 4 | 25 / 35 |  |
| M39 leg 1 | auto | e-rickshaw run to the market | 1.5 | 3 | 1.9 | 3.1 | 0 / 0 |  |
| M40 leg 1 | car | into the back lanes | 0.4 | 1.3 | 0.47 | 0.7 | 4 / 27 | the car uses lanes of 3 m and more on this leg (a mission rule, not free roam) |
| M43 leg 1 | auto | over the AIIMS flyover | 1 | 1.8 | 0.9 | 1.4 | 48 / 25 |  |
| **M43 leg 2** | auto | Barapullah to the stadium ramp | 2.1 | 2.1 | 3.44 | 5.5 | 40 / 11 | OVER. The default lets the chase leave the elevated road at Bhishma Pitamah Marg. The elevated road passes under Bhishma Pitamah Marg at ground level and has no slip to it. So the auto leaves at the stadium ramp and comes back by the one-way roads. Fix: A slip of about 150 m from the elevated road to Bhishma Pitamah Marg where the two meet at ground level. The leg is then about 1.7 km and 2 min, and the three legs of M43 are 1.4, 2.0 and 4.0 min |
| M43 leg 3 | auto | lose them in Rangrez Gali | 1 | 1.7 | 1.93 | 4 | 0 / 15 |  |
| **M44 leg 1** | auto | the fare down the forest road | 3.6 | 4.6 | 2.64 | 5.2 | 11 / 161 | OVER. The leg is 1 km shorter than designed and still 0.2 min over: its last 500 m are the forest track to the Mahal, timed at lane speed (18 km/h). Fix: End leg 1 at the mouth of the track (2.1 km, 2.9 min). The track is leg 2, as the design has it |
| M44 leg 2 | auto | back to the Mahal | 0.4 | 1.5 | 0.35 | 1.2 | 161 / 0 |  |
| M45 leg 1 | car | home | 1.1 | 1.6 | 1.04 | 0.9 | 125 / 98 |  |
| M46 leg 1 | car | Danny races the stay order on a borrowed motorcycle | 5.6 | 5.4 | 5.39 | 4.4 | 65 / 67 |  |
| M47 leg 1 | car | to the shelter (shoot path) | 3.6 | 3.5 | 4.32 | 3.3 | 67 / 119 |  |
| M48 leg 1 | scooter | the subway and the market lanes | 1 | 1.2 | 0.9 | 1 | 48 / 25 |  |
| M50 leg 1 | auto | leg 1: after Danny, out of Paharganj | 1.8 | 3.1 | 2.37 | 4.6 | 23 / 29 |  |
| M50 leg 2 | auto | leg 2: up the Pushta to the old bridge | 1.9 | 3.3 | 1.85 | 3.2 | 15 / 77 |  |
| M51 leg 1 | auto | out by the station (if forgiven) | 1.4 | 2.3 | 2.13 | 3.5 | 10 / 24 |  |
| M53 leg 1 | auto | through the jam into the sealed core | 2 | 3 | 2.02 | 3 | 189 / 15 |  |
| M54 leg 1 | car | the jeep out through the gate | 0.7 | 0.7 | 0.89 | 0.8 | 37 / 4 |  |
| M55 leg 1 | scooter | to CP | 2.5 | 3.1 | 2.65 | 3.2 | 49 / 120 |  |
| M55 leg 2 | scooter | scooter chase through the circles | 0.5 | 0.6 | 0.56 | 0.7 | 119 / 35 |  |
| M57 leg 1 | auto | follow the signal up the main road | 1.9 | 3.2 | 1.87 | 3.2 | 29 / 56 |  |
| M60 leg 1 | auto | out under the tree lines | 2.5 | 3.8 | 1.58 | 2.7 | 15 / 174 |  |
| M61 leg 1 | car | down the axis | 1.8 | 1.4 | 1.73 | 1.5 | 13 / 175 |  |
| M62 leg 1 | car | the broadcast van to the roof | 0.5 | 0.4 | 1.5 | 1.3 | 25 / 35 |  |

## 7. Decisions taken in this run

On the owner's standing yes of 2026-11-16 for road choices. None changes the story, a mission, a signed place or a block.

| # | Decision | Why |
| --- | --- | --- |
| 1 | The Civil Lines default is applied in part (section 5) | Applied whole it puts 3.6 km of drive-through street outside the map. The notice promised "only backdrop moves" |
| 2 | The usable copy of a piece wins at a district line | A district cannot see that a piece near its line is joined in the next district |
| 3 | A lane is two-way at walking pace | Car park aisles and service lanes carry one-way tags that do not chain. Delhi lanes are two-way in fact |
| 4 | A shut slip or tunnel mouth that is the only way on for a one-way road is opened; a median crossing is made where that mends a trap | Rule 20.31, on the whole map. Nothing is opened that does not mend a trap |
| 5 | A two-wheeler may use the walking street between lane mouths | Else the galis north of Chandni Chowk are cut off for the scooter |
| 6 | A road with a loose end is not cut back by the stitch. It is listed | The first try cut 14 km, with the Vikas Marg bridge and Talkatora Road in it. A loose end here is a join that is missing, not a stub. So "0 loose ends" is not met, and the list is honest |
| 7 | The interchange test I1 uses the rule's own words, and leaves a through viaduct to the structure rule | Section 5, C7 |
| 8 | Play anchors beside the warp anchors | Moving a warp anchor moves every road of the south-west again |
| 9 | A stitch piece that tied one carriageway onto the other is not a junction (Vikas Marg east of the bridge) | It would turn traffic back onto the road it came on |

## 8. Still open

Nothing here was forced through. Each item has its places, its reason and a fix. Items 1 and 2 are one tool job on `tools/roads_main.mjs` and the district tables; they should be done before the grey test task 1.

**1. Main roads that end at the pilot outline or at a district line: 35 ends.** Step 1 checked that every frame road at the pilot outline has a baked road. Nobody checked the other way. The frame network cut some of its own pieces back as stubs, and the baked road they met was left standing.

| Where | Ends | Fix |
| --- | --- | --- |
| ITO and the riverfront: the Ring Road, Bhairon Marg and the tunnel mouths at the south-east pilot outline; the barrage road ("IP flyover") in mid-river | Bhairon Marg (1.904, -0.041); IP flyover (2.558, 2.423); Bhairon Marg (1.877, -0.081); (unnamed main road) (1.03, -0.467); (unnamed main road) (1.042, -0.464); (unnamed main road) (2.074, 0.212); Ring Road (2.058, 0.188); Ring Road (2.049, 0.176); Pragati Maidan tunnel (1.891, -0.06); (unnamed main road) (1.864, -0.101) | The tool job "pilot joins both ways": every baked main road at the outline gets its frame road, or is shut at its last junction. **The barrage road needs the owner** (section 9) |
| Station: streets that leave the pilot westward into squeezed ground | DBG Road (-2.077, 3.668); Qutab Road (-1.334, 4.967); Idgah Road (-1.421, 4.537); Ramakrishna Ashram Marg (-2.116, 2.928); Dayanand Anglo Vedic Aram Bagh Road (-2.093, 3.37) | DBG Road and Qutab Road end where Rani Jhansi Road would be. Shut each at its last junction with a side closure (rule 10), or keep Rani Jhansi Road as a corridor |
| Kashmere Gate: streets of the north strip | Nityanand Marg (-1.22, 5.975); (unnamed street) (-1.357, 5.687); GT Road (-1.291, 5.693); SPM Marg (-1.342, 5.522); Boulevard Road (-1.145, 6.134); (unnamed street) (-0.93, 6.3); Gujrati Samaj Marg (-0.488, 6.643); Nityanand Marg (-1.264, 5.977); SPM Marg (-1.342, 5.527); Sham Nath Marg (-0.364, 6.638); Sham Nath Marg (-0.351, 6.63) | They run on toward the Civil Lines wall. A side closure at the last junction of each. Gujrati Samaj Marg and Sham Nath Marg also pass the edge line |
| Purani Dilli, Raisina, the Ridge | Ring Road (1.684, 3.691); Dr Rajendra Prasad Road (-0.581, 0.398); Lala Lajpat Rai Path (1.099, -1.723); Lala Lajpat Rai Path (1.115, -1.755); Subramania Bharti Marg (0.974, -0.663); Sansad Marg (-1.593, 1.185) | Join pieces of 100 to 300 m, or a closure. Each is one carriageway of a pair whose other half runs on |
| South spine and Jamna paar: the Nizamuddin bridge head | Nizamuddin Road Flyover (2.623, -1.906); (unnamed ramp) (2.468, -1.259); Nizamuddin bridge (2.614, -1.819) | Three pieces of the bridge head start or end in the air beside their ramp. Join each to the ramp it runs beside |

**2. One-way roads that cannot be reached or cannot be left: 18.641 km in 36 places (car).** Most follow from item 1. The largest:

| km | District | What | It cannot | Near |
| --- | --- | --- | --- | --- |
| 7.384 | JP | NH-9, Nizamuddin bridge, colony road | be reached or left | 4.533, -0.241 |
| 1.592 | IT | IP flyover | be left | 1.864, 2.489 |
| 1.553 | SS | Barapullah elevated road, ramp, Lala Lajpat Rai Path | be reached or left | 0.759, -3.295 |
| 1.52 | SS | Barapullah elevated road, ramp | be left | 1.216, -2.957 |
| 0.86 | IT | IP flyover | be reached | 2.138, 2.473 |
| 0.832 | RG | Ring Road, ramp | be left | -4.437, -1.111 |
| 0.803 | RG | Ring Road, ramp | be reached | -4.429, -1.096 |
| 0.553 | JP | ramp | be reached or left | 4.882, -0.079 |
| 0.381 | SS | Nizamuddin Road Flyover | be left | 2.668, -2.047 |
| 0.366 | PD | Ring Road | be reached | 1.632, 3.867 |
| 0.359 | RL | Subramania Bharti Marg | be left | 0.821, -0.756 |
| 0.293 | SS | Brigadier Hoshiar Singh Marg | be reached | -2.749, -2.889 |
| 0.262 | AR | street | be left | -5.685, -3.418 |
| 0.209 | RL | Teen Murti Marg, Teen Murti Haifa Chowk | be left | -2.882, -0.981 |
| 0.168 | IT | Bhairon Marg, Pragati Maidan tunnel | be left | 1.861, -0.058 |
| 0.16 | SS | Lala Lajpat Rai Path, Shri Kuldeep Singh Gujral Marg | be reached | 1.075, -3.238 |

Fix: after item 1, run the stitch again. What is left gets a drawn slip at a junction that is there (rule 20.31), as batch 2d did at the Naka. Known: the slips between the Airport road and NH-48 at Mehmaanpur, the ramp onto the Barapullah at Sarai Kale Khan, the last 136 m of the Udaan City road.

**3. 12 lanes end at a district line with no gate listed**, and 56 streets marked "runs on" find no other half. A gate at each (rule 10). No route uses them.

**4. 17 crossings at one level with no junction.**

| Where | What crosses | Fix |
| --- | --- | --- |
| -1.316, 4.106 | Patri Wali Basti [open] and gali [open] | An added lane crosses the lane it should start on: move its first point onto the junction |
| -1.298, 3.695 | The fight yard [open] and Ram Nagar Street [open] | An added lane crosses the lane it should start on: move its first point onto the junction |
| 1.091, 5.538 | Kashti Ghat [open] and lane [open] | An added lane crosses the lane it should start on: move its first point onto the junction |
| -6.567, -6.739 | MG Road [drive] and Cyber City road [open] | A hand-drawn road crosses a road of the main network: make the crossing a junction (rule 20.19 says so for streets; it must hold for main roads too) |
| 1.29, 3.063 | Ansari Road [drive] and Ansari Road [drive] | Two pieces of the main network: the ramp joins 20 m from where it is drawn. Move the node |
| 1.286, 3.076 | street [drive] and Ansari Road [drive] | Two pieces of the main network: the ramp joins 20 m from where it is drawn. Move the node |
| 1.072, 0.726 | gali [backdrop] and Pragati Maidan tunnel [drive] | Baked pieces of the pilot: the bake holds their levels. The barrage road passes over the street |
| 2.246, 2.472 | IP flyover [drive] and street [drive] | Baked pieces of the pilot: the bake holds their levels. The barrage road passes over the street |
| 2.246, 2.488 | IP flyover [drive] and street [drive] | Baked pieces of the pilot: the bake holds their levels. The barrage road passes over the street |
| 2.244, 2.5 | IP flyover [drive] and street [drive] | Baked pieces of the pilot: the bake holds their levels. The barrage road passes over the street |
| 2.028, -3.195 | Mathura Road [drive] and Bhogal road [drive] | A hand-drawn road crosses a road of the main network: make the crossing a junction (rule 20.19 says so for streets; it must hold for main roads too) |
| 2.297, -3.318 | Bhogal road [drive] and Bhogal road [drive] | A hand-drawn road crosses a road of the main network: make the crossing a junction (rule 20.19 says so for streets; it must hold for main roads too) |
| 2.063, -3.225 | Mathura Road [drive] and Bhogal road [drive] | A hand-drawn road crosses a road of the main network: make the crossing a junction (rule 20.19 says so for streets; it must hold for main roads too) |
| 5.101, 0.617 | ramp [drive] and main road [drive] | Two pieces of the main network: the ramp joins 20 m from where it is drawn. Move the node |
| -5.509, -3.224 | Udaan City [open] and Udaan City road [open] | Two pieces of the main network: the ramp joins 20 m from where it is drawn. Move the node |
| -6.05, -3.579 | Airport road [drive] and Perimeter road [set] | A junction, shut on both arms by the crash gates (C5) |

**5. Double road, 285 m.** MG Road at Mehrauli is held by Hauz Khas and by Gurugram with different cuts (239 m). Fix: give the hand-drawn MG Road to one district.

**6. Tight curves: 15 pieces, as before.** None is a hairpin. They are fixed by hand when the lane model draws those roads.

**7. Not done in this run.** The east loop side closures. Widths outside the pilot are class defaults. The boat line of M52. Foot routes M30, M47, M48 are not timed (the foot network joins them; the roof route, the wall walk and the ruins run are foot layers with their lengths in the district files). The structure rule was not run piece by piece: the elevation solve does it with real heights. `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` are made again from the design files and still carry the design's leg times: where they differ from section 6, section 6 holds.

## 9. For the owner

| # | Question | My recommendation |
| --- | --- | --- |
| 1 | **The Civil Lines edge.** The default could be applied only in part (section 5). The other way to apply it whole is to shut Nityanand Marg, Boulevard Road and GT Road at Mori Gate and make everything west of it backdrop | Keep it as applied. Those streets are the west door of the bus terminal |
| 2 | **The barrage road** (the bridge 700 m north of the Vikas Marg bridge, called "IP flyover" on the ITO sheet). It is baked in the pilot and ends in mid-river at the pilot outline. The design has three open bridges and does not name this one | Shut it at its west mouth as a twelfth closed arm ("barrage road: gates closed, flood control"). The other way is to run it on 1 km to Pushta Road as a fourth open bridge: it would give the river loop a second way round |
| 3 | **End to end is 15.9 min one way, 14.5 the other** (target 12 to 15) | Do nothing yet. Mend item 1 of section 8, then drive it in the grey test. That test is what the target is for |
| 4 | **Five auto legs are over 5 min** (M01, M26, M34, M43, M44: 5.2 to 7.6 min). Each has a fix of one short piece of road (section 6) | Take the five fixes. None moves a place |
| 5 | **107 median crossings** were made by rule, where a carriageway had no way on. 59 are at junctions that are there | Accept the rule. The lane model sets each as a signal or a U-turn gap |

Carried over, still open: the hero strip at Dhaula Kuan is twice its first area (`STEP1_DONE.md`).

## 10. Files and how to make it all again

All under `harness/design/map/`.

- This file, `roads/GREY_TEST_BRIEF.md`, `roads/ROAD_RULES.md` (section 21).
- Data: `roads/final_network.json`, `roads/drive_times.json`, `roads/drive_lines.json` (the route of each mission leg, for the missions map), `roads/grey_fly_places.json`, `roads/main_network.json`, `roads/edge.json`, `roads/metro.json`, `roads/frame_layers.json`, `roads/interchange_check.json`, `roads/places_check.json`, `block_sheet.json`, the twelve `roads/districts/<ID>.json`.
- Drawings: `roads/roads_final_overview.png` and the four quarters `roads/roads_final_nw.png`, `_ne`, `_sw`, `_se`; `roads/drive_times.png`; the twelve district sheets and insets; `roads/roads_main_overview.png` and the close-ups; `roads/edge_plan.png`, `metro_map.png`, `interchanges_after.png`; the Stage 1 to 3 sheets (`map_overview*.png`, `layout_before_after.png`, `districts/district_*.png`, `missions_map*.png`), which now draw the final roads, edge, blocks and Metro.
- Tools, new: `tools/roads_stitch.mjs`, `tools/roads_times.mjs`, `tools/roads_final_draw.mjs`, `tools/roads_final_doc.mjs`, `tools/roads_step3.mjs`. Changed: `roads_main.mjs` (the single road, the stitch junctions), `roads_edge_data.mjs`, `roads_metro.mjs`, `roads_district.mjs` (a dump for the stitch), `roads_check_interchanges.mjs`, `design_geo.mjs`, `design_play.mjs`, `world.mjs`, `layers.mjs`, `make_stage1.mjs`.
- Dashboard and history copies (1,600 px), draft 20: `roads_final_overview_v20`, `roads_final_nw_v20` and the other quarters, `roads_drive_times_v20`, `roads_<ID>_v20` and `_insets` for the twelve districts, `roads_main_overview_v20`, `roads_closeup_*_v20`, `roads_edge_*_v20`, `roads_metro_map_v20`, `roads_interchanges_after_v20`, and the stage sheets as `_v11` (the two missions maps `_v12`: they draw each leg as it runs on the final roads).

In this order, from the repo root (`<n>` is the draft number):

```
node harness/design/map/tools/make_stage3.mjs v<n>          # block_sheet.json
node harness/design/map/tools/roads_main.mjs
node harness/design/map/tools/roads_edge.mjs <n>
node harness/design/map/tools/roads_metro.mjs <n>
node harness/design/map/tools/roads_stitch.mjs <n> --build   # the twelve districts, then the stitch
node harness/design/map/tools/roads_times.mjs <n>
node harness/design/map/tools/roads_check_places.mjs
node harness/design/map/tools/roads_check_interchanges.mjs <n> --after
node harness/design/map/tools/roads_draw.mjs <n>
node harness/design/map/tools/roads_final_draw.mjs <n>
node harness/design/map/tools/make_stage1.mjs v<n> ; make_stage1b.mjs v<n> ; make_stage2.mjs v<n> ; make_stage3.mjs v<n> ; build_docs.mjs
node harness/design/map/tools/roads_final_doc.mjs
```
