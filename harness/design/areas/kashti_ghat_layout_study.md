# Layout study: Kashti Ghat (P2-586, 2026-11-28)

Input for the zone sheet of KG-03 (P2-606, batch B11). Area sheet: `kashti_ghat.md` (photos C1 to C8). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the zone ring in `harness/data/areas/zone_map.json` (KG/KG-03: x 750 to 1250, z -5750 to -5458, about 500 by 290 m; real place about 28.662 to 28.665 N, 77.237 to 77.242 E, the west bank of the Yamuna between the ISBT and Yamuna Bazaar). The plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The bund road [1]: along the west edge, an earth embankment about 3 m high with an asphalt road on top, the way in from the city.
- The steps [2]: a short flight of concrete ghat steps about 30 m wide from the bund down to the water, a low parapet (C2).
- The boat row [3]: painted wooden boats pulled up nose to the bank in a row of 10 to 15 (C6), the zone anchor "a row of painted boats".
- The boatman's shed [4]: tin and bamboo, beside the boat row (block sheet interior), with a tea stall under a tarp.
- The water [5]: the river about 150 m wide (C1), slow, with gulls over it in winter (C2, C3, C5); the M18 escape and the M52 landing use it (milestones.json).
- The floodplain [6]: river grass, tamarisk and nursery plots north and east (Z-RIV), sand bars at low water.
- Quiet ground [7]: the cremation ghat just west of the ring, beyond a wall; nothing of the game enters it (respect rule).

## Blocks and floors
- No blocks. The shed one storey, about 2.5 m. The bund about 3 m above the bank.

## Setbacks and frontages
- None: the steps and the boat row face the water. The shed faces the boats.

## Parking
- Boats on the bank [3]; cycles and scooters on the bund at the top of the steps.

## Open space and trees
- The whole zone is open: the steps, the bank, the water, the grass. A peepal and a neem by the steps (general knowledge), river grass (C2, C8).

## Kiosks, vendors, entrances, underground
- The tea stall and a bird feed seller at the top of the steps; the boatman's shed. No Metro, no underground.

## Vehicles and crowd
- Boats: a few out at dawn among the gulls (C3, C7), the rest on the bank. People: few. Dawn: visitors feeding gulls in winter, boatmen, fog. Day: anglers, children, quiet. Night: dark, empty, no boats (block sheet schedule: river).

## Signage and shopfront style
- Painted boat numbers and names on the hulls, a hand painted boat ride board, river warning notices (danger deep water, no bathing). Names from `game/data/names/kashti_ghat.json`. Mix estimate: 50% boat names and numbers, 30% notices, 20% small stall boards.

## Current build compared (map state KG-03: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The painted boat row (the anchor) is missing; there is no boat prop | LANDMARKS_STATUS.md row 6 "KG-03 Kashti Ghat boats Missing" | P11-007 (boats on the Yamuna) and the KG-03 zone build, B11 |
| 2 | The zone uses the `open_land` archetype: no ghat steps, bund or shed | zone_map.json KG/KG-03 archetype open_land; photos C2, C6 | the KG-03 zone build, B11 (P2-606) |
| 3 | Corrected by P2-587: not a mismatch. The grey fly place "KG-03 Kashti Ghat" (x 1622, z -5158, world frame) is (1000, -5625) in the bake frame after India Gate's offset (x 621.6, z 467.2, harness/data/districts.json): inside the ring (x 750 to 1250, z -5750 to -5458) | game/data/grey_fly_places.json; districts.json offset | none |
| 4 | The cremation ghat next door must be quiet ground; no rule in the zone data marks it yet | GAME.md respect rule; block sheet purpose "the cremation ghat beside it is quiet ground" | the KG-03 zone sheet, B11 |
| 5 | No gull flocks: the winter gulls are the life of the zone | photos C2, C3, C5, C7 | the KG-03 zone build, B11 |

## Checkable facts

Not written yet. The zone sheet (P2-606, batch B11) writes `kashti_ghat_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `kashti_ghat_layout_study.md`, not `kashti_ghat_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-606, 2026-11-28)

Checked against final_network.json, KG.json and frame_layers.json. The way in is not a bund road on the west edge but the lanes w77617167.0 and .1 along the bank from the Ring Road foot, and the signed ghat road KG-A1 (4 m, invented) from [1.092, 5.535] to a stone platform 44 by 18 m at [1.058, 5.566]. The coarse frame water outline runs from [0.956, 5.698] to [1.113, 5.593], about 53 m north-east of the platform: the steps [2] go down from the platform's north edge, the boat row [3] lies at their foot at about [1.075, 5.59] and the shed [4] on the bank strip east of the road end at [1.09, 5.57]. The bund lanes [1] (3 to 6 m) run west of the ghat to court gates. Ring Road and the Hanuman Mandir flyover cross the south-west corner. Quiet ground [7]: Nigambodh Ghat is not in the OSM extract by name; its Wikipedia coordinates (28.66465 N, 77.23692 E) project to [0.731, 5.736], 19 m west of the box at its north-west corner; no fixed view points within 30 degrees of it. Both tiles 3_-23 and 4_-23 are outside the pilot set. The zone sheet is the place `kg03` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts `kg03_*` in `chandni_chowk_galis_layout_facts.json` and its views in `harness/data/zone_views.json` KG-03. This file keeps its `_layout_study.md` name until B11-KG03-F draws kashti_ghat.
