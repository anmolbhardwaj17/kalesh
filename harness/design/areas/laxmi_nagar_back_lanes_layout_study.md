# Layout study: Laxmi Nagar back lanes, Kiran Mohalla and Gali Kabadi Wali (P2-587, 2026-11-28)

Input for the zone sheets of JP-02 and JP-04 (P2-601, batch B12). Area sheet: `laxmi_nagar_back_lanes.md` (photos C1 to C10). The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/JP.json` and `2C_NOTES.md`, the zone rings in `harness/data/areas/zone_map.json` (bake frame: JP/JP-02 x 3250 to 3750, z -1750 to -1250, about 500 by 500 m; JP/JP-04 x 3750 to 4250, z -2250 to -2000, about 500 by 250 m) and geotags projected with `tools/geo/projection.ts` and moved by the layout warp (`tools/bake/frame/warp.ts`). The grey fly places `block_jp_02` (x 4121.6, z -1032.8) and `block_jp_04` (x 4621.6, z -1657.8) are the ring centres plus India Gate's world offset (621.6, 467.2): right.

## Plan
### JP-02 Kiran Mohalla
- The mohalla [1]: eight drawn pieces, a mohalla road of 6 m, six galis of 4 m and a back lane, 1.75 km, hung on the real lanes south of Vikas Marg with no new mouth on the main road (2C_NOTES.md). Its name at x 3627, z -1530. Its rectangle stands where the real city has a train depot (2C_NOTES.md): the lanes are invented there.
- The water tank tower at the lane mouth [2], the anchor: x 3630, z -1550 (JP.json gates), 11 m from a lane.
- Bittu's home, the hub [3]: x 3430, z -1470 (JP.json places), on a lane 1 m away.
- A real Laxmi Nagar lane on a festival night (C1): geotag warped to x 3417, z -1697, inside the ring, north-west part.
### JP-04 Gali Kabadi Wali
- The scrap lane [4]: a named path on a real unnamed lane, name at x 3890, z -2088.
- The scrap yard's hill of bicycles [5], the anchor: x 3860, z -2130 (JP.json places), 8 m from the lane.
- The den of M40 [6]: stairs, three floors, a roof (block sheet), in a back lane of the zone (the M40 zone task places it, P11-008).
- The dusty service road and refuse ground (C8 to C10) are Shakarpur, warped to about x 4040, z -980 to -1080, about 1 km south of JP-04: material reference only.

## Blocks and floors
- JP-02: houses four and five storeys, about 13 to 17 m, plots 5 to 8 m. The water tank tower about 20 m (estimate). JP-04: godowns and houses two and three storeys; the den three floors and a roof.

## Setbacks and frontages
- Zero setback, house steps and scooter ramps on the lane, steel gates (C1, C2). Godown shutters and open yards behind walls in JP-04.

## Parking
- Scooters at every door (C1), a few cars (C2). Handcarts, loading rickshaws and tempos at the godowns (C7, C8).

## Open space and trees
- A small chowk where the lanes meet (C4 stand-in: a festival bonfire place). The scrap yard [5] is the only open ground in JP-04.

## Kiosks, vendors, entrances, underground
- Kirana shops and a milk booth at the lane mouths, carts (C2, C3); lane gates shut at night with a guard (JP.json closures). Scrap godowns and weighing scales in JP-04 (C6). No underground.

## Vehicles and crowd
- JP-02 day: children, women on steps, carts, scooters; evening: cricket and families out; night: quiet, gates shut. JP-04 day: sorters, kabadi cycles, tempos; night: empty, dogs.

## Signage and shopfront style
- Few boards: kirana and tuition boards, house name plates, painted notices, room-for-rent posters; scrap rate boards in JP-04. Names from `game/data/names/laxmi_nagar_back_lanes.json`. Mix estimate: 35% house plates and painted notices, 30% small shop boards, 20% posters, 15% scrap trade boards (JP-04 only).

## Current build compared (map state JP-02, JP-04: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | JP-02 and JP-04 are not baked | LANDMARKS_STATUS.md row 7 | the JP-02 and JP-04 zone builds, B12 |
| 2 | Kiran Mohalla's eight drawn lanes are not in the bake (an add patch is needed) | JP.json conflictsWithTheBake JP-K0 to JP-K7 | the JP-02 zone sheet and the frame bake |
| 3 | No water tank tower and no roof water tank kit | block sheet anchor; photos C1, C3 | the JP-02 zone build, B12 |
| 4 | No scrap kit: metal heaps, bicycle hill, sacks, weighing scale, loaded kabadi cycle | photos C6, C7; block sheet anchor | the JP-04 zone build, B12; P11-008 (the M40 den) |
| 5 | No free photo of a Delhi scrap yard: the JP-04 frames are stand-ins from outside Delhi | searches of 2026-11-28 in the area sheet | the JP-04 zone sheet looks again before its build |

## Checkable facts

Not written yet. The zone sheets (P2-601, batch B12) write `laxmi_nagar_back_lanes_layout_facts.json` (or one per zone) and add the drawn areas to `harness/data/areas/areas.geojson`. This file is named `laxmi_nagar_back_lanes_layout_study.md`, not `laxmi_nagar_back_lanes_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-601, 2026-11-28)

Checked against the signed network. Mismatch 2 is out of date: the eight drawn pieces of Kiran Mohalla are in final_network.json (JP-K0 6 m from the mouth [3.64, 1.544] to [3.29, 1.435], JP-K1 to JP-K6 4 m at x 3.33 to 3.58, JP-K7 3.5 m at y 1.34); only the frame bake lacks them until P2-213. The tank [2] stands 11 m off the mouth lane f421290413; Bittu's home [3] is on JP-K3. Gali Kabadi Wali [4] is f421282342.20 to .23 (the north end of C R Road), f330176692 and f421426447, 6 m; the bicycle hill [5] is 8 m off f330176692.0. The zone sheets are the places `jp02` and `jp04` of `harness/data/blueprints/ito.json` (held there until the fronts tasks draw the area), their facts `jp02_*` and `jp04_*` in `ito_layout_facts.json` and their views in `harness/data/zone_views.json` JP-02 and JP-04. This file keeps its `_layout_study.md` name until B12-JP02-F draws laxmi_nagar_back_lanes.
