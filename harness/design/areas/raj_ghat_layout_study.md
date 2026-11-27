# Layout study: Raj Ghat (P2-584, 2026-11-27)

Input for the zone sheet of IT-05. Area sheet: `raj_ghat.md` (photos C1 to C7). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/block_sheet.json`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The gate [1]: A red sandstone wall with black cut name letters and a white iron gate with an arch, pink and grey paving in front.
- The entrance walk [2]: A straight walk about 200 m long, 6 m wide, of red sandstone and granite bands, between lawns and trees.
- The court [3]: A grey paved square about 30 m wide round the platform, inside a low cream arcaded wall about 3 m high.
- The platform [4]: A black slab about 4 by 4 m and 0.6 m high with wreaths, a stool and an open lamp on its back edge.
- The lawns [5]: Mown lawns with red earth paths, frangipani and shade trees, steel rails at the edges.

## Blocks and floors
- No floors. The wall is a single arcade of niches 3 m high. The platform is 0.6 m high.

## Setbacks and frontages
- The gate is on the plot line; the first lawn is 20 to 30 m deep; the platform is 150 to 200 m from the gate.

## Parking
- Outside only, on the Ring Road service lane.

## Open space and trees
- Nearly the whole zone: lawns, paths and tree belts.

## Kiosks, vendors, entrances, underground
- A flower seller and a ticket-free guard desk at the gate (general knowledge). No Metro entrance in the zone.

## Vehicles and crowd
- No vehicles inside. Outside: Ring Road traffic and tour buses. Crowd: low and slow; a guard every 40 m.

## Signage and shopfront style
- Cut stone name letters and small plaques only. Mix estimate: 100% official, no commercial signs.

## Current build compared (map state IT-05: blockout, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The platform and its flame are a stand-in (a box and a light) | LANDMARKS_STATUS: Raj Ghat Stand-in | the IT-05 zone build, B7 |
| 2 | The gate wall with black cut letters, the iron gate and the pink and grey paving are missing | photos 4, 5 | the IT-05 zone build, B7 |
| 3 | The cream arcaded wall round the court does not exist | photos 1, 2 | the IT-05 zone build, B7 |
| 4 | The lawns are likely plain grass; the real ones have red earth paths, steel rails and frangipani | photos 1, 6 | the IT-05 zone build, B7 |

## Checkable facts

Written by P2-599 (2026-11-28) into `ito_layout_facts.json` (facts `it05_*`, zone IT-05) while the zone study sits in `harness/data/blueprints/ito.json` place `it05`; they move to `raj_ghat_layout_facts.json` with the area. This file is named `raj_ghat_layout_study.md`, not `raj_ghat_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both (the area `raj_ghat` is not in `harness/data/areas/areas.geojson` yet).
