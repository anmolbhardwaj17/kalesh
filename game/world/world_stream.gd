## The streamed city of a scene: one tile folder (--tiles=test, the committed test block; --tiles=full, the baked
## pilot; or a res:// folder), the streaming core and the streamed systems of this stage (ground and roads, building
## shells, colliders, lanes). It only puts the pieces together and starts the game on them:
## - `attach(scene, dir)` adds it to a scene that has the scaffold's World node and car, and hides the stand-in ground;
## - the first ring loads in a burst around the spawn pin (game/data/spawn_pins.json, the game arg --spawn, P1-024) and
##   the vehicle stands on the nearest lane there; when the pin's tile is not in the folder (the 9-tile test block) the
##   ring loads round the tile nearest to India Gate (the pivot of the map) and the car stands on the longest lane of
##   that tile. GameArgs.world_ready turns true (the debug `ready`) once the ring around the car is attached with its
##   colliders;
## - the streaming focus follows whichever node the player controls (the group "player": the vehicle or the
##   character on foot, game/characters/player_mode.gd);
## - `teleport()` moves the player and returns when the ring there is attached and the player stands on the ground.
## Loading, timing and building live in game/world/streaming/ and game/world/systems/, one job per file.
extends Node3D

const Lib := preload("res://render/materials/material_library.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const StreamCore := preload("res://world/streaming/stream_core.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const StandGround := preload("res://world/systems/stand_ground.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const GroundRoads := preload("res://world/systems/ground_roads.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Colliders := preload("res://world/systems/colliders.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const LandmarkSlots := preload("res://world/landmark_slots.gd")
const Landmarks := preload("res://world/systems/landmarks.gd")
const Infra := preload("res://world/systems/infra.gd")
const PlotDress := preload("res://world/systems/plot_dress.gd")
const Dressing := preload("res://world/systems/dressing.gd")
const Vegetation := preload("res://world/systems/vegetation.gd")
const GreyEdges := preload("res://world/systems/grey_edges.gd")
const GreyBuildings := preload("res://world/systems/grey_buildings.gd")
const GreyPlaces := preload("res://world/systems/grey_places.gd")
const GreyHud := preload("res://ui/grey_hud.gd")
## The place list of the grey drivable test (P2-200, tools/fixtures/gen_grey_fly.mjs): x z world points.
const AccessWatch := preload("res://world/access_watch.gd")
const Traffic := preload("res://ai/traffic.gd")
const Gps := preload("res://ui/gps.gd")
const FlyWorld := preload("res://world/fly_world.gd")
const LifeSystems := preload("res://world/life_systems.gd")
const RingPlan := preload("res://world/streaming/ring_plan.gd")
const FarRing := preload("res://world/systems/far_ring.gd")
const FarRim := preload("res://world/lod/far_rim.gd")
const FrameMarks := preload("res://world/landmarks/frame_marks.gd")
const RiverSheet := preload("res://world/systems/river_sheet.gd")
const RoadStuds := preload("res://world/systems/road_studs.gd")
const StudDraw := preload("res://render/road_stud_draw.gd")
const Beacons := preload("res://render/beacons.gd")
## The kit landmarks within this distance of the start are built before the game says ready (no hero pops in).
const LANDMARK_READY_M := 1800.0
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityJoin := preload("res://world/streaming/city_join.gd")
const STAND_INS := ["Ground", "Road", "NorthPost", "GroundCollider"]  # the scaffold's stand-ins the tiles replace
## A ring that is not attached after this much wall time is reported and the game goes on.
const RING_WAIT_S := 30.0
## A ground ray starts this far above the highest thing a tile can hold and ends this far below its lowest ground.
const RAY_UP := 400.0
const RAY_DOWN := 100.0
## A spawn pin stands the vehicle on a lane at most this far from the pin.
const SPAWN_REACH := 60.0

var index: RefCounted = null
var frame: RefCounted = null
var core: Node = null
var lanes: RefCounted = null
var colliders: RefCounted = null
var ground_roads: RefCounted = null
## The infrastructure kits (game/world/systems/infra.gd, P2-034); null when the folder has no infra.json.
var infra: RefCounted = null
## The plot edges and lived-in ground (game/world/systems/plot_dress.gd, P2-038); null when the folder has no plots.json.
var plots: RefCounted = null
## Trees, shrubs, hedges and lawns (game/world/systems/vegetation.gd, P2-037); null when game/data/vegetation has no index.
var vegetation: RefCounted = null
## The street dressing by recipe and its life points (game/world/systems/dressing.gd, P2-013); null without dress.json.
var dressing: RefCounted = null
## The road studs (P2-640, game/render/road_stud_draw.gd); null with --style-off=studs.
var studs: Node3D = null
var beacons: Node3D = null  ## the aviation lamps (P2-442, render/beacons.gd); null with --style-off=beacons
var buildings: RefCounted = null
## The parts kit landmarks and the far silhouettes (game/world/systems/landmarks.gd, P2-007).
var landmarks: Node3D = null
var frame_marks: Node3D = null  ## the far landmark stand-ins of the frame (P2-476, landmarks/frame_marks.gd)
## Road access for the player's vehicle (game/world/access_watch.gd, P2-045): the access_violation events.
var access: Node = null
## The traffic stand-in (game/ai/traffic.gd, P2-045), off until the debug hook traffic('start').
var traffic: Node3D = null
## The route line (game/ui/gps.gd, P2-045), drawn while a target is set.
var gps: Node3D = null
var booted := false
## The grey drivable test (--grey, P2-191): plain grey tiles, no dressing systems (buildings, plots, vegetation stay null).
var grey := false
## The grey world's edges (P2-193, game/world/systems/grey_edges.gd): exits, closures, gates, backdrop strips, the map edge.
var grey_edges: Node3D = null
## The grey test's pilot buildings behind the building key (P2-200, game/world/systems/grey_buildings.gd), its place
## labels while flying (grey_places.gd) and its key help and map key (game/ui/grey_hud.gd).
var grey_buildings: RefCounted = null
var grey_places: Node3D = null
var grey_hud: CanvasLayer = null
var load_ms := 0
## The start: {pin, name, lane, pos: [x, y, z], heading, offM} (pin "" when the old start near India Gate was used).
var spawn := {}
## (P2-1035) the last vehicle teleport's stand_ground answer (state().world.stand): {hit, x, z, y, moved, raised, deck}.
var last_stand := {}
var _t0 := 0
## Counts teleports: one that is overtaken by a later one while it waits for its ring gives up.
var _teleports := 0
## Fly mode (P2-183): the node the streaming focus follows instead of the player while flying, or null.
var fly_node: Node3D = null
var _fly := FlyWorld.new()


## Opens the folder and builds the core with its systems; false (the reason printed) when the index is missing.
func setup(dir: String, build_landmarks := true) -> bool:
	_t0 = StreamCore.BootProfile.start()
	index = TileIndex.open(dir)
	if index.error != "":
		print("tiles: %s" % index.error)
		return false
	dir = index.layers  # (P2-468) the dressing layers' folder: the pilot's for the composite city (city_index.gd)
	frame = WorldFrame.from_index(index.raw)
	core = StreamCore.new()
	core.name = "Stream"
	core.setup(index)
	StreamCore.BootProfile.part("index")
	var ga: Node = (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameArgs")
	grey = ga != null and bool(ga.get("grey"))
	if grey:
		# the grey world draws no landmarks: the folder of the one bake holds a landmark file (P2-243), and with it the
		# landmark kits, models and far silhouettes would load here (22 s of load against 2 s without)
		index.landmarks = []
		index.far_landmarks = []
		_setup_grey()
		return true
	var stand_ins := TileMesh.stand_ins()
	# the ground between the kerb and the buildings (P2-038): what it is made of per area, from the folder's plots
	var ground := {}
	if not index.plots.is_empty():
		ground = PlotDress.ground_materials(dir, index.plots)
		for k: String in ground:
			stand_ins[k] = ground[k]
		# the raised footpaths along the roads are the same paving as the walks behind them (P2-083: they were a flat
		# grey strip beside the pavers), and the library's floors read their seams from the same cover image
		if ground.has("walkway"):
			stand_ins["footpath"] = ground["walkway"]
			var gm: ShaderMaterial = ground["walkway"]
			Lib.set_cover(gm.get_shader_parameter("cover_field"), gm.get_shader_parameter("cover_rect"))
	var lawn := Vegetation.lawn_material(ground)  # the lawns (P2-037): mown grass with worn edges, not flat green
	Vegetation.set_hero_lawn(lawn, index.landmarks)
	stand_ins["lawn"] = lawn
	stand_ins["moat"] = Vegetation.moat_material(lawn)  # (P2-440 round 2) the moat's banks and bed rough grass
	StreamCore.BootProfile.part("ground")
	ground_roads = GroundRoads.new(self, stand_ins)
	buildings = Buildings.new(self, stand_ins)
	buildings.layers_dir = Buildings.Layers.source(dir, index.bake_hash)
	colliders = Colliders.new(self)
	lanes = Lanes.new()
	var systems: Array = [ground_roads, buildings, colliders, lanes]
	StreamCore.BootProfile.part("buildings")
	# the infrastructure kits (P2-034): drawn from infra.json, the tiles' plain shapes stay colliders only
	if not index.infra.is_empty():
		infra = Infra.new(self, index.infra, dir, index.infra_store, index.infra_pilot, index.infra_lazy)
		ground_roads.skip.append_array(GroundRoads.KIT_ENVELOPES)
		systems.append(infra)
	StreamCore.BootProfile.part("infra")
	if not index.plots.is_empty():
		plots = PlotDress.new(self, dir, index.plots, ground)
		buildings.back_faces = index.plots.get("back_faces", [])
		systems.append(plots)
	StreamCore.BootProfile.part("plots")
	# trees, shrubs and hedges (P2-037) from the committed planting of this bake; `--style-off=vegetation` leaves it out
	var off := str(ga.get("style_off")) if ga != null else ""
	# (P2-1190) one shadow-only caster mesh a tile for the ground and roads and the plot statics; `--style-off=casters`
	# keeps every drawn mesh casting (the A/B)
	ground_roads.casters = not "casters" in off.split(",")
	if plots != null:
		plots.casters = ground_roads.casters
	# (P2-555) the river sheet's file, read before the planting streams (no tree stands in its water)
	if index.composite_hash != "":
		RiverSheet.read_for(str(index.bake_hash), str(index.frame_bake_hash), off.split(","))
	if not Vegetation.load_index().is_empty() and index.count() > 50 and not "vegetation" in off.split(","):
		vegetation = Vegetation.new(self, index.bake_hash)
		# (P2-472) the composite city's frame tiles read the frame planting
		vegetation.set_frame(index.sets, str(index.frame_bake_hash))
		systems.append(vegetation)
	StreamCore.BootProfile.part("vegetation")
	# the street dressing by recipe (P2-013): `--style-off=recipes` leaves it out (the cost A/B)
	var dress_index := Dressing.load_index(dir)
	if not dress_index.is_empty() and not "recipes" in off.split(","):
		dressing = Dressing.new(self, dir, dress_index)
		systems.append(dressing)
	StreamCore.BootProfile.part("dressing")
	if not "studs" in off.split(","):  # the road studs (P2-640); `--style-off=studs` is the cost A/B
		studs = StudDraw.new()
		systems.append(RoadStuds.new(studs))
	for sys: Object in systems:
		core.register(sys)
	# The core is this node's first child, before any tile node: children leave the tree last child first, so when
	# the scene goes the tile nodes have left before the core unloads (tile_mesh.gd dispose relies on it).
	add_child(core)
	if studs != null:
		add_child(studs)
	StreamCore.BootProfile.part("register")
	landmarks = Landmarks.new()
	landmarks.setup(index, build_landmarks)
	add_child(landmarks)
	# (P2-1021) the skyline marks of the rim: drawn once, at their real bearing (far_rim.gd)
	var rim_marks := FarRim.marks(str(index.composite_hash), off.split(","))
	FarRim.drop_far_when_ready(landmarks, rim_marks)
	# (P2-476) the far landmark stand-ins of the frame (frame_marks.gd), each taking its pilot far silhouette out
	frame_marks = FrameMarks.new()
	frame_marks.setup(str(index.composite_hash), off.split(","), landmarks)
	if frame_marks.marks.is_empty():  # not the composite city (the test block, the pilot): no node at all
		frame_marks.free()
		frame_marks = null
	else:
		add_child(frame_marks)
	FarRim.place_infra(index.infra_skyline, rim_marks)
	StreamCore.BootProfile.part("landmarks")
	if infra != null and build_landmarks:
		Infra.skyline(self, index.infra_skyline, landmarks.haze)
	StreamCore.BootProfile.part("skyline")
	if build_landmarks and not "beacons" in off.split(","):  # the red lamps on tall structures (P2-442)
		beacons = Beacons.attach(self, index.landmarks, index.infra_skyline if infra != null else [], str(index.composite_hash))
	StreamCore.BootProfile.part("beacons")
	load("res://world/infra/power_lines.gd").city(self, beacons, index, build_landmarks, off)  # HV lines, masts (P2-658)
	StreamCore.BootProfile.part("power_lines")
	_lane_systems(dir)
	StreamCore.BootProfile.part("lane_systems")
	if not "far" in off.split(","):
		# (P2-554) the composite city's own far meshes cover the whole map (npm run farlod:city); the pilot's otherwise
		var far: Node3D = null
		# `--style-off=farcity` keeps the P2-012 far ring (the pilot's meshes, every skyline cell at the start, no skirt or
		# floor): the before of P2-554 for the boot A/B
		var legacy := "farcity" in off.split(",")
		if index.composite_hash != "" and not legacy:
			# (P2-1019) `--style-off=band` leaves the backdrop band's ground out (the band's cost A/B)
			# (P2-1020) `--style-off=bandblocks` leaves the band's shells, massing and cards out (their cost A/B)
			# (P2-1021) `--style-off=rim` leaves the skyline rim out (its cost A/B)
			far = FarRing.attach(self, FarRing.CITY_DIR, index.composite_hash, core, false, "band" in off.split(","), "bandblocks" in off.split(","), "rim" in off.split(","), "farlights" in off.split(","))
		if far == null:
			FarRing.attach(self, dir, index.bake_hash, core, legacy)
	StreamCore.BootProfile.part("far")
	# (P2-555) the Yamuna outside the pilot: one water sheet over the frame's channel (river_sheet.gd)
	if index.composite_hash != "":
		RiverSheet.attach(self, stand_ins["water"], stand_ins["bed"])
	StreamCore.BootProfile.part("river")
	CityJoin.attach(self)
	StreamCore.BootProfile.part("city_join")
	LifeSystems.attach(self)
	StreamCore.BootProfile.part("life")
	StreamCore.BootProfile.lap("setup")
	return true


## The grey drivable test (--grey, P2-191): every tile mesh in one flat grey road or one flat grey ground material
## (building shells of the pilot too, as plain grey boxes: their colliders are in the tiles), the tile colliders and
## the lane graph. No kits, plots, vegetation, landmarks, facade modules or rooms.
func _setup_grey() -> void:
	var grey_mats := TileMesh.grey_stand_ins()
	ground_roads = GroundRoads.new(self, grey_mats)
	ground_roads.skip = [GreyBuildings.MATERIAL]
	# P2-200: the pilot's own buildings behind the building key, hidden at the start (the grey test is roads and
	# terrain); their collider faces leave the physics space with them, so a hidden building is no invisible wall
	grey_buildings = GreyBuildings.new(grey_mats, false)
	colliders = Colliders.new(self)
	colliders.split_material = GreyBuildings.MATERIAL
	colliders.split_on = false
	lanes = Lanes.new()
	for sys: Object in [ground_roads, grey_buildings, colliders, lanes]:
		core.register(sys)
	add_child(core)
	add_child(grey_buildings.root)
	landmarks = Landmarks.new()
	landmarks.setup(index, false)
	add_child(landmarks)
	grey_edges = GreyEdges.new()
	grey_edges.setup(index.folder, index.bake_hash)
	add_child(grey_edges)
	_lane_systems(index.folder)
	grey_places = GreyPlaces.new()
	grey_places.setup(self, fly_places().places)
	add_child(grey_places)
	grey_hud = GreyHud.new()
	grey_hud.name = "GreyHud"
	grey_hud.setup(self)
	add_child(grey_hud)


## The building key (P2-200): the pilot's own buildings drawn and solid (on), or neither.
func grey_set_buildings(on: bool) -> void:
	if grey_buildings == null:
		return
	grey_buildings.set_shown(on)
	colliders.set_split(on)


func grey_buildings_shown() -> bool:
	return grey_buildings != null and grey_buildings.shown()


## What state().grey reports (null outside the grey world): the building key, the place labels and the map key.
func grey_info() -> Variant:
	if not grey:
		return null
	return {"pivot": index.raw.get("offset", [0.0, 0.0]), "buildings": grey_buildings.info() if grey_buildings != null else null, "buildingColliders": colliders.split_info(),
		"places": grey_places.info() if grey_places != null else null, "hud": grey_hud.info() if grey_hud != null else null}


func tile_key(x: float, z: float) -> Vector2i:
	return WorldFrame.tile_of(x, z)


## P2-045: the systems that read the lane graph and its access modes.
func _lane_systems(dir: String) -> void:
	access = AccessWatch.new()
	access.name = "Access"
	access.setup(lanes, dir)
	add_child(access)
	traffic = Traffic.new()
	traffic.name = "Traffic"
	traffic.setup(lanes, self)
	add_child(traffic)
	gps = Gps.new()
	gps.name = "Gps"
	gps.setup(lanes)
	add_child(gps)


## Puts the streamed city into a scene that has the scaffold's World node and car. Returns the node, or null when
## the folder has no index (the stand-in ground stays).
static func attach(scene: Node, dir: String) -> Node3D:
	var world := scene.get_node_or_null("World") as Node3D
	if world == null:
		print("tiles: scene %s has no World node, no tiles loaded" % scene.name)
		return null
	var city: Node3D = load("res://world/world_stream.gd").new()
	city.name = "City"
	city.add_to_group("world_stream")
	if not city.setup(dir):
		city.free()
		return null
	city.add_to_group("fly_world")
	for n: String in STAND_INS:
		var stand_in := world.get_node_or_null(n) as Node3D
		if stand_in != null:
			stand_in.visible = false
			if stand_in is CollisionObject3D:
				# the stand-in ground's collider leaves the physics space: the tiles bring their own
				stand_in.process_mode = Node.PROCESS_MODE_DISABLED
	world.add_child(city)
	city.boot(world.get_node_or_null("Car") as Node3D)
	return city


## The first load: the ring round the spawn pin (or the start tile near India Gate), the car on a lane there, then
## the ring round the car.
func boot(car: Node3D) -> void:
	var args := get_node_or_null("/root/GameArgs")
	var sp := await _spawn_on_pin(SpawnPins.pick(str(args.spawn) if args != null and "spawn" in args else ""))
	if sp.is_empty():
		var pivot: Dictionary = frame.block_to_world("centre", 0.0, 0.0)
		var start: Vector2i = index.nearest(pivot.x, pivot.z)
		var corner: Vector3 = index.tiles[start].origin
		core.warp(corner + Vector3(index.size * 0.5, 0.0, index.size * 0.5))
		await _ring()
		sp = lanes.spawn(start)
		if sp.is_empty():
			sp = lanes.spawn()
		if not sp.is_empty():
			sp["pin"] = ""
	if car != null and not sp.is_empty() and car.has_method("place"):
		car.ground_y = sp.pos.y
		car.place(sp.pos.x, sp.pos.z, sp.heading)
		core.warp(car.global_position)
		await _ring()
		# the play camera jumps behind the vehicle at its start instead of lerping in from where the scene put it
		var cam := get_viewport().get_camera_3d()
		if cam != null and cam.has_method("snap"):
			cam.snap()
	if not sp.is_empty():
		spawn = {"pin": sp.pin, "name": sp.get("name", ""), "lane": sp.lane, "pos": [sp.pos.x, sp.pos.y, sp.pos.z], "heading": sp.heading, "offM": sp.get("off_m", 0.0)}
	core.target = car
	StreamCore.BootProfile.lap("first_ring")
	if car != null:
		await landmarks.settle(car.global_position, LANDMARK_READY_M)
	# the room (P2-056) and surface (P2-082) images load on the worker pool from boot: wait for them (8 s at most)
	var rw := StreamCore.BootProfile.lap("landmarks")
	while buildings != null and buildings.rooms_pending() and Time.get_ticks_msec() - rw < 8000:
		await get_tree().process_frame
	StreamCore.BootProfile.part("rooms_wait")
	if buildings != null:
		buildings.tick()
		StreamCore.BootProfile.part("rooms_tick")
		# (P2-355) the folded rooms' nets load from here, off the boot path
		buildings.start_nets()
	StreamCore.BootProfile.part("nets_start")
	booted = true
	load_ms = Time.get_ticks_msec() - _t0
	if args != null:
		args.world_ready = true
	print("tiles: %s streaming, %d of %d tiles in the first ring, hash %s, %d ms%s, start %s%s" % [
		index.folder, core.live_ids().size(), index.count(), index.bake_hash, load_ms, "" if core.errors.is_empty() else " (%d refused)" % core.errors.size(),
		spawn.get("pin", "") if spawn.get("pin", "") != "" else "near India Gate", StreamCore.BootProfile.finish(core)])


## Loads the ring round a spawn pin and finds its lane: the snap of lanes.gd plus {pin, name}, or {} when the pin is
## empty, its tile is not in the folder or no lane is near it.
func _spawn_on_pin(pin: Dictionary) -> Dictionary:
	if pin.is_empty():
		return {}
	var at: Dictionary = frame.geo_to_world(pin.lat, pin.lon)
	var key: Vector2i = WorldFrame.tile_of(at.x, at.z)
	if not index.has(key):
		print("tiles: spawn pin %s lies in tile %s, which %s does not hold" % [pin.id, WorldFrame.tile_id(key), index.folder])
		return {}
	core.warp(Vector3(at.x, index.tiles[key].origin.y, at.z))
	await _ring()
	var sp: Dictionary = lanes.snap(at.x, at.z, pin.heading, SPAWN_REACH)
	if sp.is_empty():
		print("tiles: no lane within %d m of spawn pin %s" % [int(SPAWN_REACH), pin.id])
		return {}
	sp["pin"] = pin.id
	sp["name"] = pin.name
	return sp


## The room image loads (P2-056), the close range surface images (P2-082) and the folded rooms' nets (P2-350, started
## once the city is ready, P2-355) run as worker pool groups: wait for them when the city goes, or a city freed before
## they finish leaves a group unwaited (the engine reports leaked pool pages at exit).
func _exit_tree() -> void:
	if buildings == null or buildings.lib == null:
		return
	for loader: Variant in [buildings.lib.rooms, buildings.lib.surfaces, buildings.lib.nets]:
		if loader != null:
			loader.finish()


## The streaming focus follows the node the player controls (the vehicle or the character on foot).
func _process(_delta: float) -> void:
	for sys: Variant in [infra, buildings, plots, dressing]:  # in this order (plots' parked vehicles, P2-096)
		if sys != null:
			sys.tick()
	if not booted:
		return
	var p := fly_node if fly_node != null and is_instance_valid(fly_node) else get_tree().get_first_node_in_group("player") as Node3D
	if p != null and p != core.target:
		core.target = p


## Pins of the tiles that are live now: [{id, name, kind, x, y, z, tile}] in world metres. A landmark pin (kind
## `landmark`, id `lm:<registry id>`) also has tier, mode, yaw (the compass bearing its front faces) and height.
func live_pins() -> Array:
	var out := []
	for key: Vector2i in core.tiles:
		if not core.is_live(key):
			continue
		var e: Dictionary = core.tiles[key]
		var view: Dictionary = e.get("view", {})
		for p: Dictionary in view.get("pins", []):
			var w: Vector3 = (view.origin as Vector3) + (p.pos as Vector3)
			var pin := {"id": p.id, "name": p.name, "kind": p.kind, "x": w.x, "y": w.y, "z": w.z, "tile": WorldFrame.tile_id(key)}
			for k: String in TileReader.PIN_EXTRA:
				if p.has(k):
					pin[k] = p[k]
			out.append(pin)
	return out


## Staging (debug teleport, later a respawn): puts the player at x, z, loads the ring there in a burst and stands the
## player on the ground. `y` picks the level when it is above the ground there (a flyover deck against the road
## under it): the ground is the first surface under y + 3 m, or under the sky when y is 0 or under every surface.
## False when a later teleport overtook this one before its ring was attached.
func teleport(player: Node3D, to: Vector3, heading := NAN) -> bool:
	_teleports += 1
	var mine := _teleports
	var turn := not is_nan(heading) and player.has_method("foot_position")
	if turn:
		player.place(to.x, to.z, heading)
	elif player.has_method("place"):
		player.place(to.x, to.z)
	else:
		player.global_position = to
	core.warp(Vector3(to.x, player.global_position.y, to.z))
	await _ring()
	if mine != _teleports or not is_instance_valid(player):
		# a later teleport moved the player on while this one waited: that one finishes the job
		return false
	await landmarks.settle(to, LANDMARK_READY_M, 10.0)
	var hit := ground_at(to.x, to.z, to.y + 3.0 if to.y > 0.0 else NAN)
	if not hit.hit:
		hit = ground_at(to.x, to.z)
	if hit.hit and "ground_y" in player:
		# (P2-1035) rule stand_ground: a vehicle on the ground or a deck, never on a booth or a roof (the nearest clear
		# column round a raised top)
		var h: float = heading if turn else (float(player.get("heading")) if "heading" in player else 0.0)
		var st := StandGround.at(self, to.x, to.z, to.y + 3.0 if to.y > 0.0 else NAN, h)
		if not st.hit:
			st = StandGround.at(self, to.x, to.z, NAN, h)
		last_stand = st
		player.ground_y = float(st.y) if st.hit else hit.y
		var sx: float = st.x if st.hit else to.x
		var sz: float = st.z if st.hit else to.z
		if turn:
			player.place(sx, sz, heading)
		else:
			player.place(sx, sz)
	elif hit.hit:
		player.global_position = Vector3(to.x, hit.y, to.z)
	return true


## The collider under a point: a ray down from `from_y` (NAN: from above everything), {hit, y, tile}. `tiles_only` leaves out kit landmarks and raised walks (P2-310); it and `no_props` street props (P2-299).
func ground_at(x: float, z: float, from_y := NAN, tiles_only := false, no_props := false) -> Dictionary:
	var key: Vector2i = WorldFrame.tile_of(x, z)
	var base: float = index.tiles[key].origin.y if index.has(key) else 0.0
	var top := base + RAY_UP if is_nan(from_y) else from_y
	# layer 1 only: the world's colliders, never a vehicle body (layer 2) standing there
	var query := PhysicsRayQueryParameters3D.create(Vector3(x, top, z), Vector3(x, base - RAY_DOWN, z), 1)
	if tiles_only or no_props:
		var skip: Array[RID] = []
		for b: Node in (get_tree().get_nodes_in_group("landmark_kit") if tiles_only else []):
			skip.append((b as CollisionObject3D).get_rid())
		skip.append_array(preload("res://world/plots/plot_walk_kit.gd").live.keys() if tiles_only else [])
		if dressing != null:
			skip.append_array(dressing.body_rids())
		query.exclude = skip
	var res := get_world_3d().direct_space_state.intersect_ray(query)
	if res.is_empty():
		return {"hit": false, "y": 0.0, "tile": WorldFrame.tile_id(key)}
	return {"hit": true, "y": float(res.position.y), "tile": WorldFrame.tile_id(key)}


## Waits until the ring round the focus is attached (or RING_WAIT_S passed: reported, the game goes on).
func _ring() -> void:
	var t0 := Time.get_ticks_msec()
	while is_inside_tree() and not core.ring_ready():
		if Time.get_ticks_msec() - t0 > RING_WAIT_S * 1000.0:
			push_warning("tiles: the ring at %s was not attached after %d s (%s)" % [core.focus, int(RING_WAIT_S), core.info().queue])
			return
		await get_tree().process_frame


## What the debug state reports under `world`.
func info() -> Dictionary:
	var out: Dictionary = core.info()
	out["folder"] = index.folder
	out["bakeHash"] = index.bake_hash
	out["indexTiles"] = index.count()
	out["booted"] = booted
	out["loadMs"] = load_ms
	out["triangles"] = int(ground_roads.triangles) + (int(buildings.triangles) if buildings != null else 0) + (int(infra.triangles) if infra != null else 0)
	out["grey"] = grey
	out["edges"] = grey_edges.info() if grey_edges != null else null
	out["city"] = CityJoin.info(self)  # (P2-468) the composite city: tiles by set, bridges, the edge layer
	out["infra"] = infra.info() if infra != null else {"tiles": 0, "triangles": 0, "nodes": 0}
	out["buildings"] = buildings.info() if buildings != null else {"tiles": 0, "triangles": 0}  # area kits (P2-010)
	out["farRing"] = (get_node("FarRing") as Node).call("info") if has_node("FarRing") else null  # far rings (P2-012)
	out["plots"] = plots.info() if plots != null else {"tiles": 0, "triangles": 0, "vehicles": 0, "walls": 0, "nodes": 0}
	out["vegetation"] = vegetation.info() if vegetation != null else {"tiles": 0, "trees": 0, "plants": 0, "nodes": 0, "bakeHash": ""}
	out["dressing"] = dressing.info() if dressing != null else {"tiles": 0, "props": 0, "life": 0, "nodes": 0}
	out["studs"] = studs.info() if studs != null else null
	out["beacons"] = beacons.info() if beacons != null else null
	out["power"] = (get_node("PowerLines") as Node).call("info") if has_node("PowerLines") else null  # (P2-658)
	out["colliderTriangles"] = int(colliders.triangles)
	out["colliderChunks"] = int(colliders.chunks)
	out["lanes"] = lanes.pieces.size()
	out["access"] = access.info() if access != null else null
	out["spawn"] = spawn
	out["stand"] = last_stand
	out["landmarks"] = {"placed": index.landmarks.size(), "far": index.far_landmarks.size(), "fullDetailCap": LandmarkSlots.cap(index.landmark_limits)}
	out["landmarks"].merge(landmarks.info())
	return out


# ---------------------------------------------------------------- fly world (P2-183)
# The interface fly mode (game/camera/fly_mode.gd) talks to, found in the group "fly_world". Another world (the grey
# drivable test) joins the group with the same methods to get fly mode with its own places and streaming:
#   fly_follow(node)        the streaming focus follows `node` (null: back to the player, play ring and cap)
#   fly_height(h)           the camera is h metres over the ground: the ring and cap for that height
#   fly_jump(pos)           a jump: load the ring round pos in a burst (a load, nothing is playing)
#   fly_ready() -> bool     the ring round the focus is attached (no holes)
#   fly_ground(x, z)        the surface height there (the tile's base before it loads), NAN outside the world
#   fly_places() -> {places: [{id, name, kind, x, z, heading, height}], outside: [names]}
#   fly_name(x, z) -> String the place name for the corner readout
#   fly_drop(player, x, z)  (await) the player on the nearest lane at grade under (x, z): {ok, lane, pos, heading, offM}
#   fly_info() -> Dictionary what state().fly reports about the world side


func fly_follow(node: Node3D) -> void:
	fly_node = node
	if node == null:
		core.set_reach()


func fly_height(h: float) -> void:
	var d := RingPlan.new()
	var want: Dictionary = RingPlan.fly_reach(h, float(d.radius[RingPlan.RING_FULL]), d.cap_tiles, d.hysteresis)
	# change the plan only when the radius moved a tile's tenth: no replan every frame of a climb
	if absf(float(want.radius) - float(core.plan.radius[RingPlan.RING_FULL])) >= 25.0 \
			or (is_equal_approx(float(want.radius), float(d.radius[RingPlan.RING_FULL])) and core.plan.cap_tiles != int(want.cap_tiles)):
		core.set_reach(want.radius, want.cap_tiles, want.cap_bytes)


## A jump is a load (nothing plays while it loads): the ring there loads in a burst, like a teleport's.
func fly_jump(pos: Vector3) -> void:
	core.warp(pos)


func fly_ready() -> bool:
	return booted and core.ring_ready()


func fly_ground(x: float, z: float) -> float:
	var key := WorldFrame.tile_of(x, z)
	if not index.has(key):
		return NAN
	if core.is_live(key):
		var hit := ground_at(x, z, NAN, true)
		if hit.hit:
			return float(hit.y)
	# not loaded yet: the tile's base height is near enough until it is
	return float((index.tiles[key].origin as Vector3).y)


func fly_places() -> Dictionary:
	return _fly.places(index, frame, grey)


func fly_name(x: float, z: float) -> String:
	return _fly.name_at(index, frame, grey, x, z)


## Leaving fly mode: loads the ring under (x, z) and stands the player on the nearest lane at grade (a road, not a
## junction path or a deck), facing along it, within 60, 150 or 400 m. {ok, lane, pos, heading, offM}; ok false (the
## player stays where it was) when no lane is that near.
func fly_drop(player: Node3D, x: float, z: float) -> Dictionary:
	# the ring follows a still point under the camera until the player stands there (the player is still far away,
	# where fly mode found it: following it now would load the ring back there)
	var hold := Node3D.new()
	hold.name = "FlyDrop"
	add_child(hold)
	hold.global_position = Vector3(x, fly_ground(x, z) if not is_nan(fly_ground(x, z)) else 0.0, z)
	fly_node = hold
	core.set_reach()
	core.warp(hold.global_position)
	await _ring()
	var c := FlyWorld.drop_lane(lanes, player, x, z)
	if c.is_empty() or player == null:
		fly_follow(null)
		hold.queue_free()
		return {"ok": false, "lane": "", "pos": [x, 0.0, z], "heading": 0.0, "offM": -1.0}
	var pos: Vector3 = c.pos
	var ok := await teleport(player, pos, float(c.heading))
	fly_follow(null)
	hold.queue_free()
	return {"ok": ok, "lane": str(c.id), "pos": [pos.x, pos.y, pos.z], "heading": float(c.heading), "offM": float(c.d)}


func fly_info() -> Dictionary:
	return {"ready": fly_ready(), "radius": float(core.plan.radius[RingPlan.RING_FULL]), "capTiles": core.plan.cap_tiles,
		"tiles": core.live_ids().size(), "held": core.tiles.size(), "lastBurst": core.last_burst}
