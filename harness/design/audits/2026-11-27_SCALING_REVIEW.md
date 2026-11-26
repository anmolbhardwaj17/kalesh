# Scaling review: will the full game be too heavy? (2026-11-27)

Read-only review. Nothing was run. Every number is from files on disk: `harness/reports/perf/session_2026-11-25_2208` to `session_2026-11-26_2217`, `harness/reports/history/`, `harness/reports/gate/P1-all.json`, `harness/reports/arch/*.json`, `harness/reports/p2436/`, `game/world/tiles/index.json`, `game/world/tiles_frame/index.json`, `harness/verify/perf_budgets.json`, decisions.md and the knowledge files. Projections are estimates and are marked so.

## 1. Verdict

**Yes, unless five things change now.** The size of the map is not the problem. The cost of one busy view is.

- The golden street already uses 8.2 to 9.3 ms p95 of the 10 ms line by day (clean window, 26 Nov), 9.1 to 10.2 at dusk. CPU is the bound in every view: 8.2 to 9.3 ms against the signed CPU total of 7.9 ms.
- That frame still has no far city (P2-012 is todo: nothing is drawn past about 500 m), no anti-aliasing (P2-057 todo), 24 traffic cars, no combat, police or missions. Adding them by their own measured or signed costs gives about 12 to 15 ms p95 in a bazaar view. The fail line is 12.
- Load time grew from 1.1 s (11 Nov) to 7.6 to 9.0 s today with 1 of 82 zones dressed, because the game builds its libraries in script at every boot. On this path the full game boots in an estimated 20 to 35 s.
- Streaming, the tile format, disk size and triangle counts are sound. Driving across the whole map costs the same as driving across the pilot.
- 0 of 82 zones are final, so the recipe can still change cheaply. After 20 zones it cannot.

## 2. Projection

How much is built: PD-01 is 1 of 82 zones, 4 of the 197 zone tiles (2 percent), 0.25 km2 of the 108.6 km2 inside the edge (0.23 percent). The 82 zones cover only 197 of the 2,000 map tiles. The other 90 percent is "between" city that the generator must fill. 74 of the 197 zone tiles are in the pilot.

| Budget | Today, golden street (PD-01) | Today, pilot | Full game on today's path | Basis | Confidence |
|---|---|---|---|---|---|
| Frame p95 (warn 10, fail 12) | Day 8.2 to 9.3 ms, dusk 9.1 to 10.2, night 8.3 to 9.5. GPU cost 6.9 to 8.2 ms | Shells only, 13 Nov: 3.0 to 4.6 ms | 12 to 15 ms in busy bazaar and market views. 9 to 11 ms in open districts | Today plus: far ring 1 to 2 ms (estimate, the 2 km bench city cost 3.5 ms), TAA 1.23 ms (measured), traffic 24 to 60 cars 0.4 to 0.8 ms (row of 56 measured 0.73), people to 300 about 0.5 ms, combat, police, missions 1.5 to 2.5 ms CPU (signed rows) | Medium |
| CPU p95 (signed total 7.9) | 8.2 to 9.3 ms | 0.9 to 1.3 ms (13 Nov) | 10 to 12 ms | Same additions. The split between script, physics and draw lists is not on disk | Medium |
| Draw calls (warn 2,500, fail 3,500) | 1,300 to 1,620 day, 1,866 worst at dusk | 150 to 375 | 2,200 to 2,800 | Far ring 300 to 600, traffic and people about 150, lights and effects | Medium |
| Triangles with shadows (warn 6 M) | 2.2 to 3.9 M | 0.15 to 0.55 M | 4.5 to 6 M | Far ring and 300 people (4.0 M with 300 people in the bench) | Medium |
| Video memory (warn 1,200 MB, fail 2,000) | 752 MB: textures 508, buffers 148 (25 Nov) | 196 MB (13 Nov) | 1.6 to 2.4 GB if every kit and landmark stays loaded from boot. Under 1.2 GB if loaded by district | 8 kits today, about 20 building sets in ZONE_BATCHES.md, 60 MB a kit and a hero in the budgets; Godot has no texture streaming | Low to medium |
| Load time (warn 3 s, fail 10 s) | 7.6 to 9.0 s, 10 to 15 s on a loaded machine (P2-354) | 1.5 s (P1-024), 5.5 s (P2-268) | 20 to 35 s | Boot follows library size, not the view: 8 kits to about 20, landmark recipes from 9 to dozens, props, cars, tree species | Low to medium |
| Teleport (limit 2 s) | n/a | CP 2.48 s, Pragati Maidan 3.3 s, others 0.8 to 1.6 s | 3 to 5 s in dense districts | Ring prepare is CPU bound in script (835k infra kit triangles built at run time) | Medium |
| Disk, tiles (budget 3 GB first release) | 4 tiles, 5.5 MB | 389 tiles, 504 MB, 1.30 MB average, 3.27 MB worst | 1.7 to 2.2 GB tiles, 0.2 to 0.4 GB side files, 0.5 to 1 GB assets: 2.5 to 3.5 GB | Frame set: 2,000 tiles, 834 MB with buildings in only 346. 1,093 tiles have roads. 52 bytes a placement | Medium |
| Bake (budget 30 min full, 60 s one tile) | n/a | 314 s whole (160 s on 12 Nov), one tile 52 s | 40 to 60 min whole. The placement layers pass: about 4.4 hours after any kit change | Frame bake 16 min today with no generated buildings outside the pilot. Layers pass 51 min for 389 tiles, rerun for all tiles when the library hash changes | Medium |
| Streaming at 200 km/h | Not measured with the rich look | 14 Nov, shells only: 0 frames over 33 ms, 22 tiles held | Unknown | Corridor drive at low speed now shows frame max 31.7 to 37 ms; six systems now build meshes in tile prepare | Low |
| Build effort | 1 zone, still in rounds | 0 final | 55 to 110 builder days with batches (ZONE_BATCHES.md) | The owner-signed estimate, to be replaced by PD-02's pace | Low |

## 3. Risks, ranked

**R1. The frame budget is nearly spent before the game is in it.** Evidence: `session_2026-11-26_2217`: 8 of 10 day views between 7.6 and 9.3 ms, all CPU bound. `session_2026-11-25_2354` dusk: 8.8 to 10.2 ms. Per-system lines already over: vegetation 1.17 ms against 0.8 (India Gate), vehicle row 0.73 against 0.4, people 0.92 at dusk against 0.6 (0.51 to 0.59 after cuts), dressing 0.62 against 0.5. The signed CPU table (perf_budgets.json `systems.cpuMs`) allows 5.9 ms of gameplay plus 2 ms of render work. The street alone is past that total with no gameplay. Fix: change 1 and 2 below, then cut to fit.

**R2. No far city.** Evidence: `stream_core.gd` has `register_ring` and nothing calls it. `ring_plan.gd` loads full tiles to 375 m and keeps them to 500 m. Facade modules end at 200 m, small pieces at 120 m. P2-012 (shells, skyline, mesh LODs) is todo. Old Delhi lanes hide this. Flyovers, Kartavya Path, the river bridges, the Ridge and Gurugram will not. Watch Dogs 2 and GTA V read as cities because the horizon is full. Fix: build the two far rings now and put their cost in every zone's cost row.

**R3. Load time grows with content.** Evidence: boot 1.06 s (11 Nov), 4.3 s (P2-096), 5.5 s (P2-268), 7.6 to 9.0 s (26 Nov). `module_library.gd` builds every kit "on the main thread once". Landmarks are code recipes (the Red Fort front is 8 files plus 6 for the buildings inside, the Jain temple 5), props are code, tree crowns are code, infra kits are built from records at tile prepare. Crowd bodies and car packs are baked to files, which is the right pattern; for the rest the only disk cache is the leaf atlas. Fix: bake meshes and materials to resource files offline and load them by district.

**R4. Every look decision so far was made without anti-aliasing.** Evidence: knowledge line P2-436: "the stylised B look runs with no MSAA, FXAA or TAA". The hard shadow filter, the 4096 atlas and the leaf edges were tuned round that. An 8192 atlas costs 2.2 to 5 ms and still does not hide the steps. P2-057 and P2-478 are todo. Fix: choose AA and upscaling now. A temporal upscaler can pay for itself by rendering fewer pixels.

**R5. Video memory has no streaming.** Evidence: 752 MB at the perf baseline with 8 kits, against 196 MB two weeks ago. The budget target is an M2 Pro with 16 GB. On a plain M2 with 8 GB of shared memory, 1.5 GB of video memory plus the game plus macOS will swap. Fix: load kit, landmark and room textures by district ring; state the minimum machine to the owner in plain words.

**R6. Streaming at speed is unproven with real content.** Evidence: the last `stream_200` and `stream_140` numbers are from the P1 gate (14 Nov, 264 draw calls). Since then buildings, folded rooms, shell cuts, dressing, plots, vegetation, landmarks and infra build in `prepare` and attach under the same 1 ms cap. Corridor drives show single frames of 31.7 to 37 ms and one of 161 ms on a walk (loaded machine). Fix: rerun the two scenarios through PD-01 at 140 km/h in a quiet window; move mesh building to the bake.

**R7. Bake passes that redo the whole map.** Evidence: knowledge line P2-348: a kit change changes the module library hash and the layers pass reruns for every tile (51 min for 389 tiles). The pilot bake doubled in two weeks (repair 57 to 121 s, mesh 23 to 56 s, terrain 22 to 50 s). Fix: hash per kit and per tile so only touched tiles rerun.

**R8. Life is authored by hand per zone.** Evidence: walkers follow hand-drawn footpath strips per zone (`game/data/people/`), traffic runs per zone or as a ring of 24 (`traffic.gd` POOL 24, FAR_M 150), people cap 300. The lane graph and `life` points are in the tile format but `nav` and `life` are still null. A busy Delhi arterial needs 50 to 80 vehicles in view with cheap far ones. Fix: drive traffic and walkers from the baked lane graph everywhere, with a far level that is one MultiMesh and no script per agent.

**R9. The repo is 2.0 GB after 16 days.** Evidence: `du -sh .git`. Binary test tiles changed 20 to 25 times each, per-tile layer JSON 17 times. Fix: stop committing generated binaries (rebuild them from a hash) or move them to Git LFS.

**R10. Precision at the map edge.** Evidence: TECH.md: the airport fence is 486 m past the 8,192 m rule until the origin moves; P7-002 is todo. Measured jitter is 0.7 to 1.1 mm, so this is small. Fix: move the origin by whole tiles to (-2000, 1250) before far zones store positions.

**R11. Code packed against the size limit.** Evidence: 10 game files sit at 598 to 600 lines (traffic.gd, street_lamps.gd, landmarks.gd, plot_dress.gd, world_stream.gd and more). `stylised_b.gd` is 1,644 lines on the exception list. `surface_b.gdshaderinc` is 1,758 lines with 22 changes and no limit applies to shaders; one loop in it pushed the first Metal compile past the 10 s watchdog. This is not the old tileManager, since jobs are split by file. But files are being split by line count, and each landmark is a hand-written program. Fix: a size rule for shaders, landmarks as data plus a shared part kit.

## 4. Change now

Top 5 first. "Cost" is builder tasks.

| # | Change | Cost | What it buys |
|---|---|---|---|
| **1** | **A worst-case frame scenario and a CPU split.** One scenario at the golden street with a stand-in far ring, 60 traffic cars, 300 people, 16 physics cars and AA on. Report CPU by system (script, physics, draw lists) from `frame_probe.gd`. Rerun `stream_200` and `stream_140` through PD-01 | 1 to 2 | The real number behind this report's estimate, before 81 zones copy the recipe. Shows which script loops to cut or move to servers |
| **2** | **Build the far rings now (P2-012).** Merged shell per 125 m cell from 200 to 900 m, one skyline mesh per 1 km cell, baked offline. Add their cost to the zone cost row | 3 to 4 | The city reads as a city from any high or open view. Every later zone is budgeted with the horizon in the frame |
| **3** | **Bake the libraries, load by district.** Kit modules, props, crowns, landmark parts and infra kits written as mesh resources by a headless build, keyed by hash. Kit and landmark textures loaded when their district enters the far ring | 4 to 6 | Boot back under 3 s and flat as content grows. Teleport under 2 s. Video memory under 1.2 GB. Tile prepare becomes a read |
| **4** | **Choose anti-aliasing and upscaling now (P2-057, P2-478).** Measure MetalFX temporal and FSR 2 at 0.67 to 0.77 render scale against TAA and FXAA at the golden street | 1 to 2 | Soft leaf, wire and shadow edges, and possibly 2 to 3 ms of GPU back. Look sign-offs made after this stay valid |
| **5** | **Incremental passes and a lean repo.** Hash the layers pass per kit and tile. Keep generated tiles and layer files out of git or in LFS | 2 to 3 | A kit tweak costs minutes, not 4 hours, at full map size. Clones and PRs stay fast |
| 6 | Traffic and walkers from the baked lane graph everywhere, with a far MultiMesh level | 4 to 6 | Watch Dogs street density in every district without hand-drawn zones |
| 7 | Cut alpha fill in near vegetation (fewer, larger near cards; hedge clumps) | 1 | The 1.17 ms India Gate line under 0.8 ms |
| 8 | Hold the player car to a budget in city views (264k triangles today against 40k in the design) and fix the 0.73 ms row | 1 | Room for 60 cars |
| 9 | Move the world origin by whole tiles (P7-002) | 1 | No far zone data has to be rewritten later |
| 10 | Try occlusion culling again in Old Delhi once the far ring exists; try Godot's separate render thread | 1 | Up to 1.75 ms measured in lanes without LOD; CPU headroom |
| 11 | Zstd on tile files; shader size rule; landmarks as data | 2 | Disk under 2 GB; compile time and code growth held |

## 5. How shipped open-world games do it, and where Kalesh stands

| Technique | Godot 4.7 | Kalesh today |
|---|---|---|
| HLOD and far proxies | Visibility ranges, automatic mesh LOD. No impostor baker | Ranges used for modules, props, trees, landmarks. Far rings not built |
| Texture streaming | Not available | Everything loaded at boot. Needs loading by district |
| GPU-driven or occlusion culling | CPU occlusion culling only | Off by a measured choice (saves 0.2 ms, costs 0.4 with LOD) |
| Baked lighting | LightmapGI, reflection probes | Vertex AO in tiles, probes at hero places, SSAO, no real-time GI. Right for a moving sun |
| Crowd and traffic LOD | MultiMesh, shader skinning by hand | Crowd skinned in the shader from bone textures: the right method. Traffic on rails, 16 physics cars. No far traffic level |
| Temporal AA and upscaling | TAA, FXAA, MSAA, FSR 1 and 2, MetalFX | None on |
| Shader precompile | Ubershaders since 4.4 | In use by default; first Metal compile still near the watchdog |

## 6. Fine as it is

- **Streaming core.** One job per file, worker reads, 1 ms attach cap, collider chunks, 40 tile and 96 MB caps. 14 to 22 tiles are live anywhere on the map, so map size never reaches the frame.
- **Tile format and coordinates.** KTL1 with tile-relative vertices, one world grid, no mirroring, magnitude checks. 1.30 MB a tile fits the 1.5 MB budget.
- **Deterministic bake with a hash, and one-tile rebakes in 52 s.**
- **Instancing.** MultiMesh per cell with tint and wear in custom data. 7,584 module instances draw as 252 MultiMeshes at India Gate.
- **Triangles.** 2.2 to 3.9 M of 6 M. Geometry is not the bound.
- **Lights.** A pool of 24 lamp lights, 14 at once, pools as decals, small dressing casts no shadow past 30 m.
- **Physics and vehicles.** Jolt at 0.74 ms, 0.018 to 0.035 ms a car, exact replays.
- **Measurement discipline.** The ballast method, quiet windows and signed budgets are why this review could be written from files.
- **Disk.** The full map lands near the 3 GB budget without any change.
