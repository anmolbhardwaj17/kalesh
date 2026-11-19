# Layout study: Connaught Place, outer circle and radials (P2-078, 2026-11-15)

Input for the CP area pass (P2-020). Read `cp_inner_circle_layout.md` first: the block section, the sign mix and the parking rules there hold here too; this file adds what is different on the outer ring.

Pictures: `cp_outer_circle_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs cp_outer_circle`), `cp_outer_circle_layout_game.jpg` (current build), the area board `cp_outer_circle_board.jpg` (C1 to C19 in `cp_outer_circle.md`). Pins are [n].

## 1. Plan

- Outer ring blocks G to N [2 to 7], between the Middle Circle [8] (about 228 m radius) and the Outer Circle [1] (about 300 m). Each block is about 60 to 70 m deep, with a colonnade on the Middle Circle face and on the Outer Circle face.
- The Outer Circle [1]: one-way clockwise, 4 lanes (OSM `lanes=4`), about 14 m, plus a parking lane on the block side [9].
- Ten roads leave the Outer Circle [11 to 20] (OSM names): Janpath (south), Sansad Marg (south-west), Baba Kharak Singh Marg (south-west), Shaheed Bhagat Singh Marg (west), Chelmsford Road (north-west, to the station), State Entry Road (north), Vivekanand Marg (north-east), Connaught Lane (east), Barakhamba Road (south-east), Kasturba Gandhi Marg (south-south-east).
- Beyond the Outer Circle the city changes at once: office towers of 8 to 25 floors on Barakhamba Road and Kasturba Gandhi Marg [21] (Statesman House, Gopaldas Bhawan, New Delhi House), Jeevan Bharti [22] at Janpath, hotels and the Hanuman Mandir to the west, lower bungalows and flats to the north-west; the Blue Line viaduct over Panchkuian Road [29] and the rail lines to the north-east [28].

## 2. Blocks and floors

- Outer blocks: the same section as the inner ones. Ground floor shops behind both colonnades (showrooms, banks, restaurants, the Plaza cinema in H block [3], the Regal and Odeon era cinemas on the ring, known); first floor offices, restaurants and bars; rooftop bars and sheds; service courtyards inside, reached by arched passages (the Plaza building passages, `cp_outer_circle.md`).
- The outer face is more commercial and busier than the inner face: bigger brand boards, banks, travel agents, more traffic in front.
- The towers outside the ring: ground floor banks, showrooms and food courts (OSM: Standard Chartered, HSBC, Axis, food corners on Barakhamba Road), offices above, forecourts with parking and security booths.

## 3. Setbacks and frontages

- Outer face: colonnade about 4 to 5 m, then a 2 to 3 m paver footpath, then the parking lane [9] (cars nose-in or angled along the block side), then the carriageway.
- Outside of the ring: towers set back 5 to 15 m behind walls and forecourts with parking and guard booths; the footpath 2 to 3 m grey and red pavers with trees in pits (C9 to C13 Barakhamba Road 2022, C14 to C16 Kasturba Gandhi Marg 2022).

## 4. Parking

- Parking lane along the outer face of every outer block [9] (satellite: cars along the block side of the ring).
- Middle Circle [8]: cars both sides, two-wheeler rows.
- Street-side parking bays off the ring, for example by G block [10] (OSM `parking=street_side`, about 1300 m2).
- Palika underground car park [24]; tower forecourt parking on the radials.
- Multi-level car parks west of CP on Baba Kharak Singh Marg and at Shivaji Stadium (known; outside the box, on radial [13]).
- Taxi and auto stands at the radial mouths; tow trucks and barriers seen on the radials (`cp_outer_circle.md`).

## 5. Open space and trees

- A continuous line of mature trees on the outer side of the ring and on every radial (C14 to C16, satellite).
- Palika Park and the Charkha garden [23][24] in the south-west sector, Central Park at the middle.
- Small parks at the radial corners (OSM leisure=park pieces).

## 6. Footpaths, medians, crossings, underground

- Raised medians with black and yellow kerbs on the radials, not on the ring (C9 to C13).
- Zebra crossings at every radial mouth; the Janpath pedestrian subway under the Outer Circle (2021 photos #8, #10 in `cp_outer_circle.md`: a bright tiled underpass with stairs onto the footpath).
- Barakhamba Road metro gates [26]; Rajiv Chowk gates are on the inner ring.

## 7. Kiosks and vendors, vehicles and crowd

- Hawkers at subway mouths and metro gates, tea stalls by the towers, food carts on Barakhamba Road (OSM food courts, C9 to C13).
- More traffic and less leisure than the inner ring: buses on the radials, autos, app cabs, delivery riders, office commuters (C17 2022 "Everyday Buzz").

## 8. Signage and shopfront style

- Outer face of the outer blocks: the same tidy colonnade fascias as the inner ring (section 9 of the inner study), with more banks and travel agents (acrylic light boxes, about 25% here), and larger brand boards over the colonnade roof (lit letters on the parapet).
- Middle Circle faces and back shops: older and more mixed boards: painted boards, acrylic boxes, some flex, tailors, printers, small eateries (about 30% flex and painted on these faces, estimate).
- Towers outside the ring: company names in metal letters on the facade or the forecourt wall, bank boards at the ground floor, few shop boards.
- Photos: #17 (2022-11-19), C9 to C13 (2022-08-30), C17 (2022-11-19).

## 9. Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | No parking lane along the outer face and no cars parked on the ring or the Middle Circle | streets 2 and 3, top view | P2-038 (parking lane), P2-055 (parked cars), P2-020 |
| 2 | The ground between the kerb and the buildings is bare sand at the radial mouths; a green lawn strip with a red path stands where the real ring has a footpath, parking lane and trees | street 3 | P2-038, P2-020 |
| 3 | No trees on the ring or the radials | all | P2-037 |
| 4 | Inside the colonnade the back wall is a blank plaster wall in places, with no shopfront | street 1 (camera under the H or G block arcade) | P2-020, kit follow-up of P2-010 (colonnade shop bay on every bay) |
| 5 | A generic 4-storey shop block with boards on every floor stands at the ring edge (street 3, left); real ring frontage is the colonnade block or a set-back office tower | street 3 | P2-020 (CP blueprint replaces OSM footprints) |
| 6 | Towers beyond the ring stand without forecourts, walls or guard booths | street 2, top view | P2-038 |
| 7 | No Janpath subway mouths or Barakhamba metro gates | top view | P2-031 (Janpath subway), P2-029 (metro gates) |
| 8 | No auto and taxi stands, bus shelters at the radial mouths | streets | P2-036 (shelters), P2-038 and P2-055 (stands, autos) |
| 9 | Middle Circle and back faces use the same tidy fascias as the main face; real back faces are more mixed and worn | close-up (inner study) | P2-071, P2-020 |
| 10 | Rooftop clutter, courtyards and passages missing (as the inner ring) | top view | P2-020, kit follow-up of P2-010 |

Matched: the ring and radial road plan, one-way rings, the two-storey colonnade blocks round the ring, warm two-arm lamps, the flag seen over the park.

## Owner correction (2026-11-15): the Middle Circle faces are back sides
Anmol: the colonnade (pillared corridor) runs only on the Inner Circle faces of the inner blocks and the Outer Circle faces of the outer blocks (and the radial road ends). The faces on the Middle Circle are the backs of both rings of blocks: no pillars, no arcade; plain rear walls with service doors, back stairs, small back shops and eateries, kitchens and exhaust ducts, AC units, pipes and wiring, parked cars and two-wheelers along them.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `cp_outer_circle_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
