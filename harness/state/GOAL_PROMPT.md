# Goal prompt: four lanes (2026-11-27)

## Where it stopped (2026-11-27, about 19:25 IST, owner cleared the session)

Four builders were stopped mid run by the clear. Their work is uncommitted in each checkout's working tree: resume each with `task.mjs next` (it prints RESUME) or spawn the builder with "continue this task from the current working tree" plus `task.mjs brief <id>`. Check `git status --short` in each first.
- Main checkout, branch task/P2-547-red-fort-night-lights: P2-547 Red Fort night lights (owner screenshot harness/reports/owner/2026-11-27_red_fort_night_lights.png). Started 19:08.
- .worktrees/lane2, branch task/P2-371-pd02-anchors: P2-371 round 2 (white marble front, large gold domes, gateway doors, forecourt paving, pd02_dome_from_east). Round 1 committed 9584cf05 (not merged: the front read as a beige fort wall). It was running the layers pass (about an hour). After it: merge, then P2-372 to P2-375.
- .worktrees/map, branch task/P2-553-city-at-speed: P2-553 (stream_far_200, the frame store, snapshot and play copy carry tiles_city). Then P2-554 far rings on the whole map, P2-567 join carve, P2-469 onward.
- .worktrees/cars, branch task/P2-452-triber: P2-452 the Triber import. Then P2-453 Alto, P2-545 exhaust smoke, P2-543 camera, P3-005 car entry, P2-568 to P2-571 the owner's downloaded cars (converted by P2-566 in assets_inbox/vehicles_raw/owner_2026-11-27/).

Merged 2026-11-27 (PRs 306 to 333): far rings in three parts, lock deadlock, incremental bake, boot part 2, load by district (kits), the PD-01 stutters, the Dzire, Ertiga, Baleno and Eeco with Maroota badges and the merged rig, the small car and Bichhoo kerb ride, the car format converter, shop fronts by the hour, rim tiles and the whole map in normal play. The play copy 5b8b6013 carries the whole map (tiles_city copied in by hand; P2-553 automates it). Notice N46 told the owner.

Open owner notes as tasks: P2-543 camera, P2-545 exhaust, P2-546 traffic slide, P2-547 Red Fort lights, P3-005 car entry. Last checkpoint ee7ccae4 red only on the inspector test (P2-560). Fable budget 62 of 62.

## Next goal command (2026-11-27, paste after /clear)

Read "Where it stopped (2026-11-27)" below first; it is written at the handoff, when every builder of the session has merged.

```
/goal Kalesh: resume from harness/state/GOAL_PROMPT.md "Where it stopped (2026-11-27)", then finish the golden street fixes, the rough whole map, PD-02 (Chandni Chowk east half) to its zone gate and the car lane, unattended, in four lanes. Complete only when all of these are true and shown in the transcript:

1. Each lane resumed from the handoff: every task named there merged, done or partial with a follow-up.
2. Golden street (main checkout): P2-435 shop fronts by the hour, P2-434 facade logic (its last round), P2-442, P2-443, P2-428, P2-547 Red Fort night lights (owner screenshot), P2-546 traffic that slides sideways. Then a golden-scope re-judge: verdict written, every finding fixed or listed with a fix task, a dashboard notice with day, dusk and night shots.
3. Rough whole map (.worktrees/map, lane map), the plan reviewed on Fable (decisions.md 2026-11-27): P2-552, P2-468, P2-553, P2-554, P2-469, P2-471, P2-470, P2-555, P2-556, P2-472, P2-473, P2-557, P2-476, P2-474, P2-559. The play copy refreshed with a notice to the owner when P2-468 and P2-553 merge and at each later step. P2-475 and P2-558 after the PD-02 gate.
4. PD-02 (.worktrees/lane2): P2-371 to P2-375 built from its own study and targets, to its zone gate: look-judge verdict in three lights, measured cost, notice to the owner. Then P2-477 checks the zone batches against PD-02's measured pace.
5. Car lane (.worktrees/cars): P2-549 small car ride over kerbs, the imports Triber and Alto (P2-452, P2-453), P2-545 exhaust smoke, P2-543 lower chase camera and a C key camera cycle, P3-005 getting into the car, then the car follow-ups P2-539, P2-551, P2-532, P2-526.
6. The owner's notes of 2026-11-27 (P2-543, P2-545, P2-546, P2-547, P2-549) each shown fixed at his own view, before and after.
7. Between tasks, the scaling follow-ups P2-533, P2-534, P2-536, P2-542, P2-544 and the bug P2-560 fill a lane that would otherwise wait.

How to work: follow CLAUDE.md and its modes (FAST BUILD; FOUR LANES: main street, lane2 PD-02, cars, map; GOLDEN STREET FIRST, LIGHT PROCESS working rules). First run node harness/bin/task.mjs status. Register every agent with agents.mjs set and clear it at hand-back. Opus for builders and planners, Sonnet for verifiers, Fable only when the owner adds runs. Builders time-boxed at 90 minutes; merge once the task's own checks are green, the orchestrator has rerun them and read its shots; leftovers go to a follow-up task. A Sonnet checkpoint verifier on main every 3 or 4 merges, critic scores only through reality.mjs critic. Launch every agent with the unchanged output of task.mjs brief made just before launch. Never run npm install while builders run. Read every shot at about 1600 px before showing it; keepshot.mjs for shots that move the game forward; playcopy.mjs after merges. Never wait for Anmol. One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
```

# Goal prompt: after the golden street

Paste the block below after `/goal` (saved 2026-11-26, after the golden sign-off).

```
Kalesh: finish the golden street fixes and the Bichhoo, then take the first district (PD-02, Chandni Chowk east half) to its zone gate, unattended. The golden street is signed (2026-11-26). Complete only when all of these are true and shown in the transcript:

1. Resume the two saved tasks from their commits: P2-344, the Bichhoo from the imported Scorpio N, round 2 of 2 (.worktrees/cars, branch task/P2-335-344-bichhoo-import, commit 93ed699e). P2-429, the judge packet for the golden corridor (main checkout, branch task/P2-429-golden-judge-packet, commit e1d9767a). Read harness/state/GOAL_PROMPT.md "Where it stopped (2026-11-26 03:30 IST)" first.
2. Bichhoo: P2-344 merged. Done, or partial with a follow-up. The player car is cut gently (200k to 300k triangles), clean at 1 m against suv_n_raw, with its own wheels. Traffic level 0 is 15k. The badges are stripped in the game pack. An independent critic score is recorded. The owner can drive it from the Play button.
3. Golden street fixes merged:
   - P2-429 to P2-436 (corridor night, dusk, life, market blocks, facade logic, shop fronts by the hour, trees);
   - the owner's walk notes P2-440 to P2-444 (moat, floodlight glare and ground spill, temple beacon, road patch, Chowk density);
   - P2-428 (Red Fort finish).
   Then a golden-scope re-judge: the verdict is written, and every finding is fixed or listed with a fix task. A dashboard notice shows the owner the re-judged street with day, dusk and night shots. P2-437 to P2-439 (surroundings) may follow after.
4. First district: P2-365, then PD-02 (P2-366, P2-370 to P2-375) built from its own study and targets (owner 2026-11-25: each district has its own look; only common props carry over). It runs to the PD-02 zone gate: the look-judge verdict in three lights, the measured cost, and a notice to the owner. The owner's sign-off comes every 3 districts, not per district.
5. Car lane after the Bichhoo, per the plan: damage P2-336 to P2-338 (P2-337 with P2-338 as one run), then P2-342 drive feel, P2-343 build sheet. Import the other big cars (Dzire, Ertiga, Baleno, Eeco, Triber, Alto) through the intake with their own wheels, as planned in the backlog.

How to work: Follow CLAUDE.md, its modes (one street builder plus one car builder; GOLDEN STREET FIRST, LIGHT PROCESS working rules; LIGHT SLOT), decisions.md and knowledge.md. First run node harness/bin/task.mjs status. Register every agent with agents.mjs set and clear it at hand-back. Opus for builders and planners, Sonnet for verifiers and small mechanical work. Fable only if Anmol raises the budget. Fix targets are a number in the task's own area, at most 2 rounds, then merge what works and list the rest with a fix task. Look tasks get one verifier; logic, data and tooling tasks are self-checked. verify --quick runs on main every 3 or 4 merges. Never change rules.json or brief_digest.json while a judge exam runs. The map is signed and locked: any road or block move goes to Anmol first as a notice with a recommended default. Quality bar: FIDELITY_BAR.md and OWNER_EYE.md, a frame that sits next to Watch Dogs 2 or GTA V, in stylised B. Builder self-scores never count; critic scores enter through node harness/bin/reality.mjs critic. Launch every builder, verifier and judge with the unchanged output of node harness/bin/task.mjs brief made just before launch. Read every shot yourself at about 1600 px before showing it; keepshot.mjs for shots that move the game forward; playcopy.mjs --verified after merges. Never wait for Anmol. One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
```

# Goal prompt: the golden street

Paste the block below after `/goal` to restart the golden street run. Saved 2026-11-19 when the owner paused the run.

## Next goal command (2026-11-26 23:00 IST, paste after /clear)

```
/goal Kalesh: resume from harness/state/GOAL_PROMPT.md "Where it stopped (2026-11-26 23:00 IST)", then finish the golden street fixes, show the owner the whole map, and take PD-02 (Chandni Chowk east half) to its zone gate, unattended. Complete only when all of these are true and shown in the transcript:

1. Resume the two saved tasks from their commits: P2-436 trees round 2 of 2 (main checkout, branch task/P2-436-corridor-trees, commit b08c86e7), then its verifier with critic scores; P2-467 Bichhoo damage follow-up (.worktrees/cars, branch task/P2-467-damage-readable, commit a49e4baa). Each merged, done or partial with a follow-up.
2. Golden street fixes merged: P2-434 round 2 (branch task/P2-434-facade-logic, commit 666e984b), P2-435, P2-440, P2-442, P2-443, P2-428. Then a golden-scope re-judge: verdict written, every finding fixed or listed with a fix task, and a dashboard notice with day, dusk and night shots.
3. Rough whole map (owner 2026-11-26: "show something there so that at least I can get overall feel of the game"): P2-468 to P2-474 merged, right after P2-435. Every area streams in normal play with real roads, heights, kerbs, footpaths, road paint, ground by area, planted verges with flower borders and trees. The play copy is refreshed as soon as P2-468 merges, with a notice to the owner. P2-474's whole-map fly and drive pass. P2-475 and P2-476 after the PD-02 gate.
4. PD-02 (P2-366, P2-370 to P2-375) built from its own study and targets, to its zone gate: look-judge verdict in three lights, measured cost, notice to the owner. Then P2-477 checks the zone batches (harness/design/ZONE_BATCHES.md) against PD-02's measured pace.
5. Car lane: P2-467, then P2-337 with P2-338 as one run, P2-342 drive feel, P2-343 build sheet, P2-464, P2-447, then import Dzire, Ertiga, Baleno, Eeco, Triber, Alto (P2-448 to P2-453) through the intake with their own wheels.

How to work: follow CLAUDE.md and its modes (two builders, street and car, until the car lane is built, then one; GOLDEN STREET FIRST, LIGHT PROCESS working rules). First run node harness/bin/task.mjs status. Register every agent with agents.mjs set and clear it at hand-back. Opus for builders and planners, Sonnet for verifiers. At most 2 rounds per task, then merge what works and list the rest with a fix task. Look tasks get one verifier; logic, data and tooling tasks are self-checked. Run verify --quick on main first (a checkpoint is due), then every 3 or 4 merges. The map is signed and locked. Critic scores only through reality.mjs critic. Launch every agent with the unchanged output of task.mjs brief made just before launch. Read every shot at about 1600 px before showing it; keepshot.mjs for shots that move the game forward; playcopy.mjs --verified after merges. Never wait for Anmol. One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
```

## Where it stopped (2026-11-26 23:00 IST, paused by the owner for a fresh session)
- Nothing runs. Both builders stopped mid run, work saved as commits and pushed:
  - P2-436 trees, round 2 of 2 (last): main checkout, branch task/P2-436-corridor-trees, commit b08c86e7. Round 1 verifier notes harness/reports/verify_notes/P2-436_round1.md (gitignored, in the main checkout): arjun 6.13, asset_plan test red, shadow steps 4.2-4.6 px, India Gate vegetation 1.09 ms. Round 2 approach: arjun two mass layers, tighter first cascade plus soft leaf shadows, crown LOD by distance. It was in its final npm test. Resume the builder from the commit, then the verifier with critic; after round 2, merge (done or partial with a follow-up).
  - P2-467 Bichhoo damage follow-up, round 1: .worktrees/cars, branch task/P2-467-damage-readable, commit a49e4baa. It was in a measured cost run. Resume the builder from the commit.
- Merged today since the earlier pause: PR 288 (P2-465 partial). Plan on main c2190b3d: rough whole-map pass P2-468 to P2-476 (the whole map is already baked as frame tiles; P2-468 makes normal play stream them) and zone batches (harness/design/ZONE_BATCHES.md, P2-477).
- Street order: P2-436, P2-434 round 2 (branch task/P2-434-facade-logic, 666e984b), P2-435, then the rough whole map P2-468 to P2-474 (owner asked to see every area), then PD-02 P2-366, P2-370 to P2-375 with P2-440, P2-442, P2-443, P2-428 between; golden re-judge after; P2-475, P2-476 after the PD-02 gate.
- Car order: P2-467, P2-337 with P2-338, P2-342, P2-343, P2-464, P2-447, then imports P2-448 to P2-453.
- Two builders (street, car) until the car lane is built, then one. verify --quick checkpoint due on main (last green e7be917d; merges since: PR 286, 287, 288).

