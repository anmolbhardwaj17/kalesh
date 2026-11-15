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
- Spot effects on picture: engine or auto pass-by when a vehicle crosses frame, a horn burst on a busy cut, whoosh on whip pans, riser into a big reveal, impact on the title.
- Mix: music on top, ambience low, spot effects punchy; duck ambience under the impact. Effects come from the sfx_reel_* cards (owner makes them with an AI sound tool); until a file exists, the shot plays without it.
- Storyboard: per shot "sfx": [ { "id", "at_s", "gain_db" } ] and a reel-level "ambience" id.
