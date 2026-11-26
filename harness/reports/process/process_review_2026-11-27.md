# Process review, 2026-11-27

Read-only review. Nothing was run in the game. Numbers come from the backlog, the journal, git, the verify history folders of every checkout, the critic records, and the logs of 580 agent runs (streamed with small scripts). Times are IST.

## 1. Verdict

1. Yes, the process is too heavy, but not where it was thought. Reading documents and orchestrator paperwork cost little time. The pass rule for look work costs the most.
2. On 26 Nov builders and verifiers ran 52 agent hours. First-pass building was 26 h (50%). Second rounds were 13.4 h (26%), verifiers 9.5 h (18%), runs killed mid-way 3.4 h (6%).
3. For a look task that goes two rounds (11 of 13 did on 26 Nov) the first build is about 30% of the end to end time. Example P2-436 trees: 1.4 h build, 3.8 h of checks, rework and killed runs.
4. Half of every agent hour, in any week, is spent inside a game run or waiting for one (26 of 54 h on 26 Nov). One lock serves all of it, so extra builders add waiting, not output.
5. Raw output is not down: 11, 32 and 28 task PRs merged on 24, 25 and 26 Nov, like the fast weeks. What is slow is the thing you watch: a small look fix takes 4 to 8 h and still ends partial.

## 2. Root causes, ranked by hours lost per day

**1. The look pass rule guarantees two rounds. About 17 agent hours a day. Confidence: high.**
- 26 Nov first verdicts on look tasks: 2 passed (P2-341, P2-431), 11 failed (P2-344, 430, 455, 432, 460, 433, 465, 434, 436, 467, 440). First-round pass rate 15%.
- The builder is forbidden to score its own work, so it builds blind to the line that decides. Almost every builder report on 26 Nov ends "partial, waits for the critic".
- The bar sits inside the critic's noise. Of 64 critic scores since 24 Nov, 18 of the 36 passes are between 7.00 and 7.24, and 26 are under 7.5. Round 2 passes land at 7.00, 7.00, 7.06, 7.06, 7.13. The neem crown scored 7.19 in round 1 and 6.69 in round 2 after it was improved. Diwan-i-Aam went 7.06 to 7.00 with no rebuild of it.
- Round 2 does not close the task either. Of the second rounds finished on 26 Nov, 3 passed (P2-430 with 441, 433, 460) and 5 ended partial (P2-455, 336, 465, 436, 432).
- The "one round at 7.0" rule from 24 Nov rarely applies, because round 1 scores are 6.0 to 6.9 or have one line under 6.

**2. One line fails for almost every object: wear. Inside cause 1. Confidence: high.**
- Wear is the lowest line in 38 of 64 critic records since 24 Nov. Lines under 6: wear 12, detail 11, light 10, material 8.
- There is no shared way to make dirt, stains and ageing. Each task hand-builds it and fails the same line. The bar rose and the tool did not.
- Some asks cannot be met with today's look (soft leaf edges without anti-aliasing, P2-436). Two rounds are spent before anyone says so.

**3. The machine is the limit, and it is oversubscribed. 8 to 11 hours of pure waiting a day. Confidence: high.**
- 26 Nov: agents spent 10.5 h in polling loops and 0.8 h visibly on the lock, plus 14 h inside verify, shoot, test and bake commands (which also wait on the lock inside).
- Verify history for 26 Nov, a floor because each checkout keeps only 40 records: 111 `--only` runs, 555 minutes, 39 failed (35%). 25 Nov: 73 runs, 32 failed.
- A one-scenario run takes 121 s at the median and over 300 s at the worst tenth. A shoot call takes 2 to 3 minutes. A builder makes 10 to 40 of them per task (P2-430: 41 shoots).
- The rules say at most two builders. At 22:56 on 26 Nov three builders started together (P2-436 main, P2-434 lane 2, P2-467 cars) with two verifiers. P2-467's round 2 verifier ran for 62 minutes, nearly all of it inside commands, with 13 lock waits. P2-336 hit the lock wait 25 times.
- Cost scenarios fail most: 27 of the failed runs are cost lines (row cost, dent cost, busiest, vegetation). Under load the number means nothing, so it is rerun or marked "not judged" and becomes a new task.

**4. The game got slower to start and test. Rising. Confidence: high.**
- Boot time in verify records: 2.6 s (14 Nov), 4.0 s (16 Nov), 6.1 s (20 Nov), 7.4 s (25 Nov), 8.7 s (26 Nov). The budget is 3 s.
- `npm test` inside a quick run: 725 s median on 26 Nov. 227 test files (204 on 21 Nov), 63 Godot test files (40 on 21 Nov), 165 scenario scripts.
- The game is 440 script files, 101,000 lines, 52 shaders, 398 tile files (527 MB). 42,000 lines were added since 21 Nov.
- A task that touches bake inputs pays bake, plots, vegetation and layers: 12 to 15 minutes per loop in the P2-440 log.

**5. Runs killed by session changes and stops. 3.4 hours on 26 Nov. Confidence: high.**
- 19:02: P2-436 round 1 (0.6 h) and P2-465 round 2 (0.4 h) died with no result, then restarted at 19:39.
- 22:28: the session was closed for a new one while P2-467 (1.4 h in) and P2-436 round 2 (1.0 h in) were running. Both restarted at 22:56.
- The old session had reached 964,000 tokens of context (22 MB log). The 15 MB rule exists but was not followed.

**6. Checks skipped per task come back as "main red" tasks. About 2 hours a day. Confidence: medium.**
- Six red checkpoints in two days made P2-358, 426, 445, 456, 461, 462.
- Four of them were tripwires, not bugs: a file at 601 lines against a 600 limit, the look-judge file over a 6,144 byte cap, a doc line with no row in rules.json, a crowd count test with fixed numbers.
- Skipping the full suite per task is still the right trade. The tripwires are not.

**7. The queue grows twice as fast as it empties. No builder hours, but long waits. Confidence: high.**
- 24 to 26 Nov: 167 tasks created, 74 done. P2 todo went from 100 (21 Nov) to 159. 248 todo overall.
- 125 owner messages and 45 replans in those three days. 84 status calls in one orchestrator session.
- P2-440 (moat) waited 27 h from your note to its first builder. P2-434 waited 4 h between round 1's verdict and round 2.
- Follow-up chains are back: dents are P2-336, then P2-465, then P2-467, each two rounds. Fort insides are P2-364, then P2-422.
- The dent budget was written as 0.05 ms before anything was measured. The first build measured 0.888 ms. The budget moved to 0.45. The result is 0.515, and the task is still open.

**8. Rules that disagree. Under 1 hour a day, but they cause wrong rework. Confidence: medium.**
- `rendering-and-look.md` line 129 says pale primer on light paint reads as white frost. The P2-465 and P2-467 verifier notes ask for "bright primer".
- builder.md says run `verify --quick` once at the end. The mode line says builders never run it.
- The mode says one builder plus the car builder. Three ran.

**Checked and found not to be a main cause:**
- Reading. Agents do not read the big files in full. They grep. The median builder reads about 10 KB of docs before its first edit or run. The fixed cost is tokens: each builder starts at 61,000 tokens (the 46 KB project rules load into every agent) and reads a median 47 million cached tokens per run. That is a usage cost, not hours.
- Orchestrator steps. Builder to verifier handoff took 1 to 3 minutes on 26 Nov (P2-436: 21:04 to 21:07, verdict 21:25, round 2 at 21:26). Recording the critic, the PR and the play copy are minutes.
- Agent run length. The median builder run was 0.9 to 1.0 h on 10 to 18 Nov and is 0.8 h now. Runs did not get longer. Tasks got more runs.

## 3. Remove or simplify

The first five are marked FIRST.

| # | Cut | Saves | Risk | Safe today |
|---|---|---|---|---|
| 1 FIRST | **Owner fix tasks pass on the complaint, not the score.** Pass means: the same view shot before and after, the fault is gone, no new blocker a player can see. The critic still scores, but the number is recorded, not a gate. Weak lines go as rows to the polish pass (P2-308). | 6 to 8 agent hours a day; a small fix lands in 2 to 3 h instead of 4 to 8 | A fix merges at 6.5 instead of 7.0. Guard: the look-judge on the zone and your own walk still decide the zone. | Yes |
| 2 FIRST | **One round by default. Round 2 only for a blocker a player sees** (blown light, shards, missing objects), never to lift a score. No third attempt. | 5 to 7 agent hours a day | Lower scores merged. Guard: verifiers still fail real faults, as they did for P2-434 (260 stairs dropped) and P2-441 (flood blown out). | Yes |
| 3 FIRST | **Run what the rules already say: one street builder, one car builder, one verifier.** No third builder, no second verifier. End the car lane on schedule. | Most of the 8 to 11 h of waiting; cost numbers can be judged again | Fewer tasks in flight. Output should not drop: the lock was the limit. | Yes |
| 4 FIRST | **Acceptance for a small look fix: 3 lines.** (a) the named view before and after, beside a photo; (b) the one scenario that guards it, 0 console errors; (c) a cost line only when the task adds geometry or a shader. Drop the "read against the rulebooks, answer each rule" line (in 81 tasks created since 24 Nov), the wide shot line and the registry position line for fixes. | 15 to 30 min per round, and fewer "not met" on lines that were never the point | Low. The verifier's rubric already covers scale, support and clones on every shot. | Yes |
| 5 FIRST | **Stop gating on wear until one shared wear pass exists.** Make one system task: grime, stains and edge wear from one shader or decal set that every prop, wall and car can use. Until it lands, wear under 6 is a polish row. | Removes the most common fail line (38 of 64) | Objects look clean for a while. Guard: the shared pass lifts them all at once. | The rule: yes. The task: a builder run. |
| 6 | **Never pause or restart a session while builders run.** Wait for the task boundary. Start a fresh session at 15 MB, as the rule says. | 3 h on a bad day | None | Yes |
| 7 | **Turn tripwire tests into warnings**: file line limits, byte caps on agent files, "every doc line has a rule row", fixed crowd counts. | 1 to 2 fix tasks a day | A long file slips through. Low. | Yes, a small edit |
| 8 | **Cost lines report, they do not gate, outside a quiet session.** No budget is written before a baseline is measured. One quiet session a day measures all open cost lines. | Reruns of cost scenarios (27 failed runs), and tasks like the dent chain | A cost creep goes unseen for a day. Guard: the daily session and the phase gate. | Yes |
| 9 | **Owner notes become one daily fix list per zone**, worked as one or two builder runs, not a task and a replan each. The planner runs once a day, not per note. | 45 replans in 3 days; shorter waits for your notes | A note waits up to a day. A real breakage still jumps the queue. | Yes |
| 10 | **Freeze the harness until the golden sign-off.** No new tool, rule, check or gate. `harness/bin` is 198 files and 32,700 lines. 302 rules, of which 101 are not enforced and 69 are pending. About 1 in 5 tasks done since 24 Nov served the harness itself. | 3 to 4 tasks a day go back to the game | A gap in checking stays open. Low while the street is the only target. | Yes |
| 11 | **Drop the one-partial-per-lane limit and the "new approach" text required on restart.** Keep the partial status. | A few forced flags a day, cleaner records | Partials pile up. Guard: cut 2 ends most of them. | Yes. Confidence medium: seen in the tool help and tonight's flags, not measured. |
| 12 | **Trim the project rules to the live loop** (Phase 0, retired modes, Fable history out). 46 KB now, target 15 KB. Fix builder.md to match the mode. | Tokens: about 8,000 per agent start, and less usage-limit risk | None | Yes |
| 13 | **Not a cut, the one thing worth building: a warm game for shots.** Keep one game process open per checkout and take shots by teleport, instead of a 2 to 3 minute launch per shoot call. Also a task to bring boot back toward 3 s. | Could halve the lock time of look work | A tool to build and trust. One Opus task. | No, it is a task |

## 4. Keep

- **A second pair of eyes on look work.** Verifiers found real faults on 26 Nov that builders missed: a flood light blown to white, shards on the car body, 260 stairs dropped, mirrored decals. Keep the verifier. Change what makes it say fail.
- **The look-judge per zone and your walk.** These are the real quality gate. They are cheap because they run once per zone.
- **The heavy lock.** Without it the machine thrashes and every number is noise. Fit the agent count to it.
- **Tests once per tree and no full suite per task** (from the last review). It works: checks time on `--only` runs is 0.
- **One PR per task, snapshots for verifiers, the checkpoint every 3 or 4 merges.** Minutes each, and main stays usable.
- **Photos beside game shots.** They are why round 1 notes are concrete.

## 5. What changed since the 2026-11-21 review

Applied and working:
- Tests once per tree (P2-304), golden-only scope, pending acceptance lines removed, coupled counts balanced once (P2-307), verifier only for look tasks, clean-window perf (P2-309).
- Median acceptance went from 9.1 lines to about 6. `decisions.md` went from 440 KB to 118 KB. PR merges recovered from 5 a day to about 30.

Applied, with a side effect:
- Fewer checks per task made six red checkpoints in two days (cause 6).
- "Perf only in a quiet window" plus more agents means cost lines are now rarely judged at all (cause 3).

Not applied, or reversed:
- **One builder plus one verifier** was the call. Since then: the car lane (24 Nov), the light slot, and three builders with two verifiers on 26 Nov.
- **Orchestrator diet.** The session reached 964,000 tokens. Briefs are still pasted (10 KB each).
- **Project rules trim.** Target 15 KB. It was 42 KB then and is 46 KB now.
- **Follow-up spiral.** The rule was written. The queue still grew by 93 tasks in three days.
- **Snapshot reuse.** Two verifiers on 26 Nov still reported the builder's run as STALE and reran.

Grew since then:
- Acceptance lines are creeping up again: 4.9, 5.9, 6.4 on 24, 25, 26 Nov.
- Boot time 6.1 s to 8.7 s. Test files 204 to 227, Godot test files 40 to 63.
- The promise of the last review, "a look task in 3 to 5 h, one round most of the time", did not happen. The reason is cause 1, which that review kept as untouchable: the critic number as a hard gate on every task. Keep the critic. Stop using its number as the gate on small fixes.
