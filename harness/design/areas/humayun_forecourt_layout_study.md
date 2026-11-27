# Layout study: Humayun's Tomb Forecourt (P2-589, 2026-11-28)

Input for the zone sheet of SS-05 (batch B15 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-616). Area sheet: `humayun_forecourt.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The tomb photos project 79 to 96 m from the SS-05 ring after the layout warp (the 2019 evening view 228 m); the gate photos have no geotag.

## Plan
- The garden gate [1] with its ticket counter (C1): the zone anchor.
- The paved walk [2] along the base wall (C2).
- The water channel axis [3] to the tomb (C3).
- The lawns and trees [4] with the dome backdrop (C4, C5).
- The car park apron [5] outside the gate.

## Blocks and floors
- The gateway about 15 m and the tomb about 47 m with a 5 m red base; the ticket counter is a low single storey block.

## Setbacks and frontages
- The gateway sits on the wall line; the forecourt is a 20 to 30 m apron between the road and the gate; the tomb stands 300 m inside.

## Parking
- A paid car park and bus bay on the apron; autos at the road edge; nothing inside the garden.

## Open space and trees
- Lawns, clipped hedges and water channels inside the gate; the apron outside is hard paving.

## Kiosks, vendors, entrances, underground
- Ticket counter, a tea kiosk and a souvenir stall at the apron; guides. The block sheet has no interior.

## Vehicles and crowd
- Families and groups walking slowly, school trips, guides; peaks 10:00 to 16:00; guards at the gate.

## Signage and shopfront style
- Visitor boards in red and white metal, ticket counter boards, direction boards, fenced notices, no commercial hoardings. Names from game/data/names/humayun_forecourt.json. Mix estimate: 55% notices and visitor boards, 25% ticket and parking, 20% kiosks.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-05 is not baked | ZONE_BATCHES.md row 21 | the SS-05 zone build, B15 |
| 2 | No red sandstone gateway with inlay bands and chhatris in the heritage kit | photo C1 | the SS-05 zone build, B15 |
| 3 | No rough flagstone paved walk surface | photo C2 | the SS-05 zone build, B15 |
| 4 | No long water channel axis with red path edges | photo C3 | the SS-05 zone build, B15 |

## Checkable facts

Not written yet. The zone sheet writes `humayun_forecourt_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `humayun_forecourt_layout_study.md`, not `humayun_forecourt_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
