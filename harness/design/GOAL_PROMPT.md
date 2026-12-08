# Goal prompt (copy into /goal)

Updated 2026-12-08 when the session log passed 15 MB. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

```
Kalesh: build the living world by the FOUR PHASE WORLD PLAN, unattended, following CLAUDE.md (its Modes section is the source of truth: TWO BUILDERS AT A TIME is ON (Anmol 2026-12-08): the world lane in the main checkout and the Blender lane in .worktrees/blender, the CP trial lane paused; harness/design/audits/2026-12-03_FLOW_AUDIT_AND_WORLD_PLAN.md and 2026-12-03_CITY_PIPELINE_ANALYSIS.md; OWNER_EYE.md "How assets are made"; this file for where the last session stopped).

Start: node harness/bin/task.mjs status; git status --short in the main checkout, .worktrees/lane2 and .worktrees/blender; node harness/bin/agents.mjs list (clear rows left from the last session); node harness/bin/task.mjs inbox. If a replan item is open, the planner takes it first.

Where the last session stopped (2026-12-08, session log over 15 MB): main is green (verify --quick 13/13, 0 console errors, perf_baseline clean 9.1 ms p95 with the 6 km far plane) and in the play copy. No builder is running; nothing is parked mid run. Open question to Anmol (not a blocker, never wait): add a real Watch Dogs 2 frame beside every look-dev and phase sheet and the bar line to every brief (he asked 2026-12-08 whether WD2 is kept in mind; answer was "partly"). Open owner call: notice N55 (city_lod_140 lines). Owner download request: model_lotus_temple_skyline (the CC-BY Lotus Temple from Sketchfab). P2-1022 (Ghazipur) is parked: do not start.

World lane order (main checkout), one builder:
1. P2-1043 far landmarks seen from the roads (frame masses keep off landmark footprints; Qutub from Aurobindo Marg; Cyber City back; T3 tower and Hanuman statue sourced or left out with the search record).
2. P2-558 far landmarks part 2 (same lessons: read as the landmark or leave it out, never a lump; check sight lines, band cards, fog and the far plane).
3. P2-1040 river leftovers, P2-1033 band ground step and empty plains, P2-1035 map holes and the auto on a toll booth.
4. Timing tasks only in a quiet window (Blender builder between tasks, load under 4, both heavy slots free), one at a time: P2-1036 fresh snapshot load check (evidence noted on it), P2-1026 streaming p99, P2-1027 far city boot cost.
5. P2-688 horizon haze: it retunes the sky and fog city-wide, so scope it to the far horizon and prove the 18 golden frames unchanged (note on the task).
6. Then the rest by task.mjs next --lane world: people around the player (after P2-1016), cost pass, common-level check per district. P2-962 and P2-963 wait for the CP trial.
Blender lane order (.worktrees/blender), one builder:
1. P2-1042 wire mass round 3 (bays along the street, crossing tangle, drops at sign height, a cluttered pole, the box, the transformer, an independent rescore of electric_pole and kit_cables). It is the last follow-up round of the wire problem; after it, what is left goes down the queue.
2. Then task.mjs next --lane blender: signs, signals, bus stop, bins, railings, parked two-wheelers, trees.
The CP trial lane stays paused (P2-1010 parked; RESUME P2-1010 is ignored; the CP colonnade lamp's rows wait there). P2-1025 and P2-1014 wait their turn.

Bars: the whole map right from a car, from the air and on foot at 10 m; hero streets (golden street, CP circle, mission places) at 3 m; crowd at 3 and 10 m, leads at 1.5 m. Nothing on the golden street changes before the owner's yes on the CP side by side: a Blender kind that also stands on the golden street goes to heroHeld in game/data/props_baked.json, never the street list. A far view the owner can reach must look right: read the shots and A/B the far parts (--style-off=band, bandblocks, rim) before blaming one.

How to work: builders Opus, time-boxed 90 minutes, task.mjs brief pasted unchanged (copy its real stamp line, never retype it); batch two tasks only when rule digests match. agents.mjs set <name> --lane world (main checkout) or --lane blender at spawn, clear at merge (the dashboard shows both since P2-1031). Two builders never touch the same files; never use the live Blender (mcp__blender) from the world lane. Assets: look-dev before placing, wear baked in from CC0 or CC-BY (credits line), a real model or scan first, code only places. Look-dev readers: one Sonnet reader per up to 3 sheets, 15 minute cap, only before approving a kind; each sheet in its own folder; never overwrite the reader.json of an approved kind (it turned main red once, PR 589); intake plus intake.mjs lookdev --date move an approval in one go, by the orchestrator. Judge wires on a street strip, never a lone pole. Checks: machine checks first; the full npm test on each branch before merge (main never red; check a failing test by name against main); verify --quick on main every 3 or 4 merges on a verify2 snapshot (the snapshot now warms the boot stores, P2-1029). No second round to lift a score; at most two follow-up rounds per problem, then it goes down the queue with a decisions.md line. A partial merge names its follow-up (partial --force when the lane already holds one, with the reason). One PR per task, merge commit. keepshot.mjs and playcopy.mjs after visible merges; commit progress/. Record Anmol's messages first. Never wait for Anmol except for a sign-off or a look call. Never mention Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish the in-flight tasks and ask for a fresh session. At a pause or mode switch, update this file and push. End every turn with node harness/bin/task.mjs gate --final.
```

## What the 2026-12-08 session did

- Merged (PRs 585 to 600): P2-1023 band night lights (partial), P2-1031 dashboard live strip (done), P2-1028 band roads (partial), P2-1029 boot store warm-up (partial), P2-1011 and P2-1034 street lamps (the median road lamp with straight Y arms approved city-wide; CP colonnade lamp moved to the CP trial after two rounds), P2-1032 and P2-1037 Lotus Temple and Pitampura tower (the city far plane 3 km to 6 km; the lotus shows from the Barapullah at 17:45 and 22:00), P2-555 and P2-1038 the Yamuna as one water level, P2-837, P2-840, P2-1039 and P2-1041 the Delhi wire mass (a street system on a strip, reader OK at 10 m; on the CP trial street behind --wire-mass=on), P2-476 Qutub Minar from the air.
- Fixed on main: PR 589 (an overwritten approved reader list had turned lookdev_lock.test.mjs red).
- Mode switch: TWO BUILDERS AT A TIME (Anmol 2026-12-08).
- New follow-ups: P2-1033, P2-1035, P2-1036, P2-1040, P2-1042, P2-1043.
