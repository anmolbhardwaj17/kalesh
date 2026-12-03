## The debug layer without a running server: user arg parsing, the sim clock (fixed tick, time scale, hold), the
## event ring, perf stats, and that a normal run (no --debug) has no debug node and never loads the debug server.
## The live server is checked end to end by harness/bin/godotsmoke.mjs.
extends RefCounted

const GameArgs := preload("res://core/game_args.gd")
const Leads := preload("res://characters/leads.gd")
const SpawnPinsScript := preload("res://world/spawn_pins.gd")
const PlaySceneScript := preload("res://scenes/play_scene.gd")
const CourseSceneScript := preload("res://scenes/course/course_scene.gd")
const SimClockScript := preload("res://core/sim_clock.gd")
const GameEventsScript := preload("res://core/game_events.gd")
const Stats := preload("res://debug/perf_stats.gd")
const DebugPeer := preload("res://debug/debug_peer.gd")
const DrawnSurface := preload("res://debug/drawn_surface.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const WorldFrame := preload("res://geo/world_frame.gd")

var t
var tree: SceneTree


func test_without_debug_no_debug_node_and_server_not_loaded() -> void:
	var args := tree.root.get_node_or_null("GameArgs")
	t.ok(args != null, "GameArgs autoload exists")
	t.ok(args != null and args.debug == false, "a run without --debug has debug false")
	t.ok(tree.root.get_node_or_null("DebugServer") == null, "no DebugServer node under /root")
	t.ok(tree.get_nodes_in_group("debug_overlay").is_empty(), "no debug overlay node")
	t.ok(not ResourceLoader.has_cached(GameArgs.DEBUG_SERVER_PATH), "debug_server.gd was never loaded")


func test_parse_user_args() -> void:
	var d := GameArgs.parse(PackedStringArray())
	t.ok(d.debug == false and d.verify == false and d.lockstep == false and d.mute == false, "defaults are all off")
	t.ok(d.debug_port == GameArgs.DEFAULT_DEBUG_PORT, "default port")
	t.ok(d.quality == "medium" and d.scene == "" and d.unknown.is_empty(), "default quality, no scene, nothing unknown")
	d = GameArgs.parse(PackedStringArray(["--debug", "--debug-port=5005", "--verify", "--quality=low", "--style", "toon",
		"--scene=scaffold", "--arch=b1", "--lockstep", "--mute"]))
	t.ok(d.debug and d.verify and d.lockstep and d.mute, "flags on")
	t.ok(d.debug_port == 5005, "port from --debug-port=5005 (got %s)" % d.debug_port)
	t.ok(d.quality == "low" and d.style == "toon" and d.scene == "scaffold" and d.arch == "b1", "values, both forms")
	t.ok(d.unknown.is_empty(), "nothing unknown: %s" % [d.unknown])
	d = GameArgs.parse(PackedStringArray(["--debug-port=abc", "--wat", "stray", "--debug=0"]))
	t.ok(d.debug_port == GameArgs.DEFAULT_DEBUG_PORT, "bad port keeps the default")
	t.ok(d.debug == false, "--debug=0 is off")
	t.ok(d.unknown.size() == 3, "bad port, unknown flag and stray word are reported (%s)" % [d.unknown])


## P1-024: the game starts in the streamed city; --spawn picks its start pin.
func test_city_scene_and_spawn_arg() -> void:
	t.ok(ProjectSettings.get_setting("application/run/main_scene") == GameArgs.SCENES[GameArgs.CITY_SCENE], "the main scene is the city")
	for id in GameArgs.SCENES:
		t.ok(ResourceLoader.exists(GameArgs.SCENES[id]), "scene %s exists" % id)
	t.ok(GameArgs.parse(PackedStringArray()).spawn == "", "no --spawn by default")
	t.ok(GameArgs.parse(PackedStringArray(["--spawn=ito_flyover_south"])).spawn == "ito_flyover_south", "--spawn=<pin>")
	# P2-289: the lead and the start vehicle
	var lv := GameArgs.parse(PackedStringArray(["--lead=meera", "--vehicle", "car"]))
	t.ok(lv.lead == "meera" and lv.vehicle == "car" and lv.unknown.is_empty(), "--lead=<id> and --vehicle <kind> (%s)" % [lv])
	t.ok(GameArgs.parse(PackedStringArray()).lead == "", "no --lead by default")
	# P2-825: the look-dev stage's asset ids
	var la := GameArgs.parse(PackedStringArray(["--scene=lookdev", "--asset=handcart,bollard_striped"]))
	t.ok(la.scene == "lookdev" and la.asset == "handcart,bollard_striped" and la.unknown.is_empty(), "--asset=<id>,<id> (%s)" % [la])
	t.ok(GameArgs.parse(PackedStringArray()).asset == "", "no --asset by default")
	t.ok(Leads.pick("") == Leads.DEFAULT and Leads.DEFAULT == "bittu", "no --lead plays Bittu")
	t.ok(Leads.pick("meera") == "meera" and Leads.pick("Danny") == "danny", "a lead by id, any case")
	t.ok(Leads.pick("raju") == Leads.DEFAULT, "an unknown lead plays the default")
	# P2-289: --vehicle picks the start vehicle over the pin's (and over the scene's own car); an unknown kind is ignored
	t.ok(SpawnPinsScript.vehicle_tune("") == "" and SpawnPinsScript.vehicle_tune("tank") == "", "no or an unknown --vehicle: none")
	t.ok(SpawnPinsScript.vehicle_tune("scooter") == SpawnPinsScript.VEHICLES.scooter, "--vehicle=scooter: the scooter tune")
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "auto"}) == SpawnPinsScript.VEHICLES.auto, "--vehicle=auto wins on the test block")
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "tank"}) == "", "an unknown --vehicle keeps the old start")
	var sultan := "res://data/vehicles/platform/cars/sedan_sultan.json"
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "", "verify": false}) == sultan, "normal play starts in the owner's main car, the Sultan (P2-568)")
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "", "verify": true}) == "", "a harness run (--verify) keeps the old start")
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "auto", "verify": false}) == SpawnPinsScript.VEHICLES.auto, "--vehicle wins over the main car")
	# P2-420: the owner's play option --vehicle=suv_mule (a platform car id) in the city and on the course
	var mule := "res://data/vehicles/platform/cars/suv_mule.json"
	var mv := GameArgs.parse(PackedStringArray(["--vehicle=suv_mule", "--scene=course"]))
	t.ok(mv.vehicle == "suv_mule" and mv.scene == "course" and mv.unknown.is_empty(), "--vehicle=suv_mule --scene=course parse (%s)" % [mv])
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": "suv_mule"}) == mule, "--vehicle=suv_mule: the city starts in the mule's build sheet")
	t.ok(PlaySceneScript.start_tune({"tiles": "", "spawn": "chandni_bollards_nsm", "vehicle": "suv_mule"}) == mule, "the mule wins over the owner's start pin's car")
	t.ok(CourseSceneScript.start_tune({"vehicle": "suv_mule"}) == mule, "--scene=course --vehicle=suv_mule: the course starts in the mule")
	t.ok(CourseSceneScript.start_tune({"vehicle": ""}) == "" and CourseSceneScript.start_tune({}) == "", "the course without --vehicle keeps its own car")
	t.ok(CourseSceneScript.start_tune({"vehicle": "tank"}) == "", "an unknown --vehicle keeps the course's car")
	t.ok(CourseSceneScript.start_tune({"vehicle": "auto"}) == SpawnPinsScript.VEHICLES.auto, "a stand-in kind works on the course too")
	t.ok(PlaySceneScript.start_tune({"tiles": "test", "spawn": "", "vehicle": ""}) != mule, "the default start never picks the mule")
	var live := tree.root.get_node("GameArgs")
	if live.tiles == "":
		t.ok(live.tiles_for("scaffold") == "" and live.tiles_for("course") == "", "only the city streams without --tiles")
		t.ok(live.tiles_for("city") in [GameArgs.CITY_TILES, GameArgs.CITY_TILES_PILOT, GameArgs.CITY_TILES_FALLBACK], "the city streams the composite, the pilot set or the test block (%s)" % live.tiles_for("city"))


func test_arch_name_and_setup() -> void:
	t.ok(GameArgs.split_arch("render:city+i3+lod") == PackedStringArray(["render", "city+i3+lod"]), "name and setup split at the first colon")
	t.ok(GameArgs.split_arch("render") == PackedStringArray(["render", ""]), "no setup")
	t.ok(GameArgs.split_arch("") == PackedStringArray(["", ""]), "no bench")
	for id in GameArgs.ARCH_SCENES:
		t.ok(ResourceLoader.exists(GameArgs.ARCH_SCENES[id]), "bench scene %s exists" % id)


func test_default_port_matches_kit_config() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join("../harness/kit.config.json")
	var cfg = JSON.parse_string(FileAccess.get_file_as_string(path))
	t.ok(cfg is Dictionary, "kit.config.json parses")
	if cfg is Dictionary:
		t.ok(int(cfg.godot.debugPort) == GameArgs.DEFAULT_DEBUG_PORT, "kit.config.json godot.debugPort %s == DEFAULT_DEBUG_PORT %d" % [cfg.godot.debugPort, GameArgs.DEFAULT_DEBUG_PORT])


func _clock() -> Node:
	# outside the tree: the clock never touches the engine rates or the physics server
	return SimClockScript.new()


func test_clock_one_tick_per_physics_frame_at_any_scale() -> void:
	var c := _clock()
	var dts: Array[float] = []
	c.sim_tick.connect(func(dt: float) -> void: dts.append(dt))
	t.ok(c.run_frames(60) == 60, "60 physics frames run 60 ticks")
	t.ok(c.ticks == 60, "ticks counted (got %d)" % c.ticks)
	t.near(c.t, 1.0, 1e-9, "t after 60 ticks")
	t.ok(dts.all(func(d: float) -> bool: return d == 1.0 / 60.0), "every tick dt is exactly 1/60 s")
	c.set_scale(4.0)
	t.ok(c.physics_frame() == 1, "scale 4 still runs one tick per physics frame (the engine runs more frames)")
	c.set_scale(0.25)
	t.ok(c.physics_frame() == 1, "scale 0.25 still runs one tick per physics frame (the engine runs fewer frames)")
	c.set_scale(0.0)
	t.ok(c.physics_frame() == 0, "scale 0 runs nothing")
	t.ok(c.state().scale == 0.0 and not c.state().paused, "scale 0 is not a hold")
	c.set_scale(1.0)
	t.ok(c.physics_frame() == 1, "back to scale 1")
	c.free()


func test_clock_c1_rates() -> void:
	for s in [0.25, 0.5, 1.0, 2.0, 4.0, 8.0]:
		var r: Dictionary = SimClockScript.c1_rates(s)
		t.near(r.step, 1.0 / 60.0, 1e-12, "the step stays 1/60 s at time scale %s" % s)
		t.near(float(r.timeScale) * 60.0, float(r.ticksPerSecond), 1e-9, "time scale and ticks per second move together at %s" % s)
	t.ok(int(SimClockScript.c1_rates(0.25).ticksPerSecond) == 15 and int(SimClockScript.c1_rates(4.0).ticksPerSecond) == 240,
		"15 and 240 physics frames per second at scale 0.25 and 4")


func test_clock_hold_at_release_cancel() -> void:
	var c := _clock()
	var tick: float = c.tick
	var h: Dictionary = c.hold({"at": 0.5041})
	t.ok(h.paused == false and is_equal_approx(float(h.at), 0.5041), "hold({at}) answers {paused, t, at}")
	c.run_frames(120)
	t.ok(c.paused, "paused after passing at")
	t.ok(c.t <= 0.5041 + 1e-9 and 0.5041 - c.t < tick, "held at t %.5f, within one tick of 0.5041" % c.t)
	var held_t: float = c.t
	t.ok(c.run_frames(30) == 0, "a held clock runs no ticks")
	t.near(c.t, held_t, 0.0, "a held clock does not move")
	t.ok(c.hold({}).at == null, "the hold point is cleared once reached")
	c.hold({"release": true})
	c.physics_frame()
	t.ok(not c.paused and c.t > held_t, "release resumes")
	c.hold({"at": c.t + 10.0})
	c.hold({"cancel": true})
	c.run_frames(900)
	t.ok(not c.paused, "cancel clears a pending hold")
	var now: float = c.t
	c.hold({"at": now - 1.0})
	t.ok(c.paused and c.t == now, "a hold in the past pauses at once without moving")
	c.free()


func test_clock_hold_on_exact_tick_boundary() -> void:
	var c := _clock()
	c.hold({"at": 30.0 / 60.0})
	c.run_frames(60)
	t.ok(c.paused and c.ticks == 30, "hold on a tick boundary stops on that tick (ticks %d)" % c.ticks)
	c.free()


func test_event_ring() -> void:
	var e: Node = GameEventsScript.new()
	for i in GameEventsScript.RING + 5:
		e.emit_event("x", {"i": i})
	t.ok(e.ring.size() == GameEventsScript.RING, "ring keeps the newest %d" % GameEventsScript.RING)
	t.ok(int(e.ring[0].seq) == 6, "oldest left is seq 6")
	var newer: Array = e.since(e.seq - 3)
	t.ok(newer.size() == 3 and int(newer[0].seq) == e.seq - 2, "since(seq) returns only newer events")
	var ev: Dictionary = e.ring[0]
	t.ok(ev.has("t") and ev.has("w") and ev.type == "x" and ev.has("data"), "event has t, w, type, data")
	e.free()


func test_perf_stats() -> void:
	var s := Stats.stats([])
	t.ok(s.p50 == 0.0 and s.p95 == 0.0 and s.max == 0.0, "empty list gives zeros")
	var a := []
	for i in range(100, 0, -1):
		a.append(float(i))
	s = Stats.stats(a)
	t.near(s.p50, 51.0, 1e-9, "p50 of 1..100 (nearest rank, index 50)")
	t.near(s.p95, 96.0, 1e-9, "p95 of 1..100")
	t.near(s.max, 100.0, 1e-9, "max")
	t.near(Stats.mean([1.0, 2.0, 3.0]), 2.0, 1e-9, "mean")


## P2-228: a frame recording's per frame buffers count in the game's static memory, so stopping a recording frees them
## (a 200 s fly pass held 19 MB until the next start, and the grey drive's memory check read that as the game's growth).
func test_stream_probe_record_clear_frees_its_buffers() -> void:
	var probe: Node = load("res://debug/stream_probe.gd").new()
	var lists: Array = [probe._frame, probe._sim, probe._core, probe._attach, probe._calls, probe._proc, probe._render, probe._phys,
		probe._tail, probe._between, probe._logic, probe._draw, probe._gpu]
	var m0: int = OS.get_static_memory_usage()
	for list: Array in lists:
		for i in 20000:
			list.append(float(i))
	for list: Array in [probe._steps, probe._gone, probe._procs, probe._forced, probe._real, probe._pipes]:
		for i in 20000:
			list.append(i)
	probe._vmem_long[5] = {"videoMB": 1.0}
	var m1: int = OS.get_static_memory_usage()
	t.ok(m1 - m0 > 19 * 20000 * 16, "20000 frames of 19 buffers hold static memory (%d bytes)" % (m1 - m0))
	probe._record_clear()
	var m2: int = OS.get_static_memory_usage()
	var empty: bool = probe._vmem_long.is_empty()
	for list: Array in lists + [probe._steps, probe._gone, probe._procs, probe._forced, probe._real, probe._pipes]:
		empty = empty and list.is_empty()
	t.ok(empty, "every buffer is empty after _record_clear")
	t.ok(m2 - m0 < (m1 - m0) / 20, "the memory is given back (%d of %d bytes left)" % [m2 - m0, m1 - m0])
	probe.free()


## P1-040: the out queue of a debug client. Snapshots stop queueing while the client is behind; responses never do.
func test_debug_peer_skips_snapshots_while_behind() -> void:
	var c := DebugPeer.new()
	var big := "x".repeat(4000)
	var queued := 0
	while c.backlog() <= DebugPeer.SNAPSHOT_BACKLOG and queued < 1000:
		t.ok(c.enqueue({"type": "snapshot", "pad": big}, true), "a snapshot queues while the backlog is small")
		queued += 1
	var before := c.backlog()
	t.ok(not c.enqueue({"type": "snapshot", "pad": big}, true), "a snapshot is skipped once over %d bytes" % DebugPeer.SNAPSHOT_BACKLOG)
	t.ok(c.skipped == 1 and c.backlog() == before, "skipping queues nothing (skipped %d)" % c.skipped)
	t.ok(c.enqueue({"type": "response", "id": 1, "ok": true}), "a response always queues")
	t.ok(c.backlog() > before, "the response is in the queue")
	t.ok(not c.alive(), "a client with no socket is not alive")
	c.flush() # no socket: does nothing, no error
	t.ok(c.backlog() > before, "flush without a socket keeps the queue")


## P2-191: the drawn surface reader of the city checks (debug/drawn_surface.gd nearest). A wheel on a kerb face lies on
## the line between the road and the footpath, where no up-facing triangle covers it: it is read against the upright
## face. A point on the shared edge of two triangles is read 2 cm to each side. A hole wider than that stays a hole.
func test_drawn_surface_reads_upright_faces_and_shared_edges() -> void:
	var index: RefCounted = TileIndex.open("res://world/test_tiles/")
	t.ok(index != null and index.error == "", "the test block opens")
	var rec: Dictionary = index.raw.tiles[0]
	var key := Vector2i(int(rec.x), int(rec.z))
	var x0 := float(key.x) * WorldFrame.TILE + 100.0
	var z0 := float(key.y) * WorldFrame.TILE + 100.0
	t.ok(WorldFrame.tile_of(x0, z0) == key, "the test point lies in the tile")
	var ds: RefCounted = DrawnSurface.new(index)
	# a made tile in place of the file: a road (y 0) west of x0 + 10, a kerb face on that line up to a footpath (y 0.15)
	# that starts a hair east of it, then a hairline between two footpath triangles at x0 + 12, then a hole of 0.2 m
	var hair := 0.0005
	var tris := PackedVector3Array()
	var mats := PackedStringArray()
	var grid := {}
	var walls := PackedVector3Array()
	var wall_mats := PackedStringArray()
	var wall_grid := {}
	var quads := [
		[x0, x0 + 10.0, 0.0, "road"],
		[x0 + 10.0 + hair, x0 + 12.0, 0.15, "footpath"],
		[x0 + 12.0 + hair, x0 + 14.0, 0.15, "footpath"],
		[x0 + 14.2, x0 + 16.0, 0.15, "footpath"],
	]
	for q: Array in quads:
		var a := Vector3(float(q[0]), float(q[2]), z0)
		var b := Vector3(float(q[1]), float(q[2]), z0)
		var c := Vector3(float(q[1]), float(q[2]), z0 + 4.0)
		var d := Vector3(float(q[0]), float(q[2]), z0 + 4.0)
		# up-facing as the reader sees it: (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z) > 0
		for tri: Array in [[a, b, c], [a, c, d]]:
			var n := mats.size()
			tris.append_array(PackedVector3Array(tri))
			mats.append(str(q[3]))
			DrawnSurface._bin(grid, n, tri[0], tri[1], tri[2])
	var k0 := Vector3(x0 + 10.0, 0.0, z0)
	var k1 := Vector3(x0 + 10.0, 0.0, z0 + 4.0)
	var k2 := Vector3(x0 + 10.0, 0.15, z0 + 4.0)
	var k3 := Vector3(x0 + 10.0, 0.15, z0)
	for tri: Array in [[k0, k1, k2], [k0, k2, k3]]:
		var n := wall_mats.size()
		walls.append_array(PackedVector3Array(tri))
		wall_mats.append("kerb")
		DrawnSurface._bin(wall_grid, n, tri[0], tri[1], tri[2])
	ds._tiles[key] = {"tris": tris, "mats": mats, "grid": grid, "walls": walls, "wall_mats": wall_mats, "wall_grid": wall_grid}
	var road: Dictionary = ds.nearest(x0 + 5.0, z0 + 2.0, 0.01)
	t.ok(str(road.get("material", "")) == "road" and absf(float(road.gap) - 0.01) < 1e-4, "a contact on the road reads the road (%s)" % str(road))
	t.ok(ds.heights(x0 + 10.0 + hair * 0.5, z0 + 2.0).is_empty(), "no up-facing triangle covers a point on the kerb line")
	var kerb: Dictionary = ds.nearest(x0 + 10.0 + hair * 0.5, z0 + 2.0, 0.07)
	t.ok(str(kerb.get("material", "")) == "kerb" and float(kerb.get("gap", 1.0)) == 0.0, "a contact on the kerb face stands on the kerb (%s)" % str(kerb))
	var over: Dictionary = ds.nearest(x0 + 10.0 + hair * 0.5, z0 + 2.0, 0.6)
	t.ok(str(over.get("material", "")) != "kerb" and float(over.get("gap", 0.0)) > 0.4, "a point 0.45 m over the kerb face is not on it: it reads the surface beside it, with its gap (%s)" % str(over))
	var edge: Dictionary = ds.nearest(x0 + 12.0 + hair * 0.5, z0 + 2.0, 0.15)
	t.ok(str(edge.get("material", "")) == "footpath" and float(edge.get("gap", 1.0)) < 1e-4, "a point on the shared edge of two triangles reads the surface beside it (%s)" % str(edge))
	t.ok(ds.nearest(x0 + 14.1, z0 + 2.0, 0.15).is_empty(), "the middle of a hole 0.2 m wide stands on nothing")
