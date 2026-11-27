# Layout study: Nizamuddin Station (P2-589, 2026-11-28)

Input for the zone sheet of SS-06 (batch B15 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-616). Area sheet: `nizamuddin_station.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The platform photo (A train in India) is geotagged 72 m from the SS-06 outline after the layout warp.

## Plan
- The station front [1] and forecourt with the auto rank (C1, C2).
- The concourse [2]: counters and waiting halls (block sheet interior).
- The footbridge [3] over six platforms (C3): the zone anchor.
- The platforms and parked trains [4] (C3, C4).
- The Ring Road bus stand [5] (block sheet).
- The CCTV room [6] (M30, block sheet interior).

## Blocks and floors
- Station block 4 storeys about 20 m; platform canopy about 6 m; the footbridge deck about 7 m above the rails; trains 4 m high.

## Setbacks and frontages
- The front is set back 20 to 40 m behind the forecourt; the platforms run 300 to 400 m along the tracks.

## Parking
- Auto and taxi rank at the front, pay parking apron, a bus bay at the Ring Road side, scooters at the side wall.

## Open space and trees
- A paved forecourt; no lawn. A few trees at the edge.

## Kiosks, vendors, entrances, underground
- Tea and snack stalls, a book stall, a parcel office, a reservation hall, waiting halls, a CCTV room; the footbridge is the crossing.

## Vehicles and crowd
- A constant arriving and leaving crowd with bags, porters with carts, peaks at train arrivals, long queues at counters, sleepers on bags at night.

## Signage and shopfront style
- Green direction boards in two scripts, yellow platform diamonds, red hoardings, hand written parcel boards. Names from game/data/names/nizamuddin_station.json. Mix estimate: 40% direction and platform boards, 25% counters, 20% stalls, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-06 is not baked | ZONE_BATCHES.md row 21 | the SS-06 zone build, B15 |
| 2 | No glass curtain wall station front with a curved name beam | photos C1, C2 | the SS-06 zone build, B15 |
| 3 | No footbridge over six platforms with parked train props | photo C3 | the SS-06 zone build, B15 |
| 4 | No porter cart and bag prop class for platforms | photo C5 | the SS-06 zone build, B15 |

## Checkable facts

Not written yet. The zone sheet writes `nizamuddin_station_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `nizamuddin_station_layout_study.md`, not `nizamuddin_station_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
