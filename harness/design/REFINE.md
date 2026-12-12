# Refine register

Written by `node harness/bin/task.mjs` from `harness/state/refine.json` (P2-1078). Do not edit this page by hand: every `task.mjs done --refine`, `refine add`, `refine close` and `refine page` writes it again. Flow reset: `harness/design/audits/2026-12-09_FLOW_RESET.md` 3.2.

Rows: 379 (open 330, closed 49). Open by sev: car 36, 10m 83, 3m 48, perf 29, check 134.

## How to use it

- One row per fault. No follow-up tasks. Add: `task.mjs done <id> --summary "..." --refine "sev|system|where|what"` (repeat the flag), or `task.mjs refine add "sev|system|where|what" --source owner --msg <inbox id>`. Close: `task.mjs refine close R-n --by <task id>`.
- **sev**: `car` (seen from a car at speed), `10m` (on foot at 10 m), `3m` (hero bar only), `perf` (a cost line, judged only in the window), `check` (a check or tool is wrong, the player sees nothing). A crash, a console error or a feature that does not do its job is never a row: it fails the task or is a priority 1 bug.
- **source**: `owner` (his note, with the inbox id), `self` (builder, orchestrator, district check), `reader` (look-dev reader), `window` (the window run).
- **Refine pass**: one task per system, up to 5 rows, sorted car, 10m, 3m (`task.mjs refine list --system <s>`). After each world milestone and after each owner playtest.
- **Class fix**: two open rows of one class in one system get one fix in the shared system with a test that fails on any instance (`task.mjs refine classes`).
- `3m` rows wait for that area's refinement. `perf` rows wait for the window.

## Class fix due

None: no system has 2 open rows of one class.

## Open rows by system

- hud: 52 (10m 33, 3m 10, perf 1, check 8)
- traffic: 45 (car 9, 10m 2, 3m 1, perf 9, check 24)
- missions: 16 (car 2, 10m 3, 3m 4, check 7)
- film: 14 (10m 5, 3m 1, check 8)
- harness: 11 (check 11)
- cutroom: 8 (check 8)
- map screen: 8 (10m 6, check 2)
- police: 8 (10m 3, perf 1, check 4)
- props: 8 (10m 2, 3m 4, check 2)
- combat: 7 (10m 1, 3m 2, check 4)
- vehicles: 7 (car 3, 10m 1, 3m 2, check 1)
- minimap: 6 (car 3, 10m 2, 3m 1)
- combat anim: 5 (10m 3, 3m 2)
- passengers: 5 (10m 2, 3m 2, check 1)
- verify: 5 (perf 1, check 4)
- camera: 4 (car 1, 10m 3)
- film beat map: 4 (check 4)
- gps: 4 (car 2, 10m 1, perf 1)
- plot_barricade: 4 (3m 4)
- save: 4 (car 1, check 3)
- streaming: 4 (perf 3, check 1)
- wall_railing: 4 (10m 1, 3m 3)
- backdrop band: 3 (car 2, perf 1)
- bake: 3 (check 3)
- boot: 3 (perf 2, check 1)
- cutroom assembly: 3 (check 3)
- film board: 3 (check 3)
- film music: 3 (check 3)
- people ring: 3 (10m 2, perf 1)
- traffic ring: 3 (car 1, perf 2)
- ai/car_riders: 2 (perf 2)
- bake roads: 2 (check 2)
- cc_median_fence: 2 (10m 1, 3m 1)
- film finish: 2 (check 2)
- film sound: 2 (check 2)
- film text: 2 (10m 2)
- film titles: 2 (check 2)
- frame landmarks: 2 (car 2)
- givers: 2 (10m 1, check 1)
- golden traffic: 2 (perf 1, check 1)
- input: 2 (check 2)
- road_bollard: 2 (10m 1, check 1)
- world/lanes: 2 (car 1, check 1)
- audio requests: 1 (check 1)
- bake lane graph: 1 (check 1)
- cards: 1 (car 1)
- characters: 1 (3m 1)
- combat bodies: 1 (10m 1)
- content: 1 (check 1)
- CP kit: 1 (10m 1)
- debug: 1 (check 1)
- economy: 1 (10m 1)
- far city: 1 (perf 1)
- far ring: 1 (car 1)
- far_ring_edge check: 1 (check 1)
- film end card: 1 (3m 1)
- ground bench: 1 (3m 1)
- harness task tool: 1 (check 1)
- intake spec (Blender): 1 (check 1)
- K4 kit: 1 (check 1)
- kit recipe: 1 (car 1)
- lamps (Blender): 1 (3m 1)
- lanes: 1 (perf 1)
- lines: 1 (3m 1)
- lookdev: 1 (check 1)
- missions/chaser: 1 (perf 1)
- old city fronts (Blender): 1 (3m 1)
- people: hair: 1 (3m 1)
- people: kurta: 1 (3m 1)
- placement: 1 (check 1)
- proof props (Blender): 1 (3m 1)
- rail infra: 1 (car 1)
- render: 1 (check 1)
- route guidance: 1 (car 1)
- signals and signs (Blender): 1 (10m 1)
- skyline marks: 1 (car 1)
- skyline rim: 1 (car 1)
- story: 1 (3m 1)
- tests: 1 (check 1)
- traffic_cone: 1 (3m 1)
- ui: 1 (10m 1)
- verify smoke: 1 (check 1)
- wanted HUD: 1 (10m 1)
- wires (Blender): 1 (10m 1)
- world: 1 (perf 1)
- world lanes: 1 (car 1)
- world registry: 1 (check 1)
- world/ai: 1 (check 1)
- world/props: 1 (car 1)
- Yamuna: 1 (10m 1)

## Open rows (330)

| Id | Date | Source | System | Class | Sev | Where | What | From |
|---|---|---|---|---|---|---|---|---|
| R-001 | 12-08 | self | traffic ring | overlap | car | traffic_ring_ito, t 74.2 | A two-wheeler cuts into a 45 degree junction path 1.1 m ahead of another (0.17 m apart). Fifth overlap of this class. Class fix: task W1 | P2-1016, P2-1059 |
| R-002 | 12-08 | self | traffic ring | cost | perf | frame Ring Road | Live ring tick 1.70 to 1.75 ms, up from 1.38 | P2-1016 |
| R-003 | 12-04 | self | golden traffic | cost | perf | golden_pd01_life | Traffic tick 1.305 ms on main against the 1.0 line, loaded run | P2-1014 |
| R-004 | 12-03 | self | golden traffic | flake | check | golden_pd01_life | Under load: a cycle rickshaw stood at s5614.2:1 until taken out; pd01_market_fp_n median 7 vehicles (want 8 to 20). Rerun in window 1 | P2-942 |
| R-005 | 12-08 | self | people ring | density | 10m | Laxmi Nagar, day | Median 4 to 6 walkers in view against 6 | P2-960, P2-1061 |
| R-006 | 12-08 | self | people ring | support | 10m | people ring sites | 2 walkers stand on a thin raised collider | P2-960 |
| R-007 | 12-08 | self | people ring | cost | perf | people ring | Strips are not streamed in and out of one live ring | P2-1061 |
| R-009 | 12-08 | self | kit recipe | plain face | car | air views | Party walls and backs stay plain grey from the air | P2-1063 |
| R-010 | 12-09 | self | rail infra | stray part | car | k4_colony_road, frame tile -12_11 | The low "cables" are most likely the RAIL-BG track crossing the road (kit_rail.gd): rails step 233.03 to 232.42 m at the crossing and no ballast shows beside the road. Not checked with infra off | P2-1063 |
| R-011 | 12-09 | self | streaming | cost | perf | stream_far_200 | Whole-step p99 0.873 ms with pieces, 0.862 without, against 0.85 (load about 5, heavy swap); held by vegetation dispose, plot_dress, dressing and lanes overruns. Pieces now 0 over budget. Judge in the window | P2-1063, P2-1026 |
| R-012 | 12-04 | self | far city | cost | perf | city_lod_140 | p95 9.6 to 10.2 ms on the pilot-era 10 ms line; triangle cut 0.847 to 0.850 against 0.85. The line is the owner's call (notice N55) | P2-692, P2-621 |
| R-013 | 12-08 | self | boot | cost | perf | first verify --quick of a fresh snapshot | Every load under 9 s not shown; the far city adds 0.2 to 0.66 s. Boot swings with memory (10 to 11 GB swap), judge a warm boot | P2-1029, 1036, 1027 |
| R-014 | 12-04 | self | boot | flake | check | boot, material_audit | Rare stall: the landmarks lap hits its 20 s limit; "landmark builds stood still at 17 for 60 s" under load. Rerun in window 1 | P2-1025, P2-1005 |
| R-015 | 12-08 | self | backdrop band | tone | car | exit_x3, exit_x4, edge_civil_lines, edge_east_bund | A darker band at dawn and golden hour at the map end; field strips weak from the car; east_bund and exit_x4 still plain | P2-1033, P2-1049 |
| R-016 | 12-08 | self | far ring | horizon | car | night and dusk | The horizon line is back at night (fog fades out), soft at dusk; fort haze and city haze differ | P2-688, P2-1057 |
| R-017 | 12-08 | self | far_ring_edge check | false count | check | exit_x3 car, edge_ring_rail | The check counts sky specks where a ray hits solid geometry (14 px). Suspect the anti-aliasing history or the stand-in material. Keep the count out of any pass line until the cause is named with an A/B | P2-1035, P2-1048 |
| R-018 | 12-08 | self | backdrop band | night lights | car | past the toll, car seat | Highway lights past the toll show from 30 m up, not from the car seat | P2-1023 |
| R-019 | 12-08 | self | backdrop band | cost | perf | edge_east_bund, exit_x1 | Band blocks about 0.4 ms against 0.35 (accepted 12-08); rim, river and frame_marks cost never judged quiet | P2-1028, P2-1053 |
| R-020 | 12-08 | self | Yamuna | hole | 10m | near exit_x4 | 45 bank skirt vertices over frame ground holes near the map edge | P2-1051 |
| R-021 | 12-04 | owner | skyline marks | landmark look | car | Barapullah view | Lotus Temple: petals read as a bud, the podium a plain drum, hidden by the band wall. Waits for a sourced model (request model_lotus_temple_skyline). Owner 12-04: "bro wtf is this lotus temple" | P2-1032, P2-1037 |
| R-022 | 12-08 | self | frame landmarks | sight line | car | Aurobindo Marg, NH-48 | Qutub Minar and Cyber City are hidden from their road views by masses and trees | P2-1043, P2-1044 |
| R-023 | 12-08 | self | frame landmarks | missing | car | frame | Not built: Safdarjung's Tomb, the Lodhi tombs, Malcha Mahal, the Lal Kot walls, Shiv Murti, the Hanuman statue, the T3 tower pick, the Humayun charbagh walks, Chhatarpur height. No stone wear on the frame marks | P2-476, 558, 1046, 1053 |
| R-024 | 12-04 | self | skyline rim | missing | car | Ghazipur | Landfill birds and smoke left out (parked by the owner 12-04, DEFERRED.md) | P2-1023 |
| R-025 | 12-08 | reader | wires (Blender) | shape | 10m | Paharganj Main Bazar strip | The wire mass reads as a combed curtain: even sag, drops on one side. electric_pole and kit_cables stay code blockout. Transformer kind not built | P2-837 to P2-1045 |
| R-026 | 12-08 | self | intake spec (Blender) | texel class | check | bus_stop | Unique parts 197 px/m against 461. Decide once: a texel class by reach (walk-up, and above 2.2 m). bus_stop stays the code model. Class fix when the Blender lane resumes | P2-846, 1056, 1058 |
| R-027 | 12-04 | reader | proof props (Blender) | wear | 3m | look-dev sheets | Bollard body, barricade scuffs and handcart paint read clean at 3 m | P2-1000, 1001, 1004 |
| R-028 | 12-08 | reader | lamps (Blender) | detail | 3m | look-dev sheets | Heritage lamp cast iron relief; CP colonnade lamp bolts, cage depth, lit dome, soot ring | P2-842, 1011, 1034 |
| R-029 | 12-08 | reader | old city fronts (Blender) | detail | 3m | look-dev sheets | Window bay and shutter box blocked at the hero bar | P2-862, P2-1054 |
| R-030 | 12-08 | reader | signals and signs (Blender) | detail | 10m | look-dev sheets | Signal mast with an arm and a second head; lens and countdown glow; clamps, bolts and foot wear on road_sign and sign_post | P2-1052 |
| R-031 | 12-04 | reader | CP kit | tone, wear | 10m | CP colonnade bay | Walk strip reads bright tan, not the measured grey; column and bay too clean at 3 m. Carried by the parked WIP P2-1010 | P2-836 |
| R-032 | 12-03 | reader | people: hair | detail | 3m | people bench | Black hair a glossy cap at 1.5 m, bob back a shell, white hair wavy | P2-762, P2-793 |
| R-033 | 12-03 | reader | people: kurta | wear, cost | 3m | people bench | crowd_man_a wear and detail weak at 3 m; rig and crowd memory 67.25 MB against 65 | P2-804, P2-712 |
| R-034 | 12-03 | reader | ground bench | material | 3m | ground bench g1 to g5 | Material and detail weak on g1, g2, g3, g5; g5 grid shows at 10 m; g4 kerb UV stretch | P2-796 |
| R-035 | 12-09 | self | save | flow | car | title Continue | Continue does not yet put the player at the saved place and vehicle; the save holds them | P2-1064 |
| R-036 | 12-09 | self | save | check | check | GAME_HOOKS Optional | The debug hook save(op) is not built; state().progress covers reading | P2-1064 |
| R-038 | 12-09 | self | save | data | check | save place | No lookup from a place to a district or block sheet id yet (frame block plus metres only) | P2-1064 |
| R-039 | 12-09 | self | economy | tune | 10m | new game | Starting money 300, 1500, 800 is a first guess; busted and wasted money rules wait for the wanted system | P2-1064 |
| R-041 | 12-09 | self | wanted HUD | feature | 10m | minimap during a search | Tint the whole minimap during a search in place of the rim | GAMEPLAY_TRACK 5.5 |
| R-042 | 12-09 | self | route guidance | missing | car | HUD | Turn card: HUD.md route guidance turn card, not in the gameplay track | GAMEPLAY_TRACK 9.5 |
| R-044 | 12-08 | self | harness task tool | - | check | task.mjs refine | refine add with a pipe inside the text needs the flag form; the row string cannot carry one | P2-1078 |
| R-046 | 12-08 | self | debug | - | check | game/debug/debug_server.gd | 613 lines, over the 600 module size tripwire; split the probe table out | P2-1065 |
| R-048 | 12-08 | self | harness | - | check | mergecheck | a replay whose sha equals HEAD overwrites the normal run's <sha>.json report | P2-1080 |
| R-051 | 12-08 | self | missions | - | check | DRV0 parked_car | actor restore not shown in play (never moved or destroyed) | P2-1066 |
| R-053 | 12-09 | self | hud | - | 3m | prompt | in a tight row of autos the roof-edge Get in prompt reads as on the auto behind (shot gp_hud_prompt) | P2-1067 |
| R-055 | 12-09 | self | boot | - | perf | main | boot about 18 to 21 s at load 2 to 6 (budget 10 s), same with the Hud removed; for the window | P2-1067 |
| R-056 | 12-09 | self | bake | - | check | lane graph round the CP arc (319 of 3467 junction links) | The lane bake writes wrong-way junction next links (a path into a lane whose end, not start, meets it, 6 to 90 m gaps). The reader drops or retargets them (P2-1097); fix the link step in the bake at the next lane rebake, the road lock allowing | P2-1085 |
| R-057 | 12-09 | self | traffic | - | perf | live ring CP | the guard costs about 0.17 ms a tick in the soak (0.63 vs 0.46 ms); in game 1.9 ms mean at load 11; judge in the window | P2-1085 |
| R-058 | 12-09 | self | harness | - | check | scenarios under load | traffic_ring_cp and golden_pd01_pass stall at about 0.06x sim speed under GPU contention (fence timeouts) and pass alone; the smoke needs a sim speed guard or a retry rule | P2-1085 |
| R-059 | 12-09 | self | traffic | - | 10m | CP pin | a two-wheeler stands beside the player's stopped auto through the whole watch (P2-1096 class) | P2-1085 |
| R-060 | 12-09 | self | gps | - | car | pd01 to NDLS | the interim route to the station (outside the loaded ring) leads away and doubles back on a divided road: readout grows 2.33 to 3.18 km while driving, line runs behind the arrow | P2-1068 |
| R-061 | 12-09 | self | harness | - | check | gp_minimap_route | none of the 5 samples has a turn within 170 m, so map and chevron turn agreement is only none equals none; pick a target whose route turns | P2-1068 |
| R-062 | 12-09 | self | gps | - | perf | reroute | reroute up to 122.9 ms under load 6 to 10, every 5 s; judge in the window | P2-1068 |
| R-064 | 12-09 | self | render | - | check | fly_mode on main | fly_mode fails on main 5de5dd698 without any task change: 5640 console errors 'Too many instances using shader instance variables' (material_storage.cpp:2031, the instance uniform budget, see knowledge_archive rendering-and-look) and 550 to 620 ms frames while flying; makes check:merge red for any change in the fly area (seen on P2-1069) | P2-1069 |
| R-065 | 12-09 | self | cards | - | car | pass card | the centre panel covers the auto in the freeze frame; filmi look (poster type, stamps, colour) is the look pass | P2-1069 |
| R-066 | 12-09 | self | missions | - | check | DRV0 | its checkpoint is its last objective so it never offers Skip; the 3-fail check runs on the DRV0T drill | P2-1069 |
| R-067 | 12-09 | self | missions | - | check | scenarios | gp_mission_drv0, gp_mission_retry and gp_hud_frame not rerun after cards started holding the sim on pass and fail | P2-1069 |
| R-068 | 12-09 | self | map screen | - | 10m | gp_map_whole | the design map's own title, legend and labels show, and our district labels overlap its labels | P2-1070 |
| R-069 | 12-09 | self | map screen | - | 10m | 4x zoom | landmark and district labels stay small while the image's own labels grow | P2-1070 |
| R-070 | 12-09 | self | gps | - | car | gp_map_waypoint_drive | the 33 route chevrons are in the data but hard to see in the shot | P2-1070 |
| R-071 | 12-09 | self | map screen | - | check | waypoint in a mission | a waypoint replaces the mission's objective target until the next objective sets it back | P2-1070 |
| R-072 | 12-09 | self | map screen | - | check | ui.csv | closed district reason lines are stand-in text for the content writer (GP-9) | P2-1070 |
| R-074 | 12-09 | self | hud | - | check | subtitles vs prompt | moving off the prompt is proven only in the unit test; in play the prompt sat on the auto, never at the bottom centre fallback | P2-1071 |
| R-076 | 12-09 | self | missions | - | check | M01 M02 keys | milestones.json has no goal or fail keys for M01 and M02; the writer made goal_m01_*, fail_m01_* etc. from the summaries; GP-13 and GP-14 mission data must use them or rename them with the lines | P2-1072 |
| R-077 | 12-09 | self | lines | - | 3m | M01 M02 Hindi | Devanagari and romanized lines need a native read in play | P2-1072 |
| R-078 | 12-09 | self | traffic | - | car | traffic_ring_frame | a traffic auto stands at 0 km/h beside the player's parked car through the whole watch (lane pattern, P2-1096) | P2-1094 |
| R-079 | 12-09 | self | traffic | - | perf | frame ring | boot load 10.1 to 13.3 s at load 4 to 5.5 and ring tickMsMax 256 ms; judge in the window | P2-1094 |
| R-080 | 12-09 | self | traffic | - | check | test_traffic_way | the order's unit tests also pass on main's code; only the soak shows before and after | P2-1094 |
| R-081 | 12-09 | self | hud | - | check | ui.csv | romanized hints sit in separate hintrom_ rows and card_distance uses %s; P2-1100 and P2-1102 decide how the code reads them | P2-1098 |
| R-082 | 12-10 | self | harness | - | check | harness/bin/mergecheck.test.mjs | 1 of 20 fails: --dry with --changed (seen in P2-1095 check:merge, not in its diff) | - |
| R-083 | 12-10 | self | givers | - | 10m | M01 stand | the elder faces the road, not the player, while talking, and stands about 0.3 m from a rank auto | P2-1073 |
| R-086 | 12-10 | self | givers | - | check | gp_giver_phone | last run before the final givers.gd and giver_body.gd edits; the pass card was not seen together with the text, so no-text-under-card is shown by 0 overlap frames only | P2-1073 |
| R-087 | 12-10 | self | lanes | - | perf | composite city attach | join check adds about 0.6 ms a tile on the main thread at CP (attach 0.85 ms a tile), judge in the window | P2-1097 |
| R-088 | 12-10 | self | bake | - | check | lane graph | bake still writes wrong-way next and back links (CP 703 of 3889); fix at the source in the bake (R-056) | P2-1097 |
| R-090 | 12-10 | self | hud | - | 10m | mission timer | appears at full strength when a timer starts while the tracker already shows | P2-1099 |
| R-093 | 12-10 | self | traffic | - | perf | golden_pd01_life | tick max 8.9 ms against main 3.0 and 146 bodies made against 135: zone spares picked with kit empty rarely match the model-keyed shelf; judge in the window | P2-1104 |
| R-094 | 12-10 | self | vehicles | - | check | Solid.parked_box | parked boxes still read meta.dims, 0.1 to 0.3 m short of the drawn procedural bus, truck and loader | P2-1104 |
| R-096 | 12-10 | self | hud | - | 10m | map screen | legend key line (M close, Wheel zoom, Drag pan) repeats the new map hint stack; keep one | P2-1100 |
| R-098 | 12-10 | self | hud | - | check | cutscene block | hints hide for the group cutscene but no cutscene player joins it yet | P2-1100 |
| R-099 | 12-10 | self | harness | - | check | mergecheck.test.mjs | --dry with --changed test expects (sibling test) but gets (sibling test, last 0 s) | P2-1100 |
| R-100 | 12-10 | self | traffic | - | perf | traffic_conflicts.gd build_tile | a CP tile takes 0.1 to 1.3 s on the main thread (avg 435 ms); slice it or move it off the main thread before the ledger wires it in (P2-1106) | P2-1105 |
| R-101 | 12-10 | self | traffic | - | check | conflict table | about 5,500 side by side pairs at CP, mostly junction paths widened by the bus overhang; check the 3 m cap and 0.1 m touch margin against the ledger's wait counts | P2-1105 |
| R-105 | 12-10 | self | traffic | - | check | traffic_conflicts.gd _inside | table tests round corridor ends but a 12.96 m bus leaving a 15 m bend noses 0.6 m past; test the straight-on part like the ledger | P2-1106 |
| R-106 | 12-10 | self | traffic | - | check | traffic_space.gd claim | invariant C blocks the whole other stretch, so lanes under 3.5 m apart act as one file over their length; map the stretch by position | P2-1106 |
| R-107 | 12-10 | self | traffic | - | check | traffic_geo.gd frame keep left | ring keeps a 2.0 m car 0.9 m left on a 3.5 m lane, 0.15 m past its corridor; clamp keep left to lat_room when the ledger is wired in | P2-1106 |
| R-108 | 12-10 | self | map screen | - | 10m | map image title | the map texture shows a printed tool caption across the top (...the roads across the south (P2-215)) and a legend strip at the bottom; crop or clean the player map image | P2-1102 |
| R-109 | 12-10 | self | map screen | - | 10m | marker label | the selection ring covers the first letter of a selected marker name | P2-1102 |
| R-110 | 12-10 | self | map screen | - | 10m | base zoom | a waypoint a few hundred metres off hides under the player arrow and giver pin | P2-1102 |
| R-111 | 12-10 | self | map screen | - | 10m | card buttons | Set route and Remove read as plain text with no button frame | P2-1102 |
| R-112 | 12-10 | self | hud | - | check | map typing | during the 160 ms hint fade while typing a name a line may show an action name in place of its key | P2-1102 |
| R-113 | 12-10 | self | traffic | - | 3m | traffic_follow.gd | shallow pair uses one straight axis from 3 heading samples; approximate on curved merge paths, no curved-stretch test yet | P2-1107 |
| R-114 | 12-10 | self | traffic | - | check | traffic_junction.gd | two bodies into one exit lane still go one exit room at a time (car 2 enters 7.5 s after car 1); add following onto the exit if throughput shows it | P2-1107 |
| R-115 | 12-10 | self | traffic | - | check | test_traffic_junction made site | no oncoming or steep crossing inside a real junction cluster; add one when P2-961 wires the gates | P2-1107 |
| R-116 | 12-10 | self | traffic | - | 10m | lane change curve (traffic_habits.gd) | a bus nose swings about 2 m past the new lane, over the far lane or the road edge; a gentler curve for long bodies | P2-1108 |
| R-117 | 12-10 | self | traffic | - | perf | traffic_shift.gd ask | 175 us per ask at load 4.1; judge in the window | P2-1108 |
| R-118 | 12-10 | self | vehicles | - | car | auto driver seat | in the seated passenger shot the auto's driver seat looks empty while the mission runs; check the player is drawn in the seat when driving | P2-1074 |
| R-119 | 12-10 | self | passengers | - | 3m | auto rear bench | closed rear canopy hides riders from the side; seat points live in passenger_model.gd AUTO_SEATS until the vehicle data has them | P2-1074 |
| R-120 | 12-10 | self | passengers | - | 10m | drop and hail | people walk in straight lines through bollards and kerb barriers; no avoidance | P2-1074 |
| R-121 | 12-10 | self | passengers | - | 10m | thrown | riders thrown out just stand beside the auto; no fall or tumble | P2-1074 |
| R-122 | 12-10 | self | passengers | - | check | near miss | people on foot are not counted for near misses | P2-1074 |
| R-123 | 12-10 | self | traffic | - | perf | traffic_waits.gd via Space.blocker | about 10 us per stopped car, mostly scanning a piece's spans from its start; search from the body's own span | P2-1109 |
| R-124 | 12-10 | self | traffic | - | check | traffic_waits.gd NEAR_M | a stopped car with nothing within 6 m counts noBlocker far; check 6 m against real ring stops when wired in | P2-1109 |
| R-125 | 12-10 | self | traffic | - | check | traffic_waits.gd stuck take out | behind a foreign body cars go one at a time as the queue moves up and their 20 s restarts; check against the soak once wired | P2-1109 |
| R-126 | 12-10 | self | traffic | - | perf | traffic_spawn.gd attempt | a refused attempt costs about 45 us, mostly making the agent to learn its size; test the window with a cheap smallest-body bound first | P2-1110 |
| R-127 | 12-10 | self | traffic | - | check | test_traffic_spawn standing cars | only 3 long car_any bodies over 400 attempts; the long body line passes on a small count | P2-1110 |
| R-129 | 12-10 | self | missions | - | 10m | gp_chaser_escape | the car reads small at 120 m | P2-1075 |
| R-130 | 12-10 | self | missions | - | 10m | gp_chaser_mirror | jeep reads small at 26 m; patrol_car stand-in is a white saloon | P2-1075 |
| R-131 | 12-10 | self | world/ai | - | check | lanes round CP | no service lanes behind the CP blocks | P2-1075 |
| R-132 | 12-10 | self | missions | - | 3m | chaser.gd | line of sight is a single ray | P2-1075 |
| R-133 | 12-10 | self | traffic | - | perf | conflict table build | worst tick 36 to 38 ms against the 4 ms slice; ring tick 3.67 ms vs 1.79 ms on the old ring | P2-1111 |
| R-134 | 12-10 | self | traffic | - | car | CP junctions jn1191294765, jn10922054276 | 5 moving in view vs 7 on the old ring; queues wait up to 19 s | P2-1111 |
| R-136 | 12-10 | self | traffic | - | car | space ring | no horns and no hazard lights for a stood body | P2-1111 |
| R-137 | 12-10 | self | traffic | - | check | traffic_waits.gd other_way | exit room check looks only at the piece after a path; a reroute into a split path checks the second path piece, not the real exit | P2-1127 |
| R-138 | 12-10 | self | traffic | - | check | CP soak | one body stood on a lane 20.3 s (taken out stuck), same before and after; not on a junction path | P2-1127 |
| R-140 | 12-10 | self | hud | - | 10m | next-goal banner | translucent banner over the compass is hard to read against buildings (M01_station) | P2-1076 |
| R-142 | 12-10 | self | world lanes | - | car | slip road at (1268, -4748) | kerb lane crosses the island nose, an auto hits it at 30 km/h; baked links allow no lane changes | P2-1076 |
| R-144 | 12-10 | self | traffic | - | check | mission verify runs | traffic off, so near misses and horn reaction are not exercised | P2-1076 |
| R-145 | 12-10 | self | passengers | - | 3m | thrown passengers | crouch in the climb pose on the road | P2-1076 |
| R-146 | 12-10 | self | audio requests | - | check | harness/requests/assets.json | 88 voice requests (vo_m01_*, vo_m02_*, vo_giv_elder_*, 5 shared barks) still carry the old text; switch them to the hinglish field once the owner decides on the held assets.json card | P2-1115 |
| R-147 | 12-10 | self | verify smoke | - | check | hooks_no_debug | boot load time 9.9 to 10.9 s against the 10 s fail budget on a loaded machine; red on main too; judge in the window | P2-1129 |
| R-148 | 12-10 | self | traffic | - | car | traffic_ring_cp old ring | a two-wheeler stood 40 s in view on s2462.6:0 (printed, not judged on the old ring) | P2-1129 |
| R-149 | 12-10 | self | hud | - | 10m | minimap | north disc clipped outside the panel, no drawn map (the live street shows through), route fade and colour differ (P2-1119, P2-1120) | P2-1116 |
| R-150 | 12-10 | self | hud | - | 10m | minimap panel | no blur behind the frosted panel | P2-1116 |
| R-152 | 12-10 | self | hud | - | check | hud_style_sheet night frame | the 22:00 street frame on the sheet is lit like day; check the sheet sets the hour before the shot | P2-1116 |
| R-153 | 12-10 | self | traffic | - | check | frame and CP approaches | two approach lanes of one junction conflict before their safe lines and make long C chains across approaches (f:s2067.2:3 with f:s1842.1:0, CP s2462.4 with s2463.5); the two f:s2067 lanes zip each other by C | P2-1130 |
| R-154 | 12-10 | self | traffic | - | car | bus behind the player | a bus queued 15 s behind the player's vehicle takes no lane change (ITO seed 9 bus 20, frame seed 8 car 26) | P2-1130 |
| R-155 | 12-10 | self | verify | - | perf | traffic_ring_frame | load time 7.5 s over the 3 s warn | P2-1130 |
| R-156 | 12-10 | self | hud | - | 10m | world prompt | the elder prompt sits over the auto roof, so it reads as part of the auto | P2-1118 |
| R-158 | 12-10 | self | input | - | check | interact | interact has no pad button, so a pad user still sees the E key ring | P2-1118 |
| R-159 | 12-10 | self | minimap | - | car | day roads | roads still hard-edged and busy against the reference's soft wide shapes | P2-1119 |
| R-160 | 12-10 | self | minimap | - | car | blocks | no darker building blocks: the minimap has only road data, so the blurred left half reads empty | P2-1119 |
| R-161 | 12-10 | self | minimap | - | 3m | night tint | night is near-neutral slate; the reference reads a touch more navy | P2-1119 |
| R-163 | 12-10 | self | minimap | - | 10m | giver disc | the giver disc is a little small beside the arrow disc | P2-1120 |
| R-164 | 12-10 | self | minimap | - | 10m | route stops | stop labels sit over road lines | P2-1120 |
| R-165 | 12-10 | self | minimap | - | car | route line | the route is still thinner than the reference ribbon (the 8 to 10 px cap) and the day glow is faint on the light glass | P2-1120 |
| R-166 | 12-10 | self | verify | - | check | gp_minimap_route | fails on main too: the interim 488 m route from the auto stand gives 2 headings, the check wants 4; it needs a target whose route turns | P2-1120 |
| R-167 | 12-10 | self | traffic | - | check | frame Ring Road f:jf4962/63 | a two-wheeler stands 23.7 s in view; the 20 s bar is P2-1135's | P2-1131 |
| R-168 | 12-10 | self | verify | - | check | boot_title | check:merge smoke failed once on the engine CowData line with scenarios side by side under load; clean alone | P2-1131 |
| R-169 | 12-10 | self | hud | - | 10m | compass | the talk icon inside the marigold giver disc is tiny | P2-1121 |
| R-170 | 12-10 | self | hud | - | 10m | compass | night letters read a little brighter than the day ones | P2-1121 |
| R-171 | 12-10 | self | hud | - | 10m | compass | two discs clamped at an end: a lower disc's icon can sit on top of the target's disc | P2-1121 |
| R-172 | 12-10 | self | hud | - | 10m | compass | the letters sit on the marker row; in the reference they sit slightly under the disc | P2-1121 |
| R-175 | 12-10 | self | hud | - | 10m | wanted | chips are a brighter red than the reference's muted red | P2-1122 |
| R-176 | 12-10 | self | hud | - | 10m | wanted | star gap a little tighter than the reference | P2-1122 |
| R-177 | 12-10 | self | hud | - | 10m | weapon card | the numerals' outline is thinner than the reference halo | P2-1123 |
| R-178 | 12-10 | self | hud | - | 10m | weapon card | the pistol's dark edges fade into a dark night background; only its top highlight separates it | P2-1123 |
| R-180 | 12-10 | self | hud | - | 10m | money corner | the +120 earn line is not set apart from the balance (GTA VI shows it smaller and lighter) | P2-1124 |
| R-181 | 12-10 | self | hud | - | 3m | button hints | hint words are not in the condensed face like the prompt words | P2-1124 |
| R-182 | 12-10 | self | hud | - | 3m | speed | the KM/H unit is too small beside the number | P2-1124 |
| R-183 | 12-10 | self | hud | - | 10m | saved note | Saved note is small and sits inside the safe margin | P2-1124 |
| R-184 | 12-10 | self | hud | - | 3m | hints | the wide Space pill pushes its words right of the other rows | P2-1124 |
| R-185 | 12-10 | self | hud | - | 10m | goal text night | a lamp post behind the goal text cuts the words at night (no backing at all) | P2-1124 |
| R-186 | 12-10 | self | traffic | - | check | frame Ring Road f:jf4962/63 | a body stands 23.8 s in view (bar 20 s); the stall P2-1136 and P2-1137 cover | P2-1135 |
| R-187 | 12-10 | self | traffic | - | check | traffic('junctions') hook (game/debug/route_probe.gd), docs/GAME_HOOKS.md | byInfo u and front are route metres whose zero moves when release cuts the route (body 90: u 227.8 then 7.9 a second later); print piece and s along it beside u and front, and say so in GAME_HOOKS.md | P2-1136 |
| R-188 | 12-10 | self | traffic | - | check | life_probe.gd in_view rolling count, docs/GAME_HOOKS.md | rolling counts a body with speed over 0.5 m/s as moving without checking it moved; true by construction once P2-1137 sets speed from the move; check it then, and name what rolling means in GAME_HOOKS.md | P2-1136 |
| R-190 | 12-10 | self | hud | - | check | M01 beat shots | beat shots land the frame a new goal arrives, so the tracker shows the old goal and the banner is not in yet | P2-1125 |
| R-191 | 12-10 | self | hud | - | 10m | M01 goal caption | the caption sits low over busy ground texture | P2-1125 |
| R-192 | 12-10 | self | hud | - | 3m | world prompt | the prompt ring sits over the busy auto canopy | P2-1125 |
| R-193 | 12-10 | self | hud | - | 10m | minimap | distance label tiny; goal marker missing in the pahadi beat | P2-1125 |
| R-195 | 12-10 | self | hud | - | check | top right corner | the wanted and weapon corner is not shown in any M01 beat, so its M01 layout is unproven | P2-1125 |
| R-197 | 12-10 | self | traffic | - | check | space ring go() | a refused move reads speed 0 but its wait stays 0 when want is over 0.05, so the wait graph would not list it (refusals are 0 today) | P2-1137 |
| R-198 | 12-10 | self | traffic | - | check | game/tests/test_traffic_junction.gd | file is 659 lines, over the 600 line module size warning | P2-1137 |
| R-203 | 12-11 | self | save | - | check | relaunch Continue | Continue does not put the player back at the saved place, so the second run starts from the step's query (cp_auto_stand, 19:30) | P2-1141 |
| R-204 | 12-11 | self | harness | - | check | saves_harness | 3 save folders from older crashed runs remain; node harness/bin/relaunch.mjs --leftovers --clean removes them | P2-1141 |
| R-205 | 12-11 | self | traffic | - | check | game/ai/traffic_junction.gd | file is now 608 lines, the module size tripwire warns | P2-1153 |
| R-206 | 12-11 | self | plot_barricade | - | 3m | feet | clean paint with no dust at the feet | P2-835 |
| R-207 | 12-11 | self | plot_barricade | - | 3m | panel | panel shade a little off the frame | P2-835 |
| R-208 | 12-11 | self | plot_barricade | - | 3m | sheet | seam lines across the sheet cells and no mesh top section | P2-835 |
| R-209 | 12-11 | self | plot_barricade | - | 3m | text | text smaller and thinner than the photo, Hindi line dark not red | P2-835 |
| R-210 | 12-11 | self | road_bollard | - | 10m | body | thin at 10 m | P2-835 |
| R-211 | 12-11 | self | road_bollard | - | check | reference | needs a dated photo of this kind | P2-835 |
| R-212 | 12-11 | self | traffic_cone | - | 3m | body | cleaner and brighter than the photo, sleeve edge steps | P2-835 |
| R-213 | 12-11 | self | lookdev | - | check | 3 m cells | 3 m cells frame the bollard small | P2-835 |
| R-214 | 12-11 | self | traffic | - | check | traffic_shift ask | Space.blocker uses the old lane's ofs for the new lane's spans, not the curve offsets c0 and cb | P2-1154 |
| R-215 | 12-11 | self | traffic | - | check | CP ring | 5 bodies taken out as stuck in the CP run, not compared with main | P2-1154 |
| R-216 | 12-11 | self | hud | - | 10m | day text over pale sky | soft edge still reads as a grey glow; the 4.5 bar needs about 67% dark within 3 px, lighter than GTA VI's shadow is blocked by dim text and dim star greys | P2-1142 |
| R-217 | 12-11 | self | hud | - | 10m | Saved note | SAVED / MISSION DONE draws over the KM/H unit in M01_end, day and night | P2-1142 |
| R-219 | 12-11 | self | hud | - | 3m | ammo numerals | slightly chunkier and brighter than the reference stencil numbers | P2-1142 |
| R-220 | 12-11 | self | hud | - | 3m | minimap night | a bit darker and less violet than the reference | P2-1142 |
| R-221 | 12-11 | self | wall_railing | - | 3m | colour | rail reads pale grey-tan and matte, photo is darker brushed steel | P2-867 |
| R-222 | 12-11 | self | wall_railing | - | 3m | plinth | plinth plain and light; photo plinth darker with a yellow tactile strip; light lines at the 0.6 m run cuts | P2-867 |
| R-223 | 12-11 | self | wall_railing | - | 3m | form | pickets thinner than the photo and no tall angled end post | P2-867 |
| R-224 | 12-11 | self | wall_railing | - | 10m | bars | 22 mm bars still break up a little at dusk; faint in shade and at 22:00 | P2-867 |
| R-225 | 12-11 | self | placement | - | check | wall_railing | 0.35 m taller with its plinth: road set placement must not lay a code kerb plinth under it; plot edge railings share the id and need splitting before the baked swap | P2-867 |
| R-226 | 12-11 | self | cc_median_fence | - | 3m | net | blended mesh casts no visible sun shadow; colour a little bright and clean, no dirt | P2-867 |
| R-227 | 12-11 | self | cc_median_fence | - | 10m | old row | old code fence now also draws with the screen shader at 0.55 cover | P2-867 |
| R-228 | 12-11 | self | world/lanes | - | car | CP east (1286, -1241) | car lanes dead-end about 590 m short of ITO, so COP1 ends there (gp_flee_cop1) | P2-1143 |
| R-229 | 12-11 | self | world/props | - | car | (232, -1754) | trees stand in the carriageway and stop every car | P2-1143 |
| R-231 | 12-11 | self | missions/chaser | - | perf | flee | route plus reach walk spikes to 25 ms every 4 s at load 10; p95 frame 17 to 20 ms on gp_flee_lost | P2-1143 |
| R-232 | 12-11 | self | traffic | - | check | space ring a.hold_u and hold_at (traffic_space_ring.gd) | route metres kept on the ring record (a.hold_u, hold_at) go stale after Space.release restarts a body's route metres; read them with based like traffic_shift.gd x_of, with a made test | P2-1155 |
| R-233 | 12-11 | self | verify | - | check | traffic_ring_frame_space shot b | the frame scenario's shot b camera sits inside a vehicle shell, so the shot shows the inside of a body, not the junction | P2-1155 |
| R-234 | 12-11 | self | gps | - | 10m | chase camera | the first chevrons past the auto are 2 to 5 px tall at the roof line; the marker and pin carry the way | P2-1149 |
| R-235 | 12-11 | self | world/lanes | - | check | cp_auto_stand | GPS reach from s4032.3:1 ends after 39 pieces, so M02 gets an interim 7.5 m route with no ribbon (M02_goal) | P2-1149 |
| R-237 | 12-11 | self | props | - | 10m | K4 window stack | repaint patches on the cream block are faint at 10 m | P2-968 |
| R-238 | 12-11 | self | props | - | check | K4 balcony texel | 238 px/m against a 230 pass line, any further item pushes it under | P2-968 |
| R-239 | 12-11 | self | props | - | 10m | K4 balcony stack | two neighbours can pick the same green paint | P2-968 |
| R-240 | 12-11 | self | props | - | 3m | single bay __bake_ rows | look-dev single bay rows draw StandardMaterial3D, so curtains stay neutral and both add-ons show at once | P2-968 |
| R-241 | 12-11 | self | K4 kit | - | check | pieces | ground floor swap, parapet, tank and wing pieces not built; stacks repeat the upper bay on the ground floor | P2-968 |
| R-242 | 12-11 | self | combat | - | check | combat.json | numbers GAME.md does not give (limb 0.75x, regen 10 a second, knockdown 1.6 s, 12 ticks between shots, reload 1.5 s, fist and lathi move ticks) need a playtest feel check | P2-1144 |
| R-243 | 12-11 | self | world registry | - | check | pilot | Sunehri Masjid has no footprint and the National War Memorial has no entry; Bangla Sahib, Hanuman Mandir, Fatehpuri Masjid, Gauri Shankar and Sacred Heart are missing from the registry, so they have no no-combat zones | P2-1145 |
| R-245 | 12-11 | self | content | - | check | cue lead:wrong:civilian_hurt | no line rows or voice ids exist for the cue yet | P2-1145 |
| R-249 | 12-11 | self | police | - | check | wanted.json stations, hospitals | wake points are hand-picked near the slice districts; snap each to a lane or footpath of the bake and check it lies inside the pilot outline (P3-031) | P2-1147 |
| R-250 | 12-11 | self | traffic | - | perf | frame f:jf4962/63 | runs .0 and .4 stay at 4 grants a minute with every approach saturated (P2-1156 carries the 20 s and 30 s bars) | P2-1140 |
| R-251 | 12-11 | self | hud | - | 3m | pause menu HUD page | grey page with no Paused header; the final look is refine work | P2-1148 |
| R-252 | 12-11 | self | hud | - | check | gp_hud_settings | the reduced motion strip samples only 6 frames in 1 s because each shot takes wall time (test_reduced_has_no_slide covers every frame) | P2-1148 |
| R-253 | 12-11 | self | traffic | - | car | frame Ring Road by the ISBT, junction cluster f:jf4962/63 (traffic_ring_frame_space) | frame bars not met: longest stand 30.1 s (bar 20) and longest grant wait 47.5 s (bar 30), 18.3 grants against 28.1 asks a minute on main (P2-1140). Scenarios and the soak judge the frame with standS 40 as a lock ceiling until this row closes. Levers in order: re-measure after the split lane plan P2-1157 frees the f:jf4853 exits; then the parked phase module (branch task/P2-1156-junction-phases 9b20b59bd); then ring density (32f6f6d36). DEFERRED.md rows. | P2-1156 |
| R-254 | 12-11 | self | props | - | 3m | parked_moto | thin white shards under the rear mudguard; mirror stalks thin and spiky on LOD1 | P2-850 |
| R-255 | 12-11 | self | props | - | 3m | parked_moto, parked_scooter | the white helmet visor reads as black and white blocks | P2-850 |
| R-256 | 12-11 | self | props | - | 3m | parked two-wheelers | bikes without helmets may keep a faint baked shadow at the grips | P2-850 |
| R-257 | 12-11 | self | props | - | check | parked_moto | the RE Classic 350 stands in for the Splendor-class commuter until a Splendor source exists | P2-850 |
| R-258 | 12-11 | self | vehicles | - | 10m | dark car windscreen at 10 m | the tint and grazing glare make the two crowd men dim from the front quarter | P2-1150 |
| R-259 | 12-11 | self | characters | - | 3m | lead in a cabin | Meera's rig reads darker than the crowd bodies inside the car | P2-1150 |
| R-260 | 12-11 | self | ai/car_riders | - | perf | crowd seats | one crowd per row costs about 23 draw calls a body; share one crowd across rows | P2-1150 |
| R-261 | 12-11 | self | ai/car_riders | - | perf | first seat of a row | the row file loads synchronously when first seated, a possible hitch | P2-1150 |
| R-262 | 12-11 | self | vehicles | - | 3m | Innova model | black jagged triangles on the roof rack and front wing | P2-1150 |
| R-263 | 12-11 | self | bake roads | - | check | f:jf9776, jf101, jf6955, jf8367, jf8747, jm463699077.0 | 7 same-arm crossing pairs left where an exit mouth lies across another exit's paths; next lever: let two lane blocks share their boundary lane; the bake check lists them (lanes.arm_paths) instead of failing | P2-1157 |
| R-264 | 12-11 | self | bake roads | - | check | f:jf4853 | the planner gives 1 lane to f:s2081 and 3 to f:s1888 (an even split crosses); watch s2081's demand | P2-1157 |
| R-265 | 12-11 | self | bake | - | check | frame tiles | vegetation:frame and gen_grey_routes were not rerun after the P2-1157 rebake; run them before the next grey drive | P2-1157 |
| R-266 | 12-11 | self | vehicles | - | car | frame Ring Road | a white traffic car's wheels and body look sunk or garbled | P2-1157 |
| R-267 | 12-11 | self | traffic | - | car | CP s2462.5:0 into jn10922054276.2:0 | junction requests wait 30.5 to 59.2 s behind an exit queue on s2463.5:0; CP reqAgeS goes back to 30 once fixed | P2-1139 |
| R-268 | 12-11 | self | verify | - | check | traffic_ring_cp_space | the CP space scenario gives a different stand with no change (15.8 s then 22.7 s against its 20 s bar), a flake | P2-1139 |
| R-269 | 12-11 | self | camera | - | car | traffic_ring_frame_space_b | a bus stops behind the player's parked car and the chase camera ends up inside its body | P2-1139 |
| R-270 | 12-11 | self | bake lane graph | - | check | pilot, 119 lanes (ITO s4595.1:0, s2793.1/.2, s5337.2-.4) | the lane drop rule leaves the outer of two lanes that taper side by side with no next; fix the rule or link a lane with no next to the paths that start at its end | P2-1133 |
| R-271 | 12-11 | self | traffic ring | - | perf | traffic_ring_ito_space | load time 7252 ms is over the 3000 ms warn budget | P2-1133 |
| R-272 | 12-11 | self | missions | - | 3m | M02 jeep | the cap peak reads as a dark band over Meera's eyes from above; raise the cap about 1.5 cm | P2-1152 |
| R-273 | 12-11 | self | missions | - | 10m | M02 jeep | the light bar lenses are large steady boxes; a slimmer bar is livery work (R-130) | P2-1152 |
| R-274 | 12-11 | self | vehicles | - | 3m | M02 jeep | the jeep's headlamps blow to white in the side view (vehicles lane code) | P2-1152 |
| R-275 | 12-11 | self | missions | - | 3m | M02 Meera | her shirt is the built model's darker khaki; a lighter tone needs a Meera model update | P2-1152 |
| R-276 | 12-11 | self | missions | - | 3m | M02 jeep meet | Meera cannot be read from the chase camera at 14 m; only the placed windscreen shot shows her | P2-1152 |
| R-277 | 12-11 | self | missions | - | car | M02 jeep | the jeep has no car for about 12 s after the dark car is lost on the CP circle, until an arm ahead is found | P2-1152 |
| R-278 | 12-11 | self | harness | - | check | task.mjs milestone | marking a milestone changes harness/data/milestones.json but leaves harness/data/map/manifest.json with the old hash, so mapdata.test drifts each time; re-export the manifest in the milestone command | P2-1184 |
| R-279 | 12-11 | self | story | - | 3m | game/data/lines/M03.json | three M03 captions are 61 to 67 characters; trim to 60 when the captions get a length pass | P2-1158 |
| R-280 | 12-11 | owner | ui | - | 10m | game/ui mission cards | mission start, passed and failed cards still use the grey placeholder look; owner finds them weird: build them to the GTA VI style like the HUD (big title, freeze frame, own fonts) | mmxj2d28o |
| R-281 | 12-11 | self | film | - | 10m | night plates of the plate renderer (harness/cine/blur.mjs) | sub-frames are blended in gamma space; blend in linear light so lamps, headlights and police lights streak as on film (left by P2-490; matters for the night teaser piece P2X-022) | P2-490 |
| R-282 | 12-11 | self | combat anim | - | 10m | combo jab cross hook | a press chained mid recovery slides the feet 5.1 to 6.0 cm in the 6 tick blend; each move alone is under 3 cm | P2-1160 |
| R-283 | 12-11 | self | combat anim | - | 10m | takedowns | stand-in single clips (asset request model_anim_takedown_pairs); the victim stands upright until 2 ticks before contact; reader doubt on close overlap in Bittu's clinch frames 2 to 4 | P2-1160 |
| R-284 | 12-11 | self | combat anim | - | 10m | bittu combo | reader: the jab combo reads light, stiff upright stance with little weight shift; wants more body into the hook | P2-1160 |
| R-285 | 12-11 | self | combat anim | - | 3m | dodge left | the right dodge mirrored; no real left dodge clip and no shot read | P2-1160 |
| R-286 | 12-11 | self | cutroom | - | check | tsconfig.tools.json | the root tsc syntax check does not cover cutroom/*.mjs yet; vitest imports catch syntax errors for now | P2X-001 |
| R-287 | 12-11 | self | cutroom | - | check | shot log | temple_still motion reads 0.0000: a 20 px lamp blink is lost on 64 px wide frames | P2X-002 |
| R-288 | 12-11 | self | cutroom | - | check | shot log sheet | tall thumbs are small (84x150) and vertical clips print a short timecode; rows could use more height | P2X-002 |
| R-289 | 12-11 | self | cutroom | - | check | doctor | doctor does not check the config's formats folder (cutroom formats --config does) | P2X-003 |
| R-290 | 12-11 | self | harness | - | check | merge check | a docs/ change in a cutroom task did not run harness/bin/docpaths.test.mjs, so P2X-001 and P2X-002 merged src/ paths that broke it on main; the docs/ area should always run docpaths.test | P2X-003 |
| R-291 | 12-11 | self | vehicles | - | car | vehicle_p_glass.gdshader | dent_shift is declared in a different order than vehicle_p.gdshader: Godot prints 660 instance uniform warnings per test run and dents may show wrong on the glass | P2-1187 |
| R-292 | 12-11 | self | tests | - | check | test_traffic_junction platoons | one test takes 199 to 211 s (six seeds run two ways); cut seeds once the ranking rule is stable | P2-1187 |
| R-293 | 12-11 | self | harness | - | check | test:godot | a full Godot run now takes about 14 minutes (was 7) because both parts run every time | P2-1187 |
| R-294 | 12-11 | self | hud | - | perf | HUD style at 1080p by day | a day line costs 13 calls (12 outline steps), so the boot view at 1920x1080 is 180 HUD calls: under the 250 fail, over the 150 warn; capping the day edge at 8 steps changes the 1 px fall-off | P2-1188 |
| R-295 | 12-11 | self | hud | - | 3m | speed readout edge | reader: the new edge on KM/H is a touch tighter and crisper than the old soft halo in magnified crops | P2-1188 |
| R-296 | 12-11 | self | world | - | perf | perf_baseline boot view | 3D draw calls 996 sit 4 under the look fail line of 1000 with no HUD in them; any world addition at the boot view fails (P2-1190 targets 900) | P2-1189 |
| R-297 | 12-11 | self | harness | - | check | window.mjs | the window tool named in the project rules does not exist; the window is run by hand and the two draw call counts show only in the verify perf table | P2-1189 |
| R-298 | 12-11 | self | film board | - | check | plates and previs stages | only the format row's master shape is filmed; other shapes (1920x1080 cut) have no stage output yet | P2X-004 |
| R-299 | 12-11 | self | film board | - | check | brief | beat map and listen sheet are not editor or sound inputs until P2-493 lands | P2X-004 |
| R-300 | 12-11 | self | film board | - | check | preflight | preflight stage prints cutroom preflight, which does not exist until P2-497; a producer stops there | P2X-004 |
| R-301 | 12-11 | self | film music | - | check | harness/assets/music | no real Punjabi, Delhi pop or Bollywood stand-in; those mood folders are empty until the owner's tracks arrive | P2X-005 |
| R-302 | 12-11 | self | film music | - | check | harness/assets/music | music files live only in the reel worktree's gitignored folder; a fresh clone must refetch from the sidecar URLs | P2X-005 |
| R-303 | 12-11 | self | film music | - | check | loudness | stand-ins peak above 0 dBTP (up to +0.7); the mix must limit before posting | P2X-005 |
| R-304 | 12-11 | self | film beat map | - | check | Hitman | grid drift from onsets cannot resolve 1 frame when onset residual is over 25 ms (orchestral) | P2-493 |
| R-305 | 12-11 | self | film beat map | - | check | Griphop, Lotus | no drop found; Griphop comes back hard at about 42 s and 170 s | P2-493 |
| R-306 | 12-11 | self | film beat map | - | check | sections | the drop section runs to the next energy change; loud parts are not split by phrase | P2-493 |
| R-307 | 12-11 | self | film beat map | - | check | tempo | 3:4 ambiguous tracks read right only with the sidecar bpm hint (Hitman 100 or 75, Dark Fog 144 or 72) | P2-493 |
| R-308 | 12-11 | self | streaming | - | perf | worker | the ground caster build adds about 5 ms per dense tile on the worker; may push the CP teleport closer to its 2 s line (judge in window) | P2-1190 |
| R-309 | 12-11 | self | streaming | - | perf | boot | first attach on a cold start went from about 99 to 128-187 ms for ground_roads and 11 to 20-90 ms for plot_dress (boot and teleports only) | P2-1190 |
| R-310 | 12-11 | self | streaming | - | check | stream_teleport CP | the smoke's CP teleport runs 1.95 to 3.5 s at load 7 to 14 (1.4 s alone); load flake in check:merge, also seen on main before this change | P2-1190 |
| R-311 | 12-11 | self | hud | - | 10m | gp_flee_30m | the pin's diamond sits on the marker's own diamond over the car: two diamonds at 30 m | P2-1159 |
| R-312 | 12-11 | self | hud | - | 10m | gp_flee_110m in a bend | at about 100 m the car hides behind walls near the right edge; only the pin marks it | P2-1159 |
| R-313 | 12-11 | self | hud | - | 10m | tracker on a new goal | the tracker fades out showing the new goal, then the banner shows the same goal: it reads twice | P2-1159 |
| R-314 | 12-11 | self | hud | - | 10m | stolen car | no GPS route or ribbon to a moving car, only the blip, pin and compass mark | P2-1159 |
| R-315 | 12-11 | self | missions | - | check | gp_passenger_ride PSG1 | fails at ride 0: the fare boards, the same on main's code | P2-1159 |
| R-316 | 12-11 | self | cutroom assembly | - | check | still moves | scale and crop take whole pixels, so a slow move may step by up to 1 px | P2X-006 |
| R-317 | 12-11 | self | cutroom assembly | - | check | measure | cuts under a full-frame overlay and repeats in near-still clips are not measured | P2X-006 |
| R-318 | 12-11 | self | cutroom assembly | - | check | master | the master is picture only: plate sound is not carried until the sound mix (P2-494); text events are not burned until P2X-008 | P2X-006 |
| R-319 | 12-11 | self | film sound | - | check | mix onsets | a quiet stem under music and bed matches its source weakly (ncc 0.16); add an ncc floor or measure against a minus-stem mix | P2-494 |
| R-320 | 12-11 | self | film sound | - | check | levels | stem and duck levels are measured per cue track before the master limiter, not on the final master | P2-494 |
| R-321 | 12-11 | self | police | - | perf | pursuit_plan intercepts | 97 of 112 spawn searches on the test tiles find no way to the arm (small broken graph); measure coverage and cost on the full city in P2-1174 | P2-1161 |
| R-322 | 12-11 | self | police | - | 10m | barricade stand | cars stand slanted about 18 degrees on a 2-lane arm; judge the look at 10 m in P2-1174 | P2-1161 |
| R-323 | 12-11 | self | traffic | - | car | old ring CP s2462.6, ITO s6120.7 | a queue behind the player's standing car never edges round: 48.1 s and 46.4 s (printed, not judged) | P2-1134 |
| R-324 | 12-11 | self | traffic | - | car | space ring CP jn1191294765 | in a perturbed seed a two-wheeler stood 29.5 s on a cross request (age 37.4 s) while a stream moved; matters for the flip P2-1132 | P2-1134 |
| R-325 | 12-11 | self | film finish | - | check | look grain.size | grain.size is accepted but not applied (the noise is one pixel fine) | P2X-007 |
| R-326 | 12-11 | self | film finish | - | check | harness/film/style/looks/*.cube | two 862 KB text LUTs at 33 points are committed; bake at 65 points or keep binary | P2X-007 |
| R-327 | 12-11 | self | film titles | - | check | demo pack wide shape | location lines are 26 px, 5.3 px on a phone; the Kalesh pack (P2-492) should size wide text from the phone sheet | P2X-008 |
| R-328 | 12-11 | self | film titles | - | check | safe areas | the platforms' safe areas have no checked numbers in REELS yet; demo values are stand-ins | P2X-008 |
| R-329 | 12-11 | self | camera | - | 10m | melee in play | the play camera behind the player hides the dummy at close range (fight framing is P2-1164) | P2-1162 |
| R-330 | 12-11 | self | hud | - | 10m | takedown prompt | the TAKEDOWN prompt beside the victim can sit over the player's body | P2-1162 |
| R-331 | 12-11 | self | combat | - | 3m | takedown_bittu | the clinch puts the arms into the victim's shoulder | P2-1162 |
| R-332 | 12-11 | self | hud | - | 10m | weapon card | in the takedown shot the fists card shows a blob shape, not the fist icon | P2-1162 |
| R-333 | 12-11 | self | input | - | check | melee | camera shake has no pause menu row and attack, block, dodge have no pad buttons | P2-1162 |
| R-334 | 12-11 | self | film text | - | 10m | 9:16 location title | lines 2 and 3 read 9.4 px on a phone and are faint over pale sky and the pole | P2-492 |
| R-335 | 12-11 | self | film text | - | 10m | 16:9 hook line | centred over the busy street, 9.3 px on a phone, weak contrast | P2-492 |
| R-336 | 12-11 | self | film end card | - | 3m | wordmark | the brown DELHI line is barely readable on the dark field; the black-ground request may fix it | P2-492 |
| R-337 | 12-11 | self | combat bodies | - | 10m | fighters | thugs and suspect are Danny's model tinted, the officer is Bittu's, so they read as the leads (DEFERRED Thug and officer looks) | P2-1163 |
| R-338 | 12-11 | self | combat anim | - | 3m | fighter_actor | circling in guard slides sideways with no strafe clips; the officer lathi swing plays the fist hook clip | P2-1163 |
| R-339 | 12-11 | self | combat | - | check | fighter_brain.gd | 578 of 600 lines again after the suspect and attack gap; split before the next addition | P2-1163 |
| R-340 | 12-11 | self | combat | - | check | pacing | fights end in about 20 s (thugs give up at 30 percent health); the noblock player loses in about 12 s, worth an owner playtest | P2-1163 |
| R-341 | 12-12 | self | film | - | 3m | plates head handle | frames 0 and 1 of a plate show far-LOD blob autos at pd01_stand; clean from frame 2, shot starts at frame 12 | P2X-009 |
| R-342 | 12-12 | self | film | - | check | package.json | Remotion packages are still root dependencies with no user left | P2X-009 |
| R-343 | 12-12 | self | film | - | check | REELS.md, director.md, editor.md, brief_digest.json | still name reel.mjs and motion.mjs in text | P2X-009 |
| R-344 | 12-12 | self | film | - | check | satplate overlay | marks are placed by eye on gridded crops (side lanes and a park roundabout, main road corners hidden by canopy); auto corner finding would make the check repeatable | P2X-010 |
| R-345 | 12-12 | self | camera | - | 10m | melee clinch | the locked enemy hides behind the player when they stand close in line (night 8 s); a side bias in the framing would fix it | P2-1164 |
| R-346 | 12-12 | self | camera | - | 10m | melee | a thug between the camera and the player shows as a dark head at the bottom edge (day 5 s) | P2-1164 |
| R-347 | 12-12 | self | hud | - | 3m | lock brackets | box is a fixed 1.75 m standing height, too tall for a crouched or knocked down body; use the head bone | P2-1164 |
| R-348 | 12-12 | self | film | - | check | crew skills | the six house skills are not installed in .claude/skills and four public skills the crew lists exist nowhere yet (P2X-017, P2X-018) | P2X-013 |
| R-349 | 12-12 | self | film | - | check | title events | text and card events live in edit.json; a finisher edit would mark the sound stage stale; settle the owner of title events in P2-491 or P2X-014 | P2X-013 |
| R-350 | 12-12 | self | film | - | check | agent skills field | whether a spawn errors on a missing skill in the skills front matter is unconfirmed; check on the first crew spawn | P2X-013 |
| R-351 | 12-12 | self | harness | - | check | brief roles | brief_lib, briefcheck, task.mjs brief usage, the st_quick digest roles, knowledge.md line 33, the project rules brief template and tools/judge/exam.mjs still name the removed director and editor roles | P2X-013 |
| R-352 | 12-12 | self | combat | - | 3m | Sis Ganj zone | the outline is the bare footprint so its edge sits mid step; P2-371 quiet ground keeps a 6 m forecourt margin; align the two | P2-1165 |
| R-353 | 12-12 | self | hud | - | 10m | gurdwara front | stray world letters float on the wall (an F prompt in the thug shot, N and E on the building face in the inside shot) | P2-1165 |
| R-354 | 12-12 | self | combat | - | check | combat_core.events | the event list grows for the whole session (the zone counts read it) | P2-1165 |
| R-355 | 12-12 | self | hud | - | 10m | wanted corner | the police blue #5C9BFF is our own pick, the spec names no searching colour; owner check at the next playtest | P2-1166 |
| R-357 | 12-12 | self | combat | - | 10m | player pistol | the pistol is a stand-in until P2-1171 | P2-1166 |
| R-358 | 12-12 | self | hud | - | 10m | minimap police | the officer dot has no glow and touches the arrow disc, so it reads as a blip more than as police | P2-1167 |
| R-359 | 12-12 | self | hud | - | 10m | minimap search | the whole panel stays tinted red inside the circle; fade the fill toward the middle so the edge stays strongest | P2-1167 |
| R-360 | 12-12 | self | hud | - | 10m | compass | the police tint on the small faint letters is hard to see in a still | P2-1167 |
| R-361 | 12-12 | self | police | - | 10m | officer look | the officers are the player's own body with a khaki tint, so they read as clones of the player (planned officer looks stand-in) | P2-1168 |
| R-362 | 12-12 | self | police | - | 10m | busted | after the bust the officer keeps his fists up and the lock brackets stay on him | P2-1168 |
| R-363 | 12-12 | self | police | - | check | spawn | officers can appear in view 120 m away; spawn out of sight first | P2-1168 |
| R-364 | 12-12 | self | police | - | check | coverage | only PD-01 and PD-02 have footpaths; police booth props are not posts yet (group police_post) | P2-1168 |
| R-365 | 12-12 | self | police | - | check | search | the footpath search after losing sight is built but no scenario drives it | P2-1168 |
| R-366 | 12-12 | window | cutroom | - | check | cutroom/fixtures/demo/make.mjs | makeDemo builds the demo media only when missing, so a checkout with older media fails mix.test (window 2026-12-12 red in verify2); rebuild when the maker changes (a stamp) | - |
| R-367 | 12-12 | self | film | - | check | scout | the blockout flag reads the zones.json state, so it is true on every game key until a judge marks PD-01 final; make it read blockout geometry in the frame | P2X-014 |
| R-368 | 12-12 | self | film | - | 10m | sat_to_street 2.9 to 3.6 s | as the drape fades the game top view shows flat sandy ground and plain roofs for about 0.6 s | P2X-014 |
| R-369 | 12-12 | self | film | - | 10m | sat_to_street 5.9 to 6.3 s | the drop past the gulmohar canopy is a dark smear of leaves over half the frame | P2X-014 |
| R-370 | 12-12 | self | film | - | 10m | sat_to_street end | the last 2 s push along parked white cars, one with a crumpled front; not the strongest picture to end on | P2X-014 |
| R-371 | 12-12 | self | cutroom | - | check | mix | cutroom mix reads plate audio as stem but the plate manifest writes audio; the stem cue had to point at the wav | P2X-014 |
| R-372 | 12-12 | self | cutroom | - | check | finish | the finish encode is tagged full range BT.601; platforms expect BT.709 limited | P2X-014 |
| R-373 | 12-12 | self | film | - | check | sat_to_street 16:9 | no 1920x1080 plates, so no X master | P2X-014 |
| R-374 | 12-12 | self | film | - | 10m | sat_to_street sound | the one silence dips only 2.4 dB and the 10.37 s accent has no sound of its own (no crossing vehicle in the picture) | P2X-014 |
| R-375 | 12-12 | self | cutroom | - | check | skills | sound-design-foley and title-kinetic-typography are named in briefs but in no skills folder | P2X-014 |
| R-376 | 12-12 | self | missions | - | car | gp_fgt0_done | the escape run ends against a kiosk on the walking lane; the level still cleared | P2-1169 |
| R-377 | 12-12 | self | hud | - | 10m | gp_fgt0_retry_back | the health bar may still be filling right after the retry while the fighter reads 100 | P2-1169 |
| R-378 | 12-12 | self | missions | - | check | FGT0 | the drill is proven only with the foot police off; prove it with them on | P2-1169 |
| R-379 | 12-12 | self | missions | - | check | arrest kind | no arrest move sends an arrest event yet; unit tests only until the cop arrest task | P2-1169 |

## Closed rows (49)

| Id | Date | Source | System | Class | Sev | Where | What | From | Closed |
|---|---|---|---|---|---|---|---|---|---|
| R-008 | 12-08 | self | frame masses | overlap | car | 942 frame tiles | Masses overlap each other: 29 percent of bay columns stand in a neighbour mass (masses.ts) | P2-959, P2-1063 | 12-09 by orchestrator: a scan of all 121,045 frame masses found 0 pairs overlapping more than 5 cm; they touch along party walls; kit_recipe.gd clearance handles it |
| R-037 | 12-09 | self | HUD | look | 10m | Saved note | The Saved note uses the default font and a grey panel; Teko or Mukta and the signed colours in the HUD look pass | P2-1064 | 12-10 by P2-1124: fixed in the text group rework |
| R-040 | 12-09 | self | HUD look pass | shape | 10m | minimap | Minimap shape: rounded rectangle against HUD.md's rounded square; settle in the look pass (P3-002) | GAMEPLAY_TRACK 5.5 | 12-10 by P2-1119: gp_minimap_look shots: rounded rectangle about 1.7 to 1, 18 px corners, bottom left |
| R-043 | 12-09 | self | HUD look pass | look | 10m | HUD | HUD look to Q1 B: the louder, filmi look the owner chose on 2026-11-11 (P3-002) | decisions_archive "HUD answers (P1-003)" | 12-10 by P2-1124: replaced by the owner's 2026-12-10 GTA VI direction |
| R-045 | 12-08 | self | missions | - | check | game/missions/world_adapter.gd | restore() only puts back vehicle pose and health; on-foot mode, actors and left_area come with GP-3 | P2-1065 | 12-08 by P2-1066 |
| R-047 | 12-08 | self | missions | - | 10m | mission_runner.gd marker | grey translucent column is a placeholder world marker; Saved note shows the raw reason mission crs0 | P2-1065 | 12-11 by P2-1149: fixed and shown in M01/M02 milestones and gp_mission_frame |
| R-049 | 12-08 | self | missions | - | 10m | golden street | at the chase camera the ribbon's near chevrons hide behind the auto and the marker column barely reads | P2-1066 | 12-11 by P2-1149: fixed and shown in M01/M02 milestones and gp_mission_frame |
| R-050 | 12-08 | self | missions | - | check | world_adapter restore | health restore not shown in play (never damaged before retry); platform car dents not restored | P2-1066 | 12-12 by P2-1169 |
| R-052 | 12-09 | self | hud | - | 10m | dot | white 5 px dot with no outline is faint against the sky at 10 m | P2-1067 | 12-10 by P2-1100: the usable dot has a dark outline (2 px at 1080p, 90 percent); shot gp_hints_dot_sky shows it on the sky over the auto's roof |
| R-054 | 12-09 | self | hud | - | car | speed | speed panel background barely shows over road in shadow | P2-1067 | 12-10 by P2-1100: speed and hint stack share one near-black backing (0.03 at 88 percent) with a light hairline; shots gp_hints_auto and gp_hints_speed_back |
| R-063 | 12-09 | self | hud | - | car | minimap | readout pill on the top edge covers the objective blip when the blip is clamped to the top edge | P2-1068 | 12-10 by P2-1101: minimap_model.gd readout_at keeps the pill off a top-edge blip; 0 px over 300+ places (test_hud_compass) and in gp_compass |
| R-073 | 12-09 | self | hud | - | 10m | subtitles on foot | the bottom centre subtitle covers the character's feet on foot; raise it on foot | P2-1071 | 12-10 by P2-1099: the bottom centre stack rises over the character's feet on foot (Hud.bottom_base); gp_hud_corners checks the subtitle bottom over feetY |
| R-075 | 12-09 | self | hud | - | 10m | subtitles look | grey look: no Teko or Mukta fonts and no Devanagari row yet (HUD look pass) | P2-1071 | 12-10 by P2-1117: gp_captions shots: no Devanagari row, 0 px over the shins, 0 px overlap with the start card |
| R-084 | 12-10 | self | hud | - | 10m | phone card | header reads New message . Chacha (message): drop the doubled word | P2-1073 | 12-10 by P2-1124: fixed in the text group rework |
| R-085 | 12-10 | self | hud | - | 3m | talk | a small white usable dot stays over the elder's head while he talks | P2-1073 | 12-10 by P2-1118: gp_prompt_look: 0 dots and 0 prompts on the elder over 91 day and 81 night reads while he talks |
| R-089 | 12-10 | self | hud | - | 10m | subtitles on foot | raised over the feet, the subtitle now covers the shins; frame the character higher like GTA VI | P2-1099 | 12-10 by P2-1117: gp_captions shots: no Devanagari row, 0 px over the shins, 0 px overlap with the start card |
| R-091 | 12-10 | self | hud | - | 10m | start card | subtitle top at two thirds of the height can overlap the mission start card at 77 percent | P2-1099 | 12-10 by P2-1117: gp_captions shots: no Devanagari row, 0 px over the shins, 0 px overlap with the start card |
| R-092 | 12-10 | self | hud | - | 10m | top right stack | a long phone text pushes the money below the top third | P2-1099 | 12-10 by P2-1122: gp_hud_wanted all on: 0 px overlap, money ends at 269 px, phone card 167 px |
| R-095 | 12-10 | self | hud | - | car | speed backing | gp_hints_speed_back sits over sunlit asphalt, not deep shadow; recheck the backing over shadowed road | P2-1100 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-097 | 12-10 | self | hud | - | 10m | hint stack look | still grey: no Teko or Mukta, plain key squares (HUD look pass) | P2-1100 | 12-10 by P2-1124: fixed in the text group rework |
| R-102 | 12-10 | self | hud | - | 10m | gp_compass_banner | start card and a subtitle stack tight together bottom centre while driving | P2-1101 | 12-10 by P2-1117: gp_captions shots: no Devanagari row, 0 px over the shins, 0 px overlap with the start card |
| R-103 | 12-10 | self | hud | - | 10m | compass | grey strip and default font; Teko, Mukta and marigold accents are look-pass work | P2-1101 | 12-10 by P2-1121: gp_compass shots: no strip, kit look; giver bearing within 0.001 degrees |
| R-104 | 12-10 | self | hud | - | check | gp_compass | giver marker on the strip is not bearing-checked: no giver was in range while DRV0 ran | P2-1101 | 12-10 by P2-1121: gp_compass shots: no strip, kit look; giver bearing within 0.001 degrees |
| R-128 | 12-10 | self | missions | - | 10m | CHS0 at CP | dark car capped at 35 km/h, margin small (57.6 of 60 s); M02 should tune the cap | P2-1075 | 12-11 by P2-1149: fixed and shown in M01/M02 milestones and gp_mission_frame |
| R-135 | 12-10 | self | traffic | - | check | CP opposite-way side pairs s2468.2/.3, jn249782331 | still whole-stretch; 2 loops in one mid-task soak, none in the final | P2-1111 | 12-10 by P2-1129: Quick soak, space on, 3 seeds x 60 s: CP, ITO and frame 0 overlaps, 0 loops standing, 0 dead locks, 0 no-blocker (ticks 2.80 / 4.54 / 6.36 ms at load 3.0 to 3.7) |
| R-139 | 12-10 | self | hud | - | 10m | tracker | keeps the old goal and its frozen station timer after the banner shows the next goal (M01_pahadi shows 5:54) | P2-1076 | 12-11 by P2-1159 |
| R-141 | 12-10 | self | hud | - | 10m | M01_goal | start card overlaps the subtitle box at bottom centre | P2-1076 | 12-11 by P2-1159 |
| R-143 | 12-10 | self | missions | - | car | Pahadi drop | drop point on Janpath lane centre, the nervous man gets out mid-road | P2-1076 | 12-11 by P2-1149: fixed and shown in M01/M02 milestones and gp_mission_frame |
| R-151 | 12-10 | self | hud | - | 10m | wanted corner | dim stars faint over bright foliage by day | P2-1116 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-157 | 12-10 | self | hud | - | 10m | world prompt | the halo contrast of the words over a pale yellow roof is 2.6, below the 6.5 over dark ground | P2-1118 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-162 | 12-10 | self | minimap | - | car | giver square | the giver's marigold square can sit under the arrow disc | P2-1119 | 12-10 by P2-1120: gp_minimap_marks_giver: the giver disc moves sideways off the arrow disc, 0 px overlap |
| R-173 | 12-10 | self | hud | - | car | top right | the money still draws on the old grey panel beside the panel-free stars | P2-1122 | 12-10 by P2-1124: fixed in the text group rework |
| R-174 | 12-10 | self | hud | - | 10m | top right | large gap between the chips and the money (the empty reserved weapon slot) | P2-1122 | 12-10 by P2-1123: each top right group takes room only as far as it shows; money ends at 203 px with no weapon |
| R-179 | 12-10 | self | hud | - | check | hud.gd | the file is at exactly the 600 line limit; split it before the next HUD addition | P2-1123 | 12-11 by P2-1148: hud.gd split to 516 lines (hud_settings.gd, hud_usables.gd); every HUD file under 600 |
| R-189 | 12-10 | self | hud | - | 10m | M01 station caption | the caption caught mid fade still reads light over sunlit asphalt even with the day halo | P2-1125 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-194 | 12-10 | self | hud | - | 10m | compass | letters barely legible at 10 m | P2-1125 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-196 | 12-10 | self | hud | - | 10m | saved note | SAVED / MISSION DONE tiny and low contrast by day | P2-1125 | 12-11 by P2-1142: contrast test over six grounds passes; sheets read |
| R-199 | 12-11 | self | missions | - | check | gp_slice_m01_m02 | the slice scenario (new game, M01, quit, continue, M02) is not built: the harness has no quit and continue path; M02 starts from save fixture m01 | P2-1077 | 12-11 by P2-1141: relaunch step and gp_slice_m01_m02 built and passing |
| R-200 | 12-11 | self | missions | - | 10m | M02 jeep cameo | the jeep shows no driver (people are not drawn in vehicles) and is a white MPV with no police marks, so Meera is not seen where the story meets her | P2-1077 | 12-11 by P2-1152: Meera seated at the wheel with cap, epaulettes and badges; the car has a light bar and POLICE marks; a blind reader named her a woman police officer |
| R-201 | 12-11 | self | missions | - | check | M02.js | the M02_chase rear shot is never taken (the dark car never comes within 45 m in sight after 30 m driven) | P2-1077 | 12-11 by P2-1149: fixed and shown in M01/M02 milestones and gp_mission_frame |
| R-202 | 12-11 | self | missions | - | car | M02 jeep | the jeep comes in from behind the auto, not out of a real side road | P2-1077 | 12-11 by P2-1152: the jeep enters from side arm s476.1:1 at jn10248656815, about 399 m ahead, in both M02 routes |
| R-218 | 12-11 | self | hud | - | 10m | tracker entry | timer 11:00 drawn over the goal line while the tracker is still coming in (day M01_pickup, class of R-190) | P2-1142 | 12-11 by P2-1159 |
| R-230 | 12-11 | self | hud | - | 10m | COP1 | no marker on the stolen car; at 112 m it is hard to pick out | P2-1143 | 12-11 by P2-1159 |
| R-236 | 12-11 | self | hud | - | 10m | PSG0 seated | the goal line still says Pick up one beat after boarding | P2-1149 | 12-11 by P2-1159 |
| R-244 | 12-11 | self | combat | - | check | Raj Ghat zone | the zone uses the whole 65 ha park outline; confirm in play it does not spill onto the Ring Road | P2-1145 | 12-12 by P2-1165 |
| R-246 | 12-11 | self | combat | - | check | fighter_brain.gd | 581 of 600 lines; P3-029 should split out the event reactions before adding more | P2-1146 | 12-11 by P2-1163 |
| R-247 | 12-11 | self | combat | - | check | fighter_brain | two attackers land about 200 hits on the test player in 60 s; check thug damage pacing in play (P3-029) | P2-1146 | 12-11 by P2-1163 |
| R-248 | 12-11 | self | combat | - | check | fighter_brain | nothing ends an arrest yet; the busted after 3 s held count belongs to the wanted core (P2-1147) and P3-031 | P2-1146 | 12-12 by P2-1168 |
| R-356 | 12-12 | self | police | - | check | wanted_runtime | officers are not made hostile at level 1 and up (brain.set_wanted); P2-1168's | P2-1166 | 12-12 by P2-1168 |

## Notes

- Seeded on 2026-12-09 (P2-1078) from the hand-kept page. Rows R-001 to R-039 were drafted from the reasons of the open partials and the text of their follow-up tasks; none was looked at in the game on 9 Dec. R-040 to R-043 are the gameplay track rows (GAMEPLAY_TRACK.md 9.5); their sev and class were set at the seed.
- Not a row: P2-818 (two console errors at exit of golden_pd01_life) stays a bug task: a console error is a merge bar item.
- Not yet rows: the 38 legacy partials (parked by the golden street freeze, each with its DEFERRED.md row) come in as parked rows when task T2 converts them.
