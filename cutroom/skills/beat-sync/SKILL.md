---
name: beat-sync
description: Cut picture to a track. Use the fitted grid from the beat map, never a tempo guess; keep the 2 or 3 biggest picture hits for the drop and the strongest beats; land each hit 0 to 2 frames before its transient; re-measure on the rendered master. Use when cutting, checking or fixing an edit list against music.
---

# Beat sync

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The data is the track's beat map from `cutroom listen` and the format row.

## The grid

1. **Cut to the fitted grid.** Run `cutroom listen <track>` and cut from `<name>.beats.json`: `tempo.first_beat_s`, `tempo.period_s`, `beats`, `downbeats`, `sections`, `drop`, `drops`. Never take a BPM from a file tag, a store page or your ear and multiply it out: a tempo 0.3% off is about 5 frames off after one minute.
2. **Check the level.** The listen line `check` shows the chosen tempo beside its half and double. If the kicks land half on the beat and half between, the grid is twice too fast: re-run with `--bpm` at half. The flag only picks the level; the grid is still fitted to the onsets.
3. **Trust it where it holds.** Fit residual under 15 ms and `drift.max_frames` of 1 or less: cut to grid beats. Where the drift is over 1 frame, pin sparse accents and the final hold to the measured onset, not the grid.
4. **Seconds until the end.** Keep times as float seconds in track time. Turn them into frames once, in the edit list: `frame = round((t - start_s) * fps)`, where `start_s` is the track time of the edit's frame 0. Rounding early adds up.

## The cut

5. **Phrases, not every beat.** In the build, cut on bars (every 4 or 8 beats) or on phrases. In the drop, every 1 or 2 beats, half beats only for a short run. Never one cut per beat for the whole piece. No shot under the row's `pacing.shot_s.min`.
6. **Save the big hits.** Whole-frame hits (a smash, a flash, a shake, a speed ramp landing, the biggest impact) number 2 or 3 per piece, no more. One goes on `drop.t`. The others go on the next `drops` candidates or the downbeats with the highest `energy_per_beat`, each at least 16 beats from any other hit. Every other kick is timing for a cut, not a reason to shake the frame.
7. **Picture leads.** A hit lands on its transient or 0 to 2 frames before it, never after: at 30 fps that is 0 to 67 ms early, so the frame is floor(t * fps) minus 0, 1 or 2. A hit one frame late reads as lag. Pin a clip by its own peak (the impact frame), not its first frame: the clip starts at the target frame minus the peak's offset in the clip.

## After the render

8. **Re-measure.** `cutroom listen <master.mp4> --edit <edit file> --start <s>` reads the beats from the rendered sound and prints the share of cuts within one frame of a beat, with each miss. Every planned hit must measure 0 to 2 frames early. A hit that is late, or more than 2 frames early, goes back to the edit.
9. **One offset, not many.** If every cut is off by the same frames in the same direction, the render chain shifted the sound (an encoder delay). Fix it once, as one offset for the whole edit: never cut by cut, and never by editing the beat map.

## Sources

- Vincentwei1021/video-shotcraft, references/music-beat-sync.md (Apache-2.0): fit a least-squares grid instead of trusting a tempo number; settle half or double by where the kicks fall; keep seconds until the last step; 2 or 3 biggest hits at least 16 beats apart; pin sparse accents to real transients; re-measure on the rendered audio; a same-direction offset is the output chain. Paraphrased and credited.
- calesthio/generative-media-skills, editing-montage (MIT): a hit after the transient feels late, so land on it or a frame or two before; the strongest picture change goes with the strongest musical change; do not cut on every beat.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: The track's tag says 128 BPM. At 30 fps the maker cuts every 0.46875 s from 0 s for 30 s. The beat map says period 0.470219 s, first beat 0.212 s.
Verdict: FAIL. Rule 1: cut to the fitted grid. Beat 63 is at 29.836 s on the grid but 29.531 s on the guess, 9 frames off.

### Case 2
Case: The drop transient is at 18.400 s in a 30 fps edit with `start_s` 0. The maker put the smash cut on frame 553.
Verdict: FAIL. Rule 7: 18.400 s is frame 552, so 553 is one frame late. Use frame 550, 551 or 552.

### Case 3
Case: A 30 s piece has three whole-frame hits: one on `drop.t`, one on a `drops` candidate 24 beats before it, one on a candidate 20 beats after it. The re-measure on the master shows each hit 1 frame early.
Verdict: PASS. Three hits at most, on the drop and the strongest candidates, each at least 16 beats from the others, each 0 to 2 frames early after the render.
