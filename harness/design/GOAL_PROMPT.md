# Goal prompt (copy into /goal)

Updated 2026-12-10 morning when Anmol paused the session ("ok i gotta stop work again man"). Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters)

```
Resume the Kalesh orchestrator loop (CLAUDE.md "The loop"). Paused by Anmol 2026-12-10 morning. CP trial paused (ignore RESUME P2-1010).

First: only one orchestrator at a time. Run ListAgents and ps for other claude sessions in this repo. If another session is busy on this loop, spawn nothing: tell Anmol and stop.

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (a note that is not a breakage becomes a refine row). An open REPLAN goes to the planner first.

Done 2026-12-10: ten game skills in .claude/skills (project rules win: builders never run godot themselves); HUD rework planned from the GTA VI reference (RP-191, harness/design/HUD_GTA6_REFERENCE.md, signed by Anmol); traffic foundation planned (RP-192, harness/design/TRAFFIC_FOUNDATION.md: one owner of road space; P2-1095 and P2-1096 cut, their work moved into the new tasks, do not merge branch task/P2-1095-long-body-spawn). Merged: P2-1098 HUD words (PR 643), P2-1073 mission givers (PR 644).

Two tasks stopped mid-build, status doing, WIP committed and pushed, NOT run or verified:
- World lane, main checkout: P2-1097 lane reader keeps only joining links (traffic foundation F1), branch task/P2-1097-lane-reader-joins (WIP 53523b1ae: lane_joins.gd, test_lane_joins.gd, lanes.gd and city_join.gd edits).
- Gameplay lane, .worktrees/lane2: P2-1099 HUD corners and one motion module, branch task/P2-1099-hud-corners-motion (WIP 925c16b68: only hud_motion.gd started).
Resume each: git switch to its branch, merge origin/main, spawn the builder with "continue this task from the branch" plus the brief.

World lane after P2-1097: P2-1104 to P2-1113 (traffic foundation in order), then P2-1086 rings on by default, P2-1114. task.mjs next --lane world gives the order.
Gameplay lane after P2-1099: P2-1100 hint stack, P2-1101 compass and minimap, P2-1102 map screen, then P2-1074 passenger, P2-1075 chaser, P2-1076 M01, P2-1077 M02, P2-1103 HUD settings. The gameplay lane never edits game/world, render, ai, vehicles or game/debug/fly_probe.gd.

One Godot at a time (Anmol): heavySlots 1, every brief says pass --jobs 1 to verify.mjs. Builders run checks in the foreground and never end a turn while a check runs. One background command per run, no until-loops, tail -f waiters or monitors. If Anmol says the machine is busy, pause Godot (mode line, notice, task notes, this file).

Merge bar: works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (HARNESS_QUIET_LOAD=0 on a loaded machine; run it on the builder's commit after merging origin/main), 0 console errors. A scenario that stalls from machine load gets one rerun alone. One round. Leftovers: task.mjs done <id> --summary "..." --refine "sev|system|where|what" (sev is car, 10m, 3m, perf or check), never follow-up tasks. Known on main: fly_mode fails (R-064), not a blocker. git restore game/assets/library before committing. Full npm test, verify --quick and perf only in the window.

How to work: builders Opus, 90 min time-box, task.mjs brief pasted unchanged with its stamp, extra lines after it. agents.mjs set <name> --lane main|lane2 --role builder --task <id> --what "..." at spawn, clear at merge. One PR per task, merge commit, link the PR. gh pr merge --delete-branch switches the checkout it runs in to main: switch back as needed. keepshot and playcopy after visible merges (progress shots go to main). Commit state and doc changes to main through a temporary worktree when the main checkout is on a task branch. harness/requests/assets.json (owner-pending Lotus Temple card delete) and public/assets/textures/tex_crowd_face_atlas.webp: never commit either until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update harness/design/GOAL_PROMPT.md, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```
