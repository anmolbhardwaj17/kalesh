# World logic: does this scene make sense?

Anmol 2026-11-14: "understanding the environment, the logic behind it, if it's logical or not, scientifically things are in the right place or not." A frame can be pretty and still wrong: light with no source, a pole in the air, a dry road in the rain. This file is the rulebook. Every look builder and verifier reads it next to OWNER_EYE.md and FIDELITY_BAR.md. Two layers check it: automatic checks in the bake and the game (numbers, every run), and the look critic, who answers the questions below for every critic pass.

## 1. Light and shadow
- Every light on a surface has a visible source, and every source lights what is near it. A continuous strip gives even light; a lamp gives a pool; a shop sign glows on the pavement under it.
- Emitters glow (bloom, emissive) and are brighter than what they light. Nothing glows that has no power.
- Sky light only reaches where the sky is visible: none inside tunnels, subways, rooms, under flyovers and deep galis (darker, lit by their own lamps).
- Sun shadows all point the same way, match the sun's height for the hour, and every object casts one (or has a reason not to).
- Night: street lamps, signs, windows and vehicles are the light; lamps that are on at night are off by day; lit windows vary, not all at once.

## 2. Gravity and support
- Nothing floats. Every pole, sign, wire, lamp, tank, AC unit, balcony, bridge and prop rests on or hangs from something that can hold it, and the contact is visible (base plate, bracket, pier).
- Wires run from pole to pole or pole to building, sag between supports, and never end in the air.
- Water runs downhill: drains at low points, puddles in dips and potholes, river and canal surfaces flat and below their banks, wet streaks below whatever drips.
- Ramps and stairs are walkable or drivable: road grades about 6% or less on ramps, steps 15 to 18 cm high, every stair reaches a floor or a door.

## 3. Scale and proportion
- Doors about 2.1 m, floors about 3 to 3.5 m, kerbs 15 to 20 cm, bollards about 0.6 to 0.9 m, cars about 1.5 m tall and autos about 1.7 m, lane widths about 3 to 3.5 m, people 1.5 to 1.85 m.
- Text on signs is readable at its intended distance and sized for it (road signs big, shop boards medium, posters small).

## 4. Cause and effect in wear and weather
- Wear follows a cause: rust streaks below iron (railings, grilles, AC brackets), soot near traffic, kitchens and generators, damp at the wall base and under leaks, fading on sun-facing walls, polish where hands and feet go, grime highest at street level.
- Weather is consistent everywhere at once: if it rained, all open ground is wet and reflective while ground under covers stays dry; dust and haze grow with distance at one rate.
- Time is consistent: shadow length, sky colour, open or closed shutters, crowd size and lit lamps all agree on the hour.

## 5. Urban logic
- Every door leads somewhere and is reachable (no door into a wall or into the air without a stair).
- Shops face the street; signs face the people who read them; road signs face oncoming traffic on the correct side; signals stand at stop lines.
- Lamp posts stand on kerbs and medians, never in a running lane; bollards are where vehicles are kept out; zebra crossings meet kerb ramps or gaps.
- Parked vehicles sit on the correct side, off running lanes, in plausible spots (outside shops, at stands); autos queue at stands near stations and markets.
- Roofs have what Delhi roofs have (water tanks, railings, dish antennas, clothes lines), and AC units have a drip line and a pipe.
- Crowds gather where there is a reason (shops open, a station, a temple), and thin out where there is none.

## 6. Physics in motion
- Vehicles sit on their wheels on the road (no sinking or hovering), lean and pitch the right way on turns and brakes, and collide with what they can see.
- Cloth, flags, smoke and dust move with one wind direction.
- Water and wet surfaces reflect what is above them.

## Coplanar layers (no z-fighting or flicker, by construction)
Owner 2026-11-14 and 15: no z-fighting anywhere, "by construction, using AAA techniques" (P2-076). Two drawn faces that meet in one plane flicker as the camera moves: the depth test cannot tell which is in front, and floats 4 km from the origin carry about 0.5 mm of error.
- **No two faces in one plane.** Layered parts of a face (paint, posters, plaster patches, a window card, a board, a trim, a SURF image on a kit face) sit at a fixed step off the face below from the shared layer table, `game/world/kits/layers.gd`: the smallest step is 4 mm, one step per layer (paint 4 mm, poster 8 mm, board or panel 12 mm, trim 16 mm). Never place a layer at the base plane, and never at less than one step from the face it covers. The same holds for parts that touch: a pier beside a reveal, a band on a skin, a sill under a reveal's floor, a transom over a mullion: one sits a step behind or proud of the other, never in its plane.
- **Paint, posters, stains and road marks are projected decals (Godot Decal) or a layer of the base surface's material**, not floating quads where that can be done. A quad layer that stays follows the table.
- **A layer ends where its face ends.** A band that meets a bend (a tunnel wall into its soffit curve, a wall into a sill) stops short of the bend or follows it: a flat quad crossing a curved face at a shallow angle flickers along the line where they cross.
- **Cut-outs, never backing cards.** Posters, decals and boards with a transparent edge use alpha scissor or alpha hash (or a mesh cut to the shape), so no grey card shows round them.
- **Wall paint and posters only on solid wall**: kept clear of windows, doors, openings and signs (the owner's ITO wall, 2026-11-15).
- **One face per surface between pieces.** Merged and welded meshes; two pieces that touch share an edge, never a face (a box flush on another box's face is a duplicate face). LOD levels of one object never draw at once except in the fade band, and there the far level sits a step behind the near one along the view ray (landmark_haze.gdshader `depth_push_m`), so the cross-fade never fights.
- **The bake keeps the same rule.** A wall run (a fort wall, a landmark's wall line) is one mitred strip, never a box per piece that reaches past its ends (`tools/bake/landmarks/massing.ts` `Tris.strip`). Two flat roofs never share a plane where their footprints overlap: the later one (id order) is lifted 10 cm (`tools/bake/roofplanes.ts`, buildings and landmark massing). The same building in the registry twice gets one body. A regularised footprint that folds over itself or doubles back is refused. A ground skirt whose two sides swap heights along its edge is split where they cross (no bow tie). Two barrier nodes on one spot build their posts once. Facade module origins are stored tile-relative without the vertex snap, so bays and floors meet on one line.
- **Kit pieces that repeat (bays, floors, steps, wall pieces) meet, never overlap.** Steps are slabs stacked on each other, not blocks from the foot; a course or band along a wall piece is exactly the piece long; a band round a tier stops a layer under the tier's top. An offset across a facade module (its x) is scaled by the bay width (as little as 0.43), so it uses `layers.gd` ACROSS (1 cm), not STEP.
- **One finish step for every built mesh (round 3).** Every kit module, small plot prop and landmark or infra recipe goes through `game/world/kits/mesh_finish.gd` before it becomes a surface: no face without area, no two faces facing the same way within 3 mm of one plane where they overlap (the part under the winning face is cut away; a finer LOD detail is lifted one layer step instead, so the far level keeps no hole), equal vertices welded. A face that repeats on an instance scaled across (a facade bay, 0.43 at least) is judged at that scale, and a module that reaches past its bay keeps that part only where its copy in the next bay does not draw the same plane. `game/tests/test_mesh_finish.gd` runs the coplanar audit over every module, recipe and plot piece: a new overlap fails the build, not the scan (plot walls and large props, built per tile while streaming, are held to a recorded count until they are built to meet). Hand authoring still follows the layer table; the finish is what makes a miss impossible to ship.
- **Safety net, not the fix:** a per-layer depth bias on an overlay material is allowed only on top of a real step, never instead of one. Reversed-Z depth stays on (Godot 4.7 desktop), the near plane stays sensible (5 cm or more), and a floating origin comes before the map grows (P7-002).
- **Checked by** `node harness/bin/shimmer.mjs` (VERIFY.md gate set): the flicker scan (scenario `shimmer_scan`: every benchmark board view with no moving actor plus the coverage views of `harness/data/shimmer_views.json`, each surface drawn as a code colour nine times with a +-1 mm nudge along the view ray, so an edge never moves and two surfaces within 2 mm of each other swap pixels; target zero flipping pixels, its own fixture must flip first) and the coplanar overlap audit (two faces within 1 mm and 1 degree that overlap by more than 1 cm2; target zero over every placed kit near the views, every kit piece the ring loads, and every baked tile: `shimmer.mjs tiles`).

## How it is checked
- Automatic (every bake and quick run, cheap): a support check for props and fittings (a ray down or to the nearest wall finds a holder within a few cm), wires end on supports, emitters have a light within their radius or a baked glow, interiors and tunnels have the sky ambient masked, scale ranges per prop class, drains at low points, sign facing within 45 degrees of its readers or of oncoming traffic, lamp posts not on running lanes. Failures are listed with place and id, like the map health report.
- By eye: the look critic answers every heading above for each critic pass, with a shot per finding. A clear break of this rulebook fails a look task, the same as a missing feature.
