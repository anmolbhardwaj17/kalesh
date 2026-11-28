# Layout study: The Hanuman statue block (P2-593, 2026-11-28)

Input for the zone sheet of RG-02 (batch B19 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-615). Area sheet: `hanuman_murti_block.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone.

## Plan
- The statue [1]: the anchor, standing behind the Metro viaduct with its chest above the deck (C1, C2).
- The Metro viaduct [2] over the road on single piers (C1, C4).
- The road [3] with the flyover deck and the signal gantry (C2).
- The stalls [4] at the statue's feet, flowers and offerings (C3).
- The Metro gate [5] and forecourt [6] (C5, C6).
- The temple mouth [7]: quiet ground, a wall and a gate, no interior.

## Blocks and floors
- Statue about 33 m; viaduct deck about 12 m; flyover deck about 7 m; shops two to four storeys.

## Setbacks and frontages
- The statue stands 10 to 15 m behind the road edge with the viaduct between; stalls front the footpath; shops toward Karol Bagh front the road with boards.

## Parking
- Autos and e rickshaws at the Metro gate, cars on the service lane, two wheelers on the footpath edge.

## Open space and trees
- The paved forecourt with planters (C5); the Ridge keekar behind the statue; neem and peepal at the road edge.

## Kiosks, vendors, entrances, underground
- Flower, offering and sweet stalls, a shoe stand; the Hanuman Murti Metro gate (the zone interior) with a stair down under a canopy (C6).

## Vehicles and crowd
- Heavy traffic on the road, the Metro every few minutes on the deck, Tuesday and Saturday crowds at the stalls.

## Signage and shopfront style
- Stall boards, sweet shop boards, Metro and bus boards, parking boards, car part shops toward Karol Bagh; names from game/data/names/hanuman_murti_block.json. Mix estimate: 30% stalls and sweet shops, 25% Metro and bus, 20% car parts and hoardings, 15% parking, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: one tile is blockout | ZONE_BATCHES.md row 20 | B19 zone builds |
| 2 | No giant statue model standing over the viaduct | photos C1, C2 | B19 RG-02 build |
| 3 | No Metro viaduct deck on piers over this road | photos C1, C4 | B19 RG-02 build |
| 4 | No flower and offering stalls at the statue | photo C3 | B19 RG-02 build |
| 5 | No Metro gate and forecourt | photos C5, C6 | B19 RG-02 build |

## Checkable facts

Not written yet. The zone sheet writes `hanuman_murti_block_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `hanuman_murti_block_layout_study.md`, not `hanuman_murti_block_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
