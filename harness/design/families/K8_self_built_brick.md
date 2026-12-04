# K8 Self built brick

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Houses built plot by plot by their owners, one floor at a time: a concrete frame with brick infill, bare on the sides and plastered and painted on the front, three to five floors on plots of 3 to 8 m, rebar left up for the next floor, steel doors, small barred windows, tin sheds on the roof. The bastis, the urban villages (Hauz Khas Village, Mehrauli, Mahipalpur), Nabi Karim, Nizamuddin Basti and the east Delhi back lanes.

Kit: **blockout**. Until the kit is made, the code kits `gali`, `hardware` stand in as blockout. Tasks: P2-1002.

## Zones: 12, 393 ha drawn

Building sets that map here: `basti`, `urban_village`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| ST/ST-06 | Patri Wali Basti | basti | 8 | by its set |
| ST/Z-NABI | Nabi Karim | old_city_lanes | 10 | override: Nabi Karim is a dense self built settlement: brick and concrete frame houses of 4 to 6 floors on small plots, not old city shop houses. |
| ST/Z-NABI2 | Z-NABI2 | old_city_lanes | 9 | override: The rest of Nabi Karim, as ST/Z-NABI. |
| JP/JP-02 | Kiran Mohalla | mixed_midrise | 25 | override: Kiran Mohalla: houses of four and five storeys on 5 to 8 m plots one lane apart (area sheet laxmi_nagar_back_lanes), built plot by plot. |
| JP/JP-04 | Gali Kabadi Wali | mixed_midrise | 13 | override: Gali Kabadi Wali: two and three storey godowns and houses on a back lane (area sheet laxmi_nagar_back_lanes). |
| JP/JP-05 | Bela basti | basti | 25 | by its set |
| JP/Z-EAST | Roofs below the bund | mixed_midrise | 105 | override: Zone map type 'the roofs of east Delhi below the bund': the self built roofscape of the colonies under the bund. |
| JP/Z-SHAK | Back lanes behind the den | mixed_midrise | 12 | override: Shakarpur back lanes: self built houses one lane apart, as JP-02. |
| SS/SS-04 | Gali Qawwal, Nizamuddin | old_city_lanes | 14 | override: Nizamuddin Basti is an urban village: houses 3 to 4 storeys on 3 to 4 m plots with balconies and air conditioners (area sheet gali_qawwal_nizamuddin). |
| HM/HM-01 | Talaab Wali Gali | urban_village | 13 | by its set |
| HM/Z-MEHV | Mehrauli village lanes | urban_village | 91 | by its set |
| AR/Z-MAH | Village lanes behind the strip | urban_village | 69 | by its set |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 2, 4, 5 |
| Storey height | 3 m, ground storey 3.4 m |
| Plot frontage | 3 to 8 m |
| Building depth | 6 to 18 m |
| Setback from the road edge | 0 m |
| Parapet | 0.8 m |

Evidence: OSM levels in the old_city_dense zones p10 2, p50 4, p90 6 (archetype old_city_dense); area sheets talaab_wali_gali (four and five storey village houses on plots of 3 to 5 m), gali_qawwal_nizamuddin (3 to 4 storeys on 3 to 4 m plots), laxmi_nagar_back_lanes (four and five storeys on 5 to 8 m plots, godowns of two and three); district bible basti (one and two storey brick and tin rooms on 15 to 40 m2); board K8.md (P2-1002, 13 dated photos): upper storey 3.0 to 3.2 m, ground storey 3.0 m over a 0.3 to 0.6 m plinth (3.4 to 3.9 m to the first floor slab in the lanes), shop rooms 2.4 to 2.8 m wide with shutters 1.7 to 1.9 m wide, plots 4 to 6 m on the measured fronts, first floor balconies projecting 0.9 to 1.2 m over the lane, brick parapets 0.9 to 1.0 m and next floor walls left at 1.5 to 1.9 m.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k8_shop_room` | Small shop room with a rolling shutter on a raised plinth step, the name board over it, a tin awning or a tarpaulin on poles | 2.4 to 3.5 | 3.2 to 3.8 |
| gf_plain | `k8_ground_room` | Ground room of bare brick or rough plaster with a steel door and a barred window | 2.5 to 4 | 2.8 to 3.2 |
| up_window | `k8_window_bay` | Upper bay of brick infill in a concrete frame, a small barred window and a chhajja stub | 2.5 to 4 | 2.8 to 3.1 |
| up_balcony | `k8_balcony_bay` | Thin cantilever balcony with a steel grille, closed in with tin or glass on some | 2.5 to 4 | 2.8 to 3.1 |
| corner | `k8_column_edge` | Bare concrete column at the plot edge, the side wall of unplastered brick | 0.3 to 0.5 | 2.8 to 3.1 |
| parapet | `k8_parapet` | Low brick parapet, half plastered, rebar ends standing up from the columns | 2.5 to 4 | 0.6 to 1 |
| roof_room | `k8_roof_shed` | Tin roofed stair head or a roof room half built, water tanks beside it | 2 to 3.5 | 2.2 to 2.8 |
| entry | `k8_lane_door` | Narrow stair door off the lane with a steel gate and the meter board, up one or two steps from the lane | 1 to 1.5 | 2.1 to 2.6 |

## Colours

Walls (share of fronts): orange_brick #b9683a 30%, brown_brick #8b5e45 15%, grey_concrete #9a9a96 15%, painted_pink #d98fa0 10%, painted_blue #6f94c4 10%, faded_green #a9bba0 10%, cream #e8dcc0 10%.
Trim: dark_grey #66686a, teal #3f8f8c, green_timber #4f7a52.

Evidence: area sheets patri_wali_basti and talaab_wali_gali; the bare brick sides (orange and brown brick) and painted fronts are an estimate; the K8 board (P2-1002) shows the same words (bare brick, grey concrete, cream, pink, teal and blue paint) but no photo was measured for colour, so the shares stay. Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`open_rebar`: Flat roof left ready for the next floor: column stubs with rebar sticking up, a low brick parapet half plastered, a tin roofed room or shed, water tanks. Parts: rebar_stubs, tin_shed, water_tank_black, clothes_line, dish.

## Sub-kits in the area refinement

- bastis of brick and tin rooms (ST-06, JP-05)
- urban village nightlife lanes (HM-01)
- Mehrauli and Mahipalpur village lanes
- Nabi Karim
- Nizamuddin Basti round the dargah
- east Delhi back lanes and roofs below the bund

## Photos

The dated Delhi photo board and the measured size sheet: [K8.md](K8.md) (hand written, not generated). The sizes and pieces above take its measured numbers.
