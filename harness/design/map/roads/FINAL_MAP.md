# Kalesh: the final road map

Task P2-186, step 3 (the stitch), second pass. Made 2026-11-16, draft 21. Design data and drawings only: no game code, no bake, no tile was changed. The pilot bake this was checked against: 05c52eb0ac566f (one ground model; its 2D graph is the base inside the pilot).

**P2-205, the leftovers before the sign-off (drawings and times draft 22).** The twelve district sheets and their insets are drawn again from this map (section 8, item 7). The foot routes of M30, M47 and M48 and the boat line of M52 are timed (section 6). `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` carry the times of section 6. The side streets of the east loop are recorded (section 5, D5). No road, no edge stretch and no place changed: `final_network.json` is the same file.

Rules: `ROAD_RULES.md` (section 21; points 14 to 22 are new in this pass). The runs before: `STEP1_DONE.md`, `districts/PD_NOTES.md`, `2B_NOTES.md`, `2C_NOTES.md`, `2D_NOTES.md`. Draft 20 of this file (the first stitch pass) is in git history.

**Read this first.** The first stitch pass put the pilot, the main network and the twelve districts into one network and listed what was broken. This pass closed that list. Every row of the check table passes. The largest cause was one nobody had looked for: the district outlines do not tile the map, so 148 pieces of road (20.568 km) that lay between two outlines were in no district file at all, the Ring Road south of Pragati Maidan among them. They are back. 23 repairs were made by hand, each with its reason (section 4). Two drive-time targets are still missed by a little and are not road defects (section 6). Six things are for the owner to look at (section 9). The map is ready to build the grey drivable test from.

## 1. What the map is

|  | Number |
| --- | --- |
| The edge | 52.6 km round, 108.6 km2, 18 stretches, each formed by something real. 4 exits, 13 closed arms (11 of the edge plan, the barrage road, Sham Nath Marg at the Civil Lines wall), 7 turn-backs of the edge plan and one found by the stitch (Lala Lajpat Rai Path) |
| Pieces of road | 14505 between 11142 junctions, 1034.891 km. Read from the twelve district builds: 14694 pieces, 1105.897 km; 965 copies of a piece held by two districts were dropped |
| By status | open in a walkable block 211.463 km, drive-through 360.032 km, backdrop lanes shut at their mouths 439.711 km, mission sets 16.65 km, closed decks 7.035 km |
| By source | baked pilot 469.04 km, main network 266.072 km, minor streets of the frame data 274.32 km, drawn by the district tables 19.634 km, added lanes 0.182 km, U-turn gaps and median crossings 0.62 km, drawn by the stitch 4.426 km, join pieces 0.598 km |
| A player can use, by speed kind | express 18.54 km, fast 95.668 km, avenue 12.079 km, city 193.84 km, street 97.673 km, lane 153.694 km |
| A player can use, by district | PD 56.466, ST 41.498, CP 42.137, IT 71.489, KG 37.025, RL 106.823, SS 69.523, JP 52.71, RG 24.157, HM 16.168, AR 28.84, GG 24.658 km |
| Levels | 54.424 km raised, 14.082 km below ground. One-way: 373.849 km of what a player can use |
| Networks | car 455.866 km, auto 505.032 km, two-wheeler 566.983 km, on foot 557.432 km |
| Metro | 7 lines, 31 stations of the design. Yellow Line 14.437 km underground and 5.251 km on its viaduct |
| Rail | 55.45 km outside the pilot |
| For the frame bake | 151 add patches (added lane and court 6, U-turn gap 2, gateway arch 2, foot layer 23, drawn street 59, drawn ramp 9, drawn carriageway 1, drawn deck 2, drawn slip 7, drawn arc of a roundabout 1, drawn join 1, median crossing at a junction 20, carriageway of the map data put back 1, U-turn gap (median crossing) 17), 2098 side closures at lane mouths, 95 gates, 40 foot layers, 2 level crossings, 10 listed exceptions to the ways-in rule |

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
| The pilot joins, both ways | within 4 m, and no baked end without its road | 66 joins within 4 m. 21 baked or core ends at the pilot outline had no road beyond | 66 joins, worst gap 4 m. Baked ends with no road beyond: **0**. 148 pieces no district held were put back, 2 ends moved onto their way on (worst 29 m), 6 join pieces, 18 stub pieces cut back to a junction with a closure | yes |
| Loose road ends, main network alone | 0 | 0 | 0 | yes |
| Loose road ends, the whole map | 0 | 35 | **0**. 24 main road or street ends have a reason (a door or a gate 2, an exit 16, a walkable block 2, a closed arm 3, a side closure 1). Lanes: 317 end at a listed door, gate or closure, 0 in nothing | yes |
| Every edge end is an exit or a listed arm | 0 others | 6 pieces passed the edge line: 3 ramps of exit X4, 3 pieces of two streets at Civil Lines | 3 pieces pass the line, all 3 the ramps of exit X4 at the naka (13 to 31 m: the booths stand on the line). Others: **0**. Sham Nath Marg and Gujrati Samaj Marg end at junctions inside | yes |
| Same-level crossings with no junction | 0 | 17 (15 between pieces a player can use) | **0** | yes |
| Interchange failures | 0, or recorded | 22 found, 22 pass | 22 found, 22 pass, 0 fail (the check reads the main network, which this pass did not change; the slips this pass drew are in section 4) | yes |
| Folds | 0 | 0 | 0 | yes |
| Tight curves | 15 or fewer | 15 | 15 in the main network, as before. The pieces drawn in this pass add none: least radius 182 m (the arc of the Teen Murti roundabout is 43 m, on the circle of the roundabout) | yes |
| Every place reached | all | all | Landmarks 36 of 36, blocks 82 of 82, names 64 of 64, Metro gates 27 of 27, rail stations 3 of 3, level crossings 2 of 2, structures 11 of 11, exits 4 of 4, closed arms 11 of 11. District files: 432 places listed, 0 not reached | yes |
| One network for each vehicle | 1 part each | car 1, auto 1, two-wheeler 1 | Car 1 part, auto 1, two-wheeler 1. On foot 9 parts: the airport road ground (17.7 km) is reached only by the expressway, the Metro or a vehicle, by design; the rest is 1393 m of galis and of median gaps on roads nobody walks | yes |
| One-way sense: every road can be reached and left | 0 km, but the designed exits and closed arms | 18.641 km in 36 places open (car) | Car **0 km in 0 places** open. Auto 0 km, two-wheeler 0 km. By design 6.192 km in 18 places: the carriageways that run to and from the four exits and the closed arms (section 8, item 1). The river loop north and the east loop both have a way round | yes |
| District lines: class, level, one-way | 0 mismatches | 0 | 305 junctions where two districts meet, 0 mismatches | yes |
| District lines: no double road | 0 | 5 overlaps, 285 m (MG Road at Mehrauli 239 m) | **0** | yes |
| District lines: no gap | 0 | 56 of 213 streets marked "runs on" found no other half | **0**. Of the 213 marked: 101 meet their other half, 112 end at an exit, an arm, a closure or a gate, or were joined, cut back or shut (each in `repairs`) | yes |
| Metro M1 to M5 | pass | pass | Pass. `metro.json` was not changed. Yellow Line portal at -2.935, -5.953 | yes |

Every row passes. What is by design or an exception with its reason is in section 8.

## 3. The stitch at the district lines

- **One copy of each piece.** A piece near a district line is held by two districts, often cut at different junctions. Every piece was cut wherever any district cut it (164 cuts), then the copy of the district that owns the ground was kept.
- **Where the copies disagree, the copy that can be used wins.** A district sees only its own ground. A piece near its line that hangs on the next district's roads looks like an island to it, and it shuts the piece. 112 copies disagreed on status; for 35 pieces (2.93 km) the usable copy won. 212 pieces that the owning district had cut stay cut.
- **17 pieces (3.109 km) lie in one district's ground and are held only by its neighbour.** They are kept, marked `groundOf` in the data.
- **The Gurugram line moved 250 m north**, so the Border Naka tile lies in Gurugram (`tools/design_geo.mjs`).
- **Bake change seen.** The pilot graph of bake 05c52eb0ac566f holds a few pieces the batches did not see (Bhagwan Das Road, Ashoka Road in two halves). The Connaught Place, ITO and Raisina files were made again. Their check numbers are the same.

## 4. What the stitch mended

All of it is in `final_network.json` `repairs`, piece by piece. The rules are `ROAD_RULES.md` section 21. Rules first, then the table of hand repairs.

### By rule, in this pass

| Rule | Count | What it does |
| --- | --- | --- |
| 21.14 The main network and the baked graph are whole | 148 pieces, 20.568 km | A district takes the roads of its own outline, and the outlines leave gaps: between the pilot and the Nizamuddin bridge, at Patel Chowk, north of Lala Lajpat Rai Path, along the Ring Road at Raj Ghat. A pilot district without the third source took no main road outside the pilot at all. Every road of `main_network.json` and every baked piece that no district held is put back as it is, unless a kept piece already lies on it. By district: IT 8.03 km, RL 3.71 km, CP 0.68 km, JP 3.54 km, KG 1.98 km, SS 0.22 km, RG 0.85 km, ST 0.75 km, PD 0.80 km. The Ring Road from Pragati Maidan to the Nizamuddin bridge (2.6 km each way) and the Bhairon Marg junction were the largest |
| 21.19 The shut middle of a street is opened | 27 pieces, 1.566 km | A street whose two ends are open and whose middle a district had shut as an island: IT: Ansari Road; KG: Qutab Road; RG: Sardar Patel Marg; KG: Bahadurgarh Road |
| 21.16 No crossing at one level | 14 | Where a line of the design crosses another piece at ground level the two meet at a junction. Where the crossing is within 25 m of the loose end of the line, the mouth moves onto the junction. Patri Wali Basti and gali (-1.316, 4.106); The fight yard and Ram Nagar Street (-1.298, 3.695); Kashti Ghat and lane (1.091, 5.538); MG Road and Cyber City road (-6.567, -6.739); Mathura Road and Bhogal road (2.028, -3.195); service lane and ramp (2.804, -2.668); service lane and ramp (2.807, -2.677); Bhogal road and Bhogal road (2.297, -3.318); Mathura Road and Bhogal road (2.063, -3.225); colony road and ramp (-5.355, -3.478); colony road and ramp (-5.386, -3.471); Airport road and Perimeter road (-6.05, -3.579); Patri Wali Basti and w38235475.1 (-1.327, 4.106); Kashti Ghat and w77617167.0 (1.092, 5.537) |
| 21.7 Two nodes a few metres apart are one junction | 1 | Aurobindo Marg at -2.202, -6.091: 5 m |
| 21.20 A stub is cut back to its last junction | 18 pieces, 1.039 km | A street end that touches nothing, 150 m or less from its last junction: a baked piece is shut at its mouth (backdrop), a frame piece is removed, and a side closure stands at the junction. ST DBG Road; ST Idgah Road; ST Ramakrishna Ashram Marg; ST Dayanand Anglo Vedic Aram Bagh Road; KG Nityanand Marg; KG Boulevard Road; KG (unnamed street); RL Sansad Marg; ST Maharaj Agarsen Road; KG Bahadurgarh Road |
| 21.4 Median crossings (the rule of the first pass) | 33, of them 16 at a junction that is there. It was 107 | Fewer are needed now that the roads run through. None is made at the booths of an exit. Where a crossover piece is already there it is made two-way and no second piece is laid on it (2) |
| 21.17 A short dead end is two-way | 6 pieces, 0.656 km | A one-way road that ends at a door, a closure or a block, 300 m or less from its last junction: Brigadier Hoshiar Singh Marg; (unnamed street); Udaan City road |
| 21.18 What still cannot be reached or left is not a road | 16 pieces, 2.353 km | The stubs of roads the map does not have. RG Ring Road 925 m; RG (unnamed ramp) 710 m; PD Ring Road 373 m; SS (unnamed street) 85 m; JP (unnamed ramp) 56 m; KG Nityanand Marg 54 m; ST (unnamed main road) 45 m; JP (unnamed main road) 41 m; KG (unnamed street) 35 m; ST DBG Road 29 m. The largest is the Ring Road arm north-west of Dhaula Kuan with its ramps, which step 1 had decided to remove. The baked ones stay as backdrop |
| 21.21 A lane that ends at a district line ends at a gate | 12 | The 12 lanes of the first pass that ended in nothing |
| 21.5 Two-way at walking pace | 807 lanes, 48.756 km; 32 pieces no car may use | As in the first pass. New: a street that no car may use is two-way for the vehicles that may |
| Opened and closed for a vehicle (first pass) | opened 38 pieces, 2.181 km; lanes a car may use 8; streets no car can reach 10 | Unchanged rules. What a car may use, an auto and a two-wheeler may use too (it mended two traps of the auto network) |

### By hand: the repair table (`tools/roads_stitch_fixes.mjs`)

| # | Repair | What was done | Why |
| --- | --- | --- | --- |
| T01 | Ring Road southbound, the bridge head to Sarai Kale Khan (2.71, -2.11) | drawn: SX01 283 m. changed: R0721 (status). junctions: 1 | Step 1 had no southbound carriageway for 290 m between the foot of the bridge head (2.670, -1.974) and Sarai Kale Khan (2.750, -2.245): the Ring Road did not run through. The northbound side is the Nizamuddin Road flyover above it. The piece is drawn at ground level under the east edge of that flyover. R0721, the foot of the southbound flyover, was shut by the district as a stub: it is the way on, and it is opened |
| T02 | The Barapullah elevated road, its east end to Sarai Kale Khan (2.2, -2.82) | drawn: SX02 1135 m, SX03 152 m, SX04 84 m, SX05 85 m, SX06 151 m, SX07 1256 m | The signed sketch runs the Barapullah from Sarai Kale Khan to INA. Step 1 cut it back to its last junction at Nizamuddin (1.517, -2.871): both decks ended in the air and the westbound deck had no way in. The real viaduct runs on along the nallah and lands on the Ring Road 400 m beyond the map edge. So the decks follow the real line as far as x 1.97, then leave it and cross the Nizamuddin yard to land at the Sarai Kale Khan junction (2.845, -2.655), where the Bhogal road and the Ring Road meet. 1.14 km of deck eastbound and 1.26 km westbound, 10 m up, and a ramp of 235 m down to the junction on each. The first 450 m follow the real viaduct. East of x 1.97 the line is invented |
| T03 | Nizamuddin bridge head: the turn from the bridge onto the Ring Road north (2.56, -1.61) | drawn: SX08 30 m | The northbound ground carriageway (R0786) started at a node nothing reached. Traffic that comes off the bridge westbound arrives 30 m east of it and could only turn south |
| T04 | Teen Murti roundabout: its missing arc (-3.01, -0.93) | drawn: SX09 123 m | The roundabout was three quarters of a circle: the arc from Teen Murti Marg round to Mother Teresa Crescent was cut in step 1 with the arms that hung on it. Teen Murti Marg ran into the circle and could not leave it. The arc is drawn on the circle of the other three quarters (radius 43 m) |
| T05 | Mehmaanpur: the flyover lifted off the junction, and its four slips (-5.43, -3.62) | drawn: SX10 92 m, SX11 134 m, SX12 186 m, SX13 101 m. ends moved: R0608b by 6 m, R2076 by 6 m | Step 2a decided a plain flyover over the Airport road junction with its slips. The southbound deck was tied to the ground junction at one node (a stitch piece of step 1 made a junction), and no slip was drawn: a car on the Airport road could reach NH-48 only through the deck. The deck now runs straight over the junction, 6 m west of the node. Four slips at the nodes where the deck begins and ends: off and on for each direction |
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

Drawn in all: 4.426 km in 25 pieces. Each is an add patch for the frame bake.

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
| 2d: the three Gurugram legs retimed | Yes | M12 courier pursuit 1.25 km, 1.4 min (design 1.1, 0.9). M23 to the yard 2.44 km, 2.8 min (0.8, 0.6). M23 the chase 2.67 km, 2.6 min (1.2, 1.0). All under their limits. The places are kept | Nothing to reverse: the numbers are measured |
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
| C13 | The world anchors of the Gurugram places | Yes, as play anchors | `tools/world.mjs` `PLAY`: 22 places (border, tower9, hub, sector99, mallmile, t3, apron, MAH, WED, farmhouse, seva, hkv, home, market_w, bela, gymkhana, bungalow, malcha, ridge_mid, jln, ina, malcha_x). The warp anchors are not moved |
| D5 | The east loop side closures | Recorded (P2-205): none is needed now | The loop runs on 66 pieces (6.56 km) through 69 junctions. 37 other pieces meet it there: 27 drive-through (the other carriageways, ramps, NH-9, Mother Dairy Road, two streets) and 10 open (the lanes of Laxmi Nagar, where the loop starts). None is a backdrop lane, so no lane mouth on the loop is left without a closure. The east loop has no side streets of its own in the data: its closures come with its beats, when a beat adds a lane or a gate. `drive_times.json` `eastLoopSideStreets` lists each piece |

## 6. Drive times

Measured on `final_network.json` with the one-way sense, by `tools/roads_times.mjs`. Average speeds in traffic by road kind (`STAGE3_PLAY.md`). "Design" is the number of `STAGE3_PLAY.md`, which ignored one-way rules. "Before" is the first stitch pass. Picture: `drive_times.png`.

| Target | Design | Before | Now | Met |
| --- | --- | --- | --- | --- |
| End to end by car, 12 to 15 min | 14.6 min, 18.8 km | 15.9 min, 19.49 km. Back 14.5 | **15.9 min, 19.45 km** (Kashmere Gate to Cyber City). The way back 13.8 min. Laxmi Nagar to Cyber City 14.3 min, back 12.7 | no, by 0.9 min one way. Three of the four runs are inside the target |
| Every auto mission leg 5 min or less | longest 4.8 | 5 of 28 over: M01 leg 2 5.6, M26 leg 1 6.0, M34 leg 1 7.6, M43 leg 2 5.5, M44 leg 1 5.2 | 28 legs. Over: M01 leg 2 5.6 min; M21 leg 1 5.1 min | no: 2 of 28 |
| Bittu, home to the ITO stand by auto, under 5 min | 3.9 min | 4.9 min | 4.9 min, 3.06 km. Back home 5.1 min | yes |
| No other leg over 6 min |  | M29 leg 2 by scooter 8.9 | none over | yes |

The five fixes for the auto legs, as taken on 2026-11-16: M26 (a median crossing at the Hauz Khas road, T11) is 3.4 min. M34 (the Pushta Road junction crosses the median, T12) is 4.4 min. M43 (the slip to Bhishma Pitamah Marg, T13) is 3.5, 2 and 3.6 min. M44 (leg 1 ends at the mouth of the forest track) is 2.4 and 1.7 min. M01 has its right turn (T10) and is still 5.6 min: see its row.

### The timed trips

| Trip | km | Car | Design car | Scooter | Auto | Design auto | If it misses, why and the fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| End to end: Kashmere Gate to Cyber City | 19.45 | 15.9 | 14.6 | 20.8 | 28.5 | 26.5 | Over by 0.9 min one way. The way back is 13.8 min and 16.98 km. No road is missing now: the Ring Road runs through, but round by Nizamuddin it is 28 km, so the car goes through the centre (city 8.41 km, express 3.59 km, avenue 2.97 km, fast 2.7 km, street 1.65 km, lane 0.13 km). The one-way pairs of the old city and Lutyens make the way south 2.5 km longer than the way north. Fix: drive it in the grey test. If it still misses, tighten the far factor from 0.35 toward 0.25 (STAGE4_GREY_TEST.md, decision points) |
| End to end: Laxmi Nagar to Cyber City | 17.71 | 14.3 | 13.1 | 19.6 | 25.4 | 22.8 |  |
| Bittu: home to the ITO stand | 2.28 | 1.7 | 2.6 | 3.6 | 4.9 | 3.9 |  |
| Bittu: home to the CP stand | 4.94 | 4 | 4.9 | 6.8 | 9.4 | 8.4 |  |
| CP to New Delhi station | 2.67 | 2.3 | 1.8 | 3.2 | 4.6 | 3.4 | One-way avenues round the station: 0.9 km longer than the sketch |
| CP to ITO | 2.87 | 2.5 | 2.3 | 3.4 | 4.9 | 4.6 |  |
| CP to India Gate | 2.93 | 2.7 | 2.1 | 4 | 5.2 | 4 | The end is 174 m from a road a car may use: the lawns. One-way avenues add 0.5 km |
| CP to the Red Fort | 5.32 | 4.3 | 4.2 | 5.9 | 8.3 | 8 |  |
| Red Fort to New Delhi station | 3.78 | 3.3 | 3.2 | 4.6 | 6.5 | 6.4 |  |
| Kashmere Gate to Nizamuddin by the Ring Road | 10.04 | 8.1 | 7.6 | 10.5 | 14.1 | 12.9 | Runs through now (it was 13.17 km and 11.7 min by Mathura Road). 0.5 min over the design: the ground junctions at the bridge head |
| CP to AIIMS | 6.1 | 5.1 | 5.4 | 7 | 9.9 | 10 |  |
| Khan Market to Hauz Khas | 4.27 | 4 | 4.5 | 7.1 | 9.8 | 8.7 |  |
| AIIMS to Dhaula Kuan | 5.12 | 4.8 | 3.1 | 5.3 | 7 | 4.8 | The start is 208 m from the Ring Road (the anchor is inside the hospital block), and the car leaves by the AIIMS loops. 0.7 km and 1.7 min over the design, which ran a straight line |
| Dhaula Kuan to T3 | 4.22 | 3 | 2.7 | 3.7 | 5 | 4.5 | The Airport road is a main road with a signal at the gate, not an expressway as the design timed it |
| T3 to Cyber City | 6.7 | 6.3 | 3.7 | 7.8 | 10.8 | 6.6 | The slips at Mehmaanpur are drawn (T05) and the two terminal roads are streets (T23): it was 8.8 min. Still over the design, which ran one straight expressway: street 2.55 km, express 1.62 km, city 1.47 km, fast 0.93 km, lane 0.13 km |
| Qutub to Cyber City by MG Road | 4.82 | 4 | 4 | 4.8 | 6.2 | 8 |  |
| Hauz Khas to Qutub | 2.13 | 3.1 | 2.3 | 4.4 | 6 | 4.7 | Over the design, which ignored one-way rules and ramps. By road kind: fast 1.45 km, lane 0.68 km |
| CP to T3 | 10.38 | 7.8 | 8.1 | 10.2 | 14 | 14.2 |  |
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
| Airport loop | car | 17.66 | 13.5 | about 8 km | It was 23.16 km. Still twice the sketch: the dhaba lies in the village east of NH-48, Terminal 3 west of it, and each visit goes in and out by the slips of the Mehmaanpur junction |
| The spine | car | 23.67 | 18.8 | about 23 km | It was 32.96 km: the Ring Road and the Barapullah run through now |
| The far loop | car | 22.37 | 19.8 | 19 km |  |
| The far loop with the airport | car | 26.5 | 23.5 | 24 km |  |
| The Ridge run, one way | car | 5.18 | 3.9 | 5.4 km |  |
| The Ridge run as a loop | car | 12.07 | 10.1 | about 11 km |  |
| East loop L1 | car | 6.28 | 4.5 | 4 km of new road | It has its way round now (not found in the first pass): Mother Dairy Road, the junction box before exit X3, NH-9 westbound, the bridge |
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

73 legs of the 67 missions (the other missions are on foot or inside a set). A mission may use its own set. 32 legs differ from the design length by more than a fifth: the design measured straight lines times a factor on the sketch, with no one-way rules. Over the limit (auto 5 min, others 6): 2. Not found: 0.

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
| M12 leg 4 | car | the courier pursuit | 1.1 | 0.9 | 1.25 | 1.4 | 13 / 14 |  |
| M14 leg 1 | auto | chase round the book stalls | 0.2 | 0.4 | 0.16 | 0.3 | 49 / 27 |  |
| M15 leg 1 | car | to the raid | 3.8 | 3.6 | 3.82 | 3.4 | 125 / 33 |  |
| M17 leg 1 | auto | Rani to the bus terminal | 2.5 | 4.4 | 2.32 | 4 | 50 / 56 |  |
| M18 leg 1 | scooter | escape by the ghat road | 1.5 | 1.5 | 1.97 | 2.7 | 22 / 50 |  |
| M19 leg 1 | car | arrive as Kabir's guest | 2.7 | 2.1 | 3.03 | 3.2 | 27 / 1 |  |
| M20 leg 1 | car | chase the fake ambulance on the arc | 4.7 | 3.4 | 4.67 | 3.5 | 48 / 46 |  |
| M20 leg 2 | car | NH-48 to the Border Naka | 4.2 | 2.5 | 3.98 | 2.4 | 46 / 11 |  |
| **M21 leg 1** | auto | Sonu's 2 am run from the Mehmaanpur dhaba | 3 | 3.8 | 3.22 | 5.1 | 3 / 14 | OVER. Over by 0.1 min. Before this pass the auto went from the junction straight onto the flyover deck, at a node the two shared. It now uses the real slips: 1.05 km of slip and street at 28 km/h. Fix: An owner choice (section 9, question 3): accept it, or start the run at the mouth of the bazaar street on the Airport road (180 m nearer, about 0.6 min less) |
| M23 leg 1 | car | steal the tanker | 0.8 | 0.6 | 2.44 | 2.8 | 21 / 16 |  |
| M23 leg 2 | car | chase through the unfinished sector | 1.2 | 1 | 2.67 | 2.6 | 16 / 9 |  |
| M24 leg 1 | car | Bittu drives the tanker in | 1.1 | 0.9 | 1.25 | 1.4 | 13 / 14 |  |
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

**1. One-way roads that run to or from an exit or a closed arm: 6.192 km in 18 places.** Traffic of the border flows on them. The player is turned back before them, or meets the closed arm.

| km | District | What | It cannot | Why it stays |
| --- | --- | --- | --- | --- |
| 2.043 | KG | main road | be reached | runs to or from the closed arm "ISBT bridge to Shastri Park" |
| 1.042 | KG | main road | be left | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.87 | SS | Ring Road | be left | runs to or from the closed arm "Ring Road south of the bus terminal" |
| 0.383 | JP | Vikas Marg | be left | runs to or from the closed arm "Vikas Marg at the east end of Laxmi Nagar" |
| 0.381 | JP | Vikas Marg | be reached | runs to or from the closed arm "Vikas Marg at the east end of Laxmi Nagar" |
| 0.33 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.249 | KG | Ring Road, main road | be left | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.232 | SS | Mathura Road, ramp | be left | runs to or from the map edge |
| 0.18 | SS | Mathura Road | be reached | runs to or from the map edge |
| 0.108 | KG | Ring Road | be reached | runs to or from exit X4 (GT Road naka): traffic of the border, the player is turned back before it |
| 0.084 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.072 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.047 | JP | NH-9 | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.04 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.04 | JP | NH-9 | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.036 | JP | Mother Dairy Road | be reached | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |
| 0.032 | HM | Aurobindo Marg | be left | runs to or from the closed arm "Chhatarpur road south of Mehrauli" |
| 0.023 | JP | Mother Dairy Road | be left | runs to or from exit X3 (Ghazipur border naka): traffic of the border, the player is turned back before it |

**2. 3 ramps of exit X4 pass the edge line by 13 to 31 m.** The booths of the naka stand on the line. As in the first pass.

**3. Two streets end at a gate that the table put there.** North Avenue at the gate of the President's Estate (T17): the real avenue ends there. The river street below the old bridge is shut at its mouth (T18): it ended 60 m short of the foot of a flyover, and a street may not join there.

**4. Lane mouths on the feet of two drawn ramps.** The ramp feet of the Barapullah at Sarai Kale Khan cross a service lane of the bus terminal, and two slips at Mehmaanpur cross a colony road. Each crossing is a junction at ground level (rule 21.16). The lane model may want to move those mouths.

**5. Drive times.** End to end is over by 0.9 min one way. M01 leg 2 is 5.6 min and M21 leg 1 is 5.1 min. None is a road defect: each has its cause in section 6 and a question in section 9.

**6. Tight curves: 15 pieces, as before.** None is a hairpin. They are fixed by hand when the lane model draws those roads.

**7. Limits of this pass.** The interchange check and the tight curve count read `main_network.json`, which was not changed: the slips drawn here were checked by the crossing and one-way checks only. The table names pieces of the main network by their R id of this build: if `roads_main.mjs` is run again and ids move, the stitch prints `TABLE: NOT FOUND` for every entry that no longer matches. The twelve district sheets and their insets are drawn again from `final_network.json` (P2-205, draft 22: `tools/roads_district.mjs <ID> <n>` with `DFINAL=1` draws the roads of the final map with its side closures, closed arms, exits and hand repairs, and leaves the district files as they are). The seven differences of draft 21 are gone, each checked on its sheet: ITO (the barrage road is a closed deck, with its closed arm), South spine (the Barapullah runs on to Sarai Kale Khan, the Ring Road runs through), the Ridge (the Ring Road arm north-west of Dhaula Kuan is gone), Purani Dilli (the Geeta Colony bridge road as the stitch left it), Kashmere Gate and Station (the stubs at the north and west lines are gone or shut), Airport road (the four slips at Mehmaanpur), Jamna paar (the Noida link ramps are gone). `STAGE2_DISTRICTS.md` and `STAGE3_PLAY.md` carry the times of section 6 (`tools/stage_times_check.mjs`). Not done, as before: widths outside the pilot (class defaults), the structure rule piece by piece (the elevation solve does it).

## 9. For the owner

| # | Question | My recommendation |
| --- | --- | --- |
| 1 | **The east end of the Barapullah.** It now runs on from Nizamuddin to Sarai Kale Khan: 1.37 km each way (deck, then a ramp of 235 m), 10 m up, over Mathura Road and the Nizamuddin yard, landing at the junction of the Ring Road and the Bhogal road. The first 450 m follow the real viaduct. The rest is invented, because the real one lands outside the map | Keep it. The sketch you signed starts the Barapullah at Sarai Kale Khan, and the yard from above is one of its beats. The other way: end it at Mathura Road with two ramps at Nizamuddin (0.9 km less deck to build, and Sarai Kale Khan is then reached by the Bhogal road) |
| 2 | **M01, the family to the station, is 5.6 min** (target 5). The right turn into the forecourt is there now. The main road is still faster than the gali, because an auto does 18 km/h in a lane | Leave it for the grey test, which drives the gali for real. If it still misses, move the hail 250 m down Netaji Subhash Marg |
| 3 | **M21, Sonu's run from the dhaba, is 5.1 min** (target 5). It lost 0.2 min because the auto now uses the real slips of the Mehmaanpur junction | Accept 0.1 min, or start the run at the mouth of the bazaar street |
| 4 | **End to end is 15.9 min one way, 13.8 the other** (target 12 to 15). No road is missing any more | Do nothing yet. Drive it in the grey test. That test is what the target is for |
| 5 | **13 closed arms now** (11 before): the barrage road, which you decided, and Sham Nath Marg at the Civil Lines wall. And one more turn-back: Lala Lajpat Rai Path ends at a turning loop 300 m before the edge | Accept both. Each is a road that left the map and had no listed end |
| 6 | **Terminal 3.** The approach road and the arrivals road are streets now, at 50 km/h for a car. Only the kerb lanes are forecourt, at walking pace | Accept. T3 to Cyber City went from 8.8 to 6.3 min |

Carried over, still open: the hero strip at Dhaula Kuan is twice its first area (`STEP1_DONE.md`).

## 10. Files and how to make it all again

All under `harness/design/map/`.

- This file, `roads/GREY_TEST_BRIEF.md`, `roads/ROAD_RULES.md` (section 21, points 14 to 22).
- Data: `roads/final_network.json`, `roads/drive_times.json` (with the foot routes and the boat line, `onFootAndByBoat`, and the side streets of the east loop, `eastLoopSideStreets`, P2-205), `roads/drive_lines.json` (the route of each mission leg, for the missions map; `footAndBoat` holds the foot routes and the boat line), `roads/grey_fly_places.json`. P2-205 changed only `drive_times.json`, `drive_lines.json`, the drawings and the two stage documents. Not changed in this pass: `roads/main_network.json`, `roads/edge.json`, `roads/metro.json`, `roads/frame_layers.json`, `roads/interchange_check.json`, `roads/places_check.json`, `block_sheet.json`, the twelve `roads/districts/<ID>.json`.
- Drawings: `roads/roads_final_overview.png` and the four quarters `roads/roads_final_nw.png`, `_ne`, `_sw`, `_se` (a blue square marks each hand repair, with its number); `roads/drive_times.png`. The twelve district sheets `districts/roads_<ID>.png` and their insets `districts/roads_<ID>_insets.png`, drawn from this map (draft 22).
- Tools, new in this pass: `tools/roads_stitch_fixes.mjs` (the repair table), `tools/roads_look.mjs` (a close look at one place: every piece with its id, its one-way sense, its level, and what a car cannot reach). Changed: `tools/roads_stitch.mjs` (rules 21.14 to 21.21, the checks run after the repairs), `tools/roads_times.mjs` (road kinds per trip and leg), `tools/roads_final_doc.mjs`, `tools/roads_final_draw.mjs`, `tools/world.mjs` (three play anchors). P2-205: `tools/roads_district.mjs` (DFINAL=1 draws from the final map), `tools/roads_times.mjs` (on foot and by boat, the east loop sides), `tools/build_docs.mjs` and the templates of Stages 2 and 3 (the times of section 6), `tools/stage_times_check.mjs` (new: the stage documents against section 6).
- Dashboard and history copies (1,600 px), draft 21: `roads_final_overview_v21`, `roads_final_nw_v21` and the other quarters, `roads_drive_times_v21`, `roads_interchanges_after_v21`. The stage sheets, drawn again on the final roads and not read again: `stage1_*_v12`, `stage2_district_*_v12`, `stage3_missions_v13` and `_centre_v13` (each leg as it runs now). Close looks of the repair sites: `harness/reports/mapdesign/look/`. P2-205, draft 22: `roads_<ID>_v22` and `roads_<ID>_insets_v22` for the twelve districts, `roads_drive_times_v22`.

In this order, from the repo root (`<n>` is the draft number). The first four lines are needed only when the design files change:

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
for ID in PD ST CP IT KG RL SS JP RG HM AR GG; do DFINAL=1 node harness/design/map/tools/roads_district.mjs $ID <n>; done   # the district sheets from the final map
node harness/design/map/tools/make_stage1.mjs v<n> ; make_stage1b.mjs v<n> ; make_stage2.mjs v<n> ; make_stage3.mjs v<n> ; build_docs.mjs
node harness/design/map/tools/roads_final_doc.mjs
node harness/design/map/tools/stage_times_check.mjs   # 0 differences
```
