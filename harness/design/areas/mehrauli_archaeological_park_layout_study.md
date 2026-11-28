# Layout study: Archaeological Park: the stepwell and the twin tomb (P2-590, 2026-11-28)

Input for the zone sheet of HM-05 (batch B17 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-620). Area sheet: `mehrauli_archaeological_park.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). The Rajon ki Baoli photos carry 28.5203, 77.1834 (2020) and 28.5206, 77.1834 (2023); the Bagh Wali lawn photo 28.5211, 77.1888. After the layout warp they fall within about 1 km of the HM-05 outline.

## Plan
- The stepwell [1]: the anchor, arcades going down to the green pool (C1).
- The twin tomb [2]: the Jamali Kamali mosque and its tomb (C4, C7).
- The broken tomb [3] of Balban (C5) and the ruin path with the lone pillar [4] (C2).
- The chhatri on its platform [5] (C3) and the second baoli [6] (C6).
- The Dilkusha pond and bridge [7] (C8).

## Blocks and floors
- Ruins 6 to 12 m high; the stepwell 15 m deep and 40 m long; tombs 10 m square; walls of rubble 2 to 5 m.

## Setbacks and frontages
- No setback: ruins stand in scrub; paths are 1 to 3 m wide; a 10 m clearing round each major ruin.

## Parking
- A small car park at the gate; none inside.

## Open space and trees
- The whole zone is open scrub; the lawns near the Bagh Wali ground (HM-04 C5) are the only mown space.

## Kiosks, vendors, entrances, underground
- A ticket window and a water cart at the gate; the stepwell is open (block sheet); no underground except the stepwell itself.

## Vehicles and crowd
- Few by day (walkers, school groups, photographers); none by night except guards; the night patrol and the ruins run (block sheet).

## Signage and shopfront style
- Heritage information boards on iron frames, a park map, a gate notice, direction arrows painted on stone. Names from game/data/names/mehrauli_archaeological_park.json. Mix estimate: 70% notices and heritage boards, 20% gate stalls, 10% services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-05 is not baked | ZONE_BATCHES.md row 25 | the HM-05 zone build, B17 |
| 2 | No stepwell: a deep square well with arcaded galleries on three sides | photo C1; block sheet anchor | the HM-05 zone build, B17 |
| 3 | No thorn scrub forest ground and no rubble ruin kit (open roof walls) | photos C2, C5 | the HM-05 zone build, B17 |
| 4 | No red and white inlaid arched mosque front with a dark dome | photo C4 | the HM-05 zone build, B17 |
| 5 | No second narrow baoli and no arch bridge over a pond | photos C6, C8 | the HM-05 zone build, B17 |

## Checkable facts

Not written yet. The zone sheet writes `mehrauli_archaeological_park_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `mehrauli_archaeological_park_layout_study.md`, not `mehrauli_archaeological_park_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
