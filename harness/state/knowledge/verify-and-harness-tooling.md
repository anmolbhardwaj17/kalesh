# verify-and-harness-tooling

One line per gotcha. Detail behind a short line: `harness/state/knowledge_archive/verify-and-harness-tooling.md`.

## Task state, briefs and git
- Task state (P2-114): backlog.json, state.json, journal.md, inbox*, notices, promises.json and agents.json live in the state worktree `<git common dir>/harness-state`; task.mjs, notice.mjs and the dashboard inbox land every write on origin/main as a `state:` commit. Never edit or `git add` them on a task branch (a checkout's copies are stale). A new state writer wraps its writes in `stateWrite(msg, fn)`; tests use a scratch HARNESS_ROOT or HARNESS_STATE=local.
- One agents file (P2-270): agents.mjs and the dashboard read PATHS.agents (`<git common dir>/harness-state/harness/state/agents.json`) from the files alone; a checkout's own agents.json is a stray copy (`agents.mjs where`). Restart a dashboard after a path change.
- Never hand-edit backlog.json: `task.mjs edit <id> --desc-append/--accept-add`, `phase-edit <P>`; a phase that holds tasks counts as planned unless `--planned false` (P2-097).
- Partials (P2-129): a task merged below its bar is `task.mjs partial <id> --reason --followup`, never `done`. A wrong hold is fixed with `task.mjs tag <id> --lane ... --look yes|no`, not a regex for one task.
- Deps and approaches (P2-130): `start` and `done` refuse open deps (`--force-deps "reason"`, journaled); a look, area or prop task after a failed round needs `start --approach "..."` that differs from earlier ones.
- Cars lane (P2-323): lane `cars` is never read from a title; a car task without `task.mjs tag <id> --lane cars` goes to the golden street builder. Partials hold per lane.
- Briefs (P2-126): a rules.json row that no brief_digest.json line merges (or `out` lists) prints as `NEW RULE <id>` in every brief of its scope; merge it, or the digest grows to its 6 KB cap and brief.test.mjs fails. A digest change makes earlier briefs stale: run `task.mjs brief` again before a launch.
- Promises (P2-132): a reply that promises a standing behaviour is `task.mjs promise add "text" --by <ids>` first; `inbox-ack` refuses "from now on", "always", "will check" without `--promise PR-n` or `--no-promise "why"`. `promise kept` is refused while a `--by` task is open.
- Inbox triage (P2-134, P2-221): `inbox-ack` needs `--triage broken|known|newclass|direction|answer` and an open id; `known` and `newclass` write benchmark_complaints.json and rules.json in the checkout, so commit them. An open replan item makes `next` print REPLAN first.
- Acceptance templates (P2-131): `task.mjs add` refuses an untyped look, area, landmark or prop task (`--type`).
- Layout study gate (P2-147): `start` of an area or landmark task needs study, facts, blueprint and frames in three lights for every zone (`node harness/bin/studygate.mjs status`). New facts carry `check: null` until a rebake measures them clean. Anything task.mjs imports must live in harness/bin.
- Agent files (P2-125): agentfiles.test.mjs fails over 6 KB, and when the severity wording in VERIFY.md, OWNER_EYE.md, rules.json and the digest drifts apart: change all four together.

## Running Godot
- Run Godot only through `node harness/bin/godot.mjs`, verify.mjs and shoot.mjs. A `-s` script touches nodes on the first `_process`, not `_initialize`. A script error before quit() runs forever: pass `--quit-after`. godot.mjs strips ANSI before matching ERROR lines.
- No window on the owner's screen (owner 2026-11-14, P2-065): godot.mjs parks the window borderless at 30000,30000 (HARNESS_PARK_WINDOW=1) and a JXA hider hides the app; `--position` alone is clamped back and `--minimized` is ignored in 4.7.2. Never stop the hider after the park (flicker, doubled frames); it hides only when shown (P2-226). Never cover the screen with a full-screen window to test (it blacked out his screen).
- Focus guard (owner 2026-11-11 and Anmol 2026-11-13): hands focus back only if a terminal was frontmost at launch AND there was input in the last 5 s (HIDIdleTime, HARNESS_FOCUS_IDLE_S), and only in the first 4 s; otherwise Godot stays in front so Anmol can watch.
- A covered or parked window stops drawing (P1-047): `_keep_drawing` in debug_server.gd force-draws with `force_draw(false, delta)` (step 0.0 froze shader TIME, P2-073). `frames timed out after 60000 ms` with the main thread in `nanosleep` is a stopped window: rerun before debugging the game.
- Parked perf reads worse than on-screen (2026-11-14: cpu p95 3 to 17 ms vs 2 to 5, 145 fps uncapped). `HARNESS_SHOW_WINDOW=1` only for a quiet perf judgement on a calm machine, never for tests.
- Boot hangs (P2-216): godotdriver stops waiting when snapshots stop for 10 s before ready, names it with `bootDiagnosis`, samples the main thread into harness/reports/boot_hangs/ and boots once more (`boot retry <name>`).
- The game quits after 216,000 frames (`QUIT_AFTER`); verify raises the cap from the scenario's step timeouts (P2-192), so give a long scenario honest step timeouts. A death while quitting fails the run (P1-019).
- A builder's shell call ends after 10 minutes, background too (P2-230): start longer runs detached (`nohup`), write a state file at the end, wait with an `until` loop under 10 minutes.
- Metal reports 0 GPU ms: judge GPU cost by the ballast (`--rendering-driver vulkan` when gpuMs itself matters). Per-frame CPU comes from `frame_probe.gd` (`perf().cpuMs`), not `Performance.TIME_PROCESS`.
- `lookproof --approve` only after Anmol said yes. A play copy (P2-206) has no frame tiles unless its tiles_frame.hash matches: prove the grey flow with `--check-grey`.
- GDScript: a loop variable over a literal array or a value read through an untyped var is Variant, so `:=` fails ("Cannot infer the type"). An engine virtual with another signature is a parse error that shows only on load: run `godotsmoke.mjs` after touching game/debug/.
- Godot 4.7.2: project.godot must name "Jolt Physics" (DEFAULT is GodotPhysics3D). Headless keeps no MultiMesh buffer: test placements from bytes. Node names cannot hold a colon.
- The Godot test runner (game/tests/run_tests.gd) waits two frames after each test, so what a test freed with queue_free is gone before the next: test_streaming's object count (3122 before, 3024 after) was 123 earlier frees still pending, the same at every load, not a leak. Every shader file under game/, debug ones too, needs a materials.json `shaders` or `not_world` row; a filtered GODOT_TEST_ONLY run misses it, so run the whole suite once before a merge. (P2-358)

## Verify, scenarios and the heavy lock
- `verify.mjs --only X` runs typecheck and the whole npm test first (about 14 min) unless `checks FRESH` or `--no-checks` (use it with `--no-build` while the code still changes).
- Checks cache (P2-304): the hash covers code, docs, design text, agent files and knowledge, not gitignored bake inputs or live state; after a rebake or a suspect pass run `verify --checks`.
- The heavy lock is not a queue (P2-231): chain steps that must follow each other under one `node harness/bin/heavylock.mjs -- sh <script>` (verify inside it does not wait). A `pgrep -f` wait loop matches itself: wait on a log line.
- Long grey drives run once, at the end (owner 2026-11-17): iterate with the bake gates, `tools/bake/report/drivescan.mjs --all` (60 s) and `verify --only grey_spot --no-build --no-checks`; grey_core_drive, grey_no_holes and grey_structures run once on the final rebake; a failure is fixed with spot checks and only that one rerun.
- A long drive failing at different places in two runs at load 10 to 20 is machine contention (P2-218): run the stretch alone and check `uptime` before blaming the road. `auto_hill_speed` (63.8 km/h on 6 percent) answers "is the climb slow".
- Scripted drives (P2-191): the lane graph has no lane change links, so in a lane under 2.7 m the drive line moves to the full lane beside it (`laneBeside`). `city('watch')` `offCells` says where wheel contacts left the road.
- Perf window (P2-108): a GPU or frame number counts only when clean (load at or under perfWindow.quietLoad 6, ballast within 1.25x of perfReference.quietFrameMs, metal/parked 14.22 ms). New cost scripts use `window.__perfWindow` and `perfWindow: true`. A fail under load is a rerun on a quiet machine.
- Loaded machine (P2-309): verify fails a load or frame time line only in a quiet window; in a loaded one it is a WARN "not judged" in `unjudged` and the scenario stays ok, so a green quick can hide a slow boot: `task.mjs gate` refuses it, and `perfwindow.mjs --session a,b` (one verify --only after up to 60 min of waiting) is the way to judge it. Draw calls and triangles still fail at any load.
- Ballast (P0-039): `bench('ballast', {n})` in any scene; `ballast.mjs` calibrates n (12 to 20 ms blank frame), `ballastPerf` returns `gpuCost`, which perfgate judges. Triangle counts include the 4 shadow cascades.
- Test pictures (P2-256): npm test runs through testguard.mjs and fails when a test touched harness/reports/map, inspector or a live-strip picture; a baking test passes `healthFile`/`reportDir`. A changed bake file rebakes the test pilot once (slow).
- Module size tests: `game/tests/test_module_size.gd` (GDScript over 600 lines) and `tools/module_size.test.ts` (TypeScript over 800). Over-limit files go on EXCEPTIONS with a task id; an entry back under the limit fails too.
- vitest config is `vitest.config.ts`; CLI tests that spawn task.mjs need a 30 s timeout. A `?raw` import needs the declaration in tools/geo/raw.d.ts.

## Snapshots, scores and judging
- Snapshot (P2-306): snapshot the builder's commit before any score, rule or merge commit; it clones the gitignored test inputs. Score and state files are in lib.mjs `TREE_SKIP` (a new one there means bumping TREE_RULE).
- Snapshot dress (P2-315): dress tiles change without a rebake, so snapshot.mjs runs snapdress provideDress; `dress: refused` in its output means the verifier sees no builder dressing (`snapdress.mjs check <checkout>`).
- Reality scores (P2-137, P2-260): read `countedPass`/`meetsBar` from tools/reality/scores.mjs, never `rec.pass`. A verifier never runs `reality.mjs score`: it writes harness/reports/critic/<task>.md and the orchestrator runs `reality.mjs critic <file>`. Run `asset_library.mjs sync` after a score; never hand-edit asset_library.json or zones.json.
- Look judge (P2-136, P2-139): `judge.mjs <zone> --shoot` (`--parts` under the tool limit); a change to look-judge.md or a look rule makes the exam stale: `judge.mjs exam` again.
- Judge edges (P2-429): the walk raster draws a site landmark's whole footprint (the Red Fort compound, forecourt included) as one block, so poses there need `openSites`; zone tile ids are block tiles plus the index offset, never game tile ids (`unbakedTiles` maps them before saying 'not baked').
- Complaint ledger (P2-133): an owner look complaint goes through `ledger.mjs add`; `ledger.mjs coverage` exits 1 on an untriaged note. Keep complaint views few and exact (each re-shoots in quick).
- Asset intake (P2-150): `tools/assets/intake.mjs` judges the model Godot loads: name LODs `<part>_LOD<n>`, colliders `-colonly`, materials by materials.json id, a `front` empty at -Z.
- Target board (P2-143): a sign stores the frame's sha256; re-saving a frame unsigns it. Commit target_board.json after the owner signs.

## Map, mesh and world probes
- Mesh finish (P2-076): a finished mesh is welded (walk the index buffer by triangle); about 2.5 us a triangle, so measure stream_teleport before finishing another per-tile mesh. After a rebake or kit change run `shimmer.mjs layers`.
- Esri World Imagery answers HTTP 500 finer than about 0.3 m a pixel: ask for 0.3 and upscale (P2-158).

## Dashboard, processes, machine
- After a dashboard PR merges, restart the server on 4488 from the main checkout (kill, then nohup); test a changed dashboard on HARNESS_DASHBOARD_PORT=4499. The Props page owner score needs a same-origin browser fetch (curl gets 403).
- `harness/reports/` is gitignored: copy every number a design doc needs into the doc. zsh does not split `$var`: use `${=var}`.

## Reels (parked, owner rules kept)
- Owner 2026-11-15: poster cutouts never get a white outline or grey fringe, no sticker look (motion.mjs keyArt flood-fills the #D9D9D9 from the border). A place reel shows only that place, motion from camera and light, title and at most one subtitle; cutouts only in story or trailer reels; never a landmark cutout over the same landmark.
- "N resources still in use at exit" and "ObjectDB instances leaked at exit" are quit-time leak lines; verify keeps only the ERROR line, so to name the resource rerun with HARNESS_GODOT_ARGS=--verbose and keep the Godot log lines (P2-420). A dashboard play button is a PLAY_CHOICES row (id, button, args) sent as POST /api/play?choice=<id>; only listed ids pass.
- The judge exam packet is bound to the rule digest: any change to rules.json or brief_digest.json while an exam runs voids it (grade refused, P2-165 2026-11-26). Freeze rule edits from packet build to grade.
- A worktree whose game/world/tiles/index.json bakeHash differs from the commit's game/world/tiles.hash runs test:godot on stale tiles: P2-456 found 5 false reds in .worktrees/cars (tiles 0b934d119da605, commit 197c32dec4ced3: test_red_fort_interior x3 with no fort interior in landmarks.json, test_folded_rooms chowk shells, test_placement_layers bake hash) that all pass on fresh tiles. Compare the two hashes, or refresh with provideTiles/provideDress/provideInputs as snapshot.mjs does, before calling a Godot red real; provideInputs also deletes the tracked pictures of harness/reports/map in the worktree (git checkout them back).
- Page scripts cannot read files: a zone script gets its zone_views.json record from the driver (`window.__zoneViews(id)`), and a wrapper runs another script with `window.__runScript(path, params)` (godotdriver.mjs, P2-365); a new driver global goes in `scriptGlobals`, and the web target (browser.mjs) has neither.
