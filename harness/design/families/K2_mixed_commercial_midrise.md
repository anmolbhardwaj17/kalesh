# K2 Mixed and commercial midrise

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

The common Delhi street block of the last fifty years: a concrete frame with brick infill and plaster, shops or showrooms on the ground floor, flats, offices or hotel rooms above, horizontal windows with grilles, balconies, flex boards and air conditioners on every floor. Daryaganj, Karol Bagh, Laxmi Nagar main road, the colony markets, Paharganj and Mahipalpur hotels.

Kit: **blockout**. Until the kit is made, the code kits `bazaar`, `office`, `market`, `hotel` stand in as blockout. Tasks: P2-952, P2-966, P2-969, P2-970, P2-978.

## Zones: 17, 225 ha drawn

Building sets that map here: `commercial_midrise`, `mixed_midrise`, `hotel_strip`, `government_colony_market`, `hospital_campus`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| PD/PD-11 | Daryaganj: Itwari Kitab Bazaar and Dilruba Talkies | commercial_midrise | 13 | by its set |
| PD/Z-DARYA | Daryaganj grid | commercial_midrise | 41 | by its set |
| PD/Z-WALL | Asaf Ali Road front (the south wall line) | commercial_midrise | 9 | by its set |
| ST/ST-04 | Sarai Road hotels | hotel_strip | 10 | by its set |
| CP/CP-05 | Pahadi Market, Janpath | commercial_midrise | 16 | by its set |
| CP/Z-N | North of the Outer Circle | commercial_midrise | 16 | by its set |
| CP/Z-MID | Offices behind the circle | commercial_midrise | 10 | by its set |
| RL/RL-03 | Nawab Market | government_colony_market | 13 | by its set |
| KG/Z-LOTH | Lothian Road fronts | commercial_midrise | 12 | by its set |
| JP/JP-01 | Laxmi Nagar market on Vikas Marg | mixed_midrise | 19 | by its set |
| JP/JP-03 | Topper Gali | mixed_midrise | 6 | by its set |
| SS/SS-02 | Fauji Market and Rajdhani Haat | government_colony_market | 13 | by its set |
| SS/SS-03 | Nalini Nagar Market | government_colony_market | 12 | by its set |
| AR/AR-03 | Mehmaanpur | hotel_strip | 6 | by its set |
| GG/GG-03 | Jhatpat Gali | commercial_midrise | 6 | by its set |
| RG/RG-02 | The Hanuman statue block | ruins_park | 5 | override: The Hanuman statue is a landmark; round it are shops and houses of two to four storeys toward Karol Bagh (area sheet hanuman_murti_block), not ruins. |
| RG/Z-KAROL | Market streets behind the statue | mixed_midrise | 18 | by its set |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 2, 4, 7 |
| Storey height | 3.2 m, ground storey 4 m |
| Plot frontage | 5 to 12 m |
| Building depth | 12 to 30 m |
| Setback from the road edge | 0 to 3 m |
| Parapet | 1.1 m |

Evidence: OSM levels in the commercial_midrise zones p10 2, p50 4 (archetype commercial_midrise; its p90 13 is the towers, now K3 and K7); area sheets laxmi_nagar_vikas_marg (4 and 5 storeys, 14 to 18 m, plots 5 to 8 m), nawab_market (2 storeys, 8 to 9 m), mehmaanpur (4 to 6 storeys, plots 6 to 10 m), daryaganj_kitab_bazaar (4 to 8 storeys); district bible commercial_midrise plots 600 to 3,000 m2; board K2.md (P2-952, 11 dated photos): ground storey 3.8 to 4.5 m with a 0.9 to 1.2 m board band, shop bays 3 to 4.5 m with 2.6 to 3.0 m shutters, upper storey 3.0 to 3.4 m, parapet 1.0 to 1.2 m.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k2_shop_front` | Shop or showroom front of one or two shutter bays, a glazed or shutter opening, a full width flex board band and a steel canopy | 3 to 6 | 3.8 to 4.5 |
| gf_plain | `k2_ground_plain` | Plain plastered ground bay with a grilled window: a godown, an office or a parking bay | 3 to 6 | 3.8 to 4.5 |
| up_window | `k2_window_bay` | Upper bay with a horizontal aluminium sliding window, a steel grille and a thin chhajja, an air conditioner below it | 3 to 5 | 3 to 3.4 |
| up_balcony | `k2_balcony_bay` | Projecting balcony with a steel railing, glazed in or used as a store on some | 3 to 5 | 3 to 3.4 |
| corner | `k2_corner` | Square or rounded corner bay with brand boards stacked on both faces | 2 to 4 | 3 to 4.5 |
| parapet | `k2_parapet` | Plaster parapet with a steel railing top, a hoarding frame on some | 3 to 5 | 1 to 1.2 |
| roof_room | `k2_roof_room` | Stair and lift head room with water tanks, dish antennas and a mobile mast on some | 3 to 5 | 2.6 to 3.2 |
| entry | `k2_stair_door` | Narrow stair entrance with a collapsible steel gate, letter boxes and a column of name boards | 1 to 1.6 | 2.1 to 3 |

## Colours

Walls (share of fronts): cream #e8dcc0 20%, grey_concrete #9a9a96 18%, white_render #ece8dc 14%, painted_pink #d98fa0 10%, painted_yellow #e2c04f 10%, painted_blue #6f94c4 8%, brown_cream #a58b6a 10%, painted_red #b84a3c 5%, faded_pink #d7a9a0 5%.
Trim: glass_tint #6f8794, dark_grey #66686a, blue_band #4d6fa3.

Evidence: archetype commercial_midrise (grey concrete, white render, glass tint), profile janpath (painted red, cream, grey concrete), paharganj_station (painted pink, blue, yellow, brown cream), area sheets laxmi_nagar_vikas_marg and mehmaanpur (plaster and tile). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`railing_terrace`: Flat terrace behind a parapet with a steel railing top, stair and lift head room, water tanks, dish antennas, a mobile mast or a hoarding frame on some. Parts: stair_room, water_tank_black, dish, mobile_mast, hoarding_frame.

## Sub-kits in the area refinement

- Daryaganj, Asaf Ali Road and Lothian Road colonial fronts with arcades
- Laxmi Nagar coaching blocks with stacked boards (JP-01, JP-03)
- colony market rows of two floors (Nawab, Fauji, Nalini Nagar markets)
- Paharganj and Mahipalpur budget hotels with neon names
- Karol Bagh showrooms

## Photos

The dated Delhi photo board and the measured size sheet: [K2.md](K2.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
