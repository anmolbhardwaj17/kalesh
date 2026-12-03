## Worker paths never wait on the main thread (P2-217). A tile worker that calls something which needs the main thread
## to flush the renderer (reading a mesh back, loading a model the first time) waits a frame at best; with the main
## thread waiting on the worker pool at the same moment the boot hangs for good (P2-216 at rajpath_india_gate). Each
## case here runs one real worker path on a WorkerThreadPool task while the main thread spins without touching the
## renderer: a path that finishes is safe, one that is still waiting after SPIN_MS needs the main thread.
## One task at a time: the headless renderer's mesh storage takes meshes from one thread at a time (stream_core.gd).
extends RefCounted

const Check := preload("res://tests/check.gd")
const Prims := preload("res://scenes/standin/prims.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const GroundRoads := preload("res://world/systems/ground_roads.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Colliders := preload("res://world/systems/colliders.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const Infra := preload("res://world/systems/infra.gd")
const PlotDress := preload("res://world/systems/plot_dress.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const LandmarkCases := preload("res://tests/test_landmark_kit.gd")
const TEST_TILES := "res://world/test_tiles/"
## A worker path that is still running after this long while the main thread does not flush is waiting on it (the
## slowest real case, the ITO infra tile, prepares in about 0.3 s headless).
const SPIN_MS := 4000

var t
var tree: SceneTree


## Runs `job` on a worker while the main thread spins without a renderer call. True when it finished within SPIN_MS
## (times Check.BUSY_FACTOR when the machine is busy, P2-999: the landmark kits took over 4 s at load 40; a job that
## waits on the renderer never finishes during the spin, so the wider limit only costs the probe test time).
## A job that waits on the main thread is then let go (frames flush the renderer), so the suite never hangs.
func _off_main(job: Callable) -> bool:
	var spin := int(Check.load_limit(SPIN_MS, Check.machine_load()))
	var id := WorkerThreadPool.add_task(job, false, "worker safety probe")
	var t0 := Time.get_ticks_msec()
	while not WorkerThreadPool.is_task_completed(id) and Time.get_ticks_msec() - t0 < spin:
		OS.delay_usec(500)
	var done := WorkerThreadPool.is_task_completed(id)
	while not WorkerThreadPool.is_task_completed(id):
		await tree.process_frame
	WorkerThreadPool.wait_for_task_completion(id)
	return done


func test_the_probe_sees_a_worker_that_waits_on_the_renderer() -> void:
	# a PrimitiveMesh read back on a worker: the engine call P2-217 took out of the stand-in primitives
	var out := {}
	var done: bool = await _off_main(func() -> void:
		var m := BoxMesh.new()
		out["n"] = (m.get_mesh_arrays()[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())
	t.ok(not done and int(out.get("n", 0)) == 24, "a BoxMesh read back on a worker waits for the main thread (the probe works)")


func test_making_resources_on_a_worker_does_not_wait() -> void:
	# what the tile workers do make: meshes, multimesh buffers, materials (and a texture, which none makes today)
	var out := {}
	var done: bool = await _off_main(func() -> void:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var mat := ShaderMaterial.new()
		mat.shader = Shader.new()
		mat.set_shader_parameter("x", 1.0)
		m.surface_set_material(0, mat)
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = m
		mm.instance_count = 1
		mm.buffer = PackedFloat32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])
		var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
		out["tex"] = ImageTexture.create_from_image(img)
		out["mesh"] = m)
	t.ok(done and out.size() == 2, "ArrayMesh, MultiMesh buffer, ShaderMaterial and ImageTexture made on a worker do not wait")


func test_stand_in_primitives_build_on_a_worker() -> void:
	var out := {}
	var done: bool = await _off_main(func() -> void:
		# a key no stand-in uses, so the cache cannot already hold it
		out["cyl"] = Prims.unit_cyl(7, 0.3125)
		out["box"] = Prims.box_arrays(Vector3(1, 2, 3))
		out["sph"] = Prims.sphere_arrays(1.0, 2.0, 9, 4))
	t.ok(done and out.size() == 3, "boxes, cylinders and spheres build on a worker without the main thread")


func test_streamed_systems_prepare_on_a_worker() -> void:
	var index: RefCounted = TileIndex.open(TEST_TILES)
	var holder := Node3D.new()
	var mats := TileMesh.stand_ins()
	var key := Vector2i(9, -5)
	var systems := [GroundRoads.new(holder, mats), Buildings.new(holder, mats), Colliders.new(holder), Lanes.new()]
	if not index.infra.is_empty():
		systems.append(Infra.new(holder, index.infra, TEST_TILES))
	for sys: Object in systems:
		var out := {}
		var done: bool = await _off_main(func() -> void:
			var tile: Dictionary = TileReader.read(index.path(key))
			out["part"] = sys.prepare(tile) if tile.ok else {"error": tile.error})
		var part: Variant = out.get("part")
		t.ok(done and not (typeof(part) == TYPE_DICTIONARY and (part as Dictionary).has("error")), "%s prepares the ITO tile on a worker without the main thread" % sys.id)
		if typeof(part) == TYPE_DICTIONARY:
			while not sys.dispose({"key": key}, part):
				pass
	# the buildings system started the library's room and surface image loads (a pool group task): let them finish as
	# the game does, so no task outlives the suite
	var lib = Buildings.library()
	var t0 := Time.get_ticks_msec()
	while (lib.rooms != null and lib.rooms.pending() or lib.surfaces != null and lib.surfaces.pending()) and Time.get_ticks_msec() - t0 < 60000:
		lib.poll_rooms()
		lib.poll_surfaces()
		await tree.process_frame
	holder.free()


func test_plot_dress_prepares_on_a_worker() -> void:
	var dir := Check.tmp_dir("worker_safety")
	DirAccess.make_dir_recursive_absolute(dir + "plots")
	# every prop and wall kind the dress kit knows, so each primitive it asks for is built on the worker
	var props := []
	var x := 0.0
	for k: String in ["gate", "gate_light", "guard_hut", "booth", "stand_sign", "barricade", "lamp_lantern", "work_sign", "earth_heap",
			"pipes", "trench", "sand_heap", "bricks", "rebar", "mixer", "site_hut", "cement_bags", "pit", "site_gate", "island", "bins",
			"generator", "fuel_canopy", "fuel_kiosk", "sedan", "taxi", "auto", "scooter"]:
		props.append([k, x, 0.0, 20.0, 0.3, 0.5])
		x += 12.0
	var rec := {"p": props, "w": [["compound", [0.0, 0.0, 5.0, 27.4, 0.0, 5.0]], ["railing", [0.0, 0.0, 9.0, 20.0, 0.0, 9.0]],
		["hedge", [0.0, 0.0, 12.0, 8.0, 0.0, 12.0]], ["chain", [0.0, 0.0, 90.0, 9.0, 0.0, 90.0]]], "l": [[8.75, 0.0, 17.6, 8.75, 0.0, 22.4, 0]]}
	var f := FileAccess.open(dir + "plots/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(rec))
	f.close()
	# the system warms its parked models on this (main) thread as it starts; the worker only reads them
	var sys = PlotDress.new(Node3D.new(), dir, {"tiles": {"0_0": props.size() + 4}})
	var out := {}
	var done: bool = await _off_main(func() -> void: out["part"] = sys.prepare({"key": Vector2i(0, 0), "origin": Vector3.ZERO}))
	var part: Dictionary = out.get("part", {})
	t.ok(done and int(part.get("walls", 0)) == 4, "plot walls, props and parked vehicles prepare on a worker without the main thread (models %s)" % sys.models_on)
	sys.root.free()


func test_landmark_kits_build_on_a_worker() -> void:
	var out := {}
	var m := Check.machine_load()
	var t0 := Time.get_ticks_msec()
	var done: bool = await _off_main(func() -> void:
		for lm: Dictionary in LandmarkCases.cases():
			out[lm.id] = KitBuild.build(lm))
	var ms := Time.get_ticks_msec() - t0
	print("    worker safety: landmark kits built in %d ms of %d (%s)" % [ms, int(Check.load_limit(SPIN_MS, m)), m.line])
	t.ok(done and out.size() == LandmarkCases.cases().size(), "every landmark recipe builds on a worker without the main thread (%d ms; %s)" % [ms, m.line])


## (P2-509) The baked store on a worker: a landmark entry written, then read back (ResourceLoader.load of the stored
## resource) while the main thread does not flush. (P2-523) Read back twice: a second load of the same file from the
## pool came back null (counted stale, built again in script) and leaked the resource and its load tokens at exit.
func test_baked_store_reads_and_writes_on_a_worker() -> void:
	var lm: Dictionary = LandmarkCases.cases()[0]
	var out := {}
	Baked.reset_stats()
	var done: bool = await _off_main(func() -> void:
		out["built"] = KitBuild.cached(lm)
		out["read"] = KitBuild.cached(lm)
		out["again"] = KitBuild.cached(lm))
	t.ok(done and (out.get("again", {}) as Dictionary).get("levels", []).size() == KitBuild.LEVELS, "a landmark is written to and read from the baked store on a worker without the main thread")
	var s: Dictionary = Baked.info().get("landmarks", {})
	t.ok(int(s.get("stale", 0)) == 0 and int(s.get("hit", 0)) >= 2, "a stored landmark read twice on a worker is a hit both times, never stale (%s)" % s)


func test_parked_picks_read_the_warm_cache_on_a_worker() -> void:
	var warm := VehicleSet.warm("parked")
	var out := {}
	var done: bool = await _off_main(func() -> void:
		var n := 0
		for kind: String in (VehicleSet.data().get("parked", {}) as Dictionary):
			for s in 8:
				if not VehicleSet.parked_pick(kind, s * 7919, "").is_empty():
					n += 1
		out["n"] = n)
	t.ok(done, "parked picks after the main thread's warm read only the cache (%d models warm, %d picks)" % [warm.size(), int(out.get("n", 0))])


## (P2-518) The boot loads the parked models on a Thread of its own (boot_preload.gd) while the scene loads: from a cold
## cache that warm must finish with the main thread spinning, or the boot would wait on it.
func test_parked_warm_runs_cold_on_a_thread() -> void:
	VehicleSet.VehicleModels.clear()
	var th := Thread.new()
	th.start(func() -> Array: return VehicleSet.warm("parked"))
	var t0 := Time.get_ticks_msec()
	while th.is_alive() and Time.get_ticks_msec() - t0 < SPIN_MS * 2:
		OS.delay_usec(500)
	var done := not th.is_alive()
	while th.is_alive():
		await tree.process_frame
	var got: Array = th.wait_to_finish()
	t.ok(done and got.size() > 0, "the parked models load cold on a thread without the main thread (%d models, %d ms)" % [got.size(), Time.get_ticks_msec() - t0])


## (P2-653) The parked table names the procedural e-rickshaw, so the boot's parked warm (boot_preload.gd, a Thread of
## its own) builds it: from a cold cache its model and its parked bands are made on a worker without the main thread
## (its bands are fresh meshes from its arrays: ArrayMesh.duplicate() reads back from the renderer and waits).
func test_procedural_parked_model_builds_cold_on_a_worker() -> void:
	VehicleSet.VehicleModels.VehicleProc.clear()
	VehicleSet.VehicleModels.clear()
	var out := {}
	var done: bool = await _off_main(func() -> void:
		var m: Dictionary = VehicleSet.VehicleModels.model("proc_veh_erickshaw")
		out["bands"] = (VehicleSet.VehicleModels.parked_bands(m) as Dictionary).size())
	t.ok(done and int(out.get("bands", 0)) == 4, "the procedural e-rickshaw and its 4 parked bands build cold on a worker (%s)" % [out])
