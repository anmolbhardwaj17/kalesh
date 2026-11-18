# Benchmark board: fixed views, real photos, one scorecard, ranked gaps

Decision 2026-11-15 "Look quality system" part 2 and 3 (P2-084). The board is the view-level layer over the object-level reality match (REALITY_MATCH.md, `harness/bin/reality.mjs`): the same scorecard lines, the same sheet code, the reality poses reused for asset classes.

## What is on it
- `harness/data/benchmark.json`: the views, grouped by asset class (doors, walls, shop fronts, signs, roads, medians, lamps, trees, vehicles, people, tunnels, landmarks, parks, props, water, sky, buildings) at three tiers, 2, 15 and 60 m (`d2`, `d15`, `d60`), plus the close-detail tier for landmarks and hero buildings at 1 to 3 m (`c1`) and 10 m (`c10`). Each view has a pose, an hour (day, golden, dusk, night), a dated real photo (the reality refs, an area board of dated current photos, or an owner photo) and the numbers of the owner's shot list it is judged against (`gameRef.shot`, `harness/design/reference/games/SHOT_LIST.md`, Parts A, B and D; Part C, films, is mood only). The owner's Watch Dogs 2 and GTA V frames are local only (gitignored) and named `<number>_<what>_<game>.png` in that folder (`05_footpath_close_gta.png`); the board picks a frame up the moment its file is there, the named game first. Until then the sheet and the critic brief say "waiting for the owner's frame" with the shot number: never a blocker, the view is judged on the game shot and the real photo. `benchmark.mjs refs` lists every shot number with its views and frames. The list grows by class and area; 62 on 2026-11-18, no fixed limit.
- `harness/data/benchmark_complaints.json`: every owner screenshot complaint about the look, 2026-11-13 to 15, as board views, with the build before its fix. A new owner screenshot becomes a view (or a complaint on an existing view) the same day. Since P2-133 it is the complaint ledger: each complaint has a class, a rule registry row and the check that should have caught it, every other inbox message of those days is triaged, and the 32 held tasks keep their owner items there. File a new complaint with `node harness/bin/ledger.mjs add`: in a class with an enforced check it opens a priority 1 bug on that check first. Reel complaints (class reel) are in it too and are judged on the cut, not on a board view.
- The rule register: the rows of the rule registry `harness/data/rules.json` (P2-124) that carry a `board` entry. Every OWNER_EYE, WORLD_LOGIC and REALITY_MATCH line a picture can show, under one scorecard line (`board.line`), checked by the critic or a scripted check (`board.by`); the lines a picture cannot show say who checks them instead (`board.instead`). Until P2-124 this was harness/data/benchmark_rules.json.

## The scorecard (one for props and views)
The reality match lines (shape, size, material, wear, detail, mounting, light, game) plus **consistency**: fidelity consistency within the view (no element far more or far less detailed than its neighbours). 0 to 10 in halves; pass is an average of 8 with no line under 6. Every line under 8 carries a finding (what, where, in plain words) with a severity: blocker, gap or polish.

## Scripted checks (no AI)
`tools/benchmark/autocheck.mjs`, limits in `LIMITS`: `cast` (night or golden frames that are one warm colour), `flat` (flat-colour surfaces below the sky by day), `speckle` (per-pixel noise or dither over a share of the frame, or one connected band of dither blocks: a dithered shadow edge is thin, so a share alone missed it until 2026-11-18), `flicker` (pair views: two shots 1 cm apart; patches that flip are z-fighting), `sheen` (a bright glossy sheet over the road at night, white or warm, not a saturated lamp colour). A flag points the critic at a picture; it never passes one.

## Commands
`node harness/bin/benchmark.mjs --help` prints the usage; a wrong command, flag or stray word prints it and exits 2.
- `node harness/bin/benchmark.mjs views`: list and check the views (classes, tiers, poses, real photos, shot numbers) and count the views waiting for the owner's frame.
- `refs`: per shot list number, its views and the frames on disk; the numbers no view names yet (the target board, P2-143, adds them) and frame files whose number is not on the list.
- `rules`: the rule register on the board, how many each checker covers (critic, an auto check, view, not_board) and the count and list of rules no picture or script checks (`not_board`, with who checks them instead).
- `shoot [--views a,b | --changed [<base>]] [--build <sha>] [--run <name>]`: shoots off screen through `verify --only benchmark_shots` (the heavy lock is verify's). `--changed` shoots only the views whose class, area or own file globs match the changed files.
- `changed [<base>] [--shoot] [--run <name>]`: the views the changed files touch (default base origin/main). With `--shoot` it shoots them, runs `auto` and `sheet` and prints the sheet paths: the one command a task verifier runs for a look task (`changed $(git merge-base HEAD main) --shoot` in its snapshot), so it judges those board views instead of ad hoc shots.
- `auto`, `sheet`: the checks; one sheet per view (game, real, reference, checks, scores) and the contact board `board.jpg`; `harness/reports/benchmark/latest.json` points at it and the dashboard Board page (`/board`) shows it.
- `critic [--size 15] [--builds a,b] [--skip a,b] [--tag x] [--unscored]`: one brief per batch (`<run>/critic_<n>.md`) with the scorecard and the rule register (each rule with its id), the run's scripted sheets and nothing else: never a builder's shots, scores or notes, never the complaints (tested in `tools/benchmark/board.test.mjs`). The orchestrator gives each brief to one critic agent (Sonnet); the critic writes `<run>/critic_<n>.json`, checks it with `score --check` and the orchestrator imports it with `score`.
- `gaps [--tasks [--dry]] [--max 5]`: ranked gaps (weight: points under 8 per line, blockers, auto flags, times the class weight) in `<run>/gaps.json`; `--tasks` adds the worst as builder tasks with the view and its sheet attached.
- `build <sha>`, `replay --shoot`, `replay --report --run <name>`: the safeguard replay. Old builds are a kept play copy or `git archive` of the commit with the current tiles cloned in (`harness/reports/benchmark/builds/<sha>/game`); the harness runs them through `HARNESS_GODOT_PROJECT`.

## Cadence (owner 2026-11-15: no pile-up)
- Every merged look task: `changed <base> --shoot` (shoot, auto, sheet in one); the task verifier reads those board sheets (no extra agent; `.claude/agents/verifier.md` step 4).
- Phase gates and weekly: the full board, the critics, `gaps --tasks`.

## The safeguard (decision 2026-11-15)
The old rule files stay in force until a replay on the builds before the owner's fixes flags every complaint of `benchmark_complaints.json` without being told: a complaint is caught when a named auto check fires on one of its views, or the critic scores one of its lines under 8 and writes a finding that names the problem (the complaint's `match` words), or the critic writes a blocker or gap finding tagged with the complaint's own rule id (`rule`, since 2026-11-18). A low score alone does not count. Only then OWNER_EYE, WORLD_LOGIC and REALITY_MATCH fold into the scorecard. The last replay is on the Board page.

Replay command: `node harness/bin/benchmark.mjs replay --shoot --run <name>` (every complaint view in its own build), then `auto`, `sheet`, `critic --run <name>` (one critic agent per brief, `score` each), then `replay --report --run <name>`, which prints CAUGHT or MISSED per complaint with the view and check that caught it, writes `<run>/replay.json` and exits 1 while any complaint is missed. `node harness/bin/ledger.mjs replay-sync --run harness/reports/benchmark/<name>` copies the result into the ledger. A later round may start from a copy of a finished run and shoot only new views into it (`shoot --views a,b --build <sha> --run <name>`, `critic --unscored`).

## File formats (stable: P2-124, P2-133, P2-139 and P2-143 build on them)
Each format has a schema test: `tools/benchmark/board.test.mjs` ("the data files"), `tools/benchmark/refs.test.mjs`, `tools/benchmark/ledger.test.mjs` and `harness/bin/rules.test.mjs`.

- **`harness/data/benchmark.json`**: `{_doc, sharedFiles: [glob], areas: {area: [glob]}, classes: {class: {weight, what, files: [glob]}}, views: [view]}`. A view: `id` (lower case, unique), `class` (a key of classes), `tier` (`d2`, `d15`, `d60`, `c1`, `c10`), `area`, `time` (`day`, `afternoon`, `golden`, `dusk`, `night` or an hour), `what` (the subject, one line, no complaint words), `pose` (one of: `facade` [x, y, z, nx, nz, out, back, look, eye, target height]; `eye` [x, z] with `h` and `target` [x, z, dh]; `pos` and `target` [x, y, z]; `reality` {id, view} of `harness/data/reality_jobs.json`; `lead` {look, upper, at, h, away, dir, dist, y, ty, walk, wait}; `ride` {use, at, heading, dir, dist, y, ty} or {use, at, heading, chase: true}), `real` (dated real photos: {reality, pick}, {area} or {file, date, title, source}), `gameRef` {shot: [shot list numbers], game, want}, optional `files` (globs), `pair`, `road`, `checks`, `fov`, `settle`.
- **The rule register** (was `harness/data/benchmark_rules.json`, folded into `harness/data/rules.json` by P2-124): the rows with a `board` entry, `{line: <scorecard line>, by: critic | view | not_board | auto:<cast|flat|speckle|flicker|sheen>, instead: <who checks it, required for not_board>}`. Every board row has a `by`; `benchmark.mjs rules` prints the counts and the rules not enforced on the board.
- **`harness/data/benchmark_complaints.json`** (the complaint ledger, P2-133): `{_doc, ledger: {range, quick}, builds: [sha], complaints: [complaint], notViews, triage, held}`. A complaint: `id`, `date`, `inbox`, `said`, `class`, `rule` (a rule id of the register), `views` (board view ids), `lines` (scorecard lines), `match` (the words a critic finding must contain, a regular expression), optional `auto` (the auto checks that should fire), `build` (the commit before the fix), `fixed` (the task), `replay` {run, caught, by, views} (written by `ledger.mjs replay-sync`).
- **A critic record** (`<run>/critic_<n>.json`, imported into `<run>/scores.json` as `{records: [record]}`): `{view: <key>, scores: {line: 0 to 10 in halves}, findings: [{line, rule (optional, a rule id), severity: blocker | gap | polish, note}], summary}`; `score` adds `by` and `date`.
- **A run** (`harness/reports/benchmark/<run>/`): `run.json` {run, created, builds: {current | sha: [view ids]}, commit}, `shots/<key>.png` (and `<key>__b.png` for pairs; the key is the view id, `<view>__<sha>` in an old build), `auto.json` {key: [{check, ok, value, limit, note}]}, `sheets/<key>.jpg`, `board.jpg`, `critic_<n>.md`, `scores.json`, `gaps.json` {run, ranked}, `replay.json` {run, date, complaints, caught, missed, results}. `latest.json` names the newest run and the last replay.

## Look judge (P2-136): the blind packet and the zone report

Decision 2026-11-18 "Look judge". The independent art director (`.claude/agents/look-judge.md`, Opus, used once per zone that asks to become final, at phase gates and for the golden street) replaces the per-task look critics. Its verdict is the only way a zone becomes final (`zones.mjs final`). Scores are comparisons with the target, not absolute numbers.

**Flow.** `node harness/bin/judge.mjs <zone> --shoot` shoots (off screen, under the heavy lock; `--parts walk,board,edges` picks): a seeded walk (`walkshots.mjs`, run `judge_<zone>_<packet>_s<seed>`, the seed new per packet), the zone's board views (`benchmark.mjs shoot`, run `judge_<zone>_<packet>`, plus `auto`), and the edges (scenario `walk_shots` on the judge's jobs, shots in `harness/reports/judge/<zone>/edges/shots/`, `plan.json`). Without `--shoot` it uses the newest `judge_<zone>_` runs (a builder's runs are never picked unless named with `--walk-run` or `--board-run`) and lists what is not shot as missing. When a final report of the zone names a build, the same walk seed and board views are also shot on that build (the last accepted state). The orchestrator then spawns the judge with `JUDGE <packet>`. The judge writes `compare.json` (when there are pairs), runs `judge.mjs reveal <packet>`, writes `judgement.json` and runs `judge.mjs record <packet>`, which checks both files and writes the report.

**The packet** (`harness/reports/judge/<zone>/<date>_<n>/`; every picture a 1600 px JPEG copy with a neutral name):
- `BRIEF.md`: steps, missing inputs, the WORLD_LOGIC.md headings, the ledger classes, the rule digest for look work (`brief_lib renderDigest(look, verifier)`) and the rule register.
- `packet.json`: `zone` {id, name, tier, district, anchor, type, purpose, areas: [{id, share, board, layout, photos: [{title, date, url}]}]}, `target` (the target board frames of `harness/design/target/<zone>/`, P2-143), `pairs`, `far` (belts not touched), `missing` [{what, why, blocksFinal}], `answer` (the commands); after reveal also `views` [{id, kind walk|board, image, light, d, flags (scripted checks), what, real, game, want}], `boundaries` [{id, neighbour, name, tier, site, poses, shots, images}], `transitions` [{id, from, to, crosses, change, other, kmh, everyS, length, seconds, frames, strip, images}], `objects` (catalog objects of the zone's areas: id, name, kind, count, photos; never a score), `headings`, `ledgerClasses`, `lines`, `severities`, `shotKeys`.
- `compare/cNN/a.jpg`, `b.jpg`: the blind pairs, one view in the candidate and the last accepted build, numbered in a seeded random order with a and b at random. Which is which lives only in `harness/reports/judge/<zone>/.sealed/<packet>/key.json`, beside the second half of the packet, opened by `reveal` once every pair is answered. `reveal` locks `compare.json` (sha256 in `compare.lock.json`); `record` refuses a changed one. No accepted state yet: no pairs, the packet is open at once.
- `views/`, `boundaries/` (`bNN_out|in_day|night`: out stands about 30 m inside this zone and looks 35 m across the shared tile edge, in the other way), `drives/` (`tNN_fNN` and `tNN_strip.jpg`: a chase camera along the road route from 120 m inside this zone to 120 m inside the nearest zone of the other district, a frame every 0.5 s at 45 km/h, at most 80 frames, the spacing growing on a long route), `refs/`.
- Never in a packet (`SOURCES` in judge.mjs, `judge.test.mjs`): `harness/state/`, builder shots (`harness/reports/shots`, `look`), scores and critic records, summaries, the board's latest run, build shas, run and task names.

**Neighbours and belts.** A neighbour is a zone with a tile within 1 tile (8 way) of ours; its site is the shared tile edge nearest the middle of the shared edges, else a shared corner. A belt of STAGE2_DISTRICTS.md "Transitions between districts" touches a zone when its district is one end and the other district has a zone within 3 tiles (750 m).

**compare.json**: `{pairs: [{id: "c01", closer: "a" | "b" | "same", weakest: {a, b}}]}`.

**judgement.json**: `{views: [{id, bar (meets the final bar: D 8, C 8, no import flag), weakest}], findings: [{view (a view, boundary shot or frame key, or bNN, tNN), class (a ledger class), rule?, severity: blocker | gap | polish, note}], logic: [{heading (every WORLD_LOGIC.md heading), ok, answer, views?}], objects: [{id, view, scores: {line: 0 to 10 in halves}, note}], boundaries: [{id, oneLevel, kitChange, pass, note}], transitions: [{id, line, blend, marker, oneCity, pass, note}], verdict: "final" | "not_final", reasons: [...]}`. A boundary passes only with one fidelity level and no change of kit, palette or wear at the line; a drive only with no line, the 100 to 250 m blend, the marker present and one city feel. `record` refuses a final verdict with a view under the bar, a blocker or gap finding, a WORLD_LOGIC heading that fails, a boundary or drive that does not pass or was not shot, or a missing input marked `blocksFinal` (walk shots, the zone's board views, the target board, three dated photos per area, the edges).

**The report** `harness/data/judge/<zone>/<date>.json` (written only by `record`; `<date>_2` and on for a second one that day): `{zone, name, at, verdict, reasons, packet, build, buildDirty, judge: {".claude/agents/look-judge.md": sha256, digest}, baseline: {report, build, at} | null, counts: {views, compared, closer, notCloser, underBar, findings}, views: [{id, kind, source, light, d, flags, closer: "yes" | "no" | null, same, compare: {pair, candidate, accepted} | null, bar, weakest}], findings, logic, objects (worst first, with worst and min), boundaries: [{id, neighbour, name, shots, oneLevel, kitChange, pass, note}], transitions: [{id, from, to, crosses, other, frames, line, blend, marker, oneCity, pass, note}], missing}`. `closer` is the unblinded comparison: yes when the judge picked the candidate's picture, no for the accepted state's or same, null with no accepted state. `zones.mjs final` reads zone, at, verdict, reasons, boundaries and transitions (`blendRefusal`: both lists present, every entry passing) and the exam of P2-139 (`harness/data/judge_exam.json`, which records the `judge` hashes). P2-137: `record` also writes the report's object scores into `harness/data/reality_scores.json` as scorer `judge` (`reality.mjs judge <report>` does the same by hand; objects not scored on all 8 lines are skipped, `consistency` is kept as `extra`, the scored packet picture becomes the sheet). These are the only counting reality scores today.

## Rule: what each source is for (from REFERENCE_RULE.md)

| Source | Use it for | Never use it for |
|---|---|---|
| **Dated real Delhi photos**, street level, three or more per place, day and night | What is in the street: shop types, signs and scripts, wires, kerbs, medians, vehicles, people, plants, colours, clutter and where it sits. Counts per 50 m of street. The palette | The quality bar. A phone photo is not a target for lighting or sharpness |
| **Satellite and aerial images** | Layout: what stands where, road and footpath widths, setbacks, parking, tree spacing, roof clutter, plot pattern, how a district ends | Facade detail. Anything under a tree canopy |
| **Street maps (OSM and the like)** | Road geometry, classes, names, one-ways, stations, footprints, land use. The starting point of the bake | The truth where we know better. Owner, 13 Nov: map data is a reference, not the final word |
| **Watch Dogs 2 and GTA V frames** | Craft only. See the list below | Content, layout, palette, mood, anything about Delhi |
| **Their maps and structure** | Method: tiers of detail, purpose per block, things to do per km2, drive times, loops, sightlines, how a district announces itself | The shape of our city. Los Santos has no galis |
| **Games that built South Asian or dense Asian streets** | Craft at a density close to ours: crowds, stalls, hanging cables, stacked signs, wet neon | Content. Their India is a set, not a record |
| **Hindi films and series shot in Delhi** | Mood, framing, light, colour, how a place is introduced. Proof that a street can be both messy and beautiful | Content truth without checking. Films dress, clear and grade their streets |
| **The owner's eye** | The final word on both scores | |

## Rule: how a checker scores a pair

A view is judged against two references side by side: a dated Delhi photo set of the same kind of place, and a game frame of the same kind of shot. It gets two scores and they are never averaged.

**Score D: is it Delhi? (0 to 10, against the photo set and the signature sheet)**

| Line | Question | Weight |
|---|---|---|
| Content | Are the things in the street the things in the photos? | 3 |
| Counts | Do the twelve signatures fall inside their ranges? | 2 |
| Layout | Do widths, setbacks, parking and trees match the satellite view? | 2 |
| Palette and haze | Is the colour of the frame inside the photo set's range? | 1 |
| Scripts and boards | Right mix of languages and board styles for this place and trade? | 1 |
| Place test | Would it be placed in the right district? | 1 |

An **import flag** sets D to 0 for that view: any object, layout, grade or sign style that comes from a game frame and is not in the Delhi photos.

**Score C: is it finished? (0 to 10, against the game frame)**

| Line | Question | Weight |
|---|---|---|
| Detail density at 2, 15 and 60 m | As many separate things in frame as the game frame holds at that distance? | 2 |
| Materials | Variation, wear, dirt and repair at the game frame's level? | 2 |
| Silhouette and depth | Does geometry break from the box? Do near, middle and far all hold? | 2 |
| Light | Exposure, contrast, shadow colour, night pools? | 2 |
| Consistency | One level of finish across the view? | 1 |
| Polish | No pop, shimmer, float, repeat? | 1 |

**To pass.** D of 8 or more, C of 7 or more, and no import flag. A golden street or a zone asking to become final needs D of 8 and C of 8.

**The checker's own rules.**

- Every content finding cites a photo by its file name and date. A content finding that cites a game frame is invalid and is dropped.
- Every craft finding cites the game frame and names the craft line. It says "more wear at the step edges", never "add the planter from the frame".
- If the photo set for a place has fewer than three dated photos, the checker stops and asks for photos. It does not fall back on the game frame.
- The checker reports the two scores apart, with the worst line of each first.
