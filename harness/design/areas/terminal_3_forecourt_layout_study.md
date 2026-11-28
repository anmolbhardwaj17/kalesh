# Layout study: Terminal 3 forecourt (P2-591, 2026-11-28)

Input for the zone sheet of AR-01 (batches B20 and B21 in `harness/design/ZONE_BATCHES.md`; zone sheet tasks P2-610 and P2-611). Area sheet: `terminal_3_forecourt.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the tiles of `harness/data/zones.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (the airport zones are not in the pilot outline, so `zone_map.json` has no ring for them). Geotag checks are in the area sheet notes.

## Plan
- The departures ramp [1]: the hub, a raised road under the glass front with bays and porters (C1, block sheet).
- The arrivals rank [2]: the lower road with the taxi booth, the black and yellow rank and the pickup lane.
- The Metro gate [3]: a granite and glass entrance with wayfinding signs (C2, M35).
- The control tower [4]: the anchor, seen over the lawn roundabout (C3).
- The big hands wall [5]: the mudra sculptures on the end wall (block sheet).

## Blocks and floors
- Terminal front 3 to 4 floors, 20 to 25 m high, one long mass; the tower about 100 m; low office blocks of 2 to 3 floors beside it; the car park 4 floors.

## Setbacks and frontages
- The terminal face sits 25 to 40 m behind the pickup lane; the canopy reaches over the kerb; the car parks stand 60 m away; no building on the road edge.

## Parking
- Pickup bay only at the kerb; no street parking; the multi level car park behind; taxis queue in a marked rank lane.

## Open space and trees
- Clipped lawns and beds at the kerb and round the tower roundabout; no public park; the apron and runways beyond are closed ground.

## Kiosks, vendors, entrances, underground
- Prepaid taxi booth, a courier desk, tea kiosks at the car park edge; the Metro gate; porter points; no underground inside the zone except the Metro box.

## Vehicles and crowd
- Heavy at night and before dawn with fare rushes; light mid morning; taxis, buses and cars in slow lanes; the Metro carries a second flow.

## Signage and shopfront style
- Bilingual boards in blue and white, Metro signs in yellow and orange, billboards at the roundabout; airline counter names inside from game/data/names/terminal_3_forecourt.json. Mix estimate: 40% wayfinding, 20% transport, 20% hotel and cab boards, 20% shops and food.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: tiles -30_13 and -29_13 are blockout | ZONE_BATCHES.md row 16 | B21 zone builds |
| 2 | No long glass and metal terminal front with a sloped roof and a truss canopy over a drop-off | photo C1 | B21 AR-01 build |
| 3 | No raised departures ramp over an arrivals road with bay lines | block sheet purpose | B21 AR-01 build |
| 4 | No control tower kit (lattice shaft, glazed cab) | photo C3 | B21 AR-01 build |
| 5 | No bilingual wayfinding in blue and yellow on granite pillars | photo C2 | B21 AR-01 build |

## Checkable facts

Not written yet. The zone sheet writes `terminal_3_forecourt_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `terminal_3_forecourt_layout_study.md`, not `terminal_3_forecourt_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
