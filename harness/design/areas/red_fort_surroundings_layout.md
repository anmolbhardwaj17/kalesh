# Layout study: Red Fort, moat and Lahori Gate (P2-078, 2026-11-15)

Input for the area pass P2-023. Pictures: `red_fort_surroundings_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs red_fort_surroundings`), `red_fort_surroundings_layout_game.jpg`, the area board (C1 to C18 in `red_fort_surroundings.md`; 2019 to 2026). Pins are [n].

## Plan
- The fort is an irregular octagon of red sandstone walls about 1 km by 0.5 km, with the dry moat [9] (a grass ditch) outside the west and south walls. Lahori Gate [1] on the west faces Chandni Chowk across a paved forecourt [12] and the open Lal Qila ground [10]; Delhi Gate [8] on the south.
- Inside: Chhatta Chowk [2] (a vaulted covered bazaar), then Naubat Khana [3], Diwan-i-Aam [4], the river-side palace row [5] on the east wall, Hayat Bakhsh garden [6], and the long two-storey British barracks [7] (now museums), with lawns and trees between.
- Netaji Subhash Marg [14] runs north-south along the west; Ring Road [18] along the east; the rail line and bridge to Salimgarh on the north [19]; Dilli Chalo Park [20] to the south.

## Blocks and floors
- Inside the fort: monuments (one storey pavilions on plinths), barracks (two storeys, museums and offices). Shops only in Chhatta Chowk: small vaulted shops both sides of a covered street, souvenirs and crafts, one level with a gallery above.
- Outside on Netaji Subhash Marg: the Chandni Chowk end has temples [17] and shop-houses (see the Chandni Chowk study); the fort side is open ground.

## Setbacks and frontages
- The wall rises straight out of the moat; the moat is about 20 to 25 m of grass; outside it a road or path and the open ground (satellite, C3 to C8 2025).

## Parking
- Coach and car parking by the forecourt [13] (check the exact place on street imagery; the photo set shows a blue P board, `red_fort_surroundings.md`). Autos and e-rickshaws wait at the forecourt edge and at the Chandni Chowk end [14].
- Police vans and barriers on event days (Independence Day).

## Open space and trees
- The Lal Qila ground [10]: wide open earth and grass, used for events (Independence Day seating, Ramlila sets [11]: temporary structures seen on the imagery).
- Inside: lawns, gardens with paths in a grid (Hayat Bakhsh), large trees.
- Trees line Netaji Subhash Marg and the moat edge.

## Footpaths, medians, entrances
- A paved forecourt of red sandstone and grey stone [12] leads to Lahori Gate (C14 2021, C16 2022); security and ticket gates at the barbican.
- Netaji Subhash Marg is divided with a median.
- Lal Quila metro gates 1 and 2 [15][16] on Netaji Subhash Marg.

## Kiosks and vendors, vehicles and crowd
- Vendors at the forecourt edge (water, snacks, toys), guides and photographers; tourist crowds in the forecourt, school groups, police and CISF.

## Signage and shopfront style
- Official: ASI and CISF boards, brown tourist boards, a blue parking P board, metro boards (`red_fort_surroundings.md`). No shop boards except small painted or printed boards in Chhatta Chowk (check) and the shop-houses across the road (Chandni Chowk style).

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | Plain red boxes stand next to Netaji Subhash Marg near the fort (no detail, read as placeholders) | street 2 | P2-023 |
| 2 | The forecourt to Lahori Gate is bare sand-coloured ground, not paved stone | street 1 | P2-023 |
| 3 | No trees on Netaji Subhash Marg, the moat edge or inside the fort | all | P2-037 |
| 4 | Inside the fort is mostly bare ground with scattered blocks: no lawns in a grid, no gardens, no barracks, no palace row | top view | P2-023 (landmark interior), P2-008 art |
| 5 | Chhatta Chowk covered bazaar not built | top view | P2-023 |
| 6 | No parking, autos, vendors or tourists at the forecourt; no metro gates | streets | P2-038, P2-055, P2-029 |
| 7 | The open Lal Qila ground has no event structures or worn earth patches | street 1 | P2-023 (low priority) |

Matched: the fort wall and Lahori Gate (hero landmark), the moat line, lawns west of the wall.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `red_fort_surroundings_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
