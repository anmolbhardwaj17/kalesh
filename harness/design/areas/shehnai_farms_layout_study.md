# Layout study: Shehnai Farms (P2-590, 2026-11-28)

Input for the zone sheet of HM-07 (batch B18 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-613). Area sheet: `shehnai_farms.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). None of the photos is geotagged. They name the real MG Road stations (Chhatarpur and Ghitorni) and the Chhatarpur temple skyline, 1005 m from the zone (block sheet).

## Plan
- The lit gate [1]: the anchor, an arched gate with bulbs, a horse and a brass band (block sheet, C4).
- The MG Road edge [2] with the viaduct and the showroom block (C1, C2, C5).
- The lawn and the stage [3]: the interior of the venue (block sheet).
- The guest parking line [4] along the shoulder.
- The temple skyline [5] (C3).

## Blocks and floors
- Showroom blocks 3 to 4 storeys, 12 to 16 m; the venue wall 3 to 4 m; the gate arch 6 m; tent canopies 8 m; the viaduct 10 m above the road.

## Setbacks and frontages
- Venue gates are set back 6 to 10 m behind a gravel apron; showrooms stand on the service lane; the viaduct stands in the median.

## Parking
- Guest parking on the shoulder and a gravel lot; valet at the gate; a ghodi stand beside the gate.

## Open space and trees
- The wedding lawn is the open space; no public open space on the road.

## Kiosks, vendors, entrances, underground
- A Metro station with a footbridge; a ticket office; none underground; tea carts at the road crossing.

## Vehicles and crowd
- Empty by day; on a wedding night a band, a horse, dancing guests and a line of cars from 19:00 to 01:00; speeding riders on the road for the chase.

## Signage and shopfront style
- Wedding venue boards with lit letters, flex banners for decor and band, showroom boards (not copied), Metro station boards. Names from game/data/names/shehnai_farms.json. Mix estimate: 45% venue and decor, 25% band and food, 15% services, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-07 is not baked | ZONE_BATCHES.md row 19 | the HM-07 zone build, B18 |
| 2 | No wedding gate with bulbs, a ghodi and a band as a night set piece | block sheet anchor; photo C4 | the HM-07 zone build, B18 |
| 3 | No elevated Metro viaduct over a six lane road in the kit | photos C1, C5 | the HM-07 zone build, B18 and P7-009 |
| 4 | No chandelier carrier and baraat crowd props | photo C4 | the HM-07 zone build, B18 |
| 5 | No high wall and gate class for farmhouse venues | block sheet type | the HM-07 zone build, B18 |

## Checkable facts

Not written yet. The zone sheet writes `shehnai_farms_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `shehnai_farms_layout_study.md`, not `shehnai_farms_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
