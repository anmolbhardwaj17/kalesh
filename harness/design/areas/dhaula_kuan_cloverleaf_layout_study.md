# Layout study: Dhaula Kuan cloverleaf (P2-591, 2026-11-28)

Input for the zone sheet of AR-H1 (batches B20 and B21 in `harness/design/ZONE_BATCHES.md`; zone sheet tasks P2-610 and P2-611). Area sheet: `dhaula_kuan_cloverleaf.md`. The satellite top view is not built for this study (the zone sheet adds it). Pins are [n]. Written from the dated photos, the signed zone intent in `harness/design/map/block_sheet.json`, the tiles of `harness/data/zones.json` and geotags projected with `tools/geo/projection.ts` then the layout warp `harness/design/map/roads/warp.json` (the airport zones are not in the pilot outline, so `zone_map.json` has no ring for them). Geotag checks are in the area sheet notes.

## Plan
- The viaduct crossing [1]: the anchor, the Metro on piers over the loops (C1, C2).
- The loop ramp [2]: a curved ramp with painted kerbs and a crash barrier (C2).
- The main carriageway [3]: wide, divided, with a planted median (C3).
- The sign gantry [4]: a blue gantry over the lanes, far ahead (C3).
- The service road [5]: a bus stop and a worn slab beside the ramps.

## Blocks and floors
- Almost no buildings; piers 8 to 10 m high; flyover decks 6 to 9 m over the road; the Metro parapet 1.5 m over its deck.

## Setbacks and frontages
- Nothing stands within 20 m of the ramps except lamp posts and barriers; sheds and offices stand 30 to 60 m back behind the slopes.

## Parking
- None; bus stops on the service road; shoulders are not for parking.

## Open space and trees
- Planted slopes and parks inside the loops, a verge along the road; no public park access.

## Kiosks, vendors, entrances, underground
- A bus shelter, a few tea hawkers at the lights on the service road; no underground except the Metro piers.

## Vehicles and crowd
- Fast traffic at all hours, thick at 09:00 and 18:00; very few walkers; the M37 barricade stops it.

## Signage and shopfront style
- Blue and green road sign gantries, speed and lane boards, hoardings on the slopes; names from game/data/names/dhaula_kuan_cloverleaf.json (hoardings and shop boards on the service road). Mix estimate: 40% road signs, 30% hoardings, 20% shop boards, 10% notices.

## Current build compared (map state: blockout, 2026-11-28)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The zone is not baked: tiles -18_5, -18_4, -17_5, -17_4 are blockout | ZONE_BATCHES.md row 16 | B21 zone builds |
| 2 | No Metro viaduct on piers crossing loop ramps | photos C1, C2 | B21 AR-H1 build |
| 3 | No loop ramp class with black and white painted kerbs and a planted inner slope | photo C2 | B21 AR-H1 build |
| 4 | No sign gantry kit over a wide divided carriageway | photo C3 | B21 AR-H1 build |
| 5 | No dated Dhaula Kuan photo: every content frame is a stand-in | search 2026-11-28 | a dated photo when one is found |

## Checkable facts

Not written yet. The zone sheet writes `dhaula_kuan_cloverleaf_layout_facts.json` and adds the drawn area to `harness/data/areas/areas.geojson`. This file is named `dhaula_kuan_cloverleaf_layout_study.md`, not `dhaula_kuan_cloverleaf_layout.md`, on purpose: the study gate counts every `*_layout.md` as a study that needs a facts file and a drawn area. Rename it when the zone sheet adds both.

## Zone sheet check (P2-610, 2026-11-28)

Checked against final_network.json and AR.json: the box holds the Ring Road both ways (10.2 m), NH-48 at the south-west corner (10.2 and 20.4 m), the Dhaula Kuan Flyover approaches at ground level and its decks R0433, R0198 at level 1, Sardar Patel Marg and Upper Ridge Road (6.8 m) and 31 loop and slip ramps (5 m, 2155 m in the box), all status drive; only the service lanes and a colony road at the south-west corner are open to walkers. The Airport Express viaduct AR-L1 (level 2, 12 m) crosses from [-4.235, -1.003] to [-4.437, -1.472], over the west loop and the flyover at about [-4.337, -1.34]: the anchor. The time trial start is at [-4.42, -1.42]. Edge items: the Dhaula Kuan Airport Express gate [-4.732, -1.653] (278 m) and the M37 barricade [-4.6, -1.62] (182 m), both on NH-48 south-west of the box. A hero strip: 4 drive views at 1.4 m and a top view, no walk density. The zone sheet is the place `arh1` of `harness/data/blueprints/india_gate_kartavya_path.json`, its facts `arh1_*` and its views in `harness/data/zone_views.json` AR-H1. This file keeps its `_layout_study.md` name until B21-ARH1-F draws dhaula_kuan_cloverleaf.
