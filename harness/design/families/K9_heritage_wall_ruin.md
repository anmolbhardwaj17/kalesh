# K9 Heritage wall and ruin

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

The stone edges of the old capitals: fort ramparts of red sandstone, rubble walls with bastions, arched gateways, arcades of niches, chhatris, and broken ruins in lawn or scrub. The monuments themselves come from the landmark registry by hand; this family is the walls, gates and ruin pieces round them.

Kit: **blockout**. Until the kit is made, the code kits `hardware`, `office` stand in as blockout. Tasks: P2-1002.

## Zones: 12, 259 ha drawn

Building sets that map here: `heritage_fort_precinct`, `ruins_park`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| PD/PD-S1 | Red Fort: Lahori Gate, the covered bazaar, the ramparts | heritage_fort_precinct | 13 | by its set |
| PD/Z-FORT | Red Fort and its lawns | heritage_fort_precinct | 26 | by its set |
| IT/IT-03 | Feroz Shah Kotla ruins | ruins_park | 15 | by its set |
| IT/IT-04 | Purana Qila lake and the zoo gate | ruins_park | 11 | by its set |
| IT/IT-05 | Raj Ghat | ruins_park | 8 | by its set |
| IT/Z-FORT | Purana Qila and the zoo | heritage_fort_precinct | 59 | by its set |
| JP/Z-TEMPLE | The temple grounds | ruins_park | 37 | by its set |
| SS/SS-05 | Humayun's Tomb forecourt | ruins_park | 14 | by its set |
| SS/Z-TOMB | The tomb gardens | ruins_park | 15 | by its set |
| HM/HM-02 | Hauz Khas tank and madrasa ruins | ruins_park | 19 | by its set |
| HM/HM-03 | Qutub complex | ruins_park | 29 | by its set |
| HM/HM-05 | Archaeological Park: the stepwell and the twin tomb | ruins_park | 13 | by its set |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 1, 2, 4 |
| Storey height | 4.5 m, ground storey 5 m |
| Plot frontage | 20 to 400 m |
| Building depth | 3 to 12 m |
| Setback from the road edge | 0 to 30 m |
| Parapet | 1.8 m |
| Wall height | 6 to 33 m |

Evidence: OSM levels in the heritage_fort_precinct zones p10 1, p50 2, p90 4 (archetype heritage_fort_precinct: the low blocks round the monuments); area sheets red_fort_surroundings (rampart 18 to 33 m of red sandstone), purana_qila_lake (fort wall 15 to 20 m with bastions), feroz_shah_kotla (rubble wall 8 to 10 m with bastions); board K9.md (P2-1002, 21 dated photos): the Purana Qila gate block 13.7 m with an outer arch 5.1 by 8.2 m and a passage 2.6 by 3.75 m, jharokhas 1.5 by 2.9 m, Red Fort merlons at a 1.5 m pitch and 1.5 m high, bastions 10 to 14 m across, niche bays 1.8 to 2.5 m wide at a 3 to 4 m pitch.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k9_ticket_kiosk` | Low kiosk at the gate: a white security cabin with barricades and a railing queue in front, or a ticket and office door set in the old wall | 2.5 to 6 | 2.5 to 4 |
| gf_plain | `k9_wall_run` | Rubble or dressed sandstone wall panel, weathered and stained | 4 to 10 | 6 to 20 |
| up_window | `k9_arcade_niche` | Row of arched niches or arcade bays, the face of a ruin or a baoli wall | 3 to 5 | 4 to 8 |
| up_balcony | `k9_jharokha` | Projecting stone balcony window on the wall | 2 to 3.5 | 2.5 to 4 |
| corner | `k9_bastion` | Round or polygonal bastion where the wall turns | 8 to 16 | 8 to 20 |
| parapet | `k9_merlons` | Crenellated wall top with merlons and loopholes, broken on a ruin | 4 to 10 | 1.2 to 2.5 |
| roof_room | `k9_chhatri` | Domed pavilion on four or more pillars on a bastion or a gate | 3 to 6 | 4 to 8 |
| entry | `k9_gateway` | Deep arched gateway in the wall with a timber door leaf | 6 to 14 | 8 to 20 |

## Colours

Walls (share of fronts): red_sandstone #a4533b 40%, buff_sandstone #c9a974 20%, pale_stone #d8cfb8 15%, brown_cream #a58b6a 15%, lime_plaster #d9c8a6 10%.
Trim: dark_grey #66686a, brown_brick #8b5e45.

Evidence: palette red_sandstone (Red Fort sheet #a4533b), area sheets purana_qila_lake and feroz_shah_kotla (rubble, grey and brown stone), agrasen_baoli_hailey_lanes (rubble masonry with a pale plaster patina). Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`crenellated`: The wall top is a walk behind merlons with loopholes; chhatris (domed pavilions) on bastions and gates; a ruin's top is broken and grown with grass and scrub. Parts: merlons, chhatri, grass_on_top.

## Sub-kits in the area refinement

- Red Fort and Salimgarh red sandstone (PD)
- Purana Qila and Feroz Shah Kotla rubble (IT)
- Mehrauli, Qutub and Hauz Khas ruins (HM)
- Humayun's Tomb gardens and Nizamuddin tombs (SS)
- memorial lawn enclosures (Raj Ghat)
- the temple grounds wall (JP/Z-TEMPLE; the temple is a landmark)

## Photos

The dated Delhi photo board and the measured size sheet: [K9.md](K9.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
