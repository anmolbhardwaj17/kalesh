# Kalesh road rules

Task P2-186, step 1. Written 2026-11-16. These rules bind the road map, the bake and every later run. Where a rule has a number, the number is the rule.

Owner, 2026-11-16: a detailed map with all the roads, not sketch lines. Real data is the reference, not the rule. Keep the main ones and merge them so the game feels proper. Some roads and streets are invented. Blend nicely. No landmark forgotten. Buildings by area type.

## 0. Files

| File | What it is |
|---|---|
| `roads/ROAD_RULES.md` | This file |
| `roads/warp.json` | The layout warp: where every real point lands in the game. Made by `tools/roads_warp.mjs` |
| `roads/main_network.json` | The main network outside the pilot, in game space. Made by `tools/roads_main.mjs` |
| `roads/frame_layers.json` | Water, green and closed land outside the pilot, in game space |
| `roads/places_check.json` | Every landmark and named place, and whether a road reaches it. Made by `tools/roads_check_places.mjs` |
| `roads/roads_main_overview.png`, `roads_closeup_*.png`, `roads_warp.png` | The drawings. Made by `tools/roads_draw.mjs` and `tools/roads_draw_warp.mjs` |
| `roads/STEP1_NOTES.md` | What step 1 did, open issues, the brief for step 2 |
| `data/frame/osm/frame.osm.pbf` | OpenStreetMap for the whole frame (local only, pinned in `data/SOURCES.json` as `frame_osm`) |

To make everything again, from the repo root: `node harness/design/map/tools/roads_fetch_osm.mjs`, then `roads_warp.mjs`, `roads_main.mjs`, `roads_check_places.mjs`, `roads_draw_warp.mjs <n>`, `roads_draw.mjs <n>`.

Coordinates in every file: km from India Gate, x east, y north. Game metres are km times 1000, with z equal to minus y. Real positions use the bake's own projection (`tools/geo/projection.ts`).

## 1. Words

**Three kinds of ground.**

| Ground | Where | Scale |
|---|---|---|
| Core | The built pilot, and every real point within 3.0 km of India Gate. Also the Kashmere Gate strip up to the map edge and the few true-scale places just past the circle (Safdarjung's Tomb, Teen Murti, Talkatora, Nizamuddin station, Sarai Kale Khan) | True. No shift |
| Block | The footprint of a placed far block: AIIMS with INA, the Sarojini block, Hauz Khas, Mehrauli, Dhaula Kuan, the airport, Cyber City, Laxmi Nagar, the statue block | True inside. One shift for the whole block |
| Blended | Everything else inside the map edge | Squeezed. Mostly 0.3 to 0.75 of real length, 0.15 at the tightest |

**Three sources of a road.** Every road in the data carries one.

| Source | Meaning | On the maps |
|---|---|---|
| real | The OpenStreetMap line in core or block ground, moved by its block's shift and nothing else | Plain |
| blended | A real road in blended ground. Its line is re-drawn by the rules of section 7, or drawn by hand where no warped line fits. It keeps the real name | A violet glow under the line |
| invented | No real road stands behind the line | Magenta dashes, name in magenta italic |

**Status of a road.** open: in a walkable block, on foot and by vehicle. drive: drive-through. closed: it exists and you cannot use it (a set, a works barricade).

**Level.** 0 on the ground. 1 or 2 raised. Minus 1 below ground.

## 2. Data

- **Source.** OpenStreetMap, the Geofabrik extract of India's northern zone dated 2026-11-14, cut to the frame box 28.465 to 28.695 N, 77.055 to 77.305 E with osmium. Pins `frame_osm_zone` and `frame_osm` in `data/SOURCES.json`. Licence ODbL 1.0. Credit: © OpenStreetMap contributors.
- **Kept out of git.** Everything under `data/` except the pin list, as before.
- **The pilot's own pins do not change.** The pilot bake reads `pilot_osm` as before.
- **Fit at the pilot outline.** 63 frame roads meet the pilot outline. Each lands within 4 m of the baked road it continues. So the two data sets can be joined at the outline.
- OSM is the starting point, not the final word (`MAP_REPAIR.md`). Every drop, add and re-draw in this file is such an edit and is listed in the data.

## 3. The layout warp

One map carries every real point to its game point: roads, rail, Metro, water, land use, landmarks, and the ground. `roads/warp.json` holds it. Nothing else may place real data in the game.

**The rule.**

1. Core ground does not move.
2. Each placed group has a rigid footprint with one shift (game minus real). The footprint is the convex hull round the group's real anchor points plus a pad: 0.25 km for a block, 0.12 km for a single hand-placed point, 0.12 km for Laxmi Nagar (so Pushta Road stays on the river side of every Laxmi Nagar street). A pad shrinks where it would squeeze the ground beside it below 0.15.
3. The footprint corners, points every 200 m along the core edge and a ring of far points on the frame box are joined into one Delaunay triangle mesh in real space. Inside a triangle the map is affine. So each gap is squeezed evenly between the pieces it lies between.
4. A far ring point takes the mean shift of all groups weighted by 1 over distance cubed. The ground past the last block carries on with that block's shift. It is never drawn.
5. The mesh must not fold. `tools/roads_warp.mjs` fails if any triangle flips. Today: 29 groups, 320 points, 598 triangles, no flip, least scale 0.15, largest stretch 1.85.

**Only a block footprint or the core makes a road rigid.** The small footprint of a single hand-placed point (the Ridge road points, the eleven statues, Malcha Mahal, the Mehmaanpur junction, the Shiv Murti) fixes where that place lands. Roads through it are still blended and still re-drawn.

**Where the shifts come from.** The anchors of `tools/world.mjs` (the signed layout). Seven hand-placed points take their real position from OpenStreetMap, not from the sketch: Malcha Mahal, the eleven statues, the statue block and four points along the Ridge road. Dropped from the sketch as controls: junction nodes that are not places (the bridge end, the IIT crossing, the Pushta crossing, the basti gate, the Bela basti, and others listed in the tool). The warp places those.

**Why not the ground model's warp.** `tools/extract_dem.mjs` uses inverse distance weighting. It folds in 390 of 48,289 cells and stretches up to 9.7 times. That is fine for a smoothed ground and cannot carry a road. A harmonic field was tried too: it piles the squeeze against small blocks and folds in 251 cells.

**What the bake must do.** Read `roads/warp.json`. Use it for every layer outside the pilot. Build the frame ground through the same warp (section 8).

## 4. Road classes

The class is the OSM class. The game kind, speed and least radius follow the connector table of `MAP_REPAIR.md`. Lane widths and the largest grade are the bake's class defaults (`tools/bake/roads/model.ts`).

| OSM class | Game kind | Lanes each way, default | Lane width, m | Design speed, km/h | Least curve radius, m | Largest grade | Footpath, m | Median |
|---|---|---|---|---|---|---|---|---|
| motorway | express | 3 | 3.5 | 80 | 230 | 5% | none | Always. Crash barrier |
| trunk | fast | 3 | 3.5 | 60 | 120 | 5% | none | Always |
| primary | fast | 3 one way, 2 two way | 3.5 | 50 | 80 | 5% | 2.0 | Always where OSM draws two lines |
| secondary | avenue | 2 | 3.3 | 40 | 50 | 6% | 2.0 | Where OSM draws two lines |
| tertiary | street | 1 | 3.3 | 30 | 25 | 7% | 1.8 | None |
| residential, unclassified | lane | 1 | 3.0 | 20 | 8 | 8% | none | None |
| living_street, service, pedestrian | gali | 1 | 3.5 to 4.0 | 10 | 3 | 8 to 10% | none | None |
| any `_link` | ramp | 1 | 3.5 | 30 | 18 | 8% | none | None |

- A `lanes` tag wins over the default when it is a whole number from 1 to 8.
- A divided road is two one-way lines, as OSM draws it. The data keeps both. The lane model pairs them.
- One cross section along a corridor: the rule of `MAP_REPAIR.md` stands.
- Hero roads keep their own spec files.

## 5. What is kept from real data

**In core and block ground** (true scale): the real line, moved by the block shift only.

- Step 1 keeps every motorway, trunk, primary, secondary and tertiary road and every ramp.
- Step 2 adds, block by block: named streets, the lanes a mission or an activity uses, landmark streets, famous lanes, and enough side lanes to make the block read as its type. A walkable block keeps every street that is 2.5 m wide or more. A lane under 2.5 m is kept only if it is named in the block sheet, is a shortcut of `STAGE3_PLAY.md` section 5, or joins two kept streets.
- Always kept, whatever the class: flyovers, underpasses, tunnels, bridges, level crossings, roundabouts, service lanes of a kept main road, and the forecourt roads of a station, a terminal or a landmark.

**In blended ground**: only corridors. A corridor is a real main road named in `main_network.json` `corridors`, with the OSM names it goes under and the real box its stretch lies in. Today there are 17: Aurobindo Marg (with its last bend past Qutub Minar), the Ring Road south arc, the Ring Road south of Sarai Kale Khan, the Barapullah, its Lodhi Colony ramp, NH-48, Sardar Patel Marg, the Upper Ridge Road, Mother Teresa Crescent, Panchkuian Road, Vikas Marg, the Nizamuddin bridge, the Geeta Colony bridge (closed), Mathura Road, the Outer Ring Road stub at the IIT flyover (closed), the Hauz Khas road.

- A corridor keeps both carriageways, its flyovers and its ramps.
- **Gap bridging.** A real road goes under many names (each flyover has its own). Where the named pieces leave a gap, the shortest way through other main roads between a loose end and any kept road is added, if it is no longer than 1.75 times the straight line plus 80 m and no longer than 2.6 km.
- **Ramps.** A chain of ramps is kept when it hangs on kept roads at two or more places. A ramp that leads to a dropped road is dropped with it.
- **Stitching.** A part that ends within 80 m of the main network is joined to it by a short straight piece (400 m inside one corridor). It is marked `stitch` in the data. Step 2 replaces each stitch with a proper junction.

**Rail and Metro.** Every main-line track (`railway=rail` without a service tag). The Metro lines of the design only: Yellow, Blue to Laxmi Nagar, Airport Express, Violet, the short underground stretch of the Pink Line, the Rapid Metro. Inside the pilot both come from the bake.

**Water and green.** Rivers, lakes, tanks, drains, forest, parks, army land and the airfield, carried through the warp (`frame_layers.json`).

## 6. What is dropped

| Dropped | Why | What stands there |
|---|---|---|
| Every road in blended ground that is not a corridor | The gaps are backdrop. The design gives each gap one beat, not a street grid | Backdrop shells. A side-road closure where a beat needs one (section 10) |
| Cross streets where a block's own street leaves the block | The block ends there | The stub is cut back to its last junction if that is within 300 m. Else it ends at a closure |
| Islands under 1.5 km that touch nothing | Left over by a cut | Nothing. A block's own streets are never dropped as an island |
| Real main roads the design has cut: the Ring Road east of AIIMS, the Outer Ring Road, Abdul Gaffar Khan Marg (the Mehrauli to airport link), Nelson Mandela Marg, Rao Tula Ram Marg, Africa Avenue, Shanti Path, Cariappa Marg, the Dwarka Expressway and its airport tunnel | Stage 1 sections 11 and 12 | Colony gates, walls, the closures of the list |
| The new elevated expressway on the east bank (Delhi to Dehradun) | It is not in the design and it sits on top of Pushta Road | Pushta Road as one plain bund road |
| The arm of the Barapullah across the river | The design ends it at Sarai Kale Khan | Its ramps down to the Ring Road |
| Roads to Terminals 1 and 2 | The airport block is Terminal 3 | Airfield |
| Civil Lines north-west of ISBT, the east bank north of the Loha Pul | Gaps G18 and G19 | Backdrop |
| Metro: Red, Magenta, Green, the long elevated Pink Line, the Noida branch of the Blue Line, the rapid rail | Stage 1 section 4 | Nothing. See the open issues for the Red Line viaduct at Kashmere Gate |

Every drop of a motorway, trunk or primary road in blended ground is listed in `main_network.json` `droppedMajor` with its length, so nothing important is lost without a line in a file.

## 7. Blending: roads in squeezed ground

The squeeze shortens a road and sharpens its bends. A bend squeezed to 0.3 along its length is about ten times sharper. So a warped line is never used as it lands.

**Re-drawing a corridor.**

1. Carry the real line through the warp.
2. Resample it every 20 m.
3. Smooth it. Each point moves toward the middle of its two neighbours. The step is 0.5 where the curve is tighter than 1.15 times the class radius. Elsewhere it is 0.5 where the ground scale is under 0.5, and 0.05 plus 0.6 times (1 minus scale) above that. 1,400 passes. A ramp uses 0.02, so its loop keeps its shape.
4. A junction node moves with the pair of roads that runs straight on through it (the two arms within 37 degrees of a straight line). Every other arm follows the node.
5. Nothing in core or block ground moves. Nothing at the pilot outline or the map edge moves.

**Handover (the 3 km circle, a block edge, the pilot outline).** Where a blended road runs on from a rigid road, its first points are pulled onto the straight-on line of the rigid road. So the road leaves true-scale ground with no kink and bends only after it. This is the whole rule for the 3 km and 8 km handovers: there is no line on the ground where the map changes scale, only a road that runs straight out of the true part and then takes a wider, calmer curve than the real one.

**Curves.** After re-drawing, no curve may be tighter than 0.9 times the class radius of section 4. A road that fails is listed (`radiusOk: false`) and fixed by hand in step 3. Today 13 pieces fail: short pieces of NH-48, Mathura Road, the Barapullah and Panchkuian Road, and four ramps of the closed Geeta Colony bridge.

**Junction spacing in blended ground.**

| Road | Least spacing between two junctions | Most side closures per km, each side |
|---|---|---|
| express | 600 m | 0 |
| fast | 300 m | 2 |
| avenue | 200 m | 3 |
| street | 100 m | 5 |

Where the squeeze brings two real junctions closer than this, the lesser road is dropped. Of two equal roads the one that does not join a block is dropped. Step 1 keeps only corridors and their ramps in blended ground, so this table binds step 2 (side closures) and step 3 (the stitch).

**No squeezed shapes.** A roundabout, a cloverleaf or a set of ramps is never drawn squeezed. It is either inside a block footprint (true scale: AIIMS, Dhaula Kuan, Cyber City, Terminal 3) or it is rebuilt at its least true size by the structure rule below.

**Structures in blended ground.** A flyover, bridge or underpass keeps its real length if the gap has room. Else it is rebuilt at its least length: span plus two ramps, each ramp as long as the height divided by the largest grade. Example: 7 m over a road at 6% needs 117 m each side. A structure is never shorter than that, whatever the warp says. Step 1 draws structures as the warp and the smoothing leave them. Step 3 checks each one against this rule.

**Two carriageways** are re-drawn each on its own. They may come within 2 m after smoothing. The lane model's pairing and median rule then holds them apart.

**Drawn by hand.** Where no warped line fits, the road is drawn from the signed sketch (`tools/design_geo.mjs`), smoothed, and its ends snapped to the network within 350 m. Each carries its reason in the data. Today: MG Road, Pushta Road (two halves), the Airport road (all blended: a real road on our own line), and the Mandir Marg link, Bistdari Road and the airside Perimeter road (invented).

## 8. Heights

- **The ground** is the one ground model of Stage 1 section 8: one source, bare earth, one 90 m smoothing, 25 m grid. Structures are not ground.
- **One warp.** The ground of the frame must be made through `roads/warp.json`, not through the old warp in `tools/extract_dem.mjs`. Then a road sits on the ground that really lies under it. Inside the pilot nothing changes. This is a change to the heights task and is listed in the open issues.
- **Every road** takes its height from the ground at its game position, then the elevation solve (EL1) smooths it along the road. A road in blended ground is solved as a connector: fixed heights at both ends, grade inside the class limit.
- **Level and structure** say which road is above. They never set a height. `structure.heightM` in the data is a design value until the solve: flyover +7 m, a second level +14 m, the Barapullah +10 m, a river bridge +9 m, an underpass -6 m. Stage 1 section 8 lists the named ones.
- **Limits** (Stage 1): grade up to 6% on main roads, 8% on ramps, 12% in lanes. Clear height 5.5 m over a road, 6.5 m over rail, 5 m inside a tunnel. No step over 0.15 m where a frame road meets a pilot road.
- **Bunds.** The Ring Road and Pushta Road ride river bunds. A bund is a road structure on the one ground, 3 to 5 m high, with the road on its crest.
- `groundM` in the data is the signed ground (`base/frame_dem.json`) at both ends of each road, for reading only.

## 9. Tiers and roads

| Tier | Roads that exist | Roads that are open |
|---|---|---|
| Walkable block (A) | Every kept street of section 5, plus invented lanes by section 11 | All of them, on foot and by vehicle |
| Mission set (S) | The streets and paths its mission needs | None in free roam. A wall, a gate or a guard on every way in |
| Hero strip (H) | Its main road and service lanes | The main road. Side lanes closed |
| Drive-through (B) | Motorway to tertiary in true-scale ground. Corridors only in blended ground | All of them |
| Backdrop (C) | None | None. Lights may move on a road you cannot reach |

Tier is a floor. A block can be raised later in the block sheet. Its streets then follow the walkable row.

## 10. Closures

Nothing ends in a bare stub. Every road end is one of these.

**At the map edge.** The 14 closures of Stage 1 section 11. Step 1 found the roads that reach the edge or a listed closure: Ring Road north (5 pieces), Ring Road south (4), Vikas Marg east (2), NH-48 south (2), the expressway east of the Nizamuddin bridge (2), the Geeta Colony bridge (1), Mathura Road south (2, 700 m from where the sketch drew it). Changes to the list are in `STEP1_NOTES.md`.

**Inside the map: a side road closed the Delhi way.** One of: colony gate with a guard hut, compound wall, parked tempo or water tanker, water board trench, police barricade, a temple or a transformer built in the road, a gate with a height bar. Pick by the zone it leads into:

| Leads into | Closure |
|---|---|
| Government flats, plotted colonies | Colony gate, shut at night, a guard by day |
| Lutyens bungalows, embassies | Security post and boom |
| Army land | White wall, sentry, "no entry" |
| Old city, urban village | The lane narrows past a handcart or a parked tempo. A gate at the mohalla mouth |
| Farm belt | High wall and locked gate |
| Forest | Forest gate and rock |
| Works | Barricade with its reason on a board |

A closure sits 15 to 40 m up the side road, so the main road keeps its junction mouth and the player reads a street that goes on.

## 11. Invented roads and streets

Every invented road is labelled `invented` in the data, drawn in magenta dashes, named in magenta italic, and has a line saying why. A real road on a new line is `blended`, not invented, and keeps its real name.

**When to invent.** Only where one of these holds:

1. A block needs lanes and the map data has none, or has them as a tangle (bastis, the Khadar tracks, the forest).
2. A real street was dropped by the squeeze and a block now has one way in. Every walkable block needs two ways in for a vehicle and three on foot.
3. A mission, a chase loop or a shortcut of Stage 3 needs a link that is not there.
4. The design moved a place and its real approach did not follow (the Mandir Marg link).

**How: Delhi patterns.** An invented street copies the pattern of its zone. Widths are wall to wall.

| Pattern | Width | Rules |
|---|---|---|
| Old city gali | 1.8 to 3 m | Never straight for more than 40 m. It jogs 1 to 2 m at each plot line. One in four ends dead at a haveli door or a well. Crossings are T shaped, staggered by 5 to 15 m. No footpath |
| Kucha and katra | 2.5 to 4 m lane into a court 12 to 25 m across | One gate. The court is the dead end |
| Bazaar street | 6 to 9 m | Bends gently (radius 60 m or more). Opens into a chowk every 150 to 250 m |
| Chowk | 18 to 35 m across | Three to five mouths, never square to each other. A tree, a well, a shrine or a transformer in the middle |
| Urban village lane | 2 to 3 m | A ring lane round the village and crooked spokes to a centre. Built up four floors |
| Colony street | 9 m (the "30 foot road"), 12 m and 18 m | A grid with T ends at the colony wall. A back lane of 3 to 4.5 m behind each row of plots |
| Mixed midrise lane (Laxmi Nagar) | 3 to 6 m | Straight, numbered, 40 to 60 m apart, off a market road of 12 to 18 m |
| Service lane | 5.5 to 7 m beside a main road, behind a verge of 1.5 to 3 m | Runs the length of a market or hospital front. Joins the main road only at gaps 150 m or more apart |
| U-turn gap | A break of 12 to 18 m in the median | Every 400 to 800 m on a divided main road, and before every closure. Never within 80 m of a junction |
| Lutyens avenue | 7 to 10.5 m each way, in 18 to 36 m between hedges | Straight between roundabouts 400 to 600 m apart. Roundabout islands 45 to 90 m across |
| Farm lane | 4 to 6 m between walls | Dead straight, then a right angle. Ends at a gate |
| Forest road | 7 m, no kerb | Follows the contour. Curves of 80 to 200 m |
| Bund track | 3 to 4 m of earth | On the crest or at the toe of the bund |

**Limits.** An invented street never crosses a real main road at a new junction within the spacing of section 7. It never takes a real name (naming rule, `MAP_DESIGN.md`). It never changes a hero road or a landmark street.

## 12. Rail and Metro

- A track in blended ground is re-drawn like a road: least curve 300 m for rail, 200 m for the Metro.
- No level crossing on the main line. The two crossings of the design (Chhota Phatak, Yard Phatak) are the only ones.
- A road crosses rail by a bridge or an underpass. Where the squeeze shortens one, the structure rule of section 7 holds.
- The Metro viaduct beside MG Road is drawn by hand beside the hand-drawn road, 30 to 100 m off it.
- Underground Metro needs no track. Its line is kept for the gates and the minimap.

## 13. Building zones

Each block of the block sheet names its building type. The zone map follows the roads, not the tile lines.

1. **A zone is bounded by roads.** Take the block's rectangle. Move each side to the nearest of: a kept road centreline, a wall line of a landmark, a water edge or the map edge, within 125 m. That shape is the zone. The tile ids in the block sheet do not change.
2. **Ground between blocks** takes the zone of its gap (Stage 1 section 11): backdrop city of the kind named there, forest, army land, compound, airfield, farm belt, river land.
3. **Frontage first.** Along a drive-through road the zone type is set per side for a depth of 40 m (one plot). Behind that depth is backdrop of the same type.
4. **Blend belts.** No hard line. Two zones meet across a belt:

| Between | Belt |
|---|---|
| Two zones on one street front | 100 m along the street |
| Two districts | 150 m |
| The pairs Stage 2 calls out (CP to Lutyens) | 250 m |
| Across a road 30 m wide or more, a rail line, water or a wall | 0 m. The road is the seam. Each side still blends along its own front |

5. **Inside a belt** the weights of height, plot width, palette and props run from one zone to the other in a straight line with distance. A building is drawn from one zone or the other by a seeded pick with that weight. It is never a mix of two kits.
6. **In squeezed ground** the belt is measured in game metres.
7. Step 2 draws the zones and belts on every district sheet.

## 14. Names

The naming rule of `MAP_DESIGN.md` stands. For roads: a real main road keeps its real name, also when it is re-drawn. Game names used on the maps for corridors: NH-48 (the Delhi to Gurugram expressway), Ring Road (Mahatma Gandhi Marg), Barapullah elevated road, Upper Ridge Road (Vande Mataram Marg), MG Road, Pushta Road, Nizamuddin bridge. Invented streets take invented Delhi names by the same rule.

## 15. Checks

The road map passes when all of these hold. Each is a number a script prints.

| Check | Rule | Tool |
|---|---|---|
| The warp does not fold | 0 flipped triangles. Least scale 0.15 or more | `roads_warp.mjs` |
| Anchors land | Every anchor within 1 m of its game position, forward and back | `roads_warp.mjs` |
| Pilot joins | Every frame road at the pilot outline within 15 m of a baked road | `roads_main.mjs` |
| One network | Every open road is joined to the pilot | `roads_check_places.mjs` |
| Curves | No piece tighter than 0.9 times its class radius, or it is listed | `roads_main.mjs` |
| Ends | Every road end is a junction, a pilot join or a closure | `roads_main.mjs` (`loose`) |
| Places | Every landmark, block, name, gate, station, crossing, structure and closure of the design is listed with its nearest road | `roads_check_places.mjs` |
| Drops | Every dropped motorway, trunk and primary road in blended ground is listed | `roads_main.mjs` (`droppedMajor`) |
| Labels | Every road has a source. Every invented road has a reason | `main_network.json` |

Limits a place must meet to count as reached: a block, 150 m from its rectangle (300 m for a set). A hero landmark, 350 m. Other landmarks, 450 m. A Metro gate or a station you can enter, 250 m. A skyline landmark must not be in reach.

---

# Proposed rules (edge round, 2026-11-16)

Sections 16 to 18 were written with `EDGE_PLAN.md`. **They are proposed.** The checks exist and run today, and the network fails them in the places `EDGE_PLAN.md` lists. They become binding, and the word "proposed" goes, when the owner approves the round and it is executed. Until then sections 1 to 15 describe the network as it is.

## 16. Interchanges (proposed)

An interchange is any place where ramps meet a raised or sunk road: a cloverleaf, a flyover with slip roads, a bridge head.

| Rule | In words | Test |
|---|---|---|
| I1 Whole, at true scale | Every interchange has its own footprint in the warp: the hull of its ramps and flyovers in the map data plus 60 m, moved by one shift (its block's shift if it touches a block, else the warp's own value at its centre). No part of an interchange is in blended ground | 100% of its ramp and flyover length in one kind of true-scale ground |
| I2 Every slip road joins at both ends | No ramp ends loose | 0 loose ramp ends |
| I3 No squashed loop | Inside a footprint the map data is used as it is: nothing is smoothed or re-drawn. A ramp outside one is never tighter than 16 m and is never a loop | 0 re-drawn loops. 0 re-drawn ramps under 16 m |
| I4 No crossing at one level where there is a flyover | Two roads that cross without a junction are on different levels. The two sides of a divided road are re-drawn as one pair and never cross each other | 0 crossings of two roads at one level with no junction |
| I5 The drawing shows the levels | A raised road has a black edge and breaks the road under it. A sunk road is dashed. Ramps have their own colour with a dark edge. Each structure carries its height. A main line is coloured by its game kind (section 4), not by the map data's tag. Every district sheet has an inset of each of its interchanges at 600 px per km or more | Read on the sheet |

- **If it does not fit.** A footprint that the warp cannot hold (a fold, or ground beside it under 0.15) is reported with the metres missing. Then either the block moves outward on its bearing, or the interchange is cut to a plain junction. A real flyover is never drawn smaller than it is.
- **The pilot.** Its interchanges are baked at true scale. The check reads the baked graph for I2 and I4.
- **Check.** `tools/roads_check_interchanges.mjs` finds the interchanges, tests I1 to I4, writes `roads/interchange_check.json` and draws every failure with the real layout beside it. It runs after every network build and fails the build.

## 17. The edge (proposed)

1. **The edge follows something real.** Each stretch names the feature that forms it. The player meets that feature before the edge.
2. **Rounded is for natural edges only**: river banks, forest, scrub. The line follows the real bank or tree line, eased.
3. **A man-made edge keeps its real geometry**: straight runs, real corners, gates. This covers an airport fence, cantonment and colony walls, rail yards, rail and road embankments, bunds, drains, toll plazas and works at an interchange. It is simplified to 12 m at most and never smoothed.
4. **Where the real feature runs on out of sight**, the edge leaves it along another real straight line (a taxiway, a track, a road).
5. **How far out.** 150 to 400 m beyond the last road a player can use, on the far side of the feature. An enclosure (the airport) is the exception: its edge is its real boundary.
6. **No main road runs into a barricade.** A main road turns back before the edge (its own main line bends into another kept road), or it leaves through an exit.
7. **An exit** is a manned state border: traffic flows through, the player is turned back by a rule that fits his life, and a U-turn gap stands 60 to 100 m before it.
8. **A closure** may stand only on a side arm at a junction (a ramp, a bridge mouth, a side road), 15 to 40 m up the arm. Works are used on six arms at most, and no two within sight of each other.
9. **Checks.** Every block is inside the edge. No usable road is within 150 m of it. No point of a man-made stretch is more than 15 m from its real line. Every road that reaches the edge is an exit. Data: `roads/edge_proposed.json`, `roads/edge_airport.json`. Tool: `tools/roads_edge.mjs`.

## 18. Metro and rail lines (proposed)

| Rule | In words | Test |
|---|---|---|
| M1 Unbroken | Each Metro and rail line is one chain inside the map, the pilot included. It does not end, break or jump | One chain per line. No step over 60 m that is not track in the map data |
| M2 It ends only at a real end | A line ends at its real terminus station or runs out through the edge. A gates-only line (the Pink Line) ends at its gates and has no track | Each end is one or the other |
| M3 Real levels | Underground, at grade or elevated on every stretch as the real line is, from the tunnel and bridge tags of the map data. A portal wherever the level changes. Heights are design values until the elevation solve | Level per stretch equals the map data |
| M4 Nothing above ground beyond the edge | Between its first and last point in the map a line may pass beyond the edge only underground | 0 km above ground beyond the edge |
| M5 Stations on the line | Every station of the design sits on its line, at the station of the map data where there is one, under its game name | Each within 60 m of its line |
| M6 Its colour | Each line is drawn in its real colour, end to end, on every map. Elevated: solid with a dark edge. At grade: solid with a white centre. Underground: dashed | Read on the map |
| M7 The edge is a real exit | A viaduct leaves over roofs into haze. A tunnel carries on. A railway leaves in a cutting, behind a wall or over a bridge | Each line end names the edge stretch it crosses |

- A line is taken from the map data for the whole frame, the pilot included, and carried through the warp. In blended ground it is re-drawn by section 12.
- Check and data: `tools/roads_metro.mjs`, `roads/metro_plan.json`.

