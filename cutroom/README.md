# cutroom

A film toolset run by agents: one package for marketing pieces, previs and in-engine scenes. A project plugs in with one config file and one adapter. Everything else (the schemas, and later the crew, the board, assembly, sound, grade and delivery) lives here.

This folder stands alone. It imports nothing from the project around it, has no runtime dependency, and a guard test fails on any project word in it. All its tests run on the built-in demo project in `fixtures/demo/` (contract stubs in `test/fixtures/`). It needs two outside tools: `ffmpeg` and `ffprobe` on the PATH, or named by `CUTROOM_FFMPEG` and `CUTROOM_FFPROBE`. Titles need a third: a headless Chrome or Chromium (`CUTROOM_BROWSER`, else a Playwright browser cache, else the PATH); only `cutroom overlay` starts it.

## Commands

```
node bin/cutroom.mjs doctor [--config <file>]           check each part of the config
node bin/cutroom.mjs validate <kind> <file> [...file] [--config <file>]
                                                        check files against a schema; a brief also against its format row
node bin/cutroom.mjs formats [--config <file>]          list and check the format rows
node bin/cutroom.mjs new <id> --format <row> [--config <file>]
                                                        make a piece folder and print its stages
node bin/cutroom.mjs cuts <edit file>                   print the cuts derived from an edit list
node bin/cutroom.mjs scout [--config <file>] [--piece <id>]
                                                        the adapter's scout: all subjects; with --piece before its
                                                        plan the subjects its brief names (its `subjects`, else the
                                                        subject ids in its text; refused when none), after it the
                                                        plan's clips
node bin/cutroom.mjs capture --piece <id> --level <previs|final> --shape <WxH> [--config <file>]
                                                        the plates of a piece, written as a manifest
node bin/cutroom.mjs status <piece> [--config <file>]   the board of a piece: each stage, who runs it, its file, its state
node bin/cutroom.mjs next <piece> [--config <file>]     the one next step: RUN, SPAWN with a brief, READY or SHELVED
node bin/cutroom.mjs brief <piece> --role <role> [--stage <stage>] [--config <file>]
                                                        a role's brief: inputs, its one output, house rules, skills
node bin/cutroom.mjs music [--config <file> | --dir <folder>] [--mood <m>] [--min-s <n>] [--piece <id>]
                                                        the music folder: length, loudness, licence and posting per track
node bin/cutroom.mjs listen <track> [--out <folder>] [--fps <n>] [--bpm <n>] [--edit <file> [--start <s>]] [--expect-drop <s>]
                                                        the beat map and the listen sheet of a track or a finished mix
node bin/cutroom.mjs assemble <piece> [--draft] [--edit <file>] [--config <file>]
                                                        the frame-exact conform of a piece's edit list: master, proxy, frame strip
node bin/cutroom.mjs mix <piece> [--sound <file>] [--edit <file>] [--config <file>]
                                                        the sound mix of a piece's cue sheet: master, report, timeline view
node bin/cutroom.mjs finish <piece> [--draft] [--grade <file>] [--edit <file>] [--config <file>]
                                                        the grade and film finish of a piece's master: graded master, report, before and after sheet
node bin/cutroom.mjs overlay <piece> [--edit <file>] [--platform <p,...>] [--config <file>]
                                                        the text events and cards of an edit as clips with alpha, from the style pack's text.json
node bin/cutroom.mjs demo                               make the demo project's clips, stills and sounds
node bin/cutroom.mjs --help
```

Exit 0 when all is ok, 1 when a check fails, 2 on a wrong flag or command.

## The project config: cutroom.config.json

| Field | What |
|---|---|
| `adapter` | The module that implements the adapter contract, or a built-in adapter by name (`footage`) |
| `adapter_options` | Optional. Passed to a factory adapter as `create(options, { dir, output })` |
| `style` | The style pack folder: fonts, text styles, `looks/*.json`, sound map, music folder |
| `pieces` | One folder per piece: brief, plan, edit, sound, delivery |
| `output` | Plates, cuts and masters. Made on first use |
| `rules` | The house rule files the crew reads |
| `formats` | Optional. A folder of the project's own format rows, added to the package's `formats/` |
| `music` | Optional. The music folder (below); default `<style>/music` |

Paths are relative to the config file. `doctor` prints one row per part and checks every look in the style pack against the look schema.

## The adapter: the only code a project writes

| Method | Answers |
|---|---|
| `subjects()` | What can be filmed today, and what is banned |
| `scout(plan, shapes, opts)` | Stills with numbers at every camera key, in every shape. Plan null: the subjects `opts.subjects` (default all) into `opts.id`'s folder, `opts.mood` a light hint |
| `capture(plan, { level, shape })` | Plates at level `previs` (cheap) or `final` |

Export the three by name or as a default object, or export a factory `create(options, ctx)` that returns them. `src/adapter.mjs` checks the contract and names any missing method. Each plan shot carries a `capture` block that only the adapter reads.

## The built-in footage adapter

For a project with real footage: point it at a folder of clips, no code to write.

```json
{ "adapter": "footage", "adapter_options": { "clips": "./clips", "sidecar": "./footage.json", "handles": 12, "thumbs": 6 }, ... }
```

- `subjects()`: one subject per video file in the folder. A clip's id is its file name in lower case (`Roof Dusk.MP4` is `roof_dusk`). The optional sidecar adds `what`, `tags`, `in` and `out` per clip (frames or `HH:MM:SS:FF`, out is exclusive) and a `banned` list with the reason.
- `scout(plan, shapes)`: the shot log in `<output>/scout/<scout id or all>/`: `shotlog.json` (size, fps, frames, length, codec, audio, in and out, motion energy per second, the fit to each shape), `shotlog.png` (a row per clip) and `sheets/<id>.png` (a contact sheet per clip with timecodes). Sheets are at most 1600 px wide; thumbs outside in and out are dimmed.
- `capture(plan, { level, shape })`: one plate per shot. A shot names its clip in `capture: { clip, in?, out? }`. A plate is a frame range on the clip with handles (12 frames by default) before in and after out, clamped to the clip. At `final` the plate is the source file itself: nothing is re-encoded. At `previs` it is a quarter size proxy in `<output>/plates/previs/`, made once.
- Motion energy is the mean absolute change of each frame against the one before, on 64 px wide grey frames, as a share of full range (0 still, 1 every pixel flips).

Refusals name the field: `shots[2].capture.clip x names no clip`, `sidecar: clips.roof_dusk.out 400 is past the clip's 90 frames`, a banned clip with its reason, two files with one id.

## The demo project

`fixtures/demo/` is a footage project made of generated media: six 3 s clips (three 540x960, three 960x540, at 24, 25 and 30 fps, each a distinct colour with clear motion, one with sound), four 1600x1200 stills (each its own colour, a grid of squares), a 1920x1080 grey ramp (a smooth ramp over five flat patches of 40 to 200), an 800x240 title card with alpha, a click track at 96 BPM and three cues (hit, whoosh, riser). Its pieces: `demo01` (the board's example, cut from plates by shot id), `conform10` (ten clips of ten colours, every cut type) `conform20` (20 s with the overlay track) `grade01` (the ramp, a street clip and a card at 1920x1080 for the finish) and `titles01` (four clips with three text events and the end card, in both shapes: `edit.json` 1080x1920, `edit_wide.json` 1920x1080, and `edit_bad.json` with three events the overlay renderer refuses). The demo style pack carries `text.json` and three OFL faces of Geist in `style/fonts/` (licence beside them). `fixtures/demo/make.mjs` (or `cutroom demo`) makes them from ffmpeg test sources; they are gitignored, so no media is committed. Every core test runs on it.

## Formats are rows

One JSON file per format in `formats/` (schema `schemas/format.schema.json`). A new format is a new file, no code: `cutroom formats` lists it and `cutroom new <id> --format <row>` uses it at once. A project can keep its own rows in the folder its config names as `formats`; an id is defined once only, and a row's id equals its file name.

A row holds: the shapes (`size`, `role` master, cut or alt, an optional letterbox, an optional length per shape), the frame rates, `length_s` (`null` for a still, no `max` for any length), pacing (shot length range, the hook window: `line_by_s`, `motion_by_s`, `subject_by_s`, `premise_by_s`, the slideshow tolerance, a stopdown, the endings and the end card length), the structure (acts as shares of the length, adding up to 1), text limits (events, characters, lines on screen, how many candidate lines the brief writes), audio (music policy, loudness, true peak), the allowed layers, the platforms, an optional capture hint for the adapter, the delivery list (masters per platform and shape, the cover and its safe area, caption, sync note, or shot files) and the stages it runs, in pipeline order: treatment, scout, plan, previs, animatic, plates, edit, sound, finish, preflight, critic.

| Row | Shapes | Length | Stages |
|---|---|---|---|
| short_vertical | 1080x1920, a 1920x1080 cut | 12 to 30 s, 30 fps, the line by 0.5 s | all 11 |
| teaser_wide | 1920x1080, 2.39 letterbox allowed | 20 to 45 s | all |
| build_story | 1080x1920 (30 to 45 s) or 1920x1080 (60 to 120 s) | 30 to 120 s | all |
| gameplay_showcase | 1920x1080, the play camera with its overlay | 30 to 60 s | all |
| feature_spotlight | 1080x1920 or 1920x1080 | 10 to 20 s | all |
| still | 3840x2160 or 2160x3840 | none | treatment, scout, finish, critic |
| trailer_wide (untested) | 1920x1080, 2.39 | 60 to 90 s | all |
| long_cut (untested) | 1920x1080 | 120 to 300 s | all |
| cutscene_previs (untested) | 1920x1080 inside 2.39 | any | treatment, scout, plan, previs, animatic; the output is shot files |

A row is trusted only after one piece has passed with it. Until then it carries `"untested": true`, and `cutroom new` says so. When a piece passes, the row drops `untested` and names the piece in `trusted_by`.

`cutroom new <id> --format <row>` makes `<pieces>/<id>/piece.json`: the format id, whether the row is untested, the date, and a copy of the row's stages, shapes and length, so a later change to the row does not move a piece in flight. The showrunner then writes `brief.json` beside it.

The brief is checked against its row (`src/formats.mjs` `checkBrief`, and `cutroom validate brief`): the shapes and the frame rate must be the row's, the length inside the row's range and the range of each chosen shape, the structure must end inside the length, the brief holds as many candidate lines as the row asks with the chosen `line` among them, a `track` when the row has music and none when it has no sound, and only the layers and platforms the row allows. Each refusal names the field: `length_s must be 12 to 30 s for short_vertical, got 45`.

## The piece board

`src/board.mjs` reads a piece's files and says where it stands. It keeps no state of its own: the files are the state. `src/stages.mjs` says, for each stage, who runs it, the one file it writes, the stages it reads and how its file is checked. The crew rows (title, skills, what the role never does) are in `crew/roles.json`.

| Stage | Who | Writes | Reads |
|---|---|---|---|
| treatment | showrunner | `brief.json` (checked against its row) | the format row |
| scout | producer: `cutroom scout --piece <id>` | `scout.json` (points at the adapter's shot log; `clips` are the subjects the brief names) | treatment |
| plan | dp | `plan.json` | treatment, scout |
| previs | producer: `cutroom capture --level previs` | `<output>/plates/<id>_previs_<master>.json` | plan |
| animatic | editor | `animatic.json` (an edit list, `"stage": "animatic"`) | treatment, plan, previs |
| plates | producer: `cutroom capture --level final` | `<output>/plates/<id>_final_<master>.json` | plan, animatic |
| edit | editor | `edit.json` | treatment, plan, animatic, plates |
| sound | sound | `sound.json` | treatment, edit |
| finish | finisher | `delivery.json` | treatment, scout, edit, sound |
| preflight | producer: `cutroom preflight --piece <id>` | `preflight.json` (`verdict`, `checks`) | treatment, finish |
| critic | critic | `critic.json` (`verdict`, `notes` with a time each) | treatment, finish, preflight. Never the plan or the edit list |
| fix | showrunner | `fix.json` (`redo`: the stages to redo, a note each) | treatment, preflight, critic |

A piece runs the stages of its format row (the copy in `piece.json`). A stage is done when its file exists, passes its check and is not older than any file it reads. The board walks the stages in order and stops at the first one that is not done; `next` prints the one step for it: `RUN <command>` for a producer stage, or `SPAWN <role>` followed by the role's brief. The reason is always named: `no output yet`, `plan.json does not validate: shots[0].lens.focal_mm must be at least 8, got 2`, `plan.json is older than its input scout.json (scout)`.

- A preflight fail goes back to the maker its first failed check names (`"stage": "sound"`), or the finisher.
- A critic fail opens the fix stage, once. The stages `fix.json` names must then be rewritten after it; preflight and critic run again into `preflight_2.json` and `critic_2.json`. A second fail is `SHELVED`, and stays shelved whatever changes after it.
- A verdict file that is there while a stage before it has no output (or, in the fix round, is not redone) was written at a maker stage: `REFUSED` until it is deleted. A maker never scores.
- A machinery test never reaches `READY`: a piece with no `piece.json` (made by hand), one whose stages lost some of its row's, or one with a stage skipped while a later stage has a file. `status` prints the label and the reason.

`next` exits 0 on RUN, SPAWN and READY, and 1 on SHELVED, REFUSED and HELD. `brief <piece> --role <role>` prints the brief of the role's stage the board holds, or its first stage not done (`--stage` picks one): the inputs, the one output path, the house rule files from the config and the role's skills, under 4 KB.

## The music folder

Tracks by mood: `<music>/<mood>/<name>.mp3` (or wav, ogg, flac, m4a, aac, opus), each with a sidecar `<name>.json` beside it (kind `track`, `schemas/track.schema.json`): title, source URL, licence, credit line, `posting_allowed` yes or no, `owner_ok`, `stand_in`. A mood is any lower case folder name. A track id is its file name in lower case, unique across moods; a brief's `track.id` names it.

`cutroom music` scans the folder, measures each track (length by ffprobe; integrated loudness, loudness range and true peak by ffmpeg's EBU R128 scanner, `src/media.mjs` `loudness`) and prints one row per track. Refusals: no sidecar, a sidecar that fails its schema (no licence line, a blank one, a stand-in licence outside `CC0-1.0`, `CC-BY-3.0`, `CC-BY-4.0`, `Pixabay-Content-License`, a stand-in with no web source, CC-BY with no credit, the owner allowing what the licence does not), a mood in the sidecar that is not its folder, a track under `--min-s` (30 s by default), a silent track, a file outside a mood folder, a sidecar with no track, two tracks with one id. Exit 1 on any refusal.

The posting mark (`src/music.mjs` `postingOf`, `piecePosting`): a piece cut to a stand-in is not for posting unless its sidecar says `posting_allowed: yes` and the owner said so (`owner_ok: true`). An owner track (`stand_in: false`) follows `posting_allowed`. A brief that marks its track `standin` holds the mark. `music --piece <id>` prints the mark of a piece.

## The ten file kinds

Schemas in `schemas/`, validators in `src/schemas.mjs`. Every refusal names its field, as `shots[1].capture`.

| Kind | Made by | Holds |
|---|---|---|
| brief | showrunner | The subject, the format row, the mood, length and shapes, the idea in one sentence, the hook, the structure on the track, the candidate lines and the chosen one, the track, the layers and the platforms |
| plan | DP | The line through the piece, the scout, the shapes, the shots (lens, move, light, speed, why, capture) |
| edit | editor | Clips with source, in, out and the cut type into each clip; text events. Cuts are derived (`deriveCuts`), never typed |
| sound | sound designer | The cue sheet: music, bed, stems, hits, whooshes, riser, the silence, J and L leads, loudness |
| look | style pack | One grade, an optional 3D LUT, grain, vignette and a letterbox |
| delivery | finisher | The masters per platform and shape, the cover, the caption, the sync note |
| format | the package, or a project | One format row (above) |
| track | the producer, or the project owner | The sidecar of a music track: source, licence, credit, posting allowed, stand-in |
| grade | finisher | A piece's pick of one look, a letterbox that replaces the look's, and per-clip trims |
| textstyles | style pack | `<style>/text.json` (or where `pack.json` points): fonts, the design frame and safe rectangles per shape and platform, text styles and image cards (below) |
| stylepack | style pack | `<style>/pack.json`, optional: where the pack's text styles, fonts, card images, sound map, looks, music and rules live (below) |

## Lifting it out

The folder is built to move to its own repo with its history: `git subtree split --prefix=cutroom`.

## The beat map

`cutroom listen <track>` reads a track (or the sound of any finished mix) and writes two files beside it, or in `--out`:

- `<name>.beats.json`: the tempo (`bpm`, `period_s`, `first_beat_s`, the fit: onsets, inliers, residual), the half and double check (salience and score of each level, and what chose it), the drift, `beats`, `downbeats`, `bar_phase`, `sections` (`intro`, `build`, `drop`, `main`, `break`, `outro`, each with start, end and energy), `drop` (time, bar, on a downbeat) and up to three `drops` ranked, and the energy per bar and per beat.
- `<name>.listen.png`: one sheet 1560 px wide. Sections with the energy line, the waveform with downbeats, a log spectrogram from 30 Hz, the grid with bar numbers every 8 bars, the cuts of `--edit` (green within one frame of a beat, red off it) and the time axis. The drop is a red line through every strip. Agents cannot hear: this sheet is how the showrunner, editor, sound designer and critic read a track.

How it works: onsets are peaks of a 20-band spectral flux, each moved to the attack in the signal to the millisecond. The tempo candidates come from the flux autocorrelation, each with its half and double; the level is the best windowed comb salience times a prior at 110 BPM, or the one nearest a hint (`--bpm`, else the sidecar's `bpm`). The hint picks the level only: the period is a weighted least-squares grid fitted to the onsets, grown from the strongest 10 s out to the whole track. Drift is how far the grid's offset to one cluster of onsets moves between two 20 s windows 20 s apart; on a track with soft or mixed attacks (residual over 25 ms) read `drift.offsets` before trusting it. The drop is the beat where the next 8 beats rise most over the 8 before, weighted by how long the energy stayed under it (the build), then moved to the biggest one-beat rise.

`--edit <edit.json>` prints the share of its cuts within one frame of a beat (`--start`: the track time of the edit's frame 0). `--expect-drop <s>` fails (exit 1) when the drop is over 0.5 s from that hand-marked time. In code: `beatShare(cutTimes, beats, { fps })` and `editBeatShare(edit, map, { start_s })` in `src/beat.mjs`.


## Assembly: the conform

`cutroom assemble <piece> [--draft]` turns the piece's `edit.json` (or `--edit <file>`) into a master with ffmpeg alone: no browser touches a plate. It refuses before rendering anything that would not be exact, each refusal naming its field.

The edit list (`schemas/edit.schema.json`) has one video track and one overlay track:

- `clips`: in timeline order. `source` is a shot id of the plan (its plate from `<output>/plates/<piece>_<final, or previs for an animatic>_<shape>.json`), a video file or a still image (png, jpg, webp), files relative to the piece folder. `in` and `out` are frames of the plate file (out exclusive); a plate's handles are the frames between its `plate_in` and `plate_out` outside them.
- `cut` is how the clip comes in. Hard: `cut`, `smash`, `match`. Seam: `seam`, a planned pixel-matched handover (the clip before ends on this clip's first picture, for example a still that becomes the game); it has no length and is a join, not a cut: `deriveCuts` leaves it out, so the beat check, the cut counts and the text rule never see it, and text may run across it. It is refused on the first clip, and `assemble` fails a seam whose two frames step more than the shot around it (`seamStep`: over 0.02 mean grey and over 3 times the median step of 3 frame pairs each side). A plan shot says the same with `"join": "seam"`. With a length `cut_frames`: `dissolve`, `dip_black`, `dip_white`, `flash`, `whip`. Every transition starts on its cut frame and lasts inside the incoming clip: the incoming clip plays from its own in, the outgoing one runs on under it from its tail handles. So the length of the cut is the sum of its clips, and the cuts are derived from the clips (`deriveCuts`). A first clip with a transition comes in from black (white for `dip_white` and `flash`).
- `rate`: source frames per timeline frame, default 1 (frame for frame). The playback rate is rate x timeline fps / plate fps: a 25 fps plate on a 30 fps cut plays at 1.2x, every frame fresh. A playback rate under 1 is refused unless the style pack's `style.json` says `"slow_playback": true` (a slower shot is rendered slower at the source).
- `fit`: `fill` (cover and crop at `focus`, the default) or `fit` (whole, black bars).
- A still needs its `move`: the view at the start and end (`x`, `y` as shares of the image, `zoom` 1 = the frame just covers it), an `ease` and optionally the whole move's `frames`. A view off the image is refused.
- `overlays`: clips with alpha (a png, or a video with alpha) on timeline frames `at` to `out`, centred.
- `text` and `cards`: title events, drawn by `cutroom overlay` (below) into clips with alpha. The assembly lays them last, at their own place, when their titles file is there; a stale one (the text, the cards, the cuts or the pack changed) is refused, a missing one is noted.

How it renders: each clip becomes a lossless mezzanine (H.264 qp 0) of its frames plus the tail the next transition needs, at the cut's size and rate, cached in `<output>/cuts/mezz/` by a hash of the source and the recipe. One ffmpeg graph then cuts each clip's body and transition, blends transitions through a per-frame mask (`weight`, `maskExpr`), concatenates, lays the overlay track and the DRAFT stamp (`--draft`, drawn by `src/raster.mjs`), and writes the master (H.264 crf 12) and a half-size proxy.

It writes to `<output>/cuts/<piece>/`: `<piece>_<shape>[_draft].mp4`, `_proxy.mp4`, `.strip.png`, `.graph.txt` (the filter graph) and `.conform.json` (the plan, the measures, the seconds, the load, the processes started).

Then it measures the master (`src/conform_check.mjs`), leaving out the stamp and overlay boxes:

- each cut: the first frame whose mean colour leaves the outgoing clip run on, against its planned frame;
- repeated frames: two master frames alike where their mezzanine frames differ (still moments are not judged);
- frame exactness: each body frame matches its own mezzanine frame better than its neighbours;
- the length: decoded frames and the container count against the sum of the clips;
- the stamp: its box on 10 frames spread over a draft.

The frame strip (`stripSheet`, 1560 px wide) has one row per clip: a frame every fps/10 frames, the first frame after each cut in red and the last before it in yellow, each with its timeline frame number. Agents read it instead of watching.

Exit 0 when the master matches its edit list, 1 on a refusal or a failed measure, 2 on a wrong flag.

## The sound mix

`cutroom mix <piece>` renders the piece's cue sheet `sound.json` (or `--sound <file>`, schema `schemas/sound.schema.json`) on the timeline of its `edit.json` (or `--edit`). Frames are at the edit's rate; the sheet must be at the same rate.

- A cue: `id`, `kind` (music, bed, stem, hit, whoosh, riser, silence, sfx, voice), `source`, `at` (the picture frame it belongs to), `frames`, `gain_db`, `fade_in`, `fade_out` (frames) and `source_in` (the source frame heard at `at`).
- `source` resolves, in order: a file relative to the piece folder; an id of the style pack's sound map `<style>/sounds.json` (`{ "sounds": { "hit_low": "../audio/hit.wav" } }`, files relative to the style folder); for music, a track id of the music folder; for a stem, a shot id of the piece's final plates (the plate's `stem` file, else the plate's own sound). A stem of a shot in the edit takes that clip's in frame when `source_in` is not given. A cue with no file plays nothing and is listed.
- `lead`: `J` starts the audio `lead_frames` (default half a second) before `at`, the source that much earlier so sync holds at the cut; `L` carries it `lead_frames` past `at + frames`.
- Music: `from_beat` (the beat of the track's beat map heard at `at`) or `drop_at` (the frame where the beat map's drop lands), and `edits`: `[{ at_beat, to_beat }]` in play order, a jump on the grid with a 10 ms crossfade. The beat map is `<track>.beats.json` beside it (`cutroom listen`), else made in memory.
- `duck` on a hit: `{ bed_db, music_db, release }`. The bed and the music reach that depth 2 frames before the hit, hold through its frames and let go over `release` frames (default 6).
- A `silence` mutes the music, the bed and the stems for its frames (5 ms ramps outside it). Spot cues still play.
- A bed loops its source when the cue is longer.

How it renders: each source is decoded at 48 kHz stereo over the span it plays, placed sample exact, given its envelope (`src/sound.mjs`) and summed. The master pass (ffmpeg) sets the gain to the format row's loudness (`audio.loudness_lufs`; the sheet's `loudness_lufs` must equal it) and limits at 0.5 dB under the row's true peak with a limiter running at 192 kHz (delay compensated), then measures with ebur128 and corrects the gain once more when over 0.3 LU off.

Then it measures the master: each cue's own source found in it by normalised cross-correlation within 0.25 s of its planned start (onset against plan, within 1 frame), each J or L lead, each stem's level against its source and against the music in its window, and each duck's depth (RMS against the source before the attack and under the hit). It writes to `<output>/cuts/<piece>/`: `<piece>.mix.wav` (24-bit), `<piece>.mix.json` (the report) and `<piece>.timeline.png` (`src/timeline.mjs`, 1560 px: the master's waveform with the beat grid, the beats, the cuts, the text events, one lane per cue with its planned and measured start, ducks and the silence shaded). When the assembled cut is there, it muxes the mix into `<piece>_<shape>[_draft]_mix.mp4` (AAC) and measures that too.

Exit 0 when every onset, level, duck and loudness number is inside its limit, 1 on a refusal or a failed measure, 2 on a wrong flag.

## The finish: grade and film finish

`cutroom finish <piece>` grades the conformed master with a look from the style pack. The finisher writes `grade.json` in the piece folder (kind `grade`): the look id, optionally a `letterbox` that replaces the look's (`null` takes it off), and per-clip `trims` by the clip's index in the edit list. There is no default look: no grade.json, or a look id that is not in `<style>/looks/`, is refused with the looks listed.

A look (`<style>/looks/<id>.json`, kind `look`) holds `grade` (exposure in stops, contrast, saturation, temperature, tint, and lift, gamma and gain per channel), an optional `lut` (a 3D .cube beside it), `grain.amount`, `vignette` and `letterbox` (such as 2.39). An unknown key is refused.

The grade on a colour, in order (`src/lut.mjs` `gradeColor`): exposure and white balance in linear light (temperature +1 is red up and blue down half a stop, tint +1 is green down half a stop), back to sRGB code, `gain * (v + lift * (1 - v))`, then `v^(1/gamma)`, contrast about the code of 18 percent grey, saturation against Rec.709 luma, clamp, then the look's LUT. A trim adds exposure, temperature and tint and multiplies contrast and saturation.

How it renders: each distinct clip grade is baked into one 65-point .cube and applied with ffmpeg's lut3d on 8-bit RGB, only on its clips' frames; then the vignette, the grain (luma noise with a fixed seed, so two runs are identical; amount 0 adds no filter at all) and the letterbox bars, each bar `round((H - W / ratio) / 2)` (138 px for 2.39 on 1920x1080). A letterbox must be wider than the frame, and when the piece has a `piece.json` it must be the one its format row draws on that shape (a row that requires one refuses none).

It reads `<output>/cuts/<piece>/<name>_mix.mp4` when the mix is there, else `<name>.mp4` (`<name>` is `<piece>_<shape>[_draft]`), refuses a master whose size or frame count differs from the edit, and writes `<name>_graded.mp4` (H.264 crf 12, the sound copied), `<name>.finish.json` (each clip grade, the filter, the bars measured on the output, the times and the load), `<name>.g<k>.cube` and the before and after sheet `<name>.finish.png`: 6 frames spread over the cut, each split down the middle (before left, after right), 1560 px wide.

## The style pack's parts (pack.json)

By default every part of the style pack sits in its folder: `text.json` with its fonts and card images beside it, `sounds.json`, `looks/`, `music/`. A project that keeps one of them elsewhere (a text styles file its own engine also reads, a shared font folder) adds `<style>/pack.json` (kind `stylepack`, `src/stylepack.mjs`): `text` (the text styles file), `fonts` and `images` (the folders their files are in; default the text file's folder), `sounds` (the sound map, files relative to it), `looks`, `music` (a config's own `music` wins) and `rules`. Paths are relative to the style folder; a pointer to nothing is refused naming its field, and `doctor` shows the pack.

## Cards from a flat ground: cutroom key

`cutroom key <image> --out <png> [--max-fringe <pct>]` (`src/key.mjs`) cuts a logo or wordmark delivered on a flat plain ground into a card with alpha. The ground is the median of the outer 2 px ring and must be flat (95 % within 8); a pixel within 8 of it is ground, from 28 on art, edge in between. Ground regions that touch the frame or hold 64 px or more (a letter's counter) are cut, and so are smaller specks within 2 px of the cut (slivers); the matte is choked 1 px and softened 1 px, every soft edge pixel takes the colour of the nearest solid art pixel, and the card is trimmed to its alpha with 2 px on even edges. The fringe is the share of the edge band (alpha within 2 px of clear) still within 24 of the old ground; at or over 0.5 % (or `--max-fringe`) it is refused. It writes the PNG and `<card>.key.json` (the source relative to it and its sha1, the ground, the box, the fringe and what a plain threshold key would leave). Exit 0, 1 on a refusal, 2 on a wrong flag.

## Titles: the overlay renderer

`cutroom overlay <piece>` draws the text events and image cards of the piece's edit list (or `--edit`) as clips with alpha. Nothing about the look is in code: every font, size, position, colour and safe rectangle is in the style pack's `text.json` (kind `textstyles`):

- `fonts`: faces by id: an own or OFL file in the pack, its family and weight.
- `shapes`: per exact size (`1080x1920`) or orientation (`vertical`, `wide`, `square`): the `design` frame the pixels are on, and `safe` per platform (`default` when a piece names none): a `rect` and keep-out rectangles `avoid` (a platform's buttons). Several platforms intersect their rectangles and add up their keep-outs. Positions scale with the frame per axis, sizes by the smaller scale.
- `styles`: per style id: the look of each line (font, size, tracking, colour; the last entry holds for further lines), `max_lines`, `max_chars` per line, `line_height`, `gap`, `align`, an optional plain `box`, `reveal` (`whole`, or `fade` over `fade_frames` in and out; a fade frame k of n is `min(1, (k+1)/(n+1), (len-k)/(n+1))`, never fully clear) and `place` per shape: the `anchor` point of the block (top-left to bottom-right) at `x`, `y`.
- `cards`: per card id: an `image` with alpha, its `width` per shape, `reveal` and `place`; optionally a `field` (a plain full-frame colour under the image: an end card on a clean dark ground, its safe check on the image's box) and `hold_s` (the card's length; an event more than one frame off it is refused).

A text event's `text` may hold new lines; each is a line on screen. The platforms are `--platform`, else the brief's `platforms`, else the default.

How it works: the events are laid out in frame pixels, then refused, each naming its event, for an unknown style or card, more lines or characters than the style allows, an empty line, a run across a cut (a hard cut inside the event, or any overlap with a transition), or a fade longer than the event allows. The backend then loads one page with every event (HTML and CSS, `src/overlay_page.mjs`: the text and card layers of the old browser composition, no collage layers) and measures each event's box; a box outside the safe rectangle or in a keep-out is refused too, all before a frame is drawn. Only then is each event shot alone at full opacity with a see-through background, its ink checked against the safe rectangle again, cropped to even pixels and written: one PNG for a whole reveal, every frame as PNG in MOV for a fade.

The backend is one interface, frames with alpha out: `open({ W, H })` gives `load(html)`, `measure()`, `shoot(id)` and `close()`. The built-in one (`src/browser.mjs`) drives a headless Chrome or Chromium over the DevTools protocol on a pipe, with no dependency; tests run the logic on a fake backend.

It writes `<output>/titles/<piece>/<piece>_<shape>.titles.json` (each event's box, ink, clip and place, the safe area, a key of everything it was made from) and the clips beside it, and prints each event's box. Exit 0 when all are inside, 1 on a refusal, 2 on a wrong flag.

The assembly then lays the clips last, each at its own place, and taps the picture just before and just after them at each title's first, middle and last frame (raw yuv420p, before the encode). It measures that outside the titles' alpha nothing changed (luma where the alpha is 0, chroma where the whole 2x2 block's alpha is 0), and draws the phone sheet `<name>.titles.png`: each title's middle frame 390 px wide, clean and then with the safe rectangle, the keep-outs and its box, with each size in pixels on the phone. Text sizes are judged on that sheet.


## The crew's agent files

`agents/<role>.md`, one per maker: showrunner, dp, editor, sound, finisher. Each states its stage, its inputs, the one file it writes, the skills it loads (the front matter `skills` list, the same as `crew/roles.json`), what it never does and its self-check. A maker's check is never a verdict: only the preflight, the critic and the owner pass a piece. The files name no project: a project's own lines go in a house rule file of its config (`rules`), which every brief lists.

Copy them into a project with `node <package>/bin/sync-agents.mjs --project <dir>`: each becomes `<dir>/.claude/agents/cutroom-<role>.md`, the package file under a generated header (the name prefixed, one comment line). Edit the package file and sync again, never a copy; `--check` writes nothing and exits 1 when a copy is missing, edited or has no package file. `brief` names the agent to spawn (`agent: cutroom-<role> (file ...)`) and how this project runs cutroom. `test/agents.test.mjs` checks the headings, the agreement with roles.json and the stages, the sync and the brief line.

## House skills

`skills/<name>/SKILL.md`: short craft notes the crew loads, each under 6 KB, with numbers a maker can act on, a sources section and 3 eval cases (a case line and a verdict line, so a reader test can hide the verdict). A project's house rule files win where they are stricter. Picture side: `trailer-structure` (cold open, rising action, stopdown, drop, button, timed templates), `beat-sync` (the fitted grid, the biggest hits, picture leads by 0 to 2 frames, re-measure after the render), `vertical-hooks` (frame 0, motion and the line by the hook time, loops, safe zones from the style pack). `skills/vendor/` is for public skills copied as they came, with their licences (the guard skips it). `test/skills.test.mjs` checks the shape of every house skill.
