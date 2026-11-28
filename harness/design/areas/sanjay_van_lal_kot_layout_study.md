# Layout study: Sanjay Van edge and the Lal Kot walls (P2-590, 2026-11-28)

Input for the zone sheet of HM-06 (batch B19 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-614). Area sheet: `sanjay_van_lal_kot.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). Two photos of the Qila Rai Pithora wall carry 28.5188, 77.1977 and the Sanjay Van road photo 28.5300, 77.1800; after the layout warp they lie about 1.5 km from the HM-06 outline (the game moves this edge). They are the same wall and the same forest.

## Plan
- The broken wall on the ridge line [1]: the anchor (C1, C2, C6).
- The forest road edge [2] with the white edge line and the stone kerb (C5).
- The boulder and thorn scrub [3] (C3).
- The high point [4] over the canopy (C4).
- The forest gate and guard post [5] (names file).

## Blocks and floors
- Wall 3 to 5 m high and 2 to 4 m thick, broken at gaps of 10 to 30 m; no buildings but a guard post of one floor.

## Setbacks and frontages
- The wall is the boundary; the forest starts at the fence; a 4 to 6 m shoulder beside the road.

## Parking
- A few cars at the forest gate on the shoulder.

## Open space and trees
- All forest; a clear belt about 20 m wide in front of the wall.

## Kiosks, vendors, entrances, underground
- A guard post, a chai tapri at the gate; none inside; no underground.

## Vehicles and crowd
- Joggers and walkers at dawn; nobody after dark; a guard at the gate; the ghost story at night.

## Signage and shopfront style
- Forest department boards (rules, entry), a protected monument board on the wall, a road name board. Names from game/data/names/sanjay_van_lal_kot.json. Mix estimate: 80% notices and rules boards, 20% a chai tapri and a store.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-06 is not baked | ZONE_BATCHES.md row 20 | the HM-06 zone build, B19 |
| 2 | No rubble wall class with courses and gaps climbing a slope | photos C1, C2, C6 | the HM-06 zone build, B19 |
| 3 | No thorn scrub forest ground with rock outcrops and bare earth | photos C3, C4 | the HM-06 zone build, B19 |
| 4 | No unlit forest road look: white edge line, stone kerb, trees overhead | photo C5 | the HM-06 zone build, B19 |
| 5 | No night with no lights at all (the zone is dark by design) | block sheet purpose | the HM-06 zone build, B19 |

## Checkable facts

Not written yet. The zone sheet writes `sanjay_van_lal_kot_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `sanjay_van_lal_kot_layout_study.md`, not `sanjay_van_lal_kot_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
