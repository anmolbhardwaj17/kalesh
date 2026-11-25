# Maroota Swish Desire: reference board

Body `sedan_desire`, the Maroota Swish Desire, a parody of the 2022 Maruti Suzuki Swift Dzire (third generation, 2017 to 2024 body, 2020 facelift, 1.2 K12N DualJet petrol). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add sedan_desire "<Commons file title>"`. The files are in `harness/design/reference/reality/sedan_desire/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. The raw file is the third generation (2017 to 2024 body). The November 2024 new Dzire has a different body: none of its photos or numbers are used.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, left. Facelift grille (2020 on), Chilean GLX | 2023-11-05 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Suzuki_Dzire_1.2_GLX_2022_(53379552217).jpg), RL GNZLZ from Chile | CC BY-SA 2.0 |
| 2 | `add_01.jpg` | Front three quarter, right. Facelift grille, showroom | 2020-11-25 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:2020_Suzuki_Dzire.jpg), عالم السيارات | CC BY 3.0 |
| 3 | `add_02.jpg` | Rear three quarter, left. Pre-facelift VXi in Kolkata, Indian plate; the rear did not change in 2020 apart from a chrome strip | 2018-01-17 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Maruti_Suzuki_Dzire_VXi_VVT_(rear).JPG), Biswarup Ganguly | CC BY 3.0 |

Coverage: front three quarter (1, 2), rear three quarter (3).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/sedan_desire.json`. In short: 3.995 x 1.735 x 1.515 m, wheelbase 2.45 m, tracks 1.53 and 1.52 m, ground clearance 0.163 m, tyres 185/65 R15, kerb mass 898 kg, 66 kW and 113 Nm. Gear ratios: not published (see the sheet). 0 to 100 km/h: 12 s. Braking: 100 to 0 km/h in 44.66 m, 80 to 0 km/h in 28.15 m.

## Licence of the raw file

`assets_inbox/vehicles_raw/2022_maruti_suzuki_swift_dzire.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "2022 Maruti Suzuki Swift Dzire" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/2022-maruti-suzuki-swift-dzire-95451c00cb2d48778f67d798167e7237, published 2024-03-03) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (already in `game/data/credits.json` as `veh_dzire`).

## Badge

No real brand mark. The make is Maroota and the model is Swish Desire, as in `game/data/vehicles/vehicle_set.json`. The real S mark and the real names are never copied from the photos or the file.
