# Flow reset (2026-12-09, Fable run, RP-185)

Asked for by the owner on 9 Dec: "bro no actually i want u to run a fable run for this and figure out all these flow thing and all becasue we keep on improving only on one thing, lets make things quick man , their foundation should be nice and we can improve on top of it, rather than keeping  on fixing that thing again and agian and trying to improve just one place, u know what i mean, run that agent, it should understad how we work, ssues in this and how it can be improved and speed up our flow, becasue i see we fix something, then i see that same thing in builer agian and again, and its irritating, i feel we should work from pov that system foundation should be solid and then build on it fast, keep things to refine for later but continue work and build faster, laster becasue when i'LL TEST THINGS, i can give more feedback and all as well so i dont want u work keep on improving on things which i ask to change later so lets build furst properly, then if i see issue I'll let u know and u have a ticket to improve that thing, also along with thsi u keep trak of things that u also find which are wrong ok, this way i feel we can speed up the flow properly, plus we keep running same tests again and aguan, beo we sshould run them once a wekk or once in 3-4 days man, becasue only 10% of the time things will fail if we build properly"

What this run did. It read the journal (start, done, partial and added lines, timed by script), the backlog (89 open partials with their chains, 390 todo), the task tool and its partial, brief and template code, the acceptance templates, the rules registry, the three agent files, the knowledge files, the inbox, and the three earlier process audits (27 Nov, 2 Dec, 3 Dec) to see which of their fixes held. Nothing in the game, the backlog, the project rules or a builder's files was changed. This file and the register draft beside it (`2026-12-09_REFINE_DRAFT.md`) are the only output.

Marks: "measured" is a number read from a file today. "my judgement" has no single source.

## 0. For the owner, one page

**You are right on all four points.**

1. **The same thing does come back.** On 8 Dec, 37 builder runs ended: 8 done, 29 "partial". Each partial made a new task. 30 tasks were added that day. The traffic ring is on its fifth task, the wires on their sixth, the skyline on its fifth, the bus stop on its fourth. That is what you see in the builder strip.
2. **It is the flow, not the builders.** The task tool refuses to close a task below its bar unless a new follow-up task is named. So every shortfall becomes a new task by design. Three audits said "no follow-up tasks, one list". The words went into the rules. The tool was never changed.
3. **The tests are run too often.** The full test takes 19 minutes on a quiet Mac and 20 to 25 loaded, before every merge. Since 3 Dec the journal shows it going red on timing under load 4 times and catching a real bug the task's own tests missed 0 times (my reading of the wording, low confidence).
4. **Speed numbers are judged on a Mac that is never quiet.** 17 of the 27 open world partials say "no quiet window" or "load". One whole run on 9 Dec chased a boot "regression" that was memory, not code.

**The new flow in six lines.**

1. A task merges when the thing it adds works in the game in its named view, its own tests pass, and there is no console error. One round.
2. Everything else goes on one list, the refine register: leftovers, small look rows, cost lines, your notes, and what we find wrong ourselves. No follow-up tasks. No "partial".
3. The list is worked in refine passes: after each world milestone and after each time you play. One task per system takes up to 5 rows.
4. The same kind of fault twice in one system is fixed once in the shared system, with a test that fails anywhere it shows up. Not per place.
5. Per merge: a check that takes minutes (the changed area's tests plus a boot smoke). Every 4 days or 12 merges, with no builder running: the full test, the quick set and all speed numbers, on main.
6. Tasks are cut to pass in one run on a busy Mac: one system, three lines, no "quiet window", no "green twice".

**What you will see.** Tasks close. The builder strip moves to the next system of the world, not "round 4". One number for debt (register rows by system) in place of 89 partials. A window report every 4 days. A world you can drive with traffic and walkers on by default.

**What it costs, honestly.** Main can carry a hidden break for up to 4 days. The window finds it and bisects. The register can turn into a new pile if passes are skipped. Seven small harness tasks are needed so this holds (about one builder day, spread out). Our estimates have slipped 2 times before.

**You decide four things. Each has a default, nothing waits.**

| # | Question | Default |
|---|---|---|
| 1 | Window every 4 days or 12 merges | Yes |
| 2 | Traffic ring and people ring on by default in the play copy, outside the golden street | Yes, after the first window |
| 3 | The 38 old parked partials become parked rows on the register | Yes |
| 4 | The window needs about 2 hours with no builder. It runs when the session is on and the Mac is free. If the Mac is busy, the tests still run and speed lines print "not judged" | Yes |

## 1. How we work today, in one page

Measured from the journal unless marked.

| Step | What happens | Real cost |
|---|---|---|
| Add | The planner or orchestrator adds a task. The template adds lines by type | Open P2 tasks: median 6 acceptance lines, up to 16. 65 of 128 have over 5 |
| Start | Branch, brief | The agent loads 61.7 KB of project rules, a 6.5 KB agent file and a 10.7 KB brief. The task's own text is about 1.5 KB of that |
| Build, round 1 | Builder works, runs its own tests and scenarios | Median run 0.78 h on 8 Dec (1.0 h on 4 Dec). 2 of 35 runs over 1.5 h. Runs are not long. Tasks take more runs |
| Round 2 | Same task again for what round 1 missed | 12 of 28 partial reasons since 8 Dec say "two rounds". 5 tasks are at round 3 or 4 |
| Look read | One Sonnet reader per sheet batch | Capped at 15 min |
| Full test | `npm test` on the branch before merge | 19 min quiet (P2-944), 20 to 25 loaded. Reruns on timing: P2-946 (Godot part timed out twice at load 40), P2-1060 (two suites rerun alone), P2-1040 (one scenario) |
| Merge | Commit, PR, merge, state commits, play copy | About 5 min |
| End state | done, or partial plus a new follow-up task | 8 Dec: 8 done, 29 partial, 30 added. 25 of the 29 were forced past the one partial per lane limit |
| Checkpoint | `verify --quick` on main every 3 or 4 merges | Red on a loaded first boot made P2-1062: a 41 minute run that found memory, not code |

So one merged task costs about 2.3 to 2.6 hours (two runs, a full test, a read, a merge), and 3 of 4 merges still spawn another task. The partial share is rising: 6 of 34 on 3 Dec, 19 of 39 on 4 Dec, 29 of 37 on 8 Dec. Since 3 Dec, 78 tasks were added one by one and 29 of them are follow-ups by title (round, leftover, rerun, quiet window).

State today: 564 done, 89 partial (38 parked legacy, 27 world, 15 Blender, 9 other), 390 todo, 199 skipped.

## 2. Why the same faults come back

### 2.1 The top causes

**Cause 1. The tool turns every shortfall into a new task.** `task.mjs partial` refuses without `--followup <id>` (`harness/bin/partials.mjs` checkMark). So a task that misses one line cannot close without a new task existing first. 25 of 78 chains are three or more links deep. Examples: wires P2-837, 840, 1039, 1041, 1042, 1045. Traffic ring P2-958, 1013, 1015, 1016, 1059. Skyline P2-1021, 1032, 1037, 688, 1057. Band blocks P2-1020, 1028, 1035, 1048. Bus stop P2-846, 1056, 1058. The place leftovers were meant to go, the punch list P2-308, is a done task, and `builder.md`, `verifier.md` and `planner.md` still point at it.

**Cause 2. The fault is fixed where it showed, not in the system that makes it.** The traffic ring is the clear case. Five tasks fixed five different rule gaps: keep-left in narrow lanes, two paths joining one lane, a long body's tail on a turn, a bus sweeping past a nosed-in rickshaw, a two-wheeler cutting into a junction path. Each rerun showed the next pair at the next junction. It is one class: two bodies overlap. No rule list can name every case. Nothing at the bottom of the traffic step says "a body never moves into space another body holds". The same shape shows in the far ring edge count (P2-1028, 1035, 1048: three tasks patching places before anyone asked if the count itself is wrong; rays through the "holes" hit solid geometry).

**Cause 3. Speed is judged per task on a Mac that cannot be quiet.** 22 of the 56 open world tasks carry a "quiet window", "stream_far_200 green" or "verify --quick" line. 17 of 27 open world partials cite load or noise. The margins are inside the noise: streaming step 0.862 to 0.903 ms against 0.85 (P2-1026), band blocks 0.4 against 0.35 with about 0.5 ms of noise (P2-1028), traffic tick 1.3 against 1.0 "at the same load" (P2-1014). `stream_far_200` is in 8 task titles and "boot" in 19. The template adds the line by keyword: any task whose text says streaming, lod or perf gets "stays inside its signed budget on a quiet machine".

**Cause 4. The foundation is found out while content is being made on it.** The Blender path was proven on a bollard. Then content tasks hit its gaps one at a time, each costing a partial and a round: baked props not drawn in the game (P2-1004), the 2048 atlas cap (P2-1007), big props failing texel (P2-846, 1055, 1056, 1058), a bake that leaves a face black (P2-967, 1060), a hero bar read applied to common level props (P2-1000, 1001, fixed by the two bars decision on 8 Dec). In the world lane: frame masses overlap each other (29 percent of bay columns, found in round 2 of P2-959), and the streaming scenario cannot run an A/B without the far ring (P2-1026).

**Cause 5. Lessons do not reach the next builder, and the rules contradict the mode.** Knowledge is 296 KB in 10 files (rendering 92 KB, world runtime 41 KB, against a 12 KB cap each). A brief prints at most 6 lines, picked by words shared with the title. `decisions.md` is 415 KB. P2-1029 wrote down on 8 Dec why a first boot is slow. The same evening a red checkpoint became P2-1062 and a builder spent a run finding it again. The agent files disagree with the mode in force: `builder.md` still says run `verify --quick` at the end and self-score each object; `verifier.md` still fails a task under the score pass line; 43 open P2 tasks still carry a 7.0, 7.5 or critic line and 63 a 3 m or hero line, though the mode says no score gate and a 10 m common bar. 324 rules, 139 enforced.

**Cause 6 (smaller). Checks make tasks.** Open now and born from a loaded or flaky check, not from the game: P2-942, 1005, 1014, 1025, 1026, 1027, 1036. The 2 Dec audit counted 39 such tasks in a week.

### 2.2 Did the earlier audits' fixes hold?

| Fix | Said on | Held | Evidence |
|---|---|---|---|
| No follow-up tasks, one punch list | 27 Nov, 2 Dec | No | The tool still needs `--followup`. P2-308 is closed. 29 follow-ups since 3 Dec |
| One round by default | 27 Nov | No | A "two-round rule" is now in decisions.md. Rounds 3 and 4 exist |
| Drop the one partial per lane limit | 27 Nov | No | Forced 25 times on 8 Dec |
| Cost lines report, do not gate | 27 Nov, 2 Dec | Half | verify prints "not judged" (works). Tasks still carry the cost line, so they end partial |
| Project rules down to 15 KB | 27 Nov | No | 46, then 52.6, now 61.7 KB. 18.8 KB of it is retired mode lines |
| Agent files match the mode | 27 Nov | No | See cause 5 |
| Harness freeze | 27 Nov, 2 Dec | No | Tool files 198, 214, now 244. Rules 302, 314, now 324. Test files 290, 377, now 452 |
| No score gate | 3 Dec | Half | Readers write lists (works). Template and 43 open tasks still carry score lines |
| Enforcement fixes E1 to E8 | 3 Dec | Yes | P2-944 to P2-950 done. The intake refuses, lanes are in the tool |
| Tripwires as warnings, 3 line fix template, boot stores | 27 Nov | Yes | P2-480, P2-481, P2-1024 |

**The pattern: a fix that changed a tool or a data file held. A fix that changed words did not.** So section 4 is written as tool and data edits, and the words follow them.

## 3. The new flow: foundation first, then build fast

### 3.1 What a task must prove to merge (the merge bar)

Three lines, the same for every builder task:

1. **It works.** The thing the task adds does its job in its named view or scenario, driven with real inputs. One or two shots are read.
2. **Its tests are green.** The task's own tests and `npm run check:merge`.
3. **No console error.**

One round. If the merge bar is not met, the task fails and comes back once with the notes. A second fail goes to the planner, who cuts it smaller or names the missing foundation piece. It never becomes "round 3" as a new task.

Look work adds one thing: the look-dev sheet is read by an independent reader at the common bar (10 m, the car, the air). A row a player would notice at 10 m is fixed once in the same task. Rows seen only at 3 m are register rows until that area's refinement.

### 3.2 The refine register (what moves to later)

One list. Data in `harness/state/refine.json`, written only by `task.mjs`. A page for people at `harness/design/REFINE.md`. Until the tool task lands, the orchestrator keeps the page by hand from the draft beside this file.

A row: id (R-n), date, source (owner, self, reader, window), system, class, sev, where (the view or scenario), what, from (task or inbox id).

Sev says who would notice: `car` (from a car at speed), `10m` (on foot at 10 m), `3m` (hero bar only), `perf` (a cost line), `check` (a check or tool is wrong, the player sees nothing). A break the player hits (crash, console error, the feature not doing its job) is never a row. It fails the task or is a priority 1 bug.

What goes in:
- Builder leftovers: the builder returns `REFINE:` rows in place of `FOLLOW-UPS:`. The orchestrator records them with `task.mjs done <id> --refine "..."`.
- Reader rows below the block line.
- Owner notes that are not a breakage: one row each, the same day, with the inbox id. The reply says "on the refine list as R-n, next pass for <system>". A real breakage is still a priority 1 bug and may jump the queue.
- What we find ourselves: the orchestrator's first look at a merge shot ("what would the owner wince at"), the district common level checks (P2-983 to P2-994), the window report.

How rows are worked:
- **Refine pass.** One builder task per system, up to 5 rows, sorted car, 10m, then 3m. Passes run after each world milestone (about weekly) and after each owner playtest. Between milestones at most 1 run in 5 goes to rows, and only to `car` rows from the owner.
- **`3m` rows wait** for that area's refinement pass (phase 4 of the world plan), unless the owner asks.
- **`perf` rows** are judged only by the window (3.6).
- **Class fix** (3.3) when `task.mjs refine classes` prints a system with 2 open rows of one class.

### 3.3 A shared-system fix, done once

When the same class shows twice in one system, there is no third per-place fix. One class fix task:

1. Name the class and the one shared system that owns it (the traffic step, the intake spec, the bake, the placer).
2. Fix it there, at the lowest layer every case passes through.
3. Add an invariant test that fails on any instance, anywhere: a headless soak over many seeds, an intake rule, a bake gate. Not a site scenario "green twice".
4. Put one line in the system's Contract block (the top of its knowledge file, always printed in briefs of that area).
5. Close every row of that class in one go.

First use: the traffic separation invariant (section 5.3, task W1). Second, when the Blender lane resumes: the texel class by reach in the intake spec (row R-026), decided once, not per prop.

### 3.4 Task sizing: what fits one 90 minute run

- One system or one kind of object. At most 3 own acceptance lines. The type template adds its lines after those.
- Every line can pass in one run on a loaded Mac. No line says "in a quiet window", "green twice", "every tile" together with a cost, or the hero bar.
- Cost is printed with the load. It is a report.
- Map scale work is two tasks: (a) the system working in one district, in play; (b) the rollout to every tile with one bake.
- A new pipeline is proven on the hardest case it will meet, not the easiest, before content is planned on it (a bus stop and a stacked facade, not a bollard).
- Split when the title has "and" twice or "then", or the desc lists parts (1), (2), (3).

### 3.5 Partial policy

The partial status is retired for new work. A task ends done (with rows) or failed. The follow-up requirement and the one partial per lane limit go. Open partials are converted once: done, plus a row each (5.1). The phase gate stops failing on partials and prints the open row counts by sev.

### 3.6 Test cadence

| When | What runs | Time | Who |
|---|---|---|---|
| While building | Only what the builder touched: its test files (`npx vitest run <files>`, `GODOT_TEST_ONLY=<suites> npm run test:godot`), its scenario with `--only ... --no-checks` | seconds to minutes | builder |
| Per merge | `npm run check:merge`: typecheck, vitest for the files changed against main, the Godot suites mapped to the changed paths, then a smoke (`boot_title`, `hooks_contract`, at most 2 mapped scenarios) | target under 8 min | builder once at the end, orchestrator once on the commit |
| Window: every 4 days or 12 merges, no builder running | `node harness/bin/window.mjs` on main: full `npm test`, `verify --quick`, the perf set, each perf line up to 3 runs, load and swap printed | about 2 h | orchestrator |
| Phase gate | `verify --all` | as today | verifier |

When a window line goes red:
1. Rerun that line alone once. Green: a noted flake, no task.
2. Still red: `window.mjs bisect <line>` over the merges since the last green window. A test bisects with the merge check, a scenario with `--only`. About 4 steps for 12 merges.
3. One fix task per red line, naming the merge. Priority 1 only when a player sees it (crash, console error, a feature broken). Else priority 2 behind the task in flight.
4. Main is "last window green at <sha>" on the dashboard. The play copy still updates per merge, so the owner tests the newest build.

The arithmetic (my judgement): 12 merges at 22 minutes of full test is 4.4 hours plus reruns. One window is 2 hours, plus about 40 minutes of bisect if one line in ten breaks, as the owner expects. That frees about 2 hours per 12 merges and removes every per-task rerun.

### 3.7 Perf judged only in the window

- A task never passes or fails on a cost number. It prints the number and the load.
- In the window a line is green, watch (over by less than 10 percent or the run to run spread, whichever is larger) or red (over by more than that in 2 of 3 runs). A line measured above load 4 is "not judged". It is never red and never a task.
- Signed budgets (`perf_budgets.json`: p95 frame 10 and 12 ms, draw calls, memory, load) stay as signed. Per-system lines that tasks set for themselves before anything was measured (0.35 ms, 0.85 ms, 1.0 ms tick) become watch lines.
- The first window is the baseline for the whole-map lines. The real cost work is one task (P2-965, W13) after the world has its systems on.

### 3.8 Lessons that reach the builder

Each knowledge area file gets a `## Contract` block at the top: at most 8 lines, the things that must never be broken in that system. The brief prints them always. A class fix adds its line there. The rest of each file is cut under 12 KB in one planner CONSOLIDATE run (decisions.md too).

## 4. The exact edits

Order: 4.1 to 4.9 are by hand, today, by the orchestrator. 4.10 are builder tasks. Nothing in 4.1 to 4.9 needs the tools: until they land, close a task with `task.mjs done <id> --summary "..."` and add its rows to `harness/design/REFINE.md` by hand.

### 4.1 Project rules, "Modes"

**Add as the first bullet** (the brief parser needs the bold name, `ON`, and the labelled sub-bullets; no sub-bullet may hold the word that marks a retired mode):

```
- **FOUNDATION FIRST, BUILD FAST: ON (Anmol 2026-12-09: "system foundation should be solid and then build on it fast, keep things to refine for later but continue work and build faster", and on tests "we sshould run them once a wekk or once in 3-4 days man").** Wins over the lane and check lines of FOUR PHASE WORLD PLAN; its Phases and Making lines still hold. Source: harness/design/audits/2026-12-09_FLOW_RESET.md.
  - **Lanes.** One world builder in the main checkout while BLENDER LANE PAUSED is on. The Blender lane (`.worktrees/blender`) comes back when Anmol says resume. The CP trial lane stays parked. `.worktrees/verify2` for window runs.
  - **Bars.** The whole map right from a car, from the air and on foot at 10 m. Hero streets at 3 m, later. A task is judged at the common bar only; what shows only at 3 m is a refine row.
  - **Merge.** A task merges when three things are shown: the thing it adds works in its named view or scenario with real inputs (shot read), its own tests and `npm run check:merge` are green, and the game logs no console error. One round. If the merge bar is not met the task fails and comes back once; it never becomes a new task.
  - **Refine.** Everything else is a row on the refine register (`task.mjs done --refine`, `task.mjs refine add`; page harness/design/REFINE.md): leftovers, reader rows, cost lines, owner notes that are not a breakage, faults we find ourselves. No follow-up tasks, no partial status. Rows are worked in refine passes, one task per system and up to 5 rows, after each world milestone and after each owner playtest. Two open rows of one class in one system: one class fix in the shared system with a test that fails on any instance, never a per-place fix.
  - **Checks.** Per merge only `npm run check:merge` (typecheck, the changed area's tests, a boot smoke; minutes). No full npm test, no verify --quick and no cost judgement per task. Every 4 days or 12 merges, with no builder running: `node harness/bin/window.mjs` on main (full npm test, verify --quick, the perf set). A red line: one rerun alone, then a bisect over the merges since the last green window and one fix task per line, priority 1 only when a player sees it. Cost numbers are printed with the load in every task and judged only in the window.
  - **Sizing.** One task is one system or one kind, at most 3 own acceptance lines, each passable in one run on a loaded machine. No line says quiet window, green twice or the hero bar. Map scale work is two tasks: the system working in one district in play, then the rollout to every tile.
```

**Edit FOUR PHASE WORLD PLAN:** delete its `Lanes.`, `Bars.` and `Checks, efficient by design.` sub-bullets (the new mode holds them). Change "The only mode in force; every other mode line below is history." to "Its Phases and Making lines hold under FOUNDATION FIRST, BUILD FAST."

**Keep:** BLENDER LANE PAUSED, MEMORY PRESSURE. TWO BUILDERS AT A TIME (held).

**Move to `harness/state/decisions_archive.md` "Retired mode lines"**, whole, with their sub-bullets (18.8 KB): ONE BUILDER AT A TIME (USAGE LIMIT), GOLDEN STREET FINISH FREEZE, THREE LANES, ELEMENT BY ELEMENT FINISH, SECOND AGENT FOR PEOPLE, LEAN CHECK, TWO LANES, ONE BUILDER AT A TIME PLUS ONE VERIFIER, FAST BUILD, FOUR LANES, DISTRICT PREP LANE, TWO STREET BUILDERS PLUS THE CAR BUILDER, ONE BUILDER PLUS ONE VERIFIER, CAR LANE, GOLDEN STREET FIRST, LIGHT SLOT. Leave one line in their place, and leave OTHER MODES as it is:

```
- **OLDER MODES: OFF.** Sixteen retired mode lines are in harness/state/decisions_archive.md "Retired mode lines".
```

One retired bullet must stay: `harness/bin/brief_digest.test.mjs` expects the brief to print "N older mode lines are history", and the brief prints that only when N is above 0.

### 4.2 Project rules, the rest

| Where | Change |
|---|---|
| Loop step 2, triage | Add one line: "An owner note that is not a breakage becomes a refine row the same day (`task.mjs refine add --source owner --msg <id> ...`), acknowledged with `--triage answer` and the row id in the reply. `known` and `newclass` are used only when the same class comes back a second time." |
| Loop step 5 "Verify by tier" | Replace the verifier tier, self-check tier, "On PASS or green", Batching, Verify on a snapshot, Polish items, Speed rules and Time-box bullets with the block below. Keep the Models, Fable now, Session log size, content-writer check, Play copy, Progress shots and Camera bullets |
| Loop step 5 | Delete: the Fable tier history list (keep "Fable now"), Parallel, Run ahead, Lane 2, both Regression sweep bullets |
| "Phase 0" section (7.3 KB) | Move to `harness/design/templates/PHASE0_LOOP.md`. Leave one line: "Phase 0 is done (three sign-offs recorded). Its loop is in harness/design/templates/PHASE0_LOOP.md." |
| Rule 8 | No change |

Step 5 replacement:

```
5. **Check and merge (FOUNDATION FIRST, BUILD FAST).**
   - Every task: when the builder reports, rerun `npm run check:merge` on its commit and read one or two of its shots. Merge bar: the thing works in its named view, its own tests and the merge check are green, no console error. Met: commit, `task.mjs done <id> --summary "..." --refine "<row>"` once per leftover, PR, merge. Not met: `task.mjs fail <id> --reason "..."`; it comes back once. A second fail: spawn the planner with REPLAN to cut it smaller or name the missing foundation piece.
   - Look-dev sheets: one Sonnet reader per three sheets, 15 minutes, a difference list at the common bar. A row a player notices at 10 m is fixed once in the same task. The rest are refine rows.
   - First look: for every merge that changes what the player sees, write one refine row for the worst thing still in the shot, or say there is none.
   - Window: when `task.mjs status` prints `window: due`, finish the task in flight, start no builder, run `node harness/bin/window.mjs` and read its table. Red line: rerun it alone once; still red: `window.mjs bisect <line>`, then one fix task (priority 1 only when a player sees it).
   - Refine pass: after each world milestone and after each owner playtest, one task per system with up to 5 rows (`task.mjs refine list --system <s>`). `task.mjs refine classes` naming a system: one class fix task there before any other fix in it.
   - `verify.mjs --all` runs only at phase gates.
```

Target size after 4.1 and 4.2: under 30 KB (from 61.7).

### 4.3 Agent files

| File | Change |
|---|---|
| `.claude/agents/builder.md` "Check your own work" 1 and 2 | Replace with: "1. While iterating run only what you touched: your test files (`npx vitest run <files>`, `GODOT_TEST_ONLY=<suites> npm run test:godot`) and your scenario (`verify.mjs --only <names> --no-build --no-checks`). 2. At the end, once, on final code: `npm run check:merge`. Never `npm test`, never `verify --quick`, never wait for a quiet window: print each cost number with the load and move on." |
| same, item 4 (self-score) | Replace with: "Look work: make the look-dev sheet. An independent reader reads it. No self-score." |
| same, "Rounds and faults" | Replace the Leftovers line and "Meet every criterion, or return RESULT partial" with: "Meet the merge bar: it works in its named view, tests and merge check green, no console error. Anything else you see wrong is a REFINE row, not more work and not a new task. If the merge bar cannot be met in this run, return RESULT failed and name the one thing in the way." |
| same, Return | `RESULT: implemented | failed`. Replace `FOLLOW-UPS:` with `REFINE: <rows: sev | system | where | what, or none>`. Drop `SCORES:` |
| `.claude/agents/verifier.md` | Task mode: no `verify --quick`, no freshreport step; run the task's named scenarios and read at most 6 shots at the common bar. Item 5 (rescore, "under the pass line fails the task"): replace with "Write a difference list, no score. Only a merge bar miss fails a task." `POLISH:` becomes `REFINE:` rows. Drop the P2-308 line |
| `.claude/agents/planner.md` | Size rule: "at most 3 own lines, each passable in one loaded run". Leftovers line: "Leftovers are refine rows, never tasks." Drop the P2-308 lines and "quick once" from the example |

### 4.4 `harness/data/accept_templates.json`

| Key | Change |
|---|---|
| `common` id `green` | text: "typecheck and npm run check:merge are green on the final tree (the summary line is in the report)". Add `check:merge` to `covers` |
| `common` id `perf` | text: "Cost: the task prints its cost number with the machine load (a report, never a gate here); the budget is judged in the next window run". Keep `when` |
| `bug_lines` | Keep `bug_repro` and `bug_view`. Remove `bug_flake` (needs quick) and `bug_rule` (a rule row per bug; classes now come from the register) |
| `lines.look` | Remove `look_library` (a score gate). `look_close` text: "Shots from the car seat and at 10 m on foot show the change with no fault a player notices; what shows only at 3 m is a refine row" |
| `lines.prop` id `prop_close` | text: "The look-dev sheet is read by an independent reader at the common bar (LOCK OK at 10 m); 3 m rows go to the refine register" |
| new key `sizeWords` | `["quiet window", "in a quiet", "green twice", "hero bar"]` (read by the size warning, task T6) |

Then run `npx vitest run harness/bin/accept.test.mjs harness/bin/accept_review.test.mjs harness/bin/brief.test.mjs`. Do not run `apply_templates.mjs` over old tasks; 4.9 and section 5 edit the ones that matter.

### 4.5 `harness/data/brief_digest.json`

- `modes.labels`: `["Lanes", "Bars", "Merge", "Refine", "Checks", "Sizing"]`.
- Line `st_quick` text: "At the end, once: npm run check:merge. No npm test and no verify --quick per task; --all only at gates. Print cost with the load; it is judged in the window. A scenario that passes on a rerun with no change is a flake: report it."
- The score line of prop and look briefs (the one reading "no score gate ... a reader lists what differs"): add "Leftovers are REFINE rows, never tasks."
- Run `npx vitest run harness/bin/brief_digest.test.mjs harness/bin/brief.test.mjs`. Briefs made before this edit are stale; make them again.

### 4.6 `harness/kit.config.json`

Add:

```
"window": { "_doc": "Flow reset 2026-12-09. The full npm test, verify --quick and the perf set (harness/verify/window_set.json) run on main with no builder, every `days` days or `merges` merges, whichever comes first (harness/bin/window.mjs). A perf line is red only when over its budget by more than noiseBand (or the run to run spread if larger) in 2 of `runs` runs; a line measured above maxLoad is not judged.", "days": 4, "merges": 12, "runs": 3, "noiseBand": 0.10, "maxLoad": 4 }
```

`perfWindow` stays as it is.

### 4.7 `package.json`

Today, before the tool exists:

```
"check:merge": "npm run typecheck && node harness/bin/verify.mjs --only boot_title,hooks_contract --no-checks"
```

The builder adds its own test files and its one scenario by hand in the same report. When task T3 lands: `"check:merge": "node harness/bin/mergecheck.mjs"` and `"window": "node harness/bin/window.mjs"`. `npm test` stays as it is; only the window and the gates call it.

### 4.8 `harness/data/rules.json` (task T7 does it; the list is here)

- Move to `notRules`, reason "score gates retired, owner 2026-12-03 and 2026-12-09": `rm_builder_scores`, `rm_verifier_rescores`, `rm_critic_sweep`, `rm_precheck_recipe`, `fb_look_critic`, `ref_two_scores`, `ref_both_bars`.
- `ve_accept_perf` text: "Perf-sensitive tasks name the perf scenario and print its number with the load; the budget is judged in the window run."
- `ve_loaded_machine_unjudged`: status enforced, text ending "...and outside a window run a cost number never passes or fails a task."
- `ve_quick_set`: add "Run in the window and at gates, not per task."
- 27 pending rows name a task that is done: set each to enforced with the check that task built, or move it to `notRules`. 8 pending rows name a skipped task: move to `notRules`. The 51 pending rows on parked P2X tasks (reels) stay.
- New rows (3): `pr_merge_bar`, `pr_refine_register`, `pr_class_fix`, with the texts of 4.1 Merge and Refine, each naming its tool test in `enforced_by` once T1 and T2 land.

### 4.9 State files

| File | Change |
|---|---|
| `harness/state/decisions.md` | One entry "2026-12-09 Flow reset: foundation first, build fast" with the owner's words above, the six lines of section 0, and "replaces the two-round rule, the partial status and the full test per merge". Then a planner CONSOLIDATE run moves entries before 2026-12-03 to the archive |
| `harness/design/REFINE.md` | Create from `harness/design/audits/2026-12-09_REFINE_DRAFT.md` |
| `harness/design/DEFERRED.md` | Four rows: per-task cost gates (to the window); 3 m rows on common level assets (to each area's refinement); P2-579 to P2-581 real footprints beyond the pilot (after the common level checks); the 18 skipped follow-ups of 5.2 (now register rows) |
| Promises | PR-3 ("partial work merges only ... with every gap a named follow-up") is replaced by the owner's words of 9 Dec: close it with `task.mjs promise kept PR-3` and a note naming this entry. PR-1, PR-2 and PR-7 (critic sweeps, 8 line scores, look-judge rescore) were replaced on 3 Dec: same |
| Knowledge | A planner CONSOLIDATE run after T5: a `## Contract` block of at most 8 lines per area file, each file under 12 KB |

### 4.10 Tool changes as builder tasks (add-json ready)

Save the block as `harness/state/plan_RP185.json` and run `node harness/bin/task.mjs add-json harness/state/plan_RP185.json`, then tag each `--lane world`. T1 and T3 run before the next world task. T2 and T4 before the first window is due. T5 to T7 in gaps. W1 to W8 are the world tasks of section 5.

```json
[
 {"phase":"P2","title":"Refine register in the task tool: done --refine, refine add, list, close","desc":"T1. Flow reset 2026-12-09 (harness/design/audits/2026-12-09_FLOW_RESET.md 3.2). Pillar: harness (serves every pillar). Files: harness/bin/task.mjs, a new harness/bin/refine_lib.mjs with its test, the state file harness/state/refine.json, the page harness/design/REFINE.md written by the tool. A row: id R-n, date, source (owner, self, reader, window), system, class, sev (car, 10m, 3m, perf, check), where, what, from (task or inbox id), state. Seed the state from the rows of harness/design/REFINE.md as it stands. No game code.","accept":["task.mjs done <id> --summary \"...\" --refine \"sev|system|where|what\" (may repeat) marks the task done and adds one row per --refine with the task id; refine add, refine list [--system s] [--sev x] and refine close R-n --by <task id> work on a scratch state (vitest)","task.mjs status prints one line 'refine: N open' with the count by sev, and refine classes prints every system with 2 or more open rows of one class as 'class fix due'","The seeded rows are in harness/state/refine.json and REFINE.md is written from it (row count printed, the same in both)"],"deps":[],"agent":"builder","priority":1,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Partial status retired: open partials become done plus a refine row, the lane hold removed","desc":"T2. Flow reset 3.5. Pillar: harness. Files: harness/bin/task.mjs (partial, next, gate), harness/bin/partials.mjs, their tests, the dashboard debt line. The follow-up requirement and the one partial per lane limit made a new task for every shortfall: 25 of 29 partials on 2026-12-08 were forced past the limit.","accept":["task.mjs partial prints 'retired: use done --refine, or fail' and exits 2; task.mjs refine convert-partials turns every open partial into done with one row each (its reason as the text, legacy ones tagged parked) and prints the count; after it task.mjs partials prints 0 open (vitest on a scratch state)","next holds no task because of a partial (holdReason test); the phase gate no longer fails on partials and prints the open row counts by sev","The dashboard debt line shows the register count (dashview test)"],"deps":["#1"],"agent":"builder","priority":2,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Merge check: npm run check:merge runs typecheck, the changed area's tests, a boot smoke","desc":"T3. Flow reset 3.6. Pillar: harness. Files: a new harness/bin/mergecheck.mjs with its test, harness/verify/merge_check.json (path prefix to vitest globs, Godot suites and scenarios, the shape of quick.json), the package.json script. Vitest through `vitest related` on the files changed against origin/main; Godot suites through the GODOT_TEST_ONLY filter that game/tests/run_tests.gd already reads; the smoke is verify --only boot_title,hooks_contract plus at most 2 mapped scenarios, with --no-checks. One heavy lock slot. It replaces the full npm test per merge (19 min quiet, 20 to 25 loaded).","accept":["npm run check:merge on a branch prints its plan (--dry prints it and runs nothing), runs it, prints one summary line and writes harness/reports/mergecheck/<sha>.json; exit 1 on a failed test, a failed scenario or any console error","Replayed on three merged commits (one in game/world, one in tools, one harness only): each under 8 minutes with the times and the load printed; the harness only one starts no game","A changed path with no mapping runs the tests of its own folder and says so; it never falls back to the full suite (vitest)"],"deps":[],"agent":"builder","priority":1,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Window run: window.mjs runs the full npm test, verify --quick, the perf set on main into one report","desc":"T4. Flow reset 3.6 and 3.7. Pillar: harness. Files: a new harness/bin/window.mjs with its test, harness/verify/window_set.json (first list, each name checked against scenarios.json: perf_baseline, stream_200, stream_far_200, city_lod_140, far_ring_cost, golden_pd01_life, traffic_ring_cp, traffic_ring_ito, traffic_ring_frame, frame_marks_cost, plus bootcost), the kit.config.json window block. A line is green, watch (over its budget by less than the noise band or the run to run spread) or red (over by more in 2 of 3 runs). Load and swap used are printed on every line; a line measured above maxLoad is 'not judged', never red.","accept":["node harness/bin/window.mjs refuses to start while a task is doing or a heavy slot is held and says which (--tests-only runs npm test and quick alone); else it writes harness/reports/window/<date>.json and .md with one row per line: value, budget, load, swap, verdict","window.mjs bisect <line> lists the merges since the last green window and prints the command for the midpoint (check:merge for a test, verify --only for a scenario); tested on a fixture history","task.mjs status prints 'window: last green <sha>, N days and M merges ago' and 'due' past the config's days or merges"],"deps":[],"agent":"builder","priority":2,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Briefs: a system's contract lines always printed; two briefs in one launch pass the check","desc":"T5. Flow reset 3.8. Pillar: harness. Files: harness/bin/brief_lib.mjs and its tests. Today a brief prints at most 6 knowledge lines picked by title words out of area files of 22 to 92 KB, so a lesson rarely reaches the next builder; and checkLaunch refuses a prompt that holds two briefs, which blocks batching small related tasks.","accept":["Lines under a '## Contract' heading of the task's knowledge area file (at most 8, 300 characters each) are printed in every brief of that area, before the title-word lines (brief test with a fixture file)","A prompt holding two or three whole briefs, each with its own fresh stamp and unchanged digest, passes checkLaunch; one stale or edited brief among them refuses it and names which (vitest)","The brief of P2-1063 stays under 14 KB with the new mode lines and a contract block (size printed)"],"deps":[],"agent":"builder","priority":3,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Task size warning in add and add-json: over 3 own lines, or a line no single loaded run can pass","desc":"T6. Flow reset 3.4. Pillar: harness. Files: harness/bin/accept_lib.mjs, accept_check.mjs, the add path of task.mjs, tests. A warning through tripwire.mjs, never a refusal. Own lines are the ones before the template lines. The word list is accept_templates.json sizeWords.","accept":["add and add-json print 'size: <id> has N own lines (limit 3)' for N over 3 and 'size: <id> line k cannot pass in one loaded run' for a line holding a sizeWords phrase (vitest)","accept_check.mjs --size lists the open P2 tasks that trip either warning (count printed)","A title with ' and ' twice or with ' then ' prints 'size: split?' (vitest)"],"deps":[],"agent":"builder","priority":3,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Rules registry clean up: stale pending rows set or dropped, score rows retired","desc":"T7. Flow reset 4.8. Pillar: harness. Data only: harness/data/rules.json, harness/data/brief_digest.json and the rule docs the rows point at. 27 pending rows name a task that is done, 8 a task that was skipped; the score gate rows contradict the mode in force since 2026-12-03.","accept":["Each of the 27 pending rows whose task is done is enforced with the check that task built named in enforced_by, or moved to notRules with a reason; the 8 whose task was skipped move to notRules (counts printed before and after)","The seven score rows of the flow reset 4.8 are in notRules with its reason; ve_accept_perf, ve_loaded_machine_unjudged and ve_quick_set read as written there; pr_merge_bar, pr_refine_register and pr_class_fix exist","node harness/bin/rules.mjs validate is green and every type and role digest stays under its cap (brief tests green)"],"deps":[],"agent":"builder","priority":3,"kind":"feature","type":"tooling"},
 {"phase":"P2","title":"Traffic separation invariant: no two bodies overlap, guarded in the traffic core (class fix)","desc":"W1. Class fix, flow reset 3.3. Pillar: The city opens up. Replaces P2-1059 and closes the chain P2-958, 1013, 1015, 1016. Four rounds each fixed one rule gap at one junction (keep-left in narrow lanes, two paths joining one lane, a long body's tail on a turn, a bus sweeping past a nosed-in rickshaw); the next rerun showed the next pair (a two-wheeler cut-in at ITO). The class is one: two bodies overlap, and no rule list can name every case. Fix it once at the bottom of the traffic step: after every behaviour rule has spoken, a body never advances into space another body's box holds or sweeps this tick, on any lane, any junction path, any body length; it yields or shortens its step. Prove it with a headless soak, not site by site. Scope: game/ai on the existing traffic core, the ring behind its switch. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth): golden views unchanged. One line goes into the Contract block of the traffic knowledge file.","accept":["A new Godot test (headless) runs the lane graphs of the three ring sites (CP arc, ITO, frame Ring Road) for 300 s of sim on 10 seeds each: 0 box overlaps over 0.05 m, and no body held still by the guard for over 20 s (counts printed); the same test fails on main before the fix","traffic_ring_cp, traffic_ring_ito and traffic_ring_frame run once each: overlaps 0, same-way junction checks 0, 5 to 20 moving in view","The ring tick is printed with the load (a report; the window judges it)"],"deps":[],"agent":"builder","priority":1,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Traffic ring and people ring on by default outside the golden corridor","desc":"W2. Pillar: The city opens up. Both rings sit behind --traffic-ring=on and --people-ring=on, so the owner cannot test them in the play copy. After the separation invariant the default flips outside the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth); the switches stay, as =off. The golden zones keep their own traffic and people. Cost is printed here and judged in the next window.","accept":["With no flags, a new scenario drive_ring_default (real inputs) drives ITO to the CP outer circle by day: 5 to 20 moving vehicles and 3 or more walkers in view at three named points (counts printed, three shots read)","golden_pd01_life run once: its vehicle and people counts unchanged against main (tick printed, a report)","0 console errors in both runs"],"deps":["#8"],"agent":"builder","priority":1,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Parked rows by rule on frame streets (W9 part 2)","desc":"W3. Split from P2-961. Pillar: The city opens up. Lane world. Parked vehicles by rule along frame streets by road class and area class, from data. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["Parked rows stand by rule on two named frame streets, one colony road and one market road: count per 100 m printed, inside the rule's range","No parked body on a junction, across a gate or in a bus stop bay on the two streets (test over the placed rows, count 0)","Two car seat shots read; 0 console errors; cost printed with the load (a report)"],"deps":["P2-961"],"agent":"builder","priority":2,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Far cars past the ring as two lights at night (W9 part 3)","desc":"W4. Split from P2-961. Pillar: The city opens up. Lane world. Past the live ring, cars on main roads draw as light pairs at night. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["At 22:00 from a flyover view on the Ring Road, cars past the ring draw as light pairs on the lanes (shot read, count printed)","All far cars are one draw call (printed)","0 console errors; cost printed with the load (a report)"],"deps":["P2-961"],"agent":"builder","priority":2,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Road set rollout: placement layers on every frame tile (W7 part 2)","desc":"W5. Split from P2-964, which proves the set on one district. Pillar: The city opens up. Lane world. One bake at the end. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["Placement layers written for every frame tile (count and hashes printed, the same on a second run)","Three car seat views in three other districts show the road class set standing by rule (kinds counted)","A 100 km/h drive through two districts logs 0 console errors; cost printed with the load (a report)"],"deps":["P2-964"],"agent":"builder","priority":2,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Roofs rollout: roof clutter by rule on every frame building, with far versions (W11 part 2)","desc":"W6. Split from P2-962, which proves the roofs on one district. Pillar: The city opens up. Lane world. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["Every frame building carries roof clutter by rule and one of three roof surfaces (counts printed)","Air views at 70 m over Karol Bagh and Hauz Khas, before beside after: no flat single tone roof","Far versions draw past 600 m (one air view at 300 m read); 0 console errors; cost printed with the load (a report)"],"deps":["P2-962"],"agent":"builder","priority":2,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Far points of light with haze by height at 19:30 (W12 part 2)","desc":"W7. Split from P2-963. Pillar: The city opens up. Lane world. Runs in the light the game has today; the calibrated light stays behind its switch. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["One air view at 300 m and one flyover view at 19:30 show far points of light along roads and in blocks, with haze thicker low than high (shots read beside a dated Delhi evening photo)","The far lights are one draw (printed)","0 console errors; cost printed with the load (a report)"],"deps":["P2-963"],"agent":"builder","priority":2,"kind":"feature","type":"system"},
 {"phase":"P2","title":"Sky visibility per frame tile: dark lanes between buildings (W12 part 3)","desc":"W8. Split from P2-963. Pillar: The city opens up. Lane world. Never edits the golden corridor (x 0.660 to 0.740 km, y 4.620 to 4.800 km, plus the Chowk mouth).","accept":["Sky visibility baked per frame tile (tiles covered printed, the bake hash the same twice)","Two 10 m views, a Laxmi Nagar lane and a Paharganj lane: the lane floor reads darker than the open road beside it (both lumas printed, shots read)","0 console errors; cost printed with the load (a report)"],"deps":["P2-963"],"agent":"builder","priority":2,"kind":"feature","type":"system"}
]
```

## 5. The queue after the reset

### 5.1 Open partials: close as "good enough, refine later"

Close each with `task.mjs done <id> --summary "Flow reset 2026-12-09: good enough at the common bar; the rest is on the refine register as <rows>"`. The rows are in the draft beside this file.

| Group | Close now | Rows |
|---|---|---|
| Traffic ring | P2-958, 1013, 1015, 1016 | R-001, R-002 (closed again by W1) |
| People ring | P2-960 | R-005 to R-007 |
| Masses and streaming cost | P2-475, 1009, 621, 692, 1029 | R-008, R-011 to R-014 |
| Backdrop band, river, edges | P2-1019, 555, 1038, 1020, 1028, 1035, 1023, 1033 | R-015, R-017 to R-020 |
| Skyline and far landmarks | P2-1021, 1032, 1037, 688, 476, 1043, 1044, 558 | R-016, R-021 to R-024 |
| Blender: wires | P2-837, 840, 1039, 1041, 1042 | R-025 |
| Blender: bus stop | P2-846, 1056 | R-026 |
| Blender: follow-up already done | P2-852, 967, 1000, 1001, 1004 | R-027 |
| Blender: lamps | P2-842, 1011, 1034 | R-028 |
| CP trial | P2-829 | none (its remeasure P2-1006 is done) |
| Main and map, follow-up done | P2-712, 769, 790 | R-033 for the rig memory line |
| People and ground benches (wait behind P2-863) | P2-762, 793, 796, 804 | R-032 to R-034 |

That is 49 of the 51 open partials outside the legacy set. Two stay open until their work reports: P2-959 (closes when P2-1063 reports, on the merge bar) and P2-836 (its work is the parked WIP of P2-1010). The 38 legacy partials are converted in bulk by task T2, one parked row each. No hand work on them.

### 5.2 Todo tasks: skip, merge, re-cut

**Skip** (`task.mjs skip <id> --reason "Flow reset: on the refine register as <row>"`), 18 tasks: P2-1059 (W1 replaces it), P2-1061, 1048, 1049, 1051, 1053, 1057, 1046 (rows), P2-1045, 1058, 1052 (Blender rows), P2-1026, 1027, 1036, 1014 (window lines), P2-942, 1005, 1025 (rerun in the first window; a row only if they show there).

**Keep as a real bug:** P2-818 (two console errors at exit). A console error is a merge bar item.

**Re-cut with `task.mjs edit` and `task.mjs deps`** (each waits today on the paused Blender lane or on the owner; "never plan work that waits for the owner"):

| Id | Change |
|---|---|
| P2-961 | Title "Traffic ring 2, part 1: signals on main roads outside the zones (W9)". Own lines: signals cycle on main road junctions inside the ring and vehicles stop on red in one scenario run; two junction shots, day and 19:30; 0 console errors, tick printed |
| P2-964 | Remove deps P2-835, P2-867. Title "Road set by road class on one frame district: Laxmi Nagar (W7 part 1)". Uses the Blender kinds the library holds as approved, code kinds as blockout for the rest; a kind swaps by one data row. Own lines: layers written for the district's tiles; three car seat views (main, colony, market road) with kinds counted; 0 console errors, cost printed |
| P2-962 | Remove deps P2-851, P2-853. Title "Roofs by rule on one frame district: Laxmi Nagar (W11 part 1)". Roof clutter from the kinds the library has, as blockout; the CP roof kit swaps in later by data row. Own lines: counts printed; one air view at 70 m before beside after; 0 console errors, cost printed |
| P2-963 | Remove dep P2-861. Title "Evening windows by share per family at 19:30 (W12 part 1)". Runs in today's light. Own lines: share printed per district; two car seat views and one air view at 19:30; 0 console errors, cost printed |
| P2-965 | Title "Cost pass for the common level: read the window, name the top three costs, cut the first (W13)". Own lines: the window table with rings, road set, roofs and evening on; the top three costs with their ms and system; the first cut, or a decision line saying why not |
| P2-983 to P2-994 | Remove deps P2-978 to P2-982 and P2-965. Add to desc: "Output is refine rows (source self), not fix tasks. The reader is a Sonnet verifier." |
| P2-474 | Remove deps P2-557, P2-556 (the fly menu does not need the Ridge forest) |
| P2-1054 | Add dep P2-863 (hero bar work belongs to the golden street's refinement) |
| P2-573, 643, 662, 685, 633 | Priority 4 (old map leftovers, after the common level checks) |
| P2-213 | Nine acceptance lines over four systems. Do not start it. The planner checks read-only what the composite city already does and re-cuts it (a REPLAN item after the district checks) |
| P2-579, 580, 581 | Move behind P2-995 (real footprints beyond the pilot are refinement; masses already stand on 1,289 of 2,000 tiles). DEFERRED.md row |

Not touched: the 177 parked P2X tasks, the golden street tasks behind P2-863, the people lane, the Blender lane order (P2-835, P2-867, then the family kit pieces, as planned on 3 Dec). When the Blender lane resumes, its first task is the texel class by reach (R-026), then one kind per task at the common bar.

### 5.3 The order for the next week (one world builder)

| Day | Work | Shows |
|---|---|---|
| 0 (today) | P2-1063 reports and merges on the merge bar. The orchestrator applies 4.1 to 4.9, closes the 49 partials, skips the 18. Builder: T1, T3 | Debt as one list |
| 0, night | Window 1 by hand (`npm test`, `verify --quick`, the perf list of T4 with `--only`), no builder. It is the baseline and it answers every "quiet window" row at once | Window report 1 |
| 1 | W1 traffic separation invariant. W2 rings on by default. P2-818 | Traffic and walkers in the play copy |
| 2 | P2-961 signals. W3 parked rows. W4 far cars as lights. T2, T4 in gaps | Signals, parked rows, night lights on far roads |
| 3 | P2-964 road set on Laxmi Nagar. W5 rollout with one bake | Lamps, signs, signals, bins on frame roads |
| 4 | P2-962 roofs on Laxmi Nagar. W6 rollout. Window 2 at night | Roof clutter from the air |
| 5 | P2-963 evening windows. W7 far lights and haze. W8 sky visibility | The map at 19:30 |
| 6 | P2-965 cost pass from window 2. P2-474 fly menu. P2-559 the drive. The 12 district checks (Sonnet readers, rows only). T5 to T7 in gaps | The register filled by our own checks |
| 7 | Refine pass 1: the top `car` rows by system, and any owner notes from his play | |

**New to play at the end of the week:** `npm run play`, then drive Kashmere Gate to Cyber City by day and again at 19:30, with traffic and walkers round you the whole way, signals on main roads, lamps and signs on the roads, roof clutter and lit windows; or fly any district from the fly menu. This is P2-559's play script with the rings on.

My judgement on speed: 7 to 9 merged tasks a day with one builder, against 8 done and 29 partial with two builders on 8 Dec. Estimates here have slipped 2 times before.

## 6. Limits of this audit

- The "0 real bugs caught by the full test since 3 Dec" line is read from journal wording. Green runs leave no trace of what they guarded. Low confidence. The window and the bisect are the guard if it is wrong.
- The register rows are drafted from partial reasons and task text. None was looked at in the game today.
- The 8 minute target for the merge check is a target. Task T3 measures it.
- I did not time `verify --quick` by itself, read the Blender worktree, or check that every scenario named for the perf set exists. T4 checks the names.
- This is the sixth plan in eight days. It changes how a task ends and how it is checked, not what gets built. No task id changes and no running builder is stopped.
