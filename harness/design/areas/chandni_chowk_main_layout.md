# Layout study: Chandni Chowk main road (P2-078, 2026-11-15)

Input for the area pass P2-023 and the street rebuild P2-047. Pictures: `chandni_chowk_main_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15, local only; rebuild with `node harness/design/areas/build_layout_top.mjs chandni_chowk_main`), `chandni_chowk_main_layout_game.jpg`, the area board (C1 to C15 in `chandni_chowk_main.md`, 2022 to 2026) and the owner photos `harness/design/reference/owner/chandni_chowk_main/01` to `05` (2022 or later). Pins are [n].

## Plan
- One straight street about 1.3 km from Fatehpuri Masjid [12] (west) to the Red Fort end [1] (east), about 25 to 30 m between building fronts.
- Since the 2021 redevelopment the whole width is red sandstone [14], one level, no kerb: a central line of planters and bollards, side lanes for walkers and rickshaws, stalls pushed back to the fronts (owner photos 01, 03, 05). Cars are not allowed 9 am to 9 pm (known).
- Big frontages: Lal Jain Mandir and Gauri Shankar temple [1][2] at the east end, Central Baptist Church [5], Gurdwara Sis Ganj [6] with its forecourt, Sunehri Masjid [7], Bhagirath Palace [4] and Lajpat Rai Market [3] behind the north side, the Town Hall [11] with Kaccha Bagh [10] behind it, the Omaxe mall over the multi-level car park [9], Khari Baoli [13] past the west end.
- Gali mouths open off both sides every 30 to 80 m: Dariba Kalan [16] and Nai Sarak [17] on the south, Kinari and others (see the galis study).

## Blocks and floors
- Shop-houses three to five storeys, built wall to wall. Ground floor: shops (saris, sweets, electronics, shoes), each 3 to 5 m wide, open fronts with shutters, a raised platform. First and second floors: stores and godowns, small offices and workshops, some homes; balconies, jharokhas and grilles; boards climb two or three storeys [15].
- Wholesale markets behind the north frontage (Bhagirath Palace, Lajpat Rai) are deep blocks of small shops on internal lanes.

## Setbacks and frontages
- No setbacks: the shop platforms meet the sandstone. Temples and the gurdwara have forecourts and steps (owner 01, 04).

## Parking
- None on the street. The multi-level car park under the Omaxe mall at Gandhi Maidan [9] is the bazaar car park; autos and rickshaws gather at the Red Fort end [18] on Netaji Subhash Marg and at Fatehpuri. Two-wheelers parked in gali mouths (known).

## Open space and trees
- Few trees on the street: young trees and shrubs in the central planters, palms at Sis Ganj (owner 01, 03, 04). Kaccha Bagh behind the Town Hall is open ground.

## Footpaths, medians, entrances
- Central planter line with sandstone bollards (octagonal, carved) and terracotta pots (owner 03, 05); heritage double-arm black lamp posts with lantern heads (owner 01).
- Metro: Chandni Chowk gate 5 [8] near the mall; Lal Quila gate 1 [19] at the east end.

## Kiosks, vendors, vehicles, crowd
- Sandstone stalls and kiosks in fixed spots (owner 03), cycle rickshaws with red and blue seats, e-rickshaws, handcarts, porters; crowds all day; overhead wires still cross in places (owner 03).

## Signage and shopfront style
- Old bazaar mix (`signboards.md`, owner 03, C6 2025, C14 2022): painted boards and lit acrylic boxes stacked two or three high (about 40% acrylic and glow boxes, 30% painted tin and wood, 20% flex, 10% vertical boards and enamel discs, estimate), Hindi first with English, some Urdu; blue, white, yellow and red grounds; heavy wear on old boards. Banks and chains use clean branded boxes (SBI, C14).
- At night: lamp light warm, lit shop interiors, glow boxes (owner 02).

## Current build compared (shots 2026-11-15)

| # | Mismatch | Evidence | Owner task |
|---|---|---|---|
| 1 | The street is asphalt with kerbs, footpaths and a green median strip; real is red sandstone wall to wall with planters and bollard lines | streets 1 and 2 | P2-047 |
| 2 | Thin frame shapes float over the street near Sis Ganj (outlines with no surface) | street 1 | P2-023 (or the kit that draws them; check) |
| 3 | A blank beige box stands in the street near Sis Ganj | street 1 | P2-047 (sandstone kiosks), P2-023 |
| 4 | Gurdwara Sis Ganj, the temples and the Town Hall are not built as landmarks | street 1, top view | P2-023, P2-008 art |
| 5 | No rickshaws, carts, stalls or crowds | all | P2-013, P2-055 |
| 6 | Heritage lamp posts, bollards and planters missing | streets | P2-047, P2-036 |
| 7 | The Omaxe multi-level car park has no ramps or car park look | top view | P2-023 |

Matched: the straight street, dense shop-houses with stacked boards and balconies on both sides, gali mouths.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `chandni_chowk_main_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
