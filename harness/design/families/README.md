# Kit families

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand.

The common level of the whole map: each of the 171 district zones (harness/data/zones.json `districtZones`) has one kit family, or open. 134 zones are built up, 37 are open land. A zone takes its building set's family unless families.json `zoneFamily` gives it its own, with the reason; 28 zones do. Each family splits into exact local sub-kits in its area refinement. The plain masses (P2-475) take their heights from the family's size sheet; the map scale kit recipe (P2-959) takes the family's 8 pieces, with code kits standing in until the family's Blender kit is made.

| Family | Name | Zones | Drawn ha | Kit | Photo board |
|---|---|---|---|---|---|
| K1 | [Old city shop house](K1_old_city_shop_house.md) | 22 | 398 | blockout | [K1.md](K1.md) |
| K2 | [Mixed and commercial midrise](K2_mixed_commercial_midrise.md) | 17 | 225 | blockout | [K2.md](K2.md) |
| K3 | [Office slab](K3_office_slab.md) | 24 | 854 | blockout | [K3.md](K3.md) |
| K4 | [Government flats and quarters](K4_government_flats.md) | 16 | 923 | blockout | [K4.md](K4.md) |
| K5 | [Compound wall, gate and bungalow](K5_compound_wall_bungalow.md) | 18 | 1211 | blockout | [K5.md](K5.md) |
| K6 | [Colonial colonnade](K6_colonial_colonnade.md) | 5 | 82 | blockout | see P2-834 |
| K7 | [Glass tower and mall](K7_glass_tower_mall.md) | 8 | 124 | blockout | [K7.md](K7.md) |
| K8 | [Self built brick](K8_self_built_brick.md) | 12 | 393 | blockout | [K8.md](K8.md) |
| K9 | [Heritage wall and ruin](K9_heritage_wall_ruin.md) | 12 | 259 | blockout | [K9.md](K9.md) |
| open | open land, no building kit | 37 | 2605 |  |  |

Drawn hectares are the zone areas as the design draws them on 10 m cells (a block zone over its ground zone, before gaps are filled).

A photo board (`K<n>.md`, families.json `board`) is hand written: dated Delhi photos with licence and page, the measured size sheet and the pieces, most repeated first. Its photos are kept per piece in harness/data/reality_refs.json.
