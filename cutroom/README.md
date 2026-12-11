# cutroom

A film toolset run by agents: one package for marketing pieces, previs and in-engine scenes. A project plugs in with one config file and one adapter. Everything else (the schemas, and later the crew, the board, assembly, sound, grade and delivery) lives here.

This folder stands alone. It imports nothing from the project around it, has no runtime dependency, and a guard test fails on any project word in it. All its tests run on the built-in demo project in `fixtures/demo/` (contract stubs in `test/fixtures/`). It needs two outside tools: `ffmpeg` and `ffprobe` on the PATH, or named by `CUTROOM_FFMPEG` and `CUTROOM_FFPROBE`.

## Commands

```
node bin/cutroom.mjs doctor [--config <file>]           check each part of the config
node bin/cutroom.mjs validate <kind> <file> [...file]   check files against a schema
node bin/cutroom.mjs cuts <edit file>                   print the cuts derived from an edit list
node bin/cutroom.mjs scout [--config <file>] [--piece <id>]
                                                        the adapter's scout: all subjects, or a piece's clips
node bin/cutroom.mjs capture --piece <id> --level <previs|final> --shape <WxH> [--config <file>]
                                                        the plates of a piece, written as a manifest
node bin/cutroom.mjs demo                               make the demo project's clips and sounds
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

Paths are relative to the config file. `doctor` prints one row per part and checks every look in the style pack against the look schema.

## The adapter: the only code a project writes

| Method | Answers |
|---|---|
| `subjects()` | What can be filmed today, and what is banned |
| `scout(plan, shapes)` | Stills with numbers at every camera key, in every shape |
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

`fixtures/demo/` is a footage project made of generated media: six 3 s clips (three 540x960, three 960x540, at 24, 25 and 30 fps, each a distinct colour with clear motion, one with sound), a click track at 96 BPM and three cues (hit, whoosh, riser). `fixtures/demo/make.mjs` (or `cutroom demo`) makes them from ffmpeg test sources; they are gitignored, so no media is committed. Every core test runs on it.

## The six file kinds

Schemas in `schemas/`, validators in `src/schemas.mjs`. Every refusal names its field, as `shots[1].capture`.

| Kind | Made by | Holds |
|---|---|---|
| brief | showrunner | The idea in one sentence, the hook, the structure on the track, up to five lines |
| plan | DP | The line through the piece, the scout, the shapes, the shots (lens, move, light, speed, why, capture) |
| edit | editor | Clips with source, in, out and the cut type into each clip; text events. Cuts are derived (`deriveCuts`), never typed |
| sound | sound designer | The cue sheet: music, bed, stems, hits, whooshes, riser, the silence, J and L leads, loudness |
| look | style pack | One grade, grain, vignette and per-shot trims |
| delivery | finisher | The masters per platform and shape, the cover, the caption, the sync note |

## Lifting it out

The folder is built to move to its own repo with its history: `git subtree split --prefix=cutroom`.
