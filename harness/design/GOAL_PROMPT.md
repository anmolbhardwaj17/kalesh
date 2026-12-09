# Goal prompt (copy into /goal)

Updated 2026-12-09 night, when Anmol paused all Godot runs while a Blender render of another project ran. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters)

```
Resume the Kalesh orchestrator loop (CLAUDE.md "The loop"). CP trial paused (ignore RESUME P2-1010).

First: only one orchestrator at a time. Run ListAgents and ps for other claude sessions in this repo. If another session is busy on this loop, spawn nothing: tell Anmol and stop.

Godot pause: Anmol paused every Godot run on 2026-12-09 (Blender load). This goal means he said resume: set the GODOT PAUSED mode line in CLAUDE.md to OFF with today's date and "resume", add a decisions.md line, resolve the dashboard notice (notice.mjs), commit on main.

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (a note that is not a breakage becomes a refine row). An open REPLAN goes to the planner first.

Two tasks parked mid-check, status doing, code committed on their branches, NOT merged:
- World lane, main checkout: P2-1095 long body spawn, branch task/P2-1095-long-body-spawn (WIP 2e80e64ba). Done: unit test fails on the old order (0.240 m) and passes on the new (12/12); ITO soak 10x300 s 0 overlaps; CP soak 0. Left: frame soak (KALESH_GODOT_TEST_MS=560000 GODOT_TEST_ONLY=test_traffic_separation KALESH_SOAK=full KALESH_SOAK_SITE=frame_ring_road_isbt npm run test:godot), the traffic_ring_cp or traffic_ring_frame scenario with its shot read (not traffic_ring_ito: its holds wait on P2-1096), check:merge.
- Gameplay lane, .worktrees/lane2: P2-1073 mission givers, branch task/P2-1073-mission-givers (WIP 8ea2c4cc2). Left: see task.mjs show P2-1073 notes; at the pause gp_giver_talk was running; still gp_giver_phone, gp_giver_cop, shots read, unit tests, check:merge.
Resume each: git switch to its branch, merge origin/main, spawn the builder with "continue this task from the branch" plus the brief and the left list. Run the two one at a time if the machine is busy.

World lane after P2-1095: P2-1096 lane slide stands at ITO and frame plus the full soak, P2-1086 rings on by default, P2-1097 lane reader keeps only joining links, then task.mjs next --lane world.
Gameplay lane after P2-1073: P2-1074 passenger, P2-1075 chaser, P2-1076 M01, P2-1077 M02 and the slice. Plan: harness/design/GAMEPLAY_TRACK.md. The gameplay lane never edits game/world, render, ai, vehicles or game/debug/fly_probe.gd.

One Godot at a time (Anmol): heavySlots 1, every brief says pass --jobs 1 to verify.mjs. Builders run checks in the foreground and never end a turn while a check runs. One background command per run, no until-loops, tail -f waiters or monitors. If Anmol says the machine is busy again, pause Godot the same way (mode line, notice, task notes, this file).

Merge bar: works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (HARNESS_QUIET_LOAD=0 on a loaded machine; run it on the builder's commit after merging origin/main), 0 console errors. A scenario that stalls from machine load gets one rerun alone. One round. Leftovers: task.mjs done <id> --summary "..." --refine "sev|system|where|what" (sev is car, 10m, 3m, perf or check), never follow-up tasks. Known on main: fly_mode fails (R-064), not a blocker. git restore game/assets/library before committing. Full npm test, verify --quick and perf only in the window.

How to work: builders Opus, 90 min time-box, task.mjs brief pasted unchanged with its stamp, extra lines after it. agents.mjs set <name> --lane main|lane2 --role builder --task <id> --what "..." at spawn, clear at merge. One PR per task, merge commit, link the PR. keepshot and playcopy after visible merges. harness/requests/assets.json (owner-pending Lotus Temple card delete) and public/assets/textures/tex_crowd_face_atlas.webp: never commit either until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update harness/design/GOAL_PROMPT.md, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```
