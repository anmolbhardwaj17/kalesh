# Goal prompt (copy into /goal)

Updated 2026-12-08 when the session log passed 15 MB. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters, owner 2026-12-08)

```
Kalesh: build the living world by the FOUR PHASE WORLD PLAN, unattended, following CLAUDE.md (Modes is the source of truth: TWO BUILDERS AT A TIME is ON: world lane in the main checkout, Blender lane in .worktrees/blender, CP trial paused). Where the last session stopped: harness/design/GOAL_PROMPT.md.

Start: task.mjs status; git status --short in main, .worktrees/lane2, .worktrees/blender; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first. An open REPLAN goes to the planner first.

Resume first from their branches if not reported: P2-1033 (band ground step, main checkout) and P2-852 (signal and signs, Blender lane). P2-1022 parked: do not start. Ignore RESUME P2-1010.

World lane next: P2-1040, P2-1044 (prio 3), P2-688 haze (scope to the far horizon, prove the 18 golden frames unchanged), then task.mjs next --lane world (people around the player after P2-1016, cost pass, common-level check per district). Timing tasks (P2-1036, P2-1026, P2-1027) only in a quiet window, one at a time.
Blender lane next: task.mjs next --lane blender (bus stop, bins, railings, parked two-wheelers, trees, more K2 kit pieces).

Bars: whole map right from a car, the air and on foot at 10 m; hero streets at 3 m. Readers judge two bars: Delhi enough vs the dated photo, finished enough vs Watch Dogs 2 or GTA V quality (not style), with a "finish:" row. Nothing on the golden street changes before the owner's yes on the CP side by side: a kind that stands there goes to heroHeld in props_baked.json. Far views: read the shots, A/B the far parts before blaming one.

How to work: builders Opus, 90 min time-box, task.mjs brief pasted unchanged with its real stamp line; agents.mjs set at spawn, clear at merge; two builders never touch the same files; never mcp__blender from the world lane. Assets: look-dev first, wear baked in from CC0 or CC-BY, real model before a script, code only places. One Sonnet reader per up to 3 sheets before approving a kind; each sheet in its own folder; never overwrite an approved kind's reader.json; the orchestrator runs intake plus intake.mjs lookdev --date. Full npm test on each branch before merge (main never red); verify --quick on main every 3 or 4 merges on a verify2 snapshot. At most two follow-up rounds per problem, then down the queue with a decisions.md line. Partial merges name their follow-up. One PR per task, merge commit. keepshot and playcopy after visible merges. Never wait for Anmol except a sign-off or look call. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update GOAL_PROMPT.md, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```

## Full goal

```
Kalesh: build the living world by the FOUR PHASE WORLD PLAN, unattended, following CLAUDE.md (its Modes section is the source of truth: TWO BUILDERS AT A TIME is ON (Anmol 2026-12-08): the world lane in the main checkout and the Blender lane in .worktrees/blender, the CP trial lane paused; harness/design/audits/2026-12-03_FLOW_AUDIT_AND_WORLD_PLAN.md and 2026-12-03_CITY_PIPELINE_ANALYSIS.md; OWNER_EYE.md "How assets are made"; this file for where the last session stopped).

Start: node harness/bin/task.mjs status; git status --short in the main checkout, .worktrees/lane2 and .worktrees/blender; node harness/bin/agents.mjs list (clear rows left from the last session); node harness/bin/task.mjs inbox. If a replan item is open, the planner takes it first.

Where the last session stopped (2026-12-08, session log over 15 MB): main is green (verify --quick 13/13, 0 console errors, perf_baseline clean 9.1 ms p95 with the 6 km far plane) and in the play copy. P2-1043 merged (PR 601). If a builder of P2-1042 (wire mass round 3, branch task/P2-1042-wire-round3 in .worktrees/blender) or P2-558 is not reported when the session ends, resume it from its branch first. Every look-dev reader judges two bars (Anmol 2026-12-08, VERIFY.md Look-dev reader): Delhi enough against the dated photo, finished enough against Watch Dogs 2 or GTA V quality (not its style), with a "finish:" row in every reader list. Open question to Anmol (not a blocker): let approved common Blender kinds replace the code kinds everywhere except the golden street (today the props_baked street list is city-wide, so kinds that also stand on the golden street sit in heroHeld, unseen). Open owner call: notice N55 (city_lod_140 lines). The Lotus Temple stays the Blender rebuild (owner fine with it; the download request is dropped). P2-1022 (Ghazipur) is parked: do not start.

World lane order (main checkout), one builder:
1. P2-1033 band ground step and empty plains (started 2026-12-08; resume from its branch if not reported). P2-1035 merged (PR 605); P2-1048 (sky specks root cause) waits at priority 3. P2-558 merged (PR 603); P2-1046 (five landmarks left out, stone wear) waits at priority 3.
3. P2-1044 sight lines from road views to the frame landmarks (priority 3 after two rounds), P2-1040 river leftovers, P2-1033 band ground step and empty plains, P2-1035 map holes and the auto on a toll booth.
4. Timing tasks only in a quiet window (Blender builder between tasks, load under 4, both heavy slots free), one at a time: P2-1036 fresh snapshot load check (evidence noted on it), P2-1026 streaming p99, P2-1027 far city boot cost.
5. P2-688 horizon haze: it retunes the sky and fog city-wide, so scope it to the far horizon and prove the 18 golden frames unchanged (note on the task).
6. Then the rest by task.mjs next --lane world: people around the player (after P2-1016), cost pass, common-level check per district. P2-962 and P2-963 wait for the CP trial.
Blender lane order (.worktrees/blender), one builder:
1. P2-852 traffic signal, sign post and road sign (started 2026-12-08; resume from task/P2-852-* in .worktrees/blender if not reported). P2-966 and P2-1047 done: the K2 window bay and its AC variant approved (PR 607). P2-1042 merged (PR 602); wire leftovers wait as P2-1045 (priority 3).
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
