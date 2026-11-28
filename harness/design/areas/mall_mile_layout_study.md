# Layout study: Mall Mile (P2-592, 2026-11-28)

Input for the zone sheet of GG-04 (batch B23 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-603). Area sheet: `mall_mile.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- The station [1]: the anchor, a Metro station bridging the road with a stair canopy (C1, C4).
- The mall row [2]: curved mall fronts with canopies and banners (C2).
- The auto stand [3]: queues at the stair (C1).
- The viaduct strip [4]: piers over car parks (C6).
- The night court [5]: a lit plaza with bulb strings (C5).

## Blocks and floors
- Mall blocks 25 to 40 m; the viaduct deck 10 m; the station box 8 m; canopies 6 m; the road 30 m wide.

## Setbacks and frontages
- Mall fronts stand 8 to 15 m back with a paved apron and car lane; the viaduct stands on the median.

## Parking
- Mall basements and surface lots under the viaduct; autos in a queue; no kerb parking.

## Open space and trees
- A paved apron at each mall and a bare lot at the viaduct; no park.

## Kiosks, vendors, entrances, underground
- The station gate, an ATM kiosk, snack carts at the stair, one mall atrium (interior set piece).

## Vehicles and crowd
- Autos, cycle rickshaws, cabs, scooters, buses; the Rapid Metro race runs on the viaduct.

## Signage and shopfront style
- Large mall name boards, flex banners, poster stands, glowing sale boards and station roundels; names from game/data/names/mall_mile.json. Mix estimate: 35% banners, 30% mall and shop boards, 20% station and road boards, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: two tiles are blockout | ZONE_BATCHES.md row 10 | B23 zone builds |
| 2 | No station stair canopy over the road | photo C1 | B23 GG-04 build |
| 3 | No curved mall front kit with a canopy | photo C2 | B23 GG-04 build |
| 4 | No lit court with bulb strings | photo C5 | B23 GG-04 build |
| 5 | No auto and rickshaw queue set at the stair | photo C1 | B23 GG-04 build |

## Checkable facts

Not written yet. The zone sheet writes `mall_mile_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `mall_mile_layout_study.md`, not `mall_mile_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-603, 2026-11-28)

Checked against final_network.json and GG.json: MG Road is H003 (13.6 m, 504 m in the tiles), the drawn mall lane Mall Mile is GG-M1 (6.5 m, 305 m) north of it, and the lane GG-M2 (5 m) leaves it north to Jhatpat Gali. The Yellow Line viaduct (GG-L2, 9 m up) crosses the box north of the mall lane, so the station [1] is a box on the viaduct at about [-6.165, -6.628] with a foot bridge south over the mall lane and MG Road (the GG.json place [-6.165, -6.66] is the bridge over the lane), the Metro gate at [-6.162, -6.624] and the atrium doors at [-6.13, -6.645]. The mall row [2] stands on both sides: the atrium mall between the lane and the viaduct, the others south of MG Road. The Cyber City south ramps (R0746, R0753, R0748) in the north-west corner are the batch edge item. The zone sheet is the place `gg04` of `harness/data/blueprints/jantar_mantar.json`, its facts `gg04_*` in `jantar_mantar_layout_facts.json` and its views in `harness/data/zone_views.json` GG-04. This file keeps its `_layout_study.md` name until B23-GG04-F draws mall_mile.
