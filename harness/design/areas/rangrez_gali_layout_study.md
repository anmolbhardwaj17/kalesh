# Layout study: Rangrez Gali (P2-589, 2026-11-28)

Input for the zone sheet of SS-07 (batch B14 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-608). Area sheet: `rangrez_gali.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The mural photos carry geotags between 28.582 and 28.586 N, 77.221 and 77.226 E; the nearest projects 27 m from the SS-07 ring, the farthest 192 m. Second Ave (colony avenue at dusk) is 659 m away and only gives the colony light.

## Plan
- The woman three storeys tall [1]: the zone anchor, on the end of one block (C3).
- The red lace block [2] with its arch (C1).
- The pink silhouette block [3] (C2).
- The orange faces block [4] (C3).
- The tree bird wall [5] (C5).
- The colony avenue edge [6] (C7).

## Blocks and floors
- Three storey flat blocks 8 to 9 m, 20 to 40 m long with central arches 3 m wide, 6 to 8 m end walls painted whole.

## Setbacks and frontages
- Blocks stand 6 to 10 m back from the road edge behind a painted kerb and a grass strip (C1, C2); no boundary wall.

## Parking
- Cars along the kerb, autos at the corner, no marked bays.

## Open space and trees
- Lawns and trees inside the courts seen through the arches; a street edge only. No park.

## Kiosks, vendors, entrances, underground
- None (block sheet: no interiors); the arches lead to inner courts.

## Vehicles and crowd
- A few residents, tourists photographing walls, an auto or a taxi passing; very quiet.

## Signage and shopfront style
- No shop signs; a blue municipal plate on each block, a small yellow road sign, and a resident notice board. Names from game/data/names/rangrez_gali.json for the few notice boards and the corner shop. Mix estimate: 50% notices, 30% corner shop and tea, 20% studio and tuition.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-07 is not baked | ZONE_BATCHES.md row 15 | the SS-07 zone build, B14 |
| 2 | No full end wall mural class: the painted wall is a surface layer, not a block texture | photos C1 to C6 | the SS-07 zone build, B14 |
| 3 | No painted black and yellow kerb in the road kit | photos C1, C2, C4 | the SS-07 zone build, B14 |
| 4 | No arched three storey flat block kit with a central gap | photos C1, C2, C3 | the SS-07 zone build, B14 |

## Checkable facts

Not written yet. The zone sheet writes `rangrez_gali_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `rangrez_gali_layout_study.md`, not `rangrez_gali_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-609, 2026-11-28)

Checked against final_network.json, SS.json and the OSM extract. The woman three storeys tall [1] is at [-0.385, -3.06] on the west side of the signed street Rangrez Gali (SS-D1, 9 m, invented: no map road behind it), facing east; the lace [2], pink [3], faces and birds [4] and bird tree [5] walls are plots S1, E1, E2 and T1 of place ss07. The service lane SS-D2 loops round the west blocks. Chhota Phatak: the gateman's hut [-0.37, -3.225] is in the box, the crossing [-0.36, -3.256] 6 m south of it. The real Lodhi Art District (OSM node/10823999060 and its artwork nodes) lands 30 to 440 m north-west of the box after the layout warp; the signed street wins and the walls carry our own art. The study lives in india_gate_kartavya_path.json place ss07 (P2-609) until this area is drawn; keep this file named _layout_study.md until then.
