# Reality match: every object compared with the real thing, scored, improved

Anmol 2026-11-14: "a proper check of everything you are making with how it looks in real life, compare, give a score and improve until it looks good or matches our game language ... a plant, railing, wall, bottle, fire extinguisher, fan and all ... I don't have to provide a list."

## Scope: found automatically, never a hand list
Every visible object class the game draws is in the catalog: kit modules (walls, shutters, railings, grilles, boards, awnings, tanks, AC units), infra pieces (piers, barriers, lamps, fans, fire boxes, kerbs), street props (bollards, bins, poles, signs, plants, pots, benches), landmark parts, vehicles, characters, and anything new a task adds. A catalog tool lists them from the code and data (module ids, kit pieces, infra variants, prop classes), so a new object enters the loop the day it is built.

## For each object
1. Reference: 2 to 4 dated photos of the real thing in Delhi or NCR, with the place named on the sheet. A photo from another city never builds or scores a Delhi object (owner 2026-11-20, the Hyderabad dustbin; rule rm_delhi_refs_only), from the area boards, the owner's photos, or free sources; the date and source written next to them.
2. Render: the game object alone (front, three quarter, close) and in context at player height, in day and night, through the harness (off-screen).
3. Compare and score, 0 to 10 per line:
   - Shape and proportion (silhouette, parts, thickness)
   - Real size (against WORLD_LOGIC scale ranges and a 1.75 m person)
   - Material and colour (paint, metal, plastic, stone, fabric; colour inside the photo range)
   - Wear and age (cause-and-effect wear, OWNER_EYE)
   - Detail at play distance (enough at 5 to 15 m, not noisy at 50 m)
   - Mounting and context (attached, placed where it really is, WORLD_LOGIC)
   - Light response (shading, shine, glow only if powered)
   - Game language (fits stylised B and the Watch Dogs 2 bar: real, grounded, not toy-like)
4. Pass: average 7.5 or more and no line under 6 (owner 2026-11-19, every prop kind). Below that, the object gets a fix (the builder improves it and scores again), up to 3 rounds; then a task with a different approach.

## Where it lives
- harness/reports/reality/<object>.jpg: the side by side sheet (reference left, game right) with the scores printed on it.
- harness/data/reality_scores.json: object id, scores per line, average, pass, date, the commit, reference photos used.
- The dashboard shows the catalog: pass, fail, not yet scored, with the sheets.

## Who runs it
- Every builder that adds or changes a visible object scores it before reporting (self-score, honest, with the sheet).
- Scorer (P2-137, system audit S8 and S17): every score records who gave it, `builder`, `critic`, `judge` or `owner`. Only critic, judge and owner scores count for pass and for placement (the asset library's approved state). A builder score is a self score: it shows on the Props page as unverified, its status is `unverified` when the numbers meet the bar, and it never passes an object. `reality.mjs score` writes builder scores only and refuses `--scorer critic|judge|owner`; judge scores come from the look judge's report (`judge.mjs record`, or `reality.mjs judge <report>`). A verifier rescore is a critic score and enters through a report file (next line). Scores written before P2-137 read as builder.
- Counting write paths (P2-260): a counting score enters only through its own guarded path, never through `reality.mjs score`. Critic: the verifier or critic writes a report file (markdown or JSON, format in the header of `tools/reality/rescore.mjs`: role verifier or critic, the task, the snapshot commit, the date, and per kind the 8 lines, each with a one-line why; a line under 8 needs its own why) and the orchestrator records it with `node harness/bin/reality.mjs critic <file>` (`--check` first). It is refused for a builder role, a task not in the backlog, a commit that is not in the repo or holds no `[<task>]` commit, a future date, or a report already recorded; a row with a missing line or why, an unknown kind or a newer counting score is skipped. The report is kept as `harness/data/critic/<task>/<date>.json`. Judge: the look judge's report (`judge.mjs record`). Owner: Anmol's own score on the Props page (Score it yourself, `POST /api/props/score`), accepted only from the page in a browser (same-origin fetch); agents never post it. A newer counting score, or the owner's of the same day, is never replaced by an older report.
- Verifiers rescore the objects a task touched; a verifier score below pass fails the task, the same as a missing feature.
- Pre-check before hand-in (owner 2026-11-19): the builder scores its own close boards on the critic's exact 8 lines and the last critic table of the kind, and fixes every line under the bar before reporting (the pre-score stays builder, unverified). Each prop kind keeps a short wear and detail recipe (where dirt, rust, chips and salt go and why) reused for similar kinds, and a new kind starts from the materials and methods of kinds that already passed, never from scratch.
- Pass bar by view class (owner 2026-11-19): a kind seen mostly from the road passes at an average of 7.5, a walk-up kind at 8; no line under 6 for either. The class is stored per kind in the asset library.
- The look critics (P2-051 and later) sweep the whole catalog, worst first, and the orchestrator turns failures into fix tasks without asking Anmol.

## Image textures vs procedural: pick by evidence, never by source
Anmol 2026-11-14: "even when I send back images, see if this image is better or you making a texture is better ... from a wide view you can see the pattern ... or the size makes it grainy or too detailed".
- Every owner image texture is tried in game against the procedural one, A/B, on the same surface, at three distances (2 m, 15 m, 60 m) and in day and night. The one with the higher REALITY_MATCH score wins; ties go to the cheaper one. A mix is allowed (image for close detail, procedural for large variation).
- Fixed texel density: every tiling surface maps at one real scale (walls and roads about 512 px per metre near, the size the card states), so bricks, cracks and aggregate are life size; a texture is never stretched or shrunk to fit.
- No visible repetition from far: tiling surfaces use anti-tiling (stochastic or rotated tiling, a large-scale macro variation layer, and decals placed by rules: stains under sills, cracks, patches), and a repetition check on the 60 m shot (a pattern repeating more than a few times across the frame fails).
- Detail at two scales: a near detail layer that fades out with distance and a far macro layer, so it is never grainy close up or a fine noise far away; mipmaps and anisotropic filtering on.
- The art reviewer and the verifier read the three distance shots before an image texture replaces anything.

## Commands (P2-069)
- `node harness/bin/reality.mjs catalog`: every object kind from the code and the baked data, with usage and areas, into harness/data/reality_catalog.json. Kinds the owner asked for that the game does not draw are listed as missing.
- `node harness/bin/reality.mjs jobs`, then `shoot` (off screen, the scenarios reality_shots and reality_shots_night; `--ids a,b` for a few): the objects of harness/data/reality_sweep.json alone (front, three quarter, close) and at eye height from 2, 15 and 60 m, day and night.
- `refs-find <id>`, `refs-pick <id> 1,3`, `refs-add <id> <Commons file>`: dated free reference photos, kept in harness/design/reference/reality/<id>/ with source, date and licence in harness/data/reality_refs.json.
- `sheet <id>` or `sheet --all`: harness/reports/reality/<id>.jpg. `score <id> --shape n ... --note "..."`: writes the score and the sheet. `list`, `coverage`, `status <id> in_progress`.
- The dashboard Props page (/props): every kind with photos, shots, score, usage and status, newest change first by default (Latest changed: the newest of its score, shots, sheet, asset library entry, intake report and notes, shown as "changed 12 min ago"; Worst first stays an option; owner 2026-11-19). The owner's redo marks land in harness/state/props_redo.jsonl; `reality.mjs requests` lists the open ones for the orchestrator, `requests --ack <rid> --task <id>` closes one.
- `dupes`: near-duplicate prop definitions in the game code (the registry rule: one shared definition per prop kind).
