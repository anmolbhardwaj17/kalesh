# Zone batches (replan RP-97, 2026-11-26)

Owner, 2026-11-26: "I guess you are right. We can patch similar zones." (he means batch).

## The rule

Zones that share a look are built as one batch. A batch gets:

- one shared study (blueprint places, dated photos of each zone's own street, target frames only where the kit is new, one delta list of at most 6 new kinds for the whole batch);
- one round of delta props through intake, scored in one critic batch;
- one zone gate: one look-judge run with a page per zone, one verifier that reads every task's shots and numbers, one cost row per zone in GOLDEN_STREET.md section 11, `zones.mjs final` per zone.

Each zone keeps its own facts, its own fixed views in `harness/data/zone_views.json`, its own anchors and its own judge page. A zone that fails at the batch gate goes to its batch's second round alone; the others go final.

Per zone inside a batch the builder still runs: fronts, ground and anchors (one task), then dressing and life by data (one task). Lights by hour are one task per batch.

Applied after PD-02 measures the recipe's pace (P2-375 writes its cost row). The planner task "Zone batches from PD-02's measured pace" then checks the saving, rewrites PD-07 into B1 (or keeps it solo with the reason) and writes the next two batches.

## Solo zones

| Zone | Why solo |
|---|---|
| PD-01 | The golden corridor's zone; its surroundings are P2-437 to P2-439 |
| PD-02 | Measures the recipe's pace (P2-366, P2-370 to P2-375) |
| ST-01 | The M01 drop-off with a kit of its own (the Mughal gate in the road, the station front); planned P2-368, P2-382 to P2-388 |

## Batches

Order is by the first mission that claims a zone of the batch (`harness/data/milestones.json` `blocks`). Sets are the building sets of `harness/data/zones.json` `districtZones`.

| Batch | Zones | Shared look (sets) | First missions |
|---|---|---|---|
| B1 Old city galis | PD-04, PD-05, PD-06, PD-07 | old_city_bazaar, old_city_lanes | M01, M04, M63 |
| B5 Janpath and the Hailey lanes | CP-04, CP-05, CP-06, CP-07 | parks_and_gardens, commercial_midrise, institutional_offices | M01, M02, M12 |
| B4 Connaught Place circles | CP-01, CP-02, CP-03 | colonial_cbd | M02, M62 |
| B6 ITO offices | IT-01, IT-02, IT-S1 | institutional_offices | M03, M09 |
| B7 Ruins by the river | IT-03, IT-04, IT-05 | ruins_park | M03, M53 |
| B2 Chandni Chowk west and the bazaars | PD-03, PD-09, PD-10 | old_city_bazaar, old_city_lanes (PD-03 reuses PD-02's recipe) | M05, M06 |
| B3 Jama Masjid, Daryaganj and the fort set | PD-08, PD-11, PD-S1 | heritage_fort_precinct, commercial_midrise | M09, M10, M14 |
| B12 Laxmi Nagar | JP-01, JP-02, JP-03, JP-04 | mixed_midrise | M11, M28 |
| B22 Cyber City | GG-01, GG-02, GG-03 | commercial_midrise | M12, M13, M24 |
| B24 Paharganj bazaars | ST-02, ST-03, ST-05 | old_city_bazaar, old_city_lanes | M15, M16, M17 |
| B10 Kashmere Gate transit | KG-01, KG-04, KG-S1 | transit, rail_land | M17, M18, M49 |
| B11 Purza Bazaar and the ghat | KG-02, KG-03 | old_city_bazaar, riverside | M18, M52 |
| B8 Lutyens set pieces | RL-S1, RL-S2, RL-S3, RL-04 | walled_compounds, open_ground, lutyens_bungalow, ridge_forest | M19, M22, M59 |
| B14 AIIMS and the colony markets | SS-01, SS-02, SS-03, SS-07, RL-03 | hospital_campus, government_colony_market, government_quarters | M19, M20, M26 |
| B20 Aerocity and Mehmaanpur | AR-02, AR-03 | hotel_strip | M21, M36 |
| B23 Gurugram edge | GG-04, GG-H1, GG-H2 | government_colony_market, commercial_midrise, open_ground | M12, M20, M23 |
| B16 Hauz Khas and the village | HM-01, HM-02, HM-04 | urban_village, ruins_park, government_colony_market | M26, M33 |
| B18 Farmhouses | HM-07, HM-S1 | walled_compounds | M27, M32 |
| B19 The Ridge | RG-01, RG-02, RG-03, RG-04, RG-H1, HM-06 | ridge_forest, ruins_park | M27, M31, M44 |
| B15 Nizamuddin | SS-04, SS-05, SS-06 | old_city_lanes, ruins_park, transit | M29, M30 |
| B13 The river and the basti | JP-05, JP-H1, JP-H2 | basti, open_ground, riverside | M34, M39, M50 |
| B21 Terminal 3 and the apron | AR-01, AR-S1, AR-H1 | institutional_offices, open_ground | M20, M35, M38 |
| B25 Sarai Road and the rail basti | ST-04, ST-06 | hotel_strip, basti | M41 |
| B17 Qutub and the Archaeological Park | HM-03, HM-05 | ruins_park | none yet (Act 3 seeds) |
| B9 The ceremonial axis | RL-01, RL-02, RL-H1 | ceremonial_avenue, lutyens_government | M60, M61 (RL-01 has P2-252) |

25 batches hold 79 zones; with the 3 solo zones that is all 82.

## The estimate (to be replaced by PD-02's numbers)

Counting builder tasks: a solo zone is about 7 tasks (study, fronts and ground, anchors, dressing, life, lights, gate), so 82 zones are about 575 tasks. A batch of n zones is about 4 + 2n tasks (study, props with the critic batch, lights, gate, plus fronts and dressing per zone), so the 25 batches are about 260 tasks, plus 21 for the three solo zones.

At 0.2 to 0.4 builder days a task (PD-02 sets the real figure), that is about 55 to 110 builder days for every zone with batching, against about 115 to 230 solo. Zones are still built in mission order, so the first batches (B1, B5, B4) serve M01, M02 and M04 first.

The rough whole-map pass (RP-96) is separate: it shows every area as roads, ground, verges and trees before any batch reaches it, and no zone becomes final from it.
