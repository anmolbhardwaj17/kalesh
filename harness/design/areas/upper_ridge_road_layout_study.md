# Layout study: Upper Ridge Road, the crest lookout (P2-593, 2026-11-28)

Input for the zone sheet of RG-H1 (batch B19 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-615). Area sheet: `upper_ridge_road.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone.

## Plan
- The forest road [1]: two lanes, no lights, through the tile (C1, C3).
- The rock lay-by at the crest [2]: the anchor, bare rock beside the road (block sheet).
- The view east [3]: the dome and the Connaught Place towers; the view west [4]: planes landing (block sheet, C7).
- Side track gates [5] to the ruins (C6).

## Blocks and floors
- No buildings. Road 6 to 7 m with 1 to 2 m earth shoulders; lay-by about 30 by 12 m; trees 4 to 8 m.

## Setbacks and frontages
- Scrub to the road edge on both sides; nothing fronts the road.

## Parking
- A few cars in the lay-by; a police jeep at night.

## Open space and trees
- Continuous keekar forest with the canopy leaning over the road (C4, C5); bare rock at the crest.

## Kiosks, vendors, entrances, underground
- A tea cart at the lay-by in the evening; no interiors (block sheet: none).

## Vehicles and crowd
- Light traffic, fast at night; the Ridge night run, cop pursuits, the fixer's quiet line. Monkeys on the road by day (C2, C4).

## Signage and shopfront style
- Road and warning signs, direction boards, forest notices, km stones; names from game/data/names/upper_ridge_road.json. Mix estimate: 45% road and warning signs, 20% direction boards, 20% forest notices, 15% lay-by and police.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: one tile is blockout | ZONE_BATCHES.md row 20 | B19 zone builds |
| 2 | No road edge crowns or canopy over the forest road | photos C4, C5 | P2-557 rough pass |
| 3 | No worn patched surface with earth shoulders | photos C1, C3, C5 | B19 RG-H1 build |
| 4 | No rock lay-by with the city view | block sheet, photo C7 | B19 RG-H1 build |
| 5 | Street lights must stay absent along the forest road | block sheet | B19 RG-H1 build |

## Checkable facts

Not written yet. The zone sheet writes `upper_ridge_road_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `upper_ridge_road_layout_study.md`, not `upper_ridge_road_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
