# Goal for the next session (written 2026-11-17)

Paste everything between the two lines below after `/goal` in the fresh session.

---

Kalesh map work, unattended, until the grey drivable test is in Anmol's hands and the three early quality-system tasks are done. Complete only when all of these are true and shown in the transcript:

1. Grey test finished on the final bake:
   - P2-231 merged (road map repair 2) and P2-218 done (edge finish: closures, edge walls, every block reached, the Loha Pul rail patch with S017 and S018 driven, the CA07 and CA10 closures on their arms).
   - P2-232 done on the final bake: the five grey_drives_* scenarios and grey_structures run ONCE at the end; 0 stuck or fell, 0 violations; end to end by car 12 to 15 min both ways; the chase loop both ways; the auto 20 percent decision recorded; then the grey sweep and `node harness/bin/greytest.mjs --checks`, every failing row fixed or given a one-line accepted reason in decisions.md.
   - Anything still failing after that one final run is NOT another repair round: it is listed on the Grey test page as a known spot (place, what happens, fix task) and goes to P2-234 (road map repair 3, after the owner drives).
2. Play copy rebuilt on the final frame bake: `node harness/bin/playcopy.mjs --verified` (no --stale-frame); `npm run play -- --grey` opens the grey map at Rafiq's stand in the auto; fly mode (F8, M, T) works in it.
3. The road map page https://claude.ai/artifact/7nGPTKUabbjq8wJMRhupZm shows every batch, the stitched map, and how to play the grey test (keys, the drives, the close-look spots, the dashboard Grey test page at http://localhost:4488/greytest).
4. A red dashboard notice asks Anmol to drive the grey test and sign the final map, and the terminal tells him the grey test is ready (promise PR-5). Do NOT record the map sign-off; when he signs: `node harness/bin/task.mjs stagesignoff grey "<his exact words>"`.
5. P2-133 (complaint ledger), P2-138 (zone states) and P2-148 (asset library) done and merged (owner allowed these three before the map sign-off; tooling only, never the map or the game).

How to work:
- Follow CLAUDE.md and its modes, decisions.md and knowledge.md. Owner rules from 2026-11-17 that stay in force:
  - Opus for builders by default; Fable only for core map systems (budget in harness/state/fable_budget.json); Sonnet only for small mechanical work and verifiers. No quality lost to cheap models.
  - Long grey drives run once per task, at the end on the final bake; iterate with bake gates and short spot drives.
  - Grey test trim: structure is strict (every flyover and underpass driven, no holes, every place reached); drive timing is a report, not a blocker, except end to end and the auto 20 percent point; the photo sweep covers ramps, flyover ends, tunnel mouths, closed arms and big junctions only.
  - Dead stretches are a report, never a fault: open fast roads are wanted; route rhythm (busy, dressed, open) is for the district builds.
  - Tunnels, underpasses and subways stay; "no holes" means gaps in the ground, not roads that go under it.
  - Loha Pul is a two-level bridge, rail on the upper deck 7 m over the road (owner agreed 2026-11-17, notice N24 resolved).
  - Asset sources follow the quality bar: agents build simple and medium props in code as real meshes; the owner gives only vehicles, the player and hero characters; the library is open-ended.
  - The ramps (2.6 to 4.6 percent) are fine; slow climbs were a measurement fault, fixed in P2-231.
- Every builder, verifier, director and editor is launched with the unchanged output of `node harness/bin/task.mjs brief <id>` made just before launch (the brief hook checks it); worktree lines go before or after it.
- Up to 3 builders, but the grey test path goes first on the heavy lock: while a grey task in the main checkout needs its final checks, the side builders do not start new heavy runs.
- Read every shot yourself at about 1600 px before showing it; keep before and after shots of fixed sites with keepshot.mjs.
- Never wait for Anmol; park anything that changes a known place, a mission, the story or the map edge as a dashboard notice with a recommended default.
- One PR per task, merge commits only; never mention Claude or Anthropic in git (no session footer). Record Anmol's messages first. End every turn with `node harness/bin/task.mjs status`.
- After the grey test is handed over: offer the "slice first" replan (finish only the places and systems M01 to M04 need before the rest of P2) and the passenger weight feel task for the auto; both wait for his yes.

---
