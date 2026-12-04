# K1 Old city shop house

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Wall to wall shop houses of the old cities (Shahjahanabad, Paharganj, Kashmere Gate, the Mehrauli bazaar): a shop on every front, two to four floors of rooms above, plaster in faded paint over old brick, chhajjas over every window, balconies with grilles, wires across the face.

Kit: **blockout**. Until the kit is made, the code kits `bazaar`, `gali`, `hardware` stand in as blockout. Tasks: P2-953, P2-862, P2-864, P2-979.

## Zones: 22, 398 ha drawn

Building sets that map here: `old_city_bazaar`, `old_city_lanes`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| PD/PD-01 | Red Fort crossing, Netaji Subhash Marg | heritage_fort_precinct | 25 | override: Zone map type 'heritage_fort_precinct with an old_city_bazaar front': the fort comes from the landmark registry, and the street front buildings are the old bazaar fronts on Netaji Subhash Marg (Old Lajpat Rai Market). |
| PD/PD-02 | Chandni Chowk, east half | old_city_bazaar | 10 | by its set |
| PD/PD-03 | Chandni Chowk, west half | old_city_bazaar | 10 | by its set |
| PD/PD-04 | Meethi Baoli | old_city_bazaar | 6 | by its set |
| PD/PD-05 | Jhalar Bazaar and Kucha Zargaran | old_city_lanes | 15 | by its set |
| PD/PD-06 | Kucha Gulab Rai and Kucha Shayar | old_city_lanes | 16 | by its set |
| PD/PD-07 | Kagazi Bazaar and Kitab Sadak | old_city_bazaar | 25 | by its set |
| PD/PD-08 | Jama Masjid, steps and gates | heritage_fort_precinct | 19 | override: Jama Masjid is a landmark; round its foot stand 2 to 4 storey old shop houses and food shops (area sheet jama_masjid_steps). |
| PD/PD-09 | Bazaar Dastarkhwan | old_city_lanes | 13 | by its set |
| PD/PD-10 | Sitara Bazaar and the Itwar Bazaar ground | old_city_bazaar | 13 | by its set |
| PD/Z-SOUTH | The lanes south of Kagazi Bazaar | old_city_lanes | 74 | by its set |
| PD/Z-MID | The lanes between the Chowk and Kagazi Bazaar | old_city_lanes | 11 | by its set |
| PD/Z-MID2 | Z-MID2 | old_city_lanes | 6 | by its set |
| PD/Z-WEST | The wholesale lanes west and north of Meethi Baoli | old_city_bazaar | 10 | by its set |
| ST/ST-02 | GB Road | old_city_bazaar | 16 | by its set |
| ST/ST-03 | Musafir Bazaar | old_city_bazaar | 16 | by its set |
| ST/ST-05 | Gali Imli Wali | old_city_lanes | 13 | by its set |
| ST/Z-PAH | Paharganj lanes | old_city_lanes | 42 | by its set |
| ST/Z-WALL | The wall line behind GB Road | old_city_bazaar | 6 | by its set |
| KG/KG-02 | Kashmere Gate and Purza Bazaar | old_city_bazaar | 13 | by its set |
| KG/Z-MORI | Mori Gate | old_city_bazaar | 29 | by its set |
| HM/HM-04 | Phoolwalon ki Gali | government_colony_market | 11 | override: The Mehrauli bazaar is an old town street: 2 to 4 storey fronts of plaster and brick on 3 to 4 m plots with shops below (area sheet phoolwalon_ki_gali), the old city shop house, not a colony market row. |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 3, 4, 5 |
| Storey height | 3.3 m, ground storey 4.5 m |
| Plot frontage | 3 to 6 m |
| Building depth | 15 to 30 m |
| Setback from the road edge | 0 m |
| Parapet | 1 m |

Evidence: floors: OSM levels in the old_city_bazaar zones (archetype old_city_bazaar p10 3, p50 4, p90 5); plots 3 to 6 m wide and 15 to 30 m deep, wall to wall (district bible old_city_bazaar plot_pattern); board K1.md (P2-953, 13 dated photos): ground storey 4.5 to 5.0 m with a mezzanine over the shops (3.6 to 4.0 m in the lanes), shop bays 2 to 4 m with 2.2 m shutters on a 0.4 to 0.7 m chabutra, upper storey 3.0 to 3.5 m, parapet 0.9 to 1.2 m.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k1_shop_bay` | Shop opening with a rolling shutter box on a raised step (chabutra), a signboard band over it and a second band over the mezzanine on the wholesale streets, a tin or cloth awning over the walk | 2 to 4 | 3.6 to 5 |
| gf_plain | `k1_haveli_door` | Plain ground bay with a timber door in an arched or square stone frame: the stair door to the floors above or a haveli entrance | 1.2 to 3 | 3.6 to 5 |
| up_window | `k1_window_bay` | Upper bay with one or two tall windows, timber or steel shutters and an iron grille, a thin chhajja over each, wires and meter boxes on the face | 2 to 4.5 | 3 to 3.6 |
| up_balcony | `k1_balcony_bay` | Cantilevered balcony on carved brackets with a cast iron, timber or steel grille rail and a chhajja over it, often a whole floor of them, an air conditioner and washing on some | 2 to 4.5 | 3 to 3.6 |
| corner | `k1_corner` | Square or splayed corner bay where a gali meets the street, signboards on both faces | 1.5 to 3 | 3 to 5 |
| parapet | `k1_parapet` | Solid plaster parapet over a moulded cornice band, pierced jaali panels on some, water stains below it | 2.5 to 4.5 | 0.9 to 1.2 |
| roof_room | `k1_mumty` | Stair head room (mumty) with a door, black plastic water tanks on a steel stand beside it | 2.5 to 4 | 2.4 to 3 |
| entry | `k1_katra_gate` | Arched gateway into a katra or gali between two shop houses, a name board over it | 2.5 to 4 | 3.5 to 5 |

## Colours

Walls (share of fronts): cream #e8dcc0 18%, lime_plaster #d9c8a6 14%, faded_pink #d7a9a0 12%, market_red_faded #bd7563 10%, faded_blue #8fa8bd 10%, faded_green #a9bba0 10%, ochre #c79a45 8%, painted_blue #6f94c4 6%, brown_brick #8b5e45 6%, teal #3f8f8c 6%.
Trim: green_timber #4f7a52, dark_grey #66686a, red_sandstone #a4533b.

Evidence: profile chandni_chowk_main (cream, faded pink, faded green, faded blue, teal), chandni_chowk_galis (painted blue, cream, painted pink, ochre), palette market_red_faded (Netaji Subhash Marg, Street View 2025), red_fort_surroundings (brown brick). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`parapet_terrace`: Flat terrace behind a solid plaster parapet, a stair head room (mumty), black or white plastic water tanks on steel stands, cables and clothes lines. The roofs of neighbours touch. Parts: mumty, water_tank_black, cable_bundle, clothes_line, dish.

## Sub-kits in the area refinement

- Chandni Chowk main road fronts (the golden street, hand refined by P2-863)
- haveli lanes with carved doors and jharokhas (PD-06)
- wholesale katras and godowns (PD-04, Z-WEST)
- Paharganj lane fronts with hotel boards
- Mehrauli bazaar (HM-04)

## Photos

The dated Delhi photo board and the measured size sheet: [K1.md](K1.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
