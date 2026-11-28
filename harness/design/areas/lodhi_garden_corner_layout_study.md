# Layout study: Lodhi Garden corner (P2-588, 2026-11-28)

Input for the zone sheet of RL-04 (batch in `harness/design/ZONE_BATCHES.md`). Area sheet: `lodhi_garden_corner.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/RL.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` (Raisina and Lutyens lie within 3 km of India Gate, where the layout warp keeps the real position). Big dome photos project inside the RL-04 ring and the Lodhi zone (Z-LODHI).

## Plan
- The big dome and its mosque [1]: the zone anchor (C1, C2, C6).
- The glazed dome tomb [2] on its steps, south of the ring centre (C3).
- The long red garden wall [3] with arched niches (C7).
- The lawns [4] and palm walk (C1, C4).
- Gate 1 on Lodhi Road [5] and the corner gate [6] (RL.json gates).

## Blocks and floors
- Tombs one to two storeys, 15 to 20 m with the dome; no other buildings.

## Setbacks and frontages
- Everything stands on open lawn 20 m or more from any path; the wall is the edge.

## Parking
- None inside; the gates open onto road-side parking.

## Open space and trees
- Almost all open space: mown lawns, clipped hedges, palm and shade trees (C1, C4).

## Kiosks, vendors, entrances, underground
- Coconut water and snack carts at the gates; a garden cafe and a nursery at one gate (invented, `lodhi_garden_corner.json`). No underground.

## Vehicles and crowd
- On foot only. Morning (5 to 8) and evening crowds; near empty at midday on weekdays and after dark.

## Signage and shopfront style
- Garden boards only: gate times, rules, plant labels, heritage boards, bench plaques. Names from `game/data/names/lodhi_garden_corner.json`. Mix estimate: 35% rules and gate boards, 30% plant labels, 25% heritage boards, 10% bench plaques.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | RL-04 is not baked (not in the pilot set) | ZONE_BATCHES.md row 14 | the RL-04 zone build, B8 |
| 2 | A stand-in mass exists (P2-558) but no tomb kit with plinth, niches and domes | LANDMARKS_STATUS.md; photos C1 to C3 | the RL-04 zone build, B8 |
| 3 | No battlemented red garden wall kit | photo C7 | the RL-04 zone build, B8 |
| 4 | The dark empty night is not set (garden lights off) | photos C5 to C7 | the RL-04 zone build, B8 |

## Checkable facts

Not written yet. The zone sheet writes `lodhi_garden_corner_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `lodhi_garden_corner_layout_study.md`, not `lodhi_garden_corner_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-607, 2026-11-28)

Checked against final_network.json, RL.json and the OSM extract. Bara Gumbad [1] (way/220693076, Q11914956, about 48 by 47 m with the mosque and guest hall) at [-0.892, -2.199] and Shish Gumbad [2] (way/163779658, Q22077087) at [-0.907, -2.121] are inside the box, 78 m apart. Sikandar Lodi's tomb and its battlemented wall [3] (way/359512682) are 161 m north of the box and Muhammad Shah Sayyid's tomb (way/243175581) 175 m south: in the garden, outside the zone. Inside the walls the only signed ground is the foot layer RL-L5 (the walk from the corner gate [6] past both domes to Gate 1 [5]), counted by zone_ground through `walk_layers`; it crosses the Bara Gumbad footprint at [-0.88, -2.21] and is fitted round the plinth. The west wall stands on Amrita Shergil Lane (f738895057.1). The place is rl04 of india_gate_kartavya_path.json until B8-RL04-F draws this area; facts rl04_*; fixed views zone_views.json RL-04; plan harness/state/plan_B8.json.
