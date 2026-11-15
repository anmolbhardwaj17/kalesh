# Kalesh: the map design

Task P2-185, 2026-11-15. The final map of the game, on paper, in stages for the owner to review. Design, not build.

## Round 1: what the owner's review changed (2026-11-15)

1. **The Upper Ridge Road is kept** and designed: 5.4 km of forest road from Sardar Patel Marg to the statue, three new blocks, the ghost fares and M44 on it, a chase loop and a night time trial. Stage 2 district 12.
2. **Real heights for the whole frame.** The Copernicus GLO-30 tile was on disk. The 3D map and every district map now carry it. Estimates remain only for the water level and for deck and tunnel heights outside the pilot. Stage 1 section 8.
3. **No white space.** A map edge, 23 named gaps, 14 road closures, each with what it is and how it is closed. New map `map_overview_gaps.png`. Stage 1 section 11.
4. **Railways.** Four lines, six exits, three stations you can enter, two level crossings, trains, and the main line as a barrier. New map `map_overview_rail.png`. Stage 1 section 5.
5. **The Metro split.** Viaducts and trains everywhere, every gate a fast travel point, three stations fully built. Stage 1 section 4.
6. Every draft from v6 on is saved in `history/` as well as on the dashboard.

## One page

- **The map.** Real Delhi and NCR, edited the way big city games edit a real city. 12 districts. The built pilot stays as it is. Everything else is pulled closer on its true bearing.
- **The size.** 9.63 km2 dense and walkable in 67 blocks. 1.00 km2 of mission sets. About 190 km of drive-through road. The rest is backdrop. Map box about 13.5 by 14 km.
- **The drive.** End to end by car in 14.6 minutes. No auto mission leg over 4.8 minutes. Bittu's morning stand is 3.9 minutes from his door.
- **The play.** All 67 missions placed and timed. Three lives with home turf, stands, beats and hideouts. Eleven chase loops. The Metro as fast travel with 27 gates and three built stations. Trains and two level crossings. 22 mission sets. About 30 things to do per km2 of walkable city.
- **In 3D.** Real ground heights for the whole frame, 35 built structures kept, the river and its floodplain, stepwells and drains, and a monsoon state.
- **My three recommendations.** (1) Adopt the tighter layout. (2) Make the Red Fort crossing the golden street. (3) Build the grey test before any art outside the golden street.

## Index, in review order

| Stage | File | Pictures |
|---|---|---|
| 1. Overview | `STAGE1_OVERVIEW.md` | `map_overview.png`, `map_overview_metro.png`, `map_overview_rail.png`, `map_overview_3d.png`, `map_overview_gaps.png`, `layout_before_after.png`, `refs/ref_pilot_relief.png` |
| 2. Districts and blocks | `STAGE2_DISTRICTS.md` | `districts/district_01_PD.png` to `district_12_RG.png` |
| 3. Play | `STAGE3_PLAY.md` | `missions_map.png`, `missions_map_centre.png` |
| 4. Grey test spec | `STAGE4_GREY_TEST.md` | none |
| Reference rule | `REFERENCE_RULE.md` | none |
| Data | `block_sheet.json` (the block list with tile ids), `base/facts.json` (every number in these files), `base/frame_dem.json` (ground height for the whole frame) | |
| Drafts | `history/` | Every version of every picture |
| Tools | `tools/` | The drawings and tables are made by scripts, so they can be redrawn after your notes |

To redraw everything: `node tools/extract_base.mjs`, `extract_dem.mjs`, then `make_stage1.mjs`, `make_stage1b.mjs`, `make_stage2.mjs`, `make_stage3.mjs`, `build_docs.mjs` (all under `harness/design/map/tools/`).

## The recommendation that changes a signed decision

You said nothing is untouchable if it is not a good idea. One thing was not: keeping everything within 8 km of India Gate at true scale.

- **Change:** real position inside the built pilot and within 3 km of India Gate. Half the extra distance from 3 to 8 km. The far factor of 0.35 stays, counted from there.
- **Before and after:** end to end by car 16.5 to 14.6 minutes. Laxmi Nagar to Cyber City 16 to 13.1. CP to the airport 9.7 to 7.9. Bittu's home to ITO by auto 5 to 3.9.
- **Cost:** no rework. Nothing outside the pilot is built. Some real distances in the south get shorter. Every bearing and every real street in the pilot stays.
- **Gain:** your drive time targets, about 9 km less road with no purpose, a smaller map box.
- **Not recommended:** compressing the built pilot. It is the only way to drive an empty auto from Laxmi Nagar to CP in under 5 minutes, and it costs the real streets of CP and the old city and a rebuild of 21.8 km2. The grey test decides whether to reopen it.

Picture: `layout_before_after.png`. Detail: `STAGE1_OVERVIEW.md` section 1 and `STAGE3_PLAY.md` section 1.

## The golden street

**I recommend the Red Fort crossing: 150 m of Netaji Subhash Marg at the mouth of Chandni Chowk (block PD-01).** Not the CP Inner Circle.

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

The system audit's point was that the golden street must prove the recipe that is copied most. That is the old city front, and it is also the riskiest, so it should be proven first. CP is the second golden place, straight after, because M02 needs it and because it proves the opposite recipe: planned, white, clean.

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

1. **Stage 0: the golden route.** PD-01, a lane of PD-07, ST-01, a quadrant of CP-01 with CP-05.
2. **The grey test** for the whole map, in parallel. No art.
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
- Before a name ships it is checked against the map data, so it is not by accident the real name of another Delhi street. I checked these from memory only.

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

**Kept real on purpose, though they are everyday places:** GB Road (you named it, and its treatment is signed), Laxmi Nagar, Paharganj, Daryaganj, Mehrauli and Hauz Khas as district names (the signed story uses them), Janpath and Chandni Chowk as streets. See the open questions if you want any of these changed.

## Open questions for you, each with a default

If you say nothing, the default stands.

| # | Question | Default | Other choice |
|---|---|---|---|
| 1 | Adopt the tighter layout (3 km true, then 0.5, then 0.35)? | **Yes** | Keep 8 km true: end to end is 16.5 minutes and about 9 km more corridor |
| 2 | Bittu's day: morning stand at the ITO Metro gate, first fare paid toward CP, the Blue Line when on foot, trip skip? | **Yes** | Compress the built centre (reopen after the grey test). Or move his home to the west bank |
| 3 | Golden street | **The Red Fort crossing (PD-01), then a gali, the Ajmeri Gate forecourt, then CP** | CP Inner Circle first |
| 4 | Where the naming line sits: districts, monuments and main roads real; lanes, markets, mohallas, clubs, malls invented | **As listed** | More real (keep Khan Market, Palika Bazaar, Sarojini, Dilli Haat by name). Or more invented (rename Laxmi Nagar, Paharganj, Daryaganj too) |
| 5 | Places named after modern politicians take plain names (Connaught Place station, Dilli International, Kotla Stadium) | **Yes** | Keep real names |
| 6 | Metro: 27 gates as fast travel, 20 with Act 2, and the short Pink Line stretch for Nizamuddin and the Sarojini block | **Yes** | 20 only, no Pink Line |
| 7 | The Geeta Colony bridge: its flyover stub is already in the pilot | **Closed by works, with a barricade and a reason** | Open it in Act 4 as the basti's bridge |
| 8 | Pushta Road's south half and the Nizamuddin bridge | **Build last, cut first** | Build with Act 2 for the full river loop |
| 9 | The upper Ridge Road | **Decided by the owner on 15 Nov: kept.** Designed in Stage 2 district 12. It may be built later than the rest | |
| 10 | Story placements proposed here: Meera's mother in Babu Colony (M45), the gala in the Gymkhana ballroom (M22), the epilogue down the empty Chowk at dawn (M67), the M03 foot chase in the Kotla ruins, the M02 hide-out by the stepwell | **Yes to all** | Tell me which to change |
| 11 | The monsoon state | **Flags in the block sheet now. Flooded underpasses with Act 2. The basti flood with Act 4** | Leave it out of the first release |
| 12 | Build the grey test next, beside the golden street | **Yes** | Golden street only |
| 13 | The three fully built Metro stations | **Connaught Place, Kagazi Bazaar, Laxmi Nagar** | Chandni Chowk in place of Kagazi Bazaar. A fourth at the airport |
| 14 | The ring railway with Chhota Phatak, and the Yard Phatak | **Keep both. The ring railway is scenery plus one crossing** | Main line only, no level crossings |
| 15 | Skyline additions: the Lotus Temple from the Barapullah, the Chhatarpur spires, the Vasant Kunj mall lights, planes over NH-48 | **Yes** | None |
| 16 | The second river rail bridge beside the Metro bridge (not in the pilot data, to be checked) | **Draw it as scenery if the map data confirms it** | Leave it out |
