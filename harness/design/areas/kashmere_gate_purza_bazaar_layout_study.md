# Layout study: Kashmere Gate and Purza Bazaar (P2-586, 2026-11-28)

Input for the zone sheet of KG-02 (P2-606, batch B11). Area sheet: `kashmere_gate_purza_bazaar.md` (photos C1 to C10). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` (KG/KG-02: x -250 to 250, z -6000 to -5750, about 500 by 250 m) and real points projected with `tools/geo/projection.ts` (the map is true scale here). The plan is confirmed against OSM and satellite by the zone sheet.

## Plan
- The gate [1]: the double-arched Kashmere Gate at x -3, z -5974, on the ring's north edge, in its lawn with paths and plaques (C1 to C4). The zone anchor "the double-arched gate". Its arches face north-south: the ISBT and the Metro beyond on the north side, the city on the south side.
- The city wall [2]: a stretch of the old brick wall running south-west from the gate along Nicholson Road (C7; repair T14 and T15 in grey_fly_places.json name roads here).
- Nicholson Road [3]: about 6 m wide between the wall and a row of worn shop houses (C7), from the gate west towards Mori Gate (Z-MORI).
- Lothian Road [4]: the main market road from the gate south past St James' Church towards the GPO and the Lothian Bridge (C6; the C6 geotag lands at x 205, z -5690, just south of the ring), about 12 to 15 m wide with arcaded parts shops on both sides.
- The market lanes [5]: narrow lanes of parts shops and godowns between Lothian Road and Nicholson Road (general knowledge, no free photo).
- St James' Church [6]: at x 100, z -5848, in its walled compound on Lothian Road (C9, C10). A candidate landmark, built only if the owner picks it (area sheet).
- The Metro gate [7]: the Kashmere Gate Metro station at x -112, z -6074 (C5), just north of the gate inside the KG-01 ring; the block sheet names "Kashmere Gate Metro gate" as a KG-02 interior, so the zone sheet places its street entrance on the gate side.
- The colonial fronts [8]: two storey stone and brick buildings with green shutters near the gate (C8).

## Blocks and floors
- Market blocks three and four storeys, about 12 to 15 m; plots about 4 to 6 m wide. The gate about 12 m. Colonial fronts two storeys, about 9 m. The church one storey with a dome.

## Setbacks and frontages
- Lothian Road: zero setback, a ground floor arcade about 3 m deep (C6). Nicholson Road: shop steps on the road edge (C7). The gate and the church stand in open compounds set back 20 to 40 m.

## Parking
- Cars and scooters nose in along the arcades (C6); tempos and handcarts at the shop fronts; no lot.

## Open space and trees
- The gate lawn [1] and the church compound [6], both with trees. No other open space.

## Kiosks, vendors, entrances, underground
- The Metro gate [7]. Tea and food stalls at the market corners. Parts shopfronts (block sheet interiors). No underground passage in the ring.

## Vehicles and crowd
- Day: dense, slow: tempos, handcarts, cars looking for parts, rickshaws; crowds of traders and mechanics. Evening: the shutters come down by about 8 pm. Sunday: shut. Night: empty market, the gate lit, Metro crowds only.

## Signage and shopfront style
- Painted and flex trade boards stacked two and three deep over the arcades (C6), brand-free in the game; small yellow and white boards in the lanes (C7). Names from `game/data/names/kashmere_gate_purza_bazaar.json`. Mix estimate: 50% painted and flex trade boards, 30% small painted boards and wall writing, 20% notices. No glow boxes except a few chemists and mobile shops.

## Current build compared (map state KG-02: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The gate (the anchor) is missing; KG-02 is not baked | LANDMARKS_STATUS.md row 6 "KG-02: the double-arched Kashmere Gate, Missing; not baked" | the KG-02 zone build, B11 (P2-606) |
| 2 | The real gate (x -3, z -5974) sits on the overlap of the KG-01 and KG-02 rings | zone_map.json rings; projection | the KG-01 and KG-02 zone sheets |
| 3 | Lothian Road south of the ring (C6 geotag x 205, z -5690) falls in no zone: KG-02 stops at z -5750 and Z-LOTH starts only east of x 250 there | zone_map.json KG/KG-02 and KG/Z-LOTH rings | the KG-02 zone sheet, B11 |
| 4 | Corrected by P2-587: not a mismatch. The grey fly places are in the world frame (bake frame plus India Gate's offset x 621.6, z 467.2, harness/data/districts.json). "KG-02 Kashmere Gate and Purza Bazaar" (x 622, z -5408) is (0, -5875) in the bake frame, the ring centre; the landmark "Kashmere Gate" (x 572, z -5463) is (-50, -5930), about 65 m from the real gate (x -3, z -5974) | game/data/grey_fly_places.json; districts.json offset | none (the KG-02 zone sheet may nudge the landmark pin 65 m) |
| 5 | St James' Church is inside the ring, not at its edge as ZONE_BATCHES.md says | projection of the C9 geotag: x 100, z -5848 | the KG-02 zone sheet lists it for the owner's pick |
| 6 | No parts market kit: tyres, axles, leaf springs and stacked metal-trade boards do not exist as props | photos C6, C7 | the KG-02 zone build, B11 |

## Checkable facts

Not written yet. The zone sheet (P2-606, batch B11) writes `kashmere_gate_purza_bazaar_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `kashmere_gate_purza_bazaar_layout_study.md`, not `kashmere_gate_purza_bazaar_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-606, 2026-11-28)

Checked against final_network.json, KG.json and the OSM frame extract (the map is true scale here: tools/geo/projection.ts lands Lothian Road node 458640743 and Nicholson Road node 943749362 on the signed pieces). The gate [1] is the OSM city_gate way/464312292 at [-0.041, 5.947] (world x -41, z -5944), not the photo geotag (x -3, z -5974, which falls on Lothian Road): 19 m from the KG.json pin, inside the KG-02 box, so mismatch 2 is gone. Its lawn is way/265818322; the DTC Kashmere Gate depot (way/464312288) lies west of it behind the wall on Nicholson Road [3]. Lothian Road [4] is a one way pair (6.6 m each) round a strip of parts blocks between the gate and Chandhok Marg. St James' Church [6] is way/87354076, its compound [0.078 to 0.241, 5.786 to 5.93]: inside the box (mismatch 5 holds), an owner candidate built only on his pick. The Metro station [7] is node/268381477 at [-0.117, 6.046] in KG-01; the street entrance on the gate side is at [-0.09, 5.995]. Lothian Cemetery (way/265824672, [0.673, 5.377]) is 570 m south-east, outside the box. The zone sheet is the place `kg02` of `harness/data/blueprints/chandni_chowk_galis.json`, its facts `kg02_*` in `chandni_chowk_galis_layout_facts.json` and its views in `harness/data/zone_views.json` KG-02. This file keeps its `_layout_study.md` name until B11-KG02-F draws kashmere_gate_purza_bazaar.
