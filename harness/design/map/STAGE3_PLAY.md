# Kalesh map, Stage 3: play

**2026-11-16: the final road map is done (`roads/FINAL_MAP.md`).** The leg times, trips and loops below are those of the final road map, measured with the one-way sense: `roads/FINAL_MAP.md` section 6, from `roads/drive_times.json` (task P2-205; `tools/stage_times_check.mjs` checks that the two agree). The design's number, measured on the signed sketch with one-way rules ignored, stands beside each in brackets or in its own column. Where the two differ, the final map holds. Changed there by the parked defaults: M43's last leg starts on Bhishma Pitamah Marg (1.93 km), the three Gurugram legs of M12 and M23 are retimed (1.25, 2.48 and 2.67 km), the Khadar tracks block stands one tile east, the Yellow Line stays in its tunnel past Qutub. The maps of this stage draw the final roads, edge, blocks and Metro.

Task P2-185. Final, signed off by the owner on 2026-11-15. Design only. Read Stages 1 and 2 first.
 Maps: `missions_map.png` (the whole map) and `missions_map_centre.png` (the centre). The story and the 67 missions are as signed. This stage places them, times them, and shows what the map gives each life between missions.

Every drive time here comes from one tool (`tools/route.mjs`). It routes on the real road graph of the built pilot plus the design roads outside it, and uses average speeds in traffic, not top speeds. One-way rules are ignored, so real times will be a little longer. The grey test measures them properly.

| Average speed, km/h | Auto | Scooter | Car |
|---|---|---|---|
| Lane or gali | 18 | 25 | 20 |
| Small street | 28 | 40 | 50 |
| Main city road | 35 | 50 | 70 |
| Lutyens or Ridge avenue | 45 | 60 | 80 |
| Ring Road, bridge, flyover | 55 | 70 | 85 |
| Expressway | 60 | 85 | 100 |

Top speeds in GAME.md are 65, 90 and 140.

## Summary in 10 lines

1. **End to end by car is 15.9 minutes** on the final road map (Kashmere Gate to Cyber City, 19.45 km). The design made it 14.6, and it was 16.5 on the signed layout. GTA V is 10 to 15. Over the target by 0.9 min one way; the way back is 13.8 min. Not a missing road: FINAL_MAP.md sections 6 and 9 (question 4) say why, and the grey test drives it.
2. **2 of 28 auto mission legs are over 5 minutes on the final road map: M01 leg 2 5.6 min, M21 leg 1 5.1 min.** The longest is 5.6 minutes (M01). Neither is a road defect: FINAL_MAP.md section 6 gives each its cause, and section 9 (questions 2 and 3) its owner choice. The design got every auto leg under 5 minutes by moving where six missions start and by the tighter layout.
3. **Bittu's day: met by Metro and by a stand near home, not by driving to CP.** Home to the ITO stand is 4.9 minutes by auto. Home to the CP stand by Metro is about 2 minutes. Driving the empty auto from home to CP is 9.4 minutes, and that cannot go under 5 while the built centre stays at true scale. I say why below.
4. **All 67 missions are placed.** 47 touch the centre. 31 play entirely inside the built pilot.
5. **Three missions moved place**, as the approved cuts need: M12 (Patal Bazaar), M58 (Kagazi Bazaar), M22 (the Gymkhana ballroom). Six changed where the drive starts.
6. **Each life has a home turf.** The driver: CP, the stations, ITO, home across the bridge. The cop: ITO, CP, the fast roads. The fixer: the old city, Paharganj, the dark places.
7. **Eleven chase loops**, from 0.8 km (the Inner Circle) to 24 km (the far loop). Twelve named shortcuts. Two level crossings.
8. **About 300 things to do on 9.63 km2 of walkable city:** about 30 per km2. That is denser than Los Santos and close to Watch Dogs 2.
9. **22 mission sets, 12 hubs first, three built Metro stations, one kit.**
10. **The longest dead stretch is Pushta Road.** Every other corridor has a beat every 500 to 900 m.

## 1. Drive times: before and after

**The owner's three targets.**

| Target | Before (as signed) | On the final road map (FINAL_MAP.md section 6) | Met? |
|---|---|---|---|
| End to end by car, normal driving, 12 to 15 min | 16.5 min, 21.8 km (Kashmere Gate to Cyber City). The map audit's simpler estimate was 18.6 | **15.9 min, 19.45 km** (the design: 14.6 min). Laxmi Nagar to Cyber City: **14.3 min** | No, by 0.9 min one way (the way back is 13.8) |
| Any single mission leg by auto, 5 min or less | As first written: M21 37 min, M26 14 min, airport fares 25 min (map audit). With the starts moved but the signed layout, still over: M44 (5.9), M26 (5.3) | **Longest auto leg 5.6 min** (M01 leg 2; the design: 4.8 min, M01) | No: M01 leg 2 5.6 min, M21 leg 1 5.1 min |
| Bittu's daily loop, home to work, under 5 min by auto | Home to CP stand 9.4 min. Home to ITO 5 min | Home to ITO stand **4.9 min**. Home to CP stand by Metro **about 2 min**. Home to CP stand driven: 9.4 min | Yes to his first stand and by Metro. No for the empty drive to CP |

**The table.** Signed = the signed layout. Design = the recommended layout. Both were timed by the design's route tool with one-way rules ignored. Final = the final road map with the one-way sense (`roads/FINAL_MAP.md` section 6), which holds. Minutes.

| Trip | Signed: km | Signed: car | Signed: auto | Design: km | Design: car | Design: auto | **Final: km** | **Final: car** | **Final: scooter** | **Final: auto** |
|---|---|---|---|---|---|---|---|---|---|---|
| End to end: Kashmere Gate to Cyber City | 21.8 | 16.5 | 29.7 | 18.8 | 14.6 | 26.5 | 19.45 | **15.9** | 20.8 | 28.5 |
| End to end: Laxmi Nagar to Cyber City | 21.2 | 16 | 27.4 | 16.9 | 13.1 | 22.8 | 17.71 | **14.3** | 19.6 | 25.4 |
| Bittu: home to the ITO stand | 3.6 | 3.3 | 5 | 2.6 | 2.6 | 3.9 | 2.28 | **1.7** | 3.6 | 4.9 |
| Bittu: home to the CP stand | 6.2 | 5.6 | 9.4 | 5.2 | 4.9 | 8.4 | 4.94 | **4** | 6.8 | 9.4 |
| CP to New Delhi station | 1.8 | 1.8 | 3.4 | 1.8 | 1.8 | 3.4 | 2.67 | **2.3** | 3.2 | 4.6 |
| CP to ITO | 2.7 | 2.3 | 4.6 | 2.7 | 2.3 | 4.6 | 2.87 | **2.5** | 3.4 | 4.9 |
| CP to India Gate | 2.4 | 2.1 | 4 | 2.4 | 2.1 | 4 | 2.93 | **2.7** | 4 | 5.2 |
| CP to the Red Fort | 5 | 4.2 | 8 | 5 | 4.2 | 8 | 5.32 | **4.3** | 5.9 | 8.3 |
| Red Fort to New Delhi station | 3.7 | 3.2 | 6.4 | 3.7 | 3.2 | 6.4 | 3.78 | **3.3** | 4.6 | 6.5 |
| Kashmere Gate to Nizamuddin by the Ring Road | 10.2 | 7.6 | 12.9 | 10.2 | 7.6 | 12.9 | 10.04 | **8.1** | 10.5 | 14.1 |
| CP to AIIMS | 7.9 | 6.3 | 11.9 | 6.8 | 5.4 | 10 | 6.1 | **5.1** | 7 | 9.9 |
| Khan Market to Hauz Khas | 7.9 | 6.5 | 12.7 | 5.5 | 4.5 | 8.7 | 4.27 | **4** | 7.1 | 9.8 |
| AIIMS to Dhaula Kuan | 6.1 | 4.3 | 6.6 | 4.4 | 3.1 | 4.8 | 5.12 | **4.8** | 5.3 | 7 |
| Dhaula Kuan to T3 | 5.6 | 3.4 | 5.6 | 4.5 | 2.7 | 4.5 | 4.22 | **3** | 3.7 | 5 |
| T3 to Cyber City | 6.5 | 4.3 | 7.6 | 5.6 | 3.7 | 6.6 | 6.7 | **6.3** | 7.8 | 10.8 |
| Qutub to Cyber City by MG Road | 5.4 | 4.7 | 9.3 | 4.7 | 4 | 8 | 4.82 | **4** | 4.8 | 6.2 |
| Hauz Khas to Qutub | 3.3 | 2.8 | 5.7 | 2.7 | 2.3 | 4.7 | 2.13 | **3.1** | 4.4 | 6 |
| CP to T3 | 14.3 | 10 | 17.2 | 11.3 | 8.1 | 14.2 | 10.38 | **7.8** | 10.2 | 14 |
| CP to Cyber City | 15.5 | 11 | 19.4 | 12.5 | 9.2 | 16.4 | 12.96 | **10.5** | 13.4 | 18.3 |
| Nizamuddin to INA by the Barapullah | 5.3 | 3.2 | 5.3 | 4.5 | 2.7 | 4.5 | 4.71 | **3.5** | 4.3 | 5.5 |
| Dhaula Kuan to CP by the Ridge | 8.7 | 6.6 | 11.6 | 6.8 | 5.4 | 9.7 | 6.73 | **5.4** | 7.3 | 10 |
| Paharganj to Dhaula Kuan | 9.5 | 7.3 | 12.9 | 7.5 | 6 | 11 | 7.48 | **6.3** | 8.4 | 11.6 |
| The Upper Ridge Road, statue to Sardar Patel Marg | 6.4 | 4.8 | 8.5 | 5.4 | 4 | 7.1 | 5.18 | **3.9** | 5.2 | 7 |

Between the signed layout and the design, trips inside the built pilot do not change. That is the point: the pilot stays as built. On the final map they differ from both where one-way streets make the way longer.

**How each target is met, tool by tool.**

1. **A tighter ring from 3 to 8 km.** The signed rule kept everything within 8 km of India Gate at true scale. That put 7 km of real road between India Gate and Dhaula Kuan and 5.4 km to AIIMS, most of it colony fill. The new rule halves the distance past 3 km. It moves AIIMS, the Sarojini block, Hauz Khas, Dhaula Kuan, the Ridge and Laxmi Nagar. The far factor of 0.35 stays. A tighter far factor (0.2) was tested: it saves under a minute more and makes NH-48 too short to feel like a highway (2.7 km). Not worth it.
2. **Corridor with no purpose is trimmed.** About 9 km goes: Aurobindo Marg from Lodhi Road to Hauz Khas (4.4 to 2.3 km), the south arc (6.1 to 4.4), Sardar Patel Marg (4.0 to 2.0), NH-48 to the border (5.3 to 4.2), MG Road (5.4 to 4.7), Vikas Marg east of the bridge (3.6 to 2.6). The Upper Ridge Road is kept: 5.18 km on the final road map.
3. **Real fast roads.** The Ring Road, the Barapullah, the bridges and the flyovers have no signals. The Pragati Maidan tunnel is a 1.3 km short cut from India Gate to the river. Sardar Patel Marg is a forest avenue. The router uses them, and a player learns them.
4. **The Metro as fast travel.** 27 station gates. Any two are about 1 minute apart. Every district has one. The Ridge has only the gate at the statue, on purpose.
5. **Auto missions stay local. Long trips use a car, a scooter, or a paid fare.** The mission table below shows it. Where the story needs the auto far from home, the mission starts there (M21 starts at the Mehmaanpur dhaba, not in Laxmi Nagar). Far fares, like the airport run, are special, rare and well paid, and can be skipped after the first time.
6. **Mission starts moved.** M26's tail starts at AIIMS after a scene at Nawab Market (14 minutes becomes 3.4 on the final road map). M17 starts at the station road. M50 is two legs with a cut. M43 leaves the Barapullah at its mid ramp. M67 becomes a drive down the empty Chowk at dawn. M12's night drive starts at Vijay Chowk.

**Bittu's daily loop, plainly.**

- CP to ITO is 2.87 km of real, built city. An auto takes 4.9 minutes for that alone. Home is across a river beyond ITO. So an empty auto cannot get from Laxmi Nagar to CP in under 5 minutes unless the built centre is squeezed or the auto is made unrealistically fast. Neither is done.
- What was decided instead (decision 2), all of it true to Delhi:
  1. **His morning stand is the ITO Metro gate.** 4.9 minutes from his door, over the bridge, no signals. ITO is the best fare maker in the map at 9 am: courts, offices, the press.
  2. **The first fare of the day goes his way.** Office goers and students from Laxmi Nagar want ITO, Mandi House and CP. The drive to CP is paid, with a passenger talking. The last fare of the evening goes home: real drivers pick one "ghar ki taraf".
  3. **The Blue Line is his commute when he is on foot.** Laxmi Nagar to Connaught Place: walk in, ride, walk out, about 2 minutes. The auto waits at Rafiq's stand, which is what union stands are for.
  4. **Trip skip** on any route already driven once.
- The literal target could only be met in two ways, and neither is taken. Compress the built pilot (CP to ITO down to about 1.4 km): it meets the target, and costs a rebuild of the pilot and the loss of CP's and the old city's real streets. Or move Bittu's home to the west bank: it breaks "across the river", which is the class line of the story.

**Is the map the right size once the targets are met? Yes.** End to end is a GTA V drive. The walkable area is the size of Watch Dogs 2's land. The pilot alone is a complete city for the auto: most trips in it are 3 to 8 minutes and most fares are 2 to 4. The far blocks are each one fast leg from the next. The one place that still feels big is the old city to CP by auto (8.3 minutes from CP to the Red Fort, round the walled city), and that is real Delhi: the Metro and the gali shortcuts are the answer the real city found too.

## 2. Travel rules (for every mission from now on)

- A normal leg is 3 minutes or less at the lead's average speed.
- A long leg is 5 minutes or less by auto, 6 by scooter or car, and has written dialogue.
- Each act may have one journey of up to 10 minutes as a set piece. Act 2: the first night drive to Gurugram (M12). Act 3: Kabir's run to the airport (M35). Act 4: the bridges (M50, in two legs). Acts 1 and 5 have none.
- A tail is 3 minutes or less.
- A checkpoint at least every 90 seconds.
- The planner's route tool times every leg. A plan with a leg over the limit fails.
- Fares stay inside a service ring round the stand: 1.75 km normal, 3.5 km with a tip.

## 3. Every mission, placed

Blocks are in `STAGE2_DISTRICTS.md`. Each leg is measured on the final road map with the one-way sense, at average speed in traffic (`roads/FINAL_MAP.md` section 6). The design's number on the recommended layout is in brackets. The foot routes of M30, M47 and M48 are timed at a jog (3.8 m/s) and at the chase pace (sprint and jog, 19.7 km/h); the boat line of M52 at planning speeds for the boats (20 km/h, police boat 35 km/h), which P11-007 sets.

| ID | Lead | Mission | Plays in (blocks) | On the final road map: each leg, vehicle, road km, minutes (the design in brackets) | Notes |
|---|---|---|---|---|---|
| M01 | driver | Train at 6:10 | PD-01, PD-10, PD-07, ST-01, CP-05 | to the hail: auto, 0.31 km, 0.5 min (design 0.3 km, 0.6 min). the family to the station by the gali: auto, 3.26 km, 5.6 min (design 2.3 km, 4.8 min). the second passenger toward CP: auto, 2.02 km, 3.6 min (design 1.8 km, 3.4 min) | Main road is Netaji Subhash Marg and Asaf Ali Road. Gali route is through Kagazi Bazaar. The 6:10 train stands at the platform as they arrive, and leaves. |
| M02 | driver | Who wants the bag | CP-01, CP-03, CP-07 | laps of the circles: auto, 0.56 km, 1.1 min (design 0.5 km, 0.9 min). Barakhamba Road, then the Hailey lanes: auto, 1.11 km, 2.2 min (design 1 km, 2.1 min) | The hide-out is the lane by the stepwell. |
| M03 | cop | Barricade at ITO | IT-01, IT-03 | catch up: car, 1.22 km, 1 min (design 1.2 km, 1 min). pursuit over the flyovers: car, 1.64 km, 1.4 min (design 1.6 km, 1.4 min). barricade, then on foot into the ruins: car, 0.8 km, 0.6 min (design 1.7 km, 2.4 min) | The foot chase ends in the Kotla ruins. |
| M04 | fixer | Chandni Chowk pickup | PD-02, PD-05, PD-06, PD-07 | getaway through the lanes: scooter, 0.63 km, 1.5 min (design 0.7 km, 1.2 min). lose wanted 1: scooter, 0.97 km, 2.1 min (design 1 km, 1.6 min) | On foot first: the Chowk, Jhalar Bazaar, then the empty shop. |
| M05 | cop | Lead to the Chowk | PD-10, PD-09, PD-05, PD-03 | patrol bike to the bazaar edge: scooter, 3.64 km, 4.3 min (design 2.8 km, 3.4 min) | Then on foot: witness, tail, takedown. |
| M06 | fixer | First favour (flashback) | PD-02, PD-03, PD-06 | On foot or inside a set | On foot across the Chowk and over the roofs. |
| M07 | fixer | Wrong auto | ST-01 | slip away over the station flyover: scooter, 1.91 km, 3 min (design 1.6 km, 1.7 min) | The first meeting of the three. |
| M08 | driver | Nowhere to hide | ST-01, PD-07, PD-09 | the elder out through the galis: auto, 1.83 km, 4.4 min (design 1.2 km, 2.4 min). to the food lanes: auto, 1.51 km, 4.4 min (design 1.1 km, 2.4 min) |  |
| M09 | cop | Khanna says drop it | IT-02, PD-11, PD-01 | night tail, lights off: car, 2.29 km, 2 min (design 2.6 km, 3 min) | The tail starts at the chai stall on press row. |
| M10 | all | Red Fort rush | PD-11, PD-10, PD-01 | Bittu runs with the bag: auto, 1.7 km, 2.9 min (design 1.5 km, 2.6 min). Meera closes the chase: car, 2.23 km, 1.9 min (design 1.3 km, 1.2 min). back to the fort: car, 0.81 km, 0.7 min (design 0.8 km, 0.8 min) | Danny fights in the underground car park. Meera's chase ends at the Yard Phatak with the gate down. |
| M11 | driver | Ghar | JP-02, JP-01 | lanes to Vikas Marg: scooter, 0.44 km, 1.1 min (design 0.3 km, 0.7 min). under the viaduct to the bridgehead: scooter, 0.66 km, 0.6 min (design 0.4 km, 0.3 min) |  |
| M12 | cop | Paper trail | CP-06, CP-04, PD-11, GG-H2, GG-02 | to Patal Bazaar: car, 1 km, 0.9 min (design 0.7 km, 0.7 min). to Ira Bose: car, 3 km, 2.9 min (design 3.1 km, 2.7 min). the first night drive to Gurugram (Act 2 journey): car, 8.96 km, 6.4 min (design 8.9 km, 5.9 min). the courier pursuit: car, 1.25 km, 1.4 min (design 1.1 km, 0.9 min) | Moved: the phone unlock is at Patal Bazaar, not Karol Bagh. The journey starts at Vijay Chowk after a cut. |
| M13 | fixer | Madam | GG-01, GG-02 | On foot or inside a set | Rooftop bar, then a fight down the parking ramps. |
| M14 | driver | Daryaganj Sunday | PD-11 | chase round the book stalls: auto, 0.16 km, 0.3 min (design 0.2 km, 0.4 min) |  |
| M15 | cop | GB Road raid | ST-02 | to the raid: car, 3.82 km, 3.4 min (design 3.8 km, 3.6 min) |  |
| M16 | fixer | GB Road money | ST-02 | On foot or inside a set |  |
| M17 | driver | Way out | ST-02, PD-04, KG-01 | Rani to the bus terminal: auto, 2.32 km, 4 min (design 2.5 km, 4.4 min) | Rani walks out through the Meethi Baoli crowd to the station road, where Bittu waits. The drive starts there. The ride home to Amma afterwards is a cut. |
| M18 | fixer | Teen patti | KG-01, KG-03 | escape by the ghat road: scooter, 1.97 km, 2.7 min (design 1.5 km, 1.5 min) |  |
| M19 | fixer | Gymkhana favour | RL-03, RL-S1 | arrive as Kabir's guest: car, 3.03 km, 3.2 min (design 2.7 km, 2.1 min) |  |
| M20 | cop | Free surgery | SS-01, AR-H1, GG-H2 | chase the fake ambulance on the arc: car, 4.67 km, 3.5 min (design 4.7 km, 3.4 min). NH-48 to the Border Naka: car, 3.98 km, 2.4 min (design 4.2 km, 2.5 min) | Three places to stop it: Moti Bagh flyover, the cloverleaf, the Mehmaanpur flyover. The Naka is the last. |
| M21 | driver | Delivery partner | AR-03, GG-02 | Sonu's 2 am run from the Mehmaanpur dhaba: auto, 3.22 km, 5.1 min (design 3 km, 3.8 min) | Starts at the dhaba, not in Laxmi Nagar. |
| M22 | cop | Charity gala | RL-S1 | On foot or inside a set | The gala is in the Gymkhana ballroom: one building for M19 and M22. |
| M23 | fixer | Paani | GG-H1, GG-02 | steal the tanker: car, 2.44 km, 2.8 min (design 0.8 km, 0.6 min). chase through the unfinished sector: car, 2.67 km, 2.6 min (design 1.2 km, 1 min) |  |
| M24 | all | Tower heist | GG-02 | Bittu drives the tanker in: car, 1.25 km, 1.4 min (design 1.1 km, 0.9 min) |  |
| M25 | driver | Chai pe charcha | CP-05, IT-01 | Khanna in the back seat: auto, 2.87 km, 4.9 min (design 2.7 km, 4.6 min) |  |
| M26 | cop | Undercover ride | RL-03, SS-01, HM-01, HM-02 | the tail, from the AIIMS flyover: auto, 1.61 km, 3.4 min (design 1.9 km, 3.3 min) | Opens with a scene at Nawab Market. The player takes over at AIIMS. |
| M27 | fixer | Farmhouse | HM-S1, HM-06 | in by the farmhouse lane: scooter, 1.58 km, 2.3 min (design 1.3 km, 1.6 min) | Out on foot through Sanjay Van. |
| M28 | driver | Delivery killer | JP-02, JP-01 | after the police van: auto, 1.13 km, 2.4 min (design 0.7 km, 1.5 min). on the bridge: he stops: auto, 0.79 km, 0.9 min (design 1.2 km, 1.5 min) |  |
| M29 | fixer | Media trial | IT-02, SS-06 | out by the newspaper lots and the Ring Road: scooter, 2.71 km, 2.9 min (design 3.1 km, 3.5 min). over the Nizamuddin flyovers: scooter, 3.81 km, 3.5 min (design 3.2 km, 2.8 min) | Two legs with a checkpoint at the tunnel mouth. |
| M30 | cop | Platform 6 | SS-06 | to the station: car, 1.87 km, 2.7 min (design 1.9 km, 1.6 min). on foot, the foot chase over parked trains and across the yard: 0.63 km, 2.8 min at a jog (1.9 min at the chase pace) |  |
| M31 | cop | Haunted night | RG-01 | alone, in fog: car, 3.58 km, 4.2 min (design 1 km, 1.7 min) |  |
| M32 | cop | Encounter | HM-07 | in Rawat's convoy: car, 1.6 km, 1.1 min (design 1.6 km, 1.4 min) | The stop is on the dark stretch of MG Road past the wedding venue. |
| M33 | cop | Inspector Rana / Wanted: Rana | CP-06, HM-04, HM-06 | hunted through Mehrauli (refuse path): car, 0.31 km, 0.2 min (design 0.5 km, 1.4 min) | Shoot path: police HQ. Refuse path: Mehrauli, then on foot along the Lal Kot walls. |
| M34 | driver | Hadtaal | JP-02, JP-05 | Amma and Rani out to the basti: auto, 2.17 km, 4.4 min (design 1.8 km, 4 min) |  |
| M35 | fixer | Kabir's run | RL-S1, AR-H1, AR-01 | Kabir in the back: car, 3.51 km, 2.7 min (design 4 km, 2.9 min). NH-48 with the crew behind (Act 3 journey): car, 4.22 km, 3 min (design 4.5 km, 2.7 min) |  |
| M36 | fixer | Aerocity | AR-02 | On foot or inside a set | The hotel in Udaan City. |
| M37 | cop | Ramphal | AR-H1 | Ramphal drives, then the barricade: car, 2.18 km, 2 min (design 1.5 km, 1.1 min) |  |
| M38 | all | Runway | AR-01, AR-S1 | tug and perimeter road: car, 1.33 km, 2.8 min (design 0.9 km, 0.8 min) |  |
| M39 | driver | Bela | JP-05, JP-01, JP-H2 | e-rickshaw run to the market: auto, 1.9 km, 3.1 min (design 1.5 km, 3 min) | Then the dirt track chase on the Khadar tracks. |
| M40 | cop | Den | JP-04 | into the back lanes: car, 0.47 km, 0.7 min (design 0.4 km, 1.3 min) |  |
| M41 | fixer | Chacha | ST-04 | On foot or inside a set |  |
| M42 | fixer | The fire night (flashback) | PD-06 | On foot or inside a set |  |
| M43 | driver | Settlement | SS-01, SS-07 | over the AIIMS flyover: auto, 2.36 km, 3.5 min (design 1 km, 1.8 min). Barapullah to the stadium ramp: auto, 1.6 km, 2 min (design 2.1 km, 2.1 min). lose them in Rangrez Gali: auto, 1.62 km, 3.6 min (design 1 km, 1.7 min) | The chase leaves the Barapullah at its only mid ramp. Bittu beats the train at Chhota Phatak and the gate comes down behind him. |
| M44 | driver | Malcha | RG-03, RG-H1, RG-01 | the fare down the forest road: auto, 1.79 km, 2.4 min (design 3.6 km, 4.6 min). back to the Mahal: auto, 0.5 km, 1.7 min (design 0.4 km, 1.5 min) | She hails him at Purani Rangshala on the Upper Ridge Road, in fog, with no street lights. |
| M45 | cop | Maa | IT-01 | home: car, 1.04 km, 0.9 min (design 1.1 km, 1.6 min) | Malti Rana lives in Babu Colony, government quarters ten minutes on foot from the station (decision 10). |
| M46 | all | Bulldozers | IT-S1, JP-05 | Danny races the stay order on a borrowed motorcycle: car, 5.39 km, 4.4 min (design 5.6 km, 5.4 min) | A fast bike, timed at car speeds. Two routes: Mathura Road and ITO, or the tunnel. |
| M47 | cop | Gullu ki Maa / The witness | JP-05, JP-01 | to the shelter (shoot path): car, 3.57 km, 2.8 min (design 3.6 km, 3.5 min). on foot, out of the basti and under the line of pillars to Laxmi Nagar Metro: 1.78 km, 7.8 min at a jog (5.4 min at the chase pace) | Refuse path: on foot under the viaduct. |
| M48 | fixer | Records | SS-01, SS-02 | the subway and the market lanes: scooter, 2.36 km, 2.6 min (design 1 km, 1.2 min). on foot, the getaway from hospital security: the subway and the market lanes: 0.85 km, 3.7 min at a jog (2.6 min at the chase pace) |  |
| M49 | cop | Rawat | KG-S1 | On foot or inside a set |  |
| M50 | driver | Loha Pul | ST-03, JP-H1 | leg 1: after Danny, out of Paharganj: auto, 2.37 km, 4.6 min (design 1.8 km, 3.1 min). leg 2: up the Pushta to the old bridge: auto, 1.85 km, 3.2 min (design 1.9 km, 3.3 min) | Two legs with a cut between: the Act 4 journey. |
| M51 | fixer | Jaggi's end | ST-04, ST-05, ST-03 | out by the station (if forgiven): auto, 1.45 km, 2.3 min (design 1.4 km, 2.3 min) |  |
| M52 | all | Kaala Paani | JP-05, JP-H1, KG-03 | by boat, from Bela basti to Kashti Ghat, under the old bridge: 4.06 km, 12.2 min by the fisherman's boat (7 min by the police boat; design 3.4 km) | By boat: 3.4 km of river from the basti to Kashti Ghat, under the old bridge. |
| M53 | driver | Chakka jam | IT-05, IT-01 | through the jam into the sealed core: auto, 2.02 km, 3 min (design 2 km, 3 min) |  |
| M54 | cop | Counting day | CP-06 | the jeep out through the gate: car, 0.89 km, 0.8 min (design 0.7 km, 0.7 min) |  |
| M55 | fixer | Ira | PD-11, CP-01, CP-04 | to CP: scooter, 2.65 km, 3.2 min (design 2.5 km, 3.1 min). scooter chase through the circles: scooter, 0.56 km, 0.7 min (design 0.5 km, 0.6 min) |  |
| M56 | cop and fixer | Jantar Mantar | CP-06 | On foot or inside a set |  |
| M57 | driver | 106.1 | PD-01, PD-02 | follow the signal up the main road: auto, 1.87 km, 3.2 min (design 1.9 km, 3.2 min) | Then on foot to the roof studio. |
| M58 | fixer | Tunnel | PD-07 | On foot or inside a set | Moved: Sethi's party office is in Kagazi Bazaar, not Sadar Bazar. |
| M59 | fixer | Golf Club | RL-S2 | On foot or inside a set |  |
| M60 | driver | Amma | RL-S3, RL-01 | out under the tree lines: auto, 1.58 km, 2.7 min (design 2.5 km, 3.8 min) |  |
| M61 | cop | Kartavya Path | RL-02, RL-H1, RL-01 | down the axis: car, 1.73 km, 1.5 min (design 1.8 km, 1.4 min) |  |
| M62 | all | Results | CP-01, CP-03 | the broadcast van to the roof: car, 1.5 km, 1.3 min (design 0.5 km, 0.4 min) |  |
| M63 | fixer, then driver | Chandni Chowk rooftops | PD-04, PD-03, PD-06 | On foot or inside a set | On the roofs: 700 m from Katra Girdhari to the fire building. |
| M64 | driver | Darwaza | PD-06 | On foot or inside a set |  |
| M65 | all | Rampart | PD-S1 | On foot or inside a set |  |
| M66 | all | 6:10 | PD-S1 | On foot or inside a set |  |
| M67 | all | Aakhri sawari | PD-01, PD-02, PD-03 | On foot or inside a set | At dawn the walking street is open to vehicles. Bittu drives the empty Chandni Chowk once, from the Red Fort to the mosque at its end: 1.35 km, under 3 minutes. The street he could never drive. |

**What moved, and why.**

| Mission | Was | Now | Why |
|---|---|---|---|
| M12 | Phone unlocked at Gaffar Market, Karol Bagh | Patal Bazaar under CP | Karol Bagh is cut. Patal Bazaar is the real phone market and is in the pilot |
| M58 | Party office in Sadar Bazar | Kagazi Bazaar, by the deepest Metro station | Sadar Bazar is merged into the old city. The tunnel fight fits better here |
| M22 | A gala, place not fixed | The Gymkhana ballroom | One building serves M19 and M22 |
| M17 | Drive from GB Road | Drive from the station road, after Rani walks out through the market | The road route from GB Road was 8 minutes by auto |
| M21 | Implied from Laxmi Nagar | Starts at the Mehmaanpur dhaba | 37 minutes by auto otherwise |
| M26 | Tail from Khan Market | Scene at Nawab Market, tail from the AIIMS flyover | A 14 minute tail otherwise |
| M43 | Chase along the Barapullah | Leaves at the stadium ramp, ends in Rangrez Gali | Keeps the chase under 6 minutes and gives the mural street a story |
| M45 | Meera's home, place not fixed | Babu Colony, government quarters near her station | Decision 10 |
| M50 | One long chase | Two legs with a cut | The Act 4 journey |
| M44 | "The ridge road" | The fare starts at Purani Rangshala on the Upper Ridge Road | The road is kept, and this is what it is for |
| M67 | "A drive, like the first" | The empty Chandni Chowk at dawn, Red Fort to the mosque at its end | The street is open to vehicles before 9 am. He has never driven it |
| M03 | Foot chase, place not fixed | Ends in the Feroz Shah Kotla ruins | Gives a dark place a story use |
| M02 | "A hide-out in the galis" | The lane by Agrasen ki Baoli | Same |

## 4. Each life's home turf and loop

### The driver (Bittu)

- **Stands.** Rafiq's stand at Pahadi Market on Janpath (the home stand, CP-05). The Metro exits of the Inner Circle (CP-01). Both sides of New Delhi station (ST-01, ST-03). The Red Fort stand (PD-01). Sitara Bazaar (PD-10). The ITO Metro gate (IT-01, his morning stand). India Gate in the evening (RL-01). From Act 2: Laxmi Nagar market (JP-01), ISBT (KG-01), the AIIMS gate (SS-01), Cyber Adda at night (GG-01). From Act 3: the T3 prepaid rank (AR-01), Talaab Wali Gali at closing time (HM-01).
- **Fare flows by time of day.** Dawn: night train arrivals to the Paharganj hotels and the old city. Morning: Laxmi Nagar to ITO and CP; the courts. Day: hospitals, markets, the station. Evening: CP to India Gate with families; office rush to the Metro. Late: the food lanes, bars, drunk fares with twists.
- **His loop.** Home, the bridge, ITO, CP, the station, the old city, India Gate, home. About 20 km round, never more than 3 km between two stands.
- **Refuel.** A CNG pump with a queue on the Ring Road by ITO and one at Sarai Kale Khan.
- **Shortcuts are his skill.** The gali through Kagazi Bazaar. The Hailey lanes behind Barakhamba Road. Gali Imli Wali in Paharganj. The station flyover. The tunnel.

### The cop (SI Meera Rana)

- **Stations.** Thana Indraprastha at ITO is home (IT-01): desk, lock-up, yard. Police headquarters on Jai Singh Road (CP-06). Small posts for the "busted" respawn: the station forecourt, the old Kotwali on the Chowk, Laxmi Nagar, the AIIMS gate, the Border Naka, the airport, Mehrauli.
- **Patrol beats.** Each is 5 to 8 blocks.

| Beat | Blocks and roads | By | Opens |
|---|---|---|---|
| 1. ITO | IT-01, IT-02, IT-03, the Ring Road, both flyovers, the tunnel | Car | Act 1 |
| 2. CP | CP-01 to CP-07 | Car, bike | Act 1 |
| 3. The Chowk | PD-01, PD-02, PD-03, PD-05, PD-10 | Bike, foot | Act 1 |
| 4. Station | ST-01 to ST-06 | Car, foot | Act 1 |
| 5. VIP route | RL-01, RL-H1, RL-02, the avenues | Car | Act 1 |
| 6. The river | JP-01, JP-05, the bridges, Pushta Road | Car, boat | Act 2 |
| 7. The highway | AR-H1, NH-48, GG-H2 | Car | Act 2 |
| 8. Ruins at night | HM-05, HM-06 | Foot | Act 3 |

- **Barricade points.** The map gives them for free. The rail line between the two stations has five crossings only: the Minto Bridge underpass, the Tilak Bridge underpass, the station flyover, the Ranjit Singh flyover and the SPM Marg bridges. The river has three bridges. The old city has gates: Delhi Gate, Ajmeri Gate, Kashmere Gate. The tunnel has two mouths. The Barapullah has three ramps. Dhaula Kuan and the Border Naka close the highway.

### The fixer (Danny)

- **Hideouts.** His room in Gali Imli Wali (ST-05). The cellar safe house in a haveli in Kucha Gulab Rai (PD-06). Jaggi's room (ST-04). The dhaba at Mehmaanpur (AR-03). In Act 4, the hut in the Bela basti (JP-05).
- **Markets and what each trades.** Patal Bazaar: phones. Radio Market: electronics. Purza Bazaar: motor parts. Meethi Baoli: wholesale and debts. Itwar Bazaar: stolen goods, Sundays. Musafir Bazaar: hotel contacts and money changers. Nawab Market: rich clients. Cyber Adda: corporate money. Udaan City and Mehmaanpur: what comes off planes. ISBT: what comes off buses.
- **Dark places for meets.** The Kotla ruins. Agrasen ki Baoli. Kashti Ghat at night. The Lal Kot walls. The stepwell in the Archaeological Park. The Khadar tracks.
- **His loop.** On foot and by scooter inside a 1.5 km circle: Paharganj, the station, GB Road, the Chowk, the mosque. Everything he needs in Act 1 is inside it.

## 5. Chase loops and shortcuts

| Loop | Length in the design | On the final road map, by car | What it is for |
|---|---|---|---|
| CP Inner Circle | 0.8 km a lap, measured | 0.72 km, 0.9 min | Laps, the M55 scooter chase |
| CP Outer Circle with 8 radials | 2.0 km a lap, measured | 1.85 km, 1.6 min | The M02 chase. Eight ways out |
| India Gate hexagon | about 2.1 km | 2.42 km, 2.1 min | Night laps. Six ways out |
| Station over and under | about 3.5 km | 5.06 km, 4.2 min | The flyover over the tracks, back through the Minto Bridge underpass |
| ITO figure of eight | about 5 km | 7.91 km, 6.2 min | Two flyovers, the bridge approach and the tunnel |
| Old city wall | about 7.4 km | 11.29 km, 11.4 min | Round the walled city. Four gates |
| River loop, north | about 10 km | 11.24 km, 10.4 min | Vikas Marg bridge, Pushta Road, the Loha Pul, the Ring Road |
| Airport loop | about 8 km | 17.66 km, 13.5 min | Dhaula Kuan, NH-48, the airport road and back |
| The spine | about 23 km | 23.67 km, 18.8 min | Ring Road, Barapullah, the south arc, Sardar Patel Marg, the Central Vista |
| The far loop | 19 or 24 km | without the airport: 22.37 km, 19.8 min; with the airport: 26.5 km, 23.5 min | Dhaula Kuan, (the airport), Cyber City, MG Road, Qutub, Hauz Khas, AIIMS |
| **The Ridge run** | 5.4 km one way, about 11 km as a loop with Sardar Patel Marg, the Crescent and Panchkuian Road | one way: 5.18 km, 3.9 min; as a loop: 12.07 km, 10.1 min | The dark road. No post, no signal. Three ends to barricade. A night time trial |

**Shortcuts.** Each is marked in the block sheet and kept open on purpose.

1. The gali through Kagazi Bazaar. On the final road map the auto's fastest way from the hail to the station is 3.26 km, 5.6 min, the same held to the main roads: an auto does 18 km/h in a lane, so the gali, about 1 km shorter, is not faster (FINAL_MAP.md section 6). The gali stays the way on foot and by scooter, and the grey test drives both (M01).
2. The station flyover against the long way through the Minto Bridge underpass.
3. The Pragati Maidan tunnel against the ITO crossing.
4. The Hailey lanes between KG Marg and Barakhamba Road.
5. Gali Imli Wali from the bazaar to the hotels.
6. Chandni Chowk itself before 9 am.
7. The dry track along the Barapullah nallah, under the elevated road.
8. The Khadar tracks between the bridges, in the dry season.
9. The AIIMS foot subway (M48).
10. Jhatpat Gali behind the towers.
11. The farmhouse lane into Sanjay Van.
12. The Loha Pul's lower deck: narrow, so buses and trucks cannot follow.

**Level crossings in a chase.** Chhota Phatak on the ring railway and the Yard Phatak below the old bridge. When the bell rings the runner has three choices: beat the train, duck a two-wheeler under the boom, or go round by the flyover. The chaser gets the same choice a few seconds later, with the gate lower. A train takes about 40 seconds to pass. It is the oldest chase beat in Hindi film, and the map has two places for it.

## 6. On foot: galis, roofs and what is under the street

- **Purani Dilli.** Three foot circuits. The Chowk to Jhalar Bazaar, Kucha Zargaran and the mosque steps (650 m). The mosque's Gate 1 to Bazaar Dastarkhwan and Sitara Bazaar. And the roof route: Katra Girdhari's roof at Meethi Baoli, east along the Chowk's roofs to the fire building in Kucha Gulab Rai (700 m, 12 to 18 m up): pigeons, water tanks, kite strings. Chain 7 teaches it. M63 runs it.
- **Station.** Musafir Bazaar to Gali Imli Wali to Sarai Road. The concourse foot bridge over every platform: 1.8 km, measured in the bake.
- **CP.** The colonnade ring: 800 m under cover. The two rings of Patal Bazaar below. Foot subways under the Outer Circle. The terrace ring on the roofs.
- **Jamna paar.** Kiran Mohalla's lanes. The line of pillars under the viaduct (M47). The den's stairs and roofs (M40).
- **South.** Fauji Market's covered lanes. The AIIMS subway. Talaab Wali Gali and the ruin terraces. The Archaeological Park. The Lal Kot wall walk in the dark.
- **The Red Fort ramparts.** Once, at dawn.

## 7. The Metro and the trains in play

See `map_overview_metro.png` and `map_overview_rail.png`.

- **Fast travel.** Every one of the 27 station gates. Walk in, pick a station, a short ride scene, walk out of the other gate. A few rupees and about a minute. The lead's vehicle stays behind. That is a real choice: the Metro is the fast way to get somewhere, a vehicle is the way to do something there. Stands and parking by each gate hold a vehicle for each lead as the story unlocks them.
- **Three built stations** where missions happen: Connaught Place (M55, M62), Kagazi Bazaar (M58), Laxmi Nagar (M11, M47).
- **Races.** The Blue Line from Laxmi Nagar to Indraprastha under the viaduct. The Rapid Metro loop. The train across the Loha Pul.
- **Trains as play.** The 6:10 at New Delhi station is the deadline of M01. Parked rakes are the floor of the M30 foot chase. Wagons are the arena of M49. The goods train at Chhota Phatak ends the chase of M43.
- **Trains as life.** A train somewhere in view every two to three minutes from any high place in the centre, and horns at night.

## 8. Stranger missions and activities, by block

| Chain | Lead | Where it plays |
|---|---|---|
| 1 Akhbaar Chacha | Driver | CP-01 (his stall), IT-02 (press row), PD-11 (old presses), CP-05 |
| 2 Dadi's son | Driver | PD-06 (Kucha Gulab Rai), KG-03 (the ghat), JP-02 (Amma) |
| 3 Band master | Driver | PD-05 (Jhalar Bazaar, moved from Karol Bagh), RL-S1 (the gala), HM-07 (Shehnai Farms) |
| 4 The cartographer | Any | HM-04 (his map room), CP-07, PD-06, RL-04, RG-01 (the pins) |
| 5 Reel Pinky | Fixer | HM-01 (her lane), GG-01, GG-02 |
| 6 Jhatpat riders | Driver | GG-03 (Jhatpat Gali), AR-03 (the dhaba), JP-01 |
| 7 Kabootarbaaz | Fixer | PD-04 (the roof), PD-03, PD-06 |
| 8 Neetu's exam | Cop | JP-03 (Topper Gali), IT-01, CP-03 (the exam hall) |
| 9 Gullu ki Maa | Cop | JP-05, the shelter by Raj Ghat, CP-02 (she goes in, Meera waits outside) |
| 10 Akhada | Fixer | PD-07 (Guru Mangal Akhada) |
| 11 Rani's new life | Driver and cop | ST-02, JP-02, CP-06 |
| 12 The ghost fares | Driver | RG-03 (she hails him here), RG-H1, RG-01, IT-03, KG-03, PD-09, PD-06 |
| 13 Bahar wale | Driver | SS-01 (the pavement), ST-01, ST-06 (where the family stays) |
| 14 Raat ka chowkidar | Cop | HM-06, HM-S1 |
| 15 Chidiyaghar | Cop | IT-04, then Mathura Road |

| Activity | Block |
|---|---|
| CP laps, fare rush and rival autos | CP-01, CP-05 |
| Hexagon night laps | RL-01 |
| Flyover sprint and the tunnel run | IT-01 |
| Street fight rounds | ST-04 |
| Kite fights | PD-02 roofs, JP-05 |
| Gali cricket | PD-05, JP-02 |
| Collect the debt | PD-04, SS-03 |
| Haggling | SS-03 |
| Sunday book hunt and the flea market | PD-11, PD-10 |
| Metro race, train race, Rapid Metro race | JP-01, JP-H1, GG-04 |
| ISBT arrivals and airport fare rush | KG-01, AR-01 |
| Ambulance run | SS-01 |
| Ruins run | HM-05 |
| Cloverleaf time trial, night auto race | AR-H1, GG-H1 |
| Ridge night run | RG-H1 |
| Baraat chase | HM-07 |
| Boat at dawn | KG-03 |
| Atmosphere only: qawwali nights, fog nights, the forest ghost story | SS-04, RG-01, HM-06 |
| Stamps (first sight of a landmark) | About 25, one per landmark block |

## 9. Interiors

One kit: stair, corridor, room, godown, basement or car park, hall, roof. Shopfronts use a second, smaller kit of 8 to 10 shop types.

**Hubs, always open. Twelve first, five later.**

| Hub | Block | From |
|---|---|---|
| Bittu's home | JP-02 | Act 2 (seen in Act 1 scenes) |
| Danny's room | ST-05 | Act 1 |
| Thana Indraprastha: desk, lock-up, yard | IT-01 | Act 1 |
| Danny's cellar safe house | PD-06 | Act 1 |
| The chai stall at Rafiq's stand | CP-05 | Act 1 |
| New Delhi station concourse | ST-01 | Act 1 |
| Patal Bazaar | CP-04 | Act 1 |
| One dhaba | PD-09 | Act 1 |
| One bar | CP-01 | Act 1 |
| Three built Metro stations: Connaught Place, Kagazi Bazaar, Laxmi Nagar. Every other station is a gate | CP-01, PD-07, JP-01 | Act 2 |
| ISBT hall | KG-01 | Act 2 |
| Seva hospital lobby | SS-01 | Act 2 |
| Later: a cafe (RL-03), a terrace bar (HM-01), a bar (GG-01), the Mehmaanpur dhaba (AR-03), the hut in the basti (JP-05) | | Acts 2 to 4 |

**Mission sets. 22.**

| # | Set | Block | Missions |
|---|---|---|---|
| 1 | Parade Ground car park, two levels | PD-01 | M10 |
| 2 | A house on GB Road: stairs and two floors | ST-02 | M15 |
| 3 | The money men's office | ST-02 | M16 |
| 4 | Tower rooftop bar and parking ramps | GG-02 | M13 |
| 5 | Tower 9: basements, tanker bay, counting room, control room, vault | GG-02 | M21, M24 |
| 6 | The Gymkhana: lounge, ballroom, lawn | RL-S1 | M19, M22 |
| 7 | Seva hospital: ward and billing office | SS-01 | M20, M43, M48 |
| 8 | Khanna's farmhouse | HM-S1 | M27 |
| 9 | NewsTez studio and edit room | IT-02 | M29 |
| 10 | Nizamuddin platforms, parked trains, CCTV room | SS-06 | M30 |
| 11 | Malcha Mahal's halls | RG-01 | M31, M44 |
| 12 | Police HQ: evidence room and records basement | CP-06 | M33, M54 |
| 13 | A hotel room and service stairs | AR-02 | M36 |
| 14 | The apron: aircraft stairs, a tug | AR-S1 | M38 |
| 15 | The den: stairs, three floors, roof | JP-04 | M40 |
| 16 | Jaggi's room | ST-04 | M41, M51 |
| 17 | The godown and its cellar | PD-06 | M42, M64 |
| 18 | Purana Yard: wagons, signal cabin | KG-S1 | M49 |
| 19 | The party office, the Metro works tunnel, the boring machine | PD-07 | M58 |
| 20 | The bungalow | RL-S3 | M60 |
| 21 | The tower roof at CP and the roof studio on the Chowk | CP-03, PD-02 | M62, M57 |
| 22 | The Red Fort: covered bazaar and ramparts | PD-S1 | M65, M66 |

Small rooms from the shopfront kit, not counted as sets: the witness's shop (M05), Ira Bose's office (M12, M55), the court corridor (M46), the Golf Club veranda (M59), Bakshi's map room.

## 10. Points of interest per km2

A point of interest is a reason to stop or look: a mission start, a stranger, an activity, a usable vendor or shop, an interior, a roof route, a stamp, a collectible, a view. A plain building is not one.

| Game | Walkable city | Points of interest | Per km2 | Source |
|---|---|---|---|---|
| GTA V, Los Santos city | 20 to 25 km2 | 350 to 450 in the city | 15 to 20 | The map audit's estimate from public checklists |
| Watch Dogs 2 | about 11 km2 of land | 300 to 400 map icons, most of them pickups | about 30 | My estimate from the game's own map. Not sourced. Treat as "about" |
| Yakuza 0 | about 0.6 km2 | 100 side stories and more | hundreds | The audit |
| **Kalesh, this design** | **9.63 km2** | **about 300** | **about 30** | Counted below |

The count: 67 missions, about 40 stranger missions, about 27 activities, about 25 stamps, about 40 collectibles: about 200 authored. Plus 64 anchors, 17 hubs and 22 sets. The rest comes from systems that the blocks feed: fares, calls, jobs, vendors.

**Targets, checked by the map report.** Walkable blocks: 25 to 40 per km2, so each 250 m tile has an anchor, one or two usable things and on average one authored thing. Drive-through roads: 3 to 4 beats per km. Corridors: one beat per 500 m.

## 11. Dead stretches and how they are filled

A dead stretch is a run of drive-through road with nothing to see, pass under, stop at or be stopped by. The check: no run over 600 m in the city, 900 m on an expressway.

| Road | Length | Beats now | Longest gap | Fill |
|---|---|---|---|---|
| NH-48 to the border | 4.2 km | 5 | about 0.9 km | Dhaula Kuan loops, the hotel strip, the statue, first sight of the towers, the Naka. Between them: Sethi's hoardings, the Metro overhead, parked trucks |
| Ring Road south arc | 4.2 km | 5 | about 0.9 km | The AIIMS loops, the market turn, towers with hanging banners, the Moti Bagh flyover, the cantonment wall |
| MG Road | 4.4 km | 5 | about 1.0 km | The viaduct joining, the wedding venue, farmhouse gates, the border shops, Mall Mile. The dark stretch after the wedding venue is empty on purpose (M32) |
| Barapullah | 4.6 km | 3 | about 1.6 km | It is in the air, so the views are the beats. Add two: the Nizamuddin yard from above, the hospital towers ahead |
| Sardar Patel Marg and the Crescent | 4.2 km | 3 | about 1.2 km | Forest is the point. Add: a monkey troop, a forest gate, a night barricade, milestones |
| Upper Ridge Road | 5.18 km | 8 | about 0.9 km | Empty on purpose, but never blank: the park gate, the climb, the crest lookout, the polo fence, the ruined theatre and the cross link, the forest gate, the old reservoir, the ruined lodge. By day monkeys and walkers. By night one bulb in 5 km |
| Aurobindo Marg | 3.8 km | 3 | about 0.9 km | Between the blocks it is short now. Safdarjung flyover, Green Park, the IIT wall |
| **Pushta Road** | **8.1 km** | **2** | **about 3 km** | **The weakest road in the map.** North half (to the Loha Pul): bund farms, nurseries, the closed bridge and its works, fishing nets, the trusses ahead. South half (to the Nizamuddin bridge): the skyline temple, the Metro bridge overhead, sand trucks. Decision 8: the south half is built last and cut first |
| Mathura Road, Ring Road by Raj Ghat (pilot) | 1.2 to 1.5 km each | 2 each | about 0.7 km | Long park and exhibition walls. Gates, hawkers, a bus stop crowd, the fort's river wall |
| Lutyens avenues | 19 km in all | Roundabouts every 400 to 600 m | 0.6 km | The roundabout is the beat: a statue, a guard post, a flower bed, a convoy |

## 12. Play in 3D: height, water and the underground

The places are listed in `STAGE1_OVERVIEW.md` sections 8 to 10. What they do in play:

- **Over and under.** Six places let one car go over while another goes under: the ITO stack, the station flyover and its foot bridge, the Ranjit Singh flyover, the AIIMS loops, Dhaula Kuan, and the Barapullah with the nallah track below. The cop's barricade call is strongest here: a barricade on the deck forces the under route.
- **Views.** The mosque steps. The Vijay Chowk crest. The Vikas Marg bridge crest. Katra Girdhari's roof. The Hauz Khas terraces. The rooftop bar. The Lal Kot ridge. Each is a first sight shot and a stamp.
- **Jumps.** The station flyover ramps. The Dhaula Kuan loops. The T3 departures ramp. The dry moat at the Red Fort. The bund at the Khadar tracks. Arcade jumps: forgiving, never required.
- **Roofs.** The old city (M63). CP's terrace ring (M62). The den (M40). Paharganj's hotel roofs (M51).
- **Underground.** Two car parks for fights and hiding (M10 and Patal Bazaar). One tunnel boss fight (M58). One basement heist (M24). The stepwell as a hide-out (M02). The records basement (M54).
- **Drains as routes.** The Barapullah nallah track. The ITO nallah from the Tilak Bridge underpass to the river: a way out of ITO on foot or by bike that no car can follow.
- **The monsoon state.** Ten flagged places flood. An underpass under water is a closed road, so the map's short cuts change: the station flyover becomes the only link, the tunnel shuts, ITO jams. In the basti, boats. On the river, the Loha Pul closes to trains. A chase in the monsoon state is a different chase on the same streets. Build order: flags in the block sheet now, underpass closures with Act 2, the basti flood with Act 4.
