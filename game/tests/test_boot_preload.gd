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
