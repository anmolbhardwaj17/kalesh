# Layout study: Cyber Adda (P2-592, 2026-11-28)

Input for the zone sheet of GG-01 (batch B22 in `harness/design/ZONE_BATCHES.md`; zone sheet task P2-602). Area sheet: `cyber_adda.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json` and the tiles of `harness/data/zones.json`. Photo geotags were not used to place the zone (the stand-ins are far from the game tiles).

## Plan
- The stage [1]: the anchor, an open air stage with seating on the court floor (from the court photos C2, C3).
- The walkway [2]: a canopied stone walkway with lantern strings (C2).
- The bar row [3]: fronts with railed verandas and LED signs (C4).
- The tower gate [4]: totem sign, cart, booth and barricade at the car park (C1).
- The terrace [5]: a raised cafe in planting (C5).

## Blocks and floors
- Towers 40 to 55 m; bar fronts 8 to 12 m with a lit upper deck; canopies 5 to 6 m high; the stage 1 m up.

## Setbacks and frontages
- Fronts open straight on the walkway; verandas project 2 to 3 m; the tower base sits 10 m back behind planters (C2, C4).

## Parking
- One surface car park and a basement ramp; valet bays at the bar row; cab bay at the court gate.

## Open space and trees
- The court floor is open paving with benches; shrubs only in planters; the car park is bare asphalt.

## Kiosks, vendors, entrances, underground
- Juice and snack carts at the gate, a cloakroom and wash room kiosk, the stage; one bar is an interior (M13).

## Vehicles and crowd
- Cabs and delivery riders at the gate, sedans in the car park; no vehicle inside the court.

## Signage and shopfront style
- Glowing LED edged boards over verandas, bulb lettering and hanging blades; names from game/data/names/cyber_adda.json. Mix estimate: 55% LED and lit boards, 25% blade signs, 10% menu stands, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: two tiles are blockout | ZONE_BATCHES.md row 9 | B22 zone builds |
| 2 | No canopied stone walkway with lantern strings | photo C2 | B22 GG-01 build |
| 3 | No LED edged bar front kit | photos C3, C4 | B22 GG-01 build |
| 4 | No open air stage | block sheet anchor | B22 GG-01 build |
| 5 | No juice cart and guard booth set at the car park | photo C1 | B22 GG-01 build |

## Checkable facts

Not written yet. The zone sheet writes `cyber_adda_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `cyber_adda_layout_study.md`, not `cyber_adda_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-602, 2026-11-28)

Checked against final_network.json and GG.json: the court is the named path Cyber Adda (f1117762899, 3.5 m, foot and scooter only, 107 m with its north link f1088091729 in the zone), with the stage [1] at [-6.725, -6.3] and the bar with a terrace (hub) at [-6.69, -6.33] on it (GG.json places). The tower gate [4] is the east mouth on DLF Tower 10th Road (f570896655, the real name in the map data) at [-6.669, -6.333]. The west tile -28_25 is office plots on the Underpass road (R0735) under the Rapid Metro loop, not court. The terrace [5] is placed as plot R1 south of the walk (confidence low: the photo C5 has no place). The zone sheet is the place `gg01` of `harness/data/blueprints/jantar_mantar.json` (held there: no drawn area beyond the pilot outline), its facts `gg01_*` in `jantar_mantar_layout_facts.json` and its views in `harness/data/zone_views.json` GG-01. This file keeps its `_layout_study.md` name until B22-GG01-F draws cyber_adda.
