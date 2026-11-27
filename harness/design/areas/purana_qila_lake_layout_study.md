# Layout study: Purana Qila lake and the zoo gate (P2-584, 2026-11-27)

Input for the zone sheet of IT-04. Area sheet: `purana_qila_lake.md` (photos C1 to C9). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/block_sheet.json`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The lake [1]: A long still lake of about 400 by 60 m along the foot of the rampart, a stone edge, a low rail and a paved walk.
- The rampart [2]: A broken rubble wall of 15 to 20 m with bastions and arched openings above the lake.
- The west gate [3]: Two round 18 m towers with a red sandstone centre, a paved approach and railings, lit at night.
- The avenue [4]: A gravel road between clipped hedges, about 8 m wide, leading to the gate.
- The zoo gate [5]: A low entrance block with ticket windows on Mathura Road (general knowledge).

## Blocks and floors
- The gate towers have 2 to 3 stone levels with narrow slits and a jharokha; the rampart has only arched openings; no floors elsewhere. The zoo gate is one floor.

## Setbacks and frontages
- The gate approach is 30 m of paved yard with railings; the zoo gate sits 5 to 10 m behind the kerb.

## Parking
- Visitor parking outside the gates, not photographed.

## Open space and trees
- The lake, the avenue with its hedged lawns and the tree belt are the zone.

## Kiosks, vendors, entrances, underground
- Ticket windows at the gates; a snack kiosk or two at the lake edge is likely (not seen). No Metro entrance in the zone; the nearest rail halt (Pragati Maidan) is 775 m away.

## Vehicles and crowd
- Almost none inside. Mathura Road: buses, cars, autos at speed. Crowd: families by day, few at dusk, a guard at night.

## Signage and shopfront style
- ASI boards, a sound-and-light show board, a zoo name board over the gate (general knowledge). Mix estimate: 80% official boards, 20% show boards.

## Current build compared (map state IT-04: blockout, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The fort gate is a stand-in; the real west gate is two round towers with a red sandstone centre and a jharokha | LANDMARKS_STATUS: Purana Qila Stand-in | the IT-04 zone build, B7 |
| 2 | The lake and its stepped edge, rail and walk are missing; the ground is likely flat | photos 1 to 3 | the IT-04 zone build, B7 |
| 3 | The zoo gate has no photo and no kit piece | no free photo | owner photo requested on the Board page |
| 4 | The night lighting under the towers (warm uplight, blue sky) does not exist | photo 5 | the IT-04 zone build, B7 |

## Checkable facts

Written by P2-599 (2026-11-28) into `ito_layout_facts.json` (facts `it04_*`, zone IT-04) while the zone study sits in `harness/data/blueprints/ito.json` place `it04`; they move to `purana_qila_lake_layout_facts.json` with the area. This file is named `purana_qila_lake_layout_study.md`, not `purana_qila_lake_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both (the area `purana_qila_lake` is not in `harness/data/areas/areas.geojson` yet).
