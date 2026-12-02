# Vehicle platform: one chassis system, replaceable bodies, damage, mods

Written 2026-11-24 by the planner (replan RP-63). Status: design, not built. Tasks P2-323 to P2-347 build it in the car lane.

The owner's words (2026-11-24, inbox mmwuw73bf): "Should we build the car on our own? All the cars can have same kind of chassis and inner mechanics and all. ... we can make it proper, like the wheels would be proper, the suspension would be proper, and we can modulate each and everything ourselves. And on top of that, we will put the bodies. ... later on car modifications and all as well. ... I want damage and all as well in these cars ... if it hits somewhere, the bumper is damaged and all that kind of stuff." First car: "Scorpio-style SUV". On the plan: "cars building shuld be divied in what parts and how and all so we can build car on top of that that body will be replacable andsome chassis modidfcation will codme as well based on body change like wheelbbase, suspension engine prower and all". On quality (inbox mmwuwisi5): "But do we have any alternative? For example, if the car body doesn't look high quality,".

Read with: TECH.md "Vehicles (V2)", GAME.md "Vehicles and driving" and "Movement and camera feel", FIDELITY_BAR.md rows 2 and 15, STYLE_BIBLE.md "Vehicles", decisions.md 2026-11-24 "Own car platform".

## 1. The idea in one table

A car is four things. Each can change without the others.

| Layer | What it is | Where it lives | Who changes it |
|---|---|---|---|
| Platform code | The V2 raycast vehicle plus the drivetrain, the visible running gear, the assembler, damage | `game/vehicles/` and `game/vehicles/platform/` | Builders |
| Chassis spec | Numbers of one chassis family: suspension, engine, gearbox, wheels, brakes, exhaust, and the ranges it can stretch to | `game/data/vehicles/platform/chassis/<id>.json` | Data |
| Body pack | Named part meshes with mount points, a damage setup and the chassis numbers the body needs. Built in code or imported from a model file (section 6) | `game/data/vehicles/platform/bodies/<id>.json` plus code or a `.glb` | Data, code or an import |
| Build sheet | One car's choices: paint, rims, bumpers, ride height, engine stage, plate | `game/data/vehicles/platform/cars/<id>.json`, and the save for the player's cars | Data, later a shop |

`fit(chassis, body, sheet)` turns the three data files into the tune the vehicle steps with. Nobody writes a tune file for a platform car by hand.

The first chassis is `ladder_suv` (a frame under the body, engine in front, drive to the rear). The first body is the Scorpio-style SUV. Its parody name is Mahabali Bichhoo, body id `suv_bichhoo`, car id `suv_bichhoo`. No real brand marks anywhere. The delivered model `model_veh_scorpio_n` ("Bichhoo-N") stays in traffic as a stand-in until the platform car replaces it.

## 2. Chassis spec as data

One JSON file per chassis family. Units: metres, kilograms, newtons, seconds, rpm. Front is -Z, right is +X, up is +Y. No mirroring: a left part is built with its own vertex order, never with a negative scale.

| Block | Fields | `ladder_suv` values |
|---|---|---|
| `fit` (how far it stretches) | wheelbase range, front and rear track range, ground clearance range, tyre radius range | 2.55 to 2.95, 1.40 to 1.62, 1.40 to 1.62, 0.16 to 0.26, 0.33 to 0.40 |
| `mass` | chassis mass without body, its centre height, its share on the front axle, unsprung mass per corner | 1,050 kg, 0.48 m, 0.56, 45 kg |
| `front` suspension | kind, ride frequency, damping ratio in bump and rebound, travel up and down from the ride position, anti-roll bar rate, bump stop | double wishbone with coil, 1.25 Hz, 0.28 and 0.55, 0.10 and 0.11 m, 22 kN/m, last 25 mm at 4 times the rate |
| `rear` suspension | the same fields | live axle with coils, 1.45 Hz, 0.28 and 0.55, 0.11 and 0.13 m, 8 kN/m, the same stop |
| `roll` | roll gradient the body should show | 5 degrees per g |
| `steering` | turning circle kerb to kerb, Ackermann share, steer rate and return, speed cut | 10.8 m, 0.8, 1.1 and 1.85 rad/s, as the V2 car |
| `engine` | id, idle, redline, torque curve points, engine braking, cylinders, fuel | `d22_130`: 800, 4,500, (800, 180) (1,200, 250) (1,600, 300) (2,800, 300) (3,750, 247) (4,500, 190) N m, 45 N m at the redline, 4, diesel. Peak power 97 kW at 3,750 rpm |
| `gearbox` | ratios, reverse, final drive, efficiency, shift up and down rpm, shift time | 4.10, 2.25, 1.40, 1.00, 0.80, 0.66; 3.90; 3.73; 0.88; 3,900 and 1,500; 0.3 s |
| `drive` | layout and front share | rear drive, 0 (options: front, rear, all with a share) |
| `wheels` | tyre size, rim size, wheel mass | 235/65 R17 (radius 0.369 m, width 0.235 m), 17 x 7, 28 kg |
| `tyres` | the V2 grip numbers per axle (grip, side stiffness, side damping, handbrake grip) | start from the V2 car's, tuned in the drive feel task |
| `brakes` | target stop from 100 km/h, front share, handbrake share, disc size (drawn) | 43 m, 0.65, 0.5 of the rear, 0.30 m |
| `drag` | rolling resistance | 0.015 (the body gives the drag area) |
| `exhaust` | pipes, side, tip diameter, sound character | 1, rear right, 60 mm, diesel four with a soft silencer |

Why real units: the numbers of a real car go in and its real performance comes out, with no gear by gear tuning. Checked by hand for this spec with a 1,870 kg car: 0 to 100 km/h in about 12 s and a top speed near 165 km/h. The real car does about 13 s and 165 km/h. The engine task proves this with a probe.

Springs are given as a ride frequency, not a rate. The fit turns it into a rate from the weight on that corner: rate = (2 pi f)^2 times the sprung corner mass. For this car that is about 28 kN/m in front and 32 kN/m at the rear. Springs are preloaded: travel is measured from the loaded ride position, so a soft spring does not eat the travel.

## 3. How a body declares what it needs, and how the chassis adapts

The body file has a `needs` block. The fit reads it.

| Body says | Fit does |
|---|---|
| Wheelbase, front and rear track | Puts the four hardpoints there. Outside the chassis range the fit fails with a named error, and a test catches it |
| Wheel arch centres, radius and width | Checks the tyre fits with 25 mm to spare at full bump, else shortens bump travel and says so |
| Ground clearance at the sill | Sets the ride position |
| Body mass, its centre (height and distance behind the front axle), its box for inertia | Adds chassis and body and sheet masses. Works out total mass, the centre of mass, the inertia and the weight on each axle |
| Drag area (Cd times frontal area) | Aerodynamic drag, so the top speed comes from the power |
| Engine choice from the chassis list | Uses that engine. A heavier body is slower with the same engine, as it should be |
| Tyre size if it differs | New radius and width. Gearing and the speed per gear follow |
| Camera hints (height, length) | Chase camera height and distance for this body (a 2.0 m tall SUV needs a higher camera than the 2.05 m close chase) |

What follows on its own after a body swap, with no hand tuning:
- Spring rates and dampers, from the ride frequency and the damping ratio and the new corner masses. The ride feels the same.
- Anti-roll and the roll share, from the roll gradient.
- Brake force per axle, from the stop target and the new mass.
- Steering lock, from the turning circle and the wheelbase. The inner front wheel turns more than the outer (Ackermann).
- The collision shape: two convex hulls from the body (lower body and cabin) in place of the one box.

The body may override any fitted number in an `overrides` block (for example a sporty body with 1.6 Hz springs). The build sheet may then shift a few of them inside limits (section 9).

## 4. Running gear you can see

The owner asked for proper wheels and suspension. On the player's car these are real moving parts. In traffic they are part of the merged mesh.

- Wheel: tyre with a sidewall bulge and shoulder blocks, rim (a design from a small rim list), brake disc. It spins with its own speed: it locks under the handbrake and spins up on a hard launch.
- Knuckle: upright and brake caliper. It steers and moves with the hub, and does not spin.
- Front corner: lower and upper arm that pivot at the frame, a coil spring and damper that stretch between their two mounts. The drawn spring length is the physics length.
- Rear: one axle beam that sits between the two rear hubs and tilts with them, two springs and dampers, a prop shaft.
- Frame: two rails, cross members, engine sump and gearbox as one lump, fuel tank. One static mesh.
- Exhaust: pipe along the frame, silencer, tip at the body's exit point.

Budgets for the player's car: one wheel 1,800 triangles, the whole running gear 4,500 more, at most 18 draw calls without the body. Arms, springs and the frame hide past 25 m and cast no shadow.

## 5. Engine, gearbox and exhaust

- Engine speed comes from the driven wheels through the gear and the final drive. Below the launch speed the clutch slips and the engine holds about 1,400 rpm.
- Wheel force = torque at that rpm times gear times final drive times efficiency, divided by the tyre radius, shared by the driven wheels. The V2 grip circle then limits it as today.
- Shifts by rpm with a 0.3 s pause. Engine braking with the foot off. Drag and rolling resistance are real forces.
- The engine has no visible inner parts. It is a torque curve, an rpm, a health number and a sound.
- Sound: a loop bank (idle, low, mid, high, each on and off load), cross-faded and pitched by rpm and throttle. Placeholder loops are made by a small synth tool from the engine's cylinder count and fuel. Real recordings are requested from the owner with `assets.mjs sfx-add` and never block.
- Exhaust picture: a thin haze at idle, a dark puff on a hard throttle (diesel), heat shimmer behind the tip only at golden hour and in the afternoon (STYLE_BIBLE). Engine stages change the note and may add a pop on lift-off.

Old tunes keep the old gear table. A tune with no `drivetrain` block steps exactly as before.

## 6. Body sources and fallback

The platform does not care where a body's meshes come from. Everything after the body pack (assembly, LOD use, damage, mods, save) reads only the pack.

**The body pack contract**
- `needs`: section 3.
- `parts`: named part meshes. Each part has up to four levels of detail, its material classes, a mount (fixed, hinge with pivot and axis and limits, or clips), and a damage setup (how deep it dents, how it breaks, how strongly it holds, its mass).
- `mounts`: named points (section 7).
- `hulls`: two convex collision hulls.
- `source`: `code` or `import`, with the licence and credit for an import.
- One check for both sources, `body_pack_check`: the parts a car must have are there, pivots lie inside their parts, budgets hold, classes are valid, every loose edge has a flange, mounts are present.

**Source A: built in code.** Section 8. This is the first choice for the Bichhoo, because parts made this way have clean shut lines, exact pivots and cheap levels of detail.

**Source B: imported from a model file.** A game-ready model the owner buys or provides, or an AI 3D model made from his photos and then cleaned up. The intake path is a body mode of the existing vehicle build (`tools/vehicles/build.mjs`, which already scales, strips brand marks, sets classes and makes levels of detail):
1. Scale to metres from the real length, front to -Z, wheels on the ground. Brand marks dropped as today.
2. Every material becomes a vehicle_b class. Textures go to the atlas or into vertex colour.
3. A parts map (`tools/vehicles/bodies/<id>.parts.json`) names the parts. A part is picked by node or material name where the file has separate objects. A fused mesh (an AI model) is cut by boxes and planes drawn in the map. Triangles on a cut are split. Each cut edge gets a 6 mm dark flange, so a shut line reads and a fallen part has an edge.
4. Pivots and mounts: from the map, or worked out (a door hinges on the front edge of its box, a bonnet on its rear edge). Mount points measured from the mesh (wheel centres, arch radius, lamp centres).
5. The file's own wheels are the visual wheels (owner 2026-11-25: "I hope we'll use the proper wheels now from these models that I've shared"; the same rule for every model the intake takes). One rim and tyre per side, centred on its hub axis (spin about X), the caliper apart; drawn on the platform's wheel node (it spins, steers and rides with the suspension), the caliper on the hub. Its radius and width go into the needs, so the fit uses the real tyre. Centre cap marks are erased. The physics wheel stays the platform's. Levels: 1,800 triangles a wheel at the player level, merged into the traffic levels.
6. Messy or opaque glass is replaced by clean glass parts cut along the same outline.
7. The damage channels are written per vertex (section 8, "Format").
8. Levels of detail per part with locked borders, so gaps do not open, then one far proxy. (Built: level 1 locks the border vertices where two parts meet, `tools/vehicles/body/lods.mjs touchLock`; locking every open border of an imported file costs more triangles than the level has.)
9. `needs` is measured from the mesh. Mass comes from a table by kind unless the map gives it.
10. The pack is written as one `.glb` (nodes `part_<id>_l0` to `_l3`, the pack data in the scene extras) and must pass `body_pack_check`.

**Update 2026-11-25 (owner, replan RP-80):** the owner chose the import over the code body ("I feel importing a 3D model would be a better idea rather than making it from scratch"). The gate below is history: the Bichhoo body is P2-344 from the Scorpio N file, judged by the same critic; P2-341 is its finish.

**The quality gate on the Bichhoo body.** The code-built body is scored by an independent critic against the reference photos (section 10). If it is under 7.0, or any line is under 6, after 2 rounds, the lane stops polishing it and switches to source B (task P2-344). The code body stays in the game as the stand-in until the import passes. Nothing else changes: chassis, damage, mods and the drive feel are the same.

**What the owner would need to provide for the fallback** (asked for only if the gate trips, and never waited for):
- Best: one model file of the SUV, `.glb` or `.fbx`, with doors, bonnet, tailgate, bumpers, glass and lamps as separate objects or at least separate materials. 30,000 to 300,000 triangles. A licence that allows a free public game (CC0, CC-BY with credit, or a bought licence that covers games). Real badges in the file are fine: the intake strips them.
- Or: an AI 3D model made from his photo set (the eight angles of section 10), as he did for the lead characters. It arrives as one fused mesh. We cut it into parts, so shut lines are less crisp than a built model.
- If he provides nothing: the intake uses the Scorpio-N file he already gave (`assets_inbox/vehicles_raw/2022_mahindra_scorpio-n.glb`, CC-BY, 1.35 M triangles), split into parts. It is a newer shape than the classic one, and it is already the traffic stand-in.

## 7. The body built from named parts

Parts of a car body. A body may leave some out (a two door car has two doors).

| Part | Mount | When hit | Max dent |
|---|---|---|---|
| `bumper_f`, `bumper_r` | 4 clips | Hangs from one end (up to 20 degrees), then falls | 6 cm |
| `bonnet` | Hinge at the rear edge, latch in front | Latch gives: it flaps up with the wind above 40 km/h. Flies off above 90 km/h | 12 cm |
| `door_fl`, `door_fr`, `door_rl`, `door_rr` | Hinge on the front edge | Swings open in turns, then falls. Also opens for getting in (P3-005) | 8 cm |
| `tailgate` or `boot` | Hinge from the body file (the Bichhoo's is side hinged) | Bounces, then falls | 8 cm |
| `wing_fl`, `wing_fr`, `quarter_l`, `quarter_r` | Fixed | Dents only | 8 cm |
| `roof`, `sill_l`, `sill_r`, pillars | Fixed | Dents only | 10, 4 and 2 cm |
| `glass_screen` | Bonded | Cracks. Never falls out (laminated), so the driver stays readable | none |
| `glass_rear`, `glass_door_*`, `glass_quarter_*` | In its panel | Cracks, then shatters and is gone | none |
| `lamp_head_l/r`, `lamp_tail_l/r`, `lamp_fog_l/r`, indicators | In the body or bumper | Cracked lens, then dead (no glow, no light at night) | none |
| `mirror_l`, `mirror_r` | Clip | Folds, then falls | none |
| `grille` | Clips | Cracks, then falls | 3 cm |
| `plate_f`, `plate_r` | 2 screws | Hangs by one screw, then falls | none |
| `clad_*` (arch flares, side cladding, footstep) | Clips | Falls | 3 cm |
| `arch_liner_*`, `interior` (dash, wheel, seats, door cards, floor), `roof_rails`, `wipers`, `handles` | Fixed | No damage of their own | none |

Mount points every body gives: the four wheel arches; body mounts on the frame; hinge frames; door handles (where a character gets in); five seats with hip point and facing; steering wheel; driver's eye; every lamp with position, facing and colour (for the headlight pool and the real lights near the camera); plate mounts; exhaust exit; fuel filler; tow points; roof rack and bull bar points for mods; camera hints.

Lamps on the player's car are driven by state: low and high beam, brake, reverse, hazards.

## 8. Building a body in code, and what carries it

This is the hard part: GTA level body surfaces with no artist. The technique is a loft, not boxes.

1. **Three profiles as data.** Traced from the reference photos: the side view (roof line, bonnet line, belt line, shoulder line, sill line and the nose and tail curves), the top view (half width along the length at the sill, the shoulder and the roof), the front view (how the side leans in above the belt line and how round each corner is).
2. **Sections.** At each station along the length the three profiles give one closed cross-section with a fixed number of points: sill, body side, shoulder, belt line, roof edge, roof centre, with a radius at each corner. Stations sit 3 to 6 cm apart where the shape curves and 20 to 40 cm where it is flat. Smooth curves between stations.
3. **Skin.** The sections are joined into one smooth quad grid with normals from the surface. A sharp feature line is two rows 8 mm apart, not a broken normal.
4. **Panels.** Cut lines in the grid's own coordinates make the parts. Grid lines are moved onto the cuts first. Each part's border is pulled in 2 mm (a 4 mm gap, 6 mm at bumpers) and rolled inward 7 mm with a 3 mm radius, so a gap is a soft dark line and a fallen part has thickness. Inner faces are the dark class.
5. **Cut-outs.** Wheel arches are circles cut in the side with a lip flared out 12 to 25 mm and a dark liner behind. Glass is the grid above the belt line between the pillars, set in 4 mm with a 15 mm rubber edge. Lamps and the grille are recesses with their own parts inside.
6. **Add-on parts** from shared builders: bumpers (their own small lofts across the width), lamp units (lens, bowl, bulb), grille slats, mirrors, handles, wipers, cladding, plates with text, roof rails, the interior tub.
7. **Levels of detail by building again**, not by cutting triangles away: the same profiles with fewer stations and points. All levels share one vertex buffer, as `vehicle_models.gd` expects.

**Profile schema** (P2-331, `game/vehicles/platform/body/loft_profile.gd`). A body file's `profile` block, metres, front -Z, the origin on the ground at mid wheelbase on the centre line, y up (the frame of the traced Bichhoo profile). Lines are `[z, value]` or `[z, value, r]` polylines front to rear; a vertex with `r` gets a corner of that radius, one without is as round as its legs allow, `0` is a crease. Every corner is a quartic curve that meets its lines with no curvature, so the stripe test shows no kink at a join.
- `side`: `top` (the centre top line: bonnet, screen, roof, back screen, boot deck), `bottom` (the lower edge), `belt` (where the side rolls into the glass, or onto the bonnet and boot deck), `shoulder` and `swage` (the upper and lower side lines), `nose` and `tail` (the end faces, top to bottom; vertical in this version: a raked face is refused with `loft_raked_end` until the Bichhoo shell needs it).
- `top`: `sill`, `shoulder`, `roof` (the roof edge) as half widths.
- `front`, each a number or a `[[z, value], ...]` table on a monotone cubic through its keys (flat at the end keys, no overshoot, no stop at every key): `lean_deg` (the side above the shoulder leans in), `side_lean_deg` (between swage and shoulder), `crown_m` (roof and deck crown), `bow_m` (the side bulge), `lip_m` (the underside lip).
- `radii`, the same forms: `sill_m`, `belt_m`, `roof_edge_m`, `swage_m` and `shoulder_m` (when not a feature line), and the ends: `nose_plan_m`, `nose_top_m`, `nose_bottom_m` and the `tail_` ones (each corner reaches 2.12 r onto the end face and along the body; `nose_len_m` and `tail_len_m` give one length along the body for all of them).
- `features`: the side lines drawn as creases, two rows 8 mm apart at the player level (`shoulder`, `swage`).

A short example (the full fixture is `game/data/vehicles/platform/bodies/test_saloon.json`):

```json
"profile": {
  "side": {"top": [[-2.25, 0.95], [-1.05, 0.985, 0.9], [-0.25, 1.42], [0.4, 1.455], [0.95, 1.39], [1.6, 1.03, 0.4], [2.25, 1.04]],
           "bottom": [[-2.25, 0.30], [-1.7, 0.21], [1.7, 0.21], [2.25, 0.33]], "belt": [[-2.25, 0.79], [-0.7, 0.91], [1.3, 0.925], [2.25, 0.87]],
           "shoulder": [[-2.25, 0.67], [2.25, 0.75]], "swage": [[-2.25, 0.55], [-1.4, 0.44], [1.4, 0.45], [2.25, 0.57]],
           "nose": [[-2.25, 0.95], [-2.25, 0.30]], "tail": [[2.25, 1.04], [2.25, 0.33]]},
  "top": {"sill": [[-2.25, 0.80], [-1.2, 0.85], [2.25, 0.81]], "shoulder": [[-2.25, 0.84], [-1.1, 0.88], [2.25, 0.85]],
          "roof": [[-2.25, 0.62], [-0.6, 0.70], [1.0, 0.70], [2.25, 0.62]]},
  "front": {"lean_deg": 14.0, "side_lean_deg": 3.0, "crown_m": [[-1.0, 0.03], [-0.2, 0.05]], "bow_m": 0.012, "lip_m": 0.2},
  "radii": {"sill_m": 0.1, "belt_m": 0.06, "roof_edge_m": 0.18, "nose_plan_m": 0.2, "nose_top_m": 0.06, "nose_bottom_m": 0.05},
  "features": ["shoulder", "swage"]
}
```

The Bichhoo (P2-339) has its `profile` in this schema, made by `tools/vehicles/profile_trace_lib.mjs loftProfile` from the traced points plus the hand set `loft` block of its picks file: the raked grille and tailgate become the steep ends of the top line over short vertical end faces at the traced nose and tail tips, the bottom line runs under the arches (the panel cutter cuts them), and the shoulder is a crease. The lines as picked (raked nose and tail, the front section, 15 stations) stay in the body file's `traced` block, and the traced outlines in metres in `trace.outline`, which the audit also lays the skin over.

The loft (`loft.gd`): stations are z planes placed by the lines' arc length, their turning and how fast the section's corners change; each half section is built from its key points with those corners and resampled to a fixed point count in six sub spans anchored on the corners' apexes; the grid gets normals from the surface (the section's own tangent across the tangent along its grid line, from a second section 1 mm along at the player and traffic levels; the chord to the neighbouring stations below) and (u, v) of its own (u 0 at the nose to 1 at the tail, v 0 at the right underside lip to 1 at the top centre to 2 at the left lip); the left half is the right one built again with x negated (never a negative scale); the ends are flat faces filled without slivers; a feature strip has vertices of its own with one normal across, so a crease draws as a crisp line. Levels (player, traffic, 1, 2) are built again with fewer stations and points; all four build in about 105 ms and are cached per body id.

What keeps the stripes clean (P2-331 round 2): every line is read between its dense points on a cubic over their tangents (read straight, the slope turns in steps of a degree: a stair along the body); the limits on a corner's reach and the section's clamps are smooth minimums (a hard min puts a kink across the stripes where it hands over); tables are monotone cubics (smootherstep stops at every key, which bends the stripes there); stations and section points are spread mostly by length, the turning second (a flat panel between sparse rows shows its triangles); the stripe material fades to grey where a pixel spans a stripe pair. A stripe that still turns tightly is the shape itself: the A pillar, where the roof edge turns from the side glass onto a sloped screen, keeps nested loops on any section loft. The audit: `node tools/vehicles/audit.mjs <body>`.

**Panels schema** (P2-332, `game/vehicles/platform/body/panels.gd`). A body file's `panels` block: `rects` in the skin's own coordinates on the right half, `z` along the body and `w` round the half section (0 the underside lip, 1 the sill corner's apex, 2 the swage line, 3 the shoulder line, 4 the belt corner's apex, 5 the roof edge's apex, 6 the top centre; between two anchors w runs on the section's arc). First match wins; `part` names the right side's part and `left` its mirror, a rect reaching w 6 is one part across both halves; `glass: true` rects are openings for a glass part (`parent` mounts it in a door). Every rect edge inside the body is a cut. `gap_m` (4 mm), `bumper_gap_m` (6 mm where a bumper meets a panel), `glass_d_m` (9 mm a side where glass meets the roof: the roll and the 15 mm rubber edge). `recesses` cut pockets in the end faces (`end` nose or tail, `x` and `y` on the face, mirrored when x > 0, `depth_m`) for the lamps and the grille. `hinges` names a part's turning edge (`front` or `rear`) and `limits_deg`. The arches come from the needs (`arch_radius_m`, round the wheels at full bump). A cut lies on grid lines, so a panel is whole cells: each cut is two lines d either side (half the gap plus the 3 mm roll), held along the surface row by row; rows follow the section's turning (9 degrees a row at the player level), columns the loft's stations, dense at the end corners. Every border rolls 3 mm in 2 rows to a dark flange 7.5 mm under the skin; one side of each cut runs a dark sloped ledge under the slot so no light shows through; the hidden underside lip is a plain flange. The audit: `node tools/vehicles/audit.mjs <body> --panels`.

**Part builders and the fittings schema** (P2-333, P2-334, `game/vehicles/platform/body/parts/`). A panelled body's `fittings` block puts the add-on parts on its built skin (`fit.gd`, `fit_trim.gd`); every point comes from the skin (`sweep.gd` lookups), so the same data fits any shape.
- `lamps`: a unit per recess and side (`lamp.gd`): `cells` of the recess rect (`u` across from the inner side of the right lamp, mirrored on the left; `v` up), each a `reflector` (a closed bowl with a bulb at its focus) or a `projector` (a lens dome on a dark barrel in a shallower bowl), its lamp role (1 low, 2 high, 3 tail and brake, 4 reverse, 5 indicator, 6 fog) and lens colour (clear, red, amber); `sub_u` lets two units share one pocket (the head lamp and the indicator); the lens is its own glass part `lens_<lamp>` (classes 5 to 7: vehicle_p_glass draws a tinted lens that glows with the lamp's state). The lamp mount is the low beam's centre (the player's head lamp spots sit there, `assembler.gd pool`). A pocket 45 mm deep gives a unit about 42 mm from the lens front to its deepest point. A unit may carry a `shell` (`lamp_shell.gd`, P2-333 round 2): the lamp as the photos show it, a swept outline laid on the skin (columns `[x, y_bot, y_top]` from the inner end out round the body corner, sampled from the parent part and the `skin` parts so it can wrap over a panel gap onto a wing or quarter): a dark housing open over the pocket with a skirt into it, a dark wall round the outline, strips (a light signature, a light bar, a chrome line, each with its lamp role) and `chevrons` (slanted LED bars), and the lens as one sheet 14.5 mm proud, 3.5 mm inside the wall. The lens touches no body surface: glass and body draw as two meshes, so a contact between them flickers (the flicker scan); the housing and the skin share one mesh and may meet. A `led` cell is a shallow stepped cavity with no bulb. The far levels carry one coarse sheet in the lens colour.
- `grille` (frame and slats in a recess, `grille.gd`), `plates` (`plate.gd` on the plate sheet `plate_sheet.gd`: 256 x 64 px made in code, an invented Delhi plate and the parody word mark KHATARA; `kind: badge` cuts the word mark out; `flat` for a plate on an end face, else it follows a part's face by rays).
- Bumpers: a rect with `loft` (`panel_loft.gd`) is cut out of the skin but not skinned; `bumper.gd` sweeps the skin's half section at the bumper's rear end along its top line (the skin's own columns, then across the end face on the points of the cap above, so every border chain pairs across its cut), scaled down to the bottom line, with `holes` (pockets, e.g. the fog lamps). The end face above it is its own part (`panel_f`, `panel_r`: the caps split by part, the closing edge a panel edge across the bumper).
- `mirrors` (on the front doors, a hinge mount about the stalk's foot that folds the head back: `car('open', {part: 'mirror_l'})`), `handles` (their mounts are the `handle_<door>` mounts), `wipers` (shares of the screen's half width at its foot), `clad` (`arches` flares swept round each arch, `doors` strips, `steps` under the sills), `rails`, `interior` (`interior.gd`: dash with binnacle, vents and console, wheel and column, pedals, gear lever, handbrake, two front seats and a rear bench with five headrests, floor, parcel shelf, visors, mirror; door cards on their doors; a 300 triangle traffic level; the seat, wheel and eye mounts, the eye from the seated 1.7 m figure of `seat_pose.gd`).

Numbers a body must meet (the tool `car_surface_audit` prints them):

| Check | Number |
|---|---|
| Outline against the traced profile, side, front, top | Overlap 0.93, 0.92, 0.90 or more |
| Length, width, height, wheelbase, tracks, overhangs, clearance, wheel size | Within 2 percent of the dimension sheet |
| Angle between neighbouring faces on smooth skin | 12 degrees or less on the player's car, 18 in traffic |
| Slivers | No edge under 4 mm, no triangle thinner than 1 to 30 |
| Panel gaps | 3 to 5 mm, bumpers 5 to 7 mm, 6 mm deep or more, every edge rolled |
| Coplanar overlaps (`prop_finish.gd faults`) | 0 |
| Stripe test (a debug material that reflects stripes, the classic body surface check) | Stripes run across every panel with no kink, read by the verifier in `bay_zebra_side` and `bay_zebra_front34` |
| Triangles | Section 9 |

**Format.** Platform cars use the vehicle_b vertex format unchanged: colour in COLOR (sRGB), class and occlusion in UV2, the atlas in UV (used only for the plate and the parody badge). Two additions:
- Classes 9 (second paint: cladding and bumpers a mod may recolour) and 11 (rim). Classes 0 to 8 and 10 keep their meaning.
- CUSTOM0, four bytes per vertex: part id, dent weight (0 on glass, lamps and near hinges), nearness to a panel edge (paint chips start there), one spare.

The shader is `vehicle_p.gdshader`, a new file that starts as a copy of vehicle_b plus the part masks, dents, scratches, lamp states and the two new paints. vehicle_b is not touched while the golden street is being judged. One shared include for both comes after the golden gate (task P2-347, DEFERRED.md).

## 9. Versions of a car, LODs and cost

| Version | Used for | Meshes | Triangles | Draw calls |
|---|---|---|---|---|
| Player | The player's car and up to 3 kept cars | One merged body, one glass, wheels and running gear as moving parts. A part becomes its own node only while it is open, hanging or falling | 40,000 or less (FIDELITY_BAR row 2). Aim: skin and panels 16,000, details 5,000, interior 3,500, glass 1,200, wheels 7,200, running gear 4,500 | 24 or less with all parts on |
| Traffic | Moving traffic bodies | One mesh, body and glass surfaces, wheels merged in, mesh LODs | 8,000 at level 0, 3,000 from 27 m, 900 from 60 m, 250 or less from 150 m | 2 |
| Parked | Parked rows | The same bands as today (close, near, mid, far), MultiMesh, paint and wear per instance | Level 1 base | 1 per band past 35 m |

A platform car answers the same model dictionary as `vehicle_models.gd model(id)`, as the code-built bus and truck do, so the vehicle set can pick it, paint it and wear it like any model.

Budgets that hold: the vehicles line is 0.4 ms of GPU time, a physics car costs 0.0375 ms of script per tick or less (16 cars inside the 0.6 ms line), city draw calls warn at 2,500.

Platform cars in traffic and parking (P2-345, 2 Dec, under the golden street finish freeze): on by default. `vehicle_models.gd model(id)` answers a platform car id with the pack dictionary; `vehicle_set.json` names the Bichhoo (`suv_bichhoo`) in the car mixes and the parked suv mix, where it `replaces` the delivered `model_veh_scorpio_n` (that id is never picked or warmed while the Bichhoo loads). The game argument `--platform-cars=off` gives the old set back (the A/B). The cost is measured on the golden street (`golden_pd01_vehicle_cost_traffic`, `golden_pd01_vehicle_cost_parked`).

## 10. How a car is judged

1. **References.** The owner's photos, kept in `harness/design/reference/owner/cars/<car>/` (this folder is not published). Wanted angles, eight photos: straight front, straight rear, left side, right side (square on, from about 8 m, camera at door handle height), front three quarter, rear three quarter, a wheel and arch close up, the dashboard through the driver's door. Daylight, the whole car in frame, one car. Until they arrive: dated public photos of the same model on Delhi roads (`reality.mjs refs-find` and `refs-add`), each with its date and source.
2. **A dimension sheet** from public figures and the photos: length, width, height, wheelbase, tracks, clearance, tyre size. For the classic shape: 4.456 by 1.820 by 1.995 m, wheelbase 2.680 m, tyres 235/65 R17, about 1,870 kg.
3. **Fixed views** in the car bay scene (`carbay`: a concrete pad, the game's light, a 1.7 m reference figure): `bay_front`, `bay_rear`, `bay_side`, `bay_top`, `bay_front34`, `bay_rear34`, `bay_chase` (the game's chase camera), `bay_wheel_fl`, `bay_lamp_fl`, `bay_gap_door` (1 m from a shut line), `bay_cabin`, `bay_under`, and the two stripe views. Day, dusk and night for the three quarter and chase views.
4. **Numbers first:** the table of section 8.
5. **Then the eye:** each bay view beside the photo of the same angle. An independent critic (the verifier, never the builder) scores the eight lines: shape, size, material, wear, detail, mounting, light, game. The bar for a kind is 7.5. A look task merges at 7.0 with no line under 6 (decision of 2026-11-24), and the rows under 7.5 go to the polish list.
6. **In the game:** one street shot beside traffic at the chase camera, so the car sits at the same fidelity as its neighbours.

## 11. Damage

One small record per car holds all damage. The shader and a few part nodes draw it. No mesh is edited.

**The hit.** The vehicle reads its contacts each tick: the point, the normal, what it hit, and the change of its own speed across the step. Under 4 km/h of speed change nothing happens. P2-318 (crash feel) decides how traffic and props move when hit. The damage reads the same contact and never changes the response.

**Dents.** A dent is a ball of influence: centre, radius, push direction, depth, scrape amount. The shader pushes vertices inside it along the push direction, scaled by each vertex's dent weight and capped by its part's max dent, and bends the normal to match. Fine crumple lines come from noise inside the dent. A hit near an old dent deepens and widens it. The player's car holds 16 dents, a traffic car 4. Depth grows with the speed change from 4 to 60 km/h. The collision hulls do not change.

**Scratches and chips.** Drawn by the shader around each dent: streaks along the car for a side scrape, creases for a head-on hit, primer and bare metal where the crumple is deep and at panel edges, pale scuffs on plastic. They add to the wear the shader already has.

**Glass and lamps.** Two bits per part: fine, cracked, gone. Cracked glass shows crack lines from the hit point. A dead lamp does not glow and gives no light.

**Hanging and falling parts.** Each part that can come off has a hold from 1 to 0. Hits near it lower the hold. Under 0.5 it hangs: the part becomes its own node and swings on its hinge or its last clip with a damped spring driven by the car's motion. At 0 it falls: a rigid piece with a box collider that fades after 30 s. At most 12 loose pieces in the world.

**Wheels and running gear.**
- Alignment: a hard hit on a wheel bends its toe by up to 3 degrees and its camber by up to 6. The tyre step uses the bent angle, so the car pulls to that side and the driver must hold the wheel against it.
- Puncture: the corner sits 35 mm lower, that tyre has 0.55 of its grip and four times the rolling drag, and the car pulls toward it.
- A bent spring: the corner sags 30 mm.
- Engine: hits on the nose take engine health faster. GAME.md holds: 1,000 health, a loss of 6 points per km/h of speed change above 10, smoke under 300, black smoke and 0.6 of the power under 150, dead at 0. No fire or blast here (P3-013).
- Smoke: 24 particles a car, at most 3 smoking cars drawn.

**Saved.** `damage_state()` gives one small dictionary (dents, part bits and holds, wheels, health), under 400 bytes packed. The player's cars keep it in the save. `repair()` clears it (the hook for a workshop later).

**Light enough for traffic.**
- An undamaged traffic or parked car costs nothing extra: it uses the plain material.
- On its first hit a car moves to the damage material, which takes its dents and part bits as per-instance values (10 of the 16 the engine allows). A parked car leaves its MultiMesh for this.
- At most 24 damaged traffic and parked cars at once. Their records live in a ring of 64 while their tile is loaded, so a car you dented stays dented while you are near.
- Traffic parts do not hang. They drop.
- Only platform cars can be damaged. The delivered models have no part ids. Built in task P2-346, after P2-318 and the golden gate.

## 12. Modification hooks

Data only for now. A shop and its screens stay LATER (GAME.md, DEFERRED.md).

The build sheet of a car:
- `paint`: main colour, second colour, finish (solid, metallic, matt), tint of the glass.
- `rims`: design id, colour, size. `tyres`: profile.
- `parts`: a variant per slot. Each part of section 7 is a slot. A body lists its variants (for example `bumper_f`: stock, bull bar, sport) with the mass each adds.
- `ride_height`: minus 60 to plus 60 mm. `springs`: soft, stock, firm.
- `engine_stage`: 0 to 3. Torque times 1.0, 1.12, 1.25, 1.4, with a louder exhaust and more engine wear.
- `exhaust`: tip variant. `plate`: text.

The fit reads the sheet after the body, checks limits (a tyre that no longer fits the arch is refused with a reason), and the car is built from the result. A sheet round trips through the save.

## 13. What stays from the V2 vehicle and what changes

| Stays | Why |
|---|---|
| The raycast vehicle on a Jolt rigid body, one ray per wheel, any wheel count, impulses summed into two calls | Measured, cheap (0.035 ms a car) and stable to 10 km from the origin |
| The tyre model: grip per axle, the grip circle, side slip damping, the handbrake | It is the arcade feel GAME.md asks for. A real tyre curve would make the car harder to drive |
| Steer rate, return and the speed cut, yaw damping, the parking hold | The same |
| The sim clock, `place()`, `carry()`, staging, the probes | Every scenario depends on them |
| The auto, scooter, car and patrol car tunes, and the two wheel stabiliser | They step exactly as before. A replay test holds them to the same numbers |
| The model dictionary, the vehicle set, paints and wear, the parked bands | Platform cars plug into them |

| Changes | Why |
|---|---|
| Suspension per axle in real units, preloaded springs, bump stops, anti-roll bars | One spring number for all four wheels cannot make an SUV ride like an SUV, and cannot follow a body swap |
| Ackermann steering, a spin state per wheel | The wheels are now looked at |
| A drivetrain (torque curve, ratios, clutch slip, drag) beside the old gear table | The owner asked for engine power and gearbox as data. It also gives rpm for the sound |
| The tune of a platform car is fitted from data, not written by hand | Bodies must be swappable |
| Two convex hulls from the body in place of one box | A hit lands on the bonnet, not on a tall box |
| Contacts are read for damage | New |
| Wheels and suspension are moving parts with their own meshes | The owner asked for proper wheels and suspension |

All of this is added to `vehicle.gd` and `vehicle_tune.gd` behind fields that default to the old behaviour. It is an extension, as the decision of 2026-11-24 asks, not a second vehicle.

## 14. Files and the lane fence

Car lane work happens in `.worktrees/cars`, one branch and pull request per task.

- New code: `game/vehicles/platform/` (fit, drivetrain, rig, body pack, loft, panels, part builders, assembler, damage, build sheet), `game/vehicles/shaders/vehicle_p.gdshader`, `game/scenes/carbay/`, `game/debug/car_probe.gd` (the debug hook `car`), `tools/vehicles/` body mode, `tools/audio/engine_synth.mjs`.
- New data: `game/data/vehicles/platform/`.
- Touched with care (additive, old behaviour proven the same): `game/vehicles/vehicle.gd`, `vehicle_tune.gd`, `spawn_pins.gd` (so `--vehicle=suv_bichhoo` works), one hook line in `debug_server.gd`, new rows in `scenarios.json`.
- Never touched before the golden gate: `game/world/`, `game/ai/`, `game/render/`, dressing and prop data, `vehicle_b.gdshader`, `vehicle_models.gd`, `vehicle_set.json`, the traffic files.
- Heavy checks (the game, shots, perf) take the heavy lock. Perf numbers are read on a quiet machine with the load printed.

## 15. Scope and risks

| Risk | What we do about it |
|---|---|
| Body surfaces made in code look cheap up close. This is the biggest risk | The loft with numbers (section 8). A boxy SUV first, which is the kindest shape for this. A plain test body proves the loft before the SUV. The quality gate and the import fallback (section 6) |
| Two builders share one Mac | The car lane uses its own scenes. Perf is judged on a quiet machine. The golden street keeps priority on the heavy lock |
| A change to `vehicle.gd` shifts the auto or the car | Old tunes are held to the same numbers by a replay test in the first suspension task |
| Damage costs too much in traffic | Nothing until a car is hit, then a cap of 24, measured in its own task |
| The per-instance value limit (about 4,096 instances, 16 values each) | Only damaged cars use the damage material |
| The reference photos are late, or of a different model year | Public dated photos meanwhile. The profiles are data: a new trace is a data change |
| Merge conflicts with P2-318 in the contact code | The damage reads contacts and never changes the response. The traffic damage task waits for P2-318 |

Not in this plan (rows in DEFERRED.md): the shop and its screens, more bodies and chassis families (hatch, sedan, auto, two wheelers on the platform), spinning wheels and brake lights on traffic cars, a wheel that comes off, fire and blasts, platform cars in city traffic by default before the golden gate.

## 16. Task map

| Step | Tasks |
|---|---|
| Lane | P2-323 the `cars` lane in the task tool |
| Platform core | P2-324 chassis data and the fit (a drivable `suv_mule`), P2-325 suspension per axle, P2-326 the visible wheels and suspension with the car bay scene, P2-327 engine and gearbox, P2-328 exhaust and engine note |
| Body part system | P2-329 the body pack, assembler and platform shader, P2-330 versions and LODs, P2-331 the loft, P2-332 the panel cutter, P2-333 part builders 1 (glass, lamps, grille, plates), P2-334 part builders 2 (bumpers, mirrors, trim, interior), P2-335 the imported body intake |
| Damage | P2-336 dents, P2-337 breaking, hanging and falling parts, P2-338 wheels, engine and smoke |
| The Bichhoo | P2-339 references and profiles, P2-340 the shell, P2-341 details, finish and the critic gate, P2-342 drive feel and the street drive |
| Mods | P2-343 the build sheet |
| The Bichhoo, imported (replan RP-80, owner 25 Nov) | P2-340 skipped; P2-344 the Bichhoo body from the Scorpio N file (gentle cut, 200,000 to 300,000 triangles at the player level, 15,000 at traffic level 0); P2-341 re-aimed at its finish: lamps lit by night (P2-333's lamp follow-up), paint that changes, the Bichhoo badge and plates. Damage (P2-336 to P2-338), drive feel (P2-342) and the build sheet (P2-343) run on the imported pack |
| Six more imported cars (replan RP-80) | P2-446 photo boards, dimension sheets and licences (light slot), P2-447 the mono_fwd and van_rwd chassis with an engine per car, P2-448 to P2-453 the Dzire, Ertiga, Baleno, Eeco, Triber and Alto 800 through the body intake with their own wheels, P2-454 the six in traffic and parking after the golden gate |
| After the golden gate (P2-165) | P2-345 the Bichhoo in traffic and parking, P2-346 traffic and parked damage (also after P2-318), P2-347 one shader include |

After P2-324 to P2-326 the owner can drive the bare rolling chassis with a plain test body: `npm run play -- --vehicle=suv_mule`. After P2-342 he drives the Bichhoo on Netaji Subhash Marg and dents it: `npm run play -- --vehicle=suv_bichhoo --spawn=chandni_bollards_nsm`.
