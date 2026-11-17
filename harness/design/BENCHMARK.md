# Benchmark board: fixed views, real photos, one scorecard, ranked gaps

Decision 2026-11-15 "Look quality system" part 2 and 3 (P2-084). The board is the view-level layer over the object-level reality match (REALITY_MATCH.md, `harness/bin/reality.mjs`): the same scorecard lines, the same sheet code, the reality poses reused for asset classes.

## What is on it
- `harness/data/benchmark.json`: the views, grouped by asset class (doors, walls, shop fronts, signs, roads, medians, lamps, trees, vehicles, people, tunnels, landmarks, parks, props, water, sky, buildings) at three tiers, 2, 15 and 60 m (`d2`, `d15`, `d60`), plus the close-detail tier for landmarks and hero buildings at 1 to 3 m (`c1`) and 10 m (`c10`). Each view has a pose, an hour (day, golden, dusk, night), a dated real photo (the reality refs, an area board of dated current photos, or an owner photo) and a named Watch Dogs 2 or GTA V reference frame. The frames are local only (gitignored, `harness/design/reference/games/<view>.jpg`, the `gameRef.file` field); until one is on disk the sheet says so. The list grows by class and area; about 50 to start, no fixed limit.
- `harness/data/benchmark_complaints.json`: every owner screenshot complaint about the look, 2026-11-13 to 15, as board views, with the build before its fix. A new owner screenshot becomes a view (or a complaint on an existing view) the same day. Since P2-133 it is the complaint ledger: each complaint has a class, a rule registry row and the check that should have caught it, every other inbox message of those days is triaged, and the 32 held tasks keep their owner items there. File a new complaint with `node harness/bin/ledger.mjs add`: in a class with an enforced check it opens a priority 1 bug on that check first. Reel complaints (class reel) are in it too and are judged on the cut, not on a board view.
- The rule register: the rows of the rule registry `harness/data/rules.json` (P2-124) that carry a `board` entry. Every OWNER_EYE, WORLD_LOGIC and REALITY_MATCH line a picture can show, under one scorecard line (`board.line`), checked by the critic or a scripted check (`board.by`); the lines a picture cannot show say who checks them instead (`board.instead`). Until P2-124 this was harness/data/benchmark_rules.json.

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
