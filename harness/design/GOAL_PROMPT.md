# Goal prompt (copy into /goal)

Updated 2026-12-04 at the owner's pause. Copy everything inside the box below into `/goal` in a fresh session. Keep this file current: update it at every pause or mode switch.

```
Kalesh: build the living world by the FOUR PHASE WORLD PLAN, unattended, following CLAUDE.md (its Modes section is the source of truth: ONE BUILDER AT A TIME is ON and wins over the plan's three lanes; harness/design/audits/2026-12-03_FLOW_AUDIT_AND_WORLD_PLAN.md and 2026-12-03_CITY_PIPELINE_ANALYSIS.md; OWNER_EYE.md "How assets are made"; harness/design/GOAL_PROMPT.md for where the last session stopped).

Start: node harness/bin/task.mjs status; git status --short in the main checkout, .worktrees/lane2 and .worktrees/blender; node harness/bin/agents.mjs list (clear rows left from the last session); node harness/bin/task.mjs inbox. If a replan item is open (REPLAN in task.mjs next), finish it first with the planner.

Where the last session stopped (2026-12-04, owner pause): main is green and in the play copy. P2-1023 (backdrop band at night, the six edge views and the ring cost) was stopped mid run: its unverified work is parked as a WIP commit on branch task/P2-1023-backdrop-night. Resume it first from that branch (rebase or merge main into it, then finish, check and merge). Owner calls still open on the dashboard: notice N55 (city_lod_140 lines on the whole-map city). The Ghazipur landfill (P2-1022) is parked by the owner; do not start it.

Order after P2-1023, one builder at a time until Anmol says to add more:
1. P2-1031 dashboard live strip (priority 1: main checkout builders under lane world were hidden).
2. World lane follow-ups of the backdrop: P2-1028 (band roads, band and rim cost remeasure on a quiet machine, level-view sky count), P2-1029 (boot stores rebuild after a world code change turns the first quick check red), P2-1026 (streaming step p99), P2-1027 (far city boot cost), P2-1032 (Lotus Temple and Chhatarpur from sourced models; the owner rejected the OSM lump), P2-555 (Yamuna inside the edge; then remeasure the river join of P2-1019), P2-688 (horizon band and haze: from 300 m the haze hides the whole band).
3. Then the rest of the world lane by task.mjs next --lane world: far landmark stand-ins (P2-476, P2-558), people around the player (needs the P2-958 traffic chain closed: P2-1016), cost pass, common-level check per district. Roofs (P2-962) and light and air (P2-963) wait for the paused CP trial lane.
4. Then the Blender lane (task.mjs next --lane blender: P2-1011 lamps part 2, then poles and cables, signs, signals, bus stop, bins, railings, parked two-wheelers, trees).
The CP trial lane stays paused (P2-1010 parked as a WIP commit on its branch); a bare task.mjs next that prints RESUME P2-1010 is ignored. Low-priority leftovers (P2-1025 rare boot stall, P2-1014 golden tick) wait their turn.

Bars: the whole map right from a car, from the air and on foot at 10 m; hero streets (golden street, CP circle, mission places) at 3 m; crowd at 3 and 10 m, leads at 1.5 m. Nothing on the golden street changes before the owner's yes on the CP side by side. A far view the owner can reach from any camera must look right: read the shots, and A/B the far parts (--style-off=band, bandblocks, rim) before blaming one.

How to work: builders Opus, time-boxed 90 minutes, task.mjs brief pasted unchanged (stamp line included); batch two tasks in one run only when their rule digests match. Register a builder in the main checkout with agents.mjs set <name> --lane main (lane world has no worktree, so the dashboard hides it until P2-1031 lands). Assets: look-dev before placing, wear baked in from CC0 or CC-BY sources (credits line for CC-BY), a real model or scan first and a script only when none fits, code only places. Checks stay cheap: machine checks first; the full npm test on each branch before merge (main never red; check any failing test by name against main); a Sonnet look-dev reader only when a kind is about to be approved, capped at 15 minutes; verify --quick on main every 3 or 4 merges, on a verify2 snapshot (a red load time right after a world code change: rerun once, the boot stores rebuild on the first boot, P2-1029); no second round just to lift a score, and at most two follow-up rounds on one problem before it goes down the queue. A partial merge names its follow-up task; a dependency that is partial only for an unrelated remeasure is started with --force-deps and the reason. One PR per task, merge commit. agents.mjs set at spawn, clear at merge. keepshot.mjs and playcopy.mjs after visible merges, and commit the progress/ shots. Record Anmol's messages first. Never wait for Anmol except for a sign-off question or a look call he must make. Never mention Claude or Anthropic in git. Plain English, no em dashes. When status shows the session log over 15 MB, finish the in-flight task and ask for a fresh session. At a pause or mode switch, update harness/design/GOAL_PROMPT.md and push it. End every turn with node harness/bin/task.mjs gate --final.
```

## What the 2026-12-04 session did

- Merged: K5, K2, K1, K3, K4, K8, K9 and K7 kit photo boards (PRs 573 to 577); far ring on the composite city (578); boot load time cut (579, 580: Chandni boot about 10.4 s to 6 s); quiet window perf remeasure (581); backdrop band ground (582), band blocks (583) and skyline rim with the owner's pillar fault fixed (584).
- Parked: P2-1023 WIP on its branch; P2-1022 landfill (DEFERRED.md).
- Open for the owner: notice N55 (city_lod_140 lines).
