# Kalesh: the map design

Task P2-185. **Final. Signed off by the owner on 2026-11-15**: "for the decisions I'm ok with what you recommended." All 16 decisions are recorded below as decided. This file is the index, the decisions, the build order and the list of everything deferred or cut in the whole game.

Design, not build: no game code and no bake were changed by this work.

## One page

- **The map.** Real Delhi and NCR, edited the way big city games edit a real city. 12 districts. The built pilot stays as it is. Everything else is pulled closer on its true bearing.
- **The size.** 9.63 km2 dense and walkable in 67 blocks. 1.00 km2 of mission sets in 8. 1.69 km2 of hero strips in 7. About 190 km of drive-through road. The rest is backdrop. Map box about 13.5 by 14 km. No white space: 23 named gaps and 14 road closures at the edge.
- **The drive.** End to end by car in 14.6 minutes. No auto mission leg over 4.8 minutes. Bittu's morning stand is 3.9 minutes from his door.
- **The play.** All 67 missions placed and timed. Three lives with home turf, stands, beats and hideouts. Eleven chase loops. The Metro as fast travel with 27 gates and three built stations. Trains, three stations you can enter and two level crossings. 22 mission sets. About 30 things to do per km2 of walkable city.
- **In 3D.** One ground model for the whole frame, the same inside and outside the pilot. 35 built structures kept. The river and its floodplain, stepwells and drains, and a monsoon state.
- **Names.** Landmarks, districts and main roads real. 67 invented Delhi names for lanes, markets, mohallas, clubs and malls.

## Index

| Stage | File | Pictures |
|---|---|---|
| 1. Overview | `STAGE1_OVERVIEW.md` | `map_overview.png`, `map_overview_metro.png`, `map_overview_rail.png`, `map_overview_3d.png`, `ground_before_after.png`, `map_overview_gaps.png`, `layout_before_after.png`, `refs/ref_pilot_relief.png` |
| 2. Districts and blocks | `STAGE2_DISTRICTS.md` | `districts/district_01_PD.png` to `district_12_RG.png` |
| 3. Play | `STAGE3_PLAY.md` | `missions_map.png`, `missions_map_centre.png` |
| 4. Grey test spec | `STAGE4_GREY_TEST.md` | none |
| Reference rule | `REFERENCE_RULE.md` | none |
| Data | `block_sheet.json` (the block list with tile ids), `base/facts.json` (every number in these files), `base/frame_dem.json` (the one ground model) | |
| Drafts | `history/` | Every version of every picture |
| Tools | `tools/` | The drawings and tables are made by scripts, so they always agree |

To redraw everything, from `harness/design/map/tools/`: `extract_base.mjs`, `extract_dem.mjs`, `make_stage1.mjs`, `make_stage1b.mjs`, `make_stage2.mjs`, `make_stage3.mjs`, `build_docs.mjs`.

## Decisions (all 16 decided by the owner, 2026-11-15)

| # | Subject | Decided |
|---|---|---|
| 1 | The layout | Real position inside the built pilot and within 3 km of India Gate. Half the extra distance from 3 to 8 km. The 0.35 factor beyond. End to end by car goes from 16.5 to 14.6 minutes, with about 9 km less road that had no purpose. The built pilot is not compressed |
| 2 | Bittu's day | His morning stand is the ITO Metro gate. The first fare of the day is paid and goes toward CP. The Blue Line when he is on foot. Trip skip on routes already driven. An empty auto from home to CP stays over 5 minutes, and that is accepted |
| 3 | The golden street | The Red Fort crossing (PD-01), then a gali in Kagazi Bazaar, the Ajmeri Gate forecourt, then a quadrant of the CP Inner Circle |
| 4 | Where the naming line sits | Districts, monuments and main roads keep real names. Lanes, markets, mohallas, clubs and malls get invented names, as listed under "Names" |
| 5 | Places named after modern politicians | Plain names: Connaught Place station, Dilli International, Kotla Stadium |
| 6 | Metro | 27 gates as fast travel, 20 with Act 2, with the short Pink Line stretch for Nizamuddin and the Sarojini block |
| 7 | The Geeta Colony bridge | Closed by works, with a barricade and a reason |
| 8 | Pushta Road's south half and the Nizamuddin bridge | Built last. First to be cut if costs run over |
| 9 | The Upper Ridge Road | Kept, and designed in Stage 2 district 12. It may be built later than the rest |
| 10 | Story placements | Meera's mother in Babu Colony (M45). The gala in the Gymkhana ballroom (M22). The epilogue down the empty Chowk at dawn (M67). The M03 foot chase in the Kotla ruins. The M02 hide-out by the stepwell |
| 11 | The monsoon state | Flags in the block sheet now. Flooded underpasses with Act 2. The basti flood with Act 4 |
| 12 | The grey test | Built next, beside the golden street, after the detailed road map |
| 13 | The three fully built Metro stations | Connaught Place, Kagazi Bazaar, Laxmi Nagar |
| 14 | The ring railway and the level crossings | Both kept. The ring railway is scenery plus Chhota Phatak. The Yard Phatak guards the old yard |
| 15 | Skyline additions | The Lotus Temple from the Barapullah, the Chhatarpur spires, planes over NH-48. The Vasant Kunj malls are a place since P2-215 (nothing inside the edge is skyline only) |
| 16 | The second river rail bridge | Drawn as scenery only if the map data confirms it |

Decided in the final round, on top of the 16: **one ground model for the whole map** (Stage 1 section 8).

## The layout, in short

- **Change from the first signed plan:** everything within 8 km of India Gate was to be true scale. Now only the built pilot and the first 3 km are.
- **Before and after:** end to end by car 16.5 to 14.6 minutes. Laxmi Nagar to Cyber City 16 to 13.1. CP to the airport 10 to 8.1. Bittu's home to ITO by auto 5 to 3.9.
- **Cost:** no rework, because nothing outside the pilot was built. Some real distances in the south are shorter. Every bearing and every real street in the pilot stays.
- **Not done:** compressing the built pilot. The grey test decides whether that question ever comes back.

Picture: `layout_before_after.png`. Detail: `STAGE1_OVERVIEW.md` section 1 and `STAGE3_PLAY.md` section 1.

## The golden street

**The Red Fort crossing: 150 m of Netaji Subhash Marg at the mouth of Chandni Chowk (block PD-01).** Not the CP Inner Circle.

| | Red Fort crossing (PD-01) | CP Inner Circle (CP-01) |
|---|---|---|
| Is it the first minute of the game? | Yes. M01 starts at this auto stand | No. The player reaches it at the end of M01 |
| What recipe does it prove? | The old city market front: 3 to 4 storeys, wires, stacked boards, encroachment. 13 of the 67 walkable blocks use it | The white colonnade. 4 blocks use it |
| Does it prove "this is Delhi"? | Yes. A red sandstone wall, haze, an auto stand, three scripts on one board, a road shared by everything | Partly. It is Delhi's cleanest, most planned place. Passing here says little about mess, and mess is where generic comes from |
| Does it test a hero landmark with a street? | Yes. The fort wall fills one side and is cheap per metre | The flag and the park |
| Does it test traffic, people and sound? | Yes. It is a main road with a stand, a crossing and a market | Yes |
| Does it test the walking street and the gali? | Yes. Both start at its edge | No |
| How much is already done there? | Less | More: a layout study, the colonnade kit, many of your notes |
| Risk | Harder: the old city kit is the hardest kit | Easier, so it can pass while the hard problem stays unsolved |

The golden street must prove the recipe that is copied most. That is the old city front, and it is also the riskiest, so it is proven first. CP is the second golden place, straight after, because M02 needs it and because it proves the opposite recipe: planned, white, clean.

**The golden route, in order:** (1) the Red Fort crossing, (2) one gali in Kagazi Bazaar, (3) the Ajmeri Gate forecourt, (4) one quadrant of the Inner Circle with Rafiq's stand on Janpath. After the first three, M01 is playable start to finish at the bar. After the fourth, M02.

## Build order by act

The map grows with the story. No block is built to walkable quality before a mission, a chain or an activity claims it. "Act" is the first act that needs the block, from the mission table.

| Act | Walkable blocks first needed | Sets and strips first needed | New walkable km2 |
|---|---|---|---|
| Act 1 | PD-01, PD-02, PD-03, PD-05, PD-06, PD-07, PD-08, PD-09, PD-10, PD-11, ST-01, ST-03, ST-05, ST-06, CP-01, CP-02, CP-03, CP-04, CP-05, CP-06, CP-07, IT-01, IT-02, IT-03, RL-01 | RL-H1 | 4.25 |
| Act 2 | PD-04, ST-02, ST-04, IT-04, IT-05, RL-02, RL-03, KG-01, KG-02, KG-03, KG-04, JP-01, JP-02, JP-03, SS-01, SS-02, SS-03, AR-03, GG-01, GG-02, GG-03, GG-04 | RL-S1, AR-H1, GG-H1, GG-H2 | 3.00 |
| Act 3 | RL-04, JP-05, SS-04, SS-05, SS-06, HM-01, HM-02, HM-03, HM-04, HM-05, HM-06, HM-07, AR-01, AR-02, RG-01, RG-04, RG-02 | HM-S1, AR-S1 | 2.13 |
| Act 4 | JP-04, SS-07, RG-03 | IT-S1, KG-S1, JP-H1, JP-H2, RG-H1 | 0.25 |
| Act 5 | none | PD-S1, RL-S2, RL-S3 |  |

0. **The detailed road map** of the whole frame (owner, 16 Nov): comes before the grey test and any building.
1. **Stage 0: the golden route.** PD-01, a lane of PD-07, ST-01, a quadrant of CP-01 with CP-05.
2. **The grey test** for the whole map, beside the golden route. No art.
3. **Act 1, Sawari.** The pilot's four districts and India Gate. Ten missions. A complete small game: about 4.3 km2 walkable with a full city to drive through round it.
4. **Act 2, Paisa.** The bridge and Laxmi Nagar. Kashmere Gate. The south arc as drive-through with AIIMS. Dhaula Kuan, NH-48, Cyber City. The Metro goes in here.
5. **Act 3, Gaddari.** Nawab Market. Nizamuddin. Hauz Khas and Mehrauli. The airport. Sardar Patel Marg and Malcha Mahal.
6. **Act 4, Jalaawatan.** The Bela basti and the floodplain. The Loha Pul. The rail yard. The den. The basti flood.
7. **Act 5, Kalesh.** No new ground. Election night is a state of the blocks that exist. Five sets open: the party office and tunnel, the bungalow, the Golf Club, the tower roof, the Red Fort.

**If a block costs more than hoped, cut in this order.** The south half of Pushta Road with the Nizamuddin bridge. The ring railway west of the Safdarjung flyover. Rangrez Gali. The Sarojini block. Humayun's Tomb forecourt (facade only). Mall Mile (facade only). The Archaeological Park block. Nawab Market (facade only). The story survives every one.

## How each map audit finding is answered

| Finding | Answer in this design |
|---|---|
| **M1. Too big by three times** | Three tiers as data. 9.63 km2 walkable, about 190 km drive-through (the audit guessed 135; the pilot's main roads measure 106.6 km before curation), the rest backdrop. `block_sheet.json` carries the tier of every block. The map box also shrinks from 15.8 by 16.1 to about 13.5 by 14 km |
| **M2. No block has a purpose** | 82 blocks, each with a purpose, tier, building type, anchor, schedule, interiors and uses. Stage 2. A walkable block without them fails the bake |
| **M3. The first lead drives an auto** | Stage 3 section 1. No auto mission leg over 4.8 minutes. Travel rules. Trip skip. The Metro. Far missions start where they happen |
| **M4. The centre is true scale with all its in-between** | The pilot stays true (it is built and it is the game's identity). Inside it the in-between is drive-through and backdrop. Outside it the in-between is cut by the tighter layout |
| **M5. 50 km2 of map before any Act 2 mission** | Build order by act, above. Every block has its first act. P7, P8 and P11 fold into the act phases |
| **M6. 20 km of corridor with no purpose** | About 9 km removed by the layout. The rest carries 44 named beats from what is really on those roads. Stage 3 section 11 lists every corridor with its longest gap |
| **M7. Interiors are a hidden scope** | Stage 3 section 9: a shopfront kit, 12 hubs first and 5 later, 22 mission sets, each tied to a block |
| **M8. The Metro is the skeleton** | Six lines, 27 gates as fast travel from Act 2, three built stations, viaducts and pillar numbers for wayfinding. Stage 1 section 4 |
| **M9. A flat city under trees** | Compass landmarks by direction, ten designed sightlines, one anchor per walkable block. Checks in the grey test |
| **M10. Things to do** | About 300 on 9.63 km2: about 30 per km2. Targets per tier. Stage 3 section 10 |
| **M11. Too many places of one kind** | Each market has its own trade, prop and activity in its block row: spices at Meethi Baoli, wedding trim at Jhalar Bazaar, paper and brass at Kagazi Bazaar, books at Daryaganj on Sunday, phones at Patal Bazaar, backpackers at Musafir Bazaar, food at Bazaar Dastarkhwan. Sadar Bazar and Karol Bagh are gone |
| **M12. Districts used once** | 12 districts, each with three or more uses. Single-use places are one block or one set: the High Court, the Golf Club, the zoo gate |
| **M13. Day and night are not in the data** | A schedule type on every block, 15 types, four slots, plus election night and monsoon. Stage 2 |
| **M14. Estimates, and one wrong pin** | Malcha Mahal is at 28.6096 N on Bistdari Road (longitude still to be checked against map data). Every number in these files comes from `base/facts.json`, made by a tool. Phase goals that name Vasant Kunj, Shahdara or Noida need a cleanup task: Noida is out in every form |

## Names

**The rule (owner, 2026-11-15).** Keep the real daily life of Delhi. Two kinds of place:

1. **Famous landmarks stay real**, at their real places, with their real names. Monuments, memorials, places of worship, districts, main roads and avenues, bridges, the river, the big public buildings and hospitals. India Gate, Rashtrapati Bhavan, Kartavya Path, Akbar Road, Jama Masjid, Red Fort, Chandni Chowk (the main street), Connaught Place, Jantar Mantar, Qutub Minar, AIIMS, the Ring Road.
2. **Everyday places are inspired by real ones, not copied.** Lanes, galis, katras, kuchas, markets, mohallas, hotel strips, clubs, malls and cinemas keep the reference and the feel, and take an invented Delhi name. Shops and businesses always have invented names (existing rule: parody names, no real brands).

On every map, real names are in plain dark type and invented names are in *magenta italic*.

**How an invented name is made.**

- It uses the forms Delhi uses: Kucha, Katra, Gali ... Wali, ... Bazaar, ... Market, ... Mohalla, ... Nagar, ... Ghat, ... pur.
- It says what the place is: Kagazi Bazaar sells paper, Jhalar Bazaar sells trim, Mehmaanpur is the town of guests.
- It is not one letter off the real name, and it is not a joke at anyone's expense.
- It names no real person, community, caste or religion. Places whose real name carries a modern politician's name take a plain one: the Metro station under CP is "Connaught Place", the airport is "Dilli International".
- A Metro station takes the game name of the place it serves.
- Before a name ships it is checked against the map data, so it is not by accident the real name of another Delhi street. These were checked from memory only.

**The full list (67 names).**

| Invented name | Inspired by | Kind | Where |
|---|---|---|---|
| *Kucha Gulab Rai* | the kuchas south of Chandni Chowk (the story's own name) | lane | PD-06 |
| *Kucha Shayar* | Ballimaran, the poet's lane | lane | PD-06 |
| *Jhalar Bazaar* | Kinari Bazaar | lane market | PD-05 |
| *Kucha Zargaran* | Dariba Kalan | lane market | PD-05 |
| *Gali Tawe Wali* | Gali Paranthe Wali | food lane | PD-05 |
| *Meethi Baoli* | Khari Baoli | wholesale market | PD-04 |
| *Katra Girdhari* | Gadodia Market | courtyard market | PD-04 |
| *Katra Resham* | Katra Neel | cloth katra | PD-03 |
| *Kagazi Bazaar* | Chawri Bazar | market street and Metro station | PD-07 |
| *Kitab Sadak* | Nai Sarak | book street | PD-07 |
| *Guru Mangal Akhada* | the old city's wrestling akhadas | akhada | PD-07 |
| *Bazaar Dastarkhwan* | Matia Mahal and Urdu Bazaar | food lanes | PD-09 |
| *Sitara Bazaar* | Meena Bazaar | stall market | PD-10 |
| *Itwar Bazaar* | the Sunday chor bazaar | flea market | PD-10 |
| *Radio Market* | Lajpat Rai Market | electronics market | PD-01 |
| *Roshni Mahal* | Bhagirath Palace | electrical market | PD-02 |
| *Itwari Kitab Bazaar* | the Daryaganj Sunday book market | pavement market | PD-11 |
| *Dilruba Talkies* | Delite cinema | cinema | PD-11 |
| *Musafir Bazaar* | Paharganj Main Bazaar | bazaar street | ST-03 |
| *Sarai Road* | Arakashan Road | hotel street | ST-04 |
| *Gali Imli Wali* | the Paharganj back lanes | lane | ST-05 |
| *Patri Wali Basti* | rail-side bastis by the New Delhi yards | basti | ST-06 |
| *Vimla Market* | Kamla Market | market | ST-01 edge |
| *Patal Bazaar* | Palika Bazaar | underground market | CP-04 |
| *Pahadi Market* | the Janpath stall market | stall market | CP-05 |
| *Shanti Market* | Shankar Market | market | CP-03 |
| *Mishti Market* | Bengali Market | food market | CP edge |
| *Rajmahal Cinema* | Regal | cinema | CP-02 |
| *Thana Indraprastha* | the police station at IP Estate | police station | IT-01 |
| *Kotla Stadium* | the cricket stadium at Feroz Shah Kotla | stadium | IT-03 edge |
| *Babu Colony* | government quarters around Minto Road and Kotla Road | colony | IT, backdrop |
| *Nawab Market* | Khan Market | market | RL-03 |
| *Rajdhani Gymkhana* | Delhi Gymkhana Club | club | RL-S1 |
| *Rajdhani Golf Club* | Delhi Golf Club | club | RL-S2 |
| *Amaltas Lane* | the service lanes of the bungalow zone | lane | RL-S3 |
| *Purza Bazaar* | the Kashmere Gate motor parts market | market | KG-02 |
| *Kashti Ghat* | the Yamuna ghats by Kashmere Gate | ghat | KG-03 |
| *Purana Yard* | the Old Delhi station yard | rail yard | KG-S1 |
| *Kiran Mohalla* | the lanes of Laxmi Nagar | mohalla | JP-02 |
| *Topper Gali* | Laxmi Nagar's coaching lanes | lane | JP-03 |
| *Gali Kabadi Wali* | the Shakarpur back lanes | lane | JP-04 |
| *Bela basti* | the floodplain bastis (already invented in the story) | basti | JP-05 |
| *Khadar tracks* | the Yamuna Khadar farm tracks | tracks | JP-H2 |
| *Fauji Market* | INA Market | market and Metro station | SS-02 |
| *Rajdhani Haat* | Dilli Haat | craft bazaar | SS-02 |
| *Nalini Nagar Market* | Sarojini Nagar market | market and Metro station | SS-03 |
| *Gali Qawwal* | the lane to the Nizamuddin shrine | lane | SS-04 |
| *Rangrez Gali* | the Lodhi Colony mural streets | street | SS-07 |
| *Rajdhani Stadium* | the big stadium by the Barapullah | stadium | SS, backdrop |
| *Sethi Seva hospital* | private trust hospitals near AIIMS (already invented) | hospital | SS-01 |
| *Talaab Wali Gali* | the main lane of Hauz Khas Village | lane | HM-01 |
| *Phoolwalon ki Gali* | Mehrauli bazaar (after the flower sellers' festival) | bazaar street | HM-04 |
| *Amrai Lane* | the Mehrauli farmhouse lanes | lane | HM-S1 |
| *Shehnai Farms* | the MG Road wedding farmhouses | venue | HM-07 |
| *Udaan City* | Aerocity | hotel district and Metro station | AR-02 |
| *Mehmaanpur* | Mahipalpur | hotel strip | AR-03 |
| *Dilli International, Terminal 3* | the airport (its real name carries a politician's name) | airport | AR-01 |
| *Cyber Adda* | Cyber Hub | food court | GG-01 |
| *Jhatpat Gali* | service lanes behind the Cyber City towers | lane | GG-03 |
| *Mall Mile* | the MG Road malls | mall strip and Metro station | GG-04 |
| *Sector 99A* | Gurugram's unfinished sectors | sector | GG-H1 |
| *Border Naka* | the Delhi and Haryana border toll | police post | GG-H2 |
| *Purani Rangshala* | the abandoned open-air theatre on the Ridge | ruin | RG-03 |
| *Chhota Phatak* | the Sewa Nagar level crossing on the ring railway | level crossing | SS-07 |
| *Yard Phatak* | goods siding crossings in old rail yards | level crossing | KG-S1 |
| *Hanuman Murti (Metro)* | Jhandewalan station | Metro station | RG-02 |
| *Connaught Place (Metro)* | Rajiv Chowk station (the real name carries a politician's name) | Metro station | CP-01 |

**Kept real on purpose, though they are everyday places (decision 4):** GB Road (the owner named it, and its treatment is signed), Laxmi Nagar, Paharganj, Daryaganj, Mehrauli and Hauz Khas as district names (the signed story uses them), Janpath and Chandni Chowk as streets.

## What comes next

1. **The detailed road map of the whole frame** (owner, 2026-11-16). Real main roads, flyovers, tunnels, bridges, rail and landmark streets stay. Most minor streets go. Roads and galis are invented where compression or play needs them, in Delhi patterns, and labelled as invented. The road rules are written down for the bake.
2. **The grey test** (`STAGE4_GREY_TEST.md`), on that road map and the one ground model.
3. **The golden route**, beside it.
4. **Edits outside this folder that this design needs. None were made here:**
   - `GAME.md`: "Map and districts" (the layout rule, the 12 districts, the cuts), "Metro as a ride" from LATER to Act 2, the district table, interiors ("a few" becomes hubs and sets).
   - `DELHI_WORLD.md` section 0.5, `harness/data/districts.json` and the placement task P7-005: the new placement rule.
   - `harness/data/milestones.json`: M12 at Patal Bazaar, M58 at Kagazi Bazaar, M22 at the Gymkhana, and the start points of M17, M21, M26, M43, M44, M50, M67.
   - `STORY_OUTLINE.md` and task P2-098: chain 3 at Jhalar Bazaar, chain 12 on the Upper Ridge Road.
   - The backlog: phases P7, P8 and P11 fold into the act phases. Goals that name Vasant Kunj, Shahdara or Noida are cleaned.
   - `tools/bake/heights.ts`: the one ground model (a later builder task with the acceptance in Stage 1 section 8).
   - `OWNER_EYE.md`, `BENCHMARK.md`, `SHOT_LIST.md`: the reference rule.

## Deferred and cut, the whole game

Everything that is not being built now, across the whole game and not only the map. Sources: `harness/state/decisions.md`, the owner's words in the inbox, `GAME.md`, the audits and `AUDIT_PLAN.md`, the backlog on 2026-11-16, and this map design.

Status words: **Cut** = not in the game, for good unless the owner reopens it. **DLC** = after the first release, as an add-on. **Later** = in the plan, after the first release or at a named point. **Held** = ready to do, waiting behind a gate. **Waiting** = needs the owner, the weekly reset, or data.

### Places and districts

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| North Campus, Kamla Nagar, Majnu ka Tilla | DLC | Not needed by the story. A good add-on of student life | Owner, 14 Nov: "North Campus not now, later as a DLC for sure" | A DLC after the first release | none |
| Noida (Sector 18, Film City) | Cut | Was "DLC later" on 15 Nov. Then removed entirely | Owner, 15 Nov: no Noida in the map design, not even as a future district | Only the owner | none |
| Lotus Temple, Kalkaji, Nehru Place | Cut as a place | With Noida gone it linked nothing | Owner and orchestrator, 15 Nov scope trim | The Lotus Temple is kept as a skyline shape (decision 15) | none |
| Shahdara and Seelampur | Cut | Nothing no other place gives | Owner, 14 Nov: "fine to drop" | Backdrop only: East Delhi roofs | none |
| Vasant Kunj | Cut | Gurugram has the malls | Owner, 14 Nov: "Vasant Kunj mall can be dropped" | Mall lights on the skyline only. Its rich set moved to Hauz Khas and the Mehrauli farmhouses | none |
| Chhatarpur, Saket, Tughlaqabad | Cut | Nothing no other place gives | Owner, 14 Nov: "fine to drop" | Chhatarpur spires on the skyline only | none |
| Lajpat Nagar | Cut | Same kind of market as others | Scope trim, 15 Nov | Backdrop only | none |
| Sarojini Nagar as a district | Cut as a district, back as one block | The south arc passes it anyway | Map audit, approved by the owner 15 Nov | Built as *Nalini Nagar Market* (SS-03), Act 2 | block sheet |
| Karol Bagh as a district | Cut | One story beat, a fourth dense market | Map audit. Owner, 15 Nov: "I 100% agree, remove those" | The statue edge block stays (RG-02). M12 moved to Patal Bazaar | none |
| Sadar Bazar as its own place | Cut, merged into the old city | Same kit as the spice market | Same | M58 moved to Kagazi Bazaar | none |
| Lutyens as a walkable carpet | Cut back to avenues and three sets | It is walls and trees. Real life closes it too | Same | A block can be raised to walkable later, one at a time | block sheet |
| Purana Qila and the zoo inside, the Golf Club, the President's Estate, Parliament, the Red Fort inside, the airport airside | Closed in free roam | Each is used by one mission | Map audit, approved 15 Nov | Open inside their missions as sets | block sheet |
| The Signature Bridge | Skyline only | It stands beyond the edge | Owner 13 to 15 Nov, P2-039 | none | P2-039 |
| Akshardham, the Ghazipur landfill | Brought back as places on 2026-11-16 (P2-215) | The owner: nothing inside the edge is skyline only | Owner, 16 Nov | Akshardham behind its wall with its access road; the landfill a hill with a haul road | P2-215 |
| The Geeta Colony bridge | Closed by works | Its stub is in the pilot. A fourth bridge is not needed | Decision 7 | Could open in Act 4 if the basti needs it | none |
| Pushta Road south and the Nizamuddin bridge | Later, first to cut | The weakest road in the map | Decision 8 | Built last, if the grey test and the cost allow | none |
| The Upper Ridge Road | Later inside the plan | Kept and designed. "May be built later" | Owner, 15 Nov round 1 | Act 3, with the Ridge | block sheet RG-H1, RG-03, RG-04 |
| A link road from Mehrauli to the airport | Brought back on 2026-11-16 (P2-215) | The owner: one or two real roads across the south, and open nature | Owner, 16 Nov | The Outer Ring Road, Nelson Mandela Marg and Rao Tula Ram Marg | P2-215 |
| The second river rail bridge | Waiting | Not in the pilot data | Decision 16 | Map data confirming it | none |
| Compressing the built pilot | Not done | It would cost the real streets of CP and the old city and a rebuild | Decision 1 | The grey test, if the centre measures too big for the auto | Stage 4 "Decision points" |
| Walkable detail on drive-through streets | Later | Tier is a floor, not a ceiling | Owner, 15 Nov: "a bit later if needed we can add good details in those streets" | Any block can move from drive-through to walkable in the block sheet | block sheet |
| Seven Metro gates (Hanuman Murti, Delhi Gate, Jama Masjid, Central Secretariat, Nalini Nagar, Mandi House, Dhaula Kuan) | Later | 20 gates are enough for Act 2 | Decision 6 | Acts 3 to 5 | none |
| Five hubs (a cafe, a terrace bar, a bar, the Mehmaanpur dhaba, the basti hut) | Later inside the plan | Not needed before their acts | Map design | Acts 2 to 4 | none |
| Phases P7, P8, P11 as map-only phases | To be folded into the act phases | Map built before its missions gets rebuilt | Map audit M5, approved | The replan after the golden street | P2-166 |

### Game systems and features

From the capability list in `GAME.md`. LATER there means after the first release or when the owner asks. Owner, 10 Nov: "have a list of all capabilites so later it doesnt forget".

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| Free switching between the three at any time, and off-screen life | Later | Chapters with a lead come first | Signed game design, 10 Nov | After Act 1, if playtests want it. All three states are saved from day 1 | none |
| The cop's "internal pressure" meter in place of wanted stars | Later | An option, not a need | Our call in GAME.md | When the cop's chapters are planned | none |
| Climbing walls and ledges, roof to roof jumps | Later (mantle up to 2.2 m is in the slice) | Combat and movement grow in steps | Owner, 13 and 14 Nov | Act 5 planning at the latest: the roof chase of M63 needs roof to roof movement | P3-008 covers the mantle |
| Swimming | Later | Deep water is a fail with a stated reason until then | Owner, 13 Nov: "if thats planned for later tis ok" | After the first release | none |
| Grapples and throws, pistol whip and disarm, 10 or more weapons with a wheel and attachments, aiming from bikes | Later | Lean combat first | Owner, 10 Nov: "lean and then grow" | After the first release | none |
| Free boating on the Yamuna | Later | Boats are built for Act 4 only (M52) | P2-090, 15 Nov | After the first release | P11-007 for the Act 4 boats |
| Metro as a ride | Was Later. Now Act 2 as fast travel through gates | It solves the auto's long trips | Map design decision 6 | Act 2. A rideable coach interior stays Later | none yet. GAME.md needs the edit |
| Vehicle repair and customising | Later | Not core | GAME.md | After the first release | none |
| Police search grids and dogs | Later | Not core | GAME.md | After the first release | none |
| Crowds of 150 and more | Later | Performance | GAME.md | After the first release, or M53 planning if 500 autos need it | none |
| Outfits, photo spots, photo mode | Later | Not core | GAME.md | After the first release | none |
| Events: fog run, Holi, Diwali, monsoon, baraat | Later, with two exceptions | Not core | GAME.md | The baraat chase is in the release. The monsoon state follows decision 11 | none |
| Weather: winter fog and monsoon rain as free-roam weather | Later | Not core | GAME.md | Fog nights are needed by M31 and M44 in Acts 3 and 4. Rain comes with the monsoon state | none |
| Daily jobs and streaks | Cut | "A chore" | Signed game design | Only the owner | none |
| Ordinary buildings you can enter | Cut | Nobody ships that. Interiors are shopfronts, hubs and sets | Map audit, approved | Only the owner | none |
| Activities on GB Road, and any sex or nudity mechanic | Cut | The respect rule | Owner, 10 Nov | Never | none |
| Combat inside places of worship and memorials | Cut | The respect rule. They are quiet ground | Signed game design | Never | none |
| Consoles, phones, touch, online play, accounts, ads, purchases | Cut | Scope guardrails | Signed game design | Only the owner | none |
| A web demo | Later, maybe | Desktop first | Owner, 10 Nov | After the first release | none |
| Selling the game | Later, kept possible | Release is free. Open sources only, so a sale stays possible | Owner, 10 and 11 Nov | The owner | none |
| A Hindi language option | Later | Hinglish first | Owner, 10 Nov: "Hinglish, Hindi option later" | After the first release | none |
| Lip sync | Later | Simple cutscene faces first | Owner, 11 Nov: "Simple now, lip sync later" | After the slice | P3-010 covers faces |
| The full monsoon event | Later inside the plan | One more state on the block data | Decision 11 | Flags now, underpasses Act 2, the basti flood Act 4 | none yet |
| Mission beats, fails and checks for Acts 2 to 5 (M11 to M67) | Waiting | Written when each act's phase is planned | Planner rule | Each act's planning | P9 to P13 |
| Story and cast sections of STORY.md | Waiting | Still a template beyond the approved seed | Content writer | Before dialogue work | P4-002 and later |

### Look, assets, vehicles, people, audio

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| All finishing work outside the golden street (32 tasks) | Held behind the golden street gate | "Wide before deep": nothing was finished anywhere | System audit S3. Owner approved the audit plan, 15 Nov | The gate P2-165 passing | P2-001, 014, 015, 016, 019, 020, 022, 023, 024, 029, 030, 031, 036, 040, 044, 047, 055, 058, 085, 086, 087, 088, 091, 092, 093, 094, 101, 102, 111, 112, 116, 166 |
| The 13 legacy partial merges | Open debt | Merged as clear improvements, not at the bar | Owner rule, 15 Nov | Their follow-ups, most of them in the held list above | P2-021, 035, 037, 038, 054, 056, 075, 082, 095, 096, 100, 103, 106 |
| Material library, step 2 (gali doors, the ITO median, the night colonnade, tunnel depth, infrastructure) | Open | Step 1 merged as PR 105 | Audit plan | Next in the queue once building resumes | P2-083 |
| Benchmark board, step 2 (the complaint ledger and the judge's exam) | Open | Step 1 merged | Audit plan | P2-133 and P2-139 | P2-084 |
| Per-task look critics | Cut, replaced | The look-judge per zone replaces them | Audit plan, 15 Nov | none | P2-051, 059, 060, 061 skipped |
| Street furniture built in code | Cut, replaced | The asset library with real meshes replaces it | System audit S1 | none | P2-110 skipped. P2-149, P2-154 |
| The realistic look (style A) and its comparison | Cut | The owner chose stylised B | Owner, 10 Nov | none | P0-012, P0-013 skipped |
| Final lead character models | Waiting on the owner | The good result is from a paid tool | Owner, 13 Nov: "maybe later on i can downlaod" | An owner upload. Stand-in leads stay until then | cards at priority 3. P14-005 |
| Good cars | Waiting on the owner | Paid assets | Owner, 15 Nov: "this is for later, because i cant buy" | An owner upload | none |
| Water tanker and garbage truck models | Waiting on the owner | Not found free | Owner, 14 Nov: "will add later from other places" | An owner upload. M23 needs the tanker by Act 2. A procedural truck stands in | none |
| 8 of the owner's 20 vehicle models | Rejected, redo cards open | Too heavy or wrong | Builder P2-054 with reasons on each card | A new upload | cards |
| Night shop interior images | Use as they are for now | Remaking them all is slow | Owner, 15 Nov: "Later on ask me for sure" | Ask the owner again before the interiors pass | P2-092 |
| Owner art in the queue | Waiting | 8 intents need prompts. 58 delivered images are not reviewed. 66 are not yet confirmed in the game | Status, 16 Nov | The art-director and art-reviewer passes | harness/requests |
| Target frames from Watch Dogs 2 and GTA V | Waiting on the owner | He is taking the screenshots | Owner, 15 Nov | His uploads, taken to the revised shot list | P2-143 |
| All sound, music and voice | Waiting | No audio is in the game yet. Placeholders by rule | Rule 2. Names stay changeable until voice work starts | Requests through the dashboard, from the slice on | P3-004 and the audio requests |
| Key art and the wordmark | Waiting | The bright retro poster was rejected | Owner, 15 Nov | A new direction: premium crime series key art | none |
| Quality presets from the M2 up to a gaming PC | Not started | After the look is proven | Plan | The golden street | P2-070 |
| Moving trains and Metro trains | Not started | Planned for P3 | Plan. Now specified in Stage 1 sections 4 and 5 | P3 | P3-006 |
| Traffic, people, police, combat, missions | Not started | P3 and P4 have not begun. Only the free drive plays | Plan | The map sign-off, then P3 and P4 | P3-001 to P3-013, P4-001 to P4-006 |
| Stranger missions, activities, city life | Not started | After the slice | Plan | P6 | P6-001 |

### Process, tools and reels

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| All building | Held | "Map design first": no builder runs until the map is signed | Owner, 15 Nov | This sign-off, then the detailed road map (owner, 16 Nov) | P2-185 |
| The look-judge exam and its first runs, and the reel critic exam | Waiting for the weekly reset | Usage saver | Owner, 15 Nov, at 91 percent | The reset | P2-136, P2-139, P2-178 |
| Size checks on memory files and modes in one settings file | Takes effect at the reset | Usage saver | Audit plan | The reset | P2-128 |
| New Fable runs outside what the owner approves | Held | Usage saver | Owner, 15 Nov | The reset | none |
| More than one builder and one verifier | Held | Usage saver and the machine load limit | Owner, 15 Nov | The reset, and the owner's word | none |
| The map lane, lane 2, the mid-phase sweep | Off | Usage and machine load | Owner, 14 Nov. Default rules | The owner's word. A bad gate turns the sweep on | none |
| The map inspector as a daily tool | Parked | "Basic issues" are the builders' job, not his | Owner, 13 Nov | Only for unclear, high-impact cases | none |
| Reels | Held | No reel until the rulebook, the engine cleanup, the scout, motion blur, the preflights and the critic exist | Reel audit and the owner, 15 Nov: "proper production-based" | Those tasks. Then three a week | P2-167 to P2-182. First reel P2-180 |
| The reel end card with his handle | Later | Not wanted yet | Owner, 15 Nov: "we'll see later" | The owner | none |
| Saying "built with AI agents" in public | Not done | The owner's choice | Owner, 15 Nov | The owner | none |
| The full verify run | Only at phase gates | Cost | Loop rules | Each gate | none |
| Replanning the map from the measured cost of one street | Held | Needs the golden street's cost | Audit plan | P2-165 | P2-166 |
| Re-homing dropped places in the story files | Not started | Story text still names some dropped places | Scope trim | Before Act 2 dialogue | P2-098 |
| Rule registry, agent files, briefs, consolidation, zone states, target board, complaint ledger | Queued | The audit's system changes come before more look work | Audit plan, approved 15 Nov | Building resuming | P2-124 to P2-147 |

## Change history

- **2026-11-15, first design.** Four stages, the tighter layout, 78 blocks.
- **2026-11-15, round 1.** The Upper Ridge Road kept and designed. Heights for the whole frame. Every gap named and the map edge drawn. The railways. The Metro split into viaducts, gates and three built stations.
- **2026-11-16, round 2, final.** All 16 decisions recorded. One ground model for the whole frame. Labels on every map cleared of overlaps. The list of everything deferred or cut. One pass for consistency across all files.
