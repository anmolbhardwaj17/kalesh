# Goal prompt (copy into /goal)

Updated 2026-12-09 when the session log passed 15 MB (17 MB). Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

## Short goal (under 4000 characters)

```
Kalesh: build the game unattended by CLAUDE.md (Modes is the source of truth). In force: FOUNDATION FIRST, BUILD FAST (owner 2026-12-09: build solid and fast, refine later, tests every few days); GAMEPLAY TRACK (world lane in the main checkout, gameplay lane in .worktrees/lane2); BLENDER LANE PAUSED, MEMORY PRESSURE (no Blender work until Anmol says resume); CP trial paused (ignore RESUME P2-1010).

Start: task.mjs status; git status --short in the main checkout and .worktrees/lane2; agents.mjs list (clear old rows); task.mjs inbox. Record Anmol's messages first (an owner note that is not a breakage becomes a refine row). An open REPLAN goes to the planner first.

Where the last session stopped (2026-12-09): nothing in flight. Main is at the merge of P2-1064 plus state commits. The flow reset (PR 625) and the gameplay track (PR 626, 627) are merged; the backlog cleanup ran (49 partials closed into refine rows, noise tasks skipped, P2-1078 to P2-1092 added).

World lane next (main checkout, one builder): task.mjs next --lane world. P2-1078 (refine register in the task tool, priority 1) and the other flow reset tool tasks T1 to T7 first (merge check by changed area, window tool, brief contract, partial retirement for the 38 legacy partials, rules cleanup), then the world tasks W1 to W8 (traffic invariant class fix, rings on by default, signals, parked rows, far lights, road set, roofs, evening), cost pass, district checks, refine pass 1.
Gameplay lane next (.worktrees/lane2, one builder, a new branch per task from origin/main): task.mjs next --lane gameplay: P2-1065 mission core, then P2-1066 runner, P2-1067 grey HUD, P2-1068 minimap, P2-1069 cards, P2-1070 map screen, P2-1071 subtitles, P2-1072 lines (content-writer, Sonnet), P2-1073 givers, P2-1074 passenger, P2-1075 chaser, P2-1076 M01, P2-1077 M02 and the slice. Plan and GTA VI reference: harness/design/GAMEPLAY_TRACK.md. The gameplay lane never edits game/world, render, ai or vehicles.

Merge bar: the thing works in its named view with real inputs (shot read), its own tests plus npm run check:merge green (run it on the builder's commit after merging origin/main), 0 console errors. One round. Leftovers go to harness/design/REFINE.md as rows (by hand until P2-1078 lands), never follow-up tasks. A build rewrites tracked PNGs in game/assets/library: git restore them before committing. Full npm test, verify --quick and perf only in the window every 4 days or 12 merges with no builder running.

How to work: builders Opus, 90 min time-box, task.mjs brief made in the main checkout (the brief hook reads its rules) pasted unchanged with its stamp; extra lines (worktree, notes) after it. agents.mjs set at spawn (lane lane2 for gameplay), clear at merge. One PR per task, merge commit. keepshot and playcopy after visible merges. harness/requests/assets.json has an uncommitted owner-pending edit (the Lotus Temple card deleted): never commit it until Anmol decides. No Claude or Anthropic in git. Plain English, no em dashes. Session log over 15 MB: finish in-flight tasks, update this file, ask for a fresh session. End every turn with node harness/bin/task.mjs gate --final.
```
