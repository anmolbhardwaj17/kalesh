# Kalesh map audit

Written 2026-11-15 for Anmol, by an agent that designed none of this map. Task P2-123.
Question: is the map a good place to play. Is it too big or too small. What is missing. What should go.
Nothing was changed. This file is the only output. It builds on the system audit (`harness/reports/audits/SYSTEM_AUDIT.md`, S3 "wide before deep") and does not repeat it.

## Summary in 10 lines

1. **Size: too big, by about three times.** The pilot alone is 21.8 km2 with 469 km of street (measured). That is already a whole shipped city: GTA IV's Liberty City is about 16 km2, Watch Dogs 2 is about 11 km2 of land. The release plan is about 75 km2 of dense city, and the scope trim of 15 Nov made it bigger, not smaller (68 to 75).
2. **What is right.** The place list, the real positions, the far loop and the pilot choice are good. What is wrong is the idea that every street in the frame is reachable and finished. Keep the 75 km2 as a frame. Finish about 9 to 10 km2 as walkable blocks, about 135 km of main road as drive-through frontage, and make the rest backdrop.
3. **Gameability: good in the pilot, weak beyond it.** Nothing can be played yet except a free drive, so this is a design reading, not a playtest. The pilot is a very good map for the auto driver and the fixer and a good one for the cop. The full map is sized for a car, but the first lead drives an auto: Laxmi Nagar to Cyber City is about 37 minutes by auto and 19 by car. GTA V end to end is 6 to 15.
4. **The map is planned by area and by look, never by play.** No block has a purpose. Two thirds of the pilot's street length (308 of 469 km) is minor road, most of it unnamed. The fix is a block sheet: every 250 m block gets a purpose, a reach class, an anchor and a day and night schedule, and the bake checks it.
5. **The signed content fits a small map.** 67 missions, about 40 stranger missions and the activities are about 200 authored things. That is under 3 per km2 on 75 km2. On 9.5 km2 of walkable city it is about 20 per km2, which is Los Santos city density.
6. **Biggest missing: depth, not districts.** Interiors (the story needs about 22 sets, the plan says "a few"). Old Delhi's roofs and courtyards. The Metro as fast travel and as a way to find your way (its three lines trace this map's spine exactly). Honest poverty before Act 4. One big street market on the Ring Road arc (Sarojini Nagar sits on the corridor anyway).
7. **Biggest unnecessary.** Karol Bagh as a district (one story beat; keep the Hanuman statue as an edge landmark). Sadar Bazar as its own place (merge into Old Delhi). The Lutyens carpet (keep the avenues, the rest is walls). About 20 km of generated corridor with no purpose. And building phases P7 and P8 (about 50 km2 of map) before one Act 2 mission exists.
8. **Compression: the 8 km + 0.35 rule works for play. Keep it.** Far legs are 4 to 5 km, they form a loop, and each is 2 to 3 minutes by car. The east bank is worth it and should stay small. Corridors are unproven and empty by design: give them real beats (Sarojini, Dhaula Kuan, the Shiv Murti, the border, the mall mile).
9. **A planning bug.** Malcha Mahal is pinned about 3.6 km north of its real place. The plan says 28.642 N. The Delhi archaeology page says 28.6096 N, at Bistdari Road in Chanakyapuri. That is beside Sardar Patel Marg, the one link the plan marks "stretch, priority 5", outside the drawn centre outline.
10. **First slice to finish: the M01 route, as three golden blocks.** Start with the Red Fort crossing on Netaji Subhash Marg (about 300 m). Then one gali. Then the Ajmeri Gate forecourt of New Delhi station. Then build by mission order through Act 1. After that the map grows with the acts.

## How I judged, and the limits

- I read GAME.md, STORY.md, the mission list, DELHI_WORLD.md, the scope sketch, the district files, the pilot bake report, the road graph, the backlog and your map messages in the inbox.
- Numbers marked "measured" come from the bake (`harness/reports/map/health.json`) or from my own sums over `data/pilot_centre/graph_repaired.json` and `harness/data/districts/*.geojson`. Everything else is an estimate and says so.
- Reference game sizes are fan measurements. Studios do not publish them. Sources disagree. I give ranges and links at the end.
- **The biggest limit: the game cannot be played.** Only the free drive (FD0) exists. There is no traffic, no people, no mission. So "is it fun" is judged from the plan and the road network, the way a designer reads a paper map. The first real answer comes when M01 is playable.
- Drive times use straight-line distance times 1.3 for road length, and these average speeds: auto 35 km/h, scooter 50, car 70 in the city and 100 on an expressway. Top speeds in GAME.md are 65, 90 and 140. Averages in traffic are about half of top speed.

## The map today, in numbers

| What | Number | Source |
|---|---|---|
| Pilot outline | 21.8 km2, box 4.7 by 6.2 km | measured, health.json |
| Pilot street length | 469 km. 161 km major (trunk, primary, secondary, tertiary). 308 km minor (service 143, residential 140, others 25) | measured, graph_repaired.json |
| Named streets in the pilot | 309 names, 196 km. Unnamed: 273 km | measured |
| Open to cars in the pilot | 385 km | measured, health.json access |
| Junctions, signals, gali lanes | 2,803 junctions, 66 signals, 639 gali lanes | measured, lanes |
| Buildings, tiles | 34,489 buildings in 389 tiles of 250 m | measured |
| Landmarks placed in the pilot | 246: 3 hero, 36 signature, 207 marker | measured |
| Focus district outlines | CP 0.70, India Gate 0.67, Chandni Chowk with Red Fort 2.64, Laxmi Nagar 0.61, Qutub and Mehrauli 1.99, Airport T3 2.92, Cyber City 1.68 km2 | measured from the outlines |
| First release frame | about 75 km2, map box 15.8 by 16.1 km | estimate, DELHI_WORLD.md 0.5 |
| Before the trim | about 68 km2, map box 13.0 by 13.4 km | estimate, DELHI_WORLD.md 0 |
| Story missions inside the pilot frame | about 36 of 67 | my count from milestones.json |
| Playable today | the free drive only | milestones, backlog P3 and P4 not started |

Three things to notice.

- The pilot has 469 km of street. A golden street is about 150 m. The pilot is about 3,100 golden streets. Walking every street once at 5 km/h takes 94 hours.
- 54% of the story happens in the pilot, which is 29% of the frame. The other 46% is spread over about 53 km2. The far map is thin before it is built.
- The trim removed far places and added the true-scale south tongue, Karol Bagh and Sadar Bazar. True scale is the costly part. So the total went up.

## Comparison with the reference games

All sizes are fan measurements unless a studio is named. "City" means dense urban ground you can walk.

| Game | Real place | Map size | Of which dense city | Drive across | How it compresses | What Kalesh should take |
|---|---|---|---|---|---|---|
| GTA V | Los Angeles and its hinterland | About 76 to 81 km2 of land | Los Santos is about a quarter to a third: roughly 20 to 25 km2 (my estimate from the map, not sourced) | About 6 minutes in a fast car on the highway, 10 to 15 in normal driving | "We compress, we edit, we emphasise certain things." "We'll move entire districts about geographically." Starts from districts and works down (Aaron Garbut, art director). No real street grid is kept | Most of the map is cheap countryside. The city is one pilot in size. Content is packed into the city |
| GTA IV | New York | About 13 to 16 km2 with Alderney | Nearly all of it | A few minutes | Four boroughs shrunk to islands, each a few blocks of the real thing | A whole beloved game fits in less than the Kalesh pilot |
| Watch Dogs 2 | San Francisco Bay Area | About 22 km2, half of it water. About twice Watch Dogs 1 (Ubisoft) | About 11 km2 of land in four areas | Not found. Watch Dogs 1 was about 7 minutes | Four areas only: San Francisco, Oakland, Marin, Silicon Valley. "Silicon Valley was the area we had to shrink the most" (Dominic Guay). The nine counties are not there | Your look bar comes from a game with about half the pilot's land |
| Watch Dogs 1 | Chicago | About half of Watch Dogs 2 | Nearly all | About 7 minutes | Loop, a few districts, one rural corner | Same |
| Cyberpunk 2077 | Invented Night City | City core about 24 km2 by one estimate. About 75 km2 with the outskirts | 24 km2, very vertical | Not found | Invented, so nothing to compress. Dense and stacked | Depth (up and in) beats width |
| Yakuza (Kamurocho) | Kabukicho, Tokyo | About 0.3 km2. The real Kabukicho is about that size and fans say the game is close to it | All of it | Walked, 2 to 3 minutes end to end | Almost 1 to 1, one district, reused for 20 years | Yakuza 0 has 100 side stories in two such districts. Hundreds of things per km2. The smallest map on this list is the most loved for "there is always something" |
| Sleeping Dogs | Hong Kong Island | No reliable figure found. Small, four districts | Most | A few minutes | "Not geographically mapped, but tuned for gameplay" (fan wiki). The team dropped a bigger map | A city can feel right without one true street |
| Mafia 1 and 3 | Chicago mix, New Orleans | No reliable figure found | Mafia 3: ten districts and a bayou | Not found | Invented cities in the spirit of the real one | Not used for numbers |
| L.A. Noire | Los Angeles 1947 | About 20 km2, close to 1 to 1 | All | Long | Almost none: an accurate rebuild | The warning. Reviews: "entire blocks of painstakingly detailed and historically accurate city remain unseen because there is no reason to see them" |
| **Kalesh pilot** | Central Delhi | **21.8 km2 measured** | All of it, at true scale | Car 9 minutes, auto 19 (ISBT to Nizamuddin) | None inside the centre | Already the size of a full game city |
| **Kalesh release plan** | Delhi and NCR | **About 75 km2, estimate** | Nearly all of it is dense city | Car 18 minutes, auto 37 | None in the centre. Far blocks pulled in | 3 to 5 shipped cities in one |

What the table says. Shipped city games cluster at 10 to 25 km2 of dense city, made by hundreds of people. Kalesh plans about 75 km2 of dense city with one person and agents. The big games that are larger (GTA V) fill the extra with desert and hills, which cost little. Delhi has no desert. Every extra km2 here is buildings.

The other lesson is how they compress. None of them scales a city down evenly, and none keeps the middle at true scale. They delete the in-between and keep the places. Kalesh keeps the in-between: 14 of the pilot's 22 km2 is "everything between" the famous places.

## Drive times

Road length is straight line times 1.3. Minutes.

| Trip | Road km | Auto (35) | Scooter (50) | Car (70) | Note |
|---|---|---|---|---|---|
| CP to New Delhi station | 1.5 | 2.6 | 1.8 | 1.3 | Ideal fare length |
| Red Fort to New Delhi station (M01) | 2.9 | 5.0 | 3.5 | 2.5 | Good for a timed first mission |
| CP to ITO | 2.8 | 4.8 | 3.4 | 2.4 | |
| CP to India Gate | 3.1 | 5.3 | 3.7 | 2.7 | |
| CP to Red Fort | 4.3 | 7.4 | 5.2 | 3.7 | Upper limit for an auto leg |
| ITO to Laxmi Nagar | 4.6 | 7.9 | 5.5 | 3.9 | Bittu's commute, each way |
| Laxmi Nagar to CP | 7.3 | 12.5 | 8.8 | 6.3 | Too long to repeat |
| Kashmere Gate to Nizamuddin (the pilot and a bit, north to south) | 11.1 | 19.0 | 13.3 | 9.5 | 7.4 by car at 90 on the Ring Road |
| Khan Market to Hauz Khas (M26, a tail in an auto) | 8.0 | 13.7 | 9.6 | 6.9 | Far too long for a tail |
| CP to AIIMS | 9.6 | 16.5 | 11.5 | 8.2 | |
| AIIMS to Dhaula Kuan | 7.1 | 12.2 | 8.5 | 6.1 | Real length, no compression |
| Dhaula Kuan to T3 | 4.8 | 8.2 | 5.8 | 2.9 at 100 | Good expressway leg |
| T3 to Cyber City | 5.1 | 8.7 | 6.1 | 3.1 at 100 | Good expressway leg |
| Qutub to Cyber City (MG Road) | 6.5 | 11.1 | 7.8 | 5.6 | The weakest corridor |
| Hauz Khas to Qutub | 2.1 | 3.6 | 2.5 | 1.8 | Almost one place |
| CP to T3 | 14.3 | 24.5 | 17.2 | 12.3 | |
| CP to Cyber City | 16.8 | 28.8 | 20.2 | 14.4 | The docs say "about 5 minutes". That is a straight line from India Gate at a constant 140 km/h |
| Laxmi Nagar to Cyber City (end to end) | 21.7 | 37.2 | 26.0 | 18.6 | Flat out with no traffic: auto 20, car 9 |

Reference: GTA V end to end is about 6 minutes in a fast car and 10 to 15 driving normally. Watch Dogs 1 is about 7.

Reading. For a car on the expressway, the far map is fine. For the auto, anything past the pilot is a journey. The auto is the vehicle the player has for the first third of the game and for all of the driver's city life.

## What is good and should stay

- **The place list.** It reads like Delhi, not like a tourist poster. The rule "every place must give something no other place gives" is the right rule.
- **Real positions in the centre.** A Delhi player's own sense of direction works. The position tests are cheap insurance. The city's real structure is very readable: river on the east, Ridge on the west, the old walled city in the north, the Kartavya Path axis in the middle, CP as a hub with eight radials.
- **The pilot choice.** It holds all three first heroes, both stations, the ITO flyovers and the old city. Act 1 never leaves it and Act 5 comes back to it.
- **The far loop.** Dhaula Kuan, the airport, Cyber City, Qutub, Hauz Khas, AIIMS and back to Dhaula Kuan is a closed loop of about 24 km. Loops are what make chases work.
- **Designed sightlines.** Chandni Chowk ends on the Red Fort. Kartavya Path runs from Rashtrapati Bhavan to India Gate. The CP radials point at the Central Park flag. Lutyens and Shah Jahan did this part of the level design already.
- **"Districts and reasons to visit" in GAME.md.** The right instinct. It stops at the district. M2 takes it down to the block.
- **The road curation rule and the access model.** Blocking tiny lanes believably is the right tool. M1 asks for it to be used much harder.

## Findings

Ranked by how much each one decides whether the map is fun and finishable.

### M1. The finished area is three times what any team has shipped. Critical.

- **Evidence.** Pilot 21.8 km2 and 469 km of street, measured. Release frame about 75 km2. Liberty City about 16 km2, Watch Dogs 2 about 11 km2 of land, Los Santos city about 20 to 25. Your rule of 15 Nov: "I don't want anything where if the user goes there they feel why work was not done here". Under that rule every reachable street must reach the floor. At the pilot's street density, 75 km2 is about 1,600 km of street. The system audit already says the Watch Dogs 2 bar is not reachable across this area (S3 and its line 7).
- **Why it matters for play.** A player does not feel square kilometres. A player feels how often something happens. A big empty map plays worse than a small full one. Yakuza proves it at 0.3 km2.
- **Root cause.** The map has one state: reachable. Big games have three.
- **Fix: reach classes, as data, checked by the bake.**
  - **Class A, walk.** Every street open, on foot and by vehicle. Full floor at close range. Life, interiors, things to do. Target for the whole game: 9 to 10 km2. That is about the land of Watch Dogs 2.
  - **Class B, drive.** Main and named roads only. The frontage is finished for driving speed and for the footpath. Side lanes are closed the way Delhi closes them: colony gates, compound walls, a parked tempo, a water board trench, a police barricade. Target: about 135 km of street.
  - **Class C, backdrop.** Not reachable. Shells, trees, lights at night. Seen from roads, flyovers and roofs.
  - Every 250 m block carries its class. The bake closes every road that leads from A or B into C, and fails if a closed road ends in a bare stub. The coverage sweep runs only where the player can go.
- **How this changes the plan.** The frame stays 75 km2 and seamless. The finished ground drops to about a quarter. Reachable street drops from about 1,600 km to about 325 km. The map size stops being a promise and becomes a number that the golden street's measured cost can move up or down, block by block.

### M2. The map is planned by area and look. No block has a purpose. Critical.

- **Evidence.** `districts.json` holds four districts and a planned list. The new zoning task P2-121 is about building style only. GAME.md gives each district one activity and one discovery. There is no data anywhere that says what a block is for. In the pilot, 273 km of street has no name and 308 km is minor road. The bake report counts 246 landmarks, but 207 are massing markers with no play. There is no count of things to do, because there are none yet.
- **Why it matters for play.** Players remember blocks, not districts: "the lane behind the gurudwara where the rooftop route starts". A block with no purpose is where the player asks why it exists. It is also where an agent has nothing to aim at, so it fills it with generic boxes.
- **Root cause.** The pipeline runs from map data up. Play was to be added later, per mission.
- **Fix: a block sheet. This is the play layer that sits over the district look layer.** One record per block (a 250 m tile, or a group of up to four bounded by real streets):
  - id and district (the look comes from P2-121);
  - reach class A, B or C;
  - purpose in one line ("spice wholesale, porters, Danny's debt run, roof route starts here");
  - anchor: one local landmark a player can name (a shrine, a clock, a cinema front, a tree, a gate);
  - things to do, by kind, with a target count (M10);
  - missions, strangers and activities that use it;
  - schedule type for day and night (M13);
  - state: blockout or final (from the system audit).
- **Checks.** A class A block with no purpose and no anchor fails the bake. A block nobody claims is class C by default. The dashboard heat map shows class and purpose next to style, so you review one picture.
- **How this changes the plan.** The pilot has 389 tiles. Most get a default from data. The planner writes purposes for the class A ones, about 70 in the pilot. That is a short list you can read in ten minutes and correct once.

### M3. The first lead drives an auto, and the map past the pilot is sized for a car. Critical.

- **Evidence.** The drive time table. Auto top speed 65 km/h (measured 61.9 in the P0 bench). Bittu lives in Laxmi Nagar and works in CP: 12.5 minutes each way. Act 2 sends him to Cyber City (M21): 37 minutes from home. GAME.md lists "long, well paid airport fares": 25 minutes. M26 is a tail from Khan Market to Hauz Khas in the back of an auto: about 14 minutes of following a car.
- **Why it matters for play.** GTA's longest story drive is 5 to 6 minutes, with dialogue written to fill it, and players still complain. A tail longer than 3 minutes is the most disliked mission type in the genre. For the auto, the pilot alone is already as "big" as Los Santos is for a sports car.
- **Root cause.** Distances were checked in a straight line at top speed ("Cyber City about 5 minutes"). Nobody timed a leg at the lead's real speed.
- **Fix: a travel budget, checked by a tool, plus two ways to skip.**
  - Rule in the mission acceptance template: a normal leg is 3 minutes or less at the lead's average speed. A long leg is 6 or less and has written dialogue. Each act may have one journey of up to 10 minutes as a set piece (the first night drive to Gurugram is a good one). The planner's route tool times every leg on the lane graph and fails the plan when a leg is over.
  - That gives working radii: auto 1.75 km normal and 3.5 km long. Scooter 2.5 and 5. Car 4 and 8.
  - Fares stay inside a service ring around the stand. Far fares are special, rare and well paid.
  - Trip skip: as a passenger, or after the first time you drive a route, hold a key to skip to the end (GTA's taxi).
  - Metro fast travel between stations, moved from LATER to RELEASE. See M8.
  - For far missions, the mission starts there, or the story gives Bittu a car.
- **How this changes the plan.** The mission list stays. Some start points move. M26 becomes a 3 minute tail from INA to Hauz Khas, with the Khan Market start as a cutscene.

### M4. The centre is kept at true scale with all of its in-between. Nobody ships that. High.

- **Evidence.** 14 of the pilot's 22 km2 lie between the focus districts. The release centre block is about 45 km2 west of the river. The Lutyens bungalow zone alone is 22 to 29 km2 in real life, depending on the source. It is tree tunnels and walls. GTA V's version of that kind of place is 2 to 3 km2. Garbut: "I'd never want to rebuild a city. I think that would be a lot less satisfying both for us to build and for the player to play."
- **Why it matters for play.** True scale gives long legs between things to do. It also spreads the art budget thin, which is S3 in the system audit.
- **What I do not recommend.** Re-opening the signed true scale. The positions, the tests and the pipeline are sound, and real bearings help Delhi players.
- **Fix.** Keep true positions. Stop treating the centre as one open carpet. Under M1, the in-between becomes class B avenues and class C backdrop. Lutyens is the model case: the avenues and roundabouts are class B and are fast and fun to drive. Everything behind the walls is class C by nature, because in real life you cannot go in either. Only the blocks a mission uses are class A.
- **How this changes the plan.** The centre block's reachable ground falls from about 45 km2 to about 6 km2 of class A and about 90 km of class B street, with no change to where anything is.

### M5. The phase plan builds about 50 km2 of map before any Act 2 mission exists. High.

- **Evidence.** Backlog: P7 "the rest of the centre block", P8 "the far south", then P9 Act 2, P10 Act 3, P11 the river, P12 Act 4. P7 and P8 hold map tasks only. Their goals still name Vasant Kunj, Shahdara and Noida, which were dropped on 15 Nov.
- **Why it matters for play.** It is "wide before deep" one level up. Map built without its missions gets built for nobody, and then rebuilt when the mission arrives and needs a different lane, roof or gate.
- **Fix: the map grows with the acts.** Each act's phase builds its own blocks: the class A blocks its missions and side chains claim, and the class B spine needed to reach them. Rule for the planner: no block is built to class A before a mission, a stranger chain or an activity claims it in the block sheet. Districts open through the story anyway (pillar 3), so this is also the order the player meets them.
- **How this changes the plan.** P7, P8 and P11 fold into the act phases. Each act ends as a build you could release.

### M6. About 20 km of corridor is generated fill with no purpose, and none of it has been built or tested. High.

- **Evidence.** DELHI_WORLD.md 0.5: NH-48 about 6.5 km, MG Road about 5 km, the airport road 2 km, the Aurobindo Marg link 1 km, all "lined with generated Delhi-style city blended from the neighbouring areas". The Ring Road south arc is 5.4 km at real length through "government flats". The south tongue is 4.5 km of real Aurobindo Marg through "curated fill". No corridor exists in the game yet. The pilot has no generated fill at all.
- **Why it matters for play.** 26 km of road with nothing on it is 17 minutes of driving at 90 km/h to see once. Generated fill that blends two areas is, by design, a place with no identity. It is also where "why was work not done here" will come from.
- **Fix: corridor beats, taken from what is really on those roads.** A corridor is class B. It gets one beat every 500 m: something to see, pass under, stop at or be stopped by. The real roads supply them:
  - **Ring Road south arc:** the AIIMS flyover, Sarojini Nagar market, the Bhikaji Cama Place towers, the Moti Bagh flyover, Dhaula Kuan.
  - **NH-48:** the Dhaula Kuan loops, the cantonment wall, the Mahipalpur hotel strip with its neon (a fixer place), the giant Shiv Murti by the road, the Aerocity turn, the border with its police post, then the Cyber City towers ahead. That last view is a first-sight moment.
  - **MG Road:** the Metro viaduct beside the road, farmhouse gates and one wedding venue (the baraat chase lives here), the state border with its liquor shops and police post (a ready barricade for the cop), then the mall mile.
  - **Aurobindo Marg in the tongue:** the Lodhi Colony murals, Safdarjung's Tomb, INA and Dilli Haat, AIIMS, Green Park.
- **Check.** A dead-stretch detector in the map report: fail any class B run longer than 600 m with no beat, any class A run longer than 150 m with nothing to do.
- **Test before trusting.** Build 1 km of NH-48 as a bench before the far south is planned. If generated frontage cannot pass at driving speed, the far blocks need a different join, and it is better to know that now.

### M7. Interiors are a hidden scope. The story needs about 22. The plan says "a few". High.

- **Evidence.** GAME.md: "Interiors (a few: police station, safe houses, a dhaba). Most buildings closed." The missions name: the GB Road stairs (M15), a rooftop bar and parking ramps (M13), a tower basement, counting room and control room (M24), the Gymkhana lounge (M19), the gala (M22), the hospital (M20, M43, M48), the farmhouse (M27), a TV studio (M29), station platforms and trains (M30), Malcha Mahal (M31, M44), an evidence room and a records basement (M33, M54), hotel service stairs (M36), the airport apron (M38), the den's stairs and roofs (M40), Jaggi's room (M41), the factory godown (M42, M64), a Metro tunnel (M58), a bungalow (M60), CP roofs (M62), the old city roofs (M63), the Red Fort ramparts (M65).
- **Why it matters for play.** The fixer's whole fantasy is indoors and on roofs: hotels, godowns, back rooms. A city of closed boxes serves the driver and starves the fixer.
- **Fix: an interior budget and one modular kit.**
  - **Open shopfronts, many.** Delhi shops are one room deep with a shutter. In class A market blocks, build them as real rooms from a kit of 8 to 10 shop types. This is cheap and true to the place.
  - **Hubs, 10 to 12, always open.** Bittu's home, Danny's room, Meera's station, a safe house per act, Palika Bazaar (a real underground market under CP: the best single interior in Delhi for this game), one dhaba, one chai stall with seats, the station concourse, one Metro station kit, a hospital lobby, a bar.
  - **Mission sets, about 22, open only in their mission at first.** All from one kit: stairwell, corridor, room, godown, basement, roof.
  - The block sheet lists each interior under its block, so the count is visible and the phase plans carry it.

### M8. The Metro is the map's skeleton and the plan treats it as scenery. High.

- **Evidence.** GAME.md: "Metro as a ride (fast travel between stations): LATER. The Metro train runs on its track as scenery from RELEASE." Now look at the lines against the map. The Blue Line runs Karol Bagh, RK Ashram, Rajiv Chowk, Mandi House, Pragati Maidan, across the river to Laxmi Nagar: Bittu's exact commute. The Yellow Line runs Kashmere Gate, Chandni Chowk, New Delhi station, Rajiv Chowk, INA, AIIMS, Green Park, Hauz Khas, Qutub Minar, MG Road, Gurugram: the game's whole north to south spine. The Airport Express runs New Delhi station, CP, Dhaula Kuan, Aerocity, T3. Three lines, and every district in the plan except the Ridge has a station on one of them or a short link to one (Cyber City by the Rapid Metro).
- **Why it matters for play.** It solves M3 in the most Delhi way there is. It gives the flat city a line to steer by: people in Delhi give directions by Metro station and pillar number. And every Delhi film since 2005 has it in frame.
- **Fix.** Stations are fast travel nodes at RELEASE: walk in, pay, a short ride shot, walk out. One station kit, about 20 stations. Viaducts and pillar numbers are part of wayfinding (M9). The train as a race rival stays as planned. A rideable car interior can wait.

### M9. A flat city under trees is hard to steer through. Wayfinding needs to be designed. Medium.

- **Evidence.** Central Delhi has no hill a player can see and few towers. India Gate is 42 m. The tree canopy in Lutyens blocks every long view. Old Delhi's lanes block the rest. Hero and signature landmarks in the pilot: 39 in 21.8 km2, about one every 750 m. That is one every 80 seconds by auto and one every 8 minutes on foot.
- **Why it matters for play.** If the only way to find the station is the minimap, the player watches the minimap, not your city.
- **Fix: three layers, each with a check.**
  - **Compass landmarks.** A set of tall things, one per direction, kept visible: the Central Park flag (CP), the Civic Centre tower and the Barakhamba towers (centre and north), Vikas Minar (ITO, east), the Jama Masjid minarets and the Red Fort (north east), the Rashtrapati Bhavan dome (west end of the axis), the Hanuman statue (west), Qutub Minar and the Cyber City towers (south). Check: from sample points on every class A and B road, at least one is in view. The bake has the heights to test this.
  - **Vistas.** Every hero street keeps its end landmark in view: no tree, sign or LOD pop may block it. Checked by fixed shots.
  - **Local anchors.** One nameable thing per class A block (M2), about every 150 m. Plus the things Delhi itself uses: the big green direction boards, Metro pillar numbers, the old city gates.

### M10. Things to do: the plan gives about 3 per km2. Set a target and count it. Medium.

- **Evidence.** 67 story missions, about 40 stranger missions, about 25 district activities, about 25 stamps and about 40 collectibles is about 200 authored things. On 75 km2 that is under 3 per km2. GTA V has roughly 500 to 700 across its map by my rough count of the public checklists (69 story missions, 58 Strangers and Freaks, random events, collectibles, shops), most of them in the city: about 15 to 20 per km2 there. Yakuza 0 has 100 side stories alone in about 0.6 km2. The Witcher 3 team worked to "something every 40 seconds".
- **Fix: targets by class, counted per block by the map report.**
  - **Class A: 25 to 40 per km2.** Something every 150 to 200 m of street. Per block of 250 m: one anchor, one or two usable things (a vendor, a stand, a shop, an interior, a roof route), and on average one authored thing (a mission, a stranger, an activity, a collectible).
  - **Class B: 3 to 4 beats per km of road.** Something every 15 to 20 seconds at city speed.
  - **Corridors: one beat per 500 m.**
  - Whole release: about 300 things in class A and about 450 beats in class B. About 200 authored, the rest from systems (fares, calls, jobs, vendors, random events).
- **The good news.** Your signed content is the right amount for about 10 km2 of walkable city. It is only thin because it was spread over 75.

### M11. Too many places of the same kind. The "something new" rule was not applied inside the centre. Medium.

- **Evidence.** Chandni Chowk, Khari Baoli, Sadar Bazar, Daryaganj, Paharganj Main Bazaar, GB Road, Karol Bagh, Gaffar Market, Janpath, Palika, INA and Dilli Haat are all crowded market streets. In the area data, Chandni Chowk main, GB Road and Paharganj share one archetype (`old_city_bazaar`).
- **Why it matters for play.** A player who has seen one generated bazaar has seen six. The rule you set on 15 Nov should bite here too.
- **Fix: an identity card per market, in the block sheet.** Trade, street section, the one prop you see everywhere, sound, and the one activity. Chandni Chowk: the sandstone walking street, cycle rickshaws, the Red Fort at the end. Khari Baoli: spice sacks, porters, sneezing, the Gadodia roof. Kinari and Dariba: wedding glitter and silver. Chawri Bazar: brass, paper, the deepest Metro station. Jama Masjid's food lanes: smoke and night crowds. Daryaganj: books on Sunday only. Paharganj: backpackers, hotel touts, neon. GB Road: hardware below, the story above. Where two cards read the same, merge the places. Sadar Bazar and Karol Bagh's market fail this test (see "Places").

### M12. Districts that cost a lot and are used once. Medium.

- **Evidence**, from GAME.md "Districts and reasons to visit": Karol Bagh, 1 story beat (M12, a phone unlocked at Gaffar Market). Hauz Khas, 1 (M26). India Gate, 1 (M61). Purana Qila and the Zoo, 1 (M46, by the High Court). Daryaganj, 1. Sadar Bazar, 1 (M58). Dhaula Kuan, 2, both as a route.
- **Fix: a use rule.** A place needs three uses (story, stranger chain, activity or city life hub) to be a class A district. With one or two it is a single hero block on a spine, or a facade, or skyline. India Gate passes on other grounds: it is a first hero, the evening fare hub and the Act 5 chase. The others are handled in "Places".

### M13. Day and night are not in the map data. Medium.

- **Evidence.** The city life table is planned "by district and time of day" (P6-001). Nothing says what a block does at night: which shutters are down, where the crowd goes, what the traffic is.
- **Fix: a schedule type per block**, with four slots (dawn, day, evening, late night). See question 5 below for the table. One data file drives shutters, crowd level, vendors, lights and traffic mix. Act 5's election night is then one more state on the same system, not new art.

### M14. The plan's own numbers are estimates, and one place is wrong. Medium.

- **Evidence.**
  - "About 75 km2" has never been measured. The centre block outline "is not drawn yet" (`districts.json`).
  - "Cyber City about 5 minutes by car" is a straight line at top speed. On roads from CP it is 11 to 14.
  - Malcha Mahal: DELHI_WORLD.md and the scope sketch pin it at 28.642, 77.202, on the Ridge near Paharganj. The Delhi archaeology department lists it at Bistdari Road with latitude 28 36 34.69 N, which is 28.6096. Wikipedia places it in Chanakyapuri next to the ISRO earth station. That is about 3.6 km south of the pin, and about 4.3 km west of India Gate. It is outside the centre outline on the sketch, and it sits by the Sardar Patel Marg link that the plan marks "stretch, priority 5". Two story missions (M31, M44) and a side chain need it. The bake's position test would have caught this, but only when the landmark's line is added at bake time, long after the district was planned around the wrong spot.
  - A second haunted lodge, Bhuli Bhatiyari ka Mahal, really is on the Ridge near the pinned spot, close to the Hanuman statue. I believe that is how the two got mixed up. To be checked against the map data.
  - Phase goals P8, P10 and P11 still name Vasant Kunj, Shahdara and Noida.
- **Fix: one place registry and one generated map facts page.**
  - Every place named in a design doc, a mission or the sketch must exist in `harness/data/districts/places.json` with a map id and coordinates. Docs and the sketch read from it. A test fails when a doc names a place the registry lacks.
  - A map facts report made by a tool, not written by hand: area by reach class, street km by class, things to do per block, the drive time table by vehicle from the lane graph, dead stretches, compass landmark coverage. Docs quote it. Nobody quotes an estimate again.

## Does the map serve each life?

| | Where the loop happens | What the map gives it | What is missing |
|---|---|---|---|
| **Auto driver** | The pilot. Stands at CP, both sides of New Delhi station, Old Delhi station, ISBT, Chandni Chowk, India Gate in the evening | Many trip makers close together: two rail stations, a bus terminal, courts, hospitals, markets, offices, theatres, the lawns. Legs of 1.5 to 4 km, which is 3 to 7 minutes. Narrow lanes for shortcuts. The pilot is a complete auto driver's game by itself | Traffic and people (P3, not started). The gali as a real choice: the access model closes many lanes to autos, so shortcut lanes must be marked in the block sheet and kept open. Everything past the pilot is too far (M3) |
| **Cop** | The station by ITO, HQ on Jai Singh Road, patrol in the core | Wide fast roads: Ring Road, Kartavya Path, the Lutyens avenues, BSZ Marg, Mathura Road. Loops: the CP circles, the India Gate hexagon, the ITO flyovers with the tunnel. Natural barricade points: the rail line between New and Old Delhi has only a few bridges, the Yamuna has three, the old city has gates | Named patrol beats (a beat is 6 to 10 blocks: a block sheet field). The station and a lock-up as hub interiors. More than one police station for the busted respawn. The cop gains most from the far loop, but not before Act 2 |
| **Fixer** | Chandni Chowk, Paharganj, GB Road, later the East Delhi lanes | The old city's lanes on foot and scooter. Crowds to vanish in. Markets for every trade | The most. Interiors and roofs (M7). Old Delhi as three layers: street, courtyard (katra and haveli), roof. Dark places inside the pilot are under-used: Agrasen ki Baoli, Khooni Darwaza, the Feroz Shah Kotla ruins where people leave letters for djinns, the Sunday chor bazaar by the Red Fort, Palika Bazaar underground. All are in the pilot now. None needs new map |

**Road network, for fun.**

- **Chase loops:** good. The CP circles with eight radials are a ready race track. The hexagon, the Lutyens roundabouts and the ITO stack add three more.
- **Shortcuts:** good on paper (639 gali lanes). They need to be chosen and kept open on purpose.
- **Flyovers:** ITO now. AIIMS, Barapullah, Dhaula Kuan and NH-48 later. Good.
- **Choke points:** very good. The river, the rail line and the old city walls are free level design.
- **The Ring Road as a spine:** half there. In the game it is two arcs that do not meet: the east arc by the river and the south arc from AIIMS to Dhaula Kuan. The Barapullah elevated road joins them, and that is a good, fast, fun join. So the real spine is: Kashmere Gate, Ring Road, Barapullah, AIIMS, the south arc, Dhaula Kuan, NH-48. About 24 km, signal free for most of it. Name it as the spine and finish it as one thing.
- **The one gap:** the far loop joins the centre at one end only (Aurobindo Marg and Barapullah). The Sardar Patel Marg link closes it on the west, and Malcha Mahal is on it. It should not be "stretch".

## Places

### Essential. Keep.

Connaught Place with Jantar Mantar. India Gate and Kartavya Path. Old Delhi: Chandni Chowk, the Red Fort, Jama Masjid. New Delhi station with Paharganj and GB Road. ITO with press row. The Yamuna with one bridge in the pilot. Laxmi Nagar. A slice of Lutyens. AIIMS. Gurugram Cyber City. The airport. Qutub Minar. Malcha Mahal.

### Missing. Add. None needs a new district.

| Add | Where | Why | Cost |
|---|---|---|---|
| **Interiors and roofs** | Class A blocks | M7. The fixer's game | One kit, about 34 uses |
| **Old Delhi in three layers** | Chandni Chowk blocks | Courtyards and a linked roof route give the old city depth without more area. M63 needs the roofs anyway | Part of the Chandni Chowk blocks |
| **Metro stations as nodes** | About 20, one per district | M8 | One station kit |
| **Sarojini Nagar market, as one block** | On the Ring Road south arc, about 400 m off the road | The big street market every Delhi person expects. You dropped it as a district, and that was right. But the corridor passes it at real length anyway, and it turns 5.4 km of "government flats" into a road with a destination | One class A block, about 0.15 km2 |
| **Sardar Patel Marg link, required** | Dhaula Kuan to the Lutyens edge, 2.5 km | Closes the far loop. Malcha Mahal's real place is on it. Ridge forest on both sides makes it the cheapest road in the map | 2.5 km of class B |
| **A rail-side basti in the pilot** | By the yards near New Delhi station | The respect rule says poverty is shown where it is true and never as the only face. Today the first basti arrives in Act 4. The city should not look cleaned up for three acts | One block |
| **The rail yard as a play space in the pilot** | The Old Delhi station yard and the Loha Pul west approach | Both are already inside the baked pilot box (127 km of track is baked). P11 lists the yard as new work. It is a set on ground that exists | A set, no new map |
| **The dark places already in the pilot** | Agrasen ki Baoli, Khooni Darwaza, Feroz Shah Kotla, the Sunday chor bazaar, Palika Bazaar | You asked for "dark places which are famous for some stories". Five are inside the pilot and the plan uses them as markers only | Five hero blocks |
| **Yamuna Ghat** | The river bank by Kashmere Gate | Boats and winter gulls at dawn. The river as a place and not only a bridge. Inside the pilot corner | One block. The cremation ghat next to it stays a quiet, no-combat place |
| **A wedding venue** | MG Road | The baraat chase and the Band master chain need a real one, not corridor fill | One block |
| **CNG pump queue, single-screen cinema, night shelter** | Pilot | Small true things. The auto's "petrol station" is a CNG queue. Delite cinema on Asaf Ali Road serves the filmi pillar | Props and one facade each |

### Cut, or cut down.

| Place | Verdict | Reason | Where its story goes |
|---|---|---|---|
| **Karol Bagh (D24)** | Cut as a district. Keep one edge block: the Hanuman statue with the Metro passing it, about 600 m past the pilot's west edge | One story beat. A fourth dense market. About 4 km2 of new dense city for it | M12's phone unlock moves to Palika Bazaar or Lajpat Rai Market by the Red Fort. Both are real phone and electronics markets and both are in the pilot. The Band master chain moves to Kinari Bazaar, the real wedding market |
| **Sadar Bazar** | Merge into Old Delhi. Do not build west of the rail line | One beat. Same kit as Khari Baoli | M58's party office moves to Khari Baoli or Chawri Bazar. Chawri Bazar has the deep Metro station, which suits the tunnel fight better |
| **Lutyens as a carpet (D05)** | Avenues only, class B. One bungalow and the Gymkhana as mission sets | It is walls and trees. Real life closes it too | Unchanged |
| **Purana Qila and the Zoo** | Facade, the lake edge and the service gate only | One beat and one chain | Unchanged |
| **Golf Club, Pragati Maidan grounds, Rashtrapati Bhavan estate, Parliament, airport airside, Red Fort inside** | Closed. Facade from the road. Open only inside their mission | Each is one mission | Unchanged |
| **Mehrauli village depth** | Trim the block from 2.0 to about 1.2 km2: the Qutub complex, one village street, the Sanjay Van edge, the farmhouse | Two story beats | Unchanged |
| **Dhaula Kuan as a "district"** | It is a junction. One hero interchange | Routes only | Unchanged |
| **South tongue colonies** (Lodhi Colony, Kidwai Nagar, Safdarjung Enclave, Green Park) | Class C behind a class B frontage. One mural street in Lodhi Colony as a cheap hero street | No story use | None |
| **The Ring Road east of AIIMS, Shahdara edge, north of Kashmere Gate** | Believable ends, as planned | Good as is | None |

### Merge.

Twenty-six district numbers is too many to hold in the head, for you and for the player. Twelve districts, each one unlock:

1. **Purani Dilli:** Chandni Chowk, Red Fort, Jama Masjid, Khari Baoli, Daryaganj.
2. **Station:** Paharganj, New Delhi station, Ajmeri Gate, GB Road.
3. **CP:** the circles, Janpath, Jantar Mantar, police HQ.
4. **ITO and the riverfront:** ITO, press row, Pragati Maidan, Feroz Shah Kotla, Raj Ghat, the Purana Qila edge.
5. **Raisina and Lutyens:** India Gate, Kartavya Path, the avenues, Gymkhana, Khan Market, Lodhi, the Golf Club.
6. **Kashmere Gate:** ISBT, the old gate, the rail yard, the Loha Pul landing, Yamuna Ghat.
7. **Jamna paar:** the river, the bridges, the floodplain with the Bela basti, Laxmi Nagar and Shakarpur.
8. **South spine:** Nizamuddin, Barapullah, INA and Dilli Haat, AIIMS, the Sarojini block, the south arc.
9. **Hauz Khas and Mehrauli:** the village, the Deer Park, Qutub, the Sanjay Van edge, the farmhouse. They are 1.6 km apart in the game and both are "ruins, water or forest, and nightlife". One district.
10. **Airport road:** Dhaula Kuan, NH-48, Mahipalpur and Aerocity, T3.
11. **Gurugram:** Cyber City, Cyber Hub, the border, the mall mile.
12. **The Ridge:** Sardar Patel Marg, Malcha Mahal, the forest road, the Hanuman statue block.

### Skyline only.

Already decided and right: Akshardham, the Noida towers, the Signature Bridge, the Ghazipur landfill. Add: the East Delhi roofscape behind the Laxmi Nagar blocks, Karol Bagh behind the statue, Civil Lines north of Kashmere Gate. Also add two "coming soon" silhouettes that pull the player on: Qutub Minar seen from the south spine before Act 3, and the Cyber City towers seen from Dhaula Kuan before Act 2.

Lotus Temple stays out. It is the one famous silhouette the map lacks. But it is low, far from every road in the plan, and a place of worship where nothing can happen. DLC is the right call.

## Shape and compression

- **Does 8 km + 0.35 work for play? Yes.** Players do not feel bearings. They feel legs and loops. The rule gives Dhaula Kuan to T3 at 3.7 km, T3 to Cyber City at 3.9, Cyber City to Qutub at 5.0 and Qutub to Hauz Khas at 1.6. Those are 2 to 3 minute car legs and they close a loop. I would not spend any more time on the formula.
- **Where the distance really comes from.** Not the far blocks. The rule saves 7 km for Cyber City and only 1.7 km for Qutub. The long legs are inside the true-scale part: Aurobindo Marg (4.5 km) and the south arc (5.4 km) are real length. That is why M3 and M6 matter more than the factor.
- **Are the far blocks worth it?** Cyber City: yes. Five missions, the heist, and the strongest contrast in the game. The airport: yes. Four missions and the Act 3 peak, and most of its 2.9 km2 is flat apron. Mehrauli with Qutub: yes, trimmed, and merged with Hauz Khas.
- **Are the corridors fun or empty?** Empty today by definition, and unproven. NH-48 can be the best road in the game: fast, wide, flyovers, and a skyline that rises ahead. MG Road is the weakest: 5 km of walls. Fill it with its real beats (M6) or accept it as the road players skip.
- **Is the east bank worth it? Yes, and keep it small.** Crossing the river is the best "city opens up" moment in the map, and it is the class line the story is about. Bittu's home has five missions and the floodplain has eight. Three bridges and the embankment road make a loop for getaways. Keep class A to about 0.6 km2 in Laxmi Nagar and about 0.2 km2 for the basti. The rest of East Delhi is roofs to the horizon, which is cheap and true.
- **One thing to test early: the first seam.** No join between the true-scale centre and a generated corridor exists yet. You rejected islands once on a picture. Build the Hauz Khas to Qutub join (1 km) as a bench before Act 3 is planned.

## Recommended map plan

**The frame stays.** Positions, the distance rule, the far loop, one seamless city. What changes is how much is finished, and in what order.

### Sizes by district

Class A numbers are my estimates. The golden street's measured cost should scale them up or down.

| District | Frame | Class A (walk) | Class B (drive) | Purpose in one line | Stage |
|---|---|---|---|---|---|
| Purani Dilli | 3.2 km2 | 1.2 km2: the Chowk, six named lanes, Jama Masjid's lanes, the Red Fort front, Khari Baoli, a Daryaganj strip | Netaji Subhash Marg, Asaf Ali Road, the ring of old city roads | The fixer's home. On foot, roofs, crowds. Start and end of the story | 1 |
| Station | 1.6 km2 | 0.65 km2: Main Bazaar, both forecourts, GB Road, the rail-side basti | Qutab Road, DBG Road, Chelmsford Road, the station flyover | Arrivals. Fares. The first meeting of the three | 1 |
| CP | 1.2 km2 | 0.8 km2: the circles, the radials, Janpath market, Jantar Mantar, Palika below | KG Marg, Barakhamba Road, Sansad Marg | The driver's main stand. The chase track. Protests | 1 |
| ITO and the riverfront | 4 km2 | 0.6 km2: the crossing, press row, the station, Feroz Shah Kotla | Ring Road, BSZ Marg, Mathura Road, Vikas Marg, the tunnel | The cop's home. Flyover pursuits | 1 |
| Raisina and Lutyens | 9 km2 | 1.3 km2: the hexagon and lawns, Kartavya Path, Khan Market, a Lodhi corner, one bungalow, the Gymkhana | The avenues and roundabouts | Power. Fast clean roads. The Act 5 chase | 1 for India Gate, 2 and 3 for the rest |
| Kashmere Gate | 1.2 km2 | 0.4 km2: ISBT, the gate, the yard, Yamuna Ghat | Ring Road, the Loha Pul approach | Buses in, trains out, the river | 1 as class B, 2 as class A |
| Jamna paar | 9 km2 with the river | 0.8 km2: Laxmi Nagar lanes and market, the basti | Vikas Marg, Pushta Road, three bridges | Bittu's home. The class line. Exile | 2 for Laxmi Nagar, 4 for the basti |
| South spine | 8 km2 | 1.0 km2: AIIMS gates and the hospital front, INA and Dilli Haat, Nizamuddin, the Sarojini block | Barapullah, Aurobindo Marg, the south arc | Hospitals and waiting. The fast road south | 2 as class B with AIIMS, 3 for Nizamuddin |
| Hauz Khas and Mehrauli | 3 km2 | 1.0 km2: the village, the lake, Qutub, a village street, the forest edge, the farmhouse | Aurobindo Marg link, the start of MG Road | Ruins and nightlife. The rich at play | 3 |
| Airport road | 4 km2 | 0.6 km2: the T3 forecourt, an Aerocity hotel block, the Mahipalpur strip. The apron is mission only | NH-48, the airport road, Dhaula Kuan | The way out of the city. Smuggling. The runway | 2 as class B, 3 as class A |
| Gurugram | 2.2 km2 | 0.9 km2: Cyber Hub, the tower block, one unfinished sector | NH-48 end, MG Road | New money. Glass. The heist | 2 |
| The Ridge | 3 km2 | 0.15 km2: Malcha Mahal, the statue block | Sardar Patel Marg | The dark edge of the city | 3 |
| **Total** | **about 50 km2 of districts in a 75 km2 frame** | **about 9.4 km2** | **about 135 km of street** | | |

Per-district size verdicts against the current plan:

- **Right as they are:** CP (0.70), India Gate (0.67), Laxmi Nagar (0.61), Cyber City (1.68), the airport (2.92, because most of it is flat).
- **Right as a frame, too big as finished ground:** Chandni Chowk (2.64), the pilot as a whole (21.8), the centre block (about 45), the south tongue.
- **Too big:** Mehrauli (1.99, trim to 1.2), Lutyens as a carpet, Karol Bagh, Sadar Bazar.
- **Too small:** nothing. Old Delhi is not short of area. It is short of depth.

### Build order

**Stage 0. The golden route: M01, in three blocks.** This is the system audit's golden street, pointed at the first mission so the first finished place is also the first playable one.

1. **The Red Fort crossing.** About 300 m of Netaji Subhash Marg from the mouth of Chandni Chowk south to the Jama Masjid turn. Why this one: the Red Fort wall is on one side (a hero, and cheap per metre). The other side is a three to four storey market front, which is the most common frontage in the whole game, so the recipe it proves is the one you reuse most. It is a real arterial, so the auto drives it in traffic. The walking street starts at its edge, so the fixer uses it too. It has the auto stand where M01 starts, the electronics market, the parking for the M10 fight, and the view down the Chowk. It is used by M01, M04, M10, M57 and M63 to M67.
2. **One gali.** A named lane the auto can just fit through. Proves the old city kit, the wires, the shopfront interiors and the shortcut.
3. **The Ajmeri Gate forecourt.** Porters, taxis, the clock, the crowd. Proves a transit place and the mission's end.

The road between them is class B. When these three pass, M01 is playable start to finish at the bar, with traffic, people and sound. You will know the cost of a block, and whether the game is fun, at the same time.

Two other choices for the first block, if you prefer: the CP inner circle with one radial (easier kit, wide roads, less "Delhi" in the first minute), or Paharganj Main Bazaar to the station (very Delhi, harder, narrower).

**Stage 1. Sawari: Act 1 in the pilot.** In mission order: the M02 blocks (CP inner circle, a radial, Janpath), the M03 blocks (the ITO crossing, the flyover, the station), the M04 blocks (a Chandni Chowk lane and the scooter way out), then M05 to M10, which mostly reuse them. Then city life in the same blocks. The rest of the pilot is class B and C. This is a complete small game: about 4.2 km2 of class A, ten missions, three lives. That is about a quarter of Liberty City to walk, with a full city to drive through around it. It could be released.

**Stage 2. Paisa.** Laxmi Nagar with the ITO bridge (the first unlock is a river crossing). Kashmere Gate. The Gymkhana and the avenues. The south spine as class B to Dhaula Kuan and NH-48, with AIIMS and Cyber City as class A. Metro nodes go in here.

**Stage 3. Gaddari.** Khan Market and Lodhi. Nizamuddin. Hauz Khas and Mehrauli. The airport. Sardar Patel Marg with Malcha Mahal.

**Stage 4. Jalaawatan.** The basti and the floodplain, the Loha Pul, boats, the den. The rail yard set is on pilot ground.

**Stage 5. Kalesh.** No new map. Election night is a state of the blocks that exist: barricades, flags, crowds, sealed avenues.

**If the golden route shows a block costs more than hoped, cut in this order:** the Ridge statue block, the Sarojini block, Mehrauli village, Hauz Khas (merge its beats into Mehrauli), Nizamuddin (facade), Khan Market (facade). The story survives every one of those cuts.

## Your six questions

**1. Is there a better unit than districts? Yes: the block.** Keep districts for look and for unlocks. Plan content by block: the 250 m tile the game already streams, or up to four of them bounded by real streets. Each has a purpose, a class, an anchor, a count of things to do, a schedule and a state (M2). Rockstar's art director describes the same order: districts first, then down to the single building. Your idea of 1 km or 2 km areas with transitions is right for style. It is too coarse for play: a 1 km square is 16 blocks, and a player can cross it without one thing happening.

**2. How many points of interest per km2?** 25 to 40 in class A. 3 to 4 per km of road in class B. One per 500 m on corridors (M10). A point of interest is anything that gives a reason to stop or look: a mission start, a stranger, an activity, a usable vendor or shop, an interior, a roof route, a stamp, a collectible, a view. A plain building is not one.

**3. Should interiors be enterable, and how many? Yes, in three kinds** (M7). Open shopfronts in every class A market block, from a kit of 8 to 10. Ten to twelve hubs that are always open. About 22 mission sets that open only in their mission. Do not try to make ordinary buildings enterable. Nobody ships that.

**4. Does the Metro belong? Yes, and more than planned** (M8). Fast travel between about 20 stations, a line in the sky to steer by, and the train as a race rival. It is also how the real city solved the same distance problem.

**5. How should day and night change the map?** Through a schedule type on each block:

| Block type | Dawn | Day | Evening | Late night |
|---|---|---|---|---|
| Retail market (Chandni Chowk, Janpath) | Shutters down, sweepers, chai | Full crowd | Peak crowd, lights | Shutters down, sleepers on the pavement, dogs |
| Wholesale (Khari Baoli) | Porters loading | Carts and jams | Thinning | Trucks unloading: trucks may enter Delhi only at night, so the night roads fill with them |
| Food lanes (Jama Masjid) | Quiet | Steady | Busy | The busiest hour |
| Offices (ITO, the CP towers) | Newspaper vans, hawkers sorting papers | Full | Rush out, jammed roads | Empty, guards, one chai stall for the night shift |
| Transit (stations, ISBT) | Arrival rush | Steady | Steady | Night trains, touts, people asleep on the forecourt |
| Lutyens | Walkers, sweepers, peacocks | Convoys | Empty avenues, street lights through trees | Police posts, fog in winter |
| Nightlife (Hauz Khas, Cyber Hub) | Cleaning up | Quiet | Filling | Peak, then drunk fares |
| Residential lanes (Laxmi Nagar) | Milk, school buses | Coaching crowds | Vegetable carts, cricket | Colony gates shut: some class B lanes close at night, as in real life |
| Riverside | Fog, boats, birds | Farmers | Smoke, kites | Dark. The fixer's hour |

It also drives play. Fares, calls and jobs come from the block's slot. Night gives the cop empty roads for pursuit and gives the driver truck traffic to thread. One day of the week matters too: Daryaganj's book market and the chor bazaar exist only on Sunday.

**6. What makes a player feel "this is Delhi" in the first five minutes, and is it in the pilot?** It is not a monument. It is the mix, at street level, from the seat of an auto:

- the auto itself: the green and yellow body, the meter, the engine note;
- the horn as a language, and a road shared by cycle rickshaws, e-rickshaws, handcarts, bikes carrying three people, a bus that pulls out without looking;
- wires overhead, and signs in Hindi, Urdu and English stacked three high;
- a red sandstone wall filling one side of the frame, and the haze turning it soft;
- a lane so narrow you fold the mirror in;
- a passenger saying "bhaiya, jaldi";
- the station forecourt: red-shirted porters, a hundred taxis, and nobody in a line.

**All of it is in the pilot, and all of it is on the M01 route.** None of it exists in the game today: there is no traffic, no person and no sound. That is the strongest reason to make the M01 route the first finished thing.

## Owner decisions, with recommended defaults

| # | Decision | Default | Other choices |
|---|---|---|---|
| 1 | Use reach classes: about 9 to 10 km2 walkable, about 135 km of drive-through road, the rest backdrop, inside the same 75 km2 frame | **Yes** | Keep everything reachable and accept a lower floor. Or shrink the frame itself |
| 2 | Plan by block sheet, with bake checks, over the district style map | **Yes**, and give P2-121 this second layer | Districts only |
| 3 | First finished slice | **The M01 route: Red Fort crossing, one gali, Ajmeri Gate forecourt** | CP inner circle with a radial. Paharganj Main Bazaar to the station |
| 4 | The map grows with the acts. P7, P8 and P11 fold into the act phases. Act 1 in the pilot is the first releasable build | **Yes** | Keep "map first, missions later" |
| 5 | Karol Bagh | **Edge block only (the statue). Move M12 and the Band master chain into the pilot** | Keep the district |
| 6 | Sadar Bazar | **Merge into Old Delhi. Move M58** | Keep |
| 7 | Sarojini Nagar as one block on the south arc | **Yes, one block** | No: Dilli Haat and INA carry the south's market |
| 8 | Metro fast travel at release, about 20 stations | **Yes** | Later, with taxi-style trip skip only |
| 9 | Travel budget: legs of 3 minutes, 6 with dialogue, one journey per act, checked by a tool. Trip skip for repeats | **Yes** | Leave to playtests |
| 10 | Sardar Patel Marg link required, Malcha Mahal at its real place | **Yes** | Move the haunted place to Bhuli Bhatiyari on the Ridge near the statue and keep the link as stretch. The story names Malcha Mahal, so I would not |
| 11 | Interior budget: shopfront kit, 10 to 12 hubs, about 22 mission sets | **Yes** | Fewer hubs |
| 12 | The far distance rule (8 km + 0.35) | **Keep. No change** | |

Seven system changes come out of this, so that none of it has to be said twice: reach classes in the bake, the block sheet, the travel budget in the mission template, the map facts report, the place registry test, the corridor beat check, and the interior list in the block sheet.

## Sources and limits

Game sizes are fan measurements and press reports. They disagree with each other. Treat every reference number as "about".

- GTA V map size and drive time: [Gurugamer](https://gurugamer.com/pc-console/gta-san-andreas-map-vs-gta-5-map-19264), [GamingBolt](https://gamingbolt.com/grand-theft-auto-5-map-as-big-as-most-major-cities-insane-scale-detailed-further), [Kotaku, about six minutes coast to coast](https://kotaku.com/driving-coast-to-coast-through-gta-v-takes-about-six-m-1325100776). Mission counts: [GTABase 100% checklist](https://www.gtabase.com/grand-theft-auto-v/guides/gta-5-100-completion-guide-checklist).
- GTA IV size: [Sportskeeda, map size of every GTA](https://www.sportskeeda.com/esports/gta-series-the-map-size-every-mainline-game-series), [Cyberpost](https://cyberpost.co/how-big-is-the-liberty-city-in-gta/).
- Aaron Garbut on compressing a city: [PlayStation LifeStyle](https://www.playstationlifestyle.net/2014/01/02/rockstar-art-director-id-never-want-to-rebuild-a-city-thinks-it-would-be-less-satisfying-for-everyone/). Research and method: [Development of Grand Theft Auto V](https://www.wikipedia.org/wiki/Development_of_Grand_Theft_Auto_V).
- Watch Dogs 2 size and areas: [PSU, twice the first game](https://www.psu.com/news/watch-dogs-2s-game-map-is-roughly-twice-as-a-big-as-the-original-game/), [Game Informer](https://gameinformer.com/games/watch_dogs_2/b/playstation4/archive/2016/06/08/six-ways-watch-dogs-2-is-different-from-its-predecessor), [Gamepressure, the 22 km2 fan figure](https://www.gamepressure.com/newsroom/watch-dogs-legion-with-six-times-larger-map-than-ac-syndicate/za1144), [GamesBeat interview with Dominic Guay](https://gamesbeat.com/watch-dogs-2s-san-francisco-brings-out-the-playful-side-of-the-hacking-series/). Watch Dogs 1 drive time: [GamingBolt](https://gamingbolt.com/?p=197362).
- Cyberpunk 2077: [Xfire, about 24 km2](https://www.xfire.com/cyberpunk-2077-map-guide-breaking-down-night-city), [Gfinity, about 75 km2](https://www.gfinityesports.com/article/cyberpunk-2077-how-big-is-night-city-75-km-large).
- Yakuza: [Push Square](https://pushsquare.com/news/2021/03/soapbox_how_yakuza_proves_bigger_open_worlds_arent_always_better), [Game Developer, how the districts are chosen](https://www.gamedeveloper.com/design/how-the-i-yakuza-i-devs-choose-and-craft-the-series-iconic-japanese-locales), [TheGamer](https://www.thegamer.com/yakuza-yokohama-kamurocho-sequels-grow/). The 100 side stories in Yakuza 0 and the 0.3 km2 figure are from my own knowledge of the game and of the real Kabukicho, not from a page I fetched.
- Sleeping Dogs: [TechRadar](https://www.techradar.com/news/weaving-through-the-streets-of-hong-kong-with-sleeping-dogs-designer), [fan wiki](https://sleepingdogs.fandom.com/wiki/Hong_Kong?oldid=7681). Mafia 3: [GamesRadar](https://www.gamesradar.com/uk/watch-us-speed-through-mafia-3-to-see-how-big-the-map-is/). I found no reliable area for Sleeping Dogs or either Mafia game, so they carry no numbers above.
- L.A. Noire: [Destructoid](https://destructoid.com/?p=105758), [Medium](https://medium.com/@joethehub/l-a-noire-and-authenticity-for-authenticitys-sake-75ac9a7a10ff). The 20 km2 figure is from memory.
- The 40 second rule: [TweakTown](https://www.tweaktown.com/news/59420/witcher-3s-40-second-rule-kept-players-engaged/index.html).
- Malcha Mahal: [Delhi archaeology department](https://archaeology.delhi.gov.in/archaeology/malcha-mahal), [Wikipedia](https://en.wikipedia.org/wiki/Malcha_Mahal).
- Chandni Chowk closed to motor vehicles 9 am to 9 pm: [Business Today](https://www.businesstoday.in/amp/latest/economy-politics/story/delhis-chandni-chowk-a-no-vehicle-zone-now-298889-2021-06-17). Lutyens zone size: [PropTiger](https://proptiger.com/guide/post/trimming-of-lutyens-bungalow-zone-may-be-good-for-delhis-real-estate).

What I did not verify:

- Malcha Mahal's longitude. The official page gave me the latitude and the road only. "About 4.3 km west of India Gate" and "beside Sardar Patel Marg" are from my knowledge of the area. The latitude alone proves the pin is wrong.
- The exact places of Bhuli Bhatiyari ka Mahal, the Hanuman statue, the Shiv Murti and Sarojini Nagar's distance from the Ring Road are from my knowledge of Delhi. Check each against the map data before a task depends on it.
- The Los Santos city share (20 to 25 km2) is my reading of the map.
- Class A sizes per district are estimates. The first measured number is the golden route.
- I counted story missions per district from one-line summaries. A mission written in full may use more blocks.
- Whether any of this is fun. That needs M01 running with traffic, people and sound.
