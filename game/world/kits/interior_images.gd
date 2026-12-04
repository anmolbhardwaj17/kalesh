## The owner's shop and room interior images as one texture array for the kit shader's interior mapping (P2-056,
## interior_rooms.gd): layer i the day image of interior_rooms.gd ROOMS[i], layer N + i its night image. The files are
## read by id through the asset manifest (core/asset_images.gd) on worker threads, one task per image (decode, halve to
## SIZE, mipmaps, S3TC), and the array is made on the main thread by `poll`. An id with no file gets a plain dim layer
## and `missing` names it; until the array exists the shader draws the dark stand-in interior (kit_rooms_on 0).
## P2-082 uses the same loader for the close range surface images (kit_surfaces.gd): `ids` and `size` from the caller;
## an image with alpha (the folding grille) is laid over a near black back first, so every layer shares one format.
## (P2-1024) Each prepared layer (halved, mipmapped, S3TC) is kept in the baked store's folder (CACHE_DIR, gitignored)
## under the md5 of its source file and of this file's prepare steps: a later boot reads the bytes back (about 1 MB a
## layer) instead of decoding, halving and compressing 44 images on the pool (2.6 to 3.9 s of pool time that held the
## Chowk boot's ready about 0.8 s and slowed its first ring). `--style-off=image_cache` (or `baked`) is the A/B.
extends RefCounted

const AssetImages := preload("res://core/asset_images.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
## the longest side of each layer: a 2.6 m shop opening at 1.7 m fills about 1000 px of a 1080p view
const SIZE := 1024

var ids: Array = []
var images: Array = []
var missing: Array = []
var texture: Texture2DArray = null
var load_ms := 0
var _task := -1
var _t0 := 0
var _root := ""
## (P2-1024) per layer: true when it was read from the cache (written by the pool tasks, each its own index)
var _cached: Array = []
## layers read from the cache by the last load
var cache_hits := 0
## The prepared layers' folder (the baked libraries' store, gitignored) and the version of the prepare steps; the key
## also takes this file's own md5, so a change to `prepare` makes every layer again once.
const CACHE_DIR := "res://world/baked/lib/room_images/"
## the folder in use (a test points it at its own)
static var cache_dir := CACHE_DIR
const PREPARE := "lanczos-mips-s3tc-srgb-back0.035"
const MAGIC := "KRI1"
## this script's md5 (read once; "." when it cannot be read, an exported build)
static var _self_md5 := ""


var size := SIZE


func _init(root := "", image_ids: Array = [], side := SIZE) -> void:
	_root = root
	ids = image_ids if not image_ids.is_empty() else Rooms.image_ids()
	size = side


## Starts the loads on the worker pool (once).
func start() -> void:
	if _task >= 0 or texture != null:
		return
	_t0 = Time.get_ticks_msec()
	images.resize(ids.size())
	_cached.resize(ids.size())
	_cached.fill(false)
	cache_hits = 0
	_task = WorkerThreadPool.add_group_task(_load_one, ids.size(), -1, false, "interior images")


func _load_one(i: int) -> void:
	var file := AssetImages.find(str(ids[i]), _root)
	if file == "":
		return
	var key := cache_key(file, size) if cache_on() else ""
	if key != "":
		var hit: Variant = read_cache(str(ids[i]), key)
		if hit != null:
			images[i] = hit
			_cached[i] = true
			return
	var img := Image.load_from_file(file)
	if img == null or img.is_empty():
		return
	img = prepare(img, size)
	images[i] = img
	if key != "":
		write_cache(str(ids[i]), key, img)


## One layer ready for the array: RGBA8 (an image with alpha over a near black back), halved to `side`, mipmaps, S3TC.
## Pure Image work, safe on a pool thread.
static func prepare(img: Image, side: int) -> Image:
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	if img.detect_alpha() != Image.ALPHA_NONE:
		var back := Image.create(img.get_width(), img.get_height(), false, Image.FORMAT_RGBA8)
		back.fill(Color(0.035, 0.032, 0.03))
		back.blend_rect(img, Rect2i(Vector2i.ZERO, img.get_size()), Vector2i.ZERO)
		img = back
	img.resize(side, side, Image.INTERPOLATE_LANCZOS)
	img.generate_mipmaps()
	img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	return img


## (P2-1024) False with `--style-off=image_cache` or `--style-off=baked` (every layer prepared from its file).
static func cache_on() -> bool:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--style-off="):
			var off := a.get_slice("=", 1).split(",")
			if "image_cache" in off or "baked" in off:
				return false
	return true


## The cache key of a source file prepared at `side`: the md5 of its bytes, the side and PREPARE ("" when unreadable).
static func cache_key(file: String, side: int) -> String:
	var md5 := FileAccess.get_md5(file)
	if _self_md5 == "":
		_self_md5 = FileAccess.get_md5("res://world/kits/interior_images.gd") + "."
	return "" if md5 == "" else ("%s|%d|%s|%s" % [md5, side, PREPARE, _self_md5]).md5_text()


## The cached file of a layer under a key (the key's first 16 hex digits in the name).
static func cache_path(id: String, key: String) -> String:
	return "%s%s.%s.img" % [cache_dir, id.validate_filename(), key.substr(0, 16)]


## A cached layer, or null (none under this key, or a short or foreign file). Safe on a pool thread (FileAccess only).
static func read_cache(id: String, key: String) -> Variant:
	var f := FileAccess.open(cache_path(id, key), FileAccess.READ)
	if f == null:
		return null
	if f.get_buffer(4).get_string_from_ascii() != MAGIC:
		return null
	var w := f.get_32()
	var h := f.get_32()
	var fmt := f.get_32()
	var mips := f.get_8() == 1
	var n := f.get_64()
	var data := f.get_buffer(n)
	if data.size() != n or w == 0 or h == 0 or fmt >= Image.FORMAT_MAX:
		return null
	var img := Image.create_from_data(w, h, mips, fmt as Image.Format, data)
	return img if img != null and not img.is_empty() else null


## Writes a prepared layer under a key (never in an exported build) and removes the layer's files under other keys.
## Atomic: a temporary file renamed into place, so a game booting beside this one never reads half a file.
static func write_cache(id: String, key: String, img: Image) -> bool:
	if OS.has_feature("template"):
		return false
	var p := cache_path(id, key)
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(cache_dir))
	var tmp := "%stmp_%s_%d_%d.part" % [cache_dir, id.validate_filename(), OS.get_process_id(), Time.get_ticks_usec()]
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return false
	var data := img.get_data()
	f.store_buffer(MAGIC.to_ascii_buffer())
	f.store_32(img.get_width())
	f.store_32(img.get_height())
	f.store_32(img.get_format())
	f.store_8(1 if img.has_mipmaps() else 0)
	f.store_64(data.size())
	f.store_buffer(data)
	f.close()
	if DirAccess.rename_absolute(ProjectSettings.globalize_path(tmp), ProjectSettings.globalize_path(p)) != OK:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(tmp))
		return false
	var stem := id.validate_filename() + "."
	for g: String in DirAccess.get_files_at(cache_dir):
		if g.begins_with(stem) and g.ends_with(".img") and g != p.get_file() and g.length() == stem.length() + 20:
			DirAccess.remove_absolute(ProjectSettings.globalize_path(cache_dir + g))
	return true


## True while the loads run.
func pending() -> bool:
	return _task >= 0


## Main thread: once the loads are done, makes the texture array (true the call it is made).
func poll() -> bool:
	if _task < 0 or not WorkerThreadPool.is_group_task_completed(_task):
		return false
	WorkerThreadPool.wait_for_group_task_completion(_task)
	_task = -1
	var ref: Image = null
	for img: Variant in images:
		if img is Image:
			ref = img
			break
	if ref == null:
		missing = ids.duplicate()
		images = []
		return false
	var layers: Array[Image] = []
	for i in ids.size():
		var img: Variant = images[i]
		if img is Image and (img as Image).get_format() == ref.get_format() and (img as Image).get_width() == ref.get_width():
			layers.append(img)
		else:
			missing.append(ids[i])
			layers.append(_plain(ref.get_format(), size))
	var arr := Texture2DArray.new()
	if arr.create_from_images(layers) != OK:
		missing = ids.duplicate()
		images = []
		return false
	texture = arr
	images = []
	cache_hits = _cached.count(true)
	load_ms = Time.get_ticks_msec() - _t0
	return true


## A dim warm grey layer in the format of the others (a room whose image is not delivered).
static func _plain(fmt: Image.Format, side := SIZE) -> Image:
	var img := Image.create(side, side, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.22, 0.2, 0.18))
	img.generate_mipmaps()
	if fmt != Image.FORMAT_RGBA8:
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	return img


## Waits for the pool task (teardown).
func finish() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		_task = -1


func _notification(what: int) -> void:
	# (inline, not finish(): a method call from PREDELETE can find the instance already gone, P2-355)
	if what == NOTIFICATION_PREDELETE and _task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		_task = -1
