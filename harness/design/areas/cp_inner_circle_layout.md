# Layout study: Connaught Place, inner circle (P2-078, 2026-11-15)

Why: Anmol, 2026-11-15: "Connaught Place has shops on first floor, ground floor and all, but in the photos I don't see the shops there; I don't see any parking area ... take satellite photo of that area, see how things are there ... understand the scenery, how things are set up". This file says how the inner circle is laid out, block by block and floor by floor, and lists every place where the current build differs, with the task that owns the fix. It is the input for the CP area pass (P2-020), which does not start without it. The outer circle and the radials are in `cp_outer_circle_layout.md`.

Pictures:
- Top view with numbered pins: `cp_inner_circle_layout_top.jpg` (Esri World Imagery, fetched 2026-11-15; kept local, not in git; rebuild with `node harness/design/areas/build_layout_top.mjs cp_inner_circle`). Pin numbers below are written [n].
- The current build: `cp_inner_circle_layout_game.jpg` (top view, 3 street views, and the colonnade close-up `kit_colonnade` of 2026-11-14). Shots come from `harness/verify/scripts/area_layout_shots.js` (`node harness/bin/shoot.mjs --hud off --script harness/verify/scripts/area_layout_shots.js`).
- Street photos: the area board `cp_inner_circle_board.jpg` (C1 to C17, dated, in `cp_inner_circle.md`), the sign photos #15 to #17 in `signboards.md`, and the hero road spec `harness/data/hero_roads/cp_inner_circle.json`.

Sources and confidence: satellite (measured with the scale bar), OSM tags of the pilot extract (block names, parking polygons, metro gates), the dated photos above. Lines marked (known) are general knowledge of CP that the photos do not show directly; the area pass checks them on street imagery before it builds them.

## 1. The plan in one paragraph

Three rings round one park. Central Park [1] is a circle of about 113 m radius. Round it runs the Inner Circle [4], a one-way clockwise road of 3 lanes (OSM `lanes=3`), about 11 to 12 m. Between that road and the inner blocks lies a band about 20 to 30 m deep that is mostly **parking** [5][6][7], with big trees standing in it and the bus stops and metro gates at its edge. Then the six inner blocks A to F [13 to 18], each a curved ring sector about 60 to 75 m deep (radius about 146 m to about 215 m), with a colonnade on the inner face [19] and another on the face to the Middle Circle. The Middle Circle [20] (about 228 m radius) is a narrow one-way road with cars parked on both sides. Beyond it are the outer blocks G to N and the Outer Circle (see the outer study). The south-west sector has no inner block: it is Palika Park with the underground Palika Bazaar [24][25] and the underground Palika car park [26]. Radial roads cut the rings into blocks; where they cut, the gaps hold small petrol pumps [21][22][23], parking and arched block ends.

## 2. Blocks and floors

| Block (pin) | Ground floor | First floor | Roof | Notes |
|---|---|---|---|---|
| A [13] (west) | shops, restaurants, cafes, a bank, behind the colonnade; fast food chains at the corners (OSM: KFC, McDonald's, Starbucks, Keventer's) | offices, restaurants and bars, some shops reached by a stair in the arch passage | terraces, rooftop bars with umbrellas and tents, water tanks, AC plant, small sheds (satellite) | Dhoomimal Gallery, post office, PNB and ICICI banks (OSM) |
| B [14] (north-west) | shops and showrooms, banks; metro gates 1 and 2 in front | offices, bars and restaurants | terraces and sheds | courtyard used for parking and back stairs (satellite: cars in the court) |
| C [15] (north) | shops, cafes, bars | offices, restaurants | rooftop bars | arched passages through to the Middle Circle |
| D [16] (north-east) | shops, restaurants (OSM: Embassy, The Beer Cafe) | restaurants, a hotel (Palace Heights) | rooftop restaurants | |
| E [17] (east) | shops, banks (SBI, Federal Bank), cafes | offices, restaurants | terraces | fronts the largest parking band |
| F [18] (south-east) | bars and restaurants (OSM: OMG, Tafree, Chaayos), banks | bars, restaurants, Holiday Inn rooms (OSM) | rooftop bars | faces metro gates 5 and 6 and Palika Bazaar |

The section is the same round the whole ring:
- **Ground floor: shops only.** One shop per colonnade bay (bay about 4 to 5 m), glass shopfront or a shutter, a fascia board over the opening inside the arcade. Restaurants and cafes take one to three bays and put tables in the arcade at night (known).
- **First floor: mostly not shops.** Offices (CAs, travel agents, small firms), restaurants and bars, a few hotels. It shows as tall windows with shutters or glass, window ACs, and boards only where a bar or restaurant is (large lit name boards over the colonnade roof or on the parapet). A first floor shop is rare. So "shops on every floor" is wrong for CP; "shops below, mixed use above, with restaurant boards up top" is right.
- **Roof:** the original blocks are two storeys (about 11.5 m). Many roofs now carry a light third level: rooftop bars and restaurants with canopies, tents and umbrellas, plus water tanks, AC units and sheds. On the satellite the block roofs are busy and patchy, not flat white.
- **Inside each block:** a service courtyard or light well, reached through arched passages from the Middle Circle side, used for parking, deliveries, stairs and kitchens (satellite: cars in B and C courts).
- **Block ends at the radials:** taller pavilions with pediments, round arches and the block letter (C3, C7 of 2020 and 2021), often with a corner brand.

## 3. Setbacks and frontages

- Colonnade [19]: about 4 to 5 m deep, columns about 0.7 m, paved in grey stone flags with pale joint bands (C4, C9 to C12, 2020 and 2021). The shopfront is the back wall of the arcade.
- In front of the colonnade: a paved strip about 2 to 3 m with bollards and a tactile line (C1 2019), then the parking band [5][6][7] (20 to 30 m of asphalt bays, kerbed islands with trees), then the Inner Circle carriageway [4].
- Park side [3]: kerb, a flower bed with hedges and flowering shrubs (C5 2020, C8 2021), a 3 m footpath with a tactile strip, a green railing on a low plinth, then the park.
- No building setback: the blocks stand on the back edge of the colonnade, one continuous curved front per block.

## 4. Parking (the owner's main point)

- **Inner circle parking band** [5][6][7]: the largest parking in CP. Paid NDMC surface parking in front of every inner block: two rows of cars nose-in or angled, aisles between them, small attendant booths, kerbed islands with trees (satellite: rows of cars in front of B, E and F; OSM `parking=surface` polygons of about 2300 m2 each; C6 2021 shows the open band with parked cars in front of a blue-signed block; C1 2019 shows cars at the kerb behind the colonnade footpath).
- **Middle Circle** [20]: one-way, cars parked nose-in or parallel on both sides, two-wheeler rows tight against the column line, delivery vans (satellite).
- **Block courtyards:** cars inside (satellite).
- **Block gaps:** small lots and petrol pumps [21][22][23] in the gaps at the radials.
- **Two-wheelers:** rows of scooters and motorbikes at the colonnade edge and at the metro gates (photo #17 2022; C1 2019 shows a cycle and scooter at a pole).
- **Underground:** Palika underground car park [26] (OSM `parking=underground`, about 12 000 m2) with the Charkha Museum garden on its roof.
- **Nearby, outside this box:** the Shivaji Stadium and Baba Kharak Singh Marg multi-level car parks to the west (known; see the outer study).
- Autos and taxis: waiting at the bus stops and metro gates [8][9 to 12], green and yellow autos (C14 2022).

## 5. Open space and trees

- Central Park [1]: paved red-pink rings and radial paths, lawns in quarters, a central plaza, an open-air amphitheatre with stone steps and a stage [2] (OSM bleachers and stage), big trees round the edge, the national flag mast (known: about 60 m, in the park). Metro vents and kiosks stand in the park (known).
- Trees: large rain trees and neem in the parking band and along the colonnade footpath (satellite: a near continuous canopy ring round the park and over the parking band; C1 2019). Palms and flowering shrubs in the park.
- Planting at the kerb: flower beds with white and pink flowering shrubs (C5 2020, C8 2021).

## 6. Footpaths, colonnades, medians, crossings

- Colonnade on both faces of every block, continuous except at the radial gaps (C4, C9 to C12).
- No raised median on the Inner Circle (one-way ring); painted lane lines and kerb stripes at the gaps (`cp_inner_circle.md`).
- Crossings at each radial mouth, zebra lines; pedestrians cross the parking band freely.

## 7. Kiosks, vendors, entrances, underground

- Metro: Rajiv Chowk (Blue and Yellow lines interchange) under the park. Gates [9 to 12] are small stair and lift kiosks on the park side footpath and the parking band edge (OSM gates 1 to 8, lift nodes).
- Palika Bazaar [24]: an underground market (electronics, clothes, phones) under Palika Park, entered by stair heads in the lawn and from the park edges; the round plaza and fountain [25] sit on its roof (satellite). The exact stair head positions need a street imagery check.
- Hawkers [27]: books, maps, toys, phone covers at the metro gates and the Palika edge; balloon sellers and pigeons in the colonnade (C2 2019 night, `cp_inner_circle.md`).
- Bus stops [8]: DTC and cluster buses stand on the west side by gates 7 and 8 (satellite: buses there).

## 8. Vehicles and crowd

- Day: sedans and SUVs parking and leaving, autos, app cabs, DTC buses (green and red), delivery scooters. Office workers, shoppers, tourists, families.
- Evening and night: the colonnade is crowded, the bars fill the first floors and roofs, autos queue at the metro gates, the park has groups on the lawns.

## 9. Signage and shopfront style (owner note 2026-11-15)

What CP looks like (photos C1, C3, C7, C14, #15 2025-08-14, #16 2024-03-04, #17 2022-11-19; the mix is an estimate to be checked on street imagery):

| Kind | Share (estimate) | Where | Look |
|---|---|---|---|
| Modern brand fascia with channel letters | about 45% | colonnade bays of brand stores, cafes, chains | a slim dark (black, charcoal) or white fascia panel inside the arch top, individual lit letters (halo or face lit) in the brand colour; clean, one per bay, same height along the block |
| Acrylic or ACP light box fascia | about 20% | banks, chemists, phone and optical shops, ATMs | flat backlit box in brand colours (bank blue and maroon, chemist green), one per shop |
| Old painted, brass or enamel style boards | about 10% | the old shops (booksellers, opticians, sweet shops, tailors, jewellers) | serif lettering, "estd" years, gold on black or maroon, some wood frames; slightly worn |
| First floor and roof boards | about 15% | bars, restaurants, hotels | big lit name boards on the parapet or over the colonnade roof, neon and LED outlines, vertical blades at the block ends, banners |
| Temporary vinyl and flex | about 10% | sale posters in glass, event banners, Middle Circle back shops | printed vinyl, flex on frames (more on the Middle Circle and back faces) |

- Materials and colours: white or cream stucco around everything; fascias dark grey, black or white; brand reds, greens, blues as accents only. No flex on the main inner face (the colonnade rules keep it tidy, known).
- Shopfronts: full-height glass with bright lit interiors (clothes, shoes, cafes), a few shutters; tables of cafes in the arcade.
- Lighting at night: warm downlights in the arcade ceilings, lit letters, lit glass interiors, warm parapet lights; festival fairy lights wrapping the columns.
- Density: one main board per bay, centred; no stacks. Upper floor boards only on bar and restaurant floors.

## 10. Current build compared (shots 2026-11-15, bake 1b666fc621bd17)

What the game builds: the plan is right in outline (park with paths, Inner Circle, a ring of colonnaded two-storey blocks, the Middle Circle, the outer ring and the radials all read in the top view). The rest differs:

| # | Mismatch (game vs real) | Evidence | Owner task |
|---|---|---|---|
| 1 | The parking band between the Inner Circle and the blocks is bare sand-coloured ground: no asphalt bays, no parked cars, no islands, no trees, no booths | street 1 (camera in the band in front of F block), top view | P2-038 (parking lots, bays, booths), P2-055 (parked cars), surface by P2-020 |
| 2 | No trees anywhere: no canopy ring round the park, none in the parking band or at the colonnade | all shots | P2-037 |
| 3 | No parked cars or two-wheelers on the Middle Circle; it reads as a wide open road with sand verges | street 2 | P2-038 (bays), P2-055 (parked cars and two-wheelers), P2-020 |
| 4 | Blocks are solid ring sectors with flat roofs: no service courtyards, no arched passages, no rooftop bars, tanks or sheds | top view | P2-020 (CP blueprint), kit follow-up of P2-010 (rooftop modules) |
| 5 | Every ground floor bay shows the same bookshelf interior; real CP is glass with varied lit interiors (clothes, cafes, banks) | colonnade close-up | P2-056 |
| 6 | Boards: one generic fascia box per bay (white or blue boxes hung in the arcade); no channel letters, no dark heritage fascia, no old painted brass boards, no first floor bar boards | colonnade close-up | P2-071 (atlas cells for channel letters, old boards, bar boards) and P2-020 (CP sign mix and placement rule) |
| 7 | First floor reads as plain shuttered windows everywhere; real first floors mix offices, bars and restaurants with boards and lit windows | streets 1 to 3 | P2-020, kit follow-up of P2-010 (first floor restaurant module) |
| 8 | No metro gate kiosks round the park (Rajiv Chowk gates 1 to 8) | top view, streets | P2-029 (Rajiv Chowk station entrances), placed by P2-020 |
| 9 | Palika Park reads as bare ground: no round plaza and fountain, no Palika Bazaar stair heads, no Charkha garden over the car park | top view | P2-020 |
| 10 | No bus stops or bus bays on the inner circle west side; no auto queues | top view | P2-036 (bus shelters), P2-038 and P2-055 (auto stands and autos) |
| 11 | The park edge has no flower bed or green railing at the kerb | top view, street 1 | P2-036 (railings), P2-037 (beds) |
| 12 | Block ends at the radials are plain continuations of the colonnade; real ends are taller pavilions with pediments and the block letter | street 3 | kit follow-up of P2-010 (colonnade end pavilion), P2-020 |
| 13 | Petrol pumps in the block gaps are missing | top view | P2-038 |
| 14 | Hawkers, balloon sellers, pigeons, crowds absent (life) | all | P2-013 (life points), P2-055 (people at life points) |
| 15 | The ground inside the block sectors shows fan shaped shading artefacts on the roofs (seen from above) | top view | P2-020 (roof mesh), low priority |

Matched: the ring plan and block count, two storeys, the colonnade with round columns, the park with paths, warm two-arm street lamps, the flag in the park.

## 11. What the area pass must do first (order)

1. Parking band surface and bays with parked cars (most of the "empty" feel), trees in it.
2. Trees round the park and along the colonnade.
3. Middle Circle parking both sides and two-wheeler rows.
4. Shopfront glass and lit interiors, then the CP sign mix (section 9).
5. Metro gate kiosks, Palika plaza and stair heads, bus stops.
6. Courtyards, rooftop clutter and end pavilions.

## Checkable facts (P2-147)

The checkable facts of this study, with the owner corrections, are in `cp_inner_circle_layout_facts.json` (format: `LAYOUT_SUMMARY.md` "Checkable facts"). The zone-fit check loads them; area and landmark tasks of its zones start only when the study, its facts, a blueprint and target frames exist (`node harness/bin/studygate.mjs status`).
