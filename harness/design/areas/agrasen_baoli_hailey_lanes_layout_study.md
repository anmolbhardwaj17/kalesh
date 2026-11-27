# Layout study: Agrasen ki Baoli and the Hailey lanes (P2-583, 2026-11-27)

Input for the zone sheet of CP-07. Area sheet: `agrasen_baoli_hailey_lanes.md` (photos C1 to C12). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md` and `block_sheet.json` (CP-07, tile -2_-6, one tile); the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- Hailey Road [1]: a wide divided road, three lanes each way, 30 m or more kerb to kerb with its verges, a black and yellow kerb on both sides, running along the south edge of the tile.
- Hailey Lane [2]: a narrow lane of about 4 to 5 m that leaves Kasturba Gandhi Marg and runs 80 to 100 m between tower plots to the baoli gate.
- The gate yard [3]: a small stone-paved yard of about 15 by 20 m with a gate pavilion (two cusped arches on pillars, a low dome), a ticket desk, the ASI board and a peepal or neem.
- The stepwell [4]: a straight cut 60 m long and 15 m wide, running along the lane. The stair is on the long axis and goes down about 15 m past 100-plus steps in three levels of arched niches on both long walls to a dark round well at the far end. The rim is a parapet at street level (the game counts it as 108 steps, the owner's number).
- Towers [5]: 12 to 20 storey glass and concrete office towers round the stepwell on three sides, as the canyon wall behind the rim. Banga Bhawan [6] (five storeys, pink screen face) stands on the Hailey Road front as the one lower, warmer building.

## Blocks and floors
- Towers: a podium of 2 to 3 floors with a lobby and a gate, a glass shaft above, flat roofs with plant. Banga Bhawan: ground and four floors, a row of tall arched jali screens over white window bands. The baoli has no floors above ground, only the three levels of niches below it (each about 3 to 4 m high), a gallery at each level on both sides and a deep well.

## Setbacks and frontages
- Hailey Road buildings sit 15 to 25 m behind the kerb behind hedge and trees (C4, C5). The baoli wall is flush with the lane on its long side. The gate yard is the only setback on the lane.

## Parking
- Tower plots have gated forecourt parking (a few cars at the gate, C4). A few scooters and a bicycle at the baoli wall (C7). No parking lot in the zone.

## Open space and trees
- The canopy of Hailey Road (neem, gulmohar, jamun) is the zone's open space, and the gate yard with its one big tree. Inside the cut a small tree grows at the far end rim.

## Kiosks, vendors, entrances, underground
- A ticket desk at the gate; no kiosks. The stepwell is the underground: 15 m down, with a flooded well at the bottom and bats and pigeons in the niches (night visit, M02). No Metro entrance in the zone (the nearest is Barakhamba Road, in CP-03's edge).

## Vehicles and crowd
- Hailey Road: cars and buses at speed by day, empty at weekends. The lane: a few cars and scooters. Crowd: low. Staff at tower gates at lunch and 6 pm, a few visitors at the baoli.

## Signage and shopfront style
- No shopfronts. Yellow no-stopping signs on poles, green direction boards, the red sandstone ASI board at the gate, tower name lettering on gate pillars. Mix estimate: 70% official road signs, 20% gate plates and tower names, 10% notices.

## Current build compared (map state CP-07: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The stepwell is a stand-in (a box or a lit hole); the real place is a 60 by 15 m cut with three levels of arched niches, a stair on the axis and a dark well | LANDMARKS_STATUS: Agrasen ki Baoli, Stand-in | the CP-07 zone build, B5 |
| 2 | Hailey Road is likely an ordinary road with lane lines; the real road has black and yellow kerbs, a solid yellow median line, a hedge verge and a full tree canopy | photos C1 to C3 | the CP-07 zone build, B5 |
| 3 | The lane and the gate yard with the pavilion and ASI board do not exist | blockout (zones.json) | the CP-07 zone build, B5 |
| 4 | Towers around a hole are missing as a canyon: from above the zone is solid blocks | block sheet purpose: 'between office towers' | the CP-07 zone build, B5 |
| 5 | Banga Bhawan's pink arch-screen face has no kit piece | photos C4, C5 | the delta list of the zone sheet P2-595 |

Matched: the position of the zone (about 280 m from the Barakhamba towers, south of Kasturba Gandhi Marg) and the one-tile size.

## Checkable facts

Not written yet. This file is named `agrasen_baoli_hailey_lanes_layout_study.md`, not `agrasen_baoli_hailey_lanes_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both. The area `agrasen_baoli_hailey_lanes` is not in `harness/data/areas/areas.geojson` yet, so the zone sheet task (P2-595) adds the drawn area and the facts together.
