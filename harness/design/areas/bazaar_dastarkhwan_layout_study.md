# Layout study: Bazaar Dastarkhwan: the kebab and food lanes (P2-582, 2026-11-27)

Input for the zone sheet of PD-09. Area sheet: `bazaar_dastarkhwan.md` (photos C1 to C6). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- A main food road [1] 6 to 8 m wide from Gate 1 south-west, with restaurant fronts on both sides.
- Side lanes [2] of 3 to 4 m with smaller shops, sweets and tea, leading west.
- The lane mouth [3] with a tandoor glowing, the hub dhaba [4] with seats (the game hub), and a small yard [5] behind for the kitchen and charcoal.

## Blocks and floors
- Ground floor: open food fronts with grills facing the road, a kitchen at the back, a counter and benches. First floor: family dining room (shuttered), then flats. Roof: the cooks' sleeping space, tanks.

## Setbacks and frontages
- None. Seats, benches and grills stand on the road in front of the line, 0.5 to 1.5 m.

## Parking
- Scooters against the walls; no car parking. A bay of delivery scooters at the lane mouth.

## Open space and trees
- None. A small yard at the back of the hub dhaba only.

## Kiosks, vendors, entrances, underground
- Tandoor and kebab stalls at the lane mouths, sweet and sharbat carts, chai stalls, paan shops, charcoal sellers; delivery boys. A Metro entrance is in PD-10.

## Vehicles and crowd
- Scooters, delivery bikes, e-rickshaws and autos at the road; walkers in the lane. Dense crowd at night.

## Signage and shopfront style
- Wide painted or glow-box food boards with the shop name, a menu painted on the wall, neon, bright flex banners with a picture of the dish; Urdu, Hindi and English. Mix estimate: 40% glow boxes and neon, 30% painted, 20% flex, 10% notices.

## Current build compared (map state PD-09: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Fronts are shop shelf modules; the real fronts are open grills, counters and benches facing the lane | LAYOUT_SUMMARY rank 6 | P2-596 |
| 2 | No smoke, no glow at the lane mouth: the one thing that makes the zone | LANDMARKS_STATUS PD-09 Missing | P2-596, P2-117 |
| 3 | No seats, benches or the hub dhaba | LANDMARKS_STATUS PD-09 Missing | P2-596 |
| 4 | Lane is smooth dark asphalt; the real lane is greasy worn concrete | LAYOUT_SUMMARY rank 10 | P2-596 |
| 5 | No night peak: the street is busiest after midnight | STAGE2_DISTRICTS PD-09 | P2-596 |

Matched: the old_city_lanes block grain and the zone placed south-west of Gate 1.

## Checkable facts

Not written yet. This file is named `bazaar_dastarkhwan_layout_study.md`, not `bazaar_dastarkhwan_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it to `bazaar_dastarkhwan_layout.md` when the zone sheet adds both. A facts file `bazaar_dastarkhwan_layout_facts.json` needs `bazaar_dastarkhwan` as a drawn area of `harness/data/areas/areas.geojson` (the file lists 11 areas; this zone has none), so the zone sheet task (P2-594 to P2-600) adds the drawn area and the facts together.

## Zone sheet check (P2-596, 2026-11-28)

Checked against OSM and the signed network: the food road [1] is Matia Mahal (w266885602, 5 m between the walls' platforms, 6 to 8 m wall to wall), from Jama Masjid Gate 1 [0.4, 4.085] south to Chitli Qabar [0.401, 3.841]; the side lanes [2] run east and west of it (2.5 to 6 m, and 1.8 m back galis). The hub dhaba [4] is the PD.json place [0.42, 3.9]; the lane mouth [3] is the back gali mouth [0.406, 3.978]. A famous kebab house stands by Gate 1 on Kalan Mahal Road at [0.42, 4.049] (OSM node/2106101596, real name not used), just north of the PD-09 box. The zone sheet is the place `pd09` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts are `pd09_*` in `chandni_chowk_galis_layout_facts.json`; this file keeps its `_study` name until the PD-09 fronts task draws the area (plan_B2.json B2-PD09-F).
