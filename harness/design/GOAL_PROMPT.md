# Goal prompt (copy into /goal)

Updated 2026-12-09 when Anmol paused the session. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters)

```
Kalesh: build the game unattended by CLAUDE.md (Modes is the source of truth). In force: FOUNDATION FIRST, BUILD FAST (owner 2026-12-09: build solid and fast, refine later, tests every few days); GAMEPLAY TRACK (world lane in the main checkout, gameplay lane in .worktrees/lane2); BLENDER LANE PAUSED, MEMORY PRESSURE (no Blender work until Anmol says resume); CP trial paused (ignore RESUME P2-1010).

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (an owner note that is not a breakage becomes a refine row via task.mjs refine add). An open REPLAN goes to the planner first.

Where the last session stopped (2026-12-09, paused by Anmol): merged today P2-1078 refine register (PR 630), P2-1065 mission core (631), P2-1080 merge check by changed area (632), P2-1066 mission runner with test mission DRV0 (633). Two tasks were stopped mid-work, both status doing, WIP pushed and NOT verified:
- World lane, main checkout: P2-1085 traffic separation guard, branch task/P2-1085-traffic-separation (game/ai/traffic_guard.gd, game/tests/test_traffic_separation.gd; docs lines were next). Resume first: git switch to the branch, merge origin/main, spawn the builder with "continue this task from the branch" plus the brief.
- Gameplay lane, .worktrees/lane2: P2-1067 grey HUD, branch task/P2-1067-grey-hud (game/ui/hud/hud*.gd, test_hud_frame.gd, gp_hud_frame and gp_hud_prompt scripts). lane2 is detached at origin/main: git switch task/P2-1067-grey-hud, merge origin/main, resume the same way.

World lane next after P2-1085: task.mjs next --lane world (flow reset tools: window tool, brief contract, partial retirement for the 38 legacy partials, rules cleanup; then W2 to W8: rings on by default, signals, parked rows, far lights, road set, roofs, evening; cost pass, district checks, refine pass 1).
Gameplay lane next after P2-1067: P2-1068 minimap, P2-1069 cards, P2-1070 map screen, P2-1071 subtitles, P2-1072 lines (content-writer, Sonnet), P2-1073 givers, P2-1074 passenger, P2-1075 chaser, P2-1076 M01, P2-1077 M02 and the slice. Plan: harness/design/GAMEPLAY_TRACK.md. The gameplay lane never edits game/world, render, ai or vehicles.

Merge bar: the thing works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (now by changed area, minutes; run it on the builder's commit after merging origin/main), 0 console errors. One round. Leftovers: task.mjs done <id> --summary "..." --refine "sev|system|where|what" (repeatable), never follow-up tasks. Merge the PR BEFORE task.mjs done when a task changes the task tool itself (state writes go straight to origin/main). A build rewrites tracked PNGs in game/assets/library: git restore them before committing. Full npm test, verify --quick and perf only in the window every 4 days or 12 merges with no builder running.

How to work: builders Opus, 90 min time-box, task.mjs brief made in the main checkout pasted unchanged with its stamp; extra lines (worktree, lane files, notes) after it, including "one background command per run, no until-loops or monitors on the same run" (Anmol hates piles of background jobs). agents.mjs set at spawn (lane lane2 for gameplay), clear at merge. One PR per task, merge commit. keepshot and playcopy after visible merges. harness/requests/assets.json has an uncommitted owner-pending edit (the Lotus Temple card deleted) and public/assets/textures/tex_crowd_face_atlas.webp is untracked: never commit either until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update this file, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```
