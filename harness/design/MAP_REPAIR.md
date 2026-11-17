# Map repair layer

Design for Kalesh (the game was called Dilli Darshan until 2026-11-10). Signed with the architecture by Anmol on 2026-11-11: "Yes, I sign off on the architecture." (decisions.md "Architecture record (P0-022)"). This is the binding design of the map pipeline. The measured comparison behind it is in [`ARCH_OPTIONS.md`](ARCH_OPTIONS.md) sections 4 and 7, "Map repair layer and map inspector plan" and "District layout recommendation" (benches P0-018 data, P0-019 roads, P0-029 stitch); ids in brackets (RE1, LN1 ...) point at its rows. Every number is an estimate unless it names a report file.

Related: [`DELHI_WORLD.md`](DELHI_WORLD.md) (the composite map, landmarks and area profiles), `SALVAGE_AUDIT.md` sections 5 and 8 (why the old game's base layer failed).

## Why

Source map data is broken. OSM and the other sources have roads that should join and do not, roads that do not touch the ground, flyovers that end in mid air, buildings on top of roads, and missing footpaths. The old game built meshes straight from that data, so every flaw showed on screen. Kalesh puts a repair layer between the sources and the mesh build: it finds what is broken and fixes it, on every bake, with a log.

The bake runs offline in Node and TypeScript under `tools/bake/` (B1). The Godot game only reads the finished `KTL1` tiles (T1, format in TECH.md "Tile format"). Nothing in the game reads raw sources. Module layout: `docs/ARCHITECTURE.md` "Target module map".

## Sources

Licences below were checked at the source by P0-018 on 2026-11-11 (URL, date and the licence phrase are in `harness/reports/arch/pilot_data.json` and `world_sources.json`; every downloaded file is pinned by date and checksum in `data/SOURCES.json`). Not readable by the script and still beliefs: the ASI copyright page, the Sentinel notice, CartoDEM. One belief was wrong: the Microsoft footprints are CDLA Permissive 2.0, not ODbL. Anmol's release is free and public; the standing preference is sources that would still allow a later sale (decisions.md "Speeds and map size").

| Use | Source | Licence and credit | Quality check in the pilot | Status |
|---|---|---|---|---|
| Road network | OpenStreetMap, a fresh extract of the block boxes | ODbL 1.0. Credit "© OpenStreetMap contributors" in the game. A derived database that is shared must be offered under ODbL, so the repaired map data is published openly (owner answer, architecture round 1) | Share of roads with `lanes`, `width`, `oneway`, `layer` and `bridge` tags; dangling ends; unjoined crossings | The only road source (RS2) |
| Road cross-check | Overture Maps, transportation theme | ODbL 1.0 (checked) | Measured (pilot_data.json): every carriageway segment is OSM (6 of 4,712 also carry a TomTom property). It adds nothing | Not used |
| Buildings | Overture Maps, buildings theme: OSM, Microsoft, Google Open Buildings and Esri already merged, with a source tag per building | ODbL (Overture release notes). Credit OSM and Overture | Duplicates left, OSM tags kept, coverage in Old Delhi | Used (BS1). Landmarks join on OSM directly, because Overture drops the wikidata tag |
| Buildings, fallback | Our own merge of OSM, Google Open Buildings (CC BY 4.0 or ODbL, checked) and Microsoft footprints (CDLA Permissive 2.0, checked: the licence text goes with any shared copy of the data, no share-alike) | as listed | Measured (pilot_data.json): more coverage (28% against 26% in Chandni Chowk) but 1,858 footprints with a road centre line through them against 7 | Not used: Overture is better on roads |
| Building heights | OSM `height` and `building:levels`, Overture `height`, then the area profile's floor counts; landmarks by hand. Google Open Buildings 2.5D is not used (it needs an Earth Engine account; owner answer, round 2) | as above | Share of buildings with any height (4 to 19% in the pilot, measured) | In order |
| Ground height | Copernicus GLO-30 (a surface model) through the one ground rule of the map design (`harness/design/map/STAGE1_OVERVIEW.md` "One ground model", `tools/bake/heights.ts oneGround`): a bare-earth opening over 150 m, a 25 m grid, one Gaussian of 90 m fitted four times leaving out cells more than 3 m above the fit, one level shift of 0.6 m. The same rule for every stage and block | Free with a credit line, commercial use allowed | Measured on the pilot (P2-188, `tools/bake/report/groundnoise.mjs`, landform over 200 m removed): 0.16 m of change in 25 m and 0.62 m in 100 m, bumps 1.0 m. The bake stops over 0.22 m and 0.8 m (invariant `ground.noise`) | Used since P2-188 |
| Ground height, before P2-188 | GEDTM30, a 30 m bare-earth model, smoothed over 60 m (GS1) | CC BY 4.0 (checked on the Zenodo record, which calls the release a test release). Credit line | It kept block-sized remnants of buildings and embankments, 2 to 4 m high: 0.31 m in 25 m, 1.13 m in 100 m, bumps 1.4 m on the pilot | Comparison only: the window stays pinned, the bake does not read it |
| Ground height, cross-check only | FABDEM | CC BY-NC-SA 4.0: non-commercial and share-alike. Never shipped, never baked into tiles | Used as the yardstick in the bench | GS3 |
| Ground height, out | CartoDEM | Needs a Bhuvan account (an owner action); reuse terms unclear | none | Out unless GS1 and GS2 both fail |
| Reference for hero roads and repairs | Street photos (Mapillary, Wikimedia Commons) and Sentinel-2 imagery | Per image; reference only. Linked by URL with the licence noted. Never baked into the game | Read by eye | Reference |

Why not a surface model as it is: rooftops and trees in the data make roads float or sink (`SALVAGE_AUDIT.md` section 6).

## Pipeline (runs on every bake)

0. **Map selection** (once, then on change). `harness/data/districts.json` lists the blocks and districts. A block is one continuous piece of real city with one frame (the centre block is the whole centre of Delhi at true scale; each far district is its own block). A district has a block, a stage (pilot, release, later) and a focus flag. Outlines follow real edges (arterials, rail lines, walls, the river, park edges). The outer edge of the map and the corridors get an edge band of 60 to 100 m of low detail shells. Only data inside a block outline plus the band is ingested (CG2, DC2, FL4; owner decision "One seamless open city, no gaps").
1. **Ingest and normalise** every source into one topology graph per block: nodes, edges with layer, level, width, surface and class, and polygons for buildings, areas and platforms. One coordinate space from here on: block-local metres, east +X, north -Z. Every space has a named type in the code, and a magnitude check runs where baked data enters the game.
2. **Pair and classify.** Two one-way OSM ways of one street are recognised as one street before any width is assigned. Each road gets a class with Delhi defaults (left-hand traffic).
3. **Validate** with the rule engine. Every issue gets a stable id, a rule id, a place (lat and lon, block metres, tile), an impact score and a confidence.
4. **Auto-repair**, deterministic and logged (AR1): a repair applies on its own when its confidence is 0.8 or more and its impact is low ("Auto-repair bounds" below). Everything else is queued for the map inspector with proposals. A queued issue never blocks a bake: its top proposal is applied as provisional until Anmol picks. Measured on the pilot (pilot_data.json): 1,052 issues, 73% automatic, 27 high impact ones queued.
5. **Overrides**: patch files per world tile, versioned in git, applied after auto-repair. They survive re-bakes and new extracts.
6. **Lane model**: roads become reference lines with lane sections; junctions become objects (below).
7. **Corridors and the map edge**: inside a block streets simply run on, with no ports. Far districts are joined to the centre by corridors: authored connectors (`harness/data/connectors/<id>.json`, "Connector format" below) built by the same lane model (SC1), with generated city from the neighbouring area profiles on both sides (FL4). Roads that leave the map through its outer edge end at a boundary port and are closed by rule: a gate, a loop, a barricade or an explained dead end (measured: 80.2% of ports close by rule, stitch.json).
8. **Elevation solver**: one height per node on the whole graph, connectors included (below).
9. **Mesh build** from the repaired, stitched and solved graph only: lane surfaces, junction surfaces, kerbs, railings and parapets from deck edges, ground fitted to the road edges, colliders from the same vertices, navmesh polygons, lane graph for traffic.
10. **Tiles and reports**: 250 m tiles with a version stamp and a byte budget; the map health report; the issue list for the inspector. A failed invariant stops the bake before it writes tiles.

## District frames and stitching

Signed 2026-11-11. The map is one continuous open world with no bare ground (decisions.md "One seamless open city, no gaps"; layout C's district list and stages, `DELHI_WORLD.md` section 0). Data: `harness/data/districts.json`. Contract: TECH.md "World layout".

**Final map (signed 2026-11-18).** Outside the pilot the frame stage places every real point by the layout warp of the final map, not by block offsets: DELHI_WORLD.md section 0.5 states the rule, TECH.md "World layout" the contract and the measured numbers. The placement method below still holds for the pilot stage's centre block. The far blocks at factor 0.5 and the Karol Bagh part of the centre below are the old plan, replaced (Karol Bagh dropped as a district 2026-11-15).

- **Blocks.** A block is one continuous piece of the map with one frame and one road graph. The centre block runs from Kashmere Gate to Nizamuddin and from Karol Bagh and the Central Ridge to the east bank with Laxmi Nagar, with the Yamuna and its floodplain drawn as the real place. Its frame is the transverse Mercator of `tools/geo/projection.ts` around India Gate, at factor 1.0: every real place sits at its real position, so every pair keeps its real bearing and distance. Each far district (Mehrauli with Qutub, Vasant Kunj, the airport, Cyber City; later Noida) is its own block with its own frame origin.
- **Placement method.** `offset = pivot.world + factor * geoToWorld(origin, pivot)`, pivot India Gate at world (621.6, 467.2). Factor 1.0 for the centre, 0.5 for every far block (owner answer, round 2). A real point lands at `offset + geoToWorld(lat, lon, block origin)`. Translation only: no rotation, no scale, no mirroring, so north stays -Z everywhere. No offset is set by hand.
- **Focus districts** (`districts` in the file) are outlines inside a block where hand attention goes: hero roads, hand-drawn area profiles, inspector review. They are not cuts: inside a block streets simply run on, with no ports and no connectors. Places with a block and a placement but no outline yet are listed under `planned`.
- **Pair gate.** The bake prints the pair table (real against game bearing and distance, by the geodesic on the ellipsoid) into the health report (`pairs`, with the other layout numbers in `layout`) and fails if a pair inside the centre block is off by more than 0.5 degrees or 0.5%. The places are `harness/data/districts/places.json` (24 centre places today, each read from a named OpenStreetMap element); once tiles are written the same gate runs on the pin positions read back from the tile bytes. A centre place paired with a far place may be off by up to about 20 degrees at factor 0.5 (computed); far places are exact as seen from India Gate (gate: 0.1 degree, 0.5% of half the real distance).
- **Far blocks stay compact** (old plan, replaced by the warp). A far block was true scale inside but sat at half its real distance, so two far blocks close together in reality collide unless they are small. Their outlines (`harness/data/districts/<id>.geojson`, drawn in P1-008 with checked frame origins: Qutub Minar, DLF Promenade, Terminal 3, DLF Cyber Hub) must not overlap any other block once placed and must keep 250 m clear for a corridor. Measured: least gap 371 m (Mehrauli and Vasant Kunj). Aerocity is left to the airport road corridor: inside the airport block it would land on the Vasant Kunj malls.
- **World origin** stays at the centre of the layout C map box (India Gate at 621.6, 467.2) until the first bake with a far block, which runs the recentre step (`tools/bake/layout/recentre.ts`): one vector, a whole number of 250 m tiles, subtracted from every stored position, so the origin sits on the centre of the smallest circle round the map. Measured: that circle has a radius of 7.98 km and the farthest position is 8.03 km out after the step, inside the 8,192 m where a 32-bit float still steps by 0.49 mm (FP1, measured fine at 7 km). The centre of the map box would leave Cyber City 9.0 km out.
- **World grid.** Tile ids come from world metres on one 250 m grid (`tools/bake/layout/grid.ts`), shared by the tile cutter, the overrides files and the inspector.
- **Records.** The bake records the block id with every tile, landmark, mission anchor and spawn point.
- **Landmark tests** check the position in the block frame within the tier tolerance (`DELHI_WORLD.md` "6. Verification"). A second test checks the relative layout (Red Fort is north-east of Jama Masjid at the true distance).
- **Height.** A block has one ground model and one height solve, so there is nothing to stitch inside it. A far block keeps its real ground heights, shifted by one height offset solved over all its joins together (one median per district left 9 m of fall inside Chandni Chowk in the bench, measured).
- **No bare ground.** Inside the centre the space between focus districts is real city from the same sources (Paharganj, Karol Bagh, Daryaganj, Mandi House, Pragati Maidan and the rest), with archetype area profiles chosen by rule. Corridors to far blocks carry generated city from the neighbouring area profiles, blended across the edge. Real open land (the river and floodplain, the Ridge, lawns, rail yards) is drawn as the real place. Generated city never takes the name of a real colony; it carries the real name of the road it runs along.
- **Bridges over the Yamuna** inside the centre block are real OSM roads, built by the lane model and the elevation solver with a deck rule over water. They are not connectors.
- **The map edge.** The outer edge of the map and the sides of corridors get an edge band of 60 to 100 m of low detail shells (16% more tile data, measured). Roads that leave the map end at a boundary port and close by rule (gate, loop, barricade or an explained dead end; 80.2% closed by rule in the bench). Code: `tools/bake/layout/edge.ts` (roads cut at an outline, ports) and `closures.ts` (one closure per port), moved from the stitch bench; they are used only where the map really ends, never between focus districts.
- **Map and minimap** show the game layout, north up. Real names stay on real places; a connector carries the real name of the road it stands for (Ring Road, NH-48).

### Connector format

A corridor to a far block is one file `harness/data/connectors/<id>.json`, built by the lane model and the elevation solver like any real road (code: `tools/bake/connectors/connectors.ts`; `specProblems` checks the file).

| Field | Meaning |
|---|---|
| `id` | lower case letters, digits and underscores; the file name |
| `name`, `standsFor` | the real road's name, shown on the map and signs, and the real road it stands for |
| `kind` | `ring_arc`, `flyover`, `bridge` or `link` |
| `status` | `draft`, `checked` (read in the inspector) or `bench_only` |
| `class` | road class with a design speed and a least curve radius: motorway 80 km/h and 230 m, trunk 60 and 120 m, primary 50 and 80 m, secondary 40 and 50 m, tertiary 30 and 25 m |
| `lanes` | `{forward, backward}`, at least one each way (the same count both ways until the lane model builds uneven ones) |
| `from`, `to` | `{block, port}`: the block it leaves and the name of the road at that port (the bench files still say `district`) |
| `points` | control points `{x, z}` in world metres (east +X, north -Z); the first and last lie on the two ports. A smooth curve through them leaves each end along the port's road |
| `spans` | optional `{from, to, kind, layer, over}`: control point numbers a bridge or flyover runs between, and what it passes over |
| `under` | optional roads or tracks it passes over, authored the same way and built on the ground under it |
| `notes` | free text |

Rules (R-STITCH): no key can carry a rotation, scale, mirror or flip; grades and curve radii stay inside the class limits; clearance over anything under it is at least 5.5 m; each end sits within 0.05 m of its port; the height step at a port is under 0.1 m; a connector never runs through the inside of a block. Measured on the three bench connectors (stitch.json): 0 violations, 47 to 130 ms to bake each. The three files in the folder today were placed for the island layout of the stitch bench and are marked `bench_only`. The first release corridors (Aurobindo Marg, the Ring Road south arc with Dhaula Kuan as an authored junction, NH-48, MG Road, the airport road) are listed in `districts.json` `corridors` and are authored when the far blocks are built.

## Rule engine

Rules are TypeScript modules in `tools/bake/rules/` (RE1). Each has an id, an area, a detect function, an optional repair function, a confidence, unit tests and a line in the generated catalogue. Rules run in a fixed, tested order. The same input always gives the same output.

| Area | Rules (ids start with the prefix) |
|---|---|
| Roads (R-ROAD) | Dangling ends near another road (join or explain); crossings without a shared node on the same layer; duplicate and overlapping ways; two one-way ways of one street not paired; width sanity per class and lane count; lane count changes with no taper room |
| Bridges and flyovers (R-BRIDGE) | Unsupported ends; ramps that end in the air; vertical clearance over what they cross; grade limits; a bridge tag with no ground road at either end |
| Intersections (R-JUNC) | Approach angles; overlapping road surfaces at a junction; one junction object per node cluster; a junction arm shorter than its corner radius |
| Lanes (R-LANE) | Lane continuity through every split and merge; taper length within the class limits; no two carriageways share an index point; gore area present at every diverge; two roads beside each other whose carriageways lie on each other move apart, a node at the end of the stretch with them (R-LANE-05, P1-031); two roads whose lane model surfaces lie on each other (a hero cross-section, a split zone, more lanes than the graph width) move apart by what the lane model measured (R-LANE-06, P1-033: the lanes are built on the repair and the conflicts go back to it) |
| Footpaths (R-FOOT) | Generated from road edges where the class needs them and the data has none; footpath vertices inside a carriageway |
| Buildings (R-BLDG) | Overlapping roads or each other; bad polygons (self-crossing, tiny, slivers); duplicates across sources; missing heights inferred from levels or from the area profile |
| Metro and rail (R-RAIL) | Elevated viaducts get piers; stations link to their line and to the street |
| Foot over bridges (R-FOB) | Stairs or ramps connect to footpaths at both ends |
| Layout and stitching (R-STITCH) | The signed seamless rule, run before the first bake step (`tools/bake/layout/gate.ts`): 01 the layout file follows the placement method (factors 1.0 and 0.5, offsets by the method, no key that could carry a rotation, a scale or a mirror); 02 every block is placed by a translation only (north on -Z, east on +X, determinant +1, no scale); 03 every pair of centre places keeps its real bearing within 0.5 degrees and its real distance within 0.5%; 04 every far block's origin is on its real bearing from India Gate within 0.1 degree at 0.5 of its real distance within 0.5%; 05 placed outlines of different blocks do not overlap and keep 250 m for a corridor; 06 the map box is under 16 km wide and no position is more than 8,192 m from the world origin, today and after the recentre. Inside a block there are no ports: streets run on through focus districts. Still to add with the corridors and the map edge: every boundary port at the map edge is closed (connector, junction, loop or explained dead end); connector grades and curve radii within the limits for their class; no connector runs through the inside of a block |
| Hero roads (R-HERO) | Every hero road has a spec file; the baked lane count, widths, median, kerbs and footpaths equal the spec; the repair layer never changes a hero road's cross-section on its own; each spec field has a reference |
| Terrain (R-TERR) | No ground vertex above the road inside a corridor; no road vertex more than the limit above its ground unless it is a structure; height source outliers against the road profile; a road at grade over the open ramp just past a tunnel tag's end moves the portal past its far edge (R-TERR-04, P1-034, automatic up to 15 m) |

### Rules added before the pilot bake

The eight rules of the census stay. Added before the pilot bake (from the road and stitch benches): R-LANE-FIT (shift a carriageway drawn closer than its lanes are wide; redraw a slip road drawn as a short diagonal; take a lane count from the road ahead), whole-street lane inference (the 4 taper findings at ITO), and the metro, foot bridge, stitch, hero and remaining terrain rules of the table above. Each rule has unit tests and runs in under about 60 ms per district (eight rules measured at 14 to 54 ms).

### Auto-repair bounds

A repair applies on its own at confidence 0.8 or more and a low impact. Low impact means: a join of 5 m or less; a missing bridge layer tag; a building reaching 1.5 m or less into a class-default road width (the width gives way, the building stays); an exact duplicate footprint; a height outlier of 3 m or less; a sideways carriageway shift of 2.5 m or less; a tunnel portal moved 15 m or less past a road that crosses its mouth at grade (P1-034). Never automatic: anything on a hero road, a one-way with no pair (marked explained, never changed: the CP radials are true one-ways), a slip road redraw over 2.5 m, a change of lane count on a trunk or primary road. A queued issue never blocks a bake: its top proposal is applied as provisional, drawn in the game and listed in the inspector, and Anmol's pick replaces it through an override. Pilot census (pilot_data.json): 1,052 issues, 768 (73%) automatic, 284 queued, 27 of them high impact. Planning rates: about 75 issues and 2 high impact ones per km2 in the planned centre, about 420 per km2 in dense unplanned fabric such as Laxmi Nagar (almost all automatic building slivers).

### What the bake settles itself (P1-030, the owner 2026-11-13)

The bounds above are the signed starting point. Since P1-030 the bake also settles everything basic, each change logged with its reason, and only genuine questions reach the owner (at most about 50 for the pilot; the pilot bake of 2026-11-13 leaves 0).

- **Buildings on a road or footpath** (R-BLDG-01, `rules/buildings.ts`). The gali rule: a lane of a gali class (residential, living street, service, pedestrian, unclassified) with a class default width takes the width its walls leave along three quarters of the stretch that has walls in it, when walls stand along at least 40 percent of its length, never under 1.8 m (the lane model's gali limit). A class default footpath gives way the same way on its side, down to 1 m, under that it is left out. Everywhere else the building gives way: the rule marks it, and after the road mesh is built `repair/clear.ts` takes every footprint off the road faces (carriageways, kerbs, footpaths, junction surfaces at ground level). It is moved back up to 3 m when at most 35 percent of it is on the road and the ground behind is free, else cut to 0.25 m from the road's edge (the cut follows the road, so the frontage stays), cut in two where a road runs through it, and dropped when under 8 m2 or 1.5 m wide is left. Named and tagged buildings are cut, never moved. Invariant BLDG-01: no footprint shares more than 0.01 m2 with a road face, or the bake stops. Counts in `health.json` `buildings`, every change in `harness/reports/map/buildings_cleared.json`.
- **Dead ends and gaps** (R-ROAD-01). Joined when the end lies on the other road's surface, or points at a road up to 8 m straight ahead with nothing built between them (5 m onto a trunk road or motorway). Closed (a dead end, or a gate or barricade from the node's barrier tag) when a building stands in the gap, the node carries a barrier, or the end runs past the road without pointing at it. A clear line to a road 8 to 15 m ahead goes to the judge pass. The other carriageway of the same divided street is never a road to join.
- **Roads on each other.** A way drawn twice (60 percent or more of the lesser way within 1 m of the other) is dropped (R-ROAD-03). Roads beside each other whose surfaces overlap move apart (R-LANE-FIT-01, R-LANE-04, R-LANE-05, R-LANE-06, whatever the size of the shift); a slip road is redrawn to leave at its taper rate (R-LANE-FIT-02); roads that run into each other at a shared node are merged by the lane model's split and merge zones.
- **The policy table** (`repair/bounds.ts POLICY`): rules whose top proposal is the standard answer (lane counts carried along a street, shifts the rule measured) or only a note for a later stage that decides the matter itself (the lane model's cluster rule, the elevation solver's smoothing and lowering). Such an issue gets the status `auto_repaired` with `decided: policy` and the reason; its patch is logged in `repairs.jsonl`. A second proposal within 0.1 of the first is a real choice and is not settled by the table.
- **Hero roads.** Only a hero road with a spec file is frozen (its own spec applies on its own, R-HERO-02); no rule and no judge patch adds a junction to it (a dead end that points at it is closed: its openings are drawn in its spec). A listed road without a spec is repaired like any road until the hero road pass writes its spec; R-HERO-01 is explained (planned work), not a question.
- **The top-view judge pass** (`tools/inspector/judge.mjs`). What is still open is drawn from above, six sites to a sheet: the map (roads with widths, footprints, the proposals as lines A, B) beside Esri World Imagery of the same box. The judge reads the sheets and writes one decision per site with the reasoning; `apply` turns each into an override patch (`by: judge`, `source: top-view`, the picture link as its reference). A site that is still unclear is marked `ask`: it stays open and its card shows a plain question, the options and the judge's note. Run it after any bake that leaves open issues: `node tools/inspector/judge.mjs sheets`, read `harness/reports/map/judge/sheet_*.jpg`, write `harness/data/judge/<task>.json`, `node tools/inspector/judge.mjs apply <file>`, bake again.
- **Measured and not built: footprint alignment by a consistent offset.** For every 250 m cell the best shift of the machine-made footprints within 6 m was searched (the one with the least reach into roads): conflicts fall from 3,818 to 3,100 and the best shifts point in every direction (33 of 248 cells want none). There is no consistent offset to recover, so no footprint is shifted by cell; each building is settled on its own.

### Issue record

One JSON object per issue in `issues.json` of the bake output (read by the inspector):

`id` (a stable hash of the rule and the feature ids), `rule`, `block`, `district` (the focus district, if any), `tile`, `lat`, `lon`, `x`, `z`, `features` (source ids), `impact` (0 to 1, from road class, hero status and distance to mission places), `confidence`, `status` (open, auto_repaired, overridden, explained), and `proposals`: a list of `{action, params, confidence, reasoning, preview}` where `preview` is a polyline in block metres that the inspector draws.

### Repair log

`repairs.jsonl` in the bake output, one line per applied repair: rule, issue id, before, after, confidence, and the patch in the same form as an override. A summary goes to `harness/reports/map/health.json`. Repairs are data: each one can be switched off by an override naming its issue id. Repair instead of drop; every drop is logged with its source id.

### Overrides format

`harness/data/overrides/<tileX>_<tileZ>.json` (OV1), one array of patches per world tile (the tile indices of the one 250 m world grid). The sample patches of the data bench live in this layout since P1-011 (no `<district>/` folders). The bake reads every file for its stage (patches whose anchor lies inside the stage outline), applies a resolved patch through the one patch applier in place of the repair of its issue (the issue gets the status `overridden`), and counts stale patches in `health.json` (`overrides`, `counts`). A patch with the action `disable_repair` switches off the automatic repair or the provisional top proposal of the issue it names.

```json
{
  "id": "ov_cp_0012",
  "issue": "R-ROAD-01:way/123:way/456",
  "action": "connect",
  "target": { "ids": ["way/123", "way/456"], "anchor": { "lat": 28.6312, "lon": 77.2190 }, "tolerance_m": 15 },
  "params": { "to": "way/456" },
  "why": "Radial 3 joins the outer circle here in street photos",
  "by": "owner",
  "source": "inspector",
  "date": "2026-11-12"
}
```

(Values are illustrative.) Actions: `connect`, `terminate`, `remove`, `set_tag`, `move_node`, `set_lanes`, `set_height`, `replace_geometry`, `disable_repair`, and the add actions of P1-045 (below). A patch is filed under the tile of its anchor. On a new extract the target is found by id first, then by the anchor within the tolerance. A patch whose target is not found is listed as stale in the health report and stays in the file; it is never dropped silently. Claude writes patches after reading shots of the site; Anmol's inspector choices write the same format.

### Add patches (P1-045)

Features OSM lacks are patches too (`tools/bake/repair/adds.ts`). Each carries `reference: { link, date, note }` (a photo or satellite link and the day it was read; the bake refuses an add patch without one) and its geometry as latitude and longitude, so it survives a recentre: `params.path` ("lat,lon;lat,lon", two or more points) for a line, `params.at` ("lat,lon") for a point. The issue id is `add:<patch id>` (no rule raises it, so the engine applies it after the first settle like any unmatched owner patch). Target ids are the roads it touches; on a new extract a gone id is found again under the drawn points within the tolerance (by anchor), else the patch is stale and kept.

- `add_way`: `highway`, `lanes`, optional `oneway`, `name`, `service`, `width`, `footpath_left`/`right`, `layer`; `join_a` and `join_b` at the two ends: a node id, an edge id, `snap` (the nearest road within the tolerance) or `none` (a free end). The road is cut where an end joins it. Classified by the same classifier as an OSM way; edge id `add.<patch id>`, piece way `add/<patch id>`.
- `add_median`: `width` (0.3 to 30 m), `type` (`kerb`, `planter`, `barrier`, `painted`), `openings` (`crossings` by default, `all`, `none`), optional `lanes_left`/`lanes_right`. The drawn line follows one two-way road; that stretch becomes two paired one-way carriageways (`<edge>~L` with the line's direction on its left, `<edge>~R` the other way, Delhi keeps left) with the median between them (`RoadClass.median`, half on each carriageway's right). Where the road already runs on as two carriageways the new ones carry on from them; elsewhere they taper back to the end node (a split zone). Side roads go to the carriageway on their side; where roads meet from both sides the median opens (a short two-way link across it).
- `add_footpath`: `width`, optional `side`; the roads the drawn line runs along get that footpath on the side it is drawn (never on a median side).
- `add_crossing`: optional `on` and `control` (`signals`); a mark `crossing:<patch id>` that the lane model reads like an OSM crossing node (the junction arm within 30 m gets a zebra; a crossing further from every junction node is a mid-block zebra with a stop line for each direction, P1-032).
- `add_barrier`: optional `on` and `kind` (`barricade`, `bollards`, `gate`, `wall`); a one metre gap in the road with two dead ends marked `closure` and `barrier` (rule R-ROAD-01 leaves them alone).

The map inspector's Add tab draws these and writes them through `POST /api/inspector/add` (`tools/inspector/adds.ts`).

### Measured widths (P2-046)

OSM tags a width on under 4 percent of the pilot roads, so most roads take a class default and the gali rule narrows old city streets to their walls (Overture footprints often stand in the street). Roads whose width matters are measured from above instead: `node tools/inspector/widthsheet.mjs points` picks sample points along each named road, `sheets` draws each point as an Esri World Imagery crop (zoom 19 tiles) turned along the road with a metre ruler across it and the baked edges on the left part only, and `topview` draws a top view with the baked carriageways over the picture. The readings go to `harness/data/road_widths.json`: per road `name`, `width` (kerb to kerb of one carriageway), optional `lanes`, optional `near` (a circle: only that stretch), the measured `points` and the `reference` (source, date, sheet). The repair step applies the file before any rule (`tools/bake/repair/widths.ts`): the width becomes a tag (`widthFrom: tag`, a lane count `lanesFrom: ahead`), the edge is marked `width_from: survey`, the gali rule leaves it alone and a building standing in the measured width gives way. A hero road with a spec file keeps its spec. Each change is a line of the repair log (rule `SURVEY`). `checked` lists roads measured and found right; the bake does not read it. `widthsheet.mjs table` writes the measured against baked table (`harness/reports/map/widths_P2-046.md`).

## Elevation solver

EL1. One height per node, solved on the whole graph, so two roads can never disagree about a shared node.

- Ground roads stay close to the ground model (weighted, so noise in the model is smoothed along the road).
- Grades and vertical curves stay inside limits per road class.
- Where one road crosses over another, the solver keeps the clearance. Tags (`layer`, `bridge`, `tunnel`) only say which road is above; they never set a height.
- Arms of one junction that end side by side share a height there (P2-230, `elevation/besidearms.ts`): the cut of an arm stands within 0.1 m, plus 5 percent of the gap, of the point beside it on another arm of the same junction when their edges are 3 m or less apart, both of one level. A ramp that joins a carriageway at a small angle used to reach the junction metres under it (2.8 m at the Nizamuddin bridge head) with each arm inside the 5 percent junction rule. The limit yields to every clearance (its multiplier stops at a twentieth of theirs). A pair that cannot be held because the road map is at fault has a row of kind `beside` in `harness/data/height_exceptions.json` and is left out. On in the frame bake; the pilot bake takes it at its next rebake (19 of its 300 such cuts would move).
- Bridges and flyovers are smooth profiles between abutments. The solver places the abutments, so a ramp gets the length its climb needs.
- Connectors are ordinary roads between ports with fixed end heights.
- Output: a height for every lane-edge vertex, plus supports: abutments, piers and embankments.

Tests: no step at any node; grade and clearance within limits; every structure end touches the ground. Production needs a sparse solver for a whole block (the bench solver is dense and cubic: ITO 421 knots in 59 ms), and crossfall and vertical curve limits.

## Lane-level road model

LN1. This is the top Fable task. Proven on ITO and the CP inner circle (roads.json): 0 m2 overlap, 0 lane continuity breaks, 0 height steps.

- **Reference line and lane sections.** Each road has a reference line. Along it, lane sections list the lanes on each side with a width function, so a taper, a lane drop or a gore is plain data. Widths come from the `lanes` and `width` tags, or from Delhi defaults per class. Traffic is left-hand.
- **Diverges and merges** get proper taper lengths and gore areas. Lanes shift sideways and separate; two carriageways never share an index point. A split gives each branch its own reference line and its own height profile.
- **Flyovers**: the centre lanes climb while the left and right service lanes continue at grade. Side lanes taper into the start of the next flyover.
- **Junctions** are objects built from node clusters, with connecting lanes for every allowed movement.
- **The same model feeds everything**: the road mesh, the kerbs and railings, the colliders, the navmesh and the lane graph that traffic and police follow.
- The file format is our own JSON, modelled on OpenDRIVE (the road simulator standard), not its XML.

- **One cross section along a corridor (P1-046, Anmol 2026-11-13).** A corridor is roads that run on into each other through a junction: the same name, or the same class, within 20 degrees of straight on (a roundabout's ring runs on only into its ring; the two one-way carriageways of a street leaving side by side are one side). A road keeps its cross section along its corridor unless there is real evidence for a change (a lanes tag that agrees with photos, an owner or satellite patch, turn lanes, a slip road leaving). A street with no count of its own takes the count of the nearest road of its corridor that has one (`street.ts`, source `corridor`), not a class default. Where the carriageway width still differs across a junction, one road meets the other's width at the junction and tapers to its own over its class length (the narrower one widens; a gali, whose width its walls set, stays and the wider one narrows to it); a road with no room either side takes the section whole, and so does each short road after it along the corridor (`netwidths.ts`). Taper ratios per metre of sideways move: motorway and trunk 30, primary 25, secondary and tertiary 20, minor roads 10, lanes and service roads 6 (a taper into a split zone and the slip road geometry keep the P0-019 rates 15, 10 and 6). A slip road keeps one or two lanes. Where no road on either side of a junction has the class length, the taper takes what the road has and is listed as explained.

- **Turn rules and medians from references (P1-032).** OSM turn restriction relations and turn:lanes come in through their own small pin (`osm_turns`, one Overpass query of the stage box), with reference turn lanes from photos in `harness/data/turn_lanes.json` (empty for the pilot: OSM has no turn:lanes there and the arrows cannot be read on the satellite imagery). A restriction applies at the junction cluster that holds its via; an edge the cluster took in stands for the one arm it leads to. The median between two paired carriageways is filled (gap 1 cm to 12 m): its width is what OSM's two centre lines leave, unless `harness/data/medians.json` gives a divider from a photo or a satellite reading; then the divider stands in the middle at that width and the rest is carriageway asphalt (the references show the carriageways wider than their lane count). health.json `mesh.medians.bySource` counts median metres by source (osm, photo, satellite, and the two-kerb default where the carriageways touch).

Checks (in the rule engine and the gate counts): no overlapping road faces; lane continuity through every split and merge; taper length within the limits for the road class; no width step (a carriageway change of more than 1 m within 5 m along a corridor that is not inside a taper, `roads/widthsteps.ts`, gate `widthSteps`, invariant LANES-06).

## Hero roads

Anmol (2026-11-10): some roads must be realistic, like the CP ones, Janpath, Lutyens and the gardens. HR1.

- A hero road keeps its real layout from OSM at true scale, like every road inside a district, and adds a checked cross-section.
- **Spec file** `harness/data/hero_roads/<id>.json`: the OSM ways it covers, lanes per direction and their widths, median type and width, kerb type, footpath width per side, parking, roundabout islands (radius, lanes, entries), tree lines (species, spacing, offset from the kerb), street furniture (lamp type and spacing, bollards, railings, signals, benches), special edges (the CP colonnade, garden railings and gates), and for each field a reference photo link with its licence.
- The spec overrides tags and class defaults. The repair layer never changes a hero road's cross-section on its own (rule R-HERO).
- **Check**: lookproof poses matched to the reference photos, side by side on a sheet that the verifier reads; the same pairs show in the inspector for Anmol.
- **First hero roads**: the CP inner, middle and outer circles and the radials; Janpath with the market; the Lutyens avenues and roundabouts (Kartavya Path, the India Gate hexagon, Safdarjung Road); the edges of Lodhi Garden and the India Gate lawns.
- Ordinary roads come from the lane model and the area profiles.

## Junction mesh builder

J3. Each junction surface is built from lane edges: the arms are cut back, neighbouring arms are joined with corner arcs, and one surface is triangulated. A polygon union of all road surfaces then proves that the overlap area is zero, and is the fallback for clusters the construction cannot solve. Kerbs, railings and parapets are outputs of the same builder: every free deck edge gets an edge treatment, and its collider comes from the same curve. The polygon union uses `clipper2-ts` and simple faces are cut with `earcut`, both in the bake only (owner answer, round 2).

## Terrain that fits the roads

TF2. Inside blocks the ground is a set of block polygons triangulated to the exact road, footpath and building edges, with heights from the solver. Road and ground share their edge, so nothing floats or sinks and no depth bias hides a misfit. A height grid is used only for open land (the floodplain, the Ridge, the golf course) and the backdrop ring. Bridges and flyovers get real supports and ends. Production uses a constrained Delaunay ground with points inside the blocks (ear clipping alone gave 80% needle triangles and no relief inside a block, measured), cut at the 250 m tile edges.

## Map inspector (human in the loop)

MI1 and IV1: a small web page in this repo (`tools/inspector/`), linked from the dashboard and served on the dashboard port. It reads the baked tiles and `issues.json`.

- It shows the repaired map in 3D with a north-up top view, and every open issue marked.
- Click an issue and the camera flies to it.
- Claude has already written proposals with 3D preview lines ("connect to road A", "connect to road B", "terminate here", "remove"), each with a confidence score and the reasoning.
- Anmol picks one or types a note. The choice is written to that tile's overrides file, which survives re-bakes, and to the inbox (`harness/state/inbox.jsonl`, source `inspector`), so the loop sees it.
- Claude handles clear cases itself and queues only unclear or high-impact ones, sorted by impact.
- Layers: issues; lanes (widths, splits, merges, tapers, so Anmol can check ramps); hero roads beside their reference photos; districts and connectors; areas and landmarks (`DELHI_WORLD.md` "Map inspector").
- An "open in game" button teleports the running game to the same spot through the debug server, so he can see the true game picture.
- three.js is a dev dependency of the harness only. The page uses no outside map tiles or services.

It is the first task after Phase 0, so Anmol can start reviewing during the pilot. Like the dashboard, it never blocks work: open items wait in the queue while Claude keeps building. Build order, one task each: (1) issues, with the 27 high impact pilot issues first; (2) lanes (widths, splits, merges, tapers; ITO has 10 split zones and 4 taper findings); (3) hero roads beside their photos, focus outlines, corridors and roads that end at the map edge; (4) areas and landmarks (the 351 pilot candidates with their proposed tiers, the 7 name-fallback matches flagged).

## Verification

- A **map health report** per bake (`harness/reports/map/health.json`): issues found by rule, repaired automatically, fixed by overrides, stale overrides, and left open.
- **Gate counts**: at each phase gate, open boundary ports, floating ends, unjoined ends, overlapping road faces, broken lane continuity at splits and merges, and tapers out of limits are zero, or each remaining one is explained in the report.
- **Tests in the bake**: no ground above a road inside a corridor; collider against drawn surface within 0.05 m on sampled points; tile seams match exactly; a known landmark lands at its district position.
- The **verifier screenshots every repaired site** (before and after where possible) and reads them. Hero roads are read against their reference photos.
- A **map health panel** on the dashboard shows the latest report and links to the map inspector.

## Pilot

Anmol's pick (sitting 2): Connaught Place with Jantar Mantar, India Gate, ITO with Pragati Maidan, and Chandni Chowk with Red Fort. In the signed seamless map the pilot is the pilot centre, one continuous piece of the centre block: those four as focus districts plus Paharganj with the New Delhi station, GB Road and everything between them, about 20 km2 (estimate). Janpath, Barakhamba Road, Minto Road and BSZ Marg are ordinary real roads inside it. The station forecourt for mission M01 is inside it. The hard cases are all inside it:

- Connaught Place: radial roads, inner and outer circles, the first hero roads.
- The ITO and Pragati Maidan flyovers: stacked flyovers, ramps, the tunnel.
- Chandni Chowk: dense old city, narrow lanes, buildings tight to roads.
- India Gate: the hexagon and the Lutyens avenues.
- One metro line: the Blue Line stretch from Mandi House past Pragati Maidan to Indraprastha (elevated viaduct, stations, foot over bridges; planner call P0-022, `DELHI_WORLD.md` section 4).
- The Yamuna bank at ITO, so the river edge and the start of the Vikas Marg bridge are proven in the pilot. Corridors are proven with the first far block.

Then the rest of the centre block with Laxmi Nagar, then the far blocks with their corridors, then the later unlocks.

## Model tier

Fable tier tasks (project rules, "Fable tier"): the lane-level road model first, then the repair rules and auto-repair, the elevation solver, the junction and lane mesh builder, terrain that fits roads, and the coordinate system and bake pipeline. The map inspector page is a normal builder task.

## OSM is the starting point, not the final word (Anmol 2026-11-13)

Anmol: "OSM is good for reference ... but obviously data is not correct. Like the width of the divider ... once we get the reference, on top of that we work. Maybe if we have to delete something that OSM has provided, it's okay to delete ... We don't have to be stuck with OSM. Entirely."

- OSM gives the street layout and the idea; the game's road is our decision. Widths, lane counts, medians and dividers, kerbs, footpaths, junction shapes and turn lanes are set from photos and satellite where they differ from OSM, through the existing patch actions (`set_lanes`, `set_tag`, `replace_geometry`, `move_node`, `remove`) and, for hero roads, an authored road blueprint (cross sections per stretch: carriageway, median width and type, footpaths, service lanes).
- Deleting OSM features is allowed when they are wrong or add nothing to the game (duplicate ways, phantom service roads, tracks across lawns, broken footpaths). Every removal is a patch with a reason, so it survives a new extract and can be undone.
- Hero roads (CP circles and radials, Janpath, Kartavya Path, the India Gate hexagon, Ring Road at ITO) are checked against reference photos for median width, lane count and footpath width; the area passes add a side by side of a photo and the game view.
- Buildings follow the same rule through the area blueprints (DELHI_WORLD.md, "OSM is reference, not the final word").
- **Adding is as normal as deleting (Anmol 2026-11-13).** "We might have to add some things on top. For example, a side road needs to be there, but it's not there ... Then we have to add it. The proper divider. Or separation." Patches gain add actions: `add_way` (a road, service lane or slip road with its tags and lane set, joined to the graph at named nodes), `add_median` (a divider or separator of a given width and type along a stretch, splitting the carriageway), `add_footpath`, `add_crossing` and `add_barrier`. Each added feature carries its reference (photo or satellite link and date) and goes through the same rules, lane model, elevation solver and checks as an OSM way. The map inspector gets a draw tool for them.
- **Real-life references come first.** Before a hero road or area pass changes the map, the builder collects references from the internet (photos, satellite views, street-level imagery) into the area reference sheet, and every add, delete or width change cites one.
- **The owner queue is for genuine questions only (Anmol 2026-11-13).** "If you're asking me to do around 2500 fixes, that's a lot ... many of them would be very basic and can be handled by you only." The repair layer and a top-view judge pass resolve every issue they can decide: buildings over roads are shifted back, trimmed or reshaped; overlapping roads are merged or separated; dead ends and gaps are connected or cleanly terminated. The map does not have to be an exact replica; roads must be good and read as Delhi. Only sites still genuinely unclear reach Anmol, at most about 50 for the pilot, each as a plain question with options. The inspector stays as a viewer.

## Bend the map where real geometry fights the game (Anmol 2026-11-17)

Anmol: "It should look like Delhi. It doesn't have to be pitch perfect ... If we change a geometry a little bit, but should not be in a way that people say, oh wait, that's so wrong." Agreed the same day: "We are fixing the map right now. Yes, we should use this rule. And then once the geometry is locked, everything is sorted."

- **While the map is being fixed (now, until the final map sign-off):** when a real layout fights the game (a slip road meeting a deck at an awkward point, a closure that has no spot on its arm, a raised road ending at a level junction, a tight junction or odd fork), the builder moves or simplifies the road in the road map design instead of fighting it in the bake: move a piece up to about 50 m, remove a short side road, draw a simple ramp, straighten or simplify a junction. Buildings next to a moved road follow it.
- **Famous places stay exact:** India Gate and its hexagon, the CP circles and radials, ITO, Kashmere Gate, Chandni Chowk, Red Fort, the named flyovers and river bridges, and every landmark in harness/data/landmarks.json. A move inside their outline is not allowed without the owner.
- **Every move is listed** in harness/design/map/BENT_MAP.md: place, coordinates, what moved and by how much, why, the task, and a before and after eye level shot (eyeview.mjs). A move not in the list is a fault.
- **Anything a Delhi person would likely notice goes to the owner first** as a dashboard notice with a recommended default: a well-known junction, a market entrance, a metro station's road. Small, unknown spots go ahead.
- **After the final map sign-off the geometry is locked:** any move goes to the owner first.
- The check that holds this (every bend patch has a BENT_MAP row with both shots; no bend inside a famous place outline) is `node harness/bin/bentmap.mjs`, with its test in `npm test` (P2-239; ROAD_RULES.md 21.28, rules.json `rr_bent_map_listed`). A bend is declared on its repair table entry (`bend`); the famous outlines are in `harness/data/famous_places.json`.
