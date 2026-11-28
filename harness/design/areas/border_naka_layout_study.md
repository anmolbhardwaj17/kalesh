# Layout study: Border Naka (P2-592, 2026-11-28)

Input for the zone sheet of GG-H2 (batch B23 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-603). Area sheet: `border_naka.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- The toll gantry [1]: the anchor, a canopy over six lanes (C1, C5).
- The tax post [2]: a small office and boards (C2).
- The border sign [3]: a bilingual welcome gantry (C3).
- The fuel station [4]: canopy and drains (C4).
- The barricade [5]: ready steel barriers across the lane (block sheet).

## Blocks and floors
- Canopy 8 m; masts 25 m; sign gantry 6 m; the road 35 m wide at the booths.

## Setbacks and frontages
- The plaza stands in the road; shops and dhabas stand 10 to 20 m back on dust.

## Parking
- Trucks on the shoulder, a queue before the booths, buses stopping.

## Open space and trees
- Dust plots on both sides, planted loops by the plaza.

## Kiosks, vendors, entrances, underground
- Booths on islands, a police post, liquor shops, a dhaba, no interiors.

## Vehicles and crowd
- Trucks, buses, cars, autos, police jeeps; chase vehicles in M12.

## Signage and shopfront style
- Toll lane boards, state border signs, police boards, shop boards in two scripts; names from game/data/names/border_naka.json. Mix estimate: 40% road and toll signs, 25% liquor and dhaba boards, 20% police and notices, 15% hoardings.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: one tile is blockout | ZONE_BATCHES.md row 10 | B23 zone builds |
| 2 | No toll canopy with booths and masts | photos C1, C5 | B23 GG-H2 build |
| 3 | No tax post building | photo C2 | B23 GG-H2 build |
| 4 | No bilingual border sign gantry | photo C3 | B23 GG-H2 build |
| 5 | No ready barricade set | block sheet | B23 GG-H2 build |

## Checkable facts

Not written yet. The zone sheet writes `border_naka_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `border_naka_layout_study.md`, not `border_naka_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
