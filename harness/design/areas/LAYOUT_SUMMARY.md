# Area layout studies: summary (P2-078, 2026-11-15)

One layout study per pilot area: `harness/design/areas/<area>_layout.md`, with an annotated satellite top view `<area>_layout_top.jpg` (Esri World Imagery, kept local and gitignored; rebuild all with `node harness/design/areas/build_layout_top.mjs` from the pins in `layout_top.json`) and the current build `<area>_layout_game.jpg` (top view and two or three street views from `harness/verify/scripts/area_layout_shots.js`, bake 1b666fc621bd17). Connaught Place is done first and in most detail (the owner's example). The area passes P2-020 to P2-024 start from these files.

| Area | Study | Area pass |
|---|---|---|
| Connaught Place inner circle | `cp_inner_circle_layout.md` | P2-020 |
| Connaught Place outer circle and radials | `cp_outer_circle_layout.md` | P2-020 |
| Janpath | `janpath_layout.md` | P2-020 |
| Jantar Mantar and Sansad Marg | `jantar_mantar_layout.md` | P2-020 |
| India Gate and Kartavya Path | `india_gate_kartavya_path_layout.md` | P2-021 |
| ITO and Vikas Marg | `ito_layout.md` | P2-022 |
| Chandni Chowk main road | `chandni_chowk_main_layout.md` | P2-023 |
| Chandni Chowk galis | `chandni_chowk_galis_layout.md` | P2-023 |
| Red Fort, moat and Lahori Gate | `red_fort_surroundings_layout.md` | P2-023 |
| Paharganj and the station | `paharganj_station_layout.md` | P2-024 |
| GB Road and Ajmeri Gate | `gb_road_ajmeri_gate_layout.md` | P2-024 |

## Top 10 mismatches, by how much they break the real feel

| Rank | Mismatch | Where | Owner task |
|---|---|---|---|
| 1 | Bare sand-coloured ground between the kerb and the buildings: no paving, parking bays, lawns, forecourts or compound gardens. The biggest single cause of the empty look | every area; worst in the CP parking band and Middle Circle, ITO, Janpath, India Gate verges, the Red Fort forecourt | P2-038 (plot edges, lots, forecourts), surfaces by each area pass |
| 2 | No trees at all | every area (CP canopy ring, avenue trees on Janpath, Sansad Marg, Vikas Marg, Kartavya Path rows) | P2-037 |
| 3 | No parking and no parked vehicles: the CP inner circle parking band, the Middle and Outer Circle parking lanes, station car parks, taxis on Sansad Marg | CP, Janpath, Jantar Mantar, Paharganj, GB Road | P2-038 (bays, lots), P2-055 (parked cars, two-wheelers, autos at stands) |
| 4 | Chandni Chowk main road is asphalt with kerbs and a green median; real is red sandstone wall to wall with planters and bollard lines, car-free by day | Chandni Chowk main | P2-047 |
| 5 | Defining landmarks missing or placeholder: Jantar Mantar is a beige box, Ajmeri Gate is absent, Sis Ganj, the War Memorial and the Town Hall are generic, plain red boxes stand by the Red Fort | Jantar Mantar, GB Road, Chandni Chowk, India Gate, Red Fort | P2-020, P2-021, P2-023, P2-024 (landmark tiers), P2-008 (art cards) |
| 6 | Every shop bay shows the same interior (CP: all bookshelves) | all shop areas | P2-056 |
| 7 | CP boards are one generic fascia box per bay; real CP is modern channel letters on dark or white heritage fascias, acrylic bank boxes, some old painted and brass boards, and lit bar and restaurant boards on the first floor and roof | CP inner and outer | P2-071 (atlas cells for the new board kinds), P2-020 (CP sign mix and placement) |
| 8 | Institutional areas have no compound walls, gates, guard booths or lawns; office ground floors carry shop shutters and shop boards | ITO, Jantar Mantar, Janpath, India Gate | P2-038, P2-022 (office kit rule), kit follow-up of P2-010 |
| 9 | CP blocks are solid sectors with flat roofs and shuttered first floors: no service courtyards, arched passages, rooftop bars, end pavilions or first floor restaurants | CP | P2-020 (CP blueprint), kit follow-up of P2-010 (rooftop, end pavilion and first floor restaurant modules) |
| 10 | Bazaar lanes are kerbed asphalt roads: Paharganj Main Bazar has a two-lane carriageway with footpaths, the galis are smooth asphalt; no shop platforms, stalls, stacked goods or dense wires | Paharganj, galis, GB Road | P2-024, P2-023, P2-036 (wires) |

Also missing in most areas: metro gate kiosks (P2-029), bus stops and shelters (P2-036), the Janpath subway mouths (P2-031), street life and crowds (P2-013, P2-055).

What already matches: the road plans (rings, radials, the hexagon, the axes), the block grain of the old city and the galis, the CP colonnade order and two storeys, the hero landmarks India Gate, the canopy, the Red Fort wall and Jama Masjid, the shop-house kits with stacked boards in the old city and Paharganj.

## Checkable facts (P2-147)

Every layout study ends with its checkable facts in a facts file beside it, `<area>_layout_facts.json`. A fact is one line of the study, or an owner correction, written so a script can check it inside the drawn area. The zone-fit check loads every facts file (`tools/bake/areas/zonefit_io.mjs` for the plot and vegetation passes, `tools/bake/sources/areastage.ts` for the buildings, invariant ZONE-02), and `task.mjs start` reads them for the layout study gate (`harness/bin/studygate.mjs`).

Format (one JSON object; a file that breaks it stops the bake and the gate counts it as missing):

| Field | What |
|---|---|
| `_doc` | One line on what the file is. |
| `area` | The drawn area id of `harness/data/areas/areas.geojson`; the file name is `<area>_layout_facts.json`. |
| `study` | The layout study file, `harness/design/areas/<area>_layout.md`. |
| `zones` | The block zones of the final map (`harness/data/zones.json`, e.g. `PD-01`) the study covers. This is how a task that names a block zone finds its studies, blueprints and target frames. |
| `facts` | A list, at least one. Each fact: `id` (unique in the file), `text` (the fact, 12 characters or more), `source` (the study section or the owner's message with its inbox number and id), `check`, and optional `needs`. |
| `check` | `null`, or one of the zone-fit kinds of `tools/bake/areas/zonefit.ts`: `only_kits` (`kits`), `no_types` (`types`), `max_floors` (`floors`), `no_props` (`kinds`), `only_species` and `no_species` (`species`). A check holds over the whole drawn area. |
| `needs` | For a fact with `check: null`: the check it waits for (a new kind, a ring inside the area, or a measured rebake before it is armed). |

Rules: arm a check only after a rebake shows it holds (a breach fails ZONE-02 for every bake). Owner corrections go in as facts the same day, with the inbox number. `node harness/bin/studygate.mjs check` validates every file and lists studies without one; `status` shows what each zone still lacks for area and landmark work (study and facts, blueprint `harness/data/blueprints/<area>.json`, target frames in `harness/data/target_board.json` for day, dusk and night).

Blueprints (2026-11-19): `india_gate_kartavya_path.json`, and for the golden street PD-01 (P2-158) `chandni_chowk_main.json` (restyle rings on the market side and the zone's plot by plot study under `golden`) and `red_fort_surroundings.json` (a clear ring on the fort side strip). Files (2026-11-19): all eleven studies above. The Connaught Place files carry the owner's corrections: no colonnade on the Middle Circle faces (inbox #289 and #299), the Middle Circle not a thin lane (#299), no railings inside the Central Park lawn (#342), and the flag (#343).
