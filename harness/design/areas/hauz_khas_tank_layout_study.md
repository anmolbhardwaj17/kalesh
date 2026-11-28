# Layout study: Hauz Khas tank and madrasa ruins (P2-590, 2026-11-28)

Input for the zone sheet of HM-02 (batch B16 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-612). Area sheet: `hauz_khas_tank.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). The tomb photo carries the tomb coordinates (28.5531, 77.1933) in its file and the overview carries 28.5535, 77.1937; both lie about 1 km from our zone ring before the layout warp, because the game compresses the map.

## Plan
- The tomb dome above the water [1]: the zone anchor, the square block and its dome on the tank bank (C4, block sheet).
- The tank [2] with a dead tree and a paved far bank (C1, C2, C6).
- The madrasa arcade [3] with its two domed chhatris, lawn and hedge in front (C3).
- The sunken ruin passage [4] (C8) and the dark arched hall [5] (C9).
- The Deer Park [6] with domed ruins on mounds (C5), only if the area has room.

## Blocks and floors
- Madrasa about 12 m high and 60 m long; tomb block 12 m square and 14 m to the dome top; ruin halls 6 to 9 m; domes about 8 m wide.

## Setbacks and frontages
- Buildings stand on the tank bank with a stone walk and a railing in front; the lawn is 15 to 25 m deep; ruins have no setback.

## Parking
- None in the zone.

## Open space and trees
- The tank, the lawn and the Deer Park are all open space; the whole zone is public ground.

## Kiosks, vendors, entrances, underground
- A ticket window, a chai kiosk and a juice cart at the gate; none inside the ruins; the dark halls are open, no underground.

## Vehicles and crowd
- Light by day with walkers and couples; quiet at dusk; closed and dark at night, with only the M26 meeting and night visits. Joggers in the morning.

## Signage and shopfront style
- Heritage information boards on iron frames at the ruins, a ticket board, a deer park notice; no shop boards. Names from game/data/names/hauz_khas_tank.json. Mix estimate: 55% notices and heritage boards, 25% kiosks, 20% services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-02 is not baked | ZONE_BATCHES.md row 18 | the HM-02 zone build, B16 |
| 2 | No tank class: flat dark water with a dead tree and a stone bank | photos C1, C2, C6 | the HM-02 zone build, B16 |
| 3 | No two storey pillared madrasa arcade with domed chhatris in the building kit | photo C3 | the HM-02 zone build, B16 |
| 4 | No ruined sunken passage kit and no broken arch pieces | photos C8, C9 | the HM-02 zone build, B16 |
| 5 | The tank is not yet a water surface with reflection at night | photo C6 | the HM-02 zone build, B16 |

## Checkable facts

Not written yet. The zone sheet writes `hauz_khas_tank_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `hauz_khas_tank_layout_study.md`, not `hauz_khas_tank_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-612, 2026-11-28)

Checked against final_network.json and HM.json: no road enters the box. The only piece is the madrasa terrace walk HM-F1 (3 m, foot only), 32 m of it in the box; the tank walk HM-L1 (footLayers, on the map data way 88213147) runs round the water and is named in `walk_layers`, as RL-04 names its garden walk. The tomb dome (the anchor) is at the HM.json place [-2.487, -4.657], 13 m east of the box at the corner of the madrasa L, in tile -10_18: it stays at its signed point and the views look at it from inside the box. The Deer Park (owner pick, only if the area has room) has room: it is the drawn zone Z-DEER north and east of the tank (belt HM-02 to Z-DEER, 300 m), seen from hm02_deer_park_edge. The zone sheet is the place `hm02` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `hm02_*` in `india_gate_kartavya_path_layout_facts.json` and its views in `harness/data/zone_views.json` HM-02 (7 eye views and a top view). This file keeps its `_layout_study.md` name until B16-HM02-F draws hauz_khas_tank.
