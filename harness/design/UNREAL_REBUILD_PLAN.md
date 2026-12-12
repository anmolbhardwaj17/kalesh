# Unreal rebuild plan (RP-203)

Written by the planner on 2026-12-12 for the owner direction of the same day. Source: decisions.md "2026-12-12: Switch the engine from Godot to Unreal (Anmol)" and the mode line UNREAL REBUILD.

## The owner's words

1. "becasue i feel it has better atmosphere and and feel and a lot of readymade assets to use, so development will be quicker in those terms"
2. "bro but wait someone will play this on windows as well right? so not a problem in that terms, also a lot can be copied, for others we have bldner baking and all so we can make those on our own"
3. He chose "Switch to Unreal now" over a one-day test and over staying on Godot.
4. "but this time we'll learn from our mistakes we'll build in unreal how unrela engine developers make games, a lot of the movement and environment peices we can just get for free onlone, rest the boards and all we ahve those in our system anyways we can use them in unreal and lifes good,good thing is cars and all, we can have all those from assets already there in unreal marketplace, then laster we'll try to refine those for india, but lets build the game first"
5. "Also we'll have a different repo for it so godot progress isnt lost and it will be a seprate thing where we'll take pieces from godot, like i feel maps is all set, we have to just copy that"

The spirit: build the way Unreal studios build. Engine systems and free or marketplace packs first (movement, animation, vehicles, environment). Carry over what we own (the map, signboards, Blender assets, design, text). India refinement later. The game first.

## Where things live

- **New game repo:** `anmolbhardwaj17/kalesh-unreal`, private, at `/Users/apple/Desktop/code/kalesh-unreal` (created by the owner 2026-12-12, one README commit). Every Unreal task is added to that repo's own backlog once its harness exists (task U0-01). None is added here.
- **This repo** (`kalesh`, Godot, public) stays as it is: the source of pieces. Its lanes are paused, its backlog is parked, not skipped (DEFERRED.md row "Godot game lanes paused"). It is read, never built on, by the new repo's agents.
- **Engine:** Unreal Engine 5.8 at `/Users/Shared/Epic Games/UE_5.8` (UnrealEditor-Cmd, UnrealBuildTool, the Python, Remote Control, Mass, ZoneGraph, Chaos Vehicles, Chaos Modular Vehicle examples, PoseSearch and Motion Warping plugins are on disk). Xcode 27.2 is installed. The `FeaturePacks` folder is empty: the Third Person and Vehicle templates are not installed.

### Layout of the new repo (proposal, fixed by U0-02)

| Folder | What |
|---|---|
| `harness/` | The carried harness (task.mjs, dashboard, refine register, rules, briefs, PR flow), fresh state, the design docs |
| `unreal/Kalesh/` | `Kalesh.uproject`, `Source/` (C++ game module), `Plugins/KaleshDebug` (the hook server), `Config/*.ini` (text), `Content/` (only assets made by hand or by import scripts) |
| `tools/bake/` | The bake, copied from here with its tests; frozen as signed, changed only to add the Unreal export |
| `tools/export/` | KTL1 tiles to Unreal import files (U1-01) |
| `tools/ue/` | Node wrappers for build, test, run and shots; Python editor scripts (importer, level builder) run by UnrealEditor-Cmd |
| `data/` | Pinned map sources and baked tiles, gitignored as here, copied on disk with a hash manifest |
| `data/game/` | Text data the game reads: lines, barks, ui.csv, hud.json, wanted.json, combat.json, missions |

## What to copy from here, and how

| Piece | How | Notes |
|---|---|---|
| Map: baked tiles (`game/world/tiles` 525 MB, `tiles_frame` 827 MB, `tiles_city` 247 MB) and their hashes | rsync on disk into `data/tiles/`, checked against `tiles.hash` and `tiles_frame.hash`; never in git | The owner: "maps is all set, we have to just copy that". The tiles are the map; Unreal gets them through the export (U1-01), not a new map |
| Map: pinned sources (`data/frame`, `data/pilot`, `data/pilot_centre`) and `harness/data/districts*`, overrides, repair files | rsync on disk plus the JSON in git | Only needed to rebake; the export reads the tiles |
| The bake (`tools/bake/`, `tools/geo`, tests) | git copy, tests run there | Keep R-STITCH, purity and the invariants; add an export stage only |
| Design: GAME.md, STORY*.md, STYLE_BIBLE.md, HUD.md, HUD_GTA6_REFERENCE.md and `hud_mockups/`, GAMEPLAY_TRACK.md, TRAFFIC_FOUNDATION.md, VEHICLE_PLATFORM.md, OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md, FIDELITY_BAR.md, VERIFY.md, DEFERRED.md, the `map/` folder, milestones.json, rules.json, accept_templates.json | git copy | Engine lines edited there (U0-02); owner rules keep their words and dates |
| Lessons | git copy of `harness/state/knowledge.md` and `knowledge/*.md` into `knowledge/godot_lessons/`, read only | Numbers and designs (traffic ledger, wanted, combat, HUD) carry over; code does not |
| Harness: task.mjs, lib.mjs, statestore.mjs, brief_lib.mjs, refine_lib.mjs, rules*, accept*, triage, promises, notice, keepshot, heavylock, procs, dashboard, assets.mjs and their tests | git copy (U0-01) | These have almost no Godot ties (task.mjs 1 mention, dashboard 3) |
| Harness: verify.mjs, shoot.mjs, mergecheck.mjs, godot*.mjs | rewritten for Unreal (U0-08) | Same commands and report shapes, a new driver underneath |
| Text data: `game/data/lines/*.json`, barks, givers, `translations/`, hud.json, hud_hints.json, wanted.json, combat.json, map_places.json, spawn_pins.json, credits.json | git copy into `data/game/` | Read at runtime as JSON or imported as DataTables by script |
| Blender assets and the Blender bake (`tools/assets/*blender*`, recipes, the baked GLBs) | git copy of scripts; GLBs through Unreal Interchange | The Blender lane stays paused (owner 2026-12-11) until he restarts it |
| Signboards and boards (`public/assets`, `game/assets/library`, `decals`, `trims`) | copied as textures, imported by script | Owner: "the boards and all we ahve those in our system" |
| Film engine `cutroom/` | git copy of the engine neutral core; a new Unreal capture adapter later (Movie Render Queue) | Film lane paused until phase U3 |
| `.claude/agents/*.md` | rewritten for Unreal (U0-11) | builder 5, art-reviewer 3, art-director 3, content-writer 2, planner 2, verifier 2, look-judge 2 Godot mentions |

Not copied: `game/` code (about 720 tasks of GDScript), `dist/`, Godot benches, the Godot shaders.

## How we build this time (lessons kept)

- **One coordinate frame.** Our map frame: metres, +X east, -Z north, +Y up. Unreal: centimetres, left-handed, Z up. One transform only: UE X = 100 x, UE Y = 100 z, UE Z = 100 y. North is -Y in Unreal. No negative scale on any actor, ever; a test scans every level.
- **Levels from data.** The map is built by the importer from our tiles, never placed by hand. A level is a build output: rebuilt by one command, not committed except its small root.
- **Text first.** Game code in C++ (systems) with Blueprints only for asset glue; editor work as Python scripts; config ini, data JSON. A change an agent cannot diff is the exception and is named in the PR.
- **Engine systems before our own.** Chaos Vehicles for driving, Character Movement and Enhanced Input for walking, PoseSearch motion matching where licensed, Mass and ZoneGraph for traffic and crowds (City Sample's ideas), World Partition for streaming. Our own code only where none fits, and only after the engine one is measured.
- **Checks run unattended and hidden.** No window on the owner's screen. One heavy Unreal run at a time on this 16 GB Mac (the heavy lock gets one slot for Unreal).
- **The flow stays.** FOUNDATION FIRST, BUILD FAST: the merge bar, one round, refine rows for leftovers, the window every 4 days or 12 merges. One PR per task.

## Phases (new repo)

| Phase | Goal | New to play at the end |
|---|---|---|
| U0 Foundation | Harness in the new repo; Unreal builds, tests, runs and shoots unattended on this Mac; the hook contract; the git and licence rules | Nothing to play: an exception agreed in the plan, as Phase 0 was. The owner sees a headless shot of a test scene and the dashboard of the new repo |
| U1 First drive | The pilot (the golden corridor and the Chandni Chowk to Daryaganj stretch) imported from our tiles; a walking character and a drivable car | Walk from the Red Fort crossing into Chandni Chowk, get in a car, drive to Daryaganj on our real roads (play route U1-06) |
| U2 The city and the HUD | Every tile of the composite map (108.6 km2) imported by one command and streamed by World Partition; the GTA VI style HUD, minimap and compass; fly menu | Drive Kashmere Gate to Cyber City with the minimap and the HUD |
| U3 Life | Traffic on our lane graph with signals (Mass and ZoneGraph first), people walking and parting, the sound base, vehicles with horn and damage | Drive through traffic that stops at signals, walk through a crowd in Chandni Chowk |
| U4 Action | Melee, pistol, one thrown item, wanted 1 to 3 with barricades at real junctions, busted and wasted, the save with three characters, the mission system with checkpoints and instant retry | The proof mission T01 (GAME.md, old P3 exit) from start to pass |
| U5 First playable slice | M01 to M04 beat by beat from milestones.json, with their play scripts; the first Windows build | The four missions in order from a new save |
| U6 City kits | Environment packs plus our Blender kits and signboards replace the blockout, district by district; India refinement; the film adapter | A district at the common bar from the car, the air and on foot at 10 m |

After U6 the acts (old P5 to P14) are planned again from GAME.md, one phase at a time.

## First tasks (U0 and U1), for the new repo's backlog

Each is one builder run, at most 3 own acceptance lines. Agent builder, Opus, unless noted. Every line prints its numbers in the report.

| Id | Title | Acceptance |
|---|---|---|
| U0-01 | Harness carried into kalesh-unreal: task.mjs, dashboard, refine, rules, briefs, PR flow, fresh state | 1. `node harness/bin/task.mjs status` in the new repo prints phase U0 and 0 inbox. 2. The carried tests pass there (count printed). 3. `grep -ril godot harness/bin` lists only files on a named retire list |
| U0-02 | Design docs, rules and the project rules for the new repo | 1. The docs in the copy table are present, with every engine line changed and the owner rules unchanged (a diff of rule lines shows 0 lost). 2. A new CLAUDE.md for the new repo with the modes carried and the repo layout above. 3. A TECH.md draft for Unreal that names each open choice and the U0 task that settles it |
| U0-03 | Unattended build and test: a C++ project made and built from the command line, Automation tests headless | 1. `node tools/ue/build.mjs` builds the editor target from clean with exit 0 (minutes printed). 2. `node tools/ue/test.mjs` runs one passing and one failing Automation test with -nullrhi -unattended and reports both right (exit codes). 3. No window is shown during either run (macOS window list checked during the run) |
| U0-04 | Hidden screenshot: a frame of a test scene rendered without a window on the owner's screen | 1. A 1600 px PNG of a test map with a red cube at a known place, the cube found at its pixel box by a check. 2. The macOS window list during the run shows no on-screen Unreal window (offscreen or hidden; the method is written in TECH.md). 3. Time to first frame printed with the machine load |
| U0-05 | Git rules for Unreal: ignores, Git LFS for .uasset and .umap, the 50 MB guard, generated levels out of git | 1. A pre-commit guard refuses a 51 MB file and a generated level in a scratch repo (test). 2. `git lfs ls-files` shows a test .uasset; Binaries, Intermediate, Saved and DerivedDataCache are ignored (test). 3. The rule is written in TECH.md with the LFS quota in use printed |
| U0-06 | Hook contract in Unreal: the KaleshDebug plugin serves state, commands, input and shots on localhost | 1. `harness/bin/ueclient.mjs state` returns the player position in our map frame (metres) from a running game. 2. An input-only scenario moves the pawn forward 5 to 15 m by injected key presses alone. 3. The plugin is absent from a Shipping build (build check); GAME_HOOKS.md has the Unreal edition |
| U0-07 | One coordinate frame, in Node and C++, with the landmark test | 1. The Lahori Gate pin lands east of the Chandni Chowk pin and north of Daryaganj in Unreal (test on placed actors). 2. The transform test proves determinant +1 in our frame and no axis flip or negative scale (a scan of the level finds 0). 3. North is up on a top-down shot of the test level |
| U0-08 | verify and check:merge for Unreal over ueclient, with the boot smoke and one heavy slot | 1. `npm run check:merge` is green on a trivial change (minutes printed). 2. The boot smoke fails when a test error is logged and passes when not. 3. Two check:merge runs started together run one at a time (the heavy lock log shows it) |
| U0-09 | Licence register for packs: every folder of Content/Vendor has a row, a credit and a use check | 1. The check fails on a pack folder with no row (test). 2. The register lists the U1 packs with source, licence, "may ship in a free game" and "Unreal only" fields. 3. A dashboard notice asks the owner for the Fab adds the register marks as his (see "Needs Anmol") |
| U0-10 | The new repo's agent files: builder, verifier, planner, look-judge, art-director, art-reviewer, content-writer for Unreal (agent planner) | 1. `grep -ci godot .claude/agents/*.md` is 0 except the lessons pointer. 2. Each names the Unreal tools (build, test, ueclient, shots) and the one heavy slot. 3. `briefcheck.mjs` passes a brief for U0-03 |
| U1-01 | Map export: KTL1 tiles to glTF meshes plus a JSON sidecar, proven on the densest golden corridor tile | 1. The export of the pilot tiles keeps every vertex and triangle of the KTL1 decode (round trip test, counts printed). 2. Placements, lanes, spawn and landmark pins in the sidecar match the tile header counts (test). 3. Densest tile time and size printed with the load |
| U1-02 | Importer: a Python script builds a World Partition level of the pilot from the export, one command | 1. One command builds the level, tiles imported printed, and a rerun changes no asset (hash test). 2. A player-height shot of the golden corridor view `pd01_market_fp_n` shows the roads and building blocks where the Godot shot has them (side by side read). 3. Road surfaces sit within 5 cm of the lane heights at 200 sampled points (ray test) |
| U1-03 | On foot: a third-person character with Enhanced Input and the GAME.md movement feel numbers | 1. An input-only scenario walks 50 m along the Chandni Chowk footpath with no fall or stick. 2. Walk, jog and sprint speeds and the camera distance match GAME.md "Movement and camera feel" within 10 percent (printed). 3. A shot at 10 m shows the character grounded with no foot slide a player notices |
| U1-04 | A car to drive: a Chaos vehicle tuned to the GAME.md ordinary car, with enter and exit | 1. An input-only scenario measures 0 to 100 km/h in 10 to 12 s, top speed 135 to 145 km/h and 100 to 0 in 38 to 45 m. 2. Enter and exit by key in a scenario, the character in the seat. 3. All four wheels on the road in a driving shot on the pilot |
| U1-05 | New to play: walk from the Red Fort crossing into Chandni Chowk, take the car, drive to Daryaganj | 1. Route scenario `u1_first_drive` passes with real inputs only (time printed). 2. Car seat, air and 10 m shots along the route read by an independent reader, faults as refine rows. 3. Frame time and memory of the route printed with the load (judged in the window) |

U2 is planned when U1 closes. Its first tasks: the export and import of every tile in one bake (map scale, rollout), the World Partition cost on the Mac, the HUD to the owner's GTA VI images.

## What happens to the Godot backlog (this repo)

Nothing is skipped or rewritten. On 2026-12-12 the open work stands at 431 tasks, all parked:

| Group | Open | State |
|---|---|---|
| P2 golden street, world, gameplay, film, Blender, CP trial | 169 (157 todo, 8 partial, 4 doing) | Parked. P2-1192, P2-1170 and P2-497 stay on their pushed branches, not verified. P2-1010 stays parked on its branch as before |
| P2X (parked during the golden street finish) | 191 (160 todo, 31 partial) | Parked |
| P3 to P14 | 71 todo | Parked; their designs are planned again in the new repo from GAME.md |

The new repo's planner reads these titles and the knowledge files as a source of designs and numbers. If the owner ever goes back to Godot, the lanes restart from these branches.

## Needs Anmol (dashboard notices, never blocking)

1. **The Game Animation Sample rule.** decisions.md line 947 lists "Unreal Game Animation Sample: never (owner rule)", set while we were on Godot, where Epic content cannot be used. On Unreal it would give motion matching and hundreds of moves for free. Only he can lift it. Until he answers, the character uses the engine mannequin with UAL (CC0) and Mixamo moves.
2. **Fab and Epic sign-in.** Adding free or paid Fab packs to the project goes through his Epic account (the Launcher or the Fab plugin). The register (U0-09) lists each pack; he clicks add once. Until then: engine plugins and examples (Chaos Modular Vehicle examples), CC0 packs, our Blender assets.
3. **Templates and Feature Packs.** Optional: tick that install option for UE 5.8 in the Launcher (the folder is empty now). It brings the Third Person and Vehicle templates. Not needed for U0.
4. **Purchases.** Any paid pack or a Git LFS data pack, if the quota runs out. Asked with the price, never assumed.
5. **Windows builds.** Unreal does not build a Windows game on a Mac. The first Windows build (U5) needs a Windows PC or a paid cloud runner. Mac builds carry the playtests until then.

## Risks

1. **Hidden runs on the Mac.** -nullrhi covers tests, but a shot needs a GPU frame. If offscreen rendering does not work on macOS, the fallback is a small window placed off screen, then a second macOS user session. U0-04 decides before any game task.
2. **Memory and time.** The editor takes several GB; the first shader compile can take hours; 16 GB allows one heavy Unreal run at a time. Builders get one Unreal slot, not two.
3. **Look on Mac versus Windows.** Lumen runs in software mode on this Mac; Windows players may see more. Shots judged here are the floor, not the ceiling.
4. **Binary review.** .uasset changes cannot be read in a PR. Kept small by levels from data, systems in C++, editor work in Python; each binary change is named in the PR.
5. **Licences.** Epic's own content (City Sample, Game Animation Sample, Lyra) may be used only in Unreal projects; Fab Standard packs may ship but not be resold as files. Each pack gets a register row and a credit before it lands.
6. **Map scale.** 108.6 km2 at 250 m tiles is about 1,700 cells; import time, World Partition cell size and HLODs need measuring in U2, rollout as one bake.
7. **Two repos drifting.** The bake is copied and frozen. Map fixes, if any, are made in the new repo only, from then on; this repo's bake stays as signed.
8. **Rebuild size.** About 720 Godot tasks are not code we keep. The plan reaches something to drive in U1 by leaning on engine systems; traffic and combat start from Mass, ZoneGraph and the engine's movement, not from our Godot designs.
