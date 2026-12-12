# Kalesh reels: the rulebook

The one rulebook for the marketing reels (P2-486, from the reel audit of 2026-11-15 and replan RP-109). The film crew (showrunner, DP, editor, sound designer, finisher), the critic and the preflight read this file; harness/film/PROJECT_NOTES.md holds the crew's other Kalesh lines. It holds only what is true today. The reasons and the history live in harness/state/decisions.md and decisions_archive.md.

## How this file is kept
- One place: every reel rule lives in this file and as a row of harness/data/rules.json (scope reel). CINEMATOGRAPHY.md is only a pointer here.
- A new owner note replaces the old line; it never sits beside it. The old line and its date go to decisions.md, with the owner's words.
- A rule that can be measured gets a check in the preflight (P2-497, P2-498); its row in rules.json names the check.

## What a reel is
- A small movie clip that markets Kalesh: vertical 9:16 at 1080x1920 for Reels and Shorts, and a 16:9 cut at 1920x1080 for Twitter.
- The voice is a creative person who shows his own work cinematically. Every reel is shot and cut like film; the personal feel comes from the story of the process and honest before views, never from rough footage. Text only, no voiceover. On-screen text and captions are in English.
- One subject per reel, and only that subject. A place reel shows the place, a feature reel the feature; characters, cash, the poster and the villain belong only in story and trailer reels.
- Length 12 to 30 s. A one take reel is often 12 to 15 s; a showcase or process reel is usually 20 to 30 s.
- Work in progress may be shown (before and after, process), framed as such. Real satellite and photos may be used; their sources go in the caption credits.
- The owner posts. The reel lane prepares the video in 9:16 and 16:9, a cover (subject and line inside the middle 1080x1440), a caption with credits and a sync note (track and the start time to pick in the app).
- Reels and captions never say the game is built with AI agents, until the owner says otherwise (owner decision 9, 2026-11-15).

## Roles
| Role | Who | Owns | Never does |
|---|---|---|---|
| Owner | Anmol | The weekly slate tick, the track, the one line, the final yes | Catch basics |
| Producer | Orchestrator | Picks the slot from the slate, the ledger and what merged; runs the board (`node harness/bin/film.mjs next <piece>`), spawns the role it names with its brief, runs the scout and capture commands | Create or judge the reel |
| Showrunner | Agent (cutroom-showrunner) | The brief: the idea in one sentence, the hook, the structure on the track, what lands on the drop, the five lines; the fix list after a critic fail | Design shots, cuts or score |
| DP | Agent (cutroom-dp) | The line through the reel and the shots, chosen from scout stills and measured framing | Plan from coordinates alone, or score |
| Editor | Agent (cutroom-editor) | The animatic, then the cut to the track's beat map, with the brief's text placed; picture only | Add text or sound outside the brief, or score |
| Sound designer | Agent (cutroom-sound) | The cue sheet: music edit, bed, stems, hits, the riser, the one silence | Change the picture |
| Finisher | Agent (cutroom-finisher) | One look and trims, the titles, the end card, the masters, cover, caption with credits and sync note | Change the cut |
| Preflight | Script (harness/bin/reelcheck.mjs) | Every rule that can be measured | Give opinions |
| Critic | Separate agent (reel-critic.md, P2-499); sees only the cut, the brief, the never list and the reference board | Pass or fail with reasons against the owner's words | Pass a reel because the makers tried |
- Makers never score. The showrunner, DP, editor, sound designer and finisher check their own work before handing it on, but a maker's check is never a verdict: only the preflight, the critic and the owner pass a reel.

## The ten steps
1. Slate: once a week, three one-line ideas with format and mood, from the ideas list, the reel-ready places and the ledger. The owner ticks or swaps; the defaults are used if he does not.
2. Brief: harness/reels/<id>/brief.json: subject, format, mood, length, the one line, track, allowed asset kinds, platforms.
3. Scout: a still at every camera key in 9:16 and 16:9, with numbers: subject height and margins, what moves in frame, whether the world edge shows.
4. Plan: the DP fixes the plan from the scout stills. Gate G1 is the plan lint.
5. Plates: rendered with motion blur at the delivery frame rate.
6. Edit: the editor cuts to the beat map of the track, picture and the text from the brief only; the sound designer then writes the cue sheet and the finisher the grade, titles and delivery.
7. Preflight (G2): a script; any hard fail goes back to the maker with the number.
8. Critic (G3): one pass, a written verdict, saved in harness/reels/<id>/critic.json.
9. Owner (G4): the reel, the cover, the caption with credits, the sync note and a three-line report (what it is, what the checks found, the weakest moment). The owner approves each of the first five reels.
10. Ledger: every reel is logged in harness/reels/reels_log.json, posted or not; the post numbers are added later.
- No reel reaches the owner before the preflight and the critic pass. Drafts carry a DRAFT stamp and stay out of the ready folder (harness/reports/reels/<id>/ready/) and off the dashboard live strip.

## Cadence
- Three reels a week from the weekly slate (owner decision 4). Off until the owner approves one reel. Daily only when at least five places are reel-ready and the city has people and traffic.
- A reel is ready before 11:00 or 19:00 India time (the owner posts 11:00 to 12:00 or 19:00 to 20:00). If a merge that makes it clearly better is under about 30 minutes away, wait for it.

## Never (the owner's rejections)
| Never | The owner's reason |
|---|---|
| Too zoomed in, crammed landmarks, many transitions, a blurry satellite image | Sample 1, 2026-11-15 |
| Slogans and taglines such as "Real Delhi. Rebuilt." | Looks AI-written |
| Colour blocks, two-colour words, rounded pills, big "NOW" words | Cartoony, kiddish, not a modern way to caption |
| A numbered editorial lower third | "Looks bad" |
| "A city built by one person" or any line under the title | He says it in the caption if needed |
| A dark patch behind the title, or any shadow on text | Looks like a problem, looks weird |
| Text typed on letter by letter | Show it directly |
| A still image with a slow zoom standing in for game footage | "An image with a slideshow" |
| A set of angles of one subject at equal length | "One angle, another angle, before, after", a slideshow |
| Bright retro posters and wordmarks | Too bright for a game with murder and shooting |
| Poster characters or cutouts over game footage; white outlines or fringes on any cutout | Irrelevant to the subject, sticker look |
| Every reel before and after, or every reel dark | "I hope our reel engine won't confuse it and make everything same" |
| Qawwali, shehnai or plain dhol as the default music | He wants modern Indian sound |

## Shot rules
- One sentence in the plan states the line through the reel (for example "from satellite, down to the road, to the market"). A plan with no line, or one that is a set of angles of one subject, is refused.
- One continuous take is allowed and preferred over a set of angles. There is no cap on shot length; shot lengths vary with the music, and a cut where all shots are within 15 percent of each other in length fails unless it is one take.
- The plan names the first frame on purpose: bright, the subject readable, and the brief's hook line on screen by 0.5 s.
- Place subjects fill 30 to 55 percent of the frame height, no closer than 6 percent to an edge, horizon level (under 1 degree of tilt). Places use wide lenses (18 to 28 mm, vertical fov about 70 to 90 degrees) with sky and ground around them; tight shots only as a short cutaway.
- Every move has a motive: follow a subject, reveal, match the beat, or carry the eye into the next shot.
- Depth: something in the foreground (a lamp post, leaves, a railing, traffic) moves against the background.
- In a reel of several shots, mix shot sizes: never three of one size in a row, and never the same subject at a similar size in more than half the shots.
- Every game shot is a real camera move in the running game with traffic, people, trees and light alive. A game shot with neither real camera travel nor anything moving is dead: never held over 1.5 s, and never more than one.
- No playback under 1x and no digital zoom creep on game plates. A slower shot is rendered slower in the game.
- Stills only for real photos, satellite images and drawings, each with a designed move, never held over about two beats, never shown above its native size. Satellite images are sharp: Esri or Google at zoom 18 to 19, at least 1080 px wide for the shown area, a push of 5 to 10 percent at most, never a crop of a side-by-side sheet.
- Real vs game: the satellite or photo is aligned with the game view, pixel for pixel for top views.
- Light is the mood: golden hour, blue hour, night with lit windows, dawn haze, or plain bright day for simple progress reels. Avoid flat midday unless the idea needs it.
- Orbits only around a strong subject and only partial (45 to 90 degrees), never a full slow circle.
- Never a camera inside geometry, never the HUD or a debug overlay, never a toy-like prop in frame, never ground beyond the built tiles or a blockout zone (except in map and process stories).
- Film only reel-ready places, lights and angles (harness/data/reel_ready.json, P2-502). Until a place has people, traffic and life, lean on reels where emptiness is not the subject: satellite to game, drawings to game, the map tools, close details, night streets. Promise in captions only what the build shows.
- Scout every key in both shapes: a path that works in 9:16 is checked again in 16:9.
- Plates: Movie Maker renders 8 sub-frames per delivered frame and blends them with a half-open shutter to 30 fps, HUD hidden, fixed seeds; the game's own sound is kept as a stem.
- Old builds are kept (harness/reports/play/<sha>) so a before shot renders the same camera path in an older version.

## Edit rules
- Most cuts are clean hard cuts on the beat or on motion. Each cut is chosen for a reason; J cuts, L cuts and match cuts (shape, direction, colour) are the quiet tools and are welcome.
- Pace is picked per reel (owner 2026-11-15: "pace can vary, slow or fast, my call"): slower for mood and world reels; fast-cut and snappy for real vs game and tech reels.
- Styled transitions (a whip, a punch-in and punch-out, an impact frame, a flash or wipe on a real vs game beat) are seasoning: at most 2 in 25 s, each with a reason.
- Motion carries across a cut (direction, speed, shape); a cut never lands on a still frame. A montage of 0.3 to 0.6 s shots is a deliberate run on the beat, never the whole reel.
- At least 80 percent of cuts land within one frame of a beat of the track's beat map, unless the reel is one take.
- Hold the big shot, snap through small ones, and end on the strongest picture, never the dimmest.
- Every element on screen serves the reel's subject. The DP and the editor ask of every layer: why is this here, for this subject? If there is no answer, cut it. Never a cutout of a landmark over the same landmark.
- Cutouts have clean mattes (despill, choke 1 to 2 px, soft edge) and no outline, border or shadow, or they are not used.
- Poster art appears only as a cover or end card, never over game footage (owner decision 7). Story reels use the in-game characters. No collage reels until the art pieces are 2048 px or taller (owner decision 12).
- One path makes a reel: reel.mjs renders plates and scout stills only; motion.mjs makes the cut, the cover and the caption.

## Text rules
- Very little text, written like a person would say it, often none. At most one short line on screen at a time, at most 42 characters, at most three text events per reel, and never text across a cut.
- The one line is written like a film title or a trailer line, not a status update: 1 to 5 words that name the place or the feeling, never the work. Examples of the register: "Rajpath. After dark." / "Purani Dilli never sleeps." / "This city keeps score." Hindi or Hinglish is fine when it hits harder.
- Banned in any line: "I built", "I rebuilt", "my game", "devlog", "update", "progress", "check out", "made with", exclamation marks, emoji, questions to the viewer, anything that explains instead of evokes.
- The showrunner writes five lines, the text lint drops the banned ones, the critic keeps three, the owner picks one; drafts use the first of the three.
- Every text appears whole (a cut or a 4 to 6 frame fade), holds 2 to 3 s, then cuts out. No shadow, no box behind a title, no dark patch; when needed, a gentle full-width darkening of the top third of the frame (at most about 35 percent).
- The location title sits top right, right aligned: line 1 the place in Geist SemiBold 30 px, line 2 the area in Geist Medium, line 3 an optional data line (city, time or coordinates) in Geist Mono, lines 2 and 3 at 26 px, all near white, right edge at x 990, top at y 270 on a 1080x1920 frame.
- Subtitles: one short line in Geist Medium 34 px, white or yellow, in a plain translucent black box with square corners, centred, its bottom edge above y 1440.
- Safe area on 1080x1920: nothing important in the top 230 px, the bottom 480 px, or the right 140 px from y 900 down. The same holds for art and faces. The safe rectangles per platform and the text sizes live in game/data/cine/text_styles.json (P2-492); sizes are judged on a phone-size preview (390 px wide), not on a monitor.
- Fonts: Geist for all text. The KALESH name is never typed in a font: the end card is the owner's wordmark as uploaded (public/assets/keyart/keyart_kalesh_wordmark.webp) on a clean dark field for about 1.2 s (owner decision 8).

## Sound rules
- Music is modern Indian sound matched to the mood: gritty thriller scores in the Mirzapur style, Delhi rap and desi hip-hop, Punjabi beats, Delhi pop, high-beat Bollywood, slow hip-hop for calm reels, dhol where it fits. Classical (shehnai, qawwali) only now and then, never the default.
- The owner puts tracks in one folder by mood (harness/assets/music/<mood>/); every reel is cut to the beat map of its own track. Until his track arrives, a licence-free stand-in is used and the reel is marked not for posting.
- Instagram may use the same track as an in-app sound, set from the sync note. Twitter versions bake music in only when the track's rights allow it, else they post without music (owner decision 13).
- Every reel has a sound bed under the music: city ambience, wind at height for drone shots, birds at golden hour, crickets at night, and the game's own sound stem.
- Spot effects on picture: an engine or auto pass-by when a vehicle crosses frame, a whoosh on a whip, a riser into a big reveal, an impact on the end card. They come from the sfx_reel_* files; a shot with no file plays without it.
- Mix: music on top, ambience low, spot effects punchy, ambience ducked under the impact. Loudness -14 LUFS integrated, true peak under -1 dBTP. A placeholder bed fails.

## Formats and moods
- Formats: showcase (one place or one light, purely cinematic), detail (close details, then a zoom-out reveal or a fly-through), process (the best shot first, then the sketch, the research, how it came together, the payoff), before and after (the best shot now, the same path in an old build, now again), comparison (real or satellite vs game, snappy), depth (drawings, measured roads, flyover and tunnel models, area studies), behind the scenes (the tools, the map inspector), feature (a new thing in the game), story (characters, missions, night), and video postcards later.
- The showrunner picks the format from what was built; the engine has no default format, mood or grade.
- Never the same format two reels in a row. Before and after at most one reel in four (owner 2026-11-15: "not everything will be before and after").
- Moods: day, golden, night, dark. The dark crime-thriller look is for the poster and the story and trailer reels; most progress reels are simple and bright (owner 2026-11-15: "the dark poster does not mean everything will be dark"). Rough mix: half simple daytime progress, a quarter cinematic showcase, a quarter dark story. Never a third dark reel in a row.
- A place is not used again within the last four place reels, and a cover is never close to one of the last ten covers.
- Video postcards (later): a near-still, framed view of a big place at its best light where small things move (pigeons, people, a flag, traffic, haze, lamps coming on), 6 to 10 s, loopable. Only once the place has birds, people, good cars and the waving flag.

## Shot vocabulary
- Drone: rise, descent, top-down spin, fly-through (gates, arches, between buildings), reveal over a wall or trees.
- Dolly push-in and pull-out; a dolly zoom on a landmark. Crane up from street level to skyline.
- Tracking: low beside traffic, bumper cam just above the road, side tracking along shopfronts (follow mode, P2-504).
- Parallax slide through foreground (trees, pillars, wires); rack focus from a near detail to a landmark.
- Time-lapse: shadows sweeping, day to night with lamps coming on.
- Real vs game: a satellite or photo aligned with the game view, cut on the beat; a dive from satellite down to street level.
- Depth: technical drawings drawn on line by line, labels popping in, then a cut to the game view they made.
- Lenses (vertical full frame equivalent): 14 to 20 mm for drones, grand wides and flyovers; 24 to 35 mm for streets and tracking; 50 to 85 mm for details and traffic compressed against a monument; 135 mm or more for heat-haze compression down a long avenue.
- Cuts the editor knows: hard, J, L, match, smash, punch-in and punch-out, whip, invisible (behind something passing the lens), jump, cutaway, impact frame, hold and release, montage.

## The shot file
- The shot schema is game/cine/shot.gd (P2-487): one schema for reels, cutscenes, mission intros and photo mode. Until it lands, the storyboard format below is what harness/bin/reel_lib.mjs validates.
- Storyboard (harness/reels/<id>/plan.json): date, idea, the line, hook, bpm, music_mood, caption, credits, and shots, each with id, place, time_of_day, duration_s, keys (t, pos, look, fov, roll, focus_m), ease, motion, dof (on, focus_m, aperture), image (a real photo or satellite path, or null), cut_in, text and why.
- Per shot "sfx": [ { "id", "at_s", "gain_db" } ] and a reel-level "ambience" id.
- Per shot "audio_lead_s" (J cut, sound before picture) and "audio_tail_s" (L cut, sound after picture); a reel-level "style".

## Module boundary
- game/cine: runtime, ships in the game, no debug dependency: the shot schema, the camera path maths, the shot player, the framing probe, follow anchors, grade presets (game/data/cine/grades.json) and text styles (game/data/cine/text_styles.json). Used by the reel rig, cutscenes (P3-003), the camera toolkit (P3-009), mission intros and photo mode.
- harness/cine: offline production: plates with motion blur and the game sound stem, the scout, the composition in harness/motion, grading by the same presets, audio layers, beat maps. reel.mjs and motion.mjs are thin CLIs over it.
- The reel layer: the brief, the tracked sources in harness/reels/<id>/, the preflight, the reel critic, the release, the ledger and the slate. Only this layer knows platform rules.

## Ideas list
- Satellite to street at the Red Fort crossing, in one move (piece 1, P2X-014 and P2X-015).
- One street through its history: the same camera move in old builds and today (piece 2, a build story, P2X-016).
- The night shift: the auto, the fare, the dark car, the police jeep (piece 3, a wide teaser beat, P2X-022).
- The Bichhoo in Chandni Chowk traffic (a feature piece; needs follow mode, P2-504).
- How a Delhi road is rebuilt from satellite: the width table and lane model drawing on.
- India Gate first sight down Kartavya Path, once its lawns have life.
- Real vs game: CP Middle Circle satellite to game.
- How a flyover is modelled: lanes, ramps, gores.
- Golden hour to night on a Chandni Chowk street.

## Scope and the plan under review (owner 2026-12-11)
- The engine is not only for reels (owner 2026-12-11: "Also it wont be just about reels, it can do any format man"). A format (vertical short, wide teaser, build story, gameplay showcase, feature spotlight, still, long cut, cutscene previs) is a data row. This file is the Kalesh house rulebook for pieces of every format; the numbers under "What a reel is" are the short vertical row. The rows are files in cutroom/formats/ (P2X-003): the short vertical row is cutroom/formats/short_vertical.json, and a change to the numbers under "What a reel is" is made in both.
- The engine is built to be used in other projects too (owner 2026-12-11: "i hope this video engine is built in a way that i can use it in other projects as well not just by this kalesh project"): a standalone package with Kalesh as its first client, behind an adapter.
- The plan is harness/design/VIDEO_ENGINE_PLAN.md (replan RP-199). The lane stays parked until the owner OKs it. Until its tickets land, the sections Roles, The ten steps, The shot file and Module boundary describe what exists today. Each ticket updates its own lines when it lands, and P2X-023 does the final split of this file into house rules here and craft in the package skills.
