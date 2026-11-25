# Maroota Yatriga: reference board

Body `mpv_yatriga`, the Maroota Yatriga, a parody of the 2022 Suzuki Ertiga (second generation, April 2022 facelift, 1.5 K15C Smart Hybrid petrol). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add mpv_yatriga "<Commons file title>"`. The files are in `harness/design/reference/reality/mpv_yatriga/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. The Indonesian 2022 facelift has a different grille from the India car, so the front photos are India cars.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, right. India-spec 2022 facelift LXi (the chrome wing grille of the India car) | 2022-12-02 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:2022_Maruti_Suzuki_Ertiga_LXi.jpg), Ramakrishna Mission Vidyapith | Public domain |
| 2 | `add_01.jpg` | Front, slightly right. India-spec facelift on a site road | 2024-12-20 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Maruti_Suzuki_Ertiga(3).jpg), Akashpbrahmavar | CC0 |
| 3 | `add_02.jpg` | Rear three quarter, left. 2022 GL (Chile), same rear as the India car | 2025-05-03 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Suzuki_Ertiga_1.5_GL_2022.jpg), RL GNZLZ | CC BY-SA 2.0 |

Coverage: front three quarter (1, 2), rear three quarter (3).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/mpv_yatriga.json`. In short: 4.395 x 1.735 x 1.69 m, wheelbase 2.74 m, tracks 1.51 and 1.52 m, ground clearance 0.18 m, tyres 185/65 R15, kerb mass 1150 kg, 75.8 kW and 136.8 Nm. Gear ratios: published (see the sheet). 0 to 100 km/h: 13.9 s. Braking: 100 to 0 km/h in 44.49 m, 80 to 0 km/h in 27.39 m.

## Licence of the raw file

`assets_inbox/vehicles_raw/2022_suzuki_ertiga.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "2022 Suzuki Ertiga" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/2022-suzuki-ertiga-4f14afac3ac44ec4a2fb153e18452f8b, published 2023-12-29) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (already in `game/data/credits.json` as `veh_ertiga`).

## Badge

No real brand mark. The make is Maroota and the model is Yatriga, as in `game/data/vehicles/vehicle_set.json`. The real S mark and the real names are never copied from the photos or the file.
