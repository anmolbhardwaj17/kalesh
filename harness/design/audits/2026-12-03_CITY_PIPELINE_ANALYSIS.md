# City pipeline analysis: how cities are built, what we do instead, and the plan (2026-12-03)

Asked for by the owner on 3 Dec ("What are we doing wrong, man? ... do a proper analysis and make a proper plan and then tell me. Use Fable. Also, don't forget, we want to match Watch Dogs 2").

What this run did. It read the two earlier audits (1 and 2 Dec), today's element plan, today's critic reports, the sign-off sheets (nine views, day and night), both bench sheets, the asset tools and the render settings. It ran the game twice from a snapshot of main (`.worktrees/verify2` at 8d069acb6) for five air views by day with traffic and people on. They are kept in `harness/design/audits/2026-12-03_air/`. A research agent read public sources on Watch Dogs 2, GTA V, Spider-Man, Skyrim, The Division and inFamous. Each source below is marked "read" (the page was fetched) or "snippet" (search result text only). Lines marked "my synthesis" have no single source. Nothing in the game, the backlog or the rules was changed.

## 0. For the owner, one page

**What we are doing wrong, in five lines.**

1. **We make things with the wrong tool.** Almost everything you see is drawn by code: boxes built in GDScript and surfaces painted by shader noise. 246 of 345 library kinds are code made. 304 of 345 are still marked placeholder. Today's "dust" on the kurta is one brown colour mixed in by height in a shader. Today's ground stains came back as "stickers". Code is good at placing things. It is bad at making a surface look real. Studios model, scan and bake surfaces. We do not.
2. **Nothing is checked alone in a known light before it goes in.** There is no neutral test stage in this project. Every asset is first seen in the street, in the street's own light, at one or two fixed hours. So colours get tuned to that one light and break in another. That is exactly how the people got too dark (section 2.3).
3. **Nobody owns the picture.** We fix rows on a fault list, 135 of them. No step asks "is this frame good to look at". By eye, five of the nine sign-off views are more than half bare road or paving. Ground, walls and props share one salmon tone. Shade is flat. From the air, haze turns everything beige after 300 m.
4. **Life exists only in two small zones.** Moving traffic and walking people run inside the golden street and PD-02 only. The rest of the city has parked props and nothing that moves. Roofs are flat empty planes. That is why the air view looks dead.
5. **We re-plan faster than we finish.** Four plans in three days (pilot, teaser slice, finish freeze, element benches). Each kept the same maker (a code agent), the same judge (a score out of 10) and the same tools. So each got the same result.

**Where you are right.**

- A district is mostly common parts: buildings, roads, dividers, trees, shops, poles, carts. Build each part once, properly, then place it. This is how Watch Dogs 2 was built: kits for the common building styles, a tool that lays kit pieces along each building edge, and props and decals placed by rule along roads.
- Make each thing standalone, look at it in several lights, with its wear built in, then put it in the street and check once. Studios call the first half "look dev". We skipped it. You described the correct pipeline. We have not been running it.
- "Why did you build the people too dark in the first place?" Fair. A ten minute check on a neutral stage would have caught it on day one.
- The game does not look appealing yet. The frames agree with you.

**Where you are wrong, or only half right.**

- **"Which we have already made in a prop builder."** We have a prop builder. It builds props from code shapes, and only 24 of 345 kinds are approved. The parts that fill the frame (walls, shop fronts, ground, roofs) were never made as assets at all. So we do not yet "know how each element should be shown". That library is the work.
- **"Using Blender."** Blender is used for three things today: one trim sheet, fitting clothes to bodies, and converting car files. No prop and no shop front has been made in Blender. Your Blender list of 2 Dec (`harness/design/BLENDER_TASKS.md`) is parked with the line "nothing here runs yet". I think you believe it is running. It is not.
- **"Stains can be built with the asset."** Half right. Wear that comes from the object's own shape (worn edges, dirt in grooves, rust at the foot) is baked into the asset. The stain on the ground under it, and the damp band where a wall meets the footpath, cannot live in the asset's texture, because that pixel belongs to the ground. The fix gives you what you want anyway: each asset carries its own small contact set (a ground stain and a soft shadow) that is placed with it automatically.
- **"Then just one check."** True for an ordinary street. A hero street also needs a dressing pass and a lighting pass on top of the kit. In studios that is a named step, not a check.
- **"Finished quickly."** The honest number for the golden street by the right method is about 4 weeks of work, not days, and our estimates have slipped before. But you will see proof in about 3 days (three known assets, old beside new, in four lights) and a finished 40 m corner in 9 to 11 days. If the corner is not good, we know in a week and a half, not in three more weeks.
- **Watch Dogs 2.** It had 50 building kits, several studios and more than two years (sources in section 1). On consoles it ran at 30 frames a second (general knowledge, not from a fetched source). We can match its method and its read at walking distance on hero streets. We cannot match its asset count, or its people at 1.5 m. We are also asking for 60 frames a second on a laptop, and we are already over our own frame line.

**The plan in a few lines.**

1. Stop the fault list work. Keep the people lane going with two changes: scanned cloth, and a 3 m bar in place of 1.5 m (section 4.10, task 6).
2. Build two tools first: a look-dev stage (fixed lights, grey ball, colour chart, a photo beside) and the Blender bake path with wear from baked maps. About 3 days.
3. Prove it on one small "beautiful corner": 40 m of the Chowk mouth, finished to the end, day and evening. About 6 to 7 days. You say yes or no on two frames.
4. Roll the same kits over the rest of the golden street, then the landmark edges, the cost pass and your sign-off walk. About 10 to 12 days.
5. In the second lane: finish people, then the air and life pass (roofs, dark lanes, haze, far lights, far traffic, kites and pigeons).
6. Then the same kits fill the map. A new district needs a facade kit only when its building style is new.

You decide seven things (section 4.9). Each has a default, so nothing waits.

## 1. How the reference games build a city

### 1.1 The pipeline, step by step

| # | Step | What it is | Source |
|---|---|---|---|
| 1 | Research and style list | Watch Dogs 2: the team studied 33 districts and 36 architectural styles, shot over 200 hours of architecture video and built 50 modelling kits, each with its own textures. Research ran over more than two years | Vice interview with the art lead: vice.com/en/article/watch-dogs-2-turns-san-francisco-into-a-playground (read) |
| 2 | Greybox | Artists block the city out in grey first, then swap grey boxes for the kit that fits the neighbourhood. Mafia 3: proxies "can sit for months", over 30 layout rounds | 80.lv, Lincoln Hughes (Watch Dogs 2 environment artist): 80.lv/articles/building-urban-playgrounds-for-video-games (read); 80.lv/articles/hidden-design-decisions-behind-believable-open-world-cities (read) |
| 3 | Beautiful corner | The smallest area in the engine at near final polish, art only, built early to test the art direction and the team's ability to finish. "Indistinguishable to a non-developer from shippable art" | ryantreadwell.com/post/beautiful-corners (read); stage order by Tim Cain: wnhub.io/news/programming/item-42480 (read) |
| 4 | Kits | A kit per common building style, sized to memory. Skyrim: 2 kit artists made 7 kits in about 2.5 years; a kit goes concept, proof (1 to 3 weeks), greybox, build-out (months), polish. Sunset Overdrive: one fixed trim sheet layout so a small team could texture fast | gamedeveloper.com/design/skyrim-s-modular-approach-to-level-design (read); gdcvault.com/play/1022323/The-Ultimate-Trim-Texturing-Techniques (read) |
| 5 | Placement by tool | Watch Dogs 2: a building tool lays kit recipes along the edges of a top-down footprint. Road splines carry material and prop recipes: bins at every intersection, a street light every 15 m, random road decals. The Division: a footprint plus a kit per wall tile. Spider-Man: Houdini made each block | 80.lv Hughes (read); 80.lv/articles/division-pt-1 (read); yahoo.com/lifestyle/em-marvel-apos-spider-man-161641128.html (read) |
| 6 | Asset look dev | Assets are viewed alone under several known lights before anyone judges them in a scene, so an asset fault can be told from a lighting fault. Unity ships a Look Dev viewer for exactly this. Engines ship validators that flag base colours outside a safe range | docs.unity3d.com/2018.3/Documentation/Manual/LookDev.html (read); docs.unity3d.com/2020.1/Documentation/Manual/MaterialValidator.html (read) |
| 7 | Wear and grounding | Wear masks are generated from maps baked off the model: edge wear from curvature, dirt from occlusion, ground dirt from a position map ("accumulated from the ground up"). Big stains and cracks stay out of repeating textures and are placed as decals | Adobe Substance docs (snippet); polycount.com/discussion/comment/2565340 (snippet); 80.lv/articles/005cg-001agt-sanxia-street-1940-modular-approach-trim-sheets-decals (read; a student project, not a studio) |
| 8 | Lighting and post | GTA V: a low detail reflection cubemap redrawn every frame, four shadow cascades, half resolution ambient occlusion, light shafts into depth fog, a filmic tonemap, bloom, eye adaptation. Watch Dogs 2 on PC: three ambient occlusion options, soft shadows, ray-marched fog, screen-space reflections. Spider-Man: a light grid with a cubemap per 16 m for bounce light, about 4 reflection probes per 128 m tile, lamps placed by rule | adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/ (read); nvidia.com/en-us/geforce/news/watch-dogs-2-graphics-and-performance-guide/ (read); dtf.ru/gamedev/765306 (read; a Russian summary of the GDC 2019 talk) |
| 9 | Life | Watch Dogs 2: crowd attractors placed by designers and at run time, over 700 reaction rules in a spreadsheet. Spider-Man: Houdini placed traffic, pedestrians and small scenes per block | gamedeveloper.com/design/how-spreadsheets-power-civilian-ai-in-watch-dogs-2 (read) |
| 10 | The far and high view | GTA V: a far district is one draw call of about 2,500 triangles; every distant night light is a tiny instanced quad; distant cars are two headlights. Spider-Man keeps a lowest detail city always loaded, fakes rooms behind windows, and pushed fire escapes, water towers and cabs hard ("crank it to 100") | adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/ (read); kotaku.com/spider-mans-windows-are-amazing-1828975723 (read); yahoo link above (read) |

Not found in any source: Watch Dogs 2's bounce light method, its far view method, its team size, how long one block took, or a studio saying in so many words "we gate assets on look dev". Those gaps are stated, not filled.

### 1.2 Numbers worth keeping

- **Base colour range.** Substance PBR guide: nothing darker than 30 sRGB (50 to be strict), nothing brighter than 240. Unity's validator: 50 to 243 for non-metals. Base colour holds no lighting. Sources: adobe.com/learn/substance-3d-designer/web/the-pbr-guide-part-2 (read); Unity validator (read).
- **Scanned surfaces.** A senior material artist: scanned colour is the best source of real values; mix scans with hand work for control. 80.lv/articles/josh-lynch-a-personal-take-on-scanned-materials (read).
- **Reuse is fine.** inFamous shipped with 12 environment artists and two car models. They were "surprised how little people cared about repetitious buildings". gamedeveloper.com/game-platforms/gdc-i-infamous-i-open-world-trickery (read). Skyrim's lead: players notice repeated clutter before repeated architecture.

### 1.3 The minimum set that decides whether a street frame reads like Watch Dogs 2

My synthesis from the sources above and from reading 11 reference frames in `harness/design/reference/games/` beside our 9 day views. "Ours" is the state on main today.

| # | Parameter | What the reference frames show | Ours today |
|---|---|---|---|
| 1 | Big masses apart in tone | Ground, walls, openings and sky are three or four clearly different tones. Colour sits on a neutral base as accents | Ground, walls, kiosks and bollards share one salmon tone. In `pd01_chowk_mouth_w` 98 percent of coloured pixels are warm red to orange. The owner's own photo of that spot has grey road, red stone, white rails, dark verandahs, green and blue |
| 2 | Relief that catches light | Every surface inside 30 m has a normal and a roughness map | Scanned sets are on for the ground since today. On walls they are off (`surfaceSets.walls: false` in the game state) |
| 3 | Depth of fronts | Frames, sills, cornices, balconies, awnings stand 10 to 60 cm proud. Openings are dark | Flat faces with drawn windows. Four library facade pieces exist, on one block |
| 4 | Broken roofline | Tanks, stair heads, parapets, boards, wires against the sky | Kit buildings have some. The old city mass is flat tops |
| 5 | Wear in three layers | In the asset (edges, grooves, foot), at the contact (wall foot, kerb, under props), and decals (leaks, posters, patches, litter). Dozens a frame | Layer 1 is shader noise. Layer 2 does not exist. Layer 3 is placed (3,925 marks) but the critic reads "stickers" on clean ground |
| 6 | Street furniture rhythm | A light every 15 m, a bin at each corner, something every few metres of frontage | Good on the market strip. None on the open ground that fills five views |
| 7 | People | 20 to 40 inside 40 m in a market, doing things, varied outlines | 40 to 75 in view by day. Stiff arms, clean bright clothes. Almost none at night |
| 8 | Vehicles | Moving and parked, a believable mix, sitting on the road | Fine by day inside the zone. Rickshaws on disc wheels. Thin at night |
| 9 | Light | Clear sun to shade step, soft contact darkening, warm bounce in shade, sky in the glass | Sun 2.3, one flat ambient colour 0.5, screen-space occlusion and a low quality screen-space bounce. Nothing baked, no probes. No reflection in windows |
| 10 | Depth in the air | Near crisp, middle a little lifted, far hazy but with shape | From 70 m the haze is one beige sheet past 300 m. No height falloff (`fog_height_density = 0.0`) |
| 11 | Night | Lit windows, signs, pools under lamps, headlights, far points of light | Dark and empty at 22:00. Few lit windows in the corridor views |
| 12 | Small motion | Cloth, leaves, birds, steam | Birds. Little else |
| 13 | From above | Roof clutter, dark lanes, block colour variety, far movement, far lights | Flat single tone roofs, no lanes, no movement outside two zones |

One honest note. I measured brightness and colour on our day views, on the reference frames and on six dated Delhi photos. In overall brightness and warmth our frames are closer to the Delhi photos than Watch Dogs 2 is. So the grade is not the main gap. The gap is local: relief, depth, layers, contact and life. A darker, punchier grade is a taste choice for you (section 4.9, item 5).

## 2. Our pipeline as it really is, side by side

### 2.1 Step by step

| Studio step | Ours today | Evidence | Gap |
|---|---|---|---|
| Research, style, references | Done well | `STYLE_BIBLE.md`, target frames, dated photos with licences | None |
| Greybox | Done well, signed | Map signed 18 Nov | None |
| Beautiful corner | Named on 15 Nov as the golden street. Never taken to final. It is 1.44 hectares, nine views and 135 punch rows | `ELEMENT_FINISH_PLAN.md` section 4 | A corner is 40 m and two frames. Ours is a junction beside a monument forecourt |
| Kits | 8 area kits in `game/world/kits/kits.json`. Their meshes are built by `kit_modules.gd` in code at boot. Walls are 512 px noise masks | Content audit section 1 | No authored kit. Watch Dogs 2 had 50 |
| Materials | 78 entries in `game/data/materials.json`, all procedural. 12 scanned sets fetched on 1 Dec | My count today; `game/assets/surfaces/` | Scans exist but are off on walls |
| Asset making | A kind is a GDScript file with `build(lod)`. Some have a high detail build that our own baker turns into normal, occlusion and curvature maps. Wear is then drawn by the shader at run time from those maps and noise | `tools/assets/props_build.mjs`, `prop_bake.mjs`, `lib_surface.gdshader` | No modelling tool, no painted or scanned wear, no wear states |
| Look dev | None. The intake checks triangles, texel density and collision. The critic sheet is shot in the street, in the street's light | `tools/assets/intake.mjs`, `tools/reality/jobs.mjs`, `tools/look/bench.mjs`; a search of the repo finds no grey ball, colour chart or base colour check | The whole step is missing |
| Placement | Blueprints, recipes, instancing, a layers pass. Works. PD-02 was laid out in 10 builder hours | Content audit section 6 | None. This is the part we do like the studios |
| Dressing pass | 26 decal rules. No hand pass | `game/data/wear_decals.json` | Decals sit on clean surfaces and read pasted |
| Lighting pass | Sun, one ambient colour, screen-space occlusion and screen-space bounce (low quality), plain depth fog, filmic tonemap, a grade table. Lamps by rule at night | `game/render/styles/stylised_b.tres`, `light_afternoon.tres` | No baked or probe light, no baked occlusion, no reflections, haze with no height falloff |
| Life | Two zones only (`game/data/traffic/zones.json` calls itself "the seed of the P3 traffic system"). Elsewhere: static people and parked two-wheelers from the dressing | Game state today: zone pd01 107 agents alive; plain district 0 to 4 in view | City-wide life is parked in P3 |
| Far and high view | Far shells and a skyline ring. Sun shadows end at 240 m | `far_ring.gd`, light presets | No roof detail, no far lights, no far traffic |
| Review | An 8 line score per object from a Sonnet verifier, bar 7.0 or 7.5 | `harness/reports/critic/` | Studios review frames by eye against reference. A score inside its own noise (about 0.3) is a poor gate |

### 2.2 How a prop is made today, in plain words

1. An agent writes a GDScript file that stacks boxes, prisms and lathes. Example kinds: `handcart`, `bollard_striped`, `stall_tarp`.
2. A headless Godot run exports it to a model file. For 20 or so kinds a second, more detailed code build is baked to maps.
3. The intake checks size, triangles and texel density. It does not look at the thing.
4. The game's shader adds dust, chips and rust at run time from the baked maps and noise.
5. A sheet is shot where the prop stands in the street, day and night, beside a photo. A verifier scores it.

So the answers to your direct questions are:

- **Is a prop ever looked at alone under several lights before placement?** No. It is first seen in the street, in the street's light, at 15:00 and 22:00.
- **Is ground contact wear built into the asset?** No. The baked occlusion map includes the ground plane, which is good. But the dirt itself is shader noise, and nothing puts a stain on the ground under the prop.
- **How are buildings and fronts made?** By code at boot, on noise walls. Four baked facade pieces exist. None came from Blender.

### 2.3 Why were the people built too dark, and why did nobody catch it

The record is in `harness/state/decisions.md`, 1 and 2 Dec.

1. On 1 Dec (P2-704) skin colour was set by fitting. The builder took a street photo, read the colour of a sunlit cheek, and changed the skin's base colour until the game's cheek, in the game's 15:00 sun, matched that pixel.
2. A photo pixel is light times skin times camera exposure. Our game light and exposure were never calibrated. So the error of our light went into the skin. The dark half of the range landed at a lightness of 17 to 27, where measured Indian skin is 30 to 66.
3. Round 3 (P2-738) added a per-sex gain of 1.2 and 0.86 "so each test face's own lit day cheek sits on the swatch". That was a second patch on the same mistake.
4. It was judged on a pad, facing the sun, at one hour. Never in shade. Never at night. Never in the street. The street swap was step 10 of a 25 step plan.
5. You saw it on 2 Dec. The fix that day (P2-782) did the right thing: base colour from published skin measurements, not from a lit pixel.

The same mistake, earlier, on a building: the Red Fort stone was set to a dark mauve "tuned so that the 15:00 sun and grade turn it red-brown". In shade it went purple, and you saw that too (decisions.md, entry "2026-11-25 P2-364: the Red Fort stone": "too dark in daytime ... almost dark purple").

The rule that stops this class for good: **base colours come from measurement or scans and are checked against a range. They are never tuned to fix a lit pixel. If a correct asset looks wrong in the game, the light is wrong.** A look-dev stage with a grey ball makes that visible in ten minutes.

### 2.4 Why we keep re-fixing the same things

1. **The fix lands in the view, not in the thing.** A fault is seen in one of nine views and patched for that view. The cause (the wall material, the kit piece, the light) stays. The content audit measured it: 85 re-scores, median gain 0.06.
2. **The method has a ceiling and we keep pushing on it.** Code surfaces sit at about 5.7 to 6.8. The bar is 7.0 or 7.5. So every look task ends "partial" and breeds a round 2. Today: hair 6.75 to 7.13, ground material 6, ground wear 4 to 5, kurta 6.31. There are 47 open partials.
3. **Colours are tuned against an uncalibrated light**, so a fix at 15:00 breaks at 22:00 or in shade (section 2.3).
4. **Each element is finished against its neighbours' unfinished state.** A clean prop on clean ground gets "wear 3". Dirt on the ground under a clean wall reads as a sticker.

### 2.5 Why the air view has no life

Read on the five air views in `2026-12-03_air/`.

1. **Roofs.** From 70 m, roofs are about 60 percent of the frame. Ours are flat planes in one cream or salmon tone with a few small boxes. Real old Delhi roofs are the busiest surface in the city: black water tanks, stair heads, parapets, washing, tin sheds, dishes, coolers, plants.
2. **No lanes.** The gaps between buildings are the same tone as the roofs. Nothing darkens with depth, so the city does not read as streets and blocks.
3. **Nothing moves.** `air_plain_oldcity_day`: 0 traffic agents in view. `air_plain_daryaganj_day`: 4. Moving life exists only in zones pd01 and pd02.
4. **Haze.** The fog has no height falloff. From above you look through all of it, so everything past 300 m is one beige sheet. Sun shadows stop at 240 m, which flattens the rest.
5. **One palette per zone.** Whole districts are one colour family. From the air the real city is a patchwork: white, cream, blue, pink, bare brick, grey cement.
6. **Open ground is bare.** The fort lawns and the forecourt are one flat tan with no grass, paths, people or wear.

Where there is life, it reads. In `air_chowk_w_day` the Chowk mouth with its stalls, rickshaws and people looks like a place. The method works where it has been applied. It has been applied to 150 m.

### 2.6 Why buildings look bad

1. Walls are flat faces with noise for plaster and brick. No relief, so the sun has nothing to catch.
2. Fronts have no depth. Windows are drawn on. Openings are not dark.
3. One colour family per zone, so a row of buildings reads as one long block.
4. No lower edge. Walls end bare on the footpath: no plinth, no damp band, no dirt line.
5. Roofs are empty.
6. The fix was started and stopped. The content audit's facade library was planned as 21 pieces for the pilot and about 195 for the city. Four were built, by code, on one block. That block cannot be seen in the fixed view it was judged in ("the tracer changed the 3 m view a little and is invisible in pd01_market_fp_n"). On that evidence the orchestrator recommended pausing the pieces, and you agreed (P2-766, 2 Dec). So the main cure for "buildings look bad" has not been tried properly yet.

## 3. Root causes, ranked

The shares are my judgement from the frames and the scores. They are not measured.

| # | Root cause | Kind | Share of the look gap | Evidence |
|---|---|---|---|---|
| 1 | Surfaces and shapes come from code and noise, not from modelling, scans and baking | Look | About 35 percent | 246 of 345 kinds code made; walls and ground at 5.7 by use; today's dust and stains |
| 2 | No one owns the frame: tone of the big masses, depth, what fills the view. Light has only a weak screen-space bounce, no baked occlusion, no reflections | Light and art direction | About 25 percent | Five views half bare ground; one salmon tone; flat shade; haze sheet |
| 3 | Life runs in two zones; roofs and open ground are empty; night is dark | Life | About 20 percent | Air views; zones file; night sheet |
| 4 | No look-dev step, so asset faults and light faults are mixed, and colours are tuned to one light | Pipeline | About 10 percent of the look, most of the rework | Skin, fort stone, cloth sheen at night |
| 5 | The unit of work is a fault in a view. The gate is a score. The plan changes every day. The Mac runs at a load of 12 to 38 | Process | About 10 percent of the look, most of the calendar | 135 punch rows; 47 partials; four plans in three days; my own shoot run needed a boot retry |

### 3.1 Why the audits of 1 and 2 Dec did not fix this

They were right about the diagnosis. Here is what happened to each cure.

| Plan | Its cure | What happened |
|---|---|---|
| 1 Dec content audit | An authored library: scanned sets, trim sheets, baked facade pieces, a ground kit, decals. A 16 task pilot ending in a blind A/B and a verdict | Three rounds went on a 0.3 ms cost line first. The pieces were still built by code. The tracer went on a block the test view does not show. The A/B packet and the verdict tasks were skipped. Facade pieces and the ground kit were parked on 2 Dec. So the experiment never reached its own end |
| 2 Dec practice audit | Freeze to one slice. Done is a frame. Tracer first. Source ladder | The freeze worked: only golden tasks ran. But the work list became 135 fault rows across 18 frames, which is "fix it in the view" again. The source ladder was written as a rule and not enforced by any tool |
| 2 Dec owner rule on Blender | "I don't want code where we are using code to make and build things as a compromise, because we have Blender" | Saved as a list. Parked until you ask again. Code versions were frozen "as they are". The next day builders were asked to finish wear and cloth anyway, and they used the only tool they had: shader code |
| 3 Dec element plan | One element at a time, on a bench, day and night, with wear | The right unit. But the bench stands in the street, not on a neutral stage. The maker and the method did not change. The gate is still 7.0 on a score that code surfaces have never passed. Result today: every round under its bar |

The pattern: each plan changed **what** was worked on or **where** it was judged. None changed **how the thing is made**. The builder agent's tools are GDScript and shaders, so the output is GDScript and shaders. Until the tool changes, the result will not.

Two smaller reasons. No plan was allowed to run three days before the next one replaced it. And every plan was written by the same system that failed the last one, with no owner-visible proof step in between.

## 4. The plan

### 4.1 The pipeline, one page

Every element (a facade piece, a kerb, a pole, a cart, a tree, a kurta) goes through the same four stations. Nothing skips one.

| Station | What happens | Who judges | Output |
|---|---|---|---|
| **1. Make** | Source ladder, in this order: a CC0 scan or model that fits; else model it in Blender (script, headless) with real bevels and a high detail version; never GDScript shapes for anything seen inside 30 m. Bake normal, occlusion, curvature and position maps. Build wear from those maps with scanned grunge textures, not noise: worn edges, dirt in grooves, a dirt gradient up from the foot, rain streaks down from top edges. Three wear states: new, used, old | Automatic checks only: triangles, texel density, base colour inside 30 to 240 sRGB, no lighting in the base colour | A model with its maps, three wear states, and its contact set |
| **2. Look dev** | The asset stands alone on the look-dev stage. Fixed rig, four lights: noon sun, open shade, dusk, night under one street lamp. A grey ball, a chrome ball and a colour chart stand beside it, with a 1.75 m figure for scale. Four angles at 3 m and one at 10 m. The dated Delhi photo sits on the same sheet | An independent reader lists what differs from the photo. No score. The asset passes when the list has no row a player would notice at 3 m | One sheet per asset. A passed asset is locked |
| **3. Place** | Rules place it: the kit recipe for facades, road and kerb recipes for street furniture, the area class picks the wear state and tint. The contact set is placed with every instance | Tests on counts and overlaps, as now | The street |
| **4. One check in place** | The fixed frames of the place, day and evening, before beside after. Faults are routed: to the asset (fixed once, everywhere), to the rule, or to the light. Never patched in the view | You, on the frame. The look-judge may list faults. It does not pass or fail | A short punch list, one round |

**The contact set** is how your "stains built with the asset" idea is done. Each asset's data names a ground stain decal, a soft contact shadow and, for wall pieces, a damp band at the foot. They are authored once with the asset and travel with it. A tea stall brings its own spill and soot. A pole brings its own paan corner.

### 4.2 Keep, redo, drop

| Keep as it is | Why |
|---|---|
| The map, streaming, the bake, blueprints, kit recipes, instancing, the layers pass | Placement is the part we do like the studios |
| Traffic and people simulation, signals, the zone system | It works where it runs. It needs to run in more places |
| The MakeHuman bodies and rig, the imported cars | Sourced assets. Our best lookers |
| Your images: boards, doors, shutters, shop rooms, bark and leaves | "Where your own images sit, the game looks best" (2 Dec audit) |
| The 12 scanned surface sets, the trim sheet and its Blender bake, the decal placement system and its CC0 decal sources | Right method. Under-used |
| The day cycle and lamp system, the dailies sheet, the bench tool (as the in-place check), the heavy lock, snapshots, one PR per task | They cost little and catch real faults |

| Redo | How |
|---|---|
| Facade modules of the old city kit (today `kit_modules.gd` code meshes) | About 18 Blender pieces on the trim sheet and scanned plaster and brick |
| Walls | Scanned sets on by default on walls, with a foot band and per building tint |
| Every code prop a golden view shows inside 30 m, about 15 to 20 kinds | Through station 1. Source first: Poly Haven has 176 CC0 props and 20 trees |
| Roofs | A roof kit and roof surfaces (section 4.5) |
| Tree crowns | Sourced or Blender grown trees with your leaf image |
| Cycle rickshaw, e-rickshaw, bus | Sourced models, not code |
| Cloth | Scanned fabric and real print patterns, folds from a one-time cloth settle in Blender (rows F1, F2 of the Blender list) |
| Decal art | Soft edged, multiply blended, with normal and roughness. Fewer, larger, with a cause |

| Drop | Why |
|---|---|
| Shader noise as the source of any surface, stain, dust or fold | It is the ceiling |
| The 8 line score as a gate (7.0, 7.5). The critic keeps writing what differs | A number inside its own noise bred 47 partials |
| The 1.5 m bar for crowd people | Watch Dogs 2's crowd does not hold 1.5 m either. Crowd is judged at 3 and 10 m. Only the three leads are judged at 1.5 m |
| The 135 row punch list as the work plan | It returns as a short list after each kit is placed |
| Per task cost gates | Cost is measured at each step end in a quiet window |
| The boilerplate acceptance lines (owner eye rule by rule, random walk shots, target frame compare on every task) | They cost a verifier's time and did not catch the clothes or the skin |
| "Night" judged only at 22:00 | A bazaar at 22:00 is shut. Judge the lit evening too |
| New plan documents | This is the last one until a step ends |

### 4.3 Tools to build first

| Tool | What it is | Days |
|---|---|---|
| **T1. Look-dev stage** | A new scene (`--scene=lookdev`) and one command, `node tools/look/lookdev.mjs <asset>`. Mid grey floor plus a strip of real street ground. Four fixed lights that are the game's own day cycle at 12:00, open shade, 18:30 and 22:00 under one lamp. Grey ball, chrome ball, 24 patch colour chart, scale figure. The sheet puts the photo beside. It also prints the base colour range check | 1 |
| **T1b. Light calibration** | Use the stage's grey ball and chart to set the game's sun, sky fill and exposure so a mid grey card reads mid grey in sun and a believable step darker in shade. This fixes the light once so assets stop being bent to fit it | 0.5 to 1 |
| **T2. Blender asset path** | Rows A1 to A3 of `BLENDER_TASKS.md`: high to low bake (normal, occlusion, curvature, position), wear from those maps with scanned grunge, bevel and weld pass, three wear states, out through the existing intake. Proven on three assets you know: the handcart, the striped bollard, one shop bay with a shutter | 1.5 to 2 |
| **T3. Contact sets** | A `contact` block in each asset's data, placed with every instance by the decal layer that exists | 0.5 to 1 |

T1 and T2 run side by side in two lanes. About 3 days in all.

### 4.4 Light and post, to reach the read

Ordered by what each buys for its cost. We have no room for full real time bounce light (the engine's heavier methods cost milliseconds we do not have): the street already costs 9 to 11.2 ms of GPU against a 12 ms line.

| # | Change | What it buys | Cost |
|---|---|---|---|
| 1 | **A baked sky visibility map per tile.** Made offline from building footprints and heights. World shaders read it by position: narrow lanes get less and cooler sky light, open roads more | Lanes go dark and deep from the street and from the air. The city reads as fabric. This is the cheapest stand-in for bounce light we can afford | One texture read. About 1.5 days |
| 2 | **Occlusion baked into every piece** (comes free with T2) and a soft contact shadow under props, cars and people | Things sit on the ground. People stop looking pasted, most of all at night | Near zero |
| 3 | **Two tone ambient**: sky colour from above, ground colour from below, warm in sunlit streets | Shade stops being one flat grey. Undersides of awnings and balconies warm up | Near zero |
| 4 | **Haze with height.** Thick near the ground, thin above, a slightly cooler far tint. Keep Delhi's dust at eye level | The air view gets its distance back. Street views keep their haze | Near zero |
| 5 | **Sky in the glass.** Window panes reflect a fixed sky image by day; the room images show through at night | The biggest single "alive" cue on a facade by day | Small |
| 6 | **Roughness from the scans**, a wet gutter line, polished wheel paths | The road catches light at dusk and night | In the sets already |
| 7 | **Evening.** Lit windows by share, signs that glow, shop light spilling onto the footpath, far points of light as tiny instanced quads, headlight pairs on far cars | The night frame fills up | About 2 days |
| 8 | **Grade.** One A/B for you: today's grade beside a slightly deeper one | Your taste call | 1 hour |

### 4.5 The air and life pass

| # | Item | What it is | Days |
|---|---|---|---|
| 1 | Roof kit | Black water tanks in two sizes, stair head, parapet ring, cooler, dish, washing line, tin shed, plants. Made once through stations 1 and 2. Placed by rule on every building of the map, cheap far versions | 2 |
| 2 | Roof surfaces | Three scanned roof sets (stained cement, tile pieces, tin) with a per building tint and stain | 0.5 |
| 3 | Block colour variety | Each area class gets a mix of wall colours per building, not one family | 0.5 |
| 4 | Dark lanes and haze | Items 1 and 4 of section 4.4 | counted there |
| 5 | Far traffic | Cheap instanced cars on the arterial lanes of the loaded ring, outside the zones. Two lights each at night | 1.5 |
| 6 | Sky life | Kites over the old city, pigeon flocks circling roofs, flags, smoke from food stalls. Cheap, and very Delhi | 1 |
| 7 | Open ground | Grass, worn paths and people on the fort lawns and the forecourt | 1 |

City-wide walking people and full traffic zones stay in P3. Items 5 and 6 are the cheap version that makes the air view move now.

### 4.6 The order, and what you see at each step

Two lanes, as now. Days are working days of both lanes. Section 4.8 gives the honest calendar.

| Step | Lane A (city) | Lane B (people, then air) | You see | Days |
|---|---|---|---|---|
| 0 | The orchestrator applies your answers to section 4.9, parks the open punch tasks, unparks the Blender rows | Same | This file | 0.5 |
| 1 | T1 look-dev stage and light calibration | T2 Blender path on three known assets, then T3 | **A sheet: handcart, bollard and shop bay, old beside new, in four lights, beside photos.** This is your "is this the way" check | 3 |
| 2 | **The beautiful corner: 40 m at the Chowk mouth** (plots C1 to C4, views `pd01_chowk_mouth_w` and `pd01_chowk_to_fort`). Ground kit there, the old city facade kit, shop dressing, contact sets, light items 1 to 5 in place | People to the 3 m bar: scanned cloth and prints, cloth settle, arm swing, dust from textures. Then the cycle rickshaw as a sourced model | **The same two frames every evening, day and lit evening.** At the end you walk 40 m in the play copy and say yes or give a list. One fix round | 6 to 7 |
| 3 | Roll the kits over the corridor: market fronts, the crossing, the stand, the fort side kerb. Street furniture through station 1 in batches of 6 to 8. Trees | The air and life pass (section 4.5) on the pilot | **The nine views, day and evening. Three air views, before beside after** | 5 to 6 |
| 4 | Landmark edges (Lal Mandir, fort wall, Lahori forecourt), the short punch list, evening and night fill | People and vehicles rollout, driver and rider bodies | The street walked and driven, day, evening, night | 3 to 4 |
| 5 | Cost pass in a quiet window: people level of detail, draw call merging, far sets | Same | The frame numbers. Then your sign-off walk (P2-165) | 2 |

**What makes the golden street finished.** In every one of the nine views, day and evening: no code box inside 30 m; every front has depth, a foot and a roofline; ground with relief and wear that has a cause; people who read as Delhi people at 3 m; cars on the road with lamps at night; lit shops in the evening; something small moving. Plus three air views that read as a living city block. Plus your yes. The 135 old rows are not the test. The frame is.

**Why the corner is at the Chowk mouth.** It is inside the golden target ("plus the Chowk mouth"). It is the one place in the corridor where fronts stand close on both sides. It is already our best view. The wide road by the fort is a hard place to prove a building kit, because buildings are 40 m away and half the frame is road. No map change is needed.

### 4.7 How the same kits fill the map

| Kit | Made | Used |
|---|---|---|
| Ground kit, street furniture set, roof kit, trees, people, vehicles, contact sets, light | Once, at the golden street | Everywhere. These are the "common throughout Delhi" parts you named |
| Facade kit | One per building family. The golden street gives the first (old city shop house) | About 5 more for the map: gali housing, colonial arcade (Connaught Place), Lutyens walls and bungalows, modern office, mixed midrise and flats. About 3 to 4 days each once the path is proven |
| A district | Placement (measured: 10 builder hours for PD-02), then half a day of dressing and one frame check | The signed estimate of 721 to 1,179 builder hours for 82 zones stands. The kits add about 20 days on top. That is 2 to 3 months with two lanes. I do not claim less until the corner gives measured rates |

World items you mentioned for later (barricades, poles, side skirts, carts, scooters): they are the street furniture set. Each goes through station 1 and 2 once, then every district gets it by rule.

### 4.8 Time, honestly

| Step | Working days, both lanes |
|---|---|
| 0 and 1: tools and the proof sheet | 3 to 3.5 |
| 2: the beautiful corner, people to the bar | 6 to 7 |
| 3: corridor rollout, air and life | 5 to 6 |
| 4: landmark edges, evening, rollouts | 3 to 4 |
| 5: cost and sign-off | 2 |
| **Sum** | **19 to 22 working days** |

- First proof you can judge: day 3.
- The finished corner: day 9 to 11.
- The golden street: about 4 weeks on these numbers. Our estimates have slipped about 2 times before. The corner step is where that risk shows early. If the corner takes 12 days instead of 7, I will say so then and re-cut the list. I would tell people "the corner around mid December, the street in the first half of January".
- Two things would shorten it. A quiet Mac during lanes (load was 12 to 38 while I worked; one of my two game runs needed a boot retry). And allowing CC-BY models, which saves modelling days on rickshaws, carts and trees.

Risks and the fallback for each:

| Risk | Fallback |
|---|---|
| Scripted Blender modelling is slow for ornate shapes (jaali, carved bollards) | Source first. Then your image baked as relief. Carving stays for landmark tasks |
| The corner reads European because the scans are | Tint to our palette (the sets already do this) and let Delhi decals, boards and wires carry the place. If it still fails, swap sets, not the method |
| Frame cost rises past the line | The cost pass is a named step. The first levers are known: people level of detail (people cost 0.75 to 2.07 ms against 0.6) and draw calls (about 3,000, were 1,620 on 27 Nov) |
| Agents drift back to shader fixes | The intake refuses a new asset with no source record and no look-dev sheet. That is one small tool change in T1 |

Honest ceiling. A warm, layered, clearly Delhi street that holds at 3 m by day and in the evening, and a block that looks alive from 70 m. Close to Watch Dogs 2 in how the street is built up. Behind it in bounce light, in people up close and in the number of unique pieces.

### 4.9 What you decide (the default applies if you say nothing)

| # | Decision | Default |
|---|---|---|
| 1 | Unpark the Blender list. Rows A1 to A3, C1 to C3 and the golden rows of B become the main method now | Yes. Your words of 2 Dec already say it |
| 2 | The beautiful corner is the Chowk mouth, 40 m, two frames. The rest of the golden street follows from its kits | Yes |
| 3 | The crowd is judged at 3 and 10 m. Only leads at 1.5 m | Yes |
| 4 | "Night" is judged at a lit evening (about 19:30) as well as 22:00 | Both are shot. The evening frame is the one on the sign-off sheet |
| 5 | The grade: today's, or a slightly deeper one | You see one A/B at the corner. Today's stays until you pick |
| 6 | Sources: CC0 only, or CC-BY as well (a credit line in the game). AI 3D generation costs credits | CC0 only. No paid generation |
| 7 | The Mac during lanes: close Docker and other heavy apps, or accept the slower pace | Apps stay open, as you said on 2 Dec |

One more, at the end of step 2, with numbers in hand: the frame line. Today's rule is 12 ms for graphics at 60 frames a second. The GPU cost itself is 9 to 11.2 ms and the game's own CPU work is 5 to 5.8 ms (P2-770). A 60 frames a second frame is 16.6 ms, so a graphics line near 14 ms may still hold 60. That must be measured before it is promised. It would pay for wall relief and roofs. That is your call, and it is not needed before the corner.

### 4.10 The first tasks (for the orchestrator to add after the owner's words)

Each is one system, one builder run or two, with its own proof. Builders on Opus. No score gates.

```
[1] Look-dev stage and base colour check
Scope: scene lookdev, tools/look/lookdev.mjs, a base colour range check in the intake. No street work.
Accept: 1. one command draws a sheet for an asset id: 4 lights (12:00 sun, open shade, 18:30, 22:00 under one lamp),
           4 angles at 3 m and one at 10 m, grey ball, chrome ball, 24 patch chart, 1.75 m figure, the photo beside
        2. the intake prints each material's base colour range and refuses under 30 or over 240 sRGB (exceptions listed)
        3. sheets drawn for handcart, bollard_striped and facade_window_bay as they are today (the "before")
Agent: builder. About 1 day.

[2] Light calibration on the stage
Scope: light presets and exposure of stylised_b only. Views: the stage, plus pd01_chowk_mouth_w day and night.
Accept: 1. the grey ball's sunlit side reads near mid grey (sRGB 110 to 130) at 12:00 and its shade side is a clear
           step darker; the sun to shade ratio is printed and set from the dated Delhi photos (a starting target,
           not a gate to loop on)
        2. the chart's neutral and skin patches are printed beside their published values in open shade, with the
           offset the tonemap adds
        3. pd01_chowk_mouth_w before beside after, day and night, read by the builder; no asset colour was changed
Agent: builder. About 0.5 to 1 day.

[3] Blender asset path with wear from baked maps (BLENDER_TASKS.md A1 to A3), proven on three known assets
Scope: tools/assets/*_blender.py and its node wrapper; kinds handcart, bollard_striped, one shop bay with a shutter.
Accept: 1. one command per asset: bevelled high model, baked normal, occlusion, curvature and position maps,
           wear from those maps with scanned grunge (no noise function), three wear states, intake green
        2. look-dev sheets old beside new for the three assets; an independent reader lists what still differs
           from the photo at 3 m
        3. builder hours per asset printed (the first measured Blender rate)
Agent: builder. About 1.5 to 2 days. The owner is shown the three sheets.

[4] Contact sets
Scope: a contact block in asset data (ground stain, contact shadow, wall foot band), placed by the wear decal layer.
Accept: 1. the three assets of task 3 carry a contact set; placed at 5 spots at the Chowk mouth
        2. 3 m shots day and night, before beside after: no hard edged blot, no repeat inside 10 m
        3. decal cost at the Chowk mouth printed with the load
Agent: builder. About 0.5 to 1 day.

[5] Old city facade kit, part 1: six pieces for the beautiful corner
Scope: Blender pieces on the old city trim sheet and the scanned plaster and brick: open shop bay with shutter box,
       shut shop bay, door bay with step, window bay with chhajja and grille, balcony bay with iron rail, parapet
       with stair head. Wall sets on by default for these pieces.
Accept: 1. six pieces through task 3's path, each with a look-dev sheet beside a dated Chandni Chowk photo
        2. one 12 m test front of plot C1 assembled by the kit recipe, shot in pd01_chowk_mouth_w and at 3 m,
           day and evening, before beside after
        3. triangles and texel density inside the intake lines; builder hours per piece printed
Agent: builder. About 2 to 3 days. Parts 2 and 3 (12 more pieces) follow at the measured rate.

[6] People lane, changed: the crowd to the 3 m bar
Scope: the five bench people. Scanned fabric and print textures, one cloth settle per garment in Blender (rows F1,
       F2), arm swing, dust and fade from textures. The 1.5 m cells leave the acceptance.
Accept: 1. look-dev sheets of the five people in four lights, beside their photos
        2. the bench sheet at 3 and 10 m, day and night: no sheen, folds read, no pinned arms
        3. people cost at pd01_crossing_chowk printed with the load
Agent: builder. About 3 to 4 days in the people lane, beside tasks 1 to 5.
```

Then the planner writes the corner assembly, the rollout, the air and life pass and the cost pass from the rates these tasks measure.

## 5. What we stop doing

1. **Making surfaces, stains, dust and folds from shader noise.** Station 1 or nothing.
2. **Writing GDScript shapes for anything a player sees inside 30 m.** Code shapes stay as blockout only.
3. **Tuning a base colour to fix a lit pixel.** Fix the light. The stage shows which one is wrong.
4. **Accepting an asset nobody has seen alone in four lights.**
5. **Gating look work on a score.** The reader lists what differs. You and the frame decide.
6. **Working fault rows view by view.** A fault goes to the asset, the rule or the light.
7. **Judging crowd people at 1.5 m.**
8. **Judging a tracer in a view that cannot see it.** Every proof names its two frames first.
9. **Parking the cure after one weak trial.** A method is dropped only after its own planned end test.
10. **Re-planning inside a step.** The plan changes at a step end, or when you say stop.
11. **Asking for sign-off, or offering "recommended" options, before the step's own done list is met.**
12. **Per task cost gates and the three boilerplate acceptance lines.**
13. **Counting progress in tasks closed.** The count that matters is assets locked and frames you said yes to.

## 6. Limits of this analysis

- The shares in section 3 are judgement.
- The brightness and colour comparison used screenshots and photos of different scenes. It supports "the grade is not the main gap" and nothing finer.
- The research found no public source for several Watch Dogs 2 details (section 1.1). I did not fill those from memory.
- The day estimates rest on prop rates measured on 1 Dec (0.3 to 1.2 builder hours a piece by code) and on no measured Blender rate yet. Step 1 gives the first real rate.
- The air views were shot at a machine load of 12 to 38, by day only. Night air views were not shot in this run.
- No task was added and no rule was changed. Section 4.9 and the first tasks are for the orchestrator to apply after your words.
