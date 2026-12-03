# Element finish plan for the golden street (RP-166, 2026-12-03)

> **Note (RP-168, later on 2026-12-03).** The new asset method (look-dev stage, Blender path with baked wear, contact sets, a CP facade kit) is tried first in a trial area at Connaught Place (CP-01, the Inner Circle face at cp01_colonnade), not on the golden street. Owner: "do it in a different area and if it looks good, then we can bring it to handni chwok" and "connaught place". The people element (P1) goes on here, with the crowd judged at 3 and 10 m and leads at 1.5 m. The ground element tasks P2-751 and P2-797 to P2-802 are held until the owner's yes on the CP side by side (P2-861, then P2-863). P2-811 (buildings) and P2-814 (trees) were skipped: the CP kit, the Blender C rows and G1 replace them. Plan and ordered list: `harness/state/plan_RP168.json`; decision: decisions.md 2026-12-03 "RP-168 plan".

This plan replaces the cut list of `GOLDEN_FINISH_PLAN.md` (sections 4 and 5) as the way the golden street gets finished. That file keeps the target (section 1), the done list for the street frame (section 2), the rule for owner notes (section 6) and the punch list (section 9, the 135 rows mapped below). Decision: `harness/state/decisions.md` "2026-12-03 Element by element finish (RP-166)". Modes: GOLDEN STREET FINISH FREEZE and LEAN CHECK stay on; two lanes, one builder plus one verifier each.

## 0. In one minute

- **The owner, 3 Dec:** "Bro even after so many days of work things are still not finished in golden street, are we building in a wrong way, should we have a proper plan on top of this like while working on pavement work on it till finish like they should have proper dayand night light, proper duat stains, same for people same for shopfronts and building, test on 4-5 building first and then put it in game, same for people?"
- **Answer: yes, we were building it the wrong way round.** Tasks fixed one fault in nine views at a time. 126 rows stayed open, critic scores sat at 6.5 to 7.0, and no single thing (a pavement, a person, a shop front) was ever finished end to end.
- **New way:** one kind of thing at a time. Take 4 or 5 samples of it, finish them on a bench by day and by night, with wear, dust and stains, beside dated Delhi photos. Show the bench to the owner. Then roll it out to the whole street and check the street frames. The next kind starts only when this one is finished.
- **Two lanes at once:** the street lane does pavement and ground first; the people lane does people first (main checkout, the MakeHuman sources live there).
- **The owner still signs the street at the end (P2-165).** His 3 Dec message counts as "not yet".

## 1. Why the old way stalled, and what this adds to the audit

The practice audit (`harness/design/audits/2026-12-02_GAMEDEV_PRACTICE_AUDIT.md` section 4) already set "tracer first" (change 4), "done is a frame" (change 2) and the "source ladder" (change 5). They stay. What was missing:

1. **The unit of work was a fault, not a thing.** A task like "night ground light in all 9 views" touched one property of every object. Nothing was ever finished as an object. Now the unit is one element class, and a task finishes one property of that element on 5 samples.
2. **The first proof was the whole street.** Every change was judged in 18 crowded frames where five other faults hid it. Now it is judged first on a bench of 5 samples at 1.5, 3 and 10 m, where nothing else is in the way, and the street frame comes after.
3. **Wear came last or never.** Dust, stains and worn edges were a punch row. Now wear is a line of the "finished" checklist of every element and its own task in the first two elements.
4. **Night was a separate pass.** Now every bench shot is taken at 15:00 and at 22:00, so an element is never finished by day only.

## 2. Element order

Two lanes run side by side. Within a lane, the next element starts only when the one before is finished (its rollout task is done). Each later element is planned by a planner task when the element before it is finished, so it uses what the earlier ones taught.

| Lane | # | Element | Why this place in the order |
|---|---|---|---|
| Street (`.worktrees/lane2`) | 1 | Pavement and ground | The owner named it first; it fills the foreground of all 18 frames; it has the fewest object kinds (5 surfaces), so it also proves the bench method cheaply |
| Street | 2 | Shop fronts and buildings | The biggest mass in every frame and the most rows (29); it stands on the finished ground, so wall feet and kerbs meet once |
| Street | 3 | Signs | Boards hang on the finished fronts; the owner's own boards are the best source the street has |
| Street | 4 | Lights at night | Lamps light finished ground, fronts and boards; tuning light before them is wasted |
| Street | 5 | Trees and planting | Few rows (4); trees frame the fronts and cast their shadows on finished ground |
| Street | 6 | Landmark edges: Lal Mandir corner, fort side and Lahori forecourt, the auto stand | The set piece, last: each is a mix of ground, walls, signs, light and planting, built from the finished kits (27 rows) |
| People (main checkout) | P1 | People | The owner named people with ground and buildings; the MakeHuman work and hair are already running there |
| People | P2 | Vehicles | Drivers and riders are people bodies, so the cars come after the people; 13 rows |

The end, after both lanes: P2-817 (the cost measured again beside the P2-770 baseline), then P2-165 (the owner walks and drives the street by day and night and says yes, or "moved on, not signed").

## 3. How one element is finished

### 3.1 The steps

1. **Bench.** Pick 4 or 5 samples that cover the element's kinds, each with a dated Delhi photo (the owner's photos, the Street View frames of October 2025, dated Commons photos; never ask the owner for photos). The bench tool (`node tools/look/bench.mjs <element>`, built by P2-794) shoots each sample at 1.5, 3 and 10 m at eye height, at 15:00 and 22:00, and draws one sheet: a row per sample, the photo first, then 3 day and 3 night cells. The first sheet is the "before" sheet, with a fault list per sample against its photo (3 to 6 rows each, every row a visible thing).
2. **Finish tasks on the bench.** One task per property or kind (surfaces, wear, night response, a kind of object), each judged on the bench sheet by an independent critic (the verifier; makers never score their own work). About 90 minutes of builder work each.
3. **Bench to the bar.** The verifier reads the after sheet beside the before sheet and the photos and scores every sample. One fix round for what is under the bar.
4. **Owner look.** The orchestrator puts the after sheet in front of the owner the same day (a dashboard notice with the path, and the terminal). His words are recorded in this file. Nothing waits for his answer (project rule: never wait); notes that come before the rollout merges are worked in the rollout, later ones become punch rows of the element.
5. **Rollout.** What the bench finished goes onto every instance of the element in the corridor (data, placement, switches on by default where the bench chose them).
6. **Street frame check.** The 18 frames (nine PD-01 finish views by day and night) read before and after. Every row of this element in section 4 is fixed (before and after cell) or cut with a reason. Then the element is marked finished below, with the frame sheet path and the owner's words or "moved on, not signed".

### 3.2 Finished means (the checklist of every element)

| Line | Finished when |
|---|---|
| Day light | At 15:00 each sample reads as its photo at 1.5, 3 and 10 m; critic material, shape and detail 7 or more |
| Night light | At 22:00 each sample reads under the corridor's lamps: lit where a lamp is, no flat orange, no black blob; critic light line 7 or more |
| Wear, dust and stains | Dust where the photo has it, worn edges, stains with soft edges and no repeats within 10 m; critic wear line 7 or more |
| Close range | At 1.5 and 3 m: no seams, no floating parts, no flat colour, real edges (bevels, joints, hems) |
| Variety | No two samples or instances side by side look alike; the street shows the photo's mix |
| Photo match | The critic score is 7.5 or more per sample, no line under 6, beside the dated photo; the reader names what still differs |
| Cost | Printed with the machine load at the rollout against the main run before it; a rise over the element's share names its first lever. Not a gate (audit change 10); P2-817 measures the whole once more at the end |

### 3.3 What each element's bench holds

| Element | Samples (4 or 5) | Photos |
|---|---|---|
| Pavement and ground | g1 red paver market footpath, g2 market kerb and gutter, g3 asphalt carriageway with dashes and patches, g4 Chowk sandstone with a median bollard, g5 Lahori forecourt flags | Owner photos 01 to 09, Street View sv1 to sv6, pd01_day_p1, pd01_day_p2 |
| Shop fronts and buildings | The M1 tracer front, a market front of M2 to M5, a Chowk front of C1 to C4, the b02 shell, a fort side shed | Owner photo 03, Street View frames |
| Signs | An owner board, a painted text board, a direction sign, a wall poster, the crossing signal head | Owner boards (P2-071), dated street photos |
| Lights at night | A twin-arm median mast, a fort side pole, the crossing mast, a shop's light spill, a stall bulb | Owner photo 02, pd01_night_p1 |
| Trees and planting | A neem, an arjun, a median acacia, a median shrub bed, a temple court palm | Owner bark and leaf images, dated photos |
| Landmark edges | Lal Mandir railing and spires, its Chowk front, the fort side red wall with agave and palms, the Lahori forecourt edge, the auto stand rank with the subway board | Owner photos 01 and 05, pd01_day_p1, pd01_day_p2 |
| People | p1 young man in kurta and pyjama, p2 middle-aged man in shirt and trousers with receding hair, p3 woman in salwar kameez with dupatta, p4 older woman in kurta and churidar with a grey bun, p5 a young person in Western wear; the darkest and lightest skin of the mix between them | Dated Commons street photos, harness/design/reference/faces |
| Vehicles | An auto with its driver, a cycle rickshaw, a platform car (the Bichhoo), an imported family car, a bus or a scooter with its rider | Dated street photos, owner photo 01 |

## 4. Every punch row mapped to an element

All 135 rows of `GOLDEN_FINISH_PLAN.md` section 9: 126 open rows ("after the finish") and 9 already closed. A row belongs to the element that owns the thing the player sees.

| Element | Rows | Count | Tasks |
|---|---|---|---|
| 1 Pavement and ground | 3, 16, 28, 29, 34, 45, 51, 66, 70, 72, 77, 99, 101, 102, 123, 127 | 16 | P2-795 to P2-802, P2-751 |
| 2 Shop fronts and buildings | 1, 2, 4, 7, 8, 10, 12, 15, 19, 22, 33, 36, 38, 39, 63, 67, 71, 74, 76, 78, 79, 107, 108, 109, 110, 113, 115, 118, 130 | 29 | P2-811 (plans it) |
| 3 Signs | 5, 13, 73, 75, 97, 98, 100, 125 | 8 | P2-812 (plans it) |
| 4 Lights at night | 9, 18, 25, 53, 55, 83, 93, 94, 122 | 9 | P2-813 (plans it) |
| 5 Trees and planting | 6, 52, 69, 134 | 4 | P2-814 (plans it) |
| 6 Landmark edges | 11, 17, 20, 24, 27, 32, 41, 42, 43, 46, 47, 57, 58, 59, 60, 61, 62, 64, 68, 88, 89, 90, 91, 92, 103, 131, 132 | 27 | P2-815 (plans it) |
| P1 People | 14, 23, 31, 35, 37, 40, 44, 48, 80, 81, 82, 84, 86, 87, 95, 96, 104, 105, 106, 120 | 20 | P2-793, P2-803 to P2-810, P2-714 |
| P2 Vehicles | 21, 26, 30, 49, 50, 56, 85, 111, 112, 114, 116, 117, 133 | 13 | P2-816 (plans it) |
| Closed before RP-166 (fixed, done or no player fault) | 54, 65, 119, 121, 124, 126, 128, 129, 135 | 9 | none |

Total: 126 open rows mapped plus 9 closed = 135 rows.

| Row | Element | View | Light | Fault (short) |
|---|---|---|---|---|
| 1 | Shop fronts and buildings | market_fp_n | day | Bare tan sand under the trees, right of the footpath, with one table stall on it |
| 2 | Shop fronts and buildings | market_fp_n | day | Handcart at left with two loaf-shaped sacks |
| 3 | Pavement and ground | market_fp_n | day | Near carriageway at right has parallel tyre lines like rails |
| 4 | Shop fronts and buildings | market_fp_n | day | Shop fronts at left are bare brick with blank upper floors |
| 5 | Signs | market_fp_n | day | Sign boards on the fronts are small plain bands |
| 6 | Trees and planting | market_fp_n | day | Tree crowns down the road are one repeated umbrella shape |
| 7 | Shop fronts and buildings | market_fp_n | night | Bare sand foreground with one table stall |
| 8 | Shop fronts and buildings | market_fp_n | night | Loaf-sack handcart at left |
| 9 | Lights at night | market_fp_n | night | Lamp at right lights little of the road, foreground dark |
| 10 | Shop fronts and buildings | market_fp_n | night | Shop fronts at left are dim |
| 11 | Landmark edges | market_fp_s | day | Temple corner at left is a long red arcaded block, not the red spires behind a railing |
| 12 | Shop fronts and buildings | market_fp_s | day | Centre of the frame is a bare sand forecourt |
| 13 | Signs | market_fp_s | day | Blue direction sign has tiny unreadable lines |
| 14 | People | market_fp_s | day | Woman in white near the camera has a square torso, pinned arms and one dark grey skin |
| 15 | Shop fronts and buildings | market_fp_s | day | Old fronts behind are plain brick blocks, no peeling plaster or tarp awnings |
| 16 | Pavement and ground | market_fp_s | day | Footpath slabs and kerb are clean, no wear |
| 17 | Landmark edges | market_fp_s | night | Arcaded block in place of the temple and railing, at left |
| 18 | Lights at night | market_fp_s | night | Lamp at top left lights nothing on the footpath under it |
| 19 | Shop fronts and buildings | market_fp_s | night | Shops far off are dim |
| 20 | Landmark edges | crossing_chowk | day | Temple at left is an arcaded block with spires behind, no red railing |
| 21 | Vehicles | crossing_chowk | day | Half the frame is bare asphalt crossing with no rickshaws |
| 22 | Shop fronts and buildings | crossing_chowk | day | Fronts at right are uniform four-storey brick blocks with small boards |
| 23 | People | crossing_chowk | day | Crowd at the mouth has one skin tone and stiff poses |
| 24 | Landmark edges | crossing_chowk | night | Spire at left is a flat orange glow |
| 25 | Lights at night | crossing_chowk | night | Asphalt in the foreground is dark |
| 26 | Vehicles | crossing_chowk | night | Cycle rickshaw at right has a plain blue box seat and no canopy frame |
| 27 | Landmark edges | chowk_mouth_w | day | Arcaded block at left in place of the temple |
| 28 | Pavement and ground | chowk_mouth_w | day | Median bollards are plain stacked drums with no carved star |
| 29 | Pavement and ground | chowk_mouth_w | day | Sandstone paving is spotless and one tone, no stains at the joints |
| 30 | Vehicles | chowk_mouth_w | day | No cycle rickshaws or vendors along the stretch |
| 31 | People | chowk_mouth_w | day | Woman in yellow at left walks with stiff arms |
| 32 | Landmark edges | chowk_mouth_w | night | Spire is a flat orange glow |
| 33 | Shop fronts and buildings | chowk_mouth_w | night | Shop interiors at right are evenly lit bright boxes showing the whole inside |
| 34 | Pavement and ground | chowk_mouth_w | night | Sandstone floor is one red-orange tone under white lamps |
| 35 | People | chowk_mouth_w | night | Runner at left is a dark featureless body |
| 36 | Shop fronts and buildings | chowk_to_fort | day | Hard-edged blocky white patches at the base of the red building at right |
| 37 | People | chowk_to_fort | day | Woman in cream at right has bulged square shoulders; old man in stripes has smooth grey cap hair; all skin ... |
| 38 | Shop fronts and buildings | chowk_to_fort | night | Hard-edged blocky white patches at the base of the building at right |
| 39 | Shop fronts and buildings | chowk_to_fort | night | Shop at left is a flat evenly lit bright box |
| 40 | People | chowk_to_fort | night | The walk to the fort is empty of people |
| 41 | Landmark edges | to_lahori | day | Lahori Gate at the far end reads low and flat, no relief on the arch or chhatris |
| 42 | Landmark edges | to_lahori | day | Low plain brown sheds on both sides of the court are boxes with no openings |
| 43 | Landmark edges | to_lahori | day | Lawns with benches flank the approach where paving should be |
| 44 | People | to_lahori | day | Forecourt crowd is thin |
| 45 | Pavement and ground | to_lahori | day | Paving slabs are spotless, no litter |
| 46 | Landmark edges | to_lahori | day | Flag on the gate is a stiff card |
| 47 | Landmark edges | to_lahori | night | Wall along the court is washed in spaced pink pools, not one even orange wash |
| 48 | People | to_lahori | night | Few people on the forecourt |
| 49 | Vehicles | fortside_to_market | day | Bus behind the median is a green box |
| 50 | Vehicles | fortside_to_market | day | Auto at right drives with an empty driver seat |
| 51 | Pavement and ground | fortside_to_market | day | Half the frame is bare asphalt with no markings, crossing or signal |
| 52 | Trees and planting | fortside_to_market | day | Market front is hidden behind trees, barely readable |
| 53 | Lights at night | fortside_to_market | night | Median soil is lit orange, the frame reads far too warm |
| 54 | closed | fortside_to_market | night | Road is empty |
| 55 | Lights at night | fortside_to_market | night | Road foreground is dark brown |
| 56 | Vehicles | stand | day | Auto in the foreground moves with no driver in the seat |
| 57 | Landmark edges | stand | day | No agave or palms behind a low red wall, no billboards on scaffolds |
| 58 | Landmark edges | stand | day | No auto rank and no fence at the stand |
| 59 | Landmark edges | stand | day | Plain brick box building in front of the fort |
| 60 | Landmark edges | stand | day | No blue subway board or entry shed |
| 61 | Landmark edges | stand | night | Temple at left glows flat orange |
| 62 | Landmark edges | stand | night | Road and stand are empty |
| 63 | Shop fronts and buildings | south_drive | day | Two identical handcarts with identical yellow sacks on the fort-side footpath |
| 64 | Landmark edges | south_drive | day | Fort side has no red-painted wall with agave and palms |
| 65 | closed | south_drive | day | Road ahead is nearly empty |
| 66 | Pavement and ground | south_drive | day | Lane dashes are crisp and fresh |
| 67 | Shop fronts and buildings | south_drive | night | Same two identical handcarts on the fort-side footpath |
| 68 | Landmark edges | b05_out | day | Lahori Gate massing is cut off with a sloped end; cream sheds with black hole windows beyond the forecourt |
| 69 | Trees and planting | t01_drive | day | Acacia crowns in identical flat rows down the median of the drive |
| 70 | Pavement and ground | decal sheet | day | Paan stain decals read as bright red blood splatter; real paan is dull rust-brown splashes at corners and ... |
| 71 | Shop fronts and buildings | decal sheet | day | Crack decals read as thin black hairs or wires lying on the wall, not breaks in plaster |
| 72 | Pavement and ground | decal sheet | day | Soot plumes over shutters leave a faint wide box of haze across the cell; asphalt patches too black, ... |
| 73 | Signs | market fronts (close) | day | The golden market fronts carry Janpath shop names (Janpath Mobile Corner, Kitaab Kothi Janpath) because ... |
| 74 | Shop fronts and buildings | pd01_market_fp_n, pd01_market_fp_s | day, night | No shop front inside 30 m that a player can read: fp_n frames the fronts as a sliver at the left edge at ... |
| 75 | Signs | owner boards | night | Tin and enamel boards (Natak Kitab Ghar, Chandni Mithai Ghar) read dim at 22:00 with no street light on them |
| 76 | Shop fronts and buildings | pd01_market_fp_s | day, night | The forecourt centre stays bare: the plot pass refuses stalls north of y 4.741 (a reservation behind ... |
| 77 | Pavement and ground | pd01_market_fp_n, fp_s | day | Stall feet float up to 8 cm on the strip (24 of 64 at fp_n): the bake heights and the game ground differ there |
| 78 | Shop fronts and buildings | pd01_market_fp_n | night | The shut recipe stalls at the market fronts on the left still read as flat blue panels from the side |
| 79 | Shop fronts and buildings | pd01_market_fp_n | day | A tea stall and a handcart narrow the market footpath to 0.2 to 0.4 m in places |
| 80 | People | all finish views | day | Middle-aged and elder women wear a painted kurta over a tee and trousers body: a tee hem ridge shows, the ... |
| 81 | People | all day views | day | Day crowd reads as bright saturated Western tees and jeans (orange, yellow, cyan), not an old Delhi mix |
| 82 | People | close views | day | Darkest skin tones read near black in shade at about 3 m |
| 83 | Lights at night | pd01_crossing_chowk | night | At 22:00 the crossing reads empty: almost no people can be seen in the dark |
| 84 | People | pd01_chowk_to_fort | dusk | Dusk count in pd01_chowk_to_fort is 45 against its floor of 48 |
| 85 | Vehicles | pd01_stand | day, night | The delivered auto's windscreen is opaque, so from the front (autos coming head on at the stand) the ... |
| 86 | People | traffic autos (close) | day | The auto driver is the kit rider body: a flat slab torso, stick arms and an orange ball head with no face; ... |
| 87 | People | traffic autos | day, night | The driver's grey shirt reads near white in sun and under the night lamps |
| 88 | Landmark edges | pd01_market_fp_s | day, night | The Lal Mandir spires sit about 75 degrees right of this camera's heading, so the view shows the railing, ... |
| 89 | Landmark edges | pd01_chowk_mouth_w | day, night | The Chowk front of the Lal Mandir is still a 32 m two-storey arcade, and the small spire hides behind a ... |
| 90 | Landmark edges | pd01_crossing_chowk | day | The event gate arch at the railing opening and the big neem and palm in the temple court (blueprint M6) ... |
| 91 | Landmark edges | pd01_market_fp_s, crossing | day | The new temple railing posts and the low wing were not shot at 1.5 to 3 m |
| 92 | Landmark edges | pd01_stand | day, night | The subway entry shed and board stand about 120 m from the stand camera and cannot be seen there (owner ... |
| 93 | Lights at night | pd01_chowk_mouth_w, pd01_chowk_to_fort | night | Still too orange-brown after the white corridor lamps: the foreground is lit mostly by the warm P2-772 ... |
| 94 | Lights at night | pd01_crossing_chowk, pd01_chowk_to_fort, pd01_fortside_to_market | night | The left third of the foreground stays dark (luma 0.10 to 0.13) though the whole foreground passes 0.15 |
| 95 | People | people close views | day | Women's dupatta: pleats very regular, drape stiff and symmetric; 0 to 6 dupatta points dip into the kameez ... |
| 96 | People | people close views | day | Kurti over leggings or jeans, churidar, palazzo and the dupatta over one shoulder or the head are not ... |
| 97 | Signs | pd01_market_fp_n | night | The boards inside 30 m stay dark at 22:00: their shops are shut and not among the 40 percent that keep ... |
| 98 | Signs | pd01_market_fp_n | day, night | Two neighbouring phone shops both read "Janpath Mobile Corner": the market kit uses Janpath's name set on ... |
| 99 | Pavement and ground | pd01_market_fp_n | day | A white hard-edged rectangle on the walk at the stall foot before Beads and Stones Counter (likely a shop ... |
| 100 | Signs | market fronts | night | kit_board_goose critic still due (builder estimate wear 5 in round 1, wear added in round 2); stall ... |
| 101 | Pavement and ground | pd01_market_fp_s, pd01_to_lahori | day | Kerb face and top still clean; the red paver footpath and the Lahori forecourt carry only light wear (rows ... |
| 102 | Pavement and ground | pd01_chowk_mouth_w, pd01_south_drive | day | Oil blots read as flat dark puddles; the cement patch reads as a sticker |
| 103 | Landmark edges | landmark walls in the corridor | day | No wall or ground wear pass on landmark walls (no kit bays); decal meshes not yet in a city('shimmer') check |
| 104 | People | people close views | day | Men's hair: the crop reads chunky and glossy at 2 m; no bald or receding style for older men (all elders ... |
| 105 | People | people close views | day | A dark brown patch under the collar at the neck on mh_male_o3m at 1.2 m |
| 106 | People | crowd | day | rig/crowd at 67.2 MB under a 68 MB budget after P2-768: win space back when the plain grey rows retire; ... |
| 107 | Shop fronts and buildings | pd01_market_fp_n | day | The market shop doors are hidden behind the tarp stall row, so their door goods do not show in the view |
| 108 | Shop fronts and buildings | market fronts | day | Tarp stalls stand 1 to 2 m in front of three bookshop doors and the fp_n bookshop, covering their goods |
| 109 | Shop fronts and buildings | market fronts | day | goods_books needs printed covers; goods_showcase needs real bangle rings, not toy discs; both need a ... |
| 110 | Shop fronts and buildings | Chowk bazaar fronts | day | A tea stall shop (P2-466) puts nothing out at its door: door_goods.gd TRADE_GOODS and interior_rooms.gd ... |
| 111 | Vehicles | fortside_to_market, south_drive | day | Traffic two-wheelers carry the stand-in rider (a cylinder body, a ball head, stick arms): at 3 m in ... |
| 112 | Vehicles | south_drive | day | The delivered Dzire (model_veh_dzire) shows black triangular shards at its rear bumper and lower boot at 5 ... |
| 113 | Shop fronts and buildings | b02 and shell walls | day, night | Mapped rooms behind open shell bays read smeared and soft up close (3 to 5 m); at night a lit shell room ... |
| 114 | Vehicles | pd01_south_drive, pd01_fortside_to_market | day | Few cars show at once (hidden behind other vehicles or the median hedge; traffic('seen') ignores ... |
| 115 | Shop fronts and buildings | pd01_market_fp_n, pd01_market_fp_s, pd01_crossing_chowk | day, night | Rows 4, 15 and 22: the fronts still read as plain red brick blocks at 18 to 60 m; the wall, plaster and ... |
| 116 | Vehicles | parked cars near the forecourt | day | A parked white hatch reads dented at the bonnet and stands on the grass verge beside a bench (placement); ... |
| 117 | Vehicles | pd01_south_drive, pd01_stand, pd01_to_lahori | night | The street reads nearly empty at 22:00. Not a spawn bug: the zone runs at the night share (0.35 of 12 a ... |
| 118 | Shop fronts and buildings | stall market, to_lahori | day | Stall tarps do not flutter yet (prop_library is in the layers closure; the cloth itself is Blender B1); ... |
| 119 | closed | v47, v36, v41, v39 | day | Drivers and riders up close are stand-in kit bodies: grey tube mannequin in the auto, brown doll on the ... |
| 120 | People | v40, v31 | day | A walker with bulged block shoulders and pinned arms; a walker with both arms held stiffly out (batch 1, ... |
| 121 | closed | v32 | night | A parked car behind the temple railing has its tail lamps on (batch 1, people lane) |
| 122 | Lights at night | v04, v10, v11, b03_out_night | night | Lamps leave the paving and road dark: no pool under the twin globes, near carriageway near black, wide ... |
| 123 | Pavement and ground | v37, v40, v05, v11, v16 | day | Wear stains read as pasted hard-edged black blotches that repeat; manhole and patch covers are flat black ... |
| 124 | closed | v20 | day | The corridor carriageway has no lane or edge lines while the same road has them in v49 and v52 (batch 1, ... |
| 125 | Signs | v31, v01, b02 | day | A blank yellow board 3 m from the camera; plain text-card boards on the sweet shop and cart; Sewa Medicos ... |
| 126 | closed | v28, v21 | day | Rows of identical red motorbikes at equal spacing (batch 1, city lane) |
| 127 | Pavement and ground | v04, v17, v19 | day | Bollards inside a fenced planting bed; barricades on the median closing nothing; the iron fence ends ... |
| 128 | closed | v13, t01_f41 | day | Walk camera inside a mesh (80 percent black); drive camera pops up through the rail bridge deck (batch 1, ... |
| 129 | closed | b04_out_day, b04_in_day | day | Fort inner wall at 3 to 30 m is a low-resolution brick texture with pixel steps; a grid of seam lines ... |
| 130 | Shop fronts and buildings | v28, v01, v34, v37 | day | Market blocks bare brick, not red-painted plaster with AC units and dishes (photo 03); Chowk fronts a ... |
| 131 | Landmark edges | v34, v03, v06 | day, night | Lal Mandir shikharas are smooth stepped cones with no ribbing or miniature spires; at night the spire ... |
| 132 | Landmark edges | v49, v52, v14, b05 | day | Fort side lacks the low red wall with agave and palms (photo 01); plain box sheds and a flat wall slab in ... |
| 133 | Vehicles | v08, v38, v42, v35, v14, v47 | day | Cycle rickshaws on solid disc wheels with no spokes; a police van wheel drawn as a flat ring; a crumpled ... |
| 134 | Trees and planting | v17, v22 | day | Median shrubs are loose leaf-card clumps, one hovering with no stem; closed stalls are plain blue and ... |
| 135 | closed | golden_pd01_empty_car end | day | A motorbike rider at 3 m is the grey box stand-in (box torso, round orange head); check whether the game ... |

### 4.1 Rows of the first two elements, by task

| Task | Rows |
|---|---|
| P2-796 ground surfaces by day | 3 |
| P2-797 ground wear and dirt | 16, 29, 45, 66, 70, 72 (the soot part goes to buildings), 99, 101, 102, 123 (stains) |
| P2-798 road markings | 51 |
| P2-799 bollards, fences, barricades | 28, 127 |
| P2-751 ground kit | 101 (kerb face), 123 (covers) |
| P2-800 ground under night light | 34 |
| P2-802 ground rollout | 77, and every ground row still open |
| P2-793 hair round 2 | 104 |
| P2-804 kurta and pyjama | 106 (rig/crowd budget) |
| P2-805 women's wear round 2 | 80, 95, 96 |
| P2-806 skin, neck and face | 35, 37 (skin), 82, 105 |
| P2-807 bodies and poses | 14, 31, 37 (shoulders), 120 |
| P2-810 people rollout | 23, 40, 44, 48, 81, 84, 86, 87, 106, and every people row still open |

## 5. Ground bench

Filled by P2-795 (samples, photos, before fault lists) and P2-801 (scores, after sheet, the owner's words).

Bench: `harness/data/benches/ground.json` (places probed with `city('surface')` on the bake of 2026-12-03; each sample names the `game/data/materials.json` entries its ground draws with). Before sheet: `harness/reports/bench/ground/2026-12-03_before.jpg` (`node tools/look/bench.mjs ground --label before`, main a8fea2bcd, 30 shots, every distance within 10 %, 0 console errors, 58 s, load 2.9 to 3.5; the frames are kept in `runs/2026-12-03_before/`, so `--draw` redraws it).

| Sample | Place | Photo (date, source) | Faults before | Score before | Score after |
|---|---|---|---|---|---|
| g1 red paver market footpath | [1310.3, -4200.0] heading 10, the walk along the northbound kerb (pd01_market_fp_n) | 2025-10, Street View 03, 803 Netaji Subhash Marg (Old Lajpat Rai Market) | 6 rows, 5.1 | critic due (5.6) | |
| g2 market kerb, gutter, near carriageway | [1312.9, -4206.0] heading 210, from the northbound kerb lane back at the kerb (pd01_market_fp_n) | 2025-10, Street View 05, 15 Netaji Subhash Marg | 6 rows, 5.2 | critic due (5.6) | |
| g3 asphalt with dashes and patches | [1349.6, -4385.0] heading 357, the east carriageway up the drive (pd01_south_drive) | 2025-10, Street View 01, 32 Netaji Subhash Marg | 5 rows, 5.3 | critic due (5.6) | |
| g4 Chowk sandstone with a median bollard | [1303.0, -4308.4] heading 290, the paving north of the planted median (pd01_chowk_mouth_w) | 2026-11-18, owner photo 157 (`chandni_chowk_main/07`) | 6 rows, 5.4 | critic due (5.6) | |
| g5 Lahori forecourt flags | [1380.0, -4307.8] heading 84, toward the gate (pd01_to_lahori) | 2023-11-29, Commons PXL_20231129_074104045 (pd01_day_p2) | 5 rows, 5.5 | critic due (5.6) | |

**The owner's complaint of 3 Dec on every sample** ("proper day and night light, proper dust stains"): each list below has a day light row, a night light row and a dust or stains row, tagged at the start of the row. All five fail it today: by day every surface keeps one clean saturated tone (warm olive for the asphalt, brick red, pink tan) where the photos show dust grey; at night every surface is one flat warm tone with no lamp pool; dust is missing everywhere and the stains that exist are hard-edged stickers.

**Punch rows of section 4 attached:** 16 of 16 ground rows, each on one sample (`ground.json` `punch`; the tool prints `punch rows 16, attached to one sample each 16`): g1 16, 77, 99, 123; g2 3, 101, 127; g3 51, 66, 72, 102; g4 28, 29, 34, 70; g5 45. Row 101 (kerb face and paver wear) sits on g2 and its paver half is read on g1's dust row; row 70 (paan decals read as blood) has no paan decal in g4's frames and is checked at the Chowk shop corners.

### 5.1 g1 red paver market footpath (photo: the market walk is pale dust grey, broken at the edges)

1. Day light, 3 and 10 m at 15:00: the pavers keep one saturated brick red in sun and in tree shade; the photo's market walk is a pale dust grey in sun.
2. Dust, 1.5 and 3 m day: a clean running bond with no dust film, no grey grit in the joints and no broken, sunk or missing paver (rows 16, 101).
3. Stains, 1.5 m night and 3 m day: a hard-edged dark brown blot sits on the pavers like a pasted sticker, and the same blot shape repeats down the walk (row 123).
4. 1.5 and 3 m day: dry leaves are flat brown cards with no thickness or shadow; no wrappers or plastic litter at the kerb foot as in the photo.
5. 3 and 10 m day: the paver strip meets the grey strip in a dead straight seam with no edging stone, step or dust drift; no grime or oil round the tarp stall's feet (rows 77, 99).
6. Night light, 10 m at 22:00: the walk is washed one flat warm orange end to end, no pool under the lamp and no darker gap between lamps.

### 5.2 g2 market kerb, gutter and near carriageway (photo: grimy black and white kerb, litter at its foot)

1. Dust, 1.5 and 3 m day: the black and white kerb blocks are clean, with crisp paint edges and bright white tops; the photo's kerb is grimy and chipped, its white gone grey, with dust and litter piled at its foot (row 101).
2. 1.5 m day and night: the edge line along the gutter breaks into white splash blobs with hard edges, like spilt paint, not a worn line.
3. 1.5 m day: no gutter: the asphalt runs straight into the kerb face with no dust drift, sand strip or damp line at the foot.
4. Day light, 3 and 10 m at 15:00: the carriageway reads warm olive brown in full sun; the photo's is a cool dusty grey. At 10 m two dark tyre streaks per lane run dead straight like rails (row 3).
5. 3 m day: the striped bollards stand evenly spaced on the kerb top with clean feet: no dirt ring, chipped paint or lean (row 127).
6. Night light and stains, 1.5 and 3 m at 22:00: blue and orange confetti specks on the asphalt read as coloured dots, not litter; the kerb white stays near its day value with no falloff from the lamp.

### 5.3 g3 asphalt carriageway (photo: cool grey, smooth, long worn dashes)

1. 1.5 m day: the asphalt is an even field of bright pebble speckles, like gravel, with no polished wheel paths, cracks, joints or patches; the photo's is smooth and darker in the wheel paths.
2. Day light and dust, 3 and 10 m at 15:00: the road reads warm olive brown; the photo's is cool grey with a pale dust film along the kerb and the median foot.
3. 3 and 10 m day: the lane dashes are short, thin and cleanly cut; the photo's are long, wide and worn through to the asphalt (row 66). No crossing, arrow or stop line anywhere in 40 m (row 51).
4. Stains, 10 m day and night: a patch is a flat dark blot with a hard edge, like a sticker, with no raised edge or sealed seam (rows 72, 102).
5. Night light, 1.5 m at 22:00: the carriageway is near black (no lamp reaches the bench point); at 3 and 10 m it is one flat brown with no pool under the median masts.

### 5.4 g4 Chandni Chowk sandstone (photo: grey pink worn paving, carved star bollards among planters)

1. Day light, 1.5 m at 15:00: the slab faces carry a soft blotchy noise like camouflage or granite, not sandstone's fine grain and bedding; every slab is the same pink tan, the photo's paving is grey pink under a dust film.
2. Dust and stains, 1.5 and 3 m day: the joints are thin clean dark lines; no grit, dirt or dark stain in the joints, no chipped slab corner (row 29). No paan stain in these frames: check the paan decals at the shop corners (row 70).
3. 3 and 10 m day: the median bollards are plain stacked drums at 3 m and only the nearest at 10 m shows a star; the photo's carry a carved star on every face, and stand on sandstone among planters where the game has a lawn (row 28).
4. 3 m day and night: a hard-edged dark oval blot on the median grass and small round dark spots on the paving at 10 m read as stickers; pink paper bits lie dead flat.
5. 1.5 m day: the median kerb face carries a stretched streaky texture like wood grain.
6. Night light, 3 and 10 m at 22:00: the paving is one flat mauve brown, no pool under the heritage lamp and no shop light spill on it (row 34).

### 5.5 g5 Lahori Gate forecourt flags (photo: worn pale grey court, paper litter, dust)

1. Day light, 1.5 m at 15:00: the flags carry the same soft blotchy noise as the Chowk, all one size on a regular grid; the photo's forecourt is a worn pale grey with joints barely seen.
2. Dust, 1.5 and 3 m day: the flags are spotless: no dust film, no white paper litter (the photo has both), no chipped corner or relaid patch (row 45).
3. 3 and 10 m day: the red pink bands cross the court as clean stripes of one width with no wear where feet and wheels cross them.
4. Stains, 10 m day and night: one small hard-edged brown blot at the left reads as a sticker.
5. Night light, 1.5 and 3 m at 22:00: the floor is a dull dark brown with no lamp pool; at 10 m the whole court is one flat warm orange pink.

### 5.6 Before score: the critic's report (the task's verifier fills it; no builder score)

The verifier reads the before sheet `harness/reports/bench/ground/2026-12-03_before.jpg` beside the photos (the frames at full size are in `runs/2026-12-03_before/`, `<sample>_<d1p5|d3|d10>_<day|night>.png`), scores each sample on the 8 lines with a why under 8, writes the "Score before" column above (the average, then the lowest line) and records the report with `node harness/bin/reality.mjs critic <file>`. Only kinds the reality registry knows are recorded as scores: g2 adds a `road_kerb` row and g3 a `road_surface_arterial` row with the sample's scores; g1, g4 and g5 are ground surfaces of the material library (`paving_footpath`, `paving_sandstone_red`, `paving_stone_flags`) with no reality kind, so their rows are kept in the report file (harness/data/critic/P2-795/) and skipped as scores. Skeleton:

```
role: verifier
task: P2-795
commit: <the snapshot commit>
date: <today>

| id | shape | size | material | wear | detail | mounting | light | game | why |
|---|---|---|---|---|---|---|---|---|---|
| ground_g1 | | | | | | | | | red paver market footpath, Street View 03 (2025-10) |
| ground_g2 | | | | | | | | | market kerb and gutter, Street View 05 (2025-10) |
| road_kerb | | | | | | | | | the g2 scores |
| ground_g3 | | | | | | | | | asphalt with dashes and patches, Street View 01 (2025-10) |
| road_surface_arterial | | | | | | | | | the g3 scores |
| ground_g4 | | | | | | | | | Chowk sandstone, owner photo 157 (2026-11-18) |
| ground_g5 | | | | | | | | | Lahori forecourt flags, Commons 2023-11-29 |
```

Owner look: not shown yet.

## 6. People bench

Filled by P2-803 (samples, photos, before fault lists) and P2-809 (scores, after sheet, the owner's words).

Bench: `harness/data/benches/people.json`. Five crowd people as the corridor draws them (looks v2 is live in the old_city area class: each family's dressed row of `bodies.json` and the look its family wears), stood one at a time on the Chowk paving at [1302.0, -4305.2] facing the camera (heading 274, under a cc_lamp_heritage post), each shot standing (`idle_c`) and in the walk (`walk_b` men, `walk_f` women; the walk row is the sample id plus `w`), so the sheet has 10 rows. The skin tone dial runs 0 (light) to 1 (deep): p3 carries 0 and p1 carries 1, the corridor's lightest and darkest (the street draws the dial evenly and never by look: respect rule). Before sheet: `harness/reports/bench/people/2026-12-03_before.jpg` (`node tools/look/bench.mjs people --label before`, 60 shots, every distance within 10 %, 0 console errors; frames in `runs/2026-12-03_before/`, so `--draw` redraws it). Photos: `harness/design/reference/people/` (Commons, found with `reality.mjs refs-find bench_people_*`; dated, with author and licence in the bench).

| Sample | Row and look | Photo (date, source) | Faults before | Score before | Score after |
|---|---|---|---|---|---|
| p1 young man in kurta and pyjama | `mh_male_o8m`, look `kurta_pyjama`, hair 0 colour 0, skin tone 1; stand `idle_c`, walk `walk_b` (row p1w) | 2026-02-07, Commons 27_-_Old_Delhi.jpg | 6 rows | critic due | |
| p2 middle-aged man in shirt and trousers | `mh_male_middle_o3m`, look `shirt_out`, hair 0 colour 3, skin tone 0.55; stand `idle_c`, walk `walk_b` (row p2w) | 2017-06-28, Commons View_from_a_cycle_rickshaw_in_old_Delhi.jpg | 6 rows | critic due | |
| p3 woman in salwar kameez with dupatta | `mh_female_o9f`, look `kurta_set`, hair 4 colour 0, skin tone 0; stand `idle_c`, walk `walk_f` (row p3w) | 2021-09-16, Commons A_indian_woman_on_Chandy_chowk-_Old_Delhi_2021.jpg | 6 rows | critic due | |
| p4 older woman in kurta for churidar | `mh_female_old_o9f`, look `kurta_set`, hair 5 colour 3, skin tone 0.35; stand `idle_c`, walk `walk_f` (row p4w) | 2015-02-07, Commons An_elderly_woman_being_carried_at_a_polling_booth_to_cast_her_vote_for_the_Delhi_Assembly_Election,_in_New_Delhi_on_February_07,_2015.jpg | 6 rows | critic due | |
| p5 young man in Western wear | `mh_male_o2m`, look `tee_jeans`, hair 1 colour 0, skin tone 0.75; stand `idle_c`, walk `walk_b` (row p5w) | 2019-12-03, Commons 20191203_Stragany_z_wod%C4%85_na_ulicy_w_Delhi_0652_6450_DxO.jpg | 5 rows | critic due | |

**The owner's complaint of 3 Dec on every sample** ("proper day and night light, proper dust stains, same for people"): each list has a day light row, a night light row and a dust and stains row. All five fail it today. By day every garment is one clean saturated tone with a soft sheen and almost no fold shadow, where the photos show matt, faded, creased cotton. At 22:00 every garment keeps near its day brightness with no lit side toward the lamp and no shadow at the feet, so the figures read pasted on the paving; the lightest and the elder's skin turn grey. Dust, sweat and wear are missing on every sample: no dust at a hem, a cuff or a foot, nothing faded or mended.

**Punch rows of section 4 attached:** 20 of 20 people rows, 13 on one sample each and 7 on the rollout (`people.json` `punch` and `rollout`; the tool prints `punch rows 20, attached to one sample each 13, to the rollout 7`): p1 35, 82, 120; p2 87, 104, 105; p3 14, 31, 95; p4 37, 80, 96; p5 81; the rollout (P2-810, rows of the crowd as a whole) 23 (one skin tone and stiff poses across the crowd), 40, 44, 48 and 84 (counts), 86 (the auto driver body, with the vehicles element) and 106 (the rig/crowd memory budget). Row 87 (a driver's grey shirt near white in sun and at night) is read on p2's shirt, the same cloth; row 82 (the darkest tone near black in shade) holds in sun on p1 and is read again in the street frames at the rollout, since the bench has no shade cell; row 80 (the painted kurta over a tee body) holds for the o9f rows now and is checked on p4.

### 6.1 p1 young man in kurta and pyjama, deepest skin tone (photo: a white cotton kurta and pyjama under a dark vest, creased and dusty)

1. Day light, 1.5 and 3 m at 15:00: the kurta is a pale mint satin with a soft sheen and almost no fold shadow; the photo's kurta is matt white cotton with creases at the elbows, the waist and down the front.
2. Dust and stains, 1.5 and 3 m day: kurta, pyjama and sandals are spotless; the photo's pyjama is greyed with street dust at the ankles and the kurta front is creased and worn; no sweat, no dust on the feet.
3. Night light, 1.5, 3 and 10 m at 22:00: the kurta keeps near its day brightness, a pale even mint with no lit side toward the lamp and no shadow under the feet, so the figure reads pasted on the paving (row 35: the body itself is not featureless here).
4. Walk, 1.5 m day: the swinging hand is a stiff claw held out from the hip and the far arm hangs pinned to the side; the shoulders drop steeply into the sleeves (row 120).
5. Skin, 1.5 and 3 m day: the deepest tone keeps its features in sun (row 82 holds here; the bench has no shade cell, read it in the street frames at the rollout), but a bright pale rim runs along the jaw where it meets the collar.
6. No vest, shawl or second layer: the photo's man wears a dark vest over the kurta; hair is a smooth black cap with no strands at 1.5 m.

### 6.2 p2 middle-aged man in shirt and trousers, grey hair (photo: a matt white shirt, thin receding hair)

1. Day light, 1.5 and 3 m at 15:00: the shirt is a glossy pale blue like plastic, the pocket flaps glow white at their edges and the buttons are bright white dots; the photo's shirt is matt white cotton, creased at the elbows and the waist (row 87).
2. Night light, 1.5 and 3 m at 22:00: the shirt reads near white, as bright as by day, with no falloff from the lamp; the face turns orange (row 87).
3. Dust and stains, 1.5 and 3 m day: shirt, trousers and shoes are clean and new; no sweat at the back or the armpits, no dust on the trouser cuffs or the shoes as on a market street.
4. Hair, 1.5 m day and night: a full grey helmet swept back with a hard hairline across the forehead; the photo's man has thin receding hair; no bald or receding style exists (row 104).
5. Neck, 1.5 m day and night: a dark brown wedge shows at the throat under the open collar, with a bright orange rim along the jaw line (row 105).
6. Face, 1.5 m day: harsh dark creases round the eyes and the nose on a flat orange brown skin; the upper arms bulge out of the shirt and both arms hang pinned.

### 6.3 p3 woman in salwar kameez with dupatta, lightest skin tone (photo: a faded printed kurta, the dupatta soft over the head)

1. Dupatta, 1.5 and 3 m day: a stiff orange V of very regular ribbed pleats round the neck like a collar; it does not hang from the shoulders or fall behind, and nothing moves in the walk; the photo's dupatta lies soft over the head and shoulders (row 95; over the head is row 96).
2. Day light, 1.5 and 3 m at 15:00: the kameez is one flat saturated hot pink with a sheen and no print, border or fold shadow; the photo's kurta is a faded printed cotton with darker folds.
3. Night light, 1.5 and 3 m at 22:00: the pink and the orange keep their day brightness with no lamp side; the lightest skin tone turns grey beige and ashen.
4. Dust and stains, 1.5 and 3 m day: kameez, salwar and sandals are spotless; no dust at the salwar hem or on the feet, no wear on the dupatta edge.
5. Walk, 1.5 and 3 m day: both arms hang straight and pinned to the sides with flat hands (row 31); the kameez hem flares out stiff like a tent with no swing (row 14).
6. Skin and hair, 1.5 m day: the lightest tone (0) reads olive tan rather than light, with a bright rim along the jaw; the braid style reads from the front as a short black bob with a fringe over one eye.

### 6.4 p4 older woman in kurta for churidar, grey hair in a bun (photo: white kurta and salwar, a stole, a cane)

1. Churidar, 3 m day: she wears the loose cream salwar of the o9f garment; the churidar, the kurti and the dupatta over one shoulder or over the head are not built (row 96); the photo's elder wears white with a stole.
2. Neck and skin, 1.5 m day and night: the aged skin layer paints dark mottled blotches over the throat and the upper chest that read as dirt or bruises, not as an old woman's skin (row 37 skin).
3. Hair, 1.5 m day and night: the grey hair is a tight smooth cap scraped back with ridges; the bun does not show from the front and no loose strands frame the face.
4. Day light and night light, 1.5 and 3 m: the kameez is one flat mid blue with a sheen, as bright under the 22:00 lamp as by day, with no lit side and no shadow at the feet; the face goes grey and ashen at night; the dupatta is the same orange pleated V as p3's (one dupatta colour).
5. Dust and stains, 1.5 and 3 m day: a spotless new kameez and salwar; no dust at the hem, no washed out, faded or mended cloth as an elder's everyday clothes have.
6. Body, 1.5 m day: the kameez is a straight tube from shoulder to knee with no waist or side slits (no tee hem ridge now: row 80 holds for this row); the arms hang pinned in the walk.

### 6.5 p5 young man in Western wear, tee and jeans (photo: a white hoodie and faded pale jeans)

1. Day light, 1.5 and 3 m at 15:00: the tee is a bright saturated orange and the jeans a new royal blue; the day crowd reads as bright Western wear (row 81); the photo's young man wears a white hoodie and faded pale jeans.
2. Night light, 1.5 and 3 m at 22:00: the orange keeps its day brightness under the lamp with no lit side, and a bright orange rim runs round the neckline.
3. Dust and stains, 1.5 and 3 m day: tee, jeans and shoes are new and clean; no fading at the jeans knees, no dust on the shoes or the jeans hem.
4. Hair, 1.5 m day: the crop reads as chunky glossy black clumps standing off the head (row 104).
5. Close range, 1.5 m day: the sleeve cuffs are thick rolled rings, the tee hem a fuzzy frayed line at the hip, and the swinging hand in the walk a stiff claw.

### 6.6 Before score: the critic's report (the task's verifier fills it; no builder score)

The verifier reads the before sheet `harness/reports/bench/people/2026-12-03_before.jpg` beside the photos (the frames at full size are in `runs/2026-12-03_before/`, `<sample>_<d1p5|d3|d10>_<day|night>.png`, the walk rows as `<sample>w_...`), scores each sample on the 8 lines with a why under 8 (standing and walk rows together), writes the "Score before" column above (the average, then the lowest line) and records the report with `node harness/bin/reality.mjs critic <file>`. Only kinds the reality registry knows are recorded as scores: `crowd_man_a` takes the mean of p1, p2 and p5 and `crowd_woman_a` the mean of p3 and p4; the five sample rows are kept in the report file (harness/data/critic/P2-803/) and skipped as scores. Skeleton (`harness/reports/critic/P2-803.json` holds the same rows as JSON):

```
role: verifier
task: P2-803
commit: <the snapshot commit>
date: <today>

| id | shape | size | material | wear | detail | mounting | light | game | why |
|---|---|---|---|---|---|---|---|---|---|
| person_p1 | | | | | | | | | young man in kurta and pyjama, deepest tone; Commons 27 - Old Delhi (2026-02-07) |
| person_p2 | | | | | | | | | middle-aged man in shirt and trousers; Commons View from a cycle rickshaw in old Delhi (2017-06-28) |
| person_p3 | | | | | | | | | woman in salwar kameez with dupatta, lightest tone; Commons A indian woman on Chandy chowk (2021-09-16) |
| person_p4 | | | | | | | | | older woman, grey bun; Commons elderly woman at a New Delhi polling booth (2015-02-07) |
| person_p5 | | | | | | | | | young man in tee and jeans; Commons 20191203 water stalls in Delhi (2019-12-03) |
| crowd_man_a | | | | | | | | | the mean of p1, p2, p5 |
| crowd_woman_a | | | | | | | | | the mean of p3, p4 |
```

Owner look: not shown yet.

## 7. Tasks

Street lane, element 1 Pavement and ground: P2-794 bench tool, P2-795 ground bench, P2-796 surfaces by day, P2-797 wear and dirt, P2-798 road markings, P2-799 bollards, fences and barricades, P2-751 ground kit (back from P2X, cut to the bench), P2-800 ground under night light, P2-801 bench to the bar, P2-802 rollout and street check. Then the planner tasks P2-811 (buildings), P2-812 (signs), P2-813 (lights at night), P2-814 (trees), P2-815 (landmark edges).

People lane, element P1 People: P2-793 hair round 2 (first, runs before the bench tool), P2-803 people bench, P2-804 kurta and pyjama (run 4 of partial P2-712), P2-714 men's wear part 2, P2-805 women's wear round 2, P2-806 skin, neck and face, P2-807 bodies and poses, P2-808 dust and creases on clothes, P2-809 bench to the bar, P2-810 rollout and street check, P2-710 people cost. Then the planner task P2-816 (vehicles).

End: P2-770 (running at the switch: its numbers are the baseline), P2-817 (cost again after the elements), P2-165 (sign-off).

Kept partials and where they close: P2-706 and P2-762 with P2-793; P2-712 with P2-804; P2-745 with P2-796 and P2-802; P2-744, P2-760, P2-761 and P2-435 in the buildings element (P2-811; P2-761's lighter variant runs only if that rollout's cost line is over); P2-436 and the parked P2-479 in the trees element (P2-814); P2-432 and P2-774 in the landmark edges element (P2-815); P2-769 and P2-790 in the vehicles element (P2-816).

## 8. Time, honestly

One round of builder work, at the measured pace of the freeze (about 8 builder hours a lane a day at load under 60, about half that when heavy apps are open):

| Lane | Element | Builder hours | Finished about |
|---|---|---|---|
| Street | Pavement and ground | about 25 | 6 to 8 Dec |
| People | People | about 25 | 6 to 8 Dec |
| Street | Buildings, signs, lights, trees, landmark edges | about 85 (estimated before planning) | 18 to 24 Dec |
| People | Vehicles | about 20 | 10 to 12 Dec |

The first bench sheets (ground and people, before) come in 1 to 2 days. The whole street is about 3 weeks, longer if the load stays high: our estimates have slipped about 2 times before (audit section 3.8). Each element's planner task restates this table with the hours the last element actually took.
