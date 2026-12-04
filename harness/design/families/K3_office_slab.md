# K3 Office slab

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Set back government, press, hospital and company blocks of the 1960s to 1990s on walled plots: long concrete or brick slabs of five to fifteen floors with ribbon windows, sun shade grids and fins, a canopied porch and a guard hut at the gate, name letters on the roof. ITO, Bahadur Shah Zafar Marg, Barakhamba Road, AIIMS, the stations and bus terminals.

Kit: **blockout**. Until the kit is made, the code kits `office` stand in as blockout. Tasks: P2-954, P2-967, P2-971, P2-972, P2-980.

## Zones: 24, 854 ha drawn

Building sets that map here: `institutional_offices`, `central_vista_offices`, `transit`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| PD/Z-STN | SPM Marg and the Old Delhi station wall | transit | 18 | by its set |
| ST/ST-01 | Ajmeri Gate forecourt | transit | 19 | by its set |
| CP/CP-06 | Jantar Mantar and the protest road | institutional_offices | 12 | by its set |
| CP/CP-07 | Agrasen ki Baoli and the Hailey lanes | commercial_midrise | 6 | override: Glass and concrete office towers of 12 to 20 storeys on both sides of the lane (area sheet agrasen_baoli_hailey_lanes). |
| CP/Z-E | Barakhamba towers | commercial_midrise | 60 | override: Zone map type 'commercial_midrise: office towers': the Barakhamba Road towers are concrete office slabs of 10 to 25 floors. |
| CP/Z-S | Hotels and institutes | institutional_offices | 65 | by its set |
| CP/Z-W | West of the circle | institutional_offices | 10 | by its set |
| CP/Z-SW | Z-SW | institutional_offices | 4 | by its set |
| IT/IT-01 | ITO crossing | institutional_offices | 25 | by its set |
| IT/IT-02 | Press row, Bahadur Shah Zafar Marg | institutional_offices | 5 | by its set |
| IT/IT-S1 | The High Court on Sher Shah Road | institutional_offices | 5 | by its set |
| IT/Z-EXPO | The exhibition grounds | institutional_offices | 76 | by its set |
| IT/Z-COURT | The courts and Tilak Marg | central_vista_offices | 73 | by its set |
| IT/Z-IP | IP Estate offices | institutional_offices | 17 | by its set |
| IT/Z-STAD | Kotla Stadium and the Ring Road front | institutional_offices | 23 | by its set |
| RL/Z-NORTH | Hotels and institutes | central_vista_offices | 138 | by its set |
| RL/Z-INST | Lodhi Estate and the institutes | institutional_offices | 81 | by its set |
| KG/KG-01 | ISBT | transit | 14 | by its set |
| SS/SS-01 | AIIMS gates and the Seva hospital | hospital_campus | 24 | override: AIIMS: hospital blocks behind gates, long concrete slabs (area sheet aiims_gates); the same family as the hospital back blocks SS/Z-SAFD. |
| SS/SS-06 | Nizamuddin station | transit | 11 | by its set |
| SS/Z-SAFD | Hospital back blocks | institutional_offices | 32 | by its set |
| SS/Z-STAD | Rajdhani Stadium | institutional_offices | 43 | by its set |
| SS/Z-SKK | The bus terminal | transit | 17 | by its set |
| GG/Z-UDYOG | Sheds and office blocks across the expressway | commercial_midrise | 79 | override: Zone map type 'industrial sheds and office blocks': low sheds and plain office blocks on plots, the slab family, not a shop street. |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 3, 5, 12 |
| Storey height | 3.6 m, ground storey 4.5 m |
| Plot frontage | 30 to 120 m |
| Building depth | 14 to 25 m |
| Setback from the road edge | 8 to 30 m |
| Parapet | 1 m |

Evidence: OSM levels in the institutional_offices zones p10 3, p50 5, p90 12 (archetype institutional_offices); district bible institutional_offices (4 to 12 floors on walled plots of 1 ha or more); area sheets ito and press_row_zafar_marg (glass and concrete slabs of 6 to 15 floors), agrasen_baoli_hailey_lanes (towers of 12 to 20 storeys), kashmere_gate_transit (terminal hall 10 to 12 m); board K3.md (P2-954, 15 dated photos): office bays 3.6 to 4.5 m (fins at 1.0 to 1.3 m inside a bay), upper storey 3.4 to 3.8 m with ribbon windows 1.2 to 1.7 m high, ground storey 4.0 to 5.0 m on a 0.3 to 0.6 m plinth, parapet 0.9 to 1.5 m, 6 to 11 floors on the central slabs.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k3_ground_glass` | Glazed ground bay (bank, reception, showroom, ticket hall) under a deep concrete canopy | 3.6 to 7.2 | 4 to 6 |
| gf_plain | `k3_ground_plain` | Plain ground bay of exposed concrete, red sandstone or brick cladding with high windows or a jaali, the name letters on the band over it on some | 3.6 to 7.2 | 4 to 6 |
| up_window | `k3_window_band` | Office bay of a ribbon window between concrete or brick spandrels, deep vertical fins | 3.6 to 7.2 | 3.4 to 3.8 |
| up_balcony | `k3_sunshade_bay` | Bay behind a deep concrete sun shade grid (brise soleil), the 1960s to 1980s Delhi office face | 3.6 to 7.2 | 3.4 to 3.8 |
| corner | `k3_stair_core` | Blank stair and lift core at the end of the slab, small stair windows in a column | 4 to 8 | 3.4 to 4.8 |
| parapet | `k3_parapet` | Concrete parapet with a coping, a deep plain band over a sun shade face, the name letters on a steel frame on it on some | 3.6 to 7.2 | 0.9 to 1.5 |
| roof_room | `k3_plant_room` | Lift machine room and plant housing, a cooling tower and a water tank | 6 to 12 | 3 to 4.5 |
| entry | `k3_porch_gate` | Canopied porch at the door, and at the road a steel gate between stone piers under a tensile or steel canopy, a guard hut and a railing on a low wall | 6 to 12 | 3.5 to 6 |

## Colours

Walls (share of fronts): grey_concrete #9a9a96 30%, brown_cream #a58b6a 20%, orange_brick #b9683a 15%, cream #e8dcc0 15%, buff_sandstone #c9a974 10%, white_render #ece8dc 10%.
Trim: glass_tint #6f8794, blue_band #4d6fa3, dark_grey #66686a.

Evidence: archetype institutional_offices (grey concrete, brown cream, glass tint), profile ito (grey concrete, brown cream, orange brick, blue band), archetype central_vista_offices (buff sandstone, cream). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`plant_roof`: Flat roof behind a low concrete parapet, a lift machine room and plant housing set back, cooling towers, name letters on some. Few tanks seen from the street. Parts: plant_room, cooling_tower, water_tank_concrete, name_letters.

## Sub-kits in the area refinement

- ITO and press row slabs with name letters
- Barakhamba and Hailey Road towers
- hospital blocks (AIIMS, Safdarjung)
- station and bus terminal halls (ISBT, Nizamuddin, Sarai Kale Khan)
- Udyog Vihar sheds and office blocks
- brick institutes on Lodhi Road

## Photos

The dated Delhi photo board and the measured size sheet: [K3.md](K3.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
