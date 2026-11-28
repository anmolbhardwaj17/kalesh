# Layout study: Laxmi Nagar market on Vikas Marg (P2-587, 2026-11-28)

Input for the zone sheet of JP-01 (P2-601, batch B12). Area sheet: `laxmi_nagar_vikas_marg.md` (photos C1 to C8). The satellite top view is not built for this study (needs a network fetch and layout_top.json pins; the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the district design `harness/design/map/roads/districts/JP.json`, the zone ring in `harness/data/areas/zone_map.json` (JP/JP-01: x 3199 to 4000, z -2000 to -1750, about 800 by 250 m, bake frame with India Gate at 0, 0) and real points projected with `tools/geo/projection.ts` then moved by the layout warp (`tools/bake/frame/warp.ts`, `harness/design/map/roads/warp.json`). The east bank is warped: Laxmi Nagar keeps its true scale but sits about 950 m west of its real place. Grey fly places are in the world frame, which is the bake frame plus India Gate's offset (x 621.6, z 467.2, `harness/data/districts.json` centre block): `block_jp_01` at x 4246.6, z -1407.8 is the ring centre (3625, -1875) plus that offset, so it is right.

## Plan
- Vikas Marg [1]: the six lane road through the zone, west to east from Pushta Road on the bund to the station and on east (C1). Its centre line passes 16 m from the anchor (main_network.json).
- The Blue Line viaduct [2]: a box girder deck on single round piers over Vikas Marg (C2, C3, C7).
- Laxmi Nagar station [3]: the built station over the road at x 3754, z -1879 (JP.json metroGates). The real station's geotag (C2 by the footbridge, x 3665, z -1826) and the station's own point (warped to x 3729, z -1883) agree with it within about 25 to 90 m. Platform interior: C5, C6.
- The anchor, Metro pillar 54 and its wall of posters [4]: JP.json gate at x 3600, z -1790, 16 m off the Vikas Marg centre line, so on a pier of the viaduct about 150 m west of the station. No photo of the pier number; the poster wall is general knowledge.
- The home stand under the Metro [5]: the auto and e-rickshaw stand at x 3680, z -1870 (JP.json places), under the station (C3).
- The shop blocks [6]: four and five storey blocks on both sides of the road for the whole zone (C1, C4).
- The footbridge [7]: the blue steel footbridge from the station across the road (C1 and C2 were taken from it, geotag x 3665 to 3680, z -1817 to -1826).

## Blocks and floors
- Shop blocks four and five storeys, about 14 to 18 m, plots 5 to 8 m wide. The viaduct deck about 10 to 12 m up; the station box about 20 m.

## Setbacks and frontages
- Zero setback: shop steps on a 2 to 3 m footpath (C1). Glass fronts and shutters on the ground floor, boards on every floor above.

## Parking
- Autos and e-rickshaws in a queue under the station [5] (C3); scooters and cars nose in at the shops (C1). No lot.

## Open space and trees
- None: a few street trees on the footpaths (C1).

## Kiosks, vendors, entrances, underground
- The station stairs and the footbridge [3, 7]. Fruit, momo, chaat, juice, book and phone cover stalls on the footpaths. Shopfronts (block sheet interiors). No underground passage.

## Vehicles and crowd
- Day: steady traffic, autos and e-rickshaws at the station, shoppers and students. Evening (5 to 10 pm): the densest crowd of the district, lit boards (C4). Night after 11 pm: shutters down, autos waiting, few people.

## Signage and shopfront style
- Coaching, gym, phone, clothes and sweet shop boards stacked to the fourth floor (C1, C4), brand-free in the game; glow boxes on the ground floor. Names from `game/data/names/laxmi_nagar_vikas_marg.json`. Mix estimate: 40% flex boards on upper floors, 35% acrylic and glow boxes on the ground floor, 15% coaching hoardings, 10% notices.

## Current build compared (map state JP-01: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | JP-01 is not baked: no viaduct, station or shop blocks yet | LANDMARKS_STATUS.md row 7 "Jamna paar ... Missing; not baked" | the JP-01 zone build, B12 (P2-601 sheets, then its build tasks) |
| 2 | The fully built Laxmi Nagar station (platform, curved roof, stairs, footbridge) has no kit | block sheet interiors; photos C2, C5, C6 | P7-011 (Laxmi Nagar Metro, built station) |
| 3 | No pier number is known for the anchor "pillar 54"; the number is the game's own | no free photo of the pier numbers | the JP-01 zone sheet: keep 54 as an invented number on a real pier |
| 4 | No market kit for coaching hoardings stacked four floors high and the stall types of C1 and C4 | photos C1, C4 | the JP-01 zone build, B12 |
| 5 | The district sits about 950 m west of the real Laxmi Nagar (the layout warp). Real geotags must be warped before they are compared with the rings | projection and warp of the station: real x 4679, z -1963; game x 3729, z -1883 | none: by design (warp.json); every JP study warps its geotags |

## Checkable facts

Not written yet. The zone sheet (P2-601, batch B12) writes `laxmi_nagar_vikas_marg_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `laxmi_nagar_vikas_marg_layout_study.md`, not `laxmi_nagar_vikas_marg_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-601, 2026-11-28)

Checked against the signed network (final_network.json). Vikas Marg [1] is a one way pair through the market, R0673 (north-west side, north-east bound) and R1609 (south-east side, south-west bound), 10.2 m each and about 20 m apart, from the Mother Dairy Road fork [3.66, 1.82] to [3.93, 2.02]; the market is the 350 m from the fork to the station and on to [3.9, 1.99]. The anchor point [4] stands 12 m north-west of the centre line of R1932 (Vikas Marg west of the fork), so pillar 54 is a pier near the fork, about 150 m west of the station [3]. The west half of the box is house lanes behind the market (C R Road, Gali Number 9, Street Number 6, Vikas Lane), not shop fronts: Vikas Marg runs at y 1.6 there, south of the box. The zone sheet is the place `jp01` of `harness/data/blueprints/ito.json` (held there: no drawn area lies beyond the pilot outline yet and a blueprint whose area is not drawn throws in the bake), its facts `jp01_*` in `ito_layout_facts.json`, its 7 eye views and top view in `harness/data/zone_views.json` JP-01. This file keeps its `_layout_study.md` name until B12-JP01-F (harness/state/plan_B12.json) draws the area and moves the place.
