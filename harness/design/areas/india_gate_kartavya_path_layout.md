# Layout study: India Gate and Kartavya Path (P2-078, 2026-11-15)

Input for the area pass P2-021 (and the hero roads P2-016). Pictures: `india_gate_kartavya_path_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs india_gate_kartavya_path`), `india_gate_kartavya_path_layout_game.jpg` (current build), the area board (C1 to C20 in `india_gate_kartavya_path.md`; the 2022-09-12 Kartavya Path evening series and the 2024 to 2026 India Gate shots). Pins are [n].

## Plan
- India Gate [1] stands on a raised plaza at the west end of a hexagon of roads, the C-Hexagon [4] (one-way ring, 5 lanes from imagery). East of it, inside the hexagon, the Netaji canopy [2] in its own round lawn, then the National War Memorial [3] (concentric rings of walls and paths). Children's Park [12] lies south of the canopy.
- West of India Gate, Kartavya Path [5] runs as a straight axis: a central red granite promenade and walks, closed to cars at the hexagon, with long canals [6] on both sides crossed by small bridges, lawn panels [7] with rows of trees, and cross roads at Janpath [13] and the hexagon's west side.
- Around: institutional buildings set far back in compounds: Baroda House [14], Patiala House courts [15], NGMA in Jaipur House [16], Bikaner House [17], the Vice President's enclave [20], and the new Central Vista office blocks [18] and works [19] to the west.

## Blocks and floors
- No shops on the axis. Buildings are government and institutional: one to three storeys with lawns (the princely houses), new office blocks of 6 to 8 storeys behind walls. Ground floors are offices or museum halls; nothing is a shop front.
- Food and goods come only from kiosks and carts [9][10][11].

## Setbacks and frontages
- Every building stands 30 m or more behind a wall or railing and a lawn; the road edge is lawn, hedge, footpath, chain bollards (C1 to C8 2022: low cream stone bollards with black chain along the walks).

## Parking
- A parking strip on the north side of the lawns along Kartavya Path [8] (cars on imagery). Coaches and cars park on the side roads round the hexagon at peak times (known; check). No kerbside parking on the hexagon itself (police).
- Parking inside the institution compounds.

## Open space and trees
- Lawns everywhere: the hexagon panels, the Kartavya Path lawn panels, Children's Park. Rows of trees (jamun and others) along the lawns, big canopy on the hexagon's outer edge (satellite).
- Canals [6]: long rectangular water channels with stone edges.

## Footpaths, medians, crossings
- Red-pink stone walks 6 to 8 m with cream bands along the lawns (C1 to C8); underpasses for walkers at the Janpath crossing (known; check).
- The hexagon has wide footpaths on both edges and crossings at the radial roads.

## Kiosks, vendors, entrances
- Kartavya Path vending zones [9][10]: red plazas with kiosk blocks and toilets (check exact spots).
- Ice-cream carts, balloon and toy sellers, tea on bicycles on the hexagon lawns in the evening [11] (C1 to C8, known).
- No metro on the axis (Central Secretariat and Khan Market stations are outside the box).

## Vehicles and crowd
- Evening crowds of families on the lawns, cyclists on the walks, security (CISF and police) at India Gate and the War Memorial, cars and buses on the hexagon, few autos.

## Signage and shopfront style
- Almost no shop boards. Official signs only: green "Kartavya Path" boards in four scripts on black posts with arrows (C1 to C8), brown tourist boards, the War Memorial's own lettering, caution boards; kiosk names on small uniform panels in the vending zones (check).
- Lighting: warm lamp posts along the walks, India Gate floodlit at night.

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | No trees: the tree rows along the lawns and the canopy on the hexagon edge are missing | streets 1 and 2, top view | P2-037 |
| 2 | The verges between the roads and the lawns are bare sand-coloured ground; real verges are lawn, hedge or red stone walk | streets 1 and 2 | P2-016 (hero road edges), P2-021 |
| 3 | No chain bollards along the walks, no vending plazas or kiosks, no carts | street 1 | P2-036 (bollards), P2-013 (vending points), P2-021 |
| 4 | The canals show as dark strips from above but are not read at street level (no stone edge, no bridges seen) | top view, street 1 | P2-021 |
| 5 | The War Memorial rings are not built as a landmark | top view | P2-021 (landmark tier), P2-008 art |
| 6 | No parking strip with parked cars north of the lawns | top view | P2-038, P2-055 |
| 7 | Institution compounds (Baroda House, Patiala House, NGMA) have no walls, gates or lawns of their own | street 2, top view | P2-038 |
| 8 | No crowds, families or security on the lawns at evening | all | P2-013, P2-055 |

Matched: the hexagon plan, India Gate and the canopy as landmarks, big lawns, the axis.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `india_gate_kartavya_path_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
