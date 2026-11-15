# Kalesh map, Stage 1: the overview

Task P2-185, 2026-11-15. Design only. Nothing here is built. Review order: this file, then `STAGE2_DISTRICTS.md`, `STAGE3_PLAY.md`, `STAGE4_GREY_TEST.md`. The index and the open questions are in `MAP_DESIGN.md`.

Maps for this stage:

- `map_overview.png`: districts, tiers, the road spine, landmarks, sightlines.
- `map_overview_metro.png`: the Metro lines and stations kept.
- `map_overview_3d.png`: ground height, flyovers, tunnels, water.
- `layout_before_after.png`: the signed layout beside the recommended one.
- `refs/ref_pilot_relief.png`: the built pilot with its real ground heights and structures.

Every number marked "measured" comes from the pilot bake or from the routing tool in `tools/`. Everything outside the built pilot is a sketch from public maps and my knowledge of Delhi. It must be checked against map data before a task depends on it.

## Summary in 10 lines

1. **One city, 12 districts, three tiers.** 9.44 km2 is dense and walkable (64 blocks). 1.00 km2 is mission sets. 1.50 km2 is hero strips. About 180 km of main road is drive-through. The rest is backdrop.
2. **The built pilot stays exactly as it is.** True scale, real streets. It holds 4 districts and 31 of the 67 missions play entirely inside it.
3. **Everything outside the pilot is pulled closer than signed.** This is my one big recommendation. Real position within 3 km of India Gate. Then half the extra distance up to 8 km. Then 0.35 beyond. Bearings stay true. Nothing outside the pilot is built yet, so it costs no rework.
4. **Why.** End to end by car drops from 16.5 to 14.6 minutes (your target is 12 to 15). About 9 km of road with no purpose goes away. AIIMS, Hauz Khas and Qutub become one short drive each.
5. **The spine is fast and signal free.** Ring Road along the river, the Barapullah elevated road, the Ring Road south arc, Dhaula Kuan, NH-48. Sardar Patel Marg closes the loop on the west.
6. **The Metro is fast travel.** Six lines, 27 stations. It traces the map's spine and solves the auto's long trips.
7. **Wayfinding is designed.** Ten sightlines end on landmarks. A set of tall compass landmarks stays in view. Every walkable block has one thing you can name.
8. **The map is planned in 3D.** The old city sits on a hill 24 m above the river. ITO is the low point. The Ridge and Mehrauli are the high ground. 35 real flyovers, tunnels and underpasses are already built in the pilot and all are kept.
9. **Water shapes the map.** The Yamuna and its floodplain, one ghat, six stepwells and tanks, three drains, and ten places that flood in a monsoon state.
10. **Names follow your rule.** Landmarks, districts and main roads keep real names. Lanes, markets, mohallas, clubs and malls get invented Delhi names (64 so far, listed in `MAP_DESIGN.md`).

## 1. The frame

- North is up. East is +X, north is -Z, 1 unit is 1 metre. No rotation, no mirror. India Gate is the origin.
- The map box is about 13.5 by 14 km. It was 15.8 by 16.1 km as signed.
- **True scale core.** The built pilot (21.8 km2, measured), the Kashmere Gate strip north of it, the Central Vista out to Rashtrapati Bhavan, and Lutyens and Nizamuddin down to Lodhi Road. Inside the core every direction and distance is real.
- **Placed blocks.** AIIMS with INA, the Sarojini block, Hauz Khas, Mehrauli with Qutub and Sanjay Van, Dhaula Kuan, the airport, Cyber City, the Ridge, Laxmi Nagar. Each is true scale inside. Each sits on its true bearing from India Gate at a shorter distance.
- **The rule I recommend.** Game distance = real distance up to 3 km. From 3 to 8 km: 3 + 0.5 x (real - 3). Beyond 8 km: 5.5 + 0.35 x (real - 8). The far factor stays 0.35. What changes is the ring from 3 to 8 km, which was true scale.
- Two blocks are placed by hand, not by the rule. Laxmi Nagar sits at the bridgehead on the straight line of Vikas Marg. The Hanuman statue block sits at the end of Panchkuian Road, just past the pilot edge.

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

**What it gains.** See `STAGE3_PLAY.md` "Drive times: before and after". The short version: end to end by car 16.5 to 14.6 minutes, Laxmi Nagar to Cyber City 16 to 13.1, CP to the airport 9.7 to 7.9.

**What I do not recommend: compressing the built pilot.** It would make every trip shorter still. It also throws away the real street network of CP and the old city, which is the thing that makes this Delhi, and it means rebuilding 21.8 km2, the lane model, the heights and every position test. The grey test decides if this question comes back. See `STAGE4_GREY_TEST.md` "Decision points".

## 2. Districts

| # | District | What it is for | Walk km2 | Sets km2 | Strips km2 | Frame km2 | Dense blocks open in |
|---|---|---|---|---|---|---|---|
| 1 | **Purani Dilli** | The fixer's home ground. On foot, roofs, crowds. The story starts and ends here. | 1.75 | 0.13 |  | 4.6 | Act 1 |
| 2 | **Station** | Arrivals. Fares. Backpacker hotels. GB Road. The first meeting of the three. | 0.94 |  |  | 2.9 | Act 1 |
| 3 | **Connaught Place** | The driver's main stand. The chase track. Protests at Jantar Mantar. Police HQ. | 0.94 |  |  | 2.7 | Act 1 |
| 4 | **ITO and the riverfront** | The cop's home. Flyover pursuits, the tunnel, press row, the courts. | 0.75 | 0.06 |  | 7.9 | Act 1 |
| 5 | **Raisina and Lutyens** | Power. India Gate, Kartavya Path, the avenues. Fast clean roads and the Act 5 chase. | 0.88 | 0.25 | 0.63 | 13.4 | Act 1 |
| 6 | **Kashmere Gate** | Buses in, trains out, the river. The rail yard and the ghat. | 0.38 | 0.13 |  | 3.4 | Act 2 |
| 7 | **Jamna paar** | Bittu's home. The river as the class line. The basti and exile in Act 4. | 0.88 |  | 0.44 | 13.1 | Act 2 |
| 8 | **South spine** | Hospitals and waiting. Nizamuddin. The fast road south and west. | 0.94 |  |  | 7.7 | Act 2 |
| 9 | **Hauz Khas and Mehrauli** | Ruins, water, forest and nightlife. The rich at play. | 1.00 | 0.06 |  | 6 | Act 3 |
| 10 | **Airport road** | The way out of the city. Dhaula Kuan, NH-48, hotels, smuggling, the runway. | 0.31 | 0.38 | 0.13 | 7.9 | Act 2 |
| 11 | **Gurugram** | New money. Glass. The heist. | 0.56 |  | 0.31 | 4.6 | Act 2 |
| 12 | **The Ridge** | The dark edge of the city. Forest road, Malcha Mahal, the giant statue. | 0.13 |  |  | 6.1 | Act 3 |
| | **Total** | | **9.44** | **1.00** | **1.50** | **80.3** | |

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
| Dense walkable | 9.44 km2 in 64 blocks | Sum of the block list |
| Mission sets | 1.00 km2 in 8 blocks | Sum of the block list |
| Hero strips | 1.50 km2 in 6 blocks | Sum of the block list |
| Drive-through roads, inside the pilot | 106.6 km of main road, centreline. I expect about 80 km after curation closes streets that only serve backdrop | Measured from the pilot graph (trunk, primary, secondary, tertiary). The pilot has 468.3 km of street in all |
| Drive-through roads, outside the pilot | 76.8 km | Sketch lines, times 1.06 |
| Backdrop | The rest of the district frames (80.3 km2 in all, river included), less the tiers and road corridors | Estimate |

For comparison: Watch Dogs 2 has about 11 km2 of land. GTA IV's Liberty City is about 16 km2. Los Santos city is 20 to 25 km2. Kalesh has 9.4 km2 walkable inside a city you can drive across in 13 to 15 minutes.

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
| The Ridge | Monkeys, joggers, embassy cars. | No lights between lamps. Fog. The ghost fares. |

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
| Ring Road | 5 |
| Barapullah elevated road | 4.6 |
| MG Road | 4.4 |
| Ring Road south arc | 4.2 |
| Aurobindo Marg | 3.8 |
| Lodhi Road | 3.6 |
| Mathura Road | 3.2 |
| Airport road | 2.3 |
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
| Loha Pul | 1.3 |
| Shahjahan Road | 1 |
| Raisina Hill | 0.9 |
| Hauz Khas road | 0.9 |
| Nizamuddin bridge | 0.9 |
| Lothian Road | 0.7 |
| Panchkuian Road | 0.5 |

**Believable ends.** The Ring Road north of ISBT (roadworks and a diversion). The Ring Road south of Sarai Kale Khan (a flyover under repair). Vikas Marg east of Laxmi Nagar (a Metro works site). NH-48 south of Cyber City (the toll plaza, closed lanes, a queue of trucks). Mathura Road south of Nizamuddin. The Blue Line west of the statue. Each end has a cause the player can read.

## 4. The Metro

| Line | Fast travel stations | Scenery only | How it runs |
|---|---|---|---|
| Yellow Line | Kashmere Gate, Chandni Chowk, *Kagazi Bazaar* (real: Chawri Bazar), New Delhi, *Connaught Place* (real: Rajiv Chowk), Central Secretariat, *Fauji Market* (real: INA), AIIMS, Hauz Khas, Qutub Minar, *Mall Mile* (real: MG Road) | none | underground, then elevated |
| Blue Line | *Hanuman Murti* (real: Jhandewalan), RK Ashram Marg, Mandi House, Indraprastha, Laxmi Nagar | Barakhamba Road, Supreme Court | elevated, then underground |
| Airport Express | Dhaula Kuan, *Udaan City* (real: Aerocity), Terminal 3 | Shivaji Stadium | underground, then elevated |
| Violet Line | Lal Qila, Jama Masjid, Delhi Gate, ITO, *Nawab Market* (real: Khan Market) | Janpath | underground |
| Pink Line (short underground stretch) | *Nalini Nagar* (real: Sarojini Nagar), *Nizamuddin* (real: Sarai Kale Khan Nizamuddin) | none | underground |
| Rapid Metro | Cyber City | none | elevated |

- 27 stations are fast travel nodes. 20 go in with Act 2. Seven are optional and can wait: Hanuman Murti, Delhi Gate, Jama Masjid, Central Secretariat, Nalini Nagar, Mandi House, Dhaula Kuan.
- A ride: walk in, pay, a 15 second ride shot, walk out. One station kit in three sizes: underground hall, elevated platform, interchange.
- The lines are real. The Yellow Line is the north to south spine. The Blue Line is Bittu's commute. The Airport Express is the fast way to T3. The Violet Line serves the old city's east side and Khan Market. The Rapid Metro is a loop to race in Gurugram.
- The Pink Line is cut to one underground stretch with two stations (Nalini Nagar and Nizamuddin). It costs two stairways and gives Nizamuddin a station.
- Viaducts are wayfinding. Pillars carry numbers. People in Delhi give directions by pillar number, so the game does too.
- Station names follow the naming rule. A station takes the game name of the place it serves.

## 5. Landmarks and sightlines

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

**Skyline only.** Akshardham, the Signature Bridge, the Ghazipur landfill, the East Delhi roofscape, Karol Bagh behind the statue, Civil Lines north of Kashmere Gate. Noida is not in this map in any form.

**Dark places with stories.** GB Road. Jantar Mantar's protest road. Agrasen ki Baoli. Khooni Darwaza. The Feroz Shah Kotla ruins. Malcha Mahal at its real place on Bistdari Road. The Lal Kot walls in Sanjay Van. The stepwell in the Mehrauli Archaeological Park. The Patri Wali Basti by the rail yard. The Bela basti on the floodplain. The Sunday flea market.

## 6. The far blocks and how you reach them

| Block | By road | By Metro | First time in the story |
|---|---|---|---|
| Laxmi Nagar | Vikas Marg bridge from ITO, 2.6 km | Blue Line | Act 2, M11 |
| AIIMS and INA | Aurobindo Marg from Lodhi Road. Barapullah from Nizamuddin. The south arc from Dhaula Kuan | Yellow Line | Act 2, M20 |
| Hauz Khas | Aurobindo Marg, 1.2 km past AIIMS | Yellow Line | Act 3, M26 |
| Mehrauli and Qutub | Aurobindo Marg from Hauz Khas. MG Road from Cyber City | Yellow Line | Act 3, M27 |
| Dhaula Kuan | The south arc. Sardar Patel Marg | Airport Express | Act 2, M12 and M20 |
| Airport | NH-48 and the airport road, 4.2 km from Dhaula Kuan | Airport Express | Act 3, M35 |
| Cyber City | NH-48. MG Road | Yellow Line and the Rapid Metro | Act 2, M12 |
| The Ridge | Sardar Patel Marg. Mother Teresa Crescent | None, on purpose | Act 3, M31 |

Dhaula Kuan, the airport, Cyber City, Qutub, Hauz Khas, AIIMS and back to Dhaula Kuan is a closed loop of about 24 km, or 19 km without the airport spur. Sardar Patel Marg ties it to the centre on the west. Aurobindo Marg and the Barapullah tie it on the east.

## 7. Height: the map in 3D

Map: `map_overview_3d.png`. Reference: `refs/ref_pilot_relief.png`. Inside the pilot the heights are the bake's own (the ground model and the elevation solve). Outside they are estimates until the far bakes.

**The ground.**

| Place | Height | Note |
|---|---|---|
| Yamuna water | about 201 m | Lowest point of the map |
| Floodplain | 203 to 205 m | Measured in the pilot |
| Ring Road bund | 208 m | The road is the flood wall |
| ITO | 206 m | The low point of the centre. It floods |
| India Gate, Vijay Chowk, CP | 210 to 212 m | A flat shallow bowl |
| Red Fort | 219 m | |
| Chandni Chowk, Jama Masjid | 225 to 227 m | The old city stands on a low hill |
| Paharganj | 228 m | "Pahar" means hill. It is one |
| Raisina Hill | 226 m | 14 m above Vijay Chowk |
| The Ridge, Malcha Mahal | 245 to 250 m (estimate) | The west wall of the centre |
| AIIMS, Hauz Khas | 220 to 228 m (estimate) | The south climbs steadily |
| Qutub, Lal Kot | 250 to 258 m (estimate) | The highest ground a player can stand on |
| Airport, Cyber City | 228 to 240 m (estimate) | |

**What height does for play.**

- **The old city hill.** From the Jama Masjid steps the ground falls 24 m to the river in 2 km. Streets running east drop toward the Red Fort. A scooter getaway from the mosque runs downhill and fast.
- **The Raisina climb.** Cars crest the slope at Vijay Chowk. In M61 the chase starts on the crest and the whole axis opens below.
- **The station flyover.** 873 m long, 9.5 m over the station's tracks. It is the only quick road between Paharganj and the old city. A jump for the brave, a barricade point for the cop.
- **The ITO stack.** Three decks and the tunnel mouth within 600 m. Over and under chases. The M03 pursuit.
- **The Barapullah.** 4.6 km in the air with one ramp. Whoever is on it is committed. The nallah below has a dry service track for a two level chase.
- **Dhaula Kuan.** Loops at +8 m with the Metro at +16 m above them.
- **Roofs.** Old city roofs are 12 to 18 m up and touch each other: the M63 route. CP's blocks have a continuous roof at 12 m. Paharganj has rooftop cafes. Hauz Khas has terraces over the lake. Cyber City has a bar 20 floors up.
- **Ramparts.** The Red Fort walls are 18 to 33 m high. The finale climbs them.
- **Viaducts.** The Blue Line is 9 m up across the river. The Metro race runs under it.
- **Foot bridges.** 24 in the pilot, 5.5 m clear. A way over a jammed road on foot, and a place to watch a chase from.

**Rules for the build.** Road grades: up to 6% on main roads, 8% on ramps, 12% in lanes. Clear height: 5.5 m over a road, 6.5 m over rail, 5 m inside a tunnel. The auto must climb every ramp at 30 km/h or more. These are checks in the grey test.

## 8. Water

- **The Yamuna.** It flows north to south. The channel is about 300 m wide. The floodplain is 1 to 1.5 km wide between two bunds. The Ring Road rides the west bund. Pushta Road rides the east bund. The floodplain is farms, nurseries, dirt tracks and the Bela basti.
- **The ghat.** Kashti Ghat by Kashmere Gate: boats, winter gulls, dawn fog. The cremation ghat beside it is quiet ground. Raj Ghat's bank is the landing of M52.
- **Drains.** The ITO nallah runs from the Tilak Bridge underpass to the river (real, in the pilot bake). The Barapullah nallah runs under the elevated road. The Kushak nallah feeds it behind Lodhi Colony. The Najafgarh drain is outside the frame to the north-west and is not built. A drain is a route: a sunken dry-season track for bikes and people on foot.
- **Canals and ponds.** The two long basins of Kartavya Path. The India Gate pond. The Purana Qila lake (in the pilot bake). The Hauz Khas tank. Hauz-i-Shamsi in Mehrauli. The dry moat of the Red Fort.
- **Stepwells.** Agrasen ki Baoli (108 steps, 15 m deep, between office towers). Rajon ki Baoli in the Archaeological Park. The baoli at Nizamuddin (quiet ground).
- **Where water collects.** Ten places flood in the monsoon state: the Minto Bridge underpass (the famous one), the Tilak Bridge underpass, the ITO crossing, the Pragati Maidan tunnel mouths, the Laxmi Nagar lanes, the Bela basti, the AIIMS subway, the Dhaula Kuan underpass, the Cyber City underpasses, and the Loha Pul, which closes to trains when the river crosses the danger mark.

**The monsoon state.** One more schedule state on the block data, like election night. Flagged low spots fill. A flooded underpass is closed, so routes change: the flyover or the long way round. Autos stall in deep water. People wade. Boats move between the huts of the basti. The river covers the Khadar tracks and rises under the bridges. I recommend the flags go into the block sheet now and the full event is built after Act 1. See the open questions.

**How water shapes the look.** Drains have a smell and a colour: no blue water inside the city. The river is grey-green with foam at the bridges in winter. Stepwells are dark and dry or hold a little green water. Canals at Kartavya Path are the only clean water in the map, which is true and tells the class story.

## 9. Tunnels and the underground

Kept as built in the pilot:

- **The Pragati Maidan tunnel.** 1.3 km main tunnel from Purana Qila Road to the Ring Road, plus five underpasses on Mathura Road and Bhairon Marg. 7.8 m below ground. A signal free link from India Gate to the river.
- **Rail underpasses.** Minto Bridge, Tilak Bridge and two more. Low, narrow, the first to flood.
- **The India Gate foot underpasses.** Two, under the hexagon roads.

To design:

- **Metro underground.** Halls at Connaught Place (two levels), Kagazi Bazaar (the deepest), Kashmere Gate (the biggest), New Delhi, Chandni Chowk, Lal Qila, ITO, AIIMS, Hauz Khas and the airport. One kit.
- **Patal Bazaar.** The underground market under CP, with an underground car park beside it. A hub and a hiding place.
- **The Parade Ground car park** at the Red Fort, two levels down. The fight of M10.
- **Foot subways.** CP's Outer Circle, AIIMS (M48), ITO, Kashmere Gate.
- **Story places below ground.** The old godown's cellar (M42, M64). Danny's cellar safe house in a haveli. The Metro works tunnel and the boring machine under the old city (M58). Tower 9's three basements and the tanker bay (M21, M24). The records basement at police headquarters (M54). The stepwell at Agrasen ki Baoli (M02).
- **The Airport Express tunnel** from the hotels to T3.

## 10. What changed from the signed plan, in one place

| Signed or planned | This design | Why |
|---|---|---|
| Real position within 8 km of India Gate | Real within 3 km and inside the pilot. Half the extra distance from 3 to 8 km | Drive time targets. Cuts about 9 km of road with no purpose |
| Far blocks at 8 + 0.35 x the rest | Same factor, starting from 5.5 km | The far factor was not the problem |
| Laxmi Nagar 3.6 km from ITO | At the bridgehead, 2.6 km from ITO | Bittu's way home |
| Ridge Road north to the statue | Cut. The statue block sits at the end of Panchkuian Road | 4.6 km of road with one use |
| Karol Bagh, Sadar Bazar as districts | Gone, as you approved. M12 moves to Patal Bazaar. M58 moves to Kagazi Bazaar | The audit's cuts |
| Sarojini Nagar not built | One market block on the south arc | Approved cut list |
| Metro rides later | Fast travel at Act 2 | Solves the auto's long trips |
| Malcha Mahal at 28.642 N on the Ridge near Paharganj | 28.6096 N, Bistdari Road, off Sardar Patel Marg | The pin was wrong by 3.6 km. Longitude still to be checked against map data |
| Noida as DLC later | Not in the map design at all | Your decision |
