# K4 Government flats and quarters

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Rows of two to four storey flats and small houses on a colony grid: Lodhi Colony, Kidwai Nagar, the railway colonies, DDA flats, and the plotted colonies of builder floors (South Extension, Green Park, DLF phases) at the common level. Plain painted plaster, a grilled window and an open balcony per flat, a stair core, low front walls and gates, water tanks on the stair heads.

Kit: **blockout**. Until the kit is made, the code kits `gali`, `office` stand in as blockout. Tasks: P2-955, P2-968, P2-973, P2-974, P2-981.

## Zones: 16, 923 ha drawn

Building sets that map here: `government_quarters`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| ST/Z-RLY | Railway colonies | government_quarters | 22 | by its set |
| ST/Z-MINTO | Minto Road quarters | government_quarters | 16 | by its set |
| IT/Z-MANDI | Babu Colony, theatres and colleges | government_quarters | 172 | by its set |
| JP/Z-PPG | Colony flats along the loop | mixed_midrise | 68 | override: Zone map type 'colony flats along the loop': DDA flats, the government flats family. |
| SS/SS-07 | Rangrez Gali | government_quarters | 5 | by its set |
| SS/Z-ARC | Flats and office towers along the arc | government_quarters | 58 | by its set |
| SS/Z-KID | Government flats | government_quarters | 32 | by its set |
| SS/Z-LODC | The colony of flats | government_quarters | 64 | by its set |
| SS/Z-SEXT | South Extension, behind walls | government_quarters | 104 | by its set |
| SS/Z-JANG | Colony houses | government_quarters | 42 | by its set |
| SS/Z-NIZE | The colony by the station | government_quarters | 28 | by its set |
| HM/Z-GREEN | Colony houses and shops | government_quarters | 40 | by its set |
| HM/Z-LADO | Colony houses and the golf course wall | government_quarters | 75 | by its set |
| GG/Z-DLF3 | Colony houses | government_quarters | 20 | by its set |
| GG/Z-PH2 | Colony houses | government_quarters | 15 | by its set |
| RG/Z-QTR | Quarters and hospital blocks | government_quarters | 162 | by its set |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 2, 3, 4 |
| Storey height | 3 m, ground storey 3.1 m |
| Plot frontage | 7 to 12 m |
| Building depth | 9 to 15 m |
| Setback from the road edge | 3 to 6 m |
| Parapet | 0.95 m |

Evidence: OSM levels in the government_quarters zones p10 2, p50 3, p90 4 (archetype government_quarters); area sheet rangrez_gali (three storey flat blocks 6 to 9 m with arched gaps, balconies and air conditioners); district bible government_quarters (two to four storey flats on a colony grid, low walls, a park in the middle); board K4.md (P2-955, 12 dated photos): Lodhi Colony blocks of two storeys 7 to 8 m to the parapet top, storey 3.0 to 3.2 m on a 0.45 to 0.6 m plinth, window bays 3.0 to 3.5 m, front windows 1.1 to 1.3 by 1.3 to 1.5 m under a 2.2 to 3.1 m chhajja, arched gaps 2.3 to 2.6 m wide and 3.2 to 5.0 m high, parapet 0.9 to 1.0 m, a 3 to 4 m strip between the kerb and the wall.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k4_front_yard_gate` | Ground front of a flat: a low wall with a small steel gate, a front yard with a scooter and pots | 3 to 4.5 | 1 to 1.8 |
| gf_plain | `k4_ground_flat` | Ground flat bay with a grilled window and a chhajja, a cooler box on the sill | 3 to 4.5 | 3 to 3.3 |
| up_window | `k4_window_bay` | Plain window with a grille and a chhajja, an air conditioner or cooler below it | 3 to 4.5 | 2.9 to 3.1 |
| up_balcony | `k4_balcony_bay` | Open balcony with a solid parapet or a grille, clothes lines, glazed in on some | 3 to 4.5 | 2.9 to 3.1 |
| corner | `k4_end_wall` | Blank end wall of a block with the painted block number and a column of stair windows | 3 to 6 | 2.9 to 3.1 |
| parapet | `k4_parapet` | Low solid parapet with a painted band | 3 to 4.5 | 0.9 to 1.1 |
| roof_room | `k4_tank_stand` | Stair head with a concrete or plastic water tank on top, dish antennas | 2.5 to 3.5 | 2.4 to 3.6 |
| entry | `k4_stair_core` | Open stair core with the block entrance at its foot, or the arched gap through a block (Lodhi Colony) | 2.5 to 4 | 3 to 6 |

## Colours

Walls (share of fronts): cream_yellow #e6d79a 25%, cream #e8dcc0 25%, white_render #ece8dc 15%, faded_pink #d7a9a0 15%, brown_cream #a58b6a 10%, brown_brick #8b5e45 10%.
Trim: green_timber #4f7a52, dark_grey #66686a, faded_green #a9bba0.

Evidence: archetype government_quarters (cream yellow, cream, white render, faded pink); the Lodhi Colony red brick blocks (brown brick) and the brown and cream DDA flats are an estimate until the board P2-955. Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`low_parapet_terrace`: Flat terrace behind a low painted parapet, the water tank on top of the stair head, dish antennas, clothes lines. Blocks in rows, gaps between them. Parts: stair_head, water_tank_black, dish, clothes_line.

## Sub-kits in the area refinement

- Lodhi Colony blocks with arched gaps and murals (SS-07)
- Kidwai Nagar and Sarojini Nagar quarters
- railway colony quarters (ST/Z-RLY)
- DDA flats of east Delhi (JP/Z-PPG)
- plotted colony builder floors of four storeys with stilt parking (South Extension, Green Park, Jangpura, DLF phases)

## Photos

The dated Delhi photo board and the measured size sheet: [K4.md](K4.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
