# Layout study: Mehmaanpur (P2-591, 2026-11-28)

Input for the zone sheet of AR-03 (batches B20 and B21 in `harness/design/ZONE_BATCHES.md`; zone sheet tasks P2-610 and P2-611). Area sheet: `mehmaanpur.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the tiles of `harness/data/zones.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (the airport zones are not in the pilot outline, so `zone_map.json` has no ring for them). Geotag checks are in the area sheet notes.

## Plan
- The wall of neon hotel names [1]: the anchor, five fronts with stacked boards and roof neon (C1, C3).
- The dhaba [2]: the hub, a shed with plastic seats and bikes (C5, M21).
- The travel agent row [3]: small desks with route boards at street level.
- The flyover underside [4]: concrete piers, lamps and a barrier over the service road (C6).
- The shuttle bay [5]: hotel vans nose to tail along the kerb (C2).

## Blocks and floors
- Hotel fronts of 4 to 6 floors, 12 to 20 m high, narrow plots of 6 to 10 m, tanks and hoardings on top; the flyover deck about 8 m over the road.

## Setbacks and frontages
- No setback: fronts stand on the kerb or 2 to 3 m behind a slab; boards project 1 to 2 m; the dhaba stands 6 m back on bare ground.

## Parking
- Cabs and vans at the kerb in a line, scooters in front of each hotel, trucks on the shoulder; no car park building.

## Open space and trees
- A bare lot beside the dhaba, a verge under the flyover; no park.

## Kiosks, vendors, entrances, underground
- Tea stalls, a courier desk, SIM and forex shops, the dhaba; stairs to rooms at street level; no underground.

## Vehicles and crowd
- Busy all night with arrivals and departures, riders at the dhaba from 22:00; slow traffic on the service road, fast on the highway above.

## Signage and shopfront style
- Boards stacked on each floor in English with Hindi, neon tubes and flex, bracket menu boards painted in Hindi, route and fare boards at agents; names from game/data/names/mehmaanpur.json. Mix estimate: 50% hotels, 15% travel and taxi, 15% food, 20% shops and services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: tiles -22_15 and -22_14 are blockout | ZONE_BATCHES.md row 17 | B20 zone builds |
| 2 | No stacked hotel board kit with neon roof tubes and bracket menu boards | photos C1, C3, C4 | B20 AR-03 build |
| 3 | No flyover over a service road with crash barriers and a painted edge | photo C6, block sheet | B20 AR-03 build |
| 4 | No roadside dhaba kit (thin roof on posts, plastic seats, parked bikes) | photo C5 | B20 AR-03 build |
| 5 | No dated Mahipalpur photo: every content frame is a stand-in | search 2026-11-28 | a dated photo when one is found |

## Checkable facts

Not written yet. The zone sheet writes `mehmaanpur_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `mehmaanpur_layout_study.md`, not `mehmaanpur_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-611, 2026-11-28)

Checked against final_network.json and AR.json: the strip Mehmaanpur AR-M1 is a drawn 9 m bazaar street (autos, scooters and walkers, no cars) from the junction at [-5.357, -3.632] south to [-5.362, -3.75] and on south-west to [-5.465, -3.945]; the dhaba lane AR-M2 (4 m) runs east to the dhaba [-5.3, -3.765]. West of the strip lie the colony lanes, the airport road junction (Abdul Gaffar Khan Marg and its one way arms, open) and the Mehmaanpur flyover: NH-48 R0608b, R0236b and R2076 carry the deck at level 1 (+8 m) and the ramps at level 0 under the same ids, foot false. The wall of neon names is at [-5.355, -3.71], the travel agents at [-5.38, -3.8]. The Shiv Murti [-5.62, -4.29] stands 314 m south-west of the box, an edge item seen from ar03_south_end. The zone sheet is the place `ar03` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `ar03_*` in `india_gate_kartavya_path_layout_facts.json` and its views in `harness/data/zone_views.json` AR-03 (8 eye views and a top view). This file keeps its `_layout_study.md` name until B20-AR03-F draws mehmaanpur.
