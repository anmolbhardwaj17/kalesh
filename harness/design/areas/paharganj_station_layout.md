# Layout study: Paharganj and the station (P2-078, 2026-11-15)

Input for the area pass P2-024. Pictures: `paharganj_station_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs paharganj_station`), `paharganj_station_layout_game.jpg`, the area board (C1 to C15 in `paharganj_station.md`; 2019 to 2024, the Diwali market series of 2024-10-28). Pins are [n].

## Plan
- Main Bazar [1] runs west-south-west from the station's Paharganj side [3][4] for about 1 km: one bent lane of 6 to 8 m, lined end to end with shops and hotels.
- North of it a block of residential lanes [14] up to Desh Bandhu Gupta Road [10]; the station approach [7], forecourt car parks [5][6], platforms [8] and the foot overbridge [9] to the Ajmeri Gate side on the east.
- Landmarks: Sheila cinema [11], St Anthony's Church [12], Tooti Chowk vegetable market [13].

## Blocks and floors
- Main Bazar: 4 to 6 storey buildings. Ground floor: shops (clothes, travel agents, money change, cafes, chemists, tailors, internet). Upper floors: hotel and guest house rooms [2], rooftop cafes and restaurants with canopies; tall vertical hotel boards up the facades.
- Residential lanes: 3 to 5 storey homes, ground floor small shops at corners, small hotels.

## Setbacks and frontages
- No setbacks, no kerb and no real footpath on Main Bazar: shop platforms and goods spill onto the lane (C7 to C12 2024); scooters parked against the fronts.

## Parking
- No car parking on Main Bazar (cars rarely enter; e-rickshaws and scooters do). Station forecourt car parks [5][6] and taxi rows (OSM, about 4400 m2); autos queue on the approach road [7]; scooters along every lane.

## Open space and trees
- Almost none on Main Bazar. A few trees round the station car parks and in the school and church compounds.

## Kiosks, vendors, entrances
- Hawkers' carts and stalls in the lane (fruit, chai, clothes), the Tooti Chowk market [13], the station entry [3] with a police post at the bazaar's east end.

## Vehicles and crowd
- Backpackers, shoppers, porters, cows, e-rickshaws, cycle rickshaws, scooters; very dense in the evening and at festivals (C7 to C12).

## Signage and shopfront style
- Hotel and guest house glow boxes, tall vertical boards up every facade, stacked boards on every floor, LED outlines, travel agency flex; English first with Hindi (`signboards.md`). Mix estimate: 40% glow boxes, 25% vertical boards, 20% flex, 15% painted. Night: neon and LED strings, lit vertical boards.

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Main Bazar has a kerbed two-lane carriageway with footpaths; real is one shared lane with no kerb, stalls and platforms at the edge | street 1 | P2-024 |
| 2 | No stalls, carts, scooters against the fronts, overhanging boards across the lane or wires | street 1 | P2-024, P2-013, P2-036 |
| 3 | The station side street view sits on the tracks: no forecourt car park, auto queue or approach road dressing seen | street 2 | P2-024, P2-038, P2-055 |
| 4 | Upper floors read as flats; real upper floors are hotels with rooftop cafes and canopies | streets | P2-024, kit follow-up of P2-010 (rooftop cafe module) |
| 5 | Every shop repeats one interior module | street 1 | P2-056 |

Matched: the bent Main Bazar line, 4 to 6 storey fronts with stacked and vertical boards on every floor, the station and platforms to the east.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `paharganj_station_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).

## Zone sheet check (P2-604, 2026-11-28)

The zone sheets of ST-03 (Musafir Bazaar) and ST-05 (Gali Imli Wali) are the places `st03` and `st05` of `harness/data/blueprints/paharganj_station.json` (no blocks yet), their facts `st03_*` and `st05_*` in `paharganj_station_layout_facts.json`, their views in `harness/data/zone_views.json`. Checked against final_network.json and a point test of areas.geojson: Main Bazar [1] is the 6.6 m chain w267447262 (car false); the drawn area paharganj_station covers only its station end (x east of about -1.15), so the ST-03 fronts task widens the area; the west tile -7_-13 of ST-03 is not in the pilot set. Imperial Cinema is OSM node/974361599 at game km [-1.821, 3.132], 71 m west of the ST-03 box (an edge item). Sheila Cinema [11] is OSM way/351385942 at [-1.226, 3.533], inside ST-04 (batch B25), 33 m north of ST-05. The named lane Gali Imli Wali bends at [-1.243, 3.319]; the tamarind anchor stands there. ST-04 keeps the shared area for its own study.
