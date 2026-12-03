# K7 Glass tower and mall

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

The new city: Gurugram's Cyber City towers and Golf Course Road, the MG Road malls, Aerocity hotels and Terminal 3, the new sectors' residential towers. Curtain walls of tinted glass or cladding over a podium of retail and car parks, a crown with the company name, a drop off canopy.

Kit: **blockout**. Until the kit is made, the code kits `office` stand in as blockout. Tasks: none yet (the family kit tasks come after K1 to K5).

## Zones: 8, 124 ha drawn

Building sets that map here: none (by zone only).

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| AR/AR-01 | Terminal 3 forecourt | institutional_offices | 13 | override: Terminal 3: one long mass of glass and metal panels (area sheet terminal_3_forecourt). |
| AR/AR-02 | Udaan City hotel block | hotel_strip | 5 | override: Zone map type 'hotel towers' (Aerocity): glass fronted hotel towers, not the budget hotel strip. |
| GG/GG-01 | Cyber Adda | commercial_midrise | 14 | override: Zone map type 'glass towers, food court' (Cyber Hub). |
| GG/GG-02 | Cyber City towers and Tower 9 | commercial_midrise | 25 | override: Zone map type 'glass towers' (Cyber City). |
| GG/GG-04 | Mall Mile | government_colony_market | 10 | override: Zone map type 'malls on a main road' (MG Road malls). |
| GG/GG-H1 | Sector 99A | commercial_midrise | 25 | override: Zone map type 'unfinished sectors': concrete frames of 4 to 20 floors, half clad (area sheet sector_99a), the tower family's unfinished sub-kit. |
| GG/Z-AMB | Border malls and hotels | commercial_midrise | 26 | override: Zone map type 'malls and hotels at the border' (the border malls). |
| GG/Z-BACK | Behind the towers | commercial_midrise | 6 | override: Zone map type 'glass towers: service yards and car parks behind the towers': a backdrop seen as the towers. |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 4, 12, 28 |
| Storey height | 4 m, ground storey 6 m |
| Plot frontage | 40 to 150 m |
| Building depth | 20 to 45 m |
| Setback from the road edge | 10 to 30 m |
| Parapet | 3 m |

Evidence: area sheets cyber_city_towers and cyber_adda (glass towers), terminal_3_forecourt (3 to 4 floors of glass, 20 to 25 m, hundreds of metres long), sector_99a (concrete frames of 4 to 20 floors, 15 to 70 m); floors are an estimate until a K7 board.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k7_retail_glass` | Double height glazed retail or lobby front with a brand canopy | 6 to 9 | 6 to 9 |
| gf_plain | `k7_podium_panel` | Blank podium panel of metal or stone cladding (car park, mall wall) with a signage frame | 6 to 9 | 4 to 9 |
| up_window | `k7_curtain_wall` | Curtain wall bay of tinted glass, mullions every 1.5 m | 6 to 9 | 3.8 to 4.2 |
| up_balcony | `k7_spandrel_bay` | Bay of spandrel panels, or a balcony bay on the residential towers of the new sectors | 6 to 9 | 3 to 4.2 |
| corner | `k7_corner_fin` | Rounded or finned corner of the tower | 3 to 6 | 3.8 to 4.2 |
| parapet | `k7_crown` | Crown screen with the company name or logo | 6 to 9 | 3 to 8 |
| roof_room | `k7_plant_screen` | Plant screen and lift rooms, a helipad deck on a few, roof units on a mall | 9 to 20 | 3 to 5 |
| entry | `k7_porte_cochere` | Drop off canopy with bollards and a security booth | 9 to 20 | 5 to 8 |

## Colours

Walls (share of fronts): glass_tint #6f8794 45%, grey_concrete #9a9a96 25%, pale_stone #d8cfb8 15%, white_render #ece8dc 15%.
Trim: dark_grey #66686a, blue_band #4d6fa3.

Evidence: archetype commercial_midrise (glass tint, grey concrete, white render); area sheets cyber_city_towers and terminal_3_forecourt (glass and metal panels). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`plant_crown`: Flat roof hidden by a crown screen with the company name or logo, plant and lift rooms behind it, a helipad deck on a few; a mall is one wide flat roof of plant units. Parts: crown_screen, plant_room, helipad, roof_units.

## Sub-kits in the area refinement

- Cyber City office towers
- MG Road and border malls
- Aerocity hotel towers
- Terminal 3 (a landmark)
- unfinished residential towers with scaffold (Sector 99A)

## Photos

The dated Delhi photo board and the measured size sheet are a later board task (none yet); until then the evidence above is the zone area sheets in `harness/design/areas/`.
