# Golden street: the Red Fort crossing (PD-01)

Task P2-146, 2026-11-18. The place was decided by the owner with the map design on 2026-11-15 (map decision 3, `harness/design/map/MAP_DESIGN.md` "The golden street"): no options and no pick. This file fixes the exact 150 m on the signed road map, says what the game shows there today, and gives the definition of done in numbers. The tasks that build it are P2-154 to P2-165. The map is signed and locked: nothing here moves a road line.

## 1. Which street is which

Two streets meet here. They are often mixed up.

- **Netaji Subhash Marg** runs north and south in front of the Red Fort. It is a divided main road with traffic: a northbound carriageway on the west, a southbound one on the east, a planted median between. The U-turn gap by Sitara Bazaar is on this road, 370 m south of the crossing. The golden street is 150 m of this road.
- **Chandni Chowk** runs west from the crossing toward Fatehpuri. Since the 2021 redevelopment it is a car-free street paved in red sandstone from wall to wall, with no carriageway kerbs, a planted central median with carved sandstone bollards, jaali screens and terracotta planters, and heritage lamp posts. Walkers, cycle rickshaws and bikes use it. Cars, autos and e-rickshaws do not. Its mouth opens onto the crossing, and the view down it is part of the golden street.

Owner, 2026-11-18, with four current photos of the Chowk: "here I don't see the Chandni Chowk streets and all, because the streets here are different now. They are sandstone based streets, vehicles are not allowed, rickshaws, bikes can still go, it's mostly walkable."

**Photos are references, not a copy list.** Owner, 2026-11-18 (decisions.md "Owner photos are references, not a copy list"): "these are just references. Of course, we can put something on our own there as well to fill up things and show the condition and all." And on the Street View frames: "You can take reference from these images and whatever images you have created, a mix of both." So the photos say what kinds of things stand on the street and in what condition. Builders fill the 150 m with their own plausible things of those kinds and that wear, and never contradict a fixed feature a photo shows: the fort wall and Lahori Gate, the Digambar Jain Lal Mandir, the Old Lajpat Rai Market blocks, the road lines. The seasonal fair with its ferris wheel is optional event decor, not a fixed feature.

Plan (north up, not to scale; game km of `final_network.json`, x east, y north):

```
                         N
                         ^     Lal Qila metro gate (not built) 160 m north
   mohalla gate, shut    |
   [0.679,4.815]         |  NB   SB
                     371 o==|====|==o 372 ............ forecourt and Lal Qila ground ....... Lahori Gate [0.93,4.795]
  CHANDNI CHOWK  =========  | med|                                                          fort wall from x 1.0
  car free, sandstone 332 o=|    |       (median pieces 371-372 and 372-332:
  (view down the Chowk,     |    |        foot and two-wheelers only, no car turns)
   west)                    |    |
  market front | service    |    |  <- auto stand, east kerb, y 4.640 to 4.675
  lane 6 m     | lane       | 146|151 m
               |            |    |
  Radio Market lane ---- 156 o    o 1011
  (6 m, autos, no cars)     |    |
                            v    v   to Jama Masjid Road (331) and the U-turn PD-U1 [0.734,4.409], 370 m south
```

## 2. The exact 150 m on final_network.json

`harness/design/map/roads/final_network.json` (draft 24, made 2026-11-17, pilot bake 04c7b6d34127ff). World metres in the game: x = km x x 1000 + 621.6, z = -(km y x 1000) + 467.2 (the tile index offset).

| Piece | What | Nodes | Length | Width, way | Access (car, auto, scooter, foot) |
|---|---|---|---|---|---|
| w1102507029.1 | Netaji Subhash Marg northbound, the golden 150 m | 156 [0.687,4.627] to 332 [0.712,4.771] | 146 m | 6.6 m, one way north | yes, yes, yes, yes |
| w77617199.0 | Northbound through the crossing | 332 to 371 [0.713,4.783] | 12 m | 6.6 m, one way | yes, yes, yes, yes |
| w44830361.0 (first part) | Netaji Subhash Marg southbound, the golden 150 m | 372 [0.724,4.775] to 1011 [0.705,4.625] | 151 m | 6.6 m, one way south | yes, yes, yes, yes |
| w1136687918.0, w1136687919.0 | Across the median at the crossing (named Chandni Chowk) | 371 to 372, 372 to 332 | 14 m, 13 m | 6.6 m, walking street | no, no, yes, yes |
| w44141357.0 | Chandni Chowk, south half, mouth at 332 | 332 to 960 | 126 m | 6.6 m, walking street | no, no, yes, yes |
| w80940694.13 | Chandni Chowk, north half, mouth at 371 | 1035 to 371 | 128 m | 6.6 m, walking street | no, no, yes, yes |
| w1067871270.0 | Radio Market lane mouth (on to Esplanade Road as .1) | 156 to 157 | 11 m | 6 m lane | no, yes, yes, yes |
| w1070593584.2, .3 | Market service lane in front of the shops | 157 to 161 to 197 | 79 m, 21 m | 6 m lane | no, yes, yes, yes |
| w1067871271.1 | Lane west off the service lane | 160 to 161 | 84 m | 4.4 m lane | no, yes, yes, yes |

**Lane mouths in the 150 m and how they close.**
- Node 156, the Radio Market lane: open (a street of the walkable block). Autos and two-wheelers may enter, cars may not: the mouth gets the access barrier the game already uses for a lane no car may use (bollards with an auto-wide gap), from the asset library.
- Nodes 332 and 371, the Chandni Chowk mouth: open to walkers, cycle rickshaws and bikes, closed to cars, autos and e-rickshaws by a line of carved sandstone bollards across the mouth (owner photos 06, 07 and 09). E-rickshaws and autos wait outside that line, on the crossing side.
- Node 197, the north end of the service lane: a dead end, a court gate into a yard with a tree or a hand pump (`PD.json` streetEnds).
- The southbound carriageway has no side mouth between 372 and 1011. The forecourt and the Lal Qila ground are open ground on foot, not road pieces.
- The pedestrian subway: the Street View frames show blue subway signs and a subway entry shed by the crossing. The network has no foot layer for it, so it is not a working subway. Built as the entry shed and signs with the stair going down to a shut grille. **Proposed owner notice** (the orchestrator posts it; nothing waits): "The real Lal Qila crossing has a pedestrian subway under Netaji Subhash Marg. Add it as a walkable foot layer? Recommended default: no, a shut entry for now; it can come with the subway kit (P2-031)."
- Just outside the 150 m, in view: the shut mohalla gate at [0.679,4.815] ("a gate at the mohalla mouth, shut by a chain and a parked tempo", closure of arm w48534972.0), 46 m north-west of the crossing.

**No car turns at the crossing.** The two median pieces are walking street (no cars, no autos), so a car or auto cannot turn into the Chowk or U-turn at the crossing. The way back south for a northbound car is the U-turn gap PD-U1.

**The U-turn gap by Sitara Bazaar (PD-U1)** is not inside the 150 m. It is at [0.734,4.409] in block PD-08, 372 m south of node 372 along the southbound carriageway: a 15 m break in a 20 m median, joining node 0 (northbound) to node 1 (southbound). Owner, 2026-11-16. Its record says `ok: false` because the nearest junction is 79 m away against the 80 m rule of ROAD_RULES.md section 11. That is the signed state: no move, and no notice needed (the owner placed it).

**Access rule of the Chowk (a check, not a road change).** The network already marks every Chandni Chowk piece car false, auto false, scooter true, foot true, so no road line or access value changes and no owner notice is needed. What is wrong today is the surface and the parking: the bake draws the Chowk as asphalt carriageways with kerbs and a grass median, and parked autos and e-rickshaws stand inside it. The check (P2-159 and P2-161): 0 cars, autos or e-rickshaws parked or moving on any Chandni Chowk piece in a 2 minute run; cycle rickshaws (a slow agent kind, at most 10 km per hour) and two-wheelers only.

## 3. What the game shows there today

Shot 2026-11-18 on the current bake (04c7b6d34127ff), zone PD-01 state blockout, `node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_views.js` (and `time=19`, `time=22`). Console errors 0 in every run. Shots: `harness/reports/shots/pd01_<view>_<day|dusk|night>.png` (local, gitignored; rerun the command to remake them).

- **Road:** asphalt on both carriageways with white lane lines, kerbs and a grass median with shrubs. The Chandni Chowk mouth is also asphalt with a centre line, kerbs and a grass median (`pd01_chowk_mouth_w_day`, `pd01_crossing_chowk_day`): wrong against the owner's photos.
- **Market side:** three to five storey shop-houses with boards in Hindi and English, shutters, AC units and some wires, behind a 6 m service lane and a paved strip with trees (`pd01_market_fp_n_day`, `pd01_market_fp_s_day`). A blank beige box stands at the Chowk's south corner (`pd01_chowk_to_fort_day`).
- **Fort side:** lawn and a cream boundary wall with iron railings along the east footpath (`pd01_stand_day`), plain red boxes by the road (`pd01_south_drive_day`), the forecourt is lawn, not paving (`pd01_to_lahori_day`). The fort wall and Lahori Gate read at 200 m by day. At night the wall is not floodlit (`pd01_market_fp_n_night`).
- **Against the Street View frames of October 2025:** the market side is tall shop-houses where the real Old Lajpat Rai Market is low red-painted one and two storey blocks; the median is a grass strip with shrubs where the real one is a red-painted median wall with dusty soil, neem trees and palms; the kerbs are plain where the real ones are painted black and white; there are no bollards, barricades, stalls, subway signs, billboards or the Jain temple's red railing.
- **Life:** none. 0 people and 0 moving vehicles in all ten views (traffic is off by default). Parked autos and e-rickshaws in a row inside the Chowk.
- **Night:** street lamps throw visible cone shafts into the air (`pd01_stand_night`); a few shop interiors glow.
- **Earlier shots of the place:** `harness/reports/shots/hero_red_fort_from_chandni_chowk.png` and `hero_red_fort_first_sight.png` (2026-11-18 11:43), and the layout study `harness/design/areas/red_fort_surroundings_layout.md` "Current build compared" (7 mismatches, 2026-11-15).

## 4. Satellite and dated street photos

- **Satellite:** `harness/design/areas/red_fort_surroundings_layout_top.jpg` and `chandni_chowk_main_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, capture date not given by the service; local only, rebuilt with `node harness/design/areas/build_layout_top.mjs <area>`). The plan pins: Lahori Gate [1], the forecourt [12], the coach and car parking [13], Netaji Subhash Marg with autos at the Chowk end [14], the metro gates [15] [16], the Jain temple and Gauri Shankar temple at the Chowk end [17].
- **Target board, PD-01** (`harness/data/target_board.json`, entry `pd01_market_front`, every frame unsigned; the owner asked the orchestrator to sign for him once the board is right). The content frames show Netaji Subhash Marg itself. Chandni Chowk frames are there only for the one view down the Chowk from the crossing (`view: chowk_from_crossing`), at most one per light.
  - Day: `pd01_day_p1` (2024-11-06, the fort from the crossing with the P board, autos and lamp masts, CC0), `pd01_day_p2` (2023-11-29, the Lahori Gate forecourt, CC BY-SA 4.0), `pd01_day_sv1` to `pd01_day_sv6` (the owner's Street View frames of October 2025); Chowk view: `pd01_day_o2` (owner photo 07).
  - Dusk: no dated dusk photo of Netaji Subhash Marg yet (the light's `wanted` line; asked through P2-187); Chowk view: `pd01_dusk_o1` (owner photo 08).
  - Night: `pd01_night_p1` (the fort wall floodlit); Chowk view: `pd01_night_p2` (the Shaheedi Sthal chowk at 02:35 on 2024-03-12).
  - Game frames for craft only (GTA V and Watch Dogs 2, local): three per light.
- **Street View frames of Netaji Subhash Marg, October 2025, sent by the owner:** `harness/design/reference/owner/netaji_subhash_marg/01_streetview_2025-10_160.jpg` to `06_streetview_2025-10_165.jpg` (gitignored, Google images, never committed; described in `OWNER_PHOTOS.md`): 01 south past the fort park wall with palms, lamp masts and subway signs; 02 the Jain Lal Mandir behind its red railing with the four-script road sign; 03 Old Lajpat Rai Market from the road with bollards, barricades and kerb parking; 04 stalls under blue tarps under a huge tree; 05 old market fronts with a green arched shrine front; 06 the median and the fort side walk.
- **Owner photos of the Chowk, current per the owner, 2026-11-18:** `harness/design/reference/owner/chandni_chowk_main/06_2026-11-18_156.jpg` to `09_2026-11-18_159.jpg`, described in `harness/design/reference/owner/OWNER_PHOTOS.md` (gitignored: the repo is public). Also 01 to 05 of the same street (2026-11-14): the sandstone street at Sis Ganj, the lit street at night, the centre line with planters and bollards, the trilingual name stone, rickshaws by carved bollards with the fort behind. Photo 09 carries a caption overlay: ignore the text.
- **Area boards with dated photos:** `harness/design/areas/red_fort_surroundings.md` (18 current photos, 2019 to 2026) and `chandni_chowk_main.md` (only 2022 and later count: after the redevelopment).
- **Missing:** a dated dusk photo of Netaji Subhash Marg, and an eye-height photo along the service lane in front of the market. P2-187 asks the owner for them in Needs you; nothing waits, P2-158 uses the Street View frames, the satellite view and the board photos meanwhile.

## 5. Decisions for the golden street

- **The auto stand of M01** is a kerbside rank on the east kerb of the southbound carriageway, from y 4.640 to 4.675 (35 m, 15 to 50 m north of node 1011): 6 to 8 autos nose to tail, on the fort side by the Lal Qila ground, facing Radio Market across the road. An auto leaving it drives south to the hail without a U-turn, as the measured M01 leg does (`drive_times.json`: 0.31 km via Netaji Subhash Marg, snapped 23 m from the design point). The design point `cc_stand` [0.68,4.58] in `harness/design/map/tools/world.mjs` stays as it is (map design data); the built stand is about 80 m north of it on the same carriageway, so the hail leg grows by about 0.08 km to about 0.39 km. P2-158 records the built point; the M01 play script starts there. **Recorded (P2-158, 2026-11-19):** spawn pin `pd01_auto_stand` in `game/data/spawn_pins.json` (km [0.7108, 4.6575], world [1332.4, -4190.3], lat 28.654918, lon 77.236717, heading 187, the auto), the kerb lane of the southbound carriageway beside the middle of the rank; the M01 play script starts with `--spawn=pd01_auto_stand`. The rank itself is a 2.6 m lay-by outside the moving lanes (blueprint `golden.stand` and `golden.section`). **Built (P2-161, 2026-11-20):** the lay-by is not cut into the ground yet (the bake has a 2.2 m footpath between the kerb and the fort park wall there; the map is locked, so the bay is a mesh rule and a rebake of its own). The rank of 7 autos stands on that footpath strip, where the bay will be, off both moving lanes, in two parts with one auto's place free at y 4.654 to 4.661: the fixed view `pd01_stand` has its camera there, and the player's auto leaves from the lane beside it (`harness/data/plot_edges.json` rows `pd01_stand_autos_north` and `_south`).
- **Parked cars.** The Street View frames show cars and autos parked along the kerb in front of Old Lajpat Rai Market. They stand in the paved strip between the northbound carriageway and the service lane, never in a moving lane and never on the Chowk. P2-158 checks the strip width against the photos; if parking needs carriageway width, that is an owner notice with the default "park in the strip, no road change". **Checked (P2-158):** the strip is 4.7 m at node 156, 8 m at y 4.65 and 13.4 m at y 4.70 between the service lane and the kerb; a parallel car row (2.5 m) fits everywhere, angled parking where it is 8 m or more. The photos' kerb lane (two moving lanes plus a kerb lane, about 10 m kerb to median) goes outside the signed 6.6 m carriageway: no road change, no owner notice (decisions.md 2026-11-19). **Built (P2-161):** the parking is pinned rows of `harness/data/plot_edges.json` (`rows`, laid by `tools/plots/place_rows.ts`): 5 cars parallel at the kerb edge of the strip (y 4.668 to 4.697), 5 angled nose-in where it is 10 m or more (y 4.704 to 4.723), six two-wheeler rows of 4 to 7 on the service lane side, clear of the trees and the lamp poles; the strip is open frontage (`rule_rings` `pd01_market_strip`: the compound walls the default rule had put on it are gone); 4 cycle rickshaws beside the 5 e-rickshaws of the Chowk mouth rank, a police van at the forecourt edge.
- **Radio Market shopfronts are seen, not entered,** in the golden street. Open stalls with a lit, stocked front 2 to 3 m deep (counter, glass cases, phones and covers on pegboard, a tube light), shutters down at night with 1 to 3 left open. The front sits on the plot so that P3-014 (the interior kit) can later open one stall as a door without rebuilding the front.
- **The Chowk inside PD-01 is the redeveloped sandstone street, never asphalt.** The ground and the median kit run the whole length of the Chowk that is in view from the crossing, because a street style belongs to the street; the fronts west of PD-01 (PD-02, PD-03) stay blockout until P2-047.
- **Lights:** day is `--time=15` (the afternoon key, M01's hot hazy afternoon), dusk is `--time=19` (the dusk key), night is `--time=22` (the night key). They match the target board's split (day 5.5 to 17 h, dusk 17 to 19.5 h, night after).
- **Scope against later stages:** inside the fort (PD-S1) is the Act 5 set and is not judged here; the Parade Ground car park two levels down (M10) and the Radio Market interiors are P3-014. Landmarks that are not part of this zone task are stand-ins. In view they are judged only as far as this stage asks (the judge marks them "later", BENCHMARK.md and look-judge.md "Scope").

## 6. Definition of done, in numbers

Every number is checked on the final bake, in the fixed views of section 7 and inside the **golden corridor**: x 0.660 to 0.740 km, y 4.620 to 4.800 km (both carriageways, the median, the market service lane and footpath, the east footpath and the forecourt edge), plus the **Chowk mouth**: x 0.600 to 0.712, y 4.765 to 4.800. "Per 100 m" is per 100 m of corridor length along the road.

| # | Criterion | Number and range | Proven by | Task |
|---|---|---|---|---|
| 1 | Look, three lights | Look-judge verdict `final` for zone PD-01 in day, dusk and night with life on; every view D 8 or more and C 8 or more, no import flag, no blocker or gap finding, every WORLD_LOGIC heading holds, boundaries and drives pass; the judge's last exam passed | `harness/data/judge/PD-01/<date>.json`, `zones.mjs final` | P2-165 |
| 2 | Signed target frames | Each light has at least one signed frame: his click on the Board page, or his words relayed by the orchestrator with the inbox message (he asked the orchestrator to sign for him once the board is right); else "missing for final" | `node harness/bin/targetboard.mjs check`, the judge packet's missing list | owner, P2-165 asks |
| 3 | Props from the library only | Every prop instance in the corridor is a library kind in state `approved`: 0 placeholder, 0 candidate; the bake refuses otherwise once the zone is final | placement report, P2-151 bake check | P2-154 to P2-156, P2-160 |
| 4 | Parked two-wheelers | 18 to 30 per 100 m on the market side, in rows of 4 to 10 | life metric (printed) | P2-161 |
| 5 | Parked cars | 4 to 10 per 100 m in the market-side strip of section 5 (Street View 03); 0 in any moving lane and 0 on any Chowk piece; 1 or 2 official vehicles (police van or PCR) at the crossing or the forecourt edge | life metric and access test | P2-161 |
| 6 | The auto stand | 6 to 8 autos queued in the rank of section 5, 2 to 4 drivers standing or squatting by them | life metric, `pd01_stand` view | P2-161, P2-162 |
| 7 | Rickshaws at the Chowk mouth | 4 to 10 cycle rickshaws and e-rickshaws waiting outside the bollard line; inside the Chowk only cycle rickshaws and two-wheelers | life metric, access test (section 2) | P2-161 |
| 8 | Handcarts and vendor carts | 2 to 5 per 100 m, on the market footpath and at the forecourt edge, never in a lane, crossing or doorway | placement test | P2-160 |
| 9 | Moving vehicles in view | Median over 30 s, sampled each second, in `pd01_south_drive`, `pd01_market_fp_n`, `pd01_stand`, `pd01_crossing_chowk`: day 8 to 20, dusk 10 to 24, night 2 to 8. Day mix on the main road: autos 25 to 35 percent, two-wheelers 30 to 40, cars 15 to 25, e-rickshaws 5 to 15, about one bus a minute. Flow: 30 to 60 vehicles pass the stand line on each carriageway in 2 game minutes by day | traffic metric (printed), 2 minute run with 0 overlaps and 0 off-lane | P2-161 |
| 10 | People in view | Counted when inside the frustum, within 80 m, with a clear ray to the head. Market views by day 25 to 50 (10 or more walking); `pd01_to_lahori` 30 to 80; Chowk views 30 to 70; dusk 1.2 times day (the evening peak); night: market views 3 to 12 (shutters down, a few sleepers, guards, a chai stall), forecourt 0 to 10. 0 people in lanes or inside geometry | people metric (printed), test | P2-162 |
| 11 | People alive in the corridor | Day 60 to 120 (the people budget is 0.6 ms for about 120 on a light rig); varied clothing, no two neighbours alike | people metric, clone check | P2-162 |
| 12 | Animals | Pigeons at the forecourt by day; 1 to 3 dogs at night | views | P2-162 |
| 13 | Ambient sound | Two beds: `sfx_amb_old_city_avenue` (market side and Chowk) and `sfx_amb_fort_plaza` (fort side), crossfaded across the road, day and night mixes; horns 6 to 15 a minute by day on the main road, 0 to 3 at night; vendor calls 1 to 4 a minute by day; no silence over 5 s by day; licences recorded in the asset library | the audio debug info P2-162 adds (GAME_HOOKS.md) | P2-162 |
| 14 | Close range | At 1 to 3 m (`c1`): a market shopfront (shutter, board, step), a Radio Market stall front, the kerb and footpath at the stand, a carved Chowk bollard with its paving, a terracotta planter and jaali screen, the median kerb and planting, a lamp post base, an electric box with its wires, a parked two-wheeler, an auto at the stand, the fort wall base at the forecourt. Each: critic or judge score with the reality pass (8 with no line under 6, REALITY_MATCH.md), judge D 8 and C 8; the cheap checks report 0 flags on the walk shots (flat colour, shimmer, support, scale, clones, zone fit) | close views on the board, `reality.mjs`, P2-157 checks | P2-159, P2-160, P2-165 |
| 15 | Frame time | On the M2 Pro, quiet window, load quoted, GPU ballast (`perfwindow.mjs`): frame p95 10.0 ms or less in each light (fail 12.0), fps floor 55, over the fixed views and a 60 s drive and walk of the corridor with life on; people 0.6 ms or less, vehicles 0.4 ms, dressing 0.5 ms, night light extras 0.8 ms. If P2-163 re-signs the budgets, its numbers win | perf report (printed) | P2-159, P2-163, P2-164 |
| 16 | Night light has a source | Fort wall floodlit as the real one is, lamp pools from real fittings, shop glow, headlights; no light without a source, no cone shafts in clear air, a matte night road with no broad sheen | light-has-source and sheen checks: 0 flags | P2-164 |
| 17 | The Chowk | Red sandstone from wall to wall, no carriageway kerbs, the median with carved octagonal bollards, jaali screens, terracotta planters and planting, heritage lamp posts; 0 asphalt texels on any Chandni Chowk piece in the Chowk views | ground check on the Chowk pieces, views beside owner photos 06 to 09 | P2-159, P2-160 |

**How rows 4 to 7 and 9 are counted (P2-161).** Scenario `golden_pd01_life` (day; `_dusk` and `_night` for row 9's other lights), script `harness/verify/scripts/golden_pd01_life.js`, hooks `traffic('life')`, `traffic('view')` and `traffic('stats')` (docs/GAME_HOOKS.md). Parked vehicles are counted from what the plot pass draws inside the rings of `game/data/traffic/zones.json` `pd01.metrics` (per 100 m: the count over 1.5, the corridor's 150 m). "Moving vehicles in view" counts the traffic's vehicles (parked ones never; one waiting at the red is traffic) inside the camera's frustum, within 120 m, with a clear ray to the body's middle, the rule row 10 gives for people; the number of those rolling over 0.5 m/s is printed beside it. "2 game minutes" is 120 s of sim. Flow and mix are counted at the stand line (y 4.6575) of each carriageway after the street has run a minute. The traffic, its signal at the crossing (green 42 s for the main road and 20 s for the Chowk, amber 3 s, all red 2 s; the four heads count down with it) and its kinds are data: `game/data/traffic/zones.json`, `signals.json`, `kinds.json`. Under the harness the traffic is off unless the query has `traffic=on` (or a scenario starts the zone): add it to shoot the fixed views with life on.

## 7. Fixed views

`harness/verify/scripts/golden_pd01_views.js` shoots these ten views in the light the game starts with; every golden task and its verifier use the same frames, named `<view>_<day|dusk|night>`. P2-158 adds them as board views of zone PD-01, so the judge's packet sees them too. **Added (P2-158):** 30 views `pd01_<view>_<day|dusk|night>` in `harness/data/benchmark.json` at hours 15, 19 and 22 with the same poses (eye 1.7 m, target 40 m ahead and 0.5 m up; the top view from 320 m), areas `chandni_chowk_main` (market and Chowk views) and `red_fort_surroundings` (fort side views): `node harness/bin/benchmark.mjs shoot --views pd01_stand_day,...`.

| View | World x, z | Heading | Height | Looks at |
|---|---|---|---|---|
| pd01_top | 1341.6, -4232.8 | top | 320 m | the corridor from above |
| pd01_market_fp_n | 1306.5, -4187.8 | 10 | 1.7 m | north along the market side to the crossing |
| pd01_market_fp_s | 1323.8, -4287.8 | 190 | 1.7 m | south along the market front from the crossing |
| pd01_crossing_chowk | 1333.6, -4303.8 | 274 | 1.7 m | the view down the Chowk from the crossing |
| pd01_chowk_mouth_w | 1313.6, -4304.8 | 274 | 1.7 m | inside the Chowk mouth, west |
| pd01_chowk_to_fort | 1281.6, -4306.8 | 94 | 1.7 m | from the Chowk east to the crossing and the fort (owner photo 07 view) |
| pd01_to_lahori | 1349.6, -4307.8 | 84 | 1.7 m | east across the forecourt to Lahori Gate |
| pd01_fortside_to_market | 1340.6, -4229.8 | 275 | 1.7 m | from the fort side west across both carriageways |
| pd01_stand | 1335.6, -4189.8 | 7 | 1.7 m | the auto stand, north to the crossing |
| pd01_south_drive | 1350.6, -4402.8 | 183 | 1.4 m | an auto driver coming south into the crossing |

## 7b. The blueprint and the plan sheet (P2-158)

The plot by plot study is `harness/data/blueprints/chandni_chowk_main.json` `golden` (one place for the whole zone, both sides): plots M1 to M6 (market side), C1 to C4 (the Chowk mouth), X1 (the crossing), D1 (the median), F1 to F4 (the fort side) with buildings, frontage, signage, encroachment, wires, parking, trees and furniture positions; the street section against the network and the lane model; the stand; the sightlines; and the prop counts per 100 m (`per100m.props`; the life numbers stay in section 6 and `per100m.life` points at its rows). The bake reads only its restyle rings (Old Lajpat Rai Market low and red, the old fronts) and `red_fort_surroundings.json`'s clear ring (no building on the fort side strip). The checkable facts `pd01_*` are in both facts files. The plan sheet, satellite with the network and the plots beside the photos: `node harness/design/areas/golden_plan_sheet.mjs` writes `harness/reports/golden/PD-01_plan.jpg` (local only, it holds the owner's photos).

## 8. What it needs

**Ground and road.** Asphalt for the two carriageways with dashed lines, worn paint and patches; the median as a red-painted median wall with a black and white kerb, dusty soil with litter, neem trees and palms (Street View 06); black and white kerbs; the market footpath (broken concrete and grey tile, 1.5 to 2.5 m) and the service lane; the east footpath with an orange and white kerb; the forecourt in grey and red-pink stone flags 40 to 60 m across; the Chowk in red sandstone slabs from wall to wall (material library, P2-083).

**The Chowk kit** (owner photos 01 to 09): sandstone paving in its pattern, octagonal carved sandstone bollards with the star motif, red sandstone jaali screens, big terracotta planters and urns with young trees, the planted median garden (with its green mesh fence), heritage double-arm black lamp posts with lantern heads, sandstone kiosks, the trilingual name stone. These are props of P2-154 and ground of P2-159.

**Buildings.** The market side as the Street View frames show it: Old Lajpat Rai Market (the model of Radio Market) as low red-painted one and two storey blocks with AC units, dishes and a welcome board; old market fronts of two to four storeys with peeling plaster, blue tarp awnings, an empty billboard frame and a telecom mast on a roof, and a green and white arched shrine front with Urdu script (respect rule); the Digambar Jain Lal Mandir with its red shikhara spires behind a red iron railing on a red-painted plinth, with parking behind the railing, and the Gauri Shankar temple beside it (fronts only, respect rule); stacked boards in Hindi, English and Urdu, shutters, overhead wires (many on the market side, few on the fort side). Off the main road, inside the Chowk and the lanes, the old city front of three and four storey shop-houses with added floors.

**Fort side.** Along the road: the low red-painted wall of the fort park with agave and palms behind it, a black and white kerb, tall twin-arm lamp masts, a long iron fence along the walk (Street View 01, 04, 06). Then the fort wall, dry moat edge and Lahori Gate with its barbican and the flag, judged at 60 m and beyond; the boundary of the Lal Qila ground; the blue P parking board, ASI, CISF and brown tourist boards; tall twin-arm lamp poles and a high mast; floodlights up the wall.

**Built (P2-275, 2026-11-20).** The edge of the Lal Qila ground is a brown iron fence on a low red plinth at the back of the east walk, from y 4.620 to the forecourt and on north of it to the metro entry (plot wall kind `fort_fence`, rule rings `pd01_fort_ground_fence` and `_north` of `harness/data/plot_edges.json`); the forecourt edge has no wall. The 49 machine-learned footprints on the ground (the fair and event sets) are no longer built as 12 m red boxes; the metro entry and two mapped buildings are low lodges in the fort stone. The Lahori Gate flags stand a 15 cm kerb over the road (terrain kerbed forecourt). The Lal Mandir is the kit recipe `jain_temple` in red, its fronts on the Chowk and the road; its red railing on the road front and the open parking court are still to come (a map building stands on the court).

**Built (P2-298, 2026-11-20).** Close range finish. The fence runs on over the south stretch of the fort walk too (the ring's west edge follows the kerb there); its plinth is one swept piece, darker toward the foot, with a coping and dust drifts, the bars end in arrowhead finials over the top rail and rust at their feet, the posts carry ball finials. The Lal Mandir's walls are red painted render (no stone blocks), its ground arches hold stone jalis and boarded doors with brass studs, the gate has big doors and lamp niches with soot over them, its piers show rain runs, its upper storey sun-faded patches and its plinth damp and salt. The strip between its front and the Chowk is Chowk sandstone; its court is pavers worn by the parked cars (oil, tracks, relaid patches). The lodge's bays hold jalis and painted iron doors. golden_pd01_audit: 0 problems.

**Props (about 30 kinds, P2-154):** the Chowk kit above, red and white striped bollards on the footpath edge, steel bollards and the auto-wide barrier, red plastic and yellow Delhi Police barricades, traffic cones, blue subway signs and the subway entry shed, billboards on scaffolds, the four-script road name sign, a loading zone sign, stalls under blue tarps and umbrellas, goods laid on the ground, a police booth, traffic signal heads and poles, lamp poles of the area, MCD bins, benches at the forecourt, No Parking and street name boards, electric poles and boxes, wire bundles, a bus stop shelter, a chai stall, handcarts and vendor carts, a water cooler, AC units, roof tanks, CCTV poles. All from the asset library through intake (P2-150).

**The 30 kinds, chosen (P2-154, 18 Nov):** set PD-01 of the asset library, `node harness/bin/asset_library.mjs plans PD-01` prints it in order with each kind's planned source, task and licence; `asset_library.mjs sheet PD-01` puts each kind's source picture beside a dated photo (harness/reports/assets/PD-01_sources_1.jpg to 3). Kinds 1 to 15 are built in P2-155, 16 to 30 in P2-156. 24 are code meshes, 3 parametric code, 2 Poly Haven CC0 plants (the young planter tree and the median shrub, licence record `polyhaven_cc0`), 1 owner card (the parked commuter motorbike, `model_veh_splendor`, record `owner_card_vehicles`). Left out and where they went: DEFERRED.md "Look, assets".

**Placed by recipe (P2-013, 2026-11-20).** The prop recipe system (docs/ARCHITECTURE.md "Street dressing by recipe") dresses three rings of the corridor from the blueprint's `per100m.props` (midpoints of the ranges, read from the blueprint, never copied): `pd01_market` (the market side, 150 m), `pd01_fort` (the fort side, 150 m) and `pd01_chowk` (the Chowk in view from the crossing, 104 m), with library kinds that passed the critic or that the owner accepted. The plan rows it answers (number per 100 m on the final plot pass, blueprint range, verdict):
- Market (`market`), round 2 (2026-11-20): bollard_striped 49 in groups of 4 to 7 (40 to 60, pass), road_bollard 9 at the lane mouths and corners (6 to 12, pass), barricade_water_red 2.7 (2 to 4, pass), stall_tarp 6 on the footpath and the strip (4 to 8, pass), electric_box 2 (1 to 3, pass), sign_post 2.7 (2 to 4, pass), dustbin_street 1.3 (1 to 2, pass), tea_stall 1.3 (1 to 2, pass); electric_pole, kit_cables (spans on electric poles) and billboard_scaffold not placed (electric_pole and billboard_scaffold are under the critic bar; P2-160).
- Fort (`fort`): bollard_striped 22 (15 to 30, pass), traffic_cone 7 (4 to 10, pass), road_sign 2 (1 to 3, pass), dustbin_street 1.3 (1 to 2, pass); lamp_street_pole stays with the street lamp rig (no second pole), wall_railing_m and kit_cables left to P2-160.
- Chowk (`chowk`), round 2: cc_bollard_octagonal 150 (140 to 170, pass) in groups of 3 to 7 with breaks (never a row of 8 at one step), each at least 1 m from the next, none in a gali mouth (the side lines need 6 m of Chowk inward), cc_planter_terracotta 16 in all, 9 with veg_planter_sapling (14 to 20 and 7 to 10, pass), cc_jaali_screen 14 (10 to 20, pass), cc_lamp_heritage 10 (8 to 10, pass), cc_kiosk_sandstone 6 (4 to 8, pass). The rest of the Chowk to Fatehpuri (ring `cc_main`, 1262 m) takes the same numbers plus 3 hand carts per 100 m and reaches 181 of 205 per 100 m (bollards 131 of 155: the groups leave less room on its narrower beds). Round 1: cc_bollard_octagonal 156 (140 to 170, pass), three in five along both median bed edges and the rest on a line each side (plot C3 "sides"), cc_planter_terracotta 17 in all, 9 of them with veg_planter_sapling, in the bed (14 to 20 and 7 to 10, pass), cc_jaali_screen 14 in runs along the bed (10 to 20, pass), cc_lamp_heritage 10 and cc_kiosk_sandstone 6 on the side lines (8 to 10 and 4 to 8, pass). Differs from the plan: the side lines stand about 3 m off the fronts, not 4 to 5 m, because the Chowk's walking lanes run there in the lane model (a footprint keeps 0.9 m off a walking lane's middle). cc_median_fence_m and veg_median_shrub_beds left to P2-160.
- Crossing (`crossing`, once): police_booth, traffic_signal (owned by the traffic signal), plot_barricade, bus_stop and the forecourt benches are not placed by the recipes: P2-160 places them at the blueprint's points.
- Rows of section 6: row 8 (handcarts and vendor carts 2 to 5 per 100 m) is P2-160's (no handcart in the rings yet); row 3 (library only) holds for every dressing prop: the recipes refuse a kind that is not in the library with a model and a counted pass (test `tools/plots/dressing.test.ts`).


**Vehicles (P2-115 parts spec):** CNG autos, e-rickshaws, cycle rickshaws, two-wheelers (commuter motorbikes and scooters), small cars, a DTC bus, a police van or PCR.

**People:** tourists and school groups, shoppers, porters with loads, vendors, auto drivers, police and CISF, guides and photographers; sleepers and guards at night. Respect rule of GAME.md.

**Sound:** the two beds of criterion 13 (already registered in `harness/requests/sfx.json`), horn and vendor one-shots, temple bells at the evening aarti. Placeholders until the owner's files arrive; nothing waits for them.

Seasonal: the fair with its ferris wheel and rides (Street View 01, 06) is optional event decor for its season, never part of the default street.

## 9. Risks

1. **The old city kit is the hardest kit.** Dense, irregular, added floors, signs, wires and encroachment. It fails in two ways: empty and generic ("any Indian city"), or random clutter. Guard: the blueprint plot by plot (P2-158), counts from the photos, the swap test, the clone check.
2. **The Chowk surface touches the road mesh.** The bake draws walking streets as kerbed carriageways. Flush sandstone across the whole width changes a shared system (the road and ground builder): P2-159 replays the milestones that use it and keeps the road lines and access as they are.
3. **The fort is a hero landmark seen at 200 m.** Today it reads as plain red boxes near the road and is dark at night. It must pass at 60 m and beyond; its interior stays out of scope.
4. **Life cost.** 60 to 120 people and 30 to 60 vehicles a lane in 2 minutes is the first real life in the game; the people line (0.6 ms) is an estimate, not a measure.
5. **Traffic at the crossing.** No car turns at the crossing and no U-turn inside the 150 m: the lane follower must never turn into the Chowk or across the median.
6. **Photos.** No dated eye-height photo of the market side of Netaji Subhash Marg yet; the satellite capture date is unknown.
7. **The map is locked.** If P2-158 finds a width or lane in the photos that disagrees with the network, it goes to the owner as a notice with a recommended default; the build goes on with the signed roads.
8. **The stand moved 80 m from the design point.** The M01 hail leg grows by about 0.08 km; P2-158 records the built point.

## 10. The golden route

In order (map decision 3). After the first three, M01 is playable start to finish at the bar; after the fourth, M02.

1. **The Red Fort crossing (PD-01):** proves the old city market front beside a hero landmark, with traffic, a stand, a crowd and a car-free sandstone street at its edge. The first minute of the game.
2. **A gali of Kagazi Bazaar (PD-07):** proves the lane recipe: 2 to 5 m lanes, walls close on both sides, wires overhead, two-wheelers, the M01 shortcut drivable by auto at the bar.
3. **The Ajmeri Gate forecourt (ST-01):** proves the station edge: the gate monument with traffic round it, the drop-off, crowds with luggage, the station front.
4. **A quadrant of the CP Inner Circle with Rafiq's stand on Janpath (CP-01, CP-05):** proves the opposite recipe, planned, white and clean, and the driver's home stand where M01 ends and M02 starts.

## 11. The cost (filled by P2-165)

Hours, builder runs and usage spent on the street, from the journal: written here when the gate passes.
