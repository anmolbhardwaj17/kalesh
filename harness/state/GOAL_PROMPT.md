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

## Where it stopped (2026-11-26 19:00 IST, paused by the owner: "pause work for a while in a way that it can be restarted from there itself. Keep that downloading assets agent still on")

- Merged today: P2-429 (judge packet, PR 272), P2-446 (six car refs, 273), P2-344 partial (Bichhoo import, 274), P2-445 (judge file trim, exam 2026-11-26_1 passed 52 of 60, 275), P2-432 partial with P2-444 (corridor life, Chowk density, 276), P2-455 partial (277), P2-456 (red_fort.gd split, 278), P2-341 (Bichhoo lamps, paint, badge, 279; closes P2-333), P2-430 with P2-441 (night lights, floods, 280), P2-461 (crowd pool 300, 281), P2-431 (grade by light, 282), P2-462 (no mirrored decals, 283), P2-460 (Bichhoo close marks, 284; closes P2-335, P2-344, P2-455), P2-433 (market blocks, Lal Mandir roof, 285), P2-365 (zone scripts by zone id, 286), P2-336 partial (dents, 287; follow-up P2-465). Last green checkpoint: verify --quick 13 of 13 on main e7be917d.
- Paused, resume from the saved commits:
  - P2-436 corridor trees, round 1 (main checkout, branch task/P2-436-corridor-trees, commit 14bdcf26): the builder had built the neem and arjun crowns (game/assets/library/veg_tree_*) and was writing docs; not yet verified. Resume the builder with "continue this task from the current working tree".
  - P2-465 Bichhoo dent look, round 2 of 2 (.worktrees/cars, branch task/P2-465-dent-cost-look, commit ccaebe30): shape now reads bent (bonnet tented, bumper buckled), the builder was tuning the chip marks (too mirror-like, too much area). Notes: .worktrees/cars/harness/reports/verify_notes/P2-465_round1.md. Cost 0.399 ms under the 0.45 ms budget (decisions 2026-11-26).
  - P2-434 facade logic, round 2 of 2 next in the street lane (branch task/P2-434-facade-logic, commit 666e984b): move a clashing stair to the nearest clear bay instead of dropping it, keep plain-wall boards; notes harness/reports/verify_notes/P2-434_round1.md (main checkout, gitignored).
- Still running at the pause: the art agent (ChatGPT through Claude in Chrome) making the 44 waiting image cards into assets_inbox/<id>.png and ingesting them; its files (public/assets/textures, public/assets/manifest.json) sit uncommitted in the main checkout: commit them on main (git add public/assets harness/requests) when it reports, then spawn art-reviewer.
- Street order after: P2-434 round 2, P2-435 (shop fronts by the hour), P2-440 (moat), P2-442 (beacon), P2-443 (road patch), P2-428 (Red Fort finish), then the golden-scope re-judge with the owner notice; then PD-02 (P2-366, P2-370 to P2-375). Car order after: P2-337 with P2-338, P2-342, P2-343, P2-464, then P2-447 and the six car imports P2-448 to P2-453.
- Open fix tasks added today: P2-457 (judge misses into the judge file, after the re-judge), P2-458 (corridor vehicle cost), P2-459 (snapshot plots and playcopy --verified from a task branch), P2-463 (road lock mesh hash), P2-464 (row cost by mule ratio).
- Two builders at most (street and car); the light slot is ended (owner 2026-11-26).

## Where it stopped (2026-11-26 03:30 IST)

- GOLDEN STREET SIGNED by the owner 2026-11-26 ("install looks okay, so I think Golden Street is ready for sign up from my side" + "Sign off now"), recorded with stagesignoff golden. Notice N43 resolved. The /goal of the golden street is met.
- Merged today: P2-364 Red Fort inside (partial), P2-333/334 car parts, P2-339 Bichhoo refs, P2-163/309 perf judge and baseline, P2-425 full-detail Scorpio N, P2-307 balance pass, P2-426 rules row and digest cap, P2-427 Play opens the Scorpio N, P2-422 one fort sandstone (partial), P2-335 import intake (partial), P2-165 gate (partial: judge exam passed 54/60 on _exam/2026-11-25_3; PD-01 verdict not final, 151 findings).
- In flight at the handoff, saved as WIP commits (resume them: task.mjs next prints RESUME):
  - P2-429 judge packet for the golden corridor (life on, the 30 fixed views, corridor walk, edges), main checkout, branch task/P2-429-golden-judge-packet, commit e1d9767a.
  - P2-344 Bichhoo round 2 (player car cut gently to 200k to 300k, traffic 15k, fix pillar shards, tailgate patch, cabin), .worktrees/cars, branch task/P2-335-344-bichhoo-import, commit 93ed699e. Last round (2 of 2).
- Next street work in order: P2-429, P2-430 to P2-433 (corridor night, dusk, life, market blocks), the owner's walk notes P2-440 to P2-444 (moat, floodlight glare and ground spill, temple beacon, road patch, Chowk density), P2-434 to P2-436, golden-scope re-judge; P2-437 to P2-439 surroundings after. P2-428 Red Fort finish. Districts (P2-365 on) now allowed per the owner's A to D calls (decisions.md "District speed-ups").
- Modes: one street builder plus one car builder; dashboard runs from .worktrees/cars2 (detached at main) on port 4488; the Play button opens Meera in the full-detail Scorpio N (suv_n_raw, real badges, strip before release in DEFERRED.md).
- Never edit rules.json or brief_digest.json while a judge exam runs (knowledge line).

## Where it stopped (2026-11-25 10:30 IST, fresh session for the log size, 34 MB)

- Later on 2026-11-25: merged P2-164 (PR 256), P2-332 (255), P2-363 (257), P2-420 (258, dashboard Test SUV buttons). Running: P2-364 Red Fort interior (main checkout), P2-333 with P2-334 part builders (.worktrees/cars). The dashboard on port 4488 now runs from .worktrees/cars2 (detached at main 314a1979, its own play copy) because the main checkout is on a task branch; restart it from the main checkout once that is back on main. Owner calls on districts: decisions.md 'District speed-ups'. Back to one street builder plus one car builder (owner).

- Merged today since the last note: P2-320 (shop rooms level, PR 239), P2-321 (bus shelters, jaali, PR 240), P2-351 (one round rule counts on the street, kiosks back, PR 241), P2-328 (exhaust, PR 242), P2-350 (folded shop rooms from room nets, PR 243), P2-329 (body pack, PR 244), P2-353 (poles and cables, PR 245), P2-355 (room nets off the boot path, PR 246). P2-354 skipped (no load regression: bisect).
- P2-356 (PR 247), P2-358 (PR 248, godot 375/0), P2-330 done and P2-331 partial (PR 249, follow-up P2-361 A pillar loops) merged; street checkpoint 3 green (quick 13/13). P2-359 merged (PR 250: seam shops fold, 0 unfolded). P2-362 merged (PR 252, boards match rooms). P2-360 merged (PR 253, Red Fort far walls). Running at the handoff: P2-352 verifier (critic rescore of cc_median_fence, handcart, stall_tarp in .worktrees/verify at 19b7206f; branch task/P2-352-rescore-three-props for the records); P2-357 merged (PR 251, car step -33 percent). P2-332 builder (panel cutter; .worktrees/cars, branch task/P2-332-panel-cutter; look task, verifier after). Car checkpoint due (P2-330, P2-331, P2-357 merged since checkpoint 2). Car lane after: P2-363 (audio cost judged per boot), P2-333 with P2-334, P2-335, P2-336, P2-337 with P2-338, P2-339 finish, P2-340 with P2-341 (and P2-361), P2-342, P2-343. Added: P2-360 (Red Fort far walls).
- Car lane next: P2-358 (priority 1: exhaust_shimmer.gdshader not registered, test_materials red on main; test_streaming object count), P2-357 (car cost margin), then P2-332, P2-333 with P2-334, P2-335, P2-336, P2-337 with P2-338, P2-339 finish (light slot part on pushed branch task/P2-339-bichhoo-refs: criterion 3 needs the loft of P2-331), P2-340 with P2-341, P2-342, P2-343.
- Street lane next: P2-164, P2-163 (quiet-window frame cost and load: baseline load 9 to 10 s against the 10 s line), P2-307, P2-322, P2-165, then P2-308.
- Owner today: fewer repeat checks (project rules), faster car lane (batches), shop rooms as folded rooms from one unfolded box net image per trade (24 cards tex_room_<trade>_net and _night at the top of To make; he will make them later; a file drop replaces the stand-ins), 14 Scorpio N photos in harness/design/reference/owner/cars/suv_bichhoo/.
- Checkpoints: quick on main every 3 or 4 merges. Street merges since the last one: P2-350, P2-353, P2-355 (3): due next. Load-time reds track machine load (another project and our own runs): rerun once at load under 7.

## Earlier stop (2026-11-25 05:20, fresh session for the log size, 16 MB)

- Merged since the last note: P2-314 (limewash, PR 234), P2-325 (suspension, PR 233), P2-326 (running gear, PR 235), P2-327 (engine and gearbox, PR 236), P2-348 (Chowk goods, PR 237; closes partial P2-313 and P2-311). P2-270 dashboard agents fix (PR 232). P2-265 is done. Nothing is running; no agents registered.
- Running at the handoff: P2-320 builder (shop interiors and awnings, main checkout, branch task/P2-320-shop-interior-slant) and P2-349 builder (car cost, .worktrees/cars, branch task/P2-349-car-cost). If they are not running, `next` prints RESUME: check git status in that checkout and continue from the tree.
- New owner rule 2026-11-25 "Fewer repeat checks" (project rules GOLDEN STREET FIRST, decisions.md): builders run only their own tests and scenarios, no verify --quick; logic, data and tooling tasks are self-checked by the orchestrator; look tasks keep one verifier with no quick; `verify --quick` once every 3 or 4 merged tasks on main as a checkpoint. Count from here: 0 merged since the last checkpoint (car checkpoint 1 ran on 809a87cf: quick 12/13, the miss a load-time flake ok on rerun; car scenarios 7/8, the miss is platform_susp_cost).
- Car lane next: P2-349 (car cost back under 0.0375 ms a car, 0.050 now; lead suspect P2-326 rig posing every tick) before P2-328 (exhaust). .worktrees/cars is detached at main 809a87cf: `git -C .worktrees/cars switch -c task/<id>-<slug> origin/main`.
- Street lane: `next --lane main` prints P2-118 (mouse look, priority 1 bug) first; take the golden order unless it blocks the street: P2-320 (interior slant smear), P2-321, P2-164, P2-163, P2-307, P2-322, then P2-165, then P2-308.
- Another project on this Mac (nezumi-game) runs its own tests and game at times and pushes load to 15 to 22: judge load-time reds as load, rerun once.

## Earlier stop (2026-11-24 evening, fresh session for the log size, over 15 MB)

- Merged since the last note: P2-310, P2-301, P2-312, P2-315 (snapshot carries dress tiles), P2-317 (play copy carries public/ models, PR 226). P2-311 merged as partial (PR 225, critic 6.63); its follow-up is P2-316.
- P2-313 (Chowk shops open): round 1 FAIL, work and critic scores committed on branch task/P2-313-chowk-shops-open (02f5da02 plus the scores commit). Run round 2 there (the last round): brief with `task.mjs brief P2-313 --report harness/reports/verify_notes/P2-313_round1.md`. Pass line in the fail reason: rack and cartons critic 7.5 (now 5.56, 5.94), night step-foot white line and pools under shut shops, shop_gali_night_d2, kiosks open by day. On a second FAIL merge as partial with a fix task.
- P2-316 (Red Fort stone): round 1 FAIL 6.88, branch task/P2-316-red-fort-stone in .worktrees/p316 (critic at 9554cb08). Round 2 is the last: brief with `--report harness/reports/verify_notes/P2-316_round1.md` and give the verifier's numbers as the pass line: stone hue 5 to 10 and value about 0.45 at 2, 10 and 30 m by patch check; salt or stain foot band; soot or lime under the merlons; lodge cornice wedge and ledge stub at 3 m; rf_wide_day 3 runs for the stray far block. Merge main into the branch first. It shares stylised_b.gd with P2-313, so run them one after the other.
- P2-316 round 2 builder was started at 13:54 in .worktrees/p316 (task doing, attempt 2). If it is not running, `next` prints RESUME P2-316: look at `git -C .worktrees/p316 status --short`, make a fresh brief, and spawn the builder there with "continue this task from the current working tree" plus the pass line above. Clear the stale agents entry builder-P2-316 first.
- Order: P2-316 round 2 (running), P2-313 round 2, P2-314 (limewash), P2-164, P2-163 (quiet-machine frame cost plus the load-time reruns), P2-307, P2-165, then P2-308. P2-318 (crash feel, owner 24 Nov) after the golden street.
- Quick reds lately are load-time only (another project keeps load 10 to 40); judge them as load, re-measure in P2-163.

## Earlier stop (2026-11-22 02:00, stopped by the owner: "stop all work immediately, we'll continue later")

- P2-310 (owner early look fixes) was in progress, about 30 min in: its work is saved as a WIP commit ac1eacea on branch task/P2-310-owner-layout-fixes (the builder was starting the game side of the raised Chowk strip). Resume it from that branch with the same brief; nothing else was running.
- Merged since the last note: P2-304 (tests once per tree, PR 219), P2-306 (snapshot reuse, PR 220). Added from the owner's early look: P2-310, P2-311 (Red Fort front and barricades), P2-312 (landmark haze in fly mode); his photos in harness/design/reference/owner/2026-11-22_early_look.
- Order: P2-310, P2-301, P2-311, P2-312, P2-164, P2-163, P2-307, P2-165, then P2-308.

## Earlier stop (2026-11-22, fresh session for the log size, 46 MB)

- Merged and done since 19 Nov: P2-159, P2-264, P2-156, P2-013 (with P2-299 people fix and P2-296 cost fix), P2-161, P2-162, P2-292, P2-275 and P2-298 (fort edge, Lal Mandir), P2-160 (golden props, PR 218), P2-305 early look (notice N39, 3 shots in progress/). P2-265 flicker is a partial: its follow-up is P2-301; run `task.mjs done P2-265` when P2-301 is done.
- Process review (Fable, harness/reports/process/process_review_2026-11-21.md, local): applied per the owner ("Bro u can decide best I feel"). Done: task plan (RP-59), agent instructions (tests once, verifier reuse and depth, leftovers to P2-308, coupled counts balanced once in P2-307, golden-only scope, right-size rule), acceptance cut. Still to do: split decisions.md into a short current file plus the archive (P2-127 or the light slot), trim CLAUDE.md to the live loop, and the builder tasks P2-304 (tests once per tree), P2-306 (snapshot reuse), P2-309 (clean-window perf).
- Mode: ONE BUILDER PLUS ONE VERIFIER (owner 2026-11-21). Stop each agent (TaskStop) and its wait loops at hand-back.
- Order to the owner's hands: P2-304, P2-306, P2-301 (golden prop finish batch: model flicker, near-shadow check, clone re-measure), P2-164 (day, dusk, night, named fault list), P2-163 (quiet-window frame cost), P2-309 if needed, P2-307 (balance pass of the 17 rows), P2-165 (judge exam, verdict, red notice). Then P2-308 polish batch. `next` may print bugs first (P2-270, P2-118): take the golden order unless a bug blocks the street.
- Dressing cost line is 0.65 ms with near shadows (decision 2026-11-21); the Chowk mouth reads 0.59 to 0.70, noise-limited.

## The prompt

Kalesh golden street, unattended, until the golden street (the Red Fort crossing, PD-01) is in Anmol's hands for sign-off. Complete only when all of these are true and shown in the transcript:

Done before this run: P2-076, P2-147, P2-158, P2-267 and everything listed in decisions.md up to 2026-11-19. Parked by Anmol on 2026-11-19 (DEFERRED.md, not needed): P2-064, P2-151, P2-157, P2-140, P2-115, the reels and the process tooling.
First resume the two stopped tasks from their saved commits: P2-159 (street build, main checkout) and P2-264 (walk-up props, only the bollard left, .worktrees/lane2). Then P2-156 and P2-013 must be done and merged.
Golden street P2-159 to P2-164 done and merged: buildings, ground, kerbs, props, parked and moving traffic (current vehicle models as stand-ins), people and sound, day, dusk and night, to the numbers in harness/design/GOLDEN_STREET.md; inside the M2 budgets (p95 frame under 12 ms, draw calls under 3,500) measured on this Mac. P2-265 done (flicker on the golden views).
The changed judge sits one more exam, then P2-165 is done: the look-judge's verdict on the street is written (final or not, with reasons; vehicle looks are 'later'); every finding fixed or listed with a fix task.
A red dashboard notice asks Anmol to walk, drive and sign the golden street, with eye-level shots in day, dusk and night, and the terminal tells him. Do NOT record his sign-off; when he signs: node harness/bin/task.mjs stagesignoff golden "<his exact words>".
If Anmol changes a target, scope or rule, his words in decisions.md replace the matching text above.

How to work:

Follow CLAUDE.md, its modes (ONE BUILDER PLUS ONE VERIFIER; GOLDEN STREET FIRST, LIGHT PROCESS; LIGHT SLOT), decisions.md and knowledge.md. First read harness/state/GOAL_PROMPT.md "Where it stopped" and run node harness/bin/task.mjs status.
One builder at a time (owner 2026-11-21), plus one verifier only for tasks that change what is seen or played. Register every agent with agents.mjs set and clear it at hand-back. Opus for builders and planners, Sonnet for verifiers and small mechanical work. Fable only if Anmol raises the budget.
Fix targets are a number in the task's own area, at most 2 rounds, then merge what works and list the rest with a fix task. Prop pass bar 7.5, no line under 6. A task that fails twice gets a root cause check.
The map is signed and locked: any road or block move goes to Anmol first as a notice with a recommended default.
Quality bar: FIDELITY_BAR.md and OWNER_EYE.md, a frame that sits next to Watch Dogs 2 or GTA V, in stylised B. Photos are references for kind and condition, not a copy list; owner and Google photos stay gitignored. Agents build props in code as real meshes; Anmol gives only vehicles, the player and hero characters. Builder self-scores never count; critic scores enter through node harness/bin/reality.mjs critic <report>.
Launch every builder, verifier and judge with the unchanged output of node harness/bin/task.mjs brief <id> made just before launch. Read every shot yourself at about 1600 px before showing it; keepshot.mjs for shots that move the game forward; playcopy.mjs --verified after merges.
Never wait for Anmol. One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
