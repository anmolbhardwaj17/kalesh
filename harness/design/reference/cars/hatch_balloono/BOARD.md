# Maroota Balloono: reference board

Body `hatch_balloono`, the Maroota Balloono, a parody of the 2022 Maruti Suzuki Baleno (second generation, February 2022 on, 1.2 K12N DualJet petrol). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add hatch_balloono "<Commons file title>"`. The files are in `harness/design/reference/reality/hatch_balloono/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. Only the 2022 new body. The 2015 to 2022 Baleno is not used.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, left. India 2022 Alpha, trade plate (launch press car) | 2022-02-25 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:2022_Maruti_Suzuki_Baleno_Alpha_(India)_front_view.jpg), Milind Kwatra | CC BY 3.0 |
| 2 | `add_01.jpg` | Rear three quarter, left. India 2022 Alpha, Haryana plate | 2022-03-02 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:2022_Maruti_Suzuki_Baleno_Alpha_(India)_rear_view.jpg), DriveSpark | CC BY 3.0 |
| 3 | `add_02.jpg` | Rear three quarter, left. UAE GLX, same body | 2025-12-05 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Suzuki_Baleno_GLX_UAE_02_(cropped).jpg), Abdulla Al Muhairi | CC0 |

Coverage: front three quarter (1), rear three quarter (2, 3).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/hatch_balloono.json`. In short: 3.99 x 1.745 x 1.5 m, wheelbase 2.52 m, tracks 1.51 and 1.515 m, ground clearance 0.17 m, tyres 195/55 R16, kerb mass 955 kg, 66 kW and 113 Nm. Gear ratios: not published (see the sheet). 0 to 100 km/h: not published. Braking: not published.

## Licence of the raw file

`assets_inbox/vehicles_raw/2022_maruti_suzuki_baleno.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "2022 Maruti Suzuki Baleno" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/2022-maruti-suzuki-baleno-438c1b0c1a4e4732aa1a3cbb505d19e5, published 2024-10-18) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (already in `game/data/credits.json` as `veh_baleno`).

## Badge

No real brand mark. The make is Maroota and the model is Balloono, as in `game/data/vehicles/vehicle_set.json`. The real S mark and the real names are never copied from the photos or the file.
