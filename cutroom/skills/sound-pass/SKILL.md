---
name: sound-pass
description: Write and check a piece's sound cue sheet. A small cue vocabulary, one riser into one impact per short piece, hits 3 to 6 dB over the bed, two or three takes of a repeated cue, whooshes only on fast camera moves, picture 0 to 2 frames ahead of sound, mastered to the format row's loudness. Use when spotting, mixing or checking the sound of a cut.
---

# Sound pass

House rules first: where a house rule file of the project (the config `rules`) is stricter than this skill, the house rule wins. The data is the piece's `sound.json` (schema `sound`), the style pack's `sounds.json`, the track's beat map and the format row's `audio`. Music comes first: it sets the structure, and every other cue fits into its gaps.

## The vocabulary

Use these words on the cue sheet and nothing vaguer. Every cue has a cause on screen or in the music.

| Cue | Sheet kind | Only on |
|---|---|---|
| hit | `hit` | a sudden, final motion: a title slam, an impact, the drop |
| whoosh | `whoosh` | a fast camera move (a whip, a crash zoom) or a whip, dip or flash cut |
| riser | `riser` | the build into the one big impact |
| sub drop | `hit` or `sfx` | the drop or the first frame of the piece, never both |
| bed | `bed` | under every shot, low, so no frame is dead air |
| pass-by | `sfx` | a vehicle or body crossing the lens, peak on the crossing frame |
| the one silence | `silence` | the stopdown just before the drop, once |

## The rules

1. **One riser into one impact** per piece of 60 s or less. The riser ends on the impact frame: its peak is the hit. A second build uses the music or a short swell, not another riser.
2. **Few big sounds.** In a game piece the game's own sound carries most moments; trailer sound design goes on title cards, transitions and the drop. A 30 s piece with a dozen big hits has no hierarchy.
3. **Hits 3 to 6 dB over the bed**, measured in the mix report's RMS levels. Under 3 dB is lost on a phone; over 6 dB jumps out. Mark a hit with `duck` when the bed or music must step down for it.
4. **Rotate takes.** A cue heard more than twice uses two or three different takes (style pack ids such as `whoosh_air`, `whoosh_air_b`) in turn. The same whoosh on every cut is the most common tell. No take plays twice in a row.
5. **Whooshes follow the camera.** A whoosh only on a move fast enough to blur (a whip pan, a crash zoom, a fast push). Its length matches the move (a 0.3 s whip gets a short whoosh), its peak lands on the move's fastest frame. A slow pan or a plain dissolve gets none.
6. **Picture leads sound by 0 to 2 frames.** The cue's first strong transient lands on its picture frame or up to 2 frames after it, never before: light arrives first, and a sound early feels wrong sooner than one late. Plan on the transient, not the file start: trim any lead-in with `source_in`. The mix report must show each cue within 1 frame of its planned frame.
7. **The one silence.** One `silence` cue at the stopdown, 4 to 12 frames, every layer out, then the drop. A piece with no stopdown in its format row needs none.
8. **Loudness from the format row.** `loudness_lufs` on the sheet equals the row's `audio.loudness_lufs`. `cutroom mix` masters to it; the measured integrated loudness is within 1 LU of the target and the true peak at or under the row's `true_peak_dbtp`. The bed keeps energy above 150 Hz or a phone plays it as nothing.
9. **Judge the mixed file:** the mix report and the render, not the cue sheet. Say in the note that levels were measured, not heard.

## Sources

- Derek Lieu, "Basic Guide to Trailer Sound Editing" (derek-lieu.com, 2020-11-24): music first, other sound in its troughs; game sounds as punctuation; trailer sound used sparingly. Reading only, paraphrased and cited.
- Derek Lieu, "Secrets to Trailer Sound Design" (derek-lieu.com, 2022-01-17): risers build to a moment; hits on sudden final motion and title slams; whooshes on whip pans and dips; far less design in game trailers. Reading only, paraphrased and cited.
- heygen-com/hyperframes, skills/hyperframes/references/sound.md (Apache-2.0): every effect has a cause on screen; one riser into impact per film; hits 3 to 6 dB over the bed; rotate two or three takes; a sound's transient one frame after its picture; true peak -1 dBTP and -16 to -14 LUFS for social. Paraphrased and credited.
- calesthio/generative-media-skills, sound-design-foley (MIT): match the whoosh to what the camera does; keep a low bed under scenes; reserve the largest impacts; align the transient to visible contact, not the clip start.

## Eval cases

Each case stands alone. Hide the Verdict line to test a reader.

### Case 1
Case: A 30 s teaser has two risers: one ending on the title slam at 12 s and one ending on the drop at 22 s. Every other rule is met.
Verdict: FAIL. Rule 1: a piece of 60 s or less gets one riser into one impact. Build to the title slam with the music or a short swell instead.

### Case 2
Case: A door slams on picture frame 240 of a 30 fps cut. The mix report shows the slam's measured transient at frame 238, within the report's 1 frame of its planned frame 238.
Verdict: FAIL. Rule 6: the sound lands 2 frames before its picture. Plan the transient on frame 240, 241 or 242.

### Case 3
Case: A 20 s piece, format row -14 LUFS and -1 dBTP. One riser ends on the drop hit at frame 450, the hit 4 dB over the bed. Three whip pans each get a whoosh peaking on the fastest frame, taking `whoosh_a`, `whoosh_b`, `whoosh_a`, each transient 1 frame after its picture. One 8 frame silence before the drop. The mix measures -14.3 LUFS and -1.4 dBTP.
Verdict: PASS. One riser into one impact, the hit inside 3 to 6 dB, whooshes on fast moves with rotated takes and never the same take twice in a row, picture leads by 1 frame, one silence, loudness within 1 LU and peak under the row's.
