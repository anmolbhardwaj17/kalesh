## Boot preload (P2-509): the street props' models and baked maps and the area kits' textures are loaded on the engine's
## threaded loader from the first frame of the game, while the scene loads and the look is set up, instead of one after
## another on the main thread inside the city's setup (about 0.85 s of the 2.6 s city load before). The city waits for
## them with frames still running (GameArgs.attach_tiles polls `pending`, never a blocking load: a main thread that
## blocks on a load which needs a renderer flush hangs, P2-216), then the street dressing and the kit materials find them
## in the resource cache. Only resource files (models, images): scripts compile where they are first used.
## Static, main thread only.
extends RefCounted

const PropKinds := preload("res://world/props/prop_kinds.gd")
const KITS := "res://world/kits/kits.json"
const KIT_TEX := "res://world/kits/textures/"
## Longest wait for the loads before the city starts anyway (its own loads then finish them).
const WAIT_MS := 8000

static var _paths := PackedStringArray()
## The loaded resources, held until the city has made its systems (the cache keeps a resource only while it is used).
static var _held: Array = []
static var _t0 := 0
static var _ms := -1
static var _files := 0


## The files to preload for a tile folder: every prop kind of its dress.json (the model and the baked maps of its
## levels) and every area kit's layers, atlas and signs, plus the kit noise. Only files that exist. Pure but for reads.
static func paths_for(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	var dress: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir + "dress.json")) if FileAccess.file_exists(dir + "dress.json") else null
	var kinds: Dictionary = (dress as Dictionary).get("kinds", {}) if dress is Dictionary else {}
	for k: String in kinds:
		out.append(PropKinds.model_path(k))
		for lod in 4:
			for part: String in ["n", "m"]:
				out.append(PropKinds.map_path(k, lod, part))
		out.append(PropKinds.map_path(k, -1, "cut"))
	var kits: Variant = JSON.parse_string(FileAccess.get_file_as_string(KITS)) if FileAccess.file_exists(KITS) else null
	for kit: String in ((kits as Dictionary).get("kits", {}) if kits is Dictionary else {}):
		for part: String in ["_tiles.png", "_atlas.png", "_signs.png"]:
			out.append(KIT_TEX + kit + part)
	out.append(KIT_TEX + "kit_noise.png")
	return PackedStringArray(Array(out).filter(func(p: String) -> bool: return ResourceLoader.exists(p)))


## Starts the threaded loads for a tile folder; answers how many.
static func start(dir: String) -> int:
	_paths = paths_for(dir)
	_held = []
	_t0 = Time.get_ticks_msec()
	_ms = -1
	for p: String in _paths:
		ResourceLoader.load_threaded_request(p)
	return _paths.size()


## True while a started load still runs (and WAIT_MS has not passed). Never blocks: call it once a frame. When all are
## done it takes them from the loader and holds them.
static func pending() -> bool:
	if _paths.is_empty():
		return false
	for p: String in _paths:
		if ResourceLoader.load_threaded_get_status(p) == ResourceLoader.THREAD_LOAD_IN_PROGRESS and Time.get_ticks_msec() - _t0 < WAIT_MS:
			return true
	for p: String in _paths:
		if ResourceLoader.load_threaded_get_status(p) == ResourceLoader.THREAD_LOAD_LOADED:
			_held.append(ResourceLoader.load_threaded_get(p))
	_ms = Time.get_ticks_msec() - _t0
	_files = _held.size()
	_paths = PackedStringArray()
	return false


## Lets the held resources go (the city's systems hold what they use).
static func release() -> void:
	_held = []


## {files (loaded), ms (start to all loaded, -1 while loading or never started)}.
static func info() -> Dictionary:
	return {"files": _files, "ms": _ms}
