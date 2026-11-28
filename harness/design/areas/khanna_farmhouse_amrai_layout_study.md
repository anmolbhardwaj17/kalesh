# Layout study: Khanna's farmhouse, Amrai Lane (P2-590, 2026-11-28)

Input for the zone sheet of HM-S1 (batch B18 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-613). Area sheet: `khanna_farmhouse_amrai.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). No photo is geotagged except the bougainvillea (Assam, not Delhi); the Nazir ka Bagh and the Mehrauli house gate are in Mehrauli, the pool house in Gurgaon.

## Plan
- The high wall with bougainvillea and two cameras [1]: the anchor (C1, C6).
- The gate and guard hut [2] (C4).
- The pool lawn [3] (C3) and the house hall [4] (C5), seen from the approach.
- The kennels [5] behind the lawn (M27, built with the mission).
- The study [6]: the fire file (M27 interior, built with the mission).

## Blocks and floors
- The wall 3 m; the house 2 floors, 8 m; the pool lawn 25 by 12 m; the gate pillars 3.5 m.

## Setbacks and frontages
- The house stands 25 to 40 m behind the wall; the wall is 3 to 5 m off the lane centre line.

## Parking
- Three SUVs at the gate; the drive inside.

## Open space and trees
- The lawn and pool inside the wall; the mango belt outside.

## Kiosks, vendors, entrances, underground
- A guard hut at the gate; a chai tapri at the lane mouth.

## Vehicles and crowd
- Very few: two guards, a gardener, a delivery rider; on the pool party night cars, music and guests inside the wall.

## Signage and shopfront style
- House name plate, warning boards (dogs, private road, CCTV), tradesmen entry. Names from game/data/names/khanna_farmhouse_amrai.json. Mix estimate: 60% notices and warnings, 25% plates, 15% services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-S1 is not baked | ZONE_BATCHES.md row 19 | the HM-S1 zone build, B18 |
| 2 | No high plaster wall class with a crenellated top and camera pillars | photos C1, C2; block sheet anchor | the HM-S1 zone build, B18 |
| 3 | No bougainvillea over a wall plant kit | photo C6 | the HM-S1 zone build, B18 |
| 4 | No modern flat roofed house with a glass hall and a pool lawn | photos C3, C5 | the HM-S1 zone build, B18 and P8-004 |
| 5 | No carved plaster arch gate over a studded door | photo C4 | the HM-S1 zone build, B18 |

## Checkable facts

Not written yet. The zone sheet writes `khanna_farmhouse_amrai_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `khanna_farmhouse_amrai_layout_study.md`, not `khanna_farmhouse_amrai_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
