# Marketing reels (draft, agreed in discussion with Anmol 2026-11-15; not a rule yet)

Status: being refined. Nothing is built until a test reel is shown and Anmol agrees.

## Agreed so far
- One reel on every day it is possible; not forced on days with nothing good to show. A running ideas list below; each day pick from it.
- Length 20 to 30 s. Rendered about 18:00 with that day's merged work, ready by 18:30 for a 19:00 to 20:00 post. If a merge that would make it better is under about 30 minutes away, wait for it.
- Vertical 9:16 (1080x1920) for Reels and Shorts; 16:9 cut for Twitter when useful.
- On-screen text and captions in English.
- Work in progress may be shown (before and after, devlog), not only finished places.
- Real images for comparisons: Google or Esri satellite views and good-looking photos from online are fine at this stage (Anmol 2026-11-15: no licensing worry for now; he adds credits in the caption). Keep a note of each source for the caption.
- Pace is picked per reel: slow and moody for world reels, fast and snappy for tech and comparison reels. Cinematic like a fast-cut film: cuts on the beat, match cuts on shape, whip pans, speed ramps, hard cut to black before the title.
- Music: Instagram reels are cut to a tempo and the sound is added in the app; Twitter needs royalty-free or AI music baked in.
- No end card for now (Anmol 2026-11-15: keep it simple; the handle is decided later). Remind him before the reels become a daily rule.
- Anmol posts; Claude prepares the video, a cover frame and a caption.

## Reel formats and voice (agreed with Anmol 2026-11-15)
- The creator's voice: a creative person who shows his work cinematically. Every reel is shot and cut like film; the personal feel comes from first-person text ("I"), the story of the process and honest before views, not from rough footage. No voiceover: text only.
- Formats, rotated so no single one repeats every day:
  1. Before and after: the best shot of now as the hook, the same camera path in an old build, then now again.
  2. Detail reel: close detail shots (a door, a sign, a lamp, a canopy) then a zoom-out reveal of the place, or a 3D fly-through of the place.
  3. Process reel: the best shot of today as the hook, then the approach: the sketch, the research (satellite, photos, layout studies, drawings), how it came together, then the payoff.
  4. Showcase: purely cinematic, one place or one light.
  5. Behind the scenes now and then: tools, map inspector, a proper look at how it is made.
  6. Video postcards later (see below).
- Old builds are kept (harness/reports/play/<sha>) so before shots render the identical camera path in an older version.

## How it is made
- Godot Movie Maker renders frames at a fixed 60 fps (smooth whatever the machine speed, higher settings than live play), HUD hidden, clean world, fixed seeds. ffmpeg cuts, grades, adds text and music. Rendering takes the shared heavy lock and pauses builders for about 15 to 25 minutes.
- Shot library: drone flyover, orbit, push-in, crane-up reveal, low tracking beside traffic, parallax through trees, time-lapse golden hour to night, depth of field.
- Real vs game: satellite view aligned pixel for pixel with the game's top view, a wipe or flash between them; a dive from satellite through the game top view down to street level; real photo to the same game view on a beat.
- Depth reels: animated technical drawings (lines draw on, camera pans, labels pop): map repair layer and inspector, road widths measured from satellite, flyover lane and ramp models, tunnel sections, area layout studies, the scope map.

## Video postcards (later; owner 2026-11-15)
- Living postcards of the big places (Jama Masjid, India Gate, Red Fort, CP, Kartavya Path): a near-still, beautifully framed view at the best light where small things move: pigeons lifting off, people walking, a flag waving, traffic passing, haze drifting, lamps coming on. 6 to 10 s, loopable, minimal cuts.
- Wait until the city has birds, pedestrians, good cars and the waving flag (P2-055, P2-101, P2-112); until then they would look empty. The director adds a postcard to a place's ideas once its life is in.

## Ideas list
- India Gate first sight down Kartavya Path, drone pull-back.
- Real vs game: CP Middle Circle satellite to game.
- Every road measured from satellite (width table animated).
- 61 buildings moved off India Gate's lawns (before and after).
- How a flyover is modelled: lanes, ramps, gores.
- Golden hour to night on a Chandni Chowk street.
- Your car models in Delhi traffic.
- Day N of building Delhi (series title).

## Music palette (owner 2026-11-15)
- Modern Indian sound first, matched to the reel's mood: gritty thriller background scores in the Mirzapur style (dark bass, distorted sitar or santoor, heavy drums), Delhi rap and desi hip-hop beats, Punjabi beats, Delhi pop, high-energy Bollywood, slow hip-hop for calm reels, dhol where it fits. Classical (shehnai, qawwali) only now and then, never the default.
- The owner downloads tracks into one folder by mood; reels cut to their beat grid. Instagram may use an in-app sound instead; Twitter uses the file baked in.
- Variety rule (owner 2026-11-15: "not everything will be before and after ... don't make everything the same"): before and after is one format among many and at most about one reel in four; most reels simply show something new (a feature, a place, a moment) in the showcase, detail or process formats. Never the same format two reels in a row; the director picks the format from what was built, and the engine has no default format.
- Mood variety (owner 2026-11-15: "the dark poster does not mean everything will be dark"): the dark crime-thriller look is the key art and the story reels (characters, missions, night). Most progress reels are simple and bright: daytime or golden light, the game as it is, clean text, light music, little or no poster art. Rough mix: about half simple daytime progress, a quarter cinematic showcase, a quarter dark story or trailer style. The director picks the mood from the content, never a fixed grade.
