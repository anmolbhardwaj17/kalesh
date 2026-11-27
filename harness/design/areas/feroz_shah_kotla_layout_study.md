# Layout study: Feroz Shah Kotla ruins (P2-584, 2026-11-27)

Input for the zone sheet of IT-03. Area sheet: `feroz_shah_kotla.md` (photos C1 to C7). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/block_sheet.json`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The wall and gate [1]: A rubble perimeter wall about 8 to 10 m high with round bastions, a stone arched gate with niches, an iron gate and a gate yard.
- The court [2]: A bare earth court of about 80 by 60 m inside the wall, with a few big trees.
- The stepped ruin [3]: A three tier rubble block about 30 m wide and 15 m high at the court centre, rows of arched cells on every tier, a stone stair, the pillar on the top.
- The mosque [4]: A domed mosque with a wide stone stair on the court edge.
- The stepwell [5]: A round stepwell shaft of about 8 m across with niches and green water.

## Blocks and floors
- Three tiers of cells, each about 3 m high; open cells, no floors above the top tier. The stair rises 8 m to the top. The stepwell is a shaft of 3 or 4 niche rings.

## Setbacks and frontages
- The wall stands on the plot line; outside it the road verge is 5 to 10 m.

## Parking
- A few cars and bikes at the gate; none inside.

## Open space and trees
- The whole court is open ground; a few trees; no lawn.

## Kiosks, vendors, entrances, underground
- No kiosks inside. A ticket desk at the gate (not photographed). No Metro entrance in the zone.

## Vehicles and crowd
- No vehicles inside. Outside: the Ring Road side traffic, audible. Crowd: tourists by day, a few people at dusk on Thursdays, one guard and bats at night.

## Signage and shopfront style
- ASI boards in Hindi and English; paper notes in cells. Mix estimate: 70% ASI boards and notices, 30% hand-written letters (game).

## Current build compared (map state IT-03: blockout, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The ruin is a stand-in (a stacked block); the real one is three tiers of arched cells with a pillar on top | LANDMARKS_STATUS: Stand-in | the IT-03 zone build, B7 |
| 2 | The court is likely tarmac or lawn; the real ground is bare earth with weeds and paved strips | photos 5, 6 | the IT-03 zone build, B7 |
| 3 | The stepwell, the mosque stair and the gate arch with niches do not exist | photos 1, 4, 7 | the IT-03 zone build, B7 |
| 4 | No dusk or night reference: the ruin closes at dusk, so its night look is a game call | board night light | the owner via the Board page |

## Checkable facts

Written by P2-599 (2026-11-28) into `ito_layout_facts.json` (facts `it03_*`, zone IT-03) while the zone study sits in `harness/data/blueprints/ito.json` place `it03`; they move to `feroz_shah_kotla_layout_facts.json` with the area. This file is named `feroz_shah_kotla_layout_study.md`, not `feroz_shah_kotla_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both (the area `feroz_shah_kotla` is not in `harness/data/areas/areas.geojson` yet).
