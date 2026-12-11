# cutroom

A film toolset run by agents: one package for marketing pieces, previs and in-engine scenes. A project plugs in with one config file and one adapter. Everything else (the schemas, and later the crew, the board, assembly, sound, grade and delivery) lives here.

This folder stands alone. It imports nothing from the project around it, has no runtime dependency, and a guard test fails on any project word in it. All its tests run on the built-in demo project in `test/fixtures/demo/`.

## Commands

```
node bin/cutroom.mjs doctor [--config <file>]           check each part of the config
node bin/cutroom.mjs validate <kind> <file> [...file]   check files against a schema
node bin/cutroom.mjs cuts <edit file>                   print the cuts derived from an edit list
node bin/cutroom.mjs --help
```

Exit 0 when all is ok, 1 when a check fails, 2 on a wrong flag or command.

## The project config: cutroom.config.json

| Field | What |
|---|---|
| `adapter` | The module that implements the adapter contract |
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

Export the three by name or as a default object. `src/adapter.mjs` checks the contract and names any missing method. Each plan shot carries a `capture` block that only the adapter reads.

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
