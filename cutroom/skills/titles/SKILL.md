---
name: titles
description: Place, time and check the text of a piece. A line appears whole, holds 0.5 s plus 0.3 s a word, stands 4 to 9 percent of the frame height, holds still once landed, and is judged on the phone size sheet. Use when writing text events or title cards in an edit, or checking them on the assembled cut.
---

# Titles

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The data is the edit's text events, the style pack's `text.json` (styles, sizes, safe rectangles) and the format row's `text` (events, `max_chars`, `lines_on_screen`, `across_cut`). `cutroom overlay` refuses events that leave the safe rectangle or break a line limit; this skill covers what it cannot see.

## Appear

1. **Text appears whole.** The whole line arrives at once: a fade or a blur-in of the full line, 3 to 6 frames, or a hard cut on. No typewriter, no letter by letter, no word by word build for a line the viewer must read. The reader cannot read a line that is still arriving.
2. **One idea on screen.** At most the row's `lines_on_screen`, never two text ideas at once, never a line across a cut unless the row allows it.

## Hold

3. **Hold 0.5 s plus 0.3 s a word**, counted from the first frame the whole line is readable to the first frame of its exit. Frames = ceil((0.5 + 0.3 x words) x fps). At 30 fps: 3 words 42 frames, 6 words 69 frames. The piece's last line holds at least 2 s; an end card holds the row's `end_card_s`.
4. **Still once landed.** A landed line does not drift, float, pulse or creep in scale. Motion moves to the picture behind it.
5. **Leave clean.** The exit is one move, shorter than the entrance (about half), or a cut with the picture. Never exit before the hold is over.

## Size and place

6. **Title height 4 to 9 percent of the frame height.** Measure the line's text size as overlay prints it, in pixels on the design frame. 1080 high: 43 to 97 px. 1920 high: 77 to 173 px. A quiet second line may sit at 2.5 to 4 percent beside a title, never under 28 px on a 1080 wide frame. Too long to fit at 4 percent: cut words, never shrink the type.
7. **Keep it off the action.** Not over faces, hands or the subject's key detail. When the picture behind changes, give the line the backing its style allows (a shadow, a plate or a dim band) so it reads on every frame of its hold, not only on one still.

## Check

8. **The phone sheet decides.** The assembly's phone sheet shows each title's middle frame at phone width (390 px) beside its safe rectangle and box. Every line reads there at a glance. Judge size and contrast on that sheet after the grade, never in the editor at full size.

## Sources

- heygen-com/hyperframes, skills/hyperframes/references/motion.md (Apache-2.0): a line to read holds about 0.5 s plus 0.3 s a word and the last line at least 2 s; titles 4 to 9 percent of the frame height, quiet lines 2.5 to 4 percent; a landed title is dead still; exits shorter than entrances; floating and pulsing text looks generated. Paraphrased and credited.
- calesthio/generative-media-skills, title-kinetic-typography (MIT): readable first, expressive second; every phrase gets a readable hold before its exit; no more than two text ideas in a frame; keep text off faces and busy regions and back it when the background moves; review on a phone, not only in the editor; cut copy instead of shrinking type.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: A 30 fps wide cut shows the six word line "Every fare has a story here" for 45 frames from the frame its fade ends to the frame its exit starts. Size and place are fine.
Verdict: FAIL. Rule 3: six words need ceil((0.5 + 1.8) x 30) = 69 frames. 45 frames is 1.5 s, too short.

### Case 2
Case: On a 1080x1920 piece the line "Night shift" types on letter by letter over 20 frames, then holds 1.1 s at 120 px. It sits in the safe rectangle and the phone sheet reads clean.
Verdict: FAIL. Rule 1: text appears whole. A letter by letter type-on is not allowed for a line the viewer must read; fade or cut the whole line on.

### Case 3
Case: A 1920x1080 teaser at 30 fps. The four word title fades on as a whole line over 5 frames, holds still for 51 frames, then cuts off with the picture. Overlay prints its size as 62 px. Nothing else is on screen, it sits clear of the driver's face, and the phone sheet after the grade reads clean.
Verdict: PASS. Whole line on, 51 frames meets ceil(1.7 x 30) = 51, still once landed, 62 px is 5.7 percent of 1080, one idea on screen, judged on the phone sheet.
