# The edge pass: how the map ends

Task P2-186, between step 1 and step 2. Written 2026-11-16 as a plan. **Approved by the owner the same day, with two changes, and executed.** What was done and what every check says now is in `STEP1_DONE.md`. This file is kept as the plan the owner read: sections 1 to 8 describe the state before the execution, and "proposed" in them means "as proposed then".

## Executed, 2026-11-16: what differs from the plan below

The owner approved the AIIMS fix and rules I1 to I5, the Metro layer and rules M1 to M7, and choices 8 to 12 as recommended. He changed two things and added two.

**1. The airport is designed, not copied (replaces section 7 "The airport edge").** His words: the 37-corner real fence is "too sharp"; the airport does not have to copy the real one, it is a reference. So the boundary is now a simple clean shape: four long straight sides and one bend, 5 corners, 9.2 km round (the real perimeter was 10.4 km with 37 corners). It keeps the 3 m wall, the lights every 50 m and a tower every 500 m, the four runways on their real headings, Terminal 3 and the approach road. All four runways point west, out of the city. The wall's city side stands 300 m west of NH-48, so the expressway stays in the map. Picture: `edge_airport.png` (the real perimeter above as the reference, the designed airport below). Rule: `ROAD_RULES.md` section 17, point 4.

**2. The backdrop ring (new, for the whole map).** Beyond the edge, all the way round, a band of city that is seen and never reached: 3 km wide, 5 km along the river, the east bund and beyond the Gurugram toll, and 10 km in a wedge west of each runway. Low-detail shells for the first 600 m, block massing and impostor cards to 3 km, a skyline ring with haze at the rim. From the ground only the first band and the skyline show. From a flyover, 1 to 2 km. From a roof, all of it. From the air, the whole ring with the rim in haze. A plane always takes off westward along a climb-out corridor; the air boundary is 1 km inside the rim (9 km out in the corridor), and the controller turns the aircraft back there. The four exits stay. Full rule: `ROAD_RULES.md` section 19. Picture: the pale band and the blue wedges on `edge_plan.png`.

**3. No interchange arm ends as a stub: rule I6 (new).** His note on `interchange_aiims_before.png`: the Ring Road's east arm at AIIMS came to a pointed tip and stopped ("half built, where does it go"). Three ways were weighed:

| Way | What it means | Cost | Verdict |
|---|---|---|---|
| (a) The Ring Road runs on east to a real junction | 1.45 km of real Ring Road to the South Extension junction. There the main line turns north up Bhishma Pitamah Marg (real, 2.2 km in the game) to Lodhi Road. The arms beyond the junction, the Ring Road east and August Kranti Marg, are closed at the junction: market barricades with a police post, and a colony gate | The edge moves out by up to 300 m for 1.9 km ("South Extension walls"). Two more closed arms. 3.6 km more road to build, most of it between walls | **Chosen.** AIIMS keeps all its real loops and the flyover he approved. The player gets a real drive and a new turn-back (L7) instead of a dead end |
| (b) AIIMS as a three-way junction | Remove the flyover's east end and the two east ramps | Nothing to build, but the designed AIIMS flyover and half the cloverleaf go | Rejected: it throws away the interchange he just approved |
| (c) Keep the arm 300 m and close it mid-road | A barricade on the Ring Road | None | Rejected: a closure mid-road is what he does not want |

The same rule was then run over every interchange and applied the cheaper way where no real junction was near: the north-west Ring Road arm at Dhaula Kuan and its ramps are removed (four arms), the Outer Ring Road deck at the IIT crossing and its slips are removed, the Barapullah ends at its last ramp. After that the builder cuts every loose end back to its last junction on every build. Result: 0 stub arms, 0 loose ends in the whole network.

**4. Small changes found while executing.**

- Closed arms are 11, not 12. Turn-backs are 7, not 6 (L7 above).
- The east loop needed two more real roads to close: the NH-9 side road ("NH24 Bypass" and its service road) and Patparganj Road, which is how Mother Dairy Road really reaches NH-9. The Ghazipur exit sits 180 m past that junction.
- Vikas Marg runs on through Laxmi Nagar to the east end of the Gali Kabadi Wali block. Its closure (the flooded rail underpass) stands there, where the block's lanes meet it.
- The edge at the golf course moved out by up to 350 m (choice 10 asked for 300 m), so Hauz Khas station and the Yellow Line tunnel are inside.
- The Yellow Line south of Hauz Khas follows the signed sketch, not the map data (`ROAD_RULES.md` section 18).
- Data files have their final names: `edge.json` (was `edge_proposed.json`), `metro.json` (was `metro_plan.json`). The old two are kept as the record of the plan.

Pictures and data, all in this folder:

| Subject | Pictures | Data | Tool |
|---|---|---|---|
| The edge | `edge_today.png`, `edge_plan.png`, `edge_airport.png` (the airport edge, before and after) | `edge_inventory.json`, `edge_proposed.json`, `edge_airport.json` | `tools/roads_edge.mjs` |
| Interchanges (section 6) | `interchange_aiims_before.png`, `interchanges_before.png` (all that fail) | `interchange_check.json` | `tools/roads_check_interchanges.mjs` |
| The Metro (section 8) | `metro_map.png`, `metro_map_centre.png`, `roads_main_overview_metro.png` | `metro_plan.json` | `tools/roads_metro.mjs` |

When this was written every tool here only read the network and drew. Since the execution `main_network.json`, `warp.json`, `edge.json` and `metro.json` hold the result.

The owner, 2026-11-16: how many roads and bridges go out of the map and need blocking? Can the map have a rounded layout with natural areas, so roads do not run straight to nowhere (NH-48 past Gurgaon, the east side, the bridges, the Faridabad side)? Some are fine, but no random edges.

## Owner review 1, 2026-11-16: the seven edge choices approved

The owner approved all seven choices of section 5 as recommended:

1. Four exits.
2. The east loop, with the Ghazipur exit.
3. The Ring Road ends at the bus terminal, with the Bhogal road as the way on.
4. At an exit the player is waved to a U-turn with a line. In a chase the border is the fail line.
5. The Geeta Colony bridge stays shut.
6. Akshardham is a near landmark behind its wall.
7. The sketch is approved as the plan. The exact line is fitted to the real features when it is executed.

These were executed with everything else on 2026-11-16 (the block above).

## The answer in ten lines

1. **Today 40 real main roads cross the map edge**, with 38 streets, 250 lanes, 7 railway lines and 19 Metro crossings. The game drops most of them. About 19 road ends are left that a player can drive up to, and almost all of them are a main road that runs into a barricade.
2. **The edge today is a polygon of 32 straight sides.** It was drawn round the districts, not along anything real.
3. **Proposed: an edge that follows real borders all the way round.** The river, the Ridge forest, the cantonment walls, the airport's real perimeter, the Aravalli scrub, the Barapullah drain, rail embankments and the east bund. Natural stretches are rounded. Man-made ones keep their real straight runs and corners (section 7). 53 km round against 52. The map area falls from 121 to 104 km2.
4. **One rule replaces the closure list: no main road runs into a barricade.** A main road either turns back before the edge, or it leaves through a manned border.
5. **Four exits are kept**, one in each direction: the Gurugram toll plaza on NH-48, the Badarpur border post on Mathura Road (the Faridabad side), the Ghazipur naka on NH-9 in the east, and the GT Road naka at ISBT in the north. Each is a real kind of Delhi border, with traffic that flows through it and a job for the cop.
6. **Six main roads turn back** where a real road lets them. Three need new road (4.0, 1.5 and 1.7 km). Three only need the junction re-drawn so the turn is the main line.
7. **Twelve side arms are closed at a junction** (a ramp, a bridge mouth, a side road). That is the only place a closure may stand.
8. **All three open bridges become parts of loops.** None is a way out. Two bridges stay shut at their ramps (Geeta Colony, ISBT).
9. **It contradicts three earlier decisions**: the map edge and its 14 closures, decision 8 (the south half of Pushta Road is cut and the Nizamuddin bridge becomes needed), and Akshardham as skyline only (it will stand 300 m from a road).
10. **Cost: about 4.0 km more road in all**, no block moves, drive times across the map do not change, and Bittu gets a second way from home to the south.

## 1. Today

### How many

Counted from the map data (the `frame_osm` pin) carried into the game through the layout warp, against today's edge. Two carriageways, ramps and parallel tracks of one road count once.

| What crosses today's edge | Places |
|---|---|
| Expressways (motorway) | 3 |
| Fast roads (trunk) | 9 |
| Main roads (primary) | 13 |
| Avenues (secondary) | 15 |
| **Main roads in all** | **40** |
| Streets (tertiary) | 38 |
| Lanes | 250 |
| Railway lines | 7 |
| Metro, lines the game keeps | 10 |
| Metro, lines the game does not keep | 9 |
| Road bridges over the Yamuna inside the frame | 5 (ISBT, the Loha Pul, Geeta Colony, Vikas Marg, Nizamuddin), plus one new arm of the Barapullah |

Of the 40 main roads, the step 1 network runs 2 right out to the edge (the Ring Road north and Mathura Road south), stops 13 a few hundred metres short, and drops 25. The streets and lanes are all dropped: they become colony gates and walls.

### The 40 main roads, one by one

Numbers are the numbers on `edge_today.png`.

| No | Road (real name) | Side | Today in the game | In the plan |
|---|---|---|---|---|
| 4 | Ring Road (Mahatma Gandhi Marg) | North | Runs to the edge. "Road works and a diversion" | **Exit X4**, the GT Road naka |
| 35 | Sham Nath Marg | North | Stops 440 m short | Not drawn. Civil Lines is backdrop |
| 3, 9 | East bank expressway and its ramps | North-east | Dropped | Stay dropped (skyline later) |
| 17, 18 | Rani Jhansi flyover | North-west | Stops short at the yard | Closed arm: ramp shut at the yard wall |
| 39, 25 | Gaushala Road, New Rohtak Road | North-west | Dropped | Stay dropped. Rail yard and Idgah hill |
| 28 | Pusa Road | West | Dropped. A closure is listed with no road | Closed arm at the statue |
| 27 | Shankar Road | West | Dropped (the invented cross link replaces it) | Stays dropped. Forest |
| 24 | Ring Road north-west of Dhaula Kuan | West | Dropped past the interchange | Closed arm: cantonment gate on the ramp |
| 20 | Cariappa Marg | West | Dropped | Stays dropped. Cantonment wall |
| 14 | Dwarka to Palam road | West | Dropped | Stays dropped. Cantonment wall |
| 5 | Dwarka Expressway and the airport tunnel | West | Dropped | Stays dropped. Airport fence |
| 37, 26 | Old Delhi to Gurgaon road and a service road | South-west | Dropped | Stay dropped. Airport fence and scrub |
| 29 | Shankar Chowk Road | South-west | Dropped | Stays dropped (run 2d decides Gurugram's own streets) |
| 1 | NH-48 (Delhi to Gurugram expressway) | South-west | Ends loose at the Cyber City block | **Exit X1**, the Gurugram toll, after the turn to MG Road (L2) |
| 19 | Cyber City flyover and the sector road | South | Ends at "Metro works" | Closed arm |
| 16 | Abdul Gaffar Khan Marg (Mehrauli to the airport) | South | Dropped (cut by the design) | Stays dropped. Forest |
| 7, 10 | Anuvrat Marg and 100 Feet Road, south of Mehrauli | South | A 400 m stub runs on south | Cut at the Mehrauli turn (L6). Closed arm: farm gate |
| 21 | Mehrauli Badarpur Road | South | Dropped | Closed arm at Lado Sarai |
| 36, 30 | Two colony avenues off Aurobindo Marg | South | Dropped | Stay dropped. Colony gates |
| 15 | Outer Ring Road (Khelgaon flyover) | South | A closed deck over Aurobindo Marg | Closed arm, as designed |
| 13 | Ring Road at Lajpat Nagar | South-east | Dropped east of AIIMS, with no closure | Closed arm at the AIIMS cloverleaf |
| 31 | Lala Lajpat Rai Path | South-east | Dropped | Stays dropped. The drain is the edge |
| 23 | Mathura Road (Jangpura flyover) | South-east | Runs to the edge. "Flyover works" | **Exit X2**, the Badarpur border post |
| 6, 8, 11 | Ring Road south, and the river arm of the Barapullah | South-east | Ring Road ends at "flyover under repair". The arm is cut | Ring Road turns back (L3). Closed arm beyond. The arm stays cut |
| 2 | NH-9 (Delhi to Meerut expressway) | East | Ends 200 m past the bridge. "Closed by works" | **Exit X3**, the Ghazipur naka, at the end of the east loop (L1) |
| 12 | East bank expressway at Akshardham | East | Dropped | Stays dropped |
| 32 | Mother Dairy Road | East | Dropped | **Kept: part of the east loop (L1)** |
| 34, 40 | Two colony avenues east of Laxmi Nagar | East | Dropped | Stay dropped. Rail embankment |
| 22 | Vikas Marg east | East | Ends at "Metro works" | Closed arm, just past Mother Dairy Road |
| 33, 38 | Master Plan Road, Maharaja Ajmeedh Marg | North-east | Dropped | Stay dropped. Below the bund |

### Road ends a player can reach today

19 in all: the 14 closures of Stage 1, three that step 1 found were missing, and two loose ends.

Ring Road north. The ISBT bridge. The Geeta Colony bridge. The Loha Pul east landing. Vikas Marg east. NH-9 east of the Nizamuddin bridge. Ring Road south. The cut arm of the Barapullah. Mathura Road south. Ring Road east of AIIMS. The Outer Ring Road deck. Aurobindo Marg south of Mehrauli. The farm lane south of Mehrauli. NH-48 at Cyber City. The Gurugram sector road. The airport perimeter. The Ring Road arm at Dhaula Kuan. Pusa Road at the statue. The rail yard ramp.

The trouble is not the number. It is the kind. Twelve of the 19 are a main road that carries on straight and then stops at a board saying "works". One such board is Delhi. Twelve is a level with walls.

### Rail and Metro today

- **Rail: 7 lines cross the edge.** Six are the design's six exits. The seventh is the line to Rewari, which the map data carries north of the airport. It is not in the design.
- **The second river rail bridge is real.** Decision 16 said to draw it only if the map data confirms it. The data has it (the Howrah line, crossing the east edge at x 4.75, y 1.58). So it is in, as scenery.
- **Metro: 10 crossings of kept lines.** Above ground: the Blue Line west of the statue, the Blue Line east of Laxmi Nagar, the Yellow Line at Gurugram, the Violet Line south of the Barapullah, the Rapid Metro. The rest are underground and need nothing.

## 2. The proposed edge

### The rule

**The edge follows something real, and the player meets that thing before the edge.** Outside it the city carries on as backdrop into haze. From above the map is a rounded shape with water, forest and scrub at its rim, not a cut-out.

**How far out.** The edge sits 150 to 400 m beyond the last road a player can use, on the far side of the border feature. Never further. That is why the area falls by 16 km2: the north-east corner, the east box round Laxmi Nagar, the west side and the south-west corner all lose ground nobody could reach. The airport is the exception: its edge is its real fence, wherever that runs (section 7).

### What forms it, stretch by stretch

Clockwise from the north. Lengths are from the sketch.

| Stretch | Formed by | Km | From the ground | From above |
|---|---|---|---|---|
| North, north-east and south-east | The Yamuna | 4.0 (three stretches) | Water. No bank road | Blue |
| North, at ISBT | The flyover stack and the GT Road naka | 0.9 | The Ring Road dips under the stack to a police naka | A knot of flyovers |
| Civil Lines | Bungalow walls, then the rail cutting | 1.9 | Walls, trees, gated lanes | Green and roofs |
| North-west | The rail yards and Idgah hill | 2.2 | Yard wall, tracks, the hill behind | Black tracks |
| West | The Central Ridge forest | 5.6 | Forest fence and rock, 50 m in from the Upper Ridge Road | Green |
| Dhaula Kuan to the airport | Delhi Cantonment walls | 1.3 | White walls and sentries on the west side of NH-48 | Pale green |
| The airport | The airport's real perimeter (section 7) | 10.4 | A 3 m wall with wire, lights and corner towers. Runways and planes behind it | Grey, with runways |
| Airport to Gurugram | Rangpuri hill, then the expressway wall | 4.0 | Crash barrier, scrub, sheds behind a wall | Tan |
| South-west tip | The Gurugram toll plaza | 0.7 | Booths, a truck queue, police | A wide apron |
| South | Aravalli scrub and farm walls | 6.4 | High walls, locked gates, thorn forest | Tan and green |
| The Mehrauli finger, east side | Golf course wall, Siri forest, colony gates | 2.3 | A long wall on the east side of Aurobindo Marg | Green band |
| South-east | The Barapullah drain and the ring railway | 4.1 | A walled drain with a rail line beside it, the elevated road above | A dark line |
| East, south part | The NH-9 embankment and the temple grounds | 2.8 | The road rides a bank over the floodplain. Akshardham's wall | Green and a white temple |
| Behind Laxmi Nagar | The rail embankment | 2.3 | A 5 m bank with trains on it. One underpass, shut | Black line |
| East, north part | The east bund | 4.2 | Pushta Road is on the bund. The colonies lie 4 m below it. Lanes down are gated | Roofs to the horizon |

By kind: scrub and farm walls 10.4 km, airport perimeter 10.4, bund and embankment 7.0, forest 5.6, walls 5.7, rail 4.5, drain 4.1, river 4.0, the two manned stretches 1.6. The whole line is 53 km round.

### Why it reads as natural

- **Every stretch is something Delhi really has there.** Nothing is invented to make an edge. The river, the Ridge, the cantonment, the airport, the Aravalli scrub, the nallah, the bunds and the rail banks are all in the map data and all in the step 1 drawing.
- **The line is round where the land is.** The Ridge is one long curve. The river is another. The scrub wraps the south. Where a wall, a fence, a bank or a drain forms the edge, the line is as straight and as cornered as that thing really is (section 7). The corners of today's polygon were never on anything.
- **A player cannot walk or drive to the edge.** He reaches the forest fence, the wall, the water, the bank or the booth first. The grey test check "nothing beyond the edge can be reached" stays, with the new line.
- **Beyond the line is more city, not nothing.** Backdrop shells and lights carry on for 300 to 600 m and fade. The Stage 1 rule for backdrop city does not change.

## 3. Exits, turn-backs and closed arms

### Exits kept: four

An exit is a manned state border. Traffic drives through it, so the highway never looks dead. The player does not.

| Exit | Road, and where it leads | What stands there | Game use |
|---|---|---|---|
| **X1 Gurugram toll plaza** | NH-48, toward Jaipur. 600 m past the turn to MG Road | Twelve booths, ten shut. A truck queue. Haryana police. The expressway climbs a flyover behind it into haze | The way out of the city for the smuggling runs of Act 2 and 3. A chase that reaches the booths is lost. The cop's highway naka. Trucks enter the map here at night |
| **X2 Badarpur border post** | Mathura Road, toward Faridabad and Agra. Under the Barapullah, at the drain | A police post, a weighbridge, trucks parked nose to tail waiting for the night entry hour | The Faridabad side. The cop's truck checks. Night fares for the driver from the waiting crews |
| **X3 Ghazipur border naka** | NH-9, toward Ghaziabad and Meerut. At the end of the east loop | A naka on the embankment. The landfill hill and its birds behind it (already a skyline piece) | The east. The fixer's goods come in here. The cop's naka nearest to Bittu's home |
| **X4 GT Road naka** | Ring Road north, toward Karnal. Under the ISBT flyovers | Barricades in a chicane, a police tent, buses pulling out of the terminal beside it | The north. Buses arrive here, which feeds the ISBT block |

**How the player is turned back, by life.** Each uses a real rule.

- **The driver.** A Delhi auto has no permit for Haryana or Uttar Pradesh. The constable waves Bittu to the U-turn gap. A fare who asks for Jaipur gets a line and no trip.
- **The cop.** Her jurisdiction ends at the border. The radio says so and the pursuit is handed over. That is a fair, readable fail line for a chase.
- **The fixer.** His car is stopped and turned. In missions the naka is an obstacle to get goods past, never a road to drive through.

Every exit has a U-turn gap in the median 60 to 100 m before it (`ROAD_RULES.md` section 11), so nobody is trapped.

**Four nakas, one system.** The cop's naka duty, truck checks and night entry queues are the same activity at four places. It is built once.

### Main roads that turn back: six

A road turns back when its own main line bends into another kept road before the edge. The road that would have left becomes a side arm.

| Loop | What turns | New road | What it gives |
|---|---|---|---|
| **L1 The east loop** | Vikas Marg, past Laxmi Nagar market, turns south-east onto Mother Dairy Road, meets NH-9, and comes back over the Nizamuddin bridge to the Ring Road | 4.0 km (1.4 km of Mother Dairy Road, 2.2 km of NH-9, the junction). All of it is real road in the map data | The three bridges stop being ways out. A second loop on the river: ITO, Laxmi Nagar, Akshardham, Nizamuddin, about 10 km. It takes the place of the south half of Pushta Road |
| **L2 IFFCO Chowk** | NH-48 south of Cyber City turns east onto MG Road at a flyover junction | 1.5 km. The junction is real. It is pulled 2.5 km closer than it lands by the warp, like MG Road itself | The far loop closes at a proper interchange and not through Cyber City's back streets. NH-48 past Gurgaon has somewhere to go |
| **L3 Sarai Kale Khan** | The Ring Road, southbound, ends at the bus terminal. From there the Bhogal road runs west under the tracks and meets Mathura Road | 1.7 km. Real, checked in the map data: a street (Jathedar Harbans Singh Bhogal Marg) and a low underpass below the railway. It is a street, not a main road | The Ring Road ends at a bus terminal, where buses really turn, and there is a way on. The underpass is one more crossing of the main line for a chase, and it floods. It also gives Nizamuddin station its road, which the place check was missing |
| **L4 ISBT** | The Ring Road, northbound, turns under the flyover and comes back south | None. It is built in the pilot | The diversion that Stage 1 named becomes the main line |
| **L5 The statue** | Panchkuian Road runs on into the Upper Ridge Road | None | Arriving from CP you are carried onto the forest road. Pusa Road is the side arm |
| **L6 Mehrauli** | Aurobindo Marg runs on into MG Road at the Kalka Das Marg turn | None | The 400 m stub toward Andheria Mor goes |

### Side arms closed at a junction: twelve

A closure may stand only on a side arm: a ramp, a bridge mouth, or a road that leaves the main line at a junction. It stands 15 to 40 m up the arm.

| Arm | Closed by |
|---|---|
| Ring Road north-west of Dhaula Kuan | A cantonment gate on the ramp |
| Pusa Road at the statue | The market road is dug up for Metro pillars |
| Rani Jhansi flyover ramp | The yard wall. Ramp shut |
| The ISBT bridge to Shastri Park | Closed for repair (accepted in step 1) |
| The Geeta Colony bridge | Closed by works (decision 7) |
| Vikas Marg east of Mother Dairy Road | The underpass below the railway is flooded and shut. Pumps, a tanker, a board |
| Ring Road south of the bus terminal | The Ashram flyover works |
| Ring Road east of AIIMS | The trauma centre's ambulance bay takes the ramps: bollards and a guard |
| The Outer Ring Road deck at the IIT flyover | Deck closed, as designed |
| Mehrauli Badarpur Road at Lado Sarai | A colony gate and the golf course wall |
| The Chhatarpur road south of Mehrauli | A farm gate |
| The Gurugram sector road | A Metro works site |

Works are used six times (Pusa Road, the two bridges, the Ashram flyover, the Outer Ring Road deck, Gurugram). Each is a real, long-running Delhi works site. That is the cap. No two stand within sight of each other. The other six arms end at a gate, a wall, a flood or a guard.

### Removed

- **The south half of Pushta Road** (3.2 km). Stage 3 called it the weakest road in the map, with a gap of 3 km and two beats. The east loop does its job on real road with real things beside it.
- **Four of today's 19 road ends need nothing at all**: the Loha Pul east landing (Pushta Road joins it there), the cut arm of the Barapullah (not drawn), the airport perimeter (a fence, inside a set), and the farm lane south of Mehrauli (a block street, closed in run 2d like any side lane).
- **The count.** Today's 19 ends become 4 exits and 11 closed arms, with 4 that need nothing. The twelfth arm is new: Mehrauli Badarpur Road at Lado Sarai, a real junction on Aurobindo Marg that had no face.

### Bridges

| Bridge | In the plan |
|---|---|
| The Loha Pul | Open. Joined to the north half of Pushta Road. A link of the north river loop |
| Vikas Marg | Open. The way into Laxmi Nagar and the start of the east loop |
| Nizamuddin | Open. The way back from the east loop |
| Geeta Colony | Shut at its ramps on the Ring Road |
| ISBT | Shut at its ramps |

No bridge is a way out of the map.

### Rail and Metro

- The six rail exits of Stage 1 stay, each hidden as designed (cuttings, walls, haze). They move a little to meet the new line.
- The Rewari line is cut at the cantonment wall. It shares the ring railway's west exit.
- Above-ground Metro leaves over backdrop roofs into haze at four places: the Blue Line west of the statue and east of Laxmi Nagar, the Yellow Line at Gurugram, and the Violet Line, which comes up at the Barapullah drain. The Red Line viaduct (skyline) crosses the north on its own. Section 8 has every line end.

## 4. What this contradicts, and what it costs

| Earlier decision | What changes | Why | Cost |
|---|---|---|---|
| The map edge, the 23 gaps and the 14 closures (Stage 1 section 11) | A new edge line. The gaps keep their names and fill but some shrink (the airfield, Civil Lines, the East Delhi roofs, more towers). G21, the floodplain south with Akshardham, gets a road through it. The 14 closures become 4 exits, 6 turn-backs and 12 closed arms | The owner's note | One round of redrawing the Stage 1 gap map and its tables. No art exists for any of it |
| Decision 8: the south half of Pushta Road and the Nizamuddin bridge are built last and cut first | The south half of Pushta Road is cut for good. The Nizamuddin bridge is now needed, because the east loop comes back over it. The new "cut first" item is the whole east loop: see choice 2 | A bund road with nothing on it was the worst road in the map. A loop needs both its bridges | Plus 4.0 km, minus 3.2 km |
| Akshardham is skyline only (P2-039, decision 15) | NH-9 passes 300 m from it. It becomes a near landmark behind its wall. It stays closed and it is quiet ground | It cannot be skyline when a road runs beside it. It is also the best thing the east side has | One landmark moves from the skyline tier to the near tier: a real model instead of a silhouette |
| The step 1 closure list (accepted today) | Replaced by section 3. The ISBT bridge stays as accepted | Same subject, done whole | None |
| "Noida is out" | Holds. NH-9 here runs to Ghaziabad, not Noida. Nothing of Noida is drawn | | None |
| The warp (`roads/warp.json`) | Does not change. Mother Dairy Road and NH-9 lie in lightly squeezed ground and come through it as they are. IFFCO Chowk is placed by hand | | None |
| The block sheet | No block moves because of the edge. All 82 lie inside the proposed line | | None |

**Road length.** Added: 4.0 + 1.5 + 1.7 = 7.2 km. Cut: 3.2 km. Net: about 4.0 km more drive-through road, on about 190 km. All of the added road is real and has frontage in the map data.

**Drive times.** No route across the map changes, so end to end stays 14.6 minutes and Laxmi Nagar to Cyber City stays 13.1. What changes:

- **Bittu's home to the south.** Today: over the Vikas Marg bridge and down the Ring Road, about 7.2 km to Sarai Kale Khan. With the east loop: about 5.8 km, a minute shorter by auto. He gets a second way home, and a chase out of Laxmi Nagar gets a second way out.
- **The far loop.** It closes at IFFCO Chowk. About 0.8 km longer than the sketch (19.8 against 19 km, or 24.8 with the airport).
- **A new loop.** The south river loop, about 10 km: ITO, the Vikas Marg bridge, Laxmi Nagar, Mother Dairy Road, NH-9, the Nizamuddin bridge, the Ring Road. The north river loop (10 km) stays.

These are estimates from the sketch. Step 3 measures them on the real roads.

**What I looked at and would not do.**

| Idea | Why not |
|---|---|
| Make the river the whole east edge, with Laxmi Nagar as a pocket on one bridge | The cleanest edge of all. But it ends the north river loop, makes the Loha Pul a bridge to nowhere, and leaves Act 4 (the basti, the Khadar tracks) with no road |
| Complete the Ring Road from Sarai Kale Khan through Lajpat Nagar and South Extension to AIIMS | It would make the Ring Road a ring and remove two closed arms. It is 4.4 km in ground that is hardly squeezed, with four flyovers and two markets the owner cut. The audit's first finding was a map three times too big. Offered as choice 3 |
| Push the map 1.5 km north so Sham Nath Marg loops with the Ring Road | 2.2 km of road with no story use |
| No exits at all | A city with no way out reads as a box, and the highways would have no traffic source. Four borders cost four small sets and give the cop a job |
| Move or drop a district to tidy the edge | No district needs it. Each one already ends on a real border once the line is drawn there |

## 5. Choices for the owner

| # | Choice | Options | Recommended |
|---|---|---|---|
| 1 | How many exits | Four (north, east, south-east, south-west). Or three: drop X4 and let the Ring Road only turn back at ISBT | **Four.** One for each side. The north one is the cheapest, since the stack is already built |
| 2 | The east side | (a) The east loop: Mother Dairy Road, NH-9, the Nizamuddin bridge, exit X3. Plus 4.0 km. (b) Cheap: nothing east of Laxmi Nagar, the Nizamuddin bridge shut at the Ring Road, no X3. Minus 3.2 km, three shut bridges | **(a).** It is the answer to "the east side, the bridges". If cost runs over later, (b) is the fallback and the loop is the first thing to cut |
| 3 | The Ring Road in the south-east | (a) It ends at the bus terminal, with the Bhogal road under the tracks as the way on. Plus 1.7 km. (b) Complete the ring to AIIMS. Plus 4.4 km | **(a)** |
| 4 | What happens at an exit | (a) The player is waved to a U-turn, with a line that fits his life. In a chase, the border is the fail line. (b) A hard barricade | **(a)** |
| 5 | The Geeta Colony bridge | (a) Stays shut (decision 7). (b) Open it as a fourth river link, plus 0.8 km. Pushta Road passes its east end, so it would not be a way out | **(a) for now.** It can open in Act 4 as a story beat |
| 6 | Akshardham | (a) A near landmark behind its wall, closed, quiet ground. (b) Bend the loop away to keep it on the skyline | **(a)** |
| 7 | The line itself | Approve the sketch as the brief. The exact line is then fitted to the real features (the forest edge, the walls, the banks) and checked: every block inside, no usable road within 150 m of it | **Yes** |

## 6. Interchanges: AIIMS, and a rule for all of them

Owner, 2026-11-16, on `roads_main_overview.png`: the AIIMS intersection "looks so off". The Ring Road swells into a bell of yellow slip roads with two squashed loops, and a separate orange road passes just north with no clear connection.

A proposal. Nothing is executed. Pictures: `interchange_aiims_before.png` (AIIMS, the real junction beside the game) and `interchanges_before.png` (every interchange that fails, real beside game).

### Why AIIMS came out this way

I checked the game against the map data, way by way. There is no satellite image on this machine, so the real layout here is the map data.

| Cause | What the check found |
|---|---|
| **1. Part of it is the real shape** | The real junction is half a cloverleaf. Both loops are on the north side of the Ring Road, and the slip roads leave the Ring Road early and rise to a point. On any map that is a tent with two loops in it. In the game the cloverleaf itself is true: its ramps are 4.09 km against 4.10 km in the map data, in a box of 0.54 by 0.82 km against 0.55 by 0.82 km |
| **2. The true-scale outline cuts the junction** | The true-scale footprint of the AIIMS block is a box round three sketch points (the AIIMS gate, INA, the Seva hospital). It was never drawn round the junction. It cuts the Ring Road slip roads on the west, the Ring Road on the east, and Aurobindo Marg just south of the loops. Everything outside the box is squeezed (to 0.19 on the south side) and re-drawn. So the junction is real in the middle and squashed at three of its four arms. That is the "off" |
| **3. Two carriageways re-drawn apart** | South of the box the two sides of Aurobindo Marg are 0.49 km of slip road in a strip 40 m wide. Re-drawn separately in ground squeezed to 0.19, they became 0.28 km in a patch 170 m wide, and they cross each other twice at one level |
| **4. The drawing hides the levels** | Colours follow the map data's class tags, which differ road by road: the Ring Road is drawn as a "main road" (amber) and Aurobindo Marg as a "fast road" (orange), though the game treats both the same. Ramps are a pale tan close to the avenue yellow. At the overview's scale the black edge of a flyover is one pixel. Nothing says which road is on top |
| **5. The road "just north"** | It is the west end of the Barapullah. It really ends there, 450 m north of the Ring Road, on ramps down to Aurobindo Marg. The join is real and it is in the data. The drawing gives it no name and hides its ramps under the main line |

Not a cause: the drawing order (raised roads are drawn last) and the data (no slip road in the whole network has a loose end).

### The fix for AIIMS

1. **Its own true-scale footprint.** The hull round every ramp and flyover of the junction in the map data, plus 60 m: about 0.9 by 1.2 km (real x -2.35 to -1.44, y -5.45 to -4.28). It takes in the Ring Road slip roads, both loops, the flyover, the Aurobindo Marg slips south of it, and the Barapullah's ramps at INA. It is the green line on `interchange_aiims_before.png`. The whole junction moves by the AIIMS block's one shift.
2. **Taken from the map data as it is.** Both carriageways, every ramp, both loops, the levels. Nothing inside the footprint is smoothed or re-drawn.
3. **Its levels.** The Ring Road passes over Aurobindo Marg on the AIIMS flyover (+7 m). Aurobindo Marg and the two loops are on the ground. The Barapullah arrives at +10 m and comes down on two ramps. The foot subway of the design (M48) is below both roads.
4. **Each arm leaves cleanly.** Five arms: the Ring Road west (to Bhikaji Cama Place), the Ring Road east (the closed arm at the trauma centre), Aurobindo Marg north (to the tomb), Aurobindo Marg south (to the IIT crossing), the Barapullah east. Each runs straight out of the footprint and bends only after it (the handover rule), and its two carriageways are re-drawn as one pair.
5. **Drawn to be read.** See rule I5 below.
6. **To be tested first.** A bigger footprint squeezes the ground beside it harder. To the north there is no change (the box already reaches INA). The warp build must still pass: no fold, least scale 0.15. If it cannot, the block moves outward on its bearing by the missing metres, and that is said before it is done.

### The rule for every interchange (proposed `ROAD_RULES.md` section 16)

An interchange is any place where ramps meet a raised or sunk road: a cloverleaf, a flyover with slip roads, a bridge head.

| Rule | In words | Test |
|---|---|---|
| **I1 Whole, at true scale** | Every interchange has its own footprint (the hull of its ramps and flyovers in the map data plus 60 m) and lies in it whole, moved by one shift. No part of it is in squeezed ground | 100% of its ramp and flyover length in one kind of true-scale ground |
| **I2 Every slip road joins at both ends** | No ramp ends loose | 0 loose ramp ends |
| **I3 No squashed loop** | Inside a footprint the map data is used as it is. No ramp is re-drawn. If one ever is, it is never tighter than 16 m and never a loop | 0 re-drawn loops, 0 re-drawn ramps under 16 m |
| **I4 No crossing at one level where there is a flyover** | Two roads that cross without a junction are on different levels. The two sides of one road never cross each other | 0 crossings of two roads at the same level with no junction |
| **I5 The drawing shows the levels** | A raised road has a black edge and breaks the road under it. A sunk road is dashed. Ramps have their own colour with a dark edge. Each structure carries its height. Main lines are coloured by what the game makes of them, not by the map data's tag. Every district sheet has an inset of each of its interchanges at 600 px per km or more | Read on the sheet |

The check is `tools/roads_check_interchanges.mjs`. It finds the interchanges itself, tests I1 to I4, and draws every failure with the real layout beside it. On execution it runs after every network build and fails the build.

### The check, run today on the whole network

23 interchanges found outside the pilot. 12 pass. **11 fail.** All 11 fail I1. None has a loose slip road.

| # | Interchange | Fails | What is wrong |
|---|---|---|---|
| 1 | **Dhaula Kuan** | I1, I4 | All of it is in squeezed ground (least scale 0.33). The true-scale footprint of the block was put on the Metro station, 650 m from the cloverleaf, so it misses it entirely. The loops are sheared and two roads cross at one level |
| 2 | **Geeta Colony bridge** | I1, I3 | A full cloverleaf in the map data (2.0 km of ramps). In the game 1.5 km is left, one loop was re-drawn and the rest smoothed away. It is a closed bridge, but its ramps are what the player sees from the Ring Road |
| 3 | **AIIMS, south side** | I1, I4 | Above: squeezed to 0.19, the two sides of Aurobindo Marg cross twice |
| 4 | **IIT flyover** | I1, I4 | Squeezed to 0.41. The slip road crosses the main line at one level |
| 5 | **INA and the west end of the Barapullah** (the AIIMS cloverleaf) | I1 | 98% true. The 2% is the cut at the edge of the box |
| 6 | **Nizamuddin: Mathura Road and the Lodhi Road flyover** | I1 | 96% true. Its south end crosses the 3 km circle and is squeezed |
| 7 | **Nizamuddin bridge, west end** | I1 | 71% in squeezed ground (0.7) |
| 8 | **Bhikaji Cama Place flyover** | I1 | All in squeezed ground (0.37) |
| 9 | **Nizamuddin bridge, east end** | I1 | All in lightly squeezed ground (0.88) |
| 10 | **Aurobindo Marg flyover** (over the ring railway) | I1 | All in ground squeezed to 0.21. A 700 m flyover is 280 m in the game |
| 11 | **Dhaula Kuan, south ramps** | I1 | A third of it is outside the block's box |

Passing: Cyber City (two groups), Kashmere Gate, the Oberoi flyover, the Ring Road at Pragati Maidan, and seven Lutyens junctions with slip lanes. All are in true-scale ground and are the map data as it is.

**Not covered yet.** The interchanges inside the built pilot (ITO, the station flyover, the Ranjit Singh flyover, the ISBT flyover, the Vikas Marg decks) are baked at true scale and are not in this file. On execution the check also reads the baked graph, so ITO is tested like the rest. Terminal 3's forecourt has no ramp to a raised road in the kept network, so the check does not count it. The Mehmaanpur flyover has under two ramps left in the network for the same reason. Both are listed for a look on execution.

### What it costs

- **The warp gets about ten more rigid footprints** (one per interchange in blended ground). The ground between them is squeezed harder. Some will not fit at today's block positions. Each such case is reported with the metres missing. Most likely to be tight: the Aurobindo Marg flyover between the tomb and INA, where 1.6 km of real road has 0.5 km in the game.
- **Dhaula Kuan's hero strip (AR-H1) moves about 500 m** north-east, onto the real cloverleaf. Its tile ids in the block sheet change.
- **An interchange that cannot be kept whole is cut, not squeezed.** If the layout has no room for a real flyover with its ramps, the game has a plain junction there, or no junction. It never has a small flyover.
- No drive time changes by more than a few seconds.

## 7. The edge follows real lines. The airport

Owner, 2026-11-16, on `edge_plan.png`: the grey "airport fence" edge is a smooth balloon round Terminal 3. It looks awful. What is it?

It was a line I drew by hand round the terminal and the apron and then rounded like the rest. It followed nothing. That is the fault, and the same fault was in nine other stretches.

### The rule (proposed `ROAD_RULES.md` section 17)

1. **Rounded is for natural edges only**: river banks, forest, scrub. Their line follows the real bank or tree line, eased.
2. **Every man-made edge follows its real geometry from the map data**: straight runs, real corners, gates. That covers the airport fence, cantonment and colony walls, rail yards and rail embankments, road embankments and bunds, drains, toll plazas and works at interchanges.
3. **A man-made edge is never smoothed.** It is simplified to 12 m at most, so a real corner stays a corner.
4. **Where the real feature runs on out of sight**, the edge leaves it along another real straight line (a taxiway, a track, a road), never along a curve of our own.

### The airport edge

The airport in the map data (`aeroway=aerodrome`, Indira Gandhi International Airport) is 7.0 by 4.3 km. Carried into the game it is 5.2 by 2.5 km: true scale at Terminal 3 and to the west of it, squeezed on the highway side. It reaches from the highway (x -5.2) to x -10.4.

**Where the edge runs.** `edge_airport.png`, lower panel.

| Side | The edge |
|---|---|
| North | The real north boundary of the airport, from where the cantonment wall ends at the highway, west past the heads of runways 09/27 and 10/28. 37 real corners along the whole stretch |
| West (far side) | The real boundary where it is near. Beyond 1.7 km west of the terminal (x -9.1) the airfield is cut along one straight line across it. The two southern runways run on past that line as lights into haze. No road and no part of the M38 set can see that far. Why cut at all: the full airfield would put ground 1.3 km further out than anything else in the map, and the map has a reach limit of 8.19 km from its centre (`TECH.md`, float precision) |
| South | The real south boundary, along the outside of runway 11R/29L, back to the highway at Rangpuri |
| East (the city side) | Not the edge. Here the fence is inside the map. The player meets it along the airport road and behind Mehmaanpur |

The stretch is 10.4 km. The balloon was 7.6 km.

**What is drawn, and at what level of detail.**

| Thing | From the map data | In the game |
|---|---|---|
| The fence | The boundary | A 3 m wall, or chain link with barbed wire, where a road or the set can see it. Lights every 50 m. A watchtower at each real corner in view. Gates where a kept road meets it |
| Runways | 09/27, 10/28, 11L/29R, 11R/29L | Four straight strips between their real ends, with lights. 2.0 to 2.5 km long in the game (2.3 to 3.8 km real). Backdrop, except the stretch inside the set |
| Taxiways | 56 km of them | Flat painted ground. Backdrop |
| Aprons and terminals | 65 outlines | Terminal 3 is built (block AR-01). The others are backdrop shells |
| The perimeter road | 12.4 km of service road along the fence, inside it | Real line. Drivable only inside the set (M38). It replaces the invented loop of the old sketch |
| Terminal 3 forecourt and approach | The real roads | True scale, open (block AR-01) |
| Planes | | On final approach over the highway to runways 28 and 29, as designed |

**Three things the real perimeter shows up.** Each changes something already decided. None is executed.

1. **Udaan City cannot stay where it was sketched.** Block AR-02 was put half way along the airport road. With the real airport drawn, that spot is on the aprons between the runways. The real hotel district is at the east tip of the airport, by the highway. The owner accepted "kept as designed" this morning, before this was visible. **I now recommend the other option: move Udaan City to its real site by the junction.** Cost: its tile ids, and the Udaan City Metro gate moves with it.
2. **The airport road cannot be a straight line.** The hand-drawn road of step 1 crosses two taxiways and an apron. On execution it is the real approach road: from the Mehmaanpur junction round the south of the cargo aprons to the forecourt, outside the fence all the way.
3. **The apron set (AR-S1) sits partly outside the real boundary.** It moves onto the real apron in front of the terminal piers, 250 m east.

### Every other stretch, checked against the rule

| Stretch | Kind | In the first sketch | Now on `edge_plan.png` | The real line it must follow on execution |
|---|---|---|---|---|
| The Yamuna, three stretches | Natural | Rounded | Rounded | The river bank and floodplain edge of the map data |
| The Central Ridge forest | Natural | Rounded | Rounded | The forest edge of the map data, 50 m beyond the fence |
| Rangpuri hill and the expressway wall | Mostly natural | Rounded | Rounded | The scrub edge, and the expressway's own boundary wall where it has one (straight) |
| Aravalli scrub and farm walls | Mostly natural | Rounded | Rounded | The scrub edge. Farm walls are straight, plot by plot |
| **The airport** | Man-made | **Smoothed. Wrong** | **Real perimeter** | Done in this plan |
| **ISBT stack and the GT Road naka** | Man-made | Smoothed. Wrong | Straight runs | The flyover and its ramps |
| **Civil Lines walls and the rail cutting** | Man-made | Smoothed. Wrong | Straight runs | Compound walls along the real streets, then the cutting's two sides |
| **The rail yards and Idgah hill** | Man-made | Smoothed. Wrong | Straight runs | The yard boundary (`landuse=railway`) and its outer track |
| **Delhi Cantonment walls** | Man-made | Smoothed. Wrong | Straight runs | The cantonment boundary (`landuse=military`) |
| **The Gurugram toll plaza** | Man-made | Smoothed. Wrong | Straight runs | The plaza apron, square to the road |
| **Golf course, Siri forest and colony gates** | Mixed | Smoothed. Wrong for the walls | Straight runs | The golf course wall and the colony walls (straight). The forest edge (eased) |
| **The Barapullah nallah and the ring railway** | Man-made | Smoothed. Wrong | Straight runs | The drain's centre line and the track beside it |
| **The NH-9 embankment and the temple grounds** | Man-made | Smoothed. Wrong | Straight runs | The road's centre line, 150 m off it. The temple compound wall |
| **The rail embankment behind Laxmi Nagar** | Man-made | Smoothed. Wrong | Straight runs | The track, 20 m beyond it |
| **The east bund** | Man-made | Smoothed. Wrong | Straight runs | The bund line and the colony walls at its foot |

So 11 stretches were smoothed where they should be straight. One is fixed from the map data in this plan (the airport). The other ten are redrawn as straight runs between their corners on `edge_plan.png`, and each is fitted to the real line named above when the plan is executed. A check then measures it: no point of a man-made stretch more than 15 m from its real line.

## 8. The Metro

Owner, 2026-11-16, on the centre of `roads_main_overview.png`: the Metro is thin blue lines, scattered and broken. They stop and start, all have one colour, there are no stations, and they read as one tangle round CP. Most of the centre is underground in reality, so "above ground" is wrong there.

All true. A proposal follows. Nothing is executed. Pictures: `metro_map.png` (the whole network), `metro_map_centre.png` (the centre), `roads_main_overview_metro.png` (the overview with the proposed layer in place of the old one; the old overview is untouched).

### Why it came out this way

| Cause | |
|---|---|
| The pilot was drawn from the wrong source | Inside the built pilot the drawing took the baked rail features. They carry no line name and no level. So 25 pieces were all drawn in one blue as "above ground", tunnels included |
| Every line stops at the pilot outline | Step 1 cut each line where it enters the pilot, as it does for roads. So no line runs end to end |
| Drawn track by track | Outside the pilot the layer is 53 separate pieces of track (both directions, crossovers), not six lines. Six of their ends are loose inside the map |
| No stations | None was drawn |

### The proposed layer

Built from the map data for the whole frame, the pilot included (`metro_plan.json`). One chain per line, found on the track graph between the line's two ends. Levels are the tunnel and bridge tags of the map data, stretch by stretch. Heights are the design values of Stage 1 section 8.

| Line | Km in the map | Underground | At grade | Elevated | Portals | How it enters and leaves |
|---|---|---|---|---|---|---|
| **Yellow** | 20.1 | 15.0 | | 5.0 (+11 m) | 1 | North: in tunnel under Civil Lines, past the GT Road naka. South: on its viaduct beside MG Road, over Gurugram |
| **Blue** | 8.9 | 2.3 | 0.9 | 5.7 (+10 m) | 5 | West: on its viaduct over the Ridge edge at the statue, on over Karol Bagh. East: on its viaduct over the rail embankment behind Laxmi Nagar |
| **Airport Express** | 11.8 | 8.0 (to -25 m) | | 3.8 (+18 m) | 2 | Starts at its real terminus, New Delhi station. Leaves in tunnel under the airfield, west of Terminal 3 |
| **Violet** | 13.8 | 13.7 | | 0.1 | 1 | Starts at its real terminus, Kashmere Gate. Comes up at the Barapullah drain and leaves south on a viaduct |
| **Pink** | 7.6 | 7.6 | | | 0 | Gates only, as signed: Nalini Nagar and Nizamuddin. No track is built |
| **Rapid Metro** | 2.0 | | | 2.0 (+10 m) | 0 | A loop at Cyber City |
| **Red** (skyline only) | 4.2 | | | 4.2 (+12 m) | 0 | Crosses the north on its viaduct: in over the Civil Lines walls, out over the river |
| **All** | **68** | 46.6 | 0.9 | 20.8 | 9 | |

**In the centre** (`metro_map_centre.png`), as the owner says:

- The Yellow Line is underground from the north edge through Kashmere Gate, Chandni Chowk, *Kagazi Bazaar*, New Delhi, *Connaught Place* and Central Secretariat, and on to the south.
- The Violet Line is underground from Kashmere Gate through Lal Qila, Jama Masjid, Delhi Gate, ITO, Mandi House, Janpath, Central Secretariat and *Nawab Market*.
- The Blue Line comes in on its viaduct from the statue, goes down between RK Ashram Marg and *Connaught Place*, runs underground through Barakhamba Road and Mandi House, and comes up before Supreme Court. It is on a viaduct at Indraprastha, at grade at the river yard, and on a viaduct again at Laxmi Nagar.
- The Airport Express is underground from New Delhi station to the Ridge.

**Stations.** All 31 of the design, each on its line, with the game name (invented names in magenta italic on the maps).

- 28 take their place from the station of the map data. Three keep the design mark, moved onto the line: Qutub Minar and *Mall Mile* (on the hand-drawn viaduct beside MG Road), and *Udaan City* (it follows its block: see section 7).
- Seven moved more than 250 m from the sketch mark to the real station: Qutub Minar 828 m, Hauz Khas 617 m, Shivaji Stadium 394 m, Central Secretariat 341 m, Terminal 3 317 m, *Nawab Market* 315 m, *Nizamuddin* 284 m.
- The three fully built stations are ringed in red: *Connaught Place*, *Kagazi Bazaar*, Laxmi Nagar. Stations with no gate (Barakhamba Road, Supreme Court, Shivaji Stadium, Janpath) are grey.

**Two places where the real line and the edge disagree.** Both are for the owner (choices below).

1. **The Yellow Line between Hauz Khas and Qutub Minar.** The real tunnel runs up to 1 km east of Aurobindo Marg, under Malviya Nagar and Saket, which is beyond the proposed edge: 2.6 km underground and the first 290 m of its viaduct. Underground costs nothing, since no track is built. The 290 m of viaduct must be inside the edge.
2. **The Pink Line.** 4.9 km of its tunnel between the two gates passes under South Extension and Lajpat Nagar, beyond the edge. As signed, it is gates only, so nothing is built there.

### The rule (proposed `ROAD_RULES.md` section 18)

| Rule | In words | Test |
|---|---|---|
| **M1 Unbroken** | Each Metro and rail line is one chain inside the map. It does not end, break or jump | One chain per line. No step between two points over 60 m that is not track in the map data |
| **M2 It ends only at a real end** | A line ends at its real terminus station or runs out through the edge. Nothing else | Each end is one or the other. A gates-only line (Pink) ends at its gates and has no track |
| **M3 Real levels** | Underground, at grade or elevated on every stretch as the real line is. A portal wherever it changes | Level per stretch equals the map data's tunnel and bridge tags |
| **M4 Nothing above ground beyond the edge** | Between its first and last point in the map a line may pass beyond the edge only underground | 0 km above ground beyond the edge |
| **M5 Stations on the line** | Every station sits on its line, with its game name | Each within 60 m of its line. Each named in the design's list |
| **M6 Its colour** | Each line is drawn in its real colour, end to end, on every map | Read on the map |
| **M7 The edge is a real exit** | A viaduct leaves over roofs into haze. A tunnel just carries on. A railway leaves in a cutting, behind a wall or over a bridge | Each line end names the edge stretch it crosses |

The check is in `tools/roads_metro.mjs`.

**Run on today's layer:** fails M1 (53 pieces outside the pilot, 6 loose ends, every line cut at the pilot outline), M3 (25 pieces in the pilot with no level, drawn as above ground), M5 (no stations), M6 (one colour in the pilot).

**Run on the proposed layer:** M1, M3, M5, M6 and M7 pass for all seven lines. Three things are left for execution. M4 fails once: 290 m of the Yellow Line's viaduct near Qutub Minar is beyond the edge. M2 fails once: the Yellow Line's hand-drawn viaduct stops 520 m short of the edge at Gurugram and must run on to it. And the Rapid Metro loop is three pieces of track in the map data, to be joined into one ring.

**Rail, same test, on today's layer:** 134 pieces of track outside the pilot, no loose end inside the map. The railways pass M1 as they are. The one change is the Rewari line (section 3).

### Choices for the owner (Metro and airport)

| # | Choice | Options | Recommended |
|---|---|---|---|
| 8 | Udaan City | (a) Move it to the real hotel site at the east tip of the airport, by the junction. (b) Keep the sketch position, which is now on the airfield, and carve the aprons away round it | **(a).** This reverses the choice accepted this morning. The real airport makes the sketch spot unbuildable as itself |
| 9 | The far side of the airport | (a) Cut straight across the airfield 1.7 km west of the terminal. (b) The full real perimeter, 1.3 km further out | **(a)**, for the reach limit |
| 10 | The Yellow Line near Qutub Minar | (a) Keep the real tunnel. Move the edge out about 300 m at Lado Sarai so the viaduct starts inside it. (b) Re-draw the tunnel under Aurobindo Marg, as the old sketch had it | **(a).** Real levels, real station, and the edge there is a wall either way |
| 11 | The Pink Line | (a) Gates only, as signed. (b) The whole line through the map at its real levels: a viaduct beside the Ring Road from Dhaula Kuan to Moti Bagh, and a bridge over the river at Nizamuddin | **(a).** (b) is about 3 km more viaduct and a river bridge for a line with two gates |
| 12 | Interchanges that do not fit | Where the layout has no room for a real interchange at true scale: (a) move the block outward by the missing metres, (b) cut the interchange to a plain junction | **Case by case, reported first.** Never a small flyover |

## If approved, what gets executed

In this order. **Done on 2026-11-16**, with the changes listed at the top of this file. What was left for step 2, and why, is in `STEP1_DONE.md` under "Not done".

1. `tools/roads_warp.mjs`: an interchange footprint for every interchange in blended ground (rule I1). Dhaula Kuan's footprint on the cloverleaf. The build check stays: no fold, least scale 0.15. Every footprint that does not fit is reported before anything else moves.
2. `tools/design_geo.mjs`: the new `MAP_EDGE`. Natural stretches eased along the real bank, forest and scrub lines. Man-made stretches fitted to their real lines (section 7). The airport stretch from `edge_airport.json`. The closure list becomes exits, turn-backs and closed arms.
3. `tools/roads_main.mjs`:
   - Nothing inside an interchange footprint is re-drawn. The two sides of a divided road are re-drawn as one pair.
   - Three new corridors: Mother Dairy Road, NH-9 east to the naka, the Bhogal road at Sarai Kale Khan.
   - MG Road and NH-48 drawn on to IFFCO Chowk and the toll.
   - The airport road on its real approach. The real perimeter road in place of the invented loop.
   - The south half of Pushta Road out. The Rewari line out.
   - The Metro layer from `metro_plan.json` in place of the old one, the pilot included.
   - Then `main_network.json` and every drawing are made again, with the drawing rule I5 and the Metro colours.
4. The three checks run after every build and fail it: `roads_check_interchanges.mjs`, the Metro and rail test of `roads_metro.mjs`, and the edge test (every block inside, no usable road within 150 m of the edge, no man-made stretch more than 15 m from its real line).
5. `ROAD_RULES.md`: sections 16, 17 and 18 lose the word "proposed". Section 10 gets the rule "no main road runs into a barricade", the exit, the turn-back and the closed arm, with the cap on works.
6. The block sheet: the six Gurugram blocks beside NH-48 (accepted). Dhaula Kuan's hero strip onto the cloverleaf. The apron set onto the real apron. Udaan City, if choice 8 is taken.
7. Stage 1 sections 3, 4, 5 and 11 and the gap map: redrawn to match. `MAP_DESIGN.md` decision 8 reworded. Akshardham moved from skyline to near landmark.
8. `STAGE4_GREY_TEST.md`: the map edge check reads the new line. Four exits each turn the scripted driver back.
9. `DEFERRED.md` (by the orchestrator): the south half of Pushta Road as cut. The Ring Road completion, the Geeta Colony bridge and the full Pink Line as held.

Step 2 then starts on the new edge.
