# Layout study: The apron and the perimeter road (P2-591, 2026-11-28)

Input for the zone sheet of AR-S1 (batches B20 and B21 in `harness/design/ZONE_BATCHES.md`; zone sheet tasks P2-610 and P2-611). Area sheet: `apron_perimeter_road.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the tiles of `harness/data/zones.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (the airport zones are not in the pilot outline, so `zone_map.json` has no ring for them). Geotag checks are in the area sheet notes.

## Plan
- The stand [1]: the anchor, a parked wide-body under floodlights with stairs (C2, C4).
- The service lane [2]: tugs, trolleys and fuel trucks on painted lanes.
- The apron edge [3]: marker poles, a grass strip and a green barricade (C3, C6).
- The runway edge [4]: rows of edge lights for the M38 chase (C5).
- The perimeter road [5]: asphalt with an edge line along a fence (C6).

## Blocks and floors
- Sheds 6 to 15 m high, long and low; aircraft 17 m tall at the tail and 60 m long; floodlight masts 25 to 30 m.

## Setbacks and frontages
- Nothing stands within 50 m of the paving edge except masts and marker poles; the fence stands 15 to 20 m back from the perimeter road.

## Parking
- Aircraft at stands with a painted box each; vehicles on painted service lanes; no public parking.

## Open space and trees
- All of it: the apron and the runway strip are open flat ground.

## Kiosks, vendors, entrances, underground
- None for the public; stair trucks and tugs at stands; no underground in the set.

## Vehicles and crowd
- No public. Ground crew at stands, a tug now and then, aircraft moving slowly; fast pursuit vehicles in M38.

## Signage and shopfront style
- Almost none: painted stand numbers and lane words on the paving, small blue and yellow vehicle numbers; names from game/data/names/apron_perimeter_road.json (vehicle and stand marks only). Mix estimate: 40% stand marks, 30% vehicle numbers, 20% service lane words, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: six tiles are blockout | ZONE_BATCHES.md row 16 | B21 zone builds |
| 2 | No apron paving class (worn grey slabs, yellow lines, chevron blocks, oil stains) | photos C1, C2, C4 | B21 AR-S1 build |
| 3 | No floodlight mast kit with several heads | block sheet anchor, photo C5 | B21 AR-S1 build |
| 4 | No edge marker poles and runway edge light rows | photos C3, C5 | B21 AR-S1 build |
| 5 | No wide-body aircraft on the apron | block sheet anchor, photo C2 | B21 AR-S1 build, P8-008 |

## Checkable facts

Not written yet. The zone sheet writes `apron_perimeter_road_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `apron_perimeter_road_layout_study.md`, not `apron_perimeter_road_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-610, 2026-11-28)

Checked against final_network.json and AR.json: the open apron west of x -7.5 has no road piece (AR.json shapes: the apron, set AR-S1; P8-008 draws the paving). Inside the fence every piece is a set service lane (3.5 m, foot only on the map, 2023 m in the box) or a set gate arm; the airside road AR-G1 (7 m, set, no access) leaves the crash gate by the terminal [-7.5, -3.2]; three crash gates (final_network.json closures, a boom and a guard post each) stand at [-7.336, -3.091], [-7.363, -3.097] and [-7.439, -3.128]; the landside Arrivals road and forecourt roads reach the south-east corner. A mission set: 4 eye views of the outside and the approach (two landside, two on the set lanes, walk_status set) and a top view; the stairs and the tug come with M38. The wide-body anchor stands at [-7.62, -3.02]. The zone sheet is the place `ars1` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `ars1_*` and its views in `harness/data/zone_views.json` AR-S1. This file keeps its `_layout_study.md` name until B21-ARS1-F draws apron_perimeter_road.
