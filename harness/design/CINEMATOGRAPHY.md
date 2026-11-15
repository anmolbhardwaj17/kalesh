# Cinematography guide for Kalesh reels

The director agent reads this every time. Short reels (20 to 30 s, 9:16) that feel like film or trailer clips.

## Principles
- One idea per reel and a hook in the first second (motion, a reveal or a bold contrast).
- Every camera move has a motive: follow a subject, reveal a landmark, match the beat, or carry the eye into the next shot.
- Depth: something in the foreground (a lamp post, leaves, a railing, traffic) moving against the background.
- Mix shot sizes: extreme wide, wide, medium, close, macro detail. Never three of one size in a row.
- Light is the mood: golden hour, blue hour, night with lit windows, dawn haze. Avoid flat midday unless the idea needs harsh sun.
- Cut on the beat or on motion; match cuts on shape (arch to dome to ring road), on direction, or on colour.
- Pace: 0.5 to 1.5 s per shot for snappy reels, 2 to 4 s for moody ones; a breather before the title.
- Vertical framing: subjects centred or on the vertical thirds; leave the bottom 20 percent and top 10 percent clear for app UI and captions.

## Shot vocabulary
- Drone: rise, descent, top-down spin, fly-through (gates, arches, between buildings), reveal over a wall or trees.
- Dolly push-in and pull-out; dolly zoom (vertigo) on a landmark.
- Crane up from street level to skyline.
- Tracking: low beside traffic, bumper cam just above the road, side tracking along shopfronts.
- Orbit only around a strong subject, partial (45 to 90 degrees), never a full slow circle.
- Parallax slide through foreground (trees, pillars, wires).
- Rack focus from a near detail to a landmark.
- Whip pan transition; speed ramp (slow to fast) on a cut.
- Time-lapse: shadows sweeping, day to night with lamps coming on.
- Real vs game: satellite or photo aligned with the game view, wipe or flash cut on the beat; dive from satellite down to street level.
- Depth reels: technical drawings drawn on line by line, camera pans across them, labels pop in, then cut to the game view they made.

## Lenses (vertical full frame equivalent)
- 14 to 20 mm: drone, grand wides, flyovers. 24 to 35 mm: streets, tracking. 50 to 85 mm: details, compression of traffic against a monument. 135 mm or more: heat-haze compression down Kartavya Path.

## Don't
- No generic orbits, no static wides, no camera inside geometry, no toy-like props in frame, no HUD or debug overlays, no shot over 4 s.

## Storyboard format (harness/reports/reels/<date>/storyboard.json)
{ "date", "idea", "hook", "bpm", "music_mood", "caption", "credits": [],
  "shots": [ { "id", "place", "time_of_day", "duration_s",
    "keys": [ { "t", "pos": [x,y,z], "look": [x,y,z], "fov", "roll", "focus_m" } ],
    "ease", "motion", "dof": { "on", "focus_m", "aperture" },
    "image": null | "path to a real photo or satellite image for a real vs game shot",
    "cut_in": "hard|whip|match|flash|wipe|ramp", "text": null | "on-screen line", "why" } ] }

## Sound for reels (owner 2026-11-15: sound effects until proper audio exists, for reels only)
- Every reel has a sound bed under the music: city ambience, wind at height for drone shots, birds at golden hour lawns, crickets at night.
- Spot effects on picture: engine or auto pass-by when a vehicle crosses frame, whoosh on whip pans, riser into a big reveal, impact on the title.
- Mix: music on top, ambience low, spot effects punchy; duck ambience under the impact. Effects come from the sfx_reel_* cards (owner makes them with an AI sound tool); until a file exists, the shot plays without it.
- Storyboard: per shot "sfx": [ { "id", "at_s", "gain_db" } ] and a reel-level "ambience" id.

## Editing vocabulary (owner 2026-11-15: "good cuts like J cuts ... zoom in then immediately a zoom out ... like a nice cinematographer thought about it")
Every reel uses at least four different cut types, chosen for a reason, never one cut type throughout.
- J cut: the next shot's sound starts before its picture (hear the traffic before we see the street).
- L cut: the last shot's sound carries over into the next picture.
- Smash cut: a hard cut from calm to loud or slow to fast, often on a beat drop.
- Match cut: shape, motion or colour continues across the cut (arch to dome, a turning wheel to the CP ring).
- Punch-in and punch-out: a crash zoom in, then immediately a hard cut to a wide pulling out (or the reverse).
- Whip pan: the camera whips, a blur carries into the next shot moving the same way.
- Invisible cut: hidden behind something passing the lens (a bus, a pillar, a tree trunk).
- Speed ramp: real speed to slow motion to fast, landing on the beat.
- Jump cut: the same framing a moment later, for rhythm or a time jump.
- Cutaway: a quick detail (a chai glass, a sign, a flag) between two wides.
- Impact frame: one or two frames of white or the title, on a hit.
- Hold and release: a still beat, then everything moves on the drop.
- Montage: a rapid run of 0.3 to 0.6 s shots on the beat.

## Reel styles (each reel picks one; the series stays recognisable by the title card, the grade and the sound bed)
- Trailer: big reveal, risers, smash cuts, punch-in and punch-out, speed ramps, a title on the impact.
- Moody: slow push-ins and drones, L cuts, long dissolving ambience, 2 to 4 s shots, golden or blue hour.
- Tech: drawings drawing on, match cuts from drawing to game, snappy montage, clean on-screen labels.
- Real vs game: photo or satellite to game on the beat, wipes and flash cuts, jump cuts between several pairs.
- Street life: low tracking shots, invisible cuts behind passing traffic, J cuts on horns and engines.
Storyboard: per shot "cut_in" may be any of the above; per shot "audio_lead_s" (J cut, sound before picture) and "audio_tail_s" (L cut, sound after picture); reel-level "style".

## Owner notes on the first sample (2026-11-15): "too zoomed in, too many transitions, India Gate too crammed, satellite too blurry"
- Breathe: frame wider. In 9:16 use 18 to 28 mm equivalent for places (vertical fov about 70 to 90 degrees), keep the landmark at about a third to a half of the frame height with sky and ground around it, never filling the frame edge to edge. Tight shots only as a short cutaway.
- Transitions are seasoning: most cuts are clean hard cuts on the beat; at most 2 or 3 styled transitions (whip, punch, impact) in a 25 s reel, each with a reason. The "four cut types" rule counts J and L cuts and match cuts, which are invisible, not flashy transitions.
- Satellite and photos must be sharp: use a high resolution single image (Esri or Google at zoom 18 to 19, at least 1080 px wide for the shown area), never a crop of a side-by-side sheet, never zoomed beyond its native resolution; a slow push of 5 to 10 percent at most.
- Text (owner: "the text looks very AI like"): no slogans or taglines like "Real Delhi. Rebuilt." Very little text: a place name or a single plain fact at most, written like a person would say it, often none at all; the KALESH title is the only fixed text. Font: the owner will pick nice fonts; until then use a plain, well-spaced sans or no text.

## The reel's line (owner 2026-11-15: "'I rebuilt India Gate for my game' looks so lame. I need better titles, more cinematic, hero-like and not AI-like")
- Write it like a film title or a trailer line, not a status update. It names the place or the feeling, never the work.
- Short: 1 to 5 words, often just a name and a charge. Examples of the register: "Rajpath. After dark." / "Every road leads to India Gate." / "Purani Dilli never sleeps." / "This city keeps score." / "Welcome to Kalesh." (Hindi or Hinglish is fine when it hits harder.)
- Banned: "I built", "I rebuilt", "my game", "devlog", "update", "progress", "check out", "made with", exclamation marks, emoji, questions to the viewer, anything that explains instead of evokes.
- The editor writes five, a check rejects banned words, the critic keeps three, the owner picks one; drafts use the critic's first.

## Text style (owner picked 2026-11-15 from samples in Downloads/kalesh_type_samples)
- Liked: typo2_A (one short cinematic subtitle line, centred low, small white Geist Medium with a soft shadow; place name top left in small tracked capitals with a thin short rule) and typo2_C (KALESH alone in white Magnuvo, mid size; no tagline under it: the owner says "by one person" in the post caption if needed).
- Rejected: colour blocks and orange fields, two-colour words, rounded pill backgrounds, big "NOW" words, numbered editorial lower thirds and any multi-line paragraph. Text is never more than one short line on screen.
- Fonts: Magnuvo Bold only for the KALESH title (the downloaded file is a demo licensed for personal use; buy the commercial licence or swap before public posts), Geist for everything else. No accent colour: white and off-white over a soft dark fade.
- Location titles (owner liked the four thriller variants, 2026-11-15; samples Downloads/kalesh_type_samples/typo5_*): T1 typewriter (Geist Mono, place, city, coordinates typed on with a block cursor and a soft key sound, bottom left) is the signature in most reels; T3 corner tag (top right, right aligned, place, sub area, coordinates and time in mono) for night shots; T4 centred (wide spaced place name, a mono data line "PLACE · CITY · TIME") for big landmark reveals; T2 slug line (one line with a thin rule, "PLACE / CITY / TIME") now and then. All white with a soft shadow and a soft dark fade, no boxes, 2 to 3 s on screen. Subtitles for first-person lines: one short line in a translucent black box, white (typo4 samples).
- Placement (owner 2026-11-15): thriller location titles go top right, right aligned. Reels safe area on a 1080x1920 frame: keep text out of the top 230 px (app header), the bottom 480 px (caption, username, audio line) and the right 140 px from y 900 down (like, comment, share buttons). So top-right titles sit at x up to 1080 - 90, y from about 260 to 460; subtitles sit centred between y 1250 and 1400; nothing important in the bottom 480 px.
- Sizes (owner 2026-11-15, smaller and no dark patch): title line Geist SemiBold 30 px, second line Geist Medium 20 px, data line Geist Mono 18 px, at 1080x1920, right edge x 990, top y 270; no text shadow at all (owner: shadows look weird); readability from a gentle full-width darkening of the top third of the frame (like a natural vignette, at most about 35 percent), never a blob behind the text; all lines near white. Subtitle Geist Medium 34 px in a translucent black box, top of the box at y 1385 (just above the bottom safe zone).
- Titles appear directly (owner 2026-11-15): no type-on letter by letter; the location title cuts in whole (or a 4 to 6 frame fade), holds 2 to 3 s, then cuts out. Every game shot is a real camera move in the running game (traffic, people, trees and light alive), never a still image with a zoom; stills only for the real photo or satellite beats of a process reel.

## Relevance and cutout quality (owner 2026-11-15, after the first motion sample)
- Every element on screen serves the reel's subject. A place reel (India Gate, CP) shows the place: camera, light and life carry it, graphics are minimal (location title, at most one subtitle). Characters, poster pieces, cash and the Sethi hoarding appear only in story or trailer reels about them. Never paste a cutout of a landmark over the same real landmark.
- No sticker look: no white outline, fringe or halo around any cutout; mattes are clean (despill, choke 1 to 2 px, soft edge) or the piece is not used.
- The director and editor ask of every layer: why is this here, for this subject? If there is no answer, cut it.
