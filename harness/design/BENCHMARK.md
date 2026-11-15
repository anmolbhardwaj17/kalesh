# Benchmark board: fixed views, real photos, one scorecard, ranked gaps

Decision 2026-11-15 "Look quality system" part 2 and 3 (P2-084). The board is the view-level layer over the object-level reality match (REALITY_MATCH.md, `harness/bin/reality.mjs`): the same scorecard lines, the same sheet code, the reality poses reused for asset classes.

## What is on it
- `harness/data/benchmark.json`: the views, grouped by asset class (doors, walls, shop fronts, signs, roads, medians, lamps, trees, vehicles, people, tunnels, landmarks, parks, props, water, sky, buildings) at three tiers, 2, 15 and 60 m (`d2`, `d15`, `d60`), plus the close-detail tier for landmarks and hero buildings at 1 to 3 m (`c1`) and 10 m (`c10`). Each view has a pose, an hour (day, golden, dusk, night), a dated real photo (the reality refs, an area board of dated current photos, or an owner photo) and a named Watch Dogs 2 or GTA V reference frame. The frames are local only (gitignored, `harness/design/reference/games/<view>.jpg`, the `gameRef.file` field); until one is on disk the sheet says so. The list grows by class and area; about 50 to start, no fixed limit.
- `harness/data/benchmark_complaints.json`: every owner screenshot complaint about the look, 2026-11-13 to 15, as board views, with the build before its fix. A new owner screenshot becomes a view (or a complaint on an existing view) the same day.
- `harness/data/benchmark_rules.json`: the rule register. Every OWNER_EYE, WORLD_LOGIC and REALITY_MATCH line a picture can show, under one scorecard line, checked by the critic or a scripted check; the lines a picture cannot show say who checks them instead.

## The scorecard (one for props and views)
The reality match lines (shape, size, material, wear, detail, mounting, light, game) plus **consistency**: fidelity consistency within the view (no element far more or far less detailed than its neighbours). 0 to 10 in halves; pass is an average of 8 with no line under 6. Every line under 8 carries a finding (what, where, in plain words) with a severity: blocker, gap or polish.

## Scripted checks (no AI)
`tools/benchmark/autocheck.mjs`, limits in `LIMITS`: `cast` (night or golden frames that are one warm colour), `flat` (flat-colour surfaces below the sky by day), `speckle` (per-pixel noise or dither), `flicker` (pair views: two shots 1 cm apart; patches that flip are z-fighting), `sheen` (a glossy grey sheet over the road at night). A flag points the critic at a picture; it never passes one.

## Commands
- `node harness/bin/benchmark.mjs views`: list and check the views.
- `shoot [--views a,b | --changed [<base>]] [--build <sha>] [--run <name>]`: shoots off screen through `verify --only benchmark_shots` (the heavy lock is verify's). `--changed` shoots only the views whose class, area or own file globs match the changed files (on a merged look task: `--changed <merge>^1`), so the task verifier judges those board views instead of ad hoc shots.
- `auto`, `sheet`: the checks; one sheet per view (game, real, reference, checks, scores) and the contact board `board.jpg`; `harness/reports/benchmark/latest.json` points at it and the dashboard Board page (`/board`) shows it.
- `critic [--size 15]`: one brief per batch (`<run>/critic_<n>.md`) with the scorecard and the rule register, never the complaints. The orchestrator gives each brief to one critic agent (Sonnet); the critic writes `<run>/critic_<n>.json` and imports it with `score`.
- `gaps [--tasks [--dry]] [--max 5]`: ranked gaps (weight: points under 8 per line, blockers, auto flags, times the class weight) in `<run>/gaps.json`; `--tasks` adds the worst as builder tasks with the view and its sheet attached.
- `build <sha>`, `replay --shoot`, `replay --report --run <name>`: the safeguard replay. Old builds are a kept play copy or `git archive` of the commit with the current tiles cloned in (`harness/reports/benchmark/builds/<sha>/game`); the harness runs them through `HARNESS_GODOT_PROJECT`.

## Cadence (owner 2026-11-15: no pile-up)
- Every merged look task: `shoot --changed`, `auto`, `sheet`; the task verifier reads those board sheets (no extra agent).
- Phase gates and weekly: the full board, the critics, `gaps --tasks`.

## The safeguard (decision 2026-11-15)
The old rule files stay in force until a replay on the builds before the owner's fixes flags every complaint of `benchmark_complaints.json` without being told: a complaint is caught when a named auto check fires on one of its views, or the critic scores one of its lines under 8 and writes a finding that names the problem (the complaint's `match` words). A low score alone does not count. Only then OWNER_EYE, WORLD_LOGIC and REALITY_MATCH fold into the scorecard. The last replay is on the Board page.

## Rule
Game frames set the quality bar, real Delhi sets the content (owner 2026-11-15: "I do not want you to just copy what they did; Indian streets differ from LA or the Bay Area"). Watch Dogs 2 and GTA V frames are judged only for craft: detail density, material quality, wear and grime, lighting, depth, polish and how full the street feels. What is in the street (shop types, signs and scripts, wires, kerbs, medians, vehicles, people, colours, clutter, plants, building types) always comes from dated real Delhi photos. A critic never asks for an American object, layout or palette because a reference frame has it; a pair is scored "as finished as the game frame, as Delhi as the photo".
