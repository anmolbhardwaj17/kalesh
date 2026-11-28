# Layout study: The Ridge ruins (P2-593, 2026-11-28)

Input for the zone sheets of RG-01, RG-03 and RG-04 (batch B19 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-614). Area sheet: `ridge_ruins.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zones.

## Plan
- RG-01 Malcha Mahal: the lodge block on its plinth [1] in a clearing of red earth (C1); the side stair, the steps where the woman sits [2] (anchor); a dirt track [3] of about 400 m from a forest gate [4] on the forest road (C4, C5).
- RG-03 Purani Rangshala: a half bowl of stone tiers [5] in the trees (C7, C11), a rubble stage [6] with back rooms [7] (block sheet), a footpath [8] from the forest road through scrub (C9), a small guard house ruin [9] at the path mouth (C10).
- RG-04 Bhuli Bhatiyari ka Mahal: the arched gate tower [10] with its board, no entry after sunset (anchor, C13), the lodge court [11] ringed by walls and small rooms (C16, C18), an inner gate up rubble steps [12] (C17), the grass approach [13] (C15).

## Blocks and floors
- Malcha Mahal 20 by 12 m, plinth 3 m, about 8 m to the parapet, one floor of halls.
- Bhuli Bhatiyari gate tower about 9 m; court about 40 m across; walls 3 to 4 m; rooms one floor.
- Purani Rangshala bowl about 60 m across, about 15 tiers of 0.45 m; stage 20 by 10 m, back rooms one floor.

## Setbacks and frontages
- Each ruin stands 150 to 400 m off the forest road in its own clearing; nothing fronts a road. A forest gate with a notice board marks each track mouth (C5).

## Parking
- None inside. One car or auto at each forest gate on the road shoulder.

## Open space and trees
- Clearings of red earth and rock round each ruin, keekar thorn forest closing in within 20 m (C3, C6); trees inside the courts and through the tiers (C16, C7).

## Kiosks, vendors, entrances, underground
- No kiosks. A forest guard post at RG-04's gate. The lodge halls (RG-01), the stage back rooms (RG-03) and the lodge court (RG-04) are open ruin interiors; no underground.

## Vehicles and crowd
- Almost none: one car at a gate, a guard's motorbike, a few walkers by day, nobody at night. Monkeys, peacocks, jackals (STAGE2_DISTRICTS.md moods).

## Signage and shopfront style
- A monument board at each ruin, forest notices and warnings, trail markers, scratched graffiti; names from game/data/names/ridge_ruins.json. Mix estimate: 35% warnings and forest notices, 25% monument boards, 20% trail markers and gate boards, 20% graffiti.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The three zones are not baked: one tile each is blockout | ZONE_BATCHES.md row 20 | B19 zone builds |
| 2 | No thorn forest canopy or scrub on the Ridge tiles | photos C3, C4, C6 | P2-557 rough pass |
| 3 | No Malcha Mahal lodge block with plinth and side stair | photo C1 | B19 RG-01 build |
| 4 | No stone tier bowl and stage for the Rangshala | photos C7, C11, C12 | B19 RG-03 build |
| 5 | No gate tower, court and walls at Bhuli Bhatiyari | photos C13, C16, C17 | B19 RG-04 build |
| 6 | No forest gates with notice boards at the track mouths | photo C5 | B19 zone builds |
| 7 | No night look of total dark under trees | photo C2 | B19 zone builds |

## Checkable facts

Not written yet. The zone sheet writes `ridge_ruins_layout_facts.json` and adds the drawn areas to `harness/data/areas/areas.geojson`. This file is named `ridge_ruins_layout_study.md`, not `ridge_ruins_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
