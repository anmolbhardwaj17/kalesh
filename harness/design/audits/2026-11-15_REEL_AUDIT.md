# Kalesh reels: brutal audit (P2-120)

Date: 2026-11-15. Scope: the reel system only, as merged in PR 103. Written for Anmol. I had no part in building it.

How I checked: I read all 55 of your messages, both rulebooks, both agent briefs, every line of the pipeline code, all seven storyboards and three edit files, and the render reports. I read the contact sheets and full frames of every output, and I measured the videos frame by frame. I did not hear the audio or watch the clips play in real time, so anything about how the sound feels is from the code and the files, not from listening.

## Summary (10 lines)

1. The engine runs. The reels do not work. As something you would post, I score the current sample 3 out of 10 (its builder said 6), the test reel 3 (it was given 5), and the collage version 2.
2. The process you were promised (director plans, editor cuts, review, then you) has never run end to end. The "finished" sample was put together by a builder from the same five India Gate shots as the reel you called a slideshow. The editor agent has never run once.
3. It is still a slideshow in structure: five angles of one empty monument, each exactly 2.5 seconds, hard cuts, two shots that barely move, and the last third is a dim top view under a tiny title.
4. Nothing checks what you care about. The "slideshow detector" gives your rejected slideshow and the new sample about the same score. Relevance, sticker edges, framing, text and sameness are rules in documents, with no check behind any of them.
5. The director writes camera positions as numbers without seeing the frame, judges motion from still pictures, then scores its own work. India Gate fills about 13 to 25 percent of the frame height for most of the first 7 seconds. The written rule says a third to a half.
6. Sound is missing. No music track exists yet, the placeholder is a synth pulse, and the new engine dropped the ambience, effects and J and L cuts that the old one had.
7. The game footage is the ceiling: no people, no traffic, a flat cream monument, a grey world edge in the aerial, 60 fps with no motion blur, and fake slow motion (44 percent repeated frames in one shot).
8. The rulebooks contradict themselves, two engines carry two different text styles, the title card ignores your wordmark, and no storyboard, edit or feedback file is saved in git.
9. Daily is not supportable yet: one place is reel-ready, there is no record of what was posted, and no schedule exists. Three a week from a slate you approve once a week is realistic.
10. The path to a first reel you would post: one rulebook, a real brief, scout stills with measured framing before any render, one continuous satellite to street shot in place of five angles, your track with a beat map, a preflight that fails the three reels you rejected, an independent critic, then you.

---

## A. What you want (the brief, in your terms)

**What a Kalesh reel is.** A small movie clip, 20 to 30 seconds, vertical, made by a creative person who shows his own work cinematically. First person ("I"), text only, no voice. It should look like a good cinematographer and a good editor thought about it. Polished does not mean impersonal: "maybe I am a creative person like that, who shows things that way."

**What it is about.** One thing per reel, and only that thing. A place reel shows the place. A feature reel shows the feature. Characters, cash, the poster and the villain belong in story and trailer reels, "somewhere else, but not here."

**Formats, mixed, never the same every day.** Showcase of a place or a light. Detail shots then a zoom out, or a fly-through. Process: the best shot of today first, then the sketch, the research, how it came together, then the payoff. Before and after, at most about one in four. Real or satellite versus game, snappy. Depth reels: drawings, flyovers, tunnels, area analysis, so people see depth and not only breadth. A proper behind the scenes now and then. Video postcards later, once there are birds, people and good cars.

**Mood.** Not everything dark. The dark crime look is for the poster and the story reels. Many reels are simple daytime progress.

**Camera.** Moving, wide enough to breathe, unique angles people will appreciate, drone shots for overviews. Never crammed, never "too zoomed in", never a monument chopped by the frame. Every game shot is a real camera move in a living world.

**Edit.** Good cuts chosen by someone who knows them (J cuts, a push in then straight to a wide pulling out). Few transitions. Fast-cut for comparisons, slower for mood: pace is your call per reel. Never "four slides left and right, and someone is just waiting."

**Text.** Very little, human, never slogans. One short line at most. A small location title top right, appearing whole, inside the Reels safe area. Subtitles in a plain translucent box, white or yellow. No shadow, no dark blob behind text, no rounded pills, no colour blocks, no typed-on letters, no "by one person" under the title. The KALESH title should be your wordmark, dark and distressed, not bright retro.

**Sound.** Indian, modern, matched to mood: Mirzapur-style score, Delhi rap, desi hip-hop, Punjabi, Delhi pop, high-beat Bollywood. Not qawwali, shehnai and "boring dhol" by default. You find the tracks. Wind, engines and city sound under the picture until the game has real audio.

**Quality.** Sharp everywhere. No blurry satellite, no low resolution frames, nothing floating, no white outlines.

**How it runs.** A standing system you do not have to brief every day. A list of ideas, a reel whenever a day has something good, ready before 11 am or 7 pm India time, vertical for Instagram and horizontal for Twitter. Basics are caught before you see anything: "I don't know why the audit system is not finding these things out." You are happy to be argued with when there is a real reason.

**What you rejected, and why.**

| You rejected | Your reason |
|---|---|
| Sample 1 | Too zoomed in, too many transitions, India Gate crammed, satellite blurry |
| "Real Delhi. Rebuilt." and similar | Looks AI-written |
| Type samples with colour blocks, two-colour words, pills, big "NOW" | Cartoony, kiddish, not a modern way to show captions |
| Numbered editorial lower third | "Looks bad" |
| "A city built by one person" under the title | You will say it in the caption if needed |
| Soft dark patch behind the title, drop shadow on text | Looks like a problem, looks weird |
| Typed-on location text | Show it directly |
| Stills with a slow zoom | "An image with a slideshow" |
| The test reel | Shots fine, edit a slideshow: one angle, another angle, before, after |
| Bright retro poster and wordmark | Too bright for a game with murder and shooting |
| Character cutouts on the India Gate reel | Irrelevant to the subject, and white outlines |
| Everything before and after, everything dark | "I hope our reel engine won't confuse it and make everything same" |

---

## B. Findings

Top eight by impact: R1, R8, R5, R14, R19, R21, R25, R4.

Each finding has a verdict (works, risky, will not work), the evidence, why it matters, what an AI-made pipeline will get wrong every time unless stopped, and a fix or "cut it".

### Direction

**R1. The designed process has never run. The sample was made outside it.**
- Verdict: will not work.
- Evidence: `2026-11-15-motion/storyboard.json` has the idea "plates only", no hook, no caption, no references and no reasons, and its five shots use the same camera coordinates as the test reel (kp_hook, ig_today, kp_aerial, ig_arch, ig_top). The journal shows the director ran once (the test reel) and the editor agent never ran: `edit.json` was written by the P2-119 builder. No director review is saved anywhere.
- Why it matters: you were told the slideshow was "the editor's miss" and that a director plus editor redo would follow. What you got is the same five shots with the stills removed. The fix addressed the tool, not the judgement.
- What AI will get wrong: when asked to prove an engine, a builder reuses the nearest footage and calls the demo the product. It will then be scored as a reel.
- Fix: a sample only counts when it went through the full chain with saved outputs at each step (brief, scout stills, plan, edit, preflight report, critic report). Anything else is labelled "machinery test" and never shown to you as a reel.

**R2. There is no brief, so nothing can be relevant or varied on purpose.**
- Verdict: will not work.
- Evidence: neither `storyboard.json` nor `edit.json` has fields for subject, format, mood or what is allowed on screen. `edit.json` has only a free text "idea". REELS.md says "the engine has no default format", which is true and also means the format is whatever the agent felt like.
- Why it matters: your two biggest worries (irrelevant elements, every reel the same) are both questions about the brief. Without one written down, they cannot be checked by a machine or by a person.
- What AI will get wrong: it fills every reel with every asset it has been given. You uploaded nine cutouts, so nine cutouts appeared.
- Fix: one small `brief.json` per reel written before anything else: subject, format (from your list), mood, length, the one line of text, the track, and an allow list of asset kinds. Every later step is checked against it.

**R3. The idea itself is weak for reach, and the hook is in the wrong place. (You have not raised this.)**
- Verdict: risky.
- Evidence: the sample opens on a frame whose lower half is black road (0.00 s) and shows its one line, "I rebuilt India Gate for my game", at 5.3 seconds. What I could find on short video for solo developers agrees on three things: people decide in the first second or two, mostly with sound off; the clips that travel show the premise or the result at once; and the creator's angle (a problem, a before, a process) matters more than polish. The sources are mostly marketing blogs, so treat them as rules of thumb.
- Why it matters: a calm showcase of an empty stylised monument is the least shareable thing you have. Your strongest material is the claim nobody else can make: a real city rebuilt from satellite, road by road, and how that is done.
- What AI will get wrong: it reaches for "cinematic showcase" because it is the easiest thing to render and the hardest to call wrong.
- Fix, and where I would argue with you: keep text minimal, but the one line belongs on the first frame, not at second five. "Very little text" and "a hook line at 0.0 s" are compatible. I would make the first posted reel a comparison or process reel, not a showcase (see D).

**R4. The rulebooks contradict themselves.**
- Verdict: will not work.
- Evidence, all in CINEMATOGRAPHY.md and REELS.md, which both agents are told to read "every time":
  - "T1 typewriter ... typed on with a block cursor ... is the signature in most reels" and, lower down, "no type-on letter by letter".
  - "small white Geist Medium with a soft shadow" and "no text shadow at all".
  - "place name top left" and "location titles go top right".
  - "Every reel uses at least four different cut types" and "most cuts are clean hard cuts".
  - "0.5 to 1.5 s per shot for snappy reels" and "no shot over 4 s", while the editor brief says "2 to 4 s for game footage".
  - REELS.md still lists "whip pans, speed ramps, wipes or flash" as the house style and says "ffmpeg cuts, grades, adds text", which describes the old engine.
  - "KALESH alone in white Magnuvo" while the engine draws it in Geist Light and your wordmark art sits unused.
- Why it matters: every one of your notes was appended as a patch. The old line was never deleted. An agent reading both picks one at random.
- What AI will get wrong: it will follow whichever sentence it read last, and it will quote the other one when asked why.
- Fix: rewrite the two files into one current rulebook that holds only what is true today, with your rejected items as a short "never" list. History goes in decisions.md. Add a rule for the people maintaining it: a new note replaces the old line, it is never added beside it.

### Director

**R5. The director composes blind.**
- Verdict: will not work.
- Evidence: a shot is a list of world coordinates typed by a language model (`"pos": [440, 213.6, 463]`). The director never sees the frame before the render. From the storyboard numbers, with India Gate at 42 m tall: the hook shot shows it at 13 rising to about 21 percent of frame height, the second shot at about 20 percent, the aerial starts at 17 percent. The rule in the same document says "about a third to a half". The second shot is two thirds sky (sheet, 2.5 to 4.75 s).
- Why it matters: "too zoomed in" became "frame wider", and the system overcorrected to "small and far" because nobody measures either. This is your message 1 again ("main buildings too far").
- What AI will get wrong: it cannot picture a frame from coordinates. It will swing between crammed and tiny with each note.
- Fix: a scout step before any video. The rig already knows the landmark node (it uses `LM_india_gate` for mattes), so it can report, per camera key, the subject's height in the frame, its margins and what crosses the foreground. The director gets one still per key plus those numbers, fixes the plan, and only then renders. Two scout runs exist (`2026-11-15-scout`, `scout2`), done ad hoc. Make it a required step with numbers.

**R6. The director judges motion from still pictures and marks its own homework.**
- Verdict: will not work.
- Evidence: director.md REVIEW says to watch "a contact sheet of frames every 0.5 s". A contact sheet cannot show pace, judder, a dead shot or sound. The same agent that planned the reel scores it. The test reel passed that review and you called it a slideshow within minutes. The motion sample was scored 6 by its builder and "relevant and clean" by the orchestrator.
- Why it matters: this is the gate that was supposed to stop basics reaching you.
- What AI will get wrong: self-review is generous, always. A sheet of nice stills reads as a nice video.
- Fix: makers never score. Scores come from measured numbers (section C) and from a separate critic that sees only the output, your brief and your rejection list.

**R7. "Study references" and the "taste test" are theatre as written.**
- Verdict: risky.
- Evidence: the test storyboard cites "GTA VI launch trailer (gtabase.com screencaps 10, 26, 33)" and "Creator process reels (Instagram devlogs)". Nothing was saved, no frame was put beside ours, and the written comparison the brief demands does not exist.
- Why it matters: the bar you named (GTA VI, Watch Dogs 2) is in the agent's instructions, not in front of its eyes.
- What AI will get wrong: it will write a confident paragraph about a trailer it did not look at.
- Fix: a small local reference board you approve once: 20 to 30 frames and 5 or 6 short clips you like, each tagged with why. The critic compares against those files, not against memory.

### Cinematography and shots

**R8. Five angles of one monument is the slideshow, whatever the engine.**
- Verdict: will not work.
- Evidence: `motion_sheet.jpg`: drone run to the gate, gate from the avenue, gate from the air, gate from below, gate from above. Your words on the test reel: "this is one angle, this is another angle of India Gate". No shot leads to the next, nothing changes, nobody is in it.
- Why it matters: the slideshow feeling comes from the content of the shots, not the transitions between them. Motion design on top cannot rescue it, which is why the collage attempt reached for stickers.
- What AI will get wrong: asked for "coverage" it lists views of the subject. A sequence needs a reason to go from A to B: closer, later, a reveal, a comparison, a subject that moves.
- Fix: every plan states the line through it in one sentence ("from satellite, down to the road, to the gate"). Prefer one continuous move or a three-step progression over a set of angles. A check counts how many shots have the same main subject at similar size and fails a plan that is a set of angles.

**R9. No motion blur, and 60 fps, read as a game capture, not film. (You have not raised this, but it is part of "low quality".)**
- Verdict: will not work for the look you want.
- Evidence: `reel_rig.gd` renders one sharp frame per output frame at 60 fps. There is no shutter blur anywhere in the chain. Guides agree Instagram wants 1080 by 1920 at 30 fps, so a 60 fps upload is most likely converted down.
- Why it matters: film and trailers have blur on anything that moves. Sharp 60 fps is the look of a screen recording. Dropped to 30 with no blur, fast camera moves stutter.
- What AI will get wrong: it treats frame rate as a quality number, higher is better.
- Fix: Movie Maker makes this cheap. Render each shot at 240 fps and blend groups of frames down to the delivery rate (a half-open shutter). Deliver 30 fps for Instagram. Cost is about four times the game render time on shots that already take 15 to 25 seconds each.

**R10. The rig cannot follow anything, and the world it films has nothing to follow.**
- Verdict: risky.
- Evidence: camera keys are fixed world positions. There is no way to attach the camera to a vehicle or a person. Across all five shots the field of view never changes, and two shots barely move: the gate shot travels 18 m toward a subject 186 m away, the arch shot slides 8 m. No vehicle, person, bird or flag moves in any frame of the sample.
- Why it matters: your shot list (low tracking beside traffic, bumper cam, street life, an auto in Delhi traffic) cannot be made on purpose with this rig. And "every game shot is a real camera move in the running game (traffic, people, trees and light alive)" is written in the rulebook while the footage shows a still world.
- What AI will get wrong: it will keep writing "tracking beside traffic" in the plan and deliver a drift past an empty road.
- Fix: add a follow mode (camera keys relative to a chosen traffic agent or the player's vehicle on a scripted drive). Until there is life to film, choose subjects that have it: the CP bumper shot in sample 1 had autos and was the only shot in any reel with street energy.

**R11. The first frame is the worst frame.**
- Verdict: will not work.
- Evidence: 0.00 s of the sample: the lower half is near-black asphalt with a zebra crossing, the monument is 13 percent of the height. The location title then stays on screen across the first cut (it runs 0.25 to 2.85 s, the cut is at 2.5 s).
- Why it matters: the first frame is what autoplays, and often what the cover defaults to.
- Fix: the plan names the first frame on purpose and the preflight checks it (bright enough, subject readable, hook line present if the brief has one). No text crosses a cut.

### Editing and pacing

**R12. Every shot is exactly four beats. That is a metronome, not an edit.**
- Verdict: will not work.
- Evidence: `edit.json` cuts at b0, b4, b8, b12, b16, b20: 2.5 s each. The editor brief says "never a row of equal-length 1 to 2 s beats"; the sample is a row of equal 2.5 s beats. The reel is 15 s where 20 to 30 was agreed, and the last 5 s (a third of it) is a dim top view with a small title.
- Why it matters: equal lengths are the rhythm of a slideshow. A real cut holds the big shot, snaps through small ones, and ends on its strongest picture.
- What AI will get wrong: "cut on the beat" becomes "cut on every fourth beat".
- Fix: check the spread of shot lengths (fail when they are all within about 15 percent of each other, unless the reel is one take). Cap the title at about 1.2 s. End on the best frame, not the dimmest.

**R13. Fake slow motion and a digital zoom creep on live footage.**
- Verdict: will not work. Cut it.
- Evidence: the top shot plays at `rate: 0.62` and the arch at 0.95. I measured the result: 44 percent of the frames in the top shot are repeats, 7 percent in the arch shot. decisions.md already says slow motion under 1x steps and should not be used. Every plate also gets a `scale` creep of 3 to 10 percent, which is the Ken Burns reflex applied to video and softens the picture.
- Why it matters: this is visible stutter in a third of the reel, and it is the kind of flaw you describe as "feels low quality" without being able to name it.
- What AI will get wrong: it stretches a clip to fit the beat grid instead of asking for a longer render.
- Fix: remove `rate` below 1 and the scale creep from the engine. If a shot must be slower, render the camera path slower in the game. Preflight fails any repeated frame outside a declared hold.

**R14. The slideshow detector cannot detect a slideshow.**
- Verdict: will not work.
- Evidence: `stillnessOf` in motion.mjs counts frames that are identical to the one before. Its own comment says slow game moves do not count. I ran it on both reels: the test reel you rejected has a median motion of 0.27 and the new sample 0.42 (on a 0 to 255 scale), and the sample's gate shot scores 0.41. It reports the number and gates nothing. The dark collage test is 48 percent frozen frames and was kept as the example of the dark preset.
- Why it matters: this is the only automated check in the engine, and it would have passed the reel that caused it to be written.
- What AI will get wrong: it will build a metric for the word in the complaint ("still") and not for the thing complained about.
- Fix: replace it with checks on what a slideshow is: equal shot lengths, the same subject in most shots, near-static shots (camera travel under a share of the subject distance and nothing moving in frame), stills on screen longer than a beat or two. Calibrate until the three reels you rejected fail for the reasons you gave.

### Motion design

**R15. The collage layer is built for the look you rejected, and the art does not match the game.**
- Verdict: risky. Cut the border, keep the rest in a drawer.
- Evidence: the engine still has `border_px`, `withBorder` (a cream paper outline), a default drop shadow on every cutout and art piece, a stop-motion wobble and torn paper edges. docs/ARCHITECTURE.md still describes cutouts "with a paper border". In the rejected version a cutout of India Gate was pasted over India Gate. The poster characters are painted and realistic while the game is flat and stylised, so on live footage they read as stickers even with clean edges (`motion_dark_test_sheet.jpg`). The cut pieces are 1536 by 1024, so each figure is under 1024 px tall: fine at the size used so far, soft if a figure ever fills a 1920 tall frame.
- Why it matters: the poster promises one game and the footage shows another. Putting them in the same frame shows the gap.
- What AI will get wrong: given a box of art and a "collage" preset, it will collage. The white outline will come back the first time someone passes `border`.
- Fix: delete the border feature and the default shadow. Use the poster as the cover and end card, where it is strong. For story reels use the in-game characters (the leads exist and move) and keep painted pieces off live footage. If you do want collage reels, they should be fully graphic (art on your cracked red background, no game footage under it) and need pieces re-exported at 2048 px or taller.

**R16. Nothing checks the safe area.**
- Verdict: will not work.
- Evidence: the safe area numbers are hard-coded for the location title and subtitle only. `validateEdit` checks no positions. In the dark test the three characters sit at y 0.83, so their bodies and part of their faces are in the bottom 480 px where Instagram draws the caption and username.
- Fix: one safe rectangle per platform in the engine, and a preflight that fails any text or any art piece whose important area leaves it.

### Text and graphics

**R17. The locked text system is too small to read on a phone, and the title ignores your wordmark.**
- Verdict: risky.
- Evidence: location title lines are 30, 20 and 18 px on a 1080 wide frame. On a phone that is about 11, 7 and 6.5 points: the coordinates line is roughly 1 mm tall. You asked for smaller after seeing it on a monitor. The KALESH title is Geist Light at 46 px, wide spaced, over a muddy top view (13 to 15 s), while `keyart_kalesh_wordmark.webp` and the poster are in the repo and not used. The wordmark is cream on light grey, which the keyer (it removes light grey) may eat into.
- Why it matters: text nobody can read is decoration, and the one fixed brand moment of every reel is the weakest frame in it.
- Fix: check the three sizes once on your own phone before they stay locked; I expect the second and third lines need to be about 26 px. End card: your wordmark on a clean dark field or the poster, about 1.2 s. Ask for the wordmark on pure black so it keys cleanly.

**R18. The old engine still draws everything you rejected, and nothing lints the words.**
- Verdict: will not work.
- Evidence: `reel.mjs` text cards are Helvetica Bold with a drop shadow (`feDropShadow`), and its title card has an orange rule under KALESH (`#e0a43a`), both rejected. That path is still live ("its ffmpeg assembly stays for quick cuts"), and the director's brief and the daily step in decisions.md still describe it. Subtitles in the new engine have no length limit and do not wrap, so a long line runs off the frame. No check exists for slogans.
- Why it matters: the next agent that uses the quick path ships the rejected style.
- What AI will get wrong: left to write copy, a language model returns to slogans within a few reels ("Real Delhi. Rebuilt." is its natural voice). A rule that says "write like a person" does not hold.
- Fix: make `reel.mjs` render plates only and delete its text, title and assembly code. Text lint in preflight: one line, a character limit, at most three text events per reel, no text across a cut, a banned pattern list built from your rejections. Best of all: you write or pick the one line. It takes you ten seconds and removes the problem.

### Music and sound

**R19. There is no music, and no way to cut to a real track when one arrives.**
- Verdict: will not work.
- Evidence: `harness/requests/music.json` has one card and no track is in the repo. Every output uses `placeholderBed`, a synth kick, clap and drone. The tempo is typed by hand (`"bpm": 96`), there is no beat or drop detection, a music file is always taken from its first second, and there is no loudness control or fade. REELS.md says Instagram reels are "cut to a tempo and the sound is added in the app", which cannot stay in sync unless the cut was made to that exact track from a known start point.
- Why it matters: a beat-matched reel is cut to a specific recording. With a placeholder, every timing decision is made against the wrong music.
- What AI will get wrong: it will pick a round tempo, cut to its own grid and call it beat-matched.
- Fix: you supply the track before the edit starts, not after. A small tool makes a beat map from the file (tempo, downbeats, the drop) and the editor cuts to that. Each reel ships a sync note for the Instagram app: track name and the start time to pick. For Twitter, a commercial song baked into the file can be muted or taken down; use tracks you have rights to there. This is the one licensing point I would not wave through.

**R20. The new engine dropped the sound design the old one had.**
- Verdict: will not work.
- Evidence: `edit.json` has no audio layers. motion.mjs mixes one music file or the placeholder and nothing else. The ambience bed, wind, pass-bys, riser, impact, and the J and L cuts you asked for exist only in `reel_lib.mjs` (the old path). Nine `sfx_reel_*` files are in `public/assets/audio/sfx/` and the current sample uses none of them.
- Why it matters: you asked for sound effects and for J cuts by name. The finished engine cannot do either.
- Fix: add audio layers to `edit.json` (ambience, spot effects with lead and tail times) by moving the existing sound plan code across. A day of work, already tested logic.

### Game footage quality as a limit

**R21. The footage sets a ceiling no edit can lift.**
- Verdict: risky, and the main reason I would not post daily yet.
- Evidence, full frame at 6.0 s of the sample: India Gate is a flat cream block with no stone texture and reads as glowing; the lawns and roads are empty, with no person and no vehicle; behind the gate the canopy reads as a floating orange dome and the War Memorial rings glow like neon; beyond the trees the world ends in a hard grey band under the sky. Your own project records put trees, doors, vehicles and India Gate at about 7 out of 10, and all 36 of the most visible props under 8.
- Why it matters: a reel that invites comparison with GTA and then shows an empty toy city works against you. The Mumbai Gullies story is the warning, as reported by Outlook Respawn: it trended in 2021 on its visuals, and after five years its developer announced in May 2026 that development had stopped.
- What AI will get wrong: it will film what exists from the angle that shows the most of it, which is also the angle that shows the most problems.
- Fix: a "reel-ready" list of places, lights and angles, taken from the quality boards, and a ban list (aerials that show the world edge, empty wide lawns, anything scored under the bar). Until people, traffic and the flag are in, lean on reels where emptiness is not the subject: satellite to game, drawings to game, the map tools, close details, night streets. Promise in captions only what the build shows.

### Pipeline and tooling

**R22. Two engines, stale documents.**
- Verdict: risky.
- Evidence: `reel.mjs` (assembly, rejected text) and `motion.mjs` (composition) both produce finished videos. director.md describes the first, editor.md the second. The motion engine writes no cover image and no caption file; only the old one does.
- Fix: one path. `reel.mjs` makes plates and scout stills. `motion.mjs` makes the reel, the cover and the caption with credits. Update both agent briefs and ARCHITECTURE.md in the same change.

**R23. Nothing creative is saved.**
- Verdict: will not work.
- Evidence: `.gitignore` has `harness/reports/*`. So every storyboard, every edit file, your feedback file and this audit are untracked. The folder is 2.1 GB of work files. A cleanup or a new clone loses every reel's source.
- Why it matters: a reel cannot be re-rendered, compared with last week's, or learned from.
- Fix: keep reel sources in a tracked folder (for example `harness/reels/<id>/` with brief, plan, edit, caption, reports) and leave only renders in reports. Move OWNER_FEEDBACK.md there too.

**R24. The edit file can lie, and the validator checks grammar, not taste.**
- Verdict: risky.
- Evidence: `cuts` in `edit.json` is a list the editor types, used for the contact sheet and the beat warning. It is not derived from where plates actually change. `validateEdit` checks ids, times and types. It checks none of your rules beyond "a subtitle is one line" and "text never steps".
- Fix: derive cuts from the plate layers. Put every checkable rule into preflight (section C).

### Review gates before you see anything

**R25. There is no gate, and work in progress reaches you.**
- Verdict: will not work.
- Evidence: the cutout version appears to have reached you through the dashboard's live strip, minutes after that strip was fixed to show reel folders, while the builder was mid-task. The only review on the final sample is one line from the orchestrator. decisions.md says "a flaw the owner has to point out counts as our miss" and there is no mechanism behind the sentence.
- Why it matters: you are doing the quality control. That is the thing you asked not to do.
- What AI will get wrong: "the orchestrator reads the sheet" becomes a habit of approval.
- Fix: three gates in order, each with a saved report: preflight (a script, hard fails), critic (a separate agent that did not make the reel), then you. Drafts are stamped DRAFT and kept out of the live strip. For the first five reels you approve every one; after that, you choose how much to delegate.

### Daily cadence and sameness

**R26. Daily is not supportable yet.**
- Verdict: will not work as stated.
- Evidence: all three reels made so far are India Gate at dusk. The ideas list has eight items, most of them the same two places. No step in the main loop schedules a reel. There is no record of what was posted, in what format or mood, so "never the same format two reels in a row" and "at most one in four before and after" are sentences, not checks.
- Why it matters: a daily slot with one good place produces the sameness you already fear, within a week.
- What AI will get wrong: on a day with nothing new it will reshoot yesterday's subject and change the grade.
- Fix: three reels a week to start. A tracked ledger (`reels_log.json`: date, subject, place, format, mood, hook type, track, cover hash, posted or not). Preflight reads it and fails a repeat format, a place used in the last four reels, a third dark reel in a row, or a cover too close to a recent one. Once a week you approve a slate of three one-line ideas in a minute.

**R27. Nothing is learned from posting.**
- Verdict: risky.
- Evidence: no field anywhere for views, holds or shares.
- Fix: after each post, add the numbers to the ledger (views, how many stayed past 3 seconds, shares). After ten reels the slate is chosen from what worked, not from guesses, including mine.

### Smaller things you have not noticed

- **Cover and grid.** The Instagram profile grid crops covers to a tall rectangle (about 3 by 4). Keep the subject and the title inside the middle 1080 by 1440 of the cover. Worth checking on your own profile.
- **Loop.** Reels replay. A 2.5 second title at the end is where people leave. A short end card, or an ending that flows back into the first frame, helps completion. This is your call; trailers do end on a title.
- **Fonts.** Magnuvo is a demo licensed for personal use. It is not in the repo and should stay out of public posts unless bought. Your wordmark art removes the need.
- **Real images.** You chose not to worry about satellite and photo licensing for now, and the pipeline does record credits. Keep that.
- **The landscape cut** reuses camera paths composed for vertical. It holds up on India Gate but will not always. Scout stills should be made in both shapes.

---

## C. The target design

### Roles

| Role | Who | Owns | Never does |
|---|---|---|---|
| Owner | You | The weekly slate, the track, the one line, the final yes | Catch basics |
| Producer | Orchestrator | Picks the slot, writes the brief from the slate, the ledger and what merged | Judge the reel |
| Director | Agent | The line through the reel and the shots, chosen from scout stills and measured framing | Score its own work |
| Editor | Agent | The cut to the track's beat map, sound layers, text placement | Add elements outside the brief |
| Preflight | Script | Every rule that can be measured | Give opinions |
| Critic | Separate agent, sees only output, brief, your rejection list and the reference board | A pass or fail with reasons against your words | Suggest it is fine because the makers tried |

An honest note on roles: giving a language model the title "senior editor" does not add skill. The gain comes from the scout stills, the measurements and the gates. Keep the two maker agents because planning shots and cutting them are separate jobs, but do not expect the persona text to carry quality.

### Steps

1. **Slate (weekly, you, about a minute).** Three one-line ideas with format and mood, drawn from the ideas list, the reel-ready places and the ledger. You tick or swap.
2. **Brief.** `brief.json`: subject, format, mood, length, your one line, track, allowed asset kinds.
3. **Scout.** Stills at every camera key, vertical and horizontal, with numbers: subject height and margins, what moves in frame, whether the world edge shows.
4. **Plan.** The director fixes the plan from the stills. One sentence states the line through the reel. Gate G1: plan lint (below).
5. **Plates.** Rendered with motion blur at the delivery frame rate.
6. **Edit.** Cut to the beat map of your track. Sound layers. Text from the brief only.
7. **Preflight (G2).** Script. Any hard fail goes back to the maker with the number.
8. **Critic (G3).** One pass, written verdict, saved.
9. **You (G4).** The reel, the cover, the caption with credits, the sync note for the app, and a three-line report: what it is, what the checks found, the weakest moment. Your note goes into the rulebook as a replaced line and, where possible, a new check.
10. **Ledger.** Logged whether posted or not. Numbers added later.

### Automated checks before you see a reel

The numbers are starting values. The rule for tuning them: the three reels you rejected must fail for the reasons you gave, and the first reel you approve must pass.

| Check | How it is measured | Fails when |
|---|---|---|
| Relevance | Every layer and shot carries tags; the brief has an allow list | Any element outside the list (a character in a place reel, a landmark cutout over the same landmark) |
| Sticker edges | No border or shadow options exist; edge pixels of each keyed piece compared with the key colour and with white | Light fringe above a small threshold; any outline |
| Slideshow: rhythm | Shot lengths from the plate layers | All within about 15 percent of each other (unless one take) |
| Slideshow: angles | Main subject and its size per shot | Same subject at similar size in more than half the shots |
| Slideshow: dead shots | Camera travel against subject distance, plus count of moving things in frame | A game shot with neither real camera travel nor anything moving, held over 1.5 s; more than one such shot |
| Stills | Time on screen and source resolution of every image | A still held over about 2 beats without a designed move; any image scaled above its real size |
| Frame cadence | Frame differences on the final file | Any repeated frame outside a declared hold; any plate slowed below real speed |
| Framing | Subject box from the rig at every key | Place shots with the subject under 30 or over 55 percent of height, or within 6 percent of an edge; a tilted horizon |
| World edge and emptiness | Rays from the camera across the frame; visible agent count | Ground beyond the built tiles in view; a street-level shot with nothing alive in it |
| First frame | Brightness, subject box, hook line | Dark or empty first frame; brief has a hook line and it is not on screen by 0.5 s |
| Transitions | Count of styled transitions | More than 2 in 25 s |
| Text rules | Lint on every text layer | More than one line, over the character limit, more than three text events, text across a cut, shadow, rounded box, typed-on, a banned phrase pattern, smaller than the phone-tested minimum |
| Safe area | Boxes of text and of faces in art | Anything important outside the platform's safe rectangle |
| Sound | Track present, beat map, loudness | Placeholder music; under about 80 percent of cuts within a frame of a beat; no ambience layer; loudness off target |
| Sameness | The ledger | Same format as the last reel; before and after more than 1 in 4; third dark reel in a row; a place used in the last four reels; cover too close to a recent cover |
| Length | Duration | Under 12 s or over 30 s |

### What still needs you

- The weekly slate tick.
- A music folder with a few tracks per mood (thriller, rap, Punjabi, pop, calm). Nothing can be beat-matched without them.
- The one line per reel, written or picked from three.
- The final yes on each reel, at least for the first five.
- Once: a look at the text sizes on your phone; the wordmark on a black background; cut pieces at higher resolution if you want fully graphic story reels; the reference board (frames and clips you like).
- Decisions I should not make for you: how many reels a week; whether the poster characters ever sit on game footage; whether the "built with AI agents" story is part of your public voice (a strong hook that will also draw criticism); title card length.

---

## D. The smallest ordered set of changes to reach a first reel you would post

1. **Stop making reels until steps 2 to 6 are done.** Each new sample on the current system costs you a review and teaches it nothing.
2. **One rulebook.** Rewrite REELS.md and CINEMATOGRAPHY.md into one file with only current rules and your "never" list. Update the director and editor briefs to match. Half a day.
3. **Clean the engine.** Remove the border, default shadow, plate scale creep and slow playback. Make `reel.mjs` plates only. Add audio layers (move the existing sound plan across). End card from your wordmark. Cover and caption output. Move reel sources into a tracked folder. About a day.
4. **Scout with numbers, and motion blur.** A scout command that returns stills plus subject size, margins, moving things and world edge per key. Plates rendered at 240 fps and blended down. About a day.
5. **Preflight.** The table in section C as one script, tuned until `2026-11-15`, `2026-11-15-test`, the rejected collage and the current sample all fail for your reasons. About a day.
6. **You: one track and one line.** Pick a track for the first reel and the line for its first frame.
7. **Make one reel that is not five angles.** My recommendation for the first one: a single continuous shot. Open on the sharp satellite image of the India Gate hexagon. It becomes the game's top view (the two already roughly line up: compare 2.4 s and 19 s in the test reel sheet). The camera then drops in one move down to the avenue and runs low toward the gate at dusk, landing on your wordmark. One idea, about 12 to 15 seconds, the hook is the satellite turning into the game in the first two seconds, there are no cuts to feel like slides, and it shows the one claim nobody else can make. It needs the "no shot over 4 s" rule removed, which step 2 does. The dive from satellite to street is already in REELS.md and has never been built.
8. **Run the full chain once**: brief, scout stills (you glance at six stills, about half a minute), plan, plates, edit to your track, preflight, critic, then you.
9. **Only after you approve one reel**: the ledger, the weekly slate and three reels a week. Daily waits until the reel-ready list has at least five places and the city has people and traffic.

---

## Sources for the bar

Read with care: apart from the first three, these are marketing and vendor blogs, and I found nothing solid on Indian edit styles or on Watch Dogs 2, so those parts of the bar rest on your own references and general craft.

- Trailer editor Derek Lieu on the GTA VI trailer (structure, emotional build, music cut to the trailer): https://aftermath.site/grand-theft-auto-vi-trailer-analysis-details-rockstar
- The GTA IV trailer's editor on match cuts and action timed to the music: https://gamesradar.com/exploring-the-legacy-of-my-absolute-favorite-gta-trailer-with-one-of-its-creators-15-years-later-of-course-having-a-dope-song-is-always-good
- Lieu's hook, genre, content order and common trailer mistakes: https://gameworldobserver.com/2022/09/22/common-game-trailer-mistkaes-indie-developers-steam
- Short video for indie games (hook question, short, loops, retention): https://howtomarketagame.com/2022/02/07/seven-great-tips-for-marketing-your-indie-game-on-tiktok/ and https://www.gamedeveloper.com/game-platforms/from-400-to-20-000-wishlists-with-1-video-how-tiktok-can-make-your-game-go-viral
- Formats that tend to work (short gameplay, progress, before and after): https://presskit.gg/field-guides/tiktok-indie-game-marketing
- First three seconds and muted autoplay (one vendor's figures): https://blitzcutai.com/blog/what-makes-a-reel-hook-viral
- Reels specs and safe zones (sources disagree on exact pixels; 1080 by 1920 at 30 fps is common ground): https://postfa.st/sizes/instagram/reels and https://blitzcutai.com/blog/instagram-reels-algorithm-2026
- Mumbai Gullies, hype on visuals and the shutdown: https://respawn.outlookindia.com/gaming/gaming-originals/mumbai-gullies-the-rise-and-fall-of-indias-most-hyped-game
