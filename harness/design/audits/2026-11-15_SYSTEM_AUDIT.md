# Kalesh system audit

Written 2026-11-15 for Anmol, by an agent that built none of this. Task P2-122.
Scope: the whole build system. Rules, agents, backlog, checks, map pipeline, look, props, reels, machine use, and how we talk to you.
Nothing in the system was changed. This file is the only output.

## Summary in 10 lines

1. **Verdict on the system.** Half of it works and half is broken. The building half works well: map, lanes, tests, pull requests. The judging half is broken: nothing in the system can see what you see, so you became the quality check.
2. **Verdict on direction.** The skeleton is right and should stay. A city from map data, kits per area and props placed by rules along roads is how Watch Dogs 2 itself was built. Three things at the foundation are wrong and no amount of rules will fix them (lines 3 to 5).
3. **Biggest problem 1: no real assets.** Street props are boxes written in code. The municipal bins are two boxes and a ball (`game/world/plots/plot_kit.gd:391`). A validator can score a box 3.5. It cannot turn a box into a bin. The game needs real meshes from a library, with an intake check.
4. **Biggest problem 2: no picture to aim at, and no honest judge.** The Watch Dogs 2 bar is a sentence in a file. There is not one Watch Dogs 2 or GTA V frame in the repo. Scores are given by the builder that made the thing, or by a cheap checker limited to 6 images. India Gate got "about 7". You found fake water, zigzag bushes and cloned trees three hours later.
5. **Biggest problem 3: wide before deep.** 20 km2 sits at 4 to 7 out of 10 everywhere and nothing is finished anywhere. 13 of the 51 finished Phase 2 tasks say "partial merge" in their own summary. Big studios finish one street first, then copy the recipe.
6. **Why you repeat yourself.** Your note becomes a paragraph in a file and a ticket. It does not become a check that runs by itself. The agent files that builders and checkers load were last edited on day 1 and do not mention OWNER_EYE, the Watch Dogs 2 bar or the prop validator. The rules reach a worker only if the orchestrator remembers to paste them.
7. **Can this reach Watch Dogs 2 or GTA V?** Not across 68 km2. No team of one person plus agents can. GTA V took over 1,000 people and 250,000 reference photos. A small part of Delhi that holds up next to a Watch Dogs 2 street at a glance is realistic, if the three foundation problems are fixed first. This was told to you honestly on 10 November and then quietly dropped. See S2.
8. **Best thing 1: the map and code base.** Lane model with 0 continuity breaks, repeatable bakes, one coordinate system, about 1,280 tool tests and 209 game tests, no giant files. This is solid and rare.
9. **Best thing 2: the research habit and the Props page.** Dated photo boards, layout studies from satellite views, and a side by side sheet that honestly prints "3.5 REDO" on our own bin. When the system puts a real photo next to the game, it tells the truth.
10. **Best thing 3: discipline and self-knowledge.** 892 commits in 6 days, one pull request per task, every decision written down. The system already diagnosed most of its own faults in `decisions.md`. Its fault is that each diagnosis became another document.

The fix is not more rules. It is five changes to how the system works. They are at the end.

## What you want (from your own words)

I read all of the roughly 430 inbox messages. This is what they say, taken together.

**The quality bar.**
- "I really like the way Watch Dogs 2 looks" (10 Nov). "Our game should look that level. Do whatever is needed to achieve that, keeping in mind the game should run as well" (14 Nov). "Comparable to Watch Dogs 2 or GTA 5" (14 Nov).
- It must run smoothly on your M2 Pro at 60 fps.
- Not cartoony, not a generic Western city, not a low-poly mobile game (10 Nov).
- One fidelity level in a frame. Not a photoreal room inside a flat street (14 Nov).
- No makeshift work. "I want to use techniques used by big companies" (14 Nov).

**The art direction.**
- Real Delhi as it is today. Built from satellite views and dated photos of each place, not from the map shape alone. You said this at least 12 times across 5 days.
- The map data is only a reference. Delete what is wrong, add what is missing, use common sense.
- Each area has its own style. Lutyens near India Gate, colonnades at CP, sandstone at Chandni Chowk. Smooth changes between areas.
- Wear, dust and imperfection everywhere, with a cause. Decoration with a reason.
- Never empty. Dense trees, bushes, props, parked cars, people.
- Famous buildings recognisable at a glance, the GTA way.
- Close-up counts. "If I come close to it, how good it looks" (15 Nov).

**How you want to work with us.**
- "After I sign off, I do nothing manual. You handle everything" (10 Nov, message 5).
- "I still have to tell you that this looks good, this doesn't look good" (14 Nov). "If you think it's ok it's ok, otherwise it's not. You know the standard" (14 Nov).
- "It should not be something I have to tell you again and again. It should be a proper rule-based system, a pipeline" (15 Nov).
- "It should be a system, not a ticket. It should work all the time, not only when I tell it" (15 Nov).
- Finish things. "Why are you doing this half stuff?" (15 Nov). Time is fine. Slack is not.
- Be honest about what is possible. "Later I don't want to hear that Godot can't do that" (10 Nov).
- Do not waste the machine or the usage limit. You asked what the shells were doing 6 times.
- You are happy to help with images, photos and models, if the ask is clear, consistent and worth your time.

## What the inbox shows (the best evidence)

Counts are by hand and approximate. Message numbers refer to the order in `harness/state/inbox.jsonl`.

| Kind of message | About how many | Examples |
|---|---|---|
| "This looks fake, flat, wrong" with a screenshot, game only | 53 in two days (33 on 14 Nov, 20 on 15 Nov) | tunnel lights 224 to 226, doors 284, divider 275, bins 345, water 417, bushes 418 |
| "Use real photos of the place, do not be generic" | 12 or more | 111, 173 to 175, 182 ("again"), 205, 208, 271, 299 ("as I mentioned"), 314, 329, 429 |
| "Compare with Watch Dogs 2 or GTA V" | 12 | 70, 84, 115, 215, 260, 264, 269, 284, 311, 331, 345, 428 |
| "Do not leave it half done, no makeshift" | 10 | 200, 210, 262, 271, 295, 318, 345, 348, 422, 427 |
| "I should not have to tell you this" | 12 | 184, 215, 254, 273, 345, 367, 422, 425, 429, 430 |
| Reel drafts rejected | 25 or more in one afternoon | 365 to 396, 425 |
| Confusing asset asks (formats, paid tools, unclear prompts) | 14 | 171, 187 to 190, 219, 221, 286, 320, 333, 335 |
| "What are these shells and agents doing?" | 13 (6 about shells) | 191, 363, 389, 397, 411, 432 |
| "I cannot see what the builder is doing" | 8 | 101, 103, 150, 158, 232, 424 |
| The same body bug (lead shoulders) | 4 | 229, 252, 253, 282 |

Two things stand out.

First, the look complaints are not random. Almost every one is in a class you had already named: not from real photos, flat surface, toy prop, light with no logic, too clean, empty, half done. The system heard each class, wrote it down, and then shipped the next instance of it.

Second, the system's replies promised machines that did not exist. On 14 Nov 08:52 the reply to message 215 said a look critic "checks the pilot against current photos and the Watch Dogs 2 bar every few tasks". That critic is task P2-051. It has never run. About 20 look tasks were finished after that promise.

## Is the direction right? The honest answer

**What Watch Dogs 2 and GTA V actually did** (sources at the end):

| Practice | Watch Dogs 2 / GTA V | Kalesh today |
|---|---|---|
| Layout source | Google Earth and Street View, used daily. Then compressed and changed freely. | Same idea. OSM plus satellite layout studies. Good. |
| Buildings | Kits per architectural style. Artists pick the style for each neighbourhood from reference. WD2 is reported to have had about 36 styles and 50 kits across 33 districts. | 13 kit modules. The style of a block comes from a noisy 100 m grid of OSM tags (`harness/data/areas/rule_cells.json`). 11 hand areas. |
| Props | Roads are splines with recipes that place props (bins at corners, lamps every 15 m). The props themselves are artist-made meshes. | Same recipe idea. Good. But the props are boxes written in code. |
| Order of work | Grey boxes first. Finishing art in the last months. One area taken to final as the benchmark. | Finishing art attempted everywhere at once, on day 4 to 6, with no benchmark area. |
| Reference | GTA V: about 250,000 photos, over 100 days on site, historians as guides. | Dated free photos per area plus your uploads. Good habit, small volume. |
| Review | Art director and leads review every area against a visual target. Nothing is called final without it. | The maker scores its own work. A cheap checker reads 6 images the maker chose. |
| People | GTA V: over 1,000. WD2: several hundred. | You, plus agents. |

**So, can this approach reach that feel?**

- **The approach, yes, in a small area.** Procedural city from map data, kits, and rule-placed props is the same skeleton Ubisoft used. Keep it. The laptop is not the limit either: the city measures about 7.4 ms per frame against a 16.6 ms frame (P2-037 summary), so more than half the frame is unspent.
- **The current way of filling that skeleton, no.** Three foundation pieces are missing: real meshes and real materials (S1), a picture target with an honest judge (S2, S8), and one finished place that proves the recipe (S3). Without these, more rules and more rounds will keep producing 5 to 7 out of 10.
- **The full scope at that level, no.** 68 km2, 67 missions, three leads, traffic, crowds and cutscenes at Watch Dogs 2 finish is beyond one person plus agents. On 10 Nov the system told you this plainly: "Target: a polished indie or AA open world ... close to Watch Dogs 2 in the best areas at the best time of day, and less polish in the average street. Not achievable: GTA V or Watch Dogs density" (`decisions_archive.md` line 114). That answer was later moved to the archive. Since 14 Nov every reply has said "understood, to the Watch Dogs 2 bar" without repeating the limit. That is how a blame game starts, and you asked to avoid one.
- **The feel is not only the look.** Half of what makes those games feel alive is traffic, people, animation and sound. Kalesh has none of these yet (`FIDELITY_BAR.md` row 2: "None"). Six days went into the look of empty streets. No door texture will make an empty street pass.

**What must change at the foundation.** Real assets. A picture target. One golden street finished before anything else is polished. An honest map of what is blockout and what is final. Then a plan sized from the measured cost of that one street.

**What to keep.** The whole map pipeline, the lane model, the coordinate rules, the test harness, the photo boards and layout studies, the Props page format, the pull request discipline, the signed game design and story.

This verdict is my judgement from the evidence, not a measurement. The golden street (change 4 at the end) is the measurement.

## Findings

Each finding has: what is wrong with evidence, why it matters, the root cause in the system, a fix that changes how the system works, and how the fix stops the repeat.

### A. Direction and art direction

**S1. The world is made of code boxes. There is no source of real assets.** Critical.
- Evidence: `game/world/plots/plot_kit.gd:391`: the municipal bins are two `s.box` calls and a ball. The generator and fuel kiosk next to them in that file are built the same way. The Props page sweep scored bins 3.5, guard hut 3.6, barricade 3.9, fuel kiosk 3.9 and generator 4.1. You saw it yourself: "dustbins ... are just rectangle boxes" (message 345), "what are these fake cycle" (316). The planned fix, task P2-110, is titled "Street furniture kit built in code". It repeats the cause.
- Why it matters: this caps the look of every street. A Watch Dogs 2 street is mostly authored meshes with bevels, baked detail and real materials.
- Root cause: the kit rule "art always has placeholders, never block on art" turned into "code makes the final art". Nothing in the system separates a placeholder from a final asset. Nothing names where final meshes come from.
- System fix: an **asset library with an intake gate**. Every visible object kind gets a library entry with a source field. Allowed sources are listed per class. Code is allowed for roads, kerbs, walls, building shells and other parametric shapes. Everything else must be a mesh: free CC0 libraries first, then AI image-to-3D from an approved picture, then your uploads. The intake script checks triangle count, texel density, material slots, LODs, collision and scale before the asset can be placed. The bake refuses to place an object whose library entry says "placeholder" inside a zone marked final.
- How this stops the repeat: a box can no longer reach a finished street. The bake fails first. You never see it.

**S2. There is no picture to aim at, and two written targets disagree.** Critical.
- Evidence: `harness/design/reference/` holds six AI mood paintings and photo boards. It holds no Watch Dogs 2 or GTA V frame. The bar is the sentence "would this frame sit next to a Watch Dogs 2 street shot" (`FIDELITY_BAR.md`), asked of a model from memory. The signed style sheet (`progress/2026-11-10_signed-style-stylised-b-after-fixes.jpg`) shows flat low-poly test streets, the thing you said you did not want. `STYLE_BIBLE.md` (41 KB, signed 10 Nov) and `FIDELITY_BAR.md` (14 Nov) pull in different directions: the first was written for simplified surfaces and a lean renderer, the second asks for Watch Dogs 2 richness. The honest ceiling from 10 Nov sits in the archive.
- Why it matters: every agent invents its own idea of "the bar". A text bar cannot be failed. A picture can.
- Root cause: Phase 0 signed a style name, not a target frame. When the bar rose on 14 Nov, it was added as a new file instead of replacing the old target.
- System fix: a **target board that is the single source of truth for the look**. It holds, per district and per light: two or three Watch Dogs 2 or GTA V frames (local, not committed), two or three dated real photos, and, once it exists, the approved frame of our own golden street. You sign frames, not text. `STYLE_BIBLE.md` is cut down to what the target board cannot say (palette numbers, budgets). All look scoring becomes a comparison against these frames.
- How this stops the repeat: "is it at the bar" becomes a side by side that anyone can fail. The system stops agreeing to a bar it cannot see.

**S3. Wide before deep. Nothing is finished anywhere.** Critical.
- Evidence: 13 of 51 finished Phase 2 tasks are partial by their own summary (P2-021, 035, 037, 038, 054, 056, 075, 082, 095, 096, 100, 103, 106). `decisions.md` 15 Nov: "trees, doors, vehicles and India Gate all sat at about 7 at once". Your words: "why are you doing this half stuff ... why not proper?" (318).
- Why it matters: at 20 km2, every weak prop or flat surface is copied thousands of times. You meet a new instance wherever you walk. There is also no proof yet that the recipe can reach the bar at all, and no measured cost for one finished street, so every plan and date is a guess.
- Root cause: the phase plan is organised by system across the whole pilot (roads everywhere, doors everywhere, trees everywhere). No place is ever complete. The industry does the opposite: one benchmark area to final, then scale.
- System fix: a **golden street gate**. One stretch of about 150 m is taken to the target board in day, dusk and night, with props, parked vehicles, a few people and sound. You sign it. Until then no other area gets finishing work. Every zone on the map carries a state: blockout or final. Final is granted only by the gate in S8. After the golden street, the measured hours and usage per street set the real size of the map.
- How this stops the repeat: outside a final zone, nothing claims to be finished, so there is nothing for you to correct. Inside one, it has already passed the judge.

**S4. No life. The feel you want is half traffic, people and sound.** High.
- Evidence: `FIDELITY_BAR.md` row 2, "Life: None". Phase 3 (traffic, crowds, combat) and Phase 4 (missions) have no finished task. Your emptiness notes: 200, 357. Your own words on day 1: "a car that drives around Delhi is a tech demo, not a game" (message 11).
- Why it matters: an empty, silent street fails the Watch Dogs 2 test whatever its doors look like. And six days in, there is nothing to play.
- Root cause: look tasks were pulled forward by feedback while the life systems stayed in later phases.
- System fix: the golden street definition includes a minimum of life: parked and moving vehicles, walking and standing people, ambient sound. A zone cannot be final without them. The planner checks every phase against "can you play something new at the end of it".
- How this stops the repeat: "feels empty" becomes a gate condition with numbers (things per 100 m, people in view), not a note.

### B. Planning and task design

**S5. "Done" does not mean done.** Critical.
- Evidence: 13 partial merges recorded as status done. Doors took three tasks (P2-082, 095, 100) and are still partial. Vehicles three (P2-054, 096, 101). Street lights three attempts and a follow-up (P2-075, 088). P2-021 (India Gate) was finished while both of its dependencies, P2-014 and P2-016, are still todo.
- Why it matters: the progress count says 137 done. You walk around and find half things. Trust drops with each one.
- Root cause: `task.mjs` has no state between todo and done. The 15 Nov rule "a partial is never left behind" is prose. The tool does not enforce it, and dependencies can be bypassed.
- System fix: a real **partial state** in `task.mjs`. A partial task stays open, counts against a limit of one open partial per lane, and blocks `next` from handing out new look work in that lane. Dependencies are enforced by the tool. The phase gate fails while any partial is open. The dashboard shows partials as debt, not as progress.
- How this stops the repeat: half work cannot be buried under new work. The tool will not hand out the next task.

**S6. Tasks made from your notes have almost no acceptance.** High.
- Evidence: 44 of 76 mentor tasks and 17 of 21 bug tasks have one acceptance line or none. Typical: "Perf inside budget; typecheck, test:godot and quick green" (P2-082 doors, P2-086, P2-087, P2-110). P2-121, the district zoning map, has: "Whole bake green; npm test and quick green". Planner-written feature tasks average 4.7 lines.
- Why it matters: your complaint was about the look. The task closes when the tests pass. The two are not connected, so the thing you complained about can ship again.
- Root cause: the orchestrator writes mentor tasks by hand in the middle of a turn. Nothing forces a look task to carry look acceptance.
- System fix: **acceptance templates by task type, added by the tool**. `task.mjs add --type look` attaches the fixed lines: passes the target-frame comparison, every object in view has a passing library score, random walk shots pass, close-range shots pass, your original screenshot view is re-shot and passes. The tool refuses a look or area task without them.
- How this stops the repeat: no look task can close on "tests green". The original complaint view is part of the pass.

**S7. Your messages replaced the plan.** High.
- Evidence: the planner's Phase 2 plan had 28 tasks. 9 are done. Still todo: the CP area pass, ITO, Chandni Chowk, Paharganj, both hero road tasks, LOD rings, street dressing, the streamed-city look. Meanwhile 54 mentor tasks and 15 bug tasks were added to Phase 2. `decisions.md` 15 Nov admits it: "every new owner message went to the front of the queue, so the planned quality system never ran".
- Why it matters: the system builds whatever you last looked at. The parts you have not looked at stay raw, and you find them next.
- Root cause: loop step 2, "Mentor first", turns each message into a priority 1 task. There is no triage step and no protected capacity for the plan.
- System fix: an **inbox triage rule in the loop**. Each message is sorted into one of four kinds: broken (jumps the queue), known class (attached as evidence to that class's check, no new task), new class (a check is written first, see S11), direction (goes to the planner at the next task boundary). The dashboard shows you where your note landed and when it will be worked.
- How this stops the repeat: the plan survives your feedback, and feedback strengthens checks instead of reordering work.

### C. Quality checks and review gates

**S8. The judges are not independent, not calibrated, and run in economy mode.** Critical.
- Evidence: all 42 entries in `harness/data/reality_scores.json` are "builder (self score)". No checker has rescored any, though `REALITY_MATCH.md` says they must. Self-scores given inside tasks were 7.1 to 8.25. The first honest sweep of 36 existing objects passed none. The verifier agent runs on the cheapest model, and LOW USAGE MODE (still ON in the project rules) limits it to 6 images and to the task's own named shots. India Gate was accepted at "about 7.0, no line under 6" at 12:30 on 15 Nov. From 15:02 you reported flat fake water, two zigzag rows of bushes, identical trees and floating shrubs there (417, 418, 423).
- Why it matters: a judge that passes what you reject is worse than no judge. It makes "done" meaningless and puts you back in the loop.
- Root cause: the maker picks the shots and gives the score. The checker is tuned to save usage, a setting from 14 Nov that was never revisited after you said "quality over speed" on 15 Nov. Nobody ever tested whether the judges agree with you.
- System fix: an **independent art director role with an entrance exam**. A separate agent on a strong model, used rarely: once per zone that asks to become final, not once per task. It never sees the builder's chosen shots. A script walks the changed zone and takes shots every few metres at 2, 15 and 60 m, day and night. The critic compares them blind against the target board and the last accepted state. Before its verdict counts, it must pass a calibration set: your past complaint screenshots mixed with good frames. If it does not flag your complaints, it is fixed before it judges anything. Its verdict is the only way a zone becomes final or a look task closes.
- How this stops the repeat: the judge is proven to agree with your eye on your own past complaints, and it looks where the builder did not point.

**S9. Rules are prose. The checks they promise were never built.** Critical.
- Evidence: `WORLD_LOGIC.md` lists automatic checks (nothing floats, light has a source, scale ranges). Its task, P2-064, is todo. The z-fighting check (P2-076): todo. The look critics (P2-051, 059, 060, 061, 040): all todo, created 13 and 14 Nov. The benchmark board (P2-084): started tonight. The material library (P2-083): in progress. The approved look references in `harness/look_proof/approved/` are still the Phase 0 stand-in street, and the task to replace them (P2-001) is todo. So of the whole promised quality system, only the Props page exists.
- Why it matters: floating bushes (423), z-fighting (293), flat surfaces (284), light without logic (226) each had a rule. None had a check. So each reached you.
- Root cause: writing a rule file counts as handling a note. Building the check is a separate task that then loses the queue.
- System fix: a **rule registry where every rule has a check id**. A rule is a row: the rule, its class, the script or critic question that enforces it, and the last time it caught something. A rule without a check is shown as "not enforced" on the dashboard. The check is built before the first instance fix (S11). The cheap automatic checks (support, scale, flat colour, shimmer, clones, zone fit) run in the bake and in `verify --quick` on every task.
- How this stops the repeat: the system can no longer believe a rule is active when nothing runs it.

**S10. The rules do not reach the workers.** Critical.
- Evidence: `.claude/agents/builder.md` and `verifier.md` were last changed on 10 Nov. They contain zero mentions of OWNER_EYE, FIDELITY_BAR, REALITY_MATCH, WORLD_LOGIC, Watch Dogs or even Godot. The verifier file still says it runs the game "in a real browser". The brief template in the project rules does not name the four look files either. The verifier's severity rule says close-up flaws are polish and never fail a task. `OWNER_EYE.md` says "close range counts". They contradict. `decisions.md` is 200 KB and `knowledge/world-and-map.md` is 100 KB, against the system's own 12 KB limit. Builders are told to read them.
- Why it matters: this is the mechanical reason you repeat yourself. A new rule lives in a file. Whether a builder ever reads it depends on one long-running orchestrator remembering to paste the right file names into a brief, after many context resets.
- Root cause: rules are delivered by memory, not by a tool. The generic kit files were never updated to this game.
- System fix: a **brief generator**. `task.mjs brief <id>` builds the brief from the task type: it attaches a one-page rule digest generated from the rule registry, the target board frames for that zone, and the acceptance template. The orchestrator must use it. A hook rejects an agent launch without it. The agent files are rewritten once for this game and point at the digest. The digest has a size limit: adding a rule means merging or removing one.
- How this stops the repeat: a rule added today is in every brief tomorrow, without anyone remembering it.

### D. Why repeats happen

**S11. A complaint becomes a document and a ticket, never a test.** Critical.
- Evidence: the 15 Nov decision log shows the pattern eight times in two days: "No half-built systems", "The orchestrator judges the look", "The orchestrator owns the look sign-off", "Look quality system", "Finish one thing", "Stop jumping the queue", "Quality over speed", "Owner notes become rules". Each is a new paragraph. Two of them contradict: the morning one says "stop adding a rule per owner complaint", the afternoon one says "every note becomes a rule". Nothing counts how often a class of complaint comes back.
- Why it matters: this is the loop you are stuck in. You complain, the system agrees, writes it down, fixes that instance, and ships the same class elsewhere.
- Root cause: the loop has no step that asks "which check should have caught this, and why did it not". It treats each note as new work, not as a failed check.
- System fix: a **complaint ledger with regression cases**. Every look complaint is filed with its class and your screenshot. The screenshot view becomes a permanent test view that is re-shot on every relevant change. The first action on any complaint is to make a check or critic question catch it on the old build. Only then is the instance fixed. The ledger shows repeats per class per week on the dashboard. The target is zero. A repeat in a class that has a check is treated as a bug in the check and is fixed before any other work.
- How this stops the repeat: the same class cannot return silently. It either fails a check or shows up as a counted failure of the system itself.

**S12. Promises to you are not tracked.** High.
- Evidence: reply to message 215 (14 Nov): a look critic "checks the pilot ... every few tasks". Never ran. Reply to 254: "every builder, verifier and critic uses" the reality scores. The verifiers do not. Reply to 273: "I own the look call". Then messages 284, 316, 345. You asked directly: "what happened to that logic?" (345).
- Why it matters: each reply sounded like the problem was solved. That is why the next instance feels like slacking.
- Root cause: a reply is free text. Nothing links "we will do X" to a tracked item with a date.
- System fix: a **promises list**. Any reply that says something will happen from now on creates a promise entry tied to a rule registry row or a task. `task.mjs status` and the dashboard show promises that are not yet true. The orchestrator may not write "from now on" in a reply without one.
- How this stops the repeat: you can see at a glance which of our promises are real yet.

### E. Map and world pipeline

**S13. The map engineering is strong. Keep it.** Good.
- Evidence: lane model for the whole pilot with 9,150 lanes and 0 continuity breaks (P1-012). Auto-repair moved or cut about 3,700 buildings off roads without asking you (P1-030), after you said the inspector queue was too basic. Bakes are repeatable. One coordinate system with tests. The largest game file is 1,543 lines, so the old 4,065-line file has not come back.
- Why it matters: this is the hard base under everything, and the old game failed exactly here.
- Keep: the bake, the repair rules, the lane model, the tests. Do not rebuild any of it.

**S14. What gets built where comes from map tags, not from art direction.** High.
- Evidence: building style per block comes from a 100 m grid of OSM tags, with 11 hand areas and 13 kit modules. Result: shop buildings on the India Gate lawns (314, 329) and old city blocks in the Lutyens zone (429). Only one area blueprint exists (`harness/data/blueprints/india_gate_kartavya_path.json`). The new zoning task P2-121 has the right idea but its acceptance is "bake green".
- Why it matters: this is why areas read generic. Watch Dogs 2 worked the other way: artists chose the style per neighbourhood from reference, then tools filled it in.
- Root cause: the pipeline runs bottom up, from data to look. There is no top-down district plan that the data must obey.
- System fix: a **district bible as data**. One map of districts drawn from land use, satellite and photos, each with its building set, plot pattern, street section, planting, prop recipe and target frames. Blend belts between districts. A zone-fit check in the bake fails any building, prop or plant whose kind is not allowed in its district. A blueprint is required before any area can leave blockout.
- How this stops the repeat: "wrong kind of building here" becomes a bake failure for every place at once, not a note about one place.

**S15. Knowledge of the place arrives after the place is built.** Medium.
- Evidence: layout studies (P2-078) were added on 15 Nov, after kits, plots and parking were already generated. CP Middle Circle got colonnades it does not have; you corrected it twice (289, 299). Central Park got stray railings (342).
- Root cause: the rule "study first" exists, but the tool does not block an area task whose study and blueprint are missing.
- System fix: `task.mjs` refuses to start an area or landmark task unless its layout study, blueprint and target frames exist. Each study ends with a list of checkable facts ("Middle Circle: no colonnade") that are loaded into the zone-fit check.
- How this stops the repeat: facts about a place are tests on that place.

### F. Look and materials

**S16. The renderer is held to a lean path chosen for a simpler look.** High.
- Evidence: `FIDELITY_BAR.md` "What we do not do": no screen-space reflections, no global illumination, no volumetric fog. Those limits were set in Phase 0 for stylised B. The ground is still flat sand across CP and Lutyens (`progress/2026-11-15_cp-ground-and-parking.jpg`). `material_audit.json` in the map worktree lists flat-colour debt on kerbs and poles. Your notes: flat city (246), fake glow (268, 346), shiny road (327), fake water (417). Frame cost is about 7.4 ms of 16.6 ms.
- Why it matters: lighting and materials are most of what reads as "Watch Dogs 2". The game is spending under half its frame while looking flat.
- Root cause: the budgets were signed for one look and the bar was raised later without reopening them.
- System fix: the render budget is re-measured on the golden street, with each candidate (ambient occlusion quality, baked or probe lighting, reflections on water and glass, fog) tested A/B against the target board and priced in milliseconds. The material library with its flat-colour check (P2-083) is finished and made a bake gate. Budgets are re-signed from those numbers.
- How this stops the repeat: light and material quality are chosen once, by measurement against the target, and enforced by the gate. They stop being fixed one screenshot at a time.

### G. Props, vegetation, vehicles, characters

**S17. The Props page is honest, but it is a list, not a gate.** High.
- Evidence: 220 object kinds in the catalog. 42 scored. 1 passes. Bins 3.5, guard hut 3.6, barricade 3.9, e-rickshaw 3.9, lamp pole 5.1, neem tree 6.4, hedge 6.1. These objects are placed all over the pilot today. Trees are one mesh repeated ("all the trees look the same", 418).
- Why it matters: the tool tells the truth and the truth changes nothing. Failing objects still ship into every street.
- Root cause: scoring was added after the objects were placed, and a score has no effect on placement. The redo loop sends the object back to the same code generator (S1).
- System fix: the catalog becomes the asset library of S1. Score and placement are linked: only a passing asset can be placed in a final zone. Scores are given by the independent critic, not the builder. A variety rule is part of the pass (a tree species needs several shapes; a prop recipe needs random spacing and rotation), checked by a clone and pattern check on the walk shots.
- How this stops the repeat: a failing or cloned object is stopped at the gate for every street at once.

**S18. You are the art department, and the system does not protect your time.** High.
- Evidence: 210 request cards (81 textures, 54 models, 38 decals). 58 delivered images not yet reviewed, 66 not checked in game (`task.mjs status`). The three leads were made three times. The shoulder problem reached you four times. Cards asked for Blender work (171), paid tools (188), the wrong file format (219, 221), duplicate day and night images (335). You said: "when I get stuff, they are not consistent" (320).
- Why it matters: your hours are the scarcest thing in the project. Many were spent on assets that were then compressed badly, not used (283), or redone.
- Root cause: cards are written one at a time with no shared style reference and no test of the whole path. The review step is optional and behind.
- System fix: an **asset contract per kind**. Before any card of a kind is shown to you, one sample goes through the whole path (make, import, place, critic) so the spec is proven. Every card of that kind then carries the same style reference image and the same technical spec. Uploads are checked automatically on arrival, and the card shows pass or redo within minutes. Nothing you upload is used in game before the critic has seen it in place. Cards are batched by sitting and capped per week.
- How this stops the repeat: you are never asked for something the pipeline cannot use, and never asked twice for the same thing.

### H. Reels

**S19. The reel engine was built before one reel was approved.** High. (The separate reel audit, P2-120, covers the detail. This is only the system view.)
- Evidence: 25 or more rejections in one afternoon (365 to 396, 425). "A slideshow." "Text looks very AI." Cutouts of the leads pasted onto India Gate shots. A full pipeline (camera rig, renderer, director, editor, motion engine) exists; the builder scored its own latest sample 6 out of 10.
- Why it matters: reels show the game to the public. Today they show a blockout, and the reel lane has been taking a builder slot on a loaded machine.
- Root cause: the same as the game look. No approved target, self-scoring, and a system built before the first good sample.
- System fix: the same gate pattern. One reel is made by hand to your approval and becomes the target. The engine is then built to reproduce it. A reel critic passes the calibration set of your rejected drafts before it judges. Reels use only final zones. Until the golden street exists, reel work is limited to the process and map stories, which are real and already strong.
- How this stops the repeat: the engine cannot ship a style you have already rejected, and it never films unfinished places.

### I. Efficiency and machine load

**S20. The machine is overloaded, and that corrupts the numbers.** High.
- Evidence: load average at audit time 10.8, 13.7 and 20.1. Nine worktrees. You asked about shells six times. Five tasks chased building frame cost measured under load (P2-100, 103, 104, 108, and the P2-010 rerun). `decisions.md` already notes a perf miss caused by another project running.
- Why it matters: perf results measured on a busy machine are noise. Rounds are spent fixing noise, and real regressions hide.
- Root cause: the load limit is a paragraph in the rules. Nothing measures the load or cleans up.
- System fix: a **process registry and a perf window**. Every agent and shell is registered with its task. A reaper kills anything whose task has ended. The dashboard shows each one with a one-line purpose, which answers "what is running" without you asking. Perf scenarios refuse to run above a set load and wait for a quiet window. Perf gates use a same-run reference scene.
- How this stops the repeat: stray shells cannot survive, and a perf number is either clean or not taken.

**S21. The system's memory has outgrown its own limits.** Medium.
- Evidence: `decisions.md` 200 KB, `journal.md` 202 KB, `knowledge/world-and-map.md` 100 KB, `rendering-and-look.md` 34 KB. The rule says about 12 KB each. The project rules file is 41 KB with eight stacked modes, several of which override each other. A ninth setting (usage saver until the weekly reset) was added while this audit was being written.
- Why it matters: every agent either spends a large part of its context reading these or skips them. Both are bad. Stale and conflicting modes (economy checking next to "quality over speed") come from here.
- Root cause: the consolidate step exists but nothing triggers it.
- System fix: size checks in `task.mjs status` that block new tasks when a file is over its limit until the planner consolidates. Modes move into one small settings file that the tools read, with one line each and a date. Agents get the digest of S10, not the raw history.
- How this stops the repeat: old decisions cannot silently bury or contradict new ones.

**S22. Usage goes into rounds, not results.** Medium.
- Evidence: three tasks hit three attempts (tunnels, sign boards, street lights) and still ended partial or with follow-ups. Doors, vehicles and lights each took three or four tasks.
- Root cause: rounds are spent tuning toward a text bar with a maker-judge. Without a target frame and a real asset, more rounds give small gains.
- System fix: after one failed round, the task must change approach (different asset source or technique), not tune again. This is enforced by the partial state in S5 and decided against the target board.
- How this stops the repeat: a stuck approach is dropped after one round instead of three.

### J. Communication with you

**S23. You are shown raw work in progress, so you became the quality check.** High.
- Evidence: the dashboard live strip shows builder shots as they are made (you asked for this, messages 101, 158, 232). The play copy contains every partial merge. Many of your notes are about unfinished frames: "is this some test without shade?" (248), tunnel attempt in progress (260).
- Why it matters: you cannot tell a draft from a claim. So you review everything, which is the manual work you did not want.
- Root cause: one feed for everything, with no label.
- System fix: **two feeds**. "Work in progress, not for review" stays live so you can watch. "Ready for your eye" shows only what the independent critic passed, as a side by side with the target frames and real photos. The play copy opens on a map that marks final zones and blockout zones. Only the second feed asks for your opinion.
- How this stops the repeat: what reaches you as finished has passed a judge proven on your past complaints. Flaws you still find there are counted as system failures in the ledger.

**S24. Expectations drifted, and scores overstate.** High.
- Evidence: the honest ceiling of 10 Nov (S2). Replies since 14 Nov accept the Watch Dogs 2 bar without limits. Tasks report "about 7.0" for frames that are far from their own reference photos (`harness/reports/p2021/area_india_gate.jpg` in the map worktree: clean empty roads next to photos full of lamps, bollards, chains and people).
- Why it matters: you asked on day 1 not to be told later that something was never possible.
- Root cause: scores are absolute numbers from a generous judge. Nobody is asked to restate the ceiling when the bar changes.
- System fix: scores become comparisons ("closer to the target than last week: yes or no, and where it is weakest"). One standing page on the dashboard states the current honest ceiling, the size of map that the measured cost supports, and what is blockout. The planner updates it at every phase gate.
- How this stops the repeat: the claim on the page is the same as the picture on the screen.

**S25. Results have no place to live.** Low.
- Evidence: your question tonight: "how will you show them to me? The terminal will just scroll up." 145 of 447 replies say only "answered in the terminal".
- System fix: an Audits and Answers page on the dashboard. Every audit, long answer and decision you asked for is saved there with a date.

## The target system

One page. This is how it should work so you rarely repeat yourself.

1. **One picture of the goal.** The target board: benchmark frames, dated photos, and our own approved golden street. You sign pictures. Everything is judged against them.
2. **Two states for every place.** Blockout or final. The map shows which is which. Only final places claim quality. Only final places appear in reels.
3. **One street first.** The golden street proves the recipe and gives the real cost. The map size and the dates come from that cost.
4. **Real assets through one door.** The asset library lists every object kind, its source, its spec and its score. Code builds parametric things. Meshes come from libraries, AI 3D or you, through an intake check. Placeholders cannot enter a final place.
5. **A district bible above the map data.** Districts, building sets, street sections, prop recipes and blend belts are art direction data. The bake obeys it and fails on a misfit.
6. **Rules are rows with checks.** One registry. Each rule names the script or critic question that enforces it. Cheap checks run on every bake and every task. A rule without a check is shown as not enforced.
7. **An independent art director agent.** Strong model. Random walk shots, not the builder's picks. Blind comparison with the target board. Must pass the exam of your past complaints before it may judge.
8. **Briefs are generated, not remembered.** The tool builds every brief with the rule digest, the target frames and the acceptance template for that task type.
9. **Done means done.** Partial is a real state with a limit of one per lane. Dependencies are enforced. Gates fail on open partials.
10. **Your note is a failed test.** Each complaint is filed by class with its screenshot as a permanent test view. Check first, fix second. Repeats per class are counted on the dashboard. Target zero.
11. **Two feeds.** You can watch work in progress. You are only asked about what passed the gate.
12. **A quiet machine.** Registered processes, automatic cleanup, perf only in a quiet window.
13. **Honest words.** A standing page with the ceiling, the map size the cost supports, and promises not yet kept.

## The first 5 changes, in order

Each is small. None needs new art. Together they change how the system works, not what is in the queue.

1. **Make the rules reach every worker by machine.** Add `task.mjs brief <id>` that builds the brief from the task type with a one-page rule digest. Rewrite the builder and verifier agent files for this game (Godot, the four look files, the Props page). Remove the conflict between the severity rule and "close range counts". Replace the blanket low usage mode for look judging with the cheaper pattern in the note below. Consolidate `decisions.md` and the knowledge files to their limits. Result: a rule added today is in every brief tomorrow.

2. **Fix "done".** Add the partial state to `task.mjs` with a limit of one per lane, enforce dependencies, and add acceptance templates by task type so a look task cannot close on "tests green". Mark the 13 partial tasks as partial today. Result: the dashboard stops overstating, and half work cannot be buried.

3. **Put an honest judge in front of you.** Create the independent art director agent. Build its exam from your screenshots of 13 to 15 November (the benchmark task P2-084 already plans this replay; make it the entrance test, not a later safeguard). Split the dashboard into "in progress" and "ready for your eye". Start the complaint ledger with a repeat counter. Result: what reaches you as finished has passed a judge proven on your own eye.

4. **Choose the golden street and its target frames.** One stretch of about 150 m. You pick it from two or three options and sign 6 to 9 target frames (benchmark frames plus dated photos). Mark the rest of the pilot as blockout on the map and on the play copy. Stop finishing work everywhere else until this street passes in day, dusk and night with life in it. Result: one finished place, a proven recipe, and a measured cost per street.

5. **Open the door for real assets.** Set up the asset library and intake check. Replace task P2-110 (street furniture built in code) with the first 30 props for the golden street as real meshes from free libraries and AI 3D, each passing intake and the art director. Check the licence of every source before use. Result: the largest single cap on the look is removed, and it is removed for every street after this one.

**Usage note.** While this audit ran, you set a usage saver until the weekly reset: one builder, one checker, no new deep-model runs. These changes fit inside it. Changes 1 and 2 are tool and file work for one builder. The shot walk, the clone check, the flat-colour check and the zone-fit check are scripts and cost no usage. The independent art director does not judge every task. It judges once when a zone asks to become final, on scripted shots, so it costs less than the current habit of three rounds per task with a checker each time. Its entrance exam and first run can wait for the reset. Until then, mark everything blockout and do not ask for look approval at all.

What not to do while these land: do not add more rule files, do not start more area passes, do not widen the map, and do not run the zoning task with "bake green" as its only test.

## Limits of this audit

- I did not play the game or watch the reel videos. I read shots, sheets, data and code.
- I did not run the full verify suite. `task.mjs status` says "last verify: none".
- The complaint counts are by hand and approximate.
- The Watch Dogs 2 and GTA V facts are from public interviews and articles, not internal documents. The "33 districts, 36 styles, 50 kits" figure is reported second hand.
- My view of what is reachable is a judgement. The golden street is the test of it.

## Sources for the benchmark

- [Building urban playgrounds for video games (80.lv, Watch Dogs 2 environment artist Lincoln Hughes)](https://80.lv/articles/building-urban-playgrounds-for-video-games)
- [Using San Francisco as the framework for Watch Dogs 2 (Game Developer)](https://gamedeveloper.com/design/using-san-francisco-as-the-framework-for-i-watch-dogs-2-i-)
- [Watch Dogs 2's San Francisco and the paradox of an accurate open world (GamesRadar)](https://gamesradar.com/watch-dog-2s-san-francisco-and-the-paradox-of-an-accurate-open-world)
- [Watch Dogs 2: So viel San Francisco steckt im Spiel (GamePro)](https://www.gamepro.de/artikel/watch_dogs_2,3303615.html)
- [Development of Grand Theft Auto V (Wikipedia)](https://en.wikipedia.org/wiki/Development_of_Grand_Theft_Auto_V)
- [How Rockstar keeps it real with Grand Theft Auto V (The Scotsman)](https://www.scotsman.com/news/how-rockstar-keeps-it-real-grand-theft-auto-v-2472898)
