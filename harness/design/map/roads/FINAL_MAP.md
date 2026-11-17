# Kalesh: the final road map

Task P2-186, step 3 (the stitch), second pass. Made 2026-11-17, draft 24. Design data and drawings only: no game code, no bake, no tile was changed. The pilot bake this was checked against: 04c7b6d34127ff (one ground model; its 2D graph is the base inside the pilot).

**P2-205, the leftovers before the sign-off (drawings and times draft 24).** The twelve district sheets and their insets are drawn again from this map (section 8, item 7). The foot routes of M30, M47 and M48 and the boat line of M52 are timed (section 6). `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` carry the times of section 6. The side streets of the east loop are recorded (section 5, D5). No road, no edge stretch and no place changed: `final_network.json` is the same file.

**P2-215, open nature and roads across the south (draft 24).** The owner, 2026-11-16: everything inside the edge is reachable, on foot, by bike and by car off-road; no road ends without a visible reason; nothing inside the edge is skyline only. Five real roads are added (8.4 km): the Outer Ring Road and Nelson Mandela Marg from Aurobindo Marg to NH-48, Rao Tula Ram Marg from them up to the Ring Road at Moti Bagh, Shanti Path and Kemal Ataturk Marg from Moti Bagh to Safdarjung Road. The Southern Ridge, the Biodiversity Park, Rangpuri hill and its forest, the river land and the Ghazipur landfill are open ground with 7 tracks (9.9 km). Lok Kalyan Marg ends at its gate. Every row of the check table still passes, and three new rows pass: reach, road ends, skyline. All of it is in section 11.

Rules: `ROAD_RULES.md` (section 21; points 14 to 22 are new in this pass; section 22 is P2-215). The runs before: `STEP1_DONE.md`, `districts/PD_NOTES.md`, `2B_NOTES.md`, `2C_NOTES.md`, `2D_NOTES.md`. Draft 20 of this file (the first stitch pass) is in git history.

**Read this first.** The first stitch pass put the pilot, the main network and the twelve districts into one network and listed what was broken. This pass closed that list. Every row of the check table passes. The largest cause was one nobody had looked for: the district outlines do not tile the map, so 151 pieces of road (25.572 km) that lay between two outlines were in no district file at all, the Ring Road south of Pragati Maidan among them. They are back. 39 repairs were made by hand, each with its reason (section 4). Two drive-time targets are still missed by a little and are not road defects (section 6). Six things are for the owner to look at (section 9). The map is ready to build the grey drivable test from.

## 1. What the map is

|  | Number |
| --- | --- |
| The edge | 52.6 km round, 108.6 km2, 18 stretches, each formed by something real. 4 exits, 13 closed arms (11 of the edge plan, the barrage road, Sham Nath Marg at the Civil Lines wall), 7 turn-backs of the edge plan and one found by the stitch (Lala Lajpat Rai Path) |
| Pieces of road | 14541 between 11166 junctions, 1053.317 km. Read from the twelve district builds: 14700 pieces, 1114.265 km; 965 copies of a piece held by two districts were dropped |
| By status | open in a walkable block 221.354 km, drive-through 368.622 km, backdrop lanes shut at their mouths 439.656 km, mission sets 16.65 km, closed decks 7.035 km |
| By source | baked pilot 469.04 km, main network 274.441 km, minor streets of the frame data 274.266 km, drawn by the district tables 19.639 km, added lanes 0.182 km, U-turn gaps and median crossings 0.661 km, drawn by the stitch 4.54 km, join pieces 0.656 km |
| A player can use, by speed kind | express 18.54 km, fast 100.154 km, avenue 12.079 km, city 197.169 km, street 98.406 km, lane 163.627 km |
| A player can use, by district | PD 56.466, ST 41.498, CP 42.137, IT 71.489, KG 37.025, RL 107.684, SS 72.051, JP 56.695, RG 24.157, HM 25.076, AR 28.97, GG 26.726 km |
| Open ground and tracks (P2-215) | 10 named pieces of open ground, 20.7 km2 as drawn; 7 walled, 8 of backdrop city between the districts. 7 tracks and lanes of the ground table, 9.891 km. 18 places. A player reaches 40.401 km2 on foot (it was 20.483), 36.984 by two-wheeler, 33.993 by off-road car |
| Levels | 53.329 km raised, 14.082 km below ground. One-way: 374.028 km of what a player can use |
| Networks | car 472.104 km, auto 523.513 km, two-wheeler 585.463 km, on foot 575.913 km |
| Metro | 7 lines, 31 stations of the design. Yellow Line 14.437 km underground and 5.251 km on its viaduct |
| Rail | 55.45 km outside the pilot |
| For the frame bake | 161 add patches (added lane and court 6, U-turn gap 2, gateway arch 2, foot layer 23, drawn street 59, drawn ramp 9, drawn carriageway 1, drawn deck 2, drawn slip 7, drawn arc of a roundabout 1, drawn join 1, median crossing at a junction 24, carriageway of the map data put back 1, ground track 7, U-turn gap (median crossing) 16), 2199 side closures at lane mouths, 96 gates, 40 foot layers, 2 level crossings, 10 listed exceptions to the ways-in rule |

The final map is these files together:

- `roads/final_network.json`: every piece of road with its line, class, level, status, access, speed kind and nodes; the exits, closed arms with their mouths, side closures, gates, U-turn gaps, level crossings, add patches, foot layers; the checks and the repairs.
- `roads/edge.json` (the edge, the airport, the backdrop ring), `roads/metro.json` (the Metro layer), `roads/main_network.json` (`rail`, `centreLines`), `roads/frame_layers.json` (water, green, closed land), `roads/warp.json` (where every real point lands), `block_sheet.json` (the blocks).
- `roads/districts/<ID>.json`: zones, belts, places, routes and conflicts of each district. For roads, `final_network.json` is the record.
- `roads/drive_times.json`: every leg and trip measured on the final map. `roads/drive_lines.json`: the line of each mission leg.

## 2. The check table, before and after

"Before" is the first stitch pass (draft 20). "Now" is this pass, read from `final_network.json`.

| Check | Asked | Before | Now | Pass |
| --- | --- | --- | --- | --- |
| Layout warp folds | 0 | 0 | 0 of 740 triangles. The warp was not run: no warp anchor moved | yes |
| The pilot joins, both ways | within 4 m, and no baked end without its road | 66 joins within 4 m. 21 baked or core ends at the pilot outline had no road beyond | 66 joins, worst gap 4 m. Baked ends with no road beyond: **0**. 151 pieces no district held were put back, 2 ends moved onto their way on (worst 29 m), 7 join pieces, 18 stub pieces cut back to a junction with a closure | yes |
| Loose road ends, main network alone | 0 | 0 | 0 | yes |
| Loose road ends, the whole map | 0 | 35 | **0**. 24 main road or street ends have a reason (a door or a gate 2, an exit 16, a walkable block 2, a closed arm 3, a side closure 1). Lanes: 318 end at a listed door, gate or closure, 0 in nothing | yes |
| Every edge end is an exit or a listed arm | 0 others | 6 pieces passed the edge line: 3 ramps of exit X4, 3 pieces of two streets at Civil Lines | 3 pieces pass the line, all 3 the ramps of exit X4 at the naka (13 to 31 m: the booths stand on the line). Others: **0**. Sham Nath Marg and Gujrati Samaj Marg end at junctions inside | yes |
| Same-level crossings with no junction | 0 | 17 (15 between pieces a player can use) | **0** | yes |
| Junctions where a piece of another level starts or ends (rule 21.23) | 0 new | not counted (30 on draft 23) | **0 new**. 19 known and still to mend: a slip, a median crossing or a street at the foot of a flyover or at the mouth of an underpass. None builds a stacked surface in the frame bake (`tools/roads_stitch_fixes.mjs` `LEVEL_JUNCTIONS_KNOWN`; the list may only shrink) | yes |
| Interchange failures | 0, or recorded | 22 found, 22 pass | 22 found, 22 pass, 0 fail (the check reads the main network; it ran again with the five roads of P2-215, which join at junctions that were there: Moti Bagh, Mehmaanpur, the IIT crossing) | yes |
| Folds | 0 | 0 | 0 | yes |
| Tight curves | 15 or fewer | 15 | 15 in the main network, as before. The pieces drawn in this pass add none: least radius 63 m (the arc of the Teen Murti roundabout is 43 m, on the circle of the roundabout) | yes |
| Every place reached | all | all | Landmarks 38 of 38, blocks 82 of 82, names 64 of 64, Metro gates 27 of 27, rail stations 3 of 3, level crossings 2 of 2, structures 11 of 11, exits 4 of 4, closed arms 11 of 11. District files: 433 places listed, 0 not reached | yes |
| One network for each vehicle | 1 part each | car 1, auto 1, two-wheeler 1 | Car 1 part, auto 1, two-wheeler 1. On foot 8 parts (it was 9): since P2-215 the airport road ground is joined to the rest by Nelson Mandela Marg (it was an island of 17.7 km, reached only by the expressway, the Metro or a vehicle). What is left is 1394 m of galis and of median gaps on roads nobody walks | yes |
| One-way sense: every road can be reached and left | 0 km, but the designed exits and closed arms | 18.641 km in 36 places open (car) | Car **0 km in 0 places** open. Auto 0 km, two-wheeler 0 km. By design 6.071 km in 18 places: the carriageways that run to and from the four exits and the closed arms (section 8, item 1). The river loop north and the east loop both have a way round | yes |
| District lines: class, level, one-way | 0 mismatches | 0 | 309 junctions where two districts meet, 0 mismatches | yes |
| District lines: no double road | 0 | 5 overlaps, 285 m (MG Road at Mehrauli 239 m) | **0** | yes |
| District lines: no gap | 0 | 56 of 213 streets marked "runs on" found no other half | **0**. Of the 214 marked: 102 meet their other half, 112 end at an exit, an arm, a closure or a gate, or were joined, cut back or shut (each in `repairs`) | yes |
| Reach, on foot (P2-215) | every cell of 25 m reached, or behind a named wall, fence, building or water | reached 32772 cells (18.9%); open ground nobody could enter 31150 cells (19.5 km2) | reached 64641 cells (37.2%, 40.401 km2). Not reached with no barrier: **0**. Behind buildings 39.9%, a wall or fence 20.0%, water 3.0% | yes |
| Reach, by two-wheeler (P2-215) | every cell of 25 m reached, or behind a named wall, fence, building or water | reached 25021 cells (14.4%); open ground nobody could enter 33417 cells (20.9 km2) | reached 59174 cells (34.0%, 36.984 km2). Not reached with no barrier: **0**. Behind buildings 40.0%, a wall or fence 20.0%, water 3.0%, open ground shut to it by a railing or a ticket gate 3.0% | yes |
| Reach, by off-road car (P2-215) | every cell of 25 m reached, or behind a named wall, fence, building or water | reached 20006 cells (11.5%); open ground nobody could enter 33755 cells (21.1 km2) | reached 54388 cells (31.3%, 33.993 km2). Not reached with no barrier: **0**. Behind buildings 42.6%, a wall or fence 20.1%, water 3.0%, open ground shut to it by a railing or a ticket gate 3.1% | yes |
| Road ends: each has a visible reason (P2-215) | 0 with none | 2338 ends; 96 with nothing standing at them, Lok Kalyan Marg among them | 2341 ends, **0** with none. dead end: door, court or forecourt 295; a shut piece at a junction: gate 4; a shut piece at a junction: closure 2000; dead end: gate 7; dead end: forecourt and works wall 1; dead end: closure 20; a shut piece at a junction: closed arm 4; dead end: exit 6; dead end: closed arm 2; a turn-back: the two carriageways meet and the road stops: security gate 1; a turn-back: the two carriageways meet and the road stops: forecourt 1. 101 lane mouths that had no closure got one (rule 22.6). Every closure spans its mouth and stops a walker (rule 22.5): 0 do not | yes |
| Nothing inside the edge is skyline only (P2-215) | 0 | 2: Vasant Kunj mall lights, Ghazipur landfill | **0**. Vasant Kunj malls and Ghazipur landfill, the top are places. The skyline items left stand beyond the edge: Lotus Temple, Chhatarpur temple spires, Signature Bridge | yes |
| Metro M1 to M5 | pass | pass | Pass. `metro.json` was not changed. Yellow Line portal at -2.935, -5.953 | yes |

Every row passes. What is by design or an exception with its reason is in section 8. For the rows of P2-215, "before" is the map of drafts 21 and 22; their detail is in section 11.

## 3. The stitch at the district lines

- **One copy of each piece.** A piece near a district line is held by two districts, often cut at different junctions. Every piece was cut wherever any district cut it (164 cuts), then the copy of the district that owns the ground was kept.
- **Where the copies disagree, the copy that can be used wins.** A district sees only its own ground. A piece near its line that hangs on the next district's roads looks like an island to it, and it shuts the piece. 112 copies disagreed on status; for 35 pieces (2.93 km) the usable copy won. 212 pieces that the owning district had cut stay cut.
- **17 pieces (3.109 km) lie in one district's ground and are held only by its neighbour.** They are kept, marked `groundOf` in the data.
- **The Gurugram line moved 250 m north**, so the Border Naka tile lies in Gurugram (`tools/design_geo.mjs`).
- **Bake change seen.** The pilot graph of bake 04c7b6d34127ff holds a few pieces the batches did not see (Bhagwan Das Road, Ashoka Road in two halves). The Connaught Place, ITO and Raisina files were made again. Their check numbers are the same.

## 4. What the stitch mended

All of it is in `final_network.json` `repairs`, piece by piece. The rules are `ROAD_RULES.md` section 21. Rules first, then the table of hand repairs.

### By rule, in this pass

| Rule | Count | What it does |
| --- | --- | --- |
| 21.14 The main network and the baked graph are whole | 151 pieces, 25.572 km | A district takes the roads of its own outline, and the outlines leave gaps: between the pilot and the Nizamuddin bridge, at Patel Chowk, north of Lala Lajpat Rai Path, along the Ring Road at Raj Ghat. A pilot district without the third source took no main road outside the pilot at all. Every road of `main_network.json` and every baked piece that no district held is put back as it is, unless a kept piece already lies on it. By district: IT 8.03 km, RL 3.71 km, CP 0.68 km, JP 3.54 km, KG 1.98 km, SS 2.73 km, RG 0.85 km, HM 2.50 km, ST 0.75 km, PD 0.80 km. The Ring Road from Pragati Maidan to the Nizamuddin bridge (2.6 km each way) and the Bhairon Marg junction were the largest |
| 21.19 The shut middle of a street is opened | 27 pieces, 1.566 km | A street whose two ends are open and whose middle a district had shut as an island: IT: Ansari Road; KG: Qutab Road; RG: Sardar Patel Marg; KG: Bahadurgarh Road |
| 21.16 No crossing at one level | 13 | Where a line of the design crosses another piece at ground level the two meet at a junction. Where the crossing is within 25 m of the loose end of the line, the mouth moves onto the junction. Patri Wali Basti and gali (-1.316, 4.106); The fight yard and Ram Nagar Street (-1.298, 3.695); Kashti Ghat and lane (1.091, 5.538); ramp and service lane (-6.183, -5.278); MG Road and Cyber City road (-6.567, -6.739); Mathura Road and Bhogal road (2.028, -3.195); service lane and ramp (2.804, -2.668); service lane and ramp (2.807, -2.677); Bhogal road and Bhogal road (2.297, -3.319); Mathura Road and Bhogal road (2.063, -3.225); Airport road and Perimeter road (-6.05, -3.579); Patri Wali Basti and w38235475.1 (-1.327, 4.106); Kashti Ghat and w77617167.0 (1.092, 5.537) |
| 21.7 Two nodes a few metres apart are one junction | 1 | Aurobindo Marg at -2.202, -6.091: 5 m |
| 21.20 A stub is cut back to its last junction | 18 pieces, 1.039 km | A street end that touches nothing, 150 m or less from its last junction: a baked piece is shut at its mouth (backdrop), a frame piece is removed, and a side closure stands at the junction. ST DBG Road; ST Idgah Road; ST Ramakrishna Ashram Marg; ST Dayanand Anglo Vedic Aram Bagh Road; KG Nityanand Marg; KG Boulevard Road; KG (unnamed street); RL Sansad Marg; ST Maharaj Agarsen Road; KG Bahadurgarh Road |
| 21.4 Median crossings (the rule of the first pass) | 34, of them 18 at a junction that is there. It was 107 | Fewer are needed now that the roads run through. None is made at the booths of an exit. Where a crossover piece is already there it is made two-way and no second piece is laid on it (2) |
| 21.17 A short dead end is two-way | 6 pieces, 0.656 km | A one-way road that ends at a door, a closure or a block, 300 m or less from its last junction: Brigadier Hoshiar Singh Marg; (unnamed street); Udaan City road |
| 21.18 What still cannot be reached or left is not a road | 16 pieces, 2.353 km | The stubs of roads the map does not have. RG Ring Road 925 m; RG (unnamed ramp) 710 m; PD Ring Road 373 m; SS (unnamed street) 85 m; JP (unnamed ramp) 56 m; KG Nityanand Marg 54 m; ST (unnamed main road) 45 m; JP (unnamed main road) 41 m; KG (unnamed street) 35 m; ST DBG Road 29 m. The largest is the Ring Road arm north-west of Dhaula Kuan with its ramps, which step 1 had decided to remove. The baked ones stay as backdrop |
| 21.21 A lane that ends at a district line ends at a gate | 12 | The 12 lanes of the first pass that ended in nothing |
| 21.5 Two-way at walking pace | 808 lanes, 48.756 km; 32 pieces no car may use | As in the first pass. New: a street that no car may use is two-way for the vehicles that may |
| Opened and closed for a vehicle (first pass) | opened 38 pieces, 2.181 km; lanes a car may use 8; streets no car can reach 10 | Unchanged rules. What a car may use, an auto and a two-wheeler may use too (it mended two traps of the auto network) |

### By hand: the repair table (`tools/roads_stitch_fixes.mjs`)

| # | Repair | What was done | Why |
| --- | --- | --- | --- |
| T01 | Ring Road southbound, the bridge head to Sarai Kale Khan (2.71, -2.11) | drawn: SX01 283 m. changed: R0721 (status). junctions: 1 | Step 1 had no southbound carriageway for 290 m between the foot of the bridge head (2.670, -1.974) and Sarai Kale Khan (2.750, -2.245): the Ring Road did not run through. The northbound side is the Nizamuddin Road flyover above it. The piece is drawn at ground level under the east edge of that flyover. R0721, the foot of the southbound flyover, was shut by the district as a stub: it is the way on, and it is opened |
| T02 | The Barapullah elevated road, its east end to Sarai Kale Khan (2.2, -2.82) | drawn: SX02 1135 m, SX03 152 m, SX04 84 m, SX05 85 m, SX06 151 m, SX07 1256 m | The signed sketch runs the Barapullah from Sarai Kale Khan to INA. Step 1 cut it back to its last junction at Nizamuddin (1.517, -2.871): both decks ended in the air and the westbound deck had no way in. The real viaduct runs on along the nallah and lands on the Ring Road 400 m beyond the map edge. So the decks follow the real line as far as x 1.97, then leave it and cross the Nizamuddin yard to land at the Sarai Kale Khan junction (2.845, -2.655), where the Bhogal road and the Ring Road meet. 1.14 km of deck eastbound and 1.26 km westbound, 10 m up, and a ramp of 235 m down to the junction on each. The first 450 m follow the real viaduct. East of x 1.97 the line is invented |
| T03 | Nizamuddin bridge head: the turn from the bridge onto the Ring Road north (2.56, -1.61) | drawn: SX08 30 m | The northbound ground carriageway (R0786) started at a node nothing reached. Traffic that comes off the bridge westbound arrives 30 m east of it and could only turn south |
| T04 | Teen Murti roundabout: its missing arc (-3.01, -0.93) | drawn: SX09 123 m | The roundabout was three quarters of a circle: the arc from Teen Murti Marg round to Mother Teresa Crescent was cut in step 1 with the arms that hung on it. Teen Murti Marg ran into the circle and could not leave it. The arc is drawn on the circle of the other three quarters (radius 43 m) |
| T05 | Mehmaanpur: the flyover lifted off the junction, and its four slips (-5.43, -3.62) | drawn: SX10 154 m, SX11 138 m, SX12 187 m, SX13 163 m. ends moved: R0608b by 6 m, R2076 by 6 m | Step 2a decided a plain flyover over the Airport road junction with its slips. The southbound deck was tied to the ground junction at one node (a stitch piece of step 1 made a junction), and no slip was drawn: a car on the Airport road could reach NH-48 only through the deck. The deck now runs straight over the junction, 6 m west of the node. Four slips at the nodes where the deck begins and ends: off and on for each direction |
| T06 | The barrage road (IP flyover): the twelfth closed arm (1.8, 2.435) | changed: w125736541.0, w125736543.0, w125736545.0, w614071994.0 (status, pattern, lvl, name). closures: 2. closed arm: Barrage road at the IP flyover | Decision of 2026-11-16: the barrage road is shut at its west mouth, gates closed for flood control. Its three decks and the piece beyond stay in the map as closed decks, seen and never driven. They pass over the Velodrome Road bridge, so they stand one level above it |
| T07 | Lala Lajpat Rai Path south of the Barapullah ramp: one road down to its turning loop (1.09, -3.21) | drawn: SX14 73 m. changed: R1798, R1799 (oneway) | The southbound flyover came down at (1.126, -3.144) and ended there, with the off-ramp of the Barapullah beside it. The road south of it is one carriageway in the map data, tagged one-way north. It is two-way now, the southbound foot joins it, and it ends 80 m on at the Gujral Marg loop, where traffic turns back: a turn-back before the edge (section 17, point 6) |
| T08 | MG Road at Mehrauli: one copy (-3.19, -6.11) | removed: H003 238 m | The hand-drawn MG Road was held by Hauz Khas and by Gurugram with different cuts: 239 m of double road. The Hauz Khas copy holds the lane junction of the village. The Gurugram copy goes |
| T09 | Panchkuian Road at the pilot outline: a 1 m stub of the bake (-2.1145, 2.957) | shut: w125453679.3 1 m | The baked road ends in a stub of 1 m at the pilot outline, beside the junction where the frame road takes over. The first stitch pass moved that stub end 18 m onto the next junction, which laid it on the frame road: 19 m of double road. The stub is shut, the frame road is the road |
| T10 | M01: the right turn into the Ajmeri Gate station forecourt (-0.497, 3.445) | drawn: SX15 11 m | Decided in batch 2b, never drawn. A car that comes down from the Ajmeri Gate junction could enter the forecourt only by a loop of 1.08 km. A signalled gap in the median opposite the forecourt mouth |
| T11 | M26: a median crossing on Aurobindo Marg at the Hauz Khas road (-1.663, -4.785) | drawn: SX16 14 m | The Hauz Khas road leaves the northbound carriageway. A car from AIIMS is on the southbound one and had to run on 70 m, cross and come back. A signalled gap at the junction |
| T12 | M34: the Pushta Road junction on Vikas Marg (3.143, 1.612) | drawn: SX17 18 m | Pushta Road met only the eastbound carriageway. Bittu lives south of Vikas Marg and the basti lies north of it, so the auto went round by the bridge. The junction box now crosses the median: a signalled T junction with a right turn |
| T13 | M43: the slip from the Barapullah to Bhishma Pitamah Marg (0.03, -3.288) | drawn: SX18 66 m | The elevated road is at ground level where it passes under the flyover of Bhishma Pitamah Marg, and had no way to it. A slip of 65 m from the eastbound carriageway to the north foot of the flyover, where the road to Lodhi Road begins |
| T14 | Kashmere Gate: Sham Nath Marg closed at the Yamuna Marg junction (-0.322, 6.5) | removed: f1413413918.5 144 m, f1495181984.0 56 m, f1495181985.0 77 m. closed arm: Sham Nath Marg at the Civil Lines wall | Both carriageways ran on north through the Civil Lines wall and 21 m past the edge line. They end at the last junction inside, with the closed arm there: a main road may end only at an exit or a listed arm |
| T15 | Kashmere Gate: Gujrati Samaj Marg shut at its mouth on Nityanand Marg (-0.545, 6.136) | shut: f243378281.0 336 m, f243378281.1 183 m. closures: 1 | The street ran 519 m north from Nityanand Marg, met nothing, and passed the edge line by 60 m. No route uses it. It stays as a backdrop street behind a gate at its mouth |
| T16 | Geeta Colony bridge: the closed arm starts at the foot of its ramp (1.823, 4.245) | changed: w175769954.0, w704400276.0 (status, pattern). junctions: 1 | The bridge is a closed arm (decision 7 of step 1). Its ramp ran on 175 m as a one-way road to the closure, and the carriageway that came off the bridge started in the air 40 m from the junction. Both are part of the closed arm now: the barricade stands at the foot of the ramp |
| T17 | North Avenue ends at the gate of the President's Estate (-2.905, 0.599) | closures: 1 | North Avenue is a real avenue that ends at the estate gate. It is a destination, like a forecourt: a gate with sentries stands on its end |
| T18 | The river street below the old bridge, shut at its mouth (1.519, 5.343) | shut: w175800271.0 396 m. closures: 1 | A baked street of 396 m that runs from the old bridge road along the river and ends at the pilot outline, 60 m short of the foot of the Ring Road flyover. A street may not join the node where a flyover begins, and no route uses it. It stays as a backdrop street behind a barricade |
| T19 | Dr Rajendra Prasad Road: its eastbound carriageway outside the pilot (-0.81, 0.41) | drawn: SX19 461 m. junctions: 1 | Step 1 cut the eastbound carriageway (461 m, map data ways 712992074, 1553810512 and the first 73 m of 1553810511) because its end did not meet the baked road. The baked eastbound piece then started in the air at the pilot outline. The real line is put back |
| T20 | Mother Dairy Road junction: the way onto NH-9 westbound, and the stubs of the roads that left the map there (5.2, 0.45) | drawn: SX21 12 m, SX20 14 m. removed: R0342 54 m, R0709 47 m, R0326 87 m, R0605 97 m, R0620 52 m, R0621 84 m, R1267 61 m, R1372 49 m, R1532 123 m | The westbound highway carriageway (3.4 km to the Nizamuddin bridge) was fed only from the border: a player could never get onto it, and the east loop had no way round. A slip of 14 m joins the junction to the node where its flyover lands. Two short pieces at the north corner of the junction came from a road that left the map eastward: they started in the air and crossed each other. They go. So do the seven ramps of the Noida link at (4.86, -0.03): that road is not in the map, and they led nowhere |
| T21 | Udaan City: a knot at the mouth of the hotel street (-5.511, -3.223) | removed: f313541235.0 8 m. ends moved: f313541235.1 by 4 m | The first 17 m of the street looped across the Udaan City road and back, and crossed it twice at one level. The knot goes and the street starts at the junction |
| T22 | Pragati Maidan tunnel: the service passage meets the tunnel at a door (1.072, 0.726) | junctions: 1. closures: 1 | A baked service passage crosses the tunnel road underground, at the level of the road, with no junction. The crossing is a junction now. The passage is backdrop: a steel door in the tunnel wall, shut |
| T23 | Terminal 3: the approach road and the arrivals road are streets (-7, -3.4) | changed: AR-F2, f1241594197.0, f1241594197.1, f1241594197.2, f1241594197.3, R0502 and 3 more (pattern) | Both were classed as forecourt lanes, at walking pace for 1.3 km. They are the two through roads of the terminal. Only the kerb lanes beside them are forecourt. T3 to Cyber City was 8.8 min with 4.2 min of it at walking pace |
| T24 | The IIT crossing: the Outer Ring Road meets both carriageways of Aurobindo Marg (-1.744, -5.145) | drawn: SX22 15 m | The Outer Ring Road (P2-215) leaves the northbound carriageway of Aurobindo Marg at (-1.751, -5.145). The station road to the Hauz Khas Metro gate leaves the southbound one 15 m east of it. A signalled box across the median makes the four arms one crossing: the ring road west, the station road east |
| T25 | Moti Bagh flyover: the Ring Road runs on to the foot of its south-east deck (-3.672, -2.551) | changed: R0104 (cls, name, real, nameKind, pattern, w) | The deck toward AIIMS (R0262) began at a node that only a slip road reached: in the map data the Ring Road carriageway ends 29 m before the deck, and those 29 m are drawn as the first metres of the slip to the junction below. The frame bake found a deck that starts in the air with no road of its own leading onto it. The 29 m are the Ring Road: the carriageway runs on to the node where the deck begins, and the slip leaves it there. The other deck (R0261) has its carriageway at both ends and is not touched |
| T26 | Mathura Road at exit X2: the road reaches the border post on the ground (2.2, -3.5) | changed: R0348, R1011, R1283, R1284, R1285, R1286 (lvl, structure, wasDeck). junctions: 2 | The map edge cuts the Jangpura Road flyover 180 m after it leaves the ground. Its two decks ended in the air on the edge line, 9 m apart, with nothing under them and nothing beyond: the frame bake found two decks with a gap. A manned border cannot stand on a deck that ends in the air. Nothing inside the map passes under these decks (the junction the flyover crosses lies beyond the edge). So inside the map Mathura Road stays on the ground to the booths of the Badarpur post, as two carriageways 9 m apart, and the flyover rises beyond the booths, in the backdrop. One backdrop colony lane that passed under the decks now meets each carriageway at a junction, with a gate in each mouth |
| T27 | Bhogal road: the street from the flyover foot meets the hand-drawn road at one junction (2.309, -3.32) | junctions: 1 | The street that comes down from the Bhogal flyover (R0566) and the hand-drawn Bhogal road (H006) crossed at ground level 2 m from a node of each, so each had its own node and the two never met: the crossing check passes over a crossing within 3 m of an end. The two nodes are one junction |
| T28 | Kashmere Gate: the ISBT flyover comes down to Nityanand Marg on two ramps (-0.121, 6.238) | changed: f77617224.0, f70214108.0 (lvl, w, pattern, rampOf). junctions: 2 | The two carriageways of the flyover toward the ISBT bridge were one piece each at level 1, 543 and 551 m long, and each ended at a ground junction of Nityanand Marg (the fork at (-0.124, 6.244), the median crossing MX011 and the node at (-0.118, 6.232)). A level 1 piece that ends at a ground junction has no ramp: the bake lifted both junctions 2.4 and 1.7 m over the road beside them, and a car on Nityanand Marg drove into the lifted surface. The first 120 m of each carriageway from the junction are its ramp: level 0, on fill, with nothing passing under (the first road under the deck is 297 m on). The deck begins where the ramp ends. Both carriageways are 13 m apart, so each is three lanes (10.2 m), not 14 m |
| T29 | Terminal 3: the departures ramp starts at its own foot, beside the arrivals road (-6.81, -3.548) | ends moved: f188128802.0 by 13 m, AR-F1 by 13 m | The district drew the fork AR-F1 to the foot of the departures ramp at (-6.81, -3.548), 13 m south of the arrivals road. The ramp of the map data starts on the arrivals road itself, so the fork was snapped onto that node: 70 m of double road, and a ramp that left the arrivals road at 1.6 degrees and lay over it for 250 m while it climbed to the deck. The ramp and the fork both end at the foot the district drew: the ramp runs beside the arrivals road, 11 to 13 m south of it, to the departures deck |
| T30 | Exit X4: the flyover ramp beside the Ring Road is a two-lane ramp (0.122, 6.625) | changed: f36807195.0, f1272950578.0 (w) | North of the ISBT the ramp to the flyover beyond the edge leaves the Ring Road and climbs beside it, 12 to 14 m from its centre line. Both were 14 m wide by class default, so the ramp lay 1.6 m over the Ring Road while it was 3 m above it. The ramp is two lanes (7 m), as built |
| T31 | AIIMS: the slip to Aurobindo Marg leaves the Ring Road clear of the flyover approach (-1.39, -3.735) | changed: R1242 (p) | The westbound Ring Road forks at (-1.333, -3.731): the carriageway climbs to the AIIMS flyover, the slip stays on the ground. The slip ran 6.9 m from the centre line of the carriageway for 200 m, inside its width, while the carriageway was already 2.7 m up on its approach. The slip leaves at 20 degrees and runs 12 m south of the approach, then closes to its old end |
| T32 | AIIMS: the ramp down from the flyover stands clear of Aurobindo Marg (-1.578, -3.402) | changed: R1502 (p). ends moved: R1501 by 3 m | The ramp from the flyover (R1501) comes down beside the northbound carriageway of Aurobindo Marg and reaches the ground along R1502. The carriageway is four lanes wide there (the merge of the Ring Road slip), and the ramp, still 3.9 m up, lay 1 m over its edge. The joint of the ramp moves 3 m west and the ramp keeps that distance until it is down |
| T33 | Mother Dairy Road junction: no slip up to the bridge end; the service road is the way onto NH-9 westbound (5.218, 0.429) | removed: SX20 14 m. changed: R0707, R1764 (pattern, rampOf) | T20 drew a slip of 14 m (SX20) from the junction box to the node where the westbound bridge of NH-9 ends. That bridge is 40 m long and stands 5 m over the junction: the node is in the air, and the bake made one junction surface of the box on the ground and the carriageway above it. The way onto NH-9 westbound is the service road that leaves the same box (R0334, R1215) and joins the carriageway on the ground 250 m west. The slip goes; the 245 m of carriageway from the bridge to that merge are the landing of the bridge (a ramp: no median crossing is made onto it) and carry only the traffic of the border, like the rest of exit X3 |
| T34 | NH-48 at Shankar Chowk: the slip to the junction leaves the carriageway clear of the flyover approach (-6.2, -5.3) | changed: GG-N1 (p) | The southbound carriageway forks at (-6.182, -5.253): the flyover over Shankar Chowk begins 25 m on, the slip GG-N1 stays on the ground. The district drew the slip along the flyover line: on it at 50 m, 9 m from it at 140 m, a taper of 4 degrees. The lane model made one split zone of 156 m out of the two, and its last 60 m, where the carriageway is already 2.4 m up on its approach fill, built no road surface: the drive over the flyover (S013) ran onto bare ground and met the deck as a step of 2.6 m. The slip leaves at 20 degrees and runs 14 m east of the approach (two half widths and 3 m), then takes its old line to the junction |
| T35 | Moti Bagh flyover: the south-east deck comes off the ground on a ramp, and the slip runs beside it (-3.645, -2.61) | changed: R0262, R0104 (lvl, pattern, rampOf). junctions: 1 | The deck toward AIIMS (R0262) was one level 1 piece from the node where the slip leaves (-3.665, -2.564): no ramp, so the bake started the deck in the air, 5.5 m over the carriageway that leads onto it (the floating end listed since P2-191), and the drive over the flyover (S046) stopped at that wall. The slip to the junction below (R0104) lay under the deck from its first metre, 3 m from its centre line. The first 97 m of the deck are a ramp on fill now, as T28 gave the ISBT flyover: the deck begins where the junction box begins. The slip leaves at 30 degrees, runs 11.5 m north-east of the ramp (two half widths and 3 m) and turns under the deck at its foot, onto its old end at the junction |
| T36 | Nizamuddin bridge head: the ramp from the Ring Road stands clear of the flyover landing (2.86, -1.47) | changed: R1499 (p) | The ramp R1499 joins the bridge approach at (2.927, -1.451), 49 m after the flyover over the Ring Road (R1125, 16 m up) lands. Its last 100 m ran 13 m from the centre line of the landing, which widens to four lanes there: 2.7 m between the two edges, under the 3 m of rule 21.24. The ramp keeps 17 m from the centre line of the landing until the deck is down, then closes onto the junction at 19 degrees. This clears the plan. The step itself (the ramp reached the junction 2.8 m under the carriageway beside it, and the drive onto the bridge, S041, stopped there) went with rule 21.27: the solve holds the cut of the ramp level with the carriageway beside it |
| T38 | ISBT stack: the two ramps down from the bridge deck are two lanes each (0.357, 6.103) | changed: f70214082.0, f70220653.0, f360264013.0, f395885053.0 (w) | The deck from the ISBT bridge (four lanes) splits at (0.357, 6.103) into the loop down to the Ring Road northbound and the ramp down to the Ring Road southbound. The map data gives no width, so both branches took the class default of four lanes: eight lanes out of four, two decks 14 m wide side by side that never come a nose gap apart, so the lane model built the split as a junction with one cut 30 m long, and its surface left a slot of nothing between the two decks where the lane to the loop crosses (the drive S008 fell through it, 6.5 m). Both ramps are two lanes (7 m), as built and as T30 gave the ramps of exit X4: four lanes split into two and two |
| T39 | Mehmaanpur: both decks come off the ground on ramps, and the four slips stand clear of them (-5.43, -3.62) | removed: f542077939.0 55 m. changed: R0608b, R0608, R2076, R0236b, R0236c, f1184375493.0 and 2 more (lvl, pattern, rampOf). junctions: 4. closures: 2 | The two decks of the Mehmaanpur flyover were level 1 pieces from the nodes where the slips of T05 left and joined them: four level junctions (rule 21.23), the longest-lived grey fault (five rounds, P2-191 to P2-234; 11 of 33 timed drives stuck there on the old frame, among them trip01 and trip02 end to end). A ramp piece is level 0, so nothing keeps it clear of a level 0 road (rule 21.24): the roads to the terminals pass under both decks 90 to 103 m from their north ends, and a motorway climbs 5 percent, so a deck of 6.7 m clear needs about 140 m of ramp. Bend rule (MAP_REPAIR.md, owner 2026-11-17): the north slips leave and join 60 m further north (T05), and the first and last 140 m of each carriageway are its ramps on fill: north ends 142 m (60 m of the old ground piece and 82 m of the deck, 8 m short of the first road under it), south ends 140 m of the deck (the first road under is 190 to 200 m on). Every slip runs 14 m clear of its ramp (two half widths and 4.7 m) and leaves or joins at 20 degrees (T34). The two colony lanes that ended 10 m east of the southbound carriageway by the south foot (under the ramp) end 22 and 24 m out, clear of the slip. A backdrop colony lane of the map data crossed both carriageways at grade 35 m south of the old north deck ends, where the ramps now climb: its 40 m between and beyond the carriageways are taken out (backdrop, never built) |
| T40 | NH-48 at Cyber City: the far foot of the Shankar Chowk flyover comes down on ramps, and the median crossing moves to the bottom (-6.8, -6.08) | changed: R0106, R0578 (pattern, rampOf). junctions: 2 | Both carriageways of the NH-48 flyover over Shankar Chowk (R0579 northbound, R1129 southbound, about 1 km each) ended at a ground junction at their south foot: the ground carriageway, the deck and the median crossing MX025 that the stitch laid between the two ends. A level junction (rule 21.23): the bake lifted the junction with the deck, and the at-grade drive beside the flyover stopped there (grey_structures, P2-230: world -6183, 6550). The deck must stay up to its foot: three roads pass under it 12 to 52 m from the foot (R0749, R1513 and R1514, Cyber City road). So the last 145 m of the ground carriageway before the foot are its ramp on fill, a ramp is not a road the median crossing rule pairs, and the crossing the stitch makes now lies at the bottom of the two ramps, at ground level |

Drawn in all: 4.54 km in 22 pieces. Each is an add patch for the frame bake.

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
| 2c: M43's last leg from Bhishma Pitamah Marg | Yes | The slip from the elevated road is drawn (repair T13) and the play anchor `jln` stands where it lands, at the north foot of the flyover. The three legs are 3.5, 2 and 3.6 min by auto | `tools/world.mjs` `PLAY.jln`; `tools/roads_step3.mjs`; `tools/roads_stitch_fixes.mjs` T13 |
| 2d: the Yellow Line in its tunnel past Qutub | Yes | Portal 900 m west, at -2.935, -5.953. Qutub Minar is an underground gate. 0.96 km more tunnel | `tools/roads_metro.mjs` `PORTAL_X` (was -1.95) |
| 2d: the edge south of Hauz Khas pulled in to 350 m | Yes | The green line of the Hauz Khas sheet. In by up to 850 m. The Aravalli stretch ends at the new corner | `tools/roads_edge_data.mjs` |
| 2d: the three Gurugram legs retimed | Yes | M12 courier pursuit 1.26 km, 1.4 min (design 1.1, 0.9). M23 to the yard 2.44 km, 2.8 min (0.8, 0.6). M23 the chase 2.67 km, 2.6 min (1.2, 1.0). All under their limits. The places are kept | Nothing to reverse: the numbers are measured |
| 2c, taken: the Upper Ridge Road as one 7 m forest road | Yes | One road on the centre line: 9.645 km of carriageway became 4.841 km in 11 pieces with 12 junctions. Three crossover links went. It forks back into two carriageways 70 m before Sardar Patel Marg | `tools/roads_main.mjs`: empty `SINGLE` |

The edge after the defaults: 52.6 km round, 108.6 km2 (it was 52.2 km and 110.0 km2). Every block is inside it.

### What the batches left for step 3 (`2D_NOTES.md` section 8, C)

| # | Item | Done | Note |
| --- | --- | --- | --- |
| C1 | IFFCO Chowk: slips and signals, the U-turn line | Recorded | A flat signalled T junction. The U-turn line GG-U1 is in the data, 88 m before the booths. Slip lanes are a job of the lane model: nothing to draw at this scale |
| C2 | South Extension junction: two arm mouths | Yes | Every closed arm now has a mouth of 30 m in `closedArms` (junction, direction, where the closure stands) |
| C3 | Pushta Road onto the bund | Yes | The line is west of every Laxmi Nagar lane, up to 90 m west of the old one |
| C4 | The elevated road at ground level by Bhishma Pitamah Marg | Recorded: it stays | It is the real road: the Barapullah comes down to the ground for 580 m by the stadium and passes under the flyover of Bhishma Pitamah Marg. Its two touch-downs need ramps of 200 m each (10 m at 5%). The elevation solve sets them |
| C5 | The perimeter road at the airport gate | Yes | The crossing 80 m inside the gate is a junction now (rule 21.16), shut on both arms by the crash gates |
| C6 | The Udaan City road, its last 136 m | Yes | It ends at its walkable block and is two-way back to its last junction (rule 21.17) |
| C7 | The Nizamuddin interchange | Yes, by the test | The failure was two things, neither a squashed ramp. 0.46 km of the Barapullah deck runs through the interchange into squeezed ground: a corridor viaduct in its own right, now tested by the structure rule, not by I1. And 37 m of one ramp nose stand in ground at true scale (scale 1.00) that the tool counted by its label. The test now uses the rule's own words: ground within 3% of true scale. 22 of 22 pass |
| C8 | The Mother Dairy twin pairing | Recorded: it stays | The pairing held through every build of this run (same 23 centre lines). It is still at its 70 m limit |
| C9 | MG Road through Mehrauli | Yes | One copy: the Gurugram copy of the 239 m went (repair T08) |
| C10 | Every stitch piece becomes a junction | Yes | (unnamed) 7 m. Panchkuian Road 26 m. (unnamed) 14 m. Udaan City road 20 m. Ring Road 5 m: an at-grade service road of 234 m beside Raj Nagar Flyover. Vikas Marg 22 m: nothing: it tied one carriageway onto the other. The end is joined to its way on by the stitch of step 3 |
| C11 | The Metro layer run again | Yes | The Rapid Metro is one chain. The Qutub change is in |
| C12 | The district line of Gurugram | Yes | 250 m north |
| C13 | The world anchors of the Gurugram places | Yes, as play anchors | `tools/world.mjs` `PLAY`: 23 places (border, tower9, hub, sector99, mallmile, t3, apron, MAH, WED, farmhouse, seva, hkv, hk_gate, home, market_w, bela, gymkhana, bungalow, malcha, ridge_mid, jln, ina, malcha_x). The warp anchors are not moved |
| D5 | The east loop side closures | Recorded (P2-205): none is needed now | The loop runs on 65 pieces (6.57 km) through 68 junctions. 36 other pieces meet it there: 26 drive-through (the other carriageways, ramps, NH-9, Mother Dairy Road, two streets) and 10 open (the lanes of Laxmi Nagar, where the loop starts). None is a backdrop lane, so no lane mouth on the loop is left without a closure. The east loop has no side streets of its own in the data: its closures come with its beats, when a beat adds a lane or a gate. `drive_times.json` `eastLoopSideStreets` lists each piece |

## 6. Drive times

Measured on `final_network.json` with the one-way sense, by `tools/roads_times.mjs`. Average speeds in traffic by road kind (`STAGE3_PLAY.md`). "Design" is the number of `STAGE3_PLAY.md`, which ignored one-way rules. "Before" is the first stitch pass. Picture: `drive_times.png`.

| Target | Design | Before | Now | Met |
| --- | --- | --- | --- | --- |
| End to end by car, 12 to 15 min | 14.6 min, 18.8 km | 15.9 min, 19.49 km. Back 14.5 | **15.9 min, 19.45 km** (Kashmere Gate to Cyber City). The way back 13.8 min. Laxmi Nagar to Cyber City 14.3 min, back 12.7 | no, by 0.9 min one way. Three of the four runs are inside the target |
| Every auto mission leg 5 min or less | longest 4.8 | 5 of 28 over: M01 leg 2 5.6, M26 leg 1 6.0, M34 leg 1 7.6, M43 leg 2 5.5, M44 leg 1 5.2 | 28 legs. Over: M01 leg 2 5.6 min | no: 1 of 28 |
| Bittu, home to the ITO stand by auto, under 5 min | 3.9 min | 4.9 min | 4.9 min, 3.06 km. Back home 5.1 min | yes |
| No other leg over 6 min |  | M29 leg 2 by scooter 8.9 | none over | yes |

The five fixes for the auto legs, as taken on 2026-11-16: M26 (a median crossing at the Hauz Khas road, T11) is 3.4 min. M34 (the Pushta Road junction crosses the median, T12) is 4.4 min. M43 (the slip to Bhishma Pitamah Marg, T13) is 3.5, 2 and 3.6 min. M44 (leg 1 ends at the mouth of the forest track) is 2.4 and 1.7 min. M01 has its right turn (T10) and is still 5.6 min: see its row.

### The timed trips

| Trip | km | Car | Design car | Scooter | Auto | Design auto | If it misses, why and the fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| End to end: Kashmere Gate to Cyber City | 19.45 | 15.9 | 14.6 | 20.8 | 28.5 | 26.5 | Over by 0.9 min one way. The way back is 13.8 min and 16.98 km. No road is missing now: the Ring Road runs through, but round by Nizamuddin it is 28 km, so the car goes through the centre (city 8.41 km, express 3.59 km, avenue 2.97 km, fast 2.7 km, street 1.65 km, lane 0.13 km). The one-way pairs of the old city and Lutyens make the way south 2.5 km longer than the way north. Fix: drive it in the grey test. If it still misses, tighten the far factor from 0.35 toward 0.25 (STAGE4_GREY_TEST.md, decision points) |
| End to end: Laxmi Nagar to Cyber City | 17.72 | 14.3 | 13.1 | 19.6 | 25.4 | 22.8 |  |
| Bittu: home to the ITO stand | 2.28 | 1.7 | 2.6 | 3.6 | 4.9 | 3.9 |  |
| Bittu: home to the CP stand | 4.94 | 4 | 4.9 | 6.8 | 9.4 | 8.4 |  |
| CP to New Delhi station | 2.67 | 2.3 | 1.8 | 3.2 | 4.6 | 3.4 | One-way avenues round the station: 0.9 km longer than the sketch |
| CP to ITO | 2.87 | 2.5 | 2.3 | 3.4 | 4.9 | 4.6 |  |
| CP to India Gate | 2.93 | 2.7 | 2.1 | 4 | 5.2 | 4 | The end is 174 m from a road a car may use: the lawns. One-way avenues add 0.5 km |
| CP to the Red Fort | 5.32 | 4.3 | 4.2 | 5.9 | 8.3 | 8 |  |
| Red Fort to New Delhi station | 3.78 | 3.3 | 3.2 | 4.6 | 6.5 | 6.4 |  |
| Kashmere Gate to Nizamuddin by the Ring Road | 10.04 | 8.1 | 7.6 | 10.5 | 14.1 | 12.9 | Runs through now (it was 13.17 km and 11.7 min by Mathura Road). 0.5 min over the design: the ground junctions at the bridge head |
| CP to AIIMS | 6.1 | 5.1 | 5.4 | 7 | 9.9 | 10 |  |
| Khan Market to Hauz Khas | 4.59 | 4.3 | 4.5 | 7.1 | 9.8 | 8.7 |  |
| AIIMS to Dhaula Kuan | 6.28 | 4.8 | 3.1 | 5.9 | 7.7 | 4.8 | The start is 208 m from the Ring Road (the anchor is inside the hospital block), and the car leaves by the AIIMS loops. 0.7 km and 1.7 min over the design, which ran a straight line |
| Dhaula Kuan to T3 | 4.22 | 3 | 2.7 | 3.7 | 5.1 | 4.5 | The Airport road is a main road with a signal at the gate, not an expressway as the design timed it |
| T3 to Cyber City | 6.7 | 6.3 | 3.7 | 7.8 | 10.8 | 6.6 | The slips at Mehmaanpur are drawn (T05) and the two terminal roads are streets (T23): it was 8.8 min. Still over the design, which ran one straight expressway: street 2.55 km, express 1.62 km, city 1.47 km, fast 0.93 km, lane 0.13 km |
| Qutub to Cyber City by MG Road | 4.82 | 4 | 4 | 4.8 | 6.2 | 8 |  |
| Hauz Khas to Qutub | 1.96 | 2.9 | 2.3 | 4.4 | 6 | 4.7 | Over the design, which ignored one-way rules and ramps. By road kind: fast 1.28 km, lane 0.68 km |
| CP to T3 | 10.38 | 7.9 | 8.1 | 10.3 | 14 | 14.2 |  |
| CP to Cyber City | 12.96 | 10.5 | 9.2 | 13.4 | 18.3 | 16.4 |  |
| Nizamuddin to INA by the Barapullah | 4.71 | 3.5 | 2.7 | 4.3 | 5.5 | 4.5 | The elevated road is whole (repair T02). It is over the design, which timed it as an expressway at 100 km/h: it is a fast road (85 km/h), with 580 m at ground level by the stadium |
| Dhaula Kuan to CP by the Ridge | 6.73 | 5.4 | 5.4 | 7.3 | 10 | 9.7 |  |
| Paharganj to Dhaula Kuan | 7.48 | 6.3 | 6 | 8.4 | 11.6 | 11 |  |
| The Upper Ridge Road, statue to Sardar Patel Marg | 5.18 | 3.9 | 4 | 5.2 | 7 | 7.1 |  |

### The loops

| Loop | By | km | min | Design | Note |
| --- | --- | --- | --- | --- | --- |
| CP Inner Circle, one lap | car | 0.72 | 0.9 | 0.8 km |  |
| CP Outer Circle, one lap | car | 1.85 | 1.6 | 2.0 km |  |
| India Gate hexagon, one lap | car | 2.42 | 2.1 | about 2.1 km |  |
| Station over and under | car | 5.06 | 4.2 | about 3.5 km | The one-way pairs at the station add 1.5 km |
| ITO figure of eight | car | 7.91 | 6.2 | about 5 km | The bridge approach is one-way: 2.9 km longer |
| Old city wall | car | 11.29 | 11.4 | about 7.4 km | One-way pairs round the walled city: 3.9 km longer than drawn |
| River loop, north | car | 11.24 | 10.4 | about 10 km | It has its way round now (not found in the first pass) |
| Airport loop | car | 9.51 | 7.2 | about 8 km | It was 23.16 km. Still twice the sketch: the dhaba lies in the village east of NH-48, Terminal 3 west of it, and each visit goes in and out by the slips of the Mehmaanpur junction |
| The spine | car | 23.67 | 18.8 | about 23 km | It was 32.96 km: the Ring Road and the Barapullah run through now |
| The far loop | car | 23.91 | 20.2 | 19 km |  |
| The far loop with the airport | car | 28.04 | 23.9 | 24 km |  |
| The Ridge run, one way | car | 5.18 | 3.9 | 5.4 km |  |
| The Ridge run as a loop | car | 12.07 | 10.1 | about 11 km |  |
| East loop L1 | car | 6.29 | 4.7 | 4 km of new road | It has its way round now (not found in the first pass): Mother Dairy Road, the junction box before exit X3, NH-9 westbound, the bridge |
| Bittu's day by auto: home, ITO, CP, the station, the Red Fort stand, India Gate, home | auto | 23.58 | 40.3 | about 20 km | The bridge approach is one-way: 2.9 km longer |

The M01 pair: by the gali 3.26 km, 5.6 min; held to the main roads 3.26 km, 5.6 min. The two are the same route: with the speeds of Stage 3 the main road is the fastest way, because an auto does 18 km/h in a lane. The district measure, hail to Ajmeri Gate, stands: 2.03 km by the gali against 3.72 km by the main road.

### On foot and by boat (P2-205)

The foot routes and the boat line the missions name. On foot: min is the time at a jog (13.7 km/h, 3.8 m/s); the chase pace is sprint and jog in turn as the stamina allows (19.7 km/h); the walk is 5.8 km/h (GAME.md, Movement and camera feel). Streets are routed on this map with foot access; a foot layer or a line of the design inside a set says so. By boat: the shortest way through the river water of the map. The boat speeds are planning numbers for P11-007, which builds the boats: a fisherman's boat 20 km/h, a police boat 35 km/h.

| Mission | By | What | km | min | Chase pace or police boat, min | Walk, min | The parts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M30 Platform 6 | foot | the foot chase over parked trains and across the yard | 0.63 | 2.8 | 1.9 | 6.6 | from the CCTV room by the west entrance over the station foot bridge to platform 6 (foot layer SS-L2 (Station foot bridge over six platforms), 0.14 km); down the platform 6 stair and south along the roofs of the parked rake, past the deck of the elevated road, to the yard throat (design line inside the set, 0.377 km); across the yard, over every track, to the yard fence on the Bhogal road (design line inside the set, 0.116 km) |
| M47 Gullu ki Maa / The witness, refuse path | foot | out of the basti and under the line of pillars to Laxmi Nagar Metro | 1.78 | 7.8 | 5.4 | 18.6 | from Bela basti out by the basti lanes and Pushta Road to Vikas Marg, where the Blue Line viaduct comes over the road (streets: Pushta Road, Vikas Marg, 1.353 km); east along Vikas Marg under the line of pillars to Laxmi Nagar Metro, the built station (streets: Vikas Marg, 0.428 km) |
| M48 Records | foot | the getaway from hospital security: the subway and the market lanes | 0.85 | 3.7 | 2.6 | 8.9 | from the Seva hospital lobby along the pavement to the subway stair at AIIMS Gate 1 (streets: Aurobindo Marg, 0.308 km); through the AIIMS foot subway, under the Ring Road (foot layer SS-L1 (AIIMS foot subway), 0.12 km); up the north stair and into the covered lanes of Fauji Market (streets: Aurobindo Marg, 0.425 km) |
| M52 Kaala Paani | boat | from Bela basti to Kashti Ghat, under the old bridge | 4.06 | 12.2 | 7 |  | the basti stands 532 m from the river (0.63 km on foot, 2.8 min at a jog); 4.06 km of river, under the old bridge; Kashti Ghat is 64 m from the water. The design said 3.4 km |

None is over a limit of the travel rules, which are written for vehicles. The longest on foot is M47, 7.8 min at a jog and 5.4 at the chase pace: 1.353 km of it is the way out of the basti to Vikas Marg, before the line of pillars. The boat line is 0.66 km longer than the design's 3.4 km: the river bends round the floodplain, and the basti stands 532 m from the water. At 20 km/h it is 12.2 min, longer than a chase should run unbroken. The mission can cut it in two at the old bridge, as M50 is cut, or P11-007 can give the boat more speed.

### Every mission leg

73 legs of the 67 missions (the other missions are on foot or inside a set). A mission may use its own set. 32 legs differ from the design length by more than a fifth: the design measured straight lines times a factor on the sketch, with no one-way rules. Over the limit (auto 5 min, others 6): 1. Not found: 0.

| Leg | By | What | Design km | Design min | km | min | Start and end off the road, m | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 leg 1 | auto | to the hail | 0.3 | 0.6 | 0.31 | 0.5 | 23 / 126 |  |
| **M01 leg 2** | auto | the family to the station by the gali | 2.3 | 4.8 | 3.26 | 5.6 | 125 / 24 | OVER. The right turn into the station forecourt is drawn now (repair T10). The leg still takes the main road: 3.16 km of city road at 35 km/h. The gali is about 1 km shorter, but an auto does 18 km/h in a lane, so the gali is slower. The design timed the gali at 29 km/h. Fix: An owner choice (section 9, question 2): accept 5.6 min, or move the hail 250 m down Netaji Subhash Marg. The grey test drives both ways |
| M01 leg 3 | auto | the second passenger toward CP | 1.8 | 3.4 | 2.02 | 3.6 | 16 / 16 |  |
| M02 leg 1 | auto | laps of the circles | 0.5 | 0.9 | 0.56 | 1.1 | 119 / 35 |  |
| M02 leg 2 | auto | Barakhamba Road, then the Hailey lanes | 1 | 2.1 | 1.11 | 2.2 | 55 / 17 |  |
| M03 leg 1 | car | catch up | 1.2 | 1 | 1.22 | 1 | 125 / 45 |  |
| M03 leg 2 | car | pursuit over the flyovers | 1.6 | 1.4 | 1.64 | 1.4 | 44 / 1 |  |
| M03 leg 3 | car | barricade, then on foot into the ruins | 1.7 | 2.4 | 0.8 | 0.6 | 5 / 190 |  |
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
| M12 leg 3 | car | the first night drive to Gurugram (Act 2 journey) | 8.9 | 5.9 | 8.96 | 6.4 | 148 / 11 | The act's one long journey (limit 10 min) |
| M12 leg 4 | car | the courier pursuit | 1.1 | 0.9 | 1.26 | 1.4 | 13 / 14 |  |
| M14 leg 1 | auto | chase round the book stalls | 0.2 | 0.4 | 0.16 | 0.3 | 49 / 27 |  |
| M15 leg 1 | car | to the raid | 3.8 | 3.6 | 3.82 | 3.4 | 125 / 33 |  |
| M17 leg 1 | auto | Rani to the bus terminal | 2.5 | 4.4 | 2.32 | 4 | 50 / 56 |  |
| M18 leg 1 | scooter | escape by the ghat road | 1.5 | 1.5 | 1.97 | 2.7 | 22 / 50 |  |
| M19 leg 1 | car | arrive as Kabir's guest | 2.7 | 2.1 | 3.03 | 3.2 | 27 / 1 |  |
| M20 leg 1 | car | chase the fake ambulance on the arc | 4.7 | 3.4 | 4.67 | 3.5 | 48 / 46 |  |
| M20 leg 2 | car | NH-48 to the Border Naka | 4.2 | 2.5 | 3.98 | 2.4 | 46 / 11 |  |
| M21 leg 1 | auto | Sonu's 2 am run from the Mehmaanpur dhaba | 3 | 3.8 | 3.19 | 4.6 | 20 / 14 |  |
| M23 leg 1 | car | steal the tanker | 0.8 | 0.6 | 2.44 | 2.8 | 21 / 16 |  |
| M23 leg 2 | car | chase through the unfinished sector | 1.2 | 1 | 2.67 | 2.6 | 16 / 9 |  |
| M24 leg 1 | car | Bittu drives the tanker in | 1.1 | 0.9 | 1.26 | 1.4 | 13 / 14 |  |
| M25 leg 1 | auto | Khanna in the back seat | 2.7 | 4.6 | 2.87 | 4.9 | 9 / 15 |  |
| M26 leg 1 | auto | the tail, from the AIIMS flyover | 1.9 | 3.3 | 1.61 | 3.4 | 204 / 10 |  |
| M27 leg 1 | scooter | in by the farmhouse lane | 1.3 | 1.6 | 1.58 | 2.3 | 4 / 22 |  |
| M28 leg 1 | auto | after the police van | 0.7 | 1.5 | 1.13 | 2.4 | 18 / 85 |  |
| M28 leg 2 | auto | on the bridge: he stops | 1.2 | 1.5 | 0.79 | 0.9 | 74 / 12 |  |
| M29 leg 1 | scooter | out by the newspaper lots and the Ring Road | 3.1 | 3.5 | 2.71 | 2.9 | 28 / 139 |  |
| M29 leg 2 | scooter | over the Nizamuddin flyovers | 3.2 | 2.8 | 3.81 | 3.5 | 139 / 44 |  |
| M30 leg 1 | car | to the station | 1.9 | 1.6 | 1.87 | 2.7 | 25 / 28 |  |
| M31 leg 1 | car | alone, in fog | 1 | 1.7 | 3.58 | 4.2 | 50 / 0 |  |
| M32 leg 1 | car | in Rawat's convoy | 1.6 | 1.4 | 1.6 | 1.1 | 122 / 4 |  |
| M33 leg 1 | car | hunted through Mehrauli (refuse path) | 0.5 | 1.4 | 0.31 | 0.2 | 122 / 53 |  |
| M34 leg 1 | auto | Amma and Rani out to the basti | 1.8 | 4 | 2.17 | 4.4 | 18 / 0 |  |
| M35 leg 1 | car | Kabir in the back | 4 | 2.9 | 3.51 | 2.7 | 26 / 46 |  |
| M35 leg 2 | car | NH-48 with the crew behind (Act 3 journey) | 4.5 | 2.7 | 4.22 | 3 | 46 / 25 |  |
| M37 leg 1 | car | Ramphal drives, then the barricade | 1.5 | 1.1 | 2.18 | 2 | 0 / 46 |  |
| M38 leg 1 | car | tug and perimeter road | 0.9 | 0.8 | 1.33 | 2.8 | 25 / 35 |  |
| M39 leg 1 | auto | e-rickshaw run to the market | 1.5 | 3 | 1.9 | 3.1 | 0 / 0 |  |
| M40 leg 1 | car | into the back lanes | 0.4 | 1.3 | 0.47 | 0.7 | 4 / 27 | the car uses lanes of 3 m and more on this leg (a mission rule, not free roam) |
| M43 leg 1 | auto | over the AIIMS flyover | 1 | 1.8 | 2.36 | 3.5 | 48 / 14 |  |
| M43 leg 2 | auto | Barapullah to the stadium ramp | 2.1 | 2.1 | 1.6 | 2 | 7 / 1 |  |
| M43 leg 3 | auto | lose them in Rangrez Gali | 1 | 1.7 | 1.62 | 3.6 | 0 / 15 |  |
| M44 leg 1 | auto | the fare down the forest road | 3.6 | 4.6 | 1.79 | 2.4 | 11 / 0 |  |
| M44 leg 2 | auto | back to the Mahal | 0.4 | 1.5 | 0.5 | 1.7 | 0 / 0 |  |
| M45 leg 1 | car | home | 1.1 | 1.6 | 1.04 | 0.9 | 125 / 98 |  |
| M46 leg 1 | car | Danny races the stay order on a borrowed motorcycle | 5.6 | 5.4 | 5.39 | 4.4 | 65 / 67 |  |
| M47 leg 1 | car | to the shelter (shoot path) | 3.6 | 3.5 | 3.57 | 2.8 | 67 / 119 |  |
| M48 leg 1 | scooter | the subway and the market lanes | 1 | 1.2 | 2.36 | 2.6 | 48 / 14 |  |
| M50 leg 1 | auto | leg 1: after Danny, out of Paharganj | 1.8 | 3.1 | 2.37 | 4.6 | 23 / 29 |  |
| M50 leg 2 | auto | leg 2: up the Pushta to the old bridge | 1.9 | 3.3 | 1.85 | 3.2 | 15 / 77 |  |
| M51 leg 1 | auto | out by the station (if forgiven) | 1.4 | 2.3 | 1.45 | 2.3 | 10 / 24 |  |
| M53 leg 1 | auto | through the jam into the sealed core | 2 | 3 | 2.02 | 3 | 189 / 15 |  |
| M54 leg 1 | car | the jeep out through the gate | 0.7 | 0.7 | 0.89 | 0.8 | 37 / 4 |  |
| M55 leg 1 | scooter | to CP | 2.5 | 3.1 | 2.65 | 3.2 | 49 / 120 |  |
| M55 leg 2 | scooter | scooter chase through the circles | 0.5 | 0.6 | 0.56 | 0.7 | 119 / 35 |  |
| M57 leg 1 | auto | follow the signal up the main road | 1.9 | 3.2 | 1.87 | 3.2 | 29 / 56 |  |
| M60 leg 1 | auto | out under the tree lines | 2.5 | 3.8 | 1.58 | 2.7 | 15 / 174 |  |
| M61 leg 1 | car | down the axis | 1.8 | 1.4 | 1.73 | 1.5 | 13 / 175 |  |
| M62 leg 1 | car | the broadcast van to the roof | 0.5 | 0.4 | 1.5 | 1.3 | 25 / 35 |  |

## 7. Decisions taken

On the owner's standing yes of 2026-11-16 for road choices. None changes the story, a mission, a signed place, a block or the map edge.

| # | Decision | Why |
| --- | --- | --- |
| 1 | First pass: the Civil Lines default is applied in part (section 5) | Applied whole it puts 3.6 km of drive-through street outside the map |
| 2 | First pass: the usable copy of a piece wins at a district line; a lane is two-way at walking pace; a shut slip that is the only way on is opened; a median crossing is made where it mends a trap; a two-wheeler may use the walking street; play anchors beside the warp anchors | As recorded in draft 20 |
| 3 | A road with a loose end IS cut back now, but only a stub of 150 m or less, after every join was tried (rule 21.20). This replaces decision 6 of the first pass | The first pass tried it without a limit and before the joins, and cut 14 km. With the main network whole the stubs that are left are real stubs: 18 pieces, 1.04 km |
| 4 | The main network and the baked graph are put back whole by the stitch, not by redrawing the district outlines (rule 21.14) | The outlines are signed with the districts. The stitch is the one place that sees every road |
| 5 | What a car still cannot reach or leave after every repair is taken out, or shut if it is baked (rule 21.18) | They are the stubs of roads the map does not have. Each is listed. Nothing a place or a route needs was among them |
| 6 | The Barapullah is drawn on to Sarai Kale Khan, over the Nizamuddin yard (T02) | The signed sketch and the timed trip both start it there. The real viaduct lands beyond the map edge, so the last 0.9 km of each deck is invented. Section 9, question 1 |
| 7 | Two more closed arms: the barrage road (taken on 2026-11-16) and Sham Nath Marg at the Civil Lines wall. One more turn-back: Lala Lajpat Rai Path at the Gujral Marg loop | A main road may end only at an exit or a listed arm (section 17). The edge does not move |
| 8 | A closure counts for a main road end only when it stands on that end or names that piece | A lane closure 20 m away had passed two ends of DBG Road as closed |
| 9 | Three play anchors moved onto the road their leg ends at: `jln`, `ina`, `malcha_x` (`tools/world.mjs` `PLAY`) | The legs of M43 and M44 are measured to where they end. No place moves, no warp anchor moves |
| 10 | The approach road and the arrivals road of Terminal 3 are streets, not forecourt lanes (T23) | They are the through roads of the terminal. At walking pace they cost 4.2 min on the way out of the airport |
| 11 | The repairs live in the stitch (`roads_stitch.mjs` and its table), not in `roads_main.mjs` or the district tables | `main_network.json` and the twelve district files are not changed. For roads, `final_network.json` is the record |

## 8. What is left, and why

No row of the check table is open. This section lists what is by design, the exceptions with their reasons, and the limits of this pass.

**1. One-way roads that run to or from an exit or a closed arm: 6.071 km in 18 places.** Traffic of the border flows on them. The player is turned back before them, or meets the closed arm.

| km | District | What | It cannot | Why it stays |
| --- | --- | --- | --- | --- |
| 2.043 | KG | main road, ramp | be reached | runs to or from the closed arm "ISBT bridge to Shastri Park" |
| 1.042 | KG | main road, ramp | be left | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.87 | SS | Ring Road | be left | runs to or from the closed arm "Ring Road south of the bus terminal" |
| 0.383 | JP | Vikas Marg | be left | runs to or from the closed arm "Vikas Marg at the east end of Laxmi Nagar" |
| 0.381 | JP | Vikas Marg | be reached | runs to or from the closed arm "Vikas Marg at the east end of Laxmi Nagar" |
| 0.33 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.317 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.249 | KG | Ring Road, main road | be left | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.108 | KG | Ring Road | be reached | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.084 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.047 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.04 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.04 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.036 | JP | Mother Dairy Road | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.032 | HM | Aurobindo Marg | be left | runs to or from the closed arm "Chhatarpur road south of Mehrauli" |
| 0.024 | SS | Mathura Road | be reached | runs to or from the map edge |
| 0.023 | JP | Mother Dairy Road | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.022 | SS | Mathura Road | be left | runs to or from the map edge |

**2. 3 ramps of exit X4 pass the edge line by 13 to 31 m.** The booths of the naka stand on the line. As in the first pass.

**3. Two streets end at a gate that the table put there.** North Avenue at the gate of the President's Estate (T17): the real avenue ends there. The river street below the old bridge is shut at its mouth (T18): it ended 60 m short of the foot of a flyover, and a street may not join there.

**4. Lane mouths on the feet of two drawn ramps.** The ramp feet of the Barapullah at Sarai Kale Khan cross a service lane of the bus terminal, and two slips at Mehmaanpur cross a colony road. Each crossing is a junction at ground level (rule 21.16). The lane model may want to move those mouths.

**5. Drive times.** End to end is over by 0.9 min one way. M01 leg 2 is 5.6 min. M21 leg 1 is 4.6 min: it was 5.1 and is under its limit since P2-215 (section 11). None is a road defect: each has its cause in section 6 and a question in section 9.

**6. Tight curves: 15 pieces, as before.** None is a hairpin. They are fixed by hand when the lane model draws those roads.

**7. Limits of this pass.** The interchange check and the tight curve count read `main_network.json`, which was not changed: the slips drawn here were checked by the crossing and one-way checks only. The table names pieces of the main network by their R id of this build: if `roads_main.mjs` is run again and ids move, the stitch prints `TABLE: NOT FOUND` for every entry that no longer matches. The twelve district sheets and their insets are drawn again from `final_network.json` (P2-205, draft 24: `tools/roads_district.mjs <ID> <n>` with `DFINAL=1` draws the roads of the final map with its side closures, closed arms, exits and hand repairs, and leaves the district files as they are). The seven differences of draft 21 are gone, each checked on its sheet: ITO (the barrage road is a closed deck, with its closed arm), South spine (the Barapullah runs on to Sarai Kale Khan, the Ring Road runs through), the Ridge (the Ring Road arm north-west of Dhaula Kuan is gone), Purani Dilli (the Geeta Colony bridge road as the stitch left it), Kashmere Gate and Station (the stubs at the north and west lines are gone or shut), Airport road (the four slips at Mehmaanpur), Jamna paar (the Noida link ramps are gone). `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` carry the times of section 6 (`tools/stage_times_check.mjs`). Not done, as before: widths outside the pilot (class defaults), the structure rule piece by piece (the elevation solve does it).

## 9. For the owner

| # | Question | My recommendation |
| --- | --- | --- |
| 1 | **The east end of the Barapullah.** It now runs on from Nizamuddin to Sarai Kale Khan: 1.37 km each way (deck, then a ramp of 235 m), 10 m up, over Mathura Road and the Nizamuddin yard, landing at the junction of the Ring Road and the Bhogal road. The first 450 m follow the real viaduct. The rest is invented, because the real one lands outside the map | Keep it. The sketch you signed starts the Barapullah at Sarai Kale Khan, and the yard from above is one of its beats. The other way: end it at Mathura Road with two ramps at Nizamuddin (0.9 km less deck to build, and Sarai Kale Khan is then reached by the Bhogal road) |
| 2 | **M01, the family to the station, is 5.6 min** (target 5). The right turn into the forecourt is there now. The main road is still faster than the gali, because an auto does 18 km/h in a lane | Leave it for the grey test, which drives the gali for real. If it still misses, move the hail 250 m down Netaji Subhash Marg |
| 3 | **M21, Sonu's run from the dhaba, is 4.6 min** (target 5; it was 5.1). Closed by P2-215: Nelson Mandela Marg gives the east side of the Mehmaanpur junction a road, and the auto no longer goes round by the slips | Nothing to decide |
| 4 | **End to end is 15.9 min one way, 13.8 the other** (target 12 to 15). No road is missing any more | Do nothing yet. Drive it in the grey test. That test is what the target is for |
| 5 | **13 closed arms now** (11 before): the barrage road, which you decided, and Sham Nath Marg at the Civil Lines wall. And one more turn-back: Lala Lajpat Rai Path ends at a turning loop 300 m before the edge | Accept both. Each is a road that left the map and had no listed end |
| 6 | **Terminal 3.** The approach road and the arrivals road are streets now, at 50 km/h for a car. Only the kerb lanes are forecourt, at walking pace | Accept. T3 to Cyber City went from 8.8 to 6.3 min |

| 7 | **P2-215: three roads through the south, not two.** You asked for one or two. The Outer Ring Road with Nelson Mandela Marg is the road across (Aurobindo Marg to NH-48, 5 km). Rao Tula Ram Marg (1.1 km) joins it to the Ring Road at Moti Bagh, where the flyover already stood over a cross road that was not there | Keep all three. Without Rao Tula Ram Marg, RK Puram and Vasant Vihar are one block of 2.5 km2 behind gates. The other way: drop it and the map loses 1.1 km of road and the Ring Road link |
| 8 | **P2-215: Shanti Path and Kemal Ataturk Marg (2.2 km).** You said the roads south-west of Lutyens run on to a junction or end at a believable gate. Lok Kalyan Marg ends at its gate, which is real. The stub of Kemal Ataturk Marg had no real gate to end at, so it runs on along the Race Course wall and down Shanti Path to Moti Bagh. The embassies stay behind their walls | Keep it: it is the real road from Lutyens to the airport, and it makes the enclave a place you drive through. The other way: end the stub at the Race Course gate and wall the enclave whole (2.4 km less road) |
| 9 | **P2-215: one name for the road to NH-48.** Nelson Mandela Marg carries its name all the way to the Mehmaanpur junction. In the city its last 1.6 km are the Mehrauli Mahipalpur road | Keep one name: one road, one name on the signs. Say so if you want the second name back |
| 10 | **P2-215: backdrop lanes stay shut to walkers.** 2199 lane mouths are shut by a closure. Your rule says only walls, buildings, fences and water stop a player. So every closure is now a barrier across the whole mouth: a shut gate, a grille, a wicket in a railing beside a boom. A handcart or a boom alone no longer counts (rule 22.5) | Keep it: 440 km of backdrop lane stay unbuilt inside, and nothing invisible stops anyone. The other way is to let walkers into every backdrop lane, which means building them |
| 11 | **P2-215: the edge in open ground.** Forest, scrub and river land now run up to the edge. At the edge a walker meets something he can see: the boundary wall of the reserved forest on the Ridge, the sanctuary wall in the Aravalli scrub, the river. `roads/ground.json` `edgeWalker` lists all 18 stretches | Accept. Both walls are real. The edge line does not move |
| 12 | **P2-215: the landfill gate is on Mother Dairy Road**, 330 m before the Ghazipur junction, with a gap in the median for the trucks. The haul road climbs 65 m in 1.7 km | Accept. It is the one ground stretch of that road beside the hill |

Carried over, still open: the hero strip at Dhaula Kuan is twice its first area (`STEP1_DONE.md`).

## 10. Files and how to make it all again

All under `harness/design/map/`.

- This file, `roads/GREY_TEST_BRIEF.md`, `roads/ROAD_RULES.md` (section 21, points 14 to 22).
- Data: `roads/final_network.json`, `roads/drive_times.json` (with the foot routes and the boat line, `onFootAndByBoat`, and the side streets of the east loop, `eastLoopSideStreets`, P2-205), `roads/drive_lines.json` (the route of each mission leg, for the missions map; `footAndBoat` holds the foot routes and the boat line), `roads/grey_fly_places.json`. P2-205 changed only `drive_times.json`, `drive_lines.json`, the drawings and the two stage documents. Not changed in this pass: `roads/main_network.json`, `roads/edge.json`, `roads/metro.json`, `roads/frame_layers.json`, `roads/interchange_check.json`, `roads/places_check.json`, `block_sheet.json`, the twelve `roads/districts/<ID>.json`.
- Drawings: `roads/roads_final_overview.png` and the four quarters `roads/roads_final_nw.png`, `_ne`, `_sw`, `_se` (a blue square marks each hand repair, with its number); `roads/drive_times.png`. The twelve district sheets `districts/roads_<ID>.png` and their insets `districts/roads_<ID>_insets.png`, drawn from this map (draft 24).
- Tools, new in this pass: `tools/roads_stitch_fixes.mjs` (the repair table), `tools/roads_look.mjs` (a close look at one place: every piece with its id, its one-way sense, its level, and what a car cannot reach). Changed: `tools/roads_stitch.mjs` (rules 21.14 to 21.21, the checks run after the repairs), `tools/roads_times.mjs` (road kinds per trip and leg), `tools/roads_final_doc.mjs`, `tools/roads_final_draw.mjs`, `tools/world.mjs` (three play anchors). P2-205: `tools/roads_district.mjs` (DFINAL=1 draws from the final map), `tools/roads_times.mjs` (on foot and by boat, the east loop sides), `tools/build_docs.mjs` and the templates of Stages 2 and 3 (the times of section 6), `tools/stage_times_check.mjs` (new: the stage documents against section 6).
- Dashboard and history copies (1,600 px), draft 24: `roads_final_overview_v24`, `roads_final_nw_v24` and the other quarters, `roads_drive_times_v24`, `roads_interchanges_after_v24`. The stage sheets, drawn again on the final roads and not read again: `stage1_*_v12`, `stage2_district_*_v12`, `stage3_missions_v13` and `_centre_v13` (each leg as it runs now). Close looks of the repair sites: `harness/reports/mapdesign/look/`. P2-205, draft 24: `roads_<ID>_v24` and `roads_<ID>_insets_v24` for the twelve districts, `roads_drive_times_v24`.

- P2-215 (draft 24). New data: `roads/ground.json` (the ground: areas, zone rules, tracks, places, road end reasons, what a walker meets at the edge), `roads/reach_check.json` and `roads/reach_before.json` (the reach check now and on the map of draft 21), `roads/road_ends.json` (every road end with what stands at it). New tools: `tools/roads_ground.mjs` (the ground table, the one place the ground is written down), `tools/roads_reach.mjs` (the reach check, the road end check and their drawings). Changed: `tools/roads_main.mjs` (five hand-drawn roads, H011 to H015), `tools/roads_stitch.mjs` (the tracks of the ground table, rules 22.5 and 22.6), `tools/roads_stitch_fixes.mjs` (T24), `tools/roads_times.mjs` and `tools/world.mjs` (the far loop is measured to the village gate), `tools/roads_district_2c.mjs` and `_2d.mjs` (zones and junctions of SS, RL, HM, AR), `tools/design_geo.mjs` (two skyline items are places; the gap table), `tools/roads_final_draw.mjs`, `tools/roads_final_doc.mjs`, the templates of Stage 1 and `MAP_DESIGN.md`. Changed data: `roads/main_network.json`, `roads/final_network.json`, `roads/drive_times.json`, `roads/drive_lines.json`, `roads/places_check.json`, `roads/grey_fly_places.json`, `roads/districts/SS.json`, `RL.json`, `HM.json`, `AR.json`. Drawings: `roads/reach_before.png`, `roads/reach_after.png`, `roads/reach_after_car.png`, the three close sheets `roads/reach_south.png`, `reach_southwest_lutyens.png`, `reach_east.png`, the final overview and its quarters, the twelve district sheets, the Stage 1 sheets.
In this order, from the repo root (`<n>` is the draft number). The first four lines are needed only when the design files change:

```
node harness/design/map/tools/make_stage3.mjs v<n>          # block_sheet.json
node harness/design/map/tools/roads_main.mjs
node harness/design/map/tools/roads_edge.mjs <n>
node harness/design/map/tools/roads_metro.mjs <n>
node harness/design/map/tools/roads_ground.mjs               # roads/ground.json (the stitch reads the tracks from the tool itself)
node harness/design/map/tools/roads_stitch.mjs <n> --build   # the twelve districts, then the stitch
node harness/design/map/tools/roads_reach.mjs <n>            # REACH CHECK: PASS. With --before <a network file>: the same count on an older map
node harness/design/map/tools/roads_times.mjs <n>
node harness/design/map/tools/roads_check_places.mjs
node harness/design/map/tools/roads_check_interchanges.mjs <n> --after
node harness/design/map/tools/roads_draw.mjs <n>
node harness/design/map/tools/roads_final_draw.mjs <n>
for ID in PD ST CP IT KG RL SS JP RG HM AR GG; do DFINAL=1 node harness/design/map/tools/roads_district.mjs $ID <n>; done   # the district sheets from the final map
node harness/design/map/tools/make_stage1.mjs v<n> ; make_stage1b.mjs v<n> ; make_stage2.mjs v<n> ; make_stage3.mjs v<n> ; build_docs.mjs
node harness/design/map/tools/roads_final_doc.mjs
node harness/design/map/tools/stage_times_check.mjs   # 0 differences
```

## 11. Open ground, and roads across the south and the south-west (P2-215)

The owner, 2026-11-16, on the empty ground between NH-48 and Aurobindo Marg: if it is an open world, people can go there even if there is nothing to do; it can be just a forest. Then, on Lok Kalyan Marg and the Ghazipur landfill: no road ends without a visible reason, and nothing inside the edge is skyline only. The rules are `ROAD_RULES.md` section 22. No signed place moved, no mission changed, the edge did not move.

### 11.1 Before and after

Pictures: `roads/reach_before.png` and `roads/reach_after.png` (on foot), `roads/reach_after_car.png`, and three close sheets: `roads/reach_south.png`, `roads/reach_southwest_lutyens.png`, `roads/reach_east.png`. The count is over a grid of 25 m cells inside the edge: 173854 cells, 108.659 km2.

| On foot | Before (draft 21) | Now |
| --- | --- | --- |
| Reached: a road and its frontage, a walkable block, open ground | 32772 cells, 20.483 km2 (18.9%) | 64641 cells, 40.401 km2 (37.2%) |
| Open ground nobody could enter (forest, scrub, river land, parks) | **31150 cells, 19.5 km2** in 18 pieces | **0** |
| Behind a visible wall or fence | 26040 cells, 16.3 km2 | 34743 cells, 21.7 km2, each piece with its wall named |
| Behind buildings (backdrop city, the inside of blocks) | 78698 cells, 49.2 km2 | 69283 cells, 43.3 km2 |
| Water | 5194 cells | 5187 cells |
| By two-wheeler: reached | 15.638 km2 | 36.984 km2. 3.3 km2 of parks and monuments are on foot only, behind a railing or a ticket gate |
| By off-road car: reached | 12.504 km2 | 33.993 km2. The same parks, and the galis a car does not fit into (buildings) |
| Road ends | 2338, 96 with nothing standing at them | 2341, 0 with nothing |
| Skyline items inside the edge | 2 | 0 |
| Roads | 14505 pieces, 1034.891 km. Car network 455.866 km | 14541 pieces, 1053.317 km. Car network 472.104 km |

The largest pieces of open ground that nobody could enter before: green that no zone named 4.312 km2; The Central Ridge forest 3.59 km2; the forest gaps of Stage 1 2.457 km2; River land 2.158 km2; The riverfront 1.308 km2; Floodplain fields 1.223 km2; Sanjay Van 0.766 km2; Scrub and flats east of the expressway 0.705 km2; Rangpuri hill 0.651 km2; The river side 0.517 km2; the forest gaps of Stage 1 0.505 km2; the forest gaps of Stage 1 0.43 km2.

### 11.2 The five roads

All five are real roads in squeezed ground, hand-drawn in `tools/roads_main.mjs` on the lines the warp gives their map data ways (source: blended). Each is one two-way line; the lane model splits it. They join at junctions that were there.

| Id | Road | From | To | km | What it is |
| --- | --- | --- | --- | --- | --- |
| H011 | Outer Ring Road | the IIT crossing on Aurobindo Marg (-1.751, -5.145) | Munirka crossing (-3.75, -3.77) | 2.55 | A fast road of four lanes past the Rose Garden, the institute wall and the university gate. The Southern Ridge on its south side from the gate on |
| H012 | Nelson Mandela Marg | Munirka crossing | the junction under the Mehmaanpur flyover on NH-48 (-5.357, -3.632) | 2.49 | Through the ridge: forest on both sides, the Vasant Kunj malls, Rangpuri hill. Its last 1.6 km stand for the Mehrauli Mahipalpur road |
| H013 | Rao Tula Ram Marg | the junction box under the Moti Bagh flyover on the Ring Road (-3.639, -2.69) | Munirka crossing | 1.1 | An avenue between the flats of RK Puram and the houses of Vasant Vihar: drive-past city behind sector walls |
| H014 | Shanti Path | the Moti Bagh junction, east side (-3.612, -2.681) | the Panchsheel corner, where it has bent east (-3.0, -1.53) | 1.41 | The avenue of the embassies: lawns, flags, walls. Nehru Park on its east side. It passes under the ring railway (a rail bridge over the road: an add patch for the bake) |
| H015 | Mustafa Kemal Ataturk Marg | the Panchsheel corner | the stub at Safdarjung Road (-2.25, -1.84) | 0.82 | Along the north wall of the Race Course, behind the house on Lok Kalyan Marg. The stub that step 1 left now runs on to a junction |

Together 8.4 km. Junctions: **the IIT crossing** is a flat signalled crossing of four arms, with a box across the median of Aurobindo Marg (repair T24, piece SX22): the ring road west, the station road to the Hauz Khas Metro gate east. **Munirka crossing** is new: three arms. **Moti Bagh** had its flyover, its service roads and its two cross links in the map data, and no cross road: it has one now, on both sides. **Mehmaanpur**: Nelson Mandela Marg is the east arm of the junction under the flyover, where the bazaar street starts. The stitch joined the westbound carriageway of the Kemal Ataturk stub to the new road with a piece of 58 m (JN004). No new junction was made on an expressway or inside an interchange footprint. The interchange check passes 22 of 22.

### 11.3 The ground

`roads/ground.json`, made by `tools/roads_ground.mjs`. Every named piece of ground that is not a plain city street. Open: a player walks, rides and drives over it. Walled: behind a visible wall. City: buildings. The ground zones of the district files are read by the words of their type (`zoneRules`).

| Ground | Real | Kind | Before | Now | What bounds it |
| --- | --- | --- | --- | --- | --- |
| RK Puram and Munirka | RK Puram, Munirka, Ber Sarai | city | G1: backdrop city behind colony gates with guards | Drive-past city on three sides: the Ring Road, Rao Tula Ram Marg and the Outer Ring Road. Flats behind sector walls | sector walls with shut gates along Rao Tula Ram Marg, the Outer Ring Road and the Ring Road: government flats behind them |
| Vasant Vihar | Vasant Vihar | city | G1: backdrop city behind colony gates with guards | Drive-past city along Rao Tula Ram Marg and the Ring Road | colony gates with guard huts, shut; plotted houses behind their own walls |
| The diplomatic enclave | Chanakyapuri | walled | G11: compounds behind walls, no road; Shanti Path shut by a barrier | Shanti Path runs through it from the Ring Road to Kemal Ataturk Marg. The compounds stand behind their walls on both sides | embassy compound walls, 3 m, with a police post at every gate |
| Delhi Cantonment | Delhi Cantonment, Naraina | walled | G12: army land behind white walls | As before: the most believable wall in Delhi | white-painted army walls with sentry posts: "Army area, no entry" |
| Chhatarpur farm belt | Ghitorni, Sultanpur, the farms north of MG Road | walled | G5: farm belt behind high walls | As before. The pylon track runs down its west side through the forest | farmhouse walls, 3 m, with locked gates and name boards |
| Aravalli scrub | Chhatarpur, Asola, the ridge south of MG Road | open: thorn scrub and old quarry pits | G6: forest and broken ground, no way in | Open scrub from MG Road to the edge. The edge is the sanctuary wall | nothing: roads, tracks and open ground on its sides |
| Karol Bagh behind the statue |  | city | G16: backdrop city | As before | market fronts; the side lanes are gated; Pusa Road is dug up at the statue (a closed arm) |
| Sadar Bazar and Idgah hill |  | city | G17: backdrop city | As before | the rail yard wall and the bazaar fronts; lanes gated |
| East Delhi roofs |  | city | G19: backdrop city below the bund | As before | the bund: the colonies stand 4 m below the road behind a retaining wall; every lane down is gated |
| Shakarpur and Preet Vihar |  | city | G20: backdrop city | As before | colony walls behind Mother Dairy Road; lanes gated |
| South Delhi colonies |  | city | G7 and G8: backdrop city | As before | the railway embankment, the nallah wall and colony gates |
| Yamuna khadar | the floodplain of the Yamuna, both banks, from the ISBT bridge to the Nizamuddin bridge | open: floodplain: fields, reeds, sand bars, the bund and the ghats | G19, G21 and river land: seen from the bund and the Ring Road, never entered | Open river land on both banks. The ghat lanes, the bund road, the Khadar tracks and the old bund track lead into it. The memorial lawns keep their railings | nothing: roads, tracks and open ground on its sides |
| The Southern Ridge | the university ridge and the South-Central Ridge up to Sanjay Van | open: ridge forest: red rock, keekar and thorn scrub | G2: ridge forest behind the university wall and a forest fence. No road in | Open forest between the Outer Ring Road, Nelson Mandela Marg and Sanjay Van. Walk, ride and drive it off-road. The ridge track crosses it, the rocks track runs down to the Sanjay Van tracks | nothing: roads, tracks and open ground on its sides |
| Aravalli Biodiversity Park | the Aravalli Biodiversity Park at Vasant Vihar: old mining pits gone back to scrub | open: scrub, grass and quarry pits | G2 and G3: forest with no way in; the malls a skyline | Open scrub west of Nelson Mandela Marg, with the quarry track round the old pit | nothing: roads, tracks and open ground on its sides |
| Shankar Vihar | Shankar Vihar, army quarters | walled | G1: backdrop | As before: behind its wall. Nelson Mandela Marg passes its south corner | the white wall of the army quarters, with a sentry gate on NH-48 |
| Rangpuri hill | Rangpuri pahari, east of NH-48 | open: ridge scrub and rock | G4: ridge scrub and farmhouse walls behind the highway barrier | Open scrub on both sides of Nelson Mandela Marg. Planes on final approach pass low over it. The pylon track starts here | nothing: roads, tracks and open ground on its sides |
| Rangpuri forest | the protected forest strip between Rangpuri and Ghitorni | open: forest under a pylon line | G4 and G5: forest and farm walls, no way in | Open forest, 2 km long. The pylon track runs through it from Nelson Mandela Marg to MG Road | nothing: roads, tracks and open ground on its sides |
| Vasant Kunj malls | the three malls at the south end of Nelson Mandela Marg | city | G3: skyline only, mall lights above the trees, no road | A real place on Nelson Mandela Marg: three lit boxes with a forecourt lane. Drive-past, with a plaza to stand in | the mall buildings. Their forecourt lane, drop-off bays and plaza are open |
| Deer Park and the Rose Garden | Deer Park, the District Park and the Rose Garden at Hauz Khas | open: a wooded park (on foot) | behind its wall | A park a walker enters by its gates: from the village road, the tank walk and the Outer Ring Road | a park railing with turnstile gates: a walker goes in, a two-wheeler and a car do not |
| Nehru Park | Nehru Park, Chanakyapuri | open: a park (on foot) | G11: behind the embassy walls | A park with its gate on Shanti Path, open on foot | a park railing with turnstile gates: a walker goes in, a two-wheeler and a car do not |
| The memorial lawns | Raj Ghat, Shanti Van, Vijay Ghat | open: memorial lawns (on foot) | seen from the Ring Road | On foot, by the memorial gates | a park railing with turnstile gates: a walker goes in, a two-wheeler and a car do not |
| Ghazipur landfill | the Ghazipur landfill: a garbage hill of 65 m by NH-9 | open: a garbage hill: grey slopes, smoke, kites, haul roads | G19: skyline only ("the landfill hill") | A real place. A haul road climbs it from the weighbridge gate on Mother Dairy Road to the top. Walk it, ride it, drive it. A dark place with its own look | nothing: roads, tracks and open ground on its sides |
| Chhatarpur farms, the south tip | the farms round the Chhatarpur temples | walled | G6: scrub and farm lanes that end at locked gates | As before | farm walls with locked gates; the temple spires stand beyond the edge |
| The house on Lok Kalyan Marg | the Prime Minister's residence, 7 Lok Kalyan Marg | walled | G22: bungalows behind hedges. Lok Kalyan Marg stopped 280 m in with nothing at its end | Lok Kalyan Marg ends at the crash gates, as the real road does. Kemal Ataturk Marg passes behind the compound | a 4 m wall with wire and watch towers; steel crash gates of the guard force across Lok Kalyan Marg |
| Safdarjung airfield | Safdarjung Airport | walled | G10: open land behind a long wall | As before | the airfield wall along Aurobindo Marg, with a guarded gate |

District zones that changed kind: the Central Ridge forest (it was walkable for 50 m from the road, it is open to the boundary wall now), Sanjay Van, the floodplain zones of Jamna paar, ITO, Purani Dilli and Kashmere Gate, Rangpuri hill of the Airport road sheet (now the approach lights field behind its fence; the open hill is east of NH-48), the scrub east of the expressway (army quarters behind a white wall, as the map data has it). Parks and gardens (Lodhi Garden, the tomb gardens, Talkatora, the Deer Park, Nehru Park, the memorial lawns) are open on foot behind a railing with gates.

### 11.4 The tracks

Pieces of `final_network.json` with `src: "ground track"`, drawn by the ground table through the stitch. Each is an add patch for the bake.

| Id | Track | Pattern | m | Who may use it | What it is |
| --- | --- | --- | --- | --- | --- |
| GT01 | Ridge track | forest track | 1111 | all vehicles, slow | From the university gate on the Outer Ring Road over the crest of the ridge to Nelson Mandela Marg, 1.1 km: one lane of broken tar and red dirt, a forest gate with a boom left open at each end. No lights |
| GT02 | Rocks track | forest track | 859 | all vehicles, slow | From the ridge track south past the Parthasarathy Rocks, down through the forest to the pond where the Sanjay Van track ends (HM-T1). The two forests are one: a walker, a scooter or a jeep goes from the ring road to Amrai Lane without touching tar |
| GT03 | Quarry track | dirt track | 1501 | all vehicles, slow | A loop of 1.3 km through the scrub of the old mining pits: red walls, green water in the deepest pit, nilgai at dusk |
| GT04 | Pylon track | dirt track | 2063 | all vehicles, slow | The service track of the power line: 2.1 km of dirt between the forest and the farm walls, from Rangpuri hill to MG Road. Tankers and tractors use it. Dust by day, no light by night |
| GT05 | Mall row | mall lane | 367 | all vehicles, slow | The forecourt lane of the three malls: drop-off bays, a taxi rank, the ramp mouths of the car parks (barred), a plaza with steps. It leaves Nelson Mandela Marg and comes back to it |
| GT07 | Landfill haul road | dirt track | 1747 | all vehicles, slow | From the weighbridge gate round the hill and up to the top, 1.9 km: packed garbage and rubble, truck ruts, gas vents burning. A spiral, 65 m of climb at 4 to 7%. Garbage trucks crawl up it all day |
| GT08 | Old bund track | farm track | 2243 | auto, two-wheeler, tractor, jeep | The old bund road, left to the farmers: 1.9 km of dirt from the last lane of Laxmi Nagar south under the railway and round to the temple wall. Fields on the river side, a wood on the other |

The older tracks stay: the Sanjay Van tracks (HM-T1, HM-T2), the park track at Mehrauli, the Khadar tracks, the forest tracks of the Ridge. The rocks track ends where HM-T1 ended at the pond: that dead end is a junction now.

### 11.5 The few things here and there

| Place | At | What |
| --- | --- | --- |
| Munirka crossing | -3.75, -3.77 | where the Outer Ring Road, Rao Tula Ram Marg and Nelson Mandela Marg meet: a signal, a bus stand, the market wall of the village |
| The university gate | -3.26, -4.44 | the north gate of the university on the Outer Ring Road: tea stalls open all night, posters on every wall. The ridge track starts beside it |
| Parthasarathy Rocks | -3.68, -4.84 | a bare rock outcrop above the trees, the highest point of the ridge: the city lights all round, planes on approach to the west |
| The roofless lodge | -3.84, -4.52 | a small hunting lodge of rubble stone beside the ridge track, its dome fallen in: three arches, bats, a fire ring of bricks |
| The blue pond | -4.22, -4.14 | a rain pond in a hollow of the ridge by Nelson Mandela Marg: reeds, egrets, a broken pump house |
| The old quarry pit | -4.42, -3.82 | a mining pit 30 m deep in the Biodiversity Park: red rock walls, green water, a goat path down |
| Vasant Kunj malls (was: Vasant Kunj mall lights (skyline)) | -4.42, -4.56 | three malls in a row on Nelson Mandela Marg: lit glass boxes, a forecourt lane, a plaza. A night landmark you can now drive up to |
| The pylon line | -5.2, -5.5 | the middle of the pylon track: steel towers marching south through the forest, farm walls on the east |
| Ghazipur landfill, the top (was: Ghazipur landfill (skyline)) | 4.52, 0.6 | the flat top of the garbage hill, 65 m up: kites and smoke, rag pickers, trucks tipping. The east of the city lies below |
| The weighbridge gate | 4.8, 0.87 | the landfill gate on Mother Dairy Road: a weighbridge, a queue of garbage trucks, the fish and poultry market across the road |
| Akshardham gate | 4.312, -0.105 | the end of the temple road: security sheds, a car park, the gate in the sandstone wall. The temple stands behind its wall |
| The temple back gate | 3.9, -0.24 | where the old bund track ends at the west wall of the temple grounds: a locked service gate and a tea stall |
| The gate on Lok Kalyan Marg | -2.567, -1.566 | steel crash gates of the guard force across the road, a watch tower, sandbag posts, a turning loop in front. The road beyond is shut for good |
| The Panchsheel corner | -3, -1.53 | where Shanti Path, bending east, becomes Kemal Ataturk Marg: a hotel tower, a flower stall, the first wall of the Race Course |
| Moti Bagh crossing | -3.626, -2.686 | under the Ring Road flyover: Shanti Path arrives from the embassies, Rao Tula Ram Marg leaves for Munirka |
| Nehru Park | -3.1, -2.02 | lawns and old trees on Shanti Path: morning walkers, a concert stage |
| The Race Course gate | -2.62, -1.79 | the members' gate of the Race Course on Kemal Ataturk Marg: white posts, a guard, the stands beyond the wall |
| The IIT crossing | -1.744, -5.145 | where the Outer Ring Road leaves Aurobindo Marg west and the station road leaves east to the Hauz Khas Metro gate |

### 11.6 Road ends

`roads/road_ends.json` lists all 2341. A road end is a node where a road a player can use stops: a dead end, a shut piece at a junction (a backdrop lane, a mission set, a closed deck), or a turn-back where the two carriageways of a divided road meet. By what stands there: dead end: door, court or forecourt 295; a shut piece at a junction: gate 4; a shut piece at a junction: closure 2000; dead end: gate 7; dead end: forecourt and works wall 1; dead end: closure 20; a shut piece at a junction: closed arm 4; dead end: exit 6; dead end: closed arm 2; a turn-back: the two carriageways meet and the road stops: security gate 1; a turn-back: the two carriageways meet and the road stops: forecourt 1.

- (-2.567, -1.566) the crash gates of the guard force on Lok Kalyan Marg: steel gates, a watch tower, a 4 m wall with wire on both sides. Real. The two carriageways meet in a turning loop before them.
- (-5.782, -3.147) the end of the hotel avenue of Udaan City: the porch of the last hotel and a turning loop round a fountain. The airport wall stands behind the hotel.
- (-1.25, -5.262) the Hauz Khas Metro gate: an auto rank and a bus bay. The ring road beyond is shut by the hoarding of the Metro works, wall to wall.
- 101 mouths of shut pieces had no closure of their own after the stitch moved junctions: each has one now (rule 22.6; `repairs.closuresAtMouthsThatHadNone`).
- Every one of the 2199 closures carries `barrier`: what spans the mouth from wall to wall and stops a walker (rule 22.5). A boom stands with a wicket gate in a railing; a handcart stands in front of a kucha gate.

### 11.7 What is not reached, and why

`roads/reach_check.json` `exceptions` lists every piece. On foot: 101 pieces. The largest behind a wall or a fence: Airside 7.755 km2; Sadar Bazar and Idgah hill 1.531 km2; Chhatarpur farm belt 1.336 km2; RK Puram and Munirka 1.214 km2; The diplomatic enclave 0.924 km2; South Extension, behind walls 0.919 km2; Shankar Vihar 0.861 km2; Vasant Vihar 0.849 km2; New Delhi station and the yards 0.767 km2; Cantonment, behind its white wall 0.748 km2; The golf course 0.745 km2; The President's Estate 0.745 km2. Behind buildings: 43.3 km2, of it 15.01 km2 is the inside of city blocks between their streets and the rest is backdrop city behind its gates, zone by zone. Pockets of green under 10 ha inside a block: 0.163 km2.

### 11.8 Drive times

Measured again on this map (section 6 carries the new numbers). Of the 23 timed trips 21 are the same to the minute, by every vehicle: none of them runs through the south. Two car trips that end at Hauz Khas are measured to the village gate on the Hauz Khas road now, where a car stops (`hk_gate`): Khan Market to Hauz Khas 4.3 min (it was 4), Hauz Khas to Qutub 2.9 min (it was 3.1). Before, the car was sent to the nearest road it may use, and with the Outer Ring Road in the map that point lies across the park. By auto and by two-wheeler both trips are unchanged. Of the 73 mission legs one changed: M21 leg 1, Sonu's run from the dhaba, 5.1 to 4.6 min, now under its limit. The Airport loop went from 17.66 km and 13.5 min to 9.51 km and 7.2 min (design: about 8 km): the east side of the Mehmaanpur junction has a road now, so the car no longer goes round by the expressway. The far loop is 23.91 km and 20.2 min (it was 22.37 and 19.8), with the airport 23.9 min (it was 23.5): it is measured to the village gate on the Hauz Khas road now, because the village chowk is as near to the Outer Ring Road as to its own road. End to end is unchanged.

New drives the map now has, for the grey test: Aurobindo Marg to NH-48 across the south by the Outer Ring Road and Nelson Mandela Marg; Safdarjung Road to the airport by Kemal Ataturk Marg, Shanti Path, Rao Tula Ram Marg and Nelson Mandela Marg; MG Road to Nelson Mandela Marg off-road by the pylon track; the ring road to Amrai Lane through the two forests.

### 11.9 Three faults the frame bake of the grey test found

The grey test core baked the frame from this map and reported three faults of the data. They were in drafts 21 and 22 too. Each is mended in the repair table (`tools/roads_stitch_fixes.mjs`), and the checks ran again.

| Fault | What it was | Repair |
| --- | --- | --- |
| R0262, the Moti Bagh flyover, starts in the air | The Ring Road carriageway toward AIIMS ends 29 m before its deck in the map data. Those 29 m were the first metres of the slip road, a street. The deck had no road of its own leading onto it | T25: the 29 m are the Ring Road (two pieces of R0104, class primary). The slip leaves at the foot of the deck |
| The Jangpura flyover decks R1284 and R1286 have a 9 m gap | The edge cuts the flyover of Mathura Road 180 m after it leaves the ground. Its two decks ended in the air on the edge line, at exit X2 | T26: the six deck pieces are on the ground inside the map (level 0, no structure). The road reaches the booths of the Badarpur post as two carriageways, and the flyover rises beyond them in the backdrop. A backdrop colony lane that passed under the decks meets each carriageway at a junction with a gate. Exit X2 now stands on the end of Mathura Road (it had landed on a junction of the Bhogal road) |
| R0566 crosses H006 on the Bhogal road with no node | The two crossed 2 m from a node of each. The crossing check passes over a crossing within 3 m of an end | T27: one junction at (2.309, -3.32) |

After the three repairs: 0 loose ends, 0 crossings at one level, 0 km of open one-way traps. The one-way roads that run to or from an exit or a closed arm are 6.071 km (they were 6.192): the two ends of Mathura Road at the booths are 24 and 22 m now.

### 11.9b Road surfaces stacked too close (grey test core, attempt 3, draft 24)

The frame bake checks that no two road surfaces lie 0.5 to 4 m over each other (rule 21.24): a car on the lower one drives into the upper one. On draft 23 it found nine pairs at five places, and the grey drive stopped on the first. Each is a fault of this map, mended in the repair table. The bake of draft 24 finds none, and the check is a gate of every bake now.

| Place | What it was | Repair |
| --- | --- | --- |
| T28: Kashmere Gate: the ISBT flyover comes down to Nityanand Marg on two ramps | The two carriageways of the flyover toward the ISBT bridge were one piece each at level 1, 543 and 551 m long, and each ended at a ground junction of Nityanand Marg (the fork at (-0.124, 6.244), the median crossing MX011 and the node at (-0.118, 6.232)). A level 1 piece that ends at a ground junction has no ramp: the bake lifted both junctions 2.4 and 1.7 m over the road beside them, and a car on Nityanand Marg drove into the lifted surface | cut at (-0.009, 6.279); cut at (-0.003, 6.266); set f77617224.0; set f77617224.0; set f70214108.0; set f70214108.0 |
| T29: Terminal 3: the departures ramp starts at its own foot, beside the arrivals road | The district drew the fork AR-F1 to the foot of the departures ramp at (-6.81, -3.548), 13 m south of the arrivals road. The ramp of the map data starts on the arrivals road itself, so the fork was snapped onto that node: 70 m of double road, and a ramp that left the arrivals road at 1.6 degrees and lay over it for 250 m while it climbed to the deck | end of f188128802.0 moved 13 m; end of AR-F1 moved 13 m |
| T30: Exit X4: the flyover ramp beside the Ring Road is a two-lane ramp | North of the ISBT the ramp to the flyover beyond the edge leaves the Ring Road and climbs beside it, 12 to 14 m from its centre line. Both were 14 m wide by class default, so the ramp lay 1.6 m over the Ring Road while it was 3 m above it | set f36807195.0; set f1272950578.0 |
| T31: AIIMS: the slip to Aurobindo Marg leaves the Ring Road clear of the flyover approach | The westbound Ring Road forks at (-1.333, -3.731): the carriageway climbs to the AIIMS flyover, the slip stays on the ground. The slip ran 6.9 m from the centre line of the carriageway for 200 m, inside its width, while the carriageway was already 2.7 m up on its approach | set R1242 |
| T32: AIIMS: the ramp down from the flyover stands clear of Aurobindo Marg | The ramp from the flyover (R1501) comes down beside the northbound carriageway of Aurobindo Marg and reaches the ground along R1502. The carriageway is four lanes wide there (the merge of the Ring Road slip), and the ramp, still 3.9 m up, lay 1 m over its edge | end of R1501 moved 3 m; set R1502 |
| T33: Mother Dairy Road junction: no slip up to the bridge end; the service road is the way onto NH-9 westbound | T20 drew a slip of 14 m (SX20) from the junction box to the node where the westbound bridge of NH-9 ends. That bridge is 40 m long and stands 5 m over the junction: the node is in the air, and the bake made one junction surface of the box on the ground and the carriageway above it | removed SX20 (14 m); set R0707; set R1764 |

Rule 21.23 came with it: a piece of another level begins at a joint of its own road, not at a ground junction. 19 junctions of two levels are left, each listed; 0 are new. None of them builds a stacked surface, but they are not all clean: at the two ends of the Mehmaanpur decks (T05) the lane paths leave the junction surface, so the grey drive takes the slips there. Each needs a ramp piece like T28. Still open as well: the south-east deck of the Moti Bagh flyover (R0262). T25 gave it its road, but the slip beside it lies under the deck for 84 m, so the deck cannot come down to the junction: the bake lists its start as a floating end. It needs the slip drawn clear of the deck.

Side effects of the six repairs, by the rules: the service road at the Mother Dairy Road junction is the way onto NH-9 westbound (the 245 m of bridge landing before the merge carry only the traffic of the border: the by-design one-way length rose by 0.245 km); one median link of Pandit Pant Marg was opened 33 m south of the one opened before (the same repair, another piece of equal cost); the trip AIIMS to Dhaula Kuan starts on the moved slip now, which is 3 m nearer the AIIMS anchor than the colony lane it started on (the anchor is 205 m from any road): 6.28 km for 5.12, the same 4.8 min by car, 5.9 for 5.3 by two-wheeler, 7.7 for 7.0 by auto, and the two far loops are 0.1 min longer. No mission leg changed.

### 11.10 Limits

- The grid is 25 m. A wall line thinner than a cell is not seen by it: a walled piece of ground is an area, not a line. Slivers under 0.4 ha at a wall line are counted with the wall.
- A railway on the ground is not a wall in this check. A walker steps over the rails. Where a track or a road crosses one, the heights decide in the grey test: the old bund track passes under the railway east of the river, Shanti Path under the ring railway.
- An expressway and a raised deck are sealed: the check lets nothing leave them but at a junction. NH-48 and NH-9 have a noise wall or a crash wall with a fence on both sides.
- Heights are not here. The landfill is 65 m high in the design; the haul road is drawn for 4 to 7%. The elevation solve sets it.
- The frontage of a road is taken as 20 m beyond its edge. Inside the pilot the bake decides what a door or a shop front is.
