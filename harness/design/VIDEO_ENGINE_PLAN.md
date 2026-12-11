# The video engine: plan for Anmol

Date: 2026-12-11. Replan RP-199. Written by the Fable review you asked for. Nothing in this plan runs until you say OK.

Your words this plan answers:
- "i want this reele ngine to be amazing ... cinematic banger vibes ... proepr roles and all so deciding shots and all ... claude skills as well ... run this reel engine workflow in paralle, but only once we have finalized the plan with fable first"
- "Also it wont be just about reels, it can do any format man"
- "Also man i hope this video engine is built in a way that i can use it in other projects as well not just by this kalesh project"

What I read: REELS.md, the 15 Nov audit and your 55 notes, every reel ticket (P2-486 to P2-507, P2-682), the code in game/cine, harness/cine, harness/motion and the reel tools, the director and editor files, the four rejected cuts, the local film skills, the public skills (a web search, sources below), and the game as it stands today.

## 1. The short version

- The base that was built in November is good and stays: the camera module in the game, motion blur plates, the scout that measures the frame, the rulebook of your notes.
- The plan around it was a rule-checking machine for one format. It had two makers, no one for the idea, no one for sound, no one for the finish, and 17 tickets of which 8 were checks. That does not make a banger. It makes a reel with no faults.
- The new plan is a small film crew around one board, music first, with a cheap rough cut before any expensive render. Six agents and one script. Each has one job and one skill set.
- It is a video engine, not a reel tool. A format (vertical short, wide teaser, build story, gameplay showcase, feature spotlight, still, long cut, cutscene previs) is one data row. Same crew, same pipeline, same checks.
- It is its own package, working name **cutroom**, in a folder of this repo that holds no Kalesh name and no Godot code. Kalesh plugs in through a small adapter. Another project writes its own adapter, or uses the built-in one for plain footage.
- It runs as its own lane beside the world and gameplay lanes. Most of its work needs no Godot at all. Game capture takes one heavy slot for one shot at a time.
- First piece in your hands: about 4 to 6 days after your OK, 3 at best. All three first pieces: about 10 to 12 days.

## 2. Verdict on what exists

### Keep
| What | Why |
|---|---|
| game/cine (shot schema, camera path maths, shot player, framing probe) | Clean, tested, no debug dependency. It becomes the capture side of the Kalesh adapter and still serves cutscenes later (P3-003, P3-009). |
| Motion blur plates: 240 fps blended to 30 fps, the game's own sound kept as a stem | This is the biggest single step from "screen recording" to "film". Measured: 7.9 px of blur on a pan, 0 repeated frames. |
| The scout with numbers (subject height, margins, movers, world edge) | The director no longer plans blind. 6 keys in both shapes take 26 s. |
| Plates from old builds on the same camera path | This is a rare tool. Piece 2 below is built on it. |
| REELS.md as the house rulebook: your never list, text rules, music moods, variety rules | These are your words. None is dropped. |
| "Makers never score" and "no piece reaches you before the checks and the critic pass" | Both stay exactly. |
| Draft first, checks after | The 27 Nov fix for the 19 Nov fault. It stays and gets stricter (section 6). |

### Change
| What | From | To |
|---|---|---|
| Scope | One format, the reel | Any format, each a data row (section 5) |
| Home | Spread over harness/bin, harness/cine, harness/motion | One package, cutroom/, with Kalesh behind an adapter (section 8) |
| Crew | Director and editor | Showrunner, DP, editor, sound designer, finisher, critic (section 3) |
| Order of work | Plan, render everything at full cost, then cut | Track first, then a rough cut on cheap previs plates, then one full render of only what the cut uses |
| The cut | Every frame drawn through a browser (Remotion), on a 60 fps timeline while plates are 30 fps | A frame-exact conform with ffmpeg from an edit list. The browser only draws titles, as clips with alpha |
| How agents judge motion and sound | Contact sheets of stills. Nobody could "hear" anything | Three pictures: a frame strip at 10 fps, a timeline view (waveform, beats, cuts, text, sound cues on one axis) and a listen sheet (waveform and spectrogram of the track and the mix) |
| Checks | About 30 checks planned in two tickets | Only checks that a real draft has already failed. Rule: no check without a case |
| Who runs the chain | A builder, by hand | A board that hands out one stage at a time and refuses a piece with a missing stage (the audit's first finding: the designed process had never run) |
| Slow motion | Banned as playback under 1x | True slow motion: the game itself runs slower while the camera keeps moving. Every frame is fresh |
| Gameplay on film | Not possible. Camera paths only | Play capture: a play script drives a mission while a film camera, or the game camera with the HUD, records it |
| Heavy lock | Held for a whole plate run | Held for one shot, then released |

### Cut
- The collage layer (cutouts, torn paper, texture, flash, keyed art over footage). You rejected that look. Poster art stays cover and end card only.
- The old tools reel.mjs and motion.mjs, and the Remotion plate path. One CLI replaces them.
- For now: the sticker edge check, the cover likeness check and the ledger variety checks. No real draft has needed them yet. Each has a row in DEFERRED.md that says what brings it back.
- The four "one builder makes one reel" tickets (P2-495, P2-501, P2-505, P2-506). Pieces are now made by the crew, not by a builder.

## 3. The crew

One honest line first, from the audit, and I agree with it: a job title does not add skill. What adds skill is what the role can see, the craft notes it loads, a narrow job, and someone else judging the result. So each role below is defined by its inputs, its one output, its skills and what it never does.

| Role | Model | Reads | Writes | Skills it loads | Never |
|---|---|---|---|---|---|
| **Showrunner** (creative director and writer) | Opus | The slate idea, the subjects list, the format row, the track's listen sheet and beat map, the house rulebook | brief.json and treatment.md: the idea in one sentence, the hook (frame 0 and the first 2 s), the structure laid on the track's sections, what lands on the drop, five candidate lines. Later: the fix list from the critic's notes | trailer-structure, vertical-hooks (house skills), storyboard-previsualization, game-trailer-production, social-short-production | Designs shots, cuts, or scores |
| **DP** (director of photography; the old director) | Opus | The treatment, scout stills with numbers | plan.json: the line through the piece, each shot with lens, move, light (time of day, haze), blocking (which vehicle, which play script), in-engine speed, and why it exists | cinematic-shot-direction, lighting-direction, camera-systems (already in the repo) | Plans from coordinates alone, or scores |
| **Editor** | Opus | The treatment, the plan, previs plates then final plates, the beat map | edit.json: first the animatic, then the cut. Picture only | beat-sync (house), editing-montage | Adds text or sound outside the brief, or scores |
| **Sound designer** | Opus | The cut, the beat map, the listen sheet, the camera speed per shot, the sound map | sound.json: the music edit, the bed, stems, hits, whooshes, the riser into the drop, the one silence, J and L leads | sound-pass (house), sound-design-foley | Changes the picture |
| **Finisher** (grade, titles, delivery) | Opus | The conformed master, the look files, the text styles, the format row | grade.json (one look, per-shot trims), the title events, the end card, the masters per platform, the cover, the caption, the sync note | grade-game-footage, titles (house), color-grading-finishing, title-kinetic-typography | Changes the cut |
| **Critic** | Opus | Only the output: frame strip, timeline view, listen sheet, the check numbers, the brief, your never list, three references of the same format | critic.json: the scorecard of section 6 with a time or frame on every fault, then pass or fail | The house rulebook and the reference board | Sees the plan, the edit file or any maker's notes. Passes a piece because the makers tried |
| **Preflight** | A script | The files | Numbers, pass or fail | none | Gives opinions |
| **Producer** | The orchestrator | The board | Runs `next`, spawns the role it names, runs the capture commands | none | Creates or judges |

Merged or cut, and why:
- **Writer** is inside the showrunner. Your pieces carry one line of 1 to 5 words. That does not need its own agent. Longer captions go to the existing content-writer.
- **Gaffer** is inside the DP. In a game engine, light is a time of day, haze and a look. That is one decision per shot.
- **Colourist and titles** are one finisher. Both are small per piece and both work on the conformed master.
- **Director and DP** are one role, as today.

Models: all on Opus for the first three pieces. After three pieces, any maker whose work drew no note from the critic or from you moves to Sonnet. Fable stays out, by your 18 Nov rule. If you want the showrunner and the critic on Fable for trailer-class pieces, say so (choice 2 in section 12).

## 4. The workflow, from idea to your phone

| # | Stage | Who | Godot | What comes out |
|---|---|---|---|---|
| 0 | Slate (weekly) | Showrunner | no | Three one-line ideas across formats. You tick or swap. Defaults are used if you do not |
| 1 | Track | Producer | no | A track from your folder by mood, or a stand-in. Its beat map and listen sheet |
| 2 | Treatment | Showrunner | no | brief.json, treatment.md |
| 3 | Scout | DP asks, producer runs | yes, about 30 to 60 s, at most twice | Stills with numbers at every camera key, in every shape of the format |
| 4 | Plan | DP | no | plan.json. The plan lint refuses a plan with no line, no scout or a stale scout |
| 5 | Previs | Producer | yes, 1 to 3 min, once | Quarter-size plates, no blur. About one eighth of the full cost or less |
| 6 | Animatic | Editor | no | The rough cut on the previs plates, on the beat. The showrunner checks it against the treatment. One round of changes, here, where it is cheap |
| 7 | Plates | Producer | yes, 5 to 15 min per shape, once | Full plates with motion blur, the sound stem and 12 handle frames, for only the shots the animatic uses |
| 8 | Edit | Editor | no | The cut |
| 9 | Sound | Sound designer | no | The mix |
| 10 | Finish | Finisher | no | Grade, titles, end card, masters, cover, caption, sync note |
| 11 | Preflight | Script | no | Numbers. A fail goes back to its maker with the number |
| 12 | Critic | Critic | no | Notes and a verdict |
| 13 | Fix (once) | Showrunner writes the list, the named makers run | pickups only if a note needs one | Then preflight and critic again. A second fail shelves the piece. It never reaches you |
| 14 | You | You | no | The piece, the cover, the caption, the sync note and three lines: what it is, what the checks found, the weakest moment |
| 15 | Ledger | Script | no | Logged, posted or not. Your words become a rule line and a new test case |

Heavy Godot runs per piece: four to six launches, under about 30 minutes of one heavy slot in total, in chunks of one shot. Everything else is ffmpeg and node, seconds to a couple of minutes each.

Where you see things:
1. This plan, now.
2. The weekly slate. One minute. Optional.
3. Your music folder. Drop tracks by mood when you like. Stand-ins are used until then, and a piece cut to a stand-in is marked not for posting.
4. The finished piece, with a notice on the dashboard. You approve each of the first five (your decision 15).
5. Nothing else. Drafts stay stamped DRAFT and off the dashboard strip. If you want to peek at drafts, that is choice 3 in section 12.

## 5. Formats are rows, not pipelines

One JSON file per format in cutroom/formats/. A new format is a new file, no code.

| Row | Shape | Length | Pace and hook | Text | Sound | Stages |
|---|---|---|---|---|---|---|
| short_vertical (reels, shorts) | 1080x1920, plus a 1920x1080 cut | 12 to 30 s | Frame 0 is the hook, the line by 0.5 s, loop or a 1.2 s end card | 0 to 3 events | -14 LUFS, cut to the track | all |
| teaser_wide | 1920x1080, 2.39 letterbox allowed | 20 to 45 s | Cold open, one silence before the drop, a button at the end | 1 to 3 cards | -14 LUFS | all |
| build_story (dev log, how it was built) | Vertical or wide | 30 to 45 s vertical, 60 to 120 s wide | Best shot first, then the making, then the payoff | Up to 3 short lines | -14 LUFS, a calmer bed | all |
| gameplay_showcase | 1920x1080 | 30 to 60 s | Real play, the game camera, HUD on | 0 to 2 events | -14 LUFS, the game sound forward | all |
| feature_spotlight | Vertical or wide | 10 to 20 s | One feature, shown in the first second | 1 line | -14 LUFS | all |
| still (screenshot, key art, cover) | 3840x2160 and 2160x3840 | none | One frame | optional | none | brief, scout, finish, critic |
| trailer_wide | 1920x1080 | 60 to 90 s | Three acts, a stopdown, a button | Title cards | -14 LUFS | all. Untested |
| long_cut | 1920x1080 | 2 to 5 min | Chapters | Chapter cards | -14 LUFS | all. Untested |
| cutscene_previs | 2.39 in game | any | A shot list for an in-game scene | none | none | treatment, scout, plan, previs, animatic. Output: shot files that game/cine plays, for P3-003 and P3-009 |

A row is trusted only after one piece has passed with it. Until then it says "untested". REELS.md stays the house rulebook of Kalesh for every format. Its numbers under "What a reel is" are the short_vertical row, unchanged.

## 6. The bar, and the checks

### What makes a piece land
This is the positive half that the old plan lacked. The showrunner plans to it, and the critic scores it.
1. **Music first.** The track is picked before the plan. The structure follows the track. The biggest picture lands on the drop, within one frame.
2. **A hook in frame 0.** The strongest or strangest picture first. Something moves in the first half second. A viewer with the sound off knows the premise by 2 s.
3. **One idea.** The piece can be said in one sentence, and every shot serves it.
4. **Contrast.** Slow against fast, wide against tight, loud against silent. One beat of silence or black before the drop.
5. **Real camera craft, done in the engine.** Motion blur, depth of field, long lens compression, foreground that slides against the background, true slow motion.
6. **Life.** People, traffic or light in every frame. Never a dead world.
7. **Sound is half.** Hits on cuts, a riser into the reveal, whooshes tied to camera speed, a bed under everything, the game's own sound.
8. **Finish.** One look, shots matched, grain, text you can read on a phone.
9. **The end.** The best picture, a short end card, or a loop.

The critic answers these nine with a frame or a time on every fault, beside three reference pieces of the same format from the reference board.

### The checks, and how the 19 Nov fault is not repeated
The 19 Nov fault was checks built before the thing they check. Three rules stop it:
- **No check without a case.** Every check names the real draft it was tuned on. The first cases are the four cuts you rejected on 15 Nov, with your words beside each. The piece 1 draft is the fifth.
- **Calibrated both ways.** The four rejected cuts must fail for your reasons. The first piece you approve must pass. Your verdict on every new piece is added as a case.
- **The draft comes first.** The check tickets come after the piece 1 draft ticket and are run on it.

First round, about 20 checks in two tickets:
- Picture: length inside the format row; equal shot lengths (the slideshow rhythm); the same subject at one size in most shots; dead shots; repeated frames; subject size, margins and horizon from the scout; a dark or empty first frame; the hook line late; stills held too long or blown up; too many styled transitions.
- Text and sound: your text rules as a lint (one line, 42 characters, 3 events, never across a cut, banned words, no "AI agents"); safe areas; every layer allowed by the brief; music present and real; 80 percent of cuts within a frame of a beat unless one take; a sound bed; loudness on target; no blockout or world edge in a game shot; no street shot with nothing alive.

Thresholds live in the format row and the house rules data, never in code.

One honest limit: agents cannot hear and cannot watch in real time. They read the frame strip, the timeline view and the listen sheet. That catches rhythm, sync, loudness and dead air. It does not catch "this track does not feel right". You are the last judge of feel, and that is why the first five pieces need your yes.

## 7. The parallel plan

- **Lane.** The film lane. In the task tool its tag stays `reel` (`task.mjs next --lane reel`), so no tool change is needed.
- **Worktree.** `.worktrees/reel`. It exists. It is parked on an old branch today, so the first step is `git switch main && git pull --ff-only` there, then a new branch per task as every lane does.
- **Builder seat.** The Blender lane is paused, so the film lane takes the third seat: world, gameplay, film.
- **Heavy slots.** There are two. World and gameplay builders come first. The film lane:
  - needs no slot for most tickets (the whole core is tested on a small footage fixture, no game);
  - takes one slot only, never two;
  - holds it for one shot and releases it, so a builder's check slips in between shots;
  - starts no capture during a window run.
- **Merge check.** `npm run check:merge` runs one at a time across all three lanes, as today.
- **What the film lane may edit.** cutroom/, harness/film/, game/cine, game/data/cine, the reel_* files in game/debug, the crew agent files, harness/design/REELS.md.
- **What it may never edit.** game/world, game/render, game/ai, game/vehicles, game/missions, game/ui, game/core/save.gd, streaming, kits, bake inputs, the M01 and M02 play scripts. If a shot needs a hook the game lacks, that is a ticket for the lane that owns the code.
- **Shared files** (project.godot, scenarios.json, GAME_HOOKS.md, ARCHITECTURE.md, READ_MAP.md, package.json, the merge check area list): small appends only.
- **What it films.** Its own worktree at a main commit. Main only holds verified work, so a plate never shows a builder's half-done edit. The commit is written in the plates manifest.
- **One known cost.** The lane adds merges, so the window run comes round sooner. Proposal, not applied: count only merges that touch game/ toward the 12.

Mode line for the project rules, for the orchestrator to add with your words when you say OK:
> FILM LANE: ON (Anmol <date>: "<your words>"). A third builder runs the film lane in `.worktrees/reel` (`task.mjs next --lane reel`), plan harness/design/VIDEO_ENGINE_PLAN.md. It edits only cutroom/, harness/film/, game/cine, game/data/cine and the reel_* debug files; one heavy slot, one shot at a time, none during a window run. Production tickets (agent cutroom-showrunner) are run by the producer loop: `node harness/bin/film.mjs next <piece>`, spawn the role it names with the brief it prints, repeat until READY or SHELVED.

To unpark the tickets (they sit in phase P2X, which `next` does not hand out): move each open lane ticket to P2 with `task.mjs move <id> --phase P2`. The ids are in section 11.

## 8. One package, Kalesh as the first client

### Where it lives
Recommendation: **a folder in this repo, cutroom/, built so it can be lifted out.** Not a separate repo from day one.
- The build loop, the tickets and the merge check all live in this repo. A second repo would need its own loop.
- The project rules forbid a lane from creating remotes. A new repo is yours to create.
- Lifting it later is one command that keeps its history: `git subtree split --prefix=cutroom`. A ticket writes that command down and proves the folder works alone (the lift test).

### What keeps it clean
- cutroom/ has its own package.json and imports nothing from harness/, game/ or tools/.
- A guard test fails on any project word in it (kalesh, harness/, game/, godot, delhi). It runs from the first ticket.
- All its tests run on a built-in demo project made of generated clips. No game needed.

### What is in the package
- The crew: six agent files and the house skills, plus the vendored public skills.
- The format rows.
- The schemas: brief, plan, edit list, cue sheet, look, delivery.
- The tools: the board, beat map, assembly, sound mix, grade and finish, overlay renderer, preflight, critic packet, delivery, release, ledger and slate.
- A built-in **footage adapter**: a folder of clips becomes plates. This is how a project with real footage starts.

### The adapter, the only thing a project writes
| Part | What it answers | Kalesh |
|---|---|---|
| subjects() | What can be filmed today, and what is banned | harness/film/subjects.json from the zones, fixed views, vehicles, the playable missions |
| scout() | Stills and numbers at camera keys | The Godot scout that exists |
| capture() | Plates at previs or final level | The Godot plate renderer, play capture, slow motion, old builds, the satellite plate |
| Style pack | Fonts, text styles, logo card, looks, sound map, music folder, house rule files | Geist, your location title, the wordmark end card, the four looks, the nine sfx files, harness/assets/music, REELS.md |

Another game writes its own capture. A web app captures its screens with a browser. Real footage needs no capture at all. For hand finishing of a hero piece, the edit list exports to DaVinci Resolve, and the Resolve bridge on your machine can grade and render with you present. The unattended path never needs Resolve.

### What is Kalesh-specific today and moves behind the adapter
| Today | Why it is Kalesh's | Goes to |
|---|---|---|
| harness/cine/plates.mjs, scout.mjs, blurcheck.mjs; harness/bin/reel_lib.mjs, reel.mjs | Godot Movie Maker, the project override, zones, tiles, landmarks, the play copies | harness/film/adapter/ |
| harness/cine/blur.mjs (the shutter maths) | Generic, but only a renderer that can step sub-frames needs it | Stays with the Kalesh adapter for now. A second game that needs it is the moment to lift it |
| harness/cine/grade.mjs: the "crime" and "clean" LUTs | Kalesh's looks | Look files in harness/film/style/. The LUT maths goes to the core |
| harness/cine/audio.mjs | Its logic is generic. Its file lookup reads public/assets/audio | Logic to the core. The sound map to the style pack |
| harness/bin/motion_lib.mjs textSystem(): title at x 990, y 270, Geist | Your text rules as code | game/data/cine/text_styles.json, read by the core's overlay renderer |
| harness/motion/Reel.jsx | Location title and subtitle with the Kalesh look drawn in | Generic text and card layers in the core, styled by the pack |
| harness/cine/compose.mjs | The cache path, the key colour of your art, the art manifest | Retired. The plate path becomes the core assembly |
| director.md, editor.md | They name Kalesh, REELS.md, task.mjs and Godot | Generic crew files in the package. Their Kalesh lines go to harness/film/PROJECT_NOTES.md |
| REELS.md | Your notes | Stays as the house rulebook. The generic craft in it (lens table, shot vocabulary, cut list) moves to the package skills after piece 1 |
| game/cine and game/debug/reel_*.gd | The Godot side of capture | Stay in the game. They are the adapter's engine half |

### How you install it in a new project
Two routes. Both are written into the package README by a ticket.
1. **Copy install, works today.** In the new project: `node <path>/cutroom/bin/cutroom.mjs install --project .` It copies the crew to .claude/agents and the skills to .claude/skills, writes a starter config for the footage adapter and prints the next command.
2. **Plugin, once cutroom has its own repo.** `claude plugin marketplace add <you>/cutroom`, then `claude plugin install cutroom@cutroom --scope project`. The folder already carries the plugin manifest, and its bin folder puts the `cutroom` command on the path.
Then: point the config at a folder of clips, or write an adapter, and run `cutroom new <id> --format short_vertical` and `cutroom next <id>`.

One licence note: the title renderer uses Remotion first. Remotion is free for individuals and companies of up to 3 people, and paid above that. It sits behind one interface, so it can be swapped for a plain browser renderer.

## 9. The first three pieces

Chosen from what the game can honestly show today: one finished street (the Red Fort crossing and the Chandni Chowk mouth) with people and traffic by day and night, the auto, the police jeep, missions M01 and M02 playable with the new HUD, and a grey city from the air. Three formats, three moods, three structures. Combat and police pursuit are not in any of them. They join when they exist.

**Piece 1. Satellite to street, in one move.** short_vertical, 13 to 15 s, golden hour.
Opens on a sharp real satellite image of the Red Fort crossing with the line on screen. The camera falls. At about 100 m the photo becomes the game, where the street fills a vertical frame edge to edge, so no grey ground shows. The fall is timed to the track: the street arrives on the drop, and the market's sound arrives half a second before the picture. Then low and fast through the traffic and the people, and out on your wordmark. Why first: it is the claim nobody else can make, it needs no new game system, and it was your approved first reel.

**Piece 2. One street through its history.** build_story, vertical, 30 to 40 s, bright day.
The same camera move down the street, rendered in four or five old builds and in today's, cut on the beat so the street fills in: today's best shot first, then the satellite, the grey blockout from the air shown honestly as work in progress, the measured road drawing itself, the first buildings, the shop fronts, the people and traffic, and today again at golden hour. Why second: it needs no new system either (old-build plates exist), so it reaches you a day or two after piece 1. It is the "how it was built" piece, in a form only a game made this way can show.

**Piece 3. The night shift.** teaser_wide, 20 to 30 s, 2.39 letterbox, night, the dark look.
One night of the auto driver's life, in pictures. A quiet open at the lit stand. The meter goes down, the fare gets in (M01). The street at night from the moving auto. A dark car on the tail. One beat of silence. On the drop, the police jeep's lights and the chase (M02), with one true slow motion moment. Smash to black. The wordmark. Why third: it needs three new systems (the follow camera, slow motion, play capture), so it takes longer. It is a teaser beat, not the launch teaser. That one stays yours, as you said on 2 Dec, and this engine is the tool you would run for it.

Each piece is cut to a stand-in track and marked not for posting until your track is in the folder.

## 10. Skills

### Already on this machine (user level)
| Skill | Source and licence | Used by |
|---|---|---|
| cinematic-shot-direction, lighting-direction | calesthio/generative-media-skills, MIT | DP |
| storyboard-previsualization | same | Showrunner |
| editing-montage | same | Editor |
| color-grading-finishing | same | Finisher |
| resolve-ai-editing, with the Resolve bridge | local | Only the optional hand finish in Resolve |
| gsap-* | GSAP official | Finisher, for motion in title cards |
| camera-systems (in the repo's .claude/skills) | gamedev-skills, in skills-lock.json | DP, for the follow camera |

These five film skills are long (24 to 31 KB each) and written for AI-generated video, not game capture. They are good background. They are not enough on their own.

### Public, recommended (a ticket reads each file for safety, then copies it into the package with its licence)
| Skill | Source and licence | What it adds |
|---|---|---|
| game-trailer-production, social-short-production | calesthio/generative-media-skills, MIT, 278 stars | Timed trailer structures for 15, 30 and 60 to 90 s cuts. Platform notes for vertical |
| sound-design-foley, title-kinetic-typography | same | The sound and title vocabulary the local set lacks |

### Public, used as sources for our own short skills, not installed
| Source | Licence | What we take, with credit |
|---|---|---|
| HeyGen hyperframes: vertical.md, sound.md, motion.md | Apache-2.0 | Safe zone numbers, sound levels, title timings. Not installed: its skills send a usage beacon and push a sign-in |
| video-shotcraft: music-beat-sync.md, final-review.md | Apache-2.0 | The beat method: fit a grid, check half and double tempo, keep the biggest hits for the strongest beats, re-measure after render |
| Derek Lieu's game trailer writing (derek-lieu.com) | Reading only, paraphrased and cited | The line of rising action, the cold open, the stopdown, sound editing, capture for the back seats, title cards |

### Looked at and left out
| What | Why |
|---|---|
| remotion-dev/skills | Official and good, but the skills repo has no licence file, so it is not copied into the package. Anyone can add it with one command |
| ffmpeg-skill (kajisho5), MIT | Covers a lot, but its star count is hard to believe for a three-month repo, it is Python, and it tells the agent never to run ffmpeg directly. We have our own ffmpeg code |
| davinci-resolve-mcp | The Resolve bridge here already covers it |
| OpenMontage | AGPL |
| video-use | Needs a paid key and uploads audio |
| anthropics/skills | Nothing for video. Its skill-creator method is how the house skills get their test cases |

### House skills, written for this pipeline (two tickets)
Six short skills, under 6 KB each, with numbers a maker can act on and three test cases each: trailer-structure, beat-sync, vertical-hooks, sound-pass, grade-game-footage, titles. These carry the craft. A project's house rules win where they are stricter.

## 11. The tickets

All sit in phase P2X with lane tag `reel`. None is started. Order is top to bottom.

**Stage 1: to the first piece in your hands (24)**
| # | Id | Ticket | Agent | Godot |
|---|---|---|---|---|
| 1 | P2X-001 | Cutroom package skeleton: config, adapter contract, schemas | builder | no |
| 2 | P2X-002 | Footage adapter: a folder of clips as plates, with the demo project | builder | no |
| 3 | P2X-003 | Format presets as data rows, with the piece brief | builder | no |
| 4 | P2X-004 | The piece board: stages, next step, role briefs | builder | no |
| 5 | P2X-005 | Stand-in music by mood, with the owner's track folder | builder | no |
| 6 | P2-493 | Beat map: the grid, the sections and the drop of a track, with a picture of it | builder | no |
| 7 | P2X-006 | Assembly: a frame-exact conform of plates from the edit list | builder | no |
| 8 | P2-494 | Sound mix from a cue sheet | builder | no |
| 9 | P2X-007 | Grade and film finish from a look file | builder | no |
| 10 | P2X-008 | Overlay renderer: text events and logo cards as clips with alpha | builder | no |
| 11 | P2-492 | Kalesh style pack: text styles, the wordmark end card, safe areas | builder | one plate |
| 12 | P2X-009 | Kalesh capture adapter: scout and plates behind the contract | builder | yes |
| 13 | P2X-010 | Satellite plate: a sharp aligned satellite image of a world rectangle | builder | one still |
| 14 | P2X-011 | House skills, picture side | planner | no |
| 15 | P2X-012 | House skills, finish side | planner | no |
| 16 | P2X-013 | Crew agent files: showrunner, DP, editor, sound designer, finisher | planner | no |
| 17 | P2X-014 | Piece 1, draft: satellite to street in one move | the crew | yes |
| 18 | P2-497 | Preflight, picture: the measurable basics, each with a real case | builder | no |
| 19 | P2-498 | Preflight, text and sound | builder | no |
| 20 | P2-496 | Reference board | builder | no |
| 21 | P2-499 | Critic: the packet, the agent file and its exam on real cuts | builder | no |
| 22 | P2-491 | Delivery from the format row: masters, cover, caption, sync note | builder | no |
| 23 | P2-500 | Release: the ready folder, the notice, the owner's words kept as a case | builder | no |
| 24 | P2X-015 | Piece 1 to the owner: the fix round, release, his words recorded | the crew | pickups |

**Stage 2: pieces 2 and 3, and the reuse proof (10)**
| # | Id | Ticket | Agent | Godot |
|---|---|---|---|---|
| 25 | P2-502 | Kalesh subjects list: what can be filmed today, with the bans | builder | no |
| 26 | P2X-016 | Piece 2: a build story, one street through its history | the crew | yes |
| 27 | P2X-017 | Public skills, vendored after a safety read | builder | no |
| 28 | P2X-018 | Install: crew and skills into any project, with the plugin manifest | builder | no |
| 29 | P2X-019 | Lift test: the package alone makes a cut from footage | builder | no |
| 30 | P2-504 | Cine follow mode: shot keys that ride a moving vehicle or person | builder | yes |
| 31 | P2X-020 | In-engine slow motion: a shot's sim rate, with ramps | builder | yes |
| 32 | P2X-021 | Play capture: film a play script with a cine camera or the play camera | builder | yes |
| 33 | P2X-022 | Piece 3: a wide teaser beat, the night shift | the crew | yes |
| 34 | P2-507 | Ledger with the weekly slate | builder | no |

**Later (3)**
| # | Id | Ticket | Note |
|---|---|---|---|
| 35 | P2X-023 | Rulebook split: craft to the package skills, house rules stay in REELS.md | After piece 1. Priority 4 |
| 36 | P2-503 | Kalesh looks in the running game | Needed by the cutscene camera work (P3-009). Priority 4 |
| 37 | P2X-024 | Edit list export for DaVinci Resolve | Stretch. Priority 5 |

Skipped, replaced by the crew's production tickets: P2-495 (by P2X-014), P2-501 (by P2X-015), P2-505 (by P2X-022), P2-506 (by P2X-016).
Rewritten in place, ids kept because rule rows and cutscene tickets point at them: P2-491, P2-492, P2-493, P2-494, P2-496, P2-497, P2-498, P2-499, P2-500, P2-502, P2-503, P2-504, P2-507.

## 12. Time, and what I need from you

### Honest time
- Stage 1 is 24 tickets in one lane, one after the other. In November this lane closed 6 tickets in 10 hours. With three lanes sharing the merge check and the heavy slots, I count 5 to 7 a day.
- **A stamped draft of piece 1 exists after about 3 days.**
- **Piece 1 in your hands: 4 to 6 days after your OK. 3 at best.**
- Piece 2: 1 to 2 days after piece 1.
- The package proven to work alone in another folder: about 1 day after piece 2.
- Piece 3: about 3 more days.
- All of it: about 10 to 12 days.
- What can slip it: a ticket that fails once comes back once. Play capture is the riskiest ticket (a play script under a 240 fps render). If it fails twice, piece 3 falls back to camera-only shots of the missions' places and still ships.

### What this plan does not promise
- That every piece is a banger. It promises that basics never reach you, that every piece has one idea, a hook, a structure built on the music, real sound design and a finish, and that every note of yours becomes a rule and a test case.
- More than the game can show. Today that is one finished street and a grey city. The pieces are designed around that on purpose.

### Your choices (each has a default, nothing waits)
1. **The name.** Default: cutroom. Say another and it is a find and replace.
2. **Fable for the showrunner and the critic on trailer-class pieces.** Default: no, Opus, by your 18 Nov rule.
3. **Peek at stamped drafts before the checks pass.** Default: no, by your own rule from the audit.
4. **Piece order.** Default: 1, 2, 3 as above.
5. **Your tracks.** Not a choice, a request: two or three tracks per mood in harness/assets/music/ whenever you can. Until then, stand-ins.

Say OK, or change any line. Then the orchestrator adds the mode line, moves the tickets to P2, and the lane starts.
