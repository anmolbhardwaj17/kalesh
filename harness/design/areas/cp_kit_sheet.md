# CP kit sheet: the colonnade pieces measured from dated photos (P2-834, 2026-12-04)

Why: the CP trial (RP-168, owner 2026-12-03: "connaught place") builds the white two storey colonnade as Blender kit pieces (P2-836 onward). This sheet gives each piece its photos, its sizes in metres and its measured base colours, and says where the code ring (`game/world/landmarks/recipes/cp_circle.gd`) and the studies (`cp_inner_circle.md`, `cp_inner_circle_layout.md`) are wrong. Six pieces: column, colonnade bay, shop front, window bay, cornice, parapet.

## Photos

Kept with `node harness/bin/reality.mjs refs-pick <piece> <n,..> --from cp_kit` (search words in `tools/reality/refs.mjs` QUERIES `cp_kit`). Files: `harness/design/reference/reality/<piece>/cp_kit_NN.jpg` (about 760 px), recorded with URL, date, author and licence in `harness/data/reality_refs.json` under the piece id. All dates are camera EXIF dates.

| Photo id | Date | Licence | Author | What it shows | Commons page |
|---|---|---|---|---|---|
| cp_kit_04 | 2025-08-14 | CC BY-SA 4.0 | Akankshasharma584 | a block front square on, overcast: columns, shop fronts, upper verandah windows over a jali panel, cornice, roof railing | https://commons.wikimedia.org/wiki/File:A_View_of_Connaught_Place,_New_Delhi.jpg |
| cp_kit_27 | 2021-03-09 | CC BY-SA 4.0 | Sumita Roy Dutta | down the colonnade in low sun, a man walking beside the columns (the scale), stone floor with joint bands, ceiling beams, shop fronts | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210309_165217_01.jpg |
| cp_kit_28 | 2021-03-09 | CC BY-SA 4.0 | Sumita Roy Dutta | column bases and capitals in shade, the walk, the end arch | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210309_165217_04.jpg |
| cp_kit_29 | 2021-03-08 | CC BY-SA 4.0 | Sumita Roy Dutta | two columns close up in sun, plaster wear and posters, the curve of the ring | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210309_165217_07.jpg |
| cp_kit_26 | 2021-03-09 | CC BY-SA 4.0 | Sumita Roy Dutta | the arched cross passage at a block end, panelled ceiling, a chair (scale) | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210309_165217_02.jpg |
| cp_kit_25 | 2021-03-09 | CC BY-SA 4.0 | Sumita Roy Dutta | the shop side of the colonnade: shop fronts, grilles, ceiling lamps, a balloon seller | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210309_165217_03.jpg |
| cp_kit_01 | 2026-09-09 | CC BY-SA 4.0 | ADARSH23456789 | the colonnade at night: lit glass fronts, black fascias with lit letters (BIBA, Chaayos, Puma) | https://commons.wikimedia.org/wiki/File:Corridor_at_Connaught_Place_at_night,_New_Delhi.jpg |
| cp_kit_33 | 2021-02-10 | CC BY-SA 4.0 | Sumita Roy Dutta | a block end pavilion (B block) in morning sun: arched upper windows, cornices, parapet with an iron railing | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210209_165403_02.jpg |
| cp_kit_39 | 2021-02-09 | CC BY-SA 4.0 | Sumita Roy Dutta | a block across the road: coupled columns (Star House), upper windows, bank fascias | https://commons.wikimedia.org/wiki/File:New_normal_days_in_Connaught_Place,_New_Delhi_during_COVID-19_pandemic_in_Delhi_IMG_20210209_165403_01.jpg |
| cp_kit_22 | 2021-08-12 | CC BY-SA 4.0 | Shaheenbagh | a block corner from the road: upper windows, cornice, balustraded parapet, end pavilion | https://commons.wikimedia.org/wiki/File:Cannaught_place.jpg |
| cp_kit_03 | 2026-04-02 | CC0 | Dgp4004 | a block end at Radial Road 3 at night: arched windows, cornice and parapet line | https://commons.wikimedia.org/wiki/File:Looking_towards_Radial_Road_Number_3,_Connaught_Place,_New_Delhi.jpg |

Per piece (the reality refs id, then its photos):

| Piece | Refs id | Photos |
|---|---|---|
| Column | `cp_column` | cp_kit_27, cp_kit_04, cp_kit_28, cp_kit_29 |
| Colonnade bay | `cp_colonnade_bay` | cp_kit_04, cp_kit_27, cp_kit_26, cp_kit_25 |
| Shop front | `cp_shop_front` | cp_kit_04, cp_kit_01, cp_kit_25 |
| Window bay | `cp_window_bay` | cp_kit_04, cp_kit_33, cp_kit_39, cp_kit_22 |
| Cornice | `cp_cornice` | cp_kit_04, cp_kit_33, cp_kit_22, cp_kit_03 |
| Parapet | `cp_parapet` | cp_kit_04, cp_kit_22, cp_kit_03, cp_kit_33 |

**Licences.** Two Commons searches (the CP categories and five word searches, 40 and 19 candidates) found only two CC0 photos of the blocks since 2019 (cp_kit_03 and the Connaught High Street arch, both of block ends, one at night) and no CC BY one of the colonnade. The colonnade photos of 2019 on are CC BY-SA 4.0. They are used here as measurement references only: they are never shipped, traced or projected into a texture. The kit's textures come from CC0 or CC BY scans (owner 2026-12-03: "CC0 and CC-BY"), with a credits line for CC BY. The old pre-2019 photos of the area sheet are not used.

## How the sizes were measured

- **Scale.** cp_kit_27: the walking man (taken as 1.70 m, 635 px from head to sole at sole line y 1730 of the 1920 px copy) stands between the first and second column of the row. With the horizon near his eye line, the second column (plinth foot to capital top 1220 px, foot line y 1580) comes out at 4.15 to 4.25 m. cp_kit_04 is square on and gives the ratios (column 200 px foot to capital top, centre to centre 104 px, shaft foot 30 to 35 px, plinth 55 px). Its roof railing (40 px) reads 0.84 m at the cp_kit_27 scale, a little low for a railing (0.9 to 1.0 m), so the scale is taken as 0.022 m per px of cp_kit_04 (column 4.4 m), plus or minus 8 percent. Every size below carries that error.
- **Walk depth.** cp_kit_27 at the man's depth (374 px per m): column axis to the shop face 1230 px or so, 3.3 m; the shop face line is half guessed past the red carpet, so 3.3 to 3.8 m.
- Numbers marked (est.) were read by eye from the photo against the scale above; the rest come from pixel positions on a grid.

## Pieces

### 1. Column (`cp_column`)

Tuscan column: square plinth, moulded base (torus), plain shaft with a slight taper, plain capital (echinus and abacus). Whitewashed lime plaster over brick, posters and stains at the foot (cp_kit_29), shaft chipped to the brick at the corners of plinths.

| Size | Measured | Code (cp_circle.gd) | Study | Verdict |
|---|---|---|---|---|
| Plinth foot to capital top | 4.3 m (4.15 to 4.4) | 5.4 m (column runs from the ground to GROUND_M) | none | **code wrong**: 25 percent too tall. The code has no entablature: the real capital stops about 0.9 m under the upper floor ledge, a beam carries the ceiling |
| Shaft diameter at the foot | 0.70 m (0.66 to 0.77) | 0.72 m (radius 0.36), 0.7 m box at lod 1 and 2 | about 0.7 m | agree |
| Plinth | 1.1 m square, 0.3 m high with the base mouldings | none (Parts.tuscan_column base) | none | kit adds it |
| Capital (echinus and abacus) | 0.35 m high, abacus 0.9 m square (est.) | Parts.tuscan_column | none | kit adds it |
| Taper | top diameter about 0.85 of the foot (est.) | none | none | kit adds it |

Material: lime plaster whitewash. Base colour **#c8c3be** (luma 196 sRGB, hue 30, saturation 0.05).

### 2. Colonnade bay (`cp_colonnade_bay`)

One column interval of the arcade: the column line on the kerb side, the walk of stone flags, the beam and the flat ceiling over it with a ceiling lamp, the shop face as the back wall. At block ends a round arch spans the walk (cp_kit_26).

| Size | Measured | Code | Study | Verdict |
|---|---|---|---|---|
| Column centre to centre | 2.3 m (2.1 to 2.5) | BAY_M 4.0 m, one column per bay | layout study: "one shop per colonnade bay (bay about 4 to 5 m)" | **code wrong**: a column every 2.3 m, so the code draws about half the columns. The 4 to 5 m of the study is a shop of two intervals (cp_kit_04: U.S. Polo and Skechers take two each), not the column rhythm |
| Walk depth, column axis to shop face | 3.5 m (3.3 to 3.8) | 3.95 m (WALK_M 4.5, columns 0.55 m inside the face) | 4 to 5 m (layout), about 6 m with the paved strip in front (area sheet) | agree within 10 percent at the code's end; the area sheet's 6 m counts the outer strip |
| Ground storey, walk to the top of the upper floor ledge | 5.3 m | GROUND_M 5.4 m | none | agree |
| Beam (capital top to ledge top) | 0.9 m | none | none | kit adds it |
| Ceiling height (underside of the beams) | about 4.6 m (est.) | 5.4 m (the cap at GROUND_M) | none | **code wrong** by 17 percent: follows from the missing beam |
| Floor flags | about 0.9 by 1.8 m, pale joint bands about 0.1 m (est., cp_kit_27) | one flat prism | grey stone flags with pale joint bands | kit adds the joint pattern |

Material: stone floor (grey sandstone or Kota flags with pale bands). Base colour **#918b7a** (luma 139, hue 44, saturation 0.16). The code's walk #c4baa6 is 48 levels too bright and the ceiling, in shade on every photo, needs no own colour: it is the whitewash.

Variant: some blocks (Star House, cp_kit_39) have coupled columns, a pair about 0.7 m apart every 3.5 m or so (est.); the inner circle trial face uses the single rhythm of cp_kit_04.

### 3. Shop front (`cp_shop_front`)

The back wall of the arcade, one module per column interval: full height glazing in a dark frame (old fronts: timber doors with fanlights and a transom grid, cp_kit_04 right), a fascia board at the top under the beam (black with lit letters on the newer fronts, cp_kit_01), a shutter box on some.

| Size | Measured | Code | Study | Verdict |
|---|---|---|---|---|
| Module width | 2.3 m, one per column interval; a shop takes 1 to 3 | continuous strip per arc step | about 4 to 5 m per shop | agree once a shop is 2 modules; the kit makes the module |
| Glazing | floor to about 3.4 m (est.) | 0.3 to 3.6 m | none | agree |
| Fascia | 0.45 m high, at about 3.6 to 4.1 m (est.) | 3.9 to 4.7 m (0.8 m) | one board per bay | **code wrong**: the code board runs to 4.7 m, above the measured 4.6 m ceiling; a 0.45 m board under the beam |
| Door | 2.4 m high with a fanlight (cp_kit_04) | none | none | kit adds it |

Materials: glazed front in a frame. Frame base colour **#73716c** (luma 113, hue 40, saturation 0.06; timber transom of cp_kit_04). The glass is class glass and not judged; it shows #39352b in daylight. Fascias are brand print (print_sign slot), black on new fronts.

### 4. Window bay (`cp_window_bay`)

The upper storey over one column interval: a pilaster on the column line, a jali (pierced plaster screen) panel as the sill wall, and a multi pane window over it (cp_kit_04: an enclosed verandah, two tiers of four panes). On block end pavilions the window is a tall sash under a fanlight arch (cp_kit_33, cp_kit_03).

| Size | Measured | Code | Study | Verdict |
|---|---|---|---|---|
| Bay width (pilaster to pilaster) | 2.3 m, the column interval | one window per 4.0 m | tall windows over the columns | **code wrong**: one window per column interval, twice the code's count |
| Window opening | 1.65 m wide, 1.5 m high, sill about 1.5 m over the upper floor ledge | surround 1.7 by 2.9 m, pane 1.2 by 2.4 m from 1.25 m | tall shuttered windows | width agrees; **code height wrong** for the verandah type (the 2.9 m surround is the pavilion sash, which the trial face does not have) |
| Jali panel under the window | 0.65 m high, the bay width less the pilaster | none | white balustrade | kit adds it |
| Upper storey, ledge top to the underside of the main cornice | 4.0 m (cp_kit_04: 182 px) | 4.9 m (GROUND_M 5.4 to the cornice at H - 1.2) | none | **code wrong** by 22 percent: the code's extra metre of total height all goes into the upper storey |

Materials: white painted window frames base colour **#d0cdc8** (luma 205, hue 35, saturation 0.04; the pilaster of cp_kit_04 measured #c8cfcb luma 205 under the overcast green cast), glass not judged (reads #5e6661 with the sky in it), jali and pilasters the whitewash #c8c3be.

### 5. Cornice (`cp_cornice`)

Two moulded bands: the ground storey ledge over the beam (about 0.35 m high, the upper floor's sill line) and the main cornice under the parapet (a drip with a soffit). Both carry the darkest grime of the facade: rain streaks under the drip and black stains on the top face (cp_kit_04 shows black runs on the ledge; cp_kit_33 green moss on the pavilion cornice).

| Size | Measured | Code | Study | Verdict |
|---|---|---|---|---|
| Main cornice height | 0.3 m visible face (est. 0.35 with the bed moulding) | 0.35 m | a cornice | agree |
| Main cornice projection | about 0.45 m (est., cp_kit_22 from the side) | 0.45 m | none | agree |
| Ground ledge | 0.35 m high, 0.25 m projection (est.) | none (a cap at GROUND_M darkened 12 percent) | none | kit adds it |
| Top of the main cornice above the walk | 9.6 m (5.3 + 4.0 + 0.3) | 10.65 m (H - 1.2 + 0.35) | none | **code wrong** by 11 percent: follows from the total height below |

Material: lime plaster whitewash, the same #c8c3be clean. Measured on the photos: #9ca39b and #99a296 (luma 159 to 161, overcast, cp_kit_04) and #b4aea8 (luma 175, sunlit, cp_kit_33). The difference from the wall is grime and the shade under the drip, so the clean base is the whitewash and the wear bake aims at a dirty face of **#a9a49f** (luma 165) on the top and under the drip.

### 6. Parapet (`cp_parapet`)

Over the main cornice: a solid plastered parapet with balustrade panels on the original blocks (cp_kit_22, cp_kit_33), often with a later iron railing on top for the roof terraces (cp_kit_04: a plain railing on a low curb; cp_kit_33: a blue painted railing).

| Size | Measured | Code | Study | Verdict |
|---|---|---|---|---|
| Parapet or railing height over the cornice | 0.9 m (railing of cp_kit_04: 0.84 to 0.95) | 0.85 m solid (cornice + 0.35 to H) | a continuous parapet | agree |
| Total, walk to the top of the parapet | 10.5 m (9.7 to 11.3) | 11.5 m | 11.5 m (area sheet and hero road spec) | agree within 10 percent at the edge; the measured scale error (8 percent) covers it. Keep 11.5 m until a surveyed number exists, and note that the photo leans lower |
| Railing bars | about 25 mm square bars at about 0.12 m, top rail 50 mm (est.) | none | none | kit adds it |

Materials: the parapet is whitewash #c8c3be. Cast iron railing base colour **#52584d** (luma 86, hue 90, saturation 0.12: dark green black paint, measured on the dark pixels of the cp_kit_04 railing; cp_kit_33 shows a blue painted variant, not measured: the sky behind it is the same hue).

## Base colours

All inside 30 to 240 sRGB (luma as `tools/assets/base_colour_lib.mjs` judges it).

| Material | Base colour | Luma | Hue, saturation | From |
|---|---|---|---|---|
| Lime plaster whitewash (column, walls, jali, parapet, cornice clean) | #c8c3be | 196 | 30, 0.05 | value from the overcast cp_kit_04 (column 198 and 188, wall 193, pilaster 205), hue and saturation from the sunlit cp_kit_33 column (hue 33, 0.046) |
| White paint (window frames) | #d0cdc8 | 205 | 35, 0.04 | cp_kit_04 pilaster and frames, hue from cp_kit_33 |
| Cornice grime target (wear, not the base) | #a9a49f | 165 | 32, 0.06 | cp_kit_04 ledge and cornice 159 to 161, cp_kit_33 cornice 175 |
| Stone floor | #918b7a | 139 | 44, 0.16 | cp_kit_04 walk, overcast |
| Shop front frame | #73716c | 113 | 40, 0.06 | cp_kit_04 transom, overcast |
| Cast iron railing | #52584d | 86 | 90, 0.12 | cp_kit_04 roof railing, dark pixels, overcast |

How (P2-1000 and P2-1001 rule: an overcast photo gives the value, a sunlit photo only hue and saturation): `measure()` of `tools/assets/wear_photo.mjs` over these boxes (fractions of the kept photo, then the pixel filter):

| Photo | Box | Filter | Mean | Luma | Hue, sat |
|---|---|---|---|---|---|
| cp_kit_04 | column 0.828, 0.547, 0.856, 0.672 | light | #c3c7c5 | 198 | 150, 0.02 |
| cp_kit_04 | column 0.943, 0.547, 0.969, 0.672 | light | #b9bdb4 | 188 | 87, 0.05 |
| cp_kit_04 | upper wall 0.823, 0.477, 0.99, 0.496 | light | #bcc2be | 193 | 140, 0.03 |
| cp_kit_04 | pilaster 0.818, 0.37, 0.83, 0.44 | light | #c8cfcb | 205 | 146, 0.04 |
| cp_kit_04 | ground ledge 0.77, 0.5, 0.99, 0.516 | light | #9ca39b | 161 | 113, 0.05 |
| cp_kit_04 | main cornice 0.667, 0.348, 0.99, 0.358 | light | #99a296 | 159 | 105, 0.07 |
| cp_kit_04 | walk floor 0.667, 0.692, 0.81, 0.705 | any | #918b7a | 139 | 44, 0.16 |
| cp_kit_04 | shop transom 0.73, 0.559, 0.94, 0.574 | any | #72726b | 113 | 60, 0.06 |
| cp_kit_04 | roof railing 0.771, 0.32, 0.98, 0.344 | dark | #53584d | 86 | 87, 0.12 |
| cp_kit_27 | sunlit column 0.375, 0.362, 0.437, 0.588 | light | #fbf4de | 244 | 46, 0.11 |
| cp_kit_33 | sunlit column 0.585, 0.6, 0.64, 0.9 | light | #e6e1db | 226 | 33, 0.05 |
| cp_kit_33 | sunlit cornice 0.53, 0.495, 0.75, 0.52 | light | #b4aea8 | 175 | 30, 0.06 |

Notes on the readings: cp_kit_04 has a green cast (the tree in front and the phone's white balance): its hues of 87 to 150 at saturation 0.02 to 0.05 are taken as neutral, so the hue comes from cp_kit_33. cp_kit_27 is golden hour: its hue 46 at 0.11 is the light, not the paint, and its 244 is blown. The floor of cp_kit_27 lies in the colonnade's shade (luma 61) and gives no value.

## What the code ring gets wrong (for P2-836 and the CP kit)

1. **Column rhythm.** A column every 2.3 m, not every 4.0 m (BAY_M). The 4 to 5 m "bay" of the studies is a shop of two intervals.
2. **No entablature.** Columns of 4.3 m with a 0.9 m beam and ledge over them; the code runs the column to 5.4 m and puts the ceiling at 5.4 m (measured about 4.6 m).
3. **Window per interval.** The upper storey repeats every 2.3 m: pilaster, jali panel, a 1.65 by 1.5 m window. The code's 2.9 m tall window every 4 m is the pavilion type.
4. **Fascia.** A 0.45 m board under the beam, not 0.8 m reaching above the ceiling.
5. **Colours.** CREAM #c9c1ae has the right value (luma 194 against 196) but almost three times the measured saturation (0.13 against 0.05): CP reads white, not cream. The walk #c4baa6 is 48 levels too bright for the grey flags (#918b7a).
6. **Height.** The photos lean to 10.5 m in all against the code's 11.5 m (within the scale error); keep 11.5 m.

Still open: a surveyed or drawn elevation would end the 8 percent scale doubt; the pavilion (block end) window and arch are not measured here (cp_kit_33 and cp_kit_03 show them for the end pavilion task).
