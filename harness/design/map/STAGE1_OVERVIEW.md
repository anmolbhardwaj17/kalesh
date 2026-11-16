# Kalesh map, Stage 1: the overview

**2026-11-16: the final road map is done (`roads/FINAL_MAP.md`).** The maps of this stage now draw its roads, its edge (52.5 km round, 108.6 km2, 4 exits and 11 closed arms), its Metro layer and the blocks where the road map seated them. The text below is the signed design; where a number of the road map differs, `roads/FINAL_MAP.md` holds.

Task P2-185. Final, signed off by the owner on 2026-11-15. Design only: nothing here is built. Reading order: this file, then `STAGE2_DISTRICTS.md`, `STAGE3_PLAY.md`, `STAGE4_GREY_TEST.md`. The index, the decisions and the list of deferred work are in `MAP_DESIGN.md`.

Maps for this stage:

- `map_overview.png`: districts, tiers, the road spine, landmarks, sightlines.
- `map_overview_metro.png`: the Metro lines and stations kept.
- `map_overview_3d.png`: the one ground model for the whole frame, flyovers, tunnels, water.
- `ground_before_after.png`: the built centre's ground before and after the one ground model.
- `map_overview_gaps.png`: what fills every gap, the map edge, and how each road ends.
- `map_overview_rail.png`: every rail line, station, level crossing and exit.
- `layout_before_after.png`: the signed layout beside the recommended one.
- `refs/ref_pilot_relief.png`: the built pilot, its structures, and the raw ground the bake uses today.
- `history/`: every draft of every picture, by version.

Every number comes from a tool in `tools/` and is kept in `base/facts.json` and `base/frame_dem.json`. Everything outside the built pilot is a sketch from public maps and my knowledge of Delhi. It must be checked against map data before a task depends on it.

## Summary in 10 lines

1. **One city, 12 districts, three tiers.** 9.63 km2 is dense and walkable (67 blocks). 1.00 km2 is mission sets. 1.69 km2 is hero strips. About 190 km of main road is drive-through. The rest is backdrop.
2. **The built pilot stays exactly as it is.** True scale, real streets. 31 of the 67 missions play entirely inside it.
3. **Everything outside the pilot is pulled closer than first signed.** Real position within 3 km of India Gate. Then half the extra distance up to 8 km. Then 0.35 beyond. Bearings stay true. End to end by car drops from 16.5 to 14.6 minutes.
4. **The spine is fast and signal free.** Ring Road by the river, the Barapullah, the south arc, Dhaula Kuan, NH-48. Sardar Patel Marg closes the loop on the west, and the Upper Ridge Road runs 5.4 km north from it through the forest to the statue.
5. **No white space.** Every gap inside the map edge is named: backdrop city, forest, army land, airfield, farms or river land. Every road that reaches the edge ends the Delhi way, with a reason (23 gaps, 14 closures).
6. **The Metro is three things.** Viaducts and trains seen everywhere. 27 station gates as fast travel. Three stations fully built for missions.
7. **The railways are a full layer.** Four lines, six exits, three stations you can enter, two level crossings, trains that run, and the main line as the barrier that shapes every chase in the centre.
8. **One ground for the whole map.** A simple bare-earth surface, the same resolution and the same smoothing everywhere, keeping only the real landforms: the old city hill, Raisina, the Ridge, the floodplain, the Aravalli rise. Flyovers, underpasses and bunds sit on top of it as structures.
9. **Water shapes the map.** The Yamuna and its floodplain, one ghat, six stepwells and tanks, three drains, and ten places that flood in a monsoon state.
10. **Names follow your rule.** Landmarks, districts and main roads keep real names. Lanes, markets, mohallas, clubs and malls get invented Delhi names (67, listed in `MAP_DESIGN.md`).

## 1. The frame

- North is up. East is +X, north is -Z, 1 unit is 1 metre. No rotation, no mirror. India Gate is the origin.
- The map box is about 13.5 by 14 km. It was 15.8 by 16.1 km as signed.
- **True scale core.** The built pilot (21.8 km2, measured), the Kashmere Gate strip north of it, the Central Vista out to Rashtrapati Bhavan, and Lutyens and Nizamuddin down to Lodhi Road. Inside the core every direction and distance is real.
- **Placed blocks.** AIIMS with INA, the Sarojini block, Hauz Khas, Mehrauli with Qutub and Sanjay Van, Dhaula Kuan, the airport, Cyber City, the Ridge, Laxmi Nagar. Each is true scale inside. Each sits on its true bearing from India Gate at a shorter distance.
- **The rule (decision 1).** Game distance = real distance up to 3 km. From 3 to 8 km: 3 + 0.5 x (real - 3). Beyond 8 km: 5.5 + 0.35 x (real - 8). The far factor stays 0.35. What changes is the ring from 3 to 8 km, which was true scale.
- Two blocks are placed by hand, not by the rule. Laxmi Nagar sits at the bridgehead on the straight line of Vikas Marg. The Hanuman statue block sits at the end of Panchkuian Road, just past the pilot edge. The Upper Ridge Road between the statue and Sardar Patel Marg is drawn by hand through the forest between them: 5.4 km in the game, about 6.4 km in real life.

| Place | Real km from India Gate | As signed | Recommended |
|---|---|---|---|
| AIIMS | 5.4 | 5.4 | 4.2 |
| Sarojini block | 5.1 | 5.1 | 4.0 |
| Dhaula Kuan | 7.0 | 7.0 | 5.0 |
| Hauz Khas Village | 7.4 | 7.4 | 5.2 |
| Laxmi Nagar Metro | 5.1 | 5.1 | 4.2 (by hand) |
| Malcha Mahal | 4.2 | 4.2 | 3.6 |
| Qutub Minar | 10.7 | 8.9 | 6.4 |
| Airport T3 | 15.6 | 10.7 | 8.2 |
| Cyber City | 19.0 | 11.8 | 9.3 |

**What it costs.** Nothing built. The far block outlines and the placement task (P7-005) are not started. The pilot's position tests stay valid. Players lose some real distances between the centre and the south: India Gate to AIIMS is 4.2 km, not 5.4. They keep every bearing, the order of places along each road, and every real street inside the pilot. The colonies that were going to fill the gaps (Lodhi Colony, Kidwai Nagar, RK Puram, Green Park, Safdarjung Enclave) shrink to one beat each. They had no story use.

**What it gains.** See `STAGE3_PLAY.md` "Drive times: before and after". The short version: end to end by car 16.5 to 14.6 minutes, Laxmi Nagar to Cyber City 16 to 13.1, CP to the airport 10 to 8.1.

**Not done: compressing the built pilot.** It would make every trip shorter still. It also throws away the real street network of CP and the old city, which is the thing that makes this Delhi, and it means rebuilding 21.8 km2, the lane model, the heights and every position test. The grey test decides if this question comes back. See `STAGE4_GREY_TEST.md` "Decision points".

## 2. Districts

| # | District | What it is for | Walk km2 | Sets km2 | Strips km2 | Frame km2 | Dense blocks open in |
|---|---|---|---|---|---|---|---|
| 1 | **Purani Dilli** | The fixer's home ground. On foot, roofs, crowds. The story starts and ends here. | 1.75 | 0.13 |  | 4.6 | Act 1 |
| 2 | **Station** | Arrivals. Fares. Backpacker hotels. GB Road. The first meeting of the three. | 0.94 |  |  | 2.9 | Act 1 |
| 3 | **Connaught Place** | The driver's main stand. The chase track. Protests at Jantar Mantar. Police HQ. | 0.94 |  |  | 2.7 | Act 1 |
| 4 | **ITO and the riverfront** | The cop's home. Flyover pursuits, the tunnel, press row, the courts. | 0.75 | 0.06 |  | 7.9 | Act 1 |
| 5 | **Raisina and Lutyens** | Power. India Gate, Kartavya Path, the avenues. Fast clean roads and the Act 5 chase. | 0.88 | 0.25 | 0.63 | 13.4 | Act 1 |
| 6 | **Kashmere Gate** | Buses in, trains out, the river. The rail yard and the ghat. | 0.44 | 0.13 |  | 3.4 | Act 2 |
| 7 | **Jamna paar** | Bittu's home. The river as the class line. The basti and exile in Act 4. | 0.88 |  | 0.44 | 13.1 | Act 2 |
| 8 | **South spine** | Hospitals and waiting. Nizamuddin. The fast road south and west. | 0.94 |  |  | 7.7 | Act 2 |
| 9 | **Hauz Khas and Mehrauli** | Ruins, water, forest and nightlife. The rich at play. | 1.00 | 0.06 |  | 6 | Act 3 |
| 10 | **Airport road** | The way out of the city. Dhaula Kuan, NH-48, hotels, smuggling, the runway. | 0.31 | 0.38 | 0.25 | 7.7 | Act 2 |
| 11 | **Gurugram** | New money. Glass. The heist. | 0.56 |  | 0.31 | 4.8 | Act 2 |
| 12 | **The Ridge** | The dark edge of the city. A 5 km forest road over the crest, Malcha Mahal, two ruins, the giant statue. | 0.25 |  | 0.06 | 7.2 | Act 3 |
| | **Total** | | **9.63** | **1.00** | **1.69** | **81.4** | |

"Frame" is the outline of the district on the map, backdrop included. The frames add up to less than the map box because the corridors between far blocks are thin.

### The three tiers, the GTA way

| Tier | On the map | What the player gets | Target for things to do |
|---|---|---|---|
| **Dense walkable (A)** | Red squares | Every street open on foot and by vehicle. Props, people, open shopfronts, interiors, roof routes | 25 to 40 per km2: something every 150 m |
| **Mission set (S)** | Purple squares | Closed in free roam by a real wall, gate or guard. Opens in its mission. May open for good afterwards | The mission |
| **Drive-through (B)**, with **hero strips (H)** | Every coloured road. Amber squares for strips | Main and named roads only. Frontage finished for driving speed and for the footpath. Side lanes closed the Delhi way: colony gate, compound wall, parked tempo, water board trench, police barricade | One beat every 500 m |
| **Backdrop (C)** | The pale ground inside a district | Not reachable. Building shells, trees, lights at night. Seen from roads, flyovers and roofs | None |

Tier is a floor, not a ceiling. Your note of 16:44: more detail can be added to drive-through streets later. The block sheet lets one block at a time move from B to A.

### Sizes by tier

| Tier | Size | Source |
|---|---|---|
| Dense walkable | 9.63 km2 in 67 blocks | Sum of the block list |
| Mission sets | 1.00 km2 in 8 blocks | Sum of the block list |
| Hero strips | 1.69 km2 in 7 blocks | Sum of the block list |
| Drive-through roads, inside the pilot | 106.6 km of main road, centreline. I expect about 80 km after curation closes streets that only serve backdrop | Measured from the pilot graph (trunk, primary, secondary, tertiary). The pilot has 468.9 km of street in all |
| Drive-through roads, outside the pilot | 81.8 km, the Upper Ridge Road included | Sketch lines, times 1.06 |
| Backdrop | The rest of the district frames (81.4 km2 in all, river included), less the tiers and road corridors | Estimate |

For comparison: Watch Dogs 2 has about 11 km2 of land. GTA IV's Liberty City is about 16 km2. Los Santos city is 20 to 25 km2. Kalesh has 9.63 km2 walkable inside a city you can drive across in 13 to 15 minutes.

### Day and night

| District | Day | Night |
|---|---|---|
| Purani Dilli | Jammed bazaars, porters, handcarts, the Chowk as a walking street. | Shutters down by ten. Food lanes at Jama Masjid peak after midnight. Trucks unload at the spice market. |
| Station | Porters, taxis, touts, hardware trade. | Neon hotel signs, night trains, people asleep on the forecourt. |
| Connaught Place | Office crowds, shoppers, autos queuing at the Metro exits. | Lit colonnades until eleven, then guards, dogs and empty circles to race. |
| ITO and the riverfront | Full offices, lawyers, hawkers, jammed crossing. | Empty offices, newspaper vans at dawn, fast empty flyovers. |
| Raisina and Lutyens | Convoys, tourists on the lawns, ice cream carts. | Lit monuments, family crowds till late, then police posts and fog in winter. |
| Kashmere Gate | Bus arrivals, parts market, students. | Night buses, touts, boats tied up, the yard dark. |
| Jamna paar | Coaching crowds, market carts, farmers on the floodplain. | Colony gates shut, the viaduct lit, the riverside dark: the fixer's hour. |
| South spine | OPD queues, market crowds, ambulances. | Families asleep outside AIIMS, qawwali at the dargah, the Barapullah empty and fast. |
| Hauz Khas and Mehrauli | Tourists at Qutub, cafes, village lanes. | Bars full, the lake dark, the forest and the old walls empty. |
| Airport road | Trucks, cabs, flight crews. | Neon hotel strip, red-eye fares, the empty expressway. |
| Gurugram | Office shuttles, delivery riders, lunch crowds. | Bars peak, towers lit, 2 am biryani runs, tankers. |
| The Ridge | Monkeys, joggers, embassy cars. | No street lights on the forest road. Fog. The ghost fares. |

Each block carries a schedule type with four slots (dawn, day, evening, late night). The types are in `STAGE2_DISTRICTS.md`. Election night in Act 5 and the monsoon state are two more states on the same data, not new art.

## 3. The road spine

One loop of fast road holds the map together. A player who knows these seven roads can reach any district.

| Road | From, to | Kind | Why it matters |
|---|---|---|---|
| **Ring Road, river side** | ISBT, Raj Ghat, ITO, Sarai Kale Khan. 10.2 km, measured in the pilot | Fast. Flyovers at ISBT, ITO and Nizamuddin | The east edge of the old city. River on one side, walls on the other |
| **Barapullah elevated road** | Sarai Kale Khan to INA. 4.6 km | Expressway on stilts. One mid ramp at the stadium | Joins the two arcs of the Ring Road. A chase tube with no way off |
| **Ring Road south arc** | AIIMS to Dhaula Kuan. 4.2 km | Fast. Flyovers at AIIMS and Moti Bagh | Carries the Sarojini block and the M20 chase |
| **NH-48** | Dhaula Kuan to Cyber City. 4 km to the border, then off the map towards Jaipur | Expressway | The fastest road in the game. The towers rise ahead of you |
| **Sardar Patel Marg and Mother Teresa Crescent** | Dhaula Kuan to Talkatora and CP. 5.7 km | Fast avenue through Ridge forest | Closes the loop on the west. Malcha Mahal is on it. Required, not a stretch goal |
| **Upper Ridge Road** (kept, owner 2026-11-15) | Sardar Patel Marg to the Hanuman statue. 5.4 km | Forest avenue, no street lights, one cross link at Mandir Marg | The only road with no police post and no signal. Ghost fares, the night run, the fixer's quiet line to the airport road. It may be built later than the rest, but it is in the map |
| **Vikas Marg and its bridge** | ITO to Laxmi Nagar. 2.6 km | Fast, on a deck, no signals | Bittu's way home. The class line of the story |
| **Kartavya Path axis** | Rashtrapati Bhavan to India Gate. 2.9 km | Promenade with side roads | The ceremonial heart. The Act 5 chase |

Other roads that matter:

- **The radials.** CP has eight (Janpath, Sansad Marg, Baba Kharak Singh Marg, Panchkuian Road, Chelmsford Road, Minto Road, Barakhamba Road, KG Marg). India Gate's hexagon has six. Both are real and built.
- **The old city wall loop.** Netaji Subhash Marg, Asaf Ali Road, GB Road, SPM Marg. About 7.4 km round the walled city.
- **Aurobindo Marg.** Safdarjung's Tomb to INA, AIIMS, the Hauz Khas turn and Qutub. 3.8 km. It ends on Qutub Minar.
- **MG Road.** Qutub to Cyber City with the Metro viaduct beside it. 4.4 km. It closes the far loop on the south.
- **Lutyens avenues.** Akbar Road, Shahjahan Road, Prithviraj Road, Safdarjung Road, Lodhi Road, Zakir Hussain Marg. Tree tunnels and roundabouts. Fast and empty.
- **Pushta Road.** The bund road on the east bank, north to the Loha Pul and south to the Nizamuddin bridge.

**Bridges over the Yamuna.** Three open: the Loha Pul (light vehicles on the lower deck, trains above), the Vikas Marg bridge, the Nizamuddin bridge. One closed: the Geeta Colony bridge. Its flyover stub is already in the pilot, so it ends at a works barricade with a reason.

**Flyovers.** In the pilot, measured from the bake: ITO flyover (+7.5 m), IP flyover (+7.2 m, 2 km long), the station flyover over the tracks (+9.5 m), the Ranjit Singh flyover (+8.9 m), the ISBT flyover (+7.2 m), the Vikas Marg decks (+7.0 m). Outside, to design: AIIMS, Moti Bagh, Dhaula Kuan (three levels), the Mehmaanpur flyover, the T3 departures ramp, the IIT flyover, Sarai Kale Khan.

| Road outside the pilot | Length in the game, km |
|---|---|
| Pushta Road | 8.1 |
| NH-48 | 6.3 |
| Upper Ridge Road | 5.3 |
| Ring Road | 5 |
| Barapullah elevated road | 4.6 |
| MG Road | 4.4 |
| Ring Road south arc | 4.2 |
| Aurobindo Marg | 3.8 |
| Lodhi Road | 3.6 |
| Mathura Road | 3.2 |
| Zakir Hussain Marg | 2.2 |
| Mother Teresa Crescent | 2.2 |
| Akbar Road | 2.1 |
| Sardar Patel Marg | 2 |
| Vikas Marg | 2 |
| South Avenue | 1.7 |
| Janpath | 1.6 |
| Prithviraj Road | 1.5 |
| Teen Murti Marg | 1.5 |
| Talkatora Road | 1.5 |
| Safdarjung Road | 1.4 |
| Max Mueller Marg | 1.3 |
| Subramania Bharti Marg | 1.3 |
| Airport road | 1.3 |
| Loha Pul | 1.3 |
| Shahjahan Road | 1 |
| Raisina Hill | 0.9 |
| Hauz Khas road | 0.9 |
| Nizamuddin bridge | 0.9 |
| Lothian Road | 0.7 |
| Mandir Marg link | 0.7 |
| Panchkuian Road | 0.5 |

**Believable ends.** The Ring Road north of ISBT (roadworks and a diversion). The Ring Road south of Sarai Kale Khan (a flyover under repair). Vikas Marg east of Laxmi Nagar (a Metro works site). NH-48 south of Cyber City (the toll plaza, closed lanes, a queue of trucks). Mathura Road south of Nizamuddin. The Blue Line west of the statue. Each end has a cause the player can read.

## 4. The Metro

The Metro is three different things in this game, at three different costs.

**1. Skyline and life, everywhere.** The elevated viaducts, their numbered pillars and the trains on them are built wherever a line runs above ground: the Blue Line from the statue to RK Ashram Marg and from Mandi House across the river to Laxmi Nagar, the Airport Express over Dhaula Kuan and beside NH-48, the Yellow Line beside MG Road, the Rapid Metro loop. Trains run on a timetable and can be raced. Elevated stations are shells seen from the street. Underground stretches need no track at all. Cost: one viaduct kit, one train, one station shell.

**2. Every station gate is a fast travel point.** 27 gates. Walk to the stair or escalator mouth, pick a station from a line map, watch a short ride scene (the lead standing in a full coach, the next station announced), walk out of the other gate. About a minute. A gate is a stair mouth, a sign, a ticket barrier and a few people: small, and the same kit everywhere. 20 gates go in with Act 2. Seven can wait: Hanuman Murti, Delhi Gate, Jama Masjid, Central Secretariat, Nalini Nagar, Mandi House, Dhaula Kuan.

**3. Three stations are fully built, because missions happen inside them.**

| Station | Kind | Why this one | What is built | Cost |
|---|---|---|---|---|
| **Connaught Place** (real: Rajiv Chowk) | Underground interchange, two levels under the park | It is under the hub of the game. The crowd chase of M55 and the relay of M62 pass through it. It joins Patal Bazaar and the foot subways, so CP gets a whole floor below the street | Two concourse rings, two platforms with trains that stop, eight exits to the colonnades | Large: the biggest interior after Tower 9 |
| **Kagazi Bazaar** (real: Chawri Bazar) | Deep underground, the deepest in the system | M58 starts here: Bhola runs from the party office into the Metro works tunnel. The long escalators down into the old city's rock are a place nobody else has | One long escalator shaft, one platform, the works tunnel and the boring machine platform (already counted as set 19) | Medium |
| **Laxmi Nagar** | Elevated, over the market | Bittu's own station. The chase of M11 runs under it, the refuse path of M47 runs between its pillars, the Metro race starts here. From the platform you see his lanes and the river | One elevated platform with stairs both sides, a train that stops | Medium. Its shell is the kit for every other elevated station |

Decision 13. Rajiv Chowk is kept from the owner's examples. Kagazi Bazaar stands in for Chandni Chowk because the tunnel mission is there and the two are 1 km apart, so one deep old city station is enough. ITO's station is underground in real life, so the elevated one is Laxmi Nagar, where two missions and the race need it.

| Line | Fast travel stations | Scenery only | How it runs |
|---|---|---|---|
| Yellow Line | Kashmere Gate, Chandni Chowk, *Kagazi Bazaar* (real: Chawri Bazar), New Delhi, *Connaught Place* (real: Rajiv Chowk), Central Secretariat, *Fauji Market* (real: INA), AIIMS, Hauz Khas, Qutub Minar, *Mall Mile* (real: MG Road) | none | underground, then elevated |
| Blue Line | *Hanuman Murti* (real: Jhandewalan), RK Ashram Marg, Mandi House, Indraprastha, Laxmi Nagar | Barakhamba Road, Supreme Court | elevated, then underground |
| Airport Express | Dhaula Kuan, *Udaan City* (real: Aerocity), Terminal 3 | Shivaji Stadium | underground, then elevated |
| Violet Line | Lal Qila, Jama Masjid, Delhi Gate, ITO, *Nawab Market* (real: Khan Market) | Janpath | underground |
| Pink Line (short underground stretch) | *Nalini Nagar* (real: Sarojini Nagar), *Nizamuddin* (real: Sarai Kale Khan Nizamuddin) | none | underground |
| Rapid Metro | Cyber City | none | elevated |

- The lines are real. The Yellow Line is the north to south spine. The Blue Line is Bittu's commute. The Airport Express is the fast way to T3. The Violet Line serves the old city's east side and Khan Market. The Rapid Metro is a loop to race in Gurugram.
- The Pink Line is cut to one underground stretch with two gates (Nalini Nagar and Nizamuddin). It costs two stair mouths.
- Pillars carry numbers. People in Delhi give directions by pillar number, so the game does too.
- A station takes the game name of the place it serves.
- Metro heights outside the pilot are in section 8.

## 5. The railways

Map: `map_overview_rail.png`. The rail layer is also on every district map. Inside the pilot the tracks are the bake's own.

**The lines.**

| Line | Runs | Leaves the map at | How the edge is hidden |
|---|---|---|---|
| **The main line** | Old Delhi station, the yard, Sadar Bazar, New Delhi station, the Minto and Tilak bridges, Pragati Maidan, Nizamuddin | South of Nizamuddin | Between walls under the Sarai Kale Khan flyovers. Signal lights fade into haze |
| | | North, toward Subzi Mandi | Under the Mori Gate bridge and a second road bridge into a walled cutting. Yard lights and haze |
| | | West, toward Sarai Rohilla | Round the back of Idgah hill in a cutting |
| **The Loha Pul line** | Old Delhi station east over the old iron bridge | East bank | On an embankment across the East Delhi roofs. A curve and haze hide the end |
| **The ring railway** | Nizamuddin west beside the Barapullah nallah, Lodhi Colony, under the Safdarjung flyover, past the Sarojini block, over Sardar Patel Marg | West | Into a cutting behind the cantonment wall |
| **The second river bridge line** (to be checked against map data) | From south of the Tilak bridge east across the river beside the Metro bridge | East bank | On its own bridge, then behind the Laxmi Nagar roofs |

The ring railway is kept (decision 14). It earns its place narrowly. It is real, it costs one track and a slow goods train, and it gives three things: trains passing under the Barapullah, a rail bridge over Sardar Patel Marg, and the one level crossing the south needs. The second river bridge line is scenery only: a train crossing beside the Metro, seen from the Vikas Marg bridge.

**Trains.**

- Eight train sets run the whole layer on a fixed timetable. Each is one engine and a rake that swaps to a flat lit strip when far away. At most three are near the player at once. Stopped trains at platforms are static props until a mission wakes them.
- You see one somewhere every two to three minutes from any high place in the centre. You hear horns at night across the whole old city.
- **Trains that stop or matter for missions.** The 6:10 at New Delhi station (M01: it stands at the platform and leaves as the family runs; the hour comes back in M17 and M66). Parked rakes at Nizamuddin (M30, climbed and run along). Wagons and one shunting engine in Purana Yard (M49). The train over the Loha Pul, above the road deck, in M50, M52 and the train race. The goods train at Chhota Phatak (M43).
- **The Loha Pul** is two decks: trains on top, a narrow road below. A train passing overhead while you drive under it is the bridge's whole character.

**Stations you can enter.**

| Station | What is enterable | What is seen only |
|---|---|---|
| **New Delhi station** (ST-01) | Both forecourts. The concourse. The long foot bridge over every platform (1.8 km, measured in the bake), with stairs down to platforms 1 and 16, where trains stop | The other platforms from above |
| **Old Delhi station** (KG-04, by the Chowk) | The forecourt under the red towers, the booking hall, platform 1, the foot bridge to platforms 2 and 3 | The far platforms and the yard |
| **Nizamuddin station** (SS-06) | Forecourt, concourse, the foot bridge, the platforms and parked trains of M30, a small bus stand | The goods lines |
| Halts: Tilak Bridge, Shivaji Bridge, Pragati Maidan, Sadar Bazar, Lodhi Colony, Safdarjung, Nalini Nagar | Nothing. A platform and a name board seen from the road | |

**Level crossings.** Two, where they make sense.

| Crossing | Where | Real or plausible | What it does |
|---|---|---|---|
| ***Chhota Phatak*** | The ring railway at the Lodhi Colony flats, by Rangrez Gali (SS-07) | Inspired by the real Sewa Nagar crossing | Gates, a bell, a gateman's hut, scooters ducking under the boom. A slow goods train every few minutes. In M43 Bittu beats the train and the gate comes down on Rawat's men. In free roam it is a real choice in any chase through the south: wait, duck under, or go round by the flyover |
| ***Yard Phatak*** | A goods siding across the yard lane below the Loha Pul approach (KG-S1) | Plausible, not real | A hand-swung gate and a man with a flag. The crew car of M10 is caught here. It guards the way into the yard for M49 |

No crossing is put on the main line. In real life every road crosses it by a bridge or an underpass.

**The line as a barrier.** The main line cuts the centre in two from the yard to Nizamuddin. Roads cross it only here:

| Over the line | Under the line |
|---|---|
| The Mori Gate bridge. The station flyover (+9.5 m). The Ranjit Singh flyover (+8.9 m). The Barapullah | The SPM Marg underpasses (-2.5 m). The Minto Bridge underpass (-2.6 m). The Tilak Bridge underpass (-2.6 m). The Bhairon Marg underpass (-2.6 m). The Pragati Maidan tunnel (-7.8 m) |
| On foot: the station foot bridge and two foot bridges at Old Delhi station | |

That is what makes the cop's barricade call work: nine crossings in 7 km. And it is what the monsoon state changes. The underpasses are the lowest road points in the centre. When they flood, they close one by one, the tunnel shuts when its pumps fail, and the line becomes a wall with three ways over. Every route across the centre funnels onto the station flyover and the Ranjit Singh flyover.

## 6. Landmarks and sightlines


**Compass landmarks.** Tall things kept visible, one or more in each direction. The check: from sample points on every walkable and drive-through road, at least one is in view.

| Direction | Landmarks |
|---|---|
| Centre | The CP flag. The Barakhamba towers. The Civic Centre tower |
| North | Red Fort and its flag. Jama Masjid's minarets. The Loha Pul trusses |
| East | Vikas Minar at ITO. The Blue Line viaduct over the river. Akshardham on the skyline |
| South | India Gate. Humayun's dome. Qutub Minar |
| West | The Rashtrapati Bhavan dome. The Hanuman statue. The Ridge forest line |
| South-west | The Dhaula Kuan loops. The control tower at T3. The Cyber City towers |

**Designed sightlines.** Each one is a fixed shot that must stay clear of trees, signs and pop-in.

1. Chandni Chowk ends on the Red Fort.
2. Kartavya Path runs from the dome to India Gate.
3. Janpath points at the CP flag.
4. The Jama Masjid steps look down on the Red Fort.
5. Lodhi Road ends on Safdarjung's Tomb.
6. Aurobindo Marg ends on Qutub Minar.
7. NH-48 runs at the Cyber City towers.
8. Panchkuian Road ends on the Hanuman statue.
9. The Vikas Marg bridge faces Vikas Minar.
10. The Barapullah looks at Humayun's dome.

**Skyline only: beyond the edge, never inside it (owner, 2026-11-16).** The Signature Bridge, the Lotus Temple seen from the Barapullah, the Chhatarpur temple spires south of MG Road, the towers of Noida and Gurugram, and planes on final approach over NH-48. Inside the edge nothing is skyline only: the Ghazipur landfill is a garbage hill you can climb, the Vasant Kunj malls stand on Nelson Mandela Marg, and Akshardham stands behind its own wall at the end of its access road (P2-215, `roads/ground.json`). The East Delhi roofscape, Karol Bagh behind the statue and Civil Lines are backdrop city behind gates. Noida is not in this map in any form.

**Dark places with stories.** Purani Rangshala and Bhuli Bhatiyari ka Mahal on the Upper Ridge Road. GB Road. Jantar Mantar's protest road. Agrasen ki Baoli. Khooni Darwaza. The Feroz Shah Kotla ruins. Malcha Mahal at its real place on Bistdari Road. The Lal Kot walls in Sanjay Van. The stepwell in the Mehrauli Archaeological Park. The Patri Wali Basti by the rail yard. The Bela basti on the floodplain. The Sunday flea market.

## 7. The far blocks and how you reach them

| Block | By road | By Metro | First time in the story |
|---|---|---|---|
| Laxmi Nagar | Vikas Marg bridge from ITO, 2.6 km | Blue Line | Act 2, M11 |
| AIIMS and INA | Aurobindo Marg from Lodhi Road. Barapullah from Nizamuddin. The south arc from Dhaula Kuan | Yellow Line | Act 2, M20 |
| Hauz Khas | Aurobindo Marg, 1.2 km past AIIMS | Yellow Line | Act 3, M26 |
| Mehrauli and Qutub | Aurobindo Marg from Hauz Khas. MG Road from Cyber City | Yellow Line | Act 3, M27 |
| Dhaula Kuan | The south arc. Sardar Patel Marg | Airport Express | Act 2, M12 and M20 |
| Airport | NH-48 and the airport road, 4.2 km from Dhaula Kuan | Airport Express | Act 3, M35 |
| Cyber City | NH-48. MG Road | Yellow Line and the Rapid Metro | Act 2, M12 |
| The Ridge | Sardar Patel Marg. Mother Teresa Crescent. The Upper Ridge Road from the statue | A gate at the statue only. None in the forest, on purpose | Act 3, M31 |

Dhaula Kuan, the airport, Cyber City, Qutub, Hauz Khas, AIIMS and back to Dhaula Kuan is a closed loop of about 24 km, or 19 km without the airport spur. Sardar Patel Marg ties it to the centre on the west. Aurobindo Marg and the Barapullah tie it on the east.

## 8. Height: the map in 3D

Maps: `map_overview_3d.png` for the whole frame, `ground_before_after.png` for the built centre, and the ground colour under every district map. Data: `base/frame_dem.json`.

### One ground model

**The problem.** In an earlier draft the built pilot was drawn with the bake's own ground model and the rest with a smoothed Copernicus model. The pilot looked speckled and bumpy and the rest looked smooth. Owner: "make all simple so it doesn't mess up in game, as the Old Delhi one is more detailed."

**What was measured.** The landform is taken out first (the average over 200 m), then three things are measured on what is left: how much the height changes between two points 25 m apart, between two points 100 m apart, and the height of a typical bump. All in metres.

| Ground | Height change in 25 m | Height change in 100 m | Bump height |
|---|---|---|---|
| **Before.** Built pilot, the raw 30 m model (what the earlier picture showed) | 1.2 | 2.78 | 2.36 |
| **Before.** Built pilot, as the bake uses it today (60 m smoothing) | 0.31 | 1.12 | 1.41 |
| **Before.** Old city only, as the bake uses it today | 0.33 | 1.19 | 1.64 |
| **Before.** Rest of the pilot, as the bake uses it today | 0.31 | 1.1 | 1.34 |
| **Before.** Outside the pilot (the earlier treatment) | 0.26 | 0.99 | 1.37 |
| **After.** One ground model, built pilot | 0.16 | 0.62 | 0.99 |
| **After.** One ground model, old city only | 0.19 | 0.72 | 1.26 |
| **After.** One ground model, outside the pilot | 0.18 | 0.7 | 1.15 |

**What causes the noise in the pilot.**

1. **Left-overs of buildings.** The bake's source (GEDTM30) is a terrain model predicted from surface models. Under dense building it keeps block-sized bumps of 2 to 4 m. The old city is the densest place in the map, so it is the roughest: 1.64 m bumps against 1.34 m in the rest of the pilot.
2. **Smoothing shorter than the bumps.** The bake smooths over 60 m. The bumps are 100 to 200 m across, so they survive.
3. **Sampling and stepping.** 30 m cells are read onto a 10 m grid, which leaves small steps at cell edges.
4. **The drawing.** The earlier picture showed the raw model in 2 m colour bands with strong shading, so every bump showed. The bake's smoothed ground is calmer (1.41 m bumps, not 2.36), but it is still rougher than it should be, and it was a different model from the rest of the map.

**The rule: one ground for the whole frame.**

| Step | Rule | Why |
|---|---|---|
| 1. One source | Copernicus GLO-30, one tile, for the whole frame, the pilot included | It is on disk, it is free to ship, and it covers everything |
| 2. Bare earth | Take the lowest value in each 150 m window, then the highest of those in the same window. Then fit the ground four times, each time leaving out anything standing more than 3 m above the fit | The first step removes roofs and trees narrower than 150 m. The second removes big roofs: terminals, halls, stadiums. It is the same idea as the bake's own ground filter |
| 3. One smoothing | A Gaussian of 90 m, everywhere | Nothing shorter than about 250 m is left. Hills stay, bumps go |
| 4. One resolution | A 25 m grid in game space: 10 by 10 cells for each 250 m streaming tile | The same detail in the old city and at the airport |
| 5. One level | One shift of 0.6 m so the new ground sits at the level of today's ground in the pilot | Roads and structures move as little as possible |
| 6. No seam | Each game position is carried to its real position by one smooth warp across the whole map | The pilot and the outer ring are the same surface. Along the pilot outline the largest change between neighbouring cells is 1.2 m (a real slope on Idgah hill), and the average is 0.28 m |
| 7. Structures are not ground | Flyovers, underpasses, the tunnel, embankments, the river bunds and bridge approaches are road structures. The elevation solve places them on this ground | The ground stays simple. The engineered levels stay exact |

**The result.** Inside the pilot and outside it the numbers are now the same: 0.16 m and 0.18 m of change in 25 m, 0.62 m and 0.7 m in 100 m. The landforms are all still there (table below). The ground runs from 199 to 276 m. The steepest 25 m step anywhere is 4.5 m, in the Aravalli scrub on the south edge, which is backdrop. 0.4% of cells are steeper than 6%.

**How far it moves from today's ground.** After the shift, eight in ten points in the pilot are within 2.5 m of the bake's present ground. A second, independent bare-earth model (FABDEM, used for comparison only and never shipped) agrees with the new ground more closely: a middle difference of 1.5 m and eight in ten points within 2.2 m of each other.

**What the game's bake must change (a later task, not done here).**

- Replace the ground source in `tools/bake/heights.ts` (GEDTM30 smoothed over 60 m) with this rule, for every stage, so the pilot and every later block read one ground.
- Read the ground on the 25 m grid with smooth interpolation between cells.
- Run the elevation solve again on the new ground. Structures keep their solved height above or below ground.
- Rebuild the terrain, the plots and the building bases from the same ground.
- River bunds and road embankments become structures in the road model where they are not already.

Acceptance for that task:

1. Roads, kerbs, plots and buildings stay flush. No gap or overlap over 2 cm between a road edge and the terrain, a kerb and a footpath, a plot edge and its wall, a building base and its ground.
2. The terrain checks and the road fit tests are green: the R-TERR checks in `tools/bake/terrain/checks.ts`, the elevation tests, the pilot terrain and elevation tests, and the invariants.
3. The 35 structures keep their height above or below ground to within 0.3 m, and every clear height still passes.
4. The noise numbers of this section are met on the baked ground: no more than 0.16 m of change in 25 m and 0.62 m in 100 m, measured the same way, inside the pilot.
5. No main road steeper than 6% that was not before. No new step over 0.15 m anywhere a road meets a road.
6. The position tests are unchanged. Landmarks stand where they stood.
7. Before and after shots at six fixed places (Chandni Chowk, the Jama Masjid steps, the CP Inner Circle, ITO, the India Gate lawns, the Old Delhi yard) are read: the old city hill is still a hill, the lawns are flat, nothing floats or sinks.
8. Frame time and tile size are inside the signed budgets.

### The ground

| Place | Ground height, m | Source |
|---|---|---|
| Yamuna water | 201 | estimate |
| Bela floodplain | 204 | one ground model |
| East bank bund | 204 | one ground model |
| Ring Road bund | 207 | one ground model |
| Floodplain | 208 | one ground model |
| ITO | 210 | one ground model |
| Kashmere Gate | 210 | one ground model |
| Laxmi Nagar | 210 | one ground model |
| Nizamuddin | 211 | one ground model |
| India Gate | 212 | one ground model |
| Old Delhi yard | 213 | one ground model |
| Vijay Chowk | 214 | one ground model |
| Khan Market | 214 | one ground model |
| CP | 215 | one ground model |
| Red Fort | 215 | one ground model |
| AIIMS | 217 | one ground model |
| Chandni Chowk | 221 | one ground model |
| Airport plain | 221 | one ground model |
| Sarojini block | 222 | one ground model |
| Raisina Hill | 223 | one ground model |
| Jama Masjid hill | 226 | one ground model |
| Paharganj | 226 | one ground model |
| Hauz Khas | 231 | one ground model |
| Malcha Mahal | 235 | one ground model |
| Cyber City | 238 | one ground model |
| Idgah hill | 241 | one ground model |
| Border Naka | 241 | one ground model |
| Ridge, south end | 243 | one ground model |
| Dhaula Kuan | 243 | one ground model |
| Qutub | 243 | one ground model |
| Ridge crest | 245 | one ground model |
| Ridge, north end | 250 | one ground model |
| Lal Kot ridge | 251 | one ground model |
| Mehmaanpur | 256 | one ground model |
| Aravalli rise, MG Road | 271 | one ground model |

What the real data shows: the Ridge is high along its whole length and highest at its north end. Its south end by Dhaula Kuan is as high as the forest crest. Mehmaanpur on NH-48 sits on rock at over 250 m. The Aravalli rise along MG Road is the highest ground in the game. The airport lies on a plain 20 to 30 m below the ridges round it.

### Flyovers, underpasses and the Metro outside the pilot

The ground value is from the one ground model. The height above or below it is a design value, marked with a star, until the elevation solve sets it.

| Structure | Ground, m | Above or below ground |
|---|---|---|
| AIIMS flyover and loops | 217 | +7 m, Ring Road over Aurobindo Marg* |
| Barapullah elevated road | 208 | +8 to 12 m for 4 km, two ramps only* |
| Moti Bagh flyover | 231 | +7 m* |
| Dhaula Kuan interchange | 246 | 3 levels: road, loops +8 m, Metro +16 m* |
| Mehmaanpur flyover | 254 | +8 m, NH-48 over the airport road* |
| T3 departures ramp | 222 | +9 m* |
| Cyber City underpasses | 237 | -6 m, three in a row* |
| IIT flyover | 223 | +7 m* |
| Sarai Kale Khan flyovers | 207 | +7 and +14 m* |
| Nizamuddin bridge | 206 | deck +9 m over the river* |
| Loha Pul | 203 | two decks: road below, rail above* |
| AIIMS subway | 217 | foot subway under both roads* |
| Airport Express tunnel | 230 | underground from the hotels to T3* |
| MG Road Metro viaduct | 272 | +10 m beside the road* |
| Blue Line viaduct at the Hanuman statue | 238 | rail at +12 m* |
| Blue Line over the river | 204 | rail at +9 m (measured at the pilot edge) to +14 m* over the water |
| Blue Line at Laxmi Nagar station | 213 | platform at +10 m* |
| Airport Express under the Ridge | 224 | tunnel at about -25 m* |
| Airport Express over Dhaula Kuan | 246 | rail at +16 to +20 m*, above the road loops |
| Airport Express at Terminal 3 | 222 | platform at -15 m* |
| Yellow Line at AIIMS | 217 | platform at -18 m* |
| Yellow Line at Hauz Khas | 223 | platform at -18 m* |
| Yellow Line at Qutub Minar station | 243 | platform at +12 m* |
| Yellow Line viaduct on MG Road | 272 | rail at +10 to +12 m* |
| Violet Line at Nawab Market | 212 | platform at -18 m* |
| Pink Line at Nalini Nagar | 222 | platform at -20 m* |
| Rapid Metro loop | 241 | rail at +10 m* |

**What height does for play.**

- **The old city hill.** From the Jama Masjid steps the ground falls 25 m to the river in 2 km. Streets running east drop toward the Red Fort. A scooter getaway from the mosque runs downhill and fast.
- **The Upper Ridge Road.** It runs the spine of the Ridge between 235 and 250 m, about 30 m above CP, and drops to the statue at its north end. From the rock lay-by at the crest you see the dome and the CP towers through the trees. At night it has no street lights at all.
- **The Raisina climb.** Cars crest the slope at Vijay Chowk. In M61 the chase starts on the crest and the whole axis opens below.
- **The station flyover.** 873 m long, 9.5 m over the station's tracks. It is the only quick road between Paharganj and the old city. A jump for the brave, a barricade point for the cop.
- **The ITO stack.** Three decks and the tunnel mouth within 600 m. Over and under chases. The M03 pursuit.
- **The Barapullah.** 4.6 km in the air with one ramp. Whoever is on it is committed. The nallah below has a dry service track for a two level chase.
- **Dhaula Kuan.** Loops at +8 m with the Metro at +16 m above them.
- **Roofs.** Old city roofs are 12 to 18 m up and touch each other: the M63 route. CP's blocks have a continuous roof at 12 m. Paharganj has rooftop cafes. Hauz Khas has terraces over the lake. Cyber City has a bar 20 floors up.
- **Ramparts.** The Red Fort walls are 18 to 33 m high. The finale climbs them.
- **Viaducts.** The Blue Line is 9 m up across the river. The Metro race runs under it.
- **Foot bridges.** 24 in the pilot, 5.5 m clear. A way over a jammed road on foot, and a place to watch a chase from.

**Rules for the build.** The ground is the one ground model above. Road grades: up to 6% on main roads, 8% on ramps, 12% in lanes. Clear height: 5.5 m over a road, 6.5 m over rail, 5 m inside a tunnel. The auto must climb every ramp at 30 km/h or more. These are checks in the grey test.

## 9. Water

- **The Yamuna.** It flows north to south. The channel is about 300 m wide. The floodplain is 1 to 1.5 km wide between two bunds. The Ring Road rides the west bund. Pushta Road rides the east bund. The bunds are road embankments, built as structures on the one ground. The floodplain is farms, nurseries, dirt tracks and the Bela basti.
- **The ghat.** Kashti Ghat by Kashmere Gate: boats, winter gulls, dawn fog. The cremation ghat beside it is quiet ground. Raj Ghat's bank is the landing of M52.
- **Drains.** The ITO nallah runs from the Tilak Bridge underpass to the river (real, in the pilot bake). The Barapullah nallah runs under the elevated road. The Kushak nallah feeds it behind Lodhi Colony. The Najafgarh drain is outside the frame to the north-west and is not built. A drain is a route: a sunken dry-season track for bikes and people on foot.
- **Canals and ponds.** The two long basins of Kartavya Path. The India Gate pond. The Purana Qila lake (in the pilot bake). The Hauz Khas tank. Hauz-i-Shamsi in Mehrauli. The dry moat of the Red Fort.
- **Stepwells.** Agrasen ki Baoli (108 steps, 15 m deep, between office towers). Rajon ki Baoli in the Archaeological Park. The baoli at Nizamuddin (quiet ground).
- **Where water collects.** Ten places flood in the monsoon state: the Minto Bridge underpass (the famous one), the Tilak Bridge underpass, the ITO crossing, the Pragati Maidan tunnel mouths, the Laxmi Nagar lanes, the Bela basti, the AIIMS subway, the Dhaula Kuan underpass, the Cyber City underpasses, and the Loha Pul, which closes to trains when the river crosses the danger mark.

**The monsoon state.** One more schedule state on the block data, like election night. Flagged low spots fill. A flooded underpass is closed, so routes change: the flyover or the long way round. Autos stall in deep water. People wade. Boats move between the huts of the basti. The river covers the Khadar tracks and rises under the bridges. Decision 11: the flags go into the block sheet now, flooded underpasses come with Act 2, and the basti flood with Act 4.

**How water shapes the look.** Drains have a smell and a colour: no blue water inside the city. The river is grey-green with foam at the bridges in winter. Stepwells are dark and dry or hold a little green water. Canals at Kartavya Path are the only clean water in the map, which is true and tells the class story.

## 10. Tunnels and the underground

Kept as built in the pilot:

- **The Pragati Maidan tunnel.** 1.3 km main tunnel from Purana Qila Road to the Ring Road, plus five underpasses on Mathura Road and Bhairon Marg. 7.8 m below ground. A signal free link from India Gate to the river.
- **Rail underpasses.** Minto Bridge, Tilak Bridge and two more. Low, narrow, the first to flood.
- **The India Gate foot underpasses.** Two, under the hexagon roads.

To design:

- **Metro underground.** Two built halls: Connaught Place (two levels) and Kagazi Bazaar (the deepest). Every other underground station is a gate: a stair mouth and a ticket barrier.
- **Patal Bazaar.** The underground market under CP, with an underground car park beside it. A hub and a hiding place.
- **The Parade Ground car park** at the Red Fort, two levels down. The fight of M10.
- **Foot subways.** CP's Outer Circle, AIIMS (M48), ITO, Kashmere Gate.
- **Story places below ground.** The old godown's cellar (M42, M64). Danny's cellar safe house in a haveli. The Metro works tunnel and the boring machine under the old city (M58). Tower 9's three basements and the tanker bay (M21, M24). The records basement at police headquarters (M54). The stepwell at Agrasen ki Baoli (M02).
- **The Airport Express tunnel** from the hotels to T3.

## 11. What fills the gaps

Map: `map_overview_gaps.png`. What is in the areas between the districts, and how the map ends.

**The rule.** Inside the map edge there is no empty ground. Every piece is one of eight things: a playable block, district ground with drive-through roads, backdrop city (buildings behind gates), forest, army or embassy land, an airfield, a farm belt, or river land. Beyond the edge nothing is drawn, and nothing beyond it is ever in reach.

**Everything inside the edge is reachable (owner, 2026-11-16; P2-215).** Forest, scrub and river land are open nature: a player walks, rides and drives over them off-road, with tracks, ruins and a few places here and there. Only a wall, a fence, a building or water stops a player, and each is visible. No road ends without a visible reason. The record is `roads/ground.json` (every piece of ground with what it is and what bounds it), `roads/reach_check.json` (a 25 m grid: every cell is reached or lies behind a named barrier) and `roads/road_ends.json`. The rules are `roads/ROAD_RULES.md` section 22. Pictures: `roads/reach_before.png` and `roads/reach_after.png`. The table below says what each gap is now.

**Every gap.**

| # | On the map | Real places | What it is in the game | How it is closed | A missed chance? |
|---|---|---|---|---|---|
| G1 | RK Puram, Vasant Vihar, Munirka | RK Puram, Vasant Vihar, Munirka, Ber Sarai | Drive-past city. Rao Tula Ram Marg runs through it from Moti Bagh to Munirka, the Outer Ring Road along its south side: government flats and plotted houses behind sector walls | Sector walls and shut colony gates, each with its guard hut | Taken (P2-215): two real roads across it |
| G2 | The Southern Ridge | The JNU campus and the South-Central Ridge up to Sanjay Van | Open ridge forest: rock and thorn scrub. Walk, ride and drive it off-road. The ridge track and the rocks track cross it; it joins Sanjay Van. A lookout rock, a roofless lodge, a pond | Nothing closes it. The Outer Ring Road and Nelson Mandela Marg bound it; the institute stands behind its own wall | Taken (P2-215): the owner asked for open nature with tracks and a road through. The verdict of round 1 (no link road) is reversed |
| G3 | Vasant Kunj malls | Vasant Kunj and its malls | A real place on Nelson Mandela Marg: three lit malls with a forecourt lane and a plaza. Drive-past, the buildings are shut boxes | The mall buildings | Taken (P2-215): it was a skyline item. Nothing inside the edge is skyline only |
| G4 | Rangpuri hill and farmhouses | Rangpuri, the hill east of NH-48, Rajokri | Open ridge scrub east of NH-48, on both sides of Nelson Mandela Marg. Planes on final approach pass low over it. The pylon track runs south from it through the forest to MG Road. West of NH-48: the airport approach land behind its fence | East of the road nothing. West of it the fence of the approach land and the noise wall of the expressway | Taken: the landing planes, and now the pylon track |
| G5 | Chhatarpur farm belt | Ghitorni, Sultanpur, the farms north of MG Road | Farm belt: high walls, gates, wedding lawns glimpsed. Shehnai Farms (HM-07) is the one you can enter | Farm walls and locked gates | No |
| G6 | Aravalli scrub | Chhatarpur, Asola, the Aravalli ridge south of MG Road | The south edge of the map: open thorn scrub and old quarry pits from MG Road to the sanctuary wall. The temple spires stand beyond the edge | The sanctuary wall at the edge. Farm walls where there are farms | No |
| G7 | South Delhi colonies | Jangpura, Defence Colony, Lajpat Nagar, with GK, Kalkaji and Okhla beyond | Backdrop city seen from the Barapullah: two and three storey houses, market lights, the Lotus Temple and the Nehru Place towers on the skyline | The rail line and the nallah wall the south side. The Barapullah has noise walls and its down ramps here are barricaded | Small one, taken: the Lotus Temple as a skyline shape from the Barapullah. It is the only famous silhouette the south-east lacked |
| G8 | South Extension and Siri Fort | South Extension, Gulmohar Park, Siri Fort, Shahpur Jat, Panchsheel | Backdrop city with the Siri Fort wall and woods as a dark band | Colony gates. East of Hauz Khas station the Outer Ring Road is shut by the hoarding of the Metro works, wall to wall | No. Hauz Khas already gives ruins, boutiques and bars |
| G9 | Malviya Nagar and Saket | Malviya Nagar, Saket, Lado Sarai | Backdrop city behind Aurobindo Marg, mall lights far off | Colony gates and the Qutub golf course wall | No (dropped on 15 Nov) |
| G10 | Safdarjung airfield and the racecourse | Safdarjung Airport, the Race Course, the Polo ground | Open land behind a long wall: an old airstrip where VIP helicopters land, and a racecourse. Kemal Ataturk Marg runs along its north wall to Shanti Path | One continuous wall along Kemal Ataturk Marg, Safdarjung Road and Aurobindo Marg, with the members' gate of the Race Course | Taken (P2-215): the road along it runs on to a junction |
| G11 | Chanakyapuri embassies | The diplomatic enclave and Shanti Path | Compounds behind walls and flags on both sides of Shanti Path, which runs through from the Ring Road at Moti Bagh. Nehru Park is open on foot | Embassy walls with a police post at every gate | Taken (P2-215): Shanti Path is a road now, not a barrier |
| G12 | Delhi Cantonment | Delhi Cantonment and Naraina | Army land: white-painted walls, sentry posts, parade ground lights | "Army area, no entry" gates with sentries. The most believable wall in Delhi | No |
| G13 | The airfield | The runways and cargo side of the airport | Flat fenced land with runway lights and taxiing aircraft. Entered only in M38 | The airport wall and double fence | No |
| G14 | Kapashera farms and Udyog Vihar | Kapashera, Samalka, Udyog Vihar sheds | Farmhouses, then factory sheds toward Gurugram, seen over the expressway wall | The expressway wall and service road barricades | No |
| G15 | More towers and the golf greens | Gurugram beyond Cyber City: Golf Course Road, the sectors | Skyline: lit towers and cranes. Ground level is backdrop | NH-48 ends at the toll plaza: closed lanes and a truck queue. The ring road has a Metro works barricade | No |
| G16 | Karol Bagh behind the statue | Karol Bagh, Rajinder Nagar, Pusa | Backdrop city: dense market roofs and the Metro viaduct going on west | The road is dug up for Metro pillars past the statue. Side lanes are gated | No (cut on the audit's advice) |
| G17 | Sadar Bazar and Idgah hill | Sadar Bazar, Idgah, Kishanganj | Backdrop city on the highest hill of the centre, seen across the rail yard | The rail yard and its wall. One flyover ramp is closed | No (merged into the old city) |
| G18 | Civil Lines | Civil Lines, Tis Hazari, Majnu ka Tilla | Backdrop: colonial bungalows and court buildings in trees | Ring Road works and a diversion back to ISBT. Gated lanes | No |
| G19 | East Delhi roofs | Geeta Colony, Gandhi Nagar, Shastri Park, Seelampur | Backdrop city to the horizon: water tanks, kites, mosque and temple tops. The landfill hill is a real place now (district 7) | The bund road has lanes down into the colonies, all gated. The Loha Pul road is closed by railway works past its east landing | No |
| G20 | Shakarpur and Preet Vihar | Shakarpur, Preet Vihar, Nirman Vihar | Backdrop city behind Laxmi Nagar. The Blue Line runs on east | Vikas Marg narrows to one lane at a Metro works site with a police barricade | No |
| G21 | Games Village and the floodplain south | Akshardham, the Games Village, Mayur Vihar, the floodplain to Okhla | Open river land on the east bank, reached by the old bund track from Laxmi Nagar. Akshardham stands behind its own wall with its access road and gate | The river, the temple wall and the embankment of NH-9 | No. Noida is out |
| G22 | Lutyens bungalows, behind the hedges | The bungalow zone between the avenues | Backdrop: hedges, gates, guard huts, tree tops. Three sets open in missions | Bungalow gates and security posts, as in real life | No |
| G23 | Ridge forest | The Central Ridge reserved forest | Real forest both sides of the Upper Ridge Road, open on foot, by two-wheeler and off-road up to the boundary wall at the edge. Three places to stop: the crest lookout, Purani Rangshala, Bhuli Bhatiyari ka Mahal | The boundary wall of the reserved forest at the edge | Taken: see the Upper Ridge Road |

**How each road ends at the edge.**

| Road | How it ends |
|---|---|
| Ring Road north | Road works and a diversion back to ISBT |
| Blue Line and Pusa Road | Dug up for Metro pillars |
| Loha Pul east landing | Closed by railway works |
| Vikas Marg east | Metro works site, police barricade |
| Expressway east of the Nizamuddin bridge | Closed by works |
| Ring Road south | Flyover under repair |
| Mathura Road south | Flyover works and a queue of trucks |
| Outer Ring Road east of Hauz Khas station | Metro works hoarding, wall to wall, past the station forecourt (P2-215: the road runs west from the IIT crossing) |
| NH-48 south | Toll plaza: closed lanes |
| Airport perimeter | Airport wall and double fence |
| Cantonment gates | Army area, no entry |
| Geeta Colony bridge | Closed by bridge works |
| Farm lanes south of MG Road | Locked farm gates |
| Rail yard edge | Yard wall, ramp closed |

**Backdrop city, in practice.** Low-detail building shells with lit windows at night, real silhouettes (water tanks, mobile towers, temple and mosque tops), traffic lights moving on roads you cannot reach, and sound: a wedding band, a train horn, a call to prayer. It is cheap, and it is what makes the edge feel like more city and not like the end of a level.

**Missed chances looked for, and what was decided (decision 15).**

| Idea | Verdict |
|---|---|
| A link road from Mehrauli to the airport through the JNU ridge | Round 1 said no. Reversed by the owner on 2026-11-16: the Outer Ring Road and Nelson Mandela Marg now cross the south from Aurobindo Marg to NH-48, with Rao Tula Ram Marg up to the Ring Road, and the forest is open (P2-215) |
| Lajpat Nagar, Nehru Place, Okhla as places | No. You dropped them on 15 Nov and nothing in the story needs them |
| The Lotus Temple | Yes, as a skyline shape only, seen from the Barapullah. It gives the south-east a compass landmark for almost no cost |
| Vasant Kunj | Yes. Since P2-215 the malls are a place on Nelson Mandela Marg, not a skyline |
| Chhatarpur | Yes, as temple spires on the skyline south of MG Road. No road |
| Planes on final approach over NH-48 | Yes. A plane crossing low over the road every few minutes is the best sign that the airport is near |
| A bus stand at Sarai Kale Khan | Yes, folded into the Nizamuddin station block. It adds arrival fares for nothing |
| Embassy row, the cantonment, JNU, Gandhi Nagar market | The cantonment and Gandhi Nagar: no, each is a wall that explains why you cannot go there. Embassy row: Shanti Path runs through it since P2-215, the compounds stay behind their walls. JNU: its ridge is open forest since P2-215 |

None of the three lives is missing a place. The gaps are honest backdrop.

## 12. What changed from the signed plan, in one place

| Signed or planned | This design | Why |
|---|---|---|
| Real position within 8 km of India Gate | Real within 3 km and inside the pilot. Half the extra distance from 3 to 8 km | Drive time targets. Cuts about 9 km of road with no purpose |
| Far blocks at 8 + 0.35 x the rest | Same factor, starting from 5.5 km | The far factor was not the problem |
| Laxmi Nagar 3.6 km from ITO | At the bridgehead, 2.6 km from ITO | Bittu's way home |
| Ridge Road north to the statue | Kept (owner, 2026-11-15) and designed as the Upper Ridge Road. May be built later than the rest | The forest road, the ghost fares, the night run |
| Karol Bagh, Sadar Bazar as districts | Gone, as you approved. M12 moves to Patal Bazaar. M58 moves to Kagazi Bazaar | The audit's cuts |
| Sarojini Nagar not built | One market block on the south arc | Approved cut list |
| Metro rides later | Every gate is fast travel from Act 2. Three stations fully built | Solves the auto's long trips |
| Malcha Mahal at 28.642 N on the Ridge near Paharganj | 28.6096 N, Bistdari Road, off Sardar Patel Marg | The pin was wrong by 3.6 km. Longitude still to be checked against map data |
| Two ground models (the bake's in the pilot, another outside) | One ground model for the whole frame | Simple, the same everywhere, no seam |
| Noida as DLC later | Not in the map design at all | Your decision |
