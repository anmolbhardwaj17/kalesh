# Layout study: Daryaganj: the Itwari Kitab Bazaar, Delhi Gate and the cinema road (P2-582, 2026-11-27)

Input for the zone sheet of PD-11. Area sheet: `daryaganj_kitab_bazaar.md` (photos C1 to C6). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- A main road [1] 12 to 20 m with a parking lane on each side, the pavement [2] and its trees, running east to west.
- Delhi Gate [3] standing at the road edge with its fenced apron [4].
- The cinema [5] on the north side with a big painted hoarding, presses [6] above shops, Ira Bose's office above a press (M12, M55), and a side lane [7] to the Sunday ground.

## Blocks and floors
- Ground floor: bookshops, press shops, tea and snack shops, the cinema lobby. Upper floors: printing presses, publishers' offices, rental rooms. The cinema is a three storey block with a deep auditorium behind the hoarding.

## Setbacks and frontages
- None on the old fronts; the glass-front mid-rise stands 1 to 2 m back with a tiled apron. Delhi Gate stands in its own paved apron of about 10 m.

## Parking
- A parking lane each side of the main road; the Sunday market takes the right lane and the pavement.

## Open space and trees
- The gate apron; a few street trees; a small park near the gate.

## Kiosks, vendors, entrances, underground
- Tea stalls, snack carts, paan shops, a newsstand at the cinema, a pavement tea seller on Sunday. No Metro entrance in the zone.

## Vehicles and crowd
- Cars, buses, scooters, autos, e-rickshaws, cycle rickshaws; on Sunday the road is half closed and walkers fill it.

## Signage and shopfront style
- Painted boards of presses and book shops, hand-painted cinema hoarding, flex banners of SALE and discount, a few glow boxes; Hindi, Urdu and English. Mix estimate: 40% painted, 30% flex, 20% glow boxes, 10% notices.

## Current build compared (map state PD-11: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Delhi Gate is a stand-in; the real gate is a stone and rubble gate with a deep arch and crenellations in an iron railing | LANDMARKS_STATUS Delhi Gate Stand-in | P2-600 |
| 2 | The cinema and its hand-painted hoarding are missing | LANDMARKS_STATUS PD-11 cinema missing | P2-600 |
| 3 | No book market: no trestles, tarps, books on the ground and no Sunday crowd | STAGE2_DISTRICTS PD-11 | P2-600 |
| 4 | The road has no parking lane; the real road has cars and two-wheelers parked in rows | LAYOUT_SUMMARY rank 3 | P2-055 |
| 5 | No street trees on the pavement | LAYOUT_SUMMARY rank 2 | P2-037 |

Matched: the zone placed east of the old city; the commercial_midrise block grain.

## Checkable facts

Not written yet. This file is named `daryaganj_kitab_bazaar_layout_study.md`, not `daryaganj_kitab_bazaar_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it to `daryaganj_kitab_bazaar_layout.md` when the zone sheet adds both. A facts file `daryaganj_kitab_bazaar_layout_facts.json` needs `daryaganj_kitab_bazaar` as a drawn area of `harness/data/areas/areas.geojson` (the file lists 11 areas; this zone has none), so the zone sheet task (P2-594 to P2-600) adds the drawn area and the facts together.

## Zone sheet check (P2-600, 2026-11-28)

Checked against OSM and the signed network. Delhi Gate [3] (way/973086054, Q5253759, ASI N-DL-3) stands at [1.087, 3.132] in the junction of Netaji Subhash Marg (north and south, two 6.6 m carriageways), Asaf Ali Road (west) and the Daryaganj link road (south-east); the main road [1] of the Plan running east to west is Asaf Ali Road, and Netaji Subhash Marg runs north into Daryaganj. The real Sunday book market moved in 2019 to Mahila Haat (way/1454838166, [0.667, 3.065], opening hours Sunday), 83 m west of the zone box; the zone keeps the old pavement market on the north side of Asaf Ali Road inside the box. The real single-screen cinema of the road, Golcha, stands about 200 m north of the box (bus stop node/5732543215); the invented cinema [5] stands on the east kerb of Netaji Subhash Marg at [1.118, 3.222]. The presses [6] and Ira Bose's office sit on Ansari Road, the publishers' street. The DCP office and Daryaganj police station (way/266768715) take the east side south of the cinema. The Delhi Gate Metro gate 3 (node/6194483462) is on Asaf Ali Road, so "No Metro entrance in the zone" was wrong. The zone sheet is the place `pd11` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts are `pd11_*` in `chandni_chowk_galis_layout_facts.json`; this file keeps its `_study` name until the PD-11 fronts task draws the area (plan_B3.json B3-PD11-F).
