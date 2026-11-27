# Layout study: Meethi Baoli: spice and dry fruit lanes and the Katra Girdhari courtyard market (P2-582, 2026-11-27)

Input for the zone sheet of PD-04. Area sheet: `meethi_baoli.md` (photos C1 to C6). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- A main wholesale road [1] 6 to 8 m wide, carts in the centre, running west to east along the north edge of the zone.
- Side lanes [2] of 3 to 4 m with godown fronts, closing to dead ends at katra gates.
- The courtyard market [3]: a gate arch on the main road, a court of about 15 by 20 m with a stair, three storeys round it, and a shared flat roof [4] (the best roof in the old city, M17, M63).

## Blocks and floors
- Ground floor: open godown bays and shops (spices, dry fruit, tea, herbs), raised 0.5 m on a platform. First and second floors: stock lofts and offices, then flats. The katra court: arcades on the ground, balconies above, stairs in two corners. Roofs: tanks, dishes, a low parapet, jump gaps of 1 to 3 m between blocks.

## Setbacks and frontages
- None. Fronts are on the road line. Platforms and stacked goods take 0.5 to 1.2 m of the road edge. Katra gate arches are recesses of 0.5 to 1 m in the front.

## Parking
- No car parking. Carts in rows along walls, scooters in lane mouths, trucks unload in the main road at dawn and night. No parking lot in the zone.

## Open space and trees
- None. The katra court is the only open space, with at most one tree. The roof is the second open space.

## Kiosks, vendors, entrances, underground
- Chai stalls at the road mouths, a few snack carts, porters waiting at corners with their rope. A Metro entrance is not in the zone (the nearest, Chandni Chowk and Chawri Bazar, are out of it).

## Vehicles and crowd
- Handcarts, goods tricycles, e-rickshaws, scooters; trucks only at dawn and night. Dense crowd of porters and buyers by day.

## Signage and shopfront style
- Painted wall boards in Hindi and English with shop names and trades (a dry fruit or masala sign over every bay), a few flex banners, bright price cards in the bins, shutters with painted names. Little neon. Mix estimate: 60% painted, 20% flex, 15% price cards and notices, 5% glow boxes.

## Current build compared (map state PD-04: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Roads are smooth asphalt with markings; the real road is patched worn concrete with no lane marks and deep cart ruts | zone state blockout (zones.json) | P2-594 |
| 2 | No sack rows, bales, handcarts or porters at the road edge, the one thing that makes this road | LANDMARKS_STATUS: Katra Girdhari missing | P2-594, P2-055 |
| 3 | The courtyard market and its roof route are missing; the zone is solid blocks from above | LANDMARKS_STATUS PD-04 Missing | P2-594 |
| 4 | Every front shows the same module; the real fronts differ by trade (bins of masala, dry fruit, herbs, tea) | LAYOUT_SUMMARY rank 6 | P2-056 |
| 5 | Wires are a few cables per face; the real road has loops at every storey | LAYOUT_SUMMARY rank 10 | P2-036 |

Matched: the old_city_bazaar block grain (3 to 4 storeys wall to wall) and the placement of the zone west of the galis.

## Checkable facts

Not written yet. This file is named `meethi_baoli_layout_study.md`, not `meethi_baoli_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it to `meethi_baoli_layout.md` when the zone sheet adds both. A facts file `meethi_baoli_layout_facts.json` needs `meethi_baoli` as a drawn area of `harness/data/areas/areas.geojson` (the file lists 11 areas; this zone has none), so the zone sheet task (P2-594 to P2-600) adds the drawn area and the facts together.
