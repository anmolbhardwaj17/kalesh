# Layout study: Janpath (P2-078, 2026-11-15)

Input for the area pass P2-020 and the hero roads P2-016. Pictures: `janpath_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs janpath`), `janpath_layout_game.jpg`, the area board (C1 to C12 in `janpath.md`; the 2022-08-16 Janpath and Tibet Market series). Pins are [n].

## Plan
- Janpath runs south from the CP outer circle [1] to Windsor Place [18], about 1.1 km, divided in its upper part, with avenue trees and wide planted verges [16].
- Upper Janpath (north of the metro): the shopping stretch: Janpath old and new mini markets [2], the row of small shops and stalls of the Tibet Market [3], Handloom Haat [4], Janpath Bhawan [5], Oriental Building [6], a surface car park [17].
- Middle: Janpath metro (Violet Line, underground) [9] with gates [7][8], petrol pumps [13][14], a taxi stand [12], Western Court bus terminus [11]; The Imperial [10] set back behind lawns on the west.
- Lower Janpath: government offices (Eastern Court and others) [15], bungalows and big hotels near Windsor Place [19] under heavy tree canopy.

## Blocks and floors
- Upper Janpath: one and two storey market rows: ground floor small shops (clothes, brass, stoles, jewellery, handicrafts), upper floor stores or small offices; the mini markets are low blocks of shops round a lane.
- Lower Janpath: offices in 3 to 6 storey blocks behind walls, hotels in big compounds, no shops.

## Setbacks and frontages
- Market stretch: shops at the back of a 3 m paver footpath with a red and white paver strip in front (C8 to C10), goods hanging at the shutters, stalls on the footpath.
- Lower Janpath: compound walls and lawns, buildings 10 to 40 m back.

## Parking
- Surface car park by the markets [17] (about 2700 m2), kerbside cars and scooters at the Tibet Market edge (C-photos), the taxi stand [12], buses at Western Court [11].

## Open space and trees
- Avenue trees both sides along the whole road, wide planted verges; lawns at The Imperial and the hotels.

## Kiosks, vendors, entrances
- Hawker stands and jewellery stalls on the market footpath, metro gates [7][8] as kiosks on the footpath.

## Vehicles and crowd
- Shoppers and tourists on the market stretch, autos and buses on the road, office workers lower down.

## Signage and shopfront style
- Printed acrylic and flex boards, one per shop at one height, with shop numbers and phone numbers, goods lists, red and white; few painted boards (`signboards.md`; C8 to C10 2022). Mix estimate: 50% printed acrylic, 30% flex, 20% painted. A blue "TIBETAN MARKET" sign on a pole. Hotels and offices: name letters on walls.

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | No avenue trees and no planted verges; the verges are bare sand-coloured ground | streets 1 and 2 | P2-037, P2-016 |
| 2 | The market stretch has no low shop rows, stalls or hanging goods; large blocks with blank walls face the road | street 1 | P2-020 |
| 3 | No car park, parked scooters, taxi stand or bus terminus | streets, top view | P2-038, P2-055 |
| 4 | Metro gates and petrol pumps missing | top view | P2-029, P2-038 |
| 5 | The Imperial and the hotels have no lawns or compound walls | top view | P2-038, P2-020 |

Matched: the straight north-south road, the divided upper part, office and hotel blocks set along it.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `janpath_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
