# K7 Glass tower and mall

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

The new city: Gurugram's Cyber City towers and Golf Course Road, the MG Road malls, Aerocity hotels and Terminal 3, the new sectors' residential towers. Curtain walls of tinted glass or cladding over a podium of retail and car parks, a crown with the company name, a drop off canopy.

Kit: **blockout**. Until the kit is made, the code kits `office` stand in as blockout. Tasks: P2-1018.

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

Evidence: area sheets cyber_city_towers and cyber_adda (glass towers), terminal_3_forecourt (3 to 4 floors of glass, 20 to 25 m, hundreds of metres long), sector_99a (concrete frames of 4 to 20 floors, 15 to 70 m); board K7.md (P2-1018, 20 dated photos): office towers of 9 to 15 floors (Cyber City, Nehru Place, Noida), malls of 4 to 7 (Saket, Ambience, Mall of India), residential towers of 18 to 32 (Greater Noida, the Noida twin towers, 3.2 to 3.3 m a floor), Terminal 3 about 20 m; mall ground storeys about 4.0 m on a column pitch of about 7.3 m, office lobbies a storey and a half under a drop off canopy of 4.5 to 6 m clear; the crown a steel screen one to two floors over the roof or a sign box.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k7_retail_glass` | Glazed retail or lobby front between columns at 7 to 8 m: a single height mall shop front of about 4 m under a gallery or a canopy, or a double height lobby | 6 to 9 | 4 to 9 |
| gf_plain | `k7_podium_panel` | Blank podium panel of metal mesh, metal panels with louvre bands or stone cladding (car park, mall wall, terminal base) with a frame for brand boards | 6 to 9 | 4 to 9 |
| up_window | `k7_curtain_wall` | Curtain wall bay of blue or green tinted glass, mullions every 1.0 to 1.5 m, a spandrel band at each floor | 6 to 9 | 3.8 to 4.2 |
| up_balcony | `k7_spandrel_bay` | Bay of stone or aluminium cladding with punched or ribbon windows and a band at each floor, or a balcony bay on the residential towers of the new sectors | 6 to 9 | 3 to 4.2 |
| corner | `k7_corner_fin` | Rounded or finned corner of the tower | 3 to 6 | 3.8 to 4.2 |
| parapet | `k7_crown` | Crown with the company name or logo: a steel frame screen one or two floors over the roof, or a lit sign box on the roof edge | 6 to 9 | 3 to 8 |
| roof_room | `k7_plant_screen` | Plant screen and lift rooms, a helipad deck on a few, roof units on a mall | 9 to 20 | 3 to 5 |
| entry | `k7_porte_cochere` | Drop off canopy on two or four raked or round columns, or a glass canopy on steel over the door, with bollards, a boom barrier and a security cabin | 9 to 20 | 4.5 to 7 |

## Colours

Walls (share of fronts): glass_tint #6f8794 45%, grey_concrete #9a9a96 25%, pale_stone #d8cfb8 15%, white_render #ece8dc 15%.
Trim: dark_grey #66686a, blue_band #4d6fa3.

Evidence: archetype commercial_midrise (glass tint, grey concrete, white render); area sheets cyber_city_towers and terminal_3_forecourt (glass and metal panels); the K7 board (P2-1018) shows the same words (blue and green tinted glass, white and pale grey aluminium cladding, buff stone, grey metal panels) plus a yellow mall render, but no photo was measured under a calibrated light, so the shares stay. Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`plant_crown`: Flat roof hidden by a crown screen with the company name or logo, plant and lift rooms behind it, a helipad deck on a few; a mall is one wide flat roof of plant units. Parts: crown_screen, plant_room, helipad, roof_units.

## Sub-kits in the area refinement

- Cyber City office towers
- MG Road and border malls
- Aerocity hotel towers
- Terminal 3 (a landmark)
- unfinished residential towers with scaffold (Sector 99A)

## Photos

The dated Delhi photo board and the measured size sheet: [K7.md](K7.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
