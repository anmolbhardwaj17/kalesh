# Raunak Tribe: reference board

Body `mpv_tribe`, the Raunak Tribe, a parody of the Renault Triber (2019 to early 2025 shape, 1.0 Energy three-cylinder petrol, seven seats). Task P2-446, modelled on the Bichhoo board (`harness/design/reference/cars/suv_bichhoo/BOARD.md`).

## Photos

Public photos from Wikimedia Commons, added with `node harness/bin/reality.mjs refs-add mpv_tribe "<Commons file title>"`. The files are in `harness/design/reference/reality/mpv_tribe/` and their records (page, date, author, licence) in `harness/data/reality_refs.json`. All are free licences and dated 2014 or later. No owner or Google photo is used here. The raw file is the 2019 to early 2025 shape. The 2025 facelift (new lamps and grille) is not used.

| # | File | Angle | Date | Source | Licence |
|---|---|---|---|---|---|
| 1 | `add_00.jpg` | Front three quarter, left. India 2019 launch car (DriveSpark) | 2019-08-13 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Renault_Triber_(front_view).png), DriveSpark | CC BY 3.0 |
| 2 | `add_01.jpg` | Rear three quarter, left. India 2019 trade plate car | 2019-11-05 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Renault_Triber_(4).jpg), Hindi DriveSpark | CC BY 3.0 |
| 3 | `add_02.jpg` | Left side, square on. The same car | 2019-11-05 (taken) | [Commons](https://commons.wikimedia.org/wiki/File:Renault_Triber_(3).jpg), Hindi DriveSpark | CC BY 3.0 |

Coverage: front three quarter (1), rear three quarter (2), side (3).

## Dimension sheet

The sheet with a source and a read date for every number is the `sheet` block of `game/data/vehicles/platform/bodies/mpv_tribe.json`. In short: 3.99 x 1.739 x 1.643 m, wheelbase 2.636 m, tracks 1.527 and 1.525 m, ground clearance 0.182 m, tyres 185/65 R15, kerb mass 947 kg, 53 kW and 96 Nm. Gear ratios: not published (see the sheet). 0 to 100 km/h: 17.35 s. Braking: not published.

## Licence of the raw file

`assets_inbox/vehicles_raw/renault_triber.glb` (main checkout, gitignored, not loaded in the game). Its glTF asset block names "Renault Triber" by BHP3D (https://sketchfab.com/BHP3D), CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The source page (https://sketchfab.com/3d-models/renault-triber-ab5d7009da494dc0bff20fb0f0d3d8e9, published 2024-10-24) says: CC Attribution (CC BY 4.0): "Author must be credited. Commercial use is allowed." Verdict: **usable**, with the credit line in the body file's `licence` block (not yet in `game/data/credits.json`: the intake task writes it).

## Badge

No real brand mark. The make is **Raunak** (Hindi for sparkle; it sounds like the real make but is not it) and the model is **Tribe** (a sound-alike of the real name, not the real mark), in the pattern of the set: Maroota, Tayoyo, Mahabali, Bajrang. No diamond or any shape like the real maker's mark: the badge is drawn by the part builders when the car is imported.
