# Layout study: Chandni Chowk galis (P2-078, 2026-11-15)

Input for the area pass P2-023. Pictures: `chandni_chowk_galis_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs chandni_chowk_galis`), `chandni_chowk_galis_layout_game.jpg`, the area board (C1 to C15 in `chandni_chowk_galis.md`, the 2026 Old Delhi Bazaar series). Pins are [n].

## Plan
- A dense fabric of 3 to 5 storey buildings cut by named bazaar lanes and unnamed galis between Chandni Chowk (north) and Jama Masjid [1] (south-east). Main lanes: Nai Sarak [3] (books), Dariba Kalan [4] (silver), Kinari Bazaar [5] (trims), Paranthe Wali Gali [6], Ballimaran [7] (west), Chawri Bazar [2] (brass, paper, cards) running to Hauz Qazi [11].
- Courtyard blocks [9]: havelis and katras round light wells and small courts (satellite: dark wells in the roofscape).

## Blocks and floors
- Ground floor: shops on every bazaar lane (narrow, deep, raised on a platform); in the smaller galis workshops, stores and house doors. Upper floors: homes [8], workshops, godowns; balconies with grilles, clothes lines, water tanks and plants on roofs. Signs climb only in the bazaar lanes.

## Setbacks and frontages
- None. Lanes are 2 to 4 m [10] in the galis, 6 to 10 m on Chawri Bazar and Nai Sarak. No footpath: shop platforms of 0.5 to 1 m and stacked goods take the edge (C9, C10, C13).

## Parking
- No car parking in the lanes. Two-wheelers parked against walls and in gali mouths; handcarts parked overnight. Surface car parks east of Jama Masjid [13] and buses and rickshaws on its north side [14] (satellite: rows of cars).

## Open space and trees
- Almost none: a few trees in courtyards and at Jama Masjid; the mosque courtyard is the one big open space.

## Kiosks, vendors, entrances, underground
- Food shops on Paranthe Wali Gali, chai stalls at corners, porters with sacks. Chawri Bazar metro [12] (underground; gate spots to check).

## Vehicles and crowd
- Scooters, cycle rickshaws, e-rickshaws on the wider lanes, handcarts, porters, cows (C9, C10, C13); dense crowds by day.

## Signage and shopfront style
- Old painted tin and wood boards, wall lettering with arrows, paper notices, a few glow boxes; Hindi, Urdu, English; heaviest wear (`signboards.md`; owner signboards/03). Mix estimate: 50% painted, 20% flex, 15% wall lettering and notices, 15% glow boxes. Shutters green, blue, grey with painted names.

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Lanes are smooth dark asphalt; real lanes are worn concrete, stone setts and patched surfaces with drains at the edge | streets 1 and 2 | P2-023 |
| 2 | Shop platforms, stacked goods, sacks and handcarts missing at the lane edge | streets | P2-023, P2-013 |
| 3 | Wires: a few cables per facade; real galis have dense tangles across the lane | streets | P2-036 |
| 4 | Every shop shows the same sweets or shelf module | streets | P2-056 |
| 5 | No courtyards or light wells in the block fabric (solid blocks from above) | top view | P2-023 (low priority) |
| 6 | No porters, scooters, rickshaws or crowds | all | P2-055 |

Matched: narrow lanes with 3 to 5 storey shop-houses, balconies and grilles, painted boards and notices, Jama Masjid placed.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `chandni_chowk_galis_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
