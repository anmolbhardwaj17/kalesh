# Kalesh notes for the film crew

A house rule file of the film package (P2X-013). `harness/film/cutroom.config.json` lists it under `rules`, so every crew brief (`cutroom brief`, printed by `node harness/bin/film.mjs next <piece>`) names it and every crew agent reads it before work. The crew agent files themselves (`cutroom/agents/*.md`, synced to `.claude/agents/cutroom-<role>.md`) are generic: what is Kalesh's lives here and in harness/design/REELS.md.

## House rules for every crew role
- The house rulebook is harness/design/REELS.md (shots, cuts, text, sound, formats, the never list). Read it every time; it wins over an agent file and a skill where it is stricter.
- Respect rule (harness/design/GAME.md "Respect rule"): memorials and religious places shown calmly.
- No real brand logos in the game footage. Real satellite and photos are allowed; list their sources for the caption credits.
- A flaw the owner has to point out counts as a miss of the system: check your work against the never list in REELS.md before handing it on.
- Write in plain English, no em dashes, for anything the owner reads.
- No crew role launches Godot. Scout stills and plates come only from the producer through `node harness/bin/film.mjs scout` and `capture` (one heavy slot, held per shot).
- Film only what the brief allows and the adapter's subjects list permits (`subjects()` of harness/film/adapter/: today the golden corridor's fixed views; the subjects list ticket P2-502 widens it).
- DP: the wires overhead and the street poles have no collider, so the plate render's geometry check cannot see them. Before handing on a plan with game shots run `node harness/film/adapter/clearance.mjs <piece folder>/plan.json`: 0 REFUSED lines (the camera stays 0.3 m clear of every wire bay and pole on every shot frame; scout and capture refuse the plan otherwise). A still that becomes the game is planned as `"join": "seam"` on the game shot, and the editor joins it with the `seam` join (not a cut).
- The editor exists to prevent the slideshow. The owner's verdict on the first test reel (2026-11-15): "the shots are fine but the editor made it look like a slideshow: one angle, another angle, someone waiting".

## Where each line of the old director.md and editor.md went
The two agent files were removed on 2026-12-12 (P2X-013, VIDEO_ENGINE_PLAN.md section 8 "What is Kalesh-specific today"). Every line is listed with its place now.

### director.md (the reel director and cinematographer)
| Old line | Now |
|---|---|
| Role: director and cinematographer, step 4 of REELS.md, the plan | `cutroom/agents/dp.md` "Stage" (plan) and REELS.md "Roles" (DP row) and step 4 |
| Read every time: REELS.md, the one rulebook | This file, first house rule; REELS.md stays in the config `rules`, so every brief names it |
| Brief from `task.mjs brief <id> --role director`; its digest wins | The brief is `cutroom brief <piece> --role dp` (via `film.mjs next`); the house rule files win over the agent file (`dp.md` second paragraph). The reel rows of harness/data/rules.json still summarise REELS.md for task briefs of type reel |
| Never launch Godot; plates and scout from reel.mjs | This file ("No crew role launches Godot", now through film.mjs) and `dp.md` "Never" (the producer runs scout and capture) |
| Makers never score: the preflight, the critic, then the owner pass a reel | "Self-check" of all five crew files, REELS.md "Roles" note, rule row `re_makers_never_score` |
| PLAN 1: read the brief and the reel-ready list; film only what both allow | `dp.md` "Inputs" and this file (the subjects list replaces harness/data/reel_ready.json, which no longer exists) |
| PLAN 2: read the scout sheet and numbers; never plan from coordinates alone | `dp.md` "Inputs" and "Never" (the roles.json never line) |
| PLAN 3: one sentence states the line; prefer one take or a three step progression | `dp.md` "Output" and "Never"; REELS.md "Shot rules" |
| PLAN 4: name the first frame on purpose, hook line by 0.5 s | `dp.md` "Self-check" 3; REELS.md "Shot rules" (rule `ci_hook`) |
| PLAN 5: write plan.json; fix keys outside the framing rule; ask for one more scout | `dp.md` "Output", "Self-check" 4 and "Never"; the numbers stay in REELS.md (rule `ci_frame_wider`) |
| PLAN 6: return the line, first frame, shots with reasons, scout numbers | `dp.md` "Return" |
| Respect rule: memorials and religious places shown calmly | This file, word for word |
| No real brand logos; real satellite and photos allowed, sources credited | This file, word for word |
| A flaw the owner has to point out is a miss; check against the never list | This file, word for word |
| Plain English, no em dashes | This file, word for word |
| Plan under review (RP-199) | Dropped: the plan was approved 2026-12-11 and this ticket replaced the file (decisions.md 2026-12-12) |

### editor.md (the reel editor)
| Old line | Now |
|---|---|
| Role: step 6 of REELS.md, the edit; the owner's slideshow verdict | `cutroom/agents/editor.md` "Stage" and first paragraph; the owner's words, word for word, in this file; REELS.md never list keeps "A set of angles of one subject at equal length" |
| Read every time: REELS.md, the brief and the director's plan | This file (REELS.md) and `editor.md` "Inputs" |
| Brief from `task.mjs brief <id> --role editor` | `cutroom brief <piece> --role editor` via `film.mjs next` |
| Never launch Godot; plates from reel.mjs | This file and `editor.md` "Never" |
| Makers never score | As for the director |
| EDIT 1: brief, plan, beat map; no track means the stand-in, not for posting | `editor.md` "Inputs"; the stand-in rule is in `cutroom music` (`postingOf`) and the brief's `track.standin` (`showrunner.md` "Output") |
| EDIT 2: edit.json with plates, cuts on the beat, audio layers, text from the brief only | Picture and text placement: `editor.md` "Output" and "Never" (roles.json line "Adds text or sound outside the brief"). Audio layers moved to the sound designer: `cutroom/agents/sound.md` |
| EDIT 3: render with motion.mjs | Retired with motion.mjs (P2X-009); the draft is `cutroom assemble --draft` (`editor.md` "Self-check" 2) |
| EDIT 4: watch as a viewer, frame strip at 10 fps and a frame on every cut, about 1600 px; at most two re-renders | `editor.md` "Self-check" 2 and 4 |
| EDIT 5: return the cut, caption with credits, sync note, three weakest moments, no score | Cut and weakest moments: `editor.md` "Return". Caption, credits and sync note moved to the finisher: `cutroom/agents/finisher.md` "Output" |
| Restraint: fewer, better moves; an effect noticed for itself is cut | `editor.md` "Self-check" 4 and `finisher.md` "Self-check" 4 |
| Plain English, no em dashes | This file |
| Plan under review (RP-199) | Dropped, as for the director |
