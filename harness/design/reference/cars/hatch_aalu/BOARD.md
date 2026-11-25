# Maroota Aalu 800: reference board

Body `hatch_aalu`, the Maroota Aalu 800, a parody of the 2020 Maruti Suzuki Alto 800 (2019 to 2023 facelift, BS6, 796 cc F8D three-cylinder). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add hatch_aalu "<Commons file title>"`. The files are in `harness/design/reference/reality/hatch_aalu/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. No dated public photo of the facelift rear was found on Commons; photo 3 is the same rear on the 2014 car. The 2022 Alto K10 is a different body and is not used. The 2013 Commons photos are older than the 2014 line and are left out.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, right. 2020 Alto 800 GLX (Chile), the 2019 facelift front | 2022-11-20 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:2020_Suzuki_Alto_800_GLX_(Chile)_front_view.jpg), RL GNZLZ | CC BY-SA 2.0 |
| 2 | `add_01.jpg` | Front three quarter, right. Facelift (2019) car, close | 2019-08-07 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Suzuki_Alto_Facelift.jpg), Leonardobravo87 | CC BY-SA 4.0 |
| 3 | `add_02.jpg` | Rear three quarter, left. 2014 GL (Chile), the pre-facelift car; the 2019 facelift changed the front only, the rear is the same | 2014-04-27 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Suzuki_Alto_800_GL_2014.jpg), order_242 from Chile | CC BY-SA 2.0 |

Coverage: front three quarter (1, 2), rear three quarter (3).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/hatch_aalu.json`. In short: 3.445 x 1.49 x 1.475 m, wheelbase 2.36 m, tracks 1.295 and 1.29 m, ground clearance 0.16 m, tyres 145/80 R12, kerb mass 762 kg, 35.3 kW and 69 Nm. Gear ratios: not published (see the sheet). 0 to 100 km/h: not published. Braking: not published.

## Licence of the raw file

`assets_inbox/vehicles_raw/2020_maruti_suzuki_alto_800.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "2020 Maruti Suzuki Alto 800" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/2020-maruti-suzuki-alto-800-dad66ee4a05a4f51bd0b9bf64ba6d4ef, published 2024-11-12) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (already in `game/data/credits.json` as `veh_alto800`).

## Badge

No real brand mark. The make is Maroota and the model is Aalu 800, as in `game/data/vehicles/vehicle_set.json`. The real S mark and the real names are never copied from the photos or the file.
