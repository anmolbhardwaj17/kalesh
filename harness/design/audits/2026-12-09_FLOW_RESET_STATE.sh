#!/usr/bin/env bash
# Flow reset 2026-12-09 (RP-185): the state changes of harness/design/audits/2026-12-09_FLOW_RESET.md 4.9, 4.10 and 5.
# Run by the orchestrator from the main checkout, after the RP-185 branch is merged and AFTER P2-1063 has reported and
# merged: `task.mjs done` clears the current task in the state file, so nothing may be in flight while this runs.
# Every flag below was checked against `node harness/bin/task.mjs` usage on 2026-12-09. Commit the state after it.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
T="node harness/bin/task.mjs"

# ---- 4.9 Promises replaced by the owner's words of 9 Dec ------------------------------------------------------------
NOTE='Replaced by the flow reset (decisions.md 2026-12-09 "Flow reset: foundation first, build fast"; owner 9 Dec: "keep things to refine for later but continue work and build faster")'
$T promise kept PR-3 --note "$NOTE"
$T promise kept PR-2 --note "Score gates retired 2026-12-03 (FOUR PHASE WORLD PLAN) and again by the flow reset 2026-12-09. $NOTE"
$T promise kept PR-7 --note "Score gates retired 2026-12-03 (FOUR PHASE WORLD PLAN) and again by the flow reset 2026-12-09. $NOTE"
# PR-1 is still tied to P2-040 (todo), so it needs --force.
$T promise kept PR-1 --force --note "Critic sweeps retired 2026-12-03 (FOUR PHASE WORLD PLAN); the refine register and the window replace them. $NOTE"

# ---- 4.10 Tool and world tasks (T1 to T7, W1 to W8) -----------------------------------------------------------------
OUT=$($T add-json harness/state/plan_RP185.json)
echo "$OUT"
IDS=$(echo "$OUT" | sed -n 's/^added [0-9]*: //p' | tr ',' ' ')
[ -n "$IDS" ] || { echo "add-json printed no ids"; exit 1; }
for id in $IDS; do $T tag "$id" --lane world; done

# ---- 5.1 Open partials: close as good enough at the common bar, rows on the refine register -------------------------
# `done` on a partial closes it (task.mjs done: "on a partial task: closes the partial"). --no-reap: nothing of these
# old tasks is running. Every dependency below is done or partial (checked 2026-12-09), so no --force-deps.
close() { # close <rows> <ids...>
  local rows="$1"; shift
  for id in "$@"; do
    $T done "$id" --no-reap --summary "Flow reset 2026-12-09: good enough at the common bar; the rest is on the refine register as ${rows} (harness/design/REFINE.md)"
  done
}
close "R-001, R-002 (class fix W1)"        P2-958 P2-1013 P2-1015 P2-1016
close "R-005 to R-007"                     P2-960
close "R-008, R-011 to R-014"              P2-475 P2-1009 P2-621 P2-692 P2-1029
close "R-015, R-017 to R-020"              P2-1019 P2-555 P2-1038 P2-1020 P2-1028 P2-1035 P2-1023 P2-1033
close "R-016, R-021 to R-024"              P2-1021 P2-1032 P2-1037 P2-688 P2-476 P2-1043 P2-1044 P2-558
close "R-025"                              P2-837 P2-840 P2-1039 P2-1041 P2-1042
close "R-026"                              P2-846 P2-1056
close "R-027"                              P2-852 P2-967 P2-1000 P2-1001 P2-1004
close "R-028"                              P2-842 P2-1011 P2-1034
close "no row (its remeasure P2-1006 is done)" P2-829
close "R-033 (rig memory line)"            P2-712 P2-769 P2-790
close "R-032 to R-034"                     P2-762 P2-793 P2-796 P2-804
# Stay open: P2-959 (close with done when P2-1063 reports on the merge bar) and P2-836 (its work is the parked WIP of P2-1010).
# The 38 legacy partials: task T2 (refine convert-partials) turns each into done plus one parked row. Until T2 lands there
# is no command that closes a partial without a follow-up and a row in the tool, so they are left as they are.

# ---- 5.2 Skips: the 18 follow-ups that are now refine rows or window lines --------------------------------------------
skip() { # skip <reason> <ids...>
  local why="$1"; shift
  for id in "$@"; do $T skip "$id" --reason "Flow reset 2026-12-09: ${why}"; done
}
skip "replaced by W1, the traffic separation invariant (class fix); row R-001" P2-1059
skip "on the refine register (harness/design/REFINE.md)"                       P2-1061 P2-1048 P2-1049 P2-1051 P2-1053 P2-1057 P2-1046
skip "on the refine register as a Blender lane row (R-025, R-026, R-030)"      P2-1045 P2-1058 P2-1052
# P2-1026 is marked doing: stop its builder first if one still runs.
skip "a window line, judged in the window run (rows R-011, R-013, R-003)"      P2-1026 P2-1027 P2-1036 P2-1014
skip "rerun in the first window; a refine row only if it shows there (R-004, R-014)" P2-942 P2-1005 P2-1025
# Kept as a real bug: P2-818 (two console errors at exit; a console error is a merge bar item).

# ---- 5.2 Re-cuts ----------------------------------------------------------------------------------------------------
# --accept replaces the own lines; --type then appends the type's template lines again (task.mjs edit).
$T edit P2-961 --title "Traffic ring 2, part 1: signals on main roads outside the zones (W9)" \
  --accept "Signals cycle on main road junctions inside the ring and vehicles stop on red, in one scenario run (counts printed)|Two junction shots read, day and 19:30|0 console errors; the ring tick printed with the load (a report)" \
  --type system
$T edit P2-964 --title "Road set by road class on one frame district: Laxmi Nagar (W7 part 1)" \
  --desc-append "Flow reset 2026-12-09: uses the Blender kinds the library holds as approved and code kinds as blockout for the rest; a kind swaps by one data row. The rollout to every tile is W5." \
  --accept "Placement layers written for the district's tiles (count and hashes printed)|Three car seat views (main, colony, market road) with the kinds counted|0 console errors; cost printed with the load (a report)" \
  --type system
$T deps P2-964 --remove P2-835,P2-867
$T edit P2-962 --title "Roofs by rule on one frame district: Laxmi Nagar (W11 part 1)" \
  --desc-append "Flow reset 2026-12-09: roof clutter from the kinds the library has, as blockout; the CP roof kit swaps in later by data row. The rollout to every building is W6." \
  --accept "Roof clutter counts per building printed for the district|One air view at 70 m, before beside after, read|0 console errors; cost printed with the load (a report)" \
  --type system
$T deps P2-962 --remove P2-851,P2-853
$T edit P2-963 --title "Evening windows by share per family at 19:30 (W12 part 1)" \
  --desc-append "Flow reset 2026-12-09: runs in today's light; the calibrated light stays behind its switch. Far lights are W7, sky visibility W8." \
  --accept "The lit window share printed per district|Two car seat views and one air view at 19:30 read|0 console errors; cost printed with the load (a report)" \
  --type system
$T deps P2-963 --remove P2-861
$T edit P2-965 --title "Cost pass for the common level: read the window, name the top three costs, cut the first (W13)" \
  --accept "The window table with rings, road set, roofs and evening on is in the report|The top three costs with their ms and system are named|The first cut is made, or a decisions.md line says why not" \
  --type system
for id in P2-983 P2-984 P2-985 P2-986 P2-987 P2-988 P2-989 P2-990 P2-991 P2-992 P2-993 P2-994; do
  $T deps "$id" --remove P2-978,P2-979,P2-980,P2-981,P2-982,P2-965
  $T edit "$id" --desc-append "Flow reset 2026-12-09: output is refine rows (source self), not fix tasks. The reader is a Sonnet verifier."
done
$T deps P2-474 --remove P2-557,P2-556
$T deps P2-1054 --add P2-863
for id in P2-573 P2-643 P2-662 P2-685 P2-633; do $T move "$id" --phase P2 --priority 4; done
$T note P2-213 "Flow reset 2026-12-09: do not start. Nine acceptance lines over four systems. The planner checks read-only what the composite city already does and re-cuts it, as a REPLAN after the district checks (P2-983 to P2-994)."
# task.mjs has no command that opens a replan item without an inbox note; open it with the next owner note triaged
# direction, or as part of the planner's REPLAN after the district checks.
$T deps P2-579 --add P2-995
# P2-580 and P2-581 already wait on P2-579 (chain), so they move behind P2-995 with it.

# ---- Left to builder tasks ------------------------------------------------------------------------------------------
# T1 (refine register in task.mjs): seeds harness/state/refine.json from harness/design/REFINE.md; until then rows are
#   kept by hand on that page, and `task.mjs done --refine` / `refine add` do not exist.
# T2 (partial retired): `refine convert-partials` for the 38 legacy partials; the one partial per lane limit goes.
# T7 (rules clean up): the seven score rows to notRules, the 27 stale pending rows, the 8 on skipped tasks.

$T status
