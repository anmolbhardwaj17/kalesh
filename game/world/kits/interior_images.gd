## The owner's shop and room interior images as one texture array for the kit shader's interior mapping (P2-056,
## interior_rooms.gd): layer i the day image of interior_rooms.gd ROOMS[i], layer N + i its night image. The files are
## read by id through the asset manifest (core/asset_images.gd) on worker threads, one task per image (decode, halve to
## SIZE, mipmaps, S3TC), and the array is made on the main thread by `poll`. An id with no file gets a plain dim layer
## and `missing` names it; until the array exists the shader draws the dark stand-in interior (kit_rooms_on 0).
## P2-082 uses the same loader for the close range surface images (kit_surfaces.gd): `ids` and `size` from the caller;
## an image with alpha (the folding grille) is laid over a near black back first, so every layer shares one format.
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
	_task = WorkerThreadPool.add_group_task(_load_one, ids.size(), -1, false, "interior images")


func _load_one(i: int) -> void:
	var file := AssetImages.find(str(ids[i]), _root)
	if file == "":
		return
	var img := Image.load_from_file(file)
	if img == null or img.is_empty():
		return
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	if img.detect_alpha() != Image.ALPHA_NONE:
		var back := Image.create(img.get_width(), img.get_height(), false, Image.FORMAT_RGBA8)
		back.fill(Color(0.035, 0.032, 0.03))
		back.blend_rect(img, Rect2i(Vector2i.ZERO, img.get_size()), Vector2i.ZERO)
		img = back
	img.resize(size, size, Image.INTERPOLATE_LANCZOS)
	img.generate_mipmaps()
	img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	images[i] = img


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
