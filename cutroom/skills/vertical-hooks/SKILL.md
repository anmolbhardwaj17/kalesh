---
name: vertical-hooks
description: Open and close a vertical short so it holds the scroll. Frame 0 is the hook, motion in the first half second, the line on screen by the format's hook time, a chosen loop or end card, and every safe zone read from the style pack. Use when planning, cutting or checking a 9:16 piece or its cover.
---

# Vertical hooks

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The numbers come from the piece's format row (`pacing.hook`, `text`, `pacing.end`, `delivery.cover`) and the style pack's `text.json`. This skill never replaces them.

## The open

1. **Frame 0 is the hook.** It is also the thumbnail. The subject is already in frame, centred, inside the safe rectangle: the result, the strangest picture, or the action mid-move. Never black, never a fade in, never a logo or a title card alone. Test: frame 0 as a still at phone size says what the piece is about.
2. **Motion by `pacing.hook.motion_by_s`** (0.5 s, frame 15 at 30 fps): the subject or the camera visibly moves. No held still and no slow fade before then.
3. **The line by `pacing.hook.line_by_s`.** One line, at most `text.max_chars`, on screen by the row's hook time, the premise clear by `premise_by_s`. The picture carries the hook with the sound off; sound is a bonus.
4. **Recompose, never shrink.** A wide plate is reframed with `fit: fill` and a `focus` point on the subject, never letterboxed for the hook. Nothing meant to be read is under 28 px tall on a 1080 px wide frame: cut words before shrinking type.
5. **Pace for the thumb.** Build shots of about 1 to 2 s, a new beat every 2 to 4 s, none under `pacing.shot_s.min`. The payoff comes before the viewer would swipe.

## The end

6. **Pick the ending from `pacing.end`.** A loop is a choice, not a default.
   - **Loop:** the last frame cuts into frame 0 as one move. The subject is within 5% of the frame width of its frame-0 place, moving the same way, and the sound tail runs into the head. No end card in a loop.
   - **End card:** held for `end_card_s`, the line or wordmark inside the safe rectangle, no fade to black after it.

## Safe zones come from data

7. Read the safe rectangle from the style pack's `text.json` (`shapes.vertical.safe.<platform>.rect`, else `default`). `cutroom overlay` intersects the rectangles of the brief's platforms and refuses any text or card box that leaves it, naming the side and the pixels. Never type a rectangle from memory or from an article: platform bars change with the app, the placement and the caption length.
8. A platform with no rectangle in the style pack: overlay falls back to `default` and prints a note. Before delivery, add that platform's rectangle from its current official template, with the date it was read.
9. The cover uses the row's `delivery.cover.safe` (a centred area, for example 1080x1440): the subject and the line sit inside it.

## Sources

- heygen-com/hyperframes, skills/hyperframes/references/types/vertical.md (Apache-2.0): frame 0 as hook and thumbnail, never black or a logo; muted viewing; recompose rather than squeeze; nothing read under 28 px; 1 to 2 s shots and a beat every 2 to 4 s; a loop is a choice. Its safe band numbers are not copied (rule 7). Paraphrased and credited.
- calesthio/generative-media-skills, social-short-production (MIT): safe zones are delivery data that change with placement and caption; use the current template; recompose instead of shrinking; plan the first and last frames for the loop; cut greetings and logos from the open.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: A short_vertical reel (`line_by_s` 0.5) opens on 0.4 s of black, fades into a wide shot, and the line appears at 1.2 s.
Verdict: FAIL. Rule 1: frame 0 is black. Rule 3: the line comes after the row's 0.5 s.

### Case 2
Case: On a 1080x1920 piece the maker puts the line's box at y 1500 to 1620, saying the Reels caption bar starts at 1700 px. The style pack's `default` safe rectangle is 60..1020 x 230..1440 and it has no Reels row.
Verdict: FAIL. Rules 7 and 8: the rectangle comes from the style pack, not memory. The box leaves it by 180 px at the bottom, so overlay refuses it. Move the line up inside 1440 px.

### Case 3
Case: A 20 s short_vertical. Frame 0 is a motorbike mid-jump, centred in the safe rectangle; the camera pushes in from frame 1; a 31 character line is on at 0.4 s. The last shot ends with the bike back at its frame-0 place, moving the same way, cut straight into frame 0 with no end card.
Verdict: PASS. The hook is in frame 0, motion and the line come inside 0.5 s, the line is under 42 characters, and the loop is clean with no end card.
