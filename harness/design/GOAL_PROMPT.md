# Goal prompt (copy into /goal)

Updated 2026-12-09 evening when Anmol paused the session. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters)

```
Resume the Kalesh orchestrator loop (CLAUDE.md "The loop"). Paused by Anmol 2026-12-09 evening. CP trial paused (ignore RESUME P2-1010).

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (a note that is not a breakage becomes a refine row). An open REPLAN goes to the planner first.

Merged on 2026-12-09: P2-1067 grey HUD, P2-1085 guard piece 1, P2-1068 minimap, P2-1093 ITO root cause, P2-1069 cards, P2-1070 map screen, P2-1071 subtitles, P2-1072 M01/M02 lines, P2-1094 right of way (PRs 634 to 642). Two tasks stopped mid-work, status doing, WIP committed and pushed, NOT verified:
- World lane, main checkout: P2-1095 long body spawn check at ITO, branch task/P2-1095-long-body-spawn (WIP 2e80e64ba: traffic_live.gd put() sizes the body before _free, tests). Still to do: the unit test before/after, ITO soak 10x300 s (0 overlaps), CP and frame still 0, traffic_ring_cp or _frame shot, check:merge.
- Gameplay lane, .worktrees/lane2: P2-1073 mission givers, branch task/P2-1073-mission-givers (WIP 8ea2c4cc2: givers.gd, givers_model.gd, giver_body.gd, phone_card.gd, test_givers.gd, COP0/DRV1 test missions, gp_giver_talk, gp_giver_phone, gp_giver_cop scripts). Still to do: run the three scenarios, read shots, check:merge.
Resume each: git switch to its branch, merge origin/main, spawn the builder with "continue this task from the branch" plus the brief.

World lane after P2-1095: P2-1096 lane slide stands at ITO and frame plus the full soak, P2-1086 rings on by default, P2-1097 lane reader keeps only joining links, then task.mjs next --lane world.
Gameplay lane after P2-1073: P2-1074 passenger, P2-1075 chaser, P2-1076 M01, P2-1077 M02 and the slice. Plan: harness/design/GAMEPLAY_TRACK.md. The gameplay lane never edits game/world, render, ai, vehicles or game/debug/fly_probe.gd.

One Godot at a time (Anmol): heavySlots 1, every brief says pass --jobs 1 to verify.mjs. Builders run checks in the foreground and never end a turn while a check runs (background work dies on a session restart). One background command per run, no until-loops, tail -f waiters or monitors.

Merge bar: works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (HARNESS_QUIET_LOAD=0 on a loaded machine; run it on the builder's commit after merging origin/main), 0 console errors. A scenario that stalls from machine load gets one rerun alone. One round. Leftovers: task.mjs done <id> --summary "..." --refine "sev|system|where|what" (sev is car, 10m, 3m, perf or check), never follow-up tasks. Known on main: fly_mode fails (R-064), not a blocker. git restore game/assets/library before committing. Full npm test, verify --quick and perf only in the window.

How to work: builders Opus, 90 min time-box, task.mjs brief pasted unchanged with its stamp, extra lines after it. agents.mjs set <name> --lane main|lane2 --role builder --task <id> --what "..." at spawn, clear at merge. One PR per task, merge commit, link the PR. keepshot and playcopy after visible merges (playcopy failed once on a Godot import; retry). harness/requests/assets.json (owner-pending Lotus Temple card delete) and public/assets/textures/tex_crowd_face_atlas.webp: never commit either until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update harness/design/GOAL_PROMPT.md, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```
