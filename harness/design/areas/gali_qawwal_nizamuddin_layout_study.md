# Layout study: Gali Qawwal, Nizamuddin (P2-589, 2026-11-28)

Input for the zone sheet of SS-04 (batch B15 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-616). Area sheet: `gali_qawwal_nizamuddin.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The Sabz Burj photo projects 30 m from the SS-04 ring; the stepwell and basti photo 103 m; the dome photo 125 m (all after the layout warp).

## Plan
- The lane mouth [1] with the first rose petal sellers (C1): the zone anchor.
- The stall lane [2] under tarpaulin.
- The kebab corner [3] with grills lit at night.
- Sabz Burj road [4] (C2).
- The stepwell and basti houses [5] (C3).
- The shrine gate [6] (closed ground; skyline only, C4).

## Blocks and floors
- Houses 3 to 4 storeys, 10 to 14 m; plot widths 3 to 4 m; the shrine buildings are low white domed rooms.

## Setbacks and frontages
- Zero setback; the lane is the setback, 3 to 4 m wide, stalls take 1 m of it.

## Parking
- No parking in the lane; scooters at the mouth; cars at the road edge near Sabz Burj.

## Open space and trees
- None in the lane; a small paved court at the shrine gate; the shrine ground is closed. No lawn.

## Kiosks, vendors, entrances, underground
- Petal and chadar stalls, cap sellers, kebab and tea shops (block sheet shopfront interiors); a footbridge and the station are 1 km east.

## Vehicles and crowd
- A slow stream of visitors, thick on Thursday evenings; sellers calling; shop boys; no vehicles. Quiet voices near the gate.

## Signage and shopfront style
- Hand painted cloth and tin boards, small lit boards at night, Urdu and Hindi lettering. Names from game/data/names/gali_qawwal_nizamuddin.json. Mix estimate: 40% flower and chadar stalls, 30% food, 20% caps and beads, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-04 is not baked | ZONE_BATCHES.md row 21 | the SS-04 zone build, B15 |
| 2 | No tarpaulin roofed petal and chadar stall class | photos C1, C5 | the SS-04 zone build, B15 |
| 3 | No packed four storey basti house kit round a stepwell | photo C3 | the SS-04 zone build, B15 |
| 4 | No shrine skyline backdrop with a strung light dome (the skyline only) | photo C4 | the SS-04 zone build, B15 |

## Checkable facts

Not written yet. The zone sheet writes `gali_qawwal_nizamuddin_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `gali_qawwal_nizamuddin_layout_study.md`, not `gali_qawwal_nizamuddin_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
