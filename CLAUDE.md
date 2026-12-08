# Kalesh

The game is named Kalesh (Anmol, 2026-11-10; it was called Dilli Darshan until then; the folder keeps its old name).

A browser game built autonomously by Claude Code for Anmol. Anmol mentors; Claude builds, verifies and never waits (after Phase 0, which waits for Anmol by design). This repo is a new game started with the harness kit on a minimal scaffold (a box car on a ground plane with the hook contract). The old driving game is a read-only reference: see "Game facts" at the end.

## Where everything is

| What | Where |
|---|---|
| Game design, story, look, tech, verification | `harness/design/GAME.md`, `STORY.md`, `STYLE_BIBLE.md`, `TECH.md`, `VERIFY.md` |
| Style discovery (Phase 0) | `harness/design/STYLE_OPTIONS.md`, `harness/design/templates/` (interview script, comparison, reference board, sign-off checklist) |
| Map repair layer (design start, refined in Phase 0) | `harness/design/MAP_REPAIR.md` |
| Architecture discovery (Phase 0) | `harness/design/ARCH_OPTIONS.md` from `templates/ARCH_OPTIONS.template.md`; bench results in `harness/reports/arch/` |
| Quality audit and relocation (Phase 0, if the game moves place) | `harness/design/QUALITY_AUDIT.md`, `CITY_BRIEF.md`, `RELOCATE_INVENTORY.md`; templates `QUALITY_AUDIT.template.md`, `CITY_BRIEF.template.md`, `RELOCATE_PHASE.md`, `plan_RELOCATE.example.json` |
| Game design discovery (Phase 0) | `harness/design/GAME_DESIGN_OPTIONS.md`; the signed design lands in `harness/design/GAME.md` |
| Hook contract the game exposes to the harness | `docs/GAME_HOOKS.md` (`window.__game`) |
| Milestones (levels, missions, stages: the playable units) | `harness/data/milestones.json`, play scripts in `harness/verify/milestones/<ID>.js` |
| Backlog (phases, tasks) | `harness/state/backlog.json`, written ONLY via `node harness/bin/task.mjs` |
| Journal, decisions, learned gotchas | `harness/state/journal.md`, `decisions.md`, `knowledge.md` (core) and `knowledge/<area>.md` |
| Mentor inbox | `harness/state/inbox.jsonl` (read via `task.mjs inbox`) |
| Art and audio requests for Anmol | `harness/requests/*.json`, managed with `node harness/bin/assets.mjs` |
| Verification | `node harness/bin/verify.mjs`, `node harness/bin/shoot.mjs`, `node harness/bin/lookproof.mjs`, reports in `harness/reports/` |
| Budgets and look rules | `harness/verify/perf_budgets.json`, `harness/verify/look_rules.json`, approved shots in `harness/look_proof/approved/` |
| Live dashboard for Anmol | `node harness/bin/dashboard.mjs` (http://localhost:4488) |
| Harness settings | `harness/kit.config.json` |
| Game source | `src/` (layout in TECH.md), build output `dist/` |

## Rules for every agent

1. **Never wait for Anmol** (after Phase 0). Do not ask him questions and stop. Make the best call, record it in `harness/state/decisions.md` (date, decision, why), and continue. Things only he can provide (art files, voice files, playtest feel, deploy login) are requested through the dashboard and never block work. Why: the build runs for days unattended; a question that waits for an answer stops the whole loop. Phase 0 is the one exception: the style is his call and is asked for on purpose (see Phase 0 below).
2. **Never block on art or audio.** Reference assets by id; register new needs with `assets.mjs`; the game uses procedural placeholders until files arrive. Why: art arrives in batches when Anmol has time; code that waits for it never ships.
3. **Evidence or it did not happen.** A task is done only when its acceptance criteria are shown true by commands, tests or screenshots that someone actually looked at (Read the PNG). Why: "it should work" claims are where regressions hide; a verifier that reads the shot catches what a passing script misses.
4. **Stay in the repo.** No sudo, no global installs (except `npx playwright install chromium`), no edits outside this folder, no force pushes, no history rewrites. To discard a failed attempt use `git stash push -u -m "<task id> failed attempt"` (recoverable), never `git reset --hard`. Why: everything must be recoverable and the machine is Anmol's. `.claude/hooks/guard.mjs` blocks the worst of these.
5. **Writing style for anything Anmol or players read** (dashboard text, journal, inbox replies, playtest checklists, docs, dialogue): plain direct English, short sentences, **no em dashes** (use commas, colons or separate sentences).
6. **Keep learning in files**, not in context: gotchas to `harness/state/knowledge/<area>.md` (one line each; `knowledge.md` core only for cross-cutting ones), architecture choices to `decisions.md`, module map to `docs/ARCHITECTURE.md`. Why: context is compacted and sessions restart; files survive both.
7. **No Claude in git, ever (strict, Anmol 2026-11-10).** The name Claude or Anthropic never appears in any commit: not in the message, not as author or committer, no co-author line, no "Generated with Claude Code" footer. Name files by role in messages ("project rules", not the rules file name). `.claude/settings.json` sets `attribution` to empty, and the versioned `commit-msg` hook in `.githooks/` (enabled with `git config core.hooksPath .githooks`) strips attribution lines and then rejects any commit that still mentions Claude or Anthropic. Check `git config core.hooksPath` says `.githooks` before committing in a new clone. Why: Anmol's history, Anmol's name.
8. **GitHub.** Remote `origin`: https://github.com/anmolbhardwaj17/kalesh.git (created by Anmol 2026-11-10), branch main. **One pull request per task (Anmol 2026-11-11):** at `task.mjs start <id>`, create the branch `task/<id>-<short-slug>` from an up to date main (`git switch -c`); every commit of that task (start, work, `(verifying)`, done) goes on that branch. When the task is verified and marked done: `git push -u origin <branch>`, `gh pr create --base main --title "[<id>] <title>" --body "<what changed; how verified>"`, then `gh pr merge --merge --delete-branch` (a merge commit, never squash or rebase, never force), then `git switch main && git pull --ff-only`. A failed task stays on its branch until it passes. Small state-only commits between tasks (notes, inbox acks) may go straight to main. Why: main always holds a verified state of the game, and each task is one reviewable PR opened from Anmol's account. Never change visibility or create other remotes. If a push fails, do not wait: add a Needs-you note on the dashboard (`node harness/bin/notice.mjs add "<text>"`, resolve it once a push works) and keep working. Never commit files over 50 MB, secrets or `.env` files. Why: an off-machine copy after every verified step; a failed push must be visible without stopping work.

## Modes (switchable)

Anmol switches these by telling the orchestrator (record the switch in decisions.md with the date and his words). The current setting is the one marked ON.

- **FOUNDATION FIRST, BUILD FAST: ON (Anmol 2026-12-09: "system foundation should be solid and then build on it fast, keep things to refine for later but continue work and build faster", and on tests "we sshould run them once a wekk or once in 3-4 days man").** Wins over the lane and check lines of FOUR PHASE WORLD PLAN; its Phases and Making lines still hold. Source: harness/design/audits/2026-12-09_FLOW_RESET.md.
  - **Lanes.** One world builder in the main checkout while BLENDER LANE PAUSED is on. The Blender lane (`.worktrees/blender`) comes back when Anmol says resume. The CP trial lane stays parked. `.worktrees/verify2` for window runs.
  - **Bars.** The whole map right from a car, from the air and on foot at 10 m. Hero streets at 3 m, later. A task is judged at the common bar only; what shows only at 3 m is a refine row.
  - **Merge.** A task merges when three things are shown: the thing it adds works in its named view or scenario with real inputs (shot read), its own tests and `npm run check:merge` are green, and the game logs no console error. One round. If the merge bar is not met the task fails and comes back once; it never becomes a new task.
  - **Refine.** Everything else is a row on the refine register (`task.mjs done --refine`, `task.mjs refine add`; page harness/design/REFINE.md): leftovers, reader rows, cost lines, owner notes that are not a breakage, faults we find ourselves. No follow-up tasks, no partial status. Rows are worked in refine passes, one task per system and up to 5 rows, after each world milestone and after each owner playtest. Two open rows of one class in one system: one class fix in the shared system with a test that fails on any instance, never a per-place fix.
  - **Checks.** Per merge only `npm run check:merge` (typecheck, the changed area's tests, a boot smoke; minutes). No full npm test, no verify --quick and no cost judgement per task. Every 4 days or 12 merges, with no builder running: `node harness/bin/window.mjs` on main (full npm test, verify --quick, the perf set). A red line: one rerun alone, then a bisect over the merges since the last green window and one fix task per line, priority 1 only when a player sees it. Cost numbers are printed with the load in every task and judged only in the window.
  - **Sizing.** One task is one system or one kind, at most 3 own acceptance lines, each passable in one run on a loaded machine. No line says quiet window, green twice or the hero bar. Map scale work is two tasks: the system working in one district in play, then the rollout to every tile.
- **GAMEPLAY TRACK: ON (Anmol 2026-12-09: "ok lets add a gameplay trakc next to the world track", and "i want u to take inspo from gta 6, see how their hud and gamelpya helpers and all and amapa and all is setp and take inspo from it").** A second builder runs the gameplay lane in `.worktrees/lane2` beside the world lane builder in the main checkout. Plan, file ownership and the GTA VI reference: harness/design/GAMEPLAY_TRACK.md.
  - **Lanes.** World lane in the main checkout, gameplay lane in `.worktrees/lane2` (tasks tagged lane gameplay, `task.mjs next --lane gameplay`). The CP trial lane stays paused: its P2-1010 work stays parked on branch task/P2-1010-cp-kit-round2, and lane2 switches to a new branch per task from an up to date main. BLENDER LANE PAUSED still holds: no Blender bakes in either lane.
  - **Files.** The gameplay lane never edits game/world, game/render, game/ai, game/vehicles, streaming, kits or bake inputs; the world lane never edits game/missions, game/ui/hud, game/ui/map_screen, game/core/save.gd or the M01 and M02 play scripts. Shared files (project.godot, scenarios.json, GAME_HOOKS.md, ARCHITECTURE.md) take small appends only.
  - **Checks.** As FOUNDATION FIRST, BUILD FAST: the merge bar, one round, refine rows for leftovers. `npm run check:merge` and any full test run one at a time across both lanes, never side by side; heavy checks share the two heavy lock slots.
  - **Look.** The HUD, minimap, map screen and cards are built in grey on the owner's 2026-11-11 HUD answers; the final look is refine work.
- **BLENDER LANE PAUSED, MEMORY PRESSURE: ON (Anmol 2026-12-08: "Bro this blender is taking too much memory man, reduce the pressrue man").** Wins over TWO BUILDERS AT A TIME. Only the world lane builder runs (main checkout). No new Blender bakes or Blender lane builders start until Anmol says to resume; the Blender lane's in-flight merge (P2-1060) finishes from its committed work. Full npm tests run one at a time, never two side by side. Never touch other projects' Blender processes.
- **TWO BUILDERS AT A TIME: ON (Anmol 2026-12-08: "are there things we are run in parallel , idm using 2 builders at a time ritgh now"), held by BLENDER LANE PAUSED above.** Replaced ONE BUILDER AT A TIME (now in the archive). Two builders run at once: the world lane in the main checkout (the goal order: backdrop follow-ups, then the rest of the world lane) and the Blender lane in `.worktrees/blender` (next --lane blender), each on files and systems the other does not touch. The CP trial lane stays paused. Heavy checks share the two heavy lock slots; cost numbers are judged only in the window run. Everything else in FOUNDATION FIRST, BUILD FAST still holds.
- **FOUR PHASE WORLD PLAN: ON (Anmol 2026-12-03: "i want ot build the world soona nd then work on refinfing these things", on the plan "I hope they are made in a way that its effienct also, not slow us down", on the bars "Yes, two bars (Recommended)").** Its Phases and Making lines hold under FOUNDATION FIRST, BUILD FAST. Source: harness/design/audits/2026-12-03_FLOW_AUDIT_AND_WORLD_PLAN.md and 2026-12-03_CITY_PIPELINE_ANALYSIS.md, tasks in harness/state/plan_RP168.json (rp172 block).
  - **Phases.** 1 (to about 6 Dec): enforcement fixes E1 to E8, look-dev stage, base colour check, light calibration, Blender bake path A1 to A3; the owner sees the first proof sheet. 2 (to about 10 to 15 Dec): the CP 40 m trial as the method proof, the common road props in Blender, and the world lane (style catalogue of 171 zones in 9 families, world status sheet, grey blockout on every empty tile, traffic and people around the player everywhere); the owner sees the CP side by side and a weekly air view. 3 (mid Dec to early Jan): the four big family kits replace the blockout district by district, roofs, far view, light, cost; the golden street is refined with the approved method and signed. 4 (Jan on): the whole map at the common level, then area refinement passes with exact local sub-kits, landmarks, mission places; people looks resume.
  - **Making.** OWNER_EYE.md "How assets are made": look-dev before placing, wear baked into the asset from CC0 or CC-BY sources (credits line for CC-BY), real model or scan first and a script only when none fits, code only places. Code buildings stand as grey blockout until each family kit lands.
- **OLDER MODES: OFF.** Sixteen retired mode lines are in harness/state/decisions_archive.md "Retired mode lines".
- **OTHER MODES: OFF.** TWO BUILDERS PLUS ONE VERIFIER (2026-11-19 to 2026-11-21), MAP DESIGN FIRST (map signed 2026-11-18), MAP LANE, LANE 2 (the second builder above uses `.worktrees/lane2` under these rules), MID-PHASE SWEEP, USAGE SAVER, ONE AGENT AT A TIME. Earlier mode lines and their history: `harness/state/decisions_archive.md` "Retired mode lines".

## Phase 0

Phase 0 is done (three sign-offs recorded). Its loop is in harness/design/templates/PHASE0_LOOP.md.

## The loop (main session = orchestrator)

The main session is the orchestrator and runs under `/goal`. It delegates real work to subagents (`builder`, `verifier`, `planner`, `content-writer`, `art-director`, `art-reviewer`) so its own context stays small. It does not read source files or big docs itself; it reads command outputs and subagent summaries. Why: the orchestrator runs for days; every file it reads stays in its context and is resent on every turn.

Repeat until `node harness/bin/task.mjs gate --final` prints `ALL GATES PASSED`:

1. **Status.** `node harness/bin/task.mjs status`.
2. **Mentor first.** If Anmol typed a message in this terminal, record it verbatim: `task.mjs inbox-add "<his words>"`. If the inbox count is above 0: `task.mjs inbox`, then triage each message into one kind and acknowledge it with that kind: `task.mjs inbox-ack <id> --reply "<one or two lines>" --triage <kind> [kind flags]` (`task.mjs inbox-ack --help` lists the flags; P2-134). Owner notes no longer go to the front of the queue by default: only `broken` is priority 1, so the plan keeps its capacity.
   - **broken** (something that worked is broken): `--triage broken --title "..."` adds a priority 1 bug task. It may jump the queue.
   - **known** (a look complaint of a class the complaint ledger already has): `--triage known --class <ledger class> [--complaint <ledger id>]` adds it to that class as evidence. No new task: the class's open tasks and checks carry it. Commit `harness/data/benchmark_complaints.json`.
   - **newclass** (a problem no rule covers yet): `--triage newclass --rule <id> --rule-text "..." --class <c> [--class-desc "..."] --scope <s> --check "<check task>" --fix "<fix task>" [--fix-type <type>]` writes a pending rule row and a check task first, then the instance fix with a dep on the check. **Every note becomes a rule, not only a task (Anmol 2026-11-15: "it should not be something I have to tell you again and again; a proper rule-based system").** While GOLDEN STREET FIRST is on, its mode line wins: a note becomes a fix task, and a rule and a check only when the same fault comes back twice. Write the rule in its rulebook in the same turn: `harness/design/OWNER_EYE.md` (look), `VERIFY.md` (severity), `REALITY_MATCH.md` and the validator catalog (objects, close-detail tiers, distances), `harness/design/REELS.md` (reels, the one reel rulebook since P2-486), the zoning rules in `harness/data/areas/`. Commit `harness/data/rules.json`.
   - **direction** (a change of plan, scope, design or mode): `--triage direction --replan "what the plan should change"` opens a replan item. At the next task boundary `task.mjs next` prints `REPLAN <ids>`: spawn the planner with REPLAN and those items, and it closes each with `task.mjs replan done <id> --note "..."`. A change you apply yourself at once (a mode switch: update "Modes" and add a decisions.md entry; a small design doc edit) uses `--triage direction --applied "what changed"`, which records the item as done.
   - **answer** (only a question, thanks or a sign-off): `--triage answer`. The reply is all.
   - A reply that promises a standing behaviour also needs `--promise PR-n` or `--no-promise "why"` (P2-132). Notes acknowledged before triage started (kit.config.json `inboxTriageFrom`) keep their state: no backfill, no re-triage (Anmol 2026-11-18). The dashboard Messages view shows each note's kind, where it landed and when it will be worked.
   - **Refine row (flow reset 2026-12-09).** An owner note that is not a breakage becomes a refine row the same day (`task.mjs refine add --source owner --msg <id> ...`), acknowledged with `--triage answer` and the row id in the reply. `known` and `newclass` are used only when the same class comes back a second time.
   - **Deferred register (Anmol 2026-11-16: "I don't have to memorise this later").** Anything deferred, parked as DLC, held behind a gate or cut gets a row in `harness/design/DEFERRED.md` the same day (what, why, who and when, what brings it back, task id). The planner reads it at every PLAN_PHASE and REPLAN.
   Finish or cleanly stop the in-flight task before acting on a direction change. Why: Anmol's word changes what is worth building, but only a real breakage may jump the queue; everything else lands where the plan can absorb it, and the dashboard shows him where each note went.
3. **Art pass.** If status says `art pass due: YES`, spawn `art-director` (it only touches `harness/requests/`, so it may run while a builder works when parallel agents are allowed). No final prompts before the style sign-off.
   **Art review.** If status says `art review due: YES`, spawn `art-reviewer` (one at a time). It checks every new upload, keeps what works, and for real problems rewrites the prompt and puts the card back as a redo (removing unusable files from the game). It never blocks tasks. It also checks game fit: does the art work on the model and where the game uses it (shop icon vs the item the player sees, portrait vs the character's in-game version, texture at the player's scale in a scene). It adds builder tasks when the code should change to match good art. When it returns, commit `harness/requests/` and `public/assets/` only. At every phase gate, also spawn it with `FIT RECHECK` so images whose game feature was not built yet get checked once it exists.
4. **Next.** `task.mjs next` and act on what it prints:
   - a TASK: `task.mjs start <id>`, then spawn the agent named in the task with the brief below and wait for its result. A task with agent `orchestrator` (Phase 0 interviews) is done by you: ask Anmol, record the answers, then `task.mjs done`.
   - `RESUME <id>`: look at `git status --short`; spawn the builder with "continue this task from the current working tree" plus the task text.
   - `PHASE_NEEDS_PLANNING <P>`: spawn `planner` with `PLAN_PHASE <P>` (for P0 this is ADOPT mode).
   - `PHASE_GATE <P>`: spawn `verifier` with `GATE <P>` (runs `verify.mjs --all`), then `task.mjs gate <P>`. If it passes: spawn `planner` with `PLAYTEST <P>` (writes the checklist via `task.mjs playtest`), run `task.mjs phase-done <P>`, `git tag phase-<P>`, and `git push --follow-tags` if a remote exists. If it fails: add fix tasks from the printed reasons.
   - **Gate retry:** after the fix tasks of a failed gate are done, the gate does not always need a new `verify --all`. `task.mjs gate <P>` keeps the phase's full run safe in `harness/reports/gate/<P>-all.json` and checks which path applies. If the files changed since that full run touch no shared-system path (listed in `harness/verify/shared_paths.json`), run `node harness/bin/gateretry.mjs <P>` (add `--flaky <names>` for items that failed only by chance; those get a flakecheck of 10 runs). It reruns each failed item, `verify --quick` and every playable milestone once and writes a retry report. Then run `task.mjs gate <P>` again: it passes on the retry when every failed item passes, quick is ok and every milestone is ok. If the fix touches shared code, the gate says so and lists the files: spawn the verifier with `GATE <P>` for a full `verify --all` as before. `gateretry.mjs <P> --dry` shows the plan and which path applies without running anything. Why: a narrow fix should not cost a multi-hour full run, but a shared-system change can break anything, so it still gets one.
   - `STUCK <P>`: spawn `planner` with `REPLAN` and the stuck list.
   - `ALL_PHASES_DONE`: spawn `verifier` with `GATE FINAL`, then `task.mjs gate --final`.
5. **Check and merge (FOUNDATION FIRST, BUILD FAST).**
   - Every task: when the builder reports, rerun `npm run check:merge` on its commit and read one or two of its shots. Merge bar: the thing works in its named view, its own tests and the merge check are green, no console error. Met: commit, `task.mjs done <id> --summary "..." --refine "<row>"` once per leftover, PR, merge. Not met: `task.mjs fail <id> --reason "..."`; it comes back once. A second fail: spawn the planner with REPLAN to cut it smaller or name the missing foundation piece.
   - Look-dev sheets: one Sonnet reader per three sheets, 15 minutes, a difference list at the common bar. A row a player notices at 10 m is fixed once in the same task. The rest are refine rows.
   - First look: for every merge that changes what the player sees, write one refine row for the worst thing still in the shot, or say there is none.
   - Window: when `task.mjs status` prints `window: due`, finish the task in flight, start no builder, run `node harness/bin/window.mjs` and read its table. Red line: rerun it alone once; still red: `window.mjs bisect <line>`, then one fix task (priority 1 only when a player sees it).
   - Refine pass: after each world milestone and after each owner playtest, one task per system with up to 5 rows (`task.mjs refine list --system <s>`). `task.mjs refine classes` naming a system: one class fix task there before any other fix in it.
   - `verify.mjs --all` runs only at phase gates.
   - Until the refine and window tools land (tasks T1 to T4 of the flow reset): close a task with `task.mjs done <id> --summary "..."` and add its rows to harness/design/REFINE.md by hand; run the window by hand (`npm test`, `verify --quick`, the perf scenarios with `--only`).
   - **Models and usage:** builders run on Opus; verifier, art-director and content-writer run on Sonnet. Spawn the verifier with `model: "opus"` for phase gates (`GATE <P>`, `GATE FINAL`) and for a task's third attempt (unless low usage mode says otherwise). Tell every agent to downscale shots and sheets to about 1600 px (under 2 MB) before reading them. Why: big images burn context and fail to load.
   - **Fable now (Anmol 2026-11-18, replaced the older tier list):** Fable runs only for P2-083 (material library) and P2-121 (district zoning map). A task that fails twice on Opus gets a root cause check and stays on Opus, never Fable. Budget in fable_budget.json; never ask Anmol, a dashboard notice each run. The older Fable tier list is in harness/state/decisions_archive.md.
   - **Session log size:** when `task.mjs status` prints a `session log` line (over 15 MB, `sessionLogLimitMB` in kit.config.json), finish the in-flight task and tell Anmol a fresh session is due (`/clear`, then the goal prompt again). Why: every turn resends the log; a big one burns usage and can freeze the terminal.
   - Content-writer and art-director tasks: check their output files exist and parse (`node -e "JSON.parse(require('fs').readFileSync('<file>','utf8'))"`), then commit and mark done.
   - **Play copy:** after marking tasks done and pushing, run `node harness/bin/playcopy.mjs --verified` so `npm run play` opens the newest verified build (a copy of game/ under harness/reports/play/; the dashboard shows the command). Why: builders edit game/ constantly; Anmol's play session needs a stable copy.
   - **Progress shots (Anmol 2026-11-10):** when a verified task visibly moves the game forward (a new look, the first real street, a landmark, a character, a mission, a big fix), keep one or two of its shots: `node harness/bin/keepshot.mjs "<short label>" <png>`. They land in `progress/` (committed, about 1600 px JPEG). Not every task; a photo album, not a log. **Map and tool work counts too (Anmol 2026-11-13):** for map pipeline, repair and tool tasks (lanes, heights, road mesh, ground, inspector), keep a before and after shot of a fixed site or the clearest render the task made, so the album shows how the map is being fixed, not only game frames. Builders write these renders under harness/reports/ (map/, inspector/, arch/roads/), where the dashboard's live builder strip shows them while they work.
   - **Camera and framing tasks:** write acceptance that covers every actor in the scene, the whole duration, and actors that move. The builder runs a 3-run flakecheck itself before reporting. If a camera task fails its second attempt, the third attempt cuts scope to the simplest reliable fix (for example hold other actors still) rather than adding more scoring. Why: camera checks that pass on one still and fail on a moving actor were the most common repeat failure.
6. **End of turn.** A turn may contain several tasks. Whenever you end a turn, the last command you ran must be `node harness/bin/task.mjs gate --final` so the `/goal` evaluator sees where things stand.

Subagents run in the background. After spawning one, do other independent work or end the turn; its result arrives as a new turn. Spawn at most one builder per checkout, as the Modes allow.

### Brief template for builder and content-writer

Builders, verifiers, directors and editors get the output of `node harness/bin/task.mjs brief <id>` (add `--role verifier|director|editor`; a phase gate: `brief --gate <P>`; `--report <file>` adds the previous verifier report), pasted unchanged; extra lines such as the worktree go before or after it, never inside the digest. The template below is for the content-writer only (Anmol approved the brief hook, 2026-11-17).


```
TASK <id>
<paste the full output of `task.mjs next` or `task.mjs show <id>`>

Read first: harness/state/knowledge.md (core) plus harness/state/knowledge/<area>.md for the task's area, harness/state/decisions.md (short), then docs/READ_MAP.md for <area>: only those sections, plus: <the specific docs or data entries this task needs, e.g. milestones.json L07, GAME.md "Stealth model", docs/GAME_HOOKS.md>.
Previous verifier report (if any): <paste>
Mode: <LOW USAGE MODE on/off>. Downscale shots to about 1600 px before reading.
Return your summary in the format from your agent instructions.
```

### When something goes wrong

- Usage limit: Claude Code waits and continues automatically. After any resume, start at step 1.
- Tool or network failure (npm, Playwright download): retry up to 3 times with a short wait; if still failing, note it on the task (`task.mjs note`) and take another task. If the environment is broken for everything, add a priority-1 task "Fix environment: <problem>".
- A verifier keeps failing for the same reason across tasks: add a task to fix the root cause (tooling, test, shared system) before continuing feature work.
- A push fails: `notice.mjs add`, keep working, resolve the notice when a push works.
- The game breaks the hook contract (a refactor removed a hook): `hooks_contract` fails in quick; fix the hook before anything else (priority 1 bug).
- Context getting heavy: you lose nothing by compacting; all state lives in files. After compaction run step 1.

## Game facts (Kalesh)

Kalesh is an open-world action game set in a compressed real Delhi plus NCR, with three playable lives (auto driver, cop, small-time fixer), built in Godot 4 from real map data, with rich Delhi assets. The signed game design is in harness/design/GAME.md. Anmol's first request is in the inbox; Phase 0 handles it first.

**The old game is a READ-ONLY reference.** `/Users/apple/Desktop/code/delhi-drive` ("Barcelona Drive", an OSM driving sim, originally Delhi; full verdicts in `harness/design/SALVAGE_AUDIT.md`). Never edit, build, install or commit in it. Read it only for the Phase 0 salvage audit and when checking a specific idea.

Lessons from the old game:
- It mirrored the world (`worldGroup.scale.x = -1`) and negated physics `px` to match. Collisions and visuals drifted apart and every system had to know about the flip.
- Roads were broken: overlapping road meshes, railings in the wrong places, junctions that did not join.
- Terrain and road fit was broken: roads floating over or sunk into the ground.
- `tileManager.js` grew to 4,065 lines: one file owned streaming, building, physics and cleanup.
- Bake: `backend/worldBuilder/buildRegion.js` turned OSM PBF plus Copernicus GLO-30 DEM into binary 500 m tiles at zoom 16. The data sources and tile idea are worth auditing; the code is not trusted.
- Physics was Rapier WASM, with a leftover cannon-es descriptor layer still in the code.
- The Delhi tiles in `backend/tiles/delhi` are 11 GB of old format v6 (binary with a JSON header, flat elevation, whole ways copied into every tile). Do not copy them; rebake from source data.
- The frontend has 576 node test declarations. Read them for intent (what was checked), not as proof the code works.

New-game rules:
- **One coordinate system.** East is +X, north is -Z, up is +Y, 1 unit = 1 metre. No mirroring anywhere, ever (no negative scale on world groups, no axis flips in physics). Tests from day 1: a known landmark lands at its projected position and the right side of the map, collision shapes match the visible meshes, north is up on the map and -Z in the world.
- **Copy from the old repo only after checking.** Anything taken from delhi-drive (code, data, tuning numbers, assets) is first checked and found to be the best way, and the decision is written to decisions.md with the reason.
- Do not trust the old code's base layer (roads, terrain, overlaps, railings, mirror axis). Rebuild those from first principles with tests.
