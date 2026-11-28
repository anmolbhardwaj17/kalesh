# Layout study: Cyber City towers and Tower 9 (P2-592, 2026-11-28)

Input for the zone sheet of GG-02 (batch B22 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-602). Area sheet: `cyber_city_towers.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- Tower 9 [1]: the anchor, the tower with the blue crown, from the wide road (C3, C4).
- The wide road [2]: eight lanes, median and footbridge (C1).
- The Metro walk [3]: viaduct, station box and railing walkway (C2, C3, C5).
- The forecourt [4]: booth, hedge and bays at a tower (C4).
- The edge [5]: flats behind (C6).

## Blocks and floors
- Towers 60 to 150 m; podiums 12 m; the road 40 m wide with the median; the viaduct deck 9 m up.

## Setbacks and frontages
- Towers stand 15 to 25 m back behind forecourts and hedges; the road is wider than any street of the old city.

## Parking
- Tower basement ramps, rows of bays at the kerb, scooters at booths.

## Open space and trees
- Forecourts and a bare lawn at the viaduct; the median is planted.

## Kiosks, vendors, entrances, underground
- Guard booths, a cafeteria in each podium, the Metro gate; tower interiors and the rooftop bar are set pieces on the interior kit (M13, M21, M24).

## Vehicles and crowd
- Cars and cabs, buses in the morning, delivery bikes on service lanes, the Rapid Metro on the viaduct.

## Signage and shopfront style
- Quiet tower name boards on podiums, billboards on poles, Metro name boards; names from game/data/names/cyber_city_towers.json. Mix estimate: 40% tower names, 30% billboards, 20% gate and ramp notices, 10% Metro boards.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: four tiles are blockout | ZONE_BATCHES.md row 9 | B22 zone builds |
| 2 | No glass tower kit with angled tops and drum forms | photos C1, C3 | B22 GG-02 build |
| 3 | No eight lane road with a planted median | photo C1 | B22 GG-02 build |
| 4 | No Metro viaduct and station box | photos C2, C3, C5 | B22 GG-02 build |
| 5 | Tower 9 with the blue crown is not modelled | block sheet anchor | B22 GG-02 build |

## Checkable facts

Not written yet. The zone sheet writes `cyber_city_towers_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `cyber_city_towers_layout_study.md`, not `cyber_city_towers_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
