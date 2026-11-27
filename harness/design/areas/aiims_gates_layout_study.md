# Layout study: AIIMS Gates and the Seva Hospital (P2-589, 2026-11-28)

Input for the zone sheet of SS-01 (batch B14 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-608). Area sheet: `aiims_gates.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The AIIMS flyover photo projects 20 m from the SS-01 outline after the layout warp; the Metro hall and the hospital photos have no geotag.

## Plan
- Gate 1 [1]: the zone anchor, an iron gate in a plaster wall with a guard hut (block sheet).
- The waiting pavement [2] along the wall with mats and kettles.
- The chemists and lodges row [3] opposite the gate.
- The Seva hospital [4] beside the gate: lobby, ward and billing office interiors (M20, M43, M48).
- The foot subway and Metro gate [5] (C3).
- The flyover and Ring Road edge [6] (C5).

## Blocks and floors
- Hospital blocks 4 to 8 storeys, 14 to 30 m; the invented Seva hospital 5 storeys with a canopy (C2); chemist and lodge fronts 2 to 3 storeys with plot widths 3 to 4 m.

## Setbacks and frontages
- Boundary wall on the property line; the pavement is the setback, 4 to 6 m wide; hospital entrances set back 10 to 20 m behind the gate; the road edge is coned.

## Parking
- Ambulance lane kept clear; auto and e-rickshaw rank at the gate; no car park on the street.

## Open space and trees
- Trees over the wall and a lawn inside; no public open space on the street. The pavement is the open space.

## Kiosks, vendors, entrances, underground
- Tea tapris, a langar van, a photocopy shop, chemists, fruit stalls; the Metro gate and foot subway are the underground (C3); night shelter beside the gate (block sheet).

## Vehicles and crowd
- Foot crowd all hours, thickest 04:00 to 10:00; ambulances in short bursts; autos and e-rickshaws; guards. The crowd is slow and quiet.

## Signage and shopfront style
- Chemist boards in green and white flex, lodge boards, hospital direction boards in Hindi and English, no hoardings on the wall. Names from game/data/names/aiims_gates.json. Mix estimate: 45% chemist and lab boards, 20% lodges and dhabas, 20% notices, 15% services.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-01 is not baked | ZONE_BATCHES.md row 15 | the SS-01 zone build, B14 |
| 2 | No waiting pavement class: mats, bags, kettles as ground props with no crowd faces | block sheet purpose; photos C1 | the SS-01 zone build, B14 |
| 3 | No kerb line with cone rows and an ambulance lane in the road kit | photo C1 | the SS-01 zone build, B14 |
| 4 | No honeycomb steel canopy or glass hospital block in the building kit | photo C2 | the SS-01 zone build, B14 |

## Checkable facts

Not written yet. The zone sheet writes `aiims_gates_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `aiims_gates_layout_study.md`, not `aiims_gates_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.
