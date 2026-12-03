# Golden street finish plan (freeze of 2026-12-02, city lane replanned 2026-12-02 by RP-160)

**Replaced as the working plan on 3 Dec by `harness/design/ELEMENT_FINISH_PLAN.md` (RP-166).** The owner: "are we building in a wrong way ... test on 4-5 building first and then put it in game, same for people". The street is now finished one element at a time (pavement and ground, shop fronts and buildings, signs, lights at night, trees, landmark edges; people, then vehicles), each on a bench of 4 or 5 samples by day and night beside dated photos before it is rolled out. Sections 4, 5 and 8 below are history. Sections 1, 2 and 6 still hold. Every row of the punch list (section 9) is mapped to an element in ELEMENT_FINISH_PLAN.md section 4.

The cut list, the done list and the punch list of the golden street finish. Written by the planner for replan RP-159 from the game dev practice audit (`harness/design/audits/2026-12-02_GAMEDEV_PRACTICE_AUDIT.md`, sections 2 and 3), rewritten for the owner's target. Mode: GOLDEN STREET FINISH FREEZE (project rules "Modes"). Decisions: `harness/state/decisions.md` "2026-12-02 Golden street finish plan (RP-159)" and "2026-12-02 City lane to the judge's top faults; normal maps and scans allowed (RP-160, RP-161)". Parked work: `harness/design/DEFERRED.md` "Golden street finish freeze".

## 0. In one minute

- **Target.** The golden street finished as a place, day and night: real buildings and shop fronts, shops with goods, real people in real clothes walking it, cars driving it. Owner, 2 Dec: "bro but i wont be able to show goldenstreet properly until unless it has proper building, shop, peopl and all", then "Yes, finish golden street".
- **Not in it.** No teaser, capture, cut or reel work ("teaser when i want I'll run another agent for it"). No paid assets ("No money for now"). Other apps stay open on the Mac ("Keep them open"), so cost is measured once, at the end.
- **The list.** 37 tasks in two lanes: city 17, people and cars 17, and 3 at the end. 11 are done (2 Dec). RP-160 (owner, 2 Dec, after the tracer A/B) turned the city lane to the judge's top faults on the 18 finish frames: the tarp stall market, the Lal Mandir corner, the auto stand, night ground light, wear decals on the street. The facade piece tasks and the ground kit are parked.
- **Style (owner, 2 Dec).** Normal maps and palette-matched scanned surfaces are allowed; the `--surfaces=sets` switch is turned on per surface where the old beside new frame shows it helps; the style stays stylised B.
- **Time.** About 81 lane hours of work, about 105 with second rounds; about 65 hours (about 85 with second rounds) were left on 2 Dec. Realistic date: **4 to 5 December** (restated 2 Dec on the measured pace: 11 finish tasks merged in about 5 hours under LEAN CHECK; was 15 December by RP-160).
- **Everything else** (239 open tasks) is parked in phase P2X. `task.mjs next` does not hand it out while P2 is open.

## 1. Where and what is judged

- **Corridor:** x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth. Plots M1 to M6 (market front), C1 to C4 (Chowk mouth), F1 to F4 (fort side) of blueprint `chandni_chowk_main` `golden`.
- **Finish views:** the nine eye-height views of zone PD-01 (`harness/data/zone_views.json`, all but `pd01_top`): `pd01_market_fp_n`, `pd01_market_fp_s`, `pd01_crossing_chowk`, `pd01_chowk_mouth_w`, `pd01_chowk_to_fort`, `pd01_to_lahori`, `pd01_fortside_to_market`, `pd01_stand`, `pd01_south_drive`. Day is 15:00, night is 22:00: 18 frames. Shot with `node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_views.js` (and `time=22`).
- **Route:** the walk and drive of `golden_pd01_corridor_day` and `_night`: the car south from the spawn past `pd01_south_drive` into the Chowk mouth, then on foot west along the car-free Chowk.
- **Dress to camera.** What no finish view and no part of the route shows is not worked.

## 2. Done, as a player sees it

Each of the 18 frames, read by eye on the frame (a score is advice, never the gate):

1. Nothing is a placeholder: no mannequin, no grey body, no bare box, no missing texture.
2. Every building front inside 30 m has depth (frame, sill, shutter box, plinth, chhajja or balcony) and at least one sign of use (stain, poster, crack, wire, worn edge, a sign board).
3. Every open shop inside 30 m shows its trade's goods at the door and a stocked room. At night open shops are lit from inside and shut ones are shuttered.
4. Every person wears clothes that read as cloth at 5 m and beyond (weave or print, folds, hems), has hair and stands on the ground. Two look-alikes never stand side by side.
5. Cars sit on the road with a contact shadow, wheels turn, nothing slides or overlaps. The imported cars are in the mix. At night their lamps are lit.
6. At night every light has a fitting, the road in the foreground is readable (luma 0.15 or more) and the fort wall is floodlit.
7. Something moves besides people and cars (leaves, a tarp, the fort flag, pigeons).
8. The frame's punch rows are fixed, or marked "after the finish" for the owner.

The whole street:
- The route runs start to end in the play copy with no crash and nothing a player would call broken.
- The cost is measured once (P2-770) and reported with the sign-off. It is not a gate.
- The owner walks and drives the play copy by day and night and says yes in his own words. That closes P2-165. The look-judge finds faults; it does not pass or fail the street.

## 3. Buildings: what the content pilot becomes

The audit read the pilot's first result on disk: with the scanned surface sets on, the wall changes by about 7 of 255 at 3 m and 3 at 15 m. The scan alone does not make a building real. Depth (frames, sills, shutter boxes, balconies, parapets) and signs of use (stains, posters, cracks, wires, the owner's sign boards) do. So:

| Pilot task | What happens | Why |
|---|---|---|
| P2-743 sets, P2-744 wall path, P2-745 ground path | Stay as merged (switch `--surfaces=sets`). No more cost rounds. Their open cost lines close with the one end measure P2-770 | A switch that is off by default has no cost gate (audit change 10) |
| P2-760, P2-761 cost chain | Close with P2-770. No more shader work | Three rounds went on cost before anyone asked if the look moved |
| P2-746 trim sheet | Stays. Judged on the tracer front (P2-747), not on a test bay | Judge the frame, not the part |
| P2-747 shop pieces | **Becomes the tracer:** one finished shop-house front on plot M1, in the real street, with pieces from P2-749 and P2-750, decals and one owner sign board | Tracer first (audit change 4): one real result before the pipeline |
| P2-748, P2-749, P2-750 facade pieces | **Parked in P2X (RP-160).** A piece comes back only for a front a finish view shows: P2-756 builds at most 2 such pieces from their lists | Owner 2 Dec: "facade pieces come back only for fronts a street view actually shows". The tracer changed the 3 m view a little and is invisible in `pd01_market_fp_n`, where bare sand, the handcart and the road fill the frame |
| P2-751 and P2-752 ground kit | Merged into P2-751, then **parked in P2X (RP-160)** | No finish frame names the kerb shape, drains or covers as a fault; kerb wear comes from the decals (P2-754, punch row 16) |
| P2-753 decal atlases | Stays (files only, no game run) | Signs of use |
| P2-754 and P2-755 decals | Merge into P2-754, placed on the street and on by default in the corridor (RP-160), with the decal sheet faults (punch rows 70 to 72) | One placement system; the owner asked for "wear decals on the street" |
| P2-756 assembly | Shrinks (RP-160) to the fronts the punch list names (rows 4, 15, 22) and the Chandni Chowk names on the golden fronts (row 73), from the pieces the library has | Dress to camera: only fronts a finish view shows |
| P2-757 judge packet, P2-758 verdict | Go. Replaced by the owner's A/B on the tracer (P2-766) and the sign-off | The owner decides the two style lines, in his words. **P2-766 done 2 Dec:** he allowed normal maps and palette-matched scans and turned the city lane to the judge's top faults (decisions.md, RP-160 and RP-161) |
| New: P2-071 the owner's 26 sign boards and posters | Pulled in: delivered on 14 Nov, reviewed ok, never wired | File first: the owner's own images are the best source the street has |

**What gives the street real buildings (after RP-160):** the owner's sign boards on the fronts (P2-071, done), the fronts the finish views show finished from the library with Chandni Chowk names (P2-756), wear decals placed on the street (P2-754), goods at the doors (P2-767) and on the tarp stalls of the sand strip (P2-772), the Lal Mandir corner as spires behind a railing (P2-773), lit rooms at night (P2-562). Owner 2 Dec: "normal maps and palette-matched scanned surfaces are allowed; the switch can be turned on where they help; the style stays stylised B". So `--surfaces=sets` is turned on per surface where the old beside new frame shows it helps; turning one on by default is a task's decision, with that frame shown.

## 4. The cut list, in lane order

Two lanes, each one builder plus one verifier (project rules "TWO LANES"). The city lane runs in `.worktrees/lane2`. The people lane runs in the main checkout, because the MakeHuman sources are gitignored there; its car items may run there too. Hours are one round of builder work. `task.mjs order` follows this order; `task.mjs next` hands out whatever is ready, so the orchestrator takes each lane's next item from these tables.

### City lane (17 items, about 37.5 h; 6 done)

Reordered by RP-160 (owner 2 Dec, after the tracer A/B): "pause the facade piece tasks (P2-748 to P2-750); next the tarp stall market on the sand strip, the Lal Mandir corner, the auto stand, night ground light, wear decals on the street; facade pieces come back only for fronts a street view actually shows". Each open item closes the punch rows named in its done-when line. The auto stand is split by system: the rank, fence and subway entry are city dressing (P2-774, here); the drivers in the autos are traffic bodies (P2-775, people and cars lane).

| # | Id | What | Done when (on the street frame) | Hours |
|---|---|---|---|---|
| 1 | P2-764 (done) | Dailies: the 18 frames from main in one dated sheet beside the last one | The sheet exists for every evening of the freeze, one line per view in section 8 | 1 |
| 2 | P2-765 (done) | Fault list 1: the look-judge reads the 18 frames beside the signed target frames | At most 6 rows per frame in the punch list (section 9), each a visible thing | 1 |
| 3 | P2-753 (done) | Decal atlases, wall 30 and ground 25 (no game run) | Files and contact sheets exist; no brand names, no hard square edges | 1.5 |
| 4 | P2-071 (done) | The owner's 26 sign boards and posters on the fronts | 6 or more of his boards on fronts inside 30 m in the market views, lit right at night | 2 |
| 5 | P2-747 (done) | Tracer: one finished shop-house front on plot M1 | `pd01_market_fp_n` and its 3 m and 10 m views show depth, use and his sign board, switch on beside off | 3 |
| 6 | P2-766 (done) | Owner A/B on the tracer front, day and night | Answered 2 Dec: city lane to the judge's top faults; normal maps and palette-matched scans allowed | 0.5 |
| 7 | P2-772 (new) | Blue-tarp stall market on the sand strip, market side of Netaji Subhash Marg (owner photo 04) | 8 or more tarp stalls in `pd01_market_fp_n` and `_fp_s` by day, bare sand under 25 percent of the strip, shut or bulb-lit at night (rows 1, 7, 12) | 3 |
| 8 | P2-773 (new) | Lal Mandir corner: red shikharas behind a red railing in place of the arcaded block | 3 or more spires read above the roof line in `pd01_market_fp_s`, `pd01_crossing_chowk`, `pd01_chowk_mouth_w`; red railing on its plinth; open court (rows 11, 17, 20, 27) | 3.5 |
| 9 | P2-774 (new) | The auto stand at `pd01_stand`: the rank in one row behind its fence, the subway board and entry shed | 5 or more rank autos in a row behind a fence by day and night; blue subway board and shed beside photo 01 (rows 58, 60, 62) | 2 |
| 10 | P2-565 | Night ground light: lamp pools on the road and footpath, neutral under white lamps (grown to all 9 views) | Foreground luma 0.15 or more in all 9 views at 22:00, every pool under a fitting, no orange ground under white lamps, the owner's boards lit (rows 9, 18, 25, 34, 53, 55, 75) | 2.5 |
| 11 | P2-675 (back from P2X, cut) | Night light on the Lal Mandir spires and the fort wall | Spires read as red stone under warm white light with string lights; the fort wall one even wash (rows 24, 32, 47, 61) | 2 |
| 12 | P2-754 | Wear decals placed on the street, on by default in the corridor (P2-755 merged) | Every surface inside 15 m shows use in four views; no blocky white patches; paan, cracks and soot read right (rows 16, 29, 36, 38, 45, 66, 70 to 72) | 3 |
| 13 | P2-767 | Goods at the open shop doors, by trade | Every open shop inside 30 m shows goods by day; none outside a shut shop at night | 3.5 |
| 14 | P2-466 | The owner's shoes, hardware and tea stall room images | The three trades fold in shop rooms of the finish views, day and night | 1 |
| 15 | P2-562 | Shop fronts by the hour, part 2 | All 9 views at 22:00: open shops lit inside, shut ones shuttered; b02 and v13 open by day (rows 10, 19, 33, 39) | 2 |
| 16 | P2-756 (shrunk) | Fronts the finish views show: depth, use and Chandni Chowk names from the library | The fronts of rows 4, 15, 22 show depth and use by day and night, no look-alikes side by side, 0 Janpath names (row 73) | 3 |
| 17 | P2-479 | Corridor neem and arjun with the owner's bark and leaf images (corridor part of P2-561) | Crowns read as layered trees, not flat cards, in three views; arjun not black against the sky (row 6) | 3 |

Parked by RP-160 (DEFERRED.md "Golden street finish freeze"): P2-748, P2-749, P2-750 (facade pieces) and P2-751 (ground kit).

### People and cars lane (17 items, about 35.5 h; 5 done)

| # | Id | What | Done when (on the street frame) | Hours |
|---|---|---|---|---|
| 1 | P2-707 (done) | Western wear set 1 with the packs' own maps | As its acceptance, plus judged in the street at 5, 10 and 20 m | 1.5 |
| 2 | P2-763 (done) | test_materials green on main (rides in P2-707) | The test passes on main | 0.25 |
| 3 | P2-481 (done) | Tripwire tests become warnings | npm test green; the four tripwires warn | 2 |
| 4 | P2-480 (done) | Look template: drop the three boilerplate lines, add a fix type | A new look task gets none of the three lines | 1.5 |
| 5 | P2-708 (done) | Who wears what, PD-01 only, day and night | 1,000 draws print shares; 8 or more colour pairs per family | 2 |
| 6 | P2-709 (running) | The golden crowd on the new bodies: mannequins out of PD-01 | 0 mannequins and 0 grey bodies in the 9 views; a walk shot every 20 m reads as cloth | 2.5 |
| 7 | P2-775 (new, RP-160) | A driver in every auto: moving autos in golden traffic and the parked autos of the stand rank | Every moving auto in `pd01_fortside_to_market` and `pd01_stand` has a driver in the seat; 60 to 90 percent of the rank's autos too (rows 50, 56) | 1.5 |
| 8 | P2-712 | Garment authoring path, proven on a long kurta and pyjama (beards parked) | Men in kurta-pyjama on the market footpath read as cloth at 5 to 20 m | 3 |
| 9 | P2-714 | Short kurta, kurta over jeans, churidar (no longer behind P2-713) | Read as cloth at 5 to 20 m in the Chowk views; share of men matches the photos | 2.5 |
| 10 | P2-715 | Salwar kameez with dupatta, kurti (now behind P2-712) | Read as cloth at 5 to 20 m; the dupatta sways 2 to 6 cm | 3 |
| 11 | P2-768 (new) | The crowd at 8 to 40 m | 0 bald heads, 0 grey bodies, 0 look-alike pairs within 5 m, 6 or more colours a view | 3 |
| 12 | P2-710 | People cost measured once (P2-736, P2-544 merged) | Number printed with the load; over 0.6 ms means fewer near people | 1.5 |
| 13 | P2-345 | Platform cars in golden traffic by default, the Bichhoo first (no wait on P2-165) | The Bichhoo drives and parks in `pd01_south_drive` and `pd01_fortside_to_market` | 2 |
| 14 | P2-454 | The six imported cars join traffic and parked sets; Ambassador, ambulance, Honda City out (P2-424 merged) | 3 or more imported cars moving and 2 or more parked in two views | 3 |
| 15 | P2-639 | Contact shadow under platform cars | No floating gap at 2 m and 10 m, day and night | 1.5 |
| 16 | P2-769 (new) | Cars on the street day and night (P2-419 merged) | Lamps lit at night, no overlap, no slide, the drive ends with 0 collisions | 2.5 |
| 17 | P2-058 | Small motion: tree sway, a tarp, the fort flag, pigeons | Something moves in 3 views besides people and cars | 2.5 |

### End (both lanes, about 8 h)

| # | Id | What | Done when | Hours |
|---|---|---|---|---|
| 1 | P2-308 | Punch list: review 2 by the look-judge, then at most two batches of 15 rows | Every row fixed (same view before and after) or marked "after the finish" | 6 (3 a lane) |
| 2 | P2-770 (new) | Cost measured once: the 18 frames, the route, people, vehicles, surfaces (P2-458, P2-533 merged) | One table in GOLDEN_STREET.md section 11, each number with its load | 1.5 |
| 3 | P2-165 | Sign-off: the owner walks and drives it by day and night and says yes | His words recorded. "Moved on, not signed" if he moves on before | 0.5 |

Kept partials (merged work of the street, now legacy): P2-432 and P2-744, P2-745, P2-760, P2-761 close with P2-770; P2-435 with P2-562; P2-436 with P2-479; P2-746 with P2-747; P2-706 and P2-762 with P2-308 (the hair rows at 6.94 are punch rows).

## 5. Totals and date

Restated 2 Dec after RP-160 (was 36 items, 78 hours, 16 December). 11 items (about 16 hours) were done on 2 Dec.

| Lane | Items | Hours, one round | Done 2 Dec | Left, one round |
|---|---|---|---|---|
| City | 17 | 37.5 | 6 (9 h) | 11 (28.5 h) |
| People and cars | 17 | 35.5 | 5 (7.25 h) | 12 (28.5 h) |
| End | 3 | 8 | 0 | 3 (8 h) |
| Sum | 37 | 81 | 11 (16.25 h) | 26 (65 h) |
| With 30 percent for second rounds | | about 105 | | about 85 (about 42 a lane) |

Machine load decides the pace. The owner keeps Docker, the virtual machine and his other apps open, so the load runs from about 20 to 240.

| Load | Pace | Work days a lane (from 3 Dec) | Done about |
|---|---|---|---|
| 20 to 60 (our two games and light apps) | About 10 builder hours a lane a day | 4 to 5, plus two reviews | 7 to 8 December |
| 100 to 240 (heavy apps open, as now) | About half: runs slow, checks time out and repeat | about 9 | 11 to 12 December |
| History | Our estimates slipped about 2 times (audit section 3.8); the new Lal Mandir and stall work is not measured yet | | 14 to 17 December |

**Realistic date: 15 December.** Earliest 8 December, latest 17 December if the load stays above 100 most of the day. The orchestrator restates the estimate against the actual hours at each dailies line, with this table's date beside it.

## 6. The rule for owner notes and leftovers during the freeze

Notes come any time. Each gets one line back at once. What changes is what gets worked.

| The note is about | What happens | Example |
|---|---|---|
| Something broken (crash, cannot walk or drive the route, a thing that worked is broken) | Priority 1 bug task, jumps the queue (inbox triage `broken`) | "Play button still opens the Baleno" |
| Something on the golden street, in any light | A row in the punch list (section 9) with his words and the view. Worked in the next punch batch or by the build item that owns it. No new task (triage `known` or `direction --applied`) | "clothes looks so weird and dont feel poperly settled on body" |
| Something off the golden street | Parked. Reply: "parked until the golden street is signed". One row in DEFERRED.md "Golden street finish freeze" | Road studs, flyover lamps, a far landmark |
| A new feature, lane, district or mode | Parked the same way, and the reply says what it would cost the finish in days, so he can choose | "when are we going to start working on the new districts" |
| He says to stop or change the freeze | His call wins. Record it as a direction change | |

Leftovers:
- **No follow-up tasks and no partials for look work during the freeze** (audit change 3). A finish task merges when its done-when shows on the frame, or when the frame is better with no new blocker; what is left becomes a punch row. Its status is done.
- **A second round** only for a blocker a player sees on the frame, never to lift a score. A fault that survives two rounds gets a read-only root cause check before a third fix (decisions.md 2026-11-17).
- **Limits that keep it finite:** at most two builder runs a lane a day on punch rows; each frame's rows close after review 2 (in P2-308); later notes on that frame go to "after the finish", for the owner at the sign-off.
- **Source ladder** (audit change 5): for every new asset, file first (the owner's images, a pack's own maps, a CC0 scan), baked offline second, run-time code last. Throwing a source file away needs a line in decisions.md.
- **First glance** (audit change 7): before a look task merges, the orchestrator reads one shot in the street and writes in the summary "what would the owner wince at here". An empty answer needs a second reader.
- **Sign-off only when done** (audit change 11): P2-165 is asked only when the punch list is closed and the cost is measured.

## 7. How the parking works

- Phase P2 is now "Pilot made rich, step 1: the golden street finished as a place". It holds only the 37 finish tasks (after RP-160) and 10 kept partials.
- The other 239 open P2 tasks moved to phase **P2X** ("Pilot made rich, the rest"), with their ids, deps and notes kept. `task.mjs next` hands out only tasks of the active phase or earlier, so nothing in P2X is handed out while P2 is open. P2X is marked not planned: when P2 closes, `next` prints `PHASE_NEEDS_PLANNING P2X` and a planner REPLAN sizes what returns. The old P2 exit lines now sit on P2X.
- `task.mjs status` still counts every todo task (330, most of them parked). The finish count is the open tasks of P2: 26 open on 2 Dec after RP-160, plus the kept partials.
- Every open partial is legacy now (shown as debt, no lane hold). The 23 parked partials keep their follow-ups; the 10 kept ones point at the finish item that closes them.
- P2-699 was a stale "doing" (paused by the owner on 28 Nov); it is parked as todo, its branch `task/P2-699-boot-wait` keeps the work.
- RP-160 (2 Dec): P2-748, P2-749, P2-750 and P2-751 moved to P2X; P2-675 came back from P2X cut to the corridor; P2-772 to P2-775 are new.
- Closed, not parked: P2-155 (superseded), P2-752, P2-755, P2-757, P2-758, P2-424, P2-419, P2-458, P2-533, P2-736, P2-544 (each merged into a kept task).

## 8. Dailies log

One line per view each evening from P2-764's sheet: better, same or worse, the worst thing still in frame, and the estimate against the actual hours.

| Date | View | Day | Night | Worst thing in frame |
|---|---|---|---|---|

## 9. Punch list

The only fault list of the freeze. Rows come from fault list 1 (P2-765), review 2 (P2-308), the owner's notes on the street and the leftovers of finish tasks. Owner is the item that fixes the row ("punch" means P2-308). Status: open, fixed (with the before and after shots), or after the finish. RP-160 (2 Dec) gave the big build rows their own items: 23 rows moved from punch (and 3 from P2-769) to P2-772, P2-773, P2-774, P2-775, P2-675, P2-565 and P2-754.

| # | View | Light | Fault (a visible thing and where) | Source | Owner | Status |
|---|---|---|---|---|---|---|
| 1 | market_fp_n | day | Bare tan sand under the trees, right of the footpath, with one table stall on it | judge 2026-12-01 pd01_market_fp_n_day | P2-772 | after the finish: not reached in the two batches |
| 2 | market_fp_n | day | Handcart at left with two loaf-shaped sacks | judge 2026-12-01 pd01_market_fp_n_day | punch | after the finish: not reached in the two batches |
| 3 | market_fp_n | day | Near carriageway at right has parallel tyre lines like rails | judge 2026-12-01 pd01_market_fp_n_day | punch | after the finish: not reached in the two batches |
| 4 | market_fp_n | day | Shop fronts at left are bare brick with blank upper floors | judge 2026-12-01 pd01_market_fp_n_day | P2-756 | after the finish: not reached in the two batches |
| 5 | market_fp_n | day | Sign boards on the fronts are small plain bands | judge 2026-12-01 pd01_market_fp_n_day | P2-071 | after the finish: not reached in the two batches |
| 6 | market_fp_n | day | Tree crowns down the road are one repeated umbrella shape | judge 2026-12-01 pd01_market_fp_n_day | P2-479 | after the finish: not reached in the two batches |
| 7 | market_fp_n | night | Bare sand foreground with one table stall | judge 2026-12-01 pd01_market_fp_n_night | P2-772 | after the finish: not reached in the two batches |
| 8 | market_fp_n | night | Loaf-sack handcart at left | judge 2026-12-01 pd01_market_fp_n_night | punch | after the finish: not reached in the two batches |
| 9 | market_fp_n | night | Lamp at right lights little of the road, foreground dark | judge 2026-12-01 pd01_market_fp_n_night | P2-565 | after the finish: not reached in the two batches |
| 10 | market_fp_n | night | Shop fronts at left are dim | judge 2026-12-01 pd01_market_fp_n_night | P2-562 | after the finish: not reached in the two batches |
| 11 | market_fp_s | day | Temple corner at left is a long red arcaded block, not the red spires behind a railing | judge 2026-12-01 pd01_market_fp_s_day | P2-773 | after the finish: not reached in the two batches |
| 12 | market_fp_s | day | Centre of the frame is a bare sand forecourt | judge 2026-12-01 pd01_market_fp_s_day | P2-772 | after the finish: not reached in the two batches |
| 13 | market_fp_s | day | Blue direction sign has tiny unreadable lines | judge 2026-12-01 pd01_market_fp_s_day | punch | after the finish: not reached in the two batches |
| 14 | market_fp_s | day | Woman in white near the camera has a square torso, pinned arms and one dark grey skin | judge 2026-12-01 pd01_market_fp_s_day | P2-709 | after the finish: not reached in the two batches |
| 15 | market_fp_s | day | Old fronts behind are plain brick blocks, no peeling plaster or tarp awnings | judge 2026-12-01 pd01_market_fp_s_day | P2-756 | after the finish: not reached in the two batches |
| 16 | market_fp_s | day | Footpath slabs and kerb are clean, no wear | judge 2026-12-01 pd01_market_fp_s_day | P2-754 | after the finish: not reached in the two batches |
| 17 | market_fp_s | night | Arcaded block in place of the temple and railing, at left | judge 2026-12-01 pd01_market_fp_s_night | P2-773 | after the finish: not reached in the two batches |
| 18 | market_fp_s | night | Lamp at top left lights nothing on the footpath under it | judge 2026-12-01 pd01_market_fp_s_night | P2-565 | after the finish: not reached in the two batches |
| 19 | market_fp_s | night | Shops far off are dim | judge 2026-12-01 pd01_market_fp_s_night | P2-562 | after the finish: not reached in the two batches |
| 20 | crossing_chowk | day | Temple at left is an arcaded block with spires behind, no red railing | judge 2026-12-01 pd01_crossing_chowk_day | P2-773 | after the finish: not reached in the two batches |
| 21 | crossing_chowk | day | Half the frame is bare asphalt crossing with no rickshaws | judge 2026-12-01 pd01_crossing_chowk_day | punch | after the finish: not reached in the two batches |
| 22 | crossing_chowk | day | Fronts at right are uniform four-storey brick blocks with small boards | judge 2026-12-01 pd01_crossing_chowk_day | P2-756 | after the finish: not reached in the two batches |
| 23 | crossing_chowk | day | Crowd at the mouth has one skin tone and stiff poses | judge 2026-12-01 pd01_crossing_chowk_day | P2-768 | after the finish: not reached in the two batches |
| 24 | crossing_chowk | night | Spire at left is a flat orange glow | judge 2026-12-01 pd01_crossing_chowk_night | P2-675 | after the finish: not reached in the two batches |
| 25 | crossing_chowk | night | Asphalt in the foreground is dark | judge 2026-12-01 pd01_crossing_chowk_night | P2-565 | after the finish: not reached in the two batches |
| 26 | crossing_chowk | night | Cycle rickshaw at right has a plain blue box seat and no canopy frame | judge 2026-12-01 pd01_crossing_chowk_night | punch | after the finish: not reached in the two batches |
| 27 | chowk_mouth_w | day | Arcaded block at left in place of the temple | judge 2026-12-01 pd01_chowk_mouth_w_day | P2-773 | after the finish: not reached in the two batches |
| 28 | chowk_mouth_w | day | Median bollards are plain stacked drums with no carved star | judge 2026-12-01 pd01_chowk_mouth_w_day | punch | after the finish: not reached in the two batches |
| 29 | chowk_mouth_w | day | Sandstone paving is spotless and one tone, no stains at the joints | judge 2026-12-01 pd01_chowk_mouth_w_day | P2-754 | after the finish: not reached in the two batches |
| 30 | chowk_mouth_w | day | No cycle rickshaws or vendors along the stretch | judge 2026-12-01 pd01_chowk_mouth_w_day | punch | after the finish: not reached in the two batches |
| 31 | chowk_mouth_w | day | Woman in yellow at left walks with stiff arms | judge 2026-12-01 pd01_chowk_mouth_w_day | P2-709 | after the finish: not reached in the two batches |
| 32 | chowk_mouth_w | night | Spire is a flat orange glow | judge 2026-12-01 pd01_chowk_mouth_w_night | P2-675 | after the finish: not reached in the two batches |
| 33 | chowk_mouth_w | night | Shop interiors at right are evenly lit bright boxes showing the whole inside | judge 2026-12-01 pd01_chowk_mouth_w_night | P2-562 | after the finish: not reached in the two batches |
| 34 | chowk_mouth_w | night | Sandstone floor is one red-orange tone under white lamps | judge 2026-12-01 pd01_chowk_mouth_w_night | P2-565 | after the finish: not reached in the two batches |
| 35 | chowk_mouth_w | night | Runner at left is a dark featureless body | judge 2026-12-01 pd01_chowk_mouth_w_night | P2-709 | after the finish: not reached in the two batches |
| 36 | chowk_to_fort | day | Hard-edged blocky white patches at the base of the red building at right | judge 2026-12-01 pd01_chowk_to_fort_day | P2-754 | after the finish: not reached in the two batches |
| 37 | chowk_to_fort | day | Woman in cream at right has bulged square shoulders; old man in stripes has smooth grey cap hair; all skin one dark grey | judge 2026-12-01 pd01_chowk_to_fort_day | P2-709 | after the finish: not reached in the two batches |
| 38 | chowk_to_fort | night | Hard-edged blocky white patches at the base of the building at right | judge 2026-12-01 pd01_chowk_to_fort_night | P2-754 | after the finish: not reached in the two batches |
| 39 | chowk_to_fort | night | Shop at left is a flat evenly lit bright box | judge 2026-12-01 pd01_chowk_to_fort_night | P2-562 | after the finish: not reached in the two batches |
| 40 | chowk_to_fort | night | The walk to the fort is empty of people | judge 2026-12-01 pd01_chowk_to_fort_night | P2-768 | after the finish: not reached in the two batches |
| 41 | to_lahori | day | Lahori Gate at the far end reads low and flat, no relief on the arch or chhatris | judge 2026-12-01 pd01_to_lahori_day | punch | after the finish: not reached in the two batches |
| 42 | to_lahori | day | Low plain brown sheds on both sides of the court are boxes with no openings | judge 2026-12-01 pd01_to_lahori_day | punch | after the finish: not reached in the two batches |
| 43 | to_lahori | day | Lawns with benches flank the approach where paving should be | judge 2026-12-01 pd01_to_lahori_day | punch | after the finish: not reached in the two batches |
| 44 | to_lahori | day | Forecourt crowd is thin | judge 2026-12-01 pd01_to_lahori_day | P2-768 | after the finish: not reached in the two batches |
| 45 | to_lahori | day | Paving slabs are spotless, no litter | judge 2026-12-01 pd01_to_lahori_day | P2-754 | after the finish: not reached in the two batches |
| 46 | to_lahori | day | Flag on the gate is a stiff card | judge 2026-12-01 pd01_to_lahori_day | P2-058 | after the finish: not reached in the two batches |
| 47 | to_lahori | night | Wall along the court is washed in spaced pink pools, not one even orange wash | judge 2026-12-01 pd01_to_lahori_night | P2-675 | after the finish: not reached in the two batches |
| 48 | to_lahori | night | Few people on the forecourt | judge 2026-12-01 pd01_to_lahori_night | P2-768 | after the finish: not reached in the two batches |
| 49 | fortside_to_market | day | Bus behind the median is a green box | judge 2026-12-01 pd01_fortside_to_market_day | punch | after the finish: not reached in the two batches |
| 50 | fortside_to_market | day | Auto at right drives with an empty driver seat | judge 2026-12-01 pd01_fortside_to_market_day | P2-775 | after the finish: not reached in the two batches |
| 51 | fortside_to_market | day | Half the frame is bare asphalt with no markings, crossing or signal | judge 2026-12-01 pd01_fortside_to_market_day | punch | after the finish: not reached in the two batches |
| 52 | fortside_to_market | day | Market front is hidden behind trees, barely readable | judge 2026-12-01 pd01_fortside_to_market_day | punch | after the finish: not reached in the two batches |
| 53 | fortside_to_market | night | Median soil is lit orange, the frame reads far too warm | judge 2026-12-01 pd01_fortside_to_market_night | P2-565 | after the finish: not reached in the two batches |
| 54 | fortside_to_market | night | Road is empty | judge 2026-12-01 pd01_fortside_to_market_night | P2-345 | fixed by P2-345: zone_views.js starts the zone traffic before the views (awaiting the re-judge) |
| 55 | fortside_to_market | night | Road foreground is dark brown | judge 2026-12-01 pd01_fortside_to_market_night | P2-565 | after the finish: not reached in the two batches |
| 56 | stand | day | Auto in the foreground moves with no driver in the seat | judge 2026-12-01 pd01_stand_day | P2-775 | after the finish: not reached in the two batches |
| 57 | stand | day | No agave or palms behind a low red wall, no billboards on scaffolds | judge 2026-12-01 pd01_stand_day | punch | after the finish: not reached in the two batches |
| 58 | stand | day | No auto rank and no fence at the stand | judge 2026-12-01 pd01_stand_day | P2-774 | after the finish: not reached in the two batches |
| 59 | stand | day | Plain brick box building in front of the fort | judge 2026-12-01 pd01_stand_day | punch | after the finish: not reached in the two batches |
| 60 | stand | day | No blue subway board or entry shed | judge 2026-12-01 pd01_stand_day | P2-774 | after the finish: not reached in the two batches |
| 61 | stand | night | Temple at left glows flat orange | judge 2026-12-01 pd01_stand_night | P2-675 | after the finish: not reached in the two batches |
| 62 | stand | night | Road and stand are empty | judge 2026-12-01 pd01_stand_night | P2-774, P2-769 | after the finish: not reached in the two batches |
| 63 | south_drive | day | Two identical handcarts with identical yellow sacks on the fort-side footpath | judge 2026-12-01 pd01_south_drive_day | punch | after the finish: not reached in the two batches |
| 64 | south_drive | day | Fort side has no red-painted wall with agave and palms | judge 2026-12-01 pd01_south_drive_day | punch | after the finish: not reached in the two batches |
| 65 | south_drive | day | Road ahead is nearly empty | judge 2026-12-01 pd01_south_drive_day | P2-345 | fixed by P2-345: zone_views.js starts the zone traffic before the views (awaiting the re-judge) |
| 66 | south_drive | day | Lane dashes are crisp and fresh | judge 2026-12-01 pd01_south_drive_day | P2-754 | after the finish: not reached in the two batches |
| 67 | south_drive | night | Same two identical handcarts on the fort-side footpath | judge 2026-12-01 pd01_south_drive_night | punch | after the finish: not reached in the two batches |
| 68 | b05_out | day | Lahori Gate massing is cut off with a sloped end; cream sheds with black hole windows beyond the forecourt | judge 2026-12-01 b05_out_day | punch | after the finish: not reached in the two batches |
| 69 | t01_drive | day | Acacia crowns in identical flat rows down the median of the drive | judge 2026-12-01 t01_f30 | punch | after the finish: not reached in the two batches |
| 70 | decal sheet | day | Paan stain decals read as bright red blood splatter; real paan is dull rust-brown splashes at corners and stair bases | orchestrator read of decals_wall.jpg (P2-753) | P2-754 | after the finish: not reached in the two batches |
| 71 | decal sheet | day | Crack decals read as thin black hairs or wires lying on the wall, not breaks in plaster | orchestrator read of decals_wall.jpg (P2-753) | P2-754 | after the finish: not reached in the two batches |
| 72 | decal sheet | day | Soot plumes over shutters leave a faint wide box of haze across the cell; asphalt patches too black, cement patch too clean | P2-753 builder and orchestrator | P2-754 | after the finish: not reached in the two batches |
| 73 | market fronts (close) | day | The golden market fronts carry Janpath shop names (Janpath Mobile Corner, Kitaab Kothi Janpath) because they share the market kit's sign atlas with Janpath: they need Chandni Chowk names | P2-071 builder and orchestrator read of fronts15.jpg | P2-756 | after the finish: not reached in the two batches |
| 74 | pd01_market_fp_n, pd01_market_fp_s | day, night | No shop front inside 30 m that a player can read: fp_n frames the fronts as a sliver at the left edge at 18 to 30 m, fp_s has none nearer than 40 m, so the owner's boards are 10 px blobs | P2-071 builder | P2-756 | after the finish: not reached in the two batches |
| 75 | owner boards | night | Tin and enamel boards (Natak Kitab Ghar, Chandni Mithai Ghar) read dim at 22:00 with no street light on them | P2-071 builder | P2-565 | after the finish: not reached in the two batches |
| 76 | pd01_market_fp_s | day, night | The forecourt centre stays bare: the plot pass refuses stalls north of y 4.741 (a reservation behind 'taken'), so only about 3 small stalls show behind the e-rickshaw rank and railing | P2-772 builder | punch | after the finish: not reached in the two batches |
| 77 | pd01_market_fp_n, fp_s | day | Stall feet float up to 8 cm on the strip (24 of 64 at fp_n): the bake heights and the game ground differ there | P2-772 builder | punch | after the finish: not reached in the two batches |
| 78 | pd01_market_fp_n | night | The shut recipe stalls at the market fronts on the left still read as flat blue panels from the side | P2-772 builder | punch | after the finish: not reached in the two batches |
| 79 | pd01_market_fp_n | day | A tea stall and a handcart narrow the market footpath to 0.2 to 0.4 m in places | P2-772 builder | punch | after the finish: not reached in the two batches |
| 80 | all finish views | day | Middle-aged and elder women wear a painted kurta over a tee and trousers body: a tee hem ridge shows, the paint splits down each leg, no dupatta (10 to 20 percent of each view) | P2-709 builder | P2-715 | after the finish: not reached in the two batches |
| 81 | all day views | day | Day crowd reads as bright saturated Western tees and jeans (orange, yellow, cyan), not an old Delhi mix | P2-709 builder | P2-714 | after the finish: not reached in the two batches |
| 82 | close views | day | Darkest skin tones read near black in shade at about 3 m | P2-709 builder | punch | after the finish: not reached in the two batches |
| 83 | pd01_crossing_chowk | night | At 22:00 the crossing reads empty: almost no people can be seen in the dark | P2-709 builder | P2-565 | after the finish: not reached in the two batches |
| 84 | pd01_chowk_to_fort | dusk | Dusk count in pd01_chowk_to_fort is 45 against its floor of 48 | P2-709 builder | P2-768 | after the finish: not reached in the two batches |
| 85 | pd01_stand | day, night | The delivered auto's windscreen is opaque, so from the front (autos coming head on at the stand) the driver's seat still reads empty | P2-775 builder | punch | after the finish: not reached in the two batches |
| 86 | traffic autos (close) | day | The auto driver is the kit rider body: a flat slab torso, stick arms and an orange ball head with no face; cruder than the MakeHuman crowd | P2-775 builder | P2-768 | after the finish: not reached in the two batches |
| 87 | traffic autos | day, night | The driver's grey shirt reads near white in sun and under the night lamps | P2-775 builder | punch | after the finish: not reached in the two batches |
| 88 | pd01_market_fp_s | day, night | The Lal Mandir spires sit about 75 degrees right of this camera's heading, so the view shows the railing, court and low wing but no spires (owner call: move the view or accept it) | P2-773 builder | punch | after the finish: not reached in the two batches |
| 89 | pd01_chowk_mouth_w | day, night | The Chowk front of the Lal Mandir is still a 32 m two-storey arcade, and the small spire hides behind a tall one | P2-773 builder | punch | after the finish: not reached in the two batches |
| 90 | pd01_crossing_chowk | day | The event gate arch at the railing opening and the big neem and palm in the temple court (blueprint M6) are missing | P2-773 builder | punch | after the finish: not reached in the two batches |
| 91 | pd01_market_fp_s, crossing | day | The new temple railing posts and the low wing were not shot at 1.5 to 3 m | P2-773 builder | punch | after the finish: not reached in the two batches |
| 92 | pd01_stand | day, night | The subway entry shed and board stand about 120 m from the stand camera and cannot be seen there (owner call: move the view or add a subway view) | punch | P2-774 verifier | punch | after the finish: not reached in the two batches |
| 93 | pd01_chowk_mouth_w, pd01_chowk_to_fort | night | Still too orange-brown after the white corridor lamps: the foreground is lit mostly by the warm P2-772 stall bulb on red sandstone; decide the bulb's reach or the paving's night albedo | punch | P2-565 builder | punch | after the finish: not reached in the two batches |
| 94 | pd01_crossing_chowk, pd01_chowk_to_fort, pd01_fortside_to_market | night | The left third of the foreground stays dark (luma 0.10 to 0.13) though the whole foreground passes 0.15 | punch | P2-565 builder | punch | after the finish: not reached in the two batches |
| 95 | people close views | day | Women's dupatta: pleats very regular, drape stiff and symmetric; 0 to 6 dupatta points dip into the kameez or arm where a swinging arm meets it | punch | P2-715 builder | punch | after the finish: not reached in the two batches |
| 96 | people close views | day | Kurti over leggings or jeans, churidar, palazzo and the dupatta over one shoulder or the head are not built (65 MB rig budget); those looks wear the salwar kameez | punch | P2-715 builder | punch | after the finish: not reached in the two batches |
| 97 | pd01_market_fp_n | night | The boards inside 30 m stay dark at 22:00: their shops are shut and not among the 40 percent that keep board lamps lit (owner call: light this view's boards, or keep the honest share) | punch | P2-781 builder | punch | after the finish: not reached in the two batches |
| 98 | pd01_market_fp_n | day, night | Two neighbouring phone shops both read "Janpath Mobile Corner": the market kit uses Janpath's name set on the Chandni Chowk fronts (P2-071; P2-756 names) | punch | P2-781 builder | punch | after the finish: not reached in the two batches |
| 99 | pd01_market_fp_n | day | A white hard-edged rectangle on the walk at the stall foot before Beads and Stones Counter (likely a shop mouth pool on a plinth) | punch | P2-781 builder | punch | after the finish: not reached in the two batches |
| 100 | market fronts | night | kit_board_goose critic still due (builder estimate wear 5 in round 1, wear added in round 2); stall awnings hide the boards from a walker at 3 m | punch | P2-781 builder | punch | after the finish: not reached in the two batches |
| 101 | pd01_market_fp_s, pd01_to_lahori | day | Kerb face and top still clean; the red paver footpath and the Lahori forecourt carry only light wear (rows 16 and 45 partly closed) | punch | P2-754 builder | punch | after the finish: not reached in the two batches |
| 102 | pd01_chowk_mouth_w, pd01_south_drive | day | Oil blots read as flat dark puddles; the cement patch reads as a sticker | punch | P2-754 builder | punch | after the finish: not reached in the two batches |
| 103 | landmark walls in the corridor | day | No wall or ground wear pass on landmark walls (no kit bays); decal meshes not yet in a city('shimmer') check | punch | P2-754 builder | punch | after the finish: not reached in the two batches |
| 104 | people close views | day | Men's hair: the crop reads chunky and glossy at 2 m; no bald or receding style for older men (all elders wear a thinned side parting); brown hair reads ginger in sun; some men wear small earrings | punch | P2-787 builder | punch | after the finish: not reached in the two batches |
| 105 | people close views | day | A dark brown patch under the collar at the neck on mh_male_o3m at 1.2 m | punch | P2-787 builder | punch | after the finish: not reached in the two batches |
| 106 | crowd | day | rig/crowd at 67.2 MB under a 68 MB budget after P2-768: win space back when the plain grey rows retire; off-white kurtas look alike at 25 m (add mid tones); at 22:00 only 0 to 3 people stand 8 to 40 m from the Chowk views | punch | P2-768 builder | punch | after the finish: not reached in the two batches |
| 107 | pd01_market_fp_n | day | The market shop doors are hidden behind the tarp stall row, so their door goods do not show in the view | punch | P2-767 builder | punch | after the finish: not reached in the two batches |
| 108 | market fronts | day | Tarp stalls stand 1 to 2 m in front of three bookshop doors and the fp_n bookshop, covering their goods | punch | P2-767 builder | punch | after the finish: not reached in the two batches |
| 109 | market fronts | day | goods_books needs printed covers; goods_showcase needs real bangle rings, not toy discs; both need a critic pass before they lay without DRESS_PREVIEW | punch | P2-767 builder | punch | after the finish: not reached in the two batches |
| 110 | Chowk bazaar fronts | day | A tea stall shop (P2-466) puts nothing out at its door: door_goods.gd TRADE_GOODS and interior_rooms.gd SPILL have no tea stall kind (a bench, a kettle on a stove, a crate of glasses) | punch | P2-466 builder | punch | after the finish: not reached in the two batches |
| 111 | fortside_to_market, south_drive | day | Traffic two-wheelers carry the stand-in rider (a cylinder body, a ball head, stick arms): at 3 m in fortside_to_market it is the first thing the eye lands on. Needs a real rider (a crowd body seated on the scooter or bike) | punch | P2-345 builder | punch | after the finish: not reached in the two batches |
| 112 | south_drive | day | The delivered Dzire (model_veh_dzire) shows black triangular shards at its rear bumper and lower boot at 5 to 10 m (P2-345 shot pd01_south_drive_suv_bichhoo_day) | punch | P2-345 builder | punch | after the finish: not reached in the two batches |
| 113 | b02 and shell walls | day, night | Mapped rooms behind open shell bays read smeared and soft up close (3 to 5 m); at night a lit shell room reads pale and washed | punch | P2-562 builder | punch | after the finish: not reached in the two batches |
| 114 | pd01_south_drive, pd01_fortside_to_market | day | Few cars show at once (hidden behind other vehicles or the median hedge; traffic('seen') ignores vegetation); a staged frame needs traffic staging or a closer camera; Raunak Tribal vs Tribe naming; platform cars use body-corner blinkers | punch | P2-454 builder | punch | after the finish: not reached in the two batches |
| 115 | pd01_market_fp_n, pd01_market_fp_s, pd01_crossing_chowk | day, night | Rows 4, 15 and 22: the fronts still read as plain red brick blocks at 18 to 60 m; the wall, plaster and awning work is Blender work (BLENDER_TASKS.md C1 to C3), not a code fix | punch | P2-756 builder | blender | after the finish: waits on Blender (blender) |
| 116 | parked cars near the forecourt | day | A parked white hatch reads dented at the bonnet and stands on the grass verge beside a bench (placement); the contact shadow fades at 55 to 70 m; faceted far-level wheels for a frame after a camera jump | punch | P2-639 builder | punch | after the finish: not reached in the two batches |
| 117 | pd01_south_drive, pd01_stand, pd01_to_lahori | night | The street reads nearly empty at 22:00. Not a spawn bug: the zone runs at the night share (0.35 of 12 a minute a source, about 4 a minute a lane; buses 0.34) and the in-view count is 2 to 10 (median 10 in 2 of 3 runs, over the 2 to 8 night range). About 70 percent of that flow is autos, two-wheelers and e-rickshaws, and the autos and two-wheelers have no lamp pieces (BLENDER_TASKS.md E4), so only the cars (12 to 30 percent of the mix) show lamps; the frames show two or three dark shapes far off. Raise the night share only with the owner, and light the autos and bikes through E4 | punch | P2-769 builder | punch | after the finish: not reached in the two batches |
| 118 | stall market, to_lahori | day | Stall tarps do not flutter yet (prop_library is in the layers closure; the cloth itself is Blender B1); pigeons are simple grey cards that fold away abruptly at dusk; the flag skips the landmark haze far off | punch | P2-058 builder | punch | after the finish: not reached in the two batches |
| 119 | v47, v36, v41, v39 | day | Drivers and riders up close are stand-in kit bodies: grey tube mannequin in the auto, brown doll on the e-rickshaw, dome heads on rickshaw riders; seat MakeHuman crowd bodies with a seated clip (batch 1, people lane) | judge review 2 (2026-12-02) | batch1-people | done (batch 1: riders and drivers are dressed MakeHuman rows on Mixamo Driving) |
| 120 | v40, v31 | day | A walker with bulged block shoulders and pinned arms; a walker with both arms held stiffly out (batch 1, people lane) | judge review 2 (2026-12-02) | batch1-people | after the finish: not reached in the two batches; partly (batch 1: talk_b and idle_d untagged; o5m polo boxy, needs a Blender refit) |
| 121 | v32 | night | A parked car behind the temple railing has its tail lamps on (batch 1, people lane) | judge review 2 (2026-12-02) | batch1-people | done (batch 1: parked lamps off) |
| 122 | v04, v10, v11, b03_out_night | night | Lamps leave the paving and road dark: no pool under the twin globes, near carriageway near black, wide junction lit by two poles, lane under trees unlit; v16 road a bright grey sheet (sheen 26 percent) (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | after the finish: not reached in the two batches; partly (batch 2: v10 near road 0.091 to 0.250, b03 lane lit, v11 three lamps; v16 sheen left) |
| 123 | v37, v40, v05, v11, v16 | day | Wear stains read as pasted hard-edged black blotches that repeat; manhole and patch covers are flat black cards; two gutter slabs missing (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | after the finish: not reached in the two batches; partly (batch 2: soft patch and stain edges; the v11 blue-black card and cardboard litter wedges left) |
| 124 | v20 | day | The corridor carriageway has no lane or edge lines while the same road has them in v49 and v52 (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | done (batch 1) |
| 125 | v31, v01, b02 | day | A blank yellow board 3 m from the camera; plain text-card boards on the sweet shop and cart; Sewa Medicos twice on one square and one board stacked three times (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | after the finish: not reached in the two batches; left (needs board art: more trade cells, lettered boards) |
| 126 | v28, v21 | day | Rows of identical red motorbikes at equal spacing (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | done (batch 1) |
| 127 | v04, v17, v19 | day | Bollards inside a fenced planting bed; barricades on the median closing nothing; the iron fence ends mid-walk with no edge behind (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | after the finish: not reached in the two batches; left (needs a dressing rebake and a layers pass) |
| 128 | v13, t01_f41 | day | Walk camera inside a mesh (80 percent black); drive camera pops up through the rail bridge deck (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | done (batch 2: t01 drive camera under the bridge) |
| 129 | b04_out_day, b04_in_day | day | Fort inner wall at 3 to 30 m is a low-resolution brick texture with pixel steps; a grid of seam lines across the fort lawn and sand (batch 1, city lane) | judge review 2 (2026-12-02) | batch1-city | done (batch 1) |
| 130 | v28, v01, v34, v37 | day | Market blocks bare brick, not red-painted plaster with AC units and dishes (photo 03); Chowk fronts a uniform brick row, not painted old fronts (photo 06); colonnade 2 m deep, study wants 4 to 5 m | judge review 2 (2026-12-02) | blender C1-C3 | after the finish: waits on Blender (C1-C3) |
| 131 | v34, v03, v06 | day, night | Lal Mandir shikharas are smooth stepped cones with no ribbing or miniature spires; at night the spire stone glows as one flat red surface | judge review 2 (2026-12-02) | blender D1 | after the finish: waits on Blender (D1) |
| 132 | v49, v52, v14, b05 | day | Fort side lacks the low red wall with agave and palms (photo 01); plain box sheds and a flat wall slab in the fort compound; fort inner wall flat from inside | judge review 2 (2026-12-02) | blender B9, D2 | after the finish: waits on Blender (B9, D2) |
| 133 | v08, v38, v42, v35, v14, v47 | day | Cycle rickshaws on solid disc wheels with no spokes; a police van wheel drawn as a flat ring; a crumpled white van with a torn panel | judge review 2 (2026-12-02) | blender E1, E3 | after the finish: waits on Blender (E1, E3) |
| 134 | v17, v22 | day | Median shrubs are loose leaf-card clumps, one hovering with no stem; closed stalls are plain blue and green boxes | judge review 2 (2026-12-02) | blender B1, B9 | after the finish: waits on Blender (B1, B9) |
| 135 | golden_pd01_empty_car end | day | A motorbike rider at 3 m is the grey box stand-in (box torso, round orange head); check whether the game draws it with people on, then seat the crowd body on the bike | P2-791 end shot (2026-12-03) | batch1-people | no player fault (the game seats real riders with people on; verify runs keep kit riders unless --people=on) |
