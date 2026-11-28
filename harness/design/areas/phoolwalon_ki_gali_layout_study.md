# Layout study: Phoolwalon ki Gali (P2-590, 2026-11-28)

Input for the zone sheet of HM-04 (batch B16 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-612). Area sheet: `phoolwalon_ki_gali.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (Hauz Khas and Mehrauli lie beyond the 3 km core, so the warp moves them). The 2015 road photo carries 28.5170, 77.1886 and the 2023 park lawn photo 28.5211, 77.1888; both lie in the Mehrauli village area. After the layout warp they are about 1 km from the HM-04 outline. The bus stand photo has no geotag in the file but its title names the Mehrauli bus stand.

## Plan
- The bus stand [1] and its signboard gantry (C1).
- The flower row [2]: mats and garlands under awnings along the lane (block sheet).
- The tomb on the mound [3] at the street end: the anchor (C1).
- Bakshi's map room [4]: a first floor room over a print shop (M33 interior).
- The side lanes [5] with three storey fronts (C2).

## Blocks and floors
- Fronts 2 to 4 storeys, 7 to 13 m; the tomb 15 m on a mound 4 m high; plots of 3 to 4 m.

## Setbacks and frontages
- Stalls reach out 1 to 2 m over the footway; the lane is 5 to 7 m between faces; the bus bay is cut in the road edge.

## Parking
- Bus bays at the stand; autos and e-rickshaws in a line; two wheelers across the footway.

## Open space and trees
- The tomb mound lawn at the street end; the bus stand apron; no park.

## Kiosks, vendors, entrances, underground
- Tea and snack stall under an umbrella, a ticket window at the stand, a print shop; no Metro (the Qutub Minar station is 1 km away).

## Vehicles and crowd
- Passengers and shoppers from dawn; flower buyers at 05:00 to 10:00; light after dark; the Phool Walon ki Sair fair days bring bamboo fans and flowers to the lane (festival, not a subject).

## Signage and shopfront style
- Painted boards and flex over doors, shop names in Hindi and English, bus route boards on the gantry, hand-lettered rate boards for flowers. Names from game/data/names/phoolwalon_ki_gali.json. Mix estimate: 35% flowers and itr, 25% food and sweets, 20% general shops, 20% notices and bus boards.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | HM-04 is not baked | ZONE_BATCHES.md row 18 | the HM-04 zone build, B16 |
| 2 | No bus stand with a signboard gantry and umbrella stalls | photo C1 | the HM-04 zone build, B16 |
| 3 | No octagonal domed tomb on a mound as a street end anchor | photo C1; block sheet anchor | the HM-04 zone build, B16 |
| 4 | No flower row class: mats, heaps of garlands and rate boards | block sheet purpose; photos C1, C4 | the HM-04 zone build, B16 |
| 5 | No black and white painted kerb block on a village road | photo C3 | the HM-04 zone build, B16 |

## Checkable facts

Not written yet. The zone sheet writes `phoolwalon_ki_gali_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `phoolwalon_ki_gali_layout_study.md`, not `phoolwalon_ki_gali_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-612, 2026-11-28)

Checked against final_network.json and HM.json: Phoolwalon ki Gali is the map data Bhulbhulaiya Road (f97228610.0 and f729487041, 6 m) from the tomb corner [-2.929, -6.102] west to Amrai Lane, with its south arm R0933 (6.8 m) from the bus stand corner to the south loop; both are open to walkers, autos and scooters, not cars. MG Road H003 (13.6 m) runs along the north of the box, open past the bazaar and drive beyond (one id, two statuses). The tomb on the mound is at [-2.93, -6.062], 32 m north of the street end; the bus stand at [-2.9, -6.11] on the service lanes; Bakshi's map room at [-3, -6.16], 8 m from R0933; the flower sellers at [-2.87, -6.07]. The Yellow Line viaduct HM-L6 crosses the north-west corner of the box over MG Road. Four mohalla mouths are shut (HM.json closures). The zone sheet is the place `hm04` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `hm04_*` in `india_gate_kartavya_path_layout_facts.json` and its views in `harness/data/zone_views.json` HM-04 (8 eye views and a top view). This file keeps its `_layout_study.md` name until B16-HM04-F draws phoolwalon_ki_gali.
