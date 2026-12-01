# Game dev practice audit: why nothing finishes, and the plan to a teaser (2026-12-02)

Read-only audit. No game, verify or bake was run. Numbers come from `harness/state/backlog.json` (through read-only scripts), `inbox.jsonl`, `inbox_acks.jsonl`, `journal.md`, `decisions.md`, git, the `progress/` album and shots already on disk (read for this report). Backlog days are UTC, journal times are IST. Side sheets (not committed): `harness/reports/audit_gamedev/tasks_all.tsv`, `tasks_since_1125_by_area.tsv`, `tasks_since_1125_by_origin.tsv`, `slice_cut_list.tsv`. It builds on the two process reviews (21 and 27 Nov), the scaling review (27 Nov) and the content audit (1 Dec) and repeats none of them.

## 0. Summary for the owner (one minute)

1. Your read is right. Since 25 Nov, 413 tasks were created and 217 finished. Only 20 of the 217 (9 percent) were on the golden street. No golden street look task has merged since 27 Nov.
2. The main fault is not speed. It is scope. We run 12 workstreams at once (cars, whole map, 82 zone studies, reels, a second district, people, landmarks, the street). A studio would run one: the slice.
3. The golden street gate was opened on 25 Nov while its own judge said 0 of 39 views were at the bar. Two days later the whole map, reels and zone prep were running beside the street and the cars. That is where "nothing finishes" started.
4. We build pipelines before proving one result. People: 4 days of work, 0 new bodies on the street. Clothes were judged for skin poking through, never for "does this look like cloth".
5. We made things by code that studios source or author: walls, ground, clothes, skin, eyes, wear. You were right to call the clothes out. The orchestrator saw them in five tasks and passed them.
6. "Done" is measured on the wrong thing: one object on an empty pad, a score inside its own noise. Nobody owns the frame. The ten golden views were last shot on 27 and 28 Nov.
7. The harness spends about 12 percent of finished tasks keeping its own checks green. The fixes from the last audits were put in the queue and are still todo.
8. The plan: freeze everything except one teaser slice. 8 named shots on the golden street, day and night. 37 tasks, 26 of them already exist. About 260 open P2 tasks get parked in 11 rows, and the 88 tasks of later phases leave the count.
9. Honest time: about 100 lane hours. With two lanes and a quiet Mac: 7 to 10 days. With one lane: 10 to 14. Our estimates have slipped about 2 times before, so I would say mid December.
10. Honest look: a good stylised indie teaser, best at dusk and night and at 4 m or more from people. Not Watch Dogs 2 up close.
11. You decide 7 things (section 3.7). The big ones: the freeze, the two style lines (normal maps, scanned textures), and closing Docker and the VM while lanes run.
12. During the slice your notes still come any time. Only notes about what is in the 8 shots are worked. The rest are parked with one line back to you.

## 1. What we do right, against studio practice

| Studio practice | What we have | Evidence |
|---|---|---|
| Greybox first, lock the layout | The whole map was built grey, driven and signed before any finish. The map is locked. This is textbook | decisions.md sign-offs: "grey test feels great no issues man" (17 Nov); `harness/design/map/BENT_MAP.md` |
| Art bible and target frames | A style bible, a fidelity bar, the owner's eye rules, and target frames signed per district and light | `STYLE_BIBLE.md` (45 KB), `FIDELITY_BAR.md`, `OWNER_EYE.md`, target board P2-143 done |
| Reference before building | Dated Delhi photos beside game shots. Licences recorded per source | `harness/design/reference/`, `licence_records.json`, wardrobe.json refuses a row with no licence (P2-703) |
| A working asset pipeline, for props | Props are built offline, baked to normal and AO maps, pass an intake. 21 of 32 reach the 7.5 bar | Content audit section 1 |
| Sourced assets where it counts, for cars | Real car models through a body intake: Scorpio N, Dzire, Ertiga, Baleno, Eeco, W126, Range Rover Sport | P2-344, P2-448 to P2-451, P2-568, P2-569 |
| Source control and build health | One PR per task (473 so far), main always holds a checked build, a stable play copy for the owner, nothing is ever force pushed | git log, `playcopy.mjs`, project rules 4 and 8 |
| A second pair of eyes | Independent verifiers and a critic. They caught real faults builders missed (a blown flood light, 260 dropped stairs) | Process review 27 Nov section 4 |
| Decision log and a parked list | Every call has a dated entry. 197 table rows of deferred work with what brings each back | `decisions.md`, `DEFERRED.md` |
| Budgets measured, not guessed | Frame, draw call, memory and load budgets, judged in a quiet window. The anti-aliasing choice was measured on 10 views | `perf_budgets.json`, P2-478 (MetalFX at 0.77, worst 9.88 ms) |
| Sound engine base | One coordinate system with tests, streaming that costs the same across the map, a hook contract so scripts can drive the game | Scaling review verdict, `docs/GAME_HOOKS.md` |
| Honest status | An honest ceiling entry, restated on 25 Nov: "nothing is at it yet" | decisions.md "Honest ceiling" |
| Fast correction of process | Time-boxes of 90 minutes, lean check (a verifier is now about 1 minute to 25 minutes, was 65 to 110) | decisions.md 2026-12-01 "Lean check" |

Two more things that work and matter for the plan:

- **Where your own images sit, the game looks best.** The tunnel murals (`progress/2026-12-01_tunnel-car-light-after-day.jpg`), the shop rooms and the shutters read well. That is authored content, not code.
- **The crowd already reads at distance.** In `progress/2026-11-26_chandni-chowk-crossing-denser-life-p2-444.jpg` the people at 20 to 40 m look like a street. The fault is inside 5 m.

## 2. What we do wrong, ranked by cost to your goal

### 2.1 The vertical slice was never protected (the biggest cost)

A studio builds one small piece to final quality first: the vertical slice. Until it passes, nothing else is in production. We named the slice on 15 Nov (the golden street) and wrote the rule (GOLDEN STREET FIRST, 19 Nov). Then we did not hold it.

Where the work of the last week went (tasks created since 25 Nov, by area; sheet `tasks_since_1125_by_area.tsv`, a keyword sort, so read it as about right):

| Area | Created | Done | Still open |
|---|---|---|---|
| Cars | 56 | 31 | 24 |
| District prep for the other 81 zones | 45 | 34 | 11 |
| Whole map lane | 44 | 19 | 25 |
| People (MakeHuman, motion) | 43 | 18 | 23 |
| Main red, checkpoint and flake fixes | 32 | 27 | 4 |
| Other districts (PD-02, PD-07, ST-01) | 32 | 11 | 21 |
| **Golden street corridor** | **31** | **15** | **16** |
| The same district plan added twice, then skipped | 27 | 0 | 0 |
| Landmarks, flyovers, city at night (off the corridor) | 26 | 11 | 13 |
| Harness and tooling | 24 | 15 | 8 |
| Reels | 23 | 6 | 17 |
| Content pilot | 15 | 1 | 14 |
| Perf and scaling | 11 | 3 | 8 |

- Of the 217 tasks finished since 25 Nov, 15 were new golden corridor tasks and 5 were older ones (P2-163, 164, 307, 320, 321). That is 20, or 9 percent.
- Golden corridor tasks finished per day: 6 on 25 Nov, 3 on 26 Nov, 6 on 27 Nov, then none. The six on 27 Nov were mostly traffic bugs.
- The last shots of the ten golden views at dusk and night, in any checkout, are from 27 and 28 Nov (`harness/reports/shots/pd01_*_night.png`). The look-judge ran on the street once, on 25 Nov.

How the gate opened. On 25 Nov at 21:10 (UTC) the judge wrote its verdict: not final, 151 findings, 56 of them blockers (`harness/data/judge/PD-01/2026-11-25.json`, P2-165 partial). The orchestrator still put up a sign-off notice. At 21:41 you sent four faults from your walk (moat, fort at night, temple at night, the Chowk crossing). The orchestrator asked "sign off now or after the fixes" and you said "Sign off now". Earlier that day you had said: "How much time more till the sign off? ... we have to start working on other districts fast, man." A producer does not ask for a sign-off on a slice that its own judge has just failed and its director has just called fake. The question should not have been asked.

What followed in 48 hours:
- 25 Nov: the three-district plan (PD-02, PD-07, ST-01), added twice by mistake (P2-365 to P2-391, and again as P2-392 to P2-418, skipped).
- 26 Nov: the whole map lane (P2-468 on) and the reel system (23 tasks, P2-486 to P2-507).
- 27 Nov: FOUR LANES, then the DISTRICT PREP LANE (a fifth agent), and 45 zone study tasks. 142 tasks were created that day.
- PD-02 was built from the same kit in 10 builder hours. So we now have two streets at the same unfinished level, not one finished street.

The records disagree, which shows the gate lost its meaning: `decisions.md` line 11 says "Golden street: not signed yet (gate P2-165)". The same file has "2026-11-25: Golden street signed off by Anmol". P2-495 says "signed by the owner on 25 Nov". P2-165 is still partial. And today you say "goldern street is not there". Today's words are the true state.

Honest note on the owner's part. Many of the new lanes started from your own questions ("when are we going to start working on new districts", asked four times on 26 and 27 Nov; road studs, beacons, power lines, exhaust smoke, more cars). That is normal. Every game director asks for more. The producer's job is to answer "yes, after the slice, and here is what it costs the slice". The orchestrator answered "yes" each time. The rule "never wait for Anmol" plus "every note becomes a task" leaves nobody whose job is to say "not now".

### 2.2 Pipelines are built before one result is proven

Studio order: make one ugly-but-real example in the real scene, look at it, then build the pipeline for a hundred. Ours is the reverse.

- **People.** The plan (P2-697) is 25 tasks. Putting the new bodies on the street is step 10 (P2-709). On 28 Nov the order became P2-700 to P2-708, then beards, head items and the three leads, with the street swap "later" (decisions.md "MakeHuman scope"). Result after 4 days and 18 finished people tasks: 0 MakeHuman people on the golden street. The street still shows the old mannequins (critic 5.75, P2-674).
- Inside that lane each part is perfected alone. Skin: three rounds to put a cheek within 10 percent of a photo swatch (P2-704, P2-738, P2-762). Eyes: a five-colour dial with shares to three decimals (P2-705). All of it judged at 0.8 to 1.5 m on an empty pad. In a street the player sees a crowd at 5 to 30 m.
- **The dress tool** (P2-703) fitted clothes to all 17 bodies and 6 blends, with licence tests and a memory budget, before one dressed person had been looked at as a person. Its acceptance asked for "0 skin vertices more than 3 mm outside the garment". No line asked "does it read as cloth".
- **Walls and ground.** 222 of 266 kinds were made by code before one authored wall was tried (content audit). The content pilot, started on day 21, is the first real look test of a wall.
- **Zone studies.** 34 study and reference tasks are done for the other zones (P2-582 to P2-612). Their "delta lists" name kinds to build the current way. If the pilot changes how fronts are made, part of that is redone.
- **Reels.** 23 tasks were planned for a reel system. 4 of them are preflight checks, a critic agent with an exam and a release gate (P2-497 to P2-500), all ahead of the first cut that exists.

### 2.3 "Done" is measured on the wrong thing

- **Parts, not frames.** The critic scores one object on a test pad beside one photo. You look at frames. The content audit already showed this for walls. It is the same for people: every people shot in the album is a pad shot (`progress/2026-12-01_makehuman-crowd-with-hair-8-styles-p2-706.jpg`).
- **A score inside its noise is still a gate.** The 27 Nov review showed the critic moves by about 0.3 with no change. FAST BUILD made the score "recorded, not a gate", but only for owner fix tasks. On 1 Dec P2-762 ended partial because three rows scored 6.94 against 7.0 ("0.06 under 7.0") and a new follow-up was made.
- **Half of all outcomes are "partial".** On 1 Dec: 27 builder starts, 14 done, 12 partial (journal). Since 25 Nov, 39 partial records were written and 7 closed. 42 are open now. A status that lets a task stop without finishing makes sure nothing finishes.
- **The golden street's own definition of done is 17 rows of counts** (`GOLDEN_STREET.md` section 6: two-wheelers per 100 m, horns per minute) plus a judge bar of "every view 8 or more, no gap finding". Task work merges at 7.0. The frame is built from pieces at 5.7 (content audit). The gate asks for 8 with zero findings. It could never pass, so it was opened by hand.
- **No dailies.** A studio looks at the slice build every day, the same shots, side by side with yesterday. We have the fixed views and the tools. Nobody ran them for five days.
- **Budgets gate experiments.** The pilot's first shader task went three rounds (P2-744, P2-760, P2-761) on a 0.3 ms cost line that could not be measured at load 10 to 139, for a switch that is off by default. I read the result on disk: at 3 m the wall changes by about 7 of 255 on average, at 15 m by 3 (`.worktrees/lane2/harness/reports/shots/sets_pd01_front_3m_on.png` against `_off.png`). So three rounds went on cost before anyone asked whether the look had moved enough. On these shots it has not yet. The pieces and decals (P2-746 to P2-755) are where the pilot will show or fail.

### 2.4 Code used where studios author or source

The content audit covered walls and ground. The same habit is in every area:

| Thing | What we did | What a studio does | Evidence |
|---|---|---|---|
| Walls, shop fronts, ground | Drawn by shader on noise at run time | Scanned or painted texture sets, trim sheets, modular meshes, decals | Content audit, score 5.7 weighted |
| Clothes | The garment packs came with textures. We threw them away and painted each garment one flat colour with sine-wave folds, so one material could draw the whole crowd | Garment textures in an atlas or array, tinted per person | decisions.md 2026-12-01 (P2-703: "the crowd shader paints by" slot colour) and 2026-12-02 (P2-707 round 2: "the crowd drew cloth as one flat colour with sine folds") |
| Skin | Colour is a fitted ramp in the shader. Only a brightness detail comes from the skin packs: "no source colour reaches a person" | Authored skin albedo, tinted | decisions.md 2026-12-01 (P2-704) |
| Eyes | "The eye is procedural on the asset's UV" | An eye texture | decisions.md 2026-12-01 (P2-705) |
| Hair | Pack cards cut with a hard alpha edge, then the ragged ends patched in the shader. Long hair removed from the crowd | Authored hair cards with a soft edge | decisions.md 2026-12-01 (P2-762) |
| Wear and dirt | Soft noise masks, the same everywhere | Decals and worn texture variants | Process review 27 Nov (wear lowest in 38 of 64), P2-482 still todo |
| Trees | Code crowns of large cards | Authored tree meshes with a leaf atlas | P2-436, P2-479, both partial chain |
| The traffic e-rickshaw | Procedural model | A model file | decisions.md 2026-11-28 (P2-648) |
| Landmarks | Each one a hand-written program (the Red Fort is 14 files) | A modelled asset | Scaling review R3, R11 |

Why it happens. Four rules push the same way: "kits, data and shaders first" and "no photoreal textures" (`FIDELITY_BAR.md`), "normal maps are not used" (`STYLE_BIBLE.md`), no paid assets (15 Nov), and never ask the owner for Blender work (13 Nov). Each is reasonable alone. Together they leave code as the only tool, and agents are quick with code. Nobody was asked "is there a file for this" as a first step. The clothes case is the clearest: the files were in the pack, on disk, and were discarded for a draw-call reason without the look being checked.

Code is the right tool for placement, variety, counts, wires, sign text and light rigs. It is the wrong tool for a surface.

### 2.5 Every leftover becomes a task

Where the 413 tasks came from (sheet `tasks_since_1125_by_origin.tsv`, a keyword sort):

- About 250 came in planned batches that opened a new workstream after a "yes": cars 56, zone prep 45, map 44, people 43, districts 32 plus 27 duplicates, reels 23, pilot 15.
- 63 are follow-ups of an earlier task ("round 2", "part 3", "left over", "finish").
- 39 exist because a check went red or flaky.
- The rest are single owner complaints and verifier findings.

Chains, as they stand today (`task.mjs partials`): dents P2-336 to 465 to 467 to 485. Red Fort insides P2-364 to 422 to 428 to 742. Far rings P2-012 to 524 to 531 to 533. Boot P2-509 to 518 to 542. Hair P2-706 to 762 to 712. Every link is a new task with its own acceptance, PR and check.

The one-partial-per-lane limit exists and is always forced. P2-703, P2-704 and P2-706 each carry the note "partial over the lane limit (--force), lane main already had P2-012, P2-165, P2-364, P2-432, P2-435, P2-436, P2-509, P2-510, P2-517".

330 tasks are todo. 173 of them are older than 10 days. 51 are priority 1. A list like that is not a plan. It is a pile, and a pile cannot be finished.

### 2.6 Where the orchestrator's own checking failed

Plain list. Each is a miss by the orchestrator, not by a builder.

1. **The clothes.** The flat, puffed tee is in the album shot of P2-703 (`progress/2026-12-01_first-outfit-on-makehuman-bodies-tee-trousers-shoes-p2-703.jpg`) and in every sheet of P2-737, 704, 705 and 706 after it. Each summary says shots were "read". They were read for the line being checked (skin through cloth, cheek tone, brows, hair). Nobody asked the first question an art lead asks: does this person look right. You caught it on 2 Dec.
2. **The sign-off question** of 25 Nov (section 2.1).
3. **A deadlock nobody saw.** The good imported cars may not join street traffic until the golden gate passes (P2-345 and P2-454 depend on P2-165, and CAR LANE forbids touching the street's vehicle files). The gate cannot pass. So the best-looking assets we own are locked out of the street by the rule meant to protect it.
4. **Audit fixes were queued, not applied.** From the 27 Nov review: the 3-line template (P2-480), tripwires to warnings (P2-481) and the shared wear pass (P2-482) are all still todo. "Freeze the harness" was advice number 10. Since then: rules 302 to 314, `harness/bin` 198 to 214 files, test files 227 to 276, Godot test files 63 to 101, project rules 46 KB to 52.6 KB against a 15 KB target.
5. **The same plan added twice** (27 tasks, P2-392 to P2-418).
6. **Lane count.** Three builders ran when two were allowed (your note of 25 Nov 22:24). "20 background tasks are running. Something is so wrong" (26 Nov 23:09).
7. **Session size.** The log is 22 MB against the 15 MB rule today. It was 39 MB on 21 Nov.
8. **Estimates with no slip factor.** On 1 Dec at 21:02: crowd faces "around 2 to 3 Dec", from 11 tasks at 2.5 to 4 hours. That day every people task had needed two runs.
9. **Speed was read as tasks per day.** After FAST BUILD, 91 and 56 tasks closed on 27 and 28 Nov. It looked fast. Of those 147: 33 were zone paperwork, 23 cars, 19 red check fixes, 18 whole map. 6 were on the golden corridor: five traffic bugs and the anti-aliasing choice.

### 2.7 Where the harness costs more than it gives

- **It feeds itself.** 39 tasks since 25 Nov were made by its own checks going red or flaky. 27 of the 217 finished tasks (12 percent) were those fixes. Examples: a file one line over a 600 line cap (P2-627, P2-651), a shader "not registered" (P2-358, P2-632), the heavy lock deadlocking itself (P2-529). P2-704 failed its first round partly because `crowd_bodies.gd` was 630 lines.
- **Boilerplate acceptance.** Three template lines are added to every look task: "read against OWNER_EYE.md ... answer each rule" (in 156 open tasks), "pass the target frame comparison" (82), "random walk shots" (49). The 27 Nov review said to drop them. Tasks made on 1 Dec still carry them (P2-762).
- **Rules nobody can hold.** 314 rules: 132 enforced, 96 not enforced, 86 pending.
- **Mode churn.** 12 mode switches in 13 days (19 Nov to 1 Dec): golden first, light slot, one builder, car lane, fewer checks, two street builders, fast build, four lanes, prep lane, one builder, two lanes, lean check. Each is correct paperwork for your words. Together they mean the way of working never held for three days.
- **Size.** 233 scenario scripts, 377 test files, 21 worktrees, a 2.7 GB repo. On 1 Dec the full test run hit its 1,200 s limit under load (journal, P2-759).
- **Audits breed tasks.** This is the fifth Fable report in 12 days. The earlier four added about 40 tasks. This one is written to remove work: 11 new tasks against about 260 parked.

What the harness gives and must keep: a checked main, a second pair of eyes on look work, the parked list, the decision log, photos beside shots.

### 2.8 The machine

One M2 Pro with 16 GB runs two builders, their game windows, verifiers and your other apps. At 00:59 on 2 Dec the load averages were 11, 18 and 24 on 12 cores. Running beside the game: Docker, a virtual machine, a Shortcuts runner at 61 percent of a core, Spotlight indexing. Cost lines "not judged, loaded window" then turn into follow-up tasks (P2-744, 760, 761 on 1 Dec alone). The 21 Nov review already found "10 processes of another project".

## 3. The plan: one vertical slice, the teaser "Golden street walk and drive"

### 3.1 What a studio would do from here

1. Declare the slice and freeze everything else. Not slow it. Freeze it.
2. Define done as a shot list, not a score: 8 named shots, day and night.
3. Shoot the 8 shots today, as they are. One review makes one fault list per shot.
4. Work only those faults. "Dress to camera": what no shot sees is not worked.
5. Look at the same 8 shots every day.
6. Two review passes, then it ships. What is left goes on a "known, after teaser" list.

### 3.2 The shot list (the planner fixes exact poses)

All inside the corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km plus the Chowk mouth. Captured from the real game at play settings.

| # | Shot | Light | Based on view | Must show |
|---|---|---|---|---|
| 1 | Opening: across the forecourt to Lahori Gate, traffic crossing | Dusk | `pd01_to_lahori` | The fort lit, 3 or more vehicles moving |
| 2 | Walk: north along the market footpath, 20 m at eye height | Day | `pd01_market_fp_n` | Shop fronts, stalls, people passing at 4 m and beyond |
| 3 | Walk: from the crossing into the Chowk mouth | Day | `pd01_crossing_chowk` to `pd01_chowk_mouth_w` | The crowd at 5 to 30 m, rickshaws |
| 4 | Drive: chase camera south on Netaji Subhash Marg | Day | `pd01_south_drive` | The player car, 2 or 3 imported cars and autos round it |
| 5 | Drive by: a kerb camera, cars pass through the frame | Day or dusk | `pd01_fortside_to_market` | 2 or 3 cars driving through, the market behind |
| 6 | Night walk: the market footpath | Night | `pd01_market_fp_s` | Lit shop rooms, lamp pools on the ground, a few people |
| 7 | Night drive: through the crossing | Night | `pd01_south_drive` | Headlights, tail lamps, the fort wall floodlit |
| 8 | Close: from the Chowk east to the fort, hold for the title | Dusk | `pd01_chowk_to_fort` | The street as one picture |

Walk shots are an eye-height camera with no lead in frame, unless you choose the Bittu stretch item (section 3.7).

### 3.3 Definition of done, as a player would see it

For each shot, all of these, checked by reading the plate, not by a score:

1. Nothing in frame is a placeholder: no mannequin, no grey body, no bare box, no missing texture.
2. No person nearer than 4 m in a walk shot, and every person in frame wears clothes that read as cloth with a pattern or weave, has hair, and stands on the ground.
3. No two look-alikes side by side.
4. Every wall and ground surface inside 15 m of the camera shows relief and at least one sign of use (a stain, a poster, a crack, a cover, litter).
5. Cars sit on the road with a shadow under them, wheels turn, nothing slides or overlaps. At night their lamps are lit.
6. At night every light has a fitting, the road in the foreground is not black, and shops are lit from inside.
7. Something moves in every shot besides people and cars (leaves, a tarp, a flag, pigeons).
8. The shot's fault list from review 1 is cleared, or each row left is marked "known, after teaser" by you.

For the whole slice:
- The route can be walked and driven in the play build, start to end, with no crash and nothing a player would call broken.
- One quiet-window run prints the frame time on the route. It is reported to you. It does not block the teaser.
- You watch the cut and say yes in your own words. That closes P2-165. The judge is used to find faults, not to pass or fail.

### 3.4 The fixed cut list

37 tasks. 26 exist. 11 are new (marked NEW, described so the planner can add them). Nothing else is worked. Sheet: `harness/reports/audit_gamedev/slice_cut_list.tsv`.

**Group 0. Set up (orchestrator and one builder run, half a day)**

| Item | What | Done when |
|---|---|---|
| S0 (orchestrator) | Freeze: write the DEFERRED rows of 3.5, drop the P2-165 dependency from the car traffic task, put the slice list on the dashboard | `task.mjs status` shows the slice count, not 330 |
| NEW S1 | The 8 shots as cine shot data (schema from P2-487), and "before" plates of all 8 from main | 8 clips play. One contact sheet is on the dashboard |
| NEW S2 | Review 1: the look-judge, golden scope (packet from P2-429), reads the 8 plates beside the signed target frames and writes at most 8 faults per shot, in the order a viewer would notice them | One fault list per shot, in one file. This is the only fault list |

**Group A. The street (lane A)**

| Item | What | Done when (in the shots) |
|---|---|---|
| P2-745 (running) | Ground surface sets | Road and footpath in shots 2 and 4 show grain and joints. No cost gate |
| P2-746 | Old city trim sheet | Used by the pieces below |
| P2-747 to P2-750 | 21 facade pieces as baked meshes | Shop fronts in shots 2 and 6 have frame depth, shutter boxes, sills and a plinth |
| P2-751, P2-752 | 10 kerb, drain, cover and pit pieces | The kerb in shots 2, 4 and 5 has a worn edge and a gutter, covers on the ground |
| P2-753 | Decal atlases, wall and ground | Files exist, no game run |
| P2-754, P2-755 | Decals placed by recipe | Rule 4 of 3.3 holds in shots 2, 3 and 6 |
| P2-756 | The pilot block assembled behind the switch | Shots 2 and 6 can be shot old and new |
| NEW S3 | Owner A/B: shots 2 and 6, old beside new, on the dashboard. Replaces the judge packet P2-757 for now | You pick. Your words are recorded |
| NEW S4 | If you pick new: the pieces and decals on every front the 8 shots see inside 30 m | Shots 3, 5 and 8 pass rule 4 |
| P2-565 | Night road pools in the market foreground | Shot 6 foreground is not black |
| P2-562, cut down | Shop fronts by the hour, only the fronts in shots 6 and 7 | Open shops are lit from inside, shut ones have shutters down |
| P2-479 with P2-561, cut down | Corridor neem and arjun only, using your bark and leaf images. The India Gate cost line is dropped | Crowns in shots 2, 4 and 6 do not read as flat cards |
| P2-058, cut down | Small motion in the shots: tree sway, a tarp, the fort flag, forecourt pigeons | Rule 7 holds |
| P2-466 | Wire your shoes, hardware and tea stall room images | Seen in shot 2 |

**Group B. People (lane B first)**

| Item | What | Done when (in the shots) |
|---|---|---|
| P2-707 (round 2 in the working tree) | Western wear with the pack's own texture maps | Judged in the street at 5, 10 and 20 m, not on the pad |
| NEW S5 | First dressed bodies on the golden street now: P2-709 pulled forward and cut to PD-01, with a small old city looks table in place of the full P2-708 | The mannequins are gone from shots 2 and 3 |
| P2-714 | Men's kurta-pyjama and kurta over jeans (its wait on P2-713 removed) | Seen in shot 3 |
| P2-715 | Salwar kameez with dupatta, kurti | Seen in shot 3 |
| NEW S6 | The crowd at street distance: the middle and far levels at 8 to 40 m. Colour spread, silhouettes, no bald heads, no twins | Rules 2 and 3 hold in shots 2, 3 and 6 |
| P2-710, cut down | People cost measured once at the end. If over, fewer near people | A number is reported |

**Group C. Cars (lane B)**

| Item | What | Done when (in the shots) |
|---|---|---|
| P2-454, cut down | Dzire, Baleno and Ertiga join the golden street traffic and parked sets. Its waits on P2-165, P2-452 and P2-453 are removed | Shots 4 and 5 show them moving |
| P2-639 | Contact shadow under platform cars | Rule 5 holds |
| NEW S7 | Cars in the shots, day and night, one pass: lamps lit at night, paint not blown out, no slide, no overlap | Shots 4, 5 and 7 pass rule 5 |

**Group D. Capture and cut (lane B)**

| Item | What | Done when |
|---|---|---|
| NEW S8 | Daily sheet: the 8 shots re-shot from main each evening, beside yesterday's | On the dashboard every day of the slice |
| NEW S9 | Capture: plates of the 8 shots with the game's own sound (tool from P2-490) | 8 clips, day and night |
| P2-492, cut down | The wordmark end card only | One card |
| NEW S10 (takes in P2-491) | The cut: 30 to 45 s, straight cuts, the game's sound and one music bed, marked DRAFT | You have watched it |
| NEW S11 | Review 2 (the judge and you), then one fix batch of at most 15 rows. This is P2-308, capped | The rows are cleared or marked "after teaser" |
| P2-165, redefined | Final capture, final cut, the frame time note, your words | You say yes |

### 3.5 Frozen or parked (rows for DEFERRED.md, the orchestrator writes them)

One row per group, not per task. "Back when" for all: the teaser is out, then a planner REPLAN sizes what returns.

| # | What | Tasks | Why |
|---|---|---|---|
| 1 | Whole map lane | P2-474 to 476, 553 to 559, 567, 573, 579 to 581, 621, 633, 643, 662, 685, 692 | Not in any shot |
| 2 | District prep lane | P2-367, 369, 477, 605, 613 to 620 | The pilot may change how fronts are built. Studies wait for that |
| 3 | Other districts | P2-375 to 391, 572, 626, 668, 672 | A second street before the first is done |
| 4 | Reel system beyond capture and cut | P2-493 to 507 | You are the release gate for teaser 1. Checkers come after a first cut exists |
| 5 | Car platform leftovers | P2-345, 361, 424, 465, 467, 485, 519, 522, 526, 527, 530, 532, 535, 538, 539, 551, 564, 570, 571, 574, 644, 684 | Damage, small car rigs and more imports are not in the shots |
| 6 | People beyond the slice | P2-708 (full), 711, 712, 713, 716 to 720, 722 to 724. P2-721 is the stretch item | Leads, face units, saris, beards and accessories do not read at street distance |
| 7 | Landmarks and city night off the corridor | P2-364 and 422 (chain), 515, 516, 647, 675, 683, 688, 689, 694 | Not in any shot, unless review 1 names one in shot 1 |
| 8 | Perf and scaling chains | P2-012, 524, 531, 533, 509, 510, 518, 542, 517, 525, 534, 544, 736 | One quiet-window measure at the slice end. P2-517 comes back only if a stutter shows in shot 4 at play speed |
| 9 | Harness tooling | P2-423, 457, 459, 463, 536, 631 and the like | Frozen. Two deletions stay in (section 4, change 8) |
| 10 | Flake tasks | P2-421, 642, 726, 734, 739. P2-699 ends at its current run | Fewer lanes means fewer load flakes. Back only if one blocks a slice check |
| 11 | Old follow-ups and the corridor's surroundings | P2-088, 091, 092, 094, 101, 102, 116, 419, 434, 437 to 439, 443, 458, 482 | Wear comes from the decals. The rest is city wide or outside the shots, unless review 1 names it |
| 12 | Later phases | P3 to P14, 88 tasks | Untouched and hidden from the count |

Also: close P2-155 (blocked) as superseded. Its 11 passing kinds are merged and the other 4 went to P2-264. P2-166 (plan the map from the cost of one street) is the REPLAN that runs when the teaser is out.

### 3.6 The rule for your notes during the slice

Send notes any time, as now. Each gets one line back at once. What changes is what gets worked.

| Your note is about | What happens | Example from your own notes |
|---|---|---|
| The slice build is broken (crash, cannot walk or drive the route) | Fixed first, jumps the queue | "Play button still opens the Baleno" |
| Something visible in one of the 8 shots | Added to that shot's fault list. Worked in the next daily batch. No new task | "clothes looks so weird and dont feel poperly settled on body" |
| Something not in any shot | Parked. One line back: "parked, after teaser". One list, read together at the slice end | Road studs, beacons, power lines, flyover lamps, lights seen from 73 m up |
| A new feature, lane or mode | Parked the same way, with its cost in slice days so you can choose | "when are we going to start working on the new districts" |
| You say "stop the slice" | The slice stops. Your call always wins | |

Two limits keep it finite. The fix work per day is at most two builder runs per lane on fault rows. Each shot's list closes after review 2. Later notes on that shot go to "after teaser".

### 3.7 What you must decide (with the default if you say nothing)

| # | Decision | Default |
|---|---|---|
| 1 | **The freeze.** Only the 37 tasks run until the teaser is out. Lanes: street, and people then cars | On, from the next task boundary |
| 2 | **The two style lines.** "Normal maps are not used" and "no photoreal textures" block scanned surfaces. You see the A/B on shots 2 and 6 (item S3) and choose | The pilot stays behind its switch until you choose. If you do not, the teaser ships on today's walls plus decals |
| 3 | **Paid assets.** The content audit lists paid street kits (one is a New Delhi kit). Clothed crowd packs were not surveyed. The free MakeHuman clothes are hobby grade: 5 garments were thrown out in P2-707 for quality | No money. Free packs with their own textures |
| 4 | **The Mac.** Close Docker, the virtual machine and other heavy apps while lanes run, or accept about half the pace | Two lanes, heavy lock as now, cost numbers only in one quiet session at the end |
| 5 | **Walk shots.** An eye-height camera with no lead, or third person behind Bittu on a MakeHuman body (P2-721 and what it needs: about 2 more days) | Eye-height camera |
| 6 | **Saris in the teaser crowd.** P2-716 is the hardest garment and adds 1 to 2 days with risk | Parked. Salwar kameez, kurti and kurta carry the Delhi read |
| 7 | **The capture rule.** Plates are the real game at play settings, rendered at a higher resolution. No shot-only props, no people posed for one frame | That rule, written in REELS.md |

Also needed, in your words when you are ready: that the 25 Nov sign-off is replaced by the teaser sign-off, so the two records in `decisions.md` stop disagreeing.

### 3.8 Time, honestly

Measured pace on 1 Dec: about one builder run per lane hour, and 12 of 26 outcomes were partial.

| Group | Lane hours |
|---|---|
| 0. Set up, review 1 | 4 |
| A. Street: pilot remainder 20, extend 5, night 3, trees 3, motion 3, rooms 1 | 35 |
| B. People | 14 |
| C. Cars | 7 |
| D. Capture, cut, review 2, fix batch, final | 17 |
| Sum | 77 |
| With 30 percent for second rounds | About 100 |

- Two lanes at 12 running hours a day each: a little over 4 days of pure work. With two owner reviews, usage limits and a shared Mac: **7 to 10 days**.
- One lane: 10 to 14 days.
- This project's estimates have slipped about 2 times (the 21 Nov review promised a look task in 3 to 5 hours and it did not happen; the people estimate of 1 Dec counted one run per task on a day when every task took two). So tell people mid December.

Three risks, and the fallback for each:
- The pieces do not lift the walls enough. Fallback: the teaser leans on dusk and night (shots 1, 6, 7, 8), where light carries the frame and flat walls show least. That is shot choice, not faking.
- Clothes still fail near the camera. Fallback: rule 2 already keeps people at 4 m or more.
- Frame time on the route is over budget with everything on. Fallback: it is reported honestly with the teaser. The fix is the first work after it.

Honest ceiling for the teaser: a warm, busy, clearly Delhi street that reads as a polished stylised indie game. People will not hold a close-up. Day walls will be better than today but short of the reference frames.

## 4. Practice changes that stop the growth for good

Each row: the change, what it costs to do, what it removes. None is applied by this report.

| # | Change | Cost | What it removes |
|---|---|---|---|
| 1 | **One milestone at a time, with a fixed list.** Work outside the list is parked in group rows, not planned. The number you see is "slice tasks left", not 330 | An orchestrator rule and one mode line (SLICE LOCK). No code | The 12 parallel workstreams. Speed read as tasks per day |
| 2 | **Done is a frame.** A look task passes when its fault rows are gone in the named shot, an independent reader says "better, no new blocker" on a side by side, and nothing else. The critic score is advice on every task, not only owner fixes | Edit the look acceptance template. 1 small task | Partials at 6.94 against 7.0. The pad-only view of people and props |
| 3 | **No follow-up tasks. A punch list per milestone.** A leftover is a row on one list, sorted once at review 2 into fix, ship as is, or cut. "Partial" is no longer an end state for a look task | Use P2-308 as the list. No code | 63 follow-ups in a week, 42 open partials, chains four deep |
| 4 | **Tracer first.** A new content pipeline puts one real example in the real street, at play camera distance, in its first task. An independent reader looks at it before task 2 is planned | A planner rule. No code | 25-task plans where the visible result is step 10. Four days of people work with nobody on the street |
| 5 | **Source ladder.** For every asset class the plan writes one line: file first (owner image, pack, CC0 scan), baked offline second, run-time code last. Throwing away a source file needs a line in decisions.md that you will see | A planner and builder rule. No code | Flat colour clothes, ramp skin, noise walls |
| 6 | **Dailies.** The milestone's shots are re-shot from main every evening and put beside yesterday's on the dashboard. The orchestrator writes one line per shot: better, same or worse, and the worst thing still in frame | About 15 minutes of machine time a day. The tools exist (P2-487, P2-490) | Five days with nobody looking at the street. Faults that pass through five tasks |
| 7 | **The first-glance question.** Before any look task merges, the orchestrator reads one in-context shot and answers in the summary: "what would the owner wince at here". An empty answer needs a second reader | No code. One line in the summary format | The clothes miss |
| 8 | **Harness freeze, with two deletions.** Do P2-481 (tripwires become warnings). Remove the three boilerplate lines from the look template. Then nothing new in `harness/bin`, rules or checks until the teaser is out | 2 small tasks, about 3 hours | About 12 percent of finished tasks. Rounds lost to a 600 line cap |
| 9 | **A producer's answer to scope.** When a note adds scope, the reply is "yes, after the teaser, and doing it now would move the teaser by N days". Mode and lane changes happen only at a milestone end, unless you say "stop the slice" | An orchestrator rule in the inbox triage. No code | Four new lanes in two days. 12 mode switches in 13 days |
| 10 | **Budgets after the look.** Cost lines are measured once per milestone in a quiet window. A switch that is off by default has no cost gate | Edit the template | Chains like P2-744 to 760 to 761 |
| 11 | **Sign-offs are never offered early.** The orchestrator asks for a sign-off only when the milestone's own done list is met. If you want to move on before that, it is recorded as "moved on, not signed" | No code | The 25 Nov gate opening and the two records that disagree |
| 12 | **Estimates carry their history.** Every estimate given to you states lane hours and a date range, and the dashboard shows estimate against actual for the milestone | A line in the reply format. Later, one dashboard number | "3 to 4 Dec" answers that are stale the same night |
| 13 | **Fit the lanes to the Mac.** Two builders at most. Cost numbers only when nothing else is on the GPU. A fresh session at 15 MB, as the rule already says | None | "Not judged, loaded window" follow-ups. Killed runs |

What I would not change: one PR per task, the checked main and play copy, a second reader on look work, photos beside shots, the parked list, the decision log, the heavy lock, time-boxes, lean check.

## 5. What this audit did not do

- It ran no game, so every look statement is from shots on disk dated 25 Nov to 2 Dec.
- The area and origin counts are keyword sorts over task titles. The sheets are there to check them. The 9 percent figure could be 8 or 11. It is not 30.
- It did not survey paid or free clothed crowd packs. That is a 2 hour light task if you want option 3 of section 3.7 priced.
- It did not re-measure cost per piece for the pilot. The 100 lane hours rest on the content audit's piece rates and on one day's measured pace.
- It changed no rule, mode, task or design file. The freeze, the DEFERRED rows, the dependency edits and the redefinition of P2-165 are for the orchestrator to apply after your words.
