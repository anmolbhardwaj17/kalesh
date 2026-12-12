---
name: trailer-structure
description: Lay a trailer, teaser or short on its track. Covers the cold open, the line of rising action, one stopdown before the drop, the drop and the button, with timed templates for 15 s, 30 s and 60 to 90 s cuts. Use when writing a treatment or checking a cut's structure against its format row.
---

# Trailer structure

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The data is the format row (`formats/<id>.json`) and the track's beat map (`cutroom listen`, `<name>.beats.json`). This skill says how to use them.

## Rules

1. **Lay it on the track.** The drop lands on the beat map's `drop.t`, to the frame. Every other section boundary snaps to the nearest downbeat. The row's `structure` shares are a start: move sections to fit the track, never the track to fit the shares. A section may grow or shrink by up to half its share; past that, pick another track or length.
2. **Cold open.** The first picture is your most action heavy, funniest without context, or most striking shot, readable with the sound off. Test: would it work as a 2 s silent loop? No logo, no black, no studio card first: logos go in the end card or the button. Wide rows: the premise is clear by `pacing.hook.premise_by_s`. Vertical: the vertical-hooks skill.
3. **Line of rising action.** Intensity rises across the piece in short peaks, not one straight ramp. Put an accent (a hit in picture or sound tied to what was just shown) every 2 to 5 s, with a lower valley after each. A cut ordered strictly from least to most exciting loses the viewer by the third or fourth shot. Each section must hold up on its own.
4. **Stopdown.** Only where the row has `pacing.stopdown: true`, and exactly one, right before the drop: 1 to 4 beats (about 0.5 to 2 s), the music stopped or nearly gone, the picture slow or held, one clean sound or line in the clear. It ends on the drop's frame. Rows without it may use a breath of 1 to 2 beats, never longer.
5. **Drop.** The strongest picture of the piece sits on `drop.t`. The fastest cutting (down to the row's `pacing.shot_s.min`) lives in the drop section, not before it.
6. **Button.** Where `pacing.end` lists `button`: the title or wordmark, then one last beat of 1 to 3 s after it (a joke, a threat, a final hit). With `end_card` only: hold the card for `end_card_s`, nothing after.

## Timed templates (from the row shares)

Times are for the length named. Scale them to the real length, then apply rule 1.

**15 s, short_vertical** (hook .1, build .4, drop .4, end .1)
- 0 to 1.5 s hook: frame 0 is the picture, motion by 0.5 s, the line by the row's hook time.
- 1.5 to 7.5 s build: one setup that pays off.
- 7.5 to 13.5 s drop: the biggest picture on `drop.t`, a second proof after it.
- 13.5 to 15 s end: a loop back to frame 0, or the end card (1.2 s).

**30 s, teaser_wide** (cold open .15, build .45, stopdown .05, drop .25, button .1)
- 0 to 4.5 s cold open, premise by 3 s.
- 4.5 to 18 s build: two or three accents, each higher than the last.
- 18 to 19.5 s stopdown.
- 19.5 to 27 s drop.
- 27 to 30 s title, then the button beat.

**60 to 90 s, trailer_wide** (act 1 .3, act 2 .4, stopdown .05, act 3 .2, button .05), times for 75 s
- 0 to 5 s cold open. To 22.5 s act 1: the world, the premise (by 5 s), what the player does.
- 22.5 to 52.5 s act 2: the stakes rise, a twist near its end.
- 52.5 to 56 s stopdown.
- 56 to 71 s act 3: the peak, the fastest cutting.
- 71 to 75 s title, then the button.

## Sources

- Derek Lieu, "The Trailer Line of Rising Action" (derek-lieu.com/blog/2018/9/16/the-trailer-line-of-rising-action) and "The Cold Open" (his blog and newsletter): accents and valleys, the sections from cold open to button, the straight-line pitfall, the GIF test, no logo first. Read and paraphrased, no text copied.
- calesthio/generative-media-skills, game-trailer-production (MIT): the 15 s, 30 s and 60 to 90 s beat timings, adapted here to the row shares.
- The stopdown length and the one-stopdown limit are this package's own call, from common trailer editing practice.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: A 60 s trailer_wide cut opens on a 3 s studio logo over black, then the first gameplay shot.
Verdict: FAIL. Rule 2: no logo or black first. Open on the strongest shot; the logo moves to the end card after the title.

### Case 2
Case: A 30 s teaser_wide on a track whose beat map has `drop.t` 22.1 s. The maker followed the row shares: stopdown 18.0 to 19.5 s, the biggest shot at 19.5 s.
Verdict: FAIL. Rule 1: the drop sits on the track's `drop.t`. Move the biggest shot to 22.1 s and the stopdown to the 1 to 4 beats ending there, and stretch the build.

### Case 3
Case: A 15 s short_vertical. Frame 0 is a car flipping in mid air, moving from frame 1, the line on at 0.4 s. Build 1.5 to 8 s, the biggest crash on `drop.t` 8.1 s, no stopdown, a 1.2 s end card from 13.8 s.
Verdict: PASS. short_vertical has no `stopdown` key, so none is needed. The drop is on `drop.t`, every section is within half its share, and the end card holds the row's 1.2 s.
