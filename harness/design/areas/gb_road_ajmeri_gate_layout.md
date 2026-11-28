# Layout study: GB Road and Ajmeri Gate (P2-078, 2026-11-15)

Input for the area pass P2-024. Pictures: `gb_road_ajmeri_gate_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs gb_road_ajmeri_gate`), `gb_road_ajmeri_gate_layout_game.jpg`, the area board (C1 to C17 in `gb_road_ajmeri_gate.md`, mostly the station side 2021 to 2025), and the owner photos `harness/design/reference/owner/gb_road/02`, `03`, `06` (street view Oct 2025), `07` and `ajmeri_gate/01` to `03`. GB Road photos 01, 04, 05 look like Mumbai or Kolkata: mood only. Respect rule (GAME.md): the people of this street are shown with dignity, never as a spectacle. Pins are [n].

## Plan
- GB Road (Swami Shraddhanand Marg) [2][3] runs north-north-west from Ajmeri Gate [1] along the edge of the old city, with the railway yard [6] directly behind its west side and the dense old city [7] to the east.
- Ajmeri Gate [1] stands in a fenced island at the crossing with Asaf Ali Road [10]; Anglo Arabic School (Delhi College) [4] with its playground [5] and a Mughal era mosque [8] lie just north-west of it.
- South of the crossing: the New Delhi station Ajmeri Gate side [13]: station building, forecourt car parks [16][17], bus terminal [14], taxi and auto stands [15], metro gates [18][19], Kamala Market [11], Rail Yatri Niwas [12], the foot overbridge over the platforms [20] and the road over the yard [9].

## Blocks and floors
- GB Road: old 3 to 5 storey buildings in a continuous row. Ground floor: hardware, machinery, pumps, bearings, motors (owner 02, 03, 06), behind a thin colonnade of white pillars in places (owner 06). Upper floors: homes and kothas: old windows, iron and concrete jali screens, balconies, AC units, tarps and plants on roofs (owner 06); a thick band of black cables across the facades at first floor (owner 06).
- Station side: big public buildings and markets, no homes.

## Setbacks and frontages
- No setbacks on GB Road; a narrow broken footpath 0 to 1.5 m at the shops; the road has a planted median (owner 06).
- Station side: a wide forecourt apron 8 to 10 m (C10 2025).

## Parking
- GB Road: cars parked nose to tail along one side at night (owner 07), two-wheelers and handcarts at the shops by day.
- Station: large car parks [16][17] (OSM, about 4400 and 7000 m2), a surface lot by the bus terminal, taxi and auto stands [15], cycle rickshaw stands at the forecourt edge (C-photos).

## Open space and trees
- Few trees on GB Road (some on the median); the school playground is open earth; trees and grass on the rail embankment edge and round the station car parks.

## Kiosks, vendors, entrances
- Tea stalls and cart sellers at the station forecourt; porters; metro gates [18][19]; the foot overbridge [20].

## Vehicles and crowd
- GB Road: tempos and handcarts loading machine parts, autos, rickshaws, scooters, a few cars. Station: autos, taxis, buses, crowds with luggage, porters in red.

## Signage and shopfront style
- GB Road: big printed flex boards of machinery shops, blue and white or yellow and red, with product pictures, company names, "importers and stockists" lines and phone numbers, stacked on two levels over the shutters (owner 06, 03); painted boards under them; heavy fading, tears, rust on frames. Mix estimate: 60% flex, 25% painted, 15% acrylic boxes. Upper floors carry few boards.
- Station: big official red and white "NEW DELHI" lettering in three scripts, Indian Railways and parking boards, kiosk boxes.

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Ajmeri Gate is not built as a landmark (the crossing shows generic mid-rise blocks) | street 2 | P2-024, P2-008 art |
| 2 | Bare sand-coloured open ground beside GB Road where the real street has shop platforms, footpath and parked vehicles | street 1 | P2-024, P2-038 |
| 3 | Frontage near the crossing reads as modern mid-rise blocks, not the old 3 to 5 storey row with jali balconies | street 2 | P2-024 |
| 4 | No planted median on GB Road | street 1 | P2-024, P2-037 |
| 5 | No station forecourt car parks, auto and taxi stands or bus terminal life | top view | P2-024, P2-038, P2-055 |
| 6 | No cable band across the facades | streets | P2-036 |
| 7 | The school and playground and the mosque are generic | top view | P2-024 |

Matched: the railway yard behind the street with tracks, the station buildings to the south, flex boards on the shop kits.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `gb_road_ajmeri_gate_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).

## Zone sheet check (P2-604, 2026-11-28)

The ST-02 zone sheet is the place `st02` of `harness/data/blueprints/gb_road_ajmeri_gate.json`, its facts `st02_*` in `gb_road_ajmeri_gate_layout_facts.json`, its views in `harness/data/zone_views.json` ST-02. Checked against final_network.json: GB Road [2][3] is a one way pair of 6.6 m (w44141522 south-east bound, w744248532 north-west bound) about 7 to 9 m apart from [-0.57, 3.70] to [-0.93, 4.28]; the back lane (Fasil Road, w169826205) and the galis of the old city side run east of it. The ST-02 box is the hull of three tiles; its fourth tile -4_-16 belongs to no block and holds no view. Respect rule: the sheet, its views and its frames show the street and its hardware trade from public ground only.
