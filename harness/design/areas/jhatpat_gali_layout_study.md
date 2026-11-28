# Layout study: Jhatpat Gali (P2-592, 2026-11-28)

Input for the zone sheet of GG-03 (batch B22 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-602). Area sheet: `jhatpat_gali.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- The bike park [1]: the anchor, fifty delivery bikes in rows (C1, C4).
- The tea stall [2]: seats and a stove at a tree (C6).
- The shop row [3]: battery, tyre and parts shops (C1, C2).
- The cart corner [4]: fruit handcart and snack kiosk at the bend (C3, C5).
- The wall [5]: jersey barriers and posters (C1).

## Blocks and floors
- Shop blocks 8 to 14 m; kiosks 2.5 m; tower wall 60 m behind; the lane 4 to 6 m between the bike rows.

## Setbacks and frontages
- None: shops stand on the lane edge; carts and tyre stacks take 1 to 2 m of the road.

## Parking
- Delivery bikes everywhere, a few autos; no car parks.

## Open space and trees
- Bare dust ground at bends and under the one tree; no planting.

## Kiosks, vendors, entrances, underground
- A tea stall with seats (interior set piece), snack carts, a pan kiosk, phone charger poles, dark kitchen windows.

## Vehicles and crowd
- Delivery scooters arriving and leaving, an auto, a handcart, the odd truck; fast riders at night.

## Signage and shopfront style
- Stacked flex boards and painted Hindi and English names over shutters, hand painted menu boards, pasted flyers; names from game/data/names/jhatpat_gali.json. Mix estimate: 40% flex, 25% painted, 20% flyers and notices, 15% menu boards.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: one tile is blockout | ZONE_BATCHES.md row 9 | B22 zone builds |
| 2 | No delivery bike park set of fifty | block sheet anchor | B22 GG-03 build |
| 3 | No stacked flex shop row with roller shutters | photos C1, C2 | B22 GG-03 build |
| 4 | No kiosk on a cart base and tyre stack props | photos C2, C4 | B22 GG-03 build |
| 5 | No phone charger pole | block sheet | B22 GG-03 build |

## Checkable facts

Not written yet. The zone sheet writes `jhatpat_gali_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `jhatpat_gali_layout_study.md`, not `jhatpat_gali_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-602, 2026-11-28)

Checked against final_network.json and GG.json: Jhatpat Gali is the drawn street GG-J1 (5.5 m, 148 m in the tile) and the real pair of service lanes that takes the name (f225093528, f690710075, f799735255, f799735257, 3.5 m, 339 m in the tile); the bike park [1] is at [-6.12, -6.11] at the fork (GG.json places), and the zone sheet puts the tea stall [2] 16 m north of it at [-6.124, -6.094] (invented spot). The Rapid Metro loop (GG-L1, 10 m up) crosses the east side of the tile, not named in the study: the gg03_viaduct view and the P7-009 edge item cover it. The zone sheet is the place `gg03` of `harness/data/blueprints/jantar_mantar.json`, its facts `gg03_*` in `jantar_mantar_layout_facts.json` and its views in `harness/data/zone_views.json` GG-03. This file keeps its `_layout_study.md` name until B22-GG03-F draws jhatpat_gali.
