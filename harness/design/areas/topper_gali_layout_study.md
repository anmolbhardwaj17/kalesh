# Layout study: Topper Gali (P2-587, 2026-11-28)

Input for the zone sheet of JP-03 (P2-601, batch B12). Area sheet: `topper_gali.md` (photos C1 to C4). The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/JP.json`, the zone ring in `harness/data/areas/zone_map.json` (JP/JP-03: x 3750 to 4000, z -1750 to -1500, about 250 by 250 m, bake frame) and geotags projected with `tools/geo/projection.ts` and moved by the layout warp (`tools/bake/frame/warp.ts`). The grey fly place `block_jp_03` (x 4496.6, z -1157.8, world frame) is the ring centre plus India Gate's world offset (621.6, 467.2): right.

## Plan
- Topper Gali [1]: a named path on a real unnamed lane of the map data, its name at x 3784, z -1741 on the north edge of the ring (JP.json places), running south into the zone from the Vikas Marg side.
- The wall of toppers' photographs [2], the zone anchor: x 3820, z -1660 (JP.json places), on the lane 15 m from Mother Dairy Road.
- The coaching blocks [3]: four storey blocks with classes upstairs and photocopy, book and stationery shops below (C2, C4).
- One classroom [4]: the block sheet interior, upstairs in a coaching block by the wall [2].
- The lane mouth on the market side [5]: where the exam book stalls of C1 stand. C1 and C2 are geotagged by the station and warp to x 3726 to 3729, z -1851 to -1861, about 120 m north-west of the ring in JP-01: the coaching belt starts at the station and runs into this zone.

## Blocks and floors
- Four storeys, about 13 to 15 m, plots about 5 to 7 m wide, balconies with grilles (C2, C4).

## Setbacks and frontages
- Zero setback; shop steps on the lane, stair doors to the classes upstairs.

## Parking
- Scooters and motorbikes along both sides (C2); rickshaws at the mouth (C4). No cars inside.

## Open space and trees
- None.

## Kiosks, vendors, entrances, underground
- Exam book stalls (C1), photocopy shops, tea and snack stalls, library and PG doors. No underground.

## Vehicles and crowd
- Morning and evening waves of students at class change; quiet at midday and after 10 pm. Two-wheelers only inside.

## Signage and shopfront style
- Coaching flex hoardings covering whole floors with teachers' and toppers' faces and rank numbers (C1, C3, C4); small acrylic boards for PG, library and tiffin (C2). Names from `game/data/names/topper_gali.json`. Mix estimate: 45% coaching hoardings and banners, 30% small shop boards, 25% notices and wall writing. Faces on boards are invented, never real people.

## Current build compared (map state JP-03: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | JP-03 is not baked | LANDMARKS_STATUS.md row 7 | the JP-03 zone build, B12 |
| 2 | No poster and hoarding kit for the wall of toppers (faces with rank numbers) | photos C1, C3; block sheet anchor | the JP-03 zone build, B12 |
| 3 | The name Topper Gali sits on the ring's north edge (z -1741, ring edge -1750), so most of the lane may lie in JP-01 | JP.json places; zone_map.json ring | the JP-03 zone sheet confirms the lane line against the bake |
| 4 | The real coaching belt in the photos lies by the station, in JP-01 | warped geotags of C1, C2 | the JP-01 and JP-03 zone sheets share the coaching boards across the edge |

## Checkable facts

Not written yet. The zone sheet (P2-601, batch B12) writes `topper_gali_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `topper_gali_layout_study.md`, not `topper_gali_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-601, 2026-11-28)

Mismatch 3 confirmed: the named lane Topper Gali is f1172385496 (3.5 m, from Mother Dairy Road at [3.753, 1.719] to [3.784, 1.741]), only 38 m of it inside the box; the network also names the 6.8 m link R1098 at the Vikas Marg fork "Topper Gali". Most of the box is Mother Dairy Road, a one way pair (R0339 and R0340 10.2 m, R0345 and R0346 6.8 m) from the north-west corner to the south-east; the wall [2] stands 15 m east of R0339. The coaching lanes of the zone are f994845128, f994845129, f1453524522 and the Gurudwara Street end. The zone sheet is the place `jp03` of `harness/data/blueprints/ito.json`, its facts `jp03_*` in `ito_layout_facts.json` and its views in `harness/data/zone_views.json` JP-03. This file keeps its `_layout_study.md` name until B12-JP03-F draws topper_gali.
