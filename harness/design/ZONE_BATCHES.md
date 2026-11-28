# Zone batches (replan RP-97, 2026-11-26; audited by P2-577, 2026-11-27)

Owner, 2026-11-26: "I guess you are right. We can patch similar zones." (he means batch). Owner, 2026-11-27: "it should not miss out anything. It should be a proper district planning."

This page is the district plan: every one of the 82 blocks of `harness/design/map/block_sheet.json` (reach A 67, S 8, H 7; 12 districts), the batch that builds it, its study, build and gate tasks, every mission, owner landmark pick, station, flyover and corridor with its home, and an estimate from measured times. The prep lane (mode DISTRICT PREP LANE) works down this page: the district references P2-582 to P2-593 and the batch zone sheets P2-594 to P2-620, tagged lane prep once P2-578 teaches the task tool that lane. The street builders build in the order of "Batches in build order".

## The rule

Zones that share a look are built as one batch. A batch gets:

- one shared study, in two steps run by the prep lane ahead of the builders: a district reference (area sheets, layout studies, dated photos, target board entries, art-director) and the batch zone sheets (blueprint places, facts, fixed views, one delta list of at most 6 new kinds, and a draft plan of the build and gate tasks, builder);
- one round of delta props through intake, scored in one critic batch;
- one zone gate: one look-judge run with a page per zone, one verifier that reads every task's shots and numbers, one cost row per zone in GOLDEN_STREET.md section 11, `zones.mjs final` per zone.

Each zone keeps its own facts, its own fixed views in `harness/data/zone_views.json`, its own anchors and its own judge page. A zone that fails at the batch gate goes to its batch's second round alone; the others go final.

Per zone inside a batch the builder runs: fronts and ground, the anchor, dressing, life (by data), and fixes. Lights by the hour and the props round are one task each per batch. Every task fits the 90 minute time-box of FAST BUILD, so fronts and anchor are two runs, not one (PD-02 measured 2.8 h and 3.25 h for them).

Reach decides what a block gets:

- **A (walk, 67 blocks):** the full recipe, 6 to 8 eye views and a top view, judged on foot in three lights.
- **S (mission set, 8 blocks: PD-S1, IT-S1, RL-S1, RL-S2, RL-S3, KG-S1, HM-S1, AR-S1):** its batch builds the outside and the approach (fronts, the anchor, the gate or wall the mission opens) with 3 or 4 views. Its interior rooms are built with the mission that enters it, on the interior kit (P3-014), and judged with that mission.
- **H (drive-through hero strip, 7 blocks: RL-H1, JP-H1, JP-H2, AR-H1, GG-H1, GG-H2, RG-H1):** fronts and road-class dressing for driving speed, 4 drive views at 1.4 m in a car and a top view, judged at speed. No walk density of props.

The rolling plan: the batch zone sheets write `harness/state/plan_<batch>.json` (build and gate tasks by the recipe). The planner adds a batch's build and gate tasks when the street builders are two batches away from it, starting with P2-477 (after the PD-02 gate) for B1, B5 and B2. So a row below names build and gate ids where they exist, and otherwise the plan file and the planner that adds it.

## Coverage: 82 of 82

Every block is in exactly one batch or solo; none is left out, so no row needs a reason. Check it (prints the count, by kind and by reach, and any block missing):

```
node -e "const fs=require('fs');const b=JSON.parse(fs.readFileSync('harness/design/map/block_sheet.json','utf8')).blocks;const md=fs.readFileSync('harness/design/ZONE_BATCHES.md','utf8').split('\n');const c={};const bad=[];for(const x of b){const r=md.filter(l=>l.startsWith('| '+x.id+' |'));const k=r.length===1?r[0].split('|')[2].trim():'';if(!/^(B[0-9]+|solo)$/.test(k)){bad.push(x.id);continue}const t=k==='solo'?'solo':'batch';c[t]=(c[t]||0)+1;c['reach '+x.reach]=(c['reach '+x.reach]||0)+1}const ms=JSON.parse(fs.readFileSync('harness/data/milestones.json','utf8')).milestones.filter(m=>m.blocks);const mb=ms.filter(m=>m.blocks.some(id=>bad.includes(id)||!b.find(x=>x.id===id)));console.log((b.length-bad.length)+' of '+b.length+' blocks placed',JSON.stringify(c),'missing:',bad.join(',')||'none','| missions with every block placed:',(ms.length-mb.length)+' of '+ms.length)"
```

Printed on 2026-11-27: `82 of 82 blocks placed {"solo":3,"reach A":67,"batch":79,"reach S":8,"reach H":7} missing: none | missions with every block placed: 67 of 67`

## Solo zones

| Zone | Why solo | Study | Build | Gate | Left (h) |
|---|---|---|---|---|---|
| PD-01 Red Fort crossing, Netaji Subhash Marg | The golden corridor. Its finish is P2-165 (gate) and P2-308 (polish); its surroundings P2-437 to P2-439 | P2-146, P2-158 (done) | P2-159 to P2-164 (done), P2-437, P2-438, P2-439, P2-308 | P2-165 | 9.7 to 13.5 |
| PD-02 Chandni Chowk, east half | Measures the recipe pace (cost row for P2-477) | P2-366 (done) | P2-370, P2-371 (done), P2-372, P2-373, P2-374, P2-572 | P2-375 | 7.1 to 12.6 |
| ST-01 Ajmeri Gate forecourt | The M01 drop-off with a kit of its own (the Mughal gate in the road, the station front) | P2-368 | P2-382 to P2-387 | P2-388 | 15.2 to 21.7 |

## Batches in build order

Order: the first mission that claims a zone of the batch (`harness/data/milestones.json` `blocks`), so Act 1 is whole first. Sets are the building sets of `harness/data/zones.json` `districtZones`. "Waits for" names what must land before the batch's builds start (the prep tasks can run now).

| # | Batch | Zones | Shared look (sets) | First missions | Study (prep lane) | Build | Gate | Waits for |
|---|---|---|---|---|---|---|---|---|
| 1 | B1 Old city galis | PD-04, PD-05, PD-06, PD-07 | old_city_bazaar, old_city_lanes | M01, M04, M05, M06 and 6 more | P2-367 (PD-07); P2-594 zone sheets; P2-582 reference | P2-376 to P2-380 (PD-07 only); per zone by plan_B1.json, added by P2-477 | P2-381 (PD-07 only); batch gate by plan_B1.json | P2-477 |
| 2 | B5 Janpath and the Hailey lanes | CP-04, CP-05, CP-06, CP-07 | parks_and_gardens, commercial_midrise, institutional_offices | M01, M02, M12, M25 and 4 more | P2-390 (CP-05); P2-595 zone sheets; P2-583 reference | P2-286 (Patal Bazaar, CP-04); per zone by plan_B5.json, added by P2-477 | by plan_B5.json | P2-477 |
| 3 | B2 Chandni Chowk west and the bazaars | PD-03, PD-09, PD-10 | old_city_bazaar, old_city_lanes | M01, M05, M06, M08 and 3 more | P2-596 zone sheets; P2-582 reference | per zone by plan_B2.json, added by P2-477 | by plan_B2.json | P2-477 |
| 4 | B4 Connaught Place circles | CP-01, CP-02, CP-03 | colonial_cbd | M02, M55, M62 | P2-597 zone sheets; P2-583 reference | P2-111 (Central Park railings), P13-001 (Connaught Place Metro, built station); per zone by plan_B4.json, added by the planner two batches ahead | by plan_B4.json | nothing (pilot set) |
| 5 | B6 ITO offices | IT-01, IT-02, IT-S1 | institutional_offices | M03, M09, M25, M29 and 3 more | P2-598 zone sheets; P2-584 reference | per zone by plan_B6.json, added by the planner two batches ahead | by plan_B6.json | nothing (pilot set) |
| 6 | B7 Ruins by the river | IT-03, IT-04, IT-05 | ruins_park | M03, M53 | P2-599 zone sheets; P2-584 reference | per zone by plan_B7.json, added by the planner two batches ahead | by plan_B7.json | IT-04: one Purana Qila tile not in the pilot set |
| 7 | B3 Jama Masjid, Daryaganj and the fort set | PD-08, PD-11, PD-S1 | heritage_fort_precinct, commercial_midrise | M09, M10, M12, M14 and 3 more | P2-600 zone sheets; P2-582 reference | P5-001 (Parade Ground car park, the M10 set, sits in PD-01); per zone by plan_B3.json, added by the planner two batches ahead | by plan_B3.json | nothing (pilot set) |
| 8 | B12 Laxmi Nagar | JP-01, JP-02, JP-03, JP-04 | mixed_midrise | M11, M28, M34, M39 and 2 more | P2-601 zone sheets; P2-587 reference | P7-011 (Laxmi Nagar Metro, built station), P11-008 (the M40 den, JP-04); per zone by plan_B12.json, added by the planner two batches ahead | by plan_B12.json | P2-213, P2-579 (JP-01, JP-02, JP-03, JP-04 not in the pilot set) |
| 9 | B22 Cyber City | GG-01, GG-02, GG-03 | commercial_midrise | M12, M13, M21, M23 and 1 more | P2-602 zone sheets; P2-592 reference | per zone by plan_B22.json, added by the planner two batches ahead | by plan_B22.json | P2-213, P2-580 (GG-01, GG-02, GG-03 not in the pilot set) |
| 10 | B23 Gurugram edge | GG-04, GG-H1, GG-H2 | government_colony_market, commercial_midrise, open_ground | M12, M20, M23 | P2-603 zone sheets; P2-592 reference | P8-009 (exit X1, the Gurugram toll); per zone by plan_B23.json, added by the planner two batches ahead | by plan_B23.json | P2-213, P2-580 (GG-04, GG-H1, GG-H2 not in the pilot set) |
| 11 | B24 Paharganj bazaars | ST-02, ST-03, ST-05 | old_city_bazaar, old_city_lanes | M15, M16, M17, M50 and 1 more | P2-604 zone sheets; P2-585 reference | per zone by plan_B24.json, added by the planner two batches ahead | by plan_B24.json | nothing for ST-02 and ST-05 (pilot set); ST-03's west tile -7_-13 and Imperial Cinema wait for P2-579 (B24-ST03-E) |
| 12 | B10 Kashmere Gate transit | KG-01, KG-04, KG-S1 | transit, rail_land | M17, M18, M49 | P11-002 (reference boards, KG-S1 rail yard); P2-605 zone sheets; P2-586 reference | P11-006 (rail yard, KG-S1), P11-009 (level crossings); per zone by plan_B10.json, added by the planner two batches ahead | by plan_B10.json | P2-213, P2-579 (KG-01 not in the pilot set) |
| 13 | B11 Purza Bazaar and the ghat | KG-02, KG-03 | old_city_bazaar, riverside | M18, M52 | P2-606 zone sheets; P2-586 reference | P11-007 (boats on the Yamuna); per zone by plan_B11.json, added by the planner two batches ahead | by plan_B11.json | P2-213, P2-579 (KG-02 and KG-03 not in the pilot set: tiles -1_-24, 0_-24, 3_-23, 4_-23, P2-606) |
| 14 | B8 Lutyens set pieces | RL-S1, RL-S2, RL-S3, RL-04 | walled_compounds, open_ground, lutyens_bungalow, ridge_forest | M19, M22, M35, M59 and 1 more | P2-607 zone sheets; P2-588 reference | per zone by plan_B8.json, added by the planner two batches ahead | by plan_B8.json | P2-213, P2-581 (RL-S1, RL-S2, RL-S3, RL-04 not in the pilot set: tiles -10_6, 2_7, 3_7, 4_7, -5_3, -5_8, -4_8, P2-607) |
| 15 | B14 AIIMS and the colony markets | SS-01, SS-02, SS-03, SS-07, RL-03 | hospital_campus, government_colony_market, government_quarters | M19, M20, M26, M43 and 1 more | P2-608, P2-609 zone sheets; P2-589, P2-588 reference | P7-003 (South spine for Act 2: SS-01, SS-02, SS-03); per zone by plan_B14.json, added by the planner two batches ahead | by plan_B14.json | P2-213, P2-581 (SS-01, SS-02, SS-03, SS-07, RL-03 not in the pilot set: tiles -7_16, -7_15, -6_16, -6_15, -7_13, -6_13, -11_12, -10_12 for SS-01 to SS-03, P2-608; -2_12 for SS-07, -2_5, -1_5 for RL-03, P2-609) |
| 16 | B21 Terminal 3 and the apron | AR-01, AR-S1, AR-H1 | institutional_offices, open_ground | M20, M35, M37, M38 | P2-610 zone sheets; P2-591 reference | P8-008 (the airport as designed: wall, runways, apron, T3 road); per zone by plan_B21.json, added by the planner two batches ahead | by plan_B21.json | P2-213, P2-580 (AR-01, AR-S1, AR-H1 not in the pilot set) |
| 17 | B20 Aerocity and Mehmaanpur | AR-02, AR-03 | hotel_strip | M21, M36 | P2-611 zone sheets; P2-591 reference | per zone by plan_B20.json, added by the planner two batches ahead | by plan_B20.json | P2-213, P2-580 (AR-02, AR-03 not in the pilot set) |
| 18 | B16 Hauz Khas and the village | HM-01, HM-02, HM-04 | urban_village, ruins_park, government_colony_market | M26, M33 | P2-612 zone sheets; P2-590 reference | P7-006 (Hauz Khas for Act 3: HM-01, HM-02); per zone by plan_B16.json, added by the planner two batches ahead | by plan_B16.json | P2-213, P2-581 (HM-01, HM-02, HM-04 not in the pilot set) |
| 19 | B18 Farmhouses | HM-07, HM-S1 | walled_compounds | M27, M32 | P2-613 zone sheets; P2-590 reference | P8-004 (Khanna's farmhouse, the M27 set); per zone by plan_B18.json, added by the planner two batches ahead | by plan_B18.json | P2-213, P2-581 (HM-07, HM-S1 not in the pilot set) |
| 20 | B19 The Ridge | RG-01, RG-02, RG-03, RG-04, RG-H1, HM-06 | ridge_forest, ruins_park | M27, M31, M33, M44 | P2-614, P2-615 zone sheets; P2-593, P2-590 reference | P8-002 (Sanjay Van, the Lal Kot walls, HM-06), P2-557 (Ridge forest on the rough pass); per zone by plan_B19.json, added by the planner two batches ahead | by plan_B19.json | P2-213, P2-581 (RG-01, RG-02, RG-03, RG-04, RG-H1, HM-06 not in the pilot set) |
| 21 | B15 Nizamuddin | SS-04, SS-05, SS-06 | old_city_lanes, ruins_park, transit | M29, M30 | P2-616 zone sheets; P2-589 reference | per zone by plan_B15.json, added by the planner two batches ahead | by plan_B15.json | P2-213, P2-581 (SS-04, SS-05, SS-06 not in the pilot set) |
| 22 | B13 The river and the basti | JP-05, JP-H1, JP-H2 | basti, open_ground, riverside | M34, M39, M46, M47 and 2 more | P11-002 (reference boards: floodplain, basti, Loha Pul); P2-617 zone sheets; P2-587 reference | P11-003, P11-004, P11-005, P11-010; per zone by plan_B13.json, added by the planner two batches ahead | by plan_B13.json | P2-213, P2-579 (JP-05, JP-H1, JP-H2 not in the pilot set); JP-H1: one tile in the pilot set |
| 23 | B25 Sarai Road and the rail basti | ST-04, ST-06 | hotel_strip, basti | M41, M51 | P2-618 zone sheets; P2-585 reference | per zone by plan_B25.json, added by the planner two batches ahead | by plan_B25.json | nothing (pilot set) |
| 24 | B9 The ceremonial axis | RL-01, RL-02, RL-H1 | ceremonial_avenue, lutyens_government | M60, M61 | P2-619 zone sheets; P2-588 reference | P2-252 (India Gate zone, RL-01; may run ahead in the pilot); per zone by plan_B9.json, added by the planner two batches ahead | by plan_B9.json | P2-213, P2-581 (RL-02, RL-H1 not in the pilot set) |
| 25 | B17 Qutub and the Archaeological Park | HM-03, HM-05 | ruins_park | none yet (Act 3 seeds, free roam) | P2-620 zone sheets; P2-590 reference | per zone by plan_B17.json, added by the planner two batches ahead | by plan_B17.json | P2-213, P2-581 (HM-03, HM-05 not in the pilot set) |

Changes in this audit: B2 starts with M01 (PD-10 is the M01 pickup), not M05, so it moves up to third; B23 starts with M12 (GG-H2) and B21 with M20 (AR-H1), so both move up; the order is now strictly by first mission. Membership is unchanged.

### The block sheet and milestones.json disagree on 17 blocks

The block sheet's `uses` text is the older draft; `milestones.json` `blocks` is the checked list (milestones_places_check.mjs, 0 mismatches against STAGE3_PLAY.md), so this page uses milestones.json. The fix of the sheet text goes with P2-210 (map data as checked data).

| Block | In the sheet only | In milestones.json only |
|---|---|---|
| `PD-02` | - | M67 |
| `PD-03` | - | M67 |
| `PD-04` | - | M17 |
| `PD-08` | M05 | - |
| `PD-10` | - | M05 |
| `PD-11` | - | M09, M10 |
| `ST-01` | M51 | - |
| `ST-03` | M41 | - |
| `CP-02` | M02, M55 | - |
| `CP-05` | M02, M08 | M01 |
| `CP-06` | - | M12 |
| `IT-01` | M09 | M45 |
| `IT-04` | M46 | - |
| `RL-03` | - | M19 |
| `JP-01` | - | M28 |
| `GG-02` | - | M23 |
| `RG-H1` | - | M44 |

## Every block, by batch

Anchor, interiors, schedule and other uses are the block sheet's words; missions are from `milestones.json`. Pilot: in the pilot set today (the rest has roads and ground in the frame bake, no buildings yet).

| Block | Batch | Reach | Name | Anchor | Interiors | Schedule | Missions | Other uses | Pilot |
|---|---|---|---|---|---|---|---|---|---|
| PD-01 | solo | A | Red Fort crossing, Netaji Subhash Marg | Lahori Gate and the flag above it | Radio Market phone stalls (shopfronts). Parade Ground car park, two levels below ground. | retail | M01, M09, M10, M57, M67 | Chain 2. First sight of the Red Fort. Stamp. | yes |
| PD-02 | solo | A | Chandni Chowk, east half | The fountain chowk and the gold dome of the gurudwara (quiet ground) | Shopfronts. Roshni Mahal roof studio (M57). Chandni Chowk Metro gate. | retail | M04, M06, M57, M67 | Rickshaw and porter fares. Kite fights on the roofs. | yes |
| ST-01 | solo | A | Ajmeri Gate forecourt | The station clock, and Ajmeri Gate standing in the road | Station concourse (hub). The long foot bridge over every platform, with stairs down to platforms 1 and 16, where trains stop. New Delhi Metro gate. A chai stall with seats. | transit | M01, M07, M08 | Station fares. Chain 13. | yes |
| PD-04 | B1 | A | Meethi Baoli | Katra Girdhari: a three-storey courtyard market with the best roof in the old city | Spice godown shopfronts. Katra Girdhari courtyard, stairs and roof. | wholesale | M17, M63 | Chain 7 Kabootarbaaz. Activity: collect the debt. Rooftop view stamp. | yes |
| PD-05 | B1 | A | Jhalar Bazaar and Kucha Zargaran | Paratha smoke at the lane mouth and the jewellers' scales | Shopfronts: bridal trim, silver, a paratha shop with seats. | retail | M04, M05 | Chain 3 Band master (moved here). Gali cricket. | yes |
| PD-06 | B1 | A | Kucha Gulab Rai and Kucha Shayar | The scorched godown door, and the poet's haveli with its blue arch | The old godown and its cellar (M42, M64). The fire building roof (M63). Danny's cellar safe house (hub). | resi | M04, M06, M42, M63, M64 | Chains 2 and 4. A 6:10 mark. | yes |
| PD-07 | B1 | A | Kagazi Bazaar and Kitab Sadak | The crossroads with the Metro stair and the brass pots stacked to the first floor | Kagazi Bazaar Metro, fully built: the deepest station. Party office (M58). Metro works tunnel and the boring machine platform (M58). Guru Mangal Akhada yard. | wholesale | M01, M04, M08, M58 | Chain 10 Akhada. | yes |
| CP-04 | B5 | A | Patal Bazaar and the Janpath mouth | The sunken dome and the stair mouths in the lawn | Patal Bazaar, two rings of stalls (hub). Underground car park, two levels. | retail | M12, M55 | Fixer jobs: phones and parts. | yes |
| CP-05 | B5 | A | Pahadi Market, Janpath | The stand's neem tree and its tea stall | A chai stall with seats (hub). Stall shopfronts. | retail | M01, M25 | Chain 1. Stand fares and rival autos. Free drive start. | yes |
| CP-06 | B5 | A | Jantar Mantar and the protest road | The red instruments and the banners tied to the railings | Police HQ lobby, evidence room, records basement (M33, M54). | office | M12, M33, M54, M56 | Chain 11 ends here. Protest and pickpocket calls. | yes |
| CP-07 | B5 | A | Agrasen ki Baoli and the Hailey lanes | The steps going down into the dark | The stepwell itself, 15 m deep. | heritage | M02 | Chain 4. A 6:10 mark. Night visit. | yes |
| PD-03 | B2 | A | Chandni Chowk, west half | Town Hall and the mosque gate closing the street | Shopfronts. The witness's shop (M05). | retail | M05, M06, M63, M67 | Chain 2. | yes |
| PD-09 | B2 | A | Bazaar Dastarkhwan | Kebab smoke and a tandoor glowing at the lane mouth | One dhaba with seats (hub). Shopfronts. | food | M05, M08 | Night fares for the driver. Chain 12 (a ghost fare ends here). | yes |
| PD-10 | B2 | A | Sitara Bazaar and the Itwar Bazaar ground | The east steps seen from the road, with the stalls spilling down | Jama Masjid Metro gate. Stall shopfronts. | retail | M01, M05, M10 | Fixer jobs (stolen goods). Sunday-only market. | yes |
| CP-01 | B4 | A | Inner Circle and Central Park | The big flag in Central Park | Colonnade shopfronts. Connaught Place Metro, fully built: two levels under the park. One bar (hub). Roof terrace route on two blocks. | retail | M02, M55, M62 | Chain 1 Akhbaar Chacha. CP laps. Stamp. | yes |
| CP-02 | B4 | A | Outer Circle west: the cinema corner | The marquee of Rajmahal Cinema | Cinema lobby front. Two foot subways. | retail | none | Fares. | yes |
| CP-03 | B4 | A | Outer Circle east: the Barakhamba mouth and Shanti Market | The round tower on the Barakhamba corner | Tower stair and roof (M62). Shopfronts. | office | M02, M62 | Fares. | yes |
| IT-01 | B6 | A | ITO crossing | The skywalk and Vikas Minar behind it | Thana Indraprastha: desk, lock-up, yard (hub). ITO Metro gate. | office | M03, M25, M45, M53 | Crash and barricade calls. Flyover sprint. | yes |
| IT-02 | B6 | A | Press row, Bahadur Shah Zafar Marg | Khooni Darwaza: a dark gate in the median | NewsTez studio and edit room (M29). The newspaper lot. | office | M09, M29 | Chain 1. Missing page hunt. | yes |
| IT-S1 | B6 | S | The High Court on Sher Shah Road | The court dome | Court corridor and registry room. | set | M46 | - | yes |
| IT-03 | B7 | A | Feroz Shah Kotla ruins | The old stone pillar on top of the stepped ruin | Ruin cells, open. | heritage | M03 | Chain 12. Fixer night meets. A letter collectible. | yes |
| IT-04 | B7 | A | Purana Qila lake and the zoo gate | The fort gate above the water | None. | heritage | none | Chain 15 Chidiyaghar.. Stamp. | yes, one Purana Qila tile not in the pilot set |
| IT-05 | B7 | A | Raj Ghat | The black platform and its flame | None. | heritage | M53 | Stamp. | yes |
| PD-08 | B3 | A | Jama Masjid, steps and gates | Three domes, two minarets, the long steps | None. | heritage | none | First sight. Stamp. Photo spot down to the Red Fort. | yes |
| PD-11 | B3 | A | Daryaganj: Itwari Kitab Bazaar and Dilruba Talkies | Delhi Gate in the road, and the cinema's hand-painted hoarding | Cinema lobby. Ira Bose's office (M12, M55). Shopfronts. | retail | M09, M10, M12, M14, M55 | Missing page 1. Sunday book hunt. | yes |
| PD-S1 | B3 | S | Red Fort: Lahori Gate, the covered bazaar, the ramparts | The flag on the rampart | Covered bazaar arcade. Rampart stairs and walk. | set | M65, M66 | - | yes |
| JP-01 | B12 | A | Laxmi Nagar market on Vikas Marg | Metro pillar 54 with its wall of posters | Laxmi Nagar Metro, fully built: an elevated platform over the market. Shopfronts. | resi | M11, M28, M39, M47 | Home stand fares. Metro race. | no |
| JP-02 | B12 | A | Kiran Mohalla | The water tank tower at the lane mouth | Bittu's home (hub). | resi | M11, M28, M34 | Chain 2 ends here. Gali cricket. | no |
| JP-03 | B12 | A | Topper Gali | The wall of toppers' photographs | One classroom. | resi | none | Chain 8 Neetu's exam. Coaching crowd fares. | no |
| JP-04 | B12 | A | Gali Kabadi Wali | The scrap yard's hill of bicycles | The den: stairs, three floors, roof (M40). | resi | M40 | Fixer East Delhi deals. | no |
| GG-01 | B22 | A | Cyber Adda | The open-air stage in the court | One bar (hub). Food court. | nightlife | M13 | Chain 6. Late night fares. | no |
| GG-02 | B22 | A | Cyber City towers and Tower 9 | Tower 9: the one with the blue crown | Rooftop bar and parking ramps (M13). Tower 9 basement, tanker bay, counting room, control room, vault (M21, M24). Cyber City Rapid Metro gate. | office | M12, M13, M21, M23, M24 | - | no |
| GG-03 | B22 | A | Jhatpat Gali | Fifty parked delivery bikes | A tea stall with seats. | food | none | Chain 6 Jhatpat riders. Delivery jobs. | no |
| GG-04 | B23 | A | Mall Mile | The Metro station bridging the road | One mall atrium, ground floor. | retail | none | Fares. Fixer jobs. Rapid Metro race. | no |
| GG-H1 | B23 | H | Sector 99A | A tower crane lit at night | The tanker yard. | highway | M23 | Night auto race. | no |
| GG-H2 | B23 | H | Border Naka | The toll gantry | None. | highway | M12, M20 | courier chase. | no |
| ST-02 | B24 | A | GB Road | A long row of barred balconies over pipe and motor shops | The stairs and two floors of one house (M15). The money men's office (M16). Hardware shopfronts. | wholesale | M15, M16, M17 | Chain 11. Cop rescue calls only. | yes |
| ST-03 | B24 | A | Musafir Bazaar | The neon tangle and the bazaar's gate arch | Shopfronts. One rooftop cafe (roof access). One hotel lobby. | nightlife | M50, M51 | Fixer jobs: hotel contacts. | yes |
| ST-05 | B24 | A | Gali Imli Wali | The tamarind tree at the lane bend | Danny's room (hub). | resi | M51 | Fixer hub.  chase lanes. | yes |
| KG-01 | B10 | A | ISBT | The long roof of the bus bays under the flyover | Terminal hall (hub). Bus bays. | transit | M17, M18 | Arrivals fare rush. Smuggling-by-bus jobs. | no |
| KG-04 | B10 | A | Old Delhi station | The red towers of the station front | Booking hall. Platform 1 and the foot bridge to platforms 2 and 3. | transit | none | Arrival fares to the old city. Chain 13. Stamp. | yes |
| KG-S1 | B10 | S | Purana Yard | The water tower and the signal gantry | Wagons to climb. A signal cabin. | set | M49 | Start of the train race. | yes |
| KG-02 | B11 | A | Kashmere Gate and Purza Bazaar | The double-arched gate | Kashmere Gate Metro gate. Parts shopfronts. | retail | none | Fixer parts jobs. Stamp. | no |
| KG-03 | B11 | A | Kashti Ghat | A row of painted boats | A boatman's shed. | river | M18, M52 | Chains 2 and 12. Boat ride at dawn. | yes |
| RL-S1 | B8 | S | Rajdhani Gymkhana | The white portico | Lounge, ballroom, lawn. | set | M19, M22, M35 | - | no |
| RL-S2 | B8 | S | Rajdhani Golf Club | A tomb on the seventh fairway | Club veranda. The course. | set | M59 | - | no |
| RL-S3 | B8 | S | The bungalow on Amaltas Lane | A white bungalow behind a hedge and a guard hut | Bungalow: veranda, three rooms, staff quarters. | set | M60 | - | no |
| RL-04 | B8 | A | Lodhi Garden corner | The big dome among the trees | None. | lutyens | none | Stamp. Atmosphere. A 6:10 mark. | no |
| SS-01 | B14 | A | AIIMS gates and the Seva hospital | Gate 1, and the pavement of waiting families | Seva hospital: lobby, ward, billing office (M20, M43, M48). Night shelter. Foot subway. | hospital | M20, M26, M43, M48 | Chain 13 Bahar wale. Ambulance run. | no |
| SS-02 | B14 | A | Fauji Market and Rajdhani Haat | The haat's thatched gate | Covered market lanes. Food court seats (hub). Fauji Market Metro gate. | retail | M48 | Two stamps. | no |
| SS-03 | B14 | A | Nalini Nagar Market | The banyan in the middle with clothes hanging from it | Stall shopfronts. | retail | none | Activity: haggling. Fixer debt job. Fares. | no |
| SS-07 | B14 | A | Rangrez Gali | A mural of a woman three storeys tall | None. | resi | M43 | Photo spot. | no |
| RL-03 | B14 | A | Nawab Market | The middle lane of the U-shaped market | One cafe with seats (hub). Shopfronts. | retail | M19, M26 | Fixer jobs: rich clients. Cafe fares. | no |
| AR-01 | B21 | A | Terminal 3 forecourt | The control tower and the big hands on the wall | Departures hall front (hub). Terminal 3 Metro gate. | transit | M35, M38 | Airport fare rush. Stamp. | no |
| AR-S1 | B21 | S | The apron and the perimeter road | A parked wide-body under floodlights | Aircraft stairs. A baggage tug. | set | M38 | - | no |
| AR-H1 | B21 | H | Dhaula Kuan cloverleaf | The Metro viaduct crossing the loops | None. | highway | M20, M35, M37 | Cloverleaf time trial. | no |
| AR-02 | B20 | A | Udaan City hotel block | A hotel porch with a fountain | Lobby, one room, service stairs (M36). | hotel | M36 | Fixer smuggling jobs. | no |
| AR-03 | B20 | A | Mehmaanpur | The wall of neon hotel names | The dhaba (hub). | hotel | M21 | Fixer place. Chain 6. | no |
| HM-01 | B16 | A | Talaab Wali Gali | Fairy lights over a lane two metres wide | One bar with a terrace (hub). Two stairwells. | nightlife | M26 | Chain 5 Reel Pinky. Night fares with twists. | no |
| HM-02 | B16 | A | Hauz Khas tank and madrasa ruins | The tomb dome above the water | Ruin halls, open. | heritage | M26 | Stamp. Night visit. | no |
| HM-04 | B16 | A | Phoolwalon ki Gali | The tomb on the mound at the street's end | Bakshi's map room. | retail | M33 | Chain 4 The cartographer. | no |
| HM-07 | B18 | A | Shehnai Farms | A lit gate with a horse and a brass band | The lawn and the stage. | nightlife | M32 | Baraat chase. Chain 3 last ride.  passes. | no |
| HM-S1 | B18 | S | Khanna's farmhouse, Amrai Lane | A high wall with bougainvillea and two cameras | House: hall, study, pool lawn, kennels. | set | M27 | - | no |
| RG-01 | B19 | A | Malcha Mahal | The steps where the woman sits | The lodge's halls, open ruin. | forest | M31, M44 | Chain 12 The ghost fares. Fog nights. | no |
| RG-02 | B19 | A | The Hanuman statue block | The statue | Hanuman Murti Metro gate. | retail | none | First sight. Stamp. Metro race start. | no |
| RG-03 | B19 | A | Purani Rangshala | The stone tiers in the trees | The stage and its back rooms, open ruin. | forest | M44 | Chain 12 The ghost fares. Fixer night meets. A 6:10 mark. | no |
| RG-04 | B19 | A | Bhuli Bhatiyari ka Mahal | The arched gate and its board: no entry after sunset | The lodge court, open ruin. | forest | none | Chain 4 (a pin). Night visit. Collectible. | no |
| RG-H1 | B19 | H | Upper Ridge Road: the crest lookout | The rock lay-by at the crest | None. | forest | M44 | Ridge night run (a time trial in the dark). The fixer's quiet line from Paharganj to the airport road. Cop night pursuit. Photo spot. | no |
| HM-06 | B19 | A | Sanjay Van edge and the Lal Kot walls | The broken wall on the ridge line | None. | forest | M27, M33 | Chain 14 Raat ka chowkidar. Ghost story at night. | no |
| SS-04 | B15 | A | Gali Qawwal, Nizamuddin | The rose petal sellers | Shopfronts. | food | none | Qawwali nights. Stamp. Train arrival fares. | no |
| SS-05 | B15 | A | Humayun's Tomb forecourt | The white dome on red stone | None. | heritage | none | First sight. Stamp. | no |
| SS-06 | B15 | A | Nizamuddin station | The footbridge over six platforms | Concourse. CCTV room (M30). Platforms and parked trains. A small bus stand on the Ring Road side. | transit | M29, M30 | Arrival fares. | no |
| JP-05 | B13 | A | Bela basti | The big peepal and the hand pump | Rafiq's cousin's hut (hub in Act 4). | basti | M34, M39, M46, M47, M52 | Chain 9. Kites. | no |
| JP-H1 | B13 | H | Loha Pul | The iron trusses | None. | river | M50, M52 | Train race. | one tile in the pilot set |
| JP-H2 | B13 | H | Khadar tracks | A tube-well hut | None. | river | M39 | Floodplain fares. | no |
| ST-04 | B25 | A | Sarai Road hotels | Hotel signs stacked up both sides of the road | Jaggi's room (M41, M51). One hotel stair and roof. The fight yard. | hotel | M41, M51 | Activity: street fight rounds. | yes |
| ST-06 | B25 | A | Patri Wali Basti | The hand pump, and the wall along the tracks painted by the children | None: open doors and one courtyard. | basti | none | Chain 13 (a waiting family lives here). Fares. Cop calls. | yes |
| RL-01 | B9 | A | India Gate and the hexagon | India Gate | None. | lutyens | M60, M61 | First sight. Hexagon night laps. Stamp. | yes |
| RL-02 | B9 | A | Vijay Chowk and the Raisina slope | The dome, framed by the two blocks | None. | lutyens | M61 | Stamp. VIP route duty. | no |
| RL-H1 | B9 | H | Kartavya Path lawns | The dome behind you, the Gate ahead | Two foot underpasses. | lutyens | M61 | Evening walkers. Boat hire on the canal. | no |
| HM-03 | B17 | A | Qutub complex | Qutub Minar | None. | heritage | none | First sight. Stamp. Tourist fares. | no |
| HM-05 | B17 | A | Archaeological Park: the stepwell and the twin tomb | The stepwell's arcades going down | The stepwell, open. | heritage | none | Activity: ruins run. Night patrol. Collectible. | no |

## Missions and their batches

All 67 missions with blocks map to placed blocks. FD0 (free drive) has no blocks: it uses the whole city. "Whole after" is the last batch in the build order that the mission needs, so the mission can be played at the bar once that batch passes its gate.

| Mission | Blocks and their batches | Whole after |
|---|---|---|
| M01 Train at 6:10 (Driver) | PD-01 solo, PD-10 B2, PD-07 B1, ST-01 solo, CP-05 B5 | B2 |
| M02 Who wants the bag (Driver) | CP-01 B4, CP-03 B4, CP-07 B5 | B4 |
| M03 Barricade at ITO (Cop) | IT-01 B6, IT-03 B7 | B7 |
| M04 Chandni Chowk pickup (Fixer) | PD-02 solo, PD-05 B1, PD-06 B1, PD-07 B1 | B1 |
| M05 Lead to the Chowk (Cop) | PD-10 B2, PD-09 B2, PD-05 B1, PD-03 B2 | B2 |
| M06 First favour (Fixer, past story) | PD-02 solo, PD-03 B2, PD-06 B1 | B2 |
| M07 Wrong auto (Fixer, crossing) | ST-01 solo | the solo zones |
| M08 Nowhere to hide (Driver) | ST-01 solo, PD-07 B1, PD-09 B2 | B2 |
| M09 Khanna says drop it (Cop) | IT-02 B6, PD-11 B3, PD-01 solo | B3 |
| M10 Red Fort rush (merged finale) | PD-11 B3, PD-10 B2, PD-01 solo | B3 |
| M11 Ghar (Driver) | JP-02 B12, JP-01 B12 | B12 |
| M12 Paper trail (Cop) | CP-06 B5, CP-04 B5, PD-11 B3, GG-H2 B23, GG-02 B22 | B23 |
| M13 Madam (Fixer) | GG-01 B22, GG-02 B22 | B22 |
| M14 Daryaganj Sunday (Driver) | PD-11 B3 | B3 |
| M15 GB Road raid (Cop) | ST-02 B24 | B24 |
| M16 GB Road money (Fixer) | ST-02 B24 | B24 |
| M17 Way out (Driver) | ST-02 B24, PD-04 B1, KG-01 B10 | B10 |
| M18 Teen patti (Fixer, crossing at ISBT) | KG-01 B10, KG-03 B11 | B11 |
| M19 Gymkhana favour (Fixer) | RL-03 B14, RL-S1 B8 | B14 |
| M20 Free surgery (Cop) | SS-01 B14, AR-H1 B21, GG-H2 B23 | B21 |
| M21 Delivery partner (Driver) | AR-03 B20, GG-02 B22 | B20 |
| M22 Charity gala (Cop) | RL-S1 B8 | B8 |
| M23 Paani (Fixer) | GG-H1 B23, GG-02 B22 | B23 |
| M24 Tower heist (merged peak, all three) | GG-02 B22 | B22 |
| M25 Chai pe charcha (Driver) | CP-05 B5, IT-01 B6 | B6 |
| M26 Undercover ride (Cop) | RL-03 B14, SS-01 B14, HM-01 B16, HM-02 B16 | B16 |
| M27 Farmhouse (Fixer) | HM-S1 B18, HM-06 B19 | B19 |
| M28 Delivery killer (Driver) | JP-02 B12, JP-01 B12 | B12 |
| M29 Media trial (Fixer) | IT-02 B6, SS-06 B15 | B15 |
| M30 Platform 6 (Cop) | SS-06 B15 | B15 |
| M31 Haunted night (Cop) | RG-01 B19 | B19 |
| M32 Encounter (Cop, THE choice) | HM-07 B18 | B18 |
| M33 Inspector Rana / Wanted: Rana (Cop, two versions) | CP-06 B5, HM-04 B16, HM-06 B19 | B19 |
| M34 Hadtaal (Driver) | JP-02 B12, JP-05 B13 | B13 |
| M35 Kabir's run (Fixer) | RL-S1 B8, AR-H1 B21, AR-01 B21 | B21 |
| M36 Aerocity (Fixer) | AR-02 B20 | B20 |
| M37 Ramphal (Cop) | AR-H1 B21 | B21 |
| M38 Runway (merged peak, all three) | AR-01 B21, AR-S1 B21 | B21 |
| M39 Bela (Driver) | JP-05 B13, JP-01 B12, JP-H2 B13 | B13 |
| M40 Den (Cop) | JP-04 B12 | B12 |
| M41 Chacha (Fixer) | ST-04 B25 | B25 |
| M42 The fire night (Fixer flashback, playable) | PD-06 B1 | B1 |
| M43 Settlement (Driver) | SS-01 B14, SS-07 B14 | B14 |
| M44 Malcha (Driver) | RG-03 B19, RG-H1 B19, RG-01 B19 | B19 |
| M45 Maa (Cop) | IT-01 B6 | B6 |
| M46 Bulldozers (merged, converge) | IT-S1 B6, JP-05 B13 | B13 |
| M47 Gullu ki Maa / The witness (Cop, two versions) | JP-05 B13, JP-01 B12 | B13 |
| M48 Records (Fixer) | SS-01 B14, SS-02 B14 | B14 |
| M49 Rawat (Cop) | KG-S1 B10 | B10 |
| M50 Loha Pul (Driver, THE second choice) | ST-03 B24, JP-H1 B13 | B13 |
| M51 Jaggi's end (Fixer) | ST-04 B25, ST-05 B24, ST-03 B24 | B25 |
| M52 Kaala Paani (merged peak, all three) | JP-05 B13, JP-H1 B13, KG-03 B11 | B13 |
| M53 Chakka jam (Driver) | IT-05 B7, IT-01 B6 | B7 |
| M54 Counting day (Cop) | CP-06 B5 | B5 |
| M55 Ira (Fixer) | PD-11 B3, CP-01 B4, CP-04 B5 | B3 |
| M56 Jantar Mantar (merged crossing, Cop and Fixer) | CP-06 B5 | B5 |
| M57 106.1 (Driver) | PD-01 solo, PD-02 solo | the solo zones |
| M58 Tunnel (Fixer) | PD-07 B1 | B1 |
| M59 Golf Club (Fixer) | RL-S2 B8 | B8 |
| M60 Amma (Driver) | RL-S3 B8, RL-01 B9 | B9 |
| M61 Kartavya Path (Cop) | RL-02 B9, RL-H1 B9, RL-01 B9 | B9 |
| M62 Results (merged relay, all three) | CP-01 B4, CP-03 B4 | B4 |
| M63 Chandni Chowk rooftops (Fixer, then Driver) | PD-04 B1, PD-03 B2, PD-06 B1 | B2 |
| M64 Darwaza (Driver) | PD-06 B1 | B1 |
| M65 Rampart (merged finale part 1, all three) | PD-S1 B3 | B3 |
| M66 6:10 (merged finale part 2, THE ending choice) | PD-S1 B3 | B3 |
| M67 Aakhri sawari (epilogue drive, per ending) | PD-01 solo, PD-02 solo, PD-03 B2 | B2 |

## The owner's landmark picks

`harness/data/landmark_watch.json` does not exist yet (P2-288 writes it). The picks are the owner list (`harness/data/landmark_list.json`, 15), the watch list of LANDMARKS_STATUS.md (2026-11-20, 5 rows) and the owner picks of LANDMARKS_BY_DISTRICT.md (2026-11-20, 13 rows; inbox mmwo11dy6 and mmwo0mhgx). The owner's rule: no build-first tasks; each is built when its batch reaches it, at its real place on our streets, only if it fits there. Places of worship under the GAME.md respect rule.

| Pick | Source | Block | Batch | Today | Note |
|---|---|---|---|---|---|
| Red Fort | owner list | PD-01, PD-S1 | PD-01 solo, B3 | built (walls, Lahori Gate, Delhi Gate, flag) | the golden street stands in front of it |
| Digambar Jain Lal Mandir, in red | pick | PD-01 | PD-01 solo | kit recipe in red (P2-275, P2-433) |  |
| Gurudwara Sis Ganj Sahib | pick | PD-02 | PD-02 solo | signature front (P2-371); polish P2-572 | quiet ground |
| Gali Paranthe Wali | pick | PD-05 | B1 | none | the paratha lane mouth of Jhalar Bazaar stands for it |
| Jama Masjid | owner list | PD-08 | B3 | built | quiet ground, never entered in play |
| Connaught Place circle | owner list | CP-01 | B4 | built (ring blocks, flag) |  |
| Statesman House | watch | CP-03 | B4 | none | the Barakhamba corner |
| Palika Bazaar (Patal Bazaar) | pick | CP-04 | B5 | shown as buildings: wrong | P2-286: the park on top, the dome and stair mouths |
| Tibetan Market, Janpath | pick | CP-05 | B5 | none | P2-390 studies CP-05 |
| Jantar Mantar | owner list | CP-06 | B5 | stand-in |  |
| Palika Kendra | watch | CP-06 edge (Sansad Marg) | B5 | none |  |
| Gurudwara Bangla Sahib | watch | 240 m west of CP-06 (drive-through tile) | B5 | not in the pilot set | needs P2-579 (its site is in part 1) |
| Imperial Cinema | pick | 71 m west of ST-03 (OSM node/974361599, tile -8_-13, not in the pilot set) | B24 | none | P2-604: an edge item at its OSM spot, built by B24-ST03-E (plan_B24.json) after P2-579 |
| Sheila Cinema | pick | ST-04 (OSM way/351385942 on DBG Road, 33 m north of ST-05) | B25 | none | P2-585 and P2-604 place it in ST-04: the B25 zone sheets (P2-618) own it |
| India Gate | owner list | RL-01 | B9 (P2-252 may run ahead) | built |  |
| Hyderabad, Baroda, Patiala, Jaipur and Bikaner House | owner list | RL-01 | B9 (P2-252) | princely house kit stand-ins | scored against dated photos in P2-252 |
| North Block and South Block | watch | RL-02 (its anchor frames the dome between them) | B9 | not in the pilot set | needs P2-581 |
| Rashtrapati Bhavan | owner list, watch | 670 m west of RL-02 | B9 | backdrop | built, not backdrop (owner 2026-11-20); needs P2-581 |
| Parliament House | watch | RL-02 edge, seen from Vijay Chowk | B9 | none | needs P2-581 |
| Lodhi Garden and its tombs | pick | RL-04 | B8 | none | stand-in mass in P2-558 first |
| Nawab Market made to look like Khan Market | pick | RL-03 | B14 | none | the U-shaped market court |
| Lodhi Colony street art | pick | SS-07 (Rangrez Gali) | B14 | none | must have (owner) |
| Safdarjung Hospital opposite AIIMS | pick | SS-01 | B14 | none | across the road from AIIMS |
| INA market (Fauji Market) | pick, low priority | SS-02 | B14 | none |  |
| Safdarjung Tomb | watch | 559 m from SS-03, Lodhi Road at Aurobindo Marg | B14 | none | owner: the first South spine task; stand-in in P2-558 |
| Humayun's Tomb | owner list | SS-05 | B15 | backdrop | stand-in in P2-558 |
| Deer park by the Hauz Khas tank | pick, no compulsion | HM-02 | B16 | none | only if the area has room |
| Qutub Minar | owner list | HM-03 | B17 | backdrop | stand-in in P2-476 |
| Old iron bridge (Loha Pul) | pick | JP-H1 | B13 | one tile in the pilot set | P11-005 builds it |
| Lotus Temple | owner list | outside the map (1.2 km past SS-06) | none: skyline | backdrop | skyline only, by decision; P2-039 backdrop ring |
| Akshardham | owner list | 1.4 km east of JP-02, behind its own wall inside the edge | none: no play | backdrop | stand-in in P2-558; DEFERRED.md "Landmarks without play" |

The owner also asked where the two churches are (inbox mmwo0mhgx): Sacred Heart Cathedral with Gole Dak Khana stand west of CP on the road to Bangla Sahib (B5 edge, P2-583 places them) and St James' Church stands beside the Kashmere Gate (B11 edge, P2-586 places it). They are candidates, not picks: the batch study lists them for his choice. Every other candidate of LANDMARKS_BY_DISTRICT.md is read by its district reference task and offered the same way.

## Every landmark of the road map check (places_check.json)

The 41 landmark rows of `harness/design/map/roads/places_check.json`, each with its nearest block (0 m = inside it).

| Landmark | Block (distance) | Home |
|---|---|---|
| India Gate | RL-01 (0 m) | B9 |
| Rashtrapati Bhavan | RL-02 (670 m) | B9 edge, built (owner) |
| Red Fort | PD-S1 (0 m) | B3 |
| Jama Masjid | PD-08 (0 m) | B3 |
| CP Central Park flag | CP-01 (0 m) | B4 |
| Jantar Mantar | CP-06 (0 m) | B5 |
| Agrasen ki Baoli | CP-07 (0 m) | B5 |
| Vikas Minar | IT-01 (0 m) | B6 |
| Khooni Darwaza | IT-02 (0 m) | B6 |
| Feroz Shah Kotla ruins | IT-03 (0 m) | B7 |
| Raj Ghat | IT-05 (0 m) | B7 |
| Purana Qila | IT-04 (140 m) | B7 |
| Fatehpuri Masjid | PD-04 (0 m) | B1 |
| Kashmere Gate | KG-02 (0 m) | B11 |
| Old Delhi station | KG-04 (0 m) | B10 |
| New Delhi station | ST-01 (30 m) | ST-01 solo |
| Civic Centre tower | ST-01 (230 m) | ST-01 solo edge (skyline of the forecourt) |
| Barakhamba towers | CP-07 (280 m) | B4 edge (seen from CP-03) |
| Safdarjung's Tomb | SS-03 (559 m) | B14 edge (owner) |
| Lodhi tombs | RL-04 (0 m) | B8 |
| Humayun's Tomb | SS-05 (0 m) | B15 |
| Nizamuddin Dargah | SS-04 (0 m) | B15 |
| AIIMS | SS-01 (0 m) | B14 |
| Hauz Khas madrasa and lake | HM-02 (0 m) | B16 |
| Qutub Minar | HM-03 (0 m) | B17 |
| Lal Kot walls | HM-06 (0 m) | B19 |
| Malcha Mahal | RG-01 (0 m) | B19 |
| Hanuman statue | RG-02 (0 m) | B19 |
| Dhaula Kuan | AR-H1 (278 m) | B21 (AR-H1 edge) |
| Shiv Murti | AR-03 (314 m) | B20 edge (P2-558 stand-in) |
| Terminal 3 and the control tower | AR-01 (0 m) | B21 |
| Cyber City towers | GG-02 (0 m) | B22 |
| Loha Pul | JP-H1 (0 m) | B13 |
| Akshardham | JP-02 (1404 m) | stand-in behind its wall (P2-558), no play |
| Lotus Temple (skyline) | SS-06 (1201 m) | skyline (P2-039) |
| Chhatarpur temple spires (skyline) | HM-07 (1005 m) | skyline (P2-039) |
| Vasant Kunj malls | HM-06 (783 m) | drive-through on Nelson Mandela Marg (rough pass; DEFERRED.md since P2-215) |
| Purani Rangshala | RG-03 (0 m) | B19 |
| Bhuli Bhatiyari ka Mahal | RG-04 (0 m) | B19 |
| Signature Bridge (skyline) | JP-H1 (1250 m) | skyline (P2-039) |
| Ghazipur landfill | JP-02 (1070 m) | rough pass ground; play deferred (DEFERRED.md "Landmarks without play") |

## Stations

Metro: 31 design stations on 6 lines in `harness/design/map/roads/metro.json`, 27 with a gate (fast travel, P7-010: 20 gates with Act 2, 7 later per DEFERRED.md). The Metro layer itself (viaducts, pillars, station shells and gates) is one system task, P7-009; three stations are fully built: Connaught Place and Kagazi Bazaar (P13-001), Laxmi Nagar (P7-011). The batch dresses the street front of each gate and the stair mouth in its zone views. Rail: the 10 stations and halts of `tools/design_geo.mjs` RAIL_STATIONS; trains are P3-006.

| Station | Line | Gate | Block (distance) | Home |
|---|---|---|---|---|
| Kashmere Gate | Yellow Line | yes | KG-01 (0 m) | B10 |
| Chandni Chowk | Yellow Line | yes | PD-02 (46 m) | PD-02 solo |
| Kagazi Bazaar (fully built) | Yellow Line | yes | PD-07 (0 m) | B1 |
| New Delhi | Yellow Line | yes | ST-01 (0 m) | ST-01 solo |
| Connaught Place (fully built) | Yellow Line | yes | CP-01 (0 m) | B4 |
| Central Secretariat | Yellow Line | yes | RL-H1 (81 m) | B9 |
| Fauji Market | Yellow Line | yes | SS-02 (90 m) | B14 |
| AIIMS | Yellow Line | yes | SS-01 (0 m) | B14 |
| Hauz Khas | Yellow Line | yes | SS-01 (1009 m) | B16 (gate front only; on Aurobindo Marg, about 1 km from any block) |
| Qutub Minar | Yellow Line | yes | HM-03 (0 m) | B17 |
| Mall Mile | Yellow Line | yes | GG-04 (0 m) | B23 |
| Hanuman Murti | Blue Line | yes | RG-02 (0 m) | B19 |
| RK Ashram Marg | Blue Line | yes | ST-03 (303 m) | B24 |
| Barakhamba Road | Blue Line | no, seen only | CP-03 (146 m) | B4 |
| Mandi House | Blue Line | yes | IT-01 (544 m) | B6 |
| Supreme Court | Blue Line | no, seen only | IT-01 (329 m) | B6 |
| Indraprastha | Blue Line | yes | IT-01 (798 m) | B6 (gate front only; on the Ring Road) |
| Laxmi Nagar (fully built) | Blue Line | yes | JP-01 (0 m) | B12 |
| Shivaji Stadium | Airport Express | no, seen only | CP-06 (274 m) | B5 |
| Dhaula Kuan | Airport Express | yes | AR-H1 (278 m) | B21 |
| Udaan City | Airport Express | yes | AR-02 (155 m) | B20 |
| Terminal 3 | Airport Express | yes | AR-S1 (51 m) | B21 |
| Lal Qila | Violet Line | yes | PD-01 (0 m) | PD-01 solo |
| Jama Masjid | Violet Line | yes | PD-10 (0 m) | B2 |
| Delhi Gate | Violet Line | yes | PD-11 (83 m) | B3 |
| ITO | Violet Line | yes | IT-01 (0 m) | B6 |
| Janpath | Violet Line | no, seen only | CP-06 (251 m) | B5 |
| Nawab Market | Violet Line | yes | RL-03 (67 m) | B14 |
| Nalini Nagar | Pink Line | yes | SS-03 (60 m) | B14 |
| Nizamuddin | Pink Line | yes | SS-06 (233 m) | B15 |
| Cyber City | Rapid Metro | yes | GG-02 (0 m) | B22 |
| Old Delhi station | rail (enterable) | enterable | KG-04 (0 m) | B10 |
| New Delhi station | rail (enterable) | enterable | ST-01 (30 m) | ST-01 solo |
| Nizamuddin station | rail (enterable) | enterable | SS-06 (0 m) | B15 |
| Tilak Bridge halt | rail (halt) | platform and board | IT-01 (220 m) | B6 |
| Shivaji Bridge halt | rail (halt) | platform and board | CP-03 (230 m) | B4 |
| Pragati Maidan halt | rail (halt) | platform and board | IT-04 (775 m) | B7 (edge item) |
| Sadar Bazar halt | rail (halt) | platform and board | PD-04 (220 m) | B1 |
| Lodhi Colony halt | rail (halt) | platform and board | SS-07 (150 m) | B14 |
| Safdarjung halt | rail (halt) | platform and board | SS-03 (150 m) | B14 |
| Nalini Nagar halt | rail (halt) | platform and board | SS-03 (0 m) | B14 |

## Flyovers, bridges and tunnels

The 22 interchanges of `roads/interchange_check.json` (all pass I1 to I6) plus the pilot structures it does not cover. Their roads and decks are in the bake already; a batch owns how a structure looks where it meets its zones (deck edge, piers, railings, life under it). One more than 600 m from any block is drive-through: the rough pass gives it roads, verges and trees (P2-469 to P2-473), and its finish waits with the drive-through tiles (DEFERRED.md row of 2026-11-27).

| Structure | Block (distance) | Home |
|---|---|---|
| Nizamuddin: Mathura Road and the Lodhi Road flyover (Baba Banda Singh Bahadur Setu) | SS-04 (9 m) | B15 edge |
| INA and the west end of the Barapullah (AIIMS Flyover, Barapullah Road Flyover, Barapullah Road Flyover Ramp) | SS-02 (94 m) | B14 (SS-02); the Barapullah and AIIMS flyover also P8-003 |
| Cyber City (Underpass, Flyover) | GG-02 (0 m) | B22 edge |
| Dhaula Kuan interchange (Dhaula Kuan Flyover, Flyover, Dhaula Kuan Flyover Ramp) | AR-H1 (0 m) | B21 (AR-H1) and P8-003 |
| Oberoi flyover (Oberoi Flyover, Underpass) | RL-S2 (293 m) | B8 edge |
| Kashmere Gate | KG-01 (112 m) | B10 edge |
| Geeta Colony bridge (Geeta Colony Road Flyover, Geeta Colony Road Flyover Ramp) | PD-S1 (957 m) | drive-through |
| Nizamuddin bridge, west end (Nizamuddin Road Flyover) | SS-05 (574 m) | B15 edge |
| Pragati Maidan, Ring Road (Underpass) | IT-04 (937 m) | drive-through |
| Sarai Kale Khan (Nizamuddin Railway Station Flyover) | SS-06 (345 m) | B15 edge |
| Mehmaanpur flyover (Mehmaanpur flyover) | AR-03 (0 m) | B20 (AR-03) and P8-003 |
| at -0.18, -4.10 | SS-07 (855 m) | drive-through |
| at 4.85, -0.01 | JP-02 (1674 m) | drive-through |
| Cyber City, south ramps | GG-04 (40 m) | B23 edge |
| Mathura Road, south end (Jangpura Road Flyover) | SS-06 (628 m) | drive-through |
| Safdarjung Road roundabout | RL-04 (397 m) | B8 edge |
| Purana Qila Road junction | IT-S1 (396 m) | B6 edge |
| Zakir Hussain Marg junction | RL-03 (272 m) | B14 edge |
| Teen Murti roundabout | RL-S1 (123 m) | B8 edge |
| Lodhi Road at Max Mueller Marg | SS-07 (613 m) | drive-through |
| Mori Gate junction | KG-01 (545 m) | B10 edge |
| Lutyens junction, Akbar Road | RL-04 (367 m) | B8 edge |
| ITO flyover and IP flyover (pilot) | - | IT-01, B6 |
| Pragati Maidan tunnel, 1.3 km, -7.8 m (pilot) | - | B7 edge (IT-04), drive-through inside |
| Station flyover, 873 m, +9.5 m (pilot) | - | ST-01 solo edge and B24 (ST-03 end) |
| Ranjit Singh flyover, +8.9 m (pilot) | - | B4 edge (CP-03) |
| ISBT flyover, +7.2 m (pilot) | - | B10 (KG-01) |
| Vikas Marg bridge decks (pilot) | - | B12 edge (JP-01 end), river drive-through |
| Loha Pul, two decks | - | B13 (JP-H1), P11-005 |
| Minto Bridge, Tilak Bridge, SPM Marg and Bhairon Marg underpasses (pilot) | - | B4 edge, B6 edge, B10 edge, B7 edge; flood state P7-013 |
| Moti Bagh flyover and the Ring Road south arc | - | P8-003 (drive-through), B14 edge at SS-03 |
| Rapid Metro, Blue Line, Yellow Line and Airport Express viaducts | - | P7-009 |

## Corridors

The five corridors of `harness/data/districts.json` `corridors` (from the signed architecture; the bent map keeps them as real roads of `final_network.json`). A corridor is drive-through between its blocks: the rough pass now, then the corridor task where one exists. The blocks on it are in their batches.

| Corridor | Stands for | Blocks and batches on it | Drive-through finish |
|---|---|---|---|
| aurobindo_marg | Aurobindo Marg | Safdarjung Tomb (B14 edge), SS-02 and SS-01 (B14), the Hauz Khas gate (B16 gate front), HM-03 at its south end (B17) | none yet: the drive-through row of DEFERRED.md (2026-11-27) |
| mg_road | Mehrauli-Gurgaon Road with the elevated Metro | HM-07 Shehnai Farms (B18), the Qutub Minar gate (B17), GG-04 Mall Mile (B23), the Yellow Line viaduct (P7-009) | none yet: the drive-through row of DEFERRED.md |
| ring_road_south | Ring Road south arc to Dhaula Kuan | the AIIMS flyover and SS-01 (B14), SS-03 Nalini Nagar (B14), the Moti Bagh flyover, AR-H1 Dhaula Kuan (B21) | P8-003 |
| nh48 | NH-48 from Dhaula Kuan | AR-H1 (B21), AR-02 and AR-03 with the Mehmaanpur flyover and the Shiv Murti (B20), GG-H2 Border Naka (B23) | P8-003, P8-007 (the NH-48 frontage bench), P8-009 (exit X1) |
| airport_road | the T3 link | AR-01 and AR-S1 (B21) | P8-003, P8-008 |

Drive-through (B) and backdrop (C) tiles are every tile outside the 82 blocks. No batch builds them; the rough whole-map pass (RP-96, P2-468 to P2-476 and P2-552 to P2-558) shows them, and the belts between districts (STAGE2_DISTRICTS.md "Transitions between districts", 100 to 250 m each) are blended by the zoning weights. Their finish beyond the rough pass has a DEFERRED.md row (2026-11-27).

## The estimate

### Measured times (journal start and done lines)

- **PD-01, the golden street (the first zone, which also built the systems):** 36 builder tasks from P2-154 to P2-547, 75 h counting each task's last run, 166 h counting every run from start to end (that includes the verifier waits of the older modes). Its gate P2-165 is still open, so its cost row (GOLDEN_STREET.md section 11) is not written.
- **PD-02, the recipe on the second zone (so far):** zone sheet P2-366 0.4 h, fronts and ground P2-370 2.8 h, anchors P2-371 3.25 h (two rounds, a signature landmark front), checkpoint fix P2-521 0.45 h: 6.9 h. Dressing P2-372 started 2026-11-27 19:43; life, lights and the gate are not measured yet.
- **Rate:** builders outside the car lane finished 31 to 45 builder hours a day on 25 to 27 Nov across the two street lanes and the map lane, so about 15 h a day for one lane. The PD-02 lane itself spent 6.5 h on PD-02 on 27 Nov, because it shared the day with the scaling fixes and the whole-map pass.

### Hours per step

| Step | Hours | Source |
|---|---|---|
| Zone sheet (prep lane) | 0.4 a zone | measured, P2-366 |
| District reference (prep lane) | 0.3 to 0.5 a zone | P0-035 and P2-049 (18 and 82 min for several areas) |
| Fronts and ground, a zone | 2.8 | measured, P2-370 |
| Anchor, a zone | 1.0 to 3.25 | 3.25 measured (P2-371, a signature front); a tree or a stall less |
| Dressing, a zone | 1.9 to 2.5 | P2-160 last run 1.9 (golden street) |
| Life, a zone | 1.5 to 2.8 | P2-161 2.8 (it built the system); reuse costs less |
| Fixes after the checkpoint, a zone | 0.5 to 1.5 | P2-521 0.45; P2-572 open |
| Delta props round with its critic batch, a batch | 2 to 3 | P2-156 4.7 h for 15 kinds over two runs; a batch has at most 6 |
| Lights by the hour, a batch | 1.5 to 2.8 | P2-164 1.2 last run, 2.8 over two runs |
| Zone gate, a batch | 2 to 3 | not measured: P2-165 is still open after its judge rounds |
| S block (outside and approach) | 4.3 to 6.6 | fronts, anchor and fixes; the interior is with its mission |
| H block (drive-through strip) | 3.5 to 5.2 | fronts at speed 2.0 to 2.8, road-class dressing 1.0 to 1.9, fixes |

A walk zone in a batch: 7.7 to 12.9 h of street work. A batch adds 5.5 to 8.8 h (props, lights, gate). The same zone built solo: 12.9 to 21.7 h.

### Per batch, in build order

Dates assume 15 zone builder hours a day from 2026-11-28: one street lane on zones full time, while the other street lane carries the golden polish, the life systems (P3), the landmark recipes and the fixes. The prep lane runs ahead and is not counted against the street lanes.

| # | Batch | Zones (A, S, H) | Street hours | Days at 15 h | Start | End | Waits for |
|---|---|---|---|---|---|---|---|
| 1 | PD-01 (solo, what is left) | 1, 0, 0 | 9.7 to 13.5 | 0.6 to 0.9 | 2026-11-28 | 2026-11-28 | - |
| 2 | PD-02 (solo, what is left) | 1, 0, 0 | 7.1 to 12.6 | 0.5 to 0.8 | 2026-11-28 | 2026-11-29 | - |
| 3 | ST-01 (solo, what is left) | 1, 0, 0 | 15.2 to 21.7 | 1 to 1.4 | 2026-11-29 | 2026-11-30 | P2-368 |
| 4 | B1 Old city galis | 4, 0, 0 | 36.3 to 60.2 | 2.4 to 4 | 2026-11-30 | 2026-12-03 | P2-477 |
| 5 | B5 Janpath and the Hailey lanes | 4, 0, 0 | 36.3 to 60.2 | 2.4 to 4 | 2026-12-03 | 2026-12-07 | P2-477 |
| 6 | B2 Chandni Chowk west and the bazaars | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2026-12-07 | 2026-12-09 | P2-477 |
| 7 | B4 Connaught Place circles | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2026-12-09 | 2026-12-12 | - |
| 8 | B6 ITO offices | 2, 1, 0 | 25.2 to 41.1 | 1.7 to 2.7 | 2026-12-12 | 2026-12-14 | - |
| 9 | B7 Ruins by the river | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2026-12-14 | 2026-12-16 | - |
| 10 | B3 Jama Masjid, Daryaganj and the fort set | 2, 1, 0 | 25.2 to 41.1 | 1.7 to 2.7 | 2026-12-16 | 2026-12-19 | - |
| 11 | B12 Laxmi Nagar | 4, 0, 0 | 36.3 to 60.2 | 2.4 to 4 | 2026-12-19 | 2026-12-22 | P2-213, P2-579 |
| 12 | B22 Cyber City | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2026-12-22 | 2026-12-24 | P2-213, P2-580 |
| 13 | B23 Gurugram edge | 1, 0, 2 | 20.2 to 32.1 | 1.3 to 2.1 | 2026-12-24 | 2026-12-26 | P2-213, P2-580 |
| 14 | B24 Paharganj bazaars | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2026-12-26 | 2026-12-29 | - |
| 15 | B10 Kashmere Gate transit | 2, 1, 0 | 25.2 to 41.1 | 1.7 to 2.7 | 2026-12-29 | 2026-12-31 | P2-213, P2-579 |
| 16 | B11 Purza Bazaar and the ghat | 2, 0, 0 | 20.9 to 34.5 | 1.4 to 2.3 | 2026-12-31 | 2027-01-02 | P2-213, P2-579 |
| 17 | B8 Lutyens set pieces | 1, 3, 0 | 26.1 to 41.3 | 1.7 to 2.8 | 2027-01-02 | 2027-01-04 | P2-213, P2-581 |
| 18 | B14 AIIMS and the colony markets | 5, 0, 0 | 44 to 73.1 | 2.9 to 4.9 | 2027-01-04 | 2027-01-08 | P2-213, P2-581 |
| 19 | B21 Terminal 3 and the apron | 1, 1, 1 | 21 to 33.4 | 1.4 to 2.2 | 2027-01-08 | 2027-01-10 | P2-213, P2-580 |
| 20 | B20 Aerocity and Mehmaanpur | 2, 0, 0 | 20.9 to 34.5 | 1.4 to 2.3 | 2027-01-10 | 2027-01-11 | P2-213, P2-580 |
| 21 | B16 Hauz Khas and the village | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2027-01-11 | 2027-01-14 | P2-213, P2-581 |
| 22 | B18 Farmhouses | 1, 1, 0 | 17.5 to 28.2 | 1.2 to 1.9 | 2027-01-14 | 2027-01-16 | P2-213, P2-581 |
| 23 | B19 The Ridge | 5, 0, 1 | 47.5 to 78.3 | 3.2 to 5.2 | 2027-01-16 | 2027-01-20 | P2-213, P2-581 |
| 24 | B15 Nizamuddin | 3, 0, 0 | 28.6 to 47.4 | 1.9 to 3.2 | 2027-01-20 | 2027-01-22 | P2-213, P2-581 |
| 25 | B13 The river and the basti | 1, 0, 2 | 20.2 to 32.1 | 1.3 to 2.1 | 2027-01-22 | 2027-01-24 | P2-213, P2-579 |
| 26 | B25 Sarai Road and the rail basti | 2, 0, 0 | 20.9 to 34.5 | 1.4 to 2.3 | 2027-01-24 | 2027-01-26 | - |
| 27 | B9 The ceremonial axis | 2, 0, 1 | 24.4 to 39.7 | 1.6 to 2.6 | 2027-01-26 | 2027-01-28 | P2-213, P2-581 |
| 28 | B17 Qutub and the Archaeological Park | 2, 0, 0 | 20.9 to 34.5 | 1.4 to 2.3 | 2027-01-28 | 2027-01-30 | P2-213, P2-581 |

Every place of an act is at the bar after: Act 1 after B3 (2026-12-19); Act 2 after B20 (2027-01-11); Act 3 after B13 (2027-01-24); Act 4 after B25 (2027-01-26); Act 5 after B9 (2027-01-28). Missions also need their systems (P3 to P13), which are not in these hours.

**Total, every zone to final:** 721 to 1179 street builder hours with batching, against 961 to 1590 one zone at a time (the same zones, each with its own props round, lights and gate). That is 48.1 to 78.6 days with one street lane on zones (15 h a day), 32.8 to 53.6 days with one and a half (22 h) and 24 to 39.3 days with both street lanes on zones (30 h). The midpoint plan above ends on 2027-01-30.

Plainly: batching saves the props round, the lights and the gate of each zone, about a quarter of the work. The fronts, anchors, dressing and life of each zone are most of the hours and do not shrink with batching. The earlier figure on this page (about 260 builder tasks, 55 to 110 builder days) counted tasks, not measured hours; it is replaced by this table.

Assumptions:

- The steps not measured on PD-02 yet (dressing, life, lights, gate) cost what the golden street's later runs cost. P2-375 writes PD-02's real numbers; P2-477 replaces this table with them.
- Each zone needs one fix round after its checkpoint, not two (FAST BUILD: one round by default).
- The prep lane keeps two batches ahead of the street builders (about 1.5 to 3 h of prep a batch; 39 prep tasks, P2-582 to P2-620, about 55 to 70 h, so 4 to 5 days for one prep agent).
- The source tasks P2-579 to P2-581 and P2-213 land before the first batch outside the pilot (B12, which starts on 2026-12-19 in the plan above). If they do not, the Act 2 batches wait and the pilot batches B24 and B25 move up.
- Missions, interiors of the S sets, the Metro layer and built stations, traffic and people outside the pilot (P3-025, P3-028) and the drive-through finish are not in these hours.

## Open risks

- **No buildings beyond the pilot set.** The frame bake has roads, kerbs, footpaths and heights but no footprints, plots or pins outside the pilot (decisions.md 2026-11-27 "Rim tiles"). 16 of the 25 batches have zones there. New tasks P2-579, P2-580 and P2-581 bring real footprints in; they need P2-213 (the bake reads the final road map), which needs P2-210 and P2-165.
- **The gate is the unmeasured step.** P2-165 is still open after its judge rounds. If a zone gate takes two judge rounds, every batch gains 2 to 3 h.
- **Landmark anchors cost more than a front.** Sis Ganj took 3.25 h in two rounds. Humayun's Tomb, Qutub Minar, the ISBT roof, the T3 tower, Rashtrapati Bhavan with North and South Block, Bangla Sahib and Safdarjung Tomb may each need a kit recipe of their own (P2-121 kind), likely 4 to 8 h each, not in the table.
- **Life outside the pilot.** Traffic, people and plots keep to the pilot set (DEFERRED.md, RP-96). A batch outside it needs P3-025 traffic in the city and the crowd systems first, or its life step waits.
- **The owner signs each target board.** Each district reference asks for his signature by a notice and never waits; a late "no" means rework of the zone sheets.
- **Machine time.** Frame bakes take about 16 min under the heavy lock shared with the car and map lanes; video memory per district (P2-510, partial) may cap how much of a far district loads.
- **Time-box.** FAST BUILD caps a run at 90 minutes; PD-02 measured 2.8 h and 3.25 h steps, so most zone steps are two runs. The hours hold; the task count roughly doubles.
- **Places of worship.** Jama Masjid, Sis Ganj Sahib, Bangla Sahib, Nizamuddin Dargah, the Hanuman statue block and the Lal Mandir are quiet ground under the respect rule: built with care, never a combat place.

## What P2-477 must re-check

- Replace the step table with PD-02's cost row (P2-375): dressing, life, lights and the gate, and redo the per batch table and the total.
- Check the saving: batching saves about a quarter here, not the half the first estimate claimed. If the gate or the props round costs less than assumed, the saving shrinks further and smaller batches may be better.
- PD-07 in B1 or solo: the 3 builder day rule for the M01 route drive (P2-389). B1 part 2 (P2-594) already studies PD-04, PD-05 and PD-06; fold it in, do not duplicate it.
- M01 needs five blocks: PD-01, PD-07 (B1), PD-10 (B2), ST-01 and CP-05 (B5). P2-389 depends only on PD-07 and ST-01. Either PD-10 joins B1 (same sets, old_city_bazaar) or B2 is planned with B1 and B5, so M01 is whole after three batches.
- Write the build and gate tasks of B1, B5 and B2 from their plan files (plan_B1.json, plan_B5.json, plan_B2.json), with fronts and anchor as separate runs (time-box).
- Confirm the reach rules: S sets build only their outside here; H strips are judged at driving speed.
- Check that P2-213 and P2-579 are on track before B12 (Laxmi Nagar) starts (2026-12-19 in the plan); if not, move B24 and B25 (pilot) ahead of the Act 2 batches.
- Add the batch two ahead at each batch gate (the rolling plan) and keep the "Whole after" column of the missions table true.

