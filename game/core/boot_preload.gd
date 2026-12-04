## Boot preload (P2-509): the street props' models and baked maps and the area kits' textures are loaded on the engine's
## threaded loader from the first frame of the game, while the scene loads and the look is set up, instead of one after
## another on the main thread inside the city's setup (about 0.85 s of the 2.6 s city load before). The city waits for
## them with frames still running (GameArgs.attach_tiles polls `pending`, never a blocking load: a main thread that
## blocks on a load which needs a renderer flush hangs, P2-216), then the street dressing and the kit materials find them
## in the resource cache. Only resource files (models, images): scripts compile where they are first used.
## (P2-518) The parked vehicle models (VehicleSet.warm, 0.4 s on the main thread in the plot dressing's setup before) load
## on a Thread of their own from the same moment, and `pending` waits for it with frames running: a load that needs a
## renderer flush finishes on the next frame and never hangs the boot (P2-216; test_worker_safety.gd proves the warm
## runs with the main thread spinning). The plot dressing's own warm then reads the cache. (P2-695, P2-698) Not headless:
## there the warm stays on the main thread and the files load on it in `start` (threads_make_resources). Static, main
## thread only.
extends RefCounted

const PropKinds := preload("res://world/props/prop_kinds.gd")
const KITS := "res://world/kits/kits.json"
const KIT_TEX := "res://world/kits/textures/"
## (P2-1017) the composite city's folder and its layers folder (CITY_DIR, PILOT_DIR)
const CityIndex := preload("res://world/streaming/city_index.gd")
## (P2-1024) the wear decals' atlas folders (wear_decals.gd WALL_DIR and GROUND_DIR; test_room_image_cache.gd keeps them
## in step)
const WEAR_DIRS := ["res://assets/decals/wall/", "res://assets/decals/ground/"]
## Longest wait for the loads before the city starts anyway (its own loads then finish them).
const WAIT_MS := 8000

static var _paths := PackedStringArray()
## The loaded resources, held until the city has made its systems (the cache keeps a resource only while it is used).
static var _held: Array = []
static var _t0 := 0
static var _ms := -1
static var _files := 0
## The parked models' warm thread (null when none runs) and its start time.
static var _warm: Thread = null
static var _warm_ms := -1
## Frames that ran and were drawn while the boot waited on the loads, and the engine ms of the start and the end.
static var _polls := 0
static var _drawn := 0
static var _end := -1


## The files to preload for a tile folder: every prop kind of its dress.json (the model and the baked maps of its
## levels) and every area kit's layers, atlas and signs, plus the kit noise. Only files that exist. Pure but for reads.
static func paths_for(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	# (P2-1017) the composite city's dress.json is in its layers folder, the pilot's (city_index.gd): read from the city
	# folder, the preload found no dress at all and the street dressing's setup loaded every prop model and map on the
	# main thread (2.8 s of the Chowk boot)
	var layers := layers_of(dir)
	var dress: Variant = JSON.parse_string(FileAccess.get_file_as_string(layers + "dress.json")) if FileAccess.file_exists(layers + "dress.json") else null
	var kinds: Dictionary = (dress as Dictionary).get("kinds", {}) if dress is Dictionary else {}
	for k: String in kinds:
		out.append(PropKinds.model_path(k))
		for lod in 4:
			for part: String in ["n", "m"]:
				out.append(PropKinds.map_path(k, lod, part))
		out.append(PropKinds.map_path(k, -1, "cut"))
		# (P2-1017) a Blender-made model the street draws (P2-1004, props_baked.json) and its wear state maps
		if ResourceLoader.exists(PropKinds.baked_path(k)) and _prop_lib().baked_allowed(k):
			out.append(PropKinds.baked_path(k))
			for st: String in _prop_lib().WEAR_STATES:
				for part: String in ["albedo", "roughness"]:
					out.append(PropKinds.wear_path(k, part, st))
	var kits: Variant = JSON.parse_string(FileAccess.get_file_as_string(KITS)) if FileAccess.file_exists(KITS) else null
	for kit: String in ((kits as Dictionary).get("kits", {}) if kits is Dictionary else {}):
		for part: String in ["_tiles.png", "_atlas.png", "_signs.png"]:
			out.append(KIT_TEX + kit + part)
	# (P2-756) the kits' place sign atlases (world/kits/sign_places.json)
	var places: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://world/kits/sign_places.json")) if FileAccess.file_exists("res://world/kits/sign_places.json") else null
	if places is Dictionary:
		var pl: Dictionary = (places as Dictionary).get("places", {})
		for kit: String in pl:
			out.append(KIT_TEX + kit + "_signs_" + str((pl[kit] as Dictionary).get("suffix", "")) + ".png")
	out.append(KIT_TEX + "kit_noise.png")
	# (P2-1024) the wear decal atlases (wear_decals.gd WALL_DIR, GROUND_DIR): the golden street's first marks loaded them
	# on the main thread (0.25 s of the Chowk boot's last tick)
	for d: String in WEAR_DIRS:
		for f: String in ["albedo.webp", "normal.webp", "orm.webp"]:
			out.append(d + f)
	return PackedStringArray(Array(out).filter(func(p: String) -> bool: return ResourceLoader.exists(p)))


## (P2-1017) The folder whose dressing layers (dress.json) a tile folder streams with: the pilot's for the composite
## city (city_index.gd `layers`), the folder itself otherwise. Pure.
## `--style-off=preload_dress` reads the city folder itself (no dress there): the before of P2-1017 for the boot A/B.
static func layers_of(dir: String) -> String:
	return CityIndex.PILOT_DIR if dir == CityIndex.CITY_DIR and not _off("preload_dress") else dir


## The prop library script (loaded by path: its compile stays off this file's own load).
static func _prop_lib() -> GDScript:
	return load("res://world/props/prop_library.gd")


## Starts the threaded loads for a tile folder; answers how many.
static func start(dir: String) -> int:
	_paths = paths_for(dir)
	_held = []
	_t0 = Time.get_ticks_msec()
	_ms = -1
	_warm_ms = -1
	var n := _paths.size()
	if threads_make_resources():
		for p: String in _paths:
			ResourceLoader.load_threaded_request(p)
	else:
		# (P2-698) headless the files load here, on the main thread: the loader's threads make the models' meshes and
		# the images' textures, and the dummy renderer's RID owners are not thread safe (test_boot_preload.gd broke a
		# main thread texture about 1 run in 4 while the threaded loads ran)
		for p: String in _paths:
			var r := ResourceLoader.load(p)
			if r != null:
				_held.append(r)
		_files = _held.size()
		_ms = Time.get_ticks_msec() - _t0
		_paths = PackedStringArray()
	if not "--vehicle-models=off" in OS.get_cmdline_user_args() and not _off("parked") and threads_make_resources():
		var vs: GDScript = load("res://vehicles/vehicle_set.gd")
		_warm = Thread.new()
		_warm.start(func() -> int:
			var t := Time.get_ticks_msec()
			vs.warm("parked")
			return Time.get_ticks_msec() - t, Thread.PRIORITY_NORMAL)
	if threads_make_resources():
		# (P2-1017) what the kinds' scripts name (a stall's shut night model, a trim sheet): the scripts compile here, with
		# the threads already loading, and stay held for the dressing's setup; their files join the threaded loads
		for p: String in _extras(layers_of(dir)):
			if not p in _paths:
				ResourceLoader.load_threaded_request(p)
				_paths.append(p)
		n = _paths.size()
	return n


## (P2-1017) The files the dress kinds' scripts name beyond paths_for: each kind's NIGHT model and its maps (the shut
## stalls) and its TRIM_SHEET images. Compiles and holds the kind scripts (main thread). Only files that exist.
static func _extras(layers: String) -> PackedStringArray:
	var out := PackedStringArray()
	var dress: Variant = JSON.parse_string(FileAccess.get_file_as_string(layers + "dress.json")) if FileAccess.file_exists(layers + "dress.json") else null
	var kinds: Dictionary = (dress as Dictionary).get("kinds", {}) if dress is Dictionary else {}
	for k: String in kinds:
		var sc := PropKinds.script_of(k)
		if sc == null:
			continue
		_held.append(sc)
		var c := sc.get_script_constant_map()
		if c.has("NIGHT"):
			var nk := str(c.NIGHT)
			out.append(PropKinds.model_path(nk))
			for lod in 4:
				for part: String in ["n", "m"]:
					out.append(PropKinds.map_path(nk, lod, part))
		var trim: Dictionary = c.get("TRIM_SHEET", {})
		if trim.has("sheet"):
			for f: String in ["albedo.png", "normal.png", "orm.png"]:
				out.append("res://assets/trims/%s/%s" % [str(trim.sheet), f])
	return PackedStringArray(Array(out).filter(func(p: String) -> bool: return ResourceLoader.exists(p)))


## True while a started load still runs (and WAIT_MS has not passed). Never blocks: call it once a frame. When all are
## done it takes them from the loader and holds them.
static func pending() -> bool:
	_polls += 1
	_drawn = Engine.get_frames_drawn()
	_end = Time.get_ticks_msec()
	if _warm != null:
		if _warm.is_alive():
			return true
		_warm_ms = int(_warm.wait_to_finish())
		_warm = null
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


## (P2-695) False in a headless run: the headless renderer's texture and mesh RID owners are not thread safe, and the
## parked warm makes each model's atlas ImageTexture and its meshes while the main thread makes its own (a texture
## made at the same moment came back broken: 'Parameter "t" is null' in texture_2d_initialize, about 1 headless city
## boot in 10). Headless, the plot dressing warms them on the main thread (plot_dress.gd). Windowed renderers are safe.
## (P2-698) Headless the preload's files load on the main thread too (start), the crowd's bodies are not prefetched
## (crowd_bodies.gd), the kit residency loads a kit on its tick (kit_residency.gd), and the far rings' worker reads only
## the arrays while the main thread makes the mesh (far_ring.gd).
static func threads_make_resources() -> bool:
	return DisplayServer.get_name() != "headless"


## True when `--style-off=` names `what` (the A/B of one boot step).
static func _off(what: String) -> bool:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--style-off=") and what in a.get_slice("=", 1).split(","):
			return true
	return false


## Lets the held resources go (the city's systems hold what they use).
static func release() -> void:
	_held = []


## {files (loaded), ms (start to all loaded, -1 while loading or never started), parkedMs (the parked models' warm on
## its thread, -1 when none ran), startAtMs and endAtMs (engine ms of the start and the last poll), polls (frames the
## boot waited) and drawn (frames drawn by the last poll)}.
static func info() -> Dictionary:
	return {"files": _files, "ms": _ms, "parkedMs": _warm_ms, "startAtMs": _t0, "endAtMs": _end, "polls": _polls, "drawn": _drawn}
