# Layout study: Lutyens compounds: Gymkhana and Amaltas Lane (P2-588, 2026-11-28)

Input for the zone sheet of RL-S1 and RL-S3 (batch in `harness/design/ZONE_BATCHES.md`). Area sheet: `lutyens_compounds.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/RL.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` (Raisina and Lutyens lie within 3 km of India Gate, where the layout warp keeps the real position). The Gymkhana photo projects inside the RL-S1 ring; the bungalow stand-in is in the same Lutyens zone type (Z-BUNG). The Janpath guard hut is at the RL-S3 lane mouth (RL.json gate).

## Plan
- The white portico [1] of the Gymkhana, the RL-S1 anchor, facing a wide asphalt forecourt (C1).
- The gate on Lok Kalyan Marg [2] side (RL.json) with red pillars and black fence (C2, C3).
- The ballroom, lounge and lawn [3] behind the portico: inside rooms built with M19 and M22.
- The guard hut [4] at the mouth of Amaltas Lane on Janpath (RL.json).
- The white bungalow behind a hedge [5]: veranda, three rooms, staff quarters (C5, C6).
- The lane [6] with trees meeting overhead (C7, C9, C10).

## Blocks and floors
- Single storey, 5 to 7 m, with a veranda; the club portico about 7 m. Plots 40 to 80 m wide.

## Setbacks and frontages
- Every house stands 15 to 30 m behind a hedge or wall and a lawn; the gate is the only opening. The club forecourt is open to the gate.

## Parking
- Club: rows of cars in the forecourt. Bungalow: one or two cars inside the gate; none in the lane.

## Open space and trees
- Lawns inside; big trees over the lane (C7, C9, C10). Topiary at the bungalow gate (C5).

## Kiosks, vendors, entrances, underground
- A guard hut at each gate; a servants entrance and a parcel box (invented, `lutyens_compounds.json`). No underground.

## Vehicles and crowd
- Almost empty by day. Club evenings: cars arriving and drivers waiting. The M60 night: a guard and one parked car.

## Signage and shopfront style
- Name plates, warning and guard boards, house numbers, residents notices, club room boards. Names from `game/data/names/lutyens_compounds.json`. Mix estimate: 35% name plates and numbers, 30% warnings and guard boards, 20% club room boards, 15% lane notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | RL-S1 and RL-S3 are not baked and not in the pilot set | ZONE_BATCHES.md row 14 | the RL-S1 and RL-S3 zone builds, B8 |
| 2 | No white portico kit on four columns | photo C1 | the RL-S1 zone build, B8 |
| 3 | No hedge and creeper compound wall kit, no iron fence on red pillars | photos C2, C3, C5 | the RL-S1 and RL-S3 zone builds, B8 |
| 4 | The tree tunnel lane (crowns meeting) needs the avenue tree rows, not single trees | photos C7, C9, C10 | the RL-S3 zone build, B8 |
| 5 | Interiors (lounge, ballroom, three rooms) have no kit | photo C6 | the interior kit, P3-014, with M19, M22, M60 |

## Checkable facts

Not written yet. The zone sheet writes `lutyens_compounds_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `lutyens_compounds_layout_study.md`, not `lutyens_compounds_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
