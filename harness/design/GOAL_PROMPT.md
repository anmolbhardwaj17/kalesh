# Goal prompt (copy into /goal)

Updated 2026-12-10 morning when Anmol paused the session ("ok i gotta stop work again man"). Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters; this one is about 3600)

```
Resume the Kalesh orchestrator loop (CLAUDE.md "The loop"). Paused by Anmol 2026-12-10 morning. CP trial paused (ignore RESUME P2-1010).

First: one orchestrator at a time. Run ListAgents and ps for other claude sessions in this repo. If another session runs this loop, spawn nothing: tell Anmol and stop.

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (a note that is not a breakage becomes a refine row). An open REPLAN goes to the planner first.

Done 2026-12-10: ten game skills in .claude/skills (project rules win: builders never run godot themselves); HUD rework planned from GTA VI (RP-191, harness/design/HUD_GTA6_REFERENCE.md); traffic foundation planned (RP-192, harness/design/TRAFFIC_FOUNDATION.md; P2-1095 and P2-1096 cut, never merge branch task/P2-1095-long-body-spawn). Merged: P2-1098 (PR 643), P2-1073 (PR 644).

Two tasks stopped mid-build, status doing, WIP pushed, NOT run or verified:
- World lane, main checkout: P2-1097 lane reader keeps only joining links, branch task/P2-1097-lane-reader-joins (WIP 53523b1ae).
- Gameplay lane, .worktrees/lane2: P2-1099 HUD corners and motion module, branch task/P2-1099-hud-corners-motion (WIP 925c16b68, only hud_motion.gd started).
Resume each: switch to its branch, merge origin/main, spawn the builder with "continue this task from the branch" plus the brief.

World lane next: P2-1104 to P2-1113 (traffic foundation in order), then P2-1086, P2-1114 (task.mjs next --lane world).
Gameplay lane next: P2-1100 hint stack, P2-1101 compass and minimap, P2-1102 map screen, P2-1074, P2-1075, P2-1076 M01, P2-1077 M02, P2-1103 HUD settings. Gameplay lane never edits game/world, render, ai, vehicles or game/debug/fly_probe.gd.

Two Godots at a time (Anmol): heavySlots 2 (Anmol 2026-12-10: two Godots ok), builders still pass --jobs 1 to verify.mjs. Builders run checks in the foreground and never end a turn while a check runs. One background command per run, no until-loops, tail -f waiters or monitors. If Anmol says the machine is busy, pause Godot (mode line, notice, task notes, this file).

Merge bar: works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (HARNESS_QUIET_LOAD=0 on a loaded machine; run on the builder's commit after merging origin/main), 0 console errors. A load stall gets one rerun alone. One round. Leftovers: task.mjs done <id> --summary "..." --refine "sev|system|where|what" (sev car, 10m, 3m, perf or check), never follow-up tasks. Known on main: fly_mode fails (R-064), not a blocker. git restore game/assets/library before committing. Full npm test, verify --quick and perf only in the window.

How to work: builders Opus, 90 min time-box, task.mjs brief pasted unchanged, extra lines after it. agents.mjs set <name> --lane main|lane2 --role builder --task <id> --what "..." at spawn, clear at merge. One PR per task, merge commit, link the PR. gh pr merge --delete-branch switches that checkout to main: switch back as needed. keepshot and playcopy after visible merges (progress shots go to main). Commit state and doc changes to main through a temporary worktree when the main checkout is on a task branch. Never commit harness/requests/assets.json or public/assets/textures/tex_crowd_face_atlas.webp until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Never stop for a fresh session (Anmol 2026-12-10): keep working through compaction. End every turn with node harness/bin/task.mjs gate --final.
```

## Parked 2026-12-12
The Godot loop is parked. Work moved to the Unreal repo /Users/apple/Desktop/code/kalesh-unreal (owner chose "Switch to Unreal now"). Do not run the loop here; this repo is a read-only source. Its goal prompt: kalesh-unreal/harness/design/GOAL_PROMPT.md.
