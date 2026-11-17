# Kalesh map, Stage 4: the grey drivable test (spec only)

**2026-11-16: read `roads/GREY_TEST_BRIEF.md` first.** The roads of the grey test are the final road map (`roads/final_network.json`), not the sketch lines of `tools/design_geo.mjs`. The brief says what to read, the coordinates and levels, what each check below needs from the data, and where the places for fly mode are. There are 4 exits and 11 closed arms, not 14 closures. `roads/FINAL_MAP.md` section 8 lists what must be closed before task 1.

Task P2-185. Final, signed off by the owner on 2026-11-15 (decision 12: the grey test is built next, beside the golden street, after the detailed road map). This is a spec for builder tasks. Nothing here is built by the map design.

## What it is

The whole map as grey shapes you can drive. Roads at their real widths and heights. Buildings as plain boxes. Landmarks as simple stand-ins. No textures, no props, no people, no art. Colour is used only to show the design: tier, purpose, district.

It answers one question before any art is spent: **is this map the right size and shape to play?**

## What it must prove

| # | Question | Pass |
|---|---|---|
| 1 | End to end by car in normal driving | 12 to 15 minutes, Kashmere Gate to Cyber City, driven by you |
| 2 | Every auto mission leg | 5 minutes or less, timed on the route |
| 3 | Bittu's morning: home to the ITO stand | Under 5 minutes by auto |
| 4 | The far blocks feel like the same city, not islands | You say so after driving each corridor once |
| 5 | The compressed joins are not felt as a jump | Driving AIIMS to Hauz Khas, Lodhi Road to INA, Dhaula Kuan to the airport: no "where did the city go" |
| 6 | Chase loops work | The CP circles, the ITO figure of eight and the station loop each give a chase of 60 to 120 seconds with two or more ways out |
| 7 | You can find your way without the minimap | From 12 start points you reach a named landmark by looking, in under 3 minutes |
| 8 | Slopes, clearances, tunnels and flyovers are right | The automatic checks below pass |
| 9 | The pilot is not too big for an auto | See "Decision points" |

## What is in it

**Roads.**

- Inside the pilot: the baked lane model as it is. Real widths, real heights, the 35 structures (flyovers, tunnels, underpasses), the 24 foot bridges as plain decks.
- Outside the pilot: the roads of `tools/design_geo.mjs` and `tools/world.mjs`, built by the same lane model from hand-authored centrelines. Width from road kind: expressway 2 x 14 m, Ring Road 2 x 10.5 m, avenue 2 x 7 m, main road 2 x 7 m, street 7 m, lane 3.5 m. Medians and footpaths as flat strips.
- One ground for the whole grey map: the one ground model of Stage 1 section 8 (`base/frame_dem.json`, made by `tools/extract_dem.mjs`), inside the pilot too if the bake has moved to it by then. Structures from the list in Stage 1: AIIMS loops, Barapullah, Moti Bagh, Dhaula Kuan, the Mehmaanpur flyover, the T3 ramp, the IIT flyover, Sarai Kale Khan, the three bridges, the Cyber City underpasses.
- Drive-through roads only. Side lanes into backdrop end at a plain grey gate or wall.
- The Upper Ridge Road is in the grey test even if its art comes later.

**Rail.** Tracks as flat strips. Eight grey box trains on the timetable. The two level crossings with working gates. The Loha Pul with its two decks.

**The edge and the gaps.** Backdrop city as low dark boxes. Forest as green slabs. The 14 closures as plain barricades with their reason as floating text.

**Blocks.**

- Every block of `block_sheet.json` as a slab on the ground, coloured by tier: red walkable, purple set, amber strip. The block id and name float above it as text.
- Buildings as boxes by height class, taken from the district's building type: 1 storey 4 m, low 8 m, mid 14 m, high 30 m, tower 80 m. In the pilot the baked footprints are used as they are, grey. Outside it, boxes on a simple grid along the road frontage.
- Backdrop as darker grey boxes with no collision checks needed beyond the road edge.

**Landmarks.** A stand-in for each compass and hero landmark, at the right place, footprint and height, in one flat colour: India Gate, the dome, the Red Fort wall, the mosque, the CP flag, Vikas Minar, the Barakhamba towers, the Civic Centre tower, Humayun's dome, Qutub Minar, the Hanuman statue, the Shiv Murti, the control tower, the Cyber City towers, the Loha Pul trusses. Each carries its name as floating text.

**Water.** The river, the canals, the lake and the tanks as flat blue. The floodplain as flat green. A toggle shows the monsoon state: the ten flagged places fill to their flood level.

**The Metro.** Viaducts as plain decks on pillars. Stations as boxes with a name. A key press at a station opens the list and moves you: fast travel, with a one second fade.

**Vehicles.** The auto, the scooter and the car as they drive today. No traffic in the first pass. A second pass adds grey box traffic at three densities, because an empty road tells a lie about drive times.

**On screen.**

- A stopwatch, the road km driven, the average speed.
- The name of the block and district you are in, the tier, and the purpose line.
- A toggle for colour mode: by tier, by district, by first act, by building type.
- Fly mode, as it exists now.

## Timed drives

One key starts each drive from a menu. The game puts you at the start in the right vehicle, shows the end marker and the route line, and records the time when you arrive. Results go to `harness/reports/greytest/drives.json` and are shown beside the design's own numbers.

1. **The trips of the before and after table** in Stage 3, by car and by auto.
2. **Every mission leg** of the Stage 3 mission table (28 by auto, the rest by scooter and car), in mission order.
3. **Bittu's morning** from his door to the ITO stand, and on to the CP stand.
4. **The M01 pair:** the gali route against the main road.

The harness also drives each one with a script (inputs only) at the design's average speeds, so there is a number even where you have not driven.

## The chase loop test

For each of the loops in Stage 3: a grey "runner" car drives the loop at chase speed. You chase it as the cop. The test records how long you held the chase, where the runner left the loop, and whether a barricade call at the named points stops it. Pass: the CP circles, the ITO figure of eight, the station loop and the old city wall loop each hold 60 to 120 seconds and offer two or more exits. Then the reverse: you run, three grey cars chase.

## Automatic checks (no human needed)

| Check | Rule | On fail |
|---|---|---|
| Ground | The ground is the one ground model. Height changes no more than the Stage 1 limits in 25 m and in 100 m. No step where the pilot meets the outer ring | Lists the cell |
| Road slope | Main roads 6% or less, ramps 8%, lanes 12% | Lists the stretch with its grade |
| Auto on ramps | The auto holds 30 km/h or more up every ramp | Lists the ramp |
| Clear height | 5.5 m over a road, 6.5 m over rail, 5 m inside a tunnel or underpass | Lists the crossing |
| No step at a join | Under 0.15 m where a design road meets a pilot road | Lists the join |
| Tunnel routes | Each tunnel and underpass can be driven end to end both ways by the script | Lists the blocked one |
| Flyover routes | Each flyover can be driven both ways. Each has the at-grade route beside it open | Lists it |
| Level crossings | Each gate closes before a train and opens after it. A vehicle cannot be trapped between the booms. The scripted driver can wait, and can go round | Lists the crossing |
| Trains | Each train set completes its loop. None passes through a closed road or a vehicle stopped at a platform edge | Lists the train |
| Map edge | Every road that reaches the edge ends at a closure object. Nothing beyond the edge can be reached on foot or by vehicle | Lists the leak |
| Bridges | Each open bridge driven both ways. The deck is above the monsoon water level | Lists it |
| Water | No road below water level except the ten flagged places in the monsoon toggle | Lists the spot |
| Reach | Every walkable block can be reached by road from every other. No drive-through road ends in a bare stub | Lists the block or stub |
| Compass landmarks | From sample points every 100 m on every kept road, one or more compass landmarks are in view | Draws the blind stretches on the map |
| Sightlines | The ten designed sightlines are clear of boxes from their start points | Lists the blocked one |
| Dead stretches | Reported, never fails: open places to drive fast are wanted (owner 2026-11-17). Every drive-through run over 600 m in the city or 900 m on an expressway without a beat goes in one of two lists: open fast runs by design (expressways, national highways, the Ring Road and Outer Ring Road, flyovers and elevated roads, tunnels, bridges, Pushta Road, the Lutyens avenues) or city street candidates (a district street with nothing on it: a note for the district build to dress, not a fault) | Draws both lists on the map |
| Travel budget | No auto mission leg over 5 minutes, no other leg over 6, by the scripted drive | Lists the leg |
| Block sheet | Every walkable block has a purpose, an anchor, a schedule and one or more uses | Lists the block |
| Placement | Every landmark lands at its placed position. In the pilot the existing position tests still pass | Fails the bake |

**Route rhythm (owner 2026-11-17).** Every route mixes three kinds of stretch: busy (markets, junction life), dressed (small roadside things every few hundred metres: a chai stall, a dhaba, a petrol pump, a bus stop, a billboard, a stall under a flyover) and open (fast roads, the ridge, the river: kept sparse on purpose, trees and the odd landmark only). The Dead stretches row feeds it: its city street candidates get dressed, its open fast runs stay open. The grey test is roads only, so none of this is built now (DEFERRED.md "Roadside dressing of long runs").

## How you play it

1. `npm run play -- --grey` opens the grey map at Rafiq's stand in the auto.
2. Drive anywhere. Press the map key for the design map with your position on it.
3. Open the drives menu. Do the end to end drive by car first. Then Bittu's morning. Then M01 both ways.
4. Take the Metro once. Take the tunnel once. Cross all three bridges.
5. Drive the far loop: Dhaula Kuan, the airport, Cyber City, MG Road, Qutub, Hauz Khas, AIIMS.
6. Do the chase test at CP and at ITO.
7. Answer six questions on the dashboard, in a line each:
   - Did end to end feel right, too long or too short?
   - Did any join between places feel like a jump?
   - Which road was boring?
   - Did you ever not know where you were?
   - Is the centre too big for the auto?
   - Anything missing or in the wrong place?

Your answers are recorded with the stage review. The measured drives sit next to them.

## Decision points

- **If end to end is over 15 minutes when driven:** tighten the far factor from 0.35 toward 0.25 and rerun. It is a data change.
- **If a join feels like a jump:** lengthen that one corridor by 300 to 500 m and add a beat. Also a data change.
- **If auto legs inside the pilot measure 20% or more over the design's numbers, or you answer "the centre is too big for the auto":** the question of compressing the built centre comes back, with real numbers. It is the costly option, so it should be decided on a drive, not on paper.
- **If Pushta Road is the boring one:** cut its south half and the Nizamuddin bridge from the first release (decision 8).

## Skeleton now, finish later (Anmol 2026-11-17)

Anmol: "Right now our main concern should be that the whole map is big, things are connected together, roads and all are connected together, all those things are correct, slope and all is correct, baking is correct, like the river part and all, tunnels look okay and all ... bare bone skeleton is okay." And: "It's okay if it's empty from below, of course, it's just a skeleton."

**Strict now (the skeleton; a failure here is fixed before the handover):**
- The whole map connected: every place reachable, no part cut off.
- Ramps, flyovers, bridges and tunnels drivable both ways, at the right height and slope.
- No holes you fall through: gaps in the road or ground you drive or walk on (mid road, junctions, where two road pieces meet, the ground).
- The river and the ground baked right; one bake for the whole map, no join.
- End to end by car in 12 to 15 minutes.

**Finish, later (when each road or area is built properly; each item is in DEFERRED.md):**
- Road surface: lane markings, crossings, dust, cracks, patches, wear, kerb paint.
- Road sides: side skirts of raised roads, embankments, retaining walls, footpath edges.
- Flyovers and bridges: undersides, pillars, real railings and crash barriers. The plain rails and map edge walls already built stay as they are.
- Closures and barriers: the exact spot of each closure on its arm and their look; access posts that stop a car but let an auto or two-wheeler through.
- Small steps and kerb bumps a car drives over, and cracks you can only see, not fall through.
- Side boundaries are not worked on. A missing one that lets a car leave the world goes on the known spots list, not into a repair round.

A finish item moves to the skeleton list only if it stops a car or lets it fall through.

## What the grey test is not

- It is not the golden street. That is one finished place. This is the whole map unfinished. They run side by side.
- It does not judge look. Nothing in it is art.
- It is not thrown away. The design roads, the block sheet, the drives and the checks become the real bake's inputs and tests.

## Size of the builder work (estimate)

Four tasks, in order: (1) design roads outside the pilot through the lane model, with heights; (2) blocks, boxes, landmark stand-ins, water, colour modes; (3) timed drives, the scripted driver and the automatic checks; (4) the chase loop test, Metro fast travel and grey traffic. Task 1 is a core system task. The rest are normal builder tasks.
