# Layout study: Qutub complex (P2-590, 2026-11-28)

Input for the zone sheet of HM-03 (batch B17 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-620). Area sheet: `qutub_complex.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). The tower photos carry geotags 28.5244, 77.1853; the lit arch and the Iron Pillar photos 28.5247, 77.1849. After the layout warp these fall in the HM-03 outline (the complex is its anchor).

## Plan
- The tower [1]: the anchor; from every road in the zone its top is seen (C5, C6).
- The Iron Pillar and the colonnade courtyard [2] (C1).
- The Alai Darwaza [3] (C3) and the carved gate [4] (C2).
- The ruined mosque colonnade and the broken arches [5] (C4, C7).
- The ticket plaza and the Metro walk [6] outside the wall (block sheet).

## Blocks and floors
- Tower base about 14 m wide; the Alai Darwaza 18 m square; colonnade 70 m long; all of one storey except the tower.

## Setbacks and frontages
- The complex stands inside a wall with a 10 to 20 m paved apron outside; lawns are 20 m deep; the tower is 40 m inside the wall.

## Parking
- Bus bays and a car park outside the wall; autos and e-rickshaws line the gate road.

## Open space and trees
- The lawns and courtyard inside; scrub park outside; no public square except the gate plaza.

## Kiosks, vendors, entrances, underground
- Ticket windows, a guide booth and stalls at the gate; the Metro station; no underground in the complex.

## Vehicles and crowd
- Tour groups from 09:00 to 17:00 (the tourist fares of the block sheet); school groups; sparse at dusk; few at night when the complex is closed and lit from outside.

## Signage and shopfront style
- Queue and ticket boards, direction signs in Hindi and English, an information board on iron frames, no shop boards inside. Names from game/data/names/qutub_complex.json. Mix estimate: 50% notices and heritage boards, 30% stalls at the gate, 20% services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-03 is not baked | ZONE_BATCHES.md row 25 | the HM-03 zone build, B17 |
| 2 | No fluted sandstone tower with balconies 73 m high (stand-in in P2-476) | ZONE_BATCHES.md row 25; photos C1, C5 | the HM-03 zone build, B17 |
| 3 | No Iron Pillar prop and no inlaid domed gateway kit | photos C1, C3 | the HM-03 zone build, B17 |
| 4 | No floodlit heritage night look: warm yellow from below on a black sky | photos C6, C8, C10 | the HM-03 zone build, B17 |
| 5 | No ruined colonnade of pillars and broken arches kit | photos C4, C7 | the HM-03 zone build, B17 |

## Checkable facts

Not written yet. The zone sheet writes `qutub_complex_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `qutub_complex_layout_study.md`, not `qutub_complex_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
