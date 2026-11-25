# Maroota Ekko: reference board

Body `van_ekko`, the Maroota Ekko, a parody of the 2024 Maruti Suzuki Eeco (1.2 K12N petrol, five seats, rear-wheel drive van). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add van_ekko "<Commons file title>"`. The files are in `harness/design/reference/reality/van_ekko/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. The Eeco body has not changed since 2010; the 2022 update was the engine and the dashboard. Photos 1 and 2 (2020) show the same body as the 2024 file. Photos 3 and 4 are Delhi streets.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, right. India, white five-seater | 2020-05-31 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:White_Maruti_Eeco_01.jpg), Bams siblings | CC BY 3.0 |
| 2 | `add_01.jpg` | Rear three quarter, left. The same van | 2020-05-31 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:White_Maruti_Eeco_02.jpg), Bams siblings | CC BY 3.0 |
| 3 | `add_02.jpg` | Rear three quarter, left. A van moving on a New Delhi road | 2023-10-22 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Van_moving_on_New_Delhi_Road_(P1140597).jpg), author not named | CC BY-SA 4.0 |
| 4 | `add_03.jpg` | Side, front left. Silver van in Azadpur, Delhi (a "S.N. Azadpur Delhi-33" sign behind) | 2026 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Maruti_Suzuki_Eeco.jpg), Theodorenerdfinch | CC0 |

Coverage: front three quarter (1), rear three quarter (2, 3), side (4).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/van_ekko.json`. In short: 3.675 x 1.475 x 1.825 m, wheelbase 2.35 m, tracks 1.28 and 1.29 m, ground clearance 0.16 m, tyres 155 R13 LT, kerb mass 970 kg, 59.4 kW and 104.4 Nm. Gear ratios: not published (see the sheet). 0 to 100 km/h: not published. Braking: not published.

## Licence of the raw file

`assets_inbox/vehicles_raw/2024_maruti_suzuki_eeco.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "2024 Maruti Suzuki Eeco" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/2024-maruti-suzuki-eeco-6d1931e262534c96a096b2d18bbc54b9, published 2026-07-03) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (already in `game/data/credits.json` as `veh_eeco`).

## Badge

No real brand mark. The make is Maroota and the model is Ekko, as in `game/data/vehicles/vehicle_set.json`. The real S mark and the real names are never copied from the photos or the file.
