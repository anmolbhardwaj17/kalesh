# Goal prompt: the golden street

Paste the block below after `/goal` to restart the golden street run. Saved 2026-11-19 when the owner paused the run.

## Where it stopped (2026-11-19, night: stopped by the owner, "stop work wherever it can be stopped safely")
- Merged today: P2-076 (PR 200), P2-147 (201), P2-267 relight fix (202), P2-158 golden blueprint (203), prop bar 7.5 (204).
- The cut (owner: "Okay, then yes, cut it."): golden street first, light process; modes in one block in the project rules; parked in DEFERRED.md: P2-064, P2-151, P2-157, P2-140, reels P2-167 to P2-182, process tooling (10 tasks), and P2-115 vehicles (owner: vehicles not final; P2-161 uses stand-ins, the judge marks vehicle looks later). Two builders plus one verifier.
- Prop bar 7.5 for every prop (owner). With it the jaali, lamp and planter pass; P2-155 is at 14 of 15, only cc_bollard_octagonal (7.38) is left.
- In flight, stopped and saved unverified (pushed): P2-159 street build at b12d2543 on task/P2-159-golden-street-build in the main checkout (its rebake tiles 099142ac9bcd97 are in game/world/tiles; still to do: golden views, quick, report, verifier). P2-264 at a8291820 on task/P2-264-walkup-props in .worktrees/lane2 (bollard only, then quick and a critic score). Resume each from its commit; task notes say what is left.
- The main checkout is on task/P2-159-golden-street-build, not main. The dashboard runs from it.
- Next after these: P2-156, P2-013, P2-162, P2-163, P2-160, P2-161, P2-164, P2-265, P2-268, P2-269 (templates), P2-270 (dashboard agents path: until fixed, copy harness/state/agents.json into .git/harness-state/harness/state/ after agents.mjs set), the judge's exam, P2-165. Then P2-271 (benches by area) and P2-266.
- The play copy is 12 h old (cfc652c0): run playcopy.mjs --verified once P2-159 merges.
- Open notice for the owner: N34 (subway at the Red Fort: default, entry built but shut).

## The prompt

Kalesh golden street, unattended, until the golden street (the Red Fort crossing, PD-01) is in Anmol's hands for sign-off. Complete only when all of these are true and shown in the transcript:

Done before this run: P2-076, P2-147, P2-158, P2-267 and everything listed in decisions.md up to 2026-11-19. Parked by Anmol on 2026-11-19 (DEFERRED.md, not needed): P2-064, P2-151, P2-157, P2-140, P2-115, the reels and the process tooling.
First resume the two stopped tasks from their saved commits: P2-159 (street build, main checkout) and P2-264 (walk-up props, only the bollard left, .worktrees/lane2). Then P2-156 and P2-013 must be done and merged.
Golden street P2-159 to P2-164 done and merged: buildings, ground, kerbs, props, parked and moving traffic (current vehicle models as stand-ins), people and sound, day, dusk and night, to the numbers in harness/design/GOLDEN_STREET.md; inside the M2 budgets (p95 frame under 12 ms, draw calls under 3,500) measured on this Mac. P2-265 done (flicker on the golden views).
The changed judge sits one more exam, then P2-165 is done: the look-judge's verdict on the street is written (final or not, with reasons; vehicle looks are 'later'); every finding fixed or listed with a fix task.
A red dashboard notice asks Anmol to walk, drive and sign the golden street, with eye-level shots in day, dusk and night, and the terminal tells him. Do NOT record his sign-off; when he signs: node harness/bin/task.mjs stagesignoff golden "<his exact words>".
If Anmol changes a target, scope or rule, his words in decisions.md replace the matching text above.

How to work:

Follow CLAUDE.md, its modes (TWO BUILDERS PLUS ONE VERIFIER; GOLDEN STREET FIRST, LIGHT PROCESS), decisions.md and knowledge.md. First read harness/state/GOAL_PROMPT.md "Where it stopped" and run node harness/bin/task.mjs status.
Two builders at once (main checkout and .worktrees/lane2) on tasks that touch different files, plus one verifier only for tasks that change what is seen or played. Register every agent with agents.mjs set and clear it at hand-back. Opus for builders and planners, Sonnet for verifiers and small mechanical work. Fable only if Anmol raises the budget.
Fix targets are a number in the task's own area, at most 2 rounds, then merge what works and list the rest with a fix task. Prop pass bar 7.5, no line under 6. A task that fails twice gets a root cause check.
The map is signed and locked: any road or block move goes to Anmol first as a notice with a recommended default.
Quality bar: FIDELITY_BAR.md and OWNER_EYE.md, a frame that sits next to Watch Dogs 2 or GTA V, in stylised B. Photos are references for kind and condition, not a copy list; owner and Google photos stay gitignored. Agents build props in code as real meshes; Anmol gives only vehicles, the player and hero characters. Builder self-scores never count; critic scores enter through node harness/bin/reality.mjs critic <report>.
Launch every builder, verifier and judge with the unchanged output of node harness/bin/task.mjs brief <id> made just before launch. Read every shot yourself at about 1600 px before showing it; keepshot.mjs for shots that move the game forward; playcopy.mjs --verified after merges.
Never wait for Anmol. One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
