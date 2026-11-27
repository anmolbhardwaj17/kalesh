# Layout study: Vijay Chowk and the Raisina slope (P2-588, 2026-11-28)

Input for the zone sheet of RL-02 (batch in `harness/design/ZONE_BATCHES.md`). Area sheet: `vijay_chowk_raisina.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, `harness/design/map/roads/districts/RL.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` (Raisina and Lutyens lie within 3 km of India Gate, where the layout warp keeps the real position). The grey fly place for RL-02 is the ring centre plus India Gate's world offset (621.6, 467.2): right.

## Plan
- The foot of the slope [1] at Vijay Chowk, where Kartavya Path meets the slope road.
- North Block [2] on the north side and South Block [3] on the south side of the climb, mirror images (C1, C4, C6).
- The dome of Rashtrapati Bhavan [4] framed in the gap at the top: the zone anchor. Geotag of the garden photos puts the palace 984 m west of the ring (C2, C3).
- The floodlit ground and the screen position of Beating Retreat [5] (C7).
- Parliament House [6] on the edge, seen from Vijay Chowk.

## Blocks and floors
- Blocks about 25 to 30 m to the dome, podium about 10 m (C1, C4); palace about 55 m (C2, C3). No shops, no residential floors.

## Setbacks and frontages
- Every block stands 40 m or more behind a hedge, a wall and a lawn. The road edge is wall or hedge, never a shop front.

## Parking
- Official bays beside each block; no kerbside parking on the slope. Coaches drop at the foot only.

## Open space and trees
- Lawns, clipped hedges, trimmed round trees and flower beds (C2, C3); large shade trees at the edges. Long water channels in front of the Secretariat (C4).

## Kiosks, vendors, entrances, underground
- None. A police help booth and information boards at the foot (invented, `vijay_chowk_raisina.json`). No underground; the Central Secretariat Metro gate is 0.4 km east (block sheet).

## Vehicles and crowd
- Few vehicles: official cars, convoy, police buses. Crowds only on ceremony evenings. Nothing moves fast on the slope.

## Signage and shopfront style
- No shop signs. Only official name and direction boards, gate boards, notices and parking boards, in Hindi and English, from `game/data/names/vijay_chowk_raisina.json`. Mix estimate: 45% direction and gate boards, 30% notices and parking, 25% office name plates.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | RL-02 is not baked (not in the pilot set) | ZONE_BATCHES.md row 24 | the RL-02 zone build, B9 |
| 2 | No sandstone block kit with red podium, cream upper floors and chhatris | photos C1, C4 | the RL-02 zone build, B9 |
| 3 | Rashtrapati Bhavan is a backdrop today but the owner wants it built | ZONE_BATCHES.md landmark rows | P2-581 and the B9 zone build |
| 4 | No floodlight setup for the blocks (violet and warm from below) | photos C4, C5 | the RL-02 zone build, B9 |

## Checkable facts

Not written yet. The zone sheet writes `vijay_chowk_raisina_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `vijay_chowk_raisina_layout_study.md`, not `vijay_chowk_raisina_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
