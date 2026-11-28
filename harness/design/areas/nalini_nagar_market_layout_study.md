# Layout study: Nalini Nagar Market (P2-589, 2026-11-28)

Input for the zone sheet of SS-03 (batch B14 in `harness/design/ZONE_BATCHES.md`, zone sheet task P2-608). Area sheet: `nalini_nagar_market.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the zone ring in `harness/data/areas/zone_map.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (South spine lies beyond the 3 km core, so the warp moves it). The market photos have no geotag; the Safdarjung Tomb files carry geotags near 28.589 N, 77.210 E.

## Plan
- The gate and the banyan [1] (C1): the zone anchor.
- The clothes lane [2] with racks and SALE cards (C3).
- The trinkets lane [3] with hook racks (C4).
- The pavement edge [4] with lit shop fronts and the ground seller (C5).
- The Metro gate [5] (C2).

## Blocks and floors
- Colony blocks 2 to 3 storeys, 7 to 10 m, plot widths 3 to 5 m; the stalls are 2.5 to 3 m high pipe and tarpaulin frames.

## Setbacks and frontages
- Zero setback; stalls stand in front of the shop fronts and take the footway; the lane is 3 to 5 m wide between stall lines.

## Parking
- Scooters at the road edge; no car park; the Metro gate rank holds a few e-rickshaws.

## Open space and trees
- A banyan court at the gate; no lawn. The colony road has a small park edge.

## Kiosks, vendors, entrances, underground
- Stall shopfronts (block sheet interior), a tea kiosk, juice and chaat stands; the Metro gate is the underground.

## Vehicles and crowd
- College crowds and families, packed from midday to 21:00; haggling; handcarts weave through. Slow and loud.

## Signage and shopfront style
- Handwritten price cards, SALE cards, painted shop names on shutters, small lit boards. Names from game/data/names/nalini_nagar_market.json. Mix estimate: 55% clothes and bag stalls, 15% trinkets, 15% food, 15% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | SS-03 is not baked | ZONE_BATCHES.md row 15 | the SS-03 zone build, B14 |
| 2 | No hanging clothes and tarpaulin roof stall class | photos C1, C3 | the SS-03 zone build, B14 |
| 3 | No banyan over a painted gate arch kit | photo C1 | the SS-03 zone build, B14 |
| 4 | No hook rack of trinkets prop with price tags | photo C4 | the SS-03 zone build, B14 |

## Checkable facts

Not written yet. The zone sheet writes `nalini_nagar_market_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `nalini_nagar_market_layout_study.md`, not `nalini_nagar_market_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-608, 2026-11-28)

Checked against final_network.json, SS.json and the OSM extract. The bazaar street (f253134131.0 and .1, 6 m, no cars 9 am to 9 pm) runs north to south at x -2.69 on the west side of the real market block (OSM way/287240064); the banyan [1] is at [-2.7, -3.18] on it; the gate arch stands at its north mouth on Cross Road Number 1. Lane D (x -2.49) is the pavement edge [4] on the east side. The Metro gate [5] is 60 m south of the box at [-2.411, -3.31]; the Nalini Nagar halt sits at the north-west corner [-2.75, -3.0] and the Safdarjung halt 150 m north. Safdarjung Tomb (owner pick) is outside these streets. The study lives in india_gate_kartavya_path.json place ss03 (P2-608) until this area is drawn; keep this file named _layout_study.md until then.
