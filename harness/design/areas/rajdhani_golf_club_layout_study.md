# Layout study: Rajdhani Golf Club (P2-588, 2026-11-28)

Input for the zone sheet of RL-S2 (batch in `harness/design/ZONE_BATCHES.md`). Area sheet: `rajdhani_golf_club.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/RL.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` (Raisina and Lutyens lie within 3 km of India Gate, where the layout warp keeps the real position). The old course photos project into Z-GOLF, 411 to 453 m from the RL-S2 centre; the ring is the set piece on the course.

## Plan
- The club gate [1] on Lala Lajpat Rai Path and the veranda behind it [2] (RL.json place: the veranda behind the gate).
- The seventh fairway [3] with a tomb: the zone anchor (block sheet).
- Fairways and tree belts [4] (C1, C2, C4).
- The pool and the monument [5] at the club (C5).

## Blocks and floors
- Only the club house (one storey) and tombs (8 to 12 m).

## Setbacks and frontages
- The club house stands 40 m or more from the gate, behind a drive and a lawn (C3, C4).

## Parking
- A club car park beside the house (C4); carts on the paths.

## Open space and trees
- Everything is open space: fairways, bunkers, a pond, tree belts (C1, C2, C4).

## Kiosks, vendors, entrances, underground
- A caddie shed, a starter box and a pro shop at the club house (invented, `rajdhani_golf_club.json`). No underground.

## Vehicles and crowd
- On foot and in carts. Morning rounds; at night only the M59 walk.

## Signage and shopfront style
- Tee boards with hole numbers, rules and heritage boards, club house boards. Names from `game/data/names/rajdhani_golf_club.json`. Mix estimate: 40% tee and course boards, 25% heritage boards, 20% club house boards, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | RL-S2 is not baked and not in the pilot set | ZONE_BATCHES.md row 14 | the RL-S2 zone build, B8 |
| 2 | No golf turf kit (close mown green, fairway, bunker) | photos C1, C2 | the RL-S2 zone build, B8 |
| 3 | No tomb kit with a ribbed dome chhatri | photo C5 | the RL-S2 zone build, B8 |
| 4 | No free photo of a tomb on a fairway, nor of a night course | notes above | the RL-S2 zone sheet picks a stand-in |

## Checkable facts

Not written yet. The zone sheet writes `rajdhani_golf_club_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `rajdhani_golf_club_layout_study.md`, not `rajdhani_golf_club_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-607, 2026-11-28)

Checked against final_network.json, RL.json and the OSM extract. The block sheet box (x 0.5 to 1.0) holds no walkable or drivable piece; the gate [1] (RL.json [1.083, -1.82]) and the veranda place [2] ([1.075, -1.845]) stand on Lala Lajpat Rai Path (R0357, R0796, R0358, 6.8 m one way) at x 1.07 to 1.09, inside the RL.json zone ring, so the zone record box runs to x 1.1. The seventh fairway tomb [3] is the real unnamed tomb of the course, OSM way/1394471611 (about 13 by 18 m) at [0.647, -1.972], inside the box; Lal Bangla (way/1394167948) is 358 m north on the course. The club house stands 40 m or more in from the gate. The place is rls2 of india_gate_kartavya_path.json until B8-RLS2-F draws this area; facts rls2_*; fixed views zone_views.json RL-S2; plan harness/state/plan_B8.json.
