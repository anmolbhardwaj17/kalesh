# Refine register

Written by `node harness/bin/task.mjs` from `harness/state/refine.json` (P2-1078). Do not edit this page by hand: every `task.mjs done --refine`, `refine add`, `refine close` and `refine page` writes it again. Flow reset: `harness/design/audits/2026-12-09_FLOW_RESET.md` 3.2.

Rows: 1 (open 1, closed 0). Open by sev: car 0, 10m 0, 3m 0, perf 0, check 1.

## How to use it

- One row per fault. No follow-up tasks. Add: `task.mjs done <id> --summary "..." --refine "sev|system|where|what"` (repeat the flag), or `task.mjs refine add "sev|system|where|what" --source owner --msg <inbox id>`. Close: `task.mjs refine close R-n --by <task id>`.
- **sev**: `car` (seen from a car at speed), `10m` (on foot at 10 m), `3m` (hero bar only), `perf` (a cost line, judged only in the window), `check` (a check or tool is wrong, the player sees nothing). A crash, a console error or a feature that does not do its job is never a row: it fails the task or is a priority 1 bug.
- **source**: `owner` (his note, with the inbox id), `self` (builder, orchestrator, district check), `reader` (look-dev reader), `window` (the window run).
- **Refine pass**: one task per system, up to 5 rows, sorted car, 10m, 3m (`task.mjs refine list --system <s>`). After each world milestone and after each owner playtest.
- **Class fix**: two open rows of one class in one system get one fix in the shared system with a test that fails on any instance (`task.mjs refine classes`).
- `3m` rows wait for that area's refinement. `perf` rows wait for the window.

## Class fix due

None: no system has 2 open rows of one class.

## Open rows by system

- harness task tool: 1 (check 1)

## Open rows (1)

| Id | Date | Source | System | Class | Sev | Where | What | From |
|---|---|---|---|---|---|---|---|---|
| R-001 | 12-08 | self | harness task tool | - | check | task.mjs refine | refine add with a pipe inside the text needs the flag form; the row string cannot carry one | P2-1078 |

## Closed rows (0)

| Id | Date | Source | System | Class | Sev | Where | What | From | Closed |
|---|---|---|---|---|---|---|---|---|---|
