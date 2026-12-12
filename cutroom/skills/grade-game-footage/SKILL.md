---
name: grade-game-footage
description: Grade rendered game footage for a piece. One look per piece, shots matched before any styling, skin and sky protected, grain and letterbox added last as the finish, and every call made on rendered frames only. Use when writing or checking a piece's grade.json, a look file, or the before and after sheet of cutroom finish.
---

# Grade game footage

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The data is the piece's `grade.json` (schema `grade`), the style pack's look files (schema `look`) and the format row's letterbox. `cutroom finish` bakes the grade and writes the graded master, the report and the before and after sheet.

Game footage is display referred: the engine already tone mapped it. Never put a log to display conversion LUT on it. Its faults are its own: auto exposure that drifts from shot to shot, bloom that clips skies, banding in gradients, flat engine shadows. And unlike camera footage, a plate can be captured again.

## The order

1. **One look per piece.** `grade.json` names one look. The whole piece wears it: no second look for the second half, no look per scene. A night piece and a day piece are two pieces, or one look that holds both.
2. **Fix at the capture first.** A shot that needs more than 1 stop of exposure trim, or a saturation trim outside 0.8 to 1.25, is a capture fault: render the plate again with the right time of day, exposure or post settings. The grade does not rescue it.
3. **Match before styling.** Grade with a neutral look first. Pick one hero shot per scene and trim the shots next to it toward it (`trims`: exposure, contrast, saturation, temperature, tint). Match brightness and contrast first, then warmth and tint. Faces and the subject match before backgrounds. Only when the sequence reads as one place and time does the look go on.
4. **Trims match, the look styles.** A trim exists to make shots agree, never to restyle one shot. A trim with a creative reason belongs in the look, for every shot.

## Protect

5. **Skin.** Faces keep a natural hue under the look: no green, grey or magenta cast, no orange skin, no clipped forehead or cheek, no crushed face shadows. A look that bends skin is rebuilt, not trimmed per shot.
6. **Sky.** The sky keeps its gradation and stays blue or the colour of its time of day: not a flat white band, not pushed to cyan or green. Bloom already near the top end loses headroom fast; pull exposure or gain before adding contrast.
7. **Subject and text.** The subject the piece is about keeps its true colour. Check text contrast after the grade: the grade changes what is under the titles.

## The finish

8. **Grain and letterbox come last**, on the matched and styled picture. Keep grain light (look `grain.amount` 0.3 or less): it unifies shots and hides banding, it is not a look. The letterbox comes from the format row or the look; `grade.json` replaces it only on purpose. The finish report's measured bars must match the row. Never crop or scale the picture to make bars.
9. **One grade chain.** The look, its LUT and the trims are baked in `cutroom finish` only. No second grade in another tool on top.

## Judge

10. **Rendered frames only.** Judge on the before and after sheet and the graded master that `cutroom finish` wrote. Never on numbers in the look file, a LUT preview, an editor viewer or a still graded in another app. Read the sheet at full size and once scaled to phone width.

## Sources

- calesthio/generative-media-skills, color-grading-finishing (MIT): correction before grading; match shots to a hero shot per scene, brightness and contrast before hue, faces before backgrounds; protect skin, sky and product colour; generated footage with no metadata is display referred, so no log conversion LUTs; do not hide a mismatch behind a look; a LUT that breaks skin is rebuilt with primaries; check text contrast after the final grade; QC on the export, not the viewer. Paraphrased and credited.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: A 40 s piece uses two grade files: shots 0 to 7 pick look `dusk`, shots 8 to 15 pick look `night`, because the drive gets darker. Trims, skin, sky and the finish are fine.
Verdict: FAIL. Rule 1: one look per piece. Use one look that holds both, with trims to keep the shots matched.

### Case 2
Case: The maker applies look `warm_teal`, then trims shot 3 by +0.4 stop and shot 5 by saturation 0.9 so they sit with the hero shot. They approve the grade from a still of the hero shot graded in a photo editor with the same numbers. The finish sheet was never opened.
Verdict: FAIL. Rule 3: the look went on before the shots were matched. Rule 10: the grade is judged on the rendered sheet and master from cutroom finish, not a still from another app.

### Case 3
Case: A teaser on a 2.39 letterbox row. The maker grades neutral, trims two shots by 0.3 stop or less toward the hero shot, then picks look `amber`. On the after half of the finish sheet faces are natural and the sky keeps its gradient. Grain amount 0.2 and the row's 2.39 bars are added in the same finish; the report's bars match the row.
Verdict: PASS. One look, matched before styling with small trims, skin and sky held on rendered frames, light grain and the row's letterbox as the finish, judged on the finish sheet.
