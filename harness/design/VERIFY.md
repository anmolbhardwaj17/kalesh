# Dilli Darshan: Verification

<!-- Template with the harness rules filled in. The planner adds the game's own rubric lines (from the signed style) and
scenario conventions. Verifiers apply the rubric and the severity rule to every shot they read. -->

## Levels

| Level | Command | What it proves |
|---|---|---|
| L0 static | `npm run typecheck && npm test` | Types and pure logic. |
| L1 boot | `node harness/bin/verify.mjs --quick` | `npm run build` succeeds, the game boots (Godot run, "Godot runs" below), `window.__game.ready` becomes true within the load budget, zero console errors, screenshots of the first screen and of the quick set: the core scenarios plus at most 12 mapped to the changed files ("Quick set" below; `--quick --full` runs every scenario that is not `allOnly`). |
| L2 milestone | `node harness/bin/verify.mjs --milestone L07` | The play script beats the milestone under real rules within its budget; shots at start and end (and at each beat the script shoots). |
| L3 full | `node harness/bin/verify.mjs --all` | L1 + every scenario incl. perf + every milestone with a play script. Required for every phase gate and the final gate. |
| L1 focused | `node harness/bin/verify.mjs --only <name,prefix*>` | Typecheck, tests, build, boot and only the named scenarios. For builders iterating on one feature. Its report has mode "only" and never counts for a gate. Every name and `--milestone` id must exist: an unknown one (or a space separated list) exits 2 before the build, with close matches (`cliguard.mjs`). |
| Look | `node harness/bin/lookproof.mjs --set <name> && --compare <name>` | The look views against the approved reference shots, within `look_rules.json`. |
| Ad hoc | `node harness/bin/shoot.mjs ...` | Any view, any input sequence, any eval. Use it freely while building. |

Tests leave the real reports alone (P2-256, owner 2026-11-18): a test never writes a file under harness/reports/map or harness/reports/inspector, nor any picture the dashboard's live builder strip shows; a test bake keeps its pictures beside its own health.json and a page test shoots into a temp folder. `npm test` runs through `harness/bin/testguard.mjs`, which fails the run and names each file it touched.

### shoot.mjs behaviour

Run `node harness/bin/shoot.mjs` with no arguments for the option list. Order of operations: `--load`, `--teleport`, `--keys`, `--camera`, `--hud`, `--script`, `--eval`, `--wait`, `--input`, then the shots. `--input` values may be numbers (`jump:1`), booleans (`crouch:true`) or pairs (`move:0,1:1500`). `--quality` adds `&quality=<q>`.

### Scenario options

Each entry in `harness/verify/scenarios.json` has `name`, `steps`, and optional:
- `perf: true` measure a perf window (debug.perf) after the steps, in `--all` and `--only` (and in `--quick` with `perfQuick: true`); judged against `perf_budgets.json`. Runs alone and first, on an idle GPU.
- `perfWindow: true` (P2-108, `harness/bin/perfwindow.mjs`): a GPU cost script scenario waits for a quiet machine before it boots, like every `perf: true` one (1 minute load at or under kit.config.json `perfWindow.quietLoad`, 6 here; waits up to 15 min, 1 min in `--quick`, and prints the load at start). The script waits again before each pose, measures a same-run reference (the ballast alone at a fixed size, against `perf_budgets.json perfReference.quietFrameMs`) and takes the median of 8 A/B pairs with the largest dropped, printed with the spread. A number that is not clean (load over the limit, or the reference over 1.25x its quiet value) never passes or fails a budget: verify prints NOT CLEAN, `report.perfNotClean` lists it and a phase gate reruns it.
- `allOnly: true` skip in `--quick` (long or heavy scenarios); `quickMapped: true` lets a changed file still pull it into quick.
- `needs: ["farRing"]` (P2-692): verify checks the far meshes of the world the query boots before the game starts (`tileset.mjs farRingInputs`); a missing, stale or other-bake set fails the scenario as `inputs: ...` with the command that makes it.
- `quality`, `query` (extra URL params), `dpr`, `viewport`, `lockstep: true` (page gets `lockstep=1`), `solo: true` (run alone), `budget` (override one budget for this scene, with a `_note` why), `load: true` (used as load by flakecheck).
Steps (`harness/bin/browser.mjs` runStep): `{wait: ms}`, `{call: name, args, timeout}` (a debug hook), `{eval: js}`, `{waitFor: js, timeout}` (polled, answered time only), `{settle: s}` (s seconds of SIM, polled per frame: use it after a load and before a game shot instead of a wall wait), `{key}`, `{hold, ms}`, `{input, value, ms}`, `{script: path, timeout, data, params}` (a page-side script, below; `params` is a small object of plain values the script reads as `window.__scriptParams`, so several scenarios can share one script, P1-026), `{viewport: [w, h]}`, `{reload: true}`, `{emulate: {...}}`, `{click: [x, y]}`, `{perf: ms}`, `{shot: name}` (names ending `_<w>x<h>` must have that size), `{sheets: true}`, `{cpuThrottle: n}`. A `wait` next to an action is the settle time after it.

### Speed

- Scenarios run in a pool of pages of one Chromium (default 4, `--jobs N`); perf scenarios run alone and first; `--all --dry` prints the order.
- Pages share the GPU, so a scenario must not assume a frame rate: wait on state (`waitFor`, `settle`, sim helpers), not on a fixed `wait` that is just long enough. A scenario that only passes with `--jobs 1` is a flaky scenario.
- Script budgets: a script step's `timeout` is its budget. A script that marks progress (`S.progress(label)`) runs on past it while marks keep coming, up to 3 times the budget; a silent one fails as stalled and the timeout prints the last lines of its log.
- Flake check: `node harness/bin/flakecheck.mjs a,b --runs 10 --jobs 2 --load 2` builds once, runs each scenario N times while a second verify loads the machine, and prints pass counts. Any count under N is a flake to fix at the root.

### Quick set

`verify --quick` runs the core set of `harness/verify/quick.json` plus at most `maxExtras` scenarios mapped to the changed files. Target: 20 to 45 scenarios and about 5 minutes. An area `{path, scenarios}` maps a path prefix to the scenarios that really exercise it; a file uses only its most specific areas. Test files and harness state map to nothing. A changed script or scenarios.json entry pulls in its scenarios first. `--quick --dry [--changed a,b]` prints the set. A clean tree (a verifier's snapshot) maps the last commit's files. `--quick` and `--all` record a tree hash so `freshreport.mjs --tree` can reuse a run on the identical tree.

### Godot runs

kit.config.json `target` is `godot`, so verify, shoot, flakecheck and gateretry run the Godot game (`harness/bin/godotdriver.mjs`, picked by `driver.mjs`). No browser is launched; the report says `"driver": "godot"`. The web driver (`browser.mjs`, target `web`) stays for a later web demo.

- **Build.** `npm run build` is the headless import of `game/` into `game/.godot/` (kit.config.json `buildDir`). `npm run typecheck` adds a parse check of every `.gd` file and of the harness `.mjs` files.
- **One run per scenario.** Each scenario, the boot check and each milestone launch the pinned Godot fresh: `godot --path game --resolution WxH --quit-after N -- --debug --debug-port=<free port> --verify` plus the scenario's game args. `quality` adds `--quality=<q>`, `lockstep: true` adds `--lockstep`, `query: "a=1&b"` adds `--a=1 --b` (so does `HARNESS_QUERY`). `viewport: [w, h]` sets the window size (default 1280x720). `HARNESS_GODOT_ARGS` adds engine args, for example `--rendering-driver vulkan` for GPU times on macOS. Default `--jobs` is 2. Windows are parked off screen (and the app hidden) so no run shows over the owner's work; `HARNESS_SHOW_WINDOW=1` shows them (needed for budget-grade perf numbers: a parked window is occluded and reads slower).
- **Windowed vs headless.** Runs are windowed by default: they render, so they take shots and measure perf. A scenario with `headless: true` runs Godot headless (no window, no GPU): only for script-only checks. Its `{shot}` and `{perf}` steps fail, and a script's `S.shot` is skipped with a log line. Headless frames end on `process_frame` (nothing is drawn), so `frames(n)` and snapshots still work.
- **Scripts.** Page-side scripts (`harness/verify/scripts/*.js`, milestone play scripts, `lib/sim.js`) run unchanged in a node vm whose global is a window shim (`godotshim.mjs`). `state`, `clock`, `events` and `hold()` read the newest snapshot; every other hook is a request to the debug server. `input`, `setCamera`, `timeScale`, `hud` and `hold({...})` send and return at once (TCP keeps the order); a request that fails and was not awaited fails the script. `window.__shot`, `__hostLoad` and `__probeNoDebug` (hooks_no_debug) exist; `__realInput` and screen recording are web only.
- **Steps.** `call`, `eval`, `waitFor`, `settle`, `input`, `script`, `perf`, `shot`, `sheets` and `wait` work. `key`, `hold`, `click`, `emulate`, `reload`, `cpuThrottle` and a `viewport` step are browser steps and fail with a clear error: drive the game with `input`.
- **Console errors.** Any `ERROR`, `SCRIPT ERROR` or `USER ERROR` line in Godot's output, any `error` event from the game (`game/debug/debug_logger.gd`), a `console.error` in a script, a game that exits on its own, or a debug server that never answers. `WARNING` lines go to the report's warnings. One exception (P2-759, `harness/bin/fencewarn.mjs`): `ERROR: timeout waiting for fence` from `wait (drivers/metal/rendering_device_driver_metal3.cpp:54)`, the engine's 1 s Metal fence wait, is a counted load warning (report `loadWarnings`) when the run was loaded (load over perfWindow.quietLoad or another Godot process), and verify runs that scenario or milestone once more; at a quiet load it is an error like any other. Nothing else is matched.
- **Where things go.** Shots are the debug server's `shot(path)` (the viewport as a PNG) in `harness/reports/shots/` (or `--shots`). The engine output lines that count as errors or warnings are in the report (`consoleErrors`, `warnings`); `godot.mjs` and the smoke test keep their own output (`harness/reports/godot/`). Load time is launch to the first ready snapshot.

## Debug hook contract

See `docs/GAME_HOOKS.md`. Scenario `hooks_contract` checks it.

## Play scripts (anti-cheat for our own bot)

Each milestone with a play script (`harness/verify/milestones/<ID>.js`) is played start to finish by that script:
1. Real inputs only (`debug.input`, or trusted mouse and keys through `window.__realInput`). No position writes, no flag writes, no skipping objectives, no `teleport`.
2. Waits on game conditions in sim time (`S.until`, `S.waitSim`), never on fixed wall sleeps.
3. Reaches the game's own "milestone done" state (`state().milestone.done` or a `milestone:done` event), not a state the script sets.
4. Logs what it did (`S.log`) and shoots each beat (`S.shot`), so a failure is read without a rerun.
5. Fits its budget (`budgetMs` in milestones.json) on a loaded machine, marking progress on long runs.

## Writing acceptance criteria

- Checkable by a command, a test, a scenario or a named shot. "Feels good" is not a criterion; "apex reached in 0.30 to 0.40 s of sim, measured by scenario jump_feel" is.
- Name the scenario, milestone, lookproof view or test that proves each one, and the number with its range.
- Visual criteria name the shots and the camera (play camera at 1x unless the criterion is about a close-up).
- Camera and framing criteria cover every actor in the scene, the whole duration, and actors that move after the shot is chosen, and require a flakecheck (5 runs; 3 in low usage mode).
- Look changes name the lookproof views and the compare against the approved reference, or say the reference is to be re-approved by the owner.
- Perf-sensitive tasks name the perf scenario and the budget.
- Every milestone task: matches its milestones.json entry beat by beat, `verify --milestone <ID>` passes, shots pass the rubric, `task.mjs milestone <ID> playable`.
- **Fun criteria (signed game design, 2026-11-10).** Every mission task's acceptance includes these four, each checked by a named scenario, the mission's play script or a named shot:
  1. Clear goal: the goal line and the objective marker are on screen within 5 s of sim time after the mission starts (play script asserts `state().mission.goal` is set by t = 5 s; shot `<ID>_goal` shows it).
  2. Fair fail: each fail the mission can hit shows its reason in words (event `mission:fail` with a non-empty `reason`, shot `<ID>_fail`) and the instant retry puts the player back in control at the last checkpoint in under 3 s of sim time (scenario `<id>_fail_retry`).
  3. A reason to retry: the mission records a time, score or medal to beat, and the completion screen shows it next to the best so far (shot `<ID>_done`).
  4. A reward that matters: the completion screen shows the reward (money, a district or place opened, a story turn or a stamp), and the play script checks the reward reached the save (`state().progress`).
- **Pillars in every phase plan.** Every task in a phase plan names the pillar it serves (GAME.md "Pillars": three lives, one city; filmi, never cheap; the city opens up) in its desc, as `Pillar: <name>`. A task that serves no pillar is cut or folded into one that does. Base and tooling tasks name the pillar they unblock.
- **Respect rule.** Every mission, character and area task's acceptance includes a check against GAME.md "Respect rule" (verifier reads the named shots and the mission text for it).
- **Driving stays central.** Every mission task's play script logs the time on foot and in a vehicle; on foot stays at about 40% of the mission or less, and at least one objective is a drive.

## Visual review rubric (verifier agent)

For each screenshot the verifier reads, check:

1. Not blank, not black, not a magenta or missing texture, not a WebGL error screen.
2. The camera is where the game's camera would be and not clipped inside geometry or the player.
3. Lighting matches the scene's mood in STYLE_BIBLE, and the readability floor holds: **the player, the ground around them and the next goal are clearly visible in every shot, including night.** "Very dark" is a FAIL, never a placeholder look.
4. HUD present and readable unless the shot is a cutscene; the HUD and subtitles never cover the player.
5. Small-detail rule: the space near the player has the props STYLE_BIBLE asks for.
6. No obvious z-fighting, floating props, giant or tiny scale errors.
7. Text in the world is real and readable (no missing-glyph boxes).
8. Matches the STYLE_BIBLE palette, shading and mood; for look tasks, within `look_rules.json` of the approved reference or a change the task asked for.
9. No debug overlay in game screenshots unless the scenario asks for it.
10. Lens and framing: no extreme wide-angle look, no near-plane clipping, the camera keeps a sane distance in tight spaces (walls between camera and player fade instead of pushing the camera into the player).
11. Character proportions are the same in every shot: never flattened or stretched on one axis.
12. Bloom and glow only on small emissives: a large blown-out glow that washes out part of the frame is a FAIL.
13. Surfaces read at real size from the play camera: no huge colour blobs, stretched detail or strong fake bumps.
14. Style: the shot reads as stylised B (STYLE_BIBLE.md): warm rich colour, real proportions, soft sun-lit haze, simplified surfaces. Not cartoony or childish, not a generic Western city, not a flat low-poly look, no outlines or toon bands, and not a cold blue-grey wash. FAIL if it looks like one of those.
15. Light: the shot matches its named light (dawn pink and peach haze, afternoon hot and dusty, golden orange with long shadows, night blue sky with warm sodium pools and neon). Look shots compared with `lookproof.mjs --compare` stay within `look_rules.json` (mean 1.5, share 1%) of `approved/` (golden) or the named set for their light (`style_stylised_b_dawn`, `_afternoon`, `_night`), or the task says it changes the look.
16. Readability floor numbers (STYLE_BIBLE.md): mean luma at least 0.15 at night and 0.22 by day, near-black pixels (luma under 0.04) at most 15%, blown-out pixels (luma over 0.97) at most 10% with the sky and sun disc excluded; the road, the player and the next goal are never inside the dark parts.
17. Palette: no pure black or pure white surface in the world, no neon colour in daylight, no large saturated primary surface; a wall that reads cream by day does not turn green or magenta under the grade.
18. Grime by area: wear follows the area (heavy in the Old Delhi bazaar, near zero in Lutyens and Connaught Place); grime is never on people, vehicle windscreens, lane markings or the readable text of a sign; the Lutyens block does not look dirty and the bazaar does not look clean.
19. Delhi detail (the small-detail rule): within 15 m of the player there are at least 6 different Delhi detail pieces from the kit (grilles, AC units, tanks, wires, shutters, hand-painted boards, laundry or tarps, scooters or carts, painted kerbs, a milestone, dogs, bunting) and the mix fits the area. The same detail repeated everywhere, or an empty street, is a FAIL.
20. Area reference (decisions.md "Every area is built from real references"): an area shot is compared with that area's reference board of real photos and its area sheet; the verifier names three things the shot gets right and one thing that makes it this area and no other. A generic Delhi that could be any area is a FAIL.
21. Respect rule (GAME.md "Respect rule", DELHI_WORLD.md section 3): real conditions shown honestly, never as spectacle or a joke. Check every shot and every mission or character text: no caricature or one-costume people; people vary in age, gender, clothing and activity; poor areas have the same craft as rich ones and their people have dignity; no real person, party, brand or police unit on a sign, poster or uniform (invented names only); places of worship only where they really are, built with care, never decoration or a combat arena; no gore beyond small blood hits, no child shown damaged, no violence at a place of worship, no sexual content; GB Road shown as hardware shops with the trade as background only. Any breach is a FAIL, never a POLISH item.
22. People at on-foot distance (3 m camera, 1080p): real proportions, a clear silhouette against the wall behind, at least 6 clothing colours and 3 body builds in a bazaar frame, hands and held items readable, no flattened or stretched figure. The three leads keep their fixed looks (Bittu khaki shirt and gamchha, SI Meera Rana in khaki, Danny in a maroon jacket).
23. Combat effects: muzzle flash, impacts, smoke and sparks are bold and read at once but small (each under 5% of the frame, no lasting blown-out area over 10% for more than 0.3 s); blood is small hits only; nothing cruel. Check a shot taken within 0.3 s of the effect.
24. Night lights: lamps, shop bulbs, windows, neon, headlights and tail lights are small emissives; a street lamp throws a visible warm pool on the road; no black surface facing away from every lamp (the moonlit fill lifts it). Known gaps listed in STYLE_BIBLE.md "Known gaps" are reported as known gaps with the task that fixes them (not as POLISH) and fail only a task that works on them.

**Severity rule:** fail a task for (a) an acceptance criterion or enforced number that is not met, (b) a rubric or look-file problem in any view the player can reach, or (c) a flaky or failing check. A view the player can reach is one the play, follow or on-foot camera can give in the game: driving, walking up to a surface (1.5 to 3 m), standing at a landmark (1 to 3 m and 10 m). Close range counts (OWNER_EYE.md): a close range flaw in a view the player can reach is a blocker, never POLISH, for example a prop, vehicle or plant that reads as a toy, a primitive or blockout at 1.5 to 3 m (octagon wheels, cube hedges, stick frames) next to finished surfaces: one fidelity level per view (owner 2026-11-15, the India Gate tea cycle). POLISH is only for views the player cannot reach: a debug or free camera angle, a zoom past what the game camera allows, inside solid geometry, a lab or gallery close-up of a part the player can never get near; list each under POLISH (one line, with the shot) so the orchestrator files it for the polish phase. When unsure whether the player can reach a view, treat it as reachable and say so.

**Plan element rule (owner 2026-11-19, rule ve_plan_element_match):** every element a zone plan names (GOLDEN_STREET.md, the area layout study and the blueprint: ground per piece, kerbs, median, forecourt, plots and fronts, signage, props) is one row of the task's plan checklist. The builder before hand-in, and then the verifier, answer each row pass or fail with the game view beside its dated reference photo. A built element that differs from its plan fails the task like a missing feature. The owner should never be the first to see it (the Netaji Subhash Marg median: planned as a red-painted wall with dusty soil, neem and palms; built as a low kerb with shrubs).

Verifier output: `PASS` or `FAIL` with a numbered list of concrete problems and the screenshot paths that show them.

## Shot rules (automatic)

- Every shot asks `debug.shotProblems(name)` when the game has it (the player under the HUD, a subtitle over the player, a debug overlay left on); each answer fails the step.
- A shot named `..._<w>x<h>` or `..._<w>x<h>_dpr<n>` must have that pixel size.
- A screenshot that times out under load is retried while the page still answers (`shotretry.mjs`).
- Shots taken during a fade or a loading screen are retaken by milestone runs when the game reports one (extend verify.mjs if the game has covers to wait for).

- No z-fighting or flicker (P2-076, WORLD_LOGIC.md "Coplanar layers"): scenario `shimmer_scan` (allOnly, so in every gate's `verify --all`) holds the sim at every benchmark board view without a moving actor plus the coverage views, draws each surface as a code colour nine times with a +-1 mm nudge along the view ray and fails on any flipping pixel block or any coplanar overlap (two faces within 1 mm and 1 degree, 1 cm2 or more) among the drawn triangles round the view or inside a loaded kit piece; its fixture must flip first. `node harness/bin/shimmer.mjs scan` runs it and `report` names the two surfaces with a crop; `shimmer.mjs tiles` audits the baked tiles.

## Perf probes

Loaded machine (P2-309): a load time or frame time over its fail budget fails only in a quiet window (`perfwindow.mjs`); in a loaded one verify prints WARN with the load and "not judged", keeps the scenario ok and lists the line in the report's `unjudged`. A phase gate refuses any unjudged line until a quiet rerun judges it. Draw calls, triangles and GPU memory are judged at any load. One quiet session measures the open perf lines together: `node harness/bin/perfwindow.mjs --session a,b,c` (waits up to 60 min, never asks anyone to pause; report `harness/reports/perf/session_<date>.json`).

City perf paths (P1-026): `city_path_<path>_<kmh>` for the paths cp_radial (Janpath into the Connaught Place circle), ito_flyover, chandni_main and india_gate (hexagon) at 60, 140 and 200 km/h: a scripted drive (`stream path`, out and back as a loop, `harness/data/fixtures/city_paths.json` from `node tools/fixtures/gen_city_paths.mjs`) on the full pilot tiles under the default look, judged by the perf window with the GPU ballast (scene kind city). `city_base_systems` records the CPU readings of a real drive. Both are `allOnly`: run them with `--only "city_path_*"`. Perf scenarios (`perf: true`) measure one `debug.perf` window after their steps and are judged against `harness/verify/perf_budgets.json` (`perfbudget.mjs`): p95 frame time (warn and fail), fps floor, draw calls, triangles and GPU memory per quality preset, and the page load time. A scenario names its scene kind with `scene: "look"` (default) or `"city"` and the draw call, triangle and memory budgets come from `perf_budgets.json` `scenes.<kind>` (`lookproof --perf --scene-kind city` does the same and writes `sceneKind` into perf.json). A frame time fail is measured once more before it counts. On software GL frame time is not judged. On a loaded machine (load per core over 1) a frame time fail becomes "not judged: machine loaded". `HARNESS_PERF_STRICT=1` makes the GPU timer a hard limit.

## Look proof workflow (`lookproof.mjs`)

1. `harness/look_proof/poses.json` lists the views (staging steps plus a fixed camera).
2. `--set <name> [--perf] [--query style=x]` shoots every view (and measures it). On Godot each view is a fresh game run at the view's size; `--query style=x` becomes the game arg `--style=x`. `--perf` writes `perf.json` with the machine, the Godot version, the renderer (Forward+ or Mobile), the GPU adapter name and the machine load, plus a row per view (cpu p95, gpu p95, frame cost, frame p95, draw calls, triangles, verdict from `perf_budgets.json`). A Godot window on this Mac is capped at 120 fps, and under the cap a plain `gpuMs` reads the idle frame (6 to 7 ms for any light scene), so every view also runs the GPU ballast (`harness/bin/ballast.mjs`, P0-039): `gpuP95` is the GPU p95 with the GPU kept busy (Vulkan only), `frameCostP50` and `frameCostP95` are the same cost from frame times (a ballast frame minus the ballast alone, also on Metal), `gpuP95Capped` is the plain reading, and the budgets judge the ballast cost (`gpuCostMs`). The verify perf gate does the same (`perf.gpuCost`). The Metal driver gives no GPU timer: set `HARNESS_GODOT_ARGS="--rendering-driver vulkan --disable-vsync"` for `gpuP95`. Steps that need raw keys, mouse or reload do not exist on Godot: stage a view with `call` and `input` steps.
3. `--compare <name>` against `approved/` within `look_rules.json`; sheets in `harness/reports/look/`.
4. `--approve <name>` only after the owner accepted that look (Phase 0 sign-off, or a look task he accepted on the dashboard).
4b. Views have a `group` in `poses.json` (none is `look`, the stand-in look views). A set shoots one group: `--group <name>`, else `city` for a set named `city_*` and `look` for any other. The `city` group (P1-026) has 6 views in the streamed city (Connaught Place street eye, the ITO junction, the ITO flyover ramp, a gali on foot, the India Gate lawns, the busiest 40 m): `lookproof --set city_afternoon --perf --scene-kind city --query light=afternoon` and `city_golden` with `light=golden`. The `city_systems` group is the ablation set for the per system table (`stream layers` hides the buildings or the roads and ground): `--set city_systems --group city_systems --perf --scene-kind city --query light=afternoon`. `node harness/bin/citybase.mjs` prints the table and writes `perf_budgets.json` `measured.city_base`.
5. `--sheet a,b,c` puts sets side by side with their worst frame time: the Phase 0 style comparison and any before and after.

## Look-dev reader (P2-946, enforcement E5)

Every look-dev sheet is read by someone who did not make it before its asset is locked (owner 2026-12-03; rules ve_lookdev_reader and ve_lookdev_blocks_lock).

1. **Who and how long.** One Sonnet reader takes a batch of up to three sheets and never reads a sheet its own builder or lane made (the look task's verifier, or a reader the orchestrator starts per batch). It stops at 15 minutes and hands in what it has read.
2. **What it writes.** A difference list against the dated photo, from the sheet's 3 m and 10 m views: one row per thing that differs, each with the farthest distance a player would notice it (10, 3, or 0 for not at all). No score. Two bars, both read (owner 2026-12-08: "it doesnt have to match exactly liek watchdogs but qulity should be there"): Delhi enough, judged against the dated photo, and finished enough, judged against the quality of a Watch Dogs 2 or GTA V street frame (richness, finish, wear, how it holds up at that distance; never the style or the city). Every list carries at least one row that starts "finish:" and says whether the asset would look cheap next to such a frame at 3 and 10 m; a finish row a player would notice at the bar's distance blocks the lock like any other.
3. **Where it goes.** The list sits beside the sheet: `harness/reports/lookdev/<asset>/reader.json` next to `harness/reports/lookdev/<asset>/sheet.<png|jpg|webp>` (format in the header of `harness/bin/lookdevread.mjs`).
4. **What blocks the lock.** On a hero street (the golden street, the CP circle, a mission place) a row a player would notice at 3 m blocks the lock; on the common level a row a player would notice at 10 m blocks it. Every other row goes on the asset's own list for its next pass, never a second round.
5. **The check.** `node harness/bin/lookdevread.mjs check <asset> [--bar hero|common]` reads the list in seconds: it refuses a missing sheet or list, a reader who is the maker, a reader not on Sonnet, a batch over three, a score, a missing photo or a bad row, and prints LOCK OK or LOCK BLOCKED with the blocking rows and the asset list. `lookdevread.mjs batches` splits the unread sheets into reader batches of three. The intake runs the same check before a kind turns approved (P2-950): `node tools/assets/intake.mjs lookdev <kind> --sheet <file> --lights <rig>` records the sheet, its date, its lights and this list on the library entry, and without that record a judge pass leaves the kind a candidate.

## Final gate

`task.mjs gate --final` prints `ALL GATES PASSED` only when every phase is done, no task is open or blocked, the style is signed off, and the latest `verify --all` is ok, newer than the last source commit, with every counted milestone passing and no console errors.
