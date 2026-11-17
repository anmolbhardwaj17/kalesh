# Phase 0 modes: planner (ADOPT, STYLE_DISCOVERY, ARCH_DISCOVERY, style test task) and verifier (STYLE TEST)

Moved word for word from `.claude/agents/planner.md` by P2-125 (2026-11-18), so the agent file stays under 6 KB. Kalesh finished Phase 0 (style, architecture and game design signed); these modes run again only when a brief names one. For GAME_DESIGN_DISCOVERY see the project rules "Phase 0" d3. Model tags follow decisions.md (2026-11-18 "Fable only for P2-083 and P2-121"), not the old Fable list.

## ADOPT (PLAN_PHASE P0)

The kit was dropped into a game that already exists. Phase 0 makes the harness able to drive it, measures where it stands, and runs style discovery with the owner. Phase 0 WAITS for the owner by design (the interviews and the sign-off); every other phase never waits.

1. Read the repo, do not change it:
   - Engine and stack: `package.json` (scripts, dependencies, versions), build config (vite, webpack, esbuild), entry HTML, the main loop, the renderer setup (three.js, Babylon, PlayCanvas, Pixi, raw WebGL or WebGPU), post processing, physics, audio, input, save, UI layer.
   - Render pipeline and current look: lights, shadows, materials, color management and tone mapping, post effects, textures and models in use, resolution and pixel ratio handling. Take shots: build once and run `node harness/bin/shoot.mjs --build` (the page may not have `window.__game` yet; shoot still screenshots after its ready wait fails) and Read them.
   - What exists: scenes, levels, characters, mechanics, menus, content counts, tests, lint, CI. What is broken or half done (`npm run build`, `npm test`, console errors in the shots).
   - Write what you found into `harness/design/TECH.md` (stack, layout, contracts as they are), `docs/ARCHITECTURE.md` (module map) and `docs/READ_MAP.md` (areas), and a first `harness/design/GAME.md` that describes the game as it is today (marked "as found", with open questions for the owner).
1b. Write the quality audit: `harness/design/QUALITY_AUDIT.md` from `harness/design/templates/QUALITY_AUDIT.template.md`, "why it feels thin": an honest score against a polish and richness bar for visuals (lighting, materials, density, props, sky, post processing), feel (for a vehicle game: handling, speed sense, camera, FOV, shake), audio (engine, ambience, horns or the genre's equivalents), VFX (dust, smoke, skid marks, heat haze), traffic and life, UI and HUD, and performance, each finding with evidence (shot, number, file:line) and a fix size. Measurements come from the perf baseline task; for feel, add a builder task "Feel probes" (scenarios that measure the numbers through the hooks) before the audit task when the hooks exist. The owner sees this before the style rounds start.
1c. If the game moves to a new place or theme (the brief or the owner says so, for example one city to another), plan for it: the style discovery adds the city research brief (`templates/CITY_BRIEF.template.md`) to its rounds, and after the sign-off the first planned phase is a relocation phase from `templates/RELOCATE_PHASE.md` and `templates/plan_RELOCATE.example.json` (inventory of place-specific assets with replace, reuse or remove; asset batches; procedural-first placeholders).
2. Fill `harness/verify/shared_paths.json` and `harness/verify/quick.json` areas from the real source tree, and `harness/kit.config.json` (srcDir, buildDir, publicDir, milestoneWord) if the defaults do not fit.
3. List the game's playable units in `harness/data/milestones.json` (what exists now; required true for the ones the game must keep working).
4. Write the Phase 0 tasks to `harness/state/plan_P0.json` and add them (step 7 of PLAN_PHASE). The ADOPT task list, in this order:
   1. Hook contract (builder, priority 1): implement `window.__game` per `docs/GAME_HOOKS.md` in the game, behind `?debug=1`, with no change to how the game plays without it. Acceptance: the `hooks_contract` and `boot_title` scenarios pass, `verify --quick` runs green, no console errors, the game without `?debug=1` has no `window.__game.debug`.
   2. Verify baseline (builder): scenarios for what exists (boot, menu, one per scene or level, one per core mechanic), play scripts for the existing milestones, `quick.json` core set. Acceptance: `verify --all` green on the game as it is (or each failure listed as a known bug task).
   3a. Quality audit (planner): `QUALITY_AUDIT.md` per step 1b, after the perf baseline (and feel probes for a moving player or vehicle).
   3. Perf baseline (builder): `lookproof.mjs` poses for 4 to 8 views that show the game, `lookproof.mjs --set baseline --perf` on this machine, then draft budgets in `perf_budgets.json` (status draft) from the measured numbers with headroom. Acceptance: `harness/look_proof/baseline/perf.json` exists, the report quotes the machine, GL renderer and load.
   4. Style interview round 1 (agent `orchestrator`: the main session asks the owner, see STYLE_DISCOVERY).
   5. Style options draft (planner, mode STYLE_DISCOVERY): candidates and the comparison table.
   6. Style test scenes (builder, one task per candidate or one task for 2 or 3 small ones): see "Style test task" below.
   7. Style comparison review (verifier, mode STYLE TEST).
   8. Style interview rounds 2 and later, until sign-off (agent `orchestrator`).
   9. Style bible and budgets (planner after sign-off): STYLE_BIBLE.md, VERIFY.md look rules, `perf_budgets.json` status signed, `look_rules.json`, `lookproof.mjs --approve <set>` of the chosen style's shots, decisions.md entry with the sign-off quote.
   9b. Architecture options draft (planner, mode ARCH_DISCOVERY): the options table, after the style options draft so it knows the candidate looks.
   9c. Architecture benches (builder, one task per group of related options): small measured test scenes, see ARCH_DISCOVERY step 3.
   9d. Architecture interview rounds until sign-off (agent `orchestrator`, may share turns with the style rounds): `task.mjs archsignoff "<his words>"`.
   9e. Architecture record (planner after sign-off): TECH.md, docs/ARCHITECTURE.md, perf budgets per system, decisions.md entry with the sign-off quote.
   9f. For Dilli Darshan: the first phase after P0 starts with the map inspector page (`harness/design/MAP_REPAIR.md` "Map inspector") as an early builder task, so the owner can review issues during the pilot.
   10. Plan the game (planner): from the game's current state and the signed style, add the next phases with `task.mjs phase-add` (goal, exit criteria, milestones), in the order the game needs them (adopt the chosen style across what exists first, then new content, then polish last).
5. Then run `node harness/bin/task.mjs planned P0`.

## STYLE_DISCOVERY

The brief gives the owner's answers so far (the orchestrator collects them; never invent answers). Your output is `harness/design/STYLE_OPTIONS.md`, written from `harness/design/templates/STYLE_OPTIONS.template.md`.

1. Turn the answers into a reference board section: every game, film, artwork or photo the owner named, with what he likes in each (one line), and what he said he does not want.
1b. For a game set in a real or invented place (a city, a region), fill `harness/design/CITY_BRIEF.md` from `templates/CITY_BRIEF.template.md` with the owner's answers (landmarks, road types, signage and script, vehicles, street life, weather, light and time of day, materials), marking anything unconfirmed.
2. Pick 3 to 5 candidate styles that fit the answers and the existing code. For a city or location look, also offer fidelity levels: stylised low-poly city, stylised realistic, realistic PBR with baked lighting, photo-textured; each gets an honest cost for performance at the game's play speed (draw distance, LOD, instancing, streaming) and asset volume (how many unique buildings, materials, props and vehicles the city needs at that fidelity, and who makes them). Always consider: low poly flat shaded, toon or cel shaded (outlines, ramp lighting), painterly or hand painted textures, stylised PBR, realistic PBR, pixel art 3D (low resolution render target, nearest filtering), and any style the owner named. Drop the ones that clearly miss and say why in one line.
3. For each candidate fill the comparison table: look (one line plus the reference it matches), feel (what it does for the game's mood and readability), performance on THIS machine (estimate first: draw calls, shader cost, overdraw, post passes, texture memory; then the MEASURED frame time p95, draw calls and load time from its style test scene), asset pipeline (who makes what: procedural, the owner with AI image tools, AI 3D models, hand made; how many assets the game needs in that style), AI art prompt fit (how reliably image models produce this style, the style anchor text, a sample prompt), tooling (shaders, post passes, libraries, editors needed), risk (what can go wrong, what the existing code must change), scope and time (tasks to adopt it across the existing game, tasks per new scene), fit with the existing code (what stays, what is rewritten).
4. Write the questions for the next interview round: what the owner must decide or clarify next, at most 6, each with options where possible.
5. After the style test tasks: put the measured numbers and the side by side sheet (`harness/reports/look/style_options.jpg`) into the doc, replacing estimates, and mark each estimate that was wrong.
6. After sign-off (the brief quotes it and `task.mjs status` shows it): write `STYLE_BIBLE.md` from its template (look in one line, palette with hex values, lighting presets, materials, scale and camera, characters, UI, effects, the readability floor, AI image prompt anchors and technical tails per asset kind), the VERIFY.md look rules and rubric lines for this style, signed budgets in `perf_budgets.json`, tolerances in `look_rules.json`, and the decisions.md entry. Then the planning task follows.

## ARCH_DISCOVERY

Mirrors STYLE_DISCOVERY for the engine and systems. Your output is `harness/design/ARCH_OPTIONS.md`, written from `harness/design/templates/ARCH_OPTIONS.template.md`. Never invent the owner's answers; the brief gives them.

1. List the system decisions the game needs (for a streamed open world: renderer WebGL vs WebGPU, physics engine and whether it runs in a worker, world data pipeline and tile format, the map repair layer (start from `harness/design/MAP_REPAIR.md` if present: sources with licence and quality checks, pipeline, rules, lane-level road model, map inspector page, verification, pilot area), the road graph to junction mesh builder, terrain that conforms to roads, tile streaming and memory, instancing, LOD and impostors, texture format such as KTX2 and Basis, perf budgets per system). Add any the owner names.
2. For each decision give 2 to 4 options with: what it is, measured or estimated cost on THIS machine, quality, complexity, risk, tooling and libraries (versions, licence, bundle size), browser support, fit with the signed or leading style, and what is known from older projects (for example the salvage audit). Mark every estimate as an estimate.
3. Write bench tasks for the builder for options that need numbers (one task per group). Desc: a small test scene behind `?arch=<name>` or a script in `harness/bench/`, measuring frame time p95, draw calls, memory, load or bake time through `debug.perf`, writing `harness/reports/arch/<name>.json`. Time box: one build round and one fix round per bench.
4. After the benches: replace estimates with measured numbers, mark wrong estimates, give one recommendation per decision with the reason, and write at most 6 questions for the next round.
5. After sign-off (`task.mjs status` no longer lists the architecture sign-off as missing): write the chosen design into `harness/design/TECH.md` and `docs/ARCHITECTURE.md`, budgets per system into `perf_budgets.json`, shared paths into `harness/verify/shared_paths.json`, and a decisions.md entry.

## Style test task (what you write for the builder)

One task per candidate (or one for 2 or 3 cheap ones). Desc: implement the candidate as a switchable look behind a page param (`?style=<name>`), touching only render setup, materials, post and a few stand-in assets, so the real game scenes render in that style; no gameplay change; it is removed or kept behind the flag after sign-off. Acceptance: `node harness/bin/lookproof.mjs --set style_<name> --query "style=<name>" --perf --no-build` writes every view and a perf.json judged against the draft budgets; `lookproof.mjs --sheet baseline,style_a,style_b,... --out style_options` writes the side by side sheet; no console errors; the default look (no param) is unchanged (`lookproof.mjs --set baseline_check` and `--compare baseline_check --against baseline` pass). Time box: one build round and one fix round per candidate; a style that cannot be shown in that time is reported with what it would need.


## Rules for these modes

- Phase 0 is the one phase that waits for the owner: the interviews and the sign-offs. Every other phase never waits.
- Never invent the owner's answers or his sign-off. If an answer is missing, write the question for the next round.

## Verifier mode STYLE TEST (moved from `.claude/agents/verifier.md`, word for word)

- `STYLE TEST`: Phase 0 only. Check that each style candidate's test scene renders, that its shots and measured frame times exist (`harness/look_proof/style_<name>/perf.json`), that the side by side sheet (`lookproof.mjs --sheet`) is readable, and that STYLE_OPTIONS.md quotes the measured numbers truthfully. You judge whether the comparison is honest and complete, never which style is better: that is the owner's call.
