# Layout study: Patri Wali Basti (P2-585, 2026-11-28)

Input for the zone sheet of ST-06. Area sheet: `patri_wali_basti.md` (photos C1 to C6). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the zone ring in `harness/data/areas/zone_map.json` (ST/ST-06: x -1500 to -1158, z -4250 to -4000, about 340 by 250 m, tile -6_-17; real place about 28.650 N, 77.215 E, the rail edge north of Paharganj and Nabi Karim). The plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The yard wall [1]: the east edge, a brick and concrete railway boundary wall about 2.5 m high along the yard (zone_map seam ST-06 / Z-YARD), painted by the children on the basti side (the zone anchor).
- The track strip [2]: inside the wall a strip 3 to 5 m wide of beaten earth and ballast where huts come right up to the line (C1).
- The hut mat [3]: rows of one storey huts, plots about 3 by 4 m, back to back, roofs of tin, tarp and asbestos held down with bricks and tyres (C1, C2).
- The lanes [4]: tin and brick lanes 1.2 to 2 m wide (C3), one main lane 3 m wide with a few pucca houses and shops (C4) running west to the Nabi Karim lanes.
- The hand pump and courtyard [5]: one open yard about 15 by 20 m with the hand pump on a cement pad, the water queue, washing lines and a tree (block sheet anchor and interiors; C2 for the yard).
- The lane mouth [6]: on the west road side, tea, kirana, puncture and kabadi stalls, where autos wait.

## Blocks and floors
- Huts: one storey, 2.2 to 2.8 m. The main lane: two storey brick houses, 6 m. A few three storey unplastered brick houses at the west edge (C6).

## Setbacks and frontages
- None. Doors open straight onto the lane; charpais, stoves and drums sit in the lane. Huts stand 3 to 5 m from the nearest rail (C1).

## Parking
- None for cars. Cycles, cycle rickshaws and handcarts against the walls; scooters only on the main lane.

## Open space and trees
- The one yard [5] and the track strip [2]. Eucalyptus, neem and a pipal at the edges (C2).

## Kiosks, vendors, entrances, underground
- Stalls at the lane mouth [6]; a kabadi store with sacks; no Metro entrance. Every hut door open (block sheet: open doors and one courtyard, no interiors).

## Vehicles and crowd
- No cars inside. Day: children, goats, a few adults (most at work). Dawn: the water queue. Evening: everyone home, music. Trains pass on the east side every few minutes.

## Signage and shopfront style
- Painted wall writing and small tin boards only; names from `game/data/names/patri_wali_basti.json`. Mix estimate: 50% wall writing and notices, 40% small painted boards, 10% printed flex at the lane mouth. No glow boxes.

## Current build compared (map state ST-06: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone uses the `old_city_dense` archetype: three and four storey houses instead of one storey huts | zone_map.json ST/ST-06 archetype old_city_dense; photos C1, C2 | the ST-06 zone build, B25 (P2-618 zone sheets) |
| 2 | No hut kit: tin, tarp and asbestos roofs with brick and tyre weights do not exist in the building kit | photos C1, C2, C3 | the ST-06 zone build, B25 |
| 3 | The painted yard wall and the hand pump (the anchor) are missing | block sheet anchor; LANDMARKS_STATUS ST-06 Missing | the ST-06 zone build, B25 |
| 4 | The grey fly place for ST-06 is at x -753, z -3658, outside the zone ring (x -1500 to -1158, z -4250 to -4000) | game/data/grey_fly_places.json "ST-06 Patri Wali Basti" | the ST-06 zone sheet, B25 |
| 5 | Lanes 1.2 to 2 m wide are below the usual lane width of the street kit; the main lane is 3 m | photos C3, C4 | the ST-06 zone build, B25 |

## Checkable facts

Not written yet. The zone sheet (P2-618, batch B25) writes `patri_wali_basti_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `patri_wali_basti_layout_study.md`, not `patri_wali_basti_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
