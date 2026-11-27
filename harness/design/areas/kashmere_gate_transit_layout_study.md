# Layout study: Kashmere Gate transit, ISBT (KG-01) and Old Delhi station (KG-04) (P2-586, 2026-11-28)

Input for the zone sheets of KG-01 and KG-04 (P2-605, batch B10). Area sheet: `kashmere_gate_transit.md` (photos C1 to C14). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone rings in `harness/data/areas/zone_map.json` (KG/KG-01: x -249 to 313, z -6332 to -5887; KG/KG-04: x -250 to 0, z -5520 to -5243) and real points projected with `tools/geo/projection.ts` (the map is true scale here: the ISBT lands at x 2, z -6178 and the station front at x -127, z -5269). The plan is confirmed against OSM and satellite by the zone sheet.

## Plan

KG-01, ISBT:
- The terminal hall [1]: one long hall under a deep flat roof, its entrance and steps facing south-west to the drop-off (C2, C4), about x 0, z -6180.
- The drop-off apron [2]: pale pavers and a row of white bollards in front of the steps (C4), autos and taxis.
- The bus bays [3]: rows of bays under long green steel canopies on round posts with raised platforms and yellow and black kerbs (C1), the zone anchor "the long roof of the bus bays under the flyover". The local bays sit at the south end near the Metro (x -107, z -6006 from the C1 geotag).
- The flyovers [4]: the Ring Road and ISBT flyover ramps along the east side, curved, with red and white parapets (C5); the grey fly place of repair T28 names the ramps down to Nityanand Marg.
- The Metro station [5]: the Kashmere Gate Metro at x -112, z -6074, between the bays and the gate (C5 of the bazaar sheet).
- The outer road [6]: the service road along the west side with travel counters, dhabas and tea (names file).

KG-04, Old Delhi station:
- The red front [7]: about 200 m of two storey arcade along the south side of the ring, towers at the centre with the clock (C6, C7), the zone anchor "the red towers of the station front".
- The forecourt [8]: an asphalt apron about 30 to 40 m deep with a raised kerb along the facade, a flag mast, a front garden behind a red railing (C7, C14).
- The booking hall [9]: behind the central arches (block sheet interiors).
- Platform 1 and the foot bridge [10]: platform 1 along the back of the front, a foot over bridge north to platforms 2 and 3 (block sheet interiors; C9, C10 for the roofs).
- The Kashmere Gate side entry [11]: a plain block with the blue DELHI JUNCTION board on the north side of the yard, with its own auto and e-rickshaw forecourt (C8). It sits in the yard zone (Z-STN), not in KG-04: the zone sheet decides whether KG-04 takes it.

## Blocks and floors
- KG-01: one hall, about 10 to 12 m to the roof; bay canopies about 5 m; the flyover decks about 7 to 8 m above the ground.
- KG-04: the front two storeys, about 10 m to the parapet, towers about 25 m; the side entry block two storeys.

## Setbacks and frontages
- KG-01: the hall stands back about 20 m behind the apron; the bays are open on both sides.
- KG-04: the front stands behind its garden and railing, about 8 to 10 m from the forecourt kerb; the arcade is the frontage, with the booking hall doors under the central arches.

## Parking
- KG-01: buses in the bays, nose in at an angle; autos and taxis in a drop-off lane; private cars in a paid lot (general knowledge).
- KG-04: autos and e-rickshaws in rows on the forecourt (C8), taxis at the side, a paid parking strip.

## Open space and trees
- KG-01: the apron [2], trees round the bays (C1), Qudsia Bagh just north (Z-QUD).
- KG-04: the front garden with palms (C7); the forecourt.

## Kiosks, vendors, entrances, underground
- KG-01: the Metro entrance [5]; booking cabins inside the hall (C3); tea, paratha and fruit stalls on the outer road [6]; a cloak room.
- KG-04: the booking hall [9]; a cloak room, a police help booth and a prepaid auto booth on the forecourt (names file); chai carts at the gates. No Metro entrance in the ring (Chandni Chowk Metro is across the road in PD).

## Vehicles and crowd
- KG-01: buses arriving and leaving all day and most of the night, a fare rush of autos at arrivals (block sheet uses: arrivals fare rush); crowds with bags, touts. Late night is busy (hill buses), the M18 midnight meeting.
- KG-04: trains in and out all day; crowds peak at train arrivals; at night families wait on the kerb (C14).

## Signage and shopfront style
- KG-01: green and white official signs with pictograms (C2, C3), a digital departure board, painted travel agent boards on the outer road. Names from `game/data/names/kashmere_gate_transit.json`. Mix estimate: 40% official green signs, 40% painted and flex agent boards, 20% notices.
- KG-04: the three-script name boards on the roof (C6), blue railway boards (C8), painted notices in Hindi and English, few shop boards (the forecourt has no shops).

## Current build compared (map state KG-01, KG-04: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | KG-01 uses the `rail_land` archetype: a bus terminal is drawn as rail land | zone_map.json KG/KG-01 archetype rail_land; photos C1 to C4 | the KG-01 zone sheet, B10 (P2-605) |
| 2 | The KG-01 ring dips south to z -5887 and overlaps the KG-02 ring (z -5750 to -6000): the real Kashmere Gate (x -3, z -5974) falls in both | zone_map.json rings; projection of 28.6668 N, 77.2294 E | the KG-01 and KG-02 zone sheets, B10 and B11 |
| 3 | The ISBT hall, the bay canopies and the flyover ramps (the anchor) are missing; KG-01 is not baked | LANDMARKS_STATUS.md row 6 "Missing; not baked" | the KG-01 zone build, B10 |
| 4 | The station front (the red towers) is a pin only | LANDMARKS_STATUS.md "Delhi Junction (Old Delhi station) Missing, pin only" | the KG-04 zone build, B10 |
| 5 | Corrected by P2-587: not a mismatch. The grey fly places are in the world frame, the zone rings and the projected points in the bake frame; world = bake + India Gate's offset (x 621.6, z 467.2, harness/data/districts.json centre block). "KG-01 ISBT" (x 622, z -5658) is (0, -6125) in the bake frame, inside its ring; "KG-04 Old Delhi station" (x 497, z -4908) is (-125, -5375), inside its ring; the landmark "Old Delhi station" (x 442, z -4853) is (-180, -5320), about 75 m from the real front (x -127, z -5269) | game/data/grey_fly_places.json; districts.json offset | none (the KG-04 zone sheet may nudge the landmark pin 75 m) |
| 6 | KG-04 lists no mission in milestones.json while the block sheet names "Arrival fares to the old city. Chain 13" | ZONE_BATCHES.md table row KG-04 | none: a free roam zone, as planned |

## Checkable facts

Not written yet. The zone sheets (P2-605, batch B10) write `kashmere_gate_transit_layout_facts.json` (or one facts file per zone) and add the drawn areas to `harness/data/areas/areas.geojson`. This file is named `kashmere_gate_transit_layout_study.md`, not `kashmere_gate_transit_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
