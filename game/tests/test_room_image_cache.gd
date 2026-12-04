## (P2-1024) The room and surface images (interior_images.gd) keep each prepared layer (halved, mipmapped, S3TC) in a
## cache keyed by the source file's md5: the second load reads every layer back, byte for byte the same as the layer
## it prepared, instead of decoding and compressing it again (44 images, 2.6 to 3.9 s of pool time that held the Chandni
## Chowk boot's ready about 0.8 s). Before the fix nothing was cached: the second load prepared every layer again.
extends RefCounted

const RoomImages := preload("res://world/kits/interior_images.gd")
const Check := preload("res://tests/check.gd")
## this run's own folder (P2-537: a test never names a shared user folder)
var cache_dir: String = Check.tmp_dir("room_image_cache")
## two delivered images of the surface set (kit_surfaces.gd), one with alpha (the folding grille)
const IDS := ["tex_step_stone_worn", "decal_gate_folding_grille"]
const SIDE := 128

var t
var tree: SceneTree


func _load(ids: Array) -> RoomImages:
	var r := RoomImages.new("", ids, SIDE)
	r.start()
	var t0 := Time.get_ticks_msec()
	while not r.poll() and Time.get_ticks_msec() - t0 < 20000:
		await tree.process_frame
	return r


func _clear() -> void:
	if DirAccess.dir_exists_absolute(cache_dir):
		for f: String in DirAccess.get_files_at(cache_dir):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(cache_dir + f))


func test_the_second_load_reads_every_layer_from_the_cache() -> void:
	var have := IDS.filter(func(id: String) -> bool: return RoomImages.AssetImages.find(id) != "")
	if have.size() < IDS.size():
		t.skip("the surface images are not delivered in this checkout")
		return
	RoomImages.cache_dir = cache_dir
	_clear()
	var t0 := Time.get_ticks_msec()
	var a: RoomImages = await _load(IDS)
	var cold := Time.get_ticks_msec() - t0
	t.ok(a.texture != null and a.missing.is_empty(), "the first load makes the array (%d layers, missing %s)" % [IDS.size(), a.missing])
	t.ok(a.cache_hits == 0, "the first load prepares every layer (%d read from the cache)" % a.cache_hits)
	t0 = Time.get_ticks_msec()
	var b: RoomImages = await _load(IDS)
	var warm := Time.get_ticks_msec() - t0
	t.ok(b.cache_hits == IDS.size(), "the second load reads every layer from the cache (%d of %d; %d ms cold, %d ms warm)" % [b.cache_hits, IDS.size(), cold, warm])
	var same := 0
	for id: String in IDS:
		var file := RoomImages.AssetImages.find(id)
		var x := RoomImages.prepare(Image.load_from_file(file), SIDE)
		var y: Variant = RoomImages.read_cache(id, RoomImages.cache_key(file, SIDE))
		if y is Image and x.get_format() == (y as Image).get_format() and x.get_size() == (y as Image).get_size() and x.has_mipmaps() == (y as Image).has_mipmaps() and x.get_data() == (y as Image).get_data():
			same += 1
	t.ok(same == IDS.size(), "every cached layer is the prepared layer, byte for byte (%d of %d)" % [same, IDS.size()])
	# a changed source (another key) is prepared again and its old file goes
	var key := RoomImages.cache_key(RoomImages.AssetImages.find(IDS[0]), SIDE)
	t.ok(RoomImages.read_cache(IDS[0], key) != null and RoomImages.read_cache(IDS[0], "0".repeat(32)) == null, "a layer reads back under its own key only")
	_clear()
	RoomImages.cache_dir = RoomImages.CACHE_DIR


## (P2-1024) The boot preload loads the wear decal atlases on the loader's threads: the golden street's first marks made
## their materials on the main thread in the boot's last tick (0.25 s of the Chandni Chowk boot).
func test_the_boot_preload_holds_the_wear_atlases() -> void:
	const BootPreload := preload("res://core/boot_preload.gd")
	const Wear := preload("res://world/kits/wear_decals.gd")
	t.ok(Wear.WALL_DIR in BootPreload.WEAR_DIRS and Wear.GROUND_DIR in BootPreload.WEAR_DIRS, "the preload's wear folders are the decals' own")
	var paths := BootPreload.paths_for("res://world/test_tiles/")
	var n := 0
	for d: String in [Wear.WALL_DIR, Wear.GROUND_DIR]:
		for f: String in ["albedo.webp", "normal.webp", "orm.webp"]:
			if ResourceLoader.exists(d + f):
				t.ok(d + f in paths, "the boot preload loads %s" % (d + f))
				n += 1
	t.ok(n > 0, "the wear atlases are in this checkout (%d files)" % n)
