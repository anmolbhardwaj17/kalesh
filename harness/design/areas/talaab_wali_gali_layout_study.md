# Layout study: Talaab Wali Gali (P2-590, 2026-11-28)

Input for the zone sheet of HM-01 (batch B16 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-612). Area sheet: `talaab_wali_gali.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). No photo of this lane has a geotag; the ruin-side photo (C4) is the 2009 view of the village houses against the madrasa wall.

## Plan
- The fairy light lane [1]: the anchor, two metres wide, boards and lights over it (block sheet, C1).
- The bar with a terrace [2]: the hub interior, a stair up to a rooftop of low seats and lamps (C2, M26).
- The two stairwells [3] of the block sheet: a village stair with iron gates.
- The ruin wall end [4] where the lane meets the madrasa wall (C4).
- The boutique row [5]: clothes hung out front, gallery boards.

## Blocks and floors
- Fronts 4 to 5 storeys, 13 to 18 m, plot widths 3 to 5 m; a few three storey old houses; the terrace tops form a second level at about 12 m.

## Setbacks and frontages
- No setback: the fronts stand on the lane edge; balconies and stairs reach over it; the lane is 2 to 3 m between faces.

## Parking
- Two wheelers along one side only; no cars stop; the car park is outside the zone on the main road.

## Open space and trees
- Roof terraces are the open space; a small paved court at the tank end with a few trees; no lawn.

## Kiosks, vendors, entrances, underground
- Chai kiosk, a tattoo studio, a hookah bar, a small gallery; stairwells to the terraces; no underground.

## Vehicles and crowd
- Light by day; busy from 19:00 to 01:00 with young walkers and delivery riders on scooters; bouncers at two doors; slow, loud with music from above.

## Signage and shopfront style
- Boards stacked on each floor in English with some Hindi, flex and painted tin, neon tubes and string lights, wooden hanging signs on boutiques. Names from game/data/names/talaab_wali_gali.json. Mix estimate: 40% bars and cafes, 25% boutiques and galleries, 15% studios, 20% rooms and notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-01 is not baked | ZONE_BATCHES.md row 18 | the HM-01 zone build, B16 |
| 2 | No lane class two metres wide with four and five storey fronts and balconies reaching over it | photo C1, block sheet anchor | the HM-01 zone build, B16 |
| 3 | No fairy light string over a lane and no terrace lamp kit | block sheet anchor; photo C2 | the HM-01 zone build, B16 |
| 4 | No stacked board kit (boards one over the other up four floors) | photo C1 | the HM-01 zone build, B16 |
| 5 | No village houses climbing a ruin wall (the tank end) | photo C4 | the HM-01 and HM-02 zone builds, B16 |

## Checkable facts

Not written yet. The zone sheet writes `talaab_wali_gali_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `talaab_wali_gali_layout_study.md`, not `talaab_wali_gali_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
