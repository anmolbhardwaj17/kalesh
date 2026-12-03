# Flow audit and world plan (2026-12-03, second Fable run)

Asked for by the owner on 3 Dec: "bro i want to run fable agent one more time for audit of this new flow we made to check if it is properly enforced or not and now eta? because i want ot build the world soona nd then work on refinfing these things, ofc we'll have a listof things and all for each area and make them now but later things should be proper based on minuite details each area or zone has, like exact building style and all, becasue otherwise i dont see the world living right now? but yeah run the fable agent for audit onces and understand my pov and then see how we shoould proceed, becasue i still dont think we are building our game in a way that games should be built, things are not proper in all aspects i really dont think production level games like watchdogs 2 are built like this"

What this run did. It read this morning's analysis, the 60 task plan made from it (`harness/state/plan_RP168.json`), today's decisions, the mode lines, the six new rule rows and the live backlog. It generated real briefs with `task.mjs brief` for P2-826, P2-835, P2-836 and P2-845 and read them. It read the asset intake code, the first Blender tool the Blender lane wrote today (in `.worktrees/blender`, read only), the journal's start and done lines, and the tile indexes of the whole map. It fetched three public pages on how open world cities are sequenced. Nothing in the game, the backlog, the rules or the builders' files was changed. This file is the only output.

Marks used below: "measured" is a number read from a file or the journal today. "read" is a web page fetched in this run or the last one. "my judgement" has no single source.

## 0. For the owner, one page

**Is the new flow enforced? Mostly it is written, not enforced.** I checked 20 points. 3 are enforced by something a tool or a task dependency does. 8 are words only. 9 do not exist yet, and 3 of those 9 are queued in the right order. The ones that matter:

1. The six new rules are in the rulebook, and the rulebook itself marks all six "not enforced", with no check behind any of them.
2. Builders of props and vehicles get the new rule in their brief. Builders of tools and street assembly do not: 23 of the 60 tasks, and that includes every task that puts the CP street together (front, ground, roofs, evening, dressing, life). The prop brief also still carries the old line "score 7.5, keep a wear recipe", a few lines under the new one.
3. Nothing stops a code built asset from being merged. The intake still accepts the source "code model". The new Blender tool labels its own output "code model", so the library cannot tell new from old.
4. The look-dev stage does not exist yet. It is the next task in the CP lane. No asset has been seen on it.
5. The first Blender asset is partly the old way in a new place. The bollard's game mesh is still the GDScript shape. Its detail mesh is made by a Python script that places pits, chips and scrapes with a noise function. It is better than shader noise, because it is baked once and can be looked at. It is not "modelled or scanned".
6. The people lane's round that merged today still draws folds in the crowd shader, on the day the rule against that was written, and it still gates on a 7.5 score.
7. No one independent looks at a new asset any more. The maker makes the sheet, the orchestrator reads it, then you. That is how the dark people got through.

Each has a small fix in section A. Eight small tasks, about two lane days in all.

**Where you are right.**

- **World first, then refine.** Yes. This is how production runs. Watch Dogs 2 laid the city out in grey blocks, swapped kits in neighbourhood by neighbourhood, and added detail "layer by layer", mostly in the last months (80.lv, read). Mafia 3 staggered its ten districts and let rough parts "sit for months" (80.lv, read). Studios call it horizontal passes: the whole world at one level, then the next level everywhere.
- **"I dont see the world living."** You are more right than the frames show. Measured today: 1,608 of the map's 2,000 tiles have zero buildings. That is 52 of 82 blocks with roads, ground and trees only. In 8 of 12 districts no block sits fully on built tiles. Moving traffic and walking people run in two zones of 320 and 400 m.
- **"Not how production games are built."** Right. We spent three weeks polishing 150 m with fault lists and score gates while 80 percent of the map had no buildings. A studio proves its quality on one small corner, then covers the whole world at a first level, then lifts it pass by pass. We never left the corner.
- **A list per area now, the fine details later.** Right. Studios keep exactly that: a world status sheet, one row per area, one column per pass.

**Where you are not right, or half right.**

- **The world pass still needs the trial, but it does not need to wait for it.** If we fill the map with today's code buildings, we repeat the 302 placeholder problem at fifty times the size. But buildings on every tile, traffic everywhere, people everywhere, roofs and the far view are systems. They do not depend on how a facade piece is made. They can start now, beside the trial.
- **"Exact building style per zone later."** Half. The exact details are later. The choice of style family per zone cannot be later, because kits are built per family. Watch Dogs 2 did its style research first (36 styles, 50 kits). The good news: we already have this. 171 zones are mapped to 26 building sets. They collapse into about 9 kit families. Four of them cover 100 of the 134 built up zones.
- **Watch Dogs 2 level across the whole map.** We can match the method. We cannot match the count: 9 kits against 50, three agents against a studio. So the honest bar is two bars. The whole map is right from a car, from the air and on foot at 10 m. Hero streets (the golden street, the CP circle, then mission places) hold at 3 m.
- **"We have Blender."** An agent does not sculpt like an artist. In our hands Blender means a script or a downloaded model. Our best looking things are the downloaded ones and your images. So the rule must be: find a real model first, script one only when none fits.
- **Soon.** The world at a good common level is weeks, not days. You will see it change every week, starting this week.

**What changes.**

1. Fix the eight enforcement gaps now (two lane days).
2. The CP trial and the Blender lane go on. Nothing is thrown away.
3. The Blender lane is reordered: things on every Delhi road first (lamps, poles and cables, signs, signals, bus stop, bins, railings, parked two-wheelers, three trees), then the four building families that cover most of the map. Stalls, carts, goods, carved pieces and fort pieces wait for the golden street's own refinement.
4. The people lane finishes three tasks, then becomes the world systems lane: buildings on every tile, traffic everywhere, people everywhere, the far view, cost.
5. One new sheet: every block against every pass. That is your list per area.
6. After the CP side by side, that lane finishes the golden street as the first area refinement, then rolls kits over the map.

**ETAs.** Working days are days the lanes run. Our estimates have slipped about 2 times before.

| What | Working days from today | If lanes run daily | How sure |
|---|---|---|---|
| First proof: three assets, old beside new, on the look-dev stage | 2 to 3 | 5 or 6 Dec | Fairly sure |
| CP trial, your side by side | 7 to 10 | 10 to 15 Dec | Medium to low |
| Blender street prop set (about 40 kinds). The common road set (14 kinds) comes first, by day 5 or 6 | 8 to 11 | 11 to 16 Dec | Medium to low |
| Golden street finished | 17 to 24 | I would say first half of January | Low |
| Whole map alive at a good common level | 25 to 35, two lanes on it | I would say end of January | Low |

Week 1 of the world pass already shows something: grey building masses on every tile and traffic moving on main roads outside the two zones.

You decide six things (section C.7). Each has a default, so nothing waits.

## A. Enforcement audit

### A.1 The table

State is one of: **Enforced** (a tool, test or dependency does it), **Written only** (a rule or a task line says it, nothing checks it), **Missing** (not built or not written).

| # | Rule or step | State | Evidence (measured today) | Fix |
|---|---|---|---|---|
| 1 | The six `lk_*` rows of `harness/data/rules.json` (look-dev first, wear in the asset, Blender makes and code places, crowd at 3 and 10 m, trial before golden, match the big games) | Written only | All six have `status: "not_enforced"`, `enforced_by: []`, `task: null` | Each row gets its check from rows 6 to 12 below as `enforced_by`. Fix E3, E4 |
| 2 | The rule reaches the builder of a prop or vehicle task | Enforced, but contradicted | Brief of P2-835 and P2-836: the `lk_pipeline` line is line 13 of 26. Line 23 of the same digest still says "Score each object ... 7.5 for every prop kind ... keep a wear recipe per kind". Line 1 says "keep a procedural placeholder". Line 14 says "library materials with ... a near detail layer" | Rewrite those three digest lines. Fix E1 |
| 3 | The rule reaches the builder of a tooling, system or content task | Missing | `lk_pipeline` is `for` look, area, landmark, prop, vehicle, audit, fix. The 60 tasks are 31 prop, 6 vehicle, 11 system, 9 tooling, 1 content, 1 owner, 1 planner. So 23 briefs have no pipeline line. Brief of P2-826 (wear from baked maps) and P2-845 (CP trial front): no line. The rule is only in each task's own text | Add system, tooling and content to the `for` list, or tag RP-168 tasks. Fix E1 |
| 4 | The rule reaches the verifier | Written only | The verifier brief of P2-826 differs from the builder's by two lines, neither about the pipeline. Under "light checks" most trial and Blender tasks get no verifier at all | Fix E5 |
| 5 | Someone independent looks at each new asset | Missing | This morning's analysis asked for an independent reader of every look-dev sheet. The plan replaced it with "read by the orchestrator and shown to the owner". The maker draws the sheet and the lane's own manager passes it | One Sonnet reader per batch of three sheets, 10 minutes, lists what differs from the photo at 3 and 10 m, no score. A row a player would notice blocks the lock. Fix E5 |
| 6 | The look-dev stage exists | Missing | P2-825 is todo, next in the CP lane behind P2-822. P2-823 was judged by "a 3 m shot beside the code one". P2-826 is judged by "a 3 m shot of each state" and has no dep on P2-825 | P2-825 starts the moment P2-822 reports. No asset is called approved before it has a sheet. Fix E4 |
| 7 | An approved asset must have a look-dev sheet | Missing | The library has no field for it. States today: 302 placeholder, 24 approved, 17 candidate | A `lookdev` record in the library entry (sheet path, date, lights). The intake refuses the state "approved" without it. Fix E4 |
| 8 | Base colour inside 30 to 240 sRGB | Missing, queued in order | P2-827 is todo, behind P2-825. The order is right | None. Keep the order |
| 9 | A code built look asset cannot be merged | Missing | `tools/assets/intake.mjs` usage: `--source cc0_library|ai_3d|owner_upload|code_model`. Library sources today: code_model 130, code_parametric 116, owner_upload 72, cc0_library 2, none 23. There are 51 kind scripts in `game/world/props/kinds/`. No test fails when a new one is added | A tripwire test: the list of kind scripts is frozen; a new one fails unless it is on a blockout list. The intake takes `code_model` only as blockout, never as approved. Fix E3 |
| 10 | The library can tell a Blender or sourced asset from a code one | Missing | `blender_bake.mjs` line 181 labels a recipe build `source: 'code_model'`, licence "own code (project)". `blender_bake_intake.mjs` says of CC-BY: "refused there until the intake learns one". So P2-850 (a CC-BY scooter) cannot enter the library today | New maker classes: `sourced_model` (CC0 or CC-BY with its page), `blender_model` (mesh made in Blender), `blender_bake` (Blender detail baked onto a code mesh). Fix E2 |
| 11 | No shader noise for wear, stains, dust or folds | Written only | P2-826 asks for a grep test on its own new scripts only. Nothing guards the game's shaders. Today, the day the rule was written, the P2-804 round 2 commit (merged after the plan commit) edited `crowd_body.gdshaderinc` for "waist drape and back folds", and P2-796 edited `lib_surface.gdshader` | A tripwire test: count the noise calls in the five look shaders (`lib_surface`, `crowd_body`, `road_b`, `wear_ground`, `vehicle_b`) against a ceiling file. The count may fall. It may rise only with a line and a reason in an exceptions file. Fix E3 |
| 12 | "Blender models, code only places" | Written only, and partly the old way under a new name | `bake_blender.py` header: it "takes the game model of a kind", which is the GDScript mesh, and bakes onto it. The albedo for a recipe is "the game mesh's own paint". `bake_recipes/bollard_striped.py` builds the detail mesh in numpy and places bug holes, seam breaks, chips and scrapes with a value noise function (`vnoise`, lines 51, 71, 135; a seeded random at line 112) | See A.2. Fix E2 and E6 |
| 13 | Source ladder: a real scan or model first, a script second | Written only | Stated in the plan's rules. Only 5 of the 36 Blender lane tasks name a sourced model (two-wheelers, e-rickshaw, bus, truck, plants). No task asks for a record of what was searched | An acceptance line on every Blender task: the search record (three libraries, what was found, why it was or was not used). Fix E6 |
| 14 | Three wear states, picked by area class | Missing, queued in order | P2-826 is todo | None. In order |
| 15 | Contact sets travel with the asset | Missing, queued in order | P2-847 is todo at position 34 | None. In order |
| 16 | The light is calibrated before assets are judged in it | Written only, order wrong | P2-831 (calibration) is position 13. The proof sheet you see first (P2-830) is position 12 and has no dep on it. The switch is off by default, so sheets drawn before it are in the uncalibrated light | P2-830 draws its proof sheet with `--light-cal=on` after P2-831, or redraws it. Add the dep. Delta M1 |
| 17 | Crowd judged at 3 and 10 m | Enforced | `harness/data/benches/people.json` `_bar`; the acceptance of P2-804 to P2-810 | None |
| 18 | No score gate on look work | Written only, and not true in the people lane | P2-804 went partial today on "crowd_man_a 6.5 at 3 and 10 m (bar 7.5)". P2-805, P2-809 and P2-810 still say "scores 7.5 or more". The mode ELEMENT BY ELEMENT FINISH is still on | Your call (C.7 item 2). Default: the people lane goes to light checks too |
| 19 | A new method is tried at CP before it touches the golden street | Enforced | P2-751 and P2-797 to P2-802 depend on P2-863. The light switch is off by default | None |
| 20 | Lanes and modes | Written only | The task tool knows the lanes main, map, reel, cars, prep. All 60 tasks have no lane. `task.mjs next --lane map` returns P2-823 only because its title contains "maps". 13 modes print as ON in every brief. The freeze "wins over every other mode line". THREE LANES "wins over the lane lines below". ELEMENT BY ELEMENT "wins over the freeze's cut list". The brief prints only the builder line of 19 Nov | Lanes cp-trial, blender and world in the tool, the open tasks tagged. One current mode block, the rest archived. Fix E7, E8 |

Count: 3 enforced (rows 2, 17, 19; row 2 is contradicted by its own digest). 8 written only (rows 1, 4, 11, 12, 13, 16, 18, 20). 9 missing (rows 3, 5, 6, 7, 9, 10 need a fix; rows 8, 14, 15 are queued in the right order). One more, outside the table: the agent files `builder.md` and `verifier.md` do not mention look-dev, Blender or the source ladder. E6 adds the lines to OWNER_EYE.md, which both agents read first.

### A.2 Is anything in the plan the old way under a new name?

Three things.

1. **The Blender path, as built today, is a script that bakes scripted detail onto the old code mesh.** That is honest progress for simple round or boxy things. A bollard is a lathe in any tool, and baked relief beats run time noise because it is made once and can be looked at before it is placed. But it is not what you asked for ("i dont want code where we are using code to make and build things"), and it is not what the studios do for a cart, a stall, a shop front, a tree or a rickshaw. For those, the shape itself is the fault, and a normal map on a box is still a box. The rule needs three plain lines:
   - The game mesh of anything that is not a lathe or a plain box is rebuilt in Blender (or sourced), not taken from the GDScript kind.
   - In a recipe, noise may shape relief smaller than about 5 mm (pits, grain, waviness). Where wear sits comes from the baked curvature, occlusion and position maps. Its colour comes from scans.
   - A sourced model beats a scripted one whenever one fits.
2. **CP trial life (P2-859) is a third hand made traffic zone.** It reuses the two zone method that is the reason the map is dead. It proves nothing we need. The world needs traffic that follows the player on the lane model by road class. The trial should be that system's first use (delta G1).
3. **"The old code kind stays as the fallback until the owner approves the new one."** This line is in about 30 tasks. It is sensible for a week. With no end date it is how 302 placeholders stay for good. Each step end should print one number: code kinds inside 30 m of the fixed views. It must fall.

### A.3 Do the 60 tasks follow the pipeline in the right order?

Mostly yes. Tools first (bake, look-dev stage, base colour check, credits), then pieces, then assembly, ground, roofs, evening, dressing, life, then you. Five faults:

| # | Fault | Fix |
|---|---|---|
| 1 | Light calibration comes after the proof sheet (row 16) | Delta M1 |
| 2 | The Blender lane is ordered by what stands on the golden street (stall tarps, carts, goods, a jaali screen, fort pieces), not by what stands on every Delhi road | Delta M2, W1 |
| 3 | No task covers the 80 percent of the map with no buildings, or traffic and people outside two zones | Section C |
| 4 | No style catalogue: which kit family each of the 171 zones gets | Delta N9 |
| 5 | No world status sheet: the list per area you asked for | Delta N10 |

### A.4 What drifts back first if nothing is enforced

In the order I expect it. My judgement, from what already happened today.

1. Script recipes with noise get called "Blender" (row 12). Already here on day one.
2. Shader fixes in the people lane (row 11). Merged today.
3. The orchestrator passes its own lanes' sheets with no outside reader (row 5).
4. Score gates return through the digest line and the people tasks (rows 2 and 18).
5. Assets are judged in a street shot because the stage is late (row 6).
6. Code kinds stay as "fallback" (A.2 item 3).
7. A new plan replaces this one before a step ends. This morning's analysis said "stop re-planning inside a step". This file is the fifth plan in four days. So it is a delta, not a new plan: the 60 tasks keep their ids, and nothing here stops a running builder.

### A.5 The eight enforcement fixes

Small, tooling, self checked. About two lane days in all. They go to the front of the Blender lane and the world lane, because every later asset passes through them.

```
[E1] Brief digest carries the pipeline to every task that makes or places a look asset
Scope: harness/data/brief_digest.json and its test. No game code.
Accept: 1. task.mjs brief P2-826 and P2-845 print the lk_pipeline line (builder and verifier)
        2. the score line reads "no score gate on trial, Blender and world tasks: a reader lists what differs";
           the placeholder line reads "code shapes are blockout only"; the digest stays under its byte cap
        3. the digest test covers one tooling, one system and one prop brief

[E2] Intake maker classes: sourced_model, blender_model, blender_bake; code_model is blockout only
Scope: tools/assets/intake_lib.mjs, intake.mjs, blender_bake.mjs, library_import.mjs and their tests.
Accept: 1. a CC-BY model with its page and a credits.json line passes; without the line it is refused (vitest)
        2. a recipe bake is recorded as blender_bake, a mesh built in Blender as blender_model (bake.json and library)
        3. code_model is accepted only with --blockout and can never reach the state approved (vitest)
        4. a count by maker class is printed by one command (the number the status sheet reads)

[E3] Two tripwires: frozen code kinds, and a noise ceiling in the look shaders
Scope: one vitest file and two small data files. No game code.
Accept: 1. a new file in game/world/props/kinds/ fails the test unless listed in blockout_kinds.json with a reason
        2. the count of noise calls in lib_surface, crowd_body, road_b, wear_ground and vehicle_b is held in a
           ceiling file; a higher count fails unless the line is in the exceptions file with a reason
        3. rules.json: lk_wear_built_into_the_asset and lk_blender_makes_code_places name these tests in
           enforced_by and turn to enforced; rules.mjs validate green

[E4] Look-dev lock: no approved asset without a sheet (rides on P2-825 and P2-827)
Scope: the library entry and the intake. Add to P2-827's acceptance, or a task right behind it.
Accept: 1. a library entry carries lookdev {sheet, date, lights, reader}; the intake refuses "approved" without it
        2. existing approved entries are listed as "approved before look-dev", not refused
        3. lk_lookdev_before_placing turns to enforced with this check

[E5] An independent reader for look-dev sheets
Scope: a rule line, a verifier brief line and the mode text. No code.
Accept: 1. every batch of up to three sheets is read by one Sonnet reader who did not make them: 10 minutes,
           a list of what differs from the photo at 3 and 10 m, no score
        2. a row "a player would notice at 3 m" (hero) or "at 10 m" (common level) blocks the lock; the rest
           goes on the asset's own list
        3. the reader's list sits beside the sheet in harness/reports/lookdev/<asset>/

[E6] Source ladder and mesh rule on every Blender task
Scope: task text only (task.mjs edit on the open Blender and kit tasks), BLENDER_TASKS.md, OWNER_EYE.md.
Accept: 1. each open Blender or kit task carries: "search record: three libraries searched, what was found,
           used or why not"
        2. each carries: "the game mesh is rebuilt in Blender or sourced unless the kind is a lathe or a plain
           box; noise in a recipe only for relief under 5 mm; where wear sits comes from the baked maps"
        3. the two lines are in OWNER_EYE.md "How assets are made"

[E7] Lanes in the task tool
Scope: harness/bin/partials.mjs LANES and its tests; tags on the open tasks.
Accept: 1. lanes cp-trial, blender and world exist; task.mjs next --lane blender returns the next Blender task
        2. every open task of RP-168 and of this delta carries its lane
        3. the lane test covers the three

[E8] One current mode block (orchestrator, with the owner's words)
Scope: the project rules "Modes" and decisions.md. Not a builder task.
Accept: 1. one block states what runs now; older mode lines move to the archive file
        2. no two lines each claim to win over all others
        3. the brief prints the current block's builder and check lines
```

## B. ETA

### B.1 The rates I used (measured, from the journal's start and done lines)

| Day | Runs ended | Done | Partial | Failed | Median run | Builder hours |
|---|---|---|---|---|---|---|
| 27 Nov | 75 | 53 | 19 | 3 | 0.92 h | 88 |
| 28 Nov | 97 | 96 | 0 | 1 | 0.63 h | 83 |
| 29 Nov | 4 | 4 | 0 | 0 | 1.08 h | 4 |
| 30 Nov | 0 | | | | | 0 |
| 1 Dec | 26 | 14 | 9 | 3 | 1.03 h | 28 |
| 2 Dec | 53 | 39 | 5 | 9 | 0.72 h | 42 |
| 3 Dec (to 18:30) | 17 | 9 | 5 | 3 | 0.63 h | 30 |

What I take from it:

- A run is about 0.8 h at the median and 1.05 h on average since 1 Dec. One in four takes more than 1.25 h.
- About 30 percent of runs since 1 Dec came back partial or failed. Today it was 8 of 17, and all of them were look tasks made the old way.
- A lane finishes 3 to 4 real tasks on a working day, once the orchestrator's check, the full test run before each merge and the shared heavy lock are counted. I plan on that.
- Not every day is a working day (29 and 30 Nov). Calendar dates below assume the lanes run daily. If they do not, add the gap.
- The Mac's load was 15 to 16 while I worked. Three lanes share two heavy slots.
- The plan's own "days" column says 15.5 days for the CP lane's 21 tasks. That column counts a task as most of a day. The journal says a lane does three or four. I use the journal.

No rate exists yet for the thing that matters most: hours per piece through the Blender path. P2-830 prints the first one. Every number below that depends on it is marked.

### B.2 The four ETAs

**(1) CP trial to your side by side: 7 to 10 working days. Medium to low confidence.**

- 27 tasks stand between today and P2-861: 19 in the CP lane and 8 in the Blender lane (P2-823, P2-826, P2-830, then P2-835, P2-842, P2-844, P2-846 and P2-848, which feed the dressing).
- The longest chain is 11 tasks deep: P2-823, P2-826, P2-830, P2-836, P2-841, P2-843, P2-845, P2-849, P2-857, P2-859, P2-861. A chain cannot go faster than one task after another, so 3 to 4 days at the very best.
- 19 CP lane tasks at 3 to 4 a day is 5 to 6 days. With 30 percent redone it is 7 to 9. The Blender lane's 8 run beside them and do not set the date. I give 7 to 10.
- What moves it: the kit pieces are modelled by script and that rate is unmeasured (four kit tasks). If a Tuscan column takes two rounds, add two days.
- The first thing you see is earlier. The proof sheet (P2-830) needs P2-823 (committed today), P2-826 and P2-825. That is 2 to 3 working days.

**(2) The Blender street prop set: 8 to 11 working days. Medium to low confidence.**

- The set is 18 tasks, about 40 kinds: bollards and barricades, pole, cables and boxes, lamps, bus stop, bin and booth, two-wheelers, signals and signs, railings, boards, carts, two tarp tasks, three tree and plant tasks, goods, carved pieces.
- They start after P2-830, so after day 2 or 3. 18 tasks at 3 to 4 a day with 30 percent redone is 6 to 8 days.
- With the reorder in section C, the 14 kinds that stand on every road land first, by day 5 or 6. The golden street's own pieces (tarps, carts, goods, carved) move behind the building kits, so the whole set as listed finishes later than day 11, on purpose.
- What moves it: trees grown by script and the carved pieces are the two I trust least.

**(3) The golden street finished: 17 to 24 working days. Low confidence. I would say the first half of January.**

- After your yes on the side by side (day 7 to 10), the street needs: the old city pieces (5 Blender tasks, made in parallel before that day), the kit laid on the corridor, the 7 held ground tasks rewritten for the new method, the furniture swap, roofs, evening, the landmark edges (4 Blender tasks), the cost pass and your walk. About 30 to 35 tasks across two lanes: 10 to 14 working days.
- This morning's analysis said 19 to 22 days by going straight to the Chowk mouth. The trial adds about a week. The Blender lane running beside it gives most of that back.
- If the people look rounds pause (C.7 item 2), the people on the street stay as they are today, at 6.5 on the old score at 3 and 10 m, until the street's refinement. That is the one thing this plan makes later.

**(4) The whole map alive at a good common level: 25 to 35 working days with two lanes on it. Low confidence. I would say the end of January.**

The work, counted in tasks of one builder run:

| Block | Tasks | Basis |
|---|---|---|
| Buildings on the 1,608 empty tiles: the bake reads the final map, footprints beyond the pilot, plain masses by family | 8 to 10 | P2-213, P2-579, P2-580, P2-475 exist as tasks; PD-02 fronts took 2.8 h a zone by hand, this is by rule |
| Style catalogue and world status sheet | 4 | Light work; district references exist for 12 districts |
| Seven more building family kits at common level, 4 tasks each (references and sizes, pieces part 1, pieces part 2, a 40 m test front) | 28 | Unmeasured. The CP kit (5 tasks) and the old city pieces (5 tasks) are already in the 60 |
| The kit recipe at map scale: pieces along every building edge by zone family, far versions | 6 to 8 | The recipe system exists and works in the pilot |
| Roof kit by rule on every building, roof surfaces, colour variety per building | 4 | Analysis 4.5: 3 days |
| The common road set placed by road class on the frame tiles | 5 | Frame tiles have no placement layers today (DEFERRED row "Frame tiles without the placement layers pass") |
| Trees swapped to the grown species | 2 | |
| Traffic everywhere: a ring round the player on the lane model by road class, signals on main roads, parked rows by rule, far cars as lights | 8 to 10 | The frame has 15,073 lane pieces already baked. P2-161 built the zone system in 2.8 h |
| People everywhere: walkers on footpaths by area class round the player, with the cost levers of P2-824 | 6 to 8 | People cost is over its line today (0.75 to 2.07 ms against 0.6) |
| Light and air on the whole map: sky visibility per tile, haze with height, evening windows, far lights | 6 | Analysis 4.4 |
| Far view: far ring fix, shells and skyline, landmark stand-ins, river, Ridge forest, backdrop | 8 to 10 | P2-692, P2-553, P2-554, P2-476, P2-555, P2-557, P2-558, P2-039 exist |
| Cost pass: fly and 200 km/h with buildings everywhere | 6 to 8 | The golden street is at 9 to 11.2 ms of GPU against a 12 ms line |
| Common level check per district, 12 districts, and one fix round | 18 | |
| **Sum** | **109 to 121** | With 30 percent redone: 140 to 160 runs |

At 3 to 4 tasks a lane a day that is 35 to 53 lane days. With two lanes on it: 18 to 27 working days if nothing slips. I add a third for the unmeasured parts and give 25 to 35.

What would make it wrong:

- The kit rate by script. 28 of the tasks rest on it. If a family kit takes 8 runs and not 4, add 6 to 8 days.
- Frame cost. Buildings, traffic and people on every tile may not fit the line on this Mac. Then the common level gets thinner (fewer people, simpler far kits), not later.
- A third lane. If the CP lane joins the world pass after the golden street, the tail shortens by about a week.

A weekly ladder, so you can see whether it is on track:

| Week | You see |
|---|---|
| 1 (to about 10 Dec) | The proof sheet. Grey building masses on every tile, so every district has a skyline. Traffic moving on main roads outside the two zones. The style catalogue and the status sheet |
| 2 (to about 17 Dec) | The CP side by side. The common road set made. The roof kit on the pilot |
| 3 and 4 | The first four family kits on the map (old city, midrise, office, quarters: 100 of 134 built up zones). People on footpaths everywhere. The golden street's refinement |
| 5 and 6 | The other kits (walls and bungalows, towers and malls, self built brick, heritage walls). Evening and far view. Cost pass |
| 7 | District checks, one fix round, your fly and drive |

## C. The plan

### C.1 How a studio would sequence it from here, and where that fits you

| Studio step | Source | Where we are | What it means now |
|---|---|---|---|
| Whole world laid out in grey | 80.lv Hughes on Watch Dogs 2 (read): planned on a 2D map, blocked out in grey. 80.lv Cheever on Mafia 3 (read): layout first, proven in 3D | Done for roads and ground on all 2,000 tiles. Not done for buildings on 1,608 of them | Finish the grey world first: masses on every tile. It is cheap and it is the base of everything else |
| One small slice to prove the bar and measure the cost | "Beautiful corner" (read, last run). A vertical slice is one area at shippable quality; a horizontal slice is the whole game at rough quality (Tim Cain, from a search summary, the page itself did not load) | The CP trial, running | Keep it. Keep it small. It is a test, not the product |
| Style research, then kits per style | Watch Dogs 2: 36 styles, 50 kits (Vice, read last run). Kits chosen "with memory budgets in mind" (80.lv, read) | 26 building sets and 22 archetypes written. No authored kit | Collapse to 9 families now. Make kits in order of how much map each covers |
| Kits replace grey, area by area | "replaced their greybox layouts with the appropriate kits" (80.lv Hughes, read) | The recipe system that lays pieces on building edges exists and works | The swap is data: family by zone. Code pieces stand in as blockout until a family's kit lands |
| Roads carry props by rule | Road splines with procedural bins, lights, decals (80.lv Hughes, read) | Works in the pilot. Frame tiles have no placement layers | Run the layers pass on the frame |
| Life placed by system | Watch Dogs 2 crowd rules; Spider-Man placed traffic and people per block (read, last run) | Two hand made zones | A ring round the player, by road class and area class |
| Districts staggered, each lifted pass by pass | "we staggered production for each of the 10 districts"; "Parts of that proxy can sit for months" (80.lv Cheever, read) | 82 blocks, all at state "blockout" | The status sheet. Refinement in mission order |
| Detail last | "layer by layer", usually in the last months (80.lv Hughes, read) | We did it first, on 150 m | Hand dressing belongs to the refinement pass of each area |

I did not find a public page that says "the whole map is blocked out before any art pass" in so many words. The sources support it indirectly. I state that, not more.

### C.2 What "good common level" means (the checklist)

Judged per district in four kinds of view: from the air at 70 m, from a car at 1.4 m, on foot at 10 m, and the same drive in the lit evening. Not at 3 m. A district is at common level when every line is yes.

1. Every tile has buildings from its zone's family kit. No grey box, no bare plot, no flat single tone roof.
2. Fronts have depth: dark openings, sills or chhajja, a shop band at ground level where the area has shops, a foot where the wall meets the footpath, a broken roofline.
3. Roofs carry tanks, stair heads and clutter by rule. Three roof surfaces. Wall colour varies per building.
4. Roads have their surface, markings, kerb, footpath and the right divider for their class.
5. The common road set stands by rule: lamps, poles with cables, signs and signals, bus stops on bus roads, bins, barricades at junctions. Trees by the district's species list.
6. Parked vehicles by rule. Moving traffic on every road class at a believable density by hour. Signals work on main roads.
7. People walk the footpaths at the area's density. Fewer at night.
8. Evening: lit windows by share, light from shops, street lamps, headlights, far points of light.
9. Air: haze with height, dark lanes between buildings, the far ring and skyline, the river, the Ridge green.
10. Every asset in view came through the pipeline: sourced or made in Blender, a look-dev sheet, a wear state picked by the area class, its contact set.
11. The frame holds its line in a fly over and a 100 km/h drive. Nothing pops inside 150 m.
12. The district has its row on the status sheet and its refinement list: what is generic today and what becomes exact later.

### C.3 What each area's later refinement pass contains

The pass that turns a common level block into a place. In mission order (ZONE_BATCHES.md "Batches in build order"), the golden street first.

1. The zone study: blueprint, facts, dated photos, fixed views (done for some zones already).
2. The exact style: at most 6 new pieces for that zone on top of its family kit (its windows, balconies, colours, shop trades).
3. Signs with the zone's real scripts and trades.
4. The anchor and the landmarks, made by hand.
5. A hand dressing pass: stalls, goods, wires, posters, decals with a cause.
6. Life by data: where crowds gather, the trades, the schedule, special vehicles.
7. A lighting pass by the hour, with night signs.
8. Your check on the frame at 3 m, one punch round.
9. What its missions need (interiors, sets).

Cost. The signed estimate was 7.7 to 12.9 builder hours a walk zone in a batch. The common level already gives the fronts, the ground and the base life (about 4 to 5 of those hours). So a refinement pass is about 4 to 8 hours a zone. My judgement until the golden street measures it.

### C.4 The nine kit families

From `harness/data/zones.json` `districtZones` (171 zones, measured). 37 are open land (river, rail, parks, Ridge, open ground) and need no building kit.

| # | Family | Zones | Building sets it covers | State |
|---|---|---|---|---|
| K1 | Old city shop house | 27 with K8 | old_city_bazaar, old_city_lanes | Pieces in the 60: P2-862, P2-864, P2-865, P2-866 |
| K2 | Mixed and commercial midrise: concrete frame, plaster, shops below, flats or offices above | 33 with K7 | commercial_midrise, mixed_midrise, hotel_strip, government_colony_market, hospital_campus | New |
| K3 | Office slab | 25 | institutional_offices, central_vista_offices, transit | New |
| K4 | Government flats and quarters, 2 to 4 storeys | 15 | government_quarters | New |
| K5 | Compound wall, gate and bungalow | 16 | lutyens_government, lutyens_bungalow, princely_houses, walled_compounds, ceremonial_avenue | New. Mostly walls, gates and trees |
| K6 | Colonial colonnade | 3 | colonial_cbd | The CP trial kit, P2-836 to P2-843 |
| K7 | Glass tower and mall | inside K2's count | commercial_midrise in Gurugram and Aerocity | New, later |
| K8 | Self built brick, 3 to 4 floors | inside K1's count | urban_village, basti | New, later |
| K9 | Heritage wall and ruin | 15 | heritage_fort_precinct, ruins_park | New, later. Landmarks stay hand work |

K1 to K4 cover 100 of the 134 built up zones. They come first. A common level kit is about 8 pieces: ground floor shop bay, ground floor plain bay, upper window bay, balcony bay, corner, parapet, a roof room, a gate or entry.

### C.5 The lanes from here

| Lane | Now | Next | After the CP side by side |
|---|---|---|---|
| **cp-trial** (`.worktrees/lane2`) | P2-822, then P2-825 at once (everything waits on the stage) | The trial as planned, with life taken from the world traffic system (delta G1) and the roof kit made for the whole map (delta G2) | The golden street's refinement (P2-863 plans it). Then kit rollout over the map |
| **blender** (`.worktrees/blender`) | P2-823, E2, P2-826, P2-830 | The common road set (delta M2), then the old city pieces, then kits K2, K3, K4, K5 | K7, K8, K9. Then the golden street's own pieces (tarps, carts, goods, carved, fort) |
| **world** (main checkout; today the people lane) | P2-824 (running), P2-832, P2-838, P2-805. Then E3 and E7 | Buildings on every tile, traffic everywhere, people everywhere | Light and air, far view, cost pass, district checks |

N9, N10 and W1 are data and doc work with no heavy lock. They can run now, beside the three lanes.

### C.6 The task list delta

Ids starting N, W or E are new. The planner writes them with `add-json` when the orchestrator applies this. Everything else is an existing id.

**Add (enforcement).** E1 to E8, section A.5.

**Add (world).**

| Id | Title | Lane | Deps | One line |
|---|---|---|---|---|
| N9 | District style catalogue: 171 zones to 9 kit families | light slot | none | Per family: dated photos, a size sheet, the 8 piece list, colours, roof type. Per zone: its family. Written as data the recipe reads |
| N10 | World status sheet: 82 blocks against the 12 common level lines | light slot | none | Built from data (tile indexes, library, zones), not typed. This is the list per area. Shown on the dashboard |
| W1 | Common road set as data: the 14 kinds on every Delhi road, by road class | light slot | none | Lamp, pole, cables, box, bollard, cone, barricade, signal, sign post, road sign, bus stop, bin, railing, median fence: which road class gets which, at what spacing. W7 reads it. It also sets the order of M2 |
| W2 | Kit recipe at map scale: the family of a zone picks the pieces on every building edge | world | N9, P2-475 | Code pieces stand in for a family whose kit is not made. The swap is one data row |
| W3 | Family kit K2 midrise: references and sizes; pieces part 1; pieces part 2; a 40 m test front on a Daryaganj block | blender | P2-830, N9 | 4 tasks. Look-dev sheet per piece, independent reader, hours per piece printed |
| W4 | Family kit K3 office slab (4 tasks, test front at ITO) | blender | W3 | Same shape |
| W5 | Family kit K4 government flats (4 tasks) | blender | W4 | Same shape |
| W6 | Family kit K5 wall, gate and bungalow (4 tasks) | blender | W5 | Same shape |
| W7 | Road set by road class on the frame tiles (the placement layers pass on the frame) | world | W1's kinds made, P2-475 | One bake at the end |
| W8 | Traffic ring 1: lane followers round the player on the lane model, density by road class | world | P2-824 | First proof site: the CP arc (takes P2-859's place). Then one frame district |
| W9 | Traffic ring 2: signals on main roads outside the zones, parked rows by rule, far cars as two lights | world | W8 | |
| W10 | People ring: walkers on footpaths by area class round the player | world | P2-824, W8 | Uses the cost levers P2-824 names. Judged at 10 m |
| W11 | Roofs by rule on every building of the map, with far versions | world | P2-851, P2-853 | The roof kit is made once (G2) |
| W12 | Light and air on the whole map: sky visibility per tile, evening windows by share, far lights | world | P2-833, your yes on the calibrated light | |
| W13 | Cost pass for the common level: fly and 200 km/h with buildings, traffic and people on | world | W2, W8, W10 | In a quiet window. Sets what the common level can afford |
| W14 | Common level check, one task per district (12) | world | W2 to W12 | Fly, drive, three 10 m views, day and evening, the 12 lines answered. One sheet per district for you |
| W15 | Plan the refinement order from the measured rates | planner | W14, P2-863 | Golden street first, then mission order |

**Move earlier.**

| Id | What | Why |
|---|---|---|
| M1: P2-831 | Light calibration before P2-830's proof sheet (add the dep, or the sheet is redrawn with the switch on) | Row 16 |
| M2: P2-842, P2-837, P2-840, P2-852, P2-846, P2-848, P2-835, P2-867, P2-850, P2-844, P2-854 | Lamps, pole, cables, signals and signs, bus stop, bin and booth, bollards, railings, two-wheelers, trees: first in the Blender lane after P2-830, in this order | They stand on every road of the map |
| P2-213, P2-579, P2-580, P2-475 | The bake reads the final map; buildings beyond the pilot, parts 1 and 2; plain masses on the frame. Out of the parked list into the world lane, now | 1,608 tiles have no buildings. Nothing else makes the map read as a city |
| P2-692, P2-553, P2-554, then P2-476, P2-555, P2-557, P2-558, P2-039 | Far ring fix, composite at speed, far rings, landmark stand-ins, river, Ridge, backdrop. World lane, after the masses | The air view and the long view |
| P3-025 | Traffic in the city 1. Replaced by W8 and W9, cut smaller and pulled into P2 | Life is the owner's first complaint |
| P2-862, P2-864, P2-865, P2-866 | Old city pieces: right after the road set, before K2 | They serve K1 and the golden street |

**Wait (move later, to the golden street's refinement).**

| Id | What |
|---|---|
| P2-858, P2-860 | Stall tarps |
| P2-856 | Carts |
| P2-868 | Boards and the subway entry |
| P2-876, P2-877 | Goods, carved and cast pieces |
| P2-878 to P2-881 | Lal Mandir spires, Red Fort pieces, fort kit |
| P2-873 | Two-wheeler riders (after W8) |
| P2-806, P2-807, P2-808, P2-714, P2-809, P2-810 | People look rounds (default of C.7 item 2). They come back with the golden street's refinement |
| P2-751, P2-797 to P2-802 | Golden ground. Already held on P2-863. No change |

**Merge.**

| Id | Into | Why |
|---|---|---|
| G1: P2-859 CP trial life | W8 | The trial's traffic and walkers come from the ring system, not a third hand made zone. P2-861 then depends on W8 |
| G2: P2-851, P2-853 | Keep both ids, change the scope line | The roof kit and roof surfaces are made for the whole map and proven on the trial block. W11 lays them everywhere |

**Drop.** None. Nothing from the CP trial or the Blender lane is thrown away. P2-859 is skipped as merged into W8.

**Unpark in DEFERRED.md** (the orchestrator, with your words of today): the rows "Whole map lane and the far city" (parked 2 Dec), "Traffic, people, plots, street dressing and shop fronts outside the pilot tile set", "Frame tiles without the placement layers pass", and the buildings part of "District prep lane and zone studies". The zone studies themselves stay parked until refinement.

The first world tasks, written out so they can start this week:

```
[P2-475, rescoped] Plain building masses on every frame tile, by the zone's family
Scope: the 1,608 frame tiles. Masses only: footprint, height by family, a flat roof. No kit pieces yet.
Accept: 1. the frame index reports buildings on every tile whose zone is built up (count printed; today 0)
        2. three air views at 70 m (Laxmi Nagar, Cyber City, Hauz Khas), before beside after: a skyline in each
        3. stream_far_200 green; frame cost printed with the load (not a gate)
        4. the world status sheet (N10) shows the column filled

[W8] Traffic ring 1: lane followers round the player on the lane model, density by road class
Scope: game/ai only, on the existing traffic core. Outside the two golden zones. Behind --traffic-ring=on
       until the cost pass.
Accept: 1. at the CP arc and at one frame main road: 5 to 20 moving vehicles in view by day (counts printed)
        2. agents appear and leave out of the player's sight; none stands in a junction for 60 s (scenario, twice)
        3. cost printed at both sites with the load; the golden zones are unchanged (golden_pd01_life green)
        4. P2-861's side by side uses this for the trial street

[N9] District style catalogue: 171 zones to 9 kit families
Scope: data and docs only. harness/data/areas/families.json and one sheet per family. No game run.
Accept: 1. every built up zone has exactly one family; the count per family is printed (K1 to K9)
        2. each family sheet has at least 8 dated Delhi photos with licences, a size sheet, its 8 piece list,
           its colours and its roof type
        3. a test checks that every districtZones set maps to a family or to "open"
```

### C.7 What you decide (the default applies if you say nothing)

| # | Decision | Default |
|---|---|---|
| 1 | The freeze of 2 Dec parked the whole map lane ("a whole map at an unfinished level is what the freeze stops"). Today you ask for the world soon. Is the freeze narrowed to: the golden street is the first refinement, and the world pass runs beside it? | Yes, on your words of today. The orchestrator records them and rewrites the mode block (E8) |
| 2 | The people look rounds pause after P2-832, P2-838 and P2-805, and that lane becomes the world lane. People stay as they look today until the golden street's refinement | Pause. If you want people first, the world pass starts about 6 working days later |
| 3 | Two bars: the whole map at 10 m, from a car and from the air; hero streets at 3 m | Yes |
| 4 | The nine kit families of C.4, K1 to K4 first | Yes |
| 5 | Code pieces stand in as blockout on the map until each family's kit lands, and the status sheet shows which | Yes. Otherwise the map stays empty for three more weeks |
| 6 | The frame line (12 ms today) is looked at again after the cost pass W13, with numbers | Yes. Not before |

### C.8 Rules for this delta

1. The 60 tasks keep their ids. Running builders are not stopped. The delta is applied at task boundaries.
2. No new plan before the CP side by side, unless you say stop. Changes go into this delta's tables.
3. Each step end prints four numbers: assets locked on the look-dev stage, code kinds inside 30 m of the fixed views, tiles with buildings, districts at common level. Progress is those four, not tasks closed.
4. A world task never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth) before P2-863.
5. Models as now: builders on Opus, readers and small mechanical work on Sonnet.

## D. Limits of this audit

- I read briefs, code and data. I ran no game and shot no frame. The claim "1,608 tiles have no buildings" is from the tile indexes, not from a view.
- The Blender tool is mid task in another worktree. I read it at commit af273bbb2. It may have changed since.
- The run rates include many small punch rows on 27, 28 Nov and 2 Dec. That is why I plan on 3 to 4 tasks a lane a day and not on the raw counts.
- No Blender rate per piece exists yet. Everything that rests on it (the kits, most of ETA 4) is low confidence.
- The studio order in C.1 rests on three pages fetched today and on the last run's sources. Team sizes and schedules for Watch Dogs 2 were not found. The Tim Cain lines come from a search summary; the page did not load.
- The split into 9 families is my grouping of the 26 building sets. N9 checks it against photos.
- No task was added, moved or skipped. No rule or mode was changed. Section C.6 is for the orchestrator to apply.
