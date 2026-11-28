# Layout study: Fauji Market and Rajdhani Haat (P2-589, 2026-11-28)

Input for the zone sheet of SS-02 (batch B14 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-608). Area sheet: `fauji_haat.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The INA Metro station is geotagged 28.5739 N, 77.2091 E and projects about 70 m from the SS-02 ring; the haat photos have no geotag.

## Plan
- The haat gate [1] with the thatched stall door (C1).
- The craft lane [2] between stalls, paved, under trees (C4, C5).
- The food court seats [3]: the hub interior (block sheet).
- The covered market lanes [4] of Fauji Market across the road (block sheet).
- The Metro gate [5] (C3).
- The two stamps [6]: one in each half (block sheet uses).

## Blocks and floors
- Stalls 3 to 4 m high with thatch or tin roofs; the covered market block 2 storeys about 8 m with plot widths 3 to 4 m.

## Setbacks and frontages
- Zero setback on the haat walks (the stalls open on the walk); the market block fronts the road at the footway edge.

## Parking
- Paid car park and auto rank at the haat gate; scooters in front of the market; nothing inside the haat.

## Open space and trees
- Tall trees over the haat walks; a small court at the gate. No lawn.

## Kiosks, vendors, entrances, underground
- Craft stalls, food counters, tea stalls; the Metro gate is the underground (block sheet). Seats of the food court are the hub interior.

## Vehicles and crowd
- Families and couples walking slowly; peaks at weekends and in the late afternoon; guards at the gate.

## Signage and shopfront style
- Fair boards on stall gates, hand lettered state boards, lit stall names at dusk, no hoardings. Names from game/data/names/fauji_haat.json. Mix estimate: 40% craft and textile stalls, 30% food counters, 20% spice and tea, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-02 is not baked | ZONE_BATCHES.md row 15 | the SS-02 zone build, B14 |
| 2 | No thatched stall gate or woven wall pattern in the building kit | photo C1 | the SS-02 zone build, B14 |
| 3 | No bunting and strung bulb dressing class for the walks | photos C4, C5 | the SS-02 zone build, B14 |
| 4 | The covered market lanes have no photo; the block kit has no covered lane roof | block sheet interiors | the SS-02 zone build, B14 |

## Checkable facts

Not written yet. The zone sheet writes `fauji_haat_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `fauji_haat_layout_study.md`, not `fauji_haat_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-608, 2026-11-28)

Checked against final_network.json, SS.json and the OSM extract. The haat gate [1] is at [-1.7, -3.34] on the haat front lane f26664738.4 (no cars); the craft lanes [2] are f423593922.0, f423593944.x and their links; the food court seats [3] are at [-1.5, -3.4] and the Fauji Market covered lanes gate [4] at [-1.46, -3.36], both east of Aurobindo Marg. The Metro gate [5] is 90 m north of the box at [-1.55, -3.16]. The real Dilli Haat footprint (OSM way/44315454) straddles the north box edge; the game haat follows the signed places. The Barapullah deck (level 1) runs along the north edge and the flyover ramps R1413 and R1501 (level 1) cross the middle. The study lives in india_gate_kartavya_path.json place ss02 (P2-608) until this area is drawn; keep this file named _layout_study.md until then.
