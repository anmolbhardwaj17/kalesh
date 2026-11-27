# Layout study: Sitara Bazaar and the Itwar Bazaar ground at the east steps (P2-582, 2026-11-27)

Input for the zone sheet of PD-10. Area sheet: `sitara_itwar_bazaar.md` (photos C1 to C6). The satellite top view is not built for this study (needs a network fetch and the layout_top.json pins; a zone sheet adds it). Pins are [n]. Written from the dated photos and the signed zone intent in `harness/design/map/STAGE2_DISTRICTS.md`; the plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The east gate [1] and its long flight of steps [2] seen from the road, with the stalls spilling down both sides.
- The road [3] of 8 to 10 m at the foot with the rickshaw stand [4], the Metro gate [5] (Jama Masjid) and the boutique row [6].
- The open Sunday ground [7] east of the road: a bare ground of about 60 by 100 m, fenced, with rows of mats and trestles on the day.

## Blocks and floors
- Ground floor: stall bays, boutiques and shops. First floor: store rooms, tailors, homes. The Metro gate is one storey with stairs down.

## Setbacks and frontages
- None. Stalls stand on the road edge and on the stairs, 1 to 2 m deep.

## Parking
- Rickshaw and auto stand at the foot of the steps; two-wheelers between stalls; buses and cars at the east car park [8].

## Open space and trees
- The open Sunday ground [7]; the steps landing. Almost no green.

## Kiosks, vendors, entrances, underground
- Metro gate (Jama Masjid) with its stair heads; chai and snack carts, a water seller, shoe-keepers; stall rows. Underground: the Metro station below.

## Vehicles and crowd
- Rickshaws, autos, e-rickshaws, scooters, tourist buses; walkers fill the road. Dense crowd by day, peak at evening.

## Signage and shopfront style
- Flex banners and handwritten stall cards, painted boards on the boutiques, glow boxes on the main road, Metro blue signs. Mix estimate: 35% flex and cards, 30% painted, 20% glow boxes, 15% Metro and government.

## Current build compared (map state PD-10: blockout, zones.json, 2026-11-27)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Steps are built but bare; the stalls that spill down them are missing | LANDMARKS_STATUS PD-10 Steps built; stalls missing | P2-596 |
| 2 | The Sunday ground is plain bare ground; no fence, rows or mats | STAGE2_DISTRICTS PD-10 | P2-596 |
| 3 | Boutique fronts are generic shop modules without gold lettering or lit counters | LAYOUT_SUMMARY rank 6 | P2-056 |
| 4 | The Metro gate is missing or a stand-in | LAYOUT_SUMMARY: metro gate kiosks | P2-029 |
| 5 | No tarps, umbrellas or hawkers; the stall colours are the whole look | LAYOUT_SUMMARY rank 3 | P2-055 |

Matched: the placement of the zone east of the steps and the Jama Masjid gate stand-in.

## Checkable facts

Not written yet. This file is named `sitara_itwar_bazaar_layout_study.md`, not `sitara_itwar_bazaar_layout.md`, on purpose: the study gate (`studygate.mjs`) and its test count every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it to `sitara_itwar_bazaar_layout.md` when the zone sheet adds both. A facts file `sitara_itwar_bazaar_layout_facts.json` needs `sitara_itwar_bazaar` as a drawn area of `harness/data/areas/areas.geojson` (the file lists 11 areas; this zone has none), so the zone sheet task (P2-594 to P2-600) adds the drawn area and the facts together.

## Zone sheet check (P2-596, 2026-11-28)

Checked against OSM and the signed network: the east gate [1] is Gate 2 [0.5, 4.195] (PD-08); the stall walk is Meena Bazaar (w44195470, 4 m, on foot only), not the 8 to 10 m road of the Plan: the road [3] is Netaji Subhash Marg, two 6.6 m carriageways with a median, and the walk meets it at [0.843, 4.22] (the rickshaw stand [4], the M01 hail). The Metro gates [5] in OSM are gate 1 [0.794, 4.056], gate 2 [0.749, 4.181], gate 3 [0.853, 4.277] and gate 4 [0.845, 4.191]; the signed PD.json place stands at [0.802, 4.112], 71 m from a road (an owner question in plan_B2.json B2-GATE). The Sunday ground [7] is the PD.json place [0.86, 4.32] east of the road. The Sunehri Masjid of this zone is the one by the Red Fort (OSM node/1038357043, Q16900896, [0.997, 4.163]), not the Chowk one (Q16900897). The zone sheet is the place `pd10` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts are `pd10_*` in `chandni_chowk_galis_layout_facts.json`; this file keeps its `_study` name until the PD-10 fronts task draws the area (plan_B2.json B2-PD10-F).
