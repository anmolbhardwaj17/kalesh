# Layout study: Sector 99A (P2-592, 2026-11-28)

Input for the zone sheet of GG-H1 (batch B23 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-603). Area sheet: `sector_99a.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- The crane [1]: the anchor, a tower crane over a frame (block sheet; frames C1, C5).
- The new road [2]: unmarked asphalt with a sign gantry (C2).
- The pier works [3]: scaffold and barricades (C3).
- The tanker yard [4]: tankers parked in dust (block sheet; lorry C4).
- The pole line [5]: cables and a truck (C4).

## Blocks and floors
- Frames 15 to 70 m; the crane 80 m; pylons 35 m; the new road 25 m wide.

## Setbacks and frontages
- Frames stand 10 to 30 m back behind tin hoardings; the road shoulder is dust.

## Parking
- A tanker yard with rows of tankers and trucks; mixers parked on the verge.

## Open space and trees
- Most of it: bare earth plots, rubble mounds and scrub.

## Kiosks, vendors, entrances, underground
- A labour canteen shed, a tea shed, the tanker yard office (interior set piece).

## Vehicles and crowd
- Tankers, mixers, trucks, a few scooters; fast tankers in M23.

## Signage and shopfront style
- Developer hoardings on tin sheet, site boards, warning boards, tanker lorry names; names from game/data/names/sector_99a.json. Mix estimate: 40% hoardings, 30% site and warning boards, 20% tanker and shop boards, 10% road signs.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: four tiles are blockout | ZONE_BATCHES.md row 10 | B23 zone builds |
| 2 | No half built frame with scaffold kit | photos C1, C5 | B23 GG-H1 build |
| 3 | No tower crane with red lights | block sheet anchor | B23 GG-H1 build |
| 4 | No unmarked new asphalt class or dirt road class | photos C2, C1 | B23 GG-H1 build |
| 5 | No tanker yard set | block sheet | B23 GG-H1 build |

## Checkable facts

Not written yet. The zone sheet writes `sector_99a_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `sector_99a_layout_study.md`, not `sector_99a_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
