# K5 Compound wall, gate and bungalow

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Big walled plots where the player sees the wall, the gate and the tree tops: Lutyens bungalows behind hedges, the government blocks and princely houses, clubs, farmhouses, the cantonment's white walls, college and church compounds. The buildings are low and far back; the wall run, its piers and the gate are the street.

Kit: **blockout**. Until the kit is made, the code kits `lutyens` stand in as blockout. Tasks: P2-975, P2-976, P2-977, P2-982.

## Zones: 18, 1211 ha drawn

Building sets that map here: `lutyens_government`, `lutyens_bungalow`, `princely_houses`, `walled_compounds`, `ceremonial_avenue`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| RL/RL-01 | India Gate and the hexagon | ceremonial_avenue | 55 | by its set |
| RL/RL-02 | Vijay Chowk and the Raisina slope | lutyens_government | 11 | by its set |
| RL/RL-S1 | Rajdhani Gymkhana | walled_compounds | 8 | by its set |
| RL/RL-S3 | The bungalow on Amaltas Lane | lutyens_bungalow | 0 | by its set |
| RL/RL-H1 | Kartavya Path lawns | ceremonial_avenue | 64 | by its set |
| RL/Z-EST | The President's Estate | lutyens_government | 87 | by its set |
| RL/Z-SEC | The Secretariat blocks | lutyens_government | 85 | by its set |
| RL/Z-PRINCE | The princely houses | princely_houses | 23 | by its set |
| RL/Z-BUNG | Lutyens bungalows, behind the hedges | lutyens_bungalow | 492 | by its set |
| RL/Z-PAND | Pandara Road and the colony by the golf course | lutyens_bungalow | 46 | by its set |
| KG/Z-CIVIL | College and church compounds | institutional_offices | 65 | override: Zone map type 'institutional: college and church compounds': old compounds where the street sees a wall, a gate and trees. |
| HM/HM-07 | Shehnai Farms | walled_compounds | 5 | by its set |
| HM/HM-S1 | Khanna's farmhouse, Amrai Lane | walled_compounds | 6 | by its set |
| HM/Z-IIT | The institute, behind its wall | institutional_offices | 32 | override: Zone map type 'the institute behind its wall': the street sees the campus wall and gates, the blocks stand far inside. |
| HM/Z-FARM | Farmhouses behind high walls | walled_compounds | 57 | by its set |
| AR/Z-CANTT | Cantonment, behind its white wall | walled_compounds | 88 | by its set |
| AR/Z-EAST | Army quarters east of the expressway | walled_compounds | 71 | by its set |
| RG/Z-CANT | Z-CANT | walled_compounds | 17 | by its set |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 1, 1, 2 |
| Storey height | 4.5 m, ground storey 5 m |
| Plot frontage | 40 to 150 m |
| Building depth | 12 to 30 m |
| Setback from the road edge | 15 to 40 m |
| Parapet | 0.9 m |
| Wall height | 1.6 to 2.6 m |

Evidence: OSM levels in the lutyens_bungalow zones p10 1, p50 1, p90 2 (archetype lutyens_bungalow); area sheet lutyens_compounds (single storey bungalows 5 to 6 m with a veranda, a flat or low pitched roof); district bible lutyens_bungalow (plots of 0.5 to 1.5 ha, 15 to 40 m behind a hedge and a gate) and walled_compounds; board K5.md (P2-975, 18 dated photos): walls 1.6 to 2.1 m as a plinth with a railing, 2.2 to 2.4 m solid, ground storey 5.0 m, plinth 0.6 to 0.9 m, parapet 0.9 m.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k5_guard_hut` | Guard hut or gate lodge at the wall, a sentry box at the government and army gates | 2 to 4 | 2.6 to 3.2 |
| gf_plain | `k5_wall_run` | Compound wall panel between piers: a red sandstone or rubble plinth with an iron railing (the Lutyens roads), a sandstone dado with a steel screen (security walls), a brick dado with railing panels (cantonment) or white plaster (bungalows); a coping on top | 2.5 to 6 | 1.6 to 2.6 |
| up_window | `k5_bungalow_bay` | Bungalow front bay of white plaster with a tall window and green shutters | 3.5 to 5 | 4.5 to 5.5 |
| up_balcony | `k5_veranda_bay` | Veranda bay of square or round columns under a flat roof, the deep shade behind | 3 to 4.5 | 4 to 5 |
| corner | `k5_gate_pier` | Wall pier every 3 m on railing walls and gate pier with a stone cap and a lamp, the house number plate; lantern finials on the big houses | 0.6 to 1.2 | 2.2 to 4.5 |
| parapet | `k5_parapet` | Plain or balustraded parapet over a cornice on the bungalow | 3 to 5 | 0.8 to 1.1 |
| roof_room | `k5_roof_feature` | Chimney stack or small chhatri on the big houses; a water tank on the staff quarters | 1.5 to 4 | 1.5 to 4 |
| entry | `k5_gate` | Steel or iron gate of two leaves between two piers, a boom barrier at government and army gates | 3 to 6 | 2 to 2.6 |

## Colours

Walls (share of fronts): white_render #ece8dc 35%, cream #e8dcc0 20%, lime_plaster #d9c8a6 15%, buff_sandstone #c9a974 15%, red_sandstone #a4533b 10%, pale_stone #d8cfb8 5%.
Trim: green_timber #4f7a52, dark_grey #66686a, brick_red #8a4a3a.

Evidence: archetypes lutyens_bungalow (white render, cream, lime plaster), lutyens_government and princely_houses (buff sandstone, red sandstone, pale stone); area sheet lutyens_compounds (white plaster). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`flat_or_low_pitch`: Flat roof behind a plain or balustraded parapet, or a low pitched clay tile roof on staff quarters; chimneys and a small chhatri on the big houses. Seen over the wall through tree tops. Parts: chimney, chhatri, water_tank_black, tile_roof_low.

## Sub-kits in the area refinement

- Lutyens bungalow avenues (white, hedge, one tree species a road)
- Raisina blocks and the President's Estate wall (red and buff sandstone; the blocks are landmarks)
- princely houses round the hexagon
- army cantonment white walls with stencilled numbers
- farmhouse belt walls and wedding venue gates
- college and church compounds of Kashmere Gate
- the institute wall (HM/Z-IIT)

## Photos

The dated Delhi photo board and the measured size sheet: [K5.md](K5.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
