# Landmarks: what the game has, and what it does not

One list for the owner (replan RP-34 and RP-35, 2026-11-20). It joins three sources:
- the owner list `harness/data/landmark_list.json` (15 places),
- the registry `harness/data/landmarks/` (48 files; the 15 are among them),
- the block anchors of `harness/design/map/STAGE2_DISTRICTS.md` (all 12 districts).

Read from the current pilot bake (`game/world/tiles/landmarks.json`, the recipes in `game/world/landmarks/recipes/`) on 2026-11-20. Noida is cut (owner, 15 Nov, MAP_DESIGN.md). The Lotus Temple is a skyline shape only.

## What the words mean

- **Built**: it has its own shape in the game, made by a landmark recipe. None is final yet: no hero model has been delivered and no zone has passed the look-judge.
- **Stand-in**: something stands there, but not its own shape: the shared princely house kit, or a plain block raised from the map footprint.
- **Backdrop**: a far silhouette on the skyline at its real bearing. You cannot reach it.
- **Missing**: nothing of its own in the game. "Pin only" means the map data has a named point there (mostly Metro and rail stations), but nothing is built.
- **Not baked**: the ground there is not in the current pilot build. The grey frame has its roads only.

## Where the pilot build reaches

The current build covers Purani Dilli, Station, Connaught Place and ITO (one Purana Qila tile missing), only RL-01 of Raisina (India Gate and the hexagon), three of five Kashmere Gate blocks (KG-03, KG-04, KG-S1) and one tile of the Loha Pul. Kartavya Path is built only about 600 m west of India Gate. Vijay Chowk, Raisina Hill, the rest of Lutyens, Jamna paar, South spine, Hauz Khas and Mehrauli, Airport road, Gurugram and the Ridge are not baked.

## 1. The owner list and the registry (48)

Owner list = yes when the place is one of the 15 on the owner's list.

| Landmark | Owner list | Tier | District, block | In the game |
|---|---|---|---|---|
| Connaught Place circle | yes | hero | CP-01 | **Built** (CP recipe: ring blocks, flag) |
| India Gate | yes | hero | RL-01 | **Built** |
| Red Fort | yes | hero | PD-S1, PD-01 | **Built** (walls, Lahori Gate, Delhi Gate, flag). The golden street is being built in front of it |
| Jama Masjid | yes | signature | PD-08 | **Built** (domes, minarets, gates, steps) |
| Jantar Mantar | yes | signature | CP-06 | Stand-in (plain blocks) |
| Qutub Minar | yes | signature | HM-03 | Backdrop |
| Humayun's Tomb | yes | signature | SS-05 | Backdrop |
| Rashtrapati Bhavan | yes | signature | RL-02 | Backdrop. **Planned: P2-276, P2-278, P2-281 to P2-283** |
| Lotus Temple | yes | signature | outside the map | Backdrop (skyline only, by decision) |
| Akshardham | yes | signature | JP skyline | Backdrop |
| Hyderabad House | yes | signature | RL-01 | Stand-in (princely house kit) |
| Baroda House | yes | signature | RL-01 | Stand-in (princely house kit) |
| Patiala House | yes | signature | RL-01 | Stand-in (princely house kit) |
| Jaipur House (NGMA) | yes | signature | RL-01 | Stand-in (princely house kit) |
| Bikaner House | yes | signature | RL-01 | Stand-in (princely house kit) |
| Agrasen ki Baoli | no | signature | CP-07 | Stand-in |
| Arun Jaitley Stadium | no | signature | ITO | Stand-in |
| Dr Ambedkar Stadium | no | signature | ITO | Stand-in |
| Major Dhyan Chand National Stadium | no | signature | RL-01 edge | Stand-in |
| Delhi Gate | no | signature | PD-11 | Stand-in |
| Khooni Darwaza | no | signature | IT-02 | Stand-in |
| Kotla Firoz Shah ruins | no | signature | IT-03 | Stand-in |
| Raj Ghat | no | signature | IT-05 | Stand-in |
| Salimgarh Fort | no | signature | PD, north of the Red Fort | Stand-in |
| Supreme Court | no | signature | ITO | Stand-in |
| Supreme Court Metro station | no | signature | ITO | Stand-in |
| National Gandhi Museum | no | signature | ITO | Stand-in |
| Lothian Cemetery | no | signature | Kashmere Gate | Stand-in (ground outline only) |
| New Delhi station (rail and Metro, 2 entries) | no | signature | ST-01 | Missing, pin only |
| Delhi Junction (Old Delhi station) | no | signature | KG-04 | Missing, pin only |
| Sunehri Masjid | no | signature | PD-10 | Missing, pin only |
| Metro stations: Rajiv Chowk, Barakhamba Road, Janpath, Mandi House, ITO, Indraprastha, Pragati Maidan, Delhi Gate, Jama Masjid, Lal Quila, Chandni Chowk, Chawri Bazaar, Ramakrishna Ashram Marg | no | signature | CP, IT, PD | Missing, pin only (underground stations are planned: P13-001, P2-019) |
| Rail stations: Tilak Bridge, Shivaji Bridge, Sadar Bazar | no | signature | ITO, CP, PD | Missing, pin only |

## 2. Other places already in the game

From the 283 smaller markers of `harness/data/landmarks_markers.json`, the ones a Delhiite names:

| Place | Block | In the game |
|---|---|---|
| National War Memorial | RL-01 | **Built** (own recipe) |
| Netaji Subhas Chandra Bose canopy | RL-01 | **Built** (own recipe) |
| Amar Jawan Jyoti | RL-01 | **Built** (part of the War Memorial recipe) |
| Gurdwara Sis Ganj Sahib | PD-02 | Stand-in (plain block; it is the PD-02 anchor) |
| Fatehpuri Masjid | PD-03 | Stand-in |
| Sri Digambar Jain Lal Mandir | PD-01 edge | Stand-in |
| Gauri Shankar Temple | PD-02 | Missing, pin only |
| St Stephen's Church, Central Baptist Church, Holy Trinity Church | PD | Stand-in |
| Ajmeri Gate | ST-01 | Stand-in |
| Turkman Gate | PD | Stand-in |
| Purana Qila: Sher Shah Suri Gate and Qila-i-Kuhna mosque | IT-04 | Stand-in |
| Palika Bazaar | CP-04 | Missing, pin only |
| Minto Bridge | CP north edge | Missing, pin only |

## 3. Block anchors, all 12 districts

Every block of the signed map has one anchor a player can name. Names in italics are invented places (respect rule and story). Most anchors are not landmarks: a tree, a stall, a sign. They are built when their block is built.

| District | Block: anchor | In the game |
|---|---|---|
| 1 Purani Dilli | PD-01: Lahori Gate and the flag above it | **Built** (Red Fort recipe) |
| | PD-02: the fountain chowk and the gold dome of the gurudwara | Gurudwara stand-in; fountain missing |
| | PD-03: Town Hall and the mosque gate closing the street | Mosque stand-in; Town Hall missing |
| | PD-04 *Meethi Baoli*: Katra Girdhari, the courtyard market | Missing |
| | PD-05 *Jhalar Bazaar*: paratha smoke, the jewellers' scales | Missing |
| | PD-06 *Kucha Gulab Rai*: the scorched door, the poet's haveli | Missing |
| | PD-07 *Kagazi Bazaar*: the Metro stair and the brass pots | Missing (station pin only) |
| | PD-08: three domes, two minarets, the long steps | **Built** (Jama Masjid recipe) |
| | PD-09 *Bazaar Dastarkhwan*: kebab smoke and a tandoor | Missing |
| | PD-10 *Sitara Bazaar*: the east steps with the stalls | Steps built; stalls missing |
| | PD-11 *Daryaganj*: Delhi Gate in the road, the cinema hoarding | Gate stand-in; cinema missing |
| | PD-S1: the flag on the rampart | **Built** (Red Fort recipe) |
| 2 Station | ST-01: the station clock, Ajmeri Gate in the road | Gate stand-in; station front missing |
| | ST-02: GB Road's barred balconies | Missing |
| | ST-03 to ST-06 (*Musafir Bazaar*, *Sarai Road hotels*, *Gali Imli Wali*, *Patri Wali Basti*) | Missing |
| 3 Connaught Place | CP-01: the big flag in Central Park | **Built** (CP recipe) |
| | CP-02: the marquee of *Rajmahal Cinema* | Missing |
| | CP-03: the round tower on the Barakhamba corner | Missing |
| | CP-04 *Patal Bazaar*: the sunken dome and stair mouths | Missing (pin only) |
| | CP-05 *Pahadi Market*: the stand's neem tree and tea stall | Missing |
| | CP-06: Jantar Mantar's red instruments and banners | Stand-in |
| | CP-07: Agrasen ki Baoli, steps into the dark | Stand-in |
| 4 ITO | IT-01: the skywalk and Vikas Minar | Missing |
| | IT-02: Khooni Darwaza in the median | Stand-in |
| | IT-03: the stone pillar on the Kotla ruin | Stand-in |
| | IT-04: Purana Qila's gate above the water | Stand-in (one of two tiles baked) |
| | IT-05: Raj Ghat's platform and flame | Stand-in |
| | IT-S1: the High Court dome | Missing |
| 5 Raisina | RL-01: India Gate | **Built** |
| | RL-02: the dome framed by North and South Block | Backdrop; not baked. **Planned** |
| | RL-03 *Nawab Market*, RL-04 Lodhi Garden's big dome, RL-S1 *Rajdhani Gymkhana*, RL-S2 *Rajdhani Golf Club*, RL-S3 *Amaltas Lane bungalow* | Missing; not baked |
| | RL-H1: the dome behind you, the Gate ahead | Gate built; palace backdrop; lawns not baked. **Planned** |
| 6 Kashmere Gate | KG-01: the ISBT roof; KG-02: the double-arched Kashmere Gate | Missing; not baked |
| | KG-03 *Kashti Ghat* boats, KG-S1 *Purana Yard* tower | Missing |
| | KG-04: the red towers of the Old Delhi station | Missing (pin only) |
| 7 Jamna paar | JP-01 to JP-05, JP-H2 (Laxmi Nagar and invented places) | Missing; not baked |
| | JP-H1: Loha Pul's iron trusses | Missing (planned P11-005) |
| 8 South spine | SS-01 AIIMS Gate 1, SS-02 *Rajdhani Haat*, SS-03 *Nalini Nagar*, SS-04 *Gali Qawwal* (Nizamuddin), SS-06 Nizamuddin station footbridge, SS-07 *Rangrez Gali* | Missing; not baked |
| | SS-05: Humayun's Tomb, the white dome on red stone | Backdrop |
| 9 Hauz Khas and Mehrauli | HM-02 Hauz Khas tank and madrasa, HM-04 the tomb on the mound, HM-05 the stepwell and twin tomb, HM-06 Lal Kot walls, HM-01, HM-07, HM-S1 (invented) | Missing; not baked |
| | HM-03: Qutub Minar | Backdrop |
| 10 Airport road | AR-01 T3 control tower and the big hands, AR-02 *Udaan City* hotels (Aerocity), AR-03 *Mehmaanpur*, AR-S1 the apron, AR-H1 Dhaula Kuan | Missing; not baked |
| 11 Gurugram | GG-01 *Cyber Adda* (Cyber Hub), GG-02 Cyber City Tower 9, GG-03, GG-04 *Mall Mile*, GG-H1, GG-H2 the toll gantry | Missing; not baked |
| 12 The Ridge | RG-01 Malcha Mahal, RG-02 the Hanuman statue, RG-03, RG-04 Bhuli Bhatiyari ka Mahal, RG-H1 the crest lookout | Missing; not baked |

## 4. Real landmarks inside the 12 districts that are in none of these lists

For the owner to choose. Nothing here is planned yet. Value to the game means: a Delhiite names it, it sits on a road or block the story uses, and it can be seen from where the player goes.

Top 8, most valuable first:
1. **Parliament House** (old round house and the new one), Raisina. In view from Vijay Chowk, where the planned Raisina work goes; Sansad Marg points at it from CP. The Raisina study keeps a backdrop slot for it.
2. **Lakshmi Narayan Temple (Birla Mandir)**, Mandir Marg, Ridge district edge, 1 km from CP. The best known temple in the centre. Quiet ground.
3. **Hanuman Mandir, Connaught Place**, CP-02. The block already names "the lane by the temple" with its bangle sellers. Small, cheap and in the built area.
4. **Nizamuddin Dargah**, SS-04. The block's qawwali nights need it. Quiet ground.
5. **Safdarjung Tomb**, Lodhi Road at Aurobindo Marg, South spine. The last garden tomb of Delhi, on a fast drive.
6. **Statesman House and Palika Kendra**, CP edges. The owner named them (task P2-087). Recognisable office towers in the built area.
7. **Sacred Heart Cathedral and Gole Dak Khana**, west of CP. The CP backdrop line mentions "the cathedral and round post office". They frame the road to Bangla Sahib.
8. **St James' Church**, Kashmere Gate. The oldest church in Delhi, beside the KG-02 gate.

Also worth a look:
- Raisina and Lutyens: Gurudwara Rakab Ganj, National Museum, Teen Murti Bhavan, Gandhi Smriti.
- ITO: Bharat Mandapam (the Pragati Maidan hall; only its Metro pin exists).
- South spine: Sabz Burj on the Nizamuddin roundabout, India Habitat Centre.
- Mehrauli: Yogmaya Temple, the dargah of Qutbuddin Bakhtiar Kaki, the Iron Pillar and Alai Darwaza (inside the Qutub block).
- Airport road: the Shiva statue at Mahipalpur on NH-48, Aerocity's real hotel strip (the game has the invented *Udaan City*).
- Gurugram: Ambience Mall at the border on NH-48 (the game has the invented *Mall Mile*; malls get parody names, no real brands). The Vasant Kunj malls are a place on Nelson Mandela Marg since P2-215, not built.

## 5. The owner's examples, checked

| Example | Answer |
|---|---|
| Sis Ganj | In the game as a stand-in block; it is the PD-02 anchor |
| Nizamuddin Dargah | In no list (top 8, number 4) |
| Safdarjung Tomb | In no list (top 8, number 5) |
| Lodhi Garden | The RL-04 anchor; not baked |
| Kashmere Gate | The KG-02 anchor; not baked |
| St James' Church | In no list (top 8, number 8) |
| National War Memorial | **Built** |
| Parliament | In no list (top 8, number 1) |
| New Delhi station | Pin only; the ST-01 anchor (the station clock) |
| Aerocity | The invented *Udaan City* block AR-02; not baked |
| Ambience Mall | In no list; the invented *Mall Mile* GG-04 plays the mall's part |
| Bangla Sahib | Not in the registry; outside the pilot build. **Planned: P2-276, P2-277, P2-279, P2-280** |
| Rashtrapati Bhavan | Backdrop; Vijay Chowk and Raisina Hill not baked. **Planned: P2-276, P2-278, P2-281 to P2-283** |

## 6. What is planned (2026-11-20)

All wait for the golden street (P2-165) and the replan after it (P2-166).
- P2-276: bake the pilot's south-west edge (Kartavya Path west, Vijay Chowk, Raisina Hill, the Bangla Sahib site) and add the registry entries.
- Gurudwara Bangla Sahib: P2-277 study, P2-279 the hall, dome, chhatris and nishan sahib, P2-280 the sarovar, forecourt, devotees and street edge, then the look-judge.
- Raisina: P2-278 study, P2-281 Rashtrapati Bhavan, P2-282 North Block, South Block and Vijay Chowk, P2-283 the drive from India Gate to the palace gates, then the look-judge.

To refresh this page: rerun the registry and placement (`npm run landmarks`, then a bake) and update the rows that changed.

## Owner watch list (2026-11-20)

The owner's rule: no separate build-first tasks. Keep a note; when work reaches a region, build the landmark there, only at its real place on the streets we copied, and only if it fits there. Places of worship under the GAME.md respect rule.

| Landmark | Region (district) | Where in the plan | Note |
|---|---|---|---|
| Gurudwara Bangla Sahib | CP west edge, Ashoka Road and Bangla Sahib Road (both in the final road network) | P2-087 note | Outside the pilot build today, inside the final map |
| Rashtrapati Bhavan, North and South Block | Raisina, RL-02 Vijay Chowk | P2-116 note | Built landmark, not backdrop |
| Parliament House | Raisina, seen from Vijay Chowk; Sansad Marg from CP | P2-116 note | Owner pick |
| Statesman House and Palika Kendra | CP edges (Barakhamba Road; Sansad Marg) | P2-087 | Owner pick, already named there |
| Safdarjung Tomb | South spine, Lodhi Road at Aurobindo Marg | First task that builds the South spine | Owner pick |
