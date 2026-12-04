## (P2-695) The boot preload makes no renderer resource off the main thread in a headless run. The headless renderer
## (servers/rendering/dummy) keeps its textures and meshes in RID owners that are not thread safe: a texture made on
## one thread while another makes one can come back as a RID that no longer resolves, and its initialize then logs
## 'Parameter "t" is null' (dummy/storage/texture_storage.h:85). The parked models' warm (VehicleSet.warm, P2-518) made
## each model's atlas ImageTexture and its ArrayMeshes on a Thread of its own while the city's setup made textures on
## the main thread: platform_fit and the other headless style=none scenarios, which boot the city, logged it about 1 run
## in 10. Headless, the warm now runs on the main thread in the plot dressing's setup (as before P2-518).
extends RefCounted

const BootPreload := preload("res://core/boot_preload.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const TEST_TILES := "res://world/test_tiles/"
## Longest the test waits on the preload (the cold parked warm takes about 0.5 s headless).
const WAIT_MS := 20000

var t
var tree: SceneTree


## The boot's case: the preload starts while the main thread makes textures and meshes the whole time it runs (the
## city scene and the look set up). Every texture the main thread made must still resolve in the renderer.
func test_main_thread_textures_stay_whole_while_the_preload_runs() -> void:
	VehicleSet.VehicleModels.clear()
	var paths := BootPreload.paths_for(TEST_TILES)
	var n := BootPreload.start(TEST_TILES)
	# (P2-698) headless the files load on the main thread in start: no request reaches the loader's threads, whose
	# models and images made meshes and textures while the main thread made its own (a broken texture 1 run in 4)
	var threaded := 0
	for p: String in paths:
		if ResourceLoader.load_threaded_get_status(p) != ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
			threaded += 1
	t.ok(threaded == 0 and n == paths.size(), "headless, none of the %d preload files went to the loader's threads (%d did)" % [n, threaded])
	var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
	var made: Array[ImageTexture] = []
	var meshes: Array[ArrayMesh] = []
	var t0 := Time.get_ticks_msec()
	while BootPreload.pending() and Time.get_ticks_msec() - t0 < WAIT_MS:
		# a burst of renderer resources on the main thread, then one frame (the boot's own loads run with frames)
		for i in 400:
			made.append(ImageTexture.create_from_image(img))
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
			meshes.append(m)
		await tree.process_frame
	var info := BootPreload.info()
	BootPreload.release()
	var broken := 0
	for tx: ImageTexture in made:
		if RenderingServer.texture_2d_get(tx.get_rid()) == null:
			broken += 1
	t.ok(broken == 0, "every texture the main thread made while the preload ran resolves (%d of %d broken)" % [broken, made.size()])
	t.ok(int(info.get("parkedMs", 0)) == -1, "headless, the boot preload starts no parked models thread (parkedMs %s)" % info.get("parkedMs"))
	# the parked models still load: on the main thread, in the plot dressing's setup (plot_dress.gd)
	t.ok(VehicleSet.warm("parked").size() > 0, "the parked models warm on the main thread")


## (P2-1017) The composite city (game/world/tiles_city/) keeps its street dressing in the pilot folder (city_index.gd
## `layers`): the preload reads dress.json from there, so the city's prop models, their baked maps and (P2-1004) the
## Blender-made models the street draws load on the loader's threads, not one after another in the dressing's setup
## (2.8 s of the Chowk boot before). Before the fix it read the city folder, which has no dress.json: no prop at all.
func test_the_city_preload_reads_the_pilot_dress() -> void:
	const CityIndex := preload("res://world/streaming/city_index.gd")
	t.ok(BootPreload.layers_of(CityIndex.CITY_DIR) == CityIndex.PILOT_DIR, "the city folder's dressing layers are the pilot's (%s)" % BootPreload.layers_of(CityIndex.CITY_DIR))
	t.ok(BootPreload.layers_of(TEST_TILES) == TEST_TILES, "any other folder is its own layers folder")
	if not FileAccess.file_exists(CityIndex.PILOT_DIR + "dress.json"):
		t.ok(true, "no pilot dress.json in this checkout (gitignored bake): the path list is not checked")
		return
	var dress: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(CityIndex.PILOT_DIR + "dress.json"))
	var paths := BootPreload.paths_for(CityIndex.CITY_DIR)
	var models := 0
	var kinds: Dictionary = dress.get("kinds", {})
	for k: String in kinds:
		if BootPreload.PropKinds.model_path(k) in paths:
			models += 1
	t.ok(models > 0 and models == kinds.keys().filter(func(k: String) -> bool: return ResourceLoader.exists(BootPreload.PropKinds.model_path(k))).size(),
		"the city's preload holds every prop model of the pilot's dress.json (%d of %d kinds)" % [models, kinds.size()])
	var baked := 0
	for k: String in kinds:
		if ResourceLoader.exists(BootPreload.PropKinds.baked_path(k)) and load("res://world/props/prop_library.gd").baked_allowed(k):
			t.ok(BootPreload.PropKinds.baked_path(k) in paths, "the street's Blender-made model of %s is preloaded" % k)
			baked += 1
	# what the kinds' scripts name joins the threaded loads too: the shut stalls' night models and the trim sheets
	var extras := BootPreload._extras(BootPreload.layers_of(CityIndex.CITY_DIR))
	BootPreload.release()
	for k: String in kinds:
		var c := BootPreload.PropKinds.script_of(k).get_script_constant_map() if BootPreload.PropKinds.script_of(k) != null else {}
		if c.has("NIGHT") and ResourceLoader.exists(BootPreload.PropKinds.model_path(str(c.NIGHT))):
			t.ok(BootPreload.PropKinds.model_path(str(c.NIGHT)) in extras, "the night model of %s (%s) is preloaded" % [k, c.NIGHT])
	print("  city preload: %d files, %d prop models, %d Blender-made, %d named by the kinds' scripts" % [paths.size(), models, baked, extras.size()])
