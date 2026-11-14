## The owner's delivered images by asset id (P2-074; TECH.md "Assets"): public/assets/manifest.json maps an id to its
## file under public/ (images[id].path, e.g. assets/textures/tex_road_asphalt_delhi.webp). `texture(id)` loads it once
## (mipmapped, VRAM compressed, cached for the run) and answers null when the manifest has no entry or the file is
## missing, so the caller keeps its procedural placeholder. Files outside res:// (public/ is next to game/), loaded
## with Image.load_from_file like the lead models.
extends RefCounted

const MANIFEST := "public/assets/manifest.json"

static var _cache := {}
static var _manifest: Dictionary = {}
static var _manifest_root := ""
static var _mutex := Mutex.new()


## The repo root (the Godot project is game/).
static func repo_root() -> String:
	return ProjectSettings.globalize_path("res://").trim_suffix("/").get_base_dir()


## The image file of an asset id, or "" when the manifest has no entry or the file is missing. `root` is the folder
## that holds public/ (the repo root when empty; tests pass their own).
static func find(id: String, root := "") -> String:
	var base := repo_root() if root == "" else root
	var images := _images(base)
	var entry: Variant = images.get(id)
	if not (entry is Dictionary) or not ((entry as Dictionary).get("path") is String):
		return ""
	var file := base.path_join("public").path_join(str(entry.path))
	return file if FileAccess.file_exists(file) else ""


## The texture of an asset id (cached), or null when it is not delivered. `max_px` halves the image until its longer
## side is at most that (memory: a 2048 px tile that is never seen closer than its mip 1 costs a quarter).
static func texture(id: String, max_px := 2048, root := "") -> Texture2D:
	var key := "%s@%d@%s" % [id, max_px, root]
	_mutex.lock()
	var hit: Variant = _cache.get(key)
	_mutex.unlock()
	if hit != null:
		return hit as Texture2D if hit is Texture2D else null
	var tex: Texture2D = null
	var file := find(id, root)
	if file != "":
		var img := Image.load_from_file(file)
		if img != null and not img.is_empty():
			tex = make(img, max_px)
	_mutex.lock()
	_cache[key] = tex if tex != null else false
	_mutex.unlock()
	return tex


## An image as a mipmapped, compressed texture (see `prepare`).
static func make(img: Image, max_px := 2048) -> Texture2D:
	return ImageTexture.create_from_image(prepare(img, max_px))


## An image ready for the GPU: RGBA8 first, halved to max_px, mipmaps, then S3TC (DXT1, or DXT5 when it has alpha).
## Pure Image work, safe on a WorkerThreadPool thread; make the ImageTexture on the main thread.
static func prepare(img: Image, max_px := 2048) -> Image:
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	while maxi(img.get_width(), img.get_height()) > max_px:
		img.resize(maxi(1, img.get_width() / 2), maxi(1, img.get_height() / 2), Image.INTERPOLATE_LANCZOS)
	img.generate_mipmaps()
	if img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB) != OK:
		push_warning("asset_images: kept %dx%d uncompressed" % [img.get_width(), img.get_height()])
	return img


## Loads and prepares several ids on the calling thread (a worker): `want` maps a key to [id, max_px]; `out` gets
## key -> the prepared Image for each id that is delivered (missing ids are left out: the placeholder stays).
static func prepare_all(want: Dictionary, out: Dictionary, root := "") -> void:
	for key: String in want:
		var file := find(str(want[key][0]), root)
		if file == "":
			continue
		var img := Image.load_from_file(file)
		if img == null or img.is_empty():
			continue
		var ready := prepare(img, int(want[key][1]))
		_mutex.lock()
		out[key] = ready
		_mutex.unlock()


## Forgets every loaded texture and the manifest (tests).
static func clear() -> void:
	_mutex.lock()
	_cache.clear()
	_manifest = {}
	_manifest_root = ""
	_mutex.unlock()


static func _images(base: String) -> Dictionary:
	_mutex.lock()
	if _manifest_root != base:
		_manifest_root = base
		_manifest = {}
		var path := base.path_join(MANIFEST)
		if FileAccess.file_exists(path):
			var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
			if j is Dictionary and (j as Dictionary).get("images") is Dictionary:
				_manifest = j.images
	var out := _manifest
	_mutex.unlock()
	return out
