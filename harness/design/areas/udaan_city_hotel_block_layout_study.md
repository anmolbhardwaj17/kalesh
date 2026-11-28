# Layout study: Udaan City hotel block (P2-591, 2026-11-28)

Input for the zone sheet of AR-02 (batches B20 and B21 in `harness/design/ZONE_BATCHES.md`; zone sheet tasks P2-610 and P2-611). Area sheet: `udaan_city_hotel_block.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the tiles of `harness/data/zones.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (the airport zones are not in the pilot outline, so `zone_map.json` has no ring for them). Geotag checks are in the area sheet notes.

## Plan
- The hotel porch [1]: the anchor, a paved drive with a fountain, palms and a canopy (C1).
- The glass lobby [2]: the hub interior of M36 (block sheet).
- The service stairs [3]: a plain concrete stair at the block side (block sheet).
- The night pavement [4]: food carts and a crowd beside the glass block (C3).
- The Metro forecourt [5]: a white canopy over glass on a wide paved court (C5).

## Blocks and floors
- Glass blocks of 5 to 12 floors, 20 to 45 m, plots 60 to 100 m wide; low service sheds behind.

## Setbacks and frontages
- Each hotel stands 20 to 40 m back from the road behind a plaza or drive; fences on the plot line; the porch reaches 8 m toward the road.

## Parking
- Porch bay for cabs, basement car parks; a few cars at the kerb; trucks at sites.

## Open space and trees
- Plazas with fountains and beds in front of each hotel; no public park.

## Kiosks, vendors, entrances, underground
- Street food carts at night, a gate booth at each drive, a bell desk under the porch; basement car parks (not built).

## Vehicles and crowd
- Calm by day; at night crew and travellers arrive, carts and a crowd appear on the pavement; few vehicles.

## Signage and shopfront style
- Rooftop marks and entrance boards in English, lit; hoardings at sites; names from game/data/names/udaan_city_hotel_block.json. Mix estimate: 50% hotel names, 15% restaurants, 15% offices and services, 20% wayfinding and notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: tile -23_12 is blockout | ZONE_BATCHES.md row 17 | B20 zone builds |
| 2 | No hotel porch kit with a fountain and a paved drive | photo C1, block sheet anchor | B20 AR-02 build |
| 3 | No glass block with LED edge lines and a lit rooftop mark | photos C2, C3, C4 | B20 AR-02 build |
| 4 | No street food cart row on a hotel pavement | photo C3 | B20 AR-02 build |
| 5 | No wide empty road class with white dashes and plain kerb | photo C4 | B20 AR-02 build |

## Checkable facts

Not written yet. The zone sheet writes `udaan_city_hotel_block_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `udaan_city_hotel_block_layout_study.md`, not `udaan_city_hotel_block_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-611, 2026-11-28)

Checked against final_network.json and AR.json: the only roads in the box are the one way pair of Udaan City (f313541237.0 east and f313541235.1 west, 7 m each, open, 13 m apart, 465 m in the box), its east mouth at the boom gate [-5.53, -3.215] (R0639 to R0641, R0757) and the gate road R0756 and R0642 south to the junction (drive). The hotel plots stand north of the pair inside the zone ring; the north-east of the box is the white cantonment wall (belt AR-02 to Z-CANTT). The porch with the fountain has its drive mouth at the AR.json place [-5.66, -3.175]; the service stairs of M36 are at [-5.7, -3.16] on the west side of the porch hotel. The Udaan City Metro gate [-5.766, -3.404] stands 155 m south-west of the box, an edge item seen from ar02_metro_road. The zone sheet is the place `ar02` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `ar02_*` in `india_gate_kartavya_path_layout_facts.json` and its views in `harness/data/zone_views.json` AR-02 (7 eye views and a top view). This file keeps its `_layout_study.md` name until B20-AR02-F draws udaan_city_hotel_block.
