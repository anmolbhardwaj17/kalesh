# Decisions

What still binds, short. Owner words and sign-off quotes are word for word. Everything else (bench results, interview records, build logs, every entry before 2026-11-19, and the full text of the title lines below) is in `decisions_archive.md` under its original heading and date; the archive opens with a one-line index. A doc cites a title that is not here: `grep -n "<title>" harness/state/decisions_archive.md`. New entries go at the end: `## YYYY-MM-DD: <decision>`, then Decision, Why, By. CONSOLIDATE (P2-127, 2026-11-25) last moved the old entries; the next one moves the 2026-11-19 to 2026-11-25 entries once the golden street is signed.

## Sign-offs, word for word

- Style (2026-11-10): "Yes, I sign off on stylised B as the Kalesh style." (STYLE_OPTIONS.md, STYLE_BIBLE.md)
- Game design (2026-11-10): "yes, I sign off on this game design" (GAME_DESIGN_OPTIONS.md, GAME.md)
- Architecture (2026-11-11): "Yes, I sign off on the architecture." (ARCH_OPTIONS.md, TECH.md, docs/ARCHITECTURE.md)
- Grey stage and final map (2026-11-17, recorded 2026-11-18): "yes, sign off the grey stage: I sign the final map"; after driving it: "grey test feels great no issues man". The map is locked: any move goes to the owner first (harness/design/map/BENT_MAP.md, harness/data/stages.json stage grey).
- Golden street: not signed yet (gate P2-165).

## Honest ceiling

- 2026-11-10 (archive "Honest quality bar (answer to Anmol)"): "the limit is team size, art and animation volume, not mainly the engine. Target: a polished indie or AA open world. Systems depth around GTA San Andreas or Sleeping Dogs-lite, in a dense 20 to 27 km2 map, with look B lighting that can reach close to Watch Dogs 2 in the best areas at the best time of day, and less polish in the average street."
- 2026-11-25 restatement (P2-127): the target stands and nothing is at it yet. Best street: the golden street (PD-01, x 0.660 to 0.740 km, y 4.620 to 4.800 km) is the only street being finished. Its scored pieces sit at critic 7.0 to 7.6 against the 7.5 bar (Red Fort 7.06, Lal Qila board 7.56, Chowk wall strip 7.63, oleander 7.5, Jain temple 7.44, overhead wires 7.38); the Chowk goods (5.56, 5.94) are in rework (P2-348); no look-judge verdict yet. Its frame p95 is 6.9 to 8.7 ms against the 12 ms budget (P2-160 verifier). Average street: the grey skeleton (roads and heights, no finish), far from the target. Map size the cost per street supports: not measured yet (frame cost P2-163; city-wide numbers wait for P2-165). Final zones: none. Blockout: every zone.

## Standing owner rules (short; the full entry is in the archive under its date)

Project and process:
- Name Kalesh (2026-11-10, "ok we will do kalesh"); no Claude or Anthropic in any commit (project rules 7). One branch and one pull request per task, merge commits only (2026-11-11; project rules 8).
- Never wait for Anmol after Phase 0; never block on art or audio (project rules 1 and 2). Quality over speed; ask only when his taste is unclear; a flaw he has to point out is our miss (2026-11-15, "I have no issues with how much time it will take ... you should not slack").
- Modes live only in the project rules "Modes"; every switch he asks for gets a dated entry here (current mode entries are below, word for word).
- Models: builders and planners on Opus, Sonnet for verifiers and small mechanical work (2026-11-17, "I don't want to lose quality just by acting cheap."). Fable only for P2-083 and P2-121 and for a run he names; never a fallback after Opus fails (2026-11-18, "I feel Fable should not run even after two fails of Opus because I don't have much limit left for that."). Budget: harness/state/fable_budget.json (59 of 59 used).
- A fault that survives two rounds gets a read-only root cause check before a third fix (2026-11-17). Fix rounds test in the task's own area, whole-map runs at gates (2026-11-19, "test in one certain area, not the entire thing"). Long grey drives once per task, at the end (2026-11-17, "why we need long drive each and every time?").
- Everything deferred, parked or cut gets a row in harness/design/DEFERRED.md the same day (2026-11-16).
- Never ask him for animation or Blender work (2026-11-13, "I cannot make these on Blender and all."); asset cards are things he can make with AI tools in minutes. No paid assets for now (2026-11-15, "this is for later, because i cant buy").
- Test windows stay hidden, never on his screen (2026-11-14, P2-065). Perf is read with the machine load (2026-11-14). One heavy check at a time through the heavy lock, vitest at most 3 workers (2026-11-15).

Look and quality:
- Target Watch Dogs 2 at its best (2026-11-10, "I really like the way Watch Dogs 2 looks compared to these screenshots"; "it should not be like, oh, that is low poly out of nowhere."). Rules: OWNER_EYE.md, FIDELITY_BAR.md, REALITY_MATCH.md, WORLD_LOGIC.md.
- The orchestrator signs looks off to the written standard (2026-11-15, "if you think it's ok it's ok, otherwise it's not ... you know the standard, and if that is achieved I'm ok."). Exception: the car body and any switch to an imported car model are his call (2026-11-24, entry below).
- Prop bar: critic 7.5 with no line under 6 for every kind (2026-11-19, "for propers anything above 7.5 should be ok"). Look tasks merge after one round at 7.0 (entry below). Builders pre-score on the critic's 8 lines, use per-kind wear recipes and start from passed kinds (2026-11-19, "Yes, I agree.").
- A redo score waits for its zone's own pass (2026-11-18, "I was thinking when we were zone by zone, then only we'll start improving the details and all."); a kind under the bar leaves the street and never stops the plot pass (2026-11-21, P2-160).
- Every area is built from dated current photos (2026-11-11, 2026-11-14); his photos are references, not a copy list (2026-11-18, "these are just references for you only."). Kalesh is set in present-day Delhi (2026-11-20, "Current year only, right?").
- Outside its zone task a landmark is only a stand-in of its kind (2026-11-18, "Otherwise, it's double work"); wanted landmarks are a watch list (LANDMARKS_STATUS.md, 2026-11-20).
- Every dressing prop near the camera casts the sun's shadow (rule lk_prop_near_shadow, 2026-11-21); the dressing cost line is 0.65 ms while that holds (perf_budgets.json).
- Vehicles are not judged on the golden street until his models are final (2026-11-19, "bro are we chekcing vehicles also, because theya re not finalized right now"); parked_moto is never reworked (2026-11-20). Overhead wires (7.38) and the carved bollard (7.44) are accepted by him.
- Ask for owner images wherever they beat code (2026-11-15); characters are a picture first, then 3D (2026-11-14); lead models up to 30,000 triangles (2026-11-20). Shop and brand names are parodies, never the real ones (2026-11-14).

Map and world:
- One coordinate system, east +X, north -Z, up +Y, 1 unit = 1 m, no mirroring; no base-layer code from the old game (2026-11-10, SALVAGE_AUDIT.md).
- OSM is only a first reference: build on top, remove what is wrong, add what is missing; basic map fixes are ours (2026-11-13).
- One seamless open city; everything inside the edge is reachable, no invisible walls (2026-11-11, 2026-11-16).
- Real positions within 8 km of India Gate, beyond that 8 km + 0.35 x (real - 8 km) (2026-11-15, "Yeah, whatever you recommended. Yes, let's do it."). Every place adds something new (2026-11-15 scope trim).
- 60 fps steady on the M2 Pro, frame under 16.6 ms p95; signed budgets in perf_budgets.json (2026-11-11, "The game should be able to run on Mac M2 smoothly. No struggles.").
- The grey world is a skeleton, finish later (2026-11-17); end to end by car 12 to 16 min (2026-11-18).
- Respect: poverty shown where it is true, never as spectacle; GB Road with dignity, no sex mechanic (2026-11-10).
- Red Fort pedestrian subway: entry built, shut (2026-11-19). The Netaji Subhash Marg divider is a red-painted wall (owner note 2026-11-19).

Story, play and cars:
- Three lives with their own mission runs, merged only at the Act 1 finale (2026-11-10, "Just like a GTA 5 story."). Dialogue mostly Hindi with English, subtitles in both (2026-11-16).
- HUD (2026-11-11): "Louder and more filmi"; Lal Batti with 5 red beacons; Bittu green, Meera blue, Danny pink (HUD.md).
- The Play button starts as Meera in a car at pin chandni_bollards_nsm (2026-11-20, "When I click on it, it should open car, and meera in game").
- Speeds: auto about 65 km/h, scooter 90, car 140, fast cars 180 to 200 (2026-11-10).
- Own car platform, its lane and its fence: entries of 2026-11-24 and 2026-11-25 below; design in harness/design/VEHICLE_PLATFORM.md.

## Contradictions resolved (P2-127, 2026-11-25)

1. Owner notes: "stop adding a rule per owner complaint" (2026-11-15) against "Owner notes become rules" (2026-11-15). Won: "The cut" (2026-11-19, below): a note becomes a fix task, and a rule plus a check only when the same fault comes back twice.
2. Builder count: the 2026-11-14 to 2026-11-19 entries (two builders and two verifiers, 2 then 3 builders, two builders next week, two builders plus one verifier) and the old "Modes in force" block (ONE AGENT AT A TIME, LOW USAGE on). Won: one builder at a time (2026-11-21) plus the car lane (2026-11-24); the project rules "Modes" are the one source.
3. Fable: the tier list (2026-11-10), limits 40 and 60, "failed twice on Opus" (2026-11-17), limit 66 (2026-11-20). Won: Fable only for P2-083 and P2-121 (2026-11-18), plus runs he names one by one (2026-11-20 to 2026-11-24).
4. Look bar: REALITY_MATCH average 8 (2026-11-14) and walk-up 8 (2026-11-19). Won: 7.5 for every kind (2026-11-19), and one round at 7.0 for look tasks (2026-11-24).
5. Finishing: "Finish one thing to the bar before starting the next" (2026-11-15) and "improved until it passes" (2026-11-14). Won: at most 2 rounds then merge and list (2026-11-19), one round for look tasks (2026-11-24), a redo waits for its zone (2026-11-18).
6. Play start at India Gate (2026-11-15). Won: Meera in a car (2026-11-20).
7. "Godot windows come forward unless Anmol is typing" (2026-11-13). Won: test windows hidden, never on his screen (2026-11-14).
8. Car body: the automatic switch under 7.0 in "Body sources and fallback". Won: he decides (2026-11-24). "Good cars: parked for later" (2026-11-15) gave way to the own car platform (2026-11-24) for platform cars.
9. Grey end to end 12 to 15 min (2026-11-17). Won: 12 to 16 min (2026-11-18).
10. Dressing cost line 0.5 ms. Won: 0.65 ms while near shadows are on (2026-11-21).

## Entries from 2026-11-19 on

Title lines are short forms; the full text is in the archive under the same title. Mode lines, the one round rule and the car lane entries stay word for word.

- 2026-11-19: Library props are drawn from the intake's model; one kind script per kind (P2-155)
- 2026-11-19: Counting reality scores enter through guarded paths only (P2-260)
- 2026-11-19: Red Fort pedestrian subway: entry built, shut for now (owner)
- 2026-11-18: Grey test signed off by Anmol
- 2026-11-19: Grey stage signed off (owner)
- 2026-11-19: A street prop's wear is its own `age` layer of the library surface (P2-155 round 2)
- 2026-11-19: Prop bar by how close the player gets (owner)
- 2026-11-19: npm test runs through a guard on the real reports (P2-256)
- 2026-11-19: z-fighting is checked by depth nudges along the view ray, layers follow one table (P2-076)
- 2026-11-19: z-fighting fixed at the cause in the bake and the kits; repeats meet, never overlap (P2-076 round 2)
- 2026-11-19: one mesh finish step for every built mesh, the coplanar audit as a build-time test (P2-076 round 3)
- 2026-11-19: placements resolved offline by one resolver, applied from a per-tile layers file (P2-076 round 4)
- 2026-11-19: Fewer prop rounds: pre-check, per-kind recipes, start from passed props (owner)

### 2026-11-19: Two builders from next week, not now (owner)
Owner: "Okay, I'll do it from next week, not right now. My limit is not enough."
Decision: one builder plus one verifier stays in force. The owner plans to switch to two builders next week; the switch happens only when he says so (no automatic change).

- 2026-11-19: Prop view class in the asset library; perf pairs wider than the budget are not judged (P2-155 round 3)
- 2026-11-19: P2-076 after round 4 (owner)
- 2026-11-19: Fix rounds test in one area, not the whole map (owner)

- 2026-11-19: Two builders plus one verifier from now (Anmol: "I feel we can work on two tasks at a time. That means two builders. And verifier. We can proceed with it. I have figured out a way to get more Claude tokens. But that will come later. Let's speed up."). Main checkout and .worktrees/lane2, each task on its own branch and PR; tasks must not share files or systems; bakes and heavy checks still one at a time through the heavy lock.
Why: owner's call on speed and usage.
By: orchestrator.

- 2026-11-19: Layout study gate on task start, zones in the facts files (P2-147)

- 2026-11-19: The cut: build the golden street first, lighter process (Anmol: "Okay, then yes, cut it.", after asking "have you slowed down production" and "are we compromising in quality, and how much"). Parked until the golden sign-off: P2-064, P2-151, P2-157, P2-140, reels P2-167 to P2-182, process tooling P2-128, P2-141, P2-144, P2-187, P2-152, P2-153, P2-220, P2-235, P2-251, P2-254 (DEFERRED.md). P2-265 narrowed to the golden views. Working rules: small task acceptance is tests and quick green plus the task's own checks (the 7-line template only for tools other agents use); fix targets are a number in the task's own area, at most 2 rounds, then merge and defer; an owner note becomes a fix task, and a rule plus check only when the same fault comes back twice; agents now: builder, verifier, look-judge (art agents only on uploads, reel agents parked); a task that needs a bake merges main first and bakes once at the end; one short modes block in the project rules. This replaces the goal prompt's items P2-064, P2-151, P2-157 and the P2-165 dep on P2-140.
Why: 27 tooling tasks against 0 area tasks done in P2; the quality bar, eye-level shots, verifier, look-judge and budgets stay, so the golden street loses close to nothing; checkers come back when we scale, built from real faults.
By: orchestrator.

- 2026-11-19: Walk-up props get baked detail and cut panels, as variants of the library shader (P2-264)
- 2026-11-19: Golden street section: the kerb lane goes outside the signed carriageway (P2-158)
- 2026-11-19: Chandni Chowk sandstone as a surface of the mesh step, not a road change (P2-159)
- 2026-11-19: Golden street round 2 (P2-159): median shrubs with bare stretches, the Chowk rank shortened, thinner forecourt courses
- 2026-11-19 Prop bar 7.5 for walk-up kinds too
- 2026-11-19 Carved bollard accepted by the owner at 7.44
- 2026-11-20: The Netaji Subhash Marg divider as a red-painted wall (P2-159, owner note 19 Nov)
- 2026-11-20 The Netaji Subhash Marg wall runs between map ends, and touching kerbs are the wall (P2-159 round 2)
- 2026-11-20 P2-156 prop sources
- 2026-11-20: Bangla Sahib and Rashtrapati Bhavan join the plan; the pilot's south-west edge gets baked (replan RP-34, RP-35)
- 2026-11-20 Landmarks: a watch list, not build-first tasks

### 2026-11-20 Mode: LIGHT SLOT on
Decision: a third agent slot for low intensity work that never takes the heavy lock (data, docs, art prompts, art review, planning, dialogue, Delhi reference photos, one-file unit tests). No bake, game run, perf or full test suite in it; such a task moves to a builder lane. Art review and art prompts come back early only in this slot. Owner: "Okay, yeah, sure." to the proposal. Why: two builders queue on the heavy lock; light work (58 unreviewed uploads, 8 prompts, landmark positions) can run beside them with almost no load.

- 2026-11-20 The game is set in present-day Delhi
- 2026-11-20 Lead character models: 30,000 triangles
- 2026-11-20 Play button starts as Meera in a car
- 2026-11-20 Fable for logic work while the owner's weekly Fable lasts
- 2026-11-20 Fable: 3 runs, not 12, within 2 days
- 2026-11-20 Overhead wires accepted; parked bike is not worked on
- 2026-11-19: Vehicles are not checked on the golden street (owner)
- 2026-11-19: Prop pass bar 7.5 for every prop, walk-up kinds included (owner)
- 2026-11-20 P3 plan
- 2026-11-20 P2-289: lead and vehicle choice
- 2026-11-20: Golden street traffic is data: kinds, zones and signals; off under the harness unless asked (P2-161)
- 2026-11-20: The auto stand's rank stands on the footpath strip until the lay-by is cut (P2-161)
- 2026-11-20: How the golden street's life numbers are read (P2-161)
- 2026-11-20 Golden street row 9 counting with the signal (P2-161)
- 2026-11-20: Traffic and parked vehicles are kinematic and static boxes on the vehicles layer (P2-292)
- 2026-11-20: The auto stand's lay-by is a mesh surface; the walk ends at it (P2-292)
- 2026-11-20: Sources deal their mix from decks spread evenly, not shuffled (P2-292)
- 2026-11-20: Parked vehicles cast their shadows from one level lower; traffic keeps its meshes (P2-292)
- 2026-11-20 P2-162 people and sound
- 2026-11-20: Street dressing is a plot pass step with its own sidecar, recipes from profile levels (P2-013)
- 2026-11-20: Street dressing round 2: fill entries, groups and the whole Chowk as a ring (P2-013)
- 2026-11-20: Machine-learned footprints on a fort's open ground are not built (P2-275)
- 2026-11-20: A fort precinct's paved grounds meet the road at a kerb (P2-275)
- 2026-11-20: The Jain Lal Mandir is a kit recipe in red (P2-275)
- 2026-11-20: Fixed view pd01_fortside_to_market moved to 1340.6, -4229.8 (P2-275)
- 2026-11-20: The Lal Quila metro entry is clad in the fort's stone (P2-275)
- 2026-11-21: Street props are never ground; the Chowk's people stand and walk beside the kiosk line (P2-299)
- 2026-11-21: Fewer Chowk walkers, so the golden corridor count sits mid-range (P2-299)
- 2026-11-21: The dressing's GPU cost is cut by culling, not by thinning the props (P2-296)
- 2026-11-21: Golden street props at blueprint points and planted beds, laid by the plot pass (P2-160)
- 2026-11-21: An asset library kind's state reads the model its intake passed (P2-160)
- 2026-11-21: The DTC shelter of plot F1 stands at the forecourt's road edge, not north of the stand (P2-160)

### 2026-11-21: one builder at a time (mode switch)
Anmol: "bro from now on, only use one builder at a time". TWO BUILDERS PLUS ONE VERIFIER is off; ONE BUILDER PLUS ONE VERIFIER is on (CLAUDE.md Modes). Anmol then: "after u finish these currently running one": the two running builders (P2-160 main, P2-265 lane2) finish; from the next task on, one builder at a time. Light slot unchanged.

- 2026-11-21: Dressing props get a turn and size no near twin shares; fence bays are not clone check props (P2-160)
- 2026-11-21: Three more walkers on the Chowk's south walk; the mesh fence is see-through for sight lines (P2-160)
- 2026-11-21: Fable process review (owner)
- 2026-11-21: Fable process review applied (owner)
- 2026-11-21: Every dressing prop near the camera casts the sun's shadow (P2-160, P2-302, P2-303; owner rule lk_prop_near_shadow)
- 2026-11-21: dressing cost line with near shadows; P2-160 clone scope
- 2026-11-21: A kind under the critic bar leaves the street, it never stops the plot pass; market poles wait for P2-290 (P2-160 round 2)
- 2026-11-22: The checks cache hashes the code plus the text files the tests read (P2-304)
- 2026-11-22: The snapshot clones the gitignored test inputs; the verify tree hash leaves out score and state files (P2-306)
- 2026-11-24: Owner early look fixes on the golden street: formal placement, the Chowk's raised walk, one board per approach, the corner lot cleared (P2-310)
- 2026-11-24: P2-310 round 2: the wall median planted on its real top, the Chowk walk's sett band and wear, round blooms
- 2026-11-24 P2-310 merged on look; perf judged machine contention, re-measured in P2-163
- 2026-11-24 P2-312 landmark haze: the engine's fog with a moved fog distance, and a far fade
- 2026-11-24 P2-312 round 2: the street keeps its own haze, the engine's fog blends in from the air
- 2026-11-24 Red Fort dry moat is cut inside P2-311, not deferred
- 2026-11-24: Props get a mesh finish gate at export; the near shadow rule is asserted in the golden audit (P2-301)
- 2026-11-24: The Red Fort front: each gate on its own footprint, the barbican at its own height, the forecourt closed by one barricade line (P2-311)
- 2026-11-24: P2-311 round 2: the Red Fort's dry moat is cut, the wall's 33 m is from its bed; the fort's own stone and floodlights
- 2026-11-24 P2-311 merged as partial after 2 rounds (owner rule: at most 2 rounds, then merge what works)
- 2026-11-24 P2-313 Chowk shop fronts open by day.
- 2026-11-24 P2-313 round 2: shop hours drive the boards and the morning; goods shaded from their UV; kiosks open.
- 2026-11-24 P2-316: a landmark recipe places its own floodlights; a landmark's parts switch levels together
- 2026-11-24 P2-316 round 2: the fort's stone matched by value too; touching lodges share one plinth and band

- 2026-11-24 Look tasks merge after one round at critic 7.0.
Decision: a look task whose critic score is 7.0 or more with no line under 6 merges after round 1 (as done, the bar for the golden street); the rows that kept it under 7.5 go to the end polish pass P2-308. A second round only when the score is under 7.0 or a line is under 6. Replaces "at most 2 rounds" for look tasks in GOLDEN STREET FIRST, LIGHT PROCESS. P2-316 (6.88) and P2-313 (5.56, 5.94) were under 7.0, so their round 2 still runs.
Why: Anmol 2026-11-24, after "the progress seems very slow": "Regarding the suggestion you gave to make it faster, yeah, let's do it." Most look tasks took two rounds to go from about 7 to 7.5; the Red Fort alone took a day.
By: orchestrator.

- 2026-11-24 Own car platform: shared chassis with replaceable bodies, planned by Fable now, built in its own lane.
Decision: we build cars ourselves on one vehicle platform: a shared chassis (wheelbase, track, ride height, suspension, engine power and torque, gearbox, wheels and tyres, exhaust) that follows the body put on it, and replaceable bodies built in code from parts (bumpers, bonnet, doors, boot, lamps, glass, mirrors) so each part can dent, crack, hang or fall off, and later be swapped as a modification. The engine works without visible inner parts. First car: a Scorpio-style SUV (owner pick). A Fable planner (one run, budget 58 to 59 at the owner's word) splits the work into parts and tasks now in the light slot; the golden street keeps the main builder. The car tasks then run as their own builder lane in a separate worktree (owner: a separate agent is fine), never touching the golden street files. The current V2 raycast vehicle (game/vehicles/vehicle.gd, tyre_model.gd) is the base to extend, not replace, unless the plan shows why. Replaces "Anmol gives only vehicles" for cars built on the platform; his delivered models stay as stand-ins until replaced.
Why: owner 2026-11-24 (inbox mmwuw73bf): "Should we build the car on our own? All the cars can have same kind of chassis ... we can make it proper, like the wheels would be proper, the suspension would be proper ... later on car modifications ... I want damage ... if it hits somewhere, the bumper is damaged"; answers: "Scorpio-style SUV" and "i was thinking of running a seperate agent for it no issue sin tat, m plan was to have falble plann this at game level that cars building shuld be divied in what parts and how and all so we can build car on top of that that body will be replacable andsome chassis modidfcation will codme as well based on body change like wheelbbase, suspension engine prower and all, so fabl can plan all this into tasks first and then we can build after that".
By: orchestrator.

- 2026-11-24 Car platform plan (RP-63, Fable planner).
Decision: a platform car is a chassis spec, a body pack and a build sheet fitted into the V2 tune; V2 is extended behind default-off fields; design in harness/design/VEHICLE_PLATFORM.md; tasks P2-323 to P2-347 in P2, lane cars, run by a second builder in .worktrees/cars (mode CAR LANE in the project rules). First car: Mahabali Bichhoo (parody of a Scorpio-style SUV), ids suv_bichhoo and veh_suv_bichhoo; the classic boxy shape unless the owner's photos show another year.
Why: owner inbox mmwuw73bf and his answer that a separate agent is fine.
By: orchestrator.

- 2026-11-24 Body sources and fallback.
Decision: a body pack may be built in code or imported from a model split into the same parts; the code-built Bichhoo has a gate (critic 7.0, no line under 6, 2 rounds), else it merges as a stand-in and P2-344 imports a model (his file, a bought one, or an AI 3D model).
Why: owner inbox mmwuwisi5: "But do we have any alternative? For example, if the car body doesn't look high quality,".
By: orchestrator.

- 2026-11-24 Golden street fence for the car lane.
Decision: no car lane edits to game/world, game/ai, game/render, vehicle_b.gdshader, vehicle_models.gd or vehicle_set.json before P2-165; platform cars get the new shader vehicle_p (a copy of vehicle_b) and join traffic only with --platform-cars=on; P2-345 to P2-347 wait for the gate.
Why: the street is being judged; a car lane edit must not move its numbers.
By: orchestrator.

- 2026-11-24 SUV feel numbers and damage scope.
Decision: the SUV row in GAME.md (150 to 170 km/h, 0 to 100 in 11 to 13 s, 100 to 0 in 40 to 46 m) is a Claude call; platform cars get dents and falling parts now, other vehicles keep dents at RELEASE; P3-013 keeps props, fire and blasts and reads the platform's damage state.
Why: the owner asked for bumper damage; the numbers come from published figures of the real class.
By: orchestrator.

- 2026-11-24 Time of day picker (P2-319).

- 2026-11-24 The owner judges the car body; the switch to an imported model is his call.
Decision: replaces the automatic gate in "Body sources and fallback": the critic still scores each car body, but a score under 7.0 never switches the source by itself. After 2 rounds under 7.0 the code body merges as a stand-in and a red notice with shots asks the owner to keep it or switch; P2-344 starts only on his yes. Car tasks run in their own lane in plan order (P2-324 next).
Why: owner 2026-11-24 (mmwuxdafy): "I feel I should decide if the car looks good and all rather than the score given by that person. They can give the score and all, that's okay, but if we want to switch to an imported model, that should be decision on me." and (mmwuxd7rm): "we can run a different agent just to build the cars, whatever plan we have. Build in that order."
By: orchestrator.

- 2026-11-24 P2-324: how the fit maps a platform car onto today's V2 tune.

### 2026-11-25 Car lane checks made lighter
Decision: the car builder runs only its own car tests and the replay fixture, no verify --quick per task. Car logic tasks are self-checked by the orchestrator (rerun the acceptance scenarios on the builder's commit). A car checkpoint (Sonnet verifier, verify --quick plus car scenarios on main) runs every 3 or 4 merged car tasks and before any car task that touches traffic or the street. Car look tasks keep a verifier each.
Why: Anmol 2026-11-25 asked why car tasks take 40 to 90 minutes; quick is 13 minutes and a verifier 15 to 20, and car logic acceptance is numbers a rerun proves. The checkpoint catches breakage of the old vehicles within a few tasks; the replay fixture catches it at once.

- 2026-11-24 P2-325: the suspension per axle in the V2 vehicle.

## 2026-11-25 P2-326 ladder_suv Ackermann 0.5
Decision: ladder_suv ackermann 0.5 (was 0.8). Why: 0.8 turned the inner wheel 7.8 degrees more than the outer at full lock; a real road car is 2 to 6 degrees, 0.5 gives 4.5, the turning circle is unchanged. By: builder P2-326.

## 2026-11-25 Fewer repeat checks
Anmol: "Do you think this report each and every time thing and verifying so much is good for the system or bad?" then "Oh man, that would be great. Let's do it." Decision: builders run only their task's tests and scenarios (no per-task `verify --quick`); logic, data, tooling and doc tasks are self-checked by the orchestrator; look tasks keep one verifier that reuses matching builder results; `verify --quick` runs as a checkpoint on main every 3 or 4 merged tasks, a red one makes a priority 1 fix task; layer rebuilds and bakes only when inputs changed, once at the end. Why: task medians went from 15 to 50 to 280 min, mostly from the same heavy checks run two or three times and queued on the game lock. Risk accepted: a fault can sit on main for up to 3 tasks before the checkpoint finds it.

## 2026-11-25 P2-327 rpm-only shifts
With the drivetrain, gears shift by rpm only (up at 3,900, down at 1,500, as ladder_suv says); at 100 km/h full throttle the car is in 3rd near 3,750 rpm. No part-throttle shift schedule yet (P2-342 drive feel). Why: the task says use the numbers as they are. The car cost over 0.0375 ms predates this task (0.048 without the drivetrain) and goes to P2-349.

## 2026-11-25 P2-348 kiosk triangle budget
cc_kiosk_sandstone kept within the medium prop 2,000 triangle budget (1,980) by dropping the chamfers of its 12 small stone brackets, to fit printed stock. Why: stock reads at walk-up range, bracket chamfers do not.

## 2026-11-25 P2-349 rig posed by camera level
The running gear is posed each tick only at the level the camera needs (all parts within 28.5 m, hubs and wheels past that, nothing out of view); arms, springs and frame are hidden past 25 m anyway. Saves about 0.018 ms a car (A/B in one session: all posed 0.0474, auto 0.0234). Why: posing every part of every car every tick was the cost rise after P2-326, not the drivetrain.

## 2026-11-25 Faster car lane
Anmol: "I think it can be faster. The car thing." The car chain P2-329 to P2-343 is mostly serial, so the time goes into per-run overhead (reading, lock waits, a verifier each). Decision: batch related tasks into one builder run (P2-330 with P2-331, P2-333 with P2-334, P2-337 with P2-338, P2-340 with P2-341), mark each done on its own; one verifier per look batch; P2-339's photo board and dimension sheet run now in the light slot. 15 runs become 11; estimate about 1 to 1.5 days instead of 2 to 3.
## 2026-11-25 P2-320 shop rooms: one pinhole and standing props, not modelled rooms
The shop insides stay the owner's photo rooms drawn by interior mapping, now with one pinhole camera for both axes (the old map scaled width and height by different depths, so the floor slid against the walls), the room size and view ray taken from the camera-relative position (the world position at 4 km lost half a millimetre and stepped the room in 2x2 pixel blocks: the smear and saw-tooth), gradients taken on the hit face with anisotropic filtering, and up to three prop boxes a room (gaddi, counters, tables, sacks; interior_rooms.gd PROPS) the ray meets before the walls. Why: shelves stay straight and the floor level from any angle at 1.5 to 6 m with no new meshes or bake; fully modelled rooms would be exact but plainer and about a week of work. Asked on the dashboard (notice N41) with this as the default; the owner's answer is applied when it arrives. Also: module_mesh bar() builds a sloped bar as a tube along its line (it drew the box round both ends: the black wedge plates over every awning).
Owner answer to N41 (2026-11-25, his words recorded in the inbox: "Can't these all shops actually be indented ... fold into a cube with an open top" and "I want you to send ChatGPT what we are trying to build ... this whole room look box opened up"): the golden street ground floor shops become real folded rooms from one unfolded box net image per trade (P2-350, cards tex_room_<trade>_net and _night). P2-320's shader rooms stay for upper windows and far shops and as the stand-in until the nets arrive.
## 2026-11-25 P2-321 shelters off the kerb, jaali beds closed all round
Owner note mmwut76xz. A kind may now keep a set distance off every kerb stone and the carriageway (`kerb_m` in dressing.json, tested on the exact kerb, road, parking, gore, joint and median triangles of the tiles): bus_stop keeps 0.3 m, so its plinth stands fully on the footpath about 0.6 m back from the kerb face; its recipe `out` went from 1.3 to 1.5 m to 2.0 to 2.3 m so the recipe still finds room. With the old 1.3 m most recipe shelters had been refused at the lane line, so the city had 209; at 2.0 m the class rate of 0.8 per 100 m would lay 1213 (one every 125 m of street, far denser than DTC stops), so the class `full` went to 0.15 to keep the city near its old count. The plot pass lists every overhang (metric.json `overhangs`) and golden_report.mjs fails on any on the golden street. The Chowk median's screened beds now close with a line of screens across each end, the side lines snapped to whole screens so the corners meet; the module's middle moves up to 3 m and its lines shorten until the ring closes past a lamp pole. More screens per bed: the blueprint's Chowk count of cc_jaali_screen went from 10 to 20 to 16 to 30 per 100 m (the owner's closed beds, not a scatter). No owner choice was needed: placement fixes only.
## 2026-11-25 P2-351 the street counts a kind that passed the one round rule
The counting rule that keeps a kind on the street (dress_input.mjs `placeable`, via `streetStanding` in tools/reality/scores.mjs) now accepts a kind whose latest counting score is a critic score of 7.0 or more with no line under 6, given on or after 2026-11-24 (`oneRoundPass`), as well as a counted pass of the 7.5 prop bar. golden_report.mjs approves such a kind for the street with the reason "one round rule". The score records are never changed: their `pass` and the asset library state keep the 7.5 prop bar, so the polish pass P2-308 still sees what is under 7.5. Why: the owner's one round rule (2026-11-24) merges a look task at 7.0 as done, "the bar for the golden street", but the counting rule still wanted 7.5, so every kind merged under it left the street at the next plot pass (cc_kiosk_sandstone at 7.25 after P2-348). Critic REDOs from before 2026-11-24 (billboard_scaffold 7.25, electric_pole 7.38 on 2026-11-20) stay off: they were redos under the old rounds; a new critic score brings them back. Judge and owner records keep their own pass.

## 2026-11-25 P2-328 exhaust
The exhaust pipe is drawn into the frame mesh (no draw call, no pose cost); exhaust effects and the engine note run on the player's platform car only, with CPU particles (18, no shadow); engine loudness is judged on the bus peak hold. The 8 engine loops are synthesized placeholders until the sfx_engine_d22_* cards are made. Why: the car budget is tight (0.0375 ms a car) and only the player's car is heard up close.
## 2026-11-25 P2-350 folded shop rooms: shell cut, one room mesh per tile, stand-in nets from the old photos
The bazaar kit's shops (Chandni Chowk) are real recesses: the opening is cut out of the tile's shell on the worker that builds it (the shell is one closed mesh, so a room behind the facade was hidden), and one mesh per tile holds every shop's box room (five panels facing in, 3 m deep, floor at the step's top, ceiling at the lintel), drawn with no shadow of its own because the shell round the opening throws the real one. The module's interior mapped quad is dropped in the kit shader by a flag on the room code (FOLD 32), so no module mesh changes and the placement layers need no rebuild. Each trade's owner net (one image, plus-shaped cross) is cut into three array layers (back; left and right halves; ceiling and floor halves: the slanted faces lose nothing at half the depth texels). Until the nets arrive the stand-in is the old room photo unfolded through its own pinhole for every face, floor and ceiling included (the brief named library floor and ceiling materials: the photo's own floor, with its borders and grout, read as the same shop; a plain tile floor read flat in the first shots), and that trade's P2-320 props stand as boxes sampling the photo. Other kits and upper windows keep the shader rooms. Why: the owner's folded box (2026-11-25); the cut and the room mesh follow the shell to every distance, so no far view shows a hole.

## 2026-11-25 P2-339 Bichhoo is the 2022-on shape
The Bichhoo traces the 2022-on Scorpio N shape from the owner's 14 photos, not the classic shape; its tailgate is top-hinged. The classic numbers in VEHICLE_PLATFORM.md sections 2 and 10 are superseded for suv_bichhoo by the body file's sheet. Parody make Mahabali (round shield with a scorpion tail, no letters), word mark BICHHOO. Why: the owner gave Scorpio N photos.
## 2026-11-25 P2-353 poles and cables: one bay stretched pole to pole, the kite leaves the bay
The golden street's electric poles stand on the market kerb on one lattice of 27 to 33 m (blueprint M2, M3: every 30 to 35 m; Street View 05: the pole at the kerb), three cable runs between neighbouring poles (7.85 m road face, 7.3 and 6.6 m back face; blueprint "dense bundles along the fronts"), and two lines across the road to two poles on the fort kerb (blueprint fort kit_cables 1 to 3 per 100 m; Street View 03 and 05: lines cross the road). Each span is the one 8 m kit_cables bay sheared along its chord with its sag kept vertical (dressing.gd record_xf), not a new long model: the owner accepted the bay (2026-11-20) and the props street hangs it as it was. Two consequences: the paper kite left the bay (a kite caught on a wire is one event; on every span it was a copy on every pole, and it stretched four times wide), and the coil hangs across the bay so a stretch never widens it; kit_cables went through the intake again (rescore due). Drops to the facades are laid only where a wall stands within reach under its roof and the drop keeps 5.8 m over any lane: on PD-01 the market fronts stand 22 m and more behind the kerb beyond the service lane and the kit buildings have no height in the plot pass, so none is laid there (follow-up). Every line keeps 5.8 m over a lane (CEA clearance for a low tension line across a street; measured 6.01 and 6.02 m) and 3 m over the ground.


## 2026-11-25 P2-329 body pack
Pack space is the front-axle ground point; the CUSTOM0 spare byte carries the lamp role; low beam and tail light follow kit_night (smoothstep 0.4 to 0.6) so no lamp glows by day; the hull fit counts only outward skin vertices (a convex hull spans the wheel openings by definition). Why: one contract for code-built and imported bodies (owner 2026-11-24).
## 2026-11-25 P2-355 the room nets load after the city is ready, the old photo stands in until they arrive
The folded rooms' nets (nine stand-in trades, about 2.4 s of one thread: photo decode 0.8 s, the unfold 1.2 s, S3TC 0.3 s) no longer start with the buildings system: world_stream.gd starts them once the city is ready, on two workers, and the boot's image wait leaves them out (the reel rig still waits for them). Until the array exists room_b.gdshader draws each panel and the stand-in props from the old room photo through its pinhole, which is what the stand-in net is unfolded from, so a room is never blank: the swap only sharpens the back wall. Not chosen: a disk cache of the built nets (a cold first boot in every snapshot, a file outside the tile set to keep in step) and dropping the nets for the pinhole for good (halves the back wall's texels and the owner's nets need the array anyway). The unfolded shops stay listed, not folded: almost all stand on a tile seam where their building's shell is in the neighbour tile (shells tile by the building's anchor, modules by where they stand); the fix is in the bake (follow-up). Why: P2-350's verifier measured the boot 1 s slower.

## 2026-11-25 P2-356 heat shimmer: first in the transparent pass, ground by the normal buffer
The full-screen heat shimmer draws first in the transparent pass (render_priority MIN and sorting_offset -1e6 on its node, stylised_b.gd make_shimmer) instead of masking it by the glass: it repaints the whole screen from the opaque copy, so anything blended before it vanished (car glass in the car bay views facing one way, 0 of 15,980 glass pixels); drawn first, every blended surface lands on top at no cost. Its ground mask moved from a world height band (0.3 to 2.2 m over y 0, which matched only the bay and the old style test; the city stands about 216 m up, so the shimmer moved nothing on the street since P1) to the normal buffer (faces up) and the eye height (0.4 m or more under the camera), so it shimmers the far road and not tree crowns or shed roofs. The car bay keeps its opt-out (its long plain floor; the car lane's call).

## 2026-11-25 P2-331 and P2-330 loft and versions
The loft uses z-plane stations and flat end faces met by G2 quartic corners; sections are polylines with quartic corners resampled in 6 sub-spans anchored at the corner apexes; raked noses are refused (loft_raked_end) until P2-340 adds them by shear. Platform car versions take pack part levels 1 to 3 plus a pack `far` proxy and draw with vehicle_p; bay_row measures at the game's 70 degree field of view.
## 2026-11-25 P2-358 main red tests: one landmark reach, frames between tests
The Godot test runner waits two frames after each test (game/tests/run_tests.gd), so a test that counts engine objects (test_streaming's build and dispose) no longer counts what earlier tests freed with queue_free: in the full suite 123 such objects were still pending when it took its "before" count (3122 before, 3024 after, the same over 3 runs at load 1.4 to 1.8), not a leak and not load. Landmark LOD ranges take one reach per landmark across all its levels (systems/landmarks.gd set_ranges, extending P2-316's one reach per level): with a reach per level the Red Fort's level 0 (589 m) ended 17 m before its level 1 (606 m) began. The P2-328 exhaust shimmer, the P2-329 platform body and glass shaders and the two P2-356 debug shaders are registered in game/data/materials.json (overlay_exhaust_shimmer; vehicle_p and vehicle_p_glass draw as vehicle_body and vehicle_glass; the debug ones under not_world).
## 2026-11-25 P2-359 a building's facade modules go to its shell's tile
The area generator puts every facade module of a building in the tile its shell goes to (the tile writer's rule, `tools/bake/tile/cutter.ts shellTile`: the tile of the footprint's centroid, or where each piece stands for the one shell over 200 m past its tile, which is cut into parts). Before, a module went to the tile it stood in, so a shop on a tile line had its wall in the neighbour tile's shell and the per-tile fold cut missed it (467 of 14,624 folded shops city-wide, 67 in the golden street's live ring; after the rebake 0 of 14,700). Not chosen: cross-tile fold holes (each tile would cut its shell for the neighbours' shops, which needs the neighbour's placements at build time and a second cut when it streams in later). Cost: a module may stand up to a building's reach past its tile's square (pilot: -107 to 410 m in tile metres, inside the 250 m tile margin), its cell's box grows with it, and the per-bay picks of the moved bays reshuffle (the hash reads tile metres). The north row of tile 5_-18 was one of these (its block's anchor is in 4_-18); it now folds, but it still stands 1.3 to 2.4 m over the road: the generator puts a building's ground floor at the highest ground under its footprint (`shellgen.ts groundY`), and this block runs about 100 m along the Chowk's slope. Left for a follow-up (ground floors stepped with the ground along a long wall), since it changes every building on a slope.

## 2026-11-25 P2-357 car cost judged against the same-run empty frame
The car step was made cheaper with exact rewrites (one RayCast3D a wheel, tunes read once a tick, Ackermann once a tick; replay fixtures exact). platform_susp_cost now judges against the same-run empty frame (reference 0.49 ms, not judged over 1.25x), because the raw number follows how fast the machine runs that boot, not the load average. Why: the same code read 0.034 ms at load 8 and 0.055 at load 2.
## 2026-11-25 P2-362 a shop's signs follow its room
The room stays the truth (it carries the goods spill, the folded room and the shop hours); the board follows it. The sign atlases are allotted by trade (make_signs.mjs: each kit's shop trades get cells of their own in the fascia, flex and glow groups, the rest of the fascia keeps the area's other boards for upper floors and walls), and the kit shader picks a shop's front board from its room's trade cells through a per-kit table (`sign_trade`, board_trades.gd), reading the room code the custom data already carries. Chosen over picking the cell on the CPU (no free channel in the custom data without changing every reader of it) and over changing which board piece a bay gets (that changes the placement layers, a 50 minute shimmer pass): no mesh, placement or library hash changes. A kit with more trades than a glow or flex group has cells (bazaar, gali, hotel, colonnade: 9 trades, 8 cells) draws its lightest trade's painted board cell on that piece; a trade no names file names (Lutyens homes and bookshops) is never given to a shop. Names for the missing trades (phone shops, utensils, tailors, chemists, sweets at ITO) were added to the area names files, invented and checked by the names test. The blade over a shop names its trade or a business that is no shop (a clinic, a repairer). The shader table is packed counts and cell numbers, no loop: a looped picker made the first boot after the shader change compile past the 10 s boot watchdog.

## 2026-11-25 RP-73 districts after the golden street: order, tasks and where they sit
Anmol: "How much time more till the sign off? For Golden Street, because I feel we have to start working on other districts fast, man. We're going too slow." Decision: the first three districts are PD-02 (Chandni Chowk east half), PD-07 (Kagazi Bazaar) and ST-01 (Ajmeri Gate forecourt), in that order, then the M01 route drive through PD-01, PD-07 and ST-01 as the new thing to play (P2-389). Why: PD-02 is the only zone the study gate already passes (same area, blueprint and target frames as PD-01, the Chowk recipes already dress it), so it starts the moment P2-165 passes and measures how fast the golden kit spreads; PD-07 and ST-01 are the next steps of the signed golden route (GOLDEN_STREET.md section 10) and make M01's drive final from the stand to the drop-off; CP-05 with a CP-01 quadrant is fourth and P2-166 plans it (its study P2-390 runs in the light slot now). Each district is one recipe: a light slot study (blueprint place, facts, views in harness/data/zone_views.json, target frames only where the kit is new, a delta list of at most 6 kinds, room trades), then build, anchors or delta props in one critic batch, dressing with its input-only routes, life by data, three lights, and a zone gate (look-judge, quiet window cost, a cost row in GOLDEN_STREET.md section 11, zones.mjs final, the Ready feed). One shared tooling task first (P2-365) makes the PD-01 scripts take a zone id. Builds depend on P2-165; the studies do not: they are data and docs only and run in the light slot now, so no build waits for one. New area trades get room net cards tex_room_<area>_<trade>_net and _night (P2-369). Leftovers go to one district polish batch (P2-391), never a task per item. The 28 tasks P2-166 must rewrite before they run now depend on P2-166 (they had only P2-165 before and would have started as written). Districts against P3: proposed (P2-166 decides, the owner's yes where marked) that P2 closes after the golden gate and these three zones, with P2's exit rewritten from every pilot area to that; the rest of the zones then run beside P3 and P4 in mission order, each before the mission task that claims it. By: planner, replan RP-73.
## 2026-11-25 P2-164 golden street lights: blueprint lamps, no cones in clear air, washed fort walls
Inside a zone of `game/data/street_lamps_fixed.json` (PD-01: the golden 150 m of Netaji Subhash Marg, from blueprint D1 and F1) the street lamp rig places no lattice pole on a car road; the blueprint's lamps stand there instead: 4 twin-arm masts on the median (the library model lamp_street_pole, critic 7.63, drawn by the rig, a head over each carriageway tipped 0.6 out so the pool lands on the lanes of a 10 m median) and the fort side poles every 35 m offset from them, less the one in the M01 auto rank. The rig still draws and lights them (one lamp system, no second pole: decisions 2026-11-20 P2-013 stand). A taken place slides along the kerb up to 8 m. The lamp haze cones are off (tune `cones` 0): the game's night air is clear (owner, pd01_stand_night); a smog weather may bring them back. The Red Fort's city wall is washed by ground floods at its foot at night (lib_surface `flood`, the wall parts' stone at level 0, the haze material's `floodlit` scaled on the far levels, a flood fixture every 30 m along the outer foot in the moat), not by SpotLights (some 80 lights for 2.4 km of wall). Pools: POLE_E 160 (110), SPOT_K 2.2, SPOT_SPEC 0.5 and the road's NIGHT_SPECULAR 0.3 for a matte dry road; on a zone street the street glow is 1.45 times the rig's, floor 0.9. Why: the task's fault list (faint pools, cone shafts, no floodlit wall, a sheen) and criterion 6 (lamp and fitting positions follow the blueprint); a per-zone data file keeps the lattice for the rest of the city.
By: builder P2-164.


## 2026-11-25 P2-332 panel cutter
Cuts are rects in the skin's (z, w) on a structured grid, each cut two lines; every border is a uniform 4-point chain so kinds join watertight; a sloped dark ledge under one side of each cut stops light leaks, paid for by a plain flange on the hidden underside lip; part budgets raised to roof 4,000, bumpers 4,500, glass 900 (car total 28,300 holds); panel face angle is a warning, not a fail. Why: the acceptance limits gaps, borders, slivers, faults and triangles, not face angle.
## 2026-11-25 P2-164 the Red Fort crossing gets its own mast
The crossing (X1) had no lamp: the median masts stop 31 m south and the next lattice pole is 38 m north, so the junction asphalt of pd01_crossing_chowk read 0.075 at 22:00. The owner's photo 09 (2026-11-18, current) shows a twin-arm mast at the crossing, about 20 degrees north of the Chowk axis with its arms spread across the view, so it stands at the north-west corner with its arms north and south: it is in the blueprint (X1 furniture) and in game/data/street_lamps_fixed.json (arms_deg 0). A crossing is lit one class higher than its road (road lighting practice for conflict areas), so its heads have 1.6 times a pole's energy and a 32 m reach (tip 1.0); the median masts keep 22 m. A median mast north of the crossing was tried first and changed nothing (0.076): its pools fall 18 m to the side of the view.

## 2026-11-25 District speed-ups: owner's calls
Anmol on the four options of RP-73: "A1 was a second street builder. I don't think we can do that right now" (usage limit); "Regarding one verifier per district, yeah, I guess we can do that. But it should be proper and not miss out things"; on the golden look as the target: "this is just one area of Delhi. Each area has a different vibe ... different type of shops ... I don't think we can do that. We can take some references and all, some things from our common prop library for this, but not all"; on no per-district sign-off: "I guess yes, but keep my sign-off for bigger checkpoints". Decision: (A) no second street builder: one street builder plus the car lane. (B) one verifier per district at its gate, thorough: it reads every task's shots and numbers in the district, not only the gate views, and a district with a new kind of place (new buildings, landmark) also gets a verifier on its buildings task. (C) every district gets its own study and target frames from dated photos of that place; only common props from the library and general references carry over, never the golden street's look as a target. (D) the look-judge's final makes a district final, no owner sign-off per district; the owner signs at bigger checkpoints: every 3 districts and every playable mission or route (the first after PD-02, PD-07 and ST-01 with the M01 route drive, P2-389).

## 2026-11-25 P2-363 audio cost judged by a script speed pass
platform_engine judges the audio script cost by a same-run GDScript calibration pass (judged = raw / (pass / 68 us)), not the empty physics frame, because the frame did not track script speed on a clamped boot. Over 1.25x the line it prints NOT JUDGED with the raw number; judged must stay under 0.04 ms on any boot.

## 2026-11-25 P2-420 dashboard play buttons
The dashboard's Test SUV buttons pass only args fixed in PLAY_CHOICES, looked up by id (POST /api/play?choice=<id>), never args from the request, so a button cannot run arbitrary game args. Owner: "I don't want a command like this. We have a button in dashboard".
## 2026-11-25 P2-364 the buildings inside the Red Fort are a landmark of their own
The owner (2026-11-25, his night view): the fort's inside held plain dark blocks. Every footprint inside the outer wall line and every marker structure there now leaves the tile massing and goes to the fort's kit as `interior`; the game builds them as a second landmark beside the fort (`red_fort_interior`, kit_build.gd `interior_of`) because the fort's 8 parts of 25,000 triangles are full with its wall (162k at level 0). Each building is named and given its kind by game/data/red_fort_interior.json (the map's markers name the museums, the ASI office and the palaces; the rest by floors and size) and built by its kind's recipe from dated Commons photos (lm_fort_*). The big barracks are grey stone with red brick arches as the 2014 to 2019 photos show, not one red: the red is in their arches, plinths and roofs. Footprints stay where the map has them. Night: palaces washed 1.8, barracks 0.9 from drawn ground floods, the workshops dark. The Lahori Gate's flag now flies south along the gate's face, its face to the Chowk (owner: "flag should be facing the street").
By: builder P2-364.


## 2026-11-25 P2-333 shimmer line and P2-334 triangle line
The 10 px shimmer line of P2-333 counts the body and glass that task builds; the 22 px on the older wheel mesh in bay_front34 is P2-326's fix. Round 2 must leave margin (8 px or fewer on the body). P2-334's "whole player body without wheels 31,000" reads as the body pack (27,706), since VEHICLE_PLATFORM.md keeps body, wheels and running gear as separate classes; whole car with wheels stays under 40,000 (39,036).
## 2026-11-25 P2-364 round 2: the buildings inside the Red Fort are three landmarks
With verandahs behind the arches, windows, doors, rails, jali and shop goods the inside came to about 225,000 triangles at level 0, over the hero rule's 8 parts of 25,000 for one landmark, and parts filled by room spanned the fort (the widest, 943 m, set every part's reach, so level 0 drew 670 m out). Now three landmarks, each 8 parts of the buildings round one middle with their triangles estimated before building (red_fort_interior.gd `_parts`, COST, PART_CAP): `red_fort_interior` (the palaces and Chhatta Chowk), `red_fort_barracks`, `red_fort_works`, all from kit_build.gd `interiors_of`. Levels: 0 to 130 m, 1 to 450 m, 2 to 1,500 m (plus the reach of the widest part, at most about 145 m): from the two heroes pose 530 m off the inside draws its plain level 2 behind the fort's wall. Each part switches with its own width (landmarks.gd meta `own`), casts no shadow past level 0, and every landmark part past level 0 is one surface (kit_build.gd `one_surface`: the keys all draw in the haze material there). Same machine window (load 8 to 9): landmarks_two_heroes red_fort_and_jama_masjid 0.623 and 0.636 ms on this branch, 0.748 ms on main; neither meets 0.5 ms at that load. The night wash takes a strength per surface (`flood` {key: strength, far}): marble and lime a third of the sandstone's, since their albedo is three times higher and the critic read them blown out with no source.

## 2026-11-25 Bichhoo before car damage
Car lane order: P2-339, P2-340, P2-341 (the Bichhoo references, shell and details) now run before P2-335 to P2-338 (body intake and damage). P2-342 (drive feel) still waits for the damage tasks, because it depends on them. Owner, asked whether to reorder: "ok naything is ok but whats the eta".
## 2026-11-25 P2-364 round 2 fix: the fort's inside keeps the look's materials to level 2
The verifier read fi_wide_day and fi_wide_night with the inside's far levels crisp saturated red and orange over the hazed wall (the owner's "red blocks" again). The haze material (landmark_haze) hazes those levels far less than the engine fog hazes the fort's level 0 wall and the ground round them from 80 m up, so the inside (kit `groups`) now draws levels 1 and 2 in the look's own materials with its fog, their night wash the recipe's `far` strength; level 3 stays in the far haze. The A/B on fi_wide_day showed the same buildings take the wall's haze with their real colours. The ground behind them reads darker than before; not traced in this run.
## 2026-11-25 P2-364: the Red Fort stone, warm red-brown by day, the night held
Owner: "too dark in daytime ... almost dark purple". Cause: P2-316's albedo #533b41 was a dark mauve (its blue over its green) tuned so that the 15:00 sun and grade turn it red-brown at 2 to 30 m. Wherever the sun is off the face (the plaza's west faces all morning, lit by the blue sky and the buff haze) it stayed a dull maroon purple. Now #644846 (light #70524f, dark #4a3534, the lodges with it, tone2 warm #dad5d0), 1.45 times the luminance. The wall's flood wash and the gate lamps are divided by that (red_fort_gate.gd LIFT), so 22:00 holds its value (plaza 0.35 to 0.36, 34 m 0.22 to 0.22; hue 5 degrees warmer). Measured on the wall face against the 2022-12-25 photo (hue 16.5, sat 0.36, value 0.60): 16:00 plaza hue 19.3, sat 0.45, value 0.61; 13:00 hue 20, value 0.52; 11:00 hue 20, value 0.40 (the face is in shade, backlit through the morning haze: the rest is the scene's shade and haze, not the stone). A first try at hue 14 (#644a42) drew 16:00 at hue 23 to 25.
## 2026-11-25 P2-309: load and frame time lines are judged only in a quiet window; counts always
verify.mjs fails a load time or frame time line over its fail budget only when perfwindow.mjs calls the window clean (1 minute load at or under 6; for frame time also the same-run reference within x1.25). In a loaded window the line prints WARN with the load and "not judged", the scenario stays ok, and the line is kept in `unjudged` (scenario, boot, report), which `task.mjs gate` refuses until a quiet rerun judges it. Why: four false fails on 20 Nov and every checkpoint since read load time against the machine, not the game; the gate still needs clean numbers. Two calls inside the rule: draw calls, triangles and GPU memory stay judged at any load (they do not change with the load, and hiding them would hide a real regression); a timed line inside its budget in a loaded window is a pass (load only makes it slower). Quiet sessions for the open perf lines: `perfwindow.mjs --session a,b` waits up to 60 min, polling every 2 min, never asks anyone to pause.

## 2026-11-25 Bichhoo shell layout (P2-340)
The pack lives in `game/vehicles/platform/packs/suv_bichhoo.gd`, not `body/bodies/` as the task text says: body_pack.gd loads every code pack from `packs/<id>.gd`. Panels own a per-body grid override (`panels.levels`) so a long body with many cuts keeps its triangle aim without changing the shared table the test saloon is judged on. The ladder_suv clearance range widens to 0.32 m for the traced 0.307 m sill; the 255/60 R18 tyres come from the body's needs, so the mule and the saloon keep the chassis default. The bumpers use the existing lofted bumper builder in plain shape: the cap code gives each end face one non-lofted part only, so a plain skin bumper would double the cap.

## 2026-11-25 Bichhoo body from an imported model
Owner: "I feel importing a 3D model would be a better idea rather than making it from scratch ... It's not looking good." The code-built shell (P2-340) is skipped after round 1 read as a rounded estate, not a Scorpio N. The Bichhoo body now comes through the import intake (P2-335, P2-344), first from the 2022 Scorpio N file the owner already gave (assets_inbox/vehicles_raw/2022_mahindra_scorpio-n.glb, CC-BY, 1.35 M triangles, the same model year as his 14 photos); a better file he finds goes through the same intake. Game budgets stay: player car 40,000 triangles with wheels, traffic 8,000 at level 0. Badges are stripped (Mahabali Bichhoo, no real mark). P2-341 and P2-342 are rewired by the planner (RP-80).

## 2026-11-26 Player car budget 80,000 triangles
Owner, on the imported Bichhoo looking broken after the cut from 1.35 M triangles: "if u are cutting quality will be lost and it will looks bad". Orchestrator call (offered as the recommended option; the owner asked what to download instead): the player's own car may use up to 80,000 triangles with wheels at level 0 (was 40,000), since only one is on screen; traffic level 0 stays 8,000 and the far levels stay. The extra goes to body panels, lamps, grille and wheels. Expected cost 0.1 to 0.2 ms on the M2; the import report measures it.

## 2026-11-26 Traffic car detail by distance
Owner, asked about near traffic at 15,000 triangles and the closest cars at full detail: "ok lets try this". Traffic level 0 (under 27 m) rises from 8,000 to about 15,000 triangles, with normal-map textures for fine detail; 3,000 from 27 m, 900 from 60 m, 250 from 150 m stay. The 2 or 3 traffic or parked cars nearest the player (beside it, walked up to, or about to be entered) swap to the full player version (80,000) and back when they leave that ring. Measured before it ships: target 0.3 to 0.5 ms more per frame on a busy street. Carried by the import (levels), P2-345 (traffic sets and cost) and P2-346 (promotion).

## 2026-11-26 Raw Scorpio N test pack keeps its real badges
Owner: "You don't have to remove brand logos and all, man. We'll do that later, not right now." The full-detail test pack suv_n_raw (his Play button test drive) keeps the file's badges and nameplates. The brand strip stays for every game pack (suv_bichhoo, traffic, parked) and runs on suv_n_raw before any public build; DEFERRED.md row: strip badges from suv_n_raw before release.
## 2026-11-26 Golden street balance pass (P2-307)
Decision: the balance pass tunes data only, once per count. Tall kerb kinds keep off the fixed view eyes (dressing.json `view_m`: tea_stall 12 m, electric_box 6 m; an electric box 4.4 m and a tea stall 7.3 m from pd01_market_fp_n's eye filled its foreground; the tune cleared the frame but did not lift that view's traffic median, which the signal phase of its 30 s window ruled; the count is now taken over a whole cycle, see the entry below). The Chowk crowd grows by 6 by day (people zones.json chowk_s 15 to 19, mouth_mid 2 to 4) so pd01_chowk_to_fort and pd01_chowk_mouth_w read 33 or more against their floor 30. The pd01_stand pose stays: since P2-292 split the rank, its camera stands in the free place 3.5 m from the nearest parked auto body (the P2-294 note predates the split). golden_pd01_fortedge.js reads the eye height at the camera's own spot (stream probe), not at the player 14 m behind. The Chowk prop line of the blueprint (cc_bollard_octagonal 140 to 170 per 100 m against 114 laid) is not re-tuned: the owner asked for bollards at equal spacing in P2-310, so the blueprint range is the stale side.
Why: one written place for every coupled count before the judge; each count tuned at most once, by data, so the judge reads one stable street.
By: builder P2-307.

## 2026-11-26 P2-307: market_fp_n vehicle count over whole signal cycles
2026-11-26 P2-307: market_fp_n vehicle count over whole signal cycles, as south_drive (2026-11-20), the 30 s window measured the red phase. golden_pd01_life.js counts pd01_market_fp_n over one whole cycle (cycleS of traffic('signals'), 72 s) in its own window after the 2 minute run, at day, dusk and night; the run's flow and mix stay 2 minutes and the 30 s numbers are still printed. Orchestrator's call on the P2-307 report.
## 2026-11-25 Imported body intake (P2-335, P2-344)
- The intake is a body mode of the vehicle build (`node tools/vehicles/build.mjs --body <id>`, code in `tools/vehicles/body/`), one parts map per file. A part is picked by node, material, class, side and a region tested on the triangle's connected piece (a bezel is never split); fused meshes are cut by `split` regions with a 4 mm gap. The Scorpio N file already has doors, tailgate, glass and lamps as nodes and the bonnet as its own piece; only the front wings and front bumper are fused, cut by one plane.
- Wheels (owner 2026-11-25: "I hope we'll use the proper wheels now from these models that I've shared"): the file's own tyre, rim and disc are the drawn wheels on the platform's wheel nodes, its caliper on the hub (the rig's knuckle then drops its own); the physics wheel stays ours; the measured radius and width go into the needs; centre cap marks are erased. The file has its own left wheel, so nothing is mirrored. This holds for every model the intake takes.
- Flanges (revised 2026-11-26 after the owner's "why does car look so shitty now"): a file whose doors and panels are its own objects (map `flange: "cut"`) gets a 6 mm dark flange only on the edges its map cuts (the wings from the front bumper); its own open borders are the artist's, and body_pack_check does not count them for such a pack. A fused file (an AI model, the test fixture) keeps a flange on every open edge. One triangle an edge. Positions snap to 1 mm so hairline seams weld.
- What made the first shots look broken, and the fixes: (1) glTF winds front faces the other way from Godot: the reader turns every triangle; (2) the file mixes windings: every triangle is wound to agree with its own normals; (3) the hidden part strip's flipped twins of double-sided faces fought with the faces once simplified (black shards): the intake keeps a double-sided face once; (4) the file's normals were made for 1.3 M triangles: each simplified level gets normals from its own surface, within 50 degrees of the file's (hard edges stay hard); (5) erase boxes took the tailgate panel under the lettering (holes): they now name only the badge nodes, and a mark pressed into a panel is smoothed by `fill`.
- Budgets (orchestrator and owner, 2026-11-26): the player's own car up to 80,000 triangles with its wheels and running gear (body_pack.gd CAR_TRIS_MAX 62,000 for the body; the pack carries its `car_tris`; part caps scaled 2.3 times, the interior never scaled and held to 2,500); traffic level 0 15,000 with the wheels (pack_models.gd BUDGET); the far levels unchanged.
- The full-detail pack suv_n_raw (owner 2026-11-26: "can u give me scorpio n 1m triangles one for now"): map `raw` keeps every triangle (no simplify, strip or flange, one level, 0.1 mm snap), body_pack_check skips budgets and flanges for it; real badges kept by the owner's request ("You don't have to remove brand logos and all, man. We'll do that later"): strip before release. Its colours and normals are packed in bytes so the file stays under 50 MB (45 MB). Play rows 'Scorpio N full detail' and 'on the course'.
- The rig's frame ends 0.18 m inside a body whose needs give its overhangs (an imported body is not centred on the car's origin: the frame stuck out past the front bumper), and the beam draws no rear caliper when the body brings its own.
- The hidden part strip tests a hinged part against its own triangles and the body against the body alone, so what a shut door or bonnet hides (apertures, shut faces, the bonnet's underside) stays for the open views.
- Packs are .glb files in `public/assets/vehicles/packs/` read from their bytes by `pack_import.gd` (the Godot importer drops `_CUSTOM0`).
- The ladder_suv ground clearance range widens to 0.32 m: the file's lowest point between the axles is its sill at about 0.30 m (no underbody below it), as the P2-340 entry already chose for the traced 0.307 m sill.
- An arch's centre is the file's own wheel centre lifted by the median circle fit (the four fits differ by a few cm: liners and lips are not round).
- The Scorpio N tailgate hinges at its top, as the reference board reads photos 02 and 06; the hinge is one line of the parts map if that proves wrong.

## 2026-11-26 P2-344 round 2: the Bichhoo's player level is a gentle cut
Decision (orchestrator's round 2 brief, the budgets that replace criterion 3's): the imported Bichhoo's player level is a gentle cut of the owner's file, 200,000 to 300,000 triangles with its wheels (body_pack.gd CAR_TRIS_MAX 270,000 for the body): every part is simplified with its open borders locked (each panel edge, window frame, pillar and trim layer stays where the file has it) at an error of about 5 mm, on the file's 0.1 mm grid, with the file's own normals at that level; the file's own cabin is cut to 25,000. Traffic level 0 stays 15,000, the far levels 3,000, 900 and 250. Badges: the game pack erases the real marks as whole pieces of their own mesh only (parts map `erase` with `pieces`; no `fill`, so the panel under a badge stays as the file has it) and puts the parody marks there from the plate sheet (Mahabali mark on the grille and the tailgate, BICHHOO on the tailgate right). suv_n_raw keeps its real badges (owner 2026-11-26).
Why: the round 1 cut (1.3 M to 75,000 with an unlocked pre-cut on a 1 mm grid) broke the B-pillar, the window frames and the rear quarter into shards and creases and turned the cabin into black blocks, and the raw car cost the same as the 80,000 one in the bay (CPU bound).
## 2026-11-26 Player Bichhoo cut gently, not to 80k
P2-344 round 1 measured the raw 1.3 M Scorpio N at p95 7.40 ms in the bay against 8.03 ms for the 80k cut (the scene is CPU bound; the GPU has room), while the 80k cut left shading shards on the pillars and window frames that the owner rejected the first time ("why does car look so shitty now"). Orchestrator call: the player's own car is cut gently, 200k to 300k triangles, with panels, frames and trim locked, so nothing breaks at 1 m; traffic level 0 stays 15k and the far levels stay. Measured again in the city before it ships; if a busy street p95 moves over 10 ms it comes down.

## 2026-11-26 P2-422: one sandstone for the Red Fort, and a day ground bounce on its faces
2026-11-26 P2-422: every part of the Red Fort (wall, gates, barbicans, and the buildings inside through red_fort_facade.gd) takes the one stone of red_fort_gate.gd (RED #6f4440, redder than P2-364's #644846, no blue over green); the inside's own orange (#9a5341) is gone, and its night wash is raised by the luminance ratio so the night holds. The library surface shader gets a `bounce` option (default 0, so no other material changes): the sunlit ground's light on a monument's upright faces by day (the street fill kit_room_day times the strength), set to 1.6 on the fort's stone.
Why: the owner saw two stones side by side (2026-11-26 shots 28 to 30); the morning shade on the west faces read value 0.40 against the dated morning photo's 0.52, and in the real forecourt that shade is lit by the sunlit plaza in front of it. The alternative, a brighter albedo, would push the 16:00 face past the photo (0.68 and over) before the 11:00 shade moved enough.
By: builder P2-422.

## 2026-11-26 Golden sign-off judged on the corridor; PD-01 surroundings after
The look-judge's first PD-01 verdict (not final, 151 findings) mostly judged blocks the golden tasks never touched: all 24 walk stops sat about 180 m north of the corridor, the market and Chowk board views never reached the packet, and the shots ran with street life off. Orchestrator call: the golden sign-off is judged on the golden scope (the corridor of GOLDEN_STREET.md, x 0.660 to 0.740 km, y 4.620 to 4.800 km, its ten fixed views, life on; P2-429 fixes the packet). Zone-wide final for PD-01 still needs the surroundings tasks P2-437 to P2-439, the t01 drive (waits on the KG-S1 bake) and the Jama Masjid edge. Order: P2-429, then the corridor fixes P2-430 to P2-433, the shared systems P2-434 to P2-436, then a golden-scope re-judge; P2-437 to P2-439 after.

## 2026-11-26 Judge scope and edges (P2-429)
`judge.mjs --scope golden` keeps the walk inside the blueprint's `golden.corridor` and writes `judgeScope` into the packet and the report; such a report signs the corridor only, and `zones.mjs final` refuses any report whose scope is not zone. Every judge shot run has life on. A boundary line inside a site compound (the Red Fort footprint, which the walk raster draws as one block) takes a fallback pose on the compound's open ground (`openSites`), the walk itself keeps the old raster so the zone walk does not change. Correction to the entry above: KG-S1 is baked (its block tiles 3_-22 and 4_-22 lie over game tiles 5_-21 to 6_-20, all in the index); t01 failed because its start stood inside the fort compound, 149 m from any road. The start now moves to the nearest road of PD-01 and t01 has 80 frames. The 'neighbour not baked' rule exists for a truly unbaked neighbour (blocksFinal false under the golden scope, true zone-wide).
Why: the golden sign-off must be judged on what the golden tasks built, and a judge input must never say a cause that the data does not show.
By: builder P2-429.

## 2026-11-25: Golden street signed off by Anmol
Quote: "install looks okay, so I think Golden Street is ready for sign up from my side. [asked to confirm: sign off now or after the fixes] Sign off now"
See harness/data/stages.json (stage golden).

## 2026-11-26 Car lane after the import (replan RP-80)
Owner 2026-11-25 (mmwwdc3f5): "I feel importing a 3D model would be a better idea rather than making it from scratch". Plan calls by the planner:
- P2-341 is kept, not skipped, and re-aimed at the imported Bichhoo's finish: its lamps lit by night, paint that takes any colour of the suv list, the Bichhoo badge and plates. It stays P2-333's follow-up, so the lamp partial closes on the car the player drives; the code lamp builders keep their 6.81 since no code body is planned. Why: the import leaves exactly those gaps (stripped badges, one fixed paint, lamps without roles), and skipping it would leave P2-333's partial with no live follow-up.
- P2-344 is now the Bichhoo's body, not a fallback. Its acceptance follows the 2026-11-26 budgets (player level 200,000 to 300,000, traffic level 0 15,000) and carries P2-335's level 1 gap line; the damage and mod lines moved to P2-336, P2-337 and P2-343, which did not exist yet.
- Damage P2-336 to P2-338, drive feel P2-342 and the build sheet P2-343 run on the imported pack, with the test_saloon kept as a unit test fixture. The dent cost line is 0.05 ms (was 0.03) for the gentle-cut body; the street drive's p95 is 10 ms, the 2026-11-26 line for the gentle cut. The pack's mass (950 kg from the kind table) is set to the sheet's 2,000 kg before tuning.
- Six more cars from the owner's files (Dzire, Ertiga, Baleno, Eeco, Triber, Alto 800; owner 2026-11-25: "How much time will it take to import all these cars in our game now?"): one reference task in the light slot (P2-446), two new chassis files because ladder_suv does not fit them (P2-447: mono_fwd front drive, van_rwd for the Eeco), one intake task per car (P2-448 to P2-453, the Dzire first as the most common Delhi car), and one task after the golden gate that puts them in traffic and parking (P2-454). The Innova and Endeavour files stay later (DEFERRED.md).
- Traffic levels keep only a simple cabin (400 triangles or less) behind tinted glass; the full interior is in the player level, which the player's car and the nearest traffic cars use (the 2026-11-26 near ring). Why: the owner asked whether traffic cars could skip interiors and show them up close (mmwwdzscy); the near ring already swaps those cars to the player level, so the traffic levels can drop the full cabin at no visible cost.
By: planner, replan RP-80.

## 2026-11-26 Six imported cars: sheets and the Triber name (P2-446)
Decision: the Renault Triber becomes the Raunak Tribe (mpv_tribe; Raunak is the make, Hindi for sparkle; Tribe a sound-alike, never the real mark). Unpublished numbers (gear ratios for five cars, some 0 to 100 and braking figures) are null with where we looked; the Dzire gear set is a marked proxy from the Z12E car; the Alto width keeps 1,490 mm until P2-453 checks it against the file. All six raw files are CC-BY 4.0 (BHP3D, Sketchfab), usable with credit.
Why: the intake tasks P2-447 to P2-453 need sourced numbers and a clear licence before any import.
By: P2-446.
## 2026-11-26 Builder count: two now, one after the car lane
Quote: "No, we can run for now, but after this, only two builders at a time. That too, until the card is built. After that, it will be one builder at a time only." (read "card" as "car").
Decision: the three agents running at the message (street builder P2-430 with P2-441, car builder P2-344, light slot P2-446) finish. After that, at most two builders at once: one street, one car. The light slot ends with P2-446. When the car lane tasks are built (CAR LANE goes OFF), one builder at a time. Verifiers and judges for those tasks still run.
Why: the owner's call on how much runs at once.

## 2026-11-26 P2-455 Bichhoo finish after the import
- The cut levels of an imported pack are wound to their normals again (finish.mjs `rewind`) and at the player level a corner normal more than about 75 degrees off its face takes the face's (`corners`). The black slivers on the door shut lines are the paint of the doors' rolled edges in shade (a class colour shader view showed it); a wider layer lock, a dark proximity lock, the strip turned off and a fold lock each changed them little or cost 30,000 to 160,000 triangles over the budget, so they are left as a follow-up.
- The Bichhoo's glass tint is 0.42 (the file's 0.82 hid the cabin and showed the far windows as flat dark blocks); the cabin gets a daylight fill on faces that look up (vehicle_p `cabin_fill`), the glass a night glow (vehicle_p_glass `night_glow`); the rear screen's heater lines are taken out (map `behind_glass` with `drop`); the player level keeps the file's normals (`gentle.normals` "file"), the cabin 11,000 triangles, the tailgate a finer cut (`gentle.part_err` 0.0004: the crumpled patch).
- Traffic level 0 of the Bichhoo is about 7,800 triangles (level 1 budget 6,000, wheels 320, tail lamps 450 and lenses 200) and the parked near band's level 2,000: the bay row's cost follows the triangles it draws (platform_row_cost_bands: close band 0.21 ms, near band 0.19 of 0.59); the 15,000 cap stays.
- The Bichhoo is a PLAY_CHOICES row with id `bichhoo` (POST /api/play?choice=bichhoo and the Play page's list), with no button of its own beside Play: the owner asked for one Play button (2026-11-25).
- Round 2: the shut-line slivers were found by casting the shot's own camera into the pack (tools/vehicles/body/shade.mjs, no Godot): the black pixels are door_fl's hem inner faces (paint, normals into the door, 1 to 2 mm behind the skin in the file) in front of the skin's cut chord (one door skin triangle runs a metre, its chord 7 mm inside the door's curve), drawn by vehicle_p as back faces; the specks are the dark frame under the door skin. Round 1's reading ("paint in shade") was wrong, so its `corners` rule now acts only past 90 degrees (`gentle.corners: 0`; at 75 degrees its 24,000 copies with the face's normal drew facets) and the sheet keeper (body/sides.mjs, `gentle.sides`) moves each hidden painted back face 8 mm deeper and each dark under-layer 8 mm back, never the skins and never through another surface. No triangle more. Painted back-face pixels over nine close views: 1,030 before, 537 after (the full file 562). Testing crossings at the vertices alone did not work (the crossing is inside the metre-long skin triangle) and was replaced.
- The paint takes the night city's glow by its reflected direction (vehicle_p `night_glow`), so the body is not one flat slab at night.
Why: the P2-344 critic's faults (veh_suv_bichhoo 6.69: light 5.5, detail 6.0) and the row cost over budget. Round 2: the P2-455 round 1 critic (6.88, wear 5.5).
## 2026-11-26 Corridor life in the fixed views (P2-432)
Decision: pd01_stand moves from the rank's free place (1335.6, -4189.8, heading 7) to the median's east edge level with the rank's south end (1323.5, -4168.8, heading 22), in every script, scenario pose and board view at once. The police closure of the forecourt is one mixed line each side of its opening (dressing.json points take `kinds` in order and a `gap`): yellow steel and red water barricades, never three of one kind in a row (tools/walk/identical_rows.mjs checks the ten views). The forecourt gets 4 cars a side in short lines square to the gate approach, noses to the road, and a painted sheet hoarding at each far corner (plot kit `site_sheet`, a pinned wall); billboard_scaffold is not used there: it is a torn roadside billboard on a mast, under the bar, and an ad hoarding does not stand on the Red Fort forecourt. The strip west of the northbound kerb north of the crossing is open frontage (rule ring pd01_nw_strip) with two-wheeler rows and tarp stalls.
Why: the camera in the rank's gap looked along the rank, so one auto hid the rest whatever the stagger (a 0.2 to 0.5 m stagger cannot clear a 1.4 m wide auto on the line of sight); C1 (2023-11-29) shows cars parked at the forecourt's sides seen face on and scaffold boards at its corners; owner photo 04 (October 2025) shows the market side open with stalls and two-wheelers, where the default rule had walled it.
By: builder P2-432.

## 2026-11-26 Denser Chowk and crossing (P2-444)
Quote: "Plus Chandni Chowk is supposed to be a dense place. I still see very less people and crowd traffic." (owner, golden walk 2026-11-26)
Decision: new targets in GOLDEN_STREET.md section 6 rows 9 to 11: the Chowk inside PD-01 70 to 110 people per 100 m by day, the crossing 50 to 80, the main road 40 to 70 vehicles a carriageway in 2 minutes, 8 to 14 cycle rickshaws a minute into the Chowk, Chowk views 40 to 90 people, the corridor 80 to 150 alive. Tuned once by data (people and traffic zones.json). The Chowk west of the PD-01 people zone stays empty until P3-028.
Why: the owner's walk; the numbers are read from the dated Chowk photos (owner 06 and 08, 2026-11-18) and Street View 01 (October 2025).
By: builder P2-444.
