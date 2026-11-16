# Kalesh map, Stage 2: districts and blocks

**2026-11-16: the final road map is done (`roads/FINAL_MAP.md`).** Block seats changed by the road map: the six Gurugram blocks beside NH-48, Udaan City, the apron, the Dhaula Kuan hero strip, the Khadar tracks one tile east. `block_sheet.json` is the record. The streets of each district are in `roads/districts/<ID>.json` and, as one network, in `roads/final_network.json`. The drive times in this file are those of the final road map (`roads/FINAL_MAP.md` section 6, P2-205), and the twelve street sheets `districts/roads_<ID>.png` are drawn from `roads/final_network.json`.

Task P2-185. Final, signed off by the owner on 2026-11-15. Design only. Read `STAGE1_OVERVIEW.md` first. One map per district is in `districts/`. Every district map carries the one ground model as its ground colour, the rail layer, the Metro, the map edge with its closures, and the names of the gaps round it.

## How to read a block

- **A block** is one or more 250 m streaming tiles. On the maps the grid squares are those tiles. A block is the unit of play: it has a purpose, a tier, a building type, an anchor, a schedule and a list of interiors.
- **82 blocks** are listed: 67 walkable, 8 mission sets, 7 hero strips. Everything else inside a district is drive-through road or backdrop.
- **Name style.** Plain text is a real name at its real place. *Italic* is an invented name inspired by a real place (the full list is in `MAP_DESIGN.md`).
- **Tier.** Walk = dense walkable. Set = mission set, closed in free roam. Strip = drive-through hero strip.
- **Anchor.** One thing a player can name. "The lane behind the tamarind tree." A walkable block with no anchor fails the bake.
- **Act.** The first act that needs the block. This is the build order.
- **Rule for the builders.** A walkable block with no purpose, no anchor or no use is not built. A block nobody claims is backdrop.

## Building types (the zoning map of P2-121)

Each block names its building type. P2-121 turns these into zones with a building set, a plot pattern, a street section, planting and a prop recipe. The types this map needs:

| Type | Where | In one line |
|---|---|---|
| old_city_bazaar | Chandni Chowk, Meethi Baoli, Kagazi Bazaar, GB Road, Musafir Bazaar | 3 to 4 storeys wall to wall, shops below, wires, stacked boards |
| old_city_lanes | The kuchas and katras, Gali Imli Wali, Gali Qawwal | Lanes 2 to 4 m wide, havelis with courtyards, linked roofs |
| heritage_fort_precinct | Red Fort, Jama Masjid, Purana Qila | Red sandstone walls, open ground, a market at the foot |
| colonial_cbd | CP's circles | White two-storey colonnaded blocks. The Middle Circle side is the back |
| commercial_midrise | Janpath, Daryaganj, Barakhamba Road | 4 to 12 storeys, offices over shops |
| institutional_offices | ITO, press row, Jantar Mantar road | Big set-back office blocks, boundary walls, hawkers at the gate |
| ceremonial_avenue | Kartavya Path, the hexagon | Lawns, canals, rows of trees, red gravel walks. No shops, no houses |
| princely_houses | Round the hexagon | Domed sandstone houses in big forecourts (Hyderabad, Baroda, Patiala, Jaipur, Bikaner) |
| lutyens_government | Vijay Chowk, Raisina | Domes, colonnades, sandstone, long symmetrical fronts |
| lutyens_bungalow | The avenues, Amaltas Lane | White bungalows behind hedges and gates on big plots |
| transit | Stations, ISBT, T3 | Forecourt, ranks, canopies, crowds |
| rail_land | The yards | Tracks, sheds, walls, signal gantries |
| basti | Patri Wali Basti, Bela basti | One and two storey brick and tin, hand pumps, courtyards. Same craft as CP |
| mixed_midrise | Laxmi Nagar | 4 to 6 storeys one lane apart, coaching boards, water tanks |
| hospital campus | AIIMS | Gates, queues, medicine shops, night shelter |
| government colony market | Fauji Market, Nalini Nagar Market | Low market rows inside a colony of flats, stalls under trees |
| urban village | Talaab Wali Gali, Phoolwalon ki Gali | Old village plots built up 4 floors, lanes of 2 to 3 m |
| ruins park | Kotla, Hauz Khas, the Archaeological Park | Stone ruins in scrub and lawn |
| ridge forest | The Ridge, Sanjay Van | Thorn forest, rock, one road |
| farmhouse belt | MG Road | High walls, bougainvillea, big gates, wedding lawns |
| hotel strip | Mehmaanpur, Udaan City, Sarai Road | Neon budget hotels, or glass five-star blocks |
| glass towers | Cyber City | Towers on podiums, wide service roads, no street life except where people made some |
| riverside | The floodplain, the ghat | Fields, nurseries, dirt tracks, boats |

## Schedule types (day and night for every block)

| Type | Dawn | Day | Evening | Late night |
|---|---|---|---|---|
| Retail market | Shutters down, sweepers, chai | Full crowd | Peak crowd, lights | Shutters down, sleepers, dogs |
| Wholesale | Porters loading | Carts and jams | Thinning | Trucks unloading |
| Food lanes | Quiet | Steady | Busy | The busiest hour |
| Offices | Newspaper vans, hawkers | Full | Rush out, jammed roads | Empty, guards, one chai stall |
| Transit | Arrival rush | Steady | Steady | Night trains, touts, sleepers |
| Lutyens | Walkers, sweepers, peacocks | Convoys, tourists | Family crowds, lit monuments | Police posts, fog in winter |
| Nightlife | Cleaning up | Quiet | Filling | Peak, then drunk fares |
| Residential lanes | Milk, school buses | Coaching crowds, hawkers | Vegetable carts, cricket | Gates shut, one dog |
| Riverside | Fog, boats, birds | Farmers | Smoke, kites | Dark |
| Heritage | Empty, golden light | Tourists, guides | Lit up, hawkers at the gate | Closed, one guard, bats |
| Hospital | Queue forms at four | Crowd at the gates | Visitors, food carts | Families asleep on the pavement |
| Basti | Water queue, cooking fires | Adults at work, children, goats | Everyone home, music | Dark, a few bulbs |
| Forest | Mist, peacocks | Monkeys, heat | Long shadows, jackals | No light at all |
| Highway | Trucks leaving | Fast steady traffic | Jam at the border | Empty: racing hour |
| Hotel strip | Airport cabs | Quiet | Check-ins, neon on | Neon, touts, late fares |

Two extra states sit on the same data: **election night** (Act 5: barricades, flags, crowds, sealed avenues) and **monsoon** (flagged low spots flood). One day of the week matters: the book market and the flea market exist only on Sunday.

## Interiors, in three kinds

- **Open shopfronts.** Delhi shops are one room deep behind a shutter. In walkable market blocks they are real rooms from a kit of 8 to 10 shop types.
- **Hubs.** Always open. Marked "(hub)" in the tables.
- **Metro.** A "Metro gate" is a stair mouth and a ticket barrier used for fast travel. Three stations are fully built: Connaught Place, Kagazi Bazaar and Laxmi Nagar.
- **Mission sets.** Open in their mission. Marked with the mission id.

The full list with counts is in `STAGE3_PLAY.md`.

## Transitions between districts

A district never ends on a line. The building types blend over a belt of 100 to 250 m, and something marks the change. The rule from the zoning task: weights of height, plot size, palette and props shift across the belt.

| From, to | What the player crosses | How it changes |
|---|---|---|
| CP to Station | The Minto Bridge rail underpass, or Chelmsford Road | White colonnades give way to railway quarters and walls, then hotel signs. A climb of 11 m to Paharganj |
| Station to Purani Dilli | Ajmeri Gate and GB Road, or the station flyover | The old wall line. Wide road to bazaar street in one block |
| CP to ITO | Barakhamba Road and Mandi House | Towers, then theatres and trees, then courts and offices. The ground drops 5 m to ITO |
| Purani Dilli to ITO | Delhi Gate | The city gate stands in the road. Old fronts end, press buildings start |
| Purani Dilli to Kashmere Gate | Lothian Road under the rail bridges | Bazaar to colonial church and college fronts, then the bus terminal |
| CP to Raisina and Lutyens | Janpath or KG Marg across Tolstoy Marg | Shops stop. Hedges, gates and tree tunnels start. The owner's note: this one must be smooth, so the belt is 250 m of hotels and institutes |
| ITO to Raisina and Lutyens | Tilak Marg past the Supreme Court | Offices to princely houses round the hexagon |
| ITO to Jamna paar | The Vikas Marg bridge | The biggest change in the map: 600 m of open river, then the viaduct and five-storey lanes |
| Raisina and Lutyens to the Ridge | Sardar Patel Marg at the eleven statues | Bungalow walls to forest in 200 m. Street lights thin out |
| Raisina and Lutyens to South spine | Lodhi Road, or Aurobindo Marg at Safdarjung's Tomb | Gardens and institutes to market bustle at INA, then the hospital crowd |
| South spine to Hauz Khas and Mehrauli | Aurobindo Marg past Green Park | Hospital crowd to shops to the Deer Park wall. Then the IIT wall and Qutub Minar ahead |
| South spine to Airport road | The south arc to Dhaula Kuan | Flats, office towers, the cantonment's green and white walls, then the loops |
| Airport road to Gurugram | NH-48 at the Border Naka | Hotels and the statue, a police post, then glass |
| Hauz Khas and Mehrauli to Gurugram | MG Road at the state border | Farmhouse walls and wedding gates, liquor shops, then malls |
| Kashmere Gate to Jamna paar | The Loha Pul | Rail yard to iron trusses to the east bank bund |

---

## 1. Purani Dilli

Map: `districts/district_01_PD.png`.

The walled city. The densest part of the game and the fixer's home ground. It plays in three layers: the street, the courtyard (katra and haveli), and the roof. Depth, not area.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| PD-01 | Red Fort crossing, Netaji Subhash Marg | Walk, 0.25 | heritage_fort_precinct with an old_city_bazaar front | M01 starts here. The fort wall on one side, a market front on the other, the auto stand, Radio Market, the view down the Chowk, the car park of the M10 fight. | Lahori Gate and the flag above it | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Radio Market phone stalls (shopfronts). Parade Ground car park, two levels below ground. | M01, M09, M10, M57, M67. Chain 2. First sight of the Red Fort. Stamp. | 1 |
| PD-02 | Chandni Chowk, east half | Walk, 0.13 | old_city_bazaar | The walking street at its busiest. Cycle rickshaws, the fountain chowk, cloth and sweets. Roof route passes above. | The fountain chowk and the gold dome of the gurudwara (quiet ground) | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Shopfronts. Roshni Mahal roof studio (M57). Chandni Chowk Metro gate. | M04, M06, M57. Rickshaw and porter fares. Kite fights on the roofs. | 1 |
| PD-03 | Chandni Chowk, west half | Walk, 0.13 | old_city_bazaar | The quieter end. The witness shop, old banks, the Town Hall front. The street ends on the Fatehpuri mosque. | Town Hall and the mosque gate closing the street | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Shopfronts. The witness's shop (M05). | M05, M06, M63 (overhead). Chain 2. | 1 |
| PD-04 | *Meethi Baoli* | Walk, 0.13 | old_city_bazaar, wholesale | Spice wholesale. Sacks, porters, sneezing. Debt runs through the crowd. The roof route starts on the courtyard market roof. | Katra Girdhari: a three-storey courtyard market with the best roof in the old city | Dawn: Porters loading. Day: Carts and jams. Evening: Thinning. Late: Trucks unloading. | Spice godown shopfronts. Katra Girdhari courtyard, stairs and roof. | M63 start. Chain 7 Kabootarbaaz. Activity: collect the debt. Rooftop view stamp. | 2 |
| PD-05 | *Jhalar Bazaar and Kucha Zargaran* | Walk, 0.13 | old_city_lanes | The wedding glitter lane and the silver lane, with the paratha lane (Gali Tawe Wali) between. Shoulder to shoulder on foot. M04 pickup. | Paratha smoke at the lane mouth and the jewellers' scales | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Shopfronts: bridal trim, silver, a paratha shop with seats. | M04, M05. Chain 3 Band master (moved here). Gali cricket. | 1 |
| PD-06 | *Kucha Gulab Rai and Kucha Shayar* | Walk, 0.13 | old_city_lanes with havelis | The fire building and its godown. Danny's first job. Haveli courtyards. The roof route ends on the fire building. | The scorched godown door, and the poet's haveli with its blue arch | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | The old godown and its cellar (M42, M64). The fire building roof (M63). Danny's cellar safe house (hub). | M04, M06, M42, M63, M64. Chains 2 and 4. A 6:10 mark. | 1 |
| PD-07 | *Kagazi Bazaar and Kitab Sadak* | Walk, 0.25 | old_city_bazaar | Brass, paper, wedding cards, schoolbooks. The deepest Metro station. Sethi's party office and the tunnel under the old city. The M01 gali shortcut runs through it. | The crossroads with the Metro stair and the brass pots stacked to the first floor | Dawn: Porters loading. Day: Carts and jams. Evening: Thinning. Late: Trucks unloading. | Kagazi Bazaar Metro, fully built: the deepest station. Party office (M58). Metro works tunnel and the boring machine platform (M58). Guru Mangal Akhada yard. | M01 route, M04, M08, M58. Chain 10 Akhada. | 1 |
| PD-08 | Jama Masjid, steps and gates | Walk, 0.25 | heritage precinct on a hill | The mosque on its hill is quiet ground: no combat, never entered in play. The steps are the old city's meeting place and its best view. | Three domes, two minarets, the long steps | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | None. | M05. First sight. Stamp. Photo spot down to the Red Fort. | 1 |
| PD-09 | *Bazaar Dastarkhwan* | Walk, 0.13 | old_city_lanes, food | Food lanes that peak after midnight. Smoke, queues, night fares. The M05 tail and the M08 hide. | Kebab smoke and a tandoor glowing at the lane mouth | Dawn: Quiet. Day: Steady. Evening: Busy. Late: The busiest hour. | One dhaba with seats (hub). Shopfronts. | M05, M08. Night fares for the driver. Chain 12 (a ghost fare ends here). | 1 |
| PD-10 | *Sitara Bazaar and the Itwar Bazaar ground* | Walk, 0.13 | old_city_bazaar, stalls | Stalls from the mosque's east steps down to the main road. The Sunday flea market on the open ground. The M01 family waits here. | The east steps seen from the road, with the stalls spilling down | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Jama Masjid Metro gate. Stall shopfronts. | M01 pickup, M10 route. Fixer jobs (stolen goods). Sunday-only market. | 1 |
| PD-11 | *Daryaganj: Itwari Kitab Bazaar and Dilruba Talkies* | Walk, 0.13 | commercial_midrise, colonial fronts | Books on the pavement on Sunday. Small presses. A single-screen cinema. Ira Bose works above a press. | Delhi Gate in the road, and the cinema's hand-painted hoarding | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Cinema lobby. Ira Bose's office (M12, M55). Shopfronts. | M12, M14, M55. Missing page 1. Sunday book hunt. | 1 |
| PD-S1 | Red Fort: Lahori Gate, the covered bazaar, the ramparts | Set, 0.13 | heritage_fort_precinct | The finale. A climb and fight up the ramparts at dawn. Seen from outside for the whole game, entered once. | The flag on the rampart | Closed until its mission | Covered bazaar arcade. Rampart stairs and walk. | M65, M66. | 5 |

- **Drive-through.** Netaji Subhash Marg (the Red Fort's road). Asaf Ali Road and JLN Marg along the south wall. SPM Marg along the north. Ansari Road. The gali shortcut through Kagazi Bazaar is kept open for autos on purpose: it is the lesson of M01.
- **Chandni Chowk itself** is a walking street from 9 am to 9 pm, as in real life: cycle rickshaws and feet only. Before 9 am a vehicle may use it. M67 uses that.
- **Backdrop.** The lanes south of Kagazi Bazaar and west of Daryaganj (Sitaram Bazar, Chitli Qabar). Seen from roofs as a sea of water tanks. Closed by lane gates and parked handcarts.
- **Ground.** 208 to 228 m, middle 221 m.
- **Height.** The mosque stands on the top of the hill at 226 m. The Chowk is at 223 m, the Red Fort at 215 m. Roofs at 12 to 18 m carry the M63 route for 700 m. The Red Fort moat is a dry ditch.
- **Underground.** One built Metro station (Kagazi Bazaar, the deepest) and three gates (Chandni Chowk, Lal Qila, Jama Masjid). The Parade Ground car park. The godown cellar. Danny's cellar. The Metro works tunnel of M58.
- **Water.** Open drains run down the middle of the smaller lanes. In the monsoon state the low end of Kagazi Bazaar is ankle deep.

## 2. Station

Map: `districts/district_02_ST.png`.

Where the city arrives. The rail yards cut this district in two: Paharganj on the west, the Ajmeri Gate side on the east, joined only by the station flyover and the concourse foot bridge.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| ST-01 | Ajmeri Gate forecourt | Walk, 0.25 | transit forecourt | M01 ends here. Porters in red, a hundred taxis, nobody in a line. The three first meet here in M07. | The station clock, and Ajmeri Gate standing in the road | Dawn: Arrival rush. Day: Steady. Evening: Steady. Late: Night trains, touts, sleepers. | Station concourse (hub). The long foot bridge over every platform, with stairs down to platforms 1 and 16, where trains stop. New Delhi Metro gate. A chai stall with seats. | M01, M07, M08, M51. Station fares. Chain 13. | 1 |
| ST-02 | GB Road | Walk, 0.19 | old_city_bazaar | Hardware and pump shops below, the story above. Respect rule: people shown with dignity, no activity here on purpose. | A long row of barred balconies over pipe and motor shops | Dawn: Porters loading. Day: Carts and jams. Evening: Thinning. Late: Trucks unloading. | The stairs and two floors of one house (M15). The money men's office (M16). Hardware shopfronts. | M15, M16, M17. Chain 11. Cop rescue calls only. | 2 |
| ST-03 | *Musafir Bazaar* | Walk, 0.19 | old_city_bazaar, backpacker street | Backpackers, touts, neon, money changers. Danny's working street. | The neon tangle and the bazaar's gate arch | Dawn: Cleaning up. Day: Quiet. Evening: Filling. Late: Peak, then drunk fares. | Shopfronts. One rooftop cafe (roof access). One hotel lobby. | M41, M50, M51. Fixer jobs: hotel contacts. | 1 |
| ST-04 | *Sarai Road hotels* | Walk, 0.13 | hotel_strip, budget | Cheap hotels stacked five high, travel agents, bus touts. Jaggi's room. Street fight rounds in the yard behind. | Hotel signs stacked up both sides of the road | Dawn: Airport cabs. Day: Quiet. Evening: Check-ins, neon on. Late: Neon, touts, late fares. | Jaggi's room (M41, M51). One hotel stair and roof. The fight yard. | M41, M51. Activity: street fight rounds. | 2 |
| ST-05 | *Gali Imli Wali* | Walk, 0.13 | old_city_lanes | Back lanes that join the bazaar, the hotels and the station. Danny lives here. Scooter shortcuts. | The tamarind tree at the lane bend | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | Danny's room (hub). | Fixer hub. M51 chase lanes. | 1 |
| ST-06 | *Patri Wali Basti* | Walk, 0.06 | basti | A rail-side basti. Porters and ragpickers live here. Honest poverty from Act 1, built with the same craft as CP. | The hand pump, and the wall along the tracks painted by the children | Dawn: Water queue, cooking fires. Day: Adults at work, children, goats. Evening: Everyone home, music. Late: Dark, a few bulbs. | None: open doors and one courtyard. | Chain 13 (a waiting family lives here). Fares. Cop calls. | 1 |

- **Drive-through.** Chelmsford Road and Qutab Road beside the tracks. DBG Road. Panchkuian Road. The station flyover (873 m, 9.5 m over the tracks).
- **Backdrop.** The rail yards, Nabi Karim, the railway colonies. Seen from the flyover.
- **Ground.** 215 to 228 m, middle 222 m.
- **Rail.** New Delhi station is entered from both forecourts. The long foot bridge crosses every platform, with stairs down to platforms 1 and 16, where trains stop. The 6:10 of M01 leaves from here.
- **Height.** Paharganj is on a hill at 226 m, 10 m above the forecourt. The flyover is the high point. The concourse foot bridge runs 1.8 km over the platforms, 11 m up: a route on foot from one side to the other.
- **Underground.** New Delhi Metro and the Airport Express hall.
- **Respect.** GB Road follows the signed treatment. Patri Wali Basti is built with the same care as CP.

## 3. Connaught Place

Map: `districts/district_03_CP.png`.

The planned white city, the driver's stand and the best race track in the game. Two rings and eight radials.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| CP-01 | Inner Circle and Central Park | Walk, 0.25 | colonial_cbd | The hub of the game. White colonnades, the park, the flag, the Metro below. Laps of the circle. | The big flag in Central Park | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Colonnade shopfronts. Connaught Place Metro, fully built: two levels under the park. One bar (hub). Roof terrace route on two blocks. | M02, M55, M62. Chain 1 Akhbaar Chacha. CP laps. Stamp. | 1 |
| CP-02 | Outer Circle west: the cinema corner | Walk, 0.13 | colonial_cbd | A cinema front, bangle sellers in the lane by the temple (quiet ground), foot subways under the road. | The marquee of Rajmahal Cinema | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Cinema lobby front. Two foot subways. | M02 route, M55. Fares. | 1 |
| CP-03 | Outer Circle east: the Barakhamba mouth and Shanti Market | Walk, 0.13 | colonial_cbd meeting office towers | Where the white circle meets the towers. The broadcast roof of M62. | The round tower on the Barakhamba corner | Dawn: Newspaper vans, hawkers. Day: Full. Evening: Rush out, jammed roads. Late: Empty, guards, one chai stall. | Tower stair and roof (M62). Shopfronts. | M02, M62. Fares. | 1 |
| CP-04 | *Patal Bazaar and the Janpath mouth* | Walk, 0.13 | underground market under a park | An underground market: phones, electronics, bargains. The phone unlock of M12. An underground car park for chases and hiding. | The sunken dome and the stair mouths in the lawn | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Patal Bazaar, two rings of stalls (hub). Underground car park, two levels. | M12, M55. Fixer jobs: phones and parts. | 1 |
| CP-05 | *Pahadi Market, Janpath* | Walk, 0.13 | commercial_midrise | A stall market on the pavement and Rafiq's auto stand: the driver's home stand. | The stand's neem tree and its tea stall | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | A chai stall with seats (hub). Stall shopfronts. | M02, M08, M25. Chain 1. Stand fares and rival autos. Free drive start. | 1 |
| CP-06 | Jantar Mantar and the protest road | Walk, 0.13 | institutional_offices | The observatory, the protest site, police headquarters on Jai Singh Road. | The red instruments and the banners tied to the railings | Dawn: Newspaper vans, hawkers. Day: Full. Evening: Rush out, jammed roads. Late: Empty, guards, one chai stall. | Police HQ lobby, evidence room, records basement (M33, M54). | M33, M54, M56. Chain 11 ends here. Protest and pickpocket calls. | 1 |
| CP-07 | Agrasen ki Baoli and the Hailey lanes | Walk, 0.06 | stepwell between towers | A dark place. 108 steps going down between office towers. The hide-out of M02. | The steps going down into the dark | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | The stepwell itself, 15 m deep. | M02. Chain 4. A 6:10 mark. Night visit. | 1 |

- **Drive-through.** The Outer Circle and all eight radials. Barakhamba Road with its towers. KG Marg. Tolstoy Marg. Sansad Marg, which points at Parliament.
- **Backdrop.** The blocks between the radials behind the Outer Circle: offices, hotels, the school on Barakhamba Road, the cathedral and round post office to the west. Recognisable fronts on the main roads, shells behind.
- **Ground.** 214 to 218 m, middle 216 m.
- **Height.** A flat bowl at 215 m. The Ranjit Singh flyover (+8.9 m) lifts Barakhamba Road traffic over the rail line toward the old city. CP's own roofs are a continuous terrace at 12 m.
- **Underground.** The Metro hall under the park, two levels. Patal Bazaar and its car park. Eight foot subways under the Outer Circle. Agrasen ki Baoli, 15 m down.
- **Water.** The Minto Bridge underpass on the north edge is the most famous flood in Delhi.

## 4. ITO and the riverfront

Map: `districts/district_04_IT.png`.

The cop's district. Offices, courts, the press, and the hardest road junction in the map.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| IT-01 | ITO crossing | Walk, 0.25 | institutional_offices | The cop's home. The crossing, the skywalk, the courts crowd. Bittu's morning stand is at the Metro gate. | The skywalk and Vikas Minar behind it | Dawn: Newspaper vans, hawkers. Day: Full. Evening: Rush out, jammed roads. Late: Empty, guards, one chai stall. | Thana Indraprastha: desk, lock-up, yard (hub). ITO Metro gate. | M03, M09, M25, M53. Crash and barricade calls. Flyover sprint. | 1 |
| IT-02 | Press row, Bahadur Shah Zafar Marg | Walk, 0.19 | institutional_offices | Newspaper buildings in a row, the NewsTez studio, the chai stall of M09, and Khooni Darwaza standing in the middle of the road. | Khooni Darwaza: a dark gate in the median | Dawn: Newspaper vans, hawkers. Day: Full. Evening: Rush out, jammed roads. Late: Empty, guards, one chai stall. | NewsTez studio and edit room (M29). The newspaper lot. | M09, M29. Chain 1. Missing page hunt. | 1 |
| IT-03 | Feroz Shah Kotla ruins | Walk, 0.13 | ruins park | A dark place. People leave letters for djinns here on Thursdays. The foot chase of M03 ends in these ruins. | The old stone pillar on top of the stepped ruin | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | Ruin cells, open. | M03. Chain 12. Fixer night meets. A letter collectible. | 1 |
| IT-04 | Purana Qila lake and the zoo gate | Walk, 0.13 | heritage with a lake | Family fares. The fort gate over the lake, lit at night. The zoo's service gate on Mathura Road. | The fort gate above the water | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | None. | Chain 15 Chidiyaghar. M46 nearby. Stamp. | 2 |
| IT-05 | Raj Ghat | Walk, 0.06 | memorial lawns | A memorial: quiet ground, no combat. The barricades of M53 stand outside on the Ring Road. | The black platform and its flame | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | None. | M53 start (outside). Stamp. | 2 |
| IT-S1 | The High Court on Sher Shah Road | Set, 0.06 | institutional_offices | Danny forges the stay order here in M46. | The court dome | Closed until its mission | Court corridor and registry room. | M46. | 4 |

- **Drive-through.** The Ring Road. BSZ Marg. Tilak Marg. Mathura Road. Bhairon Marg. The ITO flyover and the IP flyover. The Pragati Maidan tunnel. Vikas Marg to the bridge.
- **Backdrop.** The exhibition grounds, the Supreme Court, the stadium, the power station, Babu Colony (government quarters, home of Meera's mother).
- **Ground.** 206 to 217 m, middle 210 m.
- **Height.** The lowest ground in the centre: 210 m at the crossing. Decks at +7.5 m, the tunnel at -7.8 m. Three levels of road within 600 m.
- **Underground.** The tunnel (1.3 km) and its five underpasses. ITO Metro. The Tilak Bridge rail underpass.
- **Water.** The ITO nallah. The Purana Qila lake. The river bank at Raj Ghat. ITO floods knee deep in the monsoon state and the tunnel closes.

## 5. Raisina and Lutyens

Map: `districts/district_05_RL.png`.

Power, in trees. Mostly walls and hedges, which is true to life and cheap to build. The avenues are the fastest city roads in the game.

**Since P2-215 (2026-11-16).** Lok Kalyan Marg ends at the crash gates of the guard force, as the real road does. Kemal Ataturk Marg no longer stops as a stub at Safdarjung Road: it runs on along the north wall of the Race Course to Shanti Path. Road sheet: `districts/roads_RL.png`. Ground: `roads/ground.json`.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| RL-01 | India Gate and the hexagon | Walk, 0.50 | ceremonial_avenue ringed by princely_houses | A first hero. Lawns, the canopy, the pond, ice cream carts. The evening fare hub. The War Memorial is quiet ground. | India Gate | Dawn: Walkers, sweepers, peacocks. Day: Convoys, tourists. Evening: Family crowds, lit monuments. Late: Police posts, fog in winter. | None. | M60 end, M61 end. First sight. Hexagon night laps. Stamp. | 1 |
| RL-02 | Vijay Chowk and the Raisina slope | Walk, 0.13 | lutyens_government | The climb between the two great blocks to the dome. M61 starts here. | The dome, framed by the two blocks | Dawn: Walkers, sweepers, peacocks. Day: Convoys, tourists. Evening: Family crowds, lit monuments. Late: Police posts, fog in winter. | None. | M61. Stamp. VIP route duty. | 2 |
| RL-03 | *Nawab Market* | Walk, 0.13 | low market court in Lutyens | Rich clients, cafes, bookshops, a jammed car park. | The middle lane of the U-shaped market | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | One cafe with seats (hub). Shopfronts. | M26 (opening scene). Fixer jobs: rich clients. Cafe fares. | 2 |
| RL-04 | Lodhi Garden corner | Walk, 0.13 | ridge_and_parks with tombs | Tombs in a garden. Morning walkers. | The big dome among the trees | Dawn: Walkers, sweepers, peacocks. Day: Convoys, tourists. Evening: Family crowds, lit monuments. Late: Police posts, fog in winter. | None. | Stamp. Atmosphere. A 6:10 mark. | 3 |
| RL-S1 | *Rajdhani Gymkhana* | Set, 0.06 | low_density_compounds, club | The club. The lounge of M19 and the gala of M22 share one building. | The white portico | Closed until its mission | Lounge, ballroom, lawn. | M19, M22, M35 start. | 2 |
| RL-S2 | *Rajdhani Golf Club* | Set, 0.13 | open_land, golf course | The night walk of M59 on the course, old tombs between the fairways. | A tomb on the seventh fairway | Closed until its mission | Club veranda. The course. | M59. | 5 |
| RL-S3 | *The bungalow on Amaltas Lane* | Set, 0.06 | lutyens_bungalow | Amma and Sonu are held here in M60. | A white bungalow behind a hedge and a guard hut | Closed until its mission | Bungalow: veranda, three rooms, staff quarters. | M60. | 5 |
| RL-H1 | Kartavya Path lawns | Strip, 0.63 | ceremonial_avenue | The long axis. Lawns, canals, trees in rows. Walkable, simple, never crowded with props. The chase of M61 runs down it. | The dome behind you, the Gate ahead | Dawn: Walkers, sweepers, peacocks. Day: Convoys, tourists. Evening: Family crowds, lit monuments. Late: Police posts, fog in winter. | Two foot underpasses. | M61. Evening walkers. Boat hire on the canal. | 1 |

- **Drive-through.** Akbar Road, Janpath, Shahjahan Road, Prithviraj Road, Safdarjung Road, Teen Murti Marg, South Avenue, Lodhi Road, Zakir Hussain Marg. Roundabouts every 400 to 600 m.
- **Backdrop.** Everything behind a wall: bungalows, the President's Estate, Parliament, the golf course, the racecourse. Seen as hedges, gates, guard huts, tree tops and domes.
- **Zoning.** Near India Gate only princely houses, government blocks and bungalows. No shops and no houses inside the hexagon lawns (the owner's note of 15 Nov, as a rule).
- **Ground.** 211 to 226 m, middle 215 m.
- **Height.** Flat at 212 to 214 m, then a climb of 9 m to the dome (Vijay Chowk 214 m, Raisina Hill 223 m). Two foot underpasses at the hexagon.
- **Water.** The two long canals. The India Gate pond.

## 6. Kashmere Gate

Map: `districts/district_06_KG.png`.

The north door of the city. Small on purpose.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| KG-01 | ISBT | Walk, 0.13 | transit, bus terminal | Buses in from every hill town. The bus bays of M17 and the midnight meeting of M18. | The long roof of the bus bays under the flyover | Dawn: Arrival rush. Day: Steady. Evening: Steady. Late: Night trains, touts, sleepers. | Terminal hall (hub). Bus bays. | M17, M18. Arrivals fare rush. Smuggling-by-bus jobs. | 2 |
| KG-02 | Kashmere Gate and Purza Bazaar | Walk, 0.13 | old gate, parts market | The old city gate with cannon scars. A motor parts market. The biggest Metro interchange. | The double-arched gate | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Kashmere Gate Metro gate. Parts shopfronts. | Fixer parts jobs. Stamp. | 2 |
| KG-03 | *Kashti Ghat* | Walk, 0.13 | riverside | Boats, winter gulls, dawn fog. The river as a place. The cremation ghat beside it is quiet ground. | A row of painted boats | Dawn: Fog, boats, birds. Day: Farmers. Evening: Smoke, kites. Late: Dark. | A boatman's shed. | M18 escape, M52 landing. Chains 2 and 12. Boat ride at dawn. | 2 |
| KG-04 | Old Delhi station | Walk, 0.06 | transit, old terminus | The old red station north of the Chowk. Trains pull in and out at its platforms all day. | The red towers of the station front | Dawn: Arrival rush. Day: Steady. Evening: Steady. Late: Night trains, touts, sleepers. | Booking hall. Platform 1 and the foot bridge to platforms 2 and 3. | Arrival fares to the old city. Chain 13. Stamp. | 2 |
| KG-S1 | *Purana Yard* | Set, 0.13 | rail_land | The old rail yard below the bridge approach. The fight of M49 across the wagons. | The water tower and the signal gantry | Closed until its mission | Wagons to climb. A signal cabin. | M49. Start of the train race. | 4 |

- **Drive-through.** The Ring Road and the ISBT flyover. Lothian Road. SPM Marg. The Loha Pul approach.
- **Backdrop.** Civil Lines to the north, the college and church compound, the Old Delhi station building (seen from its forecourt road).
- **Ground.** 203 to 223 m, middle 214 m.
- **Rail.** Old Delhi station (KG-04) is entered: forecourt, booking hall, platform 1 and the foot bridge. The Loha Pul line leaves east from here with trains above the road deck. The Yard Phatak guards the yard lane.
- **Height.** The ISBT flyover at +7.2 m. Two rail bridges over Lothian Road. The yard sits at 213 m, 5 m below the station.
- **Water.** Kashti Ghat. The cremation ghat is quiet ground: no combat, no missions inside.

## 7. Jamna paar

Map: `districts/district_07_JP.png`.

Across the river. Bittu's home, and the class line the story is about. Kept small: 0.9 km2 walkable.

**Since P2-215 (2026-11-16).** The river land is open ground on both banks: walk it, ride it, drive it off-road. The old bund track runs from the last lane of Laxmi Nagar south to the temple wall. The Ghazipur landfill is a real place: a garbage hill with a haul road from the weighbridge gate on Mother Dairy Road to its top. Akshardham stands behind its own wall at the end of its access road. Road sheet: `districts/roads_JP.png`. Close sheet: `roads/reach_east.png`.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| JP-01 | Laxmi Nagar market on Vikas Marg | Walk, 0.19 | mixed_midrise under a Metro viaduct | The market under the Blue Line. Coaching hoardings five high. Bhola's men wait at the pillar. | Metro pillar 54 with its wall of posters | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | Laxmi Nagar Metro, fully built: an elevated platform over the market. Shopfronts. | M11, M39, M47. Home stand fares. Metro race. | 2 |
| JP-02 | *Kiran Mohalla* | Walk, 0.25 | mixed_midrise lanes | Bittu's lanes. Five-storey houses one lane apart, wires, water tanks, cricket. | The water tank tower at the lane mouth | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | Bittu's home (hub). | M11, M28, M34. Chain 2 ends here. Gali cricket. | 2 |
| JP-03 | *Topper Gali* | Walk, 0.06 | mixed_midrise, coaching street | Coaching centres stacked on photocopy shops and hostels. | The wall of toppers' photographs | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | One classroom. | Chain 8 Neetu's exam. Coaching crowd fares. | 2 |
| JP-04 | *Gali Kabadi Wali* | Walk, 0.13 | mixed_midrise back lanes | Scrap dealers and back lanes. The den of M40, shown honestly. | The scrap yard's hill of bicycles | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | The den: stairs, three floors, roof (M40). | M40. Fixer East Delhi deals. | 4 |
| JP-05 | *Bela basti* | Walk, 0.25 | basti on the floodplain | A basti among vegetable fields, marked for demolition. It has a before and an after state. | The big peepal and the hand pump | Dawn: Water queue, cooking fires. Day: Adults at work, children, goats. Evening: Everyone home, music. Late: Dark, a few bulbs. | Rafiq's cousin's hut (hub in Act 4). | M34, M39, M46, M47, M52. Chain 9. Kites. | 3 |
| JP-H1 | Loha Pul | Strip, 0.25 | iron bridge, two decks | Trains above, a narrow road below. Race the train. The quiet scene of M50. | The iron trusses | Dawn: Fog, boats, birds. Day: Farmers. Evening: Smoke, kites. Late: Dark. | None. | M50, M52. Train race. | 4 |
| JP-H2 | *Khadar tracks* | Strip, 0.19 | riverside farms | Dirt tracks on the river bed between fields. The survey jeep chase of M39. | A tube-well hut | Dawn: Fog, boats, birds. Day: Farmers. Evening: Smoke, kites. Late: Dark. | None. | M39. Floodplain fares. | 4 |

- **Drive-through.** Vikas Marg under the Blue Line. Pushta Road on the bund, north to the Loha Pul and south to the Nizamuddin bridge.
- **Backdrop.** East Delhi's roofs to the horizon, the landfill hill and Akshardham on the skyline. Shakarpur behind the den. The floodplain farms.
- **Ground.** 202 to 213 m, middle 206 m. Laxmi Nagar is at 210 m, behind the east bund.
- **Height.** The floodplain is at about 208 m. The Blue Line is 9 m up. The bridge deck is 7 m over the water.
- **Water.** This district is the river. The basti floods first. The Khadar tracks go under. The Loha Pul closes at the danger mark.
- **Moved.** Laxmi Nagar is 1 km closer to the bridge than in real life. The floodplain east of the channel at Vikas Marg is narrowed. The Metro depot there is not built.

## 8. South spine

Map: `districts/district_08_SS.png`.

A band of fast road with five stops on it: Nizamuddin, the mural street, INA, AIIMS and the Sarojini block.

**Since P2-215 (2026-11-16).** The Moti Bagh flyover has its cross road: Shanti Path arrives from the embassies, Rao Tula Ram Marg leaves for Munirka between the walls of RK Puram and Vasant Vihar. Road sheet: `districts/roads_SS.png`. Close sheets: `roads/reach_south.png`, `roads/reach_southwest_lutyens.png`.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| SS-01 | AIIMS gates and the Seva hospital | Walk, 0.25 | hospital campus fronts | The hospital pavement: queues from four in the morning, families who wait for days. The invented Sethi Seva hospital stands beside it. | Gate 1, and the pavement of waiting families | Dawn: Queue forms at four. Day: Crowd at the gates. Evening: Visitors, food carts. Late: Families asleep on the pavement. | Seva hospital: lobby, ward, billing office (M20, M43, M48). Night shelter. Foot subway. | M20, M26, M43, M48. Chain 13 Bahar wale. Ambulance run. | 2 |
| SS-02 | *Fauji Market and Rajdhani Haat* | Walk, 0.13 | covered market and craft bazaar | A covered food market and a craft bazaar across the road from each other. | The haat's thatched gate | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Covered market lanes. Food court seats (hub). Fauji Market Metro gate. | M48 getaway. Two stamps. | 2 |
| SS-03 | *Nalini Nagar Market* | Walk, 0.13 | street market in a government colony | The big street market on the Ring Road arc. Clothes hung from trees, haggling, college crowds. | The banyan in the middle with clothes hanging from it | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Stall shopfronts. | Activity: haggling. Fixer debt job. Fares. | 2 |
| SS-04 | *Gali Qawwal, Nizamuddin* | Walk, 0.13 | old_city_lanes | The lane to the shrine: rose petals, attar, kebabs. Qawwali on Thursday nights is atmosphere only. The shrine is quiet ground. | The rose petal sellers | Dawn: Quiet. Day: Steady. Evening: Busy. Late: The busiest hour. | Shopfronts. | Qawwali nights. Stamp. Train arrival fares. | 3 |
| SS-05 | Humayun's Tomb forecourt | Walk, 0.13 | heritage garden | A hero for later. The garden and the gate. | The white dome on red stone | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | None. | First sight. Stamp. | 3 |
| SS-06 | Nizamuddin station | Walk, 0.13 | transit | The southern station. The foot chase of M30 over parked trains. | The footbridge over six platforms | Dawn: Arrival rush. Day: Steady. Evening: Steady. Late: Night trains, touts, sleepers. | Concourse. CCTV room (M30). Platforms and parked trains. A small bus stand on the Ring Road side. | M29 end, M30. Arrival fares. | 3 |
| SS-07 | *Rangrez Gali* | Walk, 0.06 | government flats with murals | One street of three-storey murals on plain flats. Bittu loses Rawat's men here in M43. | A mural of a woman three storeys tall | Dawn: Milk, school buses. Day: Coaching crowds, hawkers. Evening: Vegetable carts, cricket. Late: Gates shut, one dog. | None. | M43 end. Photo spot. | 4 |

- **Drive-through.** The Barapullah. Aurobindo Marg. The south arc. Lodhi Road. Mathura Road.
- **Backdrop.** Lodhi Colony, Kidwai Nagar, the stadium, Safdarjung Hospital's back blocks, the government flats along the arc. One beat each from the road.
- **Ground.** 208 to 235 m, middle 215 m.
- **Rail.** The ring railway runs the length of this district beside the nallah. Chhota Phatak is its level crossing by Rangrez Gali. Nizamuddin station is entered.
- **Height.** The Barapullah at +8 to 12 m. The AIIMS flyover and loops at +7 m. The Moti Bagh flyover.
- **Underground.** Three Metro gates. The AIIMS foot subway (M48).
- **Water.** The Barapullah and Kushak nallahs. The Nizamuddin baoli.
- **Respect.** The pavement outside AIIMS shows families who wait for days. They have names, humour and plans (chain 13).

## 9. Hauz Khas and Mehrauli

Map: `districts/district_09_HM.png`.

Ruins, water, forest and nightlife. Two real places 4 km apart, 1.3 km apart in the game, and one district.

**Since P2-215 (2026-11-16).** The Outer Ring Road leaves Aurobindo Marg at the IIT crossing and runs west past the Rose Garden and the institute wall to Munirka, where Nelson Mandela Marg takes over through the ridge to NH-48. North of Sanjay Van the Southern Ridge is open forest: the ridge track crosses it, and the rocks track runs down to the pond where the Sanjay Van track ended, so the two forests are one. The Vasant Kunj malls are a place on Nelson Mandela Marg. The Deer Park and the Rose Garden are open on foot. Road sheet: `districts/roads_HM.png`. Close sheet: `roads/reach_south.png`.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| HM-01 | *Talaab Wali Gali* | Walk, 0.13 | urban village, nightlife | Bars and boutiques stacked four floors high in a village lane. | Fairy lights over a lane two metres wide | Dawn: Cleaning up. Day: Quiet. Evening: Filling. Late: Peak, then drunk fares. | One bar with a terrace (hub). Two stairwells. | M26 end. Chain 5 Reel Pinky. Night fares with twists. | 3 |
| HM-02 | Hauz Khas tank and madrasa ruins | Walk, 0.19 | ruins over water | Ruined terraces above a dark lake. The meeting of M26. | The tomb dome above the water | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | Ruin halls, open. | M26. Stamp. Night visit. | 3 |
| HM-03 | Qutub complex | Walk, 0.25 | heritage | A hero for later. The tower, the iron pillar, broken arches. | Qutub Minar | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | None. | First sight. Stamp. Tourist fares. | 3 |
| HM-04 | *Phoolwalon ki Gali* | Walk, 0.13 | urban village bazaar | Mehrauli's bazaar street: flower sellers, a bus stand, an octagonal tomb on a mound. Professor Bakshi lives here. | The tomb on the mound at the street's end | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Bakshi's map room. | M33 (refuse path). Chain 4 The cartographer. | 3 |
| HM-05 | Archaeological Park: the stepwell and the twin tomb | Walk, 0.13 | ruins park | A dark place. A stepwell and tombs in scrub forest. The ruins run on foot. | The stepwell's arcades going down | Dawn: Empty, golden light. Day: Tourists, guides. Evening: Lit up, hawkers at the gate. Late: Closed, one guard, bats. | The stepwell, open. | Activity: ruins run. Night patrol. Collectible. | 3 |
| HM-06 | Sanjay Van edge and the Lal Kot walls | Walk, 0.13 | ridge forest with old walls | Forest, a thousand-year-old wall, no lights. Danny's escape in M27 and Meera's in M33. | The broken wall on the ridge line | Dawn: Mist, peacocks. Day: Monkeys, heat. Evening: Long shadows, jackals call. Late: No light at all. | None. | M27, M33. Chain 14 Raat ka chowkidar. Ghost story at night. | 3 |
| HM-07 | *Shehnai Farms* | Walk, 0.06 | farmhouse belt, wedding venue | A wedding venue on MG Road. The baraat chase. | A lit gate with a horse and a brass band | Dawn: Cleaning up. Day: Quiet. Evening: Filling. Late: Peak, then drunk fares. | The lawn and the stage. | Baraat chase. Chain 3 last ride. M32 passes. | 3 |
| HM-S1 | *Khanna's farmhouse, Amrai Lane* | Set, 0.06 | farmhouse belt | Dogs, guards, a pool party. The fire file is in the study. | A high wall with bougainvillea and two cameras | Closed until its mission | House: hall, study, pool lawn, kennels. | M27. | 3 |

- **Drive-through.** Aurobindo Marg. The Hauz Khas road along the Deer Park wall. MG Road with the Metro viaduct. The farmhouse lane.
- **Backdrop.** Green Park, the IIT wall, Mehrauli village beyond its bazaar street, the farmhouses behind their walls, the forest interior.
- **Ground.** 222 to 272 m, middle 248 m.
- **Height.** The highest ground in the game: the Lal Kot ridge at 251 m and the rise along MG Road at 271 m. Qutub stands at 243 m. Hauz Khas terraces stand 10 m over the lake.
- **Water.** The Hauz Khas tank. Hauz-i-Shamsi. Rajon ki Baoli.

## 10. Airport road

Map: `districts/district_10_AR.png`.

The way out of the city. One interchange, one expressway, two hotel strips and a terminal.

**Since P2-215 (2026-11-16).** The junction under the Mehmaanpur flyover has an east arm: Nelson Mandela Marg, from Munirka and the Outer Ring Road. Rangpuri hill east of NH-48 is open scrub, with the pylon track south through the forest to MG Road. The strip between the expressway and the airport wall is the approach lights field behind its fence. Road sheet: `districts/roads_AR.png`.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| AR-01 | Terminal 3 forecourt | Walk, 0.13 | airport terminal front | Departures ramp above, arrivals rank below. Long well-paid fares. | The control tower and the big hands on the wall | Dawn: Arrival rush. Day: Steady. Evening: Steady. Late: Night trains, touts, sleepers. | Departures hall front (hub). Terminal 3 Metro gate. | M35, M38. Airport fare rush. Stamp. | 3 |
| AR-02 | *Udaan City hotel block* | Walk, 0.06 | hotel towers | Glass hotels on the airport road. The trap of M36. | A hotel porch with a fountain | Dawn: Airport cabs. Day: Quiet. Evening: Check-ins, neon on. Late: Neon, touts, late fares. | Lobby, one room, service stairs (M36). | M36. Fixer smuggling jobs. | 3 |
| AR-03 | *Mehmaanpur* | Walk, 0.13 | hotel_strip, budget neon | A strip of neon budget hotels and travel agents under the flyover. A dhaba where delivery riders eat. | The wall of neon hotel names | Dawn: Airport cabs. Day: Quiet. Evening: Check-ins, neon on. Late: Neon, touts, late fares. | The dhaba (hub). | M21 start. Fixer place. Chain 6. | 2 |
| AR-S1 | The apron and the perimeter road | Set, 0.38 | airport airside | The runway chase of M38. Flat, fenced, lit. | A parked wide-body under floodlights | Closed until its mission | Aircraft stairs. A baggage tug. | M38. | 3 |
| AR-H1 | Dhaula Kuan cloverleaf | Strip, 0.25 | interchange | Loops over loops with the Metro on top. The barricade of M37. | The Metro viaduct crossing the loops | Dawn: Trucks leaving. Day: Steady fast traffic. Evening: Jam at the border. Late: Empty: racing hour. | None. | M20, M35, M37. Cloverleaf time trial. | 2 |

- **Drive-through.** NH-48. The airport road. The Dhaula Kuan loops.
- **Backdrop.** The cantonment behind its wall, the runway and hangars behind the fence, cargo sheds.
- **Ground.** 219 to 254 m, middle 229 m. NH-48 climbs onto rock at Mehmaanpur and the airport lies on the plain below it.
- **Height.** Dhaula Kuan on three levels. The Mehmaanpur flyover. The T3 departures ramp at +9 m with arrivals below.
- **Underground.** The Airport Express from the hotels to T3.
- **Name.** The airport's real name carries a politician's name, so in the game it is "Dilli International, Terminal 3".

## 11. Gurugram

Map: `districts/district_11_GG.png`.

Glass, new money and the heist.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| GG-01 | *Cyber Adda* | Walk, 0.13 | glass towers, food court | A court of bars and restaurants between towers. Late corporate fares. | The open-air stage in the court | Dawn: Cleaning up. Day: Quiet. Evening: Filling. Late: Peak, then drunk fares. | One bar (hub). Food court. | M13. Chain 6. Late night fares. | 2 |
| GG-02 | Cyber City towers and Tower 9 | Walk, 0.25 | glass towers | The heist. A rooftop bar, parking ramps, a basement the delivery riders know. | Tower 9: the one with the blue crown | Dawn: Newspaper vans, hawkers. Day: Full. Evening: Rush out, jammed roads. Late: Empty, guards, one chai stall. | Rooftop bar and parking ramps (M13). Tower 9 basement, tanker bay, counting room, control room, vault (M21, M24). Cyber City Rapid Metro gate. | M12, M13, M21, M24. | 2 |
| GG-03 | *Jhatpat Gali* | Walk, 0.06 | service lane behind towers | Where the delivery riders wait: dark kitchens, a tea stall, phone chargers on a pole. | Fifty parked delivery bikes | Dawn: Quiet. Day: Steady. Evening: Busy. Late: The busiest hour. | A tea stall with seats. | Chain 6 Jhatpat riders. Delivery jobs. | 2 |
| GG-04 | *Mall Mile* | Walk, 0.13 | malls on a main road | Mall fronts in a row with the Metro overhead. | The Metro station bridging the road | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | One mall atrium, ground floor. | Fares. Fixer jobs. Rapid Metro race. | 2 |
| GG-H1 | *Sector 99A* | Strip, 0.25 | unfinished sectors | Half-built towers, dirt roads, tanker yards. The tanker chase of M23. | A tower crane lit at night | Dawn: Trucks leaving. Day: Steady fast traffic. Evening: Jam at the border. Late: Empty: racing hour. | The tanker yard. | M23. Night auto race. | 2 |
| GG-H2 | *Border Naka* | Strip, 0.06 | state border post | A police post, a toll gantry, liquor shops. A ready barricade. | The toll gantry | Dawn: Trucks leaving. Day: Steady fast traffic. Evening: Jam at the border. Late: Empty: racing hour. | None. | M20 end, M12 courier chase. | 2 |

- **Drive-through.** NH-48 through the block. MG Road. The Cyber City ring road under the Rapid Metro loop.
- **Backdrop.** More towers south and west, drawn as skyline. The golf course greens.
- **Ground.** 236 to 269 m, middle 242 m.
- **Height.** Towers of 20 to 30 floors with one rooftop bar. Three underpasses in a row at -6 m. The Rapid Metro at +10 m.
- **Water.** The underpasses flood: the Gurugram jam, as a monsoon event.

## 12. The Ridge

Map: `districts/district_12_RG.png`.

The dark edge of the city: real forest on a rock ridge, between the white city and the cantonment. Two roads cross it. Sardar Patel Marg is the fast one. The Upper Ridge Road is the one this district is about.

**Since P2-215 (2026-11-16).** The forest is open ground from the road to the boundary wall at the edge: on foot, by two-wheeler and off-road. It was walkable for 50 m from the road.

| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |
|---|---|---|---|---|---|---|---|---|---|
| RG-01 | Malcha Mahal | Walk, 0.06 | ridge forest with a ruined lodge | The haunted place. A ruined hunting lodge in the forest, reached by one lane. | The steps where the woman sits | Dawn: Mist, peacocks. Day: Monkeys, heat. Evening: Long shadows, jackals call. Late: No light at all. | The lodge's halls, open ruin. | M31, M44. Chain 12 The ghost fares. Fog nights. | 3 |
| RG-03 | *Purani Rangshala* | Walk, 0.06 | ridge forest with a ruined open-air theatre | A dark place. A huge open-air theatre left to the forest: stone tiers, a stage, trees growing through the seats. The ghost fares start here. | The stone tiers in the trees | Dawn: Mist, peacocks. Day: Monkeys, heat. Evening: Long shadows, jackals call. Late: No light at all. | The stage and its back rooms, open ruin. | M44 start. Chain 12 The ghost fares. Fixer night meets. A 6:10 mark. | 4 |
| RG-04 | Bhuli Bhatiyari ka Mahal | Walk, 0.06 | ridge forest with a ruined lodge | A small ruined hunting lodge in the trees by the statue, with a ghost story of its own. The north gate of the forest road. | The arched gate and its board: no entry after sunset | Dawn: Mist, peacocks. Day: Monkeys, heat. Evening: Long shadows, jackals call. Late: No light at all. | The lodge court, open ruin. | Chain 4 (a pin). Night visit. Collectible. | 3 |
| RG-H1 | Upper Ridge Road: the crest lookout | Strip, 0.06 | ridge forest road | The top of the forest road. A lay-by on bare rock: the dome and the CP towers to the east, planes landing to the west. No street lights for 5 km. | The rock lay-by at the crest | Dawn: Mist, peacocks. Day: Monkeys, heat. Evening: Long shadows, jackals call. Late: No light at all. | None. | Ridge night run (a time trial in the dark). The fixer's quiet line from Paharganj to the airport road. Cop night pursuit. Photo spot. | 4 |
| RG-02 | The Hanuman statue block | Walk, 0.06 | edge landmark | A giant statue with the Metro passing its shoulder. Flower sellers. The temple mouth is quiet ground. | The statue | Dawn: Shutters down, sweepers, chai. Day: Full crowd. Evening: Peak crowd, lights. Late: Shutters down, sleepers, dogs. | Hanuman Murti Metro gate. | First sight. Stamp. Metro race start. | 3 |

**The Upper Ridge Road (decision 9: kept).** 5.18 km on the final road map from the Hanuman statue to Sardar Patel Marg. 3.9 minutes by car, 7 by auto. It may be built later than the rest, but it is designed now and it is in the block sheet and the drive times.

| Along the road, south to north | What is there | Ground |
|---|---|---|
| The turn off Sardar Patel Marg | A forest department board, a barrier that is always up, the last street lamp | 243 m |
| Buddha Jayanti Park gate | A big garden on the left, quiet ground. Morning walkers' cars by day, a locked gate at night | |
| The bends | Two bends between rock outcrops, the only real bends on the road. Monkeys on the wall | |
| **The crest lookout** (RG-H1) | A lay-by on bare rock. East: the dome and the CP towers through the trees. West: the cantonment lights and planes landing. A photo spot and a stamp | 245 m |
| The polo ground fence | A long rail fence, nilgai on the road at dusk, peacocks | |
| ***Purani Rangshala*** (RG-03) and the Mandir Marg turn | A ruined open-air theatre in the trees, stone tiers and a stage. The one cross link, east to Talkatora, leaves here | |
| The forest gate | A watchman's hut with one bulb. The only light for 2 km either way | |
| The old reservoir | A round covered tank on the hill. Bats | 250 m |
| **Bhuli Bhatiyari ka Mahal** (RG-04) | A small ruined lodge with its own ghost story and a board: no entry after sunset | |
| The statue | The road drops out of the trees under the statue and the Metro viaduct, into light and noise | 237 m |

- **The forest.** Thorn scrub and keekar on red rock, both sides, for the whole length. Walkable for about 50 m from the road, then too thick to pass. No building is visible from the road except the two ruins and the watchman's hut.
- **Night.** No street lights between the first lamp and the statue. Headlights only. In winter, fog from dusk. Jackals call. This is the darkest drive in the game, and it is meant to be.
- **The ghost fares (chain 12).** On fog nights a woman hails Bittu at Purani Rangshala. Each fare starts on this road. M44 starts here too: she asks for Kucha Gulab Rai, he turns, she is gone, and he drives 2.4 minutes down the forest road to the mouth of the forest track, and 1.7 more up the track to Malcha Mahal.
- **A chase use, and it earns one.** The road has no police post, no signal and no camera. For the fixer it is the quiet line from Paharganj to the airport road: statue, forest, Sardar Patel Marg, Dhaula Kuan. For the cop it is the hardest pursuit in the game: one long dark road where the only way to stop a runner is a barricade at one of its three ends (the statue, the Mandir Marg turn, Sardar Patel Marg). It becomes chase loop 11, "the Ridge run", and a night time trial.
- **Drive-through.** Sardar Patel Marg. Mother Teresa Crescent. Talkatora Road. The Mandir Marg link. Bistdari Road is one lane into the forest to Malcha Mahal.
- **Backdrop.** The forest itself. The President's Estate wall. Gole Market. Karol Bagh behind the statue.
- **Ground.** 218 to 258 m, middle 237 m. The Ridge is high along its whole length: 250 m in the north, 243 m in the south by Sardar Patel Marg. The crest lookout is at 245 m, 30 m above CP. Malcha Mahal stands at 235 m.
- **Rail.** The ring railway crosses Sardar Patel Marg on a bridge near the south turn and leaves the map into a cutting behind the cantonment wall.
- **Fix.** Malcha Mahal is at 28.6096 N on Bistdari Road, Chanakyapuri. The old pin was 3.6 km too far north.
