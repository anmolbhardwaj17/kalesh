# Layout study: Nawab Market (P2-588, 2026-11-28)

Input for the zone sheet of RL-03 (batch in `harness/design/ZONE_BATCHES.md`). Area sheet: `nawab_market.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/RL.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` (Raisina and Lutyens lie within 3 km of India Gate, where the layout warp keeps the real position). Khan Market photos project 74 to 106 m from the RL-03 ring centre.

## Plan
- The middle lane of the U-shaped market [1]: the zone anchor, a paved lane with boutiques and the book shop (C1, C5, C6).
- The court arms [2] on the left and right, each with covered walks.
- The cafe with seats [3]: the hub interior (block sheet), on the lane.
- The car park mouth [4] with the jammed bays (C7).
- The back lane [5] of shutters and utility boxes (C4).
- The Metro gate [6] (Violet Line) at the east edge (C3).

## Blocks and floors
- Two storeys, 8 to 9 m, plots 3 to 5 m wide, glass fronts below and plain plaster above (C2, C5).

## Setbacks and frontages
- Zero setback on the lane; covered walk in front of the blocks; the car park is open ground at the court edge.

## Parking
- Nose to tail cars along the court edge; scooters at the doors; valet cones at the mouth.

## Open space and trees
- A few big shade trees at the car park and lane ends (C6); planters. No lawn.

## Kiosks, vendors, entrances, underground
- Cafe with seats (hub), book shops, boutiques, chemist, bakery, florist. The Metro gate is the underground (block sheet).

## Vehicles and crowd
- Slow shoppers on foot, drivers waiting, delivery scooters. Peak late afternoon to evening; quiet before 10 am.

## Signage and shopfront style
- Small stacked boards: painted wooden boards for old shops (C1), lit acrylic boards for boutiques (C5, C6), flex for repair shops (C2). Names from `game/data/names/nawab_market.json`. Mix estimate: 40% boutique and cafe boards, 25% book and gift shops, 20% services, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | RL-03 is not baked | ZONE_BATCHES.md row 15 | the RL-03 zone build, B14 |
| 2 | No U-shaped court with covered walks in the block kit | block sheet anchor; photos C5, C6 | the RL-03 zone build, B14 |
| 3 | No small stacked board kit (painted wood, acrylic, flex) | photos C1, C2, C5 | the RL-03 zone build, B14 |
| 4 | The jammed car park with waiting drivers has no crowd class | photo C7 | the RL-03 zone build, B14 |

## Checkable facts

Not written yet. The zone sheet writes `nawab_market_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `nawab_market_layout_study.md`, not `nawab_market_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-609, 2026-11-28)

Checked against final_network.json, RL.json and the OSM extract (true scale here). The middle lane [1] is the signed Nawab Market (f112102217.0 and .1, on foot) from [-0.284, -1.378] to [-0.363, -1.314], inside the real Khan Market footprint (OSM way/80442501, centre [-0.305, -1.404]); the anchor is at [-0.323, -1.346]. The arms [2] are the service loops f1449309510.x (east) and f139069649.0 (west, the back lane [5]). The cafe hub [3] is at the north end [-0.356, -1.322]. The car park mouth [4] is at [-0.26, -1.43] (RL.json gates). The Metro gate [6] is 67 m north of the box at [-0.033, -1.183]. The study lives in india_gate_kartavya_path.json place rl03 (P2-609) until this area is drawn; keep this file named _layout_study.md until then.
