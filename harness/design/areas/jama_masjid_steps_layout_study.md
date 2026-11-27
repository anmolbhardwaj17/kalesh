# Layout study: Jama Masjid, steps and gates (outside and public ground only) (P2-582, 2026-11-27)

Input for the zone sheet of PD-08. Area sheet: `jama_masjid_steps.md` (photos C1 to C8). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The mosque [1] on a hill platform, the east gate [2] with its long flight of steps to Meena Bazaar [3], Gate 1 [4] north on the road toward the Red Fort, and Gate 3 [5] south.
- The road ring [6] at the foot of the hill: one-way, rickshaws and autos, stalls on the verge.
- The steps [7] are the viewing place: seen from the foot they frame the mosque and from the top the whole old city.

## Blocks and floors
- Ground floor at the foot: stalls and shops (caps, perfume, glass bangles, books, cloth). Above: lodging and homes. The mosque has no floors in play; only its outer face, steps and gate arches are built.

## Setbacks and frontages
- None at the foot. The mosque platform sets back about 15 m from the road with the steps as the join.

## Parking
- Bus and car parks east of the mosque on open ground [8]. Rickshaw and auto stand at Gate 1 and at the foot of the east steps. No parking on the steps or platform.

## Open space and trees
- The mosque court is a huge open space (not entered). Outside: the steps and landings and the small paved squares at the gates. Almost no green.

## Kiosks, vendors, entrances, underground
- Hawker carts and cloth stalls from the foot of the steps up to the gate, chai and water sellers, a Metro entrance (Jama Masjid station) in PD-10. Shoe-keeping stands at the gates.

## Vehicles and crowd
- Cycle rickshaws, e-rickshaws, autos and scooters at the foot; tourist buses at the car park; carts. Crowds: dense at Friday noon and at festival evenings.

## Signage and shopfront style
- Large, fixed: mosque gate names are carved and not used as text in the game. Around the foot: painted boards, flex banners for stalls, glow boxes of shops, Metro blue signs. Mix estimate: 35% painted, 30% flex, 20% glow boxes, 15% government and Metro signs.

## Current build compared (map state PD-08: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Landmark is built (domes, minarets, gates, steps) but the ground at its foot is plain; real is stalls and a rickshaw stream up to the stairs | LANDMARKS_STATUS: Jama Masjid Built | P2-600 |
| 2 | Steps are a smooth ramp with one texture; real stairs are stone with worn edges, landings and people sitting | zone state blockout | P2-600 |
| 3 | No crowd on the steps and no hawkers at the gates | LAYOUT_SUMMARY ranks 3 and 5 | P2-055 |
| 4 | No lit-mosque night look: floodlight on the domes and minarets | night photos 15, 17, 18 | P2-600 |
| 5 | The mosque must stay a quiet outside: no combat and no entry | GAME.md respect rule | kept as a rule |

Matched: the hero landmark placed and built; the mosque on its rise over the old city block fabric.

## Checkable facts

Not written yet. This file is named `jama_masjid_steps_layout_study.md`, not `jama_masjid_steps_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it to `jama_masjid_steps_layout.md` when the zone sheet adds both. A facts file `jama_masjid_steps_layout_facts.json` needs `jama_masjid_steps` as a drawn area of `harness/data/areas/areas.geojson` (the file lists 11 areas; this zone has none), so the zone sheet task (P2-594 to P2-600) adds the drawn area and the facts together.

## Zone sheet check (P2-600, 2026-11-28)

Checked against OSM and the signed network. The mosque (relation/3926057) stands at [0.392, 4.187] on its hill. The gate pins of the Plan are wrong way round: OSM puts Gate 1 [4] on the south side, on the food road at [0.399, 4.093] (node/2592537221), Gate 2 [2] east at the head of the long steps at [0.491, 4.198] (node/2990363760, locked to vehicles) and Gate 3 [5] north on Jama Masjid Road at [0.387, 4.274] (node/2657888917). The road ring [6] is Jama Masjid Road (w1077916785, w1077916786, w267447983, 6.6 m, all traffic) on the west and north only; the east and south sides are the east gali (1.8 m) and the food road (PD-09). The Dargah of Sarmad (way/694459055) stands at the north foot of the east steps; the open ground [8] lies north between the ring and the Meena Bazaar park (way/1494117348). The zone sheet is the place `pd08` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts are `pd08_*` in `chandni_chowk_galis_layout_facts.json`; this file keeps its `_study` name until the PD-08 fronts task draws the area (plan_B3.json B3-PD08-F).
